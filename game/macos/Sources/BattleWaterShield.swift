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

/// The web's held Whirlpool: while the one-lap lock lasts, a coiling pool turns beneath the creature.
enum BattleWhirlpoolPool {
    /// The cast's waterline, shared with the painted vortex: at most five percent, from three slow waves.
    static func edgeScale(angle: Double, milliseconds: Double, radius: Double) -> Double {
        let t = milliseconds / 1000
        let waves = 0.025 * sin(angle * 3 + t * 1.7) + 0.015 * sin(angle * 5 - t * 2.1 + 0.8) +
            0.01 * sin(angle * 7 + t * 1.1 + 2.3)
        return 1 + waves * min(1, radius * radius)
    }

    private static func hex(_ value: UInt32) -> Color {
        Color(.sRGB, red: Double((value >> 16) & 255) / 255, green: Double((value >> 8) & 255) / 255,
              blue: Double(value & 255) / 255, opacity: 1)
    }

    /// Draws in the browser's world units: y up, with the camera's separate column and row scales.
    @MainActor
    static func draw(_ stack: Stack, position: CGPoint, projection: BattlefieldProjection, time: TimeInterval,
                     in canvas: GraphicsContext) {
        let center = projection.point(x: position.x, y: position.y)
        let pixel = projection.worldPointScale
        guard pixel > 0 else { return }
        let cell = projection.screenCellWidth / pixel
        func extent(_ side: Int32) -> CGFloat { cell * (0.66 + 0.46 * CGFloat(side - 1)) }
        let rx = extent(stack.footprint.width), ry = extent(stack.footprint.height)
        let squash: CGFloat = 0.42
        var context = canvas
        context.translateBy(x: center.x, y: center.y)
        context.scaleBy(x: pixel, y: -projection.screenCellHeight / cell)
        let pulse = 0.5 + 0.5 * sin(time * 4.2)

        var rim = Path()
        for index in 0..<64 {
            let angle = CGFloat(index) / 64 * 2 * .pi
            let edge = CGFloat(edgeScale(angle: Double(angle), milliseconds: time * 1000, radius: 1))
            let point = CGPoint(x: cos(angle) * rx * edge, y: sin(angle) * ry * squash * edge)
            if index == 0 { rim.move(to: point) } else { rim.addLine(to: point) }
        }
        rim.closeSubpath()
        context.fill(rim, with: .color(hex(0x063b5c).opacity(0.28 + pulse * 0.06)))
        let eye = CGRect(x: -rx * 0.32, y: -ry * squash * 0.34, width: rx * 0.64, height: ry * squash * 0.68)
        context.fill(Path(ellipseIn: eye), with: .color(hex(0x021b35).opacity(0.72)))
        context.stroke(rim, with: .color(hex(0x42d7ff).opacity(0.46)), lineWidth: max(1.5, cell * 0.025))

        // Four currents coil from the rim into the eye; turning the construction sells the pull.
        for arm in 0..<4 {
            var current = Path()
            for point in 0..<18 {
                let progress = CGFloat(point) / 17
                let coil = 0.94 - progress * 0.7
                let angle = CGFloat(-time * 3.25) + CGFloat(arm) / 4 * 2 * .pi + progress * .pi * 1.7
                let location = CGPoint(x: cos(angle) * rx * coil, y: sin(angle) * ry * coil * squash)
                if point == 0 { current.move(to: location) } else { current.addLine(to: location) }
            }
            let even = arm.isMultiple(of: 2)
            context.stroke(current, with: .color(hex(even ? 0x8cecff : 0x28bde9).opacity(0.58)),
                           style: StrokeStyle(lineWidth: max(1.5, cell * (even ? 0.035 : 0.026)), lineCap: .butt,
                                              lineJoin: .miter))
        }

        // Foam and droplets race around the rim at different radii.
        for index in 0..<12 {
            let angle = CGFloat(-time * (3.6 + Double(index % 3) * 0.25)) + CGFloat(index) / 12 * 2 * .pi
            let orbit = 0.72 + CGFloat(index % 4) * 0.07
            let size = cell * (0.018 + CGFloat(index % 3) * 0.008)
            let drop = CGRect(x: cos(angle) * rx * orbit - size, y: sin(angle) * ry * orbit * squash - size,
                              width: size * 2, height: size * 2)
            context.fill(Path(ellipseIn: drop), with: .color(hex(index % 3 == 0 ? 0xd9f8ff : 0x64dcff)
                    .opacity(0.62 + Double(index % 2) * 0.2)))
        }
    }
}
