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
    enum DamageTone { case fireWall, reflection, petrifyingGaze }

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
@MainActor
struct BattlePlayback {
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
        let movementStart: MovementState?
        let startPosition: CGPoint?
        let attackPosition: CGPoint?
        let target: CGPoint?
        let skewerContact: CGPoint?
        let damageCast: BattleDamageCast?
        let fireTraversal: BattleFireTraversal?
        let chakram: BattleChakram?

        var completesAt: TimeInterval { max(actionEnd, impact) }
        var shotFlight: Range<TimeInterval>? {
            // Spells share the release clock, but their effects draw the entire flight.
            guard moment.kind == .shot || moment.kind == .obstacle, let release, release < impact else { return nil }
            return release..<impact
        }
    }

    struct Reaction {
        let start: TimeInterval
        let duration: TimeInterval
        let action: CreatureAction
        var reflectedFrom: CGPoint? = nil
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
        let ignites: Bool
        let started: Date

        var endsAt: Date { started.addingTimeInterval(ignites ? 0.32 : 0.5) }

        func opacity(at time: Date) -> Double {
            let progress = min(1, max(0, time.timeIntervalSince(started) / (ignites ? 0.32 : 0.5)))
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
    let iceDeaths: [IceDeath]
    let covenantBreaks: [Int: Date]
    let covenantAbsorbs: [Int: Date]
    let fireTransitions: [Cell: FireTransition]
    let smokeDepartures: [SmokeDeparture]
    let vineCasts: [VineCast]
    let landings: [Int: Landing]
    let movementStates: [Int: MovementState]
    let responseFeedback: [Int: Date]
    let resetsCombatCues: Bool
    let duration: TimeInterval
    var fightResultsDelay: TimeInterval {
        let iceEnd = iceDeaths.map(\.endsAt).max()?.timeIntervalSince(started) ?? 0
        return BattleResultsTiming.bundled.revealDelay(afterAnimation: max(duration, iceEnd))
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
    private let casualtyContacts: [Int: [(time: TimeInterval, casualties: Int)]]
    private let spawns: Set<Int>

    init(moments: [Moment] = [], previous: BattleView? = nil, next: BattleView? = nil,
         idleResumes: [Int: Date] = [:], priorResponseFeedback: [Int: Date] = [:],
         priorFireTransitions: [Cell: FireTransition] = [:], priorCombatCues: [BattleCombatCue] = [],
         priorCovenantBreaks: [Int: Date] = [:], priorCovenantAbsorbs: [Int: Date] = [:],
         priorCyclopsDeaths: [CyclopsDeath] = [],
         priorIceDeaths: [IceDeath] = [],
         priorWaterShieldBreaks: [BattleWaterShieldBreak] = [],
         priorGravechains: [BattleGravechain.Wave] = [],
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
        spawns = previous == nil ? [] : Set(after.keys).subtracting(before.keys)

        var cursor: TimeInterval = 0
        var phases = [Action]()
        var swordContacts = [BattleSwordImpact]()
        var changes = [Int: [Reaction]]()
        var hitTimes = [Int: TimeInterval]()
        var fuseContacts = [Int: TimeInterval]()
        var detonations = [TimeInterval]()
        let gravechainStyle = BattleGravechain.Style.bundled
        var chains = previous == nil ? [] : priorGravechains.filter { $0.endsAt > started }
        var feedback = priorResponseFeedback.filter { after[$0.key] != nil && $0.value > started }
        var cues = previous == nil ? [] : priorCombatCues.filter {
            $0.endsAt.addingTimeInterval(BattleStatusEffects.overheadDuration) > started
        }
        var statusTimes = [Int: TimeInterval]()
        var freezeTimes = [Int: TimeInterval]()
        var shieldApplicationTimes = [Int: TimeInterval]()
        var lethalContacts = [Int: TimeInterval]()
        var dissolves = [BattleWaterShieldBreak]()
        var fragments = previous == nil ? [] : priorCyclopsDeaths.filter { $0.endsAt > started }
        var shatteredIce = previous == nil ? [] : priorIceDeaths.filter { $0.endsAt > started && before[$0.stack.id] == nil }
        var shatteredCovenants = priorCovenantBreaks.filter { started.timeIntervalSince($0.value) < 0.85 }
        var absorbedByCovenant = priorCovenantAbsorbs.filter { started.timeIntervalSince($0.value) < 0.65 }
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
                       restart: Bool = false) {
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
                                        borrowedIcon: borrowedIcon, flashes: flashes))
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
                if let victim = status.borrowedFrom.flatMap({ before[$0] }) {
                    statusCue("Borrowed Grace", kind: .buff, for: victim, at: time, flashes: false, restart: true)
                    let icon = BattleStatusEffects.bundled?.borrowedClips.contains(status.name) != true
                    statusCue(status.name, kind: status.kind, for: stack, at: time + BattleStatusEffects.overheadDuration,
                              borrowedIcon: icon, restart: true)
                } else if status.name == "Deep Wounds" {
                    let level = [3, 2, 1].first { source?.abilities.contains("Deep Wounds Level \($0)") == true } ?? 1
                    statusCue(status.name, kind: status.kind, for: stack, at: time, source: source, art: "Deep Wounds \(level)")
                } else {
                    statusCue(status.name, kind: status.kind, for: stack, at: time, source: source)
                }
            }
        }
        func react(_ id: Int, at impact: TimeInterval, exchanging group: [Action] = [],
                   lethal: Bool? = nil, cyclopsOrigin: CGPoint? = nil, reflector: Stack? = nil) -> TimeInterval {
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
            return start + duration
        }

        func plan(_ moment: Moment, at start: TimeInterval, counterattack: Counterattack? = nil,
                  flight: Moment.ChakramFlight? = nil, shortenMeleeRecovery: Bool = false) -> Action {
            let stack = after[moment.actor] ?? before[moment.actor]
            let route = moment.route.reduce(into: [Cell]()) { route, cell in
                if route.last != cell { route.append(cell) }
            }
            let routeDistance = Self.travelDistance(route)
            let arrival = start + Self.travelTime(distance: routeDistance, flying: stack?.flies == true)
            let movementStart = stack.map { stack in
                let prior = movementStates[stack.id]
                let carriesWheel = CreatureAnimation.keepsWalkPhaseAtRest(for: stack.name)
                return MovementState(facing: prior?.facing ?? Self.homeFacing(for: stack),
                                     wheelDistance: carriesWheel ? prior?.wheelDistance ?? 0 : nil)
            }
            let landing = route.count > 1 ? stack.map { CreatureAnimation.landingDuration(for: $0.name) } ?? 0 : 0
            let landingEnd = arrival + landing
            // Plain moves hand off at arrival. A flying melee approach plays the complete landing before contact.
            let moveEnd = moment.kind == .melee && stack?.flies == true ? landingEnd : arrival
            let attackPosition = route.last.map { Self.center(at: $0, for: stack) } ?? positions[moment.actor]
            let capturedTarget = flight?.contacts.first.flatMap { positions[$0.target] }
            let targetPosition = capturedTarget ?? moment.projectileEnd?.point ?? moment.splash.map { BattlefieldProjection.logicalCenter([$0.center]) }
                ?? moment.target.flatMap { positions[$0] }
                ?? moment.aim.map { BattlefieldProjection.logicalCenter([$0]) }
            let direction: String? = {
                let actor = stack?.footprint ?? .single
                let target = moment.target.flatMap { before[$0]?.footprint } ?? .single
                guard let attackPosition, let targetPosition else { return nil }
                let distance = targetPosition.y - attackPosition.y
                let halfHeights = flight != nil && stack?.name == "Zena" ? 0.35 : CGFloat(actor.height + target.height) / 2
                if distance >= halfHeights { return "up" }
                if distance <= -halfHeights { return "down" }
                return nil
            }()
            let requestedPose: CreatureAction? = switch moment.kind {
            case .melee: .meleeAttack
            case .shot: .attack
            case .obstacle: (moment.obstacleRanged ?? (stack?.selectedAttack == .ranged)) ? .attack : .meleeAttack
            case .spell: .cast
            default: nil
            }
            let launchesProjectile = moment.kind == .shot || (moment.kind == .obstacle && requestedPose == .attack)
            let throwsDisc = launchesProjectile && (flight != nil || (stack?.name == "Zena" &&
                stack?.abilities.contains("Chakram") == true && stack?.statuses.contains { $0.name == "Break" } != true))
            let shooter = throwsDisc ? "Zena" : stack?.name == "Zena" ? nil : stack?.name
            let projectile = launchesProjectile ? BattleProjectile.forShooter(shooter) : nil
            let timing = requestedPose.flatMap { action in
                stack.flatMap { CreatureAnimation.timing(for: $0.name, action: action, direction: direction,
                                                         releaseFrame: projectile?.releaseFrame) }
            }
            let pose = requestedPose == .cast && timing == nil ? nil : requestedPose
            let fullDuration = pose == nil ? 0 : timing?.duration ?? 0.62
            let actionTime = shortenMeleeRecovery && moment.kind == .melee
                ? min(fullDuration, timing?.lethalMeleeDuration ?? 0.15) : fullDuration
            var actionEnd = moveEnd + actionTime
            var destination = flight != nil || moment.projectileEnd != nil || moment.splash != nil ? targetPosition :
                moment.aimSide.flatMap { side in moment.aim.map { side.point(on: $0) } } ?? targetPosition
            var release: TimeInterval?
            var chakram: BattleChakram?
            // The web commits melee contact in the same tick that both opening animations start.
            var impact = moment.kind == .melee ? moveEnd : moveEnd + (timing?.impact ?? actionTime * 0.5)
            if launchesProjectile, let attackPosition, let endpoint = destination {
                let pierces = moment.piercing ?? (stack?.abilities.contains("Through Shot") == true &&
                    stack?.statuses.contains { $0.name == "Break" } != true)
                let speed = (projectile?.cellsPerSecond ?? 16) * (pierces ? projectile?.piercingSpeedMultiplier ?? 1 : 1)
                var distance = hypot(endpoint.x - attackPosition.x, endpoint.y - attackPosition.y)
                if shooter == "Beholder", moment.kind == .shot, moment.splash == nil, !pierces, flight == nil,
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
            if throwsDisc, let attackPosition, let destination, let release {
                let disc = BattleChakram(origin: attackPosition, destination: destination, release: release,
                                         contacts: flight?.contacts ?? [], positions: positions,
                                         cellsPerSecond: projectile?.cellsPerSecond ?? 10.5)
                chakram = disc
                impact = disc.firstImpact
                actionEnd = stack?.name == "Zena" ? disc.catchTime + release - moveEnd : max(actionEnd, disc.catchTime)
            }
            let damageCast = moment.kind == .spell ? BattleDamageCast(
                moment: moment, actor: stack, target: moment.target.flatMap { before[$0] },
                mirrors: (moment.mirrorSources ?? []).compactMap { before[$0] }, origin: attackPosition,
                destination: destination, direction: direction, start: moveEnd, castDuration: actionTime, replay: replay
            ) : nil
            if let damageCast {
                release = damageCast.release
                impact = damageCast.impact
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
                                           flying: stack?.flies == true, start: start, arrival: arrival)
            }
            let skewerContact = Self.skewerContact(for: moment, actor: before[moment.actor],
                                                   attackPosition: attackPosition, before: before, after: after)
            let action = Action(moment: moment, counterattack: counterattack, start: start, arrival: arrival,
                          landingEnd: landingEnd, moveEnd: moveEnd,
                          actionEnd: actionEnd, projectile: projectile, release: release, impact: impact,
                          pose: pose, direction: direction, route: route, routeDistance: routeDistance,
                          movementStart: movementStart, startPosition: positions[moment.actor],
                          attackPosition: attackPosition, target: destination, skewerContact: skewerContact,
                          damageCast: damageCast, fireTraversal: fireTraversal, chakram: chakram)
            if let stack, routeDistance > 0 || (pose != nil && movementStates[stack.id] != nil) {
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
            let returnsByTarget = Dictionary(grouping: mirrorHits, by: \.target)
            let cyclopsKills = (moment.rangedKills ?? []).filter { before[$0.actor]?.name == "Cyclops" && after[$0.target] == nil }
            func diesInExchange(_ id: Int) -> Bool {
                if gazes.contains(where: { $0.target == id && $0.lethal }) { return false }
                guard let stack = before[id], after[id] == nil, moment.hurt?.contains(id) == true else { return false }
                guard let recorded = moment.healthChanges else { return true }
                let blastLosses = (blastHits[id] ?? []).reduce(0) { $0 + $1.casualties }
                let mirrorLosses = (returnsByTarget[id] ?? []).reduce(0) { $0 + $1.casualties }
                return recorded.contains {
                    $0.target == id && $0.casualties - blastLosses - mirrorLosses + displayedCasualties[id, default: 0] >= stack.amount
                }
            }
            let deathsAtContact = Set((moment.hurt ?? []).filter(diesInExchange))
            let opening = plan(moment, at: cursor, flight: flights.first { $0.actor == moment.actor },
                               shortenMeleeRecovery: moment.counterattack != nil && diesInExchange(moment.actor))
            let spellReflector = moment.mirrorSources?.first.flatMap { before[$0] }
            var group = [opening]
            if let position = opening.attackPosition { positions[moment.actor] = position }
            var reply: Action?
            if let counterattack = moment.counterattack {
                let counter = Moment(kind: moment.kind, actor: counterattack.actor, target: counterattack.target,
                                     aim: nil, aimSide: nil, spell: nil, splash: counterattack.splash, route: [], hurt: moment.hurt,
                                     healthChanges: nil, statusApplications: nil)
                let response = plan(counter, at: opening.moveEnd, counterattack: counterattack,
                                    flight: flights.first { $0.actor == counterattack.actor },
                                    shortenMeleeRecovery: diesInExchange(counterattack.actor))
                reply = response
                group.append(response)
                if counterattack.spent { feedback[counterattack.actor] = started.addingTimeInterval(response.start + 1.6) }
            }
            for action in [opening] + [reply].compactMap({ $0 }) {
                var start = action.actionEnd
                for flight in flights.filter({ $0.actor == action.moment.actor }).dropFirst() {
                    let extra = Moment(kind: .shot, actor: flight.actor, target: flight.contacts.first?.target,
                                       aim: nil, aimSide: nil, spell: nil, route: [], hurt: nil, healthChanges: nil, statusApplications: nil)
                    let followup = plan(extra, at: start, counterattack: action.counterattack, flight: flight)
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
                if let kill = cyclopsKills.first(where: { $0.target == id }),
                   let action = group.first(where: {
                       $0.moment.actor == kill.actor && ($0.chakram?.impacts.contains { $0.contact.target == id } ?? false)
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
                let contacts = strike != nil || cyclopsKills.contains { $0.target == id } ? action.chakram?.impacts ?? [] : impacts
                if let arrival = contacts.last(where: { $0.contact.target == id && $0.contact.kind == .hit }) { return arrival.time }
                if let release = action.release, let crossing = action.moment.rayContacts?.first(where: { $0.target == id }) {
                    return release + (action.impact - release) * crossing.progress
                }
                return action.impact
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
                let otherDamage = gazeDamage + blastDamage + (returnsByTarget[id] ?? []).reduce(0) { $0 + $1.damage }
                let remainingDamage = (moment.healthChanges?.first { $0.target == id }?.delta ?? -1) + otherDamage
                if otherDamage > 0 && remainingDamage >= -0.001 { continue }
                let impact = contact(for: id)
                let lethal = deathsAtContact.contains(id)
                if lethal && fuseSources.contains(id) { fuseContacts[id] = impact }
                let action = strikingAction(for: id)
                let origin = lethal && cyclopsKills.contains { $0.target == id }
                    ? action.chakram?.legs.first(where: { $0.end == impact })?.from.logical ?? action.attackPosition
                    : nil
                cursor = max(cursor, react(id, at: impact, exchanging: responds ? group : [],
                                           lethal: lethal, cyclopsOrigin: origin,
                                           reflector: id == moment.actor ? spellReflector : nil))
            }
            for miss in moment.misses ?? [] {
                guard let stack = before[miss.target] else { continue }
                let arrival = reply?.moment.actor == miss.actor ? reply?.impact ?? opening.impact : contact(for: miss.target)
                statusCue("Miss", kind: .effect, for: stack, at: arrival, flashes: false)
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
                    let response = reply != nil && before[hit.target]?.team == before[moment.actor]?.team
                    arcLosses[hit.target, default: 0] += hit.casualties
                    let lastFuse = fuseSources.contains(hit.target) && hit.casualties > 0 &&
                        arcLosses[hit.target, default: 0] + displayedCasualties[hit.target, default: 0] >= (before[hit.target]?.amount ?? .max)
                    healthCue(hit.target, delta: hit.delta, casualties: hit.casualties, at: arrival.time,
                              silentHurt: response || lastFuse)
                }
            }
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
                let returns = returnsByTarget[change.target] ?? []
                let delta = change.delta - covered.reduce(0) { $0 + $1.contact.delta } +
                    petrified.reduce(0) { $0 + $1.damage } + blasts.reduce(0) { $0 + $1.damage } +
                    returns.reduce(0) { $0 + $1.damage }
                let casualties = change.casualties - covered.reduce(0) { $0 + $1.contact.casualties } -
                    petrified.reduce(0) { $0 + $1.casualties } - blasts.reduce(0) { $0 + $1.casualties } -
                    returns.reduce(0) { $0 + $1.casualties }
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
                    } else if let release = strike.release,
                              let crossing = strike.moment.rayContacts?.first(where: { $0.target == root.target }) {
                        impact = release + (strike.impact - release) * crossing.progress
                    } else {
                        impact = strike.impact
                    }
                    chains.append(.init(started: started.addingTimeInterval(impact), links: wave.links, style: style))
                    for link in wave.links where link.applied && after[link.target] != nil {
                        let status = Moment.StatusApplication(target: link.target, kind: .debuff, name: "Gravebound")
                        statusCues([status], at: impact + Double(link.depth) * style.hop, source: before[wave.source])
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
            if moment.kind == .spell, let target = moment.target.flatMap({ after[$0] }),
               let name = moment.spell, name == "Armor Rune" || name == "Weapon Rune",
               !applications.contains(where: { $0.target == target.id && $0.name == name }) {
                statusCue("No effect!", kind: .effect, for: target, at: opening.impact, flashes: false)
            }
            displayedStatuses += applications
            for id in moment.waterShieldBreaks ?? [] {
                let absorption = impacts.first { $0.contact.target == id && $0.contact.kind == .shield }
                dissolveShield(id, at: absorption?.time ?? contact(for: id))
            }
            for id in moment.covenantAbsorbs ?? [] { absorbedByCovenant[id] = started.addingTimeInterval(contact(for: id)) }
            if let broken = moment.covenantBreaks, !broken.isEmpty {
                for team in Set(broken.compactMap { before[$0]?.team }) {
                    let hits = [moment.target, reply?.moment.target].compactMap { $0 }
                    let recipient = hits.first { before[$0]?.team == team && before[$0]?.hasEmberCovenant == true }
                    let impact = recipient.map { contact(for: $0) } ?? opening.impact
                    for id in broken where before[id]?.team == team { shatteredCovenants[id] = started.addingTimeInterval(impact) }
                    if let recipient, !(moment.healthChanges ?? []).contains(where: { $0.target == recipient && $0.delta < 0 }) {
                        absorbedByCovenant[recipient] = started.addingTimeInterval(impact)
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
            var chainContacts = [Int: TimeInterval]()
            for explosion in explosions {
                let time = chainContacts[explosion.source] ?? fuseContacts[explosion.source] ?? contact(for: explosion.source)
                detonations.append(time)
                cursor = max(cursor, time)
                for hit in explosion.hits {
                    healthCue(hit.target, delta: -hit.damage, casualties: hit.casualties, at: time, silentHurt: true)
                    let dead = hit.lethal && after[hit.target] == nil
                    if dead { chainContacts[hit.target] = time + 0.18 }
                    cursor = max(cursor, react(hit.target, at: time, lethal: dead))
                }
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
        }
        actions = phases
        swordImpacts = swordContacts.sorted { $0.start < $1.start }
        reactions = changes.mapValues { $0.sorted { $0.start < $1.start } }
        contacts = hitTimes
        statusContacts = statusTimes
        shieldApplications = shieldApplicationTimes
        freezeContacts = freezeTimes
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
        cyclopsDeaths = Array(fragments.suffix(12))
        iceDeaths = shatteredIce
        covenantBreaks = shatteredCovenants
        covenantAbsorbs = absorbedByCovenant
        duration = cursor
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
        var resumes = idleResumes.filter { after[$0.key] != nil }
        var carriedLandings = previous == nil ? [:] : priorLandings.filter { after[$0.key] != nil && $0.value.endsAt > started }
        for action in phases where action.pose != nil || action.arrival > action.start {
            let actor = action.moment.actor
            guard let stack = after[actor] else { continue }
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

    func prepareExchangeAssets() -> [Task<Void, Never>] {
        let strikes = actions.filter { [.melee, .shot, .obstacle].contains($0.moment.kind) }
        guard !strikes.isEmpty else { return [] }
        var sheets = strikes.flatMap { strike -> [BattlefieldAtlas.Asset] in
            guard let stack = previousStacks[strike.moment.actor], let pose = strike.pose else { return [] }
            return CreatureAnimation.combatSheets(for: stack.name, action: pose, direction: strike.direction)
        }
        sheets += strikes.compactMap { $0.projectile?.flightSheet }
        for (id, incoming) in reactions {
            guard let stack = previousStacks[id] else { continue }
            for reaction in incoming {
                sheets += CreatureAnimation.combatSheets(for: stack.name, action: reaction.action)
            }
        }
        return BattlefieldAtlas.prepareCombat(sheets)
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
        return latest.compactMapValues { BattleStatusEffects.washTint(kind: $0.kind, age: now.timeIntervalSince($0.time)) }
    }

    func missOpacities(at now: Date) -> [Int: Double] {
        let style = BattleStatusEffects.missStealthStyle
        var ages = [Int: TimeInterval]()
        for cue in combatCues where cue.statusName == "Miss" {
            let age = now.timeIntervalSince(cue.started)
            if age >= 0, age < style.duration, now < cue.endsAt {
                ages[cue.stack.id] = min(age, ages[cue.stack.id] ?? age)
            }
        }
        return ages.mapValues { style.opacity(at: $0) }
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
        guard spawns.contains(stack.id) else { return 1 }
        return min(1, max(0, (elapsed - impactTime) / 0.18))
    }

    func route(for stack: Stack) -> [Cell] {
        actions.filter { $0.moment.actor == stack.id }.flatMap(\.route)
    }

    func movementTime(_ route: [Cell]) -> TimeInterval {
        Self.travelTime(distance: Self.travelDistance(route), flying: false)
    }

    private static func travelTime(distance: Double, flying: Bool) -> TimeInterval {
        // The browser applies its 16 cells/s speed in 1/240 s steps, 60 times per real second.
        let speed = 4.0 * (flying ? 1.2 : 1)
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
                                playbackDuration: reaction.duration)
        }
        let active = activeAction(for: stack, at: elapsed)
        if let action = active {
            if elapsed < action.arrival {
                let time = elapsed - action.start
                let traversed = action.routeDistance * time / (action.arrival - action.start)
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
        guard let action = activeAction(for: stack, at: elapsed) else { return false }
        return action.route.count > 1 && elapsed < action.arrival
    }

    func logicalPosition(_ stack: Stack, at elapsed: TimeInterval) -> CGPoint {
        let final = BattlefieldProjection.logicalCenter(stack.cells)
        if let action = activeAction(for: stack, at: elapsed) {
            if elapsed < action.arrival, let sample = Self.routeSample(action, elapsed: elapsed) {
                let a = Self.center(at: action.route[sample.index], for: stack)
                let b = Self.center(at: action.route[sample.index + 1], for: stack)
                return CGPoint(x: a.x + (b.x - a.x) * sample.progress, y: a.y + (b.y - a.y) * sample.progress)
            }
            if let last = action.route.last { return Self.center(at: last, for: stack) }
        }
        if elapsed < impactTime, let initial = initialPositions[stack.id] { return initial }
        return final
    }

    private func activeAction(for stack: Stack, at elapsed: TimeInterval) -> Action? {
        actions.last { $0.moment.actor == stack.id && $0.start <= elapsed }
    }

    private static func routeSample(_ action: Action, elapsed: TimeInterval) -> (index: Int, progress: Double)? {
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
