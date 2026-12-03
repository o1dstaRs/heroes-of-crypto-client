import CoreGraphics
import Foundation
import ImageIO
import JavaScriptCore
import Metal
import OSLog

struct BattleVineRules: Decodable, Sendable {
    struct AimStyle: Decodable, Sendable {
        let openFill, openStroke, openEnd: UInt32
        let blockedFill, blockedStroke, blockedEnd: UInt32
        let strokeWidth, strokeAlpha, pathAlpha, endAlpha, pulseAlpha: Double
    }

    let windup, growthBase, growthPerCell: TimeInterval
    let aim: AimStyle

    static let bundled: Self? = {
        guard let url = Bundle.main.url(forResource: "vine-throw", withExtension: "json"),
              let bytes = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: bytes)
    }()

    static var windupSeconds: TimeInterval { bundled?.windup ?? 0.376 }
    static func growthSeconds(_ cells: Int) -> TimeInterval {
        if let rules = bundled { return rules.growthBase + Double(cells) * rules.growthPerCell }
        // Native playback schedules contact in wall time. The web spends four wall seconds per VineLayer second.
        return (0.22 + Double(cells) * 0.065) / (1.4 * 1.5 * 0.25)
    }
}

/// Runs the actual web VineLayer against the native board, using the web fragment materials in Metal.
@MainActor
final class BattleVineEffects {
    struct Lane {
        let cells: [Cell]
        let blocked: Bool
    }

    struct Frame {
        struct Layer {
            let image: CGImage
            let bounds: CGRect
            let additive: Bool
        }
        let geometry: [Float]
        let layers: [Layer]
        let origin: CGPoint
    }

    private struct Runtime {
        let context: JSContext
        let api: JSValue

        func floats(_ value: JSValue?) -> [Float] {
            guard let object = value?.jsValueRef else { return [] }
            let length = JSObjectGetTypedArrayLength(context.jsGlobalContextRef, object, nil)
            guard length > 0, let bytes = JSObjectGetTypedArrayBytesPtr(context.jsGlobalContextRef, object, nil) else { return [] }
            return Array(UnsafeBufferPointer(start: bytes.assumingMemoryBound(to: Float.self), count: length))
        }
    }

    private struct Batch {
        var vertices = [BattlefieldAuraRenderer.Vertex]()
        var layers = [BattlefieldAuraRenderer.Layer]()
        var uniforms = [SIMD4<Float>]()
    }

    private static let graphics: (BattlefieldAuraRenderer, MTLTexture)? = {
        guard let gpu = BattlefieldAuraRenderer.gpu,
              let renderer = BattlefieldAuraRenderer(["vineBark", "vineParticle"], resource: "vine-throw", vertexName: "vineVertex"),
              let url = Bundle.main.url(forResource: "trent-vine", withExtension: "webp"),
              let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let art = CGImageSourceCreateImageAtIndex(source, 0, nil),
              let texture = loadArt(art, device: gpu.device) else { return nil }
        return (renderer, texture)
    }()
    private static let aimRuntime = loadRuntime()
    private static let logger = Logger(subsystem: "io.heroesofcrypto.skirmish", category: "vine-throw")
    private var runtime: Runtime?
    private var prepared = false
    private var lastReset: Date?
    private var scheduledPlayback: Date?
    private var projectionBounds: CGRect?
    private(set) var isVisible = false

    static func aim(from origin: Cell, to target: Cell, blockers: [Cell] = []) -> Lane? {
        lane(from: origin, to: target, blockers: blockers, runtime: aimRuntime)
    }

    func prepare() {
        guard !prepared else { return }
        prepared = true
        runtime = Self.loadRuntime()
        _ = Self.graphics
    }

    private static func lane(from origin: Cell, to target: Cell, blockers: [Cell], runtime: Runtime?) -> Lane? {
        guard let route = runtime?.api.invokeMethod("aim", withArguments: [
            coordinates(origin), coordinates(target), blockers.map(coordinates)
        ]), let cells = route.forProperty("cells")?.toArray() as? [[String: NSNumber]] else { return nil }
        return Lane(cells: cells.compactMap { entry in
            guard let x = entry["x"], let y = entry["y"] else { return nil }
            return Cell(x: x.int32Value, y: y.int32Value)
        }, blocked: route.forProperty("blocked")?.toBool() ?? false)
    }

    func frame(tiles: [BattleTerrainTile], playback: BattlePlayback, projection: BattlefieldProjection,
               now: Date, scale: CGFloat, reduceMotion: Bool) -> Frame? {
        let reset = playback.resetsCombatCues ? playback.started : nil
        let wantsCast = !playback.vineCasts.isEmpty && scheduledPlayback != playback.started
        guard !tiles.isEmpty || wantsCast || isVisible else { return nil }
        prepare()
        guard let runtime else { return nil }
        if projectionBounds == nil || (reset != nil && lastReset != reset) {
            lastReset = reset ?? lastReset
            scheduledPlayback = nil
            let texture = Self.graphics?.1
            runtime.api.invokeMethod("resetVines", withArguments: [texture?.width ?? 0, texture?.height ?? 0])
        }
        let bounds = projection.artworkRect
        // Build the rope in the web renderer's world units before applying the board's vertical scale.
        let aspect = max(0.001, projection.screenCellHeight / max(0.001, projection.screenCellWidth))
        if projectionBounds?.size != bounds.size {
            projectionBounds = bounds
            var cells = [[String: Any]]()
            cells.reserveCapacity(256)
            for x in 0..<16 {
                for y in 0..<16 {
                    let cell = Cell(x: Int32(x), y: Int32(y))
                    let metrics = projection.terrainMetrics(cell)
                    let quad = projection.quad(centerX: CGFloat(x) + 0.5, centerY: CGFloat(y) + 0.5,
                                               width: 0.76, height: 0.76)
                    let points = [quad.bottomLeft, quad.bottomRight, quad.topRight, quad.topLeft].flatMap {
                        [Double($0.x - bounds.minX), Double((bounds.minY - $0.y) / aspect)]
                    }
                    cells.append(["cell": Self.coordinates(cell), "x": metrics.center.x - bounds.minX,
                                  "y": (bounds.minY - metrics.center.y) / aspect, "cellSize": metrics.cellSize,
                                  "cellPoints": points])
                }
            }
            runtime.api.invokeMethod("updateProjection", withArguments: [cells])
        }

        var covers = [[String: Any]]()
        if scheduledPlayback != playback.started {
            scheduledPlayback = playback.started
            let rooted = Set(tiles.map(\.cell))
            for cast in playback.vineCasts {
                let lane = Self.lane(from: cast.origin, to: cast.target, blockers: [], runtime: runtime)?.cells ?? []
                let covered = lane.filter(rooted.contains)
                if !covered.isEmpty {
                    covers.append(["origin": Self.coordinates(cast.origin), "cells": covered.map(Self.coordinates),
                                   "releases": (reduceMotion ? now : cast.release).timeIntervalSinceReferenceDate])
                }
            }
        }

        let cells = tiles.map { ["x": Int($0.cell.x), "y": Int($0.cell.y), "l": $0.laps] }
        guard let result = runtime.api.invokeMethod("frame", withArguments: [
            now.timeIntervalSinceReferenceDate, cells, covers, projection.screenCellWidth, reduceMotion, aspect
        ]) else { return nil }
        isVisible = result.forProperty("active")?.toBool() ?? false
        let geometry = runtime.floats(result.forProperty("geometry"))
        let meshes = runtime.floats(result.forProperty("meshes"))
        let layers = Self.render(meshes, scale: scale)
        return Frame(geometry: geometry, layers: layers, origin: bounds.origin)
    }

    private static func coordinates(_ cell: Cell) -> [String: Int] {
        ["x": Int(cell.x), "y": Int(cell.y)]
    }

    private static func loadRuntime() -> Runtime? {
        guard let url = Bundle.main.url(forResource: "vine-throw", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8), let context = JSContext() else { return nil }
        context.exceptionHandler = { _, error in
            if let message = error?.toString() { logger.error("\(message, privacy: .public)") }
        }
        context.evaluateScript(source)
        guard let api = context.objectForKeyedSubscript("vineEffects"), api.isObject else { return nil }
        return Runtime(context: context, api: api)
    }

    private static func loadArt(_ art: CGImage, device: MTLDevice) -> MTLTexture? {
        let width = art.width
        let height = art.height
        let bitmap = CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let drawing = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                      bytesPerRow: width * 4, space: space, bitmapInfo: bitmap),
              let pixels = drawing.data else { return nil }
        drawing.draw(art, in: CGRect(x: 0, y: 0, width: width, height: height))
        let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: width, height: height,
                                                                   mipmapped: false)
        descriptor.storageMode = device.hasUnifiedMemory ? .shared : .managed
        descriptor.usage = .shaderRead
        guard let texture = device.makeTexture(descriptor: descriptor) else { return nil }
        texture.replace(region: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0, withBytes: pixels, bytesPerRow: width * 4)
        return texture
    }

    private static func render(_ list: [Float], scale: CGFloat) -> [Frame.Layer] {
        guard !list.isEmpty, let (renderer, texture) = graphics else { return [] }
        var batches = Array(repeating: Batch(), count: 3)
        var offset = 0
        while offset + 5 < list.count {
            let type = Int(list[offset])
            let count = Int(list[offset + 5])
            let begin = offset + 6
            let end = begin + count * 4
            guard batches.indices.contains(type), count > 0, end <= list.count else { return [] }
            let first = batches[type].vertices.count
            for index in stride(from: begin, to: end, by: 4) {
                batches[type].vertices.append(.init(position: SIMD2(list[index], list[index + 1]),
                                                    uv: SIMD2(list[index + 2], list[index + 3])))
            }
            let parameter = Float(batches[type].uniforms.count)
            batches[type].uniforms.append(SIMD4(list[offset + 1], list[offset + 2], list[offset + 3], list[offset + 4]))
            batches[type].layers.append(.init(material: type == 0 ? 0 : 1, vertices: first..<(first + count),
                                               parameter: parameter))
            offset = end
        }
        return batches.enumerated().compactMap { type, batch in
            guard let mesh = renderer.mesh(batch.vertices, scale: scale),
                  let image = renderer.images([.init(mesh: mesh, layers: batch.layers)], uniforms: batch.uniforms,
                                              texture: texture)?.first else { return nil }
            return Frame.Layer(image: image, bounds: mesh.bounds, additive: type == 2)
        }
    }
}
