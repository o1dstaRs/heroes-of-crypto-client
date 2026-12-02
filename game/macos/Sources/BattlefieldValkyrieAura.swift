import CoreGraphics
import Foundation
import JavaScriptCore

@MainActor
final class BattlefieldValkyrieAura {
    struct Layer {
        let image: CGImage
        let bounds: CGRect
    }

    private struct RibbonLayout: Equatable {
        let visible: CGRect
        let artwork: CGRect
        let scale: CGFloat
    }

    private struct Spray {
        let update: JSValue
        let seen: TimeInterval
    }

    private static let renderer = BattlefieldAuraRenderer(["bloodRibbon", "bloodDrop"],
                                                         resource: "valkyrie-aura", vertexName: "bloodVertex")
    private static let motion: (context: JSContext, makeSpray: JSValue)? = {
        guard let url = Bundle.main.url(forResource: "valkyrie-blood-frames", withExtension: "js"),
              let script = try? String(contentsOf: url, encoding: .utf8), let context = JSContext() else { return nil }
        context.evaluateScript(script)
        guard context.exception == nil, let makeSpray = context.objectForKeyedSubscript("hocMakeValkyrieSpray"),
              !makeSpray.isUndefined else { return nil }
        return (context, makeSpray)
    }()

    private var ribbons: [(layout: RibbonLayout, mesh: BattlefieldAuraRenderer.Mesh)] = []
    private var sprays: [Int: Spray] = [:]
    private var reset: Date?

    func beginFrame(at time: TimeInterval, reset: Date?) {
        if let reset, self.reset != reset {
            sprays.removeAll()
            self.reset = reset
        }
        sprays = sprays.filter { time >= $0.value.seen && time - $0.value.seen <= 5 }
    }

    func frame(owner: Int, area: CGRect, board: CGRect, projection: BattlefieldProjection, time: TimeInterval,
               opacity: Double, scale: CGFloat, reduceMotion: Bool) -> [Layer]? {
        let visible = area.intersection(board)
        guard let renderer = Self.renderer, opacity > 0, !visible.isEmpty else { return nil }
        let layout = RibbonLayout(visible: visible, artwork: projection.artworkRect, scale: max(1, scale))
        guard let ribbon = ribbon(for: layout, projection: projection, renderer: renderer) else { return nil }
        let perimeter = Float(2 * (visible.width + visible.height))
        var uniforms = [SIMD4(Float(time), perimeter, Float(min(1, opacity)), Float(min(1, opacity * 1.25)))]
        var targets: [BattlefieldAuraRenderer.Target] = [.init(mesh: ribbon, layers: [.init(material: 0, vertices: 0..<ribbon.count)])]
        if !reduceMotion, let rendered = spray(for: owner, around: visible, narrowing: board.minX, at: time,
                                              projection: projection, scale: layout.scale, renderer: renderer) {
            uniforms += rendered.materials
            targets.append(rendered.target)
        }
        return renderer.images(targets, uniforms: uniforms).map { frames in
            zip(frames, targets).map { Layer(image: $0.0, bounds: $0.1.mesh.bounds) }
        }
    }

    private func ribbon(for layout: RibbonLayout, projection: BattlefieldProjection,
                        renderer: BattlefieldAuraRenderer) -> BattlefieldAuraRenderer.Mesh? {
        if let index = ribbons.firstIndex(where: { $0.layout == layout }) {
            let cached = ribbons.remove(at: index)
            ribbons.append(cached)
            return cached.mesh
        }
        let vertices = BattlefieldAuraRenderer.rimVertices(layout.visible, projection: projection)
        guard let mesh = renderer.mesh(vertices, scale: layout.scale) else { return nil }
        if ribbons.count >= 8 { ribbons.removeFirst() }
        ribbons.append((layout, mesh))
        return mesh
    }

    private func spray(for owner: Int, around visible: CGRect, narrowing: CGFloat, at time: TimeInterval,
                       projection: BattlefieldProjection, scale: CGFloat, renderer: BattlefieldAuraRenderer)
        -> (target: BattlefieldAuraRenderer.Target, materials: [SIMD4<Float>])? {
        guard let (context, makeSpray) = Self.motion,
              let update = sprays[owner]?.update ?? makeSpray.call(withArguments: []),
              let frame = update.call(withArguments: [visible.minX, visible.minY, visible.maxX, visible.maxY, time, narrowing]),
              context.exception == nil else { return nil }
        sprays[owner] = Spray(update: update, seen: time)
        guard let js = context.jsGlobalContextRef, let ref = frame.jsValueRef,
              let object = JSValueToObject(js, ref, nil) else { return nil }
        let count = JSObjectGetTypedArrayLength(js, object, nil)
        guard count > 0, count.isMultiple(of: 12), let bytes = JSObjectGetTypedArrayBytesPtr(js, object, nil) else { return nil }
        let data = UnsafeBufferPointer(start: bytes.assumingMemoryBound(to: Float.self), count: count)

        let origin = Float(projection.point(x: 0, y: 0).y)
        let width = Float(projection.screenCellWidth), height = Float(projection.screenCellHeight)
        let uvs: [SIMD2<Float>] = [SIMD2(-1, -1), SIMD2(1, -1), SIMD2(1, 1), SIMD2(-1, 1)]
        let triangles = [0, 1, 2, 0, 2, 3]
        var vertices: [BattlefieldAuraRenderer.Vertex] = []
        var materials: [SIMD4<Float>] = []
        var layers: [BattlefieldAuraRenderer.Layer] = []
        vertices.reserveCapacity(count / 2)
        for offset in stride(from: 0, to: count, by: 12) {
            let start = vertices.count
            for corner in triangles {
                let x = data[offset + corner * 2] * width
                let y = origin - data[offset + corner * 2 + 1] * height
                vertices.append(.init(position: SIMD2(x, y), uv: uvs[corner]))
            }
            materials.append(SIMD4(data[offset + 8], data[offset + 9], data[offset + 10], data[offset + 11]))
            layers.append(.init(material: 1, vertices: start..<vertices.count, parameter: Float(materials.count)))
        }
        guard let mesh = renderer.mesh(vertices, scale: scale) else { return nil }
        return (.init(mesh: mesh, layers: layers), materials)
    }
}
