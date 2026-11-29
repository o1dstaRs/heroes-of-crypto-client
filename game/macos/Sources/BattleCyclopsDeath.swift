import MetalKit
import SwiftUI

/// Uses the web shader's fragmentation grid, mist and ballistics with the native board projection.
@MainActor
enum BattleCyclopsDeath {
    private nonisolated static let lifetime = 2.15
    // The web advances the effect by 1/240 s on each 60 Hz simulation tick.
    private nonisolated static let timeScale = 1.1 / 4
    nonisolated static let duration = lifetime / timeScale

    struct Pose {
        let ground: CGPoint
        let size: CGSize
        let facing: CGFloat
        let foot: CGFloat
        let stretch: CGFloat
        let cell: CGFloat
        let direction: CGPoint
        let seed: Int

        var bodyHeight: CGFloat { -size.height / stretch }
        var floor: CGFloat { (0.97 - foot) * bodyHeight }
        var mistRadius: CGFloat { max(cell * 1.2, size.width * 0.8) }
        var heading: CGPoint {
            let y = -direction.y / stretch
            let length = max(0.001, hypot(direction.x, y))
            return CGPoint(x: direction.x / length, y: y / length)
        }

        var bounds: CGRect {
            let mistCenter = floor + abs(bodyHeight) * 0.43
            let width = max(mistRadius, size.width / 2 + cell * 2.6)
            let top = max(floor + abs(bodyHeight) + cell * 1.15, mistCenter + mistRadius)
            let bottom = min(floor - cell * 0.3, mistCenter - mistRadius)
            return CGRect(x: ground.x - width, y: ground.y - top * stretch,
                          width: width * 2, height: (top - bottom) * stretch)
        }
    }

    private static let renderer = Renderer()

    static var isAvailable: Bool { renderer != nil }

    static func prewarm() { _ = renderer }

    static func frame(_ source: CGImage, key: String, pose: Pose, elapsed: TimeInterval, scale: CGFloat,
                      viewport: CGRect) -> (image: CGImage, bounds: CGRect)? {
        let time = elapsed * timeScale
        guard (0..<1.85).contains(time), let renderer else { return nil }
        let bounds = pose.bounds.intersection(viewport).integral
        guard !bounds.isNull, !bounds.isEmpty else { return nil }
        let heading = pose.heading
        let translationX = (pose.ground.x - bounds.minX) / bounds.width * 2 - 1
        let translationY = 1 - (pose.ground.y - bounds.minY) / bounds.height * 2
        let uniforms = [
            SIMD4(Float(pose.size.width * pose.facing), Float(pose.bodyHeight), 0.5, Float(pose.foot)),
            SIMD4(Float(heading.x), Float(heading.y), Float(time), Float(pose.cell)),
            SIMD4(Float(pose.floor), Float(pose.seed), Float(pose.mistRadius), 0),
            SIMD4(Float(translationX), Float(translationY), Float(2 / bounds.width), Float(2 * pose.stretch / bounds.height)),
        ]
        guard let image = renderer.frame(source, key: key, uniforms: uniforms, time: time,
                                         width: Int(ceil(bounds.width * scale)), height: Int(ceil(bounds.height * scale)))
        else { return nil }
        return (image, bounds)
    }

    static func draw(_ source: CGImage, key: String, pose: Pose, elapsed: TimeInterval, scale: CGFloat,
                     viewport: CGRect, in context: GraphicsContext) {
        let time = elapsed * timeScale
        guard (0..<lifetime).contains(time) else { return }
        let art = frame(source, key: key, pose: pose, elapsed: elapsed, scale: scale, viewport: viewport)
        var floor = context
        floor.opacity *= smooth(0.06, 0.23, time) * (1 - smooth(1.25, lifetime, time))
        let heading = pose.heading.x
        for index in 0..<30 {
            let angle = noise(pose.seed + index) * .pi * 2
            let distance = pose.cell * noise(pose.seed + index + 31) * 0.85
            let x = pose.ground.x + cos(angle) * distance + heading * pose.cell * 0.18
            let y = pose.ground.y - (pose.floor + sin(angle) * distance * 0.24) * pose.stretch
            let r = pose.cell * (0.025 + noise(pose.seed + index + 62) * 0.085)
            let ry = r * 0.32 * pose.stretch
            let shape = CGRect(x: x - r, y: y - ry, width: r * 2, height: ry * 2)
            let tint = index.isMultiple(of: 3) ? Color(red: 0.149, green: 0.012, blue: 0.047)
                : Color(red: 0.396, green: 0.043, blue: 0.114)
            floor.fill(Path(ellipseIn: shape), with: .color(tint.opacity(0.65)))
            if index.isMultiple(of: 4) {
                let glint = CGRect(x: x - r * 0.55, y: y - r * 0.16 * pose.stretch,
                                   width: r * 0.7, height: r * 0.16 * pose.stretch)
                floor.fill(Path(ellipseIn: glint), with: .color(Color(red: 0.773, green: 0.239, blue: 0.29).opacity(0.3)))
            }
        }
        if let art { context.draw(Image(decorative: art.image, scale: scale), in: art.bounds) }
    }

    private static func noise(_ seed: Int) -> CGFloat {
        let value = sin(Double(seed) * 127.1 + 311.7) * 43758.5453
        return value - floor(value)
    }

    private static func smooth(_ start: Double, _ end: Double, _ value: Double) -> Double {
        let t = max(0, min(1, (value - start) / (end - start)))
        return t * t * (3 - 2 * t)
    }

    private final class TextureBox {
        let texture: MTLTexture
        init(_ texture: MTLTexture) { self.texture = texture }
    }

    @MainActor
    private final class Renderer {
        let device: MTLDevice
        let queue: MTLCommandQueue
        let loader: MTKTextureLoader
        let fragments: MTLRenderPipelineState
        let mist: MTLRenderPipelineState
        let figures = NSCache<NSString, TextureBox>()
        var surfaces = [SIMD2<Int32>: MTLTexture]()

        init?() {
            guard let gpu = BattlefieldAuraRenderer.gpu,
                  let library = BattlefieldAuraRenderer.loadLibrary("cyclops-death", on: gpu.device) else { return nil }
            func pipeline(_ vertex: String, _ fragment: String) -> MTLRenderPipelineState? {
                let descriptor = MTLRenderPipelineDescriptor()
                descriptor.vertexFunction = library.makeFunction(name: vertex)
                descriptor.fragmentFunction = library.makeFunction(name: fragment)
                BattlefieldAuraRenderer.premultipliedBlend(descriptor.colorAttachments[0]!)
                do { return try gpu.device.makeRenderPipelineState(descriptor: descriptor) }
                catch { NSLog("Could not create the Cyclops death pipeline: %@", error.localizedDescription); return nil }
            }
            guard let fragments = pipeline("fragmentVertex", "fragmentColor"),
                  let mist = pipeline("mistVertex", "mistColor") else { return nil }
            device = gpu.device
            queue = gpu.queue
            loader = MTKTextureLoader(device: device)
            self.fragments = fragments
            self.mist = mist
            figures.totalCostLimit = 32 * 1024 * 1024
        }

        func frame(_ source: CGImage, key: String, uniforms: [SIMD4<Float>], time: TimeInterval,
                   width: Int, height: Int) -> CGImage? {
            guard let figure = figure(source, key: key), let output = surface(width: width, height: height),
                  let command = queue.makeCommandBuffer() else { return nil }
            let pass = MTLRenderPassDescriptor()
            let color = pass.colorAttachments[0]!
            color.texture = output
            color.loadAction = .clear
            color.storeAction = .store
            color.clearColor = MTLClearColorMake(0, 0, 0, 0)
            guard let encoder = command.makeRenderCommandEncoder(descriptor: pass) else { return nil }
            uniforms.withUnsafeBytes { bytes in
                encoder.setVertexBytes(bytes.baseAddress!, length: bytes.count, index: 0)
                encoder.setFragmentBytes(bytes.baseAddress!, length: bytes.count, index: 0)
            }
            if time < 0.85 {
                encoder.setRenderPipelineState(mist)
                encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6)
            }
            encoder.setRenderPipelineState(fragments)
            encoder.setFragmentTexture(figure, index: 0)
            encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6, instanceCount: 64 * 80)
            encoder.endEncoding()
            if !device.hasUnifiedMemory {
                guard let sync = command.makeBlitCommandEncoder() else { return nil }
                sync.synchronize(resource: output)
                sync.endEncoding()
            }
            command.commit()
            command.waitUntilCompleted()
            return command.status == .completed ? BattlefieldAuraRenderer.read(output) : nil
        }

        private func figure(_ source: CGImage, key: String) -> MTLTexture? {
            let key = key as NSString
            if let cached = figures.object(forKey: key) { return cached.texture }
            guard let texture = try? loader.newTexture(cgImage: source, options: [.SRGB: false]) else { return nil }
            figures.setObject(TextureBox(texture), forKey: key, cost: texture.allocatedSize)
            return texture
        }

        private func surface(width: Int, height: Int) -> MTLTexture? {
            let key = SIMD2(Int32(width), Int32(height))
            if let cached = surfaces[key] { return cached }
            let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: width,
                                                                       height: height, mipmapped: false)
            descriptor.usage = .renderTarget
            descriptor.storageMode = device.hasUnifiedMemory ? .shared : .managed
            guard let output = device.makeTexture(descriptor: descriptor) else { return nil }
            if surfaces.count >= 8, let oldest = surfaces.keys.first { surfaces.removeValue(forKey: oldest) }
            surfaces[key] = output
            return output
        }
    }
}
