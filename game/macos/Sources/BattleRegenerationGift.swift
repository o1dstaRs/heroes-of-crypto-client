import SwiftUI

struct BattleRegenerationGift {
    private static let travel = 0.46
    private static let life = 0.82
    private static let fadeFrom = 0.54
    let caster, recipient: Stack
    let from, to: CGPoint
    let start: TimeInterval
    let copied: Bool

    var arrival: TimeInterval { start + Self.travel }
    var end: TimeInterval { start + Self.life }

    @MainActor func draw(at elapsed: TimeInterval, projection: BattlefieldProjection, icon art: CGImage?,
                         in context: GraphicsContext) {
        let age = elapsed - start
        guard age >= 0, age < Self.life else { return }
        let cell = projection.spriteCellSize
        let from = Self.anchor(caster, at: self.from, projection: projection)
        let to = Self.anchor(recipient, at: self.to, projection: projection)
        let dx = to.x - from.x, dy = to.y - from.y
        let distance = max(0.001, hypot(dx, dy))
        let bend = min(cell * 0.72, distance * 0.24) * (dx * dy <= 0 ? 1 : -1)
        let control = CGPoint(x: (from.x + to.x) * 0.5 + dy / distance * bend,
                              y: (from.y + to.y) * 0.5 - dx / distance * bend)
        func point(_ phase: Double) -> CGPoint {
            let t = Self.ease(phase), u = 1 - t
            return CGPoint(x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
                           y: u * u * from.y + 2 * u * t * control.y + t * t * to.y)
        }
        let fade = min(1, (Self.life - age) / (Self.life - Self.fadeFrom))
        let travel = min(1, age / Self.travel)
        let tint = Color(red: 67 / 255.0, green: 231 / 255.0, blue: 123 / 255.0)
        let core = Color(red: 232 / 255.0, green: 1, blue: 214 / 255.0)
        var layer = context
        layer.opacity *= fade
        let aspect = projection.screenCellHeight / max(0.001, projection.screenCellWidth)

        func ring(_ center: CGPoint, radius: CGFloat, width: CGFloat, color: Color) {
            layer.stroke(Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius * aspect,
                                                width: radius * 2, height: radius * aspect * 2)),
                         with: .color(color), lineWidth: width)
        }
        let sending = min(1, age / 0.32)
        ring(from, radius: cell * (0.58 - sending * 0.3), width: cell * 0.045, color: tint.opacity(1 - sending * 0.45))
        let arriving = max(0, (age - Self.travel * 0.72) / (Self.life - Self.travel * 0.72))
        if arriving > 0 {
            ring(to, radius: cell * (0.18 + 0.78 * Self.ease(arriving)), width: cell * 0.055,
                 color: core.opacity((1 - arriving) * 0.9))
        }

        for index in 0..<6 {
            let phase = travel - Double(index + 1) * 0.055
            guard phase > 0 else { break }
            let position = point(phase)
            let strength = 1 - Double(index) / 6
            Self.glow(at: position, radius: cell * (0.5 * strength + 0.16) / 2,
                      color: tint.opacity(strength * 0.52), in: layer)
        }

        let position = point(travel)
        let scale = 0.45 + 0.55 * Self.pop(age / 0.14)
        let size = cell * 0.5 * scale
        Self.glow(at: position, radius: cell * 0.525 * scale, color: tint.opacity(0.72 + sin(age * 28) * 0.2), in: layer)
        let icon = CGRect(x: position.x - size / 2, y: position.y - size / 2, width: size, height: size)
        if let art {
            layer.draw(Image(decorative: art, scale: 1).interpolation(.high), in: icon)
        }
        let frame = icon.insetBy(dx: -size * 0.04, dy: -size * 0.04)
        layer.stroke(Path(roundedRect: frame, cornerRadius: size * 0.14), with: .color(core), lineWidth: max(1, cell * 0.035))
        layer.draw(Text("Wild Regeneration").font(.custom("Georgia-Bold", size: cell * 0.20 * scale)).foregroundStyle(core),
                   at: CGPoint(x: position.x, y: position.y + size * 0.82))
        layer.opacity *= min(1, age / 0.07)
        let label = Text(copied ? "COPIED" : "GIFTED")
            .font(.custom("Georgia-Bold", size: cell * 0.27 * (0.5 + 0.5 * Self.pop(age / 0.12))))
            .foregroundStyle(core)
        layer.draw(label, at: CGPoint(x: to.x, y: to.y - cell * (0.62 + 0.2 * Self.ease(age / Self.life))))
    }

    private static func ease(_ phase: Double) -> Double { 1 - pow(1 - phase, 3) }

    private static func pop(_ phase: Double) -> Double {
        let t = min(1, phase) - 1
        return 1 + 2.70158 * t * t * t + 1.70158 * t * t
    }

    @MainActor private static func anchor(_ stack: Stack, at position: CGPoint, projection: BattlefieldProjection) -> CGPoint {
        let body = CreatureAnimation.boardPresentation(stack, position: position, projection: projection,
                                                       facing: stack.team == .player ? 1 : -1)
        return CGPoint(x: body.ground.x, y: body.ground.y - body.height * 0.43)
    }

    private static func glow(at center: CGPoint, radius: CGFloat, color: Color, in context: GraphicsContext) {
        let rect = CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)
        var glow = context
        glow.blendMode = .plusLighter
        glow.fill(Path(ellipseIn: rect), with: .radialGradient(Gradient(colors: [color, .clear]),
                                                               center: center, startRadius: 0, endRadius: radius))
    }
}
