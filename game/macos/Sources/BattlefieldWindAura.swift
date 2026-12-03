import CoreGraphics
import Foundation

@MainActor
enum BattlefieldWindAura {
    struct Frame {
        let image: CGImage
        let bounds: CGRect
    }

    private static let renderer = BattlefieldAuraRenderer(["windField", "windRim"])
    private static var meshes: [Mesh] = []

    static func prewarm() { _ = renderer }

    static func frame(area: CGRect, board: CGRect, projection: BattlefieldProjection, time: TimeInterval,
                      opacity: Double, scale: CGFloat, inward: Bool)
        -> (latest: Frame?, pending: Task<Frame?, Never>?) {
        let visible = area.intersection(board)
        guard let renderer, !visible.isEmpty, opacity > 0 else { return (nil, nil) }
        let alpha = Float(min(1, opacity))
        let layout = Layout(area: area, visible: visible, artwork: projection.artworkRect,
                            scale: max(1, scale), inward: inward, opacity: alpha)
        guard let mesh = mesh(for: layout, projection: projection, renderer: renderer) else { return (nil, nil) }
        if time == 0, mesh.renderedTime != time { mesh.needsStillRedraw = true }
        if mesh.pending == nil, mesh.renderedTime != time {
            let uniforms = SIMD4(Float(time), Float(2 * (visible.width + visible.height)),
                                 Float(area.width / area.height), alpha)
            let layers = inward ? [0..<mesh.fieldCount, mesh.fieldCount..<mesh.geometry.count] : [0..<mesh.fieldCount]
            // Keep the render target leased until the completion handler finishes copying its pixels.
            mesh.pending = Task {
                defer { mesh.pending = nil }
                guard let image = await renderer.completedImage(mesh.geometry, layers: layers, uniforms: uniforms,
                                                                 direction: inward ? 1 : 0) else { return nil }
                let frame = Frame(image: image, bounds: mesh.geometry.bounds)
                mesh.renderedTime = time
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

    private struct Layout: Equatable {
        let area: CGRect
        let visible: CGRect
        let artwork: CGRect
        let scale: CGFloat
        let inward: Bool
        let opacity: Float
    }

    @MainActor
    private final class Mesh {
        let layout: Layout
        let geometry: BattlefieldAuraRenderer.Mesh
        let fieldCount: Int
        var renderedTime: TimeInterval?
        var latest: Frame?
        var pending: Task<Frame?, Never>?
        var needsStillRedraw = false

        init(layout: Layout, geometry: BattlefieldAuraRenderer.Mesh, fieldCount: Int) {
            self.layout = layout
            self.geometry = geometry
            self.fieldCount = fieldCount
        }
    }

    private static func mesh(for layout: Layout, projection: BattlefieldProjection, renderer: BattlefieldAuraRenderer) -> Mesh? {
        if let index = meshes.firstIndex(where: { $0.layout == layout }) {
            let mesh = meshes.remove(at: index)
            meshes.append(mesh)
            return mesh
        }

        if meshes.count >= 8 {
            guard let disposable = meshes.firstIndex(where: { $0.pending == nil }) else { return nil }
            meshes.remove(at: disposable)
        }
        let area = layout.area
        let visible = layout.visible
        var vertices = BattlefieldAuraRenderer.fieldVertices(area: area, visible: visible, projection: projection)
        let fieldCount = vertices.count
        if layout.inward { vertices += BattlefieldAuraRenderer.rimVertices(visible, projection: projection) }

        guard let geometry = renderer.mesh(vertices, scale: layout.scale) else { return nil }
        let mesh = Mesh(layout: layout, geometry: geometry, fieldCount: fieldCount)
        meshes.append(mesh)
        return mesh
    }
}
