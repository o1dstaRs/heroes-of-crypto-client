import Foundation
import HOCEngine

struct Cell: Codable, Hashable {
    let x: Int32
    let y: Int32

    var label: String { "\(UnicodeScalar(65 + Int(x)) ?? "?")\(y + 1)" }
}

struct BattleFireWallAim: Decodable, Equatable {
    let anchor: Cell
    let footprint: [Cell]
    let lit: [Cell]
}

struct BattleTerrainTile: Decodable, Equatable {
    let cell: Cell
    let laps: Int
}

enum Team: Int, Decodable {
    case draw, opponent, player

    var title: String {
        switch self {
        case .draw: "Draw"
        case .opponent: "Red"
        case .player: "Green"
        }
    }
}

enum Faction: Int, CaseIterable, Decodable {
    case none, chaos, might, nature, life, death, order

    var title: String { String(describing: self).capitalized }
}

enum BattlefieldMap: Int, CaseIterable, Decodable {
    case normal = 1, firePit = 3, barrels = 4

    var title: String {
        switch self {
        case .normal: "Normal"
        case .firePit: "Fire Pit"
        case .barrels: "Barrels"
        }
    }

    var fixture: String {
        switch self {
        case .normal: "skirmish"
        case .firePit: "skirmish-lava"
        case .barrels: "skirmish-barrels"
        }
    }
}

struct Stack: Decodable, Equatable, Identifiable {
    struct HelpingHand: Decodable, Equatable {
        let caster: Int
        let penalty: Int
    }

    let id: Int
    let name: String
    let team: Team
    let faction: Faction
    let amount: Int
    let losses: Int
    let hp: Double
    let maxHP: Double
    let shots: Double?
    let shotDistance: Double
    let fullDamageShotCells: Int?
    let selectedAttack: AttackMode
    let attack: Double
    let armor: Double
    let rangeArmor: Double
    let magicResist: Double
    let initiative: Double
    let movement: Double
    let morale: Double
    let luck: Double
    let damageMin: Double
    let damageMax: Double
    let flies: Bool
    let responded: Bool
    let immobilized: Bool
    let waiting: Bool
    var skipping: Bool? = nil
    let stackPower: Double
    /// The team's synergy ability power, which every ability formula adds (the sidebar's live cards).
    var abilityPower: Double? = nil
    let abilities: [String]
    let book: [StackSpell]
    let statuses: [StackStatus]
    var auras: [BattleAura]? = nil
    var helpingHand: HelpingHand? = nil
    let cells: [Cell]

    var cumulativeHealth: Double { amount > 0 ? Double(amount - 1) * maxHP + max(0, hp) : 0 }
    var hasWaterShield: Bool { statuses.contains { $0.kind == .buff && $0.name == "Water Shield" } }
    var isHidden: Bool { statuses.contains { $0.kind == .buff && $0.name == "Hidden" && $0.laps > 0 } }
    var isParalyzed: Bool { statuses.contains { $0.kind != .buff && $0.name == "Paralysis" && $0.laps > 0 } }
    var hasEmberCovenant: Bool {
        statuses.contains { $0.kind == .buff && $0.name == "Ember Covenant Blessing" && $0.laps > 0 }
    }

    var anchor: Cell? {
        guard let x = cells.map(\.x).max(), let y = cells.map(\.y).max() else { return nil }
        return Cell(x: x, y: y)
    }

    var footprint: Footprint {
        guard let anchor, let left = cells.map(\.x).min(), let bottom = cells.map(\.y).min() else { return .single }
        return Footprint(width: anchor.x - left + 1, height: anchor.y - bottom + 1)
    }

    private enum CodingKeys: String, CodingKey {
        case id, name, team, faction, amount, losses, hp, shots, cells, attack, armor, initiative, movement, morale, luck
        case abilities, book, statuses, auras, flies, responded, immobilized, waiting, skipping
        case maxHP = "max_hp"
        case shotDistance = "shot_distance"
        case fullDamageShotCells = "full_damage_shot_cells"
        case selectedAttack = "selected_attack"
        case rangeArmor = "range_armor"
        case magicResist = "magic_resist"
        case damageMin = "damage_min"
        case damageMax = "damage_max"
        case stackPower = "stack_power"
        case abilityPower = "ability_power"
        case helpingHand = "helping_hand"
    }
}

struct BattleAura: Decodable, Equatable {
    let name: String
    let range: Double
    let positive: Bool
}

struct StackSpell: Decodable, Equatable {
    let name: String
    let charges: Int
}

struct StackDamage: Decodable, Equatable, Identifiable {
    let id: Int
    let name: String
    let team: Team
    let amount: Double
}

struct StackStatus: Decodable, Equatable {
    enum Kind: String, Decodable { case buff, debuff, effect }
    let kind: Kind
    let name: String
    let laps: Double
    let power: Double
    let first: Int?
    let second: Int?
}

enum AttackMode: Int, Decodable {
    case none, melee, ranged, magic, meleeMagic

    var icon: String {
        switch self {
        case .ranged: "bow"
        case .magic: "scepter"
        default: "sword"
        }
    }

    var title: String {
        switch self {
        case .none: "Attack type"
        case .melee, .meleeMagic: "Melee attack"
        case .ranged: "Ranged attack"
        case .magic: "Magic attack"
        }
    }
}

enum SpellAim: String, Decodable {
    case unit, cell, army
}

struct BattleSuggestion: Decodable, Equatable {
    enum Kind: String, Decodable {
        case move, melee, shot, spell, obstacle, wait, defend
        case endTurn = "end_turn"
    }

    let kind: Kind
    let actor: Int
    let target: Int?
    let landing: Cell?
    let path: [Cell]
    let aim: BattleAimPoint?
    let mode: AttackMode?
    let spell: Int32?
    let rotation: Int
}

struct BattleSpell: Decodable, Equatable, Identifiable {
    let id: Int32
    let name: String
    let charges: Int
    let available: Bool
    let aim: SpellAim
    let requiredPower: Double
    let unavailableReason: String?
}

enum MomentKind: String, Decodable {
    case place, move, melee, shot, obstacle, spell, wait, defend
    case endTurn = "end_turn"
}

enum ShotSide: Int32, Decodable, CaseIterable {
    case left, right, down, up

    func point(on cell: Cell) -> CGPoint {
        let x = CGFloat(cell.x)
        let y = CGFloat(cell.y)
        return switch self {
        case .left: CGPoint(x: x, y: y + 0.5)
        case .right: CGPoint(x: x + 1, y: y + 0.5)
        case .down: CGPoint(x: x + 0.5, y: y)
        case .up: CGPoint(x: x + 0.5, y: y + 1)
        }
    }
}

struct BattleInspectedRangeCell: Decodable, Equatable {
    let cell: Cell
    let sides: UInt8

    func exposes(_ side: ShotSide) -> Bool { sides & (1 << side.rawValue) != 0 }
}

struct BattleAttackAngle: Decodable, Equatable {
    let cell: Cell
    let side: ShotSide?
    var splash: BattleSplash? = nil
    var range: BattleRangeAim? = nil
    var hit: BattleShotHit? = nil
    var hits: [BattleShotHit]? = nil
}

struct BattleAimPoint: Decodable, Equatable {
    let x: CGFloat
    let y: CGFloat

    var point: CGPoint { CGPoint(x: x, y: y) }
}

struct BattleRangeAim: Decodable, Equatable {
    let aim: BattleAimPoint
    let obstacle: BattleAimPoint?
    let primary: Int?
    let hit: BattleShotHit?
    var hits: [BattleShotHit]? = nil
    let divisor: Int
    let clean: Bool
    let stopsAtObstacle: Bool

    enum CodingKeys: String, CodingKey {
        case aim, obstacle, primary, hit, hits, divisor, clean
        case stopsAtObstacle = "stops_at_obstacle"
    }
}

struct BattleThroughAim: Decodable, Equatable {
    let end: BattleAimPoint
    let obstacle: Bool
    let valid: Bool
    let hits: [BattleShotHit]
}

struct BattleShotHit: Decodable, Equatable {
    struct Redirect: Decodable, Equatable {
        let target: Int
        let min: Double
        let max: Double
    }

    struct Gaze: Codable, Equatable {
        struct Flesh: Codable, Equatable {
            let percent, targetCap, ownerCap, targetArmor, ownerArmor: Double
        }

        struct Burn: Codable, Equatable {
            let power, heavy, element, resist: Double
        }

        let min: Double
        let max: Double
        let percentageMax: Double
        let procChance: Double
        let hp: Double
        let totalHp: Double
        let immune: Bool
        let multipleHits: Bool
        var flesh: Flesh? = nil
        var burn: Burn? = nil
    }

    let target: Int
    let divisor: Int
    var min: Double
    var max: Double
    var gaze: Gaze?
    var redirect: Redirect? = nil

    static func byVictim(_ hits: [Self]) -> [Self] {
        var ordered: [Self] = []
        var indexes: [Int: Int] = [:]
        func append(_ hit: Self) {
            if let index = indexes[hit.target] {
                ordered[index].min += hit.min
                ordered[index].max += hit.max
                if ordered[index].gaze == nil { ordered[index].gaze = hit.gaze }
            } else {
                indexes[hit.target] = ordered.count
                ordered.append(hit)
            }
        }
        for var hit in hits {
            let redirect = hit.redirect
            hit.redirect = nil
            append(hit)
            if let redirect {
                append(Self(target: redirect.target, divisor: hit.divisor, min: redirect.min, max: redirect.max, gaze: nil))
            }
        }
        return ordered
    }
}

struct BattleSpellTarget: Decodable, Equatable {
    struct Damage: Decodable, Equatable {
        let target: Int
        let damage: Double
    }

    let target: Int
    let primary: Int
    let end: BattleAimPoint?
    let positive: Bool
    let spared: Bool
    let damage: Double?
    let splash: Cell?
    var footprint: [Cell]? = nil
    let secondary: [Damage]
}

/// Why the prepared spell cannot land on a creature, in the web's words (game/core/src/scenes/spellRefusal.ts): the
/// board hint over the creature and, when the player clicks it anyway, the fight log line. The engine decides; this
/// only names the rule that refused.
struct BattleSpellRefusal: Decodable, Equatable {
    let target: Int
    /// An English line with `{spell}`, `{target}`, `{effect}`, `{blocker}` and `{level}` slots.
    let template: String
    /// Aggr holds the caster to another creature: the Aggr hint answers instead.
    let aggr: Bool
    /// A Hidden enemy: the hint says "Hidden", as hovering it does, and names nothing.
    let hidden: Bool
    let spell: String
    let name: String
    let effect: String?
    let blocker: String?
    let level: Double?

    /// The fight log keeps the English line; the log pane translates it, as the web's does.
    var line: String { fill(template) { $0 } }

    func text(locale: Locale) -> String {
        if hidden { return GameLocalization.text("Hidden", locale: locale) }
        return fill(GameLocalization.text(template, locale: locale)) { GameLocalization.text($0, locale: locale) }
    }

    private func fill(_ text: String, translate: (String) -> String) -> String {
        var filled = text
        for (slot, value) in [("target", name), ("spell", spell), ("effect", effect), ("blocker", blocker)] {
            if let value { filled = filled.replacingOccurrences(of: "{\(slot)}", with: translate(value)) }
        }
        if let level {
            let number = level.rounded() == level ? String(Int(level)) : String(level)
            filled = filled.replacingOccurrences(of: "{level}", with: number)
        }
        return filled
    }
}

struct BattleMeteorAim: Decodable, Equatable {
    let anchor: Cell
    let footprint: [Cell]
    let hits: [BattleSpellTarget.Damage]
}

struct BattleSplash: Decodable, Equatable {
    let center: Cell
    let single: Bool

    func cells(size: Int, excluding holes: Set<Cell>) -> [Cell] {
        let radius: Int32 = single ? 0 : 1
        return (-radius...radius).flatMap { dx in
            (-radius...radius).compactMap { dy in
                let cell = Cell(x: center.x + dx, y: center.y + dy)
                guard cell.x >= 0, cell.x < size, cell.y >= 0, cell.y < size, !holes.contains(cell) else { return nil }
                return cell
            }
        }
    }
}

struct BattleAreaAim: Decodable, Equatable {
    let aim: Cell
    let splash: BattleSplash
    var divisor: Int? = nil
    var hits: [BattleShotHit]? = nil
}

struct BattleAttackOptions: Decodable, Equatable {
    let target: Int
    let angles: [BattleAttackAngle]
}

struct Moment: Decodable, Equatable {
    struct ChakramFlight: Decodable, Equatable {
        struct Contact: Decodable, Equatable {
            enum Kind: String, Decodable { case hit, miss, shield }

            let target: Int
            let kind: Kind
            let route: [Cell]
            let delta: Double
            let casualties: Int
        }

        let actor: Int
        let contacts: [Contact]
    }

    struct HealthChange: Decodable, Equatable {
        let target: Int
        let delta: Double
        let casualties: Int
    }

    struct GazeImpact: Decodable, Equatable {
        let actor: Int
        let target: Int
        let damage: Double
        let casualties: Int
        let lethal: Bool
    }

    struct StatusApplication: Decodable, Equatable {
        let target: Int
        let kind: StackStatus.Kind
        let name: String
        var borrowedFrom: Int? = nil
        var laps: Double? = nil
        var attackGain: Double? = nil
    }

    struct Miss: Decodable, Equatable {
        let actor: Int
        let target: Int
    }

    struct Cleanse: Decodable, Equatable {
        let actor, target: Int
        let progress: Double
    }

    /// Predatory Assimilation: the ability card that left the victim for the thief on this strike.
    struct AbilitySteal: Decodable, Equatable {
        let thief, victim: Int
        let name: String
    }

    /// A Lucky Strike roll that multiplied the striker's attack or reply (the browser's damageForAnimation.luckyStrikeBy).
    struct LuckyStrike: Decodable, Equatable {
        let actor: Int
    }

    struct RayContact: Decodable, Equatable {
        let target: Int
        let progress: Double
    }

    struct RangedKill: Decodable, Equatable {
        let actor: Int
        let target: Int
    }

    struct LastFuseExplosion: Decodable, Equatable {
        struct Hit: Decodable, Equatable {
            let target: Int
            let damage: Double
            let casualties: Int
            let lethal: Bool
        }

        let source: Int
        let hits: [Hit]
    }

    struct Gravechain: Decodable, Equatable {
        struct Link: Decodable, Equatable {
            let target: Int
            let parent: Int?
            let depth: Int
            let position: BattleAimPoint
            let applied: Bool
        }

        let source: Int
        let links: [Link]
    }

    let kind: MomentKind
    let actor: Int
    let target: Int?
    let aim: Cell?
    let aimSide: ShotSide?
    let spell: String?
    var splash: BattleSplash? = nil
    var projectileEnd: BattleAimPoint? = nil
    var spellArea: [Cell]? = nil
    var crossedFire: [Cell]? = nil
    var mirrorSources: [Int]? = nil
    var mirrorHits: [ReflectedHit]? = nil
    var fireShieldHits: [ReflectedHit]? = nil
    var swordBurns: [SwordBurn]? = nil
    var lightningHits: [LightningHit]? = nil
    var breathHits: [BreathHit]? = nil
    var poisonTicks: [PoisonTick]? = nil
    var armageddonHits: [ArmageddonHit]? = nil
    struct ReflectedHit: Decodable, Equatable {
        let source, target: Int
        let damage: Double
        let casualties: Int
        let lethal: Bool
    }

    struct SwordBurn: Decodable, Equatable {
        let source, target: Int
    }

    /// A Fire Breath burn on a creature standing on the band behind the breather's target.
    struct BreathHit: Decodable, Equatable {
        let source, target: Int
        let damage: Double
        let casualties: Int
        let lethal: Bool
    }

    /// Poison that lands as the next creature activates, after the command's own presentation.
    struct PoisonTick: Decodable, Equatable {
        let target: Int
        let damage: Double
        let casualties: Int
        let lethal: Bool
    }

    /// One stack's share of an Armageddon wave, which lands as a lap begins, after the command's presentation.
    struct ArmageddonHit: Decodable, Equatable {
        let target: Int
        let wave: Int
        let damage: Double
        let casualties: Int
        let lethal: Bool
    }

    struct LightningHit: Decodable, Equatable {
        enum Shield: String, Decodable { case water, covenant }

        let source, target: Int
        let damage: Double
        let casualties: Int
        let lethal: Bool
        let shield: Shield?
        let waterSpentBefore, covenantBefore: Bool
    }

    var counterattack: Counterattack? = nil
    var chakramFlights: [ChakramFlight]? = nil
    var gazeImpacts: [GazeImpact]? = nil
    let route: [Cell]
    let hurt: [Int]?
    let healthChanges: [HealthChange]?
    let statusApplications: [StatusApplication]?
    var waterShieldBreaks: [Int]? = nil
    var covenantBreaks: [Int]? = nil
    var covenantAbsorbs: [Int]? = nil
    var strikes: [Moment]? = nil
    var misses: [Miss]? = nil
    var cleanses: [Cleanse]? = nil
    var abilitySteals: [AbilitySteal]? = nil
    var luckyStrikes: [LuckyStrike]? = nil
    var rayContacts: [RayContact]? = nil
    var rangedKills: [RangedKill]? = nil
    var lastFuseExplosions: [LastFuseExplosion]? = nil
    var gravechains: [Gravechain]? = nil
    var piercing: Bool? = nil
    var obstacleRanged: Bool? = nil

    var playbackMoments: [Moment] {
        if let strikes, !strikes.isEmpty { return strikes }
        return [self]
    }
}

struct Counterattack: Decodable, Equatable {
    let actor: Int
    let target: Int
    let spent: Bool
    var splash: BattleSplash? = nil
}

struct BattleView: Decodable, Equatable {
    let size: Int
    let map: BattlefieldMap
    let lap: Int
    let active: Int?
    var aggrTarget: Int? = nil
    var terrifyingGazeTarget: Int? = nil
    /// The enemies Cowardice keeps the active stack off (they have more cumulative hp).
    var cowardiceTargets: [Int]? = nil
    let activeTeamStacksToAct: Int
    let automatedTurn: Bool
    let mode: AttackMode?
    let attackModes: [AttackMode]
    let canCycle: Bool
    let deploying: Int?
    let started: Bool
    let winner: Team?
    let stalled: Bool
    let stacks: [Stack]
    let attacks: [Int]
    let attackOptions: [BattleAttackOptions]
    var rangedTargets: [Int]? = nil
    var canAimThrough: Bool? = nil
    let areaAims: [BattleAreaAim]
    let moves: [Cell]
    let holes: [Cell]
    let stones: [Cell]
    let lava: [Cell]
    let obstacleTargets: [Cell]
    let canWait: Bool
    var timeDenied: Bool? = nil
    let spells: [BattleSpell]
    let preparedSpell: Int32?
    let spellCells: [Cell]
    var spellTargets: [BattleSpellTarget]? = nil
    var spellRefusals: [BattleSpellRefusal]? = nil
    var vineAimTargets: [Int]? = nil
    var meteorAims: [BattleMeteorAim]? = nil
    var fireTiles: [BattleTerrainTile]? = nil
    var smokeTiles: [BattleTerrainTile]? = nil
    var vineTiles: [BattleTerrainTile]? = nil
    var fireCells: [Cell]? { fireTiles?.map(\.cell) }
    var fireWallAims: [BattleFireWallAim]? = nil
    let queue: [Int]
    let revision: Int
    let moments: [Moment]
    let damage: [StackDamage]

    var activeStack: Stack? { stacks.first { $0.id == active } }
    var turnOrder: [Stack] {
        let byID = Dictionary(uniqueKeysWithValues: stacks.map { ($0.id, $0) })
        var seen = Set<Int>()
        return ([active].compactMap { $0 } + queue).compactMap { seen.insert($0).inserted ? byID[$0] : nil }
    }
    var movingStack: Stack? { started ? activeStack : stacks.first { $0.id == deploying } }
    var movementLandings: FootprintLandings {
        let stack = movingStack
        return FootprintLandings(footprint: stack?.footprint ?? .single, anchors: Set(moves),
                                 standing: started ? nil : stack?.anchor)
    }
    var playerTurn: Bool { started && !stalled && winner == nil && active != nil && !automatedTurn }
    var attackHighlightTargets: Set<Int> {
        guard playerTurn, preparedSpell == nil else { return [] }
        return Set(mode == .ranged ? rangedTargets ?? [] : attacks)
    }
    /// A cell spell (Smoke, Fire Wall, the meteors, Craft) aimed at a tile it cannot land on.
    func cellSpellRefused(at cell: Cell) -> Bool {
        spell?.aim == .cell && cell.x >= 0 && cell.y >= 0 && Int(cell.x) < size && Int(cell.y) < size && !spellCells.contains(cell)
    }
    /// The prepared spell's refusal for the creature covering `cell`, when it cannot land there.
    func spellRefusal(covering cell: Cell) -> BattleSpellRefusal? {
        guard preparedSpell != nil, let stack = stacks.first(where: { $0.cells.contains(cell) }) else { return nil }
        return spellRefusals?.first { $0.target == stack.id }
    }
    func actionHint(at cell: Cell, target: Stack?, canAttackHere: Bool, locale: Locale = Locale(identifier: "en")) -> String? {
        guard playerTurn, let actor = activeStack, !canAttackHere else { return nil }
        if let spell {
            if cellSpellRefused(at: cell) {
                return GameLocalization.text("Cannot cast {spell} here", locale: locale)
                    .replacingOccurrences(of: "{spell}", with: GameLocalization.text(spell.name, locale: locale))
            }
            // A creature the armed spell cannot land on says why (owner, 2026-12-17: Whirlpool on a Black Dragon).
            guard let target, let refusal = spellRefusals?.first(where: { $0.target == target.id }) else { return nil }
            return refusal.aggr ? aggrHint(actor: actor, locale: locale) : refusal.text(locale: locale)
        }
        let enemy = target.flatMap { $0.team == actor.team ? nil : $0 }
        if enemy?.isHidden == true { return GameLocalization.text("Hidden", locale: locale) }
        if let enemy, enemy.id == terrifyingGazeTarget {
            return GameLocalization.format("Terrifying Gaze — can't attack %@", locale: locale,
                                           GameLocalization.text(enemy.name, locale: locale))
        }
        let aimingArea = mode == .ranged && actor.abilities.contains("Area Throw")
        if let aggrTarget, enemy?.id != aggrTarget,
           enemy != nil || stones.contains(cell) || canAimThrough == true || aimingArea,
           let hint = aggrHint(actor: actor, locale: locale) {
            return hint
        }
        if let enemy, cowardiceTargets?.contains(enemy.id) == true {
            return GameLocalization.text("Cowardice — can't attack {name}", locale: locale)
                .replacingOccurrences(of: "{name}", with: GameLocalization.text(enemy.name, locale: locale))
        }
        if target?.id != actor.id && actor.immobilized && actor.isParalyzed {
            return GameLocalization.text("Paralyzed — can't move", locale: locale)
        }
        return nil
    }
    private func aggrHint(actor: Stack, locale: Locale) -> String? {
        guard let source = stacks.first(where: { $0.id == aggrTarget }) else { return nil }
        if source.isHidden && source.team != actor.team {
            return GameLocalization.text("Aggr — must attack the unit that provoked it", locale: locale)
        }
        return GameLocalization.format("Aggr — must attack %@", locale: locale, GameLocalization.text(source.name, locale: locale))
    }
    var opponentTurn: Bool { started && !stalled && winner == nil && active != nil && automatedTurn }
    var spell: BattleSpell? { spells.first { $0.id == preparedSpell } }
    var damageSpell: BattleDamageSpell? { spell.flatMap { BattleDamageSpell(rawValue: $0.name) } }
    var narrowing: Int {
        holes.map { min(Int($0.x), Int($0.y), size - 1 - Int($0.x), size - 1 - Int($0.y)) + 1 }.max() ?? 0
    }
}

struct EngineError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

enum TurnCommand {
    case wait, defend, endTurn, cycleAttack

    var raw: HOCTurnCommand {
        switch self {
        case .wait: HOCWait
        case .defend: HOCDefend
        case .endTurn: HOCEndTurn
        case .cycleAttack: HOCCycleAttack
        }
    }
}

// Zig owns the mutable state. Every access to this instance's handle is serialized, including
// the background opponent search.
final class NativeBattle: @unchecked Sendable {
    private let handle: OpaquePointer
    private let lock = NSLock()
    private var viewCapacity = 16 * 1024

    init(snapshot: Data) throws {
        var message = [CChar](repeating: 0, count: 512)
        let created = snapshot.withUnsafeBytes { bytes in
            hoc_macos_create(bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count, &message, message.count)
        }
        guard let created else {
            let detail = String(decoding: message.prefix { $0 != 0 }.map { UInt8(bitPattern: $0) }, as: UTF8.self)
            throw EngineError(message: detail)
        }
        handle = created
    }

    deinit { hoc_macos_destroy(handle) }

    func configureSandbox(anchors: [Cell], automated: Set<Team>) -> Bool {
        let positions = anchors.map { HOCDeploymentCell(x: $0.x, y: $0.y) }
        return lock.withLock {
            positions.withUnsafeBufferPointer { buffer in
                hoc_macos_configure_sandbox(handle, buffer.baseAddress, buffer.count, Self.automationMask(automated))
            }
        }
    }

    private static func automationMask(_ teams: Set<Team>) -> UInt8 {
        teams.reduce(UInt8(0)) { $0 | (1 << $1.rawValue) }
    }

    func setAutomation(_ teams: Set<Team>) -> Bool {
        lock.withLock { hoc_macos_set_automation(handle, Self.automationMask(teams)) }
    }

    func view() throws -> BattleView {
        let data = try lock.withLock {
            var buffer = Data(count: viewCapacity)
            func read() -> Int {
                buffer.withUnsafeMutableBytes { bytes in
                    hoc_macos_view(handle, bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count)
                }
            }
            var length = read()
            if length > buffer.count {
                // The size probe also projects every legal move, shot, and spell cell. Keep
                // the larger capacity for later reads instead of projecting each turn twice.
                viewCapacity = max(length, viewCapacity * 2)
                buffer = Data(count: viewCapacity)
                length = read()
            }
            guard length > 0, length <= buffer.count else {
                throw EngineError(message: "The Zig engine could not produce a battle view.")
            }
            buffer.count = length
            return buffer
        }
        return try JSONDecoder().decode(BattleView.self, from: data)
    }

    func logSteps() -> String? {
        lock.withLock {
            let size = hoc_macos_log_steps(handle, nil, 0)
            guard size > 0 else { return nil }
            var bytes = [UInt8](repeating: 0, count: size)
            guard hoc_macos_log_steps(handle, &bytes, size) == size else { return nil }
            return String(decoding: bytes, as: UTF8.self)
        }
    }

    func logStateMismatch(_ digest: String) -> String? {
        lock.withLock {
            var message = [UInt8](repeating: 0, count: 512)
            let bytes = Array(digest.utf8)
            if hoc_macos_check_log_state(handle, bytes, bytes.count, &message, message.count) { return nil }
            return String(decoding: message.prefix { $0 != 0 }, as: UTF8.self)
        }
    }

    func choose(_ cell: Cell) -> Bool { lock.withLock { hoc_macos_choose_cell(handle, cell.x, cell.y) } }
    func previewThrough(_ point: CGPoint) -> BattleThroughAim? {
        let data = lock.withLock {
            var buffer = Data(count: 8192)
            let length = buffer.withUnsafeMutableBytes { bytes in
                hoc_macos_preview_through(handle, point.x, point.y, bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count)
            }
            guard length > 0, length <= buffer.count else { return Data() }
            buffer.count = length
            return buffer
        }
        return try? JSONDecoder().decode(BattleThroughAim.self, from: data)
    }
    func inspectRange(shooter: Int, revision: Int) -> [BattleInspectedRangeCell] {
        guard let id = UInt8(exactly: shooter), let revision = UInt32(exactly: revision) else { return [] }
        let data = lock.withLock {
            var buffer = Data(count: 16 * 1024)
            let length = buffer.withUnsafeMutableBytes { bytes in
                hoc_macos_inspect_range(handle, id, revision, bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count)
            }
            guard length > 0, length <= buffer.count else { return Data() }
            buffer.count = length
            return buffer
        }
        return (try? JSONDecoder().decode([BattleInspectedRangeCell].self, from: data)) ?? []
    }
    func fireThrough(_ point: CGPoint) -> Bool {
        lock.withLock { hoc_macos_fire_through(handle, point.x, point.y) }
    }
    func attack(_ target: Int, from angle: BattleAttackAngle) -> Bool {
        guard let id = UInt8(exactly: target) else { return false }
        return lock.withLock {
            hoc_macos_attack_angle(handle, id, angle.cell.x, angle.cell.y, angle.side?.rawValue ?? -1)
        }
    }
    func select(_ stack: Int) -> Bool {
        guard let id = UInt8(exactly: stack) else { return false }
        return lock.withLock { hoc_macos_select_stack(handle, id) }
    }
    func clearDeploymentSelection() -> Bool {
        lock.withLock { hoc_macos_clear_deployment_selection(handle) }
    }
    func ready() -> Bool { lock.withLock { hoc_macos_ready(handle) } }
    func perform(_ command: TurnCommand) -> Bool { lock.withLock { hoc_macos_turn_command(handle, command.raw) } }
    func chooseSpell(_ spell: Int32?) -> Bool { lock.withLock { hoc_macos_choose_spell(handle, spell ?? -1) } }
    func rotateFireWall() -> Bool { lock.withLock { hoc_macos_rotate_fire_wall(handle) } }
    func playOpponent(forced: Bool = false) -> Bool { lock.withLock { hoc_macos_opponent_turn(handle, forced) } }

    func suggestion() -> BattleSuggestion? {
        guard let board = lock.withLock({ hoc_macos_suggestion_board(handle) }) else { return nil }
        defer { hoc_macos_release_suggestion_board(board) }
        var result = Data(count: 4096)
        let count = withExtendedLifetime(self) {
            result.withUnsafeMutableBytes { bytes in
                hoc_macos_suggest(board, bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count)
            }
        }
        guard count > 0 && count <= result.count else { return nil }
        result.count = count
        return try? JSONDecoder().decode(BattleSuggestion.self, from: result)
    }

    func opponentTurnView(forced: Bool = false) async throws -> BattleView? {
        try await withCheckedThrowingContinuation { continuation in
            let worker = Thread {
                continuation.resume(with: Result {
                    guard self.playOpponent(forced: forced) else { return nil }
                    return try self.view()
                })
            }
            // Zig search and projection use stack-backed workspaces larger than the Swift task pool's worker stack.
            worker.name = "Heroes of Crypto opponent"
            worker.stackSize = 8 * 1024 * 1024
            worker.qualityOfService = .userInitiated
            worker.start()
        }
    }
}
