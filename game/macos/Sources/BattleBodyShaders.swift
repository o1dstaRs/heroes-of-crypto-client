import CoreGraphics
import Foundation
import JavaScriptCore
import OpenGL
import OpenGL.GL3

/// The browser's per-creature body filters (fire, ice, glows and palettes) applied to the Mac's cels. Each runs the
/// filter's own GLSL with the uniforms the browser's own functions give for that cel and moment, evaluated in
/// JavaScriptCore, so a flame keeps moving while its frame holds, as it does in the browser.
@MainActor
enum BattleBodyShaders {
    struct Manifest: Decodable {
        struct Program: Decodable {
            let fragment: String
            /// Textures the fragment reads besides the cel, bundled with the atlases.
            let samplers: [String: String]?
        }

        let programs: [String: Program]
        let creatures: [String]
    }

    /// A shaded cel. `padding` is the margin it adds on every side, as a fraction of the cel, for light that spills
    /// past the painted canvas.
    struct Art {
        let image: CGImage
        let padding: CGFloat
    }

    /// The longest side of the cel itself in a shaded result; the battlefield draws a creature well below it.
    static let pixelLimit: CGFloat = 512
    private static let manifest: Manifest? = Bundle.main.url(forResource: "body-shaders", withExtension: "json")
        .flatMap { try? Data(contentsOf: $0) }
        .flatMap { try? JSONDecoder().decode(Manifest.self, from: $0) }
    private static let shaded = Set(manifest?.creatures ?? [])
    private static let script: JSContext? = {
        guard let url = Bundle.main.url(forResource: "body-shaders", withExtension: "js"),
              let script = try? String(contentsOf: url, encoding: .utf8), let context = JSContext() else { return nil }
        context.evaluateScript(script)
        return context.exception == nil ? context : nil
    }()
    private static let shade = script?.objectForKeyedSubscript("hocBodyShade").flatMap { $0.isObject ? $0 : nil }
    private static let describe = script?.evaluateScript("(value) => JSON.stringify(value)")
    private static let lights = script?.objectForKeyedSubscript("hocBodyLight").flatMap { $0.isObject ? $0 : nil }
    private static let renderer = manifest.flatMap { Renderer(programs: $0.programs) }

    static func shades(_ creature: String) -> Bool { shaded.contains(creature) }

    /// Light a browser overlay adds over a cel, drawn additively after the body: rings about `center`, with the
    /// centre and each radius as fractions of the cel's canvas.
    struct Light {
        struct Ring {
            let radius: CGFloat
            let red: Double, green: Double, blue: Double, alpha: Double
        }

        let center: CGPoint
        let rings: [Ring]
    }

    /// The overlay light for a cel `progress` of the way through its frame, or nil when the browser adds none.
    static func light(creature: String, key: String, frame: Int, progress: Double) -> Light? {
        guard shaded.contains(creature), let value = lights?.call(withArguments: [creature, key, frame, progress]),
              value.isObject, let x = value.forProperty("x")?.toNumber()?.doubleValue,
              let y = value.forProperty("y")?.toNumber()?.doubleValue,
              let rings = value.forProperty("rings")?.toArray() as? [[NSNumber]] else { return nil }
        let parsed = rings.compactMap { ring in
            ring.count == 5 ? Light.Ring(radius: CGFloat(ring[0].doubleValue), red: ring[1].doubleValue,
                                         green: ring[2].doubleValue, blue: ring[3].doubleValue,
                                         alpha: ring[4].doubleValue) : nil
        }
        return parsed.isEmpty ? nil : Light(center: CGPoint(x: x, y: y), rings: parsed)
    }

    /// The cel with the browser's filter for this frame and moment, or nil when the browser draws the cel as painted.
    /// `time` is the battle clock, `idleTime` the creature's idle age and `actionTime` the time into its current
    /// action, all in seconds. A cel cut from a larger canvas (`trimmed`) is shaded only where the browser's filter
    /// states where the cel lies on its canvas.
    /// A cel that moves with the clocks before shading (`varies`, a native appearance's output) is told apart by them.
    static func art(_ cel: CGImage, creature: String, key: String, frame: Int, trimmed: Bool = false,
                    time: TimeInterval, idleTime: TimeInterval = 0, actionTime: TimeInterval = 0,
                    varies: Bool = false) -> Art? {
        guard shaded.contains(creature), let renderer,
              let result = shade?.call(withArguments: [creature, key, frame, idleTime * 1000, time * 1000,
                                                        actionTime * 1000]),
              result.isObject, let final = pass(result) else { return nil }
        // Several stacks of one creature often share a pose, and a still shade holds across frames: the result is
        // known by its cel and the browser uniforms it was shaded with.
        let clocks = varies ? [time, idleTime, actionTime].map { String(Int(($0 * 60).rounded())) }
            .joined(separator: "|") : ""
        let uniforms = describe?.call(withArguments: [result])?.toString() ?? ""
        let identity = "\(creature)|\(key)|\(frame)|\(cel.width)|\(trimmed)|\(uniforms)|\(clocks)"
        if let cached = renderer.cached(identity) { return cached }
        let bodyRect = floats(result.forProperty("bodyRect")?.toArray())
        guard !trimmed || bodyRect?.count == 4 else { return nil }
        let before = (result.forProperty("before")?.isArray == true ? result.forProperty("before") : nil)
            .map { list in (0..<Int(list.forProperty("length")?.toInt32() ?? 0)).compactMap { pass(list.atIndex($0)) } } ?? []
        let padding = CGFloat(max(0, min(1, result.forProperty("padding")?.isNumber == true ?
            result.forProperty("padding")!.toDouble() : 0)))
        return renderer.render(cel, passes: before + [final], bodyRect: bodyRect ?? [0, 0, 1, 1], padding: padding,
                               identity: identity)
    }

    /// The shaded cel alone, for cels the browser's filter keeps on their own canvas.
    /// Checks shade images of their own making, so each result is also known by its clocks.
    static func image(_ cel: CGImage, creature: String, key: String, frame: Int, time: TimeInterval,
                      idleTime: TimeInterval = 0, actionTime: TimeInterval = 0) -> CGImage? {
        art(cel, creature: creature, key: key, frame: frame, time: time, idleTime: idleTime, actionTime: actionTime,
            varies: true)?.image
    }

    private static func pass(_ value: JSValue?) -> Renderer.Pass? {
        guard let value, value.isObject, let program = value.forProperty("program")?.toString(),
              let values = value.forProperty("uniforms")?.toDictionary() else { return nil }
        var uniforms: [String: [GLfloat]] = [:]
        for (name, value) in values {
            guard let name = name as? String else { continue }
            if let number = value as? NSNumber {
                uniforms[name] = [number.floatValue]
            } else if let list = floats(value as? [Any]) {
                uniforms[name] = list
            }
        }
        return Renderer.Pass(program: program, uniforms: uniforms)
    }

    private static func floats(_ list: [Any]?) -> [GLfloat]? {
        guard let numbers = list as? [NSNumber] else { return nil }
        return numbers.map(\.floatValue)
    }

    @MainActor
    private final class Renderer {
        struct Pass {
            let program: String
            let uniforms: [String: [GLfloat]]
        }

        private struct Slot { let location: GLint; let type: GLenum; let count: GLsizei }

        private final class Program {
            let id: GLuint
            var slots: [String: Slot] = [:]
            /// Texture units after the cel's, by sampler name.
            var textures: [String: (unit: GLint, texture: GLuint)] = [:]

            init(id: GLuint) {
                self.id = id
                var count: GLint = 0
                glGetProgramiv(id, GLenum(GL_ACTIVE_UNIFORMS), &count)
                var name = [GLchar](repeating: 0, count: 256)
                for index in 0..<GLuint(max(0, count)) {
                    var length: GLsizei = 0, size: GLint = 0, type: GLenum = 0
                    glGetActiveUniform(id, index, GLsizei(name.count), &length, &size, &type, &name)
                    let uniform = String(cString: name).replacingOccurrences(of: "[0]", with: "")
                    let location = glGetUniformLocation(id, uniform)
                    if location >= 0 { slots[uniform] = Slot(location: location, type: type, count: size) }
                }
            }
        }

        private let context: CGLContextObj
        private let sources: [String: Manifest.Program]
        private var programs: [String: Program?] = [:]
        private var vertexArray: GLuint = 0
        private var framebuffer: GLuint = 0
        /// The final pass's target, and the target of each pass before it, which the next pass reads.
        private var targets: [GLuint] = [0, 0, 0]
        private var allocated: [GLuint: CGSize] = [:]
        private var textures: [(cel: CGImage, size: CGSize, texture: GLuint)] = []
        private var recent: [(key: String, art: Art)] = []
        private let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!

        init?(programs: [String: Manifest.Program]) {
            let attributes = [kCGLPFAOpenGLProfile, CGLPixelFormatAttribute(rawValue: kCGLOGLPVersion_3_2_Core.rawValue),
                              kCGLPFAAccelerated, CGLPixelFormatAttribute(rawValue: 0)]
            var format: CGLPixelFormatObj?
            var formats: GLint = 0
            guard CGLChoosePixelFormat(attributes, &format, &formats) == kCGLNoError, let format else { return nil }
            defer { CGLReleasePixelFormat(format) }
            var context: CGLContextObj?
            guard CGLCreateContext(format, nil, &context) == kCGLNoError, let context else { return nil }
            self.context = context
            sources = programs
            let previous = CGLGetCurrentContext()
            CGLSetCurrentContext(context)
            defer { CGLSetCurrentContext(previous) }
            glGenVertexArrays(1, &vertexArray)
            glGenFramebuffers(1, &framebuffer)
            glGenTextures(GLsizei(targets.count), &targets)
        }

        func cached(_ identity: String) -> Art? { recent.first { $0.key == identity }?.art }

        /// Runs the passes in order over the cel; each reads the one before. `bodyRect` places the cel on the
        /// filter's canvas, the browser's `vBodyCoord`; the last pass alone draws into the padded margin.
        func render(_ cel: CGImage, passes: [Pass], bodyRect: [GLfloat], padding: CGFloat, identity: String) -> Art? {
            let scale = min(1, BattleBodyShaders.pixelLimit / CGFloat(max(cel.width, cel.height)))
            let size = CGSize(width: max(1, (CGFloat(cel.width) * scale).rounded()),
                              height: max(1, (CGFloat(cel.height) * scale).rounded()))
            let padded = CGSize(width: (size.width * (1 + 2 * padding)).rounded(),
                                height: (size.height * (1 + 2 * padding)).rounded())
            guard passes.count <= targets.count else { return nil }
            let previous = CGLGetCurrentContext()
            CGLSetCurrentContext(context)
            defer { CGLSetCurrentContext(previous) }
            guard var input = texture(cel, size: size) else { return nil }
            for (index, pass) in passes.enumerated() {
                let last = index == passes.count - 1
                let target = targets[last ? 0 : 1 + index % 2]
                guard let program = program(pass.program),
                      draw(program, uniforms: pass.uniforms, input: input, inputSize: size, into: target,
                           size: last ? padded : size, bodyRect: bodyRect, padding: last ? padding : 0) else {
                    return nil
                }
                input = target
            }
            guard let image = read(padded) else { return nil }
            let art = Art(image: image, padding: padding)
            recent.append((identity, art))
            if recent.count > 64 { recent.removeFirst(recent.count - 64) }
            return art
        }

        private func draw(_ program: Program, uniforms: [String: [GLfloat]], input: GLuint, inputSize: CGSize,
                          into target: GLuint, size: CGSize, bodyRect: [GLfloat], padding: CGFloat) -> Bool {
            guard attach(target, size: size) else { return false }
            glUseProgram(program.id)
            glActiveTexture(GLenum(GL_TEXTURE0))
            glBindTexture(GLenum(GL_TEXTURE_2D), input)
            // Pixi's input and texture matrices take the filter's canvas back to the input texture.
            let (x, y, w, h) = (bodyRect[0], bodyRect[1], bodyRect[2], bodyRect[3])
            let canvasToCel: [GLfloat] = [1 / w, 0, 0, 0, 1 / h, 0, -x / w, -y / h, 1]
            let defaults: [String: [GLfloat]] = [
                "hocCelRect": bodyRect,
                "hocPadding": [GLfloat(padding)],
                "uBodyMatrix": [w, 0, 0, 0, h, 0, x, y, 1],
                "uInputMatrix": canvasToCel,
                "uBodyInverse": canvasToCel,
                "uTextureMatrix": canvasToCel,
                "uInputClamp": [0, 0, 1, 1],
                // The input is the cel alone, so Pixi's output frame spans the whole input texture.
                "uOutputFrame": [0, 0, GLfloat(inputSize.width), GLfloat(inputSize.height)],
                "uInputSize": [GLfloat(inputSize.width), GLfloat(inputSize.height),
                               GLfloat(1 / inputSize.width), GLfloat(1 / inputSize.height)],
            ]
            for (uniform, slot) in program.slots {
                if slot.type == GLenum(GL_SAMPLER_2D) {
                    let bound = program.textures[uniform]
                    if let bound {
                        glActiveTexture(GLenum(GL_TEXTURE0) + GLenum(bound.unit))
                        glBindTexture(GLenum(GL_TEXTURE_2D), bound.texture)
                    }
                    glUniform1i(slot.location, bound?.unit ?? 0)
                } else if let values = uniforms[uniform] ?? defaults[uniform] {
                    set(slot, values)
                }
            }
            glBindVertexArray(vertexArray)
            glDrawArrays(GLenum(GL_TRIANGLES), 0, 3)
            return true
        }

        private func set(_ slot: Slot, _ values: [GLfloat]) {
            values.withUnsafeBufferPointer { pointer in
                guard let base = pointer.baseAddress else { return }
                let n = GLsizei(values.count)
                switch Int32(slot.type) {
                case GL_FLOAT: glUniform1fv(slot.location, min(slot.count, n), base)
                case GL_FLOAT_VEC2: glUniform2fv(slot.location, min(slot.count, n / 2), base)
                case GL_FLOAT_VEC3: glUniform3fv(slot.location, min(slot.count, n / 3), base)
                case GL_FLOAT_VEC4: glUniform4fv(slot.location, min(slot.count, n / 4), base)
                case GL_FLOAT_MAT3: glUniformMatrix3fv(slot.location, min(slot.count, n / 9), GLboolean(GL_FALSE), base)
                case GL_FLOAT_MAT4: glUniformMatrix4fv(slot.location, min(slot.count, n / 16), GLboolean(GL_FALSE), base)
                case GL_INT, GL_BOOL: glUniform1i(slot.location, GLint(values[0]))
                default: break
                }
            }
        }

        private func program(_ name: String) -> Program? {
            if let cached = programs[name] { return cached }
            guard let source = sources[name] else { return nil }
            let vertex = """
                #version 150
                // Named apart from the browser filters' own uniforms, which share the program.
                uniform vec4 hocCelRect;
                uniform float hocPadding;
                out vec2 vBodyCoord; out vec2 vTextureCoord; out vec2 vUV; out vec4 vColor;
                void main() {
                    vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
                    // The framebuffer's first row becomes the image's top row, where texture coordinates start.
                    vec2 cel = (0.5 + 0.5 * p) * (1.0 + 2.0 * hocPadding) - hocPadding;
                    vTextureCoord = cel; vUV = cel; vColor = vec4(1.0);
                    vBodyCoord = hocCelRect.xy + cel * hocCelRect.zw;
                    gl_Position = vec4(p, 0.0, 1.0);
                }
                """
            let id = glCreateProgram()
            var compiled = true
            for (text, kind) in [(vertex, GL_VERTEX_SHADER), (source.fragment, GL_FRAGMENT_SHADER)] {
                let shader = glCreateShader(GLenum(kind))
                text.withCString { text in
                    var pointer: UnsafePointer<GLchar>? = text
                    glShaderSource(shader, 1, &pointer, nil)
                }
                glCompileShader(shader)
                var status: GLint = 0
                glGetShaderiv(shader, GLenum(GL_COMPILE_STATUS), &status)
                compiled = compiled && status != 0
                glAttachShader(id, shader)
                glDeleteShader(shader)
            }
            glLinkProgram(id)
            var linked: GLint = 0
            glGetProgramiv(id, GLenum(GL_LINK_STATUS), &linked)
            var program = compiled && linked != 0 ? Program(id: id) : nil
            for (offset, (uniform, resource)) in (source.samplers ?? [:]).sorted(by: { $0.key < $1.key }).enumerated() {
                // The shaders address these sheets by normalized coordinates, so a 2048 px decode serves.
                guard let image = BattlefieldAtlas.frame(resource, columns: 1, rows: 1, index: 0, maxDimension: 2048),
                      let texture = upload(image, size: CGSize(width: image.width, height: image.height), border: false)
                else {
                    program = nil
                    break
                }
                program?.textures[uniform] = (GLint(offset + 1), texture)
            }
            if program == nil { glDeleteProgram(id) }
            programs[name] = .some(program)
            return program
        }

        /// The cel resampled to the output size, so the shader reads it one texel per pixel.
        private func texture(_ cel: CGImage, size: CGSize) -> GLuint? {
            if let index = textures.firstIndex(where: { $0.cel === cel && $0.size == size }) {
                let entry = textures.remove(at: index)
                textures.append(entry)
                return entry.texture
            }
            if textures.count >= 48 {
                var evicted = textures.removeFirst().texture
                glDeleteTextures(1, &evicted)
            }
            guard let texture = upload(cel, size: size, border: true) else { return nil }
            textures.append((cel, size, texture))
            return texture
        }

        /// Beyond a cel lies the filter's transparent padding; extra sheets repeat their edge, as Pixi's do.
        private func wrap(border: Bool) {
            let mode = border ? GL_CLAMP_TO_BORDER : GL_CLAMP_TO_EDGE
            glTexParameteri(GLenum(GL_TEXTURE_2D), GLenum(GL_TEXTURE_MIN_FILTER), GL_LINEAR)
            glTexParameteri(GLenum(GL_TEXTURE_2D), GLenum(GL_TEXTURE_MAG_FILTER), GL_LINEAR)
            glTexParameteri(GLenum(GL_TEXTURE_2D), GLenum(GL_TEXTURE_WRAP_S), mode)
            glTexParameteri(GLenum(GL_TEXTURE_2D), GLenum(GL_TEXTURE_WRAP_T), mode)
            if border {
                var clear: [GLfloat] = [0, 0, 0, 0]
                glTexParameterfv(GLenum(GL_TEXTURE_2D), GLenum(GL_TEXTURE_BORDER_COLOR), &clear)
            }
        }

        private func upload(_ image: CGImage, size: CGSize, border: Bool) -> GLuint? {
            let width = Int(size.width), height = Int(size.height)
            guard let bitmap = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                         space: colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
                  let pixels = bitmap.data else { return nil }
            bitmap.interpolationQuality = .high
            bitmap.draw(image, in: CGRect(origin: .zero, size: size))
            var texture: GLuint = 0
            glGenTextures(1, &texture)
            glBindTexture(GLenum(GL_TEXTURE_2D), texture)
            wrap(border: border)
            // A bitmap context stores its top row first, which is where browser texture coordinates start.
            glTexImage2D(GLenum(GL_TEXTURE_2D), 0, GL_RGBA8, GLsizei(width), GLsizei(height), 0,
                         GLenum(GL_RGBA), GLenum(GL_UNSIGNED_BYTE), pixels)
            return texture
        }

        private func attach(_ target: GLuint, size: CGSize) -> Bool {
            let width = GLsizei(size.width), height = GLsizei(size.height)
            glBindFramebuffer(GLenum(GL_FRAMEBUFFER), framebuffer)
            glBindTexture(GLenum(GL_TEXTURE_2D), target)
            if allocated[target] != size {
                glTexImage2D(GLenum(GL_TEXTURE_2D), 0, GL_RGBA8, width, height, 0, GLenum(GL_RGBA), GLenum(GL_UNSIGNED_BYTE), nil)
                wrap(border: true)
                allocated[target] = size
            }
            glFramebufferTexture2D(GLenum(GL_FRAMEBUFFER), GLenum(GL_COLOR_ATTACHMENT0), GLenum(GL_TEXTURE_2D), target, 0)
            guard glCheckFramebufferStatus(GLenum(GL_FRAMEBUFFER)) == GL_FRAMEBUFFER_COMPLETE else { return false }
            glViewport(0, 0, width, height)
            glDisable(GLenum(GL_BLEND))
            glClearColor(0, 0, 0, 0)
            glClear(GLbitfield(GL_COLOR_BUFFER_BIT))
            return true
        }

        private func read(_ size: CGSize) -> CGImage? {
            let width = Int(size.width), height = Int(size.height)
            var pixels = Data(count: width * height * 4)
            pixels.withUnsafeMutableBytes { bytes in
                glReadPixels(0, 0, GLsizei(width), GLsizei(height), GLenum(GL_RGBA), GLenum(GL_UNSIGNED_BYTE), bytes.baseAddress)
            }
            guard let provider = CGDataProvider(data: pixels as CFData) else { return nil }
            return CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
                           space: colorSpace,
                           bitmapInfo: [.byteOrder32Big, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)],
                           provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
        }
    }
}
