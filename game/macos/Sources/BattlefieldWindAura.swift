import CoreGraphics
import Foundation

@MainActor
enum BattlefieldWindAura {
    private static let renderer = BattlefieldAuraRenderer(["windField", "windRim"])
    private static var meshes: [Mesh] = []

    static func image(area: CGRect, board: CGRect, projection: BattlefieldProjection, time: TimeInterval,
                      opacity: Double, scale: CGFloat, inward: Bool) -> (image: CGImage, bounds: CGRect)? {
        let visible = area.intersection(board)
        guard let renderer, !visible.isEmpty, opacity > 0 else { return nil }
        let layout = Layout(area: area, visible: visible, artwork: projection.artworkRect, scale: max(1, scale), inward: inward)
        guard let mesh = mesh(for: layout, projection: projection, renderer: renderer) else { return nil }
        let uniforms = SIMD4(Float(time), Float(2 * (visible.width + visible.height)),
                             Float(area.width / area.height), Float(min(1, opacity)))
        let layers = inward ? [0..<mesh.fieldCount, mesh.fieldCount..<mesh.geometry.count] : [0..<mesh.fieldCount]
        guard let image = renderer.image(mesh.geometry, layers: layers, uniforms: uniforms,
                                         direction: inward ? 1 : 0) else { return nil }
        return (image, mesh.geometry.bounds)
    }

    private struct Layout: Equatable {
        let area: CGRect
        let visible: CGRect
        let artwork: CGRect
        let scale: CGFloat
        let inward: Bool
    }

    private struct Mesh {
        let layout: Layout
        let geometry: BattlefieldAuraRenderer.Mesh
        let fieldCount: Int
    }

    private static func mesh(for layout: Layout, projection: BattlefieldProjection, renderer: BattlefieldAuraRenderer) -> Mesh? {
        if let index = meshes.firstIndex(where: { $0.layout == layout }) {
            let mesh = meshes.remove(at: index)
            meshes.append(mesh)
            return mesh
        }

        let area = layout.area
        let visible = layout.visible
        var vertices = BattlefieldAuraRenderer.fieldVertices(area: area, visible: visible, projection: projection)
        let fieldCount = vertices.count
        if layout.inward { vertices += BattlefieldAuraRenderer.rimVertices(visible, projection: projection) }

        guard let geometry = renderer.mesh(vertices, scale: layout.scale) else { return nil }
        let mesh = Mesh(layout: layout, geometry: geometry, fieldCount: fieldCount)
        if meshes.count >= 8 { meshes.removeFirst() }
        meshes.append(mesh)
        return mesh
    }
}
