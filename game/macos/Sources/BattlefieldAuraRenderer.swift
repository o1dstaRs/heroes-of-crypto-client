import CoreGraphics
import Foundation
import Metal
import Observation

/// Draw premultiplied aura meshes at the canvas's pixel density so their soft edges and dust stay sharp.
@MainActor
final class BattlefieldAuraRenderer {
    @Observable
    final class StillFrames {
        var revision = 0
    }

    static let stillFrames = StillFrames()

    struct Vertex {
        let position: SIMD2<Float>
        let uv: SIMD2<Float>
    }

    struct Mesh {
        let bounds: CGRect
        let count: Int
        fileprivate let vertices: MTLBuffer
        fileprivate let output: MTLTexture
    }

    struct Layer {
        let material: Int
        let vertices: Range<Int>
        var parameter: Float = 0
    }

    struct Target {
        let mesh: Mesh
        let layers: [Layer]
        var uniforms: [SIMD4<Float>]? = nil
    }

    // Callers keep the output textures reserved until this readback completes.
    private struct Readback: @unchecked Sendable {
        let texture: MTLTexture
    }

    static let gpu: (device: MTLDevice, queue: MTLCommandQueue)? = {
        guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else { return nil }
        return (device, queue)
    }()

    private static let windLibrary = gpu.flatMap { loadLibrary("wind-aura", on: $0.device) }

    static func loadLibrary(_ resource: String, on device: MTLDevice) -> MTLLibrary? {
        guard let url = Bundle.main.url(forResource: resource, withExtension: "metal"),
              let source = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        do {
            return try device.makeLibrary(source: source, options: nil)
        } catch {
            NSLog("Could not compile %@: %@", resource, error.localizedDescription)
            return nil
        }
    }

    private let device: MTLDevice
    private let queue: MTLCommandQueue
    private let materials: [MTLRenderPipelineState]
    init?(_ fragments: [String], resource: String = "wind-aura", vertexName: String = "windVertex") {
        guard let (device, queue) = Self.gpu,
              let library = resource == "wind-aura" ? Self.windLibrary : Self.loadLibrary(resource, on: device),
              let vertex = library.makeFunction(name: vertexName) else { return nil }
        let descriptor = MTLRenderPipelineDescriptor()
        descriptor.vertexFunction = vertex
        Self.premultipliedBlend(descriptor.colorAttachments[0]!)
        var materials: [MTLRenderPipelineState] = []
        for fragment in fragments {
            descriptor.fragmentFunction = library.makeFunction(name: fragment)
            guard let material = try? device.makeRenderPipelineState(descriptor: descriptor) else { return nil }
            materials.append(material)
        }
        self.device = device
        self.queue = queue
        self.materials = materials
    }

    static func premultipliedBlend(_ color: MTLRenderPipelineColorAttachmentDescriptor) {
        color.pixelFormat = .rgba8Unorm
        color.isBlendingEnabled = true
        color.sourceRGBBlendFactor = .one
        color.destinationRGBBlendFactor = .oneMinusSourceAlpha
        color.sourceAlphaBlendFactor = .one
        color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
    }

    static func fieldVertices(area: CGRect, visible: CGRect, projection: BattlefieldProjection, steps: Int = 16) -> [Vertex] {
        // Retain full-field UVs at a clipped board edge.
        let rowWidth = steps + 1
        let plane = (0...steps).flatMap { row in
            (0...steps).map { column in
                let x = visible.minX + visible.width * CGFloat(column) / CGFloat(steps)
                let y = visible.maxY - visible.height * CGFloat(row) / CGFloat(steps)
                let point = projection.point(x: x, y: y)
                return Vertex(position: SIMD2(Float(point.x), Float(point.y)),
                              uv: SIMD2(Float((x - area.minX) / area.width), Float((area.maxY - y) / area.height)))
            }
        }
        var vertices: [Vertex] = []
        vertices.reserveCapacity(steps * steps * 6)
        for row in 0..<steps {
            for column in 0..<steps {
                let a = row * rowWidth + column
                let b = a + rowWidth
                vertices += [plane[a], plane[b], plane[a + 1], plane[a + 1], plane[b], plane[b + 1]]
            }
        }
        return vertices
    }

    static func rimVertices(_ visible: CGRect, projection: BattlefieldProjection) -> [Vertex] {
        func vertex(_ x: CGFloat, _ y: CGFloat, _ u: CGFloat, _ v: CGFloat) -> Vertex {
            let point = projection.point(x: x, y: y)
            return .init(position: SIMD2(Float(point.x), Float(point.y)), uv: SIMD2(Float(u), Float(v)))
        }

        // The border's UV measures distance around the clipped range, in board cells.
        let corners = [CGPoint(x: visible.minX, y: visible.minY), CGPoint(x: visible.maxX, y: visible.minY),
                       CGPoint(x: visible.maxX, y: visible.maxY), CGPoint(x: visible.minX, y: visible.maxY)]
        var vertices: [Vertex] = []
        var arc: CGFloat = 0
        for edge in corners.indices {
            let p = corners[edge]
            let q = corners[(edge + 1) % corners.count]
            let dx = q.x - p.x
            let dy = q.y - p.y
            let length = hypot(dx, dy)
            let divisions = Int(ceil(length * 16))
            let ribbon = (0...divisions).flatMap { index in
                let fraction = CGFloat(index) / CGFloat(divisions)
                return [-1.0, 1.0].map { side in
                    vertex(p.x + dx * fraction - dy / length * 0.42 * side,
                           p.y + dy * fraction + dx / length * 0.42 * side, arc + length * fraction, side)
                }
            }
            for index in 0..<divisions {
                let a = 2 * index
                vertices += [ribbon[a], ribbon[a + 1], ribbon[a + 2], ribbon[a + 1], ribbon[a + 3], ribbon[a + 2]]
            }
            arc += length
        }

        return vertices
    }

    func mesh(_ vertices: [Vertex], scale: CGFloat) -> Mesh? {
        let bounds = vertices.reduce(CGRect.null) { bounds, vertex in
            bounds.union(CGRect(x: CGFloat(vertex.position.x), y: CGFloat(vertex.position.y), width: 0, height: 0))
        }.integral
        guard !bounds.isNull, !bounds.isEmpty else { return nil }
        let origin = SIMD2(Float(bounds.minX), Float(bounds.minY))
        let size = SIMD2(Float(bounds.width), Float(bounds.height))
        let normalized = vertices.map { vertex in
            let p = (vertex.position - origin) / size
            return Vertex(position: SIMD2(p.x * 2 - 1, 1 - p.y * 2), uv: vertex.uv)
        }
        guard let buffer = device.makeBuffer(bytes: normalized, length: normalized.count * MemoryLayout<Vertex>.stride),
              let output = makeOutput(width: Int(ceil(bounds.width * scale)),
                                      height: Int(ceil(bounds.height * scale))) else { return nil }
        return Mesh(bounds: bounds, count: normalized.count, vertices: buffer, output: output)
    }

    func separateOutput(for mesh: Mesh) -> Mesh? {
        guard let output = makeOutput(width: mesh.output.width, height: mesh.output.height) else { return nil }
        return Mesh(bounds: mesh.bounds, count: mesh.count, vertices: mesh.vertices, output: output)
    }

    private func makeOutput(width: Int, height: Int) -> MTLTexture? {
        let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: width, height: height,
                                                                  mipmapped: false)
        descriptor.usage = .renderTarget
        descriptor.storageMode = device.hasUnifiedMemory ? .shared : .managed
        return device.makeTexture(descriptor: descriptor)
    }

    func completedImage(_ mesh: Mesh, layers: [Range<Int>], uniforms: SIMD4<Float>, direction: Float) async -> CGImage? {
        let passes = layers.prefix(materials.count).enumerated().map {
            Layer(material: $0.offset, vertices: $0.element, parameter: direction)
        }
        let target = Target(mesh: mesh, layers: passes)
        return await completedImages([target], uniforms: [uniforms])?.first
    }

    func completedImages(_ targets: [Target], uniforms: [SIMD4<Float>], texture: MTLTexture? = nil) async -> [CGImage]? {
        guard let command = command(for: targets, uniforms: uniforms, texture: texture) else { return nil }
        let outputs = targets.map { Readback(texture: $0.mesh.output) }
        return await withCheckedContinuation { continuation in
            command.addCompletedHandler { @Sendable completed in
                guard completed.status == .completed else {
                    continuation.resume(returning: nil)
                    return
                }
                let images = outputs.compactMap { Self.read($0.texture) }
                continuation.resume(returning: images.count == outputs.count ? images : nil)
            }
            command.commit()
        }
    }

    func volumeTexture(bytes: Data, size: Int) -> MTLTexture? {
        guard size > 0, bytes.count == size * size * size else { return nil }
        let descriptor = MTLTextureDescriptor()
        descriptor.textureType = .type3D
        descriptor.pixelFormat = .r8Unorm
        descriptor.width = size
        descriptor.height = size
        descriptor.depth = size
        descriptor.usage = .shaderRead
        descriptor.storageMode = device.hasUnifiedMemory ? .shared : .managed
        guard let texture = device.makeTexture(descriptor: descriptor) else { return nil }
        bytes.withUnsafeBytes {
            texture.replace(region: MTLRegionMake3D(0, 0, 0, size, size, size), mipmapLevel: 0, slice: 0,
                            withBytes: $0.baseAddress!, bytesPerRow: size, bytesPerImage: size * size)
        }
        return texture
    }

    func images(_ targets: [Target], uniforms: [SIMD4<Float>] = [], texture: MTLTexture? = nil) -> [CGImage]? {
        guard let command = command(for: targets, uniforms: uniforms, texture: texture) else { return nil }
        command.commit()
        command.waitUntilCompleted()
        guard command.status == .completed else { return nil }
        var frames: [CGImage] = []
        for target in targets {
            guard let frame = Self.read(target.mesh.output) else { return nil }
            frames.append(frame)
        }
        return frames
    }

    private func command(for targets: [Target], uniforms: [SIMD4<Float>], texture: MTLTexture?) -> MTLCommandBuffer? {
        guard let command = queue.makeCommandBuffer() else { return nil }
        for target in targets {
            guard encode(target, in: command, uniforms: target.uniforms ?? uniforms, texture: texture) else { return nil }
        }
        if !device.hasUnifiedMemory {
            guard let sync = command.makeBlitCommandEncoder() else { return nil }
            for target in targets { sync.synchronize(resource: target.mesh.output) }
            sync.endEncoding()
        }
        return command
    }

    private func encode(_ target: Target, in command: MTLCommandBuffer, uniforms: [SIMD4<Float>],
                        texture: MTLTexture?) -> Bool {
        let pass = MTLRenderPassDescriptor()
        let color = pass.colorAttachments[0]!
        color.texture = target.mesh.output
        color.loadAction = .clear
        color.storeAction = .store
        color.clearColor = MTLClearColorMake(0, 0, 0, 0)
        guard let draw = command.makeRenderCommandEncoder(descriptor: pass) else { return false }
        draw.setVertexBuffer(target.mesh.vertices, offset: 0, index: 0)
        if let texture { draw.setFragmentTexture(texture, index: 0) }
        uniforms.withUnsafeBytes { draw.setFragmentBytes($0.baseAddress!, length: $0.count, index: 0) }
        for layer in target.layers {
            var parameter = layer.parameter
            draw.setFragmentBytes(&parameter, length: MemoryLayout<Float>.stride, index: 1)
            draw.setRenderPipelineState(materials[layer.material])
            draw.drawPrimitives(type: .triangle, vertexStart: layer.vertices.lowerBound, vertexCount: layer.vertices.count)
        }
        draw.endEncoding()
        return true
    }

    nonisolated static func read(_ texture: MTLTexture) -> CGImage? {
        let width = texture.width
        let height = texture.height
        let rowBytes = width * 4
        var pixels = Data(count: rowBytes * height)
        pixels.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) in
            texture.getBytes(bytes.baseAddress!, bytesPerRow: rowBytes,
                             from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0)
        }
        let alpha = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
        guard let provider = CGDataProvider(data: pixels as CFData),
              let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        return CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32,
                       bytesPerRow: rowBytes, space: colorSpace, bitmapInfo: [.byteOrder32Big, alpha],
                       provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }
}
