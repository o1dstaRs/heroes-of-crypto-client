import SwiftUI

@MainActor
enum BattlePlacementFrame {
    private struct Manifest: Decodable {
        struct Frame: Decodable {
            struct Corner: Decodable { let x, y: CGFloat }
            let texture: String
            let corners: [Corner]
            let opacities: [Double]
        }
        let depth: Int
        let frames: [String: Frame]
    }

    private struct Slice {
        let image: CGImage
        let uv: CGRect
        let opacity: Double
    }

    private static let manifest: Manifest? = {
        guard let url = Bundle.main.url(forResource: "placement-frames", withExtension: "json"),
              let bytes = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Manifest.self, from: bytes)
    }()
    private static var images = [String: [Slice]]()

    static func draw(_ cells: Set<Cell>, projection: BattlefieldProjection, in context: GraphicsContext) {
        guard let minX = cells.map(\.x).min(), let maxX = cells.map(\.x).max(),
              let minY = cells.map(\.y).min(), let maxY = cells.map(\.y).max() else { return }
        let key = "\(minX):\(maxX):\(minY):\(maxY)"
        guard let manifest, let frame = manifest.frames[key], frame.corners.count == 4,
              let slices = images[key] ?? load(frame, edgeDepth: manifest.depth) else {
            let zone = projection.quad(centerX: CGFloat(minX + maxX + 1) / 2, centerY: CGFloat(minY + maxY + 1) / 2,
                                       width: CGFloat(maxX - minX + 1), height: CGFloat(maxY - minY + 1))
            context.stroke(Path(zone.outline), with: .color(BattlePalette.gold.opacity(0.55)), lineWidth: 1.2)
            return
        }
        images[key] = slices
        let corners = frame.corners.map { projection.artworkPoint(x: $0.x, y: $0.y) }
        func at(_ u: CGFloat, _ v: CGFloat) -> CGPoint {
            interpolate(interpolate(corners[0], corners[1], u), interpolate(corners[3], corners[2], u), v)
        }
        for slice in slices {
            let uv = slice.uv
            let left = at(uv.minX, uv.minY), right = at(uv.maxX, uv.minY)
            let bottomLeft = at(uv.minX, uv.maxY), bottomRight = at(uv.maxX, uv.maxY)
            var layer = context
            layer.opacity *= slice.opacity
            let image = Image(decorative: slice.image, scale: 1).interpolation(.medium)
            // A 2 × 2 Pixi plane interpolates UVs across these two triangles.
            draw(image, from: left, across: right, down: bottomLeft, in: layer)
            draw(image, from: bottomRight, across: bottomLeft, down: right, reversed: true, in: layer)
        }
    }

    private static func load(_ frame: Manifest.Frame, edgeDepth: Int) -> [Slice]? {
        guard let image = BattleResources.cgImage(frame.texture), let opacity = frame.opacities.first else { return nil }
        let width = CGFloat(image.width), height = CGFloat(image.height)
        let whole = CGRect(x: 0, y: 0, width: 1, height: 1)
        guard frame.opacities.count == 4 else { return [Slice(image: image, uv: whole, opacity: opacity)] }
        let x = min(CGFloat(edgeDepth), floor(width / 4)), y = min(CGFloat(edgeDepth), floor(height / 4))
        let segments = [CGRect(x: 0, y: 0, width: width, height: y),
                        CGRect(x: width - x, y: y, width: x, height: height - 2 * y),
                        CGRect(x: 0, y: height - y, width: width, height: y),
                        CGRect(x: 0, y: y, width: x, height: height - 2 * y)]
        return zip(segments, frame.opacities).compactMap { rect, alpha in
            image.cropping(to: rect).map { slice in
                Slice(image: slice, uv: CGRect(x: rect.minX / width, y: rect.minY / height,
                                              width: rect.width / width, height: rect.height / height), opacity: alpha)
            }
        }
    }

    private static func interpolate(_ a: CGPoint, _ b: CGPoint, _ t: CGFloat) -> CGPoint {
        CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t)
    }

    private static func draw(_ image: Image, from origin: CGPoint, across: CGPoint, down: CGPoint,
                             reversed: Bool = false, in context: GraphicsContext) {
        var layer = context
        layer.clip(to: Path { path in
            path.addLines([origin, across, down])
            path.closeSubpath()
        })
        layer.concatenate(CGAffineTransform(a: across.x - origin.x, b: across.y - origin.y,
                                           c: down.x - origin.x, d: down.y - origin.y, tx: origin.x, ty: origin.y))
        if reversed {
            layer.translateBy(x: 1, y: 1)
            layer.scaleBy(x: -1, y: -1)
        }
        layer.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
    }
}
