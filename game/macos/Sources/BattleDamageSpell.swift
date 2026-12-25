import Foundation

enum BattleDamageSpell: String, CaseIterable {
    case fireStrike = "Fire Strike"
    case fireball = "Fireball"
    case lightningStrike = "Lightning Strike"
    case ringOfFire = "Ring of Fire"
    case meteorShower = "Meteor Shower"
    case meteorite = "Meteorite"
    case fireWall = "Fire Wall"

    var targetsUnit: Bool {
        switch self {
        case .fireStrike, .fireball, .lightningStrike, .ringOfFire: true
        case .meteorShower, .meteorite, .fireWall: false
        }
    }

    var throwsProjectile: Bool { self == .fireStrike || self == .fireball }
}

/// The browser's CombatVisuals ages its burns, clouds and blasts by 1/240 s on each 60 Hz simulation tick, so one of
/// their seconds lasts four real ones. The Mac schedules playback in real seconds.
enum BrowserEffectClock {
    static let effectSecondsPerSecond = 0.25

    static func real(_ effectSeconds: TimeInterval) -> TimeInterval { effectSeconds / effectSecondsPerSecond }
}

/// EmberCovenantRings' break and absorb bursts, in seconds of the browser's effect clock.
enum BattleCovenantTiming {
    static let breakSeconds = 0.85
    static let absorbSeconds = 0.65
}

struct BattleDamageSpellRules: Decodable {
    struct Flight: Decodable {
        let min: Double
        let max: Double
        let perCell: Double

        func milliseconds(distance: Double) -> Double { Swift.max(min, Swift.min(max, distance * perCell)) }
    }

    struct Atlas: Decodable {
        let id: Int
        let resource: String
        let cols: Int
        let rows: Int
    }

    struct ZenaBrutality: Decodable {
        struct Cut: Decodable {
            let x: CGFloat
            let y: CGFloat
        }

        let life: Double
        let agePerSecond: Double
        let cuts: [String: Cut]
    }

    /// Seconds of the browser's effect clock.
    struct LastFuse: Decodable {
        let blast: TimeInterval
        let hit: TimeInterval
        let chain: TimeInterval
    }

    let atlases: [Atlas]
    let speed: Double
    let releaseFraction: Double
    let strikeWindup: Double
    let strikeFlight: Flight
    let ballFlight: Flight
    let strikeBurn: Double
    let swordBurn: Double
    let fireShieldDelay: TimeInterval?
    let fireShieldBurn: TimeInterval?
    let piercingSpearImpact: Double?
    let ringLife: Double
    let whirlpoolLife: Double
    let meteorLife: Double
    let lightningLead: Double
    let lightningJump: Double?
    let lightningLife: Double
    let fireWallAfterburn: Double
    let iceFracture: Double
    let iceShatter: Double
    let zenaBrutality: ZenaBrutality?
    let chakramWoundLife: Double?
    let lastFuse: LastFuse?

    static let bundled: Self? = {
        guard let url = Bundle.main.url(forResource: "damage-spells", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }()
}

struct BattleDamageCast {
    static let mirrorWindup = 0.1
    static let mirrorTravel = 0.34
    static let mirrorDuration = mirrorWindup + mirrorTravel

    let spell: BattleDamageSpell
    let actor: Stack
    let target: Stack?
    let origin: CGPoint
    let destination: CGPoint?
    let centreCell: Cell?
    let area: [Cell]
    let mirrors: [Stack]
    let direction: String?
    let start: TimeInterval
    let poseStart: TimeInterval
    let flight: Double?
    let release: TimeInterval?
    let impact: TimeInterval
    let ends: TimeInterval

    init?(moment: Moment, actor: Stack?, target: Stack?, mirrors: [Stack], origin: CGPoint?, destination: CGPoint?, direction: String?,
          start: TimeInterval, castDuration: TimeInterval, replay: Bool) {
        guard let name = moment.spell, let spell = BattleDamageSpell(rawValue: name), let rules = BattleDamageSpellRules.bundled,
              let actor, let origin else { return nil }
        self.spell = spell
        self.actor = actor
        self.target = target
        self.mirrors = mirrors
        self.origin = origin
        self.destination = destination
        self.direction = direction
        centreCell = moment.splash?.center ?? moment.aim
        area = moment.spellArea ?? []
        poseStart = start

        let scale = 1000 * rules.speed
        let windup = spell == .fireStrike ? rules.strikeWindup / scale : 0
        let presentationDelay: TimeInterval = if !replay { 0 } else if spell.throwsProjectile {
            max(0, castDuration * rules.releaseFraction - windup)
        } else { castDuration }
        self.start = start + presentationDelay

        if spell.throwsProjectile, let destination {
            let trajectory = spell == .fireStrike ? rules.strikeFlight : rules.ballFlight
            let milliseconds = trajectory.milliseconds(distance: hypot(destination.x - origin.x, destination.y - origin.y))
            let launch = self.start + windup
            flight = milliseconds
            release = launch
            impact = launch + milliseconds / scale
        } else {
            flight = nil
            release = nil
            impact = self.start + (spell == .lightningStrike ? rules.lightningLead / 1000 : 0)
        }

        let lingering: TimeInterval = switch spell {
        case .fireStrike: rules.strikeBurn / scale
        case .fireball, .ringOfFire: rules.ringLife / scale
        case .lightningStrike: rules.lightningLife / 1000
        case .meteorShower, .meteorite:
            (rules.meteorLife + Double(max(0, area.count + min(3, area.count) - 1)) * 95 + 55) / scale
        case .fireWall: 0
        }
        ends = impact + max(lingering, mirrors.isEmpty ? 0 : Self.mirrorDuration)
    }
}

/// The browser's poison tick (`PoisonSplash.ts`): green venom droplets spray sideways out of the creature's body, arc
/// and fall, with its green count and its hit, after the command.
struct BattlePoisonCloud {
    static let droplets = 26
    /// Seconds of the browser's effect clock: droplets leave within 80 ms and live 0.44 to 0.68 s of real time.
    static let maxDelay: TimeInterval = 0.02
    static let minLife: TimeInterval = 0.11
    static let lifeSpread: TimeInterval = 0.06
    /// Cells per effect second squared.
    static let gravity = 96.0
    static let duration = BrowserEffectClock.real(maxDelay + minLife + lifeSpread)

    let stack: Stack
    let position: CGPoint
    let start: TimeInterval

    /// The spray leaves the body at this fraction of the creature's drawn height over its ground point.
    static let bodyHeight = 0.48

    var ends: TimeInterval { start + Self.duration }
}

/// The web's resurrection burst: light, sound and the raised count arrive with the rise, after the death pose.
struct BattleResurrection {
    static let duration: TimeInterval = 1.6

    let stack: Stack
    let position: CGPoint
    let start: TimeInterval
    let raised: Int
    var large: Bool { stack.footprint != .single }
    var ends: TimeInterval { start + Self.duration }
}

/// The web's Whirlpool cast: water breaks open under the target. Its status then keeps the pool; without one it drains.
struct BattleWhirlpoolCast {
    static let duration = (BattleDamageSpellRules.bundled?.whirlpoolLife ?? 1650) / 1000

    /// Nobody, when the spell was replayed onto bare cells.
    let victim: Int?
    let center: CGPoint
    let width: Int32
    let height: Int32
    let start: TimeInterval
    var ends: TimeInterval { start + Self.duration }
}

struct BattleFireTraversal {
    let actor: Int
    let cells: [Cell]
    let path: [CGPoint]
    let flying: Bool
    let start: TimeInterval
    let arrival: TimeInterval
    var rapidCharge: BattleRapidCharge? = nil

    var ends: TimeInterval { arrival + BrowserEffectClock.real((BattleDamageSpellRules.bundled?.fireWallAfterburn ?? 1.15) + 0.95) }
    var speed: Double {
        guard arrival > start else { return 0 }
        let length = zip(path, path.dropFirst()).reduce(0.0) { sum, segment in
            sum + hypot(segment.1.x - segment.0.x, segment.1.y - segment.0.y)
        }
        return length / (arrival - start)
    }
}

struct BattleSwordImpact {
    let target: Stack
    let origin: CGPoint
    let position: CGPoint
    let start: TimeInterval

    var ends: TimeInterval { start + (BattleDamageSpellRules.bundled?.swordBurn ?? 0) / 1000 }
}

struct BattleFireShieldImpact {
    static var delay: TimeInterval { BattleDamageSpellRules.bundled?.fireShieldDelay ?? 0.28 }

    let target: Stack
    let position: CGPoint
    let facing: CGFloat
    let start: TimeInterval

    var ends: TimeInterval { start + BrowserEffectClock.real(BattleDamageSpellRules.bundled?.fireShieldBurn ?? 1.424) }
}

/// The browser's Last Fuse blast. The fused stack's body bursts into fire, smoke and flesh at its killing contact, and
/// a smaller burst, thrown away from the blast, lands on each creature it damages.
struct BattleFuseBlast {
    /// A stack the blast kills explodes this much later.
    static var chainDelay: TimeInterval { BrowserEffectClock.real(BattleDamageSpellRules.bundled?.lastFuse?.chain ?? 0.18) }
    /// Sandbox.renderPyreExplosion shakes the board 11 px for 0.4 s; the shake counts down on the effect clock too.
    static let shake = (magnitude: CGFloat(11), duration: BrowserEffectClock.real(0.4))

    /// Positions are logical board points: the exploding stack's, and the struck creature's for a hit.
    let origin: CGPoint
    let victim: Stack?
    let position: CGPoint
    let start: TimeInterval

    var ends: TimeInterval {
        let life = BattleDamageSpellRules.bundled?.lastFuse
        return start + BrowserEffectClock.real(victim == nil ? life?.blast ?? 1.45 : life?.hit ?? 0.95)
    }
}

/// The browser's screen shake: random offsets whose amplitude decays linearly to zero over its duration.
struct BattleScreenShake {
    /// Sandbox's armageddon_applied: one shake per wave, stronger for each later wave.
    static func armageddon(wave: Int, at start: TimeInterval) -> Self {
        .init(start: start, magnitude: CGFloat(12 + 3 * wave), duration: BrowserEffectClock.real(0.5))
    }

    let start: TimeInterval
    let magnitude: CGFloat
    let duration: TimeInterval

    static func offset(_ shakes: [BattleScreenShake], at elapsed: TimeInterval) -> CGSize {
        let amplitude = shakes.reduce(CGFloat(0)) { strongest, shake in
            let age = elapsed - shake.start
            guard age >= 0, age < shake.duration else { return strongest }
            return max(strongest, shake.magnitude * CGFloat(1 - age / shake.duration))
        }
        guard amplitude > 0 else { return .zero }
        // A fresh direction each 60 Hz frame, repeatable for a given moment of the playback.
        let frame = (elapsed * 60).rounded(.down)
        func noise(_ salt: Double) -> CGFloat {
            let value = sin(frame * 127.1 + salt * 311.7) * 43_758.5453
            return CGFloat(value - value.rounded(.down)) * 2 - 1
        }
        return CGSize(width: noise(1) * amplitude, height: noise(2) * amplitude)
    }
}

/// The browser's burn on each creature a Fire Breath reaches, with its orange count, at the strike's contact.
struct BattleFireBreathBurn {
    let target: Stack
    let position: CGPoint
    let facing: CGFloat
    let start: TimeInterval

    var ends: TimeInterval { start + BrowserEffectClock.real(BattleDamageSpellRules.bundled?.fireShieldBurn ?? 1.424) }
}

struct BattleChainLightning {
    struct Target {
        let stack: Stack
        let position: CGPoint
        let facing: CGFloat
    }

    let targets: [Target]
    let start: TimeInterval

    func impact(at index: Int) -> TimeInterval {
        let rules = BattleDamageSpellRules.bundled
        let lead = rules?.lightningLead ?? 35.0
        let jump = rules?.lightningJump ?? 120.0
        let delay = lead + Double(index) * jump
        return start + delay / 1000
    }

    var ends: TimeInterval { impact(at: targets.count - 1) + (BattleDamageSpellRules.bundled?.lightningLife ?? 310) / 1000 }
}
