import CoreGraphics
import Foundation

@MainActor
enum BattleAimArtwork {
    static let arrowhead = "shot_trajectory_orc_bronze_arrowhead_distant_match_v8.webp"
    static let fletching = "shot_trajectory_orc_bronze_fletching_distant_match_v8.webp"
    static let casing = "shot_trajectory_hammered_bronze_casing_sprite_v4.webp"
    static let helix = "magic_aim_dual_helix_default_atlas.webp"

    static func magicHelixFrame(at elapsed: TimeInterval) -> (index: Int, opacity: Double) {
        // The web converts its simulation delta to wall time, which TimelineView already provides.
        (Int(elapsed * 18) % 16, 0.88 + 0.12 * sin(elapsed * 2 * .pi * 1.35))
    }

    static func prewarm(ranged: Bool) {
        for resource in ranged ? [arrowhead, fletching, casing] : [helix] {
            BattlefieldAtlas.prefetch(resource, combat: true)
        }
    }
}

@MainActor
struct BattleProjectile: Decodable {
    struct Launch {
        let point: CGPoint
        let length: CGFloat?
        let authored: Bool
    }

    static func direction(from origin: CGPoint, to target: CGPoint, shooter: Footprint, victim: Footprint) -> String? {
        let distance = target.y - origin.y
        let halfHeights = CGFloat(shooter.height + victim.height) / 2
        if distance >= halfHeights { return "up" }
        if distance <= -halfHeights { return "down" }
        return nil
    }

    static func facing(from origin: CGPoint, to target: CGPoint, previous: CGFloat) -> CGFloat {
        let dx = target.x - origin.x
        return abs(dx) > 0.03 ? (dx > 0 ? 1 : -1) : previous
    }

    static func launch(for shooter: Stack?, at origin: CGPoint, toward target: CGPoint, direction: String?,
                       facing: CGFloat, in field: BattlefieldProjection, spriteCellSize: CGFloat? = nil,
                       contact: CGPoint? = nil) -> Launch {
        if let shooter, let release = CreatureAnimation.projectileRelease(for: shooter, at: origin, direction: direction,
            facing: facing, projection: field, toward: contact ?? field.point(x: target.x, y: target.y),
            spriteCellSize: spriteCellSize) {
            return Launch(point: release.point, length: release.length, authored: true)
        }
        let floor = field.point(x: origin.x, y: origin.y)
        let cell = spriteCellSize ?? field.spriteCellSize
        return Launch(point: CGPoint(x: floor.x, y: floor.y - cell * 0.48), length: nil, authored: false)
    }

    /// Aim from the same painted point used by playback, including the special throws.
    static func aimingOrigin(shooter: Stack, at origin: CGPoint, toward aim: CGPoint, victim: Stack?,
                             landsOnGround: Bool, previousFacing: CGFloat, victimFacing: CGFloat?,
                             in field: BattlefieldProjection) -> CGPoint {
        let landing = victim.map { BattlefieldProjection.logicalCenter($0.cells) } ?? aim
        let facing = facing(from: origin, to: landsOnGround ? aim : landing, previous: previousFacing)
        if shooter.name == "Gargantuan" {
            let stone = StoneThrow(shooter: shooter, origin: origin, landing: landsOnGround ? aim : landing,
                                   victim: landsOnGround ? nil : victim, facing: facing)
            if let path = stone.path(in: field, direction: stone.direction(in: BattlefieldProjection.worldUnits ?? field)) {
                return path.from
            }
        }
        if shooter.name == "Orc" {
            let axe = AxeThrow(shooter: shooter, origin: origin, landing: landsOnGround ? aim : landing,
                               victim: landsOnGround ? nil : victim, facing: facing, victimFacing: victimFacing)
            return axe.path(in: field, direction: axe.direction(in: BattlefieldProjection.worldUnits ?? field)).launch.point
        }
        let broken = shooter.statuses.contains { $0.name == "Break" && $0.laps > 0 }
        if !landsOnGround, let victim, shooter.abilities.contains("Piercing Spear"), !broken {
            let strike = SpearStrike(shooter: shooter, victim: victim, origin: origin, landing: landing,
                facing: facing, victimFacing: victimFacing ?? (victim.team == .player ? 1 : -1), ranged: true)
            return strike.path(in: field, direction: strike.direction(in: BattlefieldProjection.worldUnits ?? field)).from
        }
        if shooter.name == "Zena", !broken, shooter.abilities.contains("Chakram"), let world = BattlefieldProjection.worldUnits {
            let contact = !landsOnGround ? victim.map { BattleChakram.torso($0, at: landing, facing: victimFacing) } : nil
            let target = contact ?? BattleChakram.Point(logical: aim)
            let torso = BattleChakram.torso(shooter, at: origin).position(in: world, spriteCellSize: 1)
            let dy = torso.y - target.position(in: world, spriteCellSize: 1).y
            let direction = abs(dy) < 0.35 ? nil : dy > 0 ? "up" : "down"
            let hand = BattleChakram.paintedHand(shooter, at: origin, toward: target, direction: direction, facing: facing)
            return hand.release.position(in: field, spriteCellSize: field.spriteCellSize)
        }
        let direction = direction(from: origin, to: landsOnGround ? aim : landing, shooter: shooter.footprint,
                                  victim: victim?.footprint ?? .single)
        // Beholder's ordinary eye projectile flies to the body rather than the selected floor edge.
        let destination = shooter.name == "Beholder" && !landsOnGround ? landing : aim
        let launchFacing = Self.facing(from: origin, to: destination, previous: previousFacing)
        return launch(for: shooter.name == "Zena" ? nil : shooter, at: origin, toward: destination,
                      direction: direction, facing: launchFacing, in: field).point
    }

    struct AxeThrow {
        let shooter: Stack
        let origin, landing: CGPoint
        let victim: Stack?
        let facing: CGFloat
        let victimFacing: CGFloat?

        @MainActor func direction(in field: BattlefieldProjection) -> String? {
            let start = torso(shooter, at: origin, facing: facing, in: field, cell: 1)
            let dy = start.y - contact(in: field, cell: 1).y
            return abs(dy) < 0.35 ? nil : dy > 0 ? "up" : "down"
        }

        @MainActor func path(in field: BattlefieldProjection, direction: String?, spriteCellSize: CGFloat? = nil)
            -> (launch: Launch, target: CGPoint) {
            let target = contact(in: field, cell: spriteCellSize ?? field.spriteCellSize)
            let release = BattleProjectile.launch(for: shooter, at: origin, toward: landing, direction: direction,
                facing: facing, in: field, spriteCellSize: spriteCellSize, contact: target)
            return (release, target)
        }

        @MainActor private func contact(in field: BattlefieldProjection, cell: CGFloat) -> CGPoint {
            guard let victim else { return field.point(x: landing.x, y: landing.y) }
            let heading = victimFacing ?? (victim.team == .player ? 1 : -1)
            return torso(victim, at: landing, facing: heading, in: field, cell: cell)
        }

        @MainActor private func torso(_ stack: Stack, at position: CGPoint, facing: CGFloat,
                                      in field: BattlefieldProjection, cell: CGFloat) -> CGPoint {
            let body = CreatureAnimation.boardPresentation(stack, position: position, projection: field, facing: facing)
            let height = body.height * cell / field.spriteCellSize
            return CGPoint(x: body.ground.x, y: body.ground.y + height * CreatureAnimation.projectileImpactHeight(for: stack.name))
        }
    }

    struct SpearStrike {
        let shooter: Stack
        let victim: Stack
        let origin: CGPoint
        let landing: CGPoint
        let facing: CGFloat
        let victimFacing: CGFloat
        let ranged: Bool

        @MainActor
        private func torso(_ stack: Stack, at position: CGPoint, facing: CGFloat, in field: BattlefieldProjection,
                           spriteCellSize: CGFloat) -> CGPoint {
            let body = CreatureAnimation.boardPresentation(stack, position: position, projection: field, facing: facing)
            let height = body.height * spriteCellSize / field.spriteCellSize
            return CGPoint(x: body.ground.x,
                           y: body.ground.y + height * CreatureAnimation.projectileImpactHeight(for: stack.name))
        }

        @MainActor
        func direction(in field: BattlefieldProjection) -> String? {
            let from = torso(shooter, at: origin, facing: facing, in: field, spriteCellSize: 1)
            let to = torso(victim, at: landing, facing: victimFacing, in: field, spriteCellSize: 1)
            let dy = from.y - to.y
            return abs(dy) < 0.35 ? nil : dy > 0 ? "up" : "down"
        }

        @MainActor
        func path(in field: BattlefieldProjection, direction: String?, spriteCellSize: CGFloat? = nil) -> (from: CGPoint, to: CGPoint) {
            let size = spriteCellSize ?? field.spriteCellSize
            let to = torso(victim, at: landing, facing: victimFacing, in: field, spriteCellSize: size)
            let release = ranged ? CreatureAnimation.projectileRelease(for: shooter, at: origin, direction: direction,
                facing: facing, projection: field, toward: to, spriteCellSize: spriteCellSize) : nil
            let from = release?.point ?? torso(shooter, at: origin, facing: facing, in: field, spriteCellSize: size)
            return (from, to)
        }
    }

    struct SpearImpact {
        let strike: SpearStrike
        let direction: String?
        let start: TimeInterval

        var ends: TimeInterval { start + (BattleDamageSpellRules.bundled?.piercingSpearImpact ?? 300) / 1000 }
    }

    @MainActor
    struct StoneThrow {
        struct Path {
            let from: CGPoint
            let to: CGPoint
            let paintedSize: CGSize

            func position(at phase: CGFloat, arcHeight: CGFloat) -> CGPoint {
                CGPoint(x: from.x + (to.x - from.x) * phase,
                        y: from.y + (to.y - from.y) * phase - sin(.pi * phase) * arcHeight)
            }
        }

        let shooter: Stack
        let origin: CGPoint
        let landing: CGPoint
        let victim: Stack?
        let facing: CGFloat

        func direction(in field: BattlefieldProjection) -> String? {
            let shooterBody = CreatureAnimation.boardPresentation(shooter, position: origin, projection: field, facing: facing)
            let height = shooterBody.height / field.spriteCellSize
            let shooterCenter = shooterBody.ground.y + height * CreatureAnimation.projectileImpactHeight(for: shooter.name)
            let dy = shooterCenter - target(in: field, spriteCellSize: 1).aim.y
            if abs(dy) < 0.35 { return nil }
            return dy > 0 ? "up" : "down"
        }

        func path(in field: BattlefieldProjection, direction: String?, spriteCellSize: CGFloat? = nil) -> Path? {
            let contact = target(in: field, spriteCellSize: spriteCellSize ?? field.spriteCellSize)
            guard let release = CreatureAnimation.projectileRelease(for: shooter, at: origin, direction: direction, facing: facing,
                projection: field, toward: contact.aim, spriteCellSize: spriteCellSize),
                  let width = release.length, let height = release.height else { return nil }
            // The center stops half a rock above its contact so the bottom meets the floor.
            let end = CGPoint(x: contact.ground.x, y: contact.ground.y - height / 2)
            return Path(from: release.point, to: end, paintedSize: CGSize(width: width, height: height))
        }

        private func target(in field: BattlefieldProjection, spriteCellSize: CGFloat) -> (ground: CGPoint, aim: CGPoint) {
            guard let victim else {
                let ground = field.point(x: landing.x, y: landing.y)
                return (ground, ground)
            }
            let body = CreatureAnimation.boardPresentation(victim, position: landing, projection: field, facing: -facing)
            let height = body.height * spriteCellSize / field.spriteCellSize
            let aim = CGPoint(x: body.ground.x, y: body.ground.y + height * CreatureAnimation.projectileImpactHeight(for: victim.name))
            return (body.ground, aim)
        }
    }

    /// Where a Cyclops or Gargantuan rock shatters: the struck creature's ground point, else the aimed floor point.
    struct StoneFracture {
        // The browser's fracture lasts 1,850 ms of effect time, played 1.6 times as fast.
        static let duration: TimeInterval = 1.85 / 1.6

        let victim: Stack?
        let position: CGPoint
        let facing: CGFloat
        let start: TimeInterval

        var ends: TimeInterval { start + Self.duration }

        @MainActor
        func ground(in field: BattlefieldProjection) -> CGPoint {
            guard let victim else { return field.point(x: position.x, y: position.y) }
            return CreatureAnimation.boardPresentation(victim, position: position, projection: field, facing: facing).ground
        }
    }

    struct Atlas: Decodable {
        let columns: Int
        let rows: Int
        let frames: Int
        let secondsPerFrame: TimeInterval

        func index(at elapsed: TimeInterval) -> Int {
            Int(elapsed / secondsPerFrame) % frames
        }
    }

    struct Anchor: Decodable {
        let x: CGFloat
        let y: CGFloat
    }

    struct Impact: Decodable {
        let resource: String
        let columns: Int
        let rows: Int
        let durations: [TimeInterval]
        let paintedFraction: CGFloat
        let footprint: CGFloat

        var duration: TimeInterval { durations.reduce(0, +) }

        @MainActor func image(at elapsed: TimeInterval, inBackground: Bool) -> CGImage? {
            guard elapsed >= 0 else { return nil }
            var time = elapsed
            for (index, hold) in durations.enumerated() {
                if time < hold {
                    return BattlefieldAtlas.frame(resource, columns: columns, rows: rows, index: index,
                                                 maxDimension: 1536, inBackground: inBackground, combat: true)
                }
                time -= hold
            }
            return nil
        }
    }

    private struct Catalogue: Decodable {
        let fallback: BattleProjectile
        let shooters: [String: BattleProjectile]
    }

    let resource: String
    let widthCells: CGFloat
    let directional: Bool?
    let spin: Double?
    let arcCells: CGFloat?
    let releaseFrame: Int?
    let authoredRelease: Bool?
    let cellsPerSecond: CGFloat?
    let piercingSpeedMultiplier: CGFloat?
    let tipOffsetCells: CGFloat?
    let atlas: Atlas?
    let anchor: Anchor?
    let impact: Impact?
    let atlasCanvasScale: CGFloat?

    private static let catalogue: Catalogue? = {
        guard let url = Bundle.main.url(forResource: "projectiles", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Catalogue.self, from: data)
    }()

    static func forShooter(_ name: String?) -> BattleProjectile? {
        guard let catalogue else { return nil }
        return name.flatMap { catalogue.shooters[$0] } ?? catalogue.fallback
    }

    private var pixelLimit: Int { atlas == nil ? 384 : 1280 }
    var flightSheet: BattlefieldAtlas.Asset { .init(resource: resource, maxDimension: pixelLimit) }

    func prewarm() {
        BattlefieldAtlas.prefetch(resource, maxDimension: pixelLimit, combat: true)
        if let impact { BattlefieldAtlas.prefetch(impact.resource, maxDimension: 1536, combat: true) }
    }

    func image(at elapsed: TimeInterval, inBackground: Bool) -> CGImage? {
        BattlefieldAtlas.frame(resource, columns: atlas?.columns ?? 1, rows: atlas?.rows ?? 1,
                              index: atlas?.index(at: elapsed) ?? 0, maxDimension: pixelLimit,
                              inBackground: inBackground, combat: true)
    }
}
