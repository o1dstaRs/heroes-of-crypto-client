import SwiftUI

struct BattleRapidCharge {
    private struct Rules: Decodable {
        struct Puff: Decodable {
            let spread, kick, rise, life, radius, aspect: Double
        }
        struct Clod: Decodable {
            let life, size: Double
            let frames: [[Double]]
        }
        struct Particles: Decodable {
            let puffs: [Puff]
            let clods: [Clod]
        }
        let minSpeedMultiplier, maxSpeedMultiplier, arrivalFadeSeconds, cycleCells, gaitMultiplier: Double
        let hoofPhases: [Double]
        let frameCount, frameSize, simulationRate, noiseSize: Int
        let contacts: [Particles]
    }

    private struct Leg {
        let from, to: CGPoint
        let length, distance, start, end: Double
    }

    struct Contact {
        let position, direction: CGPoint
        let time: TimeInterval
        let facing: CGFloat
    }

    private static let rules: Rules? = {
        guard let url = Bundle.main.url(forResource: "rapid-charge", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Rules.self, from: data)
    }()

    private let stack: Stack
    private let legs: [Leg]
    private let phaseScale, secondsPerCell: Double
    let contacts: [Contact]
    let duration, fadeDuration, gaitMultiplier: Double

    static func isAvailable(to stack: Stack) -> Bool {
        !stack.flies && stack.abilities.contains("Rapid Charge") &&
            !stack.statuses.contains { $0.name == "Break" && $0.laps > 0 }
    }

    init?(stack: Stack, path: [CGPoint], facing initialFacing: CGFloat, baseSpeed: Double) {
        guard let rules = Self.rules, path.count > 1, baseSpeed > 0, Self.isAvailable(to: stack) else { return nil }
        let count = Double(path.count - 1)
        let gain = rules.maxSpeedMultiplier - rules.minSpeedMultiplier
        let phaseScale = sqrt(gain / rules.minSpeedMultiplier) / count
        let secondsPerCell = count / (baseSpeed * sqrt(gain * rules.minSpeedMultiplier))
        var facing = initialFacing
        var time = 0.0
        var distance = 0.0
        var legs: [Leg] = []
        var contacts: [Contact] = []
        var index = 0
        let gait = stack.name == "Nomad" ? rules.gaitMultiplier : 1
        let cadence = rules.cycleCells * rules.gaitMultiplier / gait
        func hoofDistance(_ index: Int) -> Double {
            let phases = rules.hoofPhases
            return (Double(index / phases.count) + phases[index % phases.count]) * cadence
        }
        for (legIndex, pair) in zip(path, path.dropFirst()).enumerated() {
            let (from, to) = pair
            let dx = to.x - from.x
            let dy = to.y - from.y
            let length = hypot(dx, dy)
            guard length > 0 else { return nil }
            if dx != 0 { facing = dx > 0 ? 1 : -1 }
            let start = time
            // Integrate the reciprocal of the web's quadratic speed along each segment.
            func timeAt(_ fraction: Double) -> TimeInterval {
                start + Self.travelTime(leg: legIndex, fraction: fraction, length: length,
                                        phaseScale: phaseScale, secondsPerCell: secondsPerCell)
            }
            time = timeAt(1)
            legs.append(Leg(from: from, to: to, length: length, distance: distance, start: start, end: time))
            while hoofDistance(index) <= distance + length + 0.000_000_001 {
                let fraction = min(1, max(0, (hoofDistance(index) - distance) / length))
                let position = CGPoint(x: from.x + dx * fraction, y: from.y + dy * fraction)
                contacts.append(Contact(position: position, direction: CGPoint(x: dx / length, y: dy / length),
                                        time: timeAt(fraction), facing: facing))
                index += 1
            }
            distance += length
        }
        self.stack = stack
        self.phaseScale = phaseScale
        self.secondsPerCell = secondsPerCell
        self.legs = legs
        self.contacts = contacts
        self.duration = time
        self.fadeDuration = rules.arrivalFadeSeconds
        self.gaitMultiplier = gait
    }

    func sample(at elapsed: TimeInterval) -> (index: Int, progress: Double, distance: Double) {
        let index = legs.firstIndex { elapsed <= $0.end } ?? legs.count - 1
        let leg = legs[index]
        let phase = atan(Double(index) * phaseScale) +
            (max(leg.start, min(leg.end, elapsed)) - leg.start) / (leg.length * secondsPerCell)
        let progress = min(1, max(0, tan(phase) / phaseScale - Double(index)))
        return (index, progress, leg.distance + leg.length * progress)
    }

    private static func travelTime(leg: Int, fraction: Double, length: Double,
                                   phaseScale: Double, secondsPerCell: Double) -> TimeInterval {
        let phase = Double(leg)
        return length * secondsPerCell * (atan((phase + fraction) * phaseScale) - atan(phase * phaseScale))
    }

    func crossingTime(at cell: Cell) -> TimeInterval {
        let x = Double(cell.x) + 0.5, y = Double(cell.y) + 0.5
        var closest = Double.infinity
        var time = 0.0
        for (index, leg) in legs.enumerated() {
            let dx = leg.to.x - leg.from.x, dy = leg.to.y - leg.from.y
            let fraction = min(1, max(0, ((x - leg.from.x) * dx + (y - leg.from.y) * dy) / (leg.length * leg.length)))
            let distance = hypot(x - (leg.from.x + dx * fraction), y - (leg.from.y + dy * fraction))
            if distance < closest {
                closest = distance
                time = leg.start + Self.travelTime(leg: index, fraction: fraction, length: leg.length,
                                                  phaseScale: phaseScale, secondsPerCell: secondsPerCell)
            }
        }
        return time
    }

    func opacity(at elapsed: TimeInterval) -> Double {
        let remaining = min(1, max(0, (duration + fadeDuration - elapsed) / fadeDuration))
        return remaining * remaining * (3 - 2 * remaining)
    }

    @MainActor private static let dustFrames: [CGImage] = {
        guard let rules, let renderer = BattlefieldAuraRenderer(["chargeDust"], resource: "rapid-charge", vertexName: "chargeVertex"),
              let url = Bundle.main.url(forResource: "smoke-noise", withExtension: "dat"),
              let bytes = try? Data(contentsOf: url),
              let volume = renderer.volumeTexture(bytes: bytes, size: rules.noiseSize) else { return [] }
        let rows = rules.contacts.reduce(0) { $0 + $1.puffs.count }
        let width = Float(rules.frameSize * rules.frameCount), height = Float(rules.frameSize * rows)
        let vertices: [BattlefieldAuraRenderer.Vertex] = [
            .init(position: [0, 0], uv: [0, 0]), .init(position: [width, 0], uv: [1, 0]),
            .init(position: [0, height], uv: [0, 1]), .init(position: [0, height], uv: [0, 1]),
            .init(position: [width, 0], uv: [1, 0]), .init(position: [width, height], uv: [1, 1])
        ]
        guard let mesh = renderer.mesh(vertices, scale: 1),
              let atlas = renderer.images([.init(mesh: mesh, layers: [.init(material: 0, vertices: 0..<vertices.count)])],
                                          texture: volume)?.first else { return [] }
        let size = rules.frameSize
        return (0..<rows).flatMap { row in
            (0..<rules.frameCount).compactMap { frame in
                atlas.cropping(to: CGRect(x: frame * size, y: row * size, width: size, height: size))
            }
        }
    }()

    @discardableResult @MainActor static func prewarm() -> Bool {
        !dustFrames.isEmpty
    }

    @MainActor func draw(at elapsed: TimeInterval, projection: BattlefieldProjection, in context: GraphicsContext) {
        let fade = opacity(at: elapsed)
        guard elapsed >= 0, fade > 0, let rules = Self.rules, !rules.contacts.isEmpty else { return }
        let aspect = projection.screenCellHeight / max(0.001, projection.screenCellWidth)
        for (index, contact) in contacts.enumerated() {
            let age = elapsed - contact.time
            if age < 0 { break }
            if age >= 1.4 { continue }
            let logical = contact.position
            let floor = projection.point(x: logical.x, y: logical.y)
            let ahead = projection.point(x: logical.x + contact.direction.x * 0.05,
                                         y: logical.y + contact.direction.y * 0.05)
            let cell = projection.point(x: logical.x + 0.5, y: logical.y).x -
                projection.point(x: logical.x - 0.5, y: logical.y).x
            let dx = ahead.x - floor.x, dy = (floor.y - ahead.y) / max(0.001, aspect)
            let length = max(0.001, hypot(dx, dy))
            let ux = dx / length, uy = dy / length
            let anchor = CreatureAnimation.boardPresentation(stack, position: logical, projection: projection,
                                                              facing: contact.facing).ground
            let foot = CGPoint(x: anchor.x + contact.facing * cell * (index.isMultiple(of: 2) ? -0.3 : 0.3),
                               y: anchor.y + aspect * cell * (index % 4 < 2 ? 0.025 : -0.025))
            let variant = index % rules.contacts.count
            let particles = rules.contacts[variant]
            for (puffIndex, puff) in particles.puffs.enumerated() where age < puff.life {
                let phase = age / puff.life
                let drift = (1 - exp(-age * 4)) / 4
                let rise = puff.radius * puff.aspect * (0.22 + 1.15 * sqrt(phase))
                let x = (-ux * puff.kick - uy * puff.spread) * drift
                let y = (-uy * 0.45 + ux * puff.spread + puff.rise) * drift + rise
                let radius = cell * puff.radius * (0.28 + sqrt(phase) * 1.15)
                let center = CGPoint(x: foot.x + cell * x, y: foot.y - cell * aspect * y)
                let height = radius * aspect * puff.aspect
                let rect = CGRect(x: center.x - radius, y: center.y - height, width: radius * 2, height: height * 2)
                let frame = min(rules.frameCount - 1, Int((phase * Double(rules.frameCount - 1)).rounded()))
                let atlasIndex = (variant * particles.puffs.count + puffIndex) * rules.frameCount + frame
                var layer = context
                layer.opacity *= fade
                if Self.dustFrames.indices.contains(atlasIndex) {
                    layer.draw(Image(decorative: Self.dustFrames[atlasIndex], scale: 1).interpolation(.high), in: rect)
                } else {
                    layer.opacity *= min(1, phase / 0.055) * pow(1 - phase, 1.6)
                    layer.fill(Path(ellipseIn: rect), with: .radialGradient(
                        Gradient(colors: [Color(red: 157 / 255.0, green: 137 / 255.0, blue: 112 / 255.0).opacity(0.55), .clear]),
                        center: center, startRadius: 0, endRadius: radius))
                }
            }
            for (clodIndex, clod) in particles.clods.enumerated() where age < clod.life {
                let sample = min(clod.frames.count - 1, Int(age * Double(rules.simulationRate)))
                let frame = clod.frames[sample]
                let position = CGPoint(x: foot.x + cell * (ux * frame[0] - uy * frame[1]),
                                       y: foot.y - cell * aspect * (uy * frame[0] + ux * frame[1]) * 0.45)
                drawClod(clodIndex, at: position, lift: frame[2], angle: frame[3], size: cell * clod.size,
                         aspect: aspect, opacity: fade * min(1, (clod.life - age) / 0.22), cell: cell, in: context)
            }
        }
    }

    private func drawClod(_ variant: Int, at ground: CGPoint, lift: CGFloat, angle: Double, size: CGFloat,
                          aspect: CGFloat, opacity: Double, cell: CGFloat, in context: GraphicsContext) {
        let shadow = size * (1 + lift)
        let shadowRect = CGRect(x: ground.x - shadow * 1.2, y: ground.y - shadow * 0.38 * aspect,
                                width: shadow * 2.4, height: shadow * 0.76 * aspect)
        let shade = Color(red: 33 / 255.0, green: 26 / 255.0, blue: 18 / 255.0)
        context.fill(Path(ellipseIn: shadowRect), with: .color(shade.opacity(0.3 * opacity / (1 + lift * 8))))
        var earth = context
        earth.translateBy(x: ground.x, y: ground.y - lift * cell * aspect)
        earth.scaleBy(x: size * (1 + CGFloat(variant % 4) * 0.1), y: size * aspect)
        earth.rotate(by: .radians(-angle))
        earth.opacity *= opacity
        let stone = Path { path in
            path.move(to: CGPoint(x: -0.81, y: -0.15))
            path.addLines([CGPoint(x: -0.49, y: -0.72), CGPoint(x: 0.43, y: -0.84), CGPoint(x: 0.82, y: -0.3),
                           CGPoint(x: 0.68, y: 0.57), CGPoint(x: -0.19, y: 0.81), CGPoint(x: -0.75, y: 0.37)])
            path.closeSubpath()
        }
        let face = Color(red: 131 / 255.0, green: 116 / 255.0, blue: 90 / 255.0)
        let edge = Color(red: 56 / 255.0, green: 49 / 255.0, blue: 36 / 255.0)
        earth.fill(stone, with: .linearGradient(Gradient(colors: [face, edge]),
                                                startPoint: CGPoint(x: -0.5, y: -0.8), endPoint: CGPoint(x: 0.5, y: 0.7)))
    }
}
