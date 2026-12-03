import CoreGraphics
import Foundation
import MetalKit

@MainActor
enum BattlefieldPegasusAura {
    enum Material: Int { case wind, feathers, core }

    struct Layer {
        let material: Material
        let image: CGImage
        let bounds: CGRect
    }

    struct Star {
        let position: CGPoint
        let size: CGSize
        let opacity: Double
    }

    struct StarShape {
        let path: CGPath
        let color: UInt32
        let alpha: Double
    }

    struct Frame {
        let layers: [Layer]
        let clip: CGPath
        let eye: CGPath
        let stars: [Star]
        let opacity: Double
    }

    private struct Art: Decodable {
        struct Core: Decodable { let offsetY, radiusX, radiusY: CGFloat }
        struct Stars: Decodable {
            struct Shape: Decodable {
                let radius: CGFloat?
                let points: [CGFloat]?
                let color: UInt32
                let alpha: Double
            }
            let count: Int
            let spacing, spread, innerProgress, progressSpan, angularSpeed, pulseSpeed: CGFloat
            let size, sizePulse, heightScale: CGFloat
            let shapes: [Shape]
        }

        let resource: String
        let segments, rows: Int
        let widthScale, eyeScale, eyeInset, baseDepthScale, depthScale, offsetY, shoulder: CGFloat
        let opacity, fadeMilliseconds, retentionMilliseconds: Double
        let stars: Stars
        let core: Core
    }

    private struct Layout: Equatable {
        let owner: Int
        let center: CGPoint
        let footprint: Footprint
        let range: CGFloat
        let facing: CGFloat
        let board: CGRect
        let artwork: CGRect
        let scale: CGFloat
    }

    private struct Surface {
        let center: CGPoint
        let radiusX, radiusY, eyeX, eyeY, eyeOffset, offsetY, shoulder: CGFloat

        func point(_ angle: CGFloat, _ progress: CGFloat) -> CGPoint {
            let diagonal = sin(angle * 2)
            let roundness = 1 + shoulder * diagonal * diagonal
            return CGPoint(x: center.x + cos(angle) * (eyeX + (radiusX * roundness - eyeX) * progress) +
                               eyeOffset * (1 - progress),
                           y: center.y + sin(angle) * (eyeY + (radiusY * roundness - eyeY) * progress) + offsetY * progress)
        }

        var bounds: CGRect {
            CGRect(x: center.x - radiusX, y: center.y + offsetY - radiusY, width: 2 * radiusX, height: 2 * radiusY)
        }
    }

    private final class Meshes {
        let layout: Layout
        let surface: Surface
        let area: CGRect
        let clip: CGPath
        let eye: CGPath
        let layers: [(material: Material, mesh: BattlefieldAuraRenderer.Mesh)]
        var renderedAge: TimeInterval?
        var latest: Frame?
        var pending: Task<Void, Never>?
        var needsStillRedraw = false

        init(layout: Layout, surface: Surface, area: CGRect, clip: CGPath, eye: CGPath,
             layers: [(material: Material, mesh: BattlefieldAuraRenderer.Mesh)]) {
            self.layout = layout
            self.surface = surface
            self.area = area
            self.clip = clip
            self.eye = eye
            self.layers = layers
        }
    }

    private static let art: Art? = {
        guard let url = Bundle.main.url(forResource: "pegasus-aura", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Art.self, from: data)
    }()
    private static let renderer = BattlefieldAuraRenderer(["pegasusWind", "pegasusFeathers", "pegasusCore"],
                                                           resource: "pegasus-aura", vertexName: "pegasusVertex")
    private static let feathers: MTLTexture? = {
        guard let art, let device = BattlefieldAuraRenderer.gpu?.device,
              let url = Bundle.main.url(forResource: art.resource, withExtension: nil, subdirectory: "Atlases"),
              let image = BattlefieldAtlas.decode(url, maxDimension: nil) else { return nil }
        // This atlas only lives on the GPU. Keep the combat sprite cache available for attack cels.
        return try? MTKTextureLoader(device: device).newTexture(cgImage: image, options: [.SRGB: false])
    }()
    private static var cached: [Meshes] = []

    static let starShapes: [StarShape] = art?.stars.shapes.compactMap { shape in
        let path = CGMutablePath()
        if let r = shape.radius {
            path.addEllipse(in: CGRect(x: -r, y: -r, width: 2 * r, height: 2 * r))
        } else if let points = shape.points {
            path.addLines(between: stride(from: 0, to: points.count - 1, by: 2).map { CGPoint(x: points[$0], y: points[$0 + 1]) })
            path.closeSubpath()
        } else { return nil }
        return StarShape(path: path, color: shape.color, alpha: shape.alpha)
    } ?? []

    static var retention: TimeInterval { (art?.retentionMilliseconds ?? 5000) / 1000 }

    static func prewarm() {
        _ = renderer
        _ = feathers
    }

    static func frame(owner: Int, center: CGPoint, footprint: Footprint, range: CGFloat, facing: CGFloat, board: CGRect,
                      projection: BattlefieldProjection, age: TimeInterval, scale: CGFloat, reduceMotion: Bool = false)
        -> (latest: Frame?, pending: Task<Void, Never>?) {
        guard let art, let renderer, range > 0 else { return (nil, nil) }
        let layout = Layout(owner: owner, center: center, footprint: footprint, range: range,
                            facing: facing < 0 ? -1 : 1, board: board, artwork: projection.artworkRect, scale: max(1, scale))
        guard let geometry = meshes(for: layout, art: art, projection: projection, renderer: renderer) else { return (nil, nil) }
        let elapsed = max(0, age)
        if reduceMotion, geometry.renderedAge != elapsed { geometry.needsStillRedraw = true }
        if geometry.pending == nil, geometry.renderedAge != elapsed {
            let alpha = art.opacity * min(1, elapsed * 1000 / art.fadeMilliseconds)
            let time = SIMD4(Float(elapsed), 0, 0, Float(alpha))
            let targets = geometry.layers.map { layer in
                BattlefieldAuraRenderer.Target(mesh: layer.mesh, layers: [
                    .init(material: layer.material.rawValue, vertices: 0..<layer.mesh.count),
                ])
            }
            geometry.pending = Task {
                defer { geometry.pending = nil }
                guard let images = await renderer.completedImages(targets, uniforms: [time], texture: feathers) else { return }
                let layers = zip(geometry.layers, images).map { layer, image in
                    Layer(material: layer.material, image: image, bounds: layer.mesh.bounds)
                }
                geometry.latest = Frame(layers: layers, clip: geometry.clip, eye: geometry.eye,
                                        stars: stars(art.stars, on: geometry, projection: projection, age: elapsed), opacity: alpha)
                geometry.renderedAge = elapsed
                if geometry.needsStillRedraw {
                    geometry.needsStillRedraw = false
                    BattlefieldAuraRenderer.stillFrames.revision += 1
                }
            }
        }
        return ((geometry.renderedAge ?? .infinity) <= elapsed ? geometry.latest : nil, geometry.pending)
    }

    private static func stars(_ art: Art.Stars, on geometry: Meshes, projection: BattlefieldProjection, age: TimeInterval) -> [Star] {
        (0..<art.count).compactMap { index in
            let slot = CGFloat(index)
            let phase = slot * art.spacing
            let progress = art.innerProgress + art.progressSpan * (slot * art.spread).truncatingRemainder(dividingBy: 1)
            let point = geometry.surface.point(phase - age * art.angularSpeed, progress)
            guard geometry.area.contains(point) else { return nil }
            let pulse = 0.5 + 0.5 * sin(age * art.pulseSpeed + phase)
            let size = art.size + art.sizePulse * pulse
            return Star(position: projection.point(x: point.x, y: point.y),
                        size: CGSize(width: size * projection.screenCellWidth, height: size * art.heightScale * projection.screenCellHeight),
                        opacity: 0.3 + 0.7 * pulse * pulse * pulse)
        }
    }

    private static func meshes(for layout: Layout, art: Art, projection: BattlefieldProjection,
                               renderer: BattlefieldAuraRenderer) -> Meshes? {
        if let index = cached.firstIndex(where: { $0.layout == layout }) {
            let meshes = cached.remove(at: index)
            cached.append(meshes)
            return meshes
        }
        if cached.count >= 4 {
            guard let index = cached.firstIndex(where: { $0.pending == nil }) else { return nil }
            cached.remove(at: index)
        }
        let halfWidth = CGFloat(layout.footprint.width) / 2
        let halfHeight = CGFloat(layout.footprint.height) / 2
        let depth = (layout.range + halfHeight) * art.baseDepthScale
        let surface = Surface(center: layout.center, radiusX: (layout.range + halfWidth) * art.widthScale,
                              radiusY: depth * art.depthScale, eyeX: halfWidth * sqrt(2) * art.eyeScale - art.eyeInset,
                              eyeY: halfHeight * sqrt(2) * art.eyeScale, eyeOffset: -art.eyeInset * layout.facing,
                              offsetY: art.offsetY + depth * (1 - art.depthScale), shoulder: art.shoulder)
        let area = surface.bounds.intersection(layout.board)
        guard !area.isEmpty else { return nil }
        let clip = projection.outline(of: area)
        let eye = CGMutablePath()
        let steps = 2 * art.segments
        eye.addLines(between: (0..<steps).map {
            let point = surface.point(CGFloat($0) / CGFloat(steps) * 2 * .pi, 0)
            return projection.point(x: point.x, y: point.y)
        })
        eye.closeSubpath()

        // The two floor halves share the same continuous annulus. Additive light and normal feather
        // coverage need separate images so their blends happen against the actual terrain.
        func shell(front: Bool) -> [(Material, BattlefieldAuraRenderer.Mesh)]? {
            let columns = art.segments + 1
            let points = (0...art.rows).flatMap { row in
                let progress = CGFloat(row) / CGFloat(art.rows)
                return (0...art.segments).map { column in
                    let angle = (front ? CGFloat.pi : 0) + CGFloat(column) / CGFloat(art.segments) * .pi
                    let world = surface.point(angle, progress)
                    let screen = projection.point(x: world.x, y: world.y)
                    return BattlefieldAuraRenderer.Vertex(position: SIMD2(Float(screen.x), Float(screen.y)),
                                                          uv: SIMD2(Float(angle / (2 * .pi)), Float(progress)))
                }
            }
            var vertices: [BattlefieldAuraRenderer.Vertex] = []
            vertices.reserveCapacity(art.rows * art.segments * 6)
            for row in 0..<art.rows {
                for column in 0..<art.segments {
                    let a = row * columns + column
                    let b = a + columns
                    vertices += [points[a], points[b], points[a + 1], points[a + 1], points[b], points[b + 1]]
                }
            }
            guard let wind = renderer.mesh(vertices, scale: layout.scale) else { return nil }
            if feathers != nil, let detail = renderer.separateOutput(for: wind) { return [(.wind, wind), (.feathers, detail)] }
            return [(.wind, wind)]
        }

        guard let back = shell(front: false), let front = shell(front: true) else { return nil }
        var layers = back
        let core = CGRect(x: layout.center.x - art.core.radiusX, y: layout.center.y + art.core.offsetY - art.core.radiusY,
                          width: 2 * art.core.radiusX, height: 2 * art.core.radiusY)
        let visibleCore = core.intersection(layout.board)
        if !visibleCore.isEmpty {
            let vertices = BattlefieldAuraRenderer.fieldVertices(area: core, visible: visibleCore, projection: projection, steps: 24)
            if let mesh = renderer.mesh(vertices, scale: layout.scale) { layers.append((.core, mesh)) }
        }
        layers += front
        let geometry = Meshes(layout: layout, surface: surface, area: area, clip: clip, eye: eye, layers: layers)
        cached.append(geometry)
        return geometry
    }
}
