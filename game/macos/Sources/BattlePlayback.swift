import Foundation

struct BattleWaterShieldBreak {
    let stack: Stack
    let position: CGPoint
    let facing: CGFloat
    let started: Date
    var interruptedAt: Date? = nil

    var duration: TimeInterval {
        let rules = BattleWaterShieldRules.bundled
        return stack.name == "Mermaid" ? rules.shellSeconds : rules.ringSeconds
    }

    var endsAt: Date { min(started.addingTimeInterval(duration), interruptedAt ?? .distantFuture) }
}

struct BattleFlagStatus {
    let responded: Bool
    let immobilized: Bool
    let waiting: Bool
    let stunned: Bool
}

struct BattleCombatCue {
    enum DamageTone { case fireWall, fireShield, fireBreath, reflection, petrifyingGaze, chainLightning, poison, lastFuse }

    enum Kind {
        case health(delta: Double, casualties: Int)
        case status(name: String, kind: StackStatus.Kind)
    }

    let id = UUID()
    let stack: Stack
    let position: CGPoint
    let kind: Kind
    let started: Date
    var damageTone: DamageTone? = nil
    var silentHurt = false
    var statusArt: String? = nil
    var statusSource: Faction? = nil
    var borrowedIcon = false
    var flashes = false
    var replacedAt: Date? = nil
    var resultFacing: CGFloat? = nil
    var resultResponded = false
    var resultLane: Int? = nil
    var attackGain: Int? = nil

    var duration: TimeInterval {
        switch kind {
        case .health: BattleFloatingResult.style.displayDuration
        case .status:
            isDeepWoundsImpact ? BattleFloatingResult.style.duration : statusMotion?.duration ?? BattleStatusEffects.overheadDuration
        }
    }

    var endsAt: Date { min(started.addingTimeInterval(duration), replacedAt ?? .distantFuture) }

    var statusName: String? {
        if case let .status(name, _) = kind { return name }
        return nil
    }

    var isDeepWoundsImpact: Bool { statusName == "Deep Wounds" && !borrowedIcon }

    var statusClip: BattleStatusEffects.Clip? {
        guard !borrowedIcon, statusName != "Miss", let name = statusArt ?? statusName else { return nil }
        return BattleStatusEffects.bundled?.clips[name]
    }

    var statusMotion: BattleStatusEffects.FlagMotion? {
        guard !borrowedIcon, let name = statusArt ?? statusName else { return nil }
        return BattleStatusEffects.bundled?.flagMotions?[name]
    }
}

/// A presentation timeline for one accepted engine update. All times are relative to one clock.
/// The browser's spawnAbilityStealVfx: Predatory Assimilation's claw carries the stolen card from the victim's flag to
/// the thief's, starting at the thief's own contact.
struct BattleAbilitySteal: Equatable {
    let thief: Stack
    let victim: Stack
    /// Logical board points, kept for a stack that leaves the board.
    let thiefPosition: CGPoint
    let victimPosition: CGPoint
    let name: String
    let started: Date
    /// Several cards from one strike stack above the flag.
    let index: Int

    var endsAt: Date { started.addingTimeInterval(BattleStatusEffects.overheadDuration) }
}

/// The browser's spawnInfestHatch: an Arachna that Infest raised stays hidden while its victim's death plays, then
/// hatches from the corpse in authored cels until its body takes over.
struct BattleInfestHatch: Equatable {
    let stack: Int
    let creature: String
    let started: Date
    let handoff: Date
    let endsAt: Date

    init(stack: Int, creature: String, started: Date, style: BattleStatusEffects.InfestHatch) {
        self.stack = stack
        self.creature = creature
        self.started = started
        handoff = started.addingTimeInterval(style.handoff)
        endsAt = started.addingTimeInterval(style.duration)
    }
}

@MainActor
struct BattlePlayback {
    // The web moves 16 cells per simulation second at one quarter real-time speed.
    private static let walkCellsPerSecond = 4.0

    struct Action {
        let moment: Moment
        let counterattack: Counterattack?
        let start: TimeInterval
        let arrival: TimeInterval
        let landingEnd: TimeInterval
        let moveEnd: TimeInterval
        let actionEnd: TimeInterval
        let projectile: BattleProjectile?
        let release: TimeInterval?
        let impact: TimeInterval
        let pose: CreatureAction?
        let direction: String?
        let route: [Cell]
        let routeDistance: Double
        let rapidCharge: BattleRapidCharge?
        let regenerationGift: BattleRegenerationGift?
        let movementStart: MovementState?
        let startPosition: CGPoint?
        let attackPosition: CGPoint?
        let target: CGPoint?
        let skewerContact: CGPoint?
        let damageCast: BattleDamageCast?
        let fireTraversal: BattleFireTraversal?
        let castling: BattleCastling?
        let chakram: BattleChakram?
        let stone: BattleProjectile.StoneThrow?
        let spear: BattleProjectile.SpearStrike?
        let axe: BattleProjectile.AxeThrow?
        let stoneFracture: BattleProjectile.StoneFracture?

        var completesAt: TimeInterval { max(actionEnd, impact) }
        var shotFlight: Range<TimeInterval>? {
            // Spells share the release clock, but their effects draw the entire flight.
            guard moment.kind == .shot || moment.kind == .obstacle, let release, release < impact else { return nil }
            return release..<impact
        }

        var piercingImpactContacts: [Moment.RayContact] {
            guard projectile?.impact != nil, shotFlight != nil else { return [] }
            return (moment.rayContacts ?? []).filter { contact in
                !(moment.misses ?? []).contains { $0.actor == moment.actor && $0.target == contact.target }
            }
        }

        func rayContactTime(_ contact: Moment.RayContact) -> TimeInterval {
            guard let release else { return impact }
            return release + (impact - release) * contact.progress
        }
    }

    struct Reaction {
        let start: TimeInterval
        let duration: TimeInterval
        let action: CreatureAction
        var reflectedFrom: CGPoint? = nil
        /// The clip's own length when the reaction holds its last cel beyond it.
        var playback: TimeInterval? = nil
        var end: TimeInterval { start + duration }
    }

    struct CyclopsDeath {
        let stack: Stack
        let position: CGPoint
        let origin: CGPoint
        let facing: CGFloat
        let started: Date

        var endsAt: Date { started.addingTimeInterval(BattleCyclopsDeath.duration) }
    }

    struct IceDeath {
        let stack: Stack
        let position: CGPoint
        let facing: CGFloat
        let started: Date

        var endsAt: Date { started.addingTimeInterval(BattleIceMaterial.duration) }
    }

    struct FireTransition {
        /// FireWallLayer's IGNITE_SECONDS and BURNOUT_SECONDS, which run on the browser's effect clock.
        static let ignition = BrowserEffectClock.real(0.32)
        static let burnout = BrowserEffectClock.real(0.5)

        let ignites: Bool
        let started: Date

        var endsAt: Date { started.addingTimeInterval(ignites ? Self.ignition : Self.burnout) }

        func opacity(at time: Date) -> Double {
            let progress = min(1, max(0, time.timeIntervalSince(started) / (ignites ? Self.ignition : Self.burnout)))
            return ignites ? progress : 1 - progress
        }
    }

    struct SmokeDeparture {
        let tile: BattleTerrainTile
        let at: Date
    }

    struct VineCast {
        let origin: Cell
        let target: Cell
        let release: Date
    }

    struct HelpingHandLink {
        let caster: Stack
        let recipient: Stack
        let penalty: Int
    }

    private struct TimedHelpingHandLink {
        let link: HelpingHandLink
        let visible: Range<TimeInterval>
    }

    struct Landing {
        let started: Date
        let endsAt: Date
        let facing: CGFloat
    }

    struct MovementState {
        let facing: CGFloat
        let wheelDistance: Double?
    }

    let started: Date
    let actions: [Action]
    let swordImpacts: [BattleSwordImpact]
    let fireShieldImpacts: [BattleFireShieldImpact]
    let fireBreathBurns: [BattleFireBreathBurn]
    let fuseBlasts: [BattleFuseBlast]
    let abilitySteals: [BattleAbilitySteal]
    /// The contact of each stack's lucky blow this command, which washes it gold.
    let luckyWashes: [Int: TimeInterval]
    let infestHatches: [BattleInfestHatch]
    let shakes: [BattleScreenShake]
    let chainLightning: [BattleChainLightning]
    let chakramWounds: [BattleChakram.Wound]
    let piercingSpearImpacts: [BattleProjectile.SpearImpact]
    let whirlpools: [BattleWhirlpoolCast]
    let resurrections: [BattleResurrection]
    let poisonClouds: [BattlePoisonCloud]
    let cannonGases: [BattleCannonGas]
    let reactions: [Int: [Reaction]]
    let fallen: [Stack]
    let idleResumes: [Int: Date]
    let previousAmounts: [Int: Int]
    let previousActive: Int?
    private let previousAutomatedActive: Int?
    let combatCues: [BattleCombatCue]
    let waterShieldBreaks: [BattleWaterShieldBreak]
    let lastFuseTimes: [TimeInterval]
    let gravechains: [BattleGravechain.Wave]
    let cyclopsDeaths: [CyclopsDeath]
    let zenaDeaths: [BattleZenaDeath]
    let iceDeaths: [IceDeath]
    let covenantBreaks: [Int: Date]
    let covenantAbsorbs: [Int: Date]
    let fireTransitions: [Cell: FireTransition]
    let smokeDepartures: [SmokeDeparture]
    let vineCasts: [VineCast]
    private let helpingHandTimeline: [TimedHelpingHandLink]?
    let landings: [Int: Landing]
    let movementStates: [Int: MovementState]
    let responseFeedback: [Int: Date]
    let resetsCombatCues: Bool
    let duration: TimeInterval
    var fightResultsDelay: TimeInterval {
        let iceEnd = iceDeaths.map(\.endsAt).max()?.timeIntervalSince(started) ?? 0
        return BattleResultsTiming.bundled.revealDelay(afterAnimation: max(duration, iceEnd, chainLightning.map(\.ends).max() ?? 0))
    }
    let narrowingFrom: Int?
    let narrowingStarts: TimeInterval
    private let initialPositions: [Int: CGPoint]
    private let preparedSpell: String?
    private let initialMovementStates: [Int: MovementState]
    private let previousStacks: [Int: Stack]
    private let contacts: [Int: TimeInterval]
    private let statusContacts: [Int: TimeInterval]
    private let shieldApplications: [Int: TimeInterval]
    private let freezeContacts: [Int: TimeInterval]
    private let paralysisContacts: [Int: TimeInterval]
    private let casualtyContacts: [Int: [(time: TimeInterval, casualties: Int)]]
    private let spawns: Set<Int>
    /// When each self-resurrecting stack lies as a ghost between its death clip and the rise.
    private let resurrectionGhosts: [Int: Range<TimeInterval>]
    /// The web's RESURRECTION_RISE_DELAY_MS, with the fallen body drawn at its ghost opacity.
    static let resurrectionGhostSeconds: TimeInterval = 0.15

    init(moments: [Moment] = [], previous: BattleView? = nil, next: BattleView? = nil,
         idleResumes: [Int: Date] = [:], priorResponseFeedback: [Int: Date] = [:],
         priorFireTransitions: [Cell: FireTransition] = [:], priorCombatCues: [BattleCombatCue] = [],
         priorCovenantBreaks: [Int: Date] = [:], priorCovenantAbsorbs: [Int: Date] = [:],
         priorCyclopsDeaths: [CyclopsDeath] = [],
         priorZenaDeaths: [BattleZenaDeath] = [],
         priorIceDeaths: [IceDeath] = [],
         priorWaterShieldBreaks: [BattleWaterShieldBreak] = [],
         priorGravechains: [BattleGravechain.Wave] = [],
         priorAbilitySteals: [BattleAbilitySteal] = [],
         priorInfestHatches: [BattleInfestHatch] = [],
         priorLandings: [Int: Landing] = [:], priorMovementStates: [Int: MovementState] = [:], replay: Bool = false) {
        let started = Date()
        self.started = started
        let before = Dictionary(uniqueKeysWithValues: (previous?.stacks ?? []).map { ($0.id, $0) })
        let after = Dictionary(uniqueKeysWithValues: (next?.stacks ?? []).map { ($0.id, $0) })
        let staged = moments.flatMap(\.playbackMoments)
        let fuseSources = Set(staged.flatMap { ($0.lastFuseExplosions ?? []).map(\.source) })
        var positions = before.mapValues { BattlefieldProjection.logicalCenter($0.cells) }
        var movementStates = priorMovementStates.filter { before[$0.key] != nil }
        resetsCombatCues = previous == nil
        initialPositions = positions
        initialMovementStates = movementStates
        previousStacks = before
        previousAmounts = before.mapValues(\.amount)
        previousActive = previous?.active
        previousAutomatedActive = previous?.opponentTurn == true ? previous?.active : nil
        preparedSpell = !replay && previous?.playerTurn == true ? previous?.spell?.name : nil
        fallen = (previous?.stacks ?? []).filter { after[$0.id] == nil && next != nil }
        // The engine revives a dead Resurrection holder in place and takes the ability away. Spending the last
        // Resurrection cast takes it away too, from a caster that never died.
        let resurrectionCasters = Set(moments.flatMap(\.playbackMoments).compactMap {
            $0.kind == .spell && $0.spell == "Resurrection" ? $0.actor : nil
        })
        let revived = before.values.filter {
            $0.abilities.contains("Resurrection") && after[$0.id]?.abilities.contains("Resurrection") == false &&
                !resurrectionCasters.contains($0.id)
        }
        spawns = previous == nil ? [] : Set(after.keys).subtracting(before.keys)

        var cursor: TimeInterval = 0
        var phases = [Action]()
        var swordContacts = [BattleSwordImpact]()
        var shieldBurns = [BattleFireShieldImpact]()
        var breathBurns = [BattleFireBreathBurn]()
        var blasts = [BattleFuseBlast]()
        var shaking = [BattleScreenShake]()
        var lightningCasts = [BattleChainLightning]()
        var bladeWounds = [BattleChakram.Wound]()
        var spearImpacts = [BattleProjectile.SpearImpact]()
        var whirlpoolCasts = [BattleWhirlpoolCast]()
        var clouds = [BattlePoisonCloud]()
        var rises = [BattleResurrection]()
        var changes = [Int: [Reaction]]()
        var hitTimes = [Int: TimeInterval]()
        var fuseContacts = [Int: TimeInterval]()
        var detonations = [TimeInterval]()
        let gravechainStyle = BattleGravechain.Style.bundled
        var chains = previous == nil ? [] : priorGravechains.filter { $0.endsAt > started }
        var steals = previous == nil ? [] : priorAbilitySteals.filter { $0.endsAt > started }
        var luckyWashes = [Int: TimeInterval]()
        var feedback = priorResponseFeedback.filter { after[$0.key] != nil && $0.value > started }
        var cues = previous == nil ? [] : priorCombatCues.filter {
            $0.endsAt.addingTimeInterval(BattleStatusEffects.overheadDuration) > started
        }
        var statusTimes = [Int: TimeInterval]()
        var freezeTimes = [Int: TimeInterval]()
        var paralysisTimes = [Int: TimeInterval]()
        var shieldApplicationTimes = [Int: TimeInterval]()
        var lethalContacts = [Int: TimeInterval]()
        var dissolves = [BattleWaterShieldBreak]()
        var fragments = previous == nil ? [] : priorCyclopsDeaths.filter { $0.endsAt > started }
        let brutalityCuts = BattleZenaDeath.rules?.cuts ?? [:]
        var decapitations = previous == nil ? [] : priorZenaDeaths.filter { $0.endsAt > started && after[$0.stack.id] == nil }
        var shatteredIce = previous == nil ? [] : priorIceDeaths.filter { $0.endsAt > started && before[$0.stack.id] == nil }
        let covenantBreak = BrowserEffectClock.real(BattleCovenantTiming.breakSeconds)
        let covenantAbsorb = BrowserEffectClock.real(BattleCovenantTiming.absorbSeconds)
        var shatteredCovenants = priorCovenantBreaks.filter { started.timeIntervalSince($0.value) < covenantBreak }
        var absorbedByCovenant = priorCovenantAbsorbs.filter { started.timeIntervalSince($0.value) < covenantAbsorb }
        var recordedShields = Set<Int>()
        func dissolveShield(_ id: Int, at time: TimeInterval) {
            guard let stack = before[id] ?? after[id], recordedShields.insert(id).inserted else { return }
            let position = positions[id] ?? BattlefieldProjection.logicalCenter(stack.cells)
            let action = phases.last { $0.moment.actor == id && $0.start <= time }
            let facing = Self.facing(for: stack, action: action, elapsed: time)
            dissolves.append(BattleWaterShieldBreak(stack: stack, position: position, facing: facing,
                                                   started: started.addingTimeInterval(time)))
        }
        var displayedHealth = [Int: Double]()
        var displayedCasualties = [Int: Int]()
        var displayedStatuses = [Moment.StatusApplication]()
        var casualtyTimes = [Int: [(time: TimeInterval, casualties: Int)]]()
        func healthCue(_ target: Int, delta: Double, casualties: Int, at time: TimeInterval,
                       tone: BattleCombatCue.DamageTone? = nil, silentHurt: Bool = false) {
            guard abs(delta) > 0.001 || casualties > 0, let stack = before[target] ?? after[target] else { return }
            if casualties != 0 { casualtyTimes[target, default: []].append((time, casualties)) }
            let position = positions[target] ?? BattlefieldProjection.logicalCenter(stack.cells)
            let arrival = started.addingTimeInterval(time)
            let action = phases.last { $0.moment.actor == target && $0.start <= time }
            cues.append(BattleCombatCue(stack: stack, position: position, kind: .health(delta: delta, casualties: casualties),
                                        started: arrival, damageTone: tone, silentHurt: silentHurt,
                                        resultFacing: Self.facing(for: stack, action: action, elapsed: time),
                                        resultResponded: stack.responded || (feedback[target] ?? .distantPast) > arrival))
        }

        func statusCue(_ name: String, kind: StackStatus.Kind, for stack: Stack, at time: TimeInterval,
                       source: Stack? = nil, art: String? = nil, borrowedIcon: Bool = false, flashes: Bool = true,
                       restart: Bool = false, attackGain: Int? = nil) {
            let date = started.addingTimeInterval(time)
            let position = positions[stack.id] ?? BattlefieldProjection.logicalCenter(stack.cells)
            let clip = BattleStatusEffects.bundled?.clips[art ?? name]
            let motion = BattleStatusEffects.bundled?.flagMotions?[art ?? name]
            if restart || (!borrowedIcon && (clip != nil || motion != nil)), let active = cues.lastIndex(where: {
                guard case let .status(visibleName, _) = $0.kind else { return false }
                return $0.stack.id == stack.id && visibleName == name && $0.started <= date && $0.endsAt > date
            }) {
                if restart || clip?.restarts == true || motion?.restarts == true { cues[active].replacedAt = date }
                else { return }
            }
            cues.append(BattleCombatCue(stack: stack, position: position, kind: .status(name: name, kind: kind),
                                        started: date, statusArt: art, statusSource: name == "Stun" ? source?.faction : nil,
                                        borrowedIcon: borrowedIcon, flashes: flashes, attackGain: attackGain))
        }
        func statusCues(_ applications: [Moment.StatusApplication], at time: TimeInterval, source: Stack? = nil) {
            for (index, status) in applications.enumerated() where !applications.prefix(index).contains(status) {
                guard status.name != "Absolving Arrow",
                      let stack = after[status.target] ?? before[status.target],
                      status.borrowedFrom != nil || !BattleStatusEffects.isPassive(status.name) else { continue }
                statusTimes[status.target] = max(statusTimes[status.target] ?? time, time)
                if status.kind == .buff, status.name == "Water Shield" {
                    shieldApplicationTimes[status.target] = min(shieldApplicationTimes[status.target] ?? time, time)
                }
                if status.kind != .buff, status.name == "Freeze" {
                    freezeTimes[status.target] = min(freezeTimes[status.target] ?? time, time)
                }
                if status.kind != .buff, status.name == "Paralysis" {
                    paralysisTimes[status.target] = min(paralysisTimes[status.target] ?? time, time)
                }
                if let victim = status.borrowedFrom.flatMap({ before[$0] }) {
                    statusCue("Borrowed Grace", kind: .buff, for: victim, at: time, flashes: false, restart: true)
                    let icon = BattleStatusEffects.bundled?.borrowedClips.contains(status.name) != true
                    statusCue(status.name, kind: status.kind, for: stack, at: time + BattleStatusEffects.overheadDuration,
                              borrowedIcon: icon, restart: true)
                } else if status.name == "Deep Wounds" {
                    let level = [3, 2, 1].first { source?.abilities.contains("Deep Wounds Level \($0)") == true } ?? 1
                    statusCue(status.name, kind: status.kind, for: stack, at: time, source: source, art: "Deep Wounds \(level)")
                } else {
                    statusCue(status.name, kind: status.kind, for: stack, at: time, source: source,
                              attackGain: status.attackGain.flatMap { Int(exactly: $0) })
                }
            }
        }
        func react(_ id: Int, at impact: TimeInterval, exchanging group: [Action] = [],
                   lethal: Bool? = nil, cyclopsOrigin: CGPoint? = nil, zenaDirection: CGPoint? = nil,
                   reflector: Stack? = nil) -> TimeInterval {
            guard let stack = before[id] else { return impact }
            if let ice = shatteredIce.first(where: { $0.stack.id == id }) {
                return ice.started.timeIntervalSince(started) + BattleIceMaterial.fractureDuration
            }
            hitTimes[id] = impact
            let dead = lethal ?? (after[id] == nil)
            if dead { lethalContacts[id] = min(lethalContacts[id] ?? impact, impact) }
            if dead && (Self.hasFreeze(stack) || (freezeTimes[id] ?? .infinity) < impact) {
                let position = positions[id] ?? BattlefieldProjection.logicalCenter(stack.cells)
                let lastAction = phases.last { $0.moment.actor == id && $0.start <= impact }
                let facing = Self.facing(for: stack, action: lastAction, elapsed: impact)
                shatteredIce.append(IceDeath(stack: stack, position: position, facing: facing,
                                             started: started.addingTimeInterval(impact)))
                // Keep the living statue until contact. The fracture owns the body from then on.
                changes[id, default: []].append(Reaction(start: impact, duration: 0, action: .death))
                return impact + BattleIceMaterial.fractureDuration
            }
            let swing = group.first { $0.moment.actor == id && $0.pose != nil }
            // The outgoing swing is also the reaction pose in a simultaneous exchange.
            if swing != nil && !dead { return impact }
            let start = max(impact, swing?.completesAt ?? impact)
            let action: CreatureAction = dead ? .death : .hit
            let clip = CreatureAnimation.timing(for: stack.name, action: action, direction: nil)
            let duration = clip?.duration ?? (dead ? 0.56 : reflector == nil ? 0.24 : 0.33)
            let reflectedFrom = reflector.map { positions[$0.id] ?? BattlefieldProjection.logicalCenter($0.cells) }
            changes[id, default: []].append(Reaction(start: start, duration: duration, action: action,
                                                    reflectedFrom: reflectedFrom))
            if let origin = cyclopsOrigin, let position = positions[id] {
                let lastAction = phases.last { $0.moment.actor == id && $0.start <= start }
                let facing = Self.facing(for: stack, action: lastAction, elapsed: start)
                fragments.append(CyclopsDeath(stack: stack, position: position, origin: origin, facing: facing,
                                              started: started.addingTimeInterval(start)))
            }
            if dead, let direction = zenaDirection, let position = positions[id], brutalityCuts[stack.name] != nil {
                let lastAction = phases.last { $0.moment.actor == id && $0.start <= impact }
                let facing = lastAction.map { Self.facing(for: stack, action: $0, elapsed: impact) }
                    ?? movementStates[id]?.facing ?? Self.homeFacing(for: stack)
                decapitations.append(BattleZenaDeath(stack: stack, position: position, direction: direction, facing: facing,
                    impact: started.addingTimeInterval(impact), started: started.addingTimeInterval(start)))
            }
            return start + duration
        }

        func plan(_ moment: Moment, at start: TimeInterval, counterattack: Counterattack? = nil,
                  flight: Moment.ChakramFlight? = nil, zenaKills: Set<Int> = [],
                  shortenMeleeRecovery: Bool = false) -> Action {
            let stack = after[moment.actor] ?? before[moment.actor]
            let route = moment.route.reduce(into: [Cell]()) { route, cell in
                if route.last != cell { route.append(cell) }
            }
            let routeDistance = Self.travelDistance(route)
            let movementStart = stack.map { stack in
                let prior = movementStates[stack.id]
                let carriesWheel = CreatureAnimation.keepsWalkPhaseAtRest(for: stack.name)
                return MovementState(facing: prior?.facing ?? Self.homeFacing(for: stack),
                                     wheelDistance: carriesWheel ? prior?.wheelDistance ?? 0 : nil)
            }
            let requestedPose: CreatureAction? = switch moment.kind {
            case .melee: .meleeAttack
            case .shot: .attack
            case .obstacle: (moment.obstacleRanged ?? (stack?.selectedAttack == .ranged)) ? .attack : .meleeAttack
            case .spell: stack?.name == "Harpy" && moment.spell == "Castling" ? nil : .cast
            default: nil
            }
            let rapidCharge: BattleRapidCharge? = if requestedPose == .meleeAttack, route.count > 1,
                let mover = before[moment.actor] ?? stack {
                BattleRapidCharge(stack: mover, path: route.map { Self.center(at: $0, for: mover) },
                                  facing: movementStart?.facing ?? Self.homeFacing(for: mover),
                                  baseSpeed: Self.walkCellsPerSecond)
            } else { nil }
            let arrival = start + (rapidCharge?.duration ?? Self.travelTime(distance: routeDistance, flying: stack?.flies == true))
            let landing = route.count > 1 ? stack.map { CreatureAnimation.landingDuration(for: $0.name) } ?? 0 : 0
            let landingEnd = arrival + landing
            // Plain moves hand off at arrival. A flying melee approach plays the complete landing before contact.
            let moveEnd = moment.kind == .melee && stack?.flies == true ? landingEnd : arrival
            let attackPosition = route.last.map { Self.center(at: $0, for: stack) } ?? positions[moment.actor]
            let capturedTarget = flight?.contacts.first.flatMap { positions[$0.target] }
            let targetPosition = capturedTarget ?? moment.projectileEnd?.point ?? moment.splash.map { BattlefieldProjection.logicalCenter([$0.center]) }
                ?? moment.target.flatMap { positions[$0] }
                ?? moment.aim.map { BattlefieldProjection.logicalCenter([$0]) }
            let launchesProjectile = moment.kind == .shot || (moment.kind == .obstacle && requestedPose == .attack)
            let spear: BattleProjectile.SpearStrike? = {
                guard moment.kind == .shot || moment.kind == .melee,
                      let shooter = before[moment.actor], shooter.abilities.contains("Piercing Spear"),
                      !shooter.statuses.contains(where: { $0.name == "Break" && $0.laps > 0 }),
                      let origin = attackPosition, let id = moment.target, let victim = before[id],
                      let landing = positions[id] else { return nil }
                let dx = landing.x - origin.x
                let priorFacing = movementStart?.facing ?? Self.homeFacing(for: shooter)
                let facing: CGFloat = abs(dx) > 0.03 ? (dx > 0 ? 1 : -1) : priorFacing
                let victimFacing = abs(dx) > 0.03 && (counterattack != nil || moment.counterattack?.actor == id)
                    ? -facing : movementStates[id]?.facing ?? Self.homeFacing(for: victim)
                return .init(shooter: shooter, victim: victim, origin: origin, landing: landing, facing: facing,
                             victimFacing: victimFacing, ranged: moment.kind == .shot)
            }()
            let stone: BattleProjectile.StoneThrow? = {
                guard launchesProjectile, let stack, stack.name == "Gargantuan", let attackPosition, let targetPosition else { return nil }
                let victim = moment.kind == .shot && moment.splash == nil ? moment.target.flatMap { before[$0] } : nil
                let landing = victim.flatMap { positions[$0.id] } ?? targetPosition
                let dx = landing.x - attackPosition.x
                let facing = abs(dx) > 0.03 ? (dx > 0 ? CGFloat(1) : -1) : movementStart?.facing ?? Self.homeFacing(for: stack)
                return .init(shooter: stack, origin: attackPosition, landing: landing, victim: victim, facing: facing)
            }()
            let axe: BattleProjectile.AxeThrow? = {
                guard launchesProjectile, let stack, stack.name == "Orc", let attackPosition, let targetPosition else {
                    return nil
                }
                let victim = moment.kind == .shot && moment.splash == nil && moment.piercing != true
                    ? moment.target.flatMap { before[$0] } : nil
                let landing = victim.flatMap { positions[$0.id] } ?? targetPosition
                let facing = BattleProjectile.facing(from: attackPosition, to: landing,
                    previous: movementStart?.facing ?? Self.homeFacing(for: stack))
                let victimFacing = victim.flatMap { target in
                    moment.counterattack?.actor == target.id ? -facing : movementStates[target.id]?.facing
                }
                return .init(shooter: stack, origin: attackPosition, landing: landing, victim: victim,
                             facing: facing, victimFacing: victimFacing)
            }()
            let throwsDisc = moment.kind == .shot && (flight != nil || (stack?.name == "Zena" &&
                stack?.abilities.contains("Chakram") == true && stack?.statuses.contains { $0.name == "Break" } != true))
            func discRecipient(_ id: Int, at point: CGPoint) -> BattleChakram.Point? {
                guard let target = before[id] else { return nil }
                var facing = movementStates[id]?.facing ?? Self.homeFacing(for: target)
                if let reply = moment.counterattack, reply.actor == id, let aim = positions[reply.target], abs(aim.x - point.x) > 0.03 {
                    facing = aim.x > point.x ? 1 : -1
                }
                return BattleChakram.torso(target, at: point, towardNeck: zenaKills.contains(id), facing: facing)
            }
            let primaryDiscPoint = targetPosition.flatMap { point -> BattleChakram.Point? in
                guard throwsDisc else { return nil }
                if let contact = flight?.contacts.first, contact.kind == .shield, let cell = contact.route.last {
                    return BattleChakram.Point(logical: BattlefieldProjection.logicalCenter([cell]))
                }
                let target = flight?.contacts.first?.target ?? moment.target
                return target.flatMap { discRecipient($0, at: point) } ?? BattleChakram.Point(logical: point)
            }
            let direction: String? = {
                guard let attackPosition, let targetPosition else { return nil }
                if let stone, let field = BattlefieldProjection.worldUnits { return stone.direction(in: field) }
                if let spear, spear.ranged, let field = BattlefieldProjection.worldUnits { return spear.direction(in: field) }
                if let axe, let field = BattlefieldProjection.worldUnits { return axe.direction(in: field) }
                if let stack, stack.name == "Zena", let primaryDiscPoint {
                    let field = BattlefieldProjection.worldUnits
                    let origin = BattleChakram.torso(stack, at: attackPosition).position(in: field, spriteCellSize: 1)
                    let contact = primaryDiscPoint.position(in: field, spriteCellSize: 1)
                    // The browser chooses the throw cel from the visible contact height.
                    let distance = origin.y - contact.y
                    return abs(distance) < 0.35 ? nil : distance > 0 ? "up" : "down"
                }
                return BattleProjectile.direction(from: attackPosition, to: targetPosition,
                    shooter: stack?.footprint ?? .single, victim: moment.target.flatMap { before[$0]?.footprint } ?? .single)
            }()
            let shooter = throwsDisc ? "Zena" : stack?.name == "Zena" ? nil : stack?.name
            let projectile = launchesProjectile ? BattleProjectile.forShooter(shooter) : nil
            let timing = requestedPose.flatMap { action in
                stack.flatMap { CreatureAnimation.timing(for: $0.name, action: action, direction: direction,
                                                         releaseFrame: projectile?.releaseFrame) }
            }
            let ordinaryZenaShot = stack?.name == "Zena" && launchesProjectile && !throwsDisc
            let pose = ordinaryZenaShot || (requestedPose == .cast && timing == nil) ? nil : requestedPose
            let fullDuration = pose == nil ? 0 : timing?.duration ?? 0.62
            let actionTime = shortenMeleeRecovery && moment.kind == .melee
                ? min(fullDuration, timing?.lethalMeleeDuration ?? 0.15) : fullDuration
            let castling: BattleCastling? = {
                guard moment.kind == .spell, moment.spell == "Castling", let caster = stack,
                      let passenger = moment.target, let origin = attackPosition, let pickup = positions[passenger],
                      let arrivedCaster = after[caster.id], let arrivedPassenger = after[passenger],
                      BattlefieldProjection.logicalCenter(arrivedCaster.cells) == pickup,
                      BattlefieldProjection.logicalCenter(arrivedPassenger.cells) == origin else { return nil }
                let start = moveEnd + (replay && caster.name != "Harpy" ? actionTime : 0)
                return BattleCastling(caster: caster, passenger: passenger, origin: origin, pickup: pickup, start: start,
                                      facing: movementStart?.facing ?? Self.homeFacing(for: caster))
            }()
            var actionEnd = moveEnd + actionTime
            var destination = flight != nil || moment.projectileEnd != nil || moment.splash != nil ? targetPosition :
                moment.aimSide.flatMap { side in moment.aim.map { side.point(on: $0) } } ?? targetPosition
            if let stone { destination = stone.landing }
            if let spear, spear.ranged { destination = spear.landing }
            if let axe { destination = axe.landing }
            var release: TimeInterval?
            var chakram: BattleChakram?
            // The web commits melee contact in the same tick that both opening animations start.
            var impact = moment.kind == .melee ? moveEnd : moveEnd + (timing?.impact ?? actionTime * 0.5)
            if launchesProjectile, let attackPosition, let endpoint = destination {
                let pierces = moment.piercing ?? (stack?.abilities.contains("Through Shot") == true &&
                    stack?.statuses.contains { $0.name == "Break" } != true)
                let speed = (projectile?.cellsPerSecond ?? 16) * (pierces ? projectile?.piercingSpeedMultiplier ?? 1 : 1)
                var distance = hypot(endpoint.x - attackPosition.x, endpoint.y - attackPosition.y)
                if let field = BattlefieldProjection.worldUnits,
                   let path = stone?.path(in: field, direction: direction, spriteCellSize: 1) {
                    distance = hypot(path.to.x - path.from.x, path.to.y - path.from.y)
                } else if let spear, let field = BattlefieldProjection.worldUnits {
                    let path = spear.path(in: field, direction: direction, spriteCellSize: 1)
                    distance = hypot(path.to.x - path.from.x, path.to.y - path.from.y)
                } else if let axe, let field = BattlefieldProjection.worldUnits {
                    // Web travel is measured from the painted release to visible contact, in projected cells.
                    let path = axe.path(in: field, direction: direction, spriteCellSize: 1)
                    distance = hypot(path.target.x - path.launch.point.x, path.target.y - path.launch.point.y)
                } else if shooter == "Beholder", moment.kind == .shot, moment.splash == nil, !pierces, flight == nil,
                   let body = moment.target.flatMap({ positions[$0] }), let field = BattlefieldProjection.worldUnits {
                    // The web eye flies to the figure over the painted board. The aim edge is for hit resolution.
                    let origin = field.point(x: attackPosition.x, y: attackPosition.y)
                    let target = field.point(x: body.x, y: body.y)
                    distance = hypot(target.x - origin.x, target.y - origin.y)
                    destination = body
                }
                let windup = projectile?.authoredRelease == false ? 0 : timing?.release ?? actionTime * 0.42
                release = moveEnd + windup
                impact = moveEnd + windup + max(1.0 / 60, distance / speed)
            }
            if let stack, let attackPosition, let destination, let primaryDiscPoint, let release {
                let contacts = flight?.contacts ?? []
                var recipients = [Int: BattleChakram.Point]()
                for contact in contacts.dropFirst() where contact.kind != .shield {
                    if let position = positions[contact.target] {
                        recipients[contact.target] = discRecipient(contact.target, at: position)
                    }
                }
                let dx = destination.x - attackPosition.x
                let facing = abs(dx) > 0.03 ? (dx > 0 ? CGFloat(1) : -1) : movementStart?.facing ?? Self.homeFacing(for: stack)
                let hand = BattleChakram.paintedHand(stack, at: attackPosition, toward: primaryDiscPoint,
                                                     direction: direction, facing: facing)
                let disc = BattleChakram(origin: hand.release, destination: primaryDiscPoint, returningTo: hand.catchPoint,
                                         release: release, contacts: contacts, recipients: recipients, stacks: before,
                                         releaseDiameter: hand.diameter, cellsPerSecond: projectile?.cellsPerSecond ?? 10.5)
                chakram = disc
                impact = disc.firstImpact
                actionEnd = stack.name == "Zena" ? disc.catchTime + release - moveEnd : max(actionEnd, disc.catchTime)
            }
            let damageCast = moment.kind == .spell ? BattleDamageCast(
                moment: moment, actor: stack, target: moment.target.flatMap { before[$0] },
                mirrors: (moment.mirrorSources ?? []).compactMap { before[$0] }, origin: attackPosition,
                destination: destination, direction: direction, start: moveEnd, castDuration: actionTime, replay: replay
            ) : nil
            let regenerationGift: BattleRegenerationGift? = if moment.kind == .spell, moment.spell == "Wild Regeneration",
                let caster = before[moment.actor], let id = moment.target, id != caster.id, let recipient = before[id],
                let from = attackPosition, let to = positions[id] {
                BattleRegenerationGift(caster: caster, recipient: recipient, from: from, to: to, start: moveEnd,
                                       copied: after[caster.id]?.abilities.contains("Wild Regeneration") == true)
            } else { nil }
            if let castling {
                impact = castling.end
            } else if let damageCast {
                release = damageCast.release
                impact = damageCast.impact
            } else if let regenerationGift {
                impact = regenerationGift.arrival
            } else if moment.spell == "Vine Throw", let from = stack?.anchor,
                      let to = moment.target.flatMap({ before[$0]?.anchor }) {
                let launch = moveEnd + BattleVineRules.windupSeconds
                let cells = max(abs(Int(to.x - from.x)), abs(Int(to.y - from.y)))
                release = launch
                impact = launch + BattleVineRules.growthSeconds(cells)
            } else if moment.kind == .spell && moment.statusApplications?.isEmpty == false {
                impact = actionEnd
            }
            let fireTraversal: BattleFireTraversal? = moment.crossedFire.flatMap { cells in
                guard !cells.isEmpty, route.count > 1 else { return nil }
                return BattleFireTraversal(actor: moment.actor, cells: cells, path: route.map { Self.center(at: $0, for: stack) },
                                           flying: stack?.flies == true, start: start, arrival: arrival, rapidCharge: rapidCharge)
            }
            // The browser opens the pool under the target as the caster's spell pose begins, live and in replay.
            if moment.kind == .spell, moment.spell == "Whirlpool" {
                let victim = moment.target.flatMap { before[$0] }
                if let victim, let center = positions[victim.id] {
                    whirlpoolCasts.append(.init(victim: victim.id, center: center, width: victim.footprint.width,
                                                height: victim.footprint.height, start: moveEnd))
                } else if let cell = moment.aim {
                    whirlpoolCasts.append(.init(victim: nil, center: BattlefieldProjection.logicalCenter([cell]),
                                                width: 1, height: 1, start: moveEnd))
                }
            }
            let skewerContact = Self.skewerContact(for: moment, actor: before[moment.actor],
                                                   attackPosition: attackPosition, before: before, after: after)
            // Every Cyclops and Gargantuan rock breaks apart at its contact: an area throw on its blast cell, as the
            // browser's visualImpact, and an aimed shot at the struck creature's feet.
            let stoneFracture: BattleProjectile.StoneFracture? = {
                guard launchesProjectile, release != nil, let stack, stack.name == "Cyclops" || stack.name == "Gargantuan"
                else { return nil }
                if moment.splash == nil, let id = moment.target, let victim = before[id], let position = positions[id] {
                    return .init(victim: victim, position: position,
                                 facing: movementStates[id]?.facing ?? Self.homeFacing(for: victim), start: impact)
                }
                return destination.map { .init(victim: nil, position: $0, facing: 1, start: impact) }
            }()
            let action = Action(moment: moment, counterattack: counterattack, start: start, arrival: arrival,
                          landingEnd: landingEnd, moveEnd: moveEnd,
                          actionEnd: actionEnd, projectile: projectile, release: release, impact: impact,
                          pose: pose, direction: direction, route: route, routeDistance: routeDistance, rapidCharge: rapidCharge,
                          regenerationGift: regenerationGift,
                          movementStart: movementStart, startPosition: positions[moment.actor],
                          attackPosition: attackPosition, target: destination, skewerContact: skewerContact,
                          damageCast: damageCast, fireTraversal: fireTraversal, castling: castling, chakram: chakram,
                          stone: stone, spear: spear, axe: axe, stoneFracture: stoneFracture)
            if let stack, castling != nil || routeDistance > 0 || (pose != nil && movementStates[stack.id] != nil) {
                // The board keeps the last heading through idle and starts the next move from that pose.
                movementStates[stack.id] = MovementState(facing: Self.facing(for: stack, action: action, elapsed: action.completesAt),
                    wheelDistance: movementStart?.wheelDistance.map { $0 + routeDistance })
            }
            return action
        }

        for moment in staged {
            let flights = moment.chakramFlights ?? []
            let gazes = moment.gazeImpacts ?? []
            let explosions = moment.lastFuseExplosions ?? []
            let blastHits = Dictionary(grouping: explosions.flatMap(\.hits), by: \.target)
            let mirrorHits = moment.mirrorHits ?? []
            let fireShieldHits = moment.fireShieldHits ?? []
            let reflectedTotals = Dictionary(grouping: mirrorHits + fireShieldHits, by: \.target).mapValues { hits in
                (damage: hits.reduce(0) { $0 + $1.damage }, casualties: hits.reduce(0) { $0 + $1.casualties })
            }
            let lightningHits = moment.lightningHits ?? []
            let lightningTotals = Dictionary(grouping: lightningHits, by: \.target).mapValues { hits in
                (damage: hits.reduce(0) { $0 + $1.damage }, casualties: hits.reduce(0) { $0 + $1.casualties })
            }
            let breathHits = (moment.breathHits ?? []).filter { $0.damage > 0 || $0.casualties > 0 }
            let breathTotals = Dictionary(grouping: breathHits, by: \.target).mapValues { hits in
                (damage: hits.reduce(0) { $0 + $1.damage }, casualties: hits.reduce(0) { $0 + $1.casualties })
            }
            let specialRangedKills = (moment.rangedKills ?? []).filter {
                guard after[$0.target] == nil else { return false }
                let name = before[$0.actor]?.name
                return name == "Cyclops" || name == "Zena"
            }
            func diesInExchange(_ id: Int) -> Bool {
                if gazes.contains(where: { $0.target == id && $0.lethal }) { return false }
                guard let stack = before[id], after[id] == nil, moment.hurt?.contains(id) == true else { return false }
                guard let recorded = moment.healthChanges else { return true }
                let blastLosses = (blastHits[id] ?? []).reduce(0) { $0 + $1.casualties }
                let reflectedLosses = reflectedTotals[id]?.casualties ?? 0
                let lightningLosses = lightningTotals[id]?.casualties ?? 0
                return recorded.contains {
                    $0.target == id && $0.casualties - blastLosses - reflectedLosses - lightningLosses +
                        displayedCasualties[id, default: 0] >= stack.amount
                }
            }
            let deathsAtContact = Set((moment.hurt ?? []).filter(diesInExchange))
            func neckContacts(for actor: Int) -> Set<Int> {
                guard let source = before[actor], source.name == "Zena" else { return [] }
                return Set(specialRangedKills.compactMap { kill in
                    guard kill.actor == actor, deathsAtContact.contains(kill.target), let target = before[kill.target],
                          target.team != source.team, !Self.hasFreeze(target) else { return nil }
                    return kill.target
                })
            }
            let opening = plan(moment, at: cursor, flight: flights.first { $0.actor == moment.actor },
                               zenaKills: neckContacts(for: moment.actor),
                               shortenMeleeRecovery: moment.counterattack != nil && diesInExchange(moment.actor))
            let spellReflector = moment.mirrorSources?.first.flatMap { before[$0] }
            var group = [opening]
            if let swap = opening.castling {
                positions[swap.caster] = swap.pickup
                positions[swap.passenger] = swap.origin
            } else if let position = opening.attackPosition {
                positions[moment.actor] = position
            }
            var reply: Action?
            if let counterattack = moment.counterattack {
                let counter = Moment(kind: moment.kind, actor: counterattack.actor, target: counterattack.target,
                                     aim: nil, aimSide: nil, spell: nil, splash: counterattack.splash, route: [], hurt: moment.hurt,
                                     healthChanges: nil, statusApplications: nil)
                let response = plan(counter, at: opening.moveEnd, counterattack: counterattack,
                                    flight: flights.first { $0.actor == counterattack.actor },
                                    zenaKills: neckContacts(for: counterattack.actor),
                                    shortenMeleeRecovery: diesInExchange(counterattack.actor))
                reply = response
                group.append(response)
                if counterattack.spent { feedback[counterattack.actor] = started.addingTimeInterval(response.start + 1.6) }
            }
            let firstVolleyEnd = group.map(\.completesAt).max() ?? opening.actionEnd
            for action in [opening] + [reply].compactMap({ $0 }) {
                var start = firstVolleyEnd
                for flight in flights.filter({ $0.actor == action.moment.actor }).dropFirst() {
                    let extra = Moment(kind: .shot, actor: flight.actor, target: flight.contacts.first?.target,
                                       aim: nil, aimSide: nil, spell: nil, route: [], hurt: nil, healthChanges: nil, statusApplications: nil)
                    let followup = plan(extra, at: start, counterattack: action.counterattack, flight: flight,
                                        zenaKills: neckContacts(for: flight.actor))
                    group.append(followup)
                    start = followup.actionEnd
                }
            }
            phases += group
            cursor = group.reduce(cursor) { end, action in
                let burst = action.moment.splash == nil ? 0 : action.projectile?.impact?.duration ?? 0.20
                let minimum = action.moment.kind == .melee
                    ? before[action.moment.actor].map { CreatureAnimation.minimumMeleeHold(for: $0.name) } ?? 0 : 0
                return max(end, action.actionEnd, action.impact + burst, action.moveEnd + minimum)
            }
            let impacts = group.flatMap { $0.chakram?.impacts ?? [] }.sorted { $0.time < $1.time }
            func strikingAction(for id: Int) -> Action {
                if let kill = specialRangedKills.first(where: { $0.target == id }),
                   let action = group.first(where: {
                       $0.moment.actor == kill.actor && ($0.chakram?.impacts.contains {
                           $0.contact.target == id && $0.contact.kind == .hit && $0.contact.delta < 0
                       } ?? false)
                   }) ?? group.first(where: { $0.moment.actor == kill.actor }) { return action }
                guard let reply else { return opening }
                if reply.moment.target == id { return reply }
                if let splash = reply.moment.splash, let recipient = before[id], recipient.team == before[moment.actor]?.team {
                    let radius: Int32 = splash.single ? 0 : 1
                    if recipient.cells.contains(where: {
                        max(abs($0.x - splash.center.x), abs($0.y - splash.center.y)) <= radius
                    }) { return reply }
                }
                return opening
            }
            func contact(for id: Int, strike: Action? = nil) -> TimeInterval {
                if id == moment.actor, spellReflector != nil, let cast = opening.damageCast {
                    return cast.impact + BattleDamageCast.mirrorDuration
                }
                let action = strike ?? strikingAction(for: id)
                let contacts = strike != nil || specialRangedKills.contains { $0.target == id } ? action.chakram?.impacts ?? [] : impacts
                if let arrival = contacts.last(where: { $0.contact.target == id && $0.contact.kind == .hit }) { return arrival.time }
                if let crossing = action.moment.rayContacts?.first(where: { $0.target == id }) {
                    return action.rayContactTime(crossing)
                }
                return action.impact
            }
            for strike in group {
                guard let spear = strike.spear, !(moment.misses ?? []).contains(where: {
                    $0.actor == strike.moment.actor && $0.target == spear.victim.id
                }) else { continue }
                let damage = moment.healthChanges?.first(where: { $0.target == spear.victim.id })
                let landed = damage.map { $0.delta < -0.001 || $0.casualties > 0 }
                    ?? (moment.hurt?.contains(spear.victim.id) == true)
                guard landed else { continue }
                spearImpacts.append(.init(strike: spear, direction: strike.direction, start: contact(for: spear.victim.id, strike: strike)))
            }
            func brutalityDirection(for id: Int, strike: Action) -> CGPoint? {
                let actor = strike.moment.actor
                guard let source = before[actor], source.name == "Zena", let victim = before[id], source.team != victim.team,
                      let from = strike.attackPosition, let to = strike.target else { return nil }
                let shot = specialRangedKills.contains { $0.actor == actor && $0.target == id }
                let melee = strike.moment.kind == .melee && strike.moment.target == id &&
                    !(moment.misses ?? []).contains { $0.actor == actor && $0.target == id }
                guard shot || melee else { return nil }
                if let ricochet = strike.chakram?.impacts.dropFirst().first(where: { $0.contact.target == id }) {
                    let world = BattlefieldProjection.worldUnits
                    let incoming = ricochet.incoming.position(in: world, spriteCellSize: 1)
                    let contact = ricochet.point.position(in: world, spriteCellSize: 1)
                    return CGPoint(x: contact.x - incoming.x, y: incoming.y - contact.y)
                }
                return CGPoint(x: to.x - from.x, y: to.y - from.y)
            }
            for burn in moment.swordBurns ?? [] {
                guard let strike = group.first(where: { $0.moment.actor == burn.source }),
                      let origin = strike.attackPosition ?? positions[burn.source], let target = before[burn.target] else { continue }
                let position = positions[burn.target] ?? BattlefieldProjection.logicalCenter(target.cells)
                swordContacts.append(.init(target: target, origin: origin, position: position,
                                           start: contact(for: burn.target, strike: strike)))
            }
            if let id = moment.target { hitTimes[id] = contact(for: id) }
            if let id = reply?.moment.target { hitTimes[id] = contact(for: id) }
            for id in moment.hurt ?? [] {
                let responds = reply != nil && group.contains { $0.moment.actor == id }
                let gazeDamage = gazes.filter { $0.target == id }.reduce(0) { $0 + $1.damage }
                let blastDamage = (blastHits[id] ?? []).reduce(0) { $0 + $1.damage }
                let otherDamage = gazeDamage + blastDamage + (reflectedTotals[id]?.damage ?? 0) +
                    (lightningTotals[id]?.damage ?? 0) + (breathTotals[id]?.damage ?? 0)
                let remainingDamage = (moment.healthChanges?.first { $0.target == id }?.delta ?? -1) + otherDamage
                if otherDamage > 0 && remainingDamage >= -0.001 { continue }
                let impact = contact(for: id)
                let lethal = deathsAtContact.contains(id)
                // The mover's own Fire Wall burn ignites it along the route (BattleSpellRenderer). The web plays no
                // hit for it, and a hit here would replace the swing of an attack the target cannot answer.
                if id == moment.actor, opening.fireTraversal != nil, reply == nil, spellReflector == nil, !lethal {
                    hitTimes[id] = impact
                    continue
                }
                if lethal && fuseSources.contains(id) { fuseContacts[id] = impact }
                let action = strikingAction(for: id)
                let origin = lethal && before[action.moment.actor]?.name == "Cyclops" &&
                    specialRangedKills.contains { $0.target == id && $0.actor == action.moment.actor }
                    ? action.chakram?.legs.first(where: { $0.end == impact })?.from.logical ?? action.attackPosition
                    : nil
                cursor = max(cursor, react(id, at: impact, exchanging: responds ? group : [],
                                           lethal: lethal, cyclopsOrigin: origin,
                                           zenaDirection: lethal ? brutalityDirection(for: id, strike: action) : nil,
                                           reflector: id == moment.actor ? spellReflector : nil))
            }
            for miss in moment.misses ?? [] {
                guard let stack = before[miss.target], let strike = group.first(where: { $0.moment.actor == miss.actor }) else { continue }
                statusCue("Miss", kind: .effect, for: stack, at: contact(for: miss.target, strike: strike), flashes: false)
            }
            for cleanse in moment.cleanses ?? [] {
                guard let stack = after[cleanse.target],
                      let shot = group.first(where: { $0.moment.actor == cleanse.actor }),
                      let release = shot.release else { continue }
                let crossing = release + (shot.impact - release) * cleanse.progress
                statusTimes[stack.id] = max(statusTimes[stack.id] ?? crossing, crossing)
                statusCue("Cleansed", kind: .buff, for: stack, at: crossing)
            }
            var arcLosses = [Int: Int]()
            for arrival in impacts {
                let hit = arrival.contact
                if hit.kind == .miss, let stack = before[hit.target] {
                    statusCue("Miss", kind: .effect, for: stack, at: arrival.time, flashes: false)
                } else if hit.kind == .hit {
                    if hit.delta < 0, let stack = before[hit.target] {
                        let outgoing = phases.last { $0.moment.actor == hit.target && $0.start <= arrival.time }
                        let facing = outgoing.map { Self.facing(for: stack, action: $0, elapsed: arrival.time) }
                            ?? movementStates[hit.target]?.facing ?? Self.homeFacing(for: stack)
                        bladeWounds.append(.init(stack: stack, position: arrival.point.logical, facing: facing,
                                                origin: arrival.incoming.logical, start: arrival.time))
                    }
                    let response = reply != nil && before[hit.target]?.team == before[moment.actor]?.team
                    arcLosses[hit.target, default: 0] += hit.casualties
                    let lastFuse = fuseSources.contains(hit.target) && hit.casualties > 0 &&
                        arcLosses[hit.target, default: 0] + displayedCasualties[hit.target, default: 0] >= (before[hit.target]?.amount ?? .max)
                    healthCue(hit.target, delta: hit.delta, casualties: hit.casualties, at: arrival.time,
                              silentHurt: response || lastFuse)
                }
            }
            var recoveryAfterLightning = [Int: Double]()
            for change in moment.healthChanges ?? [] {
                displayedHealth[change.target, default: 0] += change.delta
                displayedCasualties[change.target, default: 0] += change.casualties
                let tone: BattleCombatCue.DamageTone? = if change.target != moment.actor { nil }
                    else if spellReflector != nil { .reflection }
                    else if moment.kind == .move, opening.fireTraversal != nil { .fireWall }
                    else { nil }
                let covered = impacts.filter { $0.contact.target == change.target && $0.contact.kind == .hit }
                let petrified = gazes.filter { $0.target == change.target }
                let blasts = blastHits[change.target] ?? []
                let reflected = reflectedTotals[change.target]
                let delta = change.delta - covered.reduce(0) { $0 + $1.contact.delta } +
                    petrified.reduce(0) { $0 + $1.damage } + blasts.reduce(0) { $0 + $1.damage } +
                    (reflected?.damage ?? 0) + (lightningTotals[change.target]?.damage ?? 0) +
                    (breathTotals[change.target]?.damage ?? 0)
                let casualties = change.casualties - covered.reduce(0) { $0 + $1.contact.casualties } -
                    petrified.reduce(0) { $0 + $1.casualties } - blasts.reduce(0) { $0 + $1.casualties } -
                    (reflected?.casualties ?? 0) - (lightningTotals[change.target]?.casualties ?? 0) -
                    (breathTotals[change.target]?.casualties ?? 0)
                // Devour Essence can restore some of the lightning damage after the exchange.
                if delta > 0.001, casualties == 0, (lightningTotals[change.target]?.damage ?? 0) > 0 {
                    recoveryAfterLightning[change.target] = delta
                    continue
                }
                let lastFuse = casualties > 0 && fuseContacts[change.target] == contact(for: change.target)
                healthCue(change.target, delta: delta, casualties: casualties, at: contact(for: change.target), tone: tone,
                          silentHurt: strikingAction(for: change.target).counterattack != nil || lastFuse)
            }
            for hit in mirrorHits {
                let impact = contact(for: hit.source)
                let lastFuse = hit.lethal && fuseSources.contains(hit.target)
                if lastFuse { fuseContacts[hit.target] = impact }
                healthCue(hit.target, delta: -hit.damage, casualties: hit.casualties, at: impact, silentHurt: lastFuse)
                cursor = max(cursor, react(hit.target, at: impact, lethal: hit.lethal, reflector: before[hit.source]))
            }
            // As the browser's showFireBreathDamageAtImpact: every creature the breath reaches burns, shows an orange
            // count and flinches or falls on the strike's own contact.
            for hit in breathHits {
                guard let strike = group.first(where: { $0.moment.actor == hit.source }), let victim = before[hit.target]
                else { continue }
                let impact = contact(for: hit.target, strike: strike)
                let position = positions[hit.target] ?? BattlefieldProjection.logicalCenter(victim.cells)
                let outgoing = phases.last { $0.moment.actor == hit.target && $0.start <= impact }
                let facing = outgoing.map { Self.facing(for: victim, action: $0, elapsed: impact) }
                    ?? movementStates[hit.target]?.facing ?? Self.homeFacing(for: victim)
                breathBurns.append(.init(target: victim, position: position, facing: facing, start: impact))
                let lethal = hit.lethal && after[hit.target] == nil
                if lethal && fuseSources.contains(hit.target) { fuseContacts[hit.target] = impact }
                healthCue(hit.target, delta: -hit.damage, casualties: hit.casualties, at: impact, tone: .fireBreath,
                          silentHurt: strike.counterattack != nil || fuseContacts[hit.target] == impact)
                cursor = max(cursor, react(hit.target, at: impact, lethal: lethal))
            }
            // Each stolen card leaves the victim on the thief's own contact: the initiating strike's or the response's.
            var stealIndex = [Int: Int]()
            for steal in moment.abilitySteals ?? [] {
                guard let thief = before[steal.thief], let victim = before[steal.victim],
                      let strike = group.first(where: { $0.moment.actor == steal.thief }) else { continue }
                let index = stealIndex[steal.thief, default: 0]
                stealIndex[steal.thief] = index + 1
                steals.append(.init(thief: thief, victim: victim,
                                    thiefPosition: positions[steal.thief] ?? BattlefieldProjection.logicalCenter(thief.cells),
                                    victimPosition: positions[steal.victim] ?? BattlefieldProjection.logicalCenter(victim.cells),
                                    name: steal.name, started: started.addingTimeInterval(contact(for: steal.victim, strike: strike)),
                                    index: index))
            }
            // Sandbox.spawnLuckyStrikeVfx: a lucky striker flashes gold at its own blow's contact, once per command. The
            // browser's Leprechaun shows its own luck only as a flag pop it keeps out of combat, so it does not flash.
            for lucky in moment.luckyStrikes ?? [] where luckyWashes[lucky.actor] == nil {
                guard let striker = before[lucky.actor], striker.name != "Leprechaun",
                      let strike = group.first(where: { $0.moment.actor == lucky.actor }) else { continue }
                luckyWashes[lucky.actor] = strike.moment.target.map { contact(for: $0, strike: strike) } ?? strike.impact
            }
            let lightningStart = cursor
            var lastLightningContact = lightningStart
            var lightningWaterBreaks = [Int: TimeInterval]()
            var lightningCovenantBreaks = [Team: (target: Int, time: TimeInterval, absorbed: Bool)]()
            for strike in group {
                let hits = lightningHits.filter { $0.source == strike.moment.actor }
                guard !hits.isEmpty else { continue }
                var seen = Set<Int>()
                // The overhead bolt starts on the physical target, even if only the bounces dealt damage.
                let targets = ([strike.moment.target].compactMap { $0 } + hits.map(\.target)).compactMap { id -> BattleChainLightning.Target? in
                    guard seen.insert(id).inserted, let stack = before[id] ?? after[id] else { return nil }
                    let position = positions[id] ?? BattlefieldProjection.logicalCenter(stack.cells)
                    let outgoing = phases.last { $0.moment.actor == id && $0.start <= lightningStart }
                    return .init(stack: stack, position: position, facing: Self.facing(for: stack, action: outgoing, elapsed: lightningStart))
                }
                guard !targets.isEmpty else { continue }
                let chain = BattleChainLightning(targets: targets, start: lightningStart)
                lightningCasts.append(chain)
                lastLightningContact = max(lastLightningContact, chain.impact(at: targets.count - 1))
                for (index, target) in targets.enumerated() {
                    guard let hit = hits.first(where: { $0.target == target.stack.id }) else { continue }
                    let impact = chain.impact(at: index)
                    if hit.shield == .water { lightningWaterBreaks[hit.target] = impact }
                    if hit.shield == .covenant {
                        lightningCovenantBreaks[target.stack.team] = (hit.target, impact, hit.damage <= 0.001)
                    }
                    cursor = max(cursor, impact)
                    if hit.lethal && fuseSources.contains(hit.target) { fuseContacts[hit.target] = impact }
                    healthCue(hit.target, delta: -hit.damage, casualties: hit.casualties, at: impact, tone: .chainLightning,
                              silentHurt: strike.counterattack != nil || fuseContacts[hit.target] == impact)
                    if hit.damage > 0 || hit.casualties > 0 {
                        cursor = max(cursor, react(hit.target, at: impact, lethal: hit.lethal))
                    }
                }
            }
            for (id, recovery) in recoveryAfterLightning {
                healthCue(id, delta: recovery, casualties: 0, at: lastLightningContact)
            }
            let applications = moment.statusApplications ?? []
            var chainedTargets = Set<Int>()
            if let style = gravechainStyle {
                for wave in moment.gravechains ?? [] {
                    guard let root = wave.links.first else { continue }
                    let strikes = group.filter { $0.moment.actor == wave.source }
                    let discHit = strikes.compactMap { action in
                        action.chakram?.impacts.first { $0.contact.target == root.target && $0.contact.kind == .hit }?.time
                    }.first
                    let strike = strikes.first ?? strikingAction(for: root.target)
                    let impact: TimeInterval
                    if let discHit {
                        impact = discHit
                    } else if let crossing = strike.moment.rayContacts?.first(where: { $0.target == root.target }) {
                        impact = strike.rayContactTime(crossing)
                    } else {
                        impact = strike.impact
                    }
                    chains.append(.init(started: started.addingTimeInterval(impact), links: wave.links, style: style))
                    for link in wave.links where link.applied && after[link.target] != nil {
                        let status = Moment.StatusApplication(target: link.target, kind: .debuff, name: "Gravebound")
                        let arrival = BrowserEffectClock.real(Double(link.depth) * style.hop)
                        statusCues([status], at: impact + arrival, source: before[wave.source])
                        displayedStatuses.append(status)
                        chainedTargets.insert(link.target)
                    }
                }
            }
            for (index, status) in applications.enumerated() where !applications.prefix(index).contains(status) {
                if status.name == "Gravebound", chainedTargets.contains(status.target) { continue }
                if let donor = status.borrowedFrom,
                   let shot = group.first(where: { $0.moment.actor == status.target }) {
                    statusCues([status], at: contact(for: donor, strike: shot), source: before[status.target])
                    continue
                }
                let source = strikingAction(for: status.target).moment.actor
                statusCues([status], at: contact(for: status.target), source: before[source])
            }
            for holder in opening.damageCast?.mirrors ?? [] where holder.abilities.contains("Magic Reflection") {
                statusCue("Magic Reflection", kind: .buff, for: holder, at: opening.impact, flashes: false)
            }
            // A Resurrection cast belongs to its caster: the Angel's painted cels over the caster's flag, and the
            // browser's renderResurrectionVfx over the stack it raised, with the count it brought back.
            if moment.kind == .spell, moment.spell == "Resurrection", let caster = after[moment.actor] ?? before[moment.actor] {
                statusCue("Resurrection", kind: .effect, for: caster, at: opening.impact, flashes: false)
                // A cast can restore hit points without raising a whole creature: the burst alone shows that.
                if let id = moment.target, let raised = after[id], let fallen = before[id] {
                    rises.append(.init(stack: raised, position: positions[id] ?? BattlefieldProjection.logicalCenter(raised.cells),
                                       start: opening.impact, raised: max(0, raised.amount - fallen.amount)))
                }
            }
            if moment.kind == .spell, let target = moment.target.flatMap({ after[$0] }),
               let name = moment.spell, name == "Armor Rune" || name == "Weapon Rune",
               !applications.contains(where: { $0.target == target.id && $0.name == name }) {
                statusCue("No effect!", kind: .effect, for: target, at: opening.impact, flashes: false)
            }
            displayedStatuses += applications
            let lightningShieldTargets = lightningHits.compactMap {
                $0.shield == .water || ($0.waterSpentBefore && before[$0.target]?.hasWaterShield == true) ? $0.target : nil
            }
            for id in (moment.waterShieldBreaks ?? []) + lightningShieldTargets {
                let absorption = impacts.first { $0.contact.target == id && $0.contact.kind == .shield }
                dissolveShield(id, at: lightningWaterBreaks[id] ?? absorption?.time ?? contact(for: id))
            }
            for id in moment.covenantAbsorbs ?? [] { absorbedByCovenant[id] = started.addingTimeInterval(contact(for: id)) }
            let broken = (moment.covenantBreaks ?? []) + lightningHits.compactMap {
                guard shatteredCovenants[$0.target] == nil, before[$0.target]?.hasEmberCovenant == true,
                      !$0.covenantBefore || $0.shield == .covenant else { return nil }
                return $0.target
            }
            if !broken.isEmpty {
                for team in Set(broken.compactMap { before[$0]?.team }) {
                    let bolt = lightningCovenantBreaks[team]
                    let hits = [moment.target, reply?.moment.target].compactMap { $0 }
                    let recipient = bolt?.target ?? hits.first { before[$0]?.team == team && before[$0]?.hasEmberCovenant == true }
                    let impact = bolt?.time ?? recipient.map { contact(for: $0) } ?? opening.impact
                    for id in broken where before[id]?.team == team { shatteredCovenants[id] = started.addingTimeInterval(impact) }
                    if let recipient {
                        let delta = moment.healthChanges?.first { $0.target == recipient }?.delta ?? 0
                        if bolt?.absorbed ?? (delta + (lightningTotals[recipient]?.damage ?? 0) >= -0.001) {
                            absorbedByCovenant[recipient] = started.addingTimeInterval(impact)
                        }
                    }
                }
            }
            var gazeEnds: [Int: TimeInterval] = [:]
            let overhead = BattleStatusEffects.overheadDuration
            for gaze in gazes {
                guard let victim = before[gaze.target] else { continue }
                // Keep the landed shot and any outgoing reply visible before the separate gaze phase.
                let struckAt = contact(for: gaze.target)
                let recovery = group.filter { $0.moment.actor == gaze.target }.map(\.completesAt).max() ?? struckAt
                let start = max(struckAt, recovery, changes[gaze.target]?.last?.end ?? struckAt,
                                gazeEnds[gaze.target] ?? struckAt)
                let impact = start + overhead / 2
                statusCue("Petrifying Gaze", kind: .effect, for: victim, at: start, flashes: false)
                let lastFuse = gaze.lethal && fuseSources.contains(gaze.target)
                if lastFuse { fuseContacts[gaze.target] = impact }
                healthCue(gaze.target, delta: -gaze.damage, casualties: gaze.casualties, at: impact,
                          tone: .petrifyingGaze, silentHurt: lastFuse)
                let reactionEnd = react(gaze.target, at: impact, lethal: gaze.lethal)
                let end = max(start + overhead, reactionEnd)
                gazeEnds[gaze.target] = end
                cursor = max(cursor, end)
            }
            if !fireShieldHits.isEmpty {
                // Let the swing and its reply finish before resolving the burn and the passive cast.
                let impact = cursor + BattleFireShieldImpact.delay
                for (id, hits) in Dictionary(grouping: fireShieldHits, by: \.target) {
                    guard let target = before[id], let position = positions[id] else { continue }
                    let outgoing = phases.last { $0.moment.actor == id }
                    let facing = outgoing.map { Self.facing(for: target, action: $0, elapsed: impact) }
                        ?? movementStates[id]?.facing ?? Self.homeFacing(for: target)
                    var losses = (casualtyTimes[id] ?? []).reduce(0) { total, contact in
                        total + (contact.time <= impact ? contact.casualties : 0)
                    }
                    var lethal = false
                    for hit in hits {
                        // A counter can have landed after the reflection in engine order but is shown first.
                        losses += hit.casualties
                        lethal = lethal || hit.lethal || losses >= target.amount
                        let lastFuse = lethal && fuseSources.contains(id)
                        if lastFuse { fuseContacts[id] = impact }
                        shieldBurns.append(.init(target: target, position: position, facing: facing, start: impact))
                        healthCue(id, delta: -hit.damage, casualties: hit.casualties, at: impact, tone: .fireShield, silentHurt: lastFuse)
                    }
                    cursor = max(cursor, react(id, at: impact, lethal: lethal,
                                               reflector: hits.first.flatMap { before[$0.source] }))
                }
                for id in Set(fireShieldHits.map(\.source)) {
                    guard before[id]?.name == "Efreet", (lethalContacts[id] ?? .infinity) > impact,
                          let cast = CreatureAnimation.timing(for: "Efreet", action: .cast, direction: nil) else { continue }
                    changes[id, default: []].append(Reaction(start: impact, duration: cast.duration, action: .cast))
                    cursor = max(cursor, impact + cast.duration)
                }
            }
            var chainContacts = [Int: TimeInterval]()
            for explosion in explosions {
                let chained = chainContacts[explosion.source]
                let time = chained ?? fuseContacts[explosion.source] ?? contact(for: explosion.source)
                detonations.append(time)
                cursor = max(cursor, time)
                // As the browser's renderPyreExplosion: the body vanishes into the blast instead of playing its death,
                // a chained blast keeps the first instant of it, and only the first blast shakes the board.
                let origin = positions[explosion.source] ?? before[explosion.source].map { BattlefieldProjection.logicalCenter($0.cells) }
                if let origin { blasts.append(.init(origin: origin, victim: nil, position: origin, start: time)) }
                if let index = changes[explosion.source]?.lastIndex(where: { $0.action == .death }),
                   let death = changes[explosion.source]?[index] {
                    let start = min(death.start, time)
                    changes[explosion.source]?[index] = Reaction(start: start, duration: time - start, action: .death,
                                                                 playback: death.playback ?? death.duration)
                }
                if chained == nil {
                    shaking.append(.init(start: time, magnitude: BattleFuseBlast.shake.magnitude,
                                         duration: BattleFuseBlast.shake.duration))
                }
                for hit in explosion.hits {
                    if hit.damage > 0, let origin, let victim = before[hit.target] {
                        let position = positions[hit.target] ?? BattlefieldProjection.logicalCenter(victim.cells)
                        blasts.append(.init(origin: origin, victim: victim, position: position, start: time))
                    }
                    healthCue(hit.target, delta: -hit.damage, casualties: hit.casualties, at: time, tone: .lastFuse,
                              silentHurt: true)
                    let dead = hit.lethal && after[hit.target] == nil
                    if dead { chainContacts[hit.target] = time + BattleFuseBlast.chainDelay }
                    cursor = max(cursor, react(hit.target, at: time, lethal: dead))
                }
            }
            // As the browser's armageddon_applied: once the command has played, every stack the wave reaches shows
            // its number and recoils straight down (fire from the sky has no source), and the board shakes once per
            // wave. Like the poison tick, it lands in the turn advance, outside the command's health changes.
            let waveTime = cursor
            var shakenWaves = Set<Int>()
            for hit in moment.armageddonHits ?? [] {
                if shakenWaves.insert(hit.wave).inserted { shaking.append(.armageddon(wave: hit.wave, at: waveTime)) }
                guard before[hit.target] ?? after[hit.target] != nil, hit.damage > 0 || hit.casualties > 0 else { continue }
                healthCue(hit.target, delta: -hit.damage, casualties: hit.casualties, at: waveTime)
                displayedHealth[hit.target, default: 0] -= hit.damage
                displayedCasualties[hit.target, default: 0] += hit.casualties
                cursor = max(cursor, react(hit.target, at: waveTime, lethal: hit.lethal && after[hit.target] == nil))
            }
            // As the browser's poison_ticked: once the command has played, the next creature's poison sprays green
            // venom droplets out of its body with its green count, and the creature flinches or falls. The tick lands in the turn
            // advance, outside the command's health changes, so it is counted here instead of as transition damage.
            let tickTime = cursor
            for tick in moment.poisonTicks ?? [] {
                guard let stack = before[tick.target] ?? after[tick.target] else { continue }
                let position = positions[tick.target] ?? BattlefieldProjection.logicalCenter(stack.cells)
                clouds.append(.init(stack: stack, position: position, start: tickTime))
                healthCue(tick.target, delta: -tick.damage, casualties: tick.casualties, at: tickTime, tone: .poison)
                displayedHealth[tick.target, default: 0] -= tick.damage
                displayedCasualties[tick.target, default: 0] += tick.casualties
                cursor = max(cursor, react(tick.target, at: tickTime, lethal: tick.lethal && after[tick.target] == nil))
            }
        }

        if let previous, let next, previous.narrowing < next.narrowing {
            narrowingFrom = previous.narrowing
            narrowingStarts = cursor
            cursor += 0.65
        } else {
            narrowingFrom = nil
            narrowingStarts = cursor
        }
        // Damage from a turn transition or the collapsing floor doesn't belong to the preceding strike.
        if let previous, next != nil {
            let hurt = previous.stacks.filter { stack in
                guard let survivor = after[stack.id] else { return true }
                return survivor.amount < stack.amount || survivor.hp < stack.hp
            }
            let impact = narrowingFrom == nil ? (phases.map(\.impact).max() ?? 0) : narrowingStarts + 0.5
            for stack in hurt where hitTimes[stack.id] == nil ||
                (after[stack.id] == nil && changes[stack.id]?.last?.action != .death) {
                cursor = max(cursor, react(stack.id, at: max(impact, changes[stack.id]?.last?.end ?? impact)))
            }
            if next?.started == true {
                var remainingStatuses = [Moment.StatusApplication]()
                for stack in previous.stacks {
                    let survivor = after[stack.id]
                    if stack.hasWaterShield, survivor?.hasWaterShield == false { dissolveShield(stack.id, at: impact) }
                    if stack.hasEmberCovenant, survivor?.hasEmberCovenant == false, shatteredCovenants[stack.id] == nil {
                        shatteredCovenants[stack.id] = started.addingTimeInterval(impact)
                    }
                    let delta = (survivor?.cumulativeHealth ?? 0) - stack.cumulativeHealth
                    let casualties = stack.amount - (survivor?.amount ?? 0)
                    healthCue(stack.id, delta: delta - displayedHealth[stack.id, default: 0],
                              casualties: casualties - displayedCasualties[stack.id, default: 0], at: impact)
                    for status in survivor?.statuses ?? [] where status.laps < 1e12 && !BattleStatusEffects.isPassive(status.name) {
                        let morale = status.name == "Morale" || status.name == "Dismorale"
                        guard previous.started || morale else { continue }
                        let prior = stack.statuses.first { $0.kind == status.kind && $0.name == status.name }
                        let lapCue = previous.lap != next?.lap && morale
                        if !lapCue, let prior, status.laps <= prior.laps, status.power == prior.power,
                           status.first == prior.first, status.second == prior.second { continue }
                        let event = Moment.StatusApplication(target: stack.id, kind: status.kind, name: status.name)
                        if !displayedStatuses.contains(where: {
                            $0.target == event.target && $0.name == event.name && $0.kind == event.kind
                        }) { remainingStatuses.append(event) }
                    }
                }
                statusCues(remainingStatuses, at: impact)
            }
            if !spawns.isEmpty {
                cursor = max(cursor, (phases.map(\.impact).max() ?? 0) + 0.18)
            }
            if let next, next.started, let active = next.activeStack, active.skipping != true, active.isParalyzed,
               !previous.started || previous.active != active.id || previous.lap != next.lap {
                statusCue("Paralysis", kind: .effect, for: active, at: cursor, flashes: false)
            }
        }
        // A revived stack survives the snapshots, which show at most a hit. Play the web's sequence instead: the death
        // clip at the killing contact, its last cel as a ghost, then the risen stack.
        var ghosts = [Int: Range<TimeInterval>]()
        for stack in revived {
            guard let death = CreatureAnimation.timing(for: stack.name, action: .death, direction: nil)?.duration else { continue }
            var reactions = changes[stack.id] ?? []
            let swing = phases.last { $0.moment.actor == stack.id && $0.pose != nil }
            let contact = reactions.last?.start ?? hitTimes[stack.id].map { max($0, swing?.completesAt ?? $0) }
                ?? phases.map(\.impact).max() ?? 0
            reactions.removeAll { $0.start >= contact }
            let rise = contact + death + Self.resurrectionGhostSeconds
            reactions.append(Reaction(start: contact, duration: rise - contact, action: .death, playback: death))
            changes[stack.id] = reactions
            // The browser's renderAngelResurrectionEvent: an automatic revival belongs to its recipient.
            statusCue("Resurrection", kind: .effect, for: stack, at: contact, flashes: false)
            ghosts[stack.id] = (contact + death)..<rise
            let risen = after[stack.id] ?? stack
            rises.append(.init(stack: risen, position: BattlefieldProjection.logicalCenter(risen.cells), start: rise,
                               raised: risen.amount))
            cursor = max(cursor, rise)
        }
        resurrectionGhosts = ghosts
        resurrections = rises
        poisonClouds = clouds
        actions = phases
        swordImpacts = swordContacts.sorted { $0.start < $1.start }
        fireShieldImpacts = shieldBurns
        fireBreathBurns = breathBurns
        fuseBlasts = blasts
        shakes = shaking
        chainLightning = lightningCasts
        chakramWounds = bladeWounds
        piercingSpearImpacts = spearImpacts
        whirlpools = whirlpoolCasts
        reactions = changes.mapValues { $0.sorted { $0.start < $1.start } }
        // Infest raises its Arachna on the corpse's cells (or the corpse's anchor), so the corpse is the dead stack
        // standing nearest the summon. Its hatch waits for that death to play out, as the browser's does.
        var hatches = previous == nil ? [] : priorInfestHatches.filter { $0.endsAt > started && after[$0.stack] != nil }
        if let style = BattleStatusEffects.bundled?.infestHatch {
            for id in spawns.sorted() {
                guard let summon = after[id], BattleStatusEffects.InfestHatch.hatches(summon.name) else { continue }
                let nest = BattlefieldProjection.logicalCenter(summon.cells)
                var corpse: (death: Reaction, distance: CGFloat)?
                for dead in before.keys where after[dead] == nil {
                    guard let death = reactions[dead]?.last(where: { $0.action == .death }), let at = positions[dead]
                    else { continue }
                    let distance: CGFloat = hypot(at.x - nest.x, at.y - nest.y)
                    if distance < 1.5, distance < corpse?.distance ?? .infinity { corpse = (death, distance) }
                }
                guard let corpse = corpse?.death else { continue }
                let wait = style.wait(corpse: corpse.playback ?? corpse.duration)
                hatches.append(.init(stack: id, creature: summon.name, started: started.addingTimeInterval(corpse.start + wait),
                                     style: style))
            }
        }
        infestHatches = hatches
        // As the browser's syncCannonEngineVfx: muzzle gas when the shot cel fires, sparks when a hit reaction begins.
        var gases = [BattleCannonGas]()
        for (id, stack) in before where stack.name == "Tsar Cannon" {
            var bursts = phases.compactMap { phase -> (action: CreatureAction, direction: String?, start: TimeInterval)? in
                guard phase.moment.actor == id, phase.pose == .attack, phase.shotFlight != nil, let release = phase.release
                else { return nil }
                return (.attack, phase.direction, release)
            }
            let cannonReactions = reactions[id] ?? []
            bursts += cannonReactions.filter { $0.action == .hit }.map { (.hit, nil, $0.start) }
            let death = cannonReactions.first { $0.action == .death }?.start ?? .infinity
            for (serial, burst) in bursts.sorted(by: { $0.start < $1.start }).enumerated() where burst.start < death {
                guard let life = CreatureAnimation.engineGas(for: stack.name, action: burst.action,
                                                             direction: burst.direction)?.life else { continue }
                gases.append(.init(stack: id, action: burst.action, direction: burst.direction, start: burst.start,
                                   end: min(burst.start + life, death), seed: Float(serial + 1) * 1.618))
            }
        }
        cannonGases = gases
        contacts = hitTimes
        statusContacts = statusTimes
        shieldApplications = shieldApplicationTimes
        freezeContacts = freezeTimes
        paralysisContacts = paralysisTimes
        casualtyContacts = casualtyTimes
        responseFeedback = feedback
        // Hold each result in the column available at contact, even after an earlier hit expires.
        var laneEnds = [Int: [Int: Date]]()
        for index in cues.indices.sorted(by: { cues[$0].started < cues[$1].started }) {
            let cue = cues[index]
            guard case .health = cue.kind else { continue }
            let occupied = laneEnds[cue.stack.id, default: [:]]
            var lane = cue.resultLane ?? 0
            if cue.resultLane == nil {
                while (occupied[lane] ?? .distantPast) > cue.started { lane += 1 }
                cues[index].resultLane = lane
            }
            laneEnds[cue.stack.id, default: [:]][lane] = cue.endsAt
        }
        combatCues = cues
        let carried = previous == nil ? [] : priorWaterShieldBreaks.filter { $0.endsAt > started }
        waterShieldBreaks = (carried + dissolves).compactMap { burst in
            var burst = burst
            if let lethal = lethalContacts[burst.stack.id] {
                burst.interruptedAt = min(burst.endsAt, started.addingTimeInterval(lethal))
            }
            return burst.endsAt > max(burst.started, started) ? burst : nil
        }
        lastFuseTimes = detonations
        gravechains = chains
        abilitySteals = steals
        self.luckyWashes = luckyWashes
        cyclopsDeaths = Array(fragments.suffix(12))
        zenaDeaths = Array(decapitations.suffix(24))
        iceDeaths = shatteredIce
        covenantBreaks = shatteredCovenants
        covenantAbsorbs = absorbedByCovenant
        duration = phases.reduce(cursor) { end, action in
            let settled = action.rapidCharge.map { max(end, action.arrival + $0.fadeDuration) } ?? end
            let visible = max(settled, action.regenerationGift?.end ?? 0)
            guard let burst = action.projectile?.impact,
                  let lastContact = action.piercingImpactContacts.map(action.rayContactTime).max() else { return visible }
            return max(visible, lastContact + burst.duration)
        }
        var fire = priorFireTransitions.filter { $0.value.endsAt > started }
        if let previous, let next {
            let before = Set(previous.fireCells ?? [])
            let after = Set(next.fireCells ?? [])
            let impact = phases.last { $0.moment.spell == "Fire Wall" }?.impact ?? 0
            for cell in after.subtracting(before) {
                fire[cell] = FireTransition(ignites: true, started: started.addingTimeInterval(impact))
            }
            for cell in before.subtracting(after) {
                fire[cell] = FireTransition(ignites: false, started: started.addingTimeInterval(cursor))
            }
        }
        fireTransitions = fire
        let remainingSmoke = Set((next?.smokeTiles ?? []).map(\.cell))
        let removedSmoke = (previous?.smokeTiles ?? []).filter { !remainingSmoke.contains($0.cell) }
        var arrivals: [Cell: TimeInterval] = [:]
        for action in phases {
            if action.arrival > action.start, let anchor = action.route.last, let mover = before[action.moment.actor] {
                for cell in mover.footprint.cells(at: anchor) {
                    arrivals[cell] = min(arrivals[cell] ?? action.arrival, action.arrival)
                }
            }
            if action.moment.spell == "Castling" {
                for id in [action.moment.actor, action.moment.target].compactMap({ $0 }) {
                    for cell in after[id]?.cells ?? [] { arrivals[cell] = action.impact }
                }
            }
        }
        smokeDepartures = removedSmoke.map { tile in
            SmokeDeparture(tile: tile, at: started.addingTimeInterval(arrivals[tile.cell] ?? cursor))
        }
        vineCasts = phases.compactMap { action in
            guard action.moment.spell == "Vine Throw", let release = action.release,
                  let origin = before[action.moment.actor]?.anchor,
                  let target = action.moment.target.flatMap({ before[$0]?.anchor }) else { return nil }
            return VineCast(origin: origin, target: target, release: started.addingTimeInterval(release))
        }
        helpingHandTimeline = next.map { _ in
            Self.makeHelpingHandTimeline(before: before, after: after, actions: phases, deathContacts: lethalContacts)
        }
        var resumes = idleResumes.filter { after[$0.key] != nil }
        var carriedLandings = previous == nil ? [:] : priorLandings.filter { after[$0.key] != nil && $0.value.endsAt > started }
        for action in phases where action.castling != nil || action.pose != nil || action.arrival > action.start {
            let actor = action.moment.actor
            guard let stack = after[actor] else { continue }
            if let swap = action.castling {
                resumes[actor] = started.addingTimeInterval(action.completesAt)
                carriedLandings[actor] = nil
                carriedLandings[swap.passenger] = nil
                continue
            }
            let playsLanding = action.landingEnd > action.arrival && (action.pose == nil || action.moveEnd > action.arrival)
            resumes[actor] = started.addingTimeInterval(playsLanding ? max(action.actionEnd, action.landingEnd) : action.actionEnd)
            carriedLandings[actor] = nil
            if playsLanding {
                carriedLandings[actor] = Landing(started: started.addingTimeInterval(action.arrival),
                    endsAt: started.addingTimeInterval(action.landingEnd),
                    facing: Self.facing(for: stack, action: action, elapsed: action.arrival.nextDown))
            }
        }
        landings = carriedLandings
        self.movementStates = movementStates.filter { after[$0.key] != nil }
        for (id, reactions) in changes where after[id] != nil {
            guard let time = reactions.map(\.end).max() else { continue }
            let end = started.addingTimeInterval(time)
            resumes[id] = max(resumes[id] ?? end, end)
        }
        self.idleResumes = resumes
    }

    struct ExchangeAssets {
        let opening: [BattlefieldAtlas.Asset]
        let loads: [Task<Void, Never>]

        @MainActor var openingReady: Bool { opening.allSatisfy(BattlefieldAtlas.isPrepared) }
    }

    /// Every sheet the exchange draws: each actor's walk and action, projectiles and the reactions they cause, then the
    /// idle art its survivors return to. Moves and casts count too, or a stack whose walk or cast art was evicted held
    /// its idle cel when the exchange began; a long action no longer lets the cache drop the idle it ends on.
    func prepareExchangeAssets() -> ExchangeAssets {
        let flight = actions.contains { $0.castling?.isHarpy == true }
        let castlingSheets = flight ? CreatureAnimation.combatSheets(for: "Harpy", action: .walk) +
            CreatureAnimation.combatSheets(for: "Harpy", action: .cast) : []
        var opening = castlingSheets
        var remaining = actions.compactMap { $0.projectile?.flightSheet }
        for action in actions {
            guard let stack = previousStacks[action.moment.actor] else { continue }
            let walk = action.arrival > action.start ? CreatureAnimation.combatSheets(for: stack.name, action: .walk) : []
            let clip = action.pose.map {
                CreatureAnimation.combatSheets(for: stack.name, action: $0, direction: action.direction)
            } ?? []
            opening += [walk.first, clip.first].compactMap { $0 }
            remaining += walk.dropFirst() + clip.dropFirst()
        }
        for (id, incoming) in reactions {
            guard let stack = previousStacks[id] else { continue }
            for reaction in incoming {
                remaining += CreatureAnimation.combatSheets(for: stack.name, action: reaction.action)
            }
        }
        let involved = Set(actions.map(\.moment.actor)).union(reactions.keys)
        for id in involved.sorted() where reactions[id]?.contains(where: { $0.action == .death }) != true {
            if let stack = previousStacks[id] { remaining += CreatureAnimation.idleSheets(for: stack.name) }
        }
        return ExchangeAssets(opening: opening, loads: BattlefieldAtlas.prepareCombat(opening + remaining))
    }

    var impactTime: TimeInterval { actions.map(\.impact).max() ?? 0 }

    private static func skewerContact(for moment: Moment, actor: Stack?, attackPosition: CGPoint?,
                                      before: [Int: Stack], after: [Int: Stack]) -> CGPoint? {
        guard moment.kind == .melee, let actor, actor.name == "Pikeman", actor.abilities.contains("Skewer Strike"),
              !actor.statuses.contains(where: { $0.name == "Break" }),
              let position = attackPosition, let targetID = moment.target, let target = before[targetID],
              target.footprint == .single, let primary = target.anchor else { return nil }
        let footprint = actor.footprint
        let anchor = Cell(x: Int32(position.x + CGFloat(footprint.width) / 2) - 1,
                          y: Int32(position.y + CGFloat(footprint.height) / 2) - 1)
        let from = Cell(x: max(anchor.x - footprint.width + 1, min(anchor.x, primary.x)),
                        y: max(anchor.y - footprint.height + 1, min(anchor.y, primary.y)))
        let stepX = primary.x - from.x
        let stepY = primary.y - from.y
        guard max(abs(stepX), abs(stepY)) == 1 else { return nil }
        let behind = Cell(x: primary.x + stepX, y: primary.y + stepY)
        guard let victim = before.values.first(where: { $0.team != actor.team && $0.cells.contains(behind) }) else {
            return nil
        }
        // Each moment lists the stacks damaged by that accepted action. A consumed Water Shield is also contact.
        let shieldAbsorbed = victim.hasWaterShield && after[victim.id]?.hasWaterShield == false
        guard moment.hurt?.contains(victim.id) == true || shieldAbsorbed else { return nil }
        return BattlefieldProjection.logicalCenter([behind])
    }

    func impactTime(for stack: Stack) -> TimeInterval { contacts[stack.id] ?? impactTime }

    func helpingHandLinks(in battle: BattleView, elapsed: TimeInterval, reducedMotion: Bool) -> [HelpingHandLink] {
        guard battle.started else { return [] }
        if let helpingHandTimeline, !reducedMotion {
            return helpingHandTimeline.compactMap { $0.visible.contains(elapsed) ? $0.link : nil }
        }
        let stacks = Dictionary(uniqueKeysWithValues: battle.stacks.map { ($0.id, $0) })
        return Array(Self.liveHelpingHandLinks(in: stacks).values)
    }

    private static func liveHelpingHandLinks(in stacks: [Int: Stack]) -> [Int: HelpingHandLink] {
        var links: [Int: HelpingHandLink] = [:]
        for recipient in stacks.values {
            guard let transfer = recipient.helpingHand, let caster = stacks[transfer.caster], stacks[transfer.penalty] != nil,
                  recipient.statuses.contains(where: { $0.kind == .buff && $0.name == "Helping Hand" && $0.laps > 0 })
            else { continue }
            links[recipient.id] = HelpingHandLink(caster: caster, recipient: recipient, penalty: transfer.penalty)
        }
        return links
    }

    private static func makeHelpingHandTimeline(before: [Int: Stack], after: [Int: Stack], actions: [Action],
                                                deathContacts: [Int: TimeInterval]) -> [TimedHelpingHandLink] {
        let prior = liveHelpingHandLinks(in: before)
        let current = liveHelpingHandLinks(in: after)
        var timeline: [TimedHelpingHandLink] = []
        var begins: [Int: TimeInterval] = [:]
        for (id, link) in current {
            let cast = prior[id]?.recipient.helpingHand == link.recipient.helpingHand ? nil : actions.last {
                $0.moment.spell == "Helping Hand" && $0.moment.actor == link.caster.id && $0.moment.target == id
            }
            let start = cast?.impact ?? 0
            begins[id] = start
            timeline.append(TimedHelpingHandLink(link: link, visible: start..<TimeInterval.infinity))
        }
        for (id, link) in prior where link.recipient.helpingHand != current[id]?.recipient.helpingHand {
            // A lethal snapshot can arrive before its blow is shown. Expiry and dispel remove the link immediately.
            let death = [id, link.caster.id, link.penalty].compactMap { deathContacts[$0] }.min() ?? 0
            let end = min(death, begins[id] ?? .infinity)
            if end > 0 { timeline.append(TimedHelpingHandLink(link: link, visible: 0..<end)) }
        }
        return timeline
    }

    func amount(for stack: Stack, elapsed: TimeInterval, reducedMotion: Bool) -> Int {
        guard !reducedMotion, let before = previousAmounts[stack.id], let changes = casualtyContacts[stack.id] else {
            return stack.amount
        }
        return max(0, before - changes.reduce(0) { $0 + ($1.time <= elapsed ? $1.casualties : 0) })
    }

    func statusStack(for stack: Stack, elapsed: TimeInterval, reducedMotion: Bool) -> Stack {
        let change = statusContacts[stack.id] ?? impactTime(for: stack)
        return reducedMotion || elapsed >= change ? stack : previousStacks[stack.id] ?? stack
    }

    func spellAimBeforeRelease(at elapsed: TimeInterval) -> (actor: Stack, end: CGPoint)? {
        // Use the committed aim, including interception, while the caster is winding up.
        guard let preparedSpell, let action = actions.first, let cast = action.damageCast,
              cast.actor.id == previousActive, cast.spell.rawValue == preparedSpell,
              let end = action.moment.projectileEnd, let release = cast.release, elapsed < release else { return nil }
        return (cast.actor, end.point)
    }

    /// The water holds a creature from the moment its Whirlpool strikes until the presented status ends or the creature
    /// falls. A Harpy lifts its passenger out of the pool.
    func isHeldByWhirlpool(_ stack: Stack, elapsed: TimeInterval, reducedMotion: Bool) -> Bool {
        func chained(_ state: Stack) -> Bool { state.statuses.contains { $0.kind != .buff && $0.name == "Whirlpool" } }
        guard amount(for: stack, elapsed: elapsed, reducedMotion: reducedMotion) > 0 else { return false }
        if !reducedMotion {
            if fallen.contains(where: { $0.id == stack.id }) && casualtyContacts[stack.id] == nil { return false }
            if let swap = activeCastling(at: elapsed), swap.isHarpy, swap.involves(stack.id) { return false }
            if chained(stack), whirlpools.contains(where: { $0.victim == stack.id && $0.start <= elapsed }) { return true }
        }
        return chained(statusStack(for: stack, elapsed: elapsed, reducedMotion: reducedMotion))
    }

    func showsWaterShield(_ stack: Stack, elapsed: TimeInterval, reducedMotion: Bool, fallen: Bool) -> Bool {
        if reducedMotion { return !fallen && stack.hasWaterShield }
        let now = started.addingTimeInterval(elapsed)
        if waterShieldBreaks.contains(where: { $0.stack.id == stack.id && $0.started > now }) { return true }
        guard !fallen else { return false }
        if let application = shieldApplications[stack.id], elapsed < application {
            return previousStacks[stack.id]?.hasWaterShield ?? false
        }
        return stack.hasWaterShield
    }

    private static func hasFreeze(_ stack: Stack) -> Bool {
        stack.statuses.contains { $0.kind != .buff && $0.name == "Freeze" }
    }

    func isFrozen(_ stack: Stack, elapsed: TimeInterval, reducedMotion: Bool) -> Bool {
        let frozen = Self.hasFreeze(stack)
        guard !reducedMotion else { return frozen }
        if let applied = freezeContacts[stack.id], elapsed >= applied,
           frozen || iceDeaths.contains(where: { $0.stack.id == stack.id }) { return true }
        let contact = freezeContacts[stack.id] ?? impactTime(for: stack)
        if elapsed < contact, let previous = previousStacks[stack.id] { return Self.hasFreeze(previous) }
        return frozen
    }

    func showsParalysisWash(_ stack: Stack, elapsed: TimeInterval, reducedMotion: Bool, fallen: Bool) -> Bool {
        guard !fallen, amount(for: stack, elapsed: elapsed, reducedMotion: reducedMotion) > 0 else { return false }
        let contact = paralysisContacts[stack.id] ?? statusContacts[stack.id] ?? impactTime(for: stack)
        if !reducedMotion, elapsed < contact, let previous = previousStacks[stack.id] { return previous.isParalyzed }
        return stack.isParalyzed
    }

    func statusTints(at now: Date) -> [Int: UInt32] {
        var latest: [Int: (time: Date, kind: StackStatus.Kind)] = [:]
        for cue in combatCues where cue.flashes {
            guard case let .status(_, kind) = cue.kind,
                  now < cue.endsAt,
                  (0..<BattleStatusEffects.washDuration).contains(now.timeIntervalSince(cue.started)) else { continue }
            if let prior = latest[cue.stack.id],
               prior.time > cue.started || (prior.time == cue.started && prior.kind != .buff && kind == .buff) { continue }
            latest[cue.stack.id] = (cue.started, kind)
        }
        var tints = latest.compactMapValues { BattleStatusEffects.washTint(kind: $0.kind, age: now.timeIntervalSince($0.time)) }
        // Predatory Assimilation darkens the victim at the theft and flashes the thief as the claw lets go of the card.
        let release = BattleStatusEffects.bundled?.predatoryAssimilation?.release ?? 0.71
        for steal in abilitySteals {
            for (id, kind, at) in [(steal.victim.id, StackStatus.Kind.debuff, steal.started),
                                   (steal.thief.id, .buff, steal.started.addingTimeInterval(release))] {
                if let wash = BattleStatusEffects.washTint(kind: kind, age: now.timeIntervalSince(at)),
                   latest[id].map({ $0.time <= at }) ?? true {
                    tints[id] = wash
                }
            }
        }
        // A Last Fuse hit scorches the creature's body orange, as the browser's flashScorch.
        for blast in fuseBlasts {
            guard let victim = blast.victim else { continue }
            let started = self.started.addingTimeInterval(blast.start)
            if let scorch = BattleStatusEffects.washTint(color: 0xff6a1a, age: now.timeIntervalSince(started)),
               latest[victim.id].map({ $0.time <= started }) ?? true {
                tints[victim.id] = scorch
            }
        }
        // Lucky Strike washes the striker gold, as the browser's flashLuckyStrike.
        for (id, contact) in luckyWashes {
            let started = self.started.addingTimeInterval(contact)
            if let gold = BattleStatusEffects.washTint(color: BattleStatusEffects.luckyStrikeWash,
                                                       age: now.timeIntervalSince(started)),
               latest[id].map({ $0.time <= started }) ?? true {
                tints[id] = gold
            }
        }
        return tints
    }

    func missStealthFrames(at now: Date) -> [Int: BattleStatusEffects.MissStealth.Frame] {
        let style = BattleStatusEffects.missStealthStyle
        var ages = [Int: TimeInterval]()
        for cue in combatCues where cue.statusName == "Miss" {
            let age = now.timeIntervalSince(cue.started)
            if age >= 0, age < style.duration, now < cue.endsAt {
                ages[cue.stack.id] = min(age, ages[cue.stack.id] ?? age)
            }
        }
        return ages.compactMapValues { style.frame(at: $0) }
    }

    func flagStatus(for stack: Stack, elapsed: TimeInterval, now: Date, reducedMotion: Bool) -> BattleFlagStatus {
        let prior = previousStacks[stack.id] ?? stack
        let state = statusStack(for: stack, elapsed: elapsed, reducedMotion: reducedMotion)
        let pendingResponse = actions.first { $0.counterattack?.actor == stack.id && $0.counterattack?.spent == true }
        let hasStarted = reducedMotion || (pendingResponse.map { elapsed >= $0.start } ?? true)
        let responded = hasStarted
            ? stack.responded || (responseFeedback[stack.id].map { now < $0 } == true)
            : prior.responded
        let effects = Set(state.statuses.filter { $0.kind != .buff }.map(\.name))
        let frozen = isFrozen(stack, elapsed: elapsed, reducedMotion: reducedMotion)
        let stunned = !frozen && (effects.contains("Stun") || effects.contains("Blindness") ||
            state.skipping == true && !effects.contains("Whirlpool"))
        let canWait = state.skipping != true && !stunned && !frozen && !effects.contains("Whirlpool")
        return BattleFlagStatus(responded: responded, immobilized: state.immobilized,
                                waiting: state.waiting && canWait, stunned: stunned)
    }

    func spawnOpacity(for stack: Stack, elapsed: TimeInterval) -> Double {
        if resurrectionGhosts[stack.id]?.contains(elapsed) == true { return 0.25 }
        // A hatching Arachna is all cels until the handoff, then its body at once: the browser shows no crossfade.
        if let hatch = infestHatches.first(where: { $0.stack == stack.id }) {
            return started.addingTimeInterval(elapsed) < hatch.handoff ? 0 : 1
        }
        guard spawns.contains(stack.id) else { return 1 }
        // The browser's generic spawn motion is off for every level, so a summon appears at once.
        return elapsed >= impactTime ? 1 : 0
    }

    func route(for stack: Stack) -> [Cell] {
        actions.filter { $0.moment.actor == stack.id }.flatMap(\.route)
    }

    func movementTime(_ route: [Cell]) -> TimeInterval {
        Self.travelTime(distance: Self.travelDistance(route), flying: false)
    }

    private static func travelTime(distance: Double, flying: Bool) -> TimeInterval {
        let speed = walkCellsPerSecond * (flying ? 1.2 : 1)
        return distance / speed
    }

    private static func travelDistance(_ route: [Cell]) -> Double {
        zip(route, route.dropFirst()).reduce(0.0) { sum, pair in
            sum + hypot(Double(pair.1.x - pair.0.x), Double(pair.1.y - pair.0.y))
        }
    }

    func pose(for stack: Stack, elapsed: TimeInterval, idleTime: TimeInterval, fallen: Bool) -> CreaturePose {
        if let reaction = reactions[stack.id]?.last(where: {
            elapsed >= $0.start && (elapsed < $0.end || $0.action == .death && fallen)
        }) {
            return CreaturePose(action: reaction.action, time: elapsed - reaction.start,
                                playbackDuration: reaction.playback ?? reaction.duration)
        }
        let active = activeAction(for: stack, at: elapsed)
        if let action = active {
            if let swap = action.castling, elapsed < swap.end, elapsed >= swap.start,
               let flight = swap.sample(at: elapsed).flight { return flight.pose }
            if elapsed < action.arrival {
                let time = elapsed - action.start
                let traversed = action.rapidCharge.map { $0.sample(at: time).distance * $0.gaitMultiplier } ??
                    action.routeDistance * time / (action.arrival - action.start)
                return CreaturePose(action: .walk, time: time, walkDistance: (action.movementStart?.wheelDistance ?? 0) + traversed,
                                    walkLength: action.routeDistance)
            }
            if elapsed < action.landingEnd && (action.pose == nil || elapsed < action.moveEnd) {
                return CreaturePose(action: .walk, time: elapsed - action.arrival, landing: true)
            }
            if let pose = action.pose, elapsed < action.actionEnd {
                if stack.name == "Zena", let disc = action.chakram {
                    let windup = disc.release - action.moveEnd
                    let time = elapsed < disc.catchTime ? min(elapsed - action.moveEnd, windup + 0.000_001)
                        : max(0, windup - 0.000_001 - (elapsed - disc.catchTime))
                    return CreaturePose(action: pose, time: time, verticalAttack: action.direction)
                }
                return CreaturePose(action: pose, time: elapsed - action.moveEnd,
                                    playbackDuration: action.actionEnd - action.moveEnd, verticalAttack: action.direction)
            }
        }
        if let landing = landing(for: stack, at: elapsed) {
            return CreaturePose(action: .walk, time: started.addingTimeInterval(elapsed).timeIntervalSince(landing.started), landing: true)
        }
        let wheelDistance = active.flatMap { action in action.movementStart?.wheelDistance.map { $0 + action.routeDistance } }
            ?? initialMovementStates[stack.id]?.wheelDistance
        return CreaturePose(action: .idle, time: idleTime, walkDistance: wheelDistance)
    }

    func reflectedHitOffset(for stack: Stack, at elapsed: TimeInterval, position: CGPoint,
                            projection: BattlefieldProjection) -> CGSize {
        guard let reaction = reactions[stack.id]?.last(where: { $0.start <= elapsed && elapsed < $0.end }),
              reaction.action == .hit, let source = reaction.reflectedFrom else { return .zero }
        let origin = projection.point(x: source.x, y: source.y)
        let target = projection.point(x: position.x, y: position.y)
        let dx = target.x - origin.x, dy = target.y - origin.y
        let remaining = 1 - (elapsed - reaction.start) / reaction.duration
        let magnitude = projection.spriteCellSize * 0.1 * remaining * remaining
        let length = hypot(dx, dy)
        return length > 0.001 ? CGSize(width: dx / length * magnitude, height: dy / length * magnitude)
            : CGSize(width: 0, height: magnitude)
    }

    private func landing(for stack: Stack, at elapsed: TimeInterval) -> Landing? {
        let now = started.addingTimeInterval(elapsed)
        guard let cue = landings[stack.id], cue.started <= now, now < cue.endsAt else { return nil }
        return cue
    }

    func facing(for stack: Stack, elapsed: TimeInterval, reducedMotion: Bool) -> CGFloat {
        if reducedMotion { return Self.homeFacing(for: stack) }
        if let landing = landing(for: stack, at: elapsed) { return landing.facing }
        if let action = activeAction(for: stack, at: elapsed) {
            return Self.facing(for: stack, action: action, elapsed: elapsed)
        }
        return initialMovementStates[stack.id]?.facing ?? Self.homeFacing(for: stack)
    }

    private static func homeFacing(for stack: Stack) -> CGFloat { stack.team == .player ? 1 : -1 }

    private static func facing(for stack: Stack, action: Action?, elapsed: TimeInterval) -> CGFloat {
        guard let action else { return homeFacing(for: stack) }
        if let swap = action.castling, elapsed >= swap.start {
            return swap.sample(at: elapsed).flight?.facing ?? swap.approachFacing
        }
        if action.pose != nil, elapsed >= action.moveEnd, let start = action.attackPosition, let target = action.target,
           abs(start.x - target.x) > 0.03 { return start.x < target.x ? 1 : -1 }
        if let sample = Self.routeSample(action, elapsed: elapsed) {
            for index in (0...sample.index).reversed() {
                let dx = action.route[index + 1].x - action.route[index].x
                if dx != 0 { return dx > 0 ? 1 : -1 }
            }
        }
        return action.movementStart?.facing ?? homeFacing(for: stack)
    }

    func position(_ stack: Stack, at elapsed: TimeInterval, projection: BattlefieldProjection) -> CGPoint {
        let position = logicalPosition(stack, at: elapsed)
        return projection.point(x: position.x, y: position.y)
    }

    func aiTurnBrainTarget(in battle: BattleView, animating: Bool, elapsed: TimeInterval) -> Int? {
        if animating && elapsed < duration { return previousAutomatedActive }
        return battle.opponentTurn ? battle.active : nil
    }

    func stackFlag(for stack: Stack, at position: CGPoint, board: CreatureBoardPresentation,
                   projection: BattlefieldProjection, facing: CGFloat, elapsed: TimeInterval,
                   reduceMotion: Bool, walkingFrame: CreatureAnimation.Frame? = nil) -> BattleStackFlagLayout? {
        let action = reduceMotion ? nil : activeAction(for: stack, at: elapsed)
        let walking = action.map { elapsed < $0.moveEnd } == true
        let oneShot = action.map { !walking && $0.pose != nil && elapsed < $0.actionEnd } == true
        // An attack can turn the body after the flag has already latched to its pre-action pose.
        let flagFacing: CGFloat
        if oneShot, let action {
            let before = action.moveEnd.nextDown
            flagFacing = Self.facing(for: stack, action: activeAction(for: stack, at: before), elapsed: before)
        } else {
            flagFacing = facing
        }
        let flagBoard = flagFacing == facing ? board :
            CreatureAnimation.boardPresentation(stack, position: position, projection: projection, facing: flagFacing)
        guard var flag = CreatureAnimation.flagLayout(for: stack.name, presentation: flagBoard, projection: projection,
                                                       facing: flagFacing, walkingFrame: walking ? walkingFrame : nil) else {
            return nil
        }
        if walking, let start = action?.startPosition {
            // Pixi locks the vertical clearance ahead of the first walk frame and follows the projected route.
            let startBoard = CreatureAnimation.boardPresentation(stack, position: start, projection: projection, facing: facing)
            if let startFlag = CreatureAnimation.flagLayout(for: stack.name, presentation: startBoard,
                                                            projection: projection, facing: facing) {
                let origin = projection.point(x: start.x, y: start.y)
                let current = projection.point(x: position.x, y: position.y)
                flag.top.y = startFlag.top.y + current.y - origin.y
            }
        }
        return flag
    }

    func isMoving(_ stack: Stack, at elapsed: TimeInterval) -> Bool {
        if activeCastling(at: elapsed)?.involves(stack.id) == true { return true }
        guard let action = activeAction(for: stack, at: elapsed) else { return false }
        return action.route.count > 1 && elapsed < action.arrival
    }

    func logicalPosition(_ stack: Stack, at elapsed: TimeInterval) -> CGPoint {
        let final = BattlefieldProjection.logicalCenter(stack.cells)
        let current = activeAction(for: stack, at: elapsed)
        if let swap = actions.last(where: {
            $0.castling.map { $0.involves(stack.id) && $0.start <= elapsed } == true
        })?.castling, swap.start >= (current?.start ?? -.infinity) {
            let sample = swap.sample(at: elapsed)
            return swap.caster == stack.id ? sample.caster : sample.passenger
        }
        if let action = current {
            if elapsed < action.arrival, let sample = Self.routeSample(action, elapsed: elapsed) {
                let a = Self.center(at: action.route[sample.index], for: stack)
                let b = Self.center(at: action.route[sample.index + 1], for: stack)
                return CGPoint(x: a.x + (b.x - a.x) * sample.progress, y: a.y + (b.y - a.y) * sample.progress)
            }
            if let last = action.route.last { return Self.center(at: last, for: stack) }
        }
        // Another strike in the same update can have an empty route after this stack has moved.
        if elapsed < impactTime, let position = current?.startPosition ?? initialPositions[stack.id] { return position }
        return final
    }

    private func activeAction(for stack: Stack, at elapsed: TimeInterval) -> Action? {
        actions.last { $0.moment.actor == stack.id && $0.start <= elapsed }
    }

    func activeCastling(at elapsed: TimeInterval) -> BattleCastling? {
        actions.lazy.compactMap(\.castling).first { $0.start <= elapsed && elapsed < $0.end }
    }

    private static func routeSample(_ action: Action, elapsed: TimeInterval) -> (index: Int, progress: Double)? {
        if let charge = action.rapidCharge {
            let sample = charge.sample(at: elapsed - action.start)
            return (sample.index, sample.progress)
        }
        let count = action.route.count - 1
        guard count > 0, action.arrival > action.start else { return nil }
        let lengths = zip(action.route, action.route.dropFirst()).map { a, b in
            hypot(Double(b.x - a.x), Double(b.y - a.y))
        }
        var distance = lengths.reduce(0, +) * min(1, max(0, (elapsed - action.start) / (action.arrival - action.start)))
        for (index, length) in lengths.enumerated() {
            if distance <= length || index == count - 1 { return (index, min(1, distance / length)) }
            distance -= length
        }
        return nil
    }

    private static func center(at anchor: Cell, for stack: Stack?) -> CGPoint {
        let shape = stack?.footprint ?? .single
        return CGPoint(x: CGFloat(anchor.x + 1) - CGFloat(shape.width) / 2,
                       y: CGFloat(anchor.y + 1) - CGFloat(shape.height) / 2)
    }
}
