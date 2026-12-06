import Metal
import SwiftUI

/// Draws the Pixi meshes of web effects with Metal: shaded meshes run the browser's own GLSL programs, which the
/// bundler converts, and textured planes sample an atlas frame on their deformed grid.
@MainActor
enum BattleEffectMeshes {
    private static let renderer = Renderer()

    /// `vertices` interleaves each triangle vertex's attributes; the first two floats are its local position.
    static func draw(program: Int, tint: UInt32, uniforms: ArraySlice<Float>, stride: Int, vertices: ArraySlice<Float>,
                     transform: CGAffineTransform, in context: GraphicsContext) {
        guard let renderer, let pipeline = renderer.pipeline("meshVertex\(program)", "meshFragment\(program)") else { return }
        // Pixi passes the mesh tint as `uColor`; the Canvas applies the node's alpha and blend mode.
        render(stride: stride, vertices: vertices, transform: transform, in: context) { data, count, width, height in
            renderer.image(pipeline: pipeline, fragmentBytes: color(tint) + uniforms, vertices: data, count: count,
                           width: width, height: height)
        }
    }

    /// `vertices` holds x, y, u, v for each triangle vertex; the UVs span the frame image.
    static func drawTextured(_ frame: CGImage, key: String, tint: UInt32, vertices: ArraySlice<Float>,
                             transform: CGAffineTransform, in context: GraphicsContext) {
        guard let renderer, let pipeline = renderer.pipeline("texturedVertex", "texturedFragment"),
              let texture = renderer.texture(frame, key: key) else { return }
        render(stride: 4, vertices: vertices, transform: transform, in: context) { data, count, width, height in
            renderer.image(pipeline: pipeline, fragmentBytes: color(tint), vertices: data, count: count,
                           width: width, height: height, texture: texture)
        }
    }

    private static func color(_ tint: UInt32) -> [Float] {
        [Float((tint >> 16) & 255) / 255, Float((tint >> 8) & 255) / 255, Float(tint & 255) / 255, 1]
    }

    /// Projects the triangles onto a render target that covers them on screen, then draws the result in place.
    private static func render(stride: Int, vertices: ArraySlice<Float>, transform: CGAffineTransform,
                               in context: GraphicsContext,
                               image: ([Float], Int, Int, Int) -> CGImage?) {
        guard stride >= 2 else { return }
        let count = vertices.count / stride
        guard count >= 3 else { return }
        var data = Array(vertices)
        var bounds = CGRect.null
        for vertex in 0..<count {
            let point = CGPoint(x: CGFloat(data[vertex * stride]), y: CGFloat(data[vertex * stride + 1])).applying(transform)
            data[vertex * stride] = Float(point.x)
            data[vertex * stride + 1] = Float(point.y)
            bounds = bounds.union(CGRect(origin: point, size: .zero))
        }
        bounds = bounds.intersection(context.clipBoundingRect).integral
        guard !bounds.isNull, bounds.width >= 1, bounds.height >= 1 else { return }
        let scale = min(context.environment.displayScale, 2048 / max(bounds.width, bounds.height))
        // Whole 64-pixel tiles let moving geometry reuse a few render targets.
        let width = Int(ceil(bounds.width * scale / 64)) * 64, height = Int(ceil(bounds.height * scale / 64)) * 64
        bounds.size = CGSize(width: CGFloat(width) / scale, height: CGFloat(height) / scale)
        for vertex in 0..<count {
            let x = CGFloat(data[vertex * stride]), y = CGFloat(data[vertex * stride + 1])
            data[vertex * stride] = Float((x - bounds.minX) / bounds.width * 2 - 1)
            data[vertex * stride + 1] = Float(1 - (y - bounds.minY) / bounds.height * 2)
        }
        guard let output = image(data, count, width, height) else { return }
        context.draw(Image(decorative: output, scale: scale), in: bounds)
    }

    private final class TextureBox {
        let texture: MTLTexture
        init(_ texture: MTLTexture) { self.texture = texture }
    }

    @MainActor
    private final class Renderer {
        let device: MTLDevice
        let queue: MTLCommandQueue
        let library: MTLLibrary
        var pipelines: [String: MTLRenderPipelineState] = [:]
        var surfaces: [SIMD2<Int32>: MTLTexture] = [:]
        let textures = NSCache<NSString, TextureBox>()

        init?() {
            guard let gpu = BattlefieldAuraRenderer.gpu,
                  let library = BattlefieldAuraRenderer.loadLibrary("effect-meshes", on: gpu.device) else { return nil }
            device = gpu.device
            queue = gpu.queue
            self.library = library
            textures.totalCostLimit = 48 * 1024 * 1024
        }

        func image(pipeline: MTLRenderPipelineState, fragmentBytes: [Float], vertices: [Float], count: Int,
                   width: Int, height: Int, texture: MTLTexture? = nil) -> CGImage? {
            guard let output = surface(width: width, height: height), let command = queue.makeCommandBuffer() else { return nil }
            let pass = MTLRenderPassDescriptor()
            let color = pass.colorAttachments[0]!
            color.texture = output
            color.loadAction = .clear
            color.storeAction = .store
            color.clearColor = MTLClearColorMake(0, 0, 0, 0)
            guard let encoder = command.makeRenderCommandEncoder(descriptor: pass) else { return nil }
            encoder.setRenderPipelineState(pipeline)
            let length = vertices.count * MemoryLayout<Float>.stride
            if length <= 4096 {
                vertices.withUnsafeBytes { encoder.setVertexBytes($0.baseAddress!, length: length, index: 0) }
            } else {
                guard let buffer = device.makeBuffer(bytes: vertices, length: length, options: .storageModeShared) else {
                    encoder.endEncoding()
                    return nil
                }
                encoder.setVertexBuffer(buffer, offset: 0, index: 0)
            }
            fragmentBytes.withUnsafeBytes { encoder.setFragmentBytes($0.baseAddress!, length: $0.count, index: 0) }
            if let texture { encoder.setFragmentTexture(texture, index: 0) }
            encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: count)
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

        func pipeline(_ vertexName: String, _ fragmentName: String) -> MTLRenderPipelineState? {
            if let cached = pipelines[fragmentName] { return cached }
            guard let vertex = library.makeFunction(name: vertexName),
                  let fragment = library.makeFunction(name: fragmentName) else { return nil }
            let descriptor = MTLRenderPipelineDescriptor()
            descriptor.vertexFunction = vertex
            descriptor.fragmentFunction = fragment
            BattlefieldAuraRenderer.premultipliedBlend(descriptor.colorAttachments[0]!)
            do {
                let state = try device.makeRenderPipelineState(descriptor: descriptor)
                pipelines[fragmentName] = state
                return state
            } catch {
                NSLog("Could not create the effect mesh program %@: %@", fragmentName, error.localizedDescription)
                return nil
            }
        }

        /// Uploads a frame as premultiplied RGBA, the form the premultiplied blend expects.
        func texture(_ image: CGImage, key: String) -> MTLTexture? {
            if let cached = textures.object(forKey: key as NSString) { return cached.texture }
            let width = image.width, height = image.height, rowBytes = width * 4
            var pixels = [UInt8](repeating: 0, count: rowBytes * height)
            let drawn = pixels.withUnsafeMutableBytes { bytes -> Bool in
                guard let space = CGColorSpace(name: CGColorSpace.sRGB),
                      let bitmap = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8,
                                             bytesPerRow: rowBytes, space: space,
                                             bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
                bitmap.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
                return true
            }
            let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: width,
                                                                       height: height, mipmapped: false)
            descriptor.usage = .shaderRead
            guard drawn, let texture = device.makeTexture(descriptor: descriptor) else { return nil }
            texture.replace(region: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0, withBytes: pixels, bytesPerRow: rowBytes)
            textures.setObject(TextureBox(texture), forKey: key as NSString, cost: pixels.count)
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
            if surfaces.count >= 16, let oldest = surfaces.keys.first { surfaces.removeValue(forKey: oldest) }
            surfaces[key] = output
            return output
        }
    }
}
