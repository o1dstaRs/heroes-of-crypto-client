import Foundation
import Metal

extension SkirmishSmoke {
    /// The Mac compiles the browser's mesh programs at runtime, all in one library, so one bad conversion would drop every
    /// mesh effect in silence. Every program must build a pipeline, the Tsar Cannon's muzzle gas must leave its bore, and
    /// the Whirlpool must fill its waterline and drain to nothing.
    @MainActor
    static func checkEffectMeshes() throws {
        let gpu = try BattlefieldAuraRenderer.gpu.unwrap("no Metal device for the effect meshes")
        let library = try BattlefieldAuraRenderer.loadLibrary("effect-meshes", on: gpu.device)
            .unwrap("the browser's mesh programs did not compile to Metal")
        let programs = library.functionNames.compactMap { name in
            name.hasPrefix("meshVertex") ? Int(name.dropFirst("meshVertex".count)) : nil
        }
        try require(programs.contains(BattleCannonGas.program), "the cannon's gas is not a mesh program")
        var pipelines = [Int: MTLRenderPipelineState]()
        for program in programs {
            let descriptor = MTLRenderPipelineDescriptor()
            descriptor.vertexFunction = library.makeFunction(name: "meshVertex\(program)")
            descriptor.fragmentFunction = library.makeFunction(name: "meshFragment\(program)")
            BattlefieldAuraRenderer.premultipliedBlend(descriptor.colorAttachments[0]!)
            pipelines[program] = try gpu.device.makeRenderPipelineState(descriptor: descriptor)
        }

        // Shade the burst's own 640 x 480 rectangle, one pixel per browser pixel, with the quad the battlefield draws.
        let width = 640, height = 480
        let quad = BattleCannonGas.quad.enumerated().map { index, value in
            switch index % 4 {
            case 0: value * 2 - 1
            case 1: 1 - value * 2
            default: value
            }
        }
        func shade(_ program: Int, _ parameters: [Float]) throws -> [UInt8] {
            let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: width, height: height,
                                                                      mipmapped: false)
            descriptor.usage = .renderTarget
            descriptor.storageMode = gpu.device.hasUnifiedMemory ? .shared : .managed
            let output = try gpu.device.makeTexture(descriptor: descriptor).unwrap("no render target for program \(program)")
            let pass = MTLRenderPassDescriptor()
            pass.colorAttachments[0].texture = output
            pass.colorAttachments[0].loadAction = .clear
            pass.colorAttachments[0].storeAction = .store
            pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0)
            let command = try gpu.queue.makeCommandBuffer().unwrap("no command buffer for program \(program)")
            let encoder = try command.makeRenderCommandEncoder(descriptor: pass).unwrap("no encoder for program \(program)")
            encoder.setRenderPipelineState(try pipelines[program].unwrap("missing mesh program \(program)"))
            quad.withUnsafeBytes { encoder.setVertexBytes($0.baseAddress!, length: $0.count, index: 0) }
            let uniforms: [Float] = [1, 1, 1, 1] + parameters
            uniforms.withUnsafeBytes { encoder.setFragmentBytes($0.baseAddress!, length: $0.count, index: 0) }
            encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: quad.count / 4)
            encoder.endEncoding()
            if !gpu.device.hasUnifiedMemory, let sync = command.makeBlitCommandEncoder() {
                sync.synchronize(resource: output)
                sync.endEncoding()
            }
            command.commit()
            command.waitUntilCompleted()
            var pixels = [UInt8](repeating: 0, count: width * height * 4)
            output.getBytes(&pixels, bytesPerRow: width * 4, from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0)
            return pixels
        }
        func gas(kind: Float, age: Float) throws -> [UInt8] { try shade(BattleCannonGas.program, [age, 1.618, kind]) }
        func alpha(_ pixels: [UInt8], x: Range<Int>, y: Range<Int>) -> Int {
            y.reduce(0) { sum, row in x.reduce(sum) { $0 + Int(pixels[(row * width + $1) * 4 + 3]) } }
        }
        // The shot's pivot sits on the bore at (70, 240): its gas and flash billow ahead of it, not back over the breech.
        let shot = try gas(kind: 0, age: 0.05)
        let ahead = alpha(shot, x: 70..<200, y: 200..<280), behind = alpha(shot, x: 0..<60, y: 200..<280)
        try require(alpha(shot, x: 80..<120, y: 230..<250) > 40 * 20 * 60 && ahead > behind * 3,
                    "the cannon's muzzle gas must billow forward from its bore (ahead \(ahead), behind \(behind))")
        // A hit throws sparks around the hull pivot at (300, 240), and both bursts are gone after their lifetimes.
        let hit = try gas(kind: 1, age: 0.05)
        try require(alpha(hit, x: 200..<400, y: 140..<340) > 0, "a hit on the cannon raised no sparks")
        try require(alpha(try gas(kind: 0, age: 1.2), x: 0..<width, y: 0..<height) == 0 &&
                    alpha(try gas(kind: 1, age: 0.7), x: 0..<width, y: 0..<height) == 0,
                    "the cannon's engine bursts must fade out within their lifetimes")

        // The settled Whirlpool: water from rim to eye, dry stone at the corners, nothing over the far side of its
        // creature. `uTime`, `uOpen`, `uDrain`, `uScale`, `uFront`; the mesh spans 1.25 pool radii each way.
        func water(drain: Float = 0, front: Float = 0) throws -> [UInt8] { try shade(6, [8, 1, drain, 1, front]) }
        let pool = try water(), lap = try water(front: 1)
        let across = 220..<420, down = 170..<310
        try require(alpha(pool, x: across, y: down) > across.count * down.count * 230 && alpha(pool, x: 0..<40, y: 0..<30) == 0,
                    "the Whirlpool must fill its waterline and leave the stone around it dry")
        try require(alpha(lap, x: 0..<width, y: 0..<height / 2) == 0 && alpha(lap, x: across, y: 330..<400) > 0,
                    "the Whirlpool must lap over the creature's feet, and only there")
        let whole = alpha(pool, x: 0..<width, y: 0..<height)
        let left = [0.5, 0.8, 1].map { alpha(try! water(drain: $0), x: 0..<width, y: 0..<height) }
        try require(whole > left[0] && left[0] > left[1] && left[1] > 0 && left[2] == 0, "the Whirlpool must drain to nothing (\(left))")
        // Its splash throws water up from the near rim, and is over within the cast's own time.
        func spray(_ time: Float) throws -> Int {
            alpha(try shade(7, [time, min(1, time / 0.6), 0, 0.76, 0.5, 2.52, 2.05, 0.85]), x: 0..<width, y: 0..<height)
        }
        try require(try spray(0.25) > 4 * spray(1.4), "the Whirlpool must break open with a splash")
    }
}
