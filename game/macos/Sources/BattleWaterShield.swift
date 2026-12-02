import SwiftUI

struct BattleWaterShieldRules: Decodable, Sendable {
    let shellSeconds: TimeInterval
    let ringSeconds: TimeInterval
    let filmSeconds: TimeInterval
    let centerX: CGFloat
    let centerY: CGFloat
    let radiusX: CGFloat
    let radiusY: CGFloat
    let maxCellRadius: CGFloat
    let margin: CGFloat
    let burstMarginX: CGFloat
    let burstMarginY: CGFloat
    let restingFloor: CGFloat

    static let bundled: Self = {
        if let url = Bundle.main.url(forResource: "water-shield", withExtension: "json"),
           let data = try? Data(contentsOf: url), let rules = try? JSONDecoder().decode(Self.self, from: data) {
            return rules
        }
        return Self(shellSeconds: 2.2, ringSeconds: 0.55, filmSeconds: 0.4, centerX: 0.48, centerY: 0.515,
                    radiusX: 0.405, radiusY: 0.495, maxCellRadius: 0.475, margin: 0.055,
                    burstMarginX: 0.95, burstMarginY: 0.3, restingFloor: 0.94)
    }()
}

@MainActor
enum BattleWaterShield {
    /// Sprite-local coordinates include transparent atlas padding and follow the drawn facing.
    /// The captured frame stays at the impact point for the entire dissolve.
    struct Pose {
        let origin: CGPoint
        let size: CGSize
        let anchor: CGPoint
        let facing: CGFloat
        let floor: CGPoint
        let cellWidth: CGFloat
        let opacity: CGFloat
        var body: BattlefieldOptics.BodyMask? = nil

        private var settings: BattleWaterShieldRules { .bundled }
        var radiusX: CGFloat { min(settings.radiusX, settings.maxCellRadius * cellWidth / size.width) }
        var center: CGPoint { point(u: settings.centerX, v: settings.centerY) }
        var radii: CGSize { CGSize(width: radiusX * size.width, height: settings.radiusY * size.height) }
        var groundY: CGFloat { ((floor.y - origin.y) / size.height + anchor.y - settings.centerY) / settings.radiusY }

        func atContact(_ point: CGPoint) -> Self {
            let dx = point.x - floor.x
            let dy = point.y - floor.y
            return Self(origin: CGPoint(x: origin.x + dx, y: origin.y + dy), size: size, anchor: anchor,
                        facing: facing, floor: point, cellWidth: cellWidth, opacity: opacity, body: body.map {
                .init(image: $0.image, bounds: $0.bounds.offsetBy(dx: dx, dy: dy), mirrored: $0.mirrored)
            })
        }

        func point(u: CGFloat, v: CGFloat) -> CGPoint {
            CGPoint(x: origin.x + (u - anchor.x) * size.width * facing, y: origin.y + (v - anchor.y) * size.height)
        }

        func frame(for crop: CGRect) -> CGRect {
            let a = point(u: crop.minX, v: crop.minY)
            let b = point(u: crop.maxX, v: crop.maxY)
            return CGRect(x: min(a.x, b.x), y: a.y, width: abs(b.x - a.x), height: b.y - a.y)
        }

        func vertices(burst: Bool, viewport: CGRect) -> [BattlefieldAuraRenderer.Vertex] {
            let marginX = burst ? settings.burstMarginX : settings.margin
            let marginY = burst ? settings.burstMarginY : settings.margin
            let bounds = frame(for: CGRect(x: -marginX, y: -marginY, width: 1 + 2 * marginX, height: 1 + 2 * marginY))
                .intersection(viewport)
            guard !bounds.isEmpty else { return [] }
            func vertex(_ x: CGFloat, _ y: CGFloat) -> BattlefieldAuraRenderer.Vertex {
                let u = (x - origin.x) / (size.width * facing) + anchor.x
                let v = (y - origin.y) / size.height + anchor.y
                return .init(position: SIMD2(Float(x), Float(y)), uv: SIMD2(Float(u), Float(v)))
            }
            let a = vertex(bounds.minX, bounds.minY), b = vertex(bounds.maxX, bounds.minY)
            let c = vertex(bounds.maxX, bounds.maxY), d = vertex(bounds.minX, bounds.maxY)
            return [a, b, c, a, c, d]
        }
    }

    struct Film {
        let rear: CGImage
        let front: CGImage
        let bounds: CGRect
        let opacity: CGFloat
        let scale: CGFloat

        func draw(front: Bool, in canvas: GraphicsContext) {
            var context = canvas
            context.opacity *= opacity
            context.draw(Image(decorative: front ? self.front : rear, scale: scale), in: bounds)
        }
    }

    private static let renderer = BattlefieldAuraRenderer(["waterShieldFragment"], resource: "water-shield",
                                                          vertexName: "waterShieldVertex")

    static func prewarm() { _ = renderer }

    static func film(_ pose: Pose, time: TimeInterval, age: TimeInterval = -1,
                     scale: CGFloat, viewport: CGRect) -> Film? {
        guard let renderer, pose.size.width > 0, pose.size.height > 0, pose.opacity > 0 else { return nil }
        let vertices = pose.vertices(burst: age >= 0, viewport: viewport)
        guard !vertices.isEmpty, let rear = renderer.mesh(vertices, scale: scale), let front = renderer.mesh(vertices, scale: scale) else {
            return nil
        }
        let uniforms = SIMD4(Float(time), Float(pose.radiusX), Float(age),
                             Float(age >= 0 ? pose.groundY : BattleWaterShieldRules.bundled.restingFloor))
        let targets = [BattlefieldAuraRenderer.Target(mesh: rear, layers: [.init(material: 0, vertices: 0..<vertices.count)]),
                       .init(mesh: front, layers: [.init(material: 0, vertices: 0..<vertices.count, parameter: 1)])]
        guard let images = renderer.images(targets, uniforms: [uniforms]) else { return nil }
        return Film(rear: images[0], front: images[1], bounds: front.bounds, opacity: pose.opacity, scale: scale)
    }

    static func optics(_ pose: Pose, film: Film, time: TimeInterval, age: TimeInterval = -1) -> BattlefieldOptics.Field {
        .init(medium: .water, center: pose.center, radii: pose.radii, strength: pose.opacity, time: time, burst: age,
              mirrored: pose.facing < 0, bodyMask: pose.body,
              frontFilm: .init(image: film.front, bounds: film.bounds, mirrored: false))
    }

    // Water Shield copied onto another creature uses the web's floor ring instead of the Mermaid's film.
    static func ring(_ stack: Stack, position: CGPoint, projection: BattlefieldProjection, time: TimeInterval,
                     age: TimeInterval = -1, in canvas: GraphicsContext) {
        let center = projection.point(x: position.x, y: position.y)
        let pixel = projection.worldPointScale
        guard pixel > 0 else { return }
        let cell = projection.screenCellWidth / pixel
        let rx = cell * (0.52 + 0.40 * CGFloat(stack.footprint.width - 1))
        let ry = cell * (0.52 + 0.40 * CGFloat(stack.footprint.height - 1))
        var context = canvas
        context.translateBy(x: center.x, y: center.y)
        context.scaleBy(x: pixel, y: -projection.screenCellHeight / cell)
        let water = Color(red: 0.4, green: 0.8, blue: 1)
        func ellipse(_ x: CGFloat, _ y: CGFloat, _ a: CGFloat, _ b: CGFloat) -> Path {
            Path(ellipseIn: CGRect(x: x - a, y: y - b, width: a * 2, height: b * 2))
        }
        func bead(angle: Double, orbit: Double, radius: Double, alpha: Double) {
            let dot = ellipse(cos(angle) * rx * orbit, sin(angle) * ry * orbit, radius, radius)
            context.fill(dot, with: .color(water.opacity(alpha)))
        }
        if age < 0 {
            let pulse = 0.5 + 0.5 * sin(time * 2.2)
            let halo = 1.02 + 0.04 * pulse
            context.fill(ellipse(0, 0, rx * halo, ry * halo), with: .color(water.opacity(0.06 + 0.05 * pulse)))
            context.stroke(ellipse(0, 0, rx, ry), with: .color(water.opacity(0.55)), lineWidth: 2)
            for index in 0..<8 {
                let radius = 2.2 + 1.3 * (0.5 + 0.5 * sin(time * 3 + Double(index)))
                bead(angle: Double(index) * .pi / 4 + time * 1.4, orbit: 1, radius: radius, alpha: 0.85)
            }
            for index in 0..<4 {
                bead(angle: Double(index) * .pi / 2 - time, orbit: 0.72, radius: 1.6, alpha: 0.6)
            }
            return
        }
        let progress = age / BattleWaterShieldRules.bundled.ringSeconds
        guard progress < 1 else { return }
        let fade = 1 - progress
        let ease = 1 - fade * fade
        if progress < 0.35 {
            let splash = 0.5 + 0.6 * progress
            let flash = Color(red: 191.0 / 255, green: 232.0 / 255, blue: 1)
            context.fill(ellipse(0, 0, rx * splash, ry * splash), with: .color(flash.opacity(0.3 * (1 - progress / 0.35))))
        }
        let snap = 1 + 1.25 * ease
        context.stroke(ellipse(0, 0, rx * snap, ry * snap), with: .color(water.opacity(0.75 * fade)),
                       lineWidth: max(0.5, 3 * fade))
        for index in 0..<16 {
            let angle = Double(index) * .pi / 8 + Double(index % 3) * 0.5
            let orbit = 1 + (1.5 + 0.15 * Double(index % 4)) * ease
            let radius = max(0.4, (2.6 - Double(index % 3) * 0.5) * fade)
            bead(angle: angle, orbit: orbit, radius: radius, alpha: 0.9 * fade)
        }
    }
}
