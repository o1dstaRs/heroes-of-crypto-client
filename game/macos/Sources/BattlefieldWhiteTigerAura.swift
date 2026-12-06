import CoreGraphics
import Foundation

/// The browser's Disguise Aura for the White Tiger: a spectral ground mist with slow reveal ripples, and a ring of
/// pawprints that land one at a time around the range. Both run the browser's own shader math (WhiteTigerPawShader),
/// green while the tiger is hidden and red once an enemy stands in range.
@MainActor
final class BattlefieldWhiteTigerAura {
    struct Frame {
        let image: CGImage
        let bounds: CGRect
    }

    private struct Key: Hashable {
        let owner: Int
        let range: CGFloat
    }

    /// The browser eases between its colours over about 160 ms and sends one ripple out when the reveal flips.
    private struct Reveal {
        var revealed: Bool
        var blend: Double
        var changed: TimeInterval
        var seen: TimeInterval
    }

    private struct Layout: Equatable {
        let area: CGRect
        let visible: CGRect
        let artwork: CGRect
        let scale: CGFloat
    }

    private final class Mesh {
        let layout: Layout
        let geometry: BattlefieldAuraRenderer.Mesh
        let fieldCount: Int
        var rendered: [SIMD4<Float>]?
        var latest: Frame?
        var pending: Task<Frame?, Never>?
        var needsStillRedraw = false

        init(layout: Layout, geometry: BattlefieldAuraRenderer.Mesh, fieldCount: Int) {
            self.layout = layout
            self.geometry = geometry
            self.fieldCount = fieldCount
        }
    }

    static let retention: TimeInterval = 5
    private static let renderer = BattlefieldAuraRenderer(["whiteTigerField", "whiteTigerPaw"])
    private var reveals: [Key: Reveal] = [:]
    private var meshes: [Mesh] = []

    /// The reveal blend and seconds since it last flipped, advanced to `now` as the browser does each frame.
    func reveal(owner: Int, range: CGFloat, revealed: Bool, at now: TimeInterval, reduceMotion: Bool)
        -> (blend: Double, transition: TimeInterval) {
        reveals = reveals.filter { now - $0.value.seen <= Self.retention }
        let key = Key(owner: owner, range: range)
        var state = reveals[key] ?? Reveal(revealed: revealed, blend: revealed ? 1 : 0, changed: now - 100, seen: now)
        if state.revealed != revealed {
            state.revealed = revealed
            state.changed = now
        }
        let target: Double = revealed ? 1 : 0
        state.blend = reduceMotion ? target : state.blend + (target - state.blend) * (1 - exp(-max(0, now - state.seen) / 0.16))
        state.seen = now
        reveals[key] = state
        return (state.blend, reduceMotion ? 100 : max(0, now - state.changed))
    }

    func frame(owner: Int, range: CGFloat, footprint: Footprint, area: CGRect, board: CGRect, revealed: Bool,
               projection: BattlefieldProjection, time: TimeInterval, now: TimeInterval, opacity: Double,
               scale: CGFloat, reduceMotion: Bool) -> (latest: Frame?, pending: Task<Frame?, Never>?) {
        let visible = area.intersection(board)
        guard let renderer = Self.renderer, range > 0, opacity > 0, !visible.isEmpty else { return (nil, nil) }
        let state = reveal(owner: owner, range: range, revealed: revealed, at: now, reduceMotion: reduceMotion)
        let layout = Layout(area: area, visible: visible, artwork: projection.artworkRect, scale: max(1, scale))
        guard let mesh = mesh(for: layout, projection: projection, renderer: renderer) else { return (nil, nil) }
        let width = Float(footprint.width), height = Float(footprint.height)
        let uniforms = [
            SIMD4(Float(time), Float(state.blend), Float(state.transition), Float(min(1, opacity))),
            SIMD4(Float(2 * range) + width, Float(2 * range) + height, width, height),
            SIMD4(Float(2 * (visible.width + visible.height)), 0, 0, 0),
        ]
        if time == 0, mesh.rendered != uniforms { mesh.needsStillRedraw = true }
        if mesh.pending == nil, mesh.rendered != uniforms {
            let target = BattlefieldAuraRenderer.Target(mesh: mesh.geometry, layers: [
                .init(material: 0, vertices: 0..<mesh.fieldCount),
                .init(material: 1, vertices: mesh.fieldCount..<mesh.geometry.count),
            ])
            // Keep the render target leased until the completion handler finishes copying its pixels.
            mesh.pending = Task {
                defer { mesh.pending = nil }
                guard let image = await renderer.completedImages([target], uniforms: uniforms)?.first else { return nil }
                let frame = Frame(image: image, bounds: mesh.geometry.bounds)
                mesh.rendered = uniforms
                mesh.latest = frame
                if mesh.needsStillRedraw {
                    mesh.needsStillRedraw = false
                    BattlefieldAuraRenderer.stillFrames.revision += 1
                }
                return frame
            }
        }
        return (mesh.latest, mesh.pending)
    }

    private func mesh(for layout: Layout, projection: BattlefieldProjection, renderer: BattlefieldAuraRenderer) -> Mesh? {
        if let index = meshes.firstIndex(where: { $0.layout == layout }) {
            let mesh = meshes.remove(at: index)
            meshes.append(mesh)
            return mesh
        }
        if meshes.count >= 8 {
            guard let disposable = meshes.firstIndex(where: { $0.pending == nil }) else { return nil }
            meshes.remove(at: disposable)
        }
        // The mist covers the board part of the range with full-field UVs; the pawprints ride its clipped border.
        let field = BattlefieldAuraRenderer.fieldVertices(area: layout.area, visible: layout.visible, projection: projection)
        let rim = BattlefieldAuraRenderer.rimVertices(layout.visible, projection: projection)
        guard let geometry = renderer.mesh(field + rim, scale: layout.scale) else { return nil }
        let mesh = Mesh(layout: layout, geometry: geometry, fieldCount: field.count)
        meshes.append(mesh)
        return mesh
    }
}
