import SwiftUI

/// Updates battlefield art with one display-paced draw. Hit testing stays in the SwiftUI controls.
struct BattlefieldSprites<Ground: View>: View {
    let battle: BattleView
    let playback: BattlePlayback
    let projection: BattlefieldProjection
    let animating: Bool
    let dragged: Int?
    let dragPoint: CGPoint?
    let ghost: BattlefieldGhost?
    let placementSplit: BattlefieldPlacementSplit?
    let targetTints: [Int: UInt32]
    let auras: [BattlefieldAura]
    let staggerDuplicateIdle: Bool
    let viewport: CGSize
    @ViewBuilder let underlay: (TimeInterval) -> Ground

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.appearsActive) private var appearsActive
    @Environment(\.displayScale) private var displayScale
    @Environment(\.locale) private var locale
    @State private var idleStarted = Date()
    @State private var lastFrames = FrameHistory()
    @State private var spellRenderer = BattleSpellRenderer()
    @State private var smokeClouds = BattleSmokeClouds()
    @State private var gravechain = BattleGravechain()
    @State private var vineEffects = BattleVineEffects()
    @State private var combatOverlayLayout = BattleCombatOverlay.Layout()
    @State private var opticsCapture = BattlefieldOptics.Capture()

    @MainActor
    private final class ShieldFields {
        var values: [BattlefieldOptics.Field] = []
    }

    @MainActor
    private final class FrozenBody {
        let frame: CreatureAnimation.Frame?
        let facing: CGFloat
        let source: CGImage
        /// The canvas fraction `source` covers, which a body filter's spilled light can widen past the cel.
        let trim: CGRect?
        lazy var ice = BattleIceMaterial.image(source, trim: trim, fractured: false, facing: facing) ?? source
        lazy var fractured = BattleIceMaterial.image(source, trim: trim, fractured: true, facing: facing) ?? ice

        init(frame: CreatureAnimation.Frame?, facing: CGFloat, source: CGImage, trim: CGRect?) {
            self.frame = frame
            self.facing = facing
            self.source = source
            self.trim = trim
        }
    }

    @MainActor
    private final class FrameHistory {
        private struct AuraKey: Hashable {
            let owner: Int
            let range: CGFloat
            var effect: String? = nil
        }

        var frames: [Int: (creature: String, frame: CreatureAnimation.Frame)] = [:]
        var frozenBodies: [Int: FrozenBody] = [:]
        var idleStarts: [Int: (creature: String, started: Date, phase: TimeInterval)] = [:]
        var flagClocks: [Int: BattleStackFlagLayout.Clock] = [:]
        private var castlingGrips: [(image: CGImage, point: CGPoint?)] = []
        var aiTurnBrain = BattleStatusEffects.AiTurnBrain.Clock()
        var covenantStarts: [Int: Date] = [:]
        let abominationAura = BattlefieldAbominationAura()
        let valkyrieAura = BattlefieldValkyrieAura()
        let whiteTigerAura = BattlefieldWhiteTigerAura()
        private var auraStarts: [AuraKey: (started: Date, seen: Date)] = [:]
        private var wyvernAuras: [AuraKey: BattlefieldWyvernAura.Motion] = [:]
        private var arachnaAuras: [Int: (started: Date, seen: Date, frame: Int)] = [:]
        private var auraFrame = 0
        private struct ShieldContact: Hashable {
            let id: Int
            let started: Date
        }
        var shieldPoses: [Int: BattleWaterShield.Pose] = [:]
        private var shieldPlayback: Date?
        private var shieldBursts: [ShieldContact: BattleWaterShield.Pose] = [:]

        func castlingGrip(in image: CGImage) -> CGPoint? {
            if let entry = castlingGrips.first(where: { $0.image === image }) { return entry.point }
            let point = BattleCastling.grip(in: image)
            if castlingGrips.count == 4 { castlingGrips.removeFirst() }
            castlingGrips.append((image, point))
            return point
        }

        func clearCastlingGrips() { castlingGrips.removeAll(keepingCapacity: true) }

        func auraAge(_ aura: BattlefieldAura, at now: Date, retention: TimeInterval) -> TimeInterval {
            auraStarts = auraStarts.filter { now.timeIntervalSince($0.value.seen) <= retention }
            let key = AuraKey(owner: aura.owner.id, range: aura.effect.range, effect: aura.effect.name)
            let start = auraStarts[key]?.started ?? now
            auraStarts[key] = (start, now)
            return max(0, now.timeIntervalSince(start))
        }

        func wyvernAura(_ aura: BattlefieldAura, center: CGPoint, at now: Date) -> BattlefieldWyvernAura.Motion {
            wyvernAuras = wyvernAuras.filter { now.timeIntervalSince($0.value.seen) <= BattlefieldWyvernAura.retention }
            let key = AuraKey(owner: aura.owner.id, range: aura.effect.range)
            let motion = wyvernAuras[key] ?? BattlefieldWyvernAura.Motion(center: center, at: now)
            wyvernAuras[key] = motion
            return motion
        }

        func beginAuras() { auraFrame += 1 }

        func arachnaAuraAge(_ id: Int, at now: Date) -> TimeInterval {
            arachnaAuras = arachnaAuras.filter { now.timeIntervalSince($0.value.seen) <= 5 }
            var start = now
            if let previous = arachnaAuras[id], previous.frame >= auraFrame - 1 || now.timeIntervalSince(previous.seen) <= 0.18 {
                start = previous.started
            }
            arachnaAuras[id] = (start, now, auraFrame)
            return max(0, now.timeIntervalSince(start))
        }

        func prepareShields(for playback: BattlePlayback) {
            guard playback.started != shieldPlayback else { return }
            shieldPlayback = playback.started
            if playback.resetsCombatCues { shieldPoses.removeAll() }
            let retained = Set(playback.waterShieldBreaks.map { ShieldContact(id: $0.stack.id, started: $0.started) })
            shieldBursts = shieldBursts.filter { retained.contains($0.key) }
        }

        func burstPose(_ burst: BattleWaterShieldBreak, floor: CGPoint,
                       fallback: () -> BattleWaterShield.Pose?) -> BattleWaterShield.Pose? {
            let key = ShieldContact(id: burst.stack.id, started: burst.started)
            if let cached = shieldBursts[key] { return cached }
            let pose = shieldPoses[burst.stack.id]?.atContact(floor) ?? fallback()
            shieldBursts[key] = pose
            return pose
        }

        func idleTiming(for stack: Stack, at time: Date, resumed: Date?, staggered: Bool) -> (time: TimeInterval, age: TimeInterval) {
            if idleStarts[stack.id]?.creature != stack.name {
                let ordinal = idleStarts.values.filter { $0.creature == stack.name }.count
                idleStarts[stack.id] = (stack.name, time, Double(ordinal) * CreatureAnimation.duplicateIdleSpacing)
            }
            guard let idle = idleStarts[stack.id] else { return (0, 0) }
            let age = max(0, time.timeIntervalSince(resumed ?? idle.started))
            return (age + (staggered ? idle.phase : 0), age)
        }
    }

    @State private var expiredCombatCuesThrough = Date.distantPast

    var body: some View {
        let deathEnds: [Date] = playback.cyclopsDeaths.map(\.endsAt) + playback.iceDeaths.map(\.endsAt)
        let auraEnds: [Date] = playback.gravechains.map(\.endsAt) + playback.waterShieldBreaks.map(\.endsAt) +
            playback.abilitySteals.map(\.endsAt) + playback.infestHatches.map(\.endsAt)
        let detachedExpiry = (deathEnds + auraEnds + playback.landings.values.map(\.endsAt)).max() ?? .distantPast
        let lightningExpiry = playback.chainLightning.map(\.ends).max().map { playback.started.addingTimeInterval($0) }
        let brutalityExpiry = playback.zenaDeaths.map(\.endsAt).max() ?? .distantPast
        let woundExpiry = playback.chakramWounds.map(\.ends).max().map { playback.started.addingTimeInterval($0) }
        let spearExpiry = playback.piercingSpearImpacts.map(\.ends).max().map { playback.started.addingTimeInterval($0) }
        let floorEnds: [TimeInterval] = playback.actions.compactMap { $0.stoneFracture?.ends } +
            playback.whirlpools.map(\.ends) + playback.resurrections.map(\.ends) + playback.poisonClouds.map(\.ends)
        let bodyEnds: [TimeInterval] = playback.cannonGases.map(\.end) + playback.fuseBlasts.map(\.ends) +
            playback.shakes.map { $0.start + $0.duration }
        let floorExpiry = (floorEnds + bodyEnds).max().map { playback.started.addingTimeInterval($0) }
        let effectExpiry = max(detachedExpiry, lightningExpiry ?? .distantPast, brutalityExpiry,
                               woundExpiry ?? .distantPast, spearExpiry ?? .distantPast, floorExpiry ?? .distantPast)
        let hasDetachedEffects = !reduceMotion && effectExpiry > Date()
        let idleShield = !reduceMotion && battle.stacks.contains { $0.name == "Mermaid" && $0.hasWaterShield }
        let activelyControlled = battle.playerTurn && !idleShield
        let interval = 1.0 / (animating || hasDetachedEffects || activelyControlled ? 60 : 30)
        let hasTerrainEffects = battle.fireCells?.isEmpty == false || !playback.fireTransitions.isEmpty ||
            battle.smokeTiles?.isEmpty == false || smokeClouds.isVisible ||
            battle.vineTiles?.isEmpty == false || vineEffects.isVisible
        let cueExpiry = max(playback.combatCues.map(\.endsAt).max() ?? .distantPast, hasDetachedEffects ? effectExpiry : .distantPast)
        let quietBoard = battle.stacks.isEmpty && playback.fallen.isEmpty && !hasTerrainEffects && !hasDetachedEffects
        let paused = !appearsActive || (reduceMotion || quietBoard) && cueExpiry <= expiredCombatCuesThrough
        return TimelineView(.animation(minimumInterval: interval, paused: paused)) { timeline in
            // A completed asynchronous atlas load must also repaint a paused view.
            let _ = paused || reduceMotion || ghost != nil ? BattlefieldAtlas.availability.revision : 0
            let _ = reduceMotion ? BattlefieldAuraRenderer.stillFrames.revision : 0
            let elapsed = max(0, timeline.date.timeIntervalSince(playback.started))
            let idle = reduceMotion ? 0 : max(0, timeline.date.timeIntervalSince(idleStarted))
            let _ = lastFrames.prepareShields(for: playback)
            let breaks = reduceMotion ? [] : playback.waterShieldBreaks.filter { timeline.date < $0.endsAt }
            let effects = reduceMotion ? nil : spellRenderer.frame(playback: playback, battle: battle, projection: projection,
                                                                  now: timeline.date)
            let captureShield = !reduceMotion && (
                (battle.stacks + playback.fallen).contains {
                    $0.name == "Mermaid" && playback.showsWaterShield($0, elapsed: elapsed, reducedMotion: false,
                                                                    fallen: playback.fallen.contains($0))
                } || breaks.contains {
                    $0.stack.name == "Mermaid" && timeline.date.timeIntervalSince($0.started) < BattleWaterShieldRules.bundled.filmSeconds
                }
            )
            let optics = captureShield ? ShieldFields() : nil
            let scene = ZStack(alignment: .topLeading) {
                underlay(elapsed)
                Canvas { context, _ in
                    draw(context, at: timeline.date, elapsed: elapsed, idle: idle, effects: effects, shieldBreaks: breaks,
                         shieldFields: optics)
                }
            }
            ZStack(alignment: .topLeading) {
                BattlefieldOptics.compose(scene, size: viewport, scale: displayScale, fields: effects?.heat ?? [], capture: opticsCapture,
                                           waterFields: optics.map { capture in { capture.values } })
                if !reduceMotion && !playback.gravechains.isEmpty {
                    Canvas { context, _ in
                        for frame in gravechain.frames(waves: playback.gravechains, projection: projection,
                                                       now: timeline.date, scale: displayScale) {
                            context.draw(Image(decorative: frame.image, scale: displayScale), in: frame.bounds)
                        }
                    }
                }
                if !playback.combatCues.isEmpty || !playback.resurrections.isEmpty || !playback.poisonClouds.isEmpty ||
                    !playback.abilitySteals.isEmpty {
                    Canvas { context, size in
                        BattleCombatOverlay(playback: playback, projection: projection, battle: battle,
                                            reduceMotion: reduceMotion, locale: locale, layout: combatOverlayLayout,
                                            spellRenderer: spellRenderer)
                            .draw(at: timeline.date, size: size, in: context)
                    }
                }
            }
            // The browser shakes its whole world root: board, creatures, effects and numbers together.
            .offset(reduceMotion ? .zero : BattleScreenShake.offset(playback.shakes, at: elapsed))
        }
        .task(id: cueExpiry) {
            guard cueExpiry > expiredCombatCuesThrough else { return }
            do {
                try await Task.sleep(for: .seconds(max(0, cueExpiry.timeIntervalSinceNow)))
                expiredCombatCuesThrough = cueExpiry
            } catch {}
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onDisappear { opticsCapture.clear() }
        .task {
            BattleIceMaterial.prewarm()
            BattleWaterShield.prewarm()
            BattleStatusEffects.bundled?.aiTurnBrain?.prewarm()
            if battle.stacks.contains(where: { $0.name == "Arachna Queen" }) {
                BattleStatusEffects.bundled?.predatoryAssimilation?.prewarm()
            }
            if battle.stacks.contains(where: { $0.abilities.contains("Infest") }) {
                BattleStatusEffects.bundled?.infestHatch?.prewarm()
            }
            spellRenderer.prewarm()
            if !reduceMotion {
                BattleCyclopsDeath.prewarm()
                if battle.stacks.contains(where: BattleRapidCharge.isAvailable) { BattleRapidCharge.prewarm() }
            }
        }
        .onChange(of: battle.stacks.map(\.id)) {
            let retained = Set(battle.stacks.map(\.id) + playback.fallen.map(\.id))
            lastFrames.frames = lastFrames.frames.filter { retained.contains($0.key) }
            let shielded = retained.union(playback.waterShieldBreaks.map { $0.stack.id })
            lastFrames.shieldPoses = lastFrames.shieldPoses.filter { shielded.contains($0.key) }
            let frozen = retained.union(playback.iceDeaths.map { $0.stack.id })
            lastFrames.frozenBodies = lastFrames.frozenBodies.filter { frozen.contains($0.key) }
            lastFrames.idleStarts = lastFrames.idleStarts.filter { retained.contains($0.key) }
            lastFrames.flagClocks = lastFrames.flagClocks.filter { retained.contains($0.key) }
            lastFrames.covenantStarts = lastFrames.covenantStarts.filter { retained.contains($0.key) }
        }
    }

    private struct Item {
        let depth: CGFloat
        var transportLayer: Int = 0
        let draw: (GraphicsContext) -> Void
    }

    private struct Transport {
        let offset: CGSize
        let layer: Int
    }

    private func castlingTransport(at elapsed: TimeInterval, now: Date) -> [Int: Transport] {
        guard !reduceMotion, let swap = playback.activeCastling(at: elapsed), swap.isHarpy,
              let passenger = battle.stacks.first(where: { $0.id == swap.passenger }),
              let caster = battle.stacks.first(where: { $0.id == swap.caster }) else {
            lastFrames.clearCastlingGrips()
            return [:]
        }
        let sample = swap.sample(at: elapsed)
        guard let flight = sample.flight else { return [:] }
        let cell = projection.spriteCellSize
        let facing = lastFrames.frozenBodies[passenger.id]?.facing ??
            playback.facing(for: passenger, elapsed: elapsed, reducedMotion: false)
        let resumed = playback.idleResumes[passenger.id]
        let castStart = playback.started.addingTimeInterval(swap.start)
        let startIdle = lastFrames.idleTiming(for: passenger, at: castStart, resumed: resumed, staggered: staggerDuplicateIdle)
        let frozen = lastFrames.frozenBodies[passenger.id]?.frame
        let original = frozen ?? CreatureAnimation.frame(passenger.name, pose: .init(action: .idle, time: startIdle.time),
                                                          inBackground: true)
        let portrait = original == nil ? BattleResources.cgImage(BattleResources.creature(passenger.name)) : nil
        func shoulder(_ frame: CreatureAnimation.Frame?, board: CreatureBoardPresentation) -> CGPoint {
            let image = frame?.image ?? portrait
            let canvas = frame.map { board.canvasSize(for: $0) } ?? CGSize(width: board.height, height: board.height)
            guard let image, let pin = lastFrames.castlingGrip(in: image) else {
                return CGPoint(x: board.ground.x, y: board.ground.y - canvas.height * 0.6)
            }
            let trim = frame?.trim ?? CGRect(x: 0, y: 0, width: 1, height: 1)
            let x = trim.minX + pin.x * trim.width, y = trim.minY + pin.y * trim.height
            return CGPoint(x: board.ground.x + (x - (frame?.anchorX ?? 0.5)) * canvas.width * facing,
                           y: board.ground.y + (y - (frame?.foot ?? 0.93)) * canvas.height)
        }
        let startBoard = CreatureAnimation.boardPresentation(passenger, position: swap.pickup, projection: projection, facing: facing)
        let restHeight = startBoard.ground.y - shoulder(original, board: startBoard).y
        let carried = cell * flight.passengerLiftCells
        let carrierBoard = CreatureAnimation.boardPresentation(caster, position: sample.caster,
                                                               projection: projection, facing: flight.facing)
        var grip = carrierBoard.ground
        if flight.gripBlend != nil {
            let idle = lastFrames.idleTiming(for: passenger, at: now, resumed: resumed, staggered: staggerDuplicateIdle)
            let pose = playback.pose(for: passenger, elapsed: elapsed, idleTime: idle.time, fallen: false)
            let frame = frozen ?? CreatureAnimation.frame(passenger.name, pose: pose, inBackground: true)
                ?? lastFrames.frames[passenger.id]?.frame ?? original
            let passengerBoard = CreatureAnimation.boardPresentation(passenger, position: sample.passenger,
                                                                     projection: projection, facing: facing)
            grip = shoulder(frame, board: passengerBoard)
            grip.y -= carried
        }
        let offset = flight.casterOffset(from: carrierBoard.ground, toward: grip, shoulder: restHeight, cell: cell)
        return [swap.caster: Transport(offset: offset, layer: flight.gripBlend != nil ? 2 : offset.height < 0 ? 1 : 0),
                swap.passenger: Transport(offset: CGSize(width: 0, height: -carried), layer: carried > 0 ? 1 : 0)]
    }

    private typealias TargetHighlight = (GraphicsContext) -> Void

    private func draw(_ context: GraphicsContext, at now: Date, elapsed: TimeInterval, idle: TimeInterval,
                      effects: BattleSpellRenderer.Frame?, shieldBreaks: [BattleWaterShieldBreak], shieldFields: ShieldFields?) {
        let pendingSmoke = reduceMotion ? [] : playback.smokeDepartures.filter { now < $0.at }.map(\.tile)
        if let smoke = smokeClouds.frame(tiles: (battle.smokeTiles ?? []) + pendingSmoke, projection: projection,
                                         now: now, scale: displayScale,
                                         reset: playback.resetsCombatCues ? playback.started : nil,
                                         reduceMotion: reduceMotion) {
            context.draw(Image(decorative: smoke.image, scale: displayScale), in: smoke.bounds)
        }
        if battle.spell?.name == "Vine Throw" { vineEffects.prepare() }
        if let vines = vineEffects.frame(tiles: battle.vineTiles ?? [], playback: playback, projection: projection,
                                         now: now, scale: displayScale, reduceMotion: reduceMotion) {
            var ground = context
            ground.translateBy(x: vines.origin.x, y: vines.origin.y)
            spellRenderer.draw(.init(depth: 0, commands: vines.geometry), in: ground)
            for layer in vines.layers {
                var material = ground
                if layer.additive { material.blendMode = .plusLighter }
                material.draw(Image(decorative: layer.image, scale: displayScale), in: layer.bounds)
            }
        }
        let foregroundAuras = drawAuras(in: context, at: now, elapsed: elapsed, time: idle)
        if !reduceMotion {
            for action in playback.actions {
                action.rapidCharge?.draw(at: elapsed - action.start, projection: projection, in: context)
            }
        }
        if animating && !reduceMotion { drawActionGuides(elapsed: elapsed, in: context) }
        let washes = reduceMotion ? [:] : playback.statusTints(at: now)
        let misses = reduceMotion ? [:] : playback.missStealthFrames(at: now)
        let wounds = playback.combatCues.reduce(into: [Int: BattleCombatCue]()) { visible, cue in
            if cue.isDeepWoundsImpact && now >= cue.started && now < cue.endsAt { visible[cue.stack.id] = cue }
        }
        var highlights: [TargetHighlight] = []
        let brainTarget = playback.aiTurnBrainTarget(in: battle, animating: animating, elapsed: elapsed)
        let brainAge = lastFrames.aiTurnBrain.age(for: brainTarget, at: now)
        var brainAnchor: CGPoint?
        let fragments = reduceMotion ? [] : playback.cyclopsDeaths.compactMap { death in
            cyclopsDeath(death, at: now).map { (id: death.stack.id, draw: $0) }
        }
        let decapitations = reduceMotion ? [] : playback.zenaDeaths.compactMap { death in
            zenaDeath(death, at: now).map { (id: death.stack.id, draw: $0) }
        }
        let iceFragments = reduceMotion ? [] : playback.iceDeaths.compactMap { iceDeath($0, at: now) }
        let detached = Set(fragments.map { $0.id } + decapitations.map { $0.id })
        let transport = castlingTransport(at: elapsed, now: now)
        let figures = (battle.stacks + (reduceMotion ? [] : playback.fallen)).compactMap { stack -> Item? in
            let fallen = playback.fallen.contains { $0.id == stack.id }
            if fallen {
                guard !detached.contains(stack.id), let reaction = playback.reactions[stack.id]?.last,
                      elapsed < reaction.end else { return nil }
            }
            let center = BattlefieldProjection.logicalCenter(stack.cells)
            let origin = dragged == stack.id ? dragPoint ?? center :
                reduceMotion ? center : playback.logicalPosition(stack, at: elapsed)
            let timing = reduceMotion ? (0, 0) : lastFrames.idleTiming(for: stack, at: now, resumed: playback.idleResumes[stack.id],
                                                                       staggered: staggerDuplicateIdle)
            let shielded = playback.showsWaterShield(stack, elapsed: elapsed, reducedMotion: reduceMotion, fallen: fallen)
            if shielded && stack.name != "Mermaid" {
                BattleWaterShield.ring(stack, position: origin, projection: projection, time: idle, in: context)
            }
            if !fallen && playback.showsWhirlpool(stack, elapsed: elapsed, reducedMotion: reduceMotion) {
                BattleWhirlpoolPool.draw(stack, position: origin, projection: projection, time: idle, in: context)
            }
            let status = playback.flagStatus(for: stack, elapsed: elapsed, now: now, reducedMotion: reduceMotion)
            let frozen = playback.isFrozen(stack, elapsed: elapsed, reducedMotion: reduceMotion)
            let lift = transport[stack.id]
            return Item(depth: projection.point(x: origin.x, y: origin.y).y, transportLayer: lift?.layer ?? 0) { context in
                let flag = draw(stack, at: origin, in: context, elapsed: elapsed, idleTiming: timing, flagTime: idle,
                                fallen: fallen, frozen: frozen, shielded: shielded, status: status, statusTint: washes[stack.id],
                                miss: misses[stack.id], wound: wounds[stack.id], now: now,
                                transportOffset: lift?.offset ?? .zero,
                                shieldFields: shieldFields, highlights: &highlights)
                if stack.id == brainTarget, let flag { brainAnchor = flag.top }
            }
        }
        let stones = battle.stones.map { cell in
            let rect = projection.barrelFrame(for: cell)
            return Item(depth: rect.maxY) { context in
                if let art = BattleResources.stone(cell, fighting: battle.started) {
                    context.draw(Image(decorative: art, scale: 1), in: rect)
                } else {
                    context.draw(Image(systemName: "mountain.2.fill"), in: rect)
                }
            }
        }
        let dissolves = shieldBreaks.flatMap { burst -> [Item] in
            let age = now.timeIntervalSince(burst.started)
            guard age >= 0 else { return [] }
            let floor = projection.point(x: burst.position.x, y: burst.position.y)
            let depth = floor.y
            if burst.stack.name != "Mermaid" {
                let position = playback.logicalPosition(burst.stack, at: elapsed)
                let ringDepth = projection.point(x: position.x, y: position.y).y
                return [Item(depth: ringDepth + 0.6) { context in
                    BattleWaterShield.ring(burst.stack, position: position, projection: projection,
                                           time: idle, age: age, in: context)
                }]
            }
            guard let pose = lastFrames.burstPose(burst, floor: floor, fallback: { fallbackShieldPose(burst) }),
                  let film = waterFilm(pose, time: idle, age: age) else { return [] }
            return [
                Item(depth: depth - 0.02) { film.draw(front: false, in: $0) },
                Item(depth: depth + 0.02) { context in
                    film.draw(front: true, in: context)
                    if age < BattleWaterShieldRules.bundled.filmSeconds {
                        shieldFields?.values.append(BattleWaterShield.optics(pose, film: film, time: idle, age: age))
                    }
                },
            ]
        }
        let flames: [Item]
        if let effects {
            for layer in effects.layers where !layer.wall && layer.depth < 4000 { spellRenderer.draw(layer, in: context) }
            flames = effects.layers.filter { $0.wall || (4000..<5000).contains($0.depth) }.map { layer in
                Item(depth: layer.depth - 4000) { spellRenderer.draw(layer, in: $0) }
            }
        } else {
            var cells = Set(battle.fireCells ?? [])
            if !reduceMotion {
                cells.formUnion(playback.fireTransitions.compactMap { cell, transition in
                    !transition.ignites && now < transition.endsAt ? cell : nil
                })
            }
            flames = cells.compactMap { cell -> Item? in
                let life = reduceMotion ? 1 : playback.fireTransitions[cell]?.opacity(at: now) ?? 1
                guard life > 0 else { return nil }
                let fire = BattleFireWall.Tile(cell, projection: projection)
                fire.drawGround(life: life, in: context)
                return Item(depth: fire.depth + 0.1) { context in fire.drawFlame(time: idle, life: life, in: context) }
            }
        }
        for item in (stones + figures + dissolves + flames + foregroundAuras).sorted(by: {
            $0.transportLayer == $1.transportLayer ? $0.depth < $1.depth : $0.transportLayer < $1.transportLayer
        }) {
            item.draw(context)
        }
        for fragment in fragments { fragment.draw(context) }
        for death in decapitations { death.draw(context) }
        for fragment in iceFragments { fragment(context) }
        if let effects {
            spellRenderer.drawLights(effects.lights, in: context)
            for layer in effects.layers where !layer.wall && layer.depth >= 5000 { spellRenderer.draw(layer, in: context) }
            for reflection in effects.mirrors { spellRenderer.drawMirror(reflection, size: projection.spriteCellSize, in: context) }
        }
        drawHelpingHandLinks(elapsed: elapsed, time: idle, in: context)
        if let ghost { drawGhost(ghost, time: idle, in: context) }
        if !reduceMotion { drawActionEffects(elapsed: elapsed, in: context) }
        spellRenderer.endStunFrame()
        for highlight in highlights { highlight(context) }
        if let brainAnchor, let brainAge, let brain = BattleStatusEffects.bundled?.aiTurnBrain,
           let image = BattlefieldAtlas.frame(brain.resource, columns: brain.cols, rows: brain.rows,
                                              index: brain.frame(at: brainAge, reducedMotion: reduceMotion),
                                              maxDimension: brain.pixelLimit, inBackground: true) {
            let bounds = brain.bounds(above: brainAnchor, cellWidth: projection.screenCellWidth,
                                      cellHeight: projection.screenCellHeight)
            context.draw(Image(decorative: image, scale: 1).interpolation(.high), in: bounds)
        }
    }

    private func drawHelpingHandLinks(elapsed: TimeInterval, time: TimeInterval, in context: GraphicsContext) {
        let links = playback.helpingHandLinks(in: battle, elapsed: elapsed, reducedMotion: reduceMotion)
        let cell = projection.screenCellWidth
        let stretch = projection.screenCellHeight / max(1, cell)
        func center(_ stack: Stack) -> CGPoint {
            let position = reduceMotion ? BattlefieldProjection.logicalCenter(stack.cells) : playback.logicalPosition(stack, at: elapsed)
            let facing = playback.facing(for: stack, elapsed: elapsed, reducedMotion: reduceMotion)
            return CreatureAnimation.boardPresentation(stack, position: position, projection: projection, facing: facing).ground
        }
        for link in links {
            let key = "\(link.caster.id):\(link.recipient.id):\(link.penalty)"
            if let layer = spellRenderer.helpingHandLink(from: center(link.caster), to: center(link.recipient),
                                                         cell: cell, stretch: stretch, time: time, key: key) {
                spellRenderer.draw(layer, in: context)
            }
        }
    }

    private func drawAuras(in context: GraphicsContext, at now: Date, elapsed: TimeInterval, time: TimeInterval) -> [Item] {
        lastFrames.beginAuras()
        lastFrames.abominationAura.beginFrame(at: time, reset: playback.resetsCombatCues ? playback.started : nil)
        lastFrames.valkyrieAura.beginFrame(at: time, reset: playback.resetsCombatCues ? playback.started : nil)
        guard !auras.isEmpty else { return [] }
        let inset = CGFloat(battle.narrowing)
        let span = CGFloat(battle.size) - 2 * inset
        let board = CGRect(x: inset, y: inset, width: span, height: span)
        var foreground: [Item] = []
        for aura in auras {
            let stack = aura.owner
            guard reduceMotion || !playback.isMoving(stack, at: elapsed) && playback.spawnOpacity(for: stack, elapsed: elapsed) > 0 else { continue }
            let center = reduceMotion ? BattlefieldProjection.logicalCenter(stack.cells) : playback.logicalPosition(stack, at: elapsed)
            if aura.isValkyrieBlood {
                guard aura.effect.range > 0 else { continue }
                guard reduceMotion || playback.pose(for: stack, elapsed: elapsed, idleTime: 0, fallen: false).action == .idle
                else { continue }
                if let layers = lastFrames.valkyrieAura.frame(owner: stack.id, area: aura.bounds(center: center), board: board,
                                                              projection: projection, time: time, opacity: aura.opacity,
                                                              scale: displayScale, reduceMotion: reduceMotion) {
                    for layer in layers {
                        context.draw(Image(decorative: layer.image, scale: displayScale), in: layer.bounds)
                    }
                    continue
                }
            }
            if stack.name == "Abomination" && aura.effect.name == "Flesh Shield Aura" {
                // Match the web's motion guard, including attacks and hit reactions.
                guard reduceMotion || playback.pose(for: stack, elapsed: elapsed, idleTime: 0, fallen: false).action == .idle
                else { continue }
                if let sand = lastFrames.abominationAura.frame(owner: stack.id, range: aura.effect.range,
                                                              area: aura.bounds(center: center), board: board,
                                                              projection: projection, time: time, opacity: aura.opacity,
                                                              scale: displayScale, reduceMotion: reduceMotion) {
                    context.draw(Image(decorative: sand.floor.image, scale: displayScale), in: sand.floor.bounds)
                    let depth = projection.point(x: center.x, y: center.y).y + 0.25
                    foreground.append(Item(depth: depth) { context in
                        context.draw(Image(decorative: sand.veil.image, scale: displayScale), in: sand.veil.bounds)
                    })
                    continue
                }
            }
            let facing = playback.facing(for: stack, elapsed: elapsed, reducedMotion: reduceMotion)
            let griffin = stack.name == "Griffin" && aura.effect.name == "Range Null Field Aura"
            let pegasus = stack.name == "Pegasus" && aura.effect.name == "Pegasus Might Aura"
            let wyvern = stack.name == "Wyvern" && aura.effect.name == "Venom Cloud Aura"
            let arachna = stack.name == "Arachna Queen" && aura.effect.name == "Web Aura"
            let tiger = stack.name == "White Tiger" && aura.effect.name == "Disguise Aura"
            if (griffin || pegasus || wyvern || arachna || tiger) && !reduceMotion &&
                playback.pose(for: stack, elapsed: elapsed, idleTime: 0, fallen: false).action != .idle { continue }
            if tiger {
                let request = lastFrames.whiteTigerAura.frame(
                    owner: stack.id, range: aura.effect.range, footprint: stack.footprint, area: aura.bounds(center: center),
                    board: board, revealed: aura.revealed, projection: projection, time: time,
                    now: now.timeIntervalSinceReferenceDate, opacity: aura.opacity, scale: displayScale,
                    reduceMotion: reduceMotion)
                if let field = request.latest {
                    context.draw(Image(decorative: field.image, scale: displayScale), in: field.bounds)
                    continue
                }
                if request.pending != nil { continue }
            }
            if pegasus {
                let age = reduceMotion ? 1 : lastFrames.auraAge(aura, at: now, retention: BattlefieldPegasusAura.retention)
                let request = BattlefieldPegasusAura.frame(owner: stack.id, center: center, footprint: stack.footprint,
                                                           range: aura.effect.range, facing: facing, board: board,
                                                           projection: projection, age: age, scale: displayScale, reduceMotion: reduceMotion)
                if let storm = request.latest {
                    BattlefieldAuraArt.drawPegasus(storm, scale: displayScale, in: context)
                    continue
                }
                if request.pending != nil { continue }
            }
            if arachna {
                let age = reduceMotion ? 1 : lastFrames.arachnaAuraAge(stack.id, at: now)
                if let web = BattlefieldArachnaAura.image(area: aura.bounds(center: center), board: board, projection: projection,
                                                          age: age, opacity: aura.opacity, scale: displayScale) {
                    context.draw(Image(decorative: web.image, scale: displayScale), in: web.bounds)
                    continue
                }
            }
            if griffin {
                let age = reduceMotion ? 1 : lastFrames.auraAge(aura, at: now, retention: BattlefieldGriffinAura.retention)
                let request = BattlefieldGriffinAura.frame(center: center, footprint: stack.footprint,
                                                          range: aura.effect.range, facing: facing, board: board,
                                                          projection: projection, age: age, opacity: aura.opacity,
                                                          scale: displayScale, reduceMotion: reduceMotion)
                if let storm = request.latest {
                    BattlefieldAuraArt.drawLayer(storm.back.image, bounds: storm.back.bounds, clip: storm.clip,
                                                 eye: storm.eye, scale: displayScale, in: context)
                    let depth = projection.point(x: center.x, y: center.y).y + 0.25
                    foreground.append(Item(depth: depth) { context in
                        BattlefieldAuraArt.drawLayer(storm.front.image, bounds: storm.front.bounds, clip: storm.clip,
                                                     eye: storm.eye, scale: displayScale, in: context)
                    })
                    continue
                }
                if request.pending != nil { continue }
            }
            if wyvern {
                let motion = reduceMotion ? nil : lastFrames.wyvernAura(aura, center: center, at: now)
                if let cloud = BattlefieldWyvernAura.frame(area: aura.bounds(center: center), board: board, facing: facing,
                                                           projection: projection, now: now, motion: motion,
                                                           opacity: aura.opacity, scale: displayScale) {
                    for layer in cloud.floor {
                        BattlefieldAuraArt.drawLayer(layer.image, bounds: layer.bounds, clip: cloud.clip,
                                                     scale: displayScale, in: context)
                    }
                    let depth = projection.point(x: center.x, y: center.y).y + 0.25
                    for (offset, layer) in [(-1.25, cloud.back), (0.0, cloud.front)] {
                        foreground.append(Item(depth: depth + offset) { context in
                            BattlefieldAuraArt.drawLayer(layer.image, bounds: layer.bounds, clip: cloud.clip,
                                                         scale: displayScale, in: context)
                        })
                    }
                    continue
                }
            }
            BattlefieldAuraArt.draw(aura, center: center, facing: facing, board: board, projection: projection,
                                    time: time, scale: displayScale, in: context)
        }
        return foreground
    }

    private func drawGhost(_ preview: BattlefieldGhost, time: TimeInterval, in canvas: GraphicsContext) {
        guard let frame = CreatureAnimation.frame(preview.name, pose: CreaturePose(action: .idle, time: 0),
                                                  inBackground: true) else { return }
        let position = BattlefieldProjection.logicalCenter(preview.footprint.cells(at: preview.anchor))
        let facing: CGFloat = preview.team == .player ? 1 : -1
        let presentation = CreatureAnimation.boardPresentation(preview.name, footprint: preview.footprint,
                                                               position: position, projection: projection, facing: facing)
        var context = canvas
        let split = placementSplit.flatMap { $0.anchor == preview.anchor ? $0 : nil }
        context.opacity *= split == nil ? 0.62 : 0.86
        drawSprite(frame, art: frame.image, presentation: presentation, facing: facing, in: context)
        if let split, let flag = CreatureAnimation.flagLayout(for: preview.name, presentation: presentation,
                                                               projection: projection, facing: facing) {
            let status = BattleFlagStatus(responded: false, immobilized: false, waiting: false, stunned: false)
            BattleStackFlag.draw(amount: split.amount, team: preview.team, phase: 0, active: false, pointerVisible: false,
                                 status: status, cyclops: preview.name == "Cyclops", time: time, clothTime: time,
                                 animated: !reduceMotion, pixelWidth: 1 / displayScale, layout: flag, in: canvas)
        }
    }

    private func draw(_ stack: Stack, at position: CGPoint, in canvas: GraphicsContext, elapsed: TimeInterval,
                      idleTiming: (time: TimeInterval, age: TimeInterval), flagTime: TimeInterval, fallen: Bool,
                      frozen: Bool, shielded: Bool, status: BattleFlagStatus, statusTint: UInt32?,
                      miss: BattleStatusEffects.MissStealth.Frame?, wound: BattleCombatCue?, now: Date, transportOffset: CGSize,
                      shieldFields: ShieldFields?, highlights: inout [TargetHighlight]) -> BattleStackFlagLayout? {
        let aimTint = targetTints[stack.id]
        if !frozen { lastFrames.frozenBodies[stack.id] = nil }
        let savedIce = lastFrames.frozenBodies[stack.id]
        let facing = savedIce?.facing ?? playback.facing(for: stack, elapsed: elapsed, reducedMotion: reduceMotion)
        let presentation = CreatureAnimation.boardPresentation(stack, position: position, projection: projection,
                                                               facing: facing)
        let ground = presentation.ground
        let size = presentation.height
        let idleTime = idleTiming.time
        let resting = CreaturePose(action: .idle, time: idleTime)
        let pose = reduceMotion ? resting : playback.pose(for: stack, elapsed: elapsed, idleTime: idleTime, fallen: fallen)
        let sprite: CreatureAnimation.Frame?
        if let savedIce {
            sprite = savedIce.frame
        } else if let frame = CreatureAnimation.frame(stack.name, pose: pose, inBackground: true) {
            lastFrames.frames[stack.id] = (stack.name, frame)
            sprite = frame
        } else if let last = lastFrames.frames[stack.id], last.creature == stack.name {
            sprite = last.frame
        } else {
            sprite = pose.action == .idle ? nil : CreatureAnimation.frame(stack.name, pose: resting, inBackground: true)
        }
        if !reduceMotion, let hatch = playback.infestHatches.first(where: { $0.stack == stack.id }) {
            drawInfestHatch(hatch, stack: stack, presentation: presentation, facing: facing, at: now, in: canvas)
        }
        var context = canvas
        if !reduceMotion { context.opacity *= playback.spawnOpacity(for: stack, elapsed: elapsed) }
        let displayed = playback.amount(for: stack, elapsed: elapsed, reducedMotion: reduceMotion)
        let amount = if let split = placementSplit, split.source.id == stack.id, split.anchor != nil {
            displayed - split.amount
        } else { displayed }
        let flag = amount > 0 && (!fallen || elapsed < playback.impactTime(for: stack))
            ? playback.stackFlag(for: stack, at: position, board: presentation, projection: projection, facing: facing,
                                 elapsed: elapsed, reduceMotion: reduceMotion, walkingFrame: sprite) : nil

        let hidden = !frozen && stack.isHidden
        let standing = sprite == nil ? savedIce?.source ?? BattleResources.cgImage(BattleResources.creature(stack.name)) : nil
        if let profile = CreatureAnimation.boardShadow(stack.name),
           let source = CreatureAnimation.shadowFrame(stack.name, body: sprite, standing: standing,
                                                      board: presentation, inBackground: true) {
            let layout = profile.layout(board: presentation, canvas: source.canvas, anchor: source.anchor, facing: facing,
                                        footprint: stack.footprint, projection: projection, flies: stack.flies, hidden: hidden)
            let alpha = BattleCreatureShadow.deathOpacity(creature: stack.name, pose: pose, frame: sprite)
            BattleCreatureShadow.draw(layout, source: source.image, trim: source.trim, alpha: alpha, in: context)
        }
        var figure = context
        if hidden { figure.opacity *= 0.4 }
        var body = figure
        body.translateBy(x: transportOffset.width, y: transportOffset.height)
        if !reduceMotion, !frozen, pose.action == .hit, sprite?.action != .hit {
            let recoil = playback.reflectedHitOffset(for: stack, at: elapsed, position: position, projection: projection)
            body.translateBy(x: recoil.width, y: recoil.height)
        }
        let stun: BattleSpellRenderer.StunFeedback? = if !frozen, status.stunned, pose.action != .death, !reduceMotion,
                                                           context.opacity > 0, let flag {
            spellRenderer.stunFeedback(for: stack, flag: flag, cell: projection.screenCellWidth,
                                       perspective: presentation.perspective, at: flagTime)
        } else { nil }
        if let stun { body.translateBy(x: stun.bodyX, y: 0) }
        let highlight: TargetHighlight?
        let shaded = savedIce == nil ? sprite.map {
            CreatureAnimation.battlefieldArt($0, creature: stack.name, pose: pose, idle: idleTiming,
                                             battlefieldTime: flagTime, reduceMotion: reduceMotion,
                                             battleMageStanding: BattleResources.cgImage("battle_mage"))
        } : nil
        let source = savedIce?.source ?? shaded?.image ?? standing
        let artTrim = savedIce.map(\.trim) ?? shaded?.trim ?? sprite?.trim
        let ice: FrozenBody?
        if frozen, let source {
            ice = savedIce ?? FrozenBody(frame: sprite, facing: facing, source: source, trim: artTrim)
            lastFrames.frozenBodies[stack.id] = ice
        } else {
            ice = nil
        }
        let art = ice?.ice ?? source
        let water: (pose: BattleWaterShield.Pose, film: BattleWaterShield.Film)?
        if shielded, stack.name == "Mermaid", let art {
            let pose = shieldPose(position: position, board: presentation, facing: facing, frame: sprite, art: art,
                                  opacity: body.opacity, shift: CGSize(width: transportOffset.width + (stun?.bodyX ?? 0),
                                                                      height: transportOffset.height))
            lastFrames.shieldPoses[stack.id] = pose
            if let film = waterFilm(pose, time: flagTime) {
                water = (pose, film)
                film.draw(front: false, in: canvas)
            } else {
                water = nil
            }
        } else {
            water = nil
        }
        let wash = frozen ? nil : statusTint
        let paralyzed = !frozen && playback.showsParalysisWash(stack, elapsed: elapsed, reducedMotion: reduceMotion, fallen: fallen)
        let stealth = !frozen && pose.action != .death && displayed > 0 ? miss : nil
        if let sprite {
            highlight = drawSprite(sprite, art: art ?? sprite.image, trim: art == nil ? sprite.trim : artTrim,
                                   presentation: presentation, facing: facing, tint: aimTint, statusTint: wash,
                                   paralyzed: paralyzed, miss: stealth, in: body)
            if !frozen, let key = sprite.key, BattleBodyShaders.shades(stack.name),
               let progress = CreatureAnimation.frameProgress(stack.name, pose: pose, index: sprite.index),
               let light = BattleBodyShaders.light(creature: stack.name, key: key, frame: sprite.index,
                                                   progress: progress) {
                drawLight(light, over: sprite, presentation: presentation, facing: facing, in: body)
            }
            if stack.name == "Black Dragon", !frozen {
                BattleDragonFireBreath.frame(pose: pose, body: sprite, board: presentation, facing: facing,
                                             cell: projection.spriteCellSize)?.draw(in: body)
            }
            if stack.name == "Tsar Cannon", !frozen, !reduceMotion {
                drawCannonGases(for: stack, at: position, facing: facing, elapsed: elapsed, in: body)
            }
        } else if let portrait = art {
            let width = size * CGFloat(portrait.width) / CGFloat(portrait.height) * presentation.widthScale
            highlight = drawImage(portrait, at: ground, width: width, height: size, anchorX: 0.5, foot: 0.93,
                                  facing: facing, tint: aimTint, statusTint: wash, paralyzed: paralyzed, miss: stealth, in: body)
        } else {
            highlight = nil
            context.draw(Text(String(stack.name.prefix(1))).font(BattleResources.display(size * 0.34))
                .foregroundStyle(BattlePalette.team(stack.team)), at: ground)
        }
        if let highlight { highlights.append(highlight) }
        if let water {
            water.film.draw(front: true, in: canvas)
            shieldFields?.values.append(BattleWaterShield.optics(water.pose, film: water.film, time: flagTime))
        }
        if let wound {
            let rect = presentation.deepWoundsBounds(frame: sprite, facing: facing, cellWidth: projection.screenCellWidth)
            drawDeepWounds(wound, in: rect, at: now, context: body)
        }
        if aimTint == nil, let flag {
            let center = flag.center
            // EmberCovenantRings turns, pulses, appears and breaks on the browser's quarter-speed effect clock.
            let rate = BrowserEffectClock.effectSecondsPerSecond
            let breakAge = playback.covenantBreaks[stack.id].map { now.timeIntervalSince($0) * rate }
            let wearsCovenant = stack.hasEmberCovenant || (breakAge ?? 1) < BattleCovenantTiming.breakSeconds && !reduceMotion
            if wearsCovenant {
                let began = lastFrames.covenantStarts[stack.id] ?? now
                lastFrames.covenantStarts[stack.id] = began
                let absorbAge = playback.covenantAbsorbs[stack.id].map { now.timeIntervalSince($0) * rate }
                BattleCovenantHalo.draw(at: center, cell: projection.spriteCellSize, id: stack.id, time: flagTime * rate,
                                        age: reduceMotion ? 1 : now.timeIntervalSince(began) * rate, breakAge: breakAge,
                                        absorbAge: absorbAge, in: context)
            } else {
                lastFrames.covenantStarts[stack.id] = nil
            }
            let active = stack.id == (animating ? playback.previousActive : battle.active)
            let cyclops = stack.name == "Cyclops"
            lastFrames.flagClocks[stack.id, default: .init()].sample(at: flagTime, layout: flag, amount: amount,
                                                                   active: active, cyclops: cyclops)
            let clothTime = lastFrames.flagClocks[stack.id]?.time ?? flagTime
            BattleStackFlag.draw(amount: amount, team: stack.team, phase: BattleStackFlagLayout.phase(for: String(stack.id)),
                                 active: active, pointerVisible: active && !animating, status: status, cyclops: cyclops,
                                 time: flagTime, clothTime: clothTime, animated: !reduceMotion,
                                 pixelWidth: 1 / displayScale, layout: flag, in: context)
            if let stun { spellRenderer.draw(stun.stars, in: context) }
        }
        return aimTint == nil && context.opacity > 0 ? flag : nil
    }

    /// InfestHatchPops registers its cels once on the creature's idle canvas: centred on it, mirrored with it, the
    /// reference square spanning it. They stand in the body's own depth slot, so creatures in front still cover them.
    private func drawInfestHatch(_ hatch: BattleInfestHatch, stack: Stack, presentation: CreatureBoardPresentation,
                                 facing: CGFloat, at now: Date, in canvas: GraphicsContext) {
        let age = now.timeIntervalSince(hatch.started)
        guard let style = BattleStatusEffects.bundled?.infestHatch, let index = style.frame(at: age) else { return }
        let art = style.art(for: hatch.creature)
        guard let cel = BattlefieldAtlas.frame(art.resource, columns: art.cols, rows: art.rows,
                                               index: min(index, art.frameCount - 1),
                                               maxDimension: BattleStatusEffects.InfestHatch.pixelLimit,
                                               inBackground: true, combat: true),
              let idle = CreatureAnimation.frame(stack.name, pose: CreaturePose(action: .idle, time: 0), inBackground: true)
        else { return }
        let canvasSize = presentation.canvasSize(for: idle)
        let center = CGPoint(x: presentation.ground.x + (0.5 - idle.anchorX) * canvasSize.width * facing,
                             y: presentation.ground.y + (0.5 - idle.foot) * canvasSize.height)
        let size = CGSize(width: canvasSize.width * style.scale(art), height: canvasSize.height * style.scale(art))
        var layer = canvas
        layer.opacity *= style.opacity(at: age)
        layer.translateBy(x: center.x, y: center.y)
        layer.scaleBy(x: facing, y: 1)
        layer.draw(Image(decorative: cel, scale: 1),
                   in: CGRect(x: -size.width / 2, y: -size.height / 2, width: size.width, height: size.height))
    }

    /// The browser lays each burst just above the cannon's body: the shot's smoke over it, the hit's sparks added.
    private func drawCannonGases(for stack: Stack, at position: CGPoint, facing: CGFloat, elapsed: TimeInterval,
                                 in context: GraphicsContext) {
        for gas in playback.cannonGases where gas.stack == stack.id && gas.start <= elapsed && elapsed < gas.end {
            guard let pin = CreatureAnimation.engineGasTransform(for: stack, action: gas.action, direction: gas.direction,
                                                                 at: position, facing: facing, projection: projection)
            else { continue }
            var layer = context
            if pin.gas.kind > 0.5 { layer.blendMode = .plusLighter }
            BattleEffectMeshes.draw(program: BattleCannonGas.program, tint: 0xFFFFFF,
                                    uniforms: ArraySlice(gas.uniforms(at: elapsed, kind: pin.gas.kind)), stride: 4,
                                    vertices: ArraySlice(BattleCannonGas.quad), transform: pin.transform, in: layer)
        }
    }

    private func shieldPose(position: CGPoint, board: CreatureBoardPresentation, facing: CGFloat,
                            frame: CreatureAnimation.Frame?, art: CGImage, opacity: CGFloat,
                            shift: CGSize = .zero) -> BattleWaterShield.Pose {
        let size = frame.map { board.canvasSize(for: $0) } ?? board.canvasSize(
            aspect: CGFloat(art.width) / CGFloat(art.height), heightScale: 1, widthRatio: 1)
        let ground = projection.point(x: position.x, y: position.y)
        let origin = CGPoint(x: board.ground.x + shift.width, y: board.ground.y + shift.height)
        var pose = BattleWaterShield.Pose(origin: origin, size: size, anchor: CGPoint(x: frame?.anchorX ?? 0.5, y: frame?.foot ?? 0.93),
                                          facing: facing, floor: ground, cellWidth: projection.screenCellWidth, opacity: opacity)
        let crop = frame?.trim ?? CGRect(x: 0, y: 0, width: 1, height: 1)
        pose.body = .init(image: art, bounds: pose.frame(for: crop), mirrored: facing < 0)
        return pose
    }

    private func fallbackShieldPose(_ burst: BattleWaterShieldBreak) -> BattleWaterShield.Pose? {
        let stack = burst.stack
        let frame = lastFrames.frames[stack.id]?.frame
            ?? CreatureAnimation.frame(stack.name, pose: CreaturePose(action: .idle, time: 0), inBackground: true)
        guard let art = frame?.image ?? BattleResources.cgImage(BattleResources.creature(stack.name)) else { return nil }
        let board = CreatureAnimation.boardPresentation(stack, position: burst.position, projection: projection, facing: burst.facing)
        return shieldPose(position: burst.position, board: board, facing: burst.facing, frame: frame, art: art,
                          opacity: stack.statuses.contains { $0.kind == .buff && $0.name == "Hidden" } ? 0.4 : 1)
    }

    private func waterFilm(_ pose: BattleWaterShield.Pose, time: TimeInterval, age: TimeInterval = -1) -> BattleWaterShield.Film? {
        BattleWaterShield.film(pose, time: time, age: age, scale: min(2, max(1, displayScale)),
                               viewport: CGRect(origin: .zero, size: viewport))
    }

    private func drawDeepWounds(_ cue: BattleCombatCue, in rect: CGRect, at now: Date, context: GraphicsContext) {
        let progress = now.timeIntervalSince(cue.started) / cue.duration
        guard let clip = cue.statusClip,
              let pose = clip.sample(at: progress, appearanceSpeed: BattleStatusEffects.bundled?.appearanceSpeed ?? 1.25,
                                     reducedMotion: reduceMotion),
              let art = BattlefieldAtlas.frame(clip.resource, columns: clip.cols, rows: clip.rows, index: pose.frame,
                                               maxDimension: clip.pixelLimit, combat: true) else { return }
        var layer = context
        layer.opacity *= pose.opacity
        layer.draw(Image(decorative: art, scale: 1).interpolation(.high), in: rect)
    }

    private func cyclopsDeath(_ death: BattlePlayback.CyclopsDeath, at now: Date) -> ((GraphicsContext) -> Void)? {
        guard now >= death.started, now < death.endsAt, BattleCyclopsDeath.isAvailable else { return nil }
        let key = BattleResources.creature(death.stack.name)
        guard let art = BattleResources.cgImage(key), projection.screenCellWidth > 0 else { return nil }
        let board = CreatureAnimation.boardPresentation(death.stack, position: death.position, projection: projection, facing: death.facing)
        let from = projection.point(x: death.origin.x, y: death.origin.y)
        let to = projection.point(x: death.position.x, y: death.position.y)
        let canvas = board.canvasSize(aspect: CGFloat(art.width) / CGFloat(art.height), heightScale: 1, widthRatio: 1)
        let pose = BattleCyclopsDeath.Pose(
            ground: board.ground, size: canvas, facing: death.facing, foot: CreatureAnimation.canonicalDeathFoot(for: death.stack.name),
            stretch: projection.screenCellHeight / projection.screenCellWidth, cell: projection.screenCellWidth,
            direction: CGPoint(x: to.x - from.x, y: to.y - from.y), seed: death.stack.id * 257 + 1
        )
        return { context in
            BattleCyclopsDeath.draw(art, key: key, pose: pose, elapsed: now.timeIntervalSince(death.started),
                                   scale: displayScale, viewport: CGRect(origin: .zero, size: viewport), in: context)
        }
    }

    private func zenaPose(_ death: BattleZenaDeath, art: CGImage) -> BattleZenaDeath.Pose {
        let board = CreatureAnimation.boardPresentation(death.stack, position: death.position, projection: projection, facing: death.facing)
        let size = board.canvasSize(aspect: CGFloat(art.width) / CGFloat(art.height), heightScale: 1, widthRatio: 1)
        return .init(ground: board.ground, size: size, facing: death.facing,
                     foot: CreatureAnimation.canonicalDeathFoot(for: death.stack.name),
                     stretch: projection.screenCellHeight / max(1, projection.screenCellWidth))
    }

    private func zenaCut(_ id: Int?, at contact: TimeInterval) -> CGPoint? {
        guard let id else { return nil }
        let impact = playback.started.addingTimeInterval(contact)
        guard let death = playback.zenaDeaths.first(where: { $0.stack.id == id && $0.impact == impact }),
              let cut = BattleZenaDeath.rules?.cuts[death.stack.name],
              let art = BattleResources.cgImage(BattleResources.creature(death.stack.name)) else { return nil }
        return zenaPose(death, art: art).cutPoint(cut)
    }

    private func zenaDeath(_ death: BattleZenaDeath, at now: Date) -> ((GraphicsContext) -> Void)? {
        guard now >= death.started, now < death.endsAt,
              let art = BattleResources.cgImage(BattleResources.creature(death.stack.name)) else { return nil }
        let pose = zenaPose(death, art: art)
        guard let frame = spellRenderer.zenaBrutality(death, pose: pose, elapsed: now.timeIntervalSince(death.started),
                                                      cell: projection.screenCellWidth) else { return nil }
        return { context in
            var layer = pose.layer(in: context)
            layer.opacity *= frame.alpha
            spellRenderer.draw(frame.ground, in: layer)
            if frame.bodyAlpha > 0 {
                var body = frame.body.layer(in: layer)
                body.opacity *= frame.bodyAlpha
                pose.draw(art, outline: frame.outline, headOnly: false, in: body)
            }
            spellRenderer.draw(frame.ink, in: layer)
            var head = frame.head.layer(in: layer)
            head.scaleBy(x: frame.headScale, y: frame.headScale)
            head.translateBy(x: -frame.headStart.x, y: -frame.headStart.y)
            pose.draw(art, outline: frame.outline, headOnly: true, in: head)
            spellRenderer.draw(frame.slash, in: layer)
        }
    }

    private func iceDeath(_ death: BattlePlayback.IceDeath, at now: Date) -> ((GraphicsContext) -> Void)? {
        let age = now.timeIntervalSince(death.started)
        guard age >= 0 else { return nil }
        let stack = death.stack
        if now >= death.endsAt {
            lastFrames.frozenBodies[stack.id] = nil
            return nil
        }
        var ice = lastFrames.frozenBodies[stack.id]
        if ice == nil {
            // A lethal update can be the first frame after a reconnect.
            let idle = CreaturePose(action: .idle, time: 0)
            let frame = lastFrames.frames[stack.id]?.frame ?? CreatureAnimation.frame(stack.name, pose: idle, inBackground: true)
            if let source = frame?.image ?? BattleResources.cgImage(BattleResources.creature(stack.name)) {
                ice = FrozenBody(frame: frame, facing: death.facing, source: source, trim: frame?.trim)
                lastFrames.frozenBodies[stack.id] = ice
            }
        }
        let facing = ice?.facing ?? death.facing
        let board = CreatureAnimation.boardPresentation(stack, position: death.position, projection: projection, facing: facing)
        let frame = ice?.frame
        let size = frame.map { board.canvasSize(for: $0) } ?? board.canvasSize(
            aspect: ice.map { CGFloat($0.source.width) / CGFloat($0.source.height) } ?? 1, heightScale: 1, widthRatio: 1)
        let anchorX = frame?.anchorX ?? 0.5
        let foot = frame?.foot ?? 0.93
        if age < BattleIceMaterial.fractureDuration, let ice {
            return { context in
                drawImage(ice.fractured, at: board.ground, width: size.width, height: size.height,
                          anchorX: anchorX, foot: foot, facing: facing, trim: ice.trim, in: context)
            }
        }
        let center = CGPoint(x: board.ground.x + (0.5 - anchorX) * size.width * facing,
                             y: board.ground.y + (0.5 - foot) * size.height)
        guard let shards = spellRenderer.iceShatter(id: stack.id, age: age, size: size) else { return nil }
        return { context in
            var layer = context
            layer.translateBy(x: center.x, y: center.y)
            spellRenderer.draw(shards, in: layer)
        }
    }

    /// Additive rings a browser overlay adds over the body (TrollLabCastVisuals' fist glow), placed on its cel's
    /// canvas as the body is.
    private func drawLight(_ light: BattleBodyShaders.Light, over body: CreatureAnimation.Frame,
                           presentation: CreatureBoardPresentation, facing: CGFloat, in context: GraphicsContext) {
        let size = presentation.canvasSize(for: body)
        let center = CGPoint(x: presentation.ground.x + (light.center.x - body.anchorX) * size.width * facing,
                             y: presentation.ground.y + (light.center.y - body.foot) * size.height)
        var layer = context
        layer.blendMode = .plusLighter
        for ring in light.rings {
            let width = ring.radius * size.width, height = ring.radius * size.height
            layer.fill(Path(ellipseIn: CGRect(x: center.x - width, y: center.y - height, width: 2 * width, height: 2 * height)),
                       with: .color(Color(.sRGB, red: ring.red, green: ring.green, blue: ring.blue, opacity: ring.alpha)))
        }
    }

    @discardableResult
    private func drawSprite(_ sprite: CreatureAnimation.Frame, art: CGImage, trim: CGRect?? = nil,
                            presentation: CreatureBoardPresentation,
                            facing: CGFloat, tint: UInt32? = nil, statusTint: UInt32? = nil,
                            paralyzed: Bool = false, miss: BattleStatusEffects.MissStealth.Frame? = nil,
                            in context: GraphicsContext) -> TargetHighlight? {
        let size = presentation.canvasSize(for: sprite)
        return drawImage(art, at: presentation.ground, width: size.width, height: size.height, anchorX: sprite.anchorX,
                         foot: sprite.foot, facing: facing, trim: trim ?? sprite.trim, tint: tint, statusTint: statusTint,
                         paralyzed: paralyzed, miss: miss, in: context)
    }

    private func drawActionEffects(elapsed: TimeInterval, in context: GraphicsContext) {
        for action in playback.actions {
            if let gift = action.regenerationGift {
                let icon = BattleResources.cgImage(BattleResources.spellIconName("Wild Regeneration"))
                gift.draw(at: elapsed, projection: projection, icon: icon, in: context)
            }
            if let chakram = action.chakram {
                drawChakram(chakram, action: action, elapsed: elapsed, in: context)
                continue
            }
            if let from = action.attackPosition, let target = action.target, let through = action.skewerContact {
                drawSkewerLight(from: from, target: target, through: through, age: elapsed - action.impact, in: context)
            }
            if let splash = action.moment.splash, let impact = action.projectile?.impact,
               let image = impact.image(at: elapsed - action.impact, inBackground: true) {
                let ground = projection.center([splash.center])
                let rowWidth = projection.tile(splash.center).bounds.width
                let width = rowWidth * (splash.single ? 1 : impact.footprint) / impact.paintedFraction
                let rect = CGRect(x: ground.x - width / 2, y: ground.y - width / 2, width: width, height: width)
                context.draw(Image(decorative: image, scale: 1).interpolation(.high), in: rect)
            }
            guard let flight = action.shotFlight, elapsed >= flight.lowerBound,
                  let from = action.attackPosition, let to = action.target else { continue }
            let impact = action.projectile?.impact
            let bursts = action.piercingImpactContacts.compactMap { contact -> (progress: CGFloat, image: CGImage)? in
                let age = elapsed - action.rayContactTime(contact)
                guard let image = impact?.image(at: age, inBackground: true) else { return nil }
                return (CGFloat(contact.progress), image)
            }
            guard flight.contains(elapsed) || !bursts.isEmpty else { continue }
            let release = flight.lowerBound
            let flightTime = elapsed - release
            let phase = CGFloat(flightTime / (flight.upperBound - release))
            let cellSize = projection.spriteCellSize
            let floorOrigin = projection.point(x: from.x, y: from.y)
            let floorTarget = projection.point(x: to.x, y: to.y)
            let stonePath = action.stone?.path(in: projection, direction: action.direction)
            let spearPath = action.spear?.path(in: projection, direction: action.direction)
            let axePath = action.axe?.path(in: projection, direction: action.direction)
            let shooter: Stack? = if stonePath == nil, spearPath == nil, axePath == nil, action.pose == .attack {
                battle.stacks.first { $0.id == action.moment.actor } ?? playback.fallen.first { $0.id == action.moment.actor }
            } else {
                nil
            }
            let launch = axePath?.launch ?? BattleProjectile.launch(for: shooter, at: from, toward: to, direction: action.direction,
                facing: shooter.map { playback.facing(for: $0, elapsed: release, reducedMotion: false) } ?? 1, in: projection)
            let origin = stonePath?.from ?? spearPath?.from ?? launch.point
            let destination = stonePath?.to ?? spearPath?.to ?? axePath?.target ?? zenaCut(action.moment.target, at: action.impact) ??
                CGPoint(x: floorTarget.x, y: floorTarget.y - (action.moment.splash == nil ? cellSize * 0.48 : 0))
            let dx = destination.x - origin.x
            let dy = destination.y - origin.y
            if let impact {
                let width = cellSize * impact.footprint / impact.paintedFraction
                for burst in bursts {
                    let center = CGPoint(x: origin.x + dx * burst.progress, y: origin.y + dy * burst.progress)
                    let rect = CGRect(x: center.x - width / 2, y: center.y - width / 2, width: width, height: width)
                    context.draw(Image(decorative: burst.image, scale: 1).interpolation(.high), in: rect)
                }
            }
            guard flight.contains(elapsed) else { continue }
            let arcHeight = cellSize * (action.projectile?.arcCells ?? 0)
            let point = stonePath?.position(at: phase, arcHeight: arcHeight) ??
                CGPoint(x: origin.x + dx * phase, y: origin.y + dy * phase - arcHeight * 4 * phase * (1 - phase))
            let headingY = spearPath != nil || launch.authored ? dy : floorTarget.y - floorOrigin.y
            if let projectile = action.projectile, let image = projectile.image(at: flightTime, inBackground: true) {
                let padding = projectile.atlasCanvasScale ?? 1
                let width = (stonePath?.paintedSize.width ?? launch.length ?? cellSize * projectile.widthCells) * padding
                let height = stonePath.map { $0.paintedSize.height * padding } ?? width * CGFloat(image.height) / CGFloat(image.width)
                let heading = projectile.directional == true ? Double(atan2(headingY, dx)) : 0
                let turn = action.stone == nil && dx < 0 ? -1.0 : 1.0
                let spin = (projectile.spin ?? 0) * flightTime * turn
                let length = hypot(dx, dy)
                let tipTravel = length > 0 ? min(length, cellSize * (projectile.tipOffsetCells ?? 0)) * phase / length : 0
                var sprite = context
                sprite.translateBy(x: point.x - dx * tipTravel, y: point.y - dy * tipTravel)
                sprite.rotate(by: .radians(heading + spin))
                let rect = CGRect(x: -width * (projectile.anchor?.x ?? 0.5), y: -height * (projectile.anchor?.y ?? 0.5),
                                  width: width, height: height)
                sprite.draw(Image(decorative: image, scale: 1).interpolation(.high), in: rect)
            } else {
                let length = max(1, hypot(dx, headingY))
                let shaft = min(cellSize * 0.37, phase * length)
                let trail = Path { path in
                    path.move(to: CGPoint(x: point.x - shaft * dx / length, y: point.y - shaft * headingY / length))
                    path.addLine(to: point)
                }
                context.stroke(trail, with: .color(.black.opacity(0.70)), lineWidth: 3)
                context.stroke(trail, with: .color(BattlePalette.parchment), lineWidth: 1.4)
            }
        }
    }

    private func drawChakram(_ chakram: BattleChakram, action: BattlePlayback.Action, elapsed: TimeInterval,
                             in context: GraphicsContext) {
        let cellSize = projection.spriteCellSize
        let projectile = action.projectile
        func ground(_ point: BattleChakram.Point) -> CGPoint {
            projection.point(x: point.logical.x, y: point.logical.y)
        }
        func field(_ point: BattleChakram.Point, at time: TimeInterval) -> CGPoint {
            if !point.neck, let cut = zenaCut(point.victim, at: time) { return cut }
            return point.position(in: projection)
        }
        for hit in chakram.impacts where hit.ricochets {
            let age = elapsed - hit.time
            guard let burst = projectile?.impact, let frame = burst.image(at: age, inBackground: true) else { continue }
            let phase = age / burst.duration
            let width = cellSize * (projectile?.widthCells ?? 0.68) * (3.2 + 1.2 * phase)
            let origin = field(hit.point, at: hit.time)
            var sparks = context
            sparks.translateBy(x: origin.x, y: origin.y)
            sparks.rotate(by: .radians(6.25 * age))
            sparks.blendMode = .plusLighter
            sparks.opacity *= pow(1 - phase, 0.55)
            sparks.draw(Image(decorative: frame, scale: 1), in: CGRect(x: -width / 2, y: -width / 2, width: width, height: width))
        }
        guard let legIndex = chakram.legIndex(at: elapsed) else { return }
        let leg = chakram.legs[legIndex]
        let diameter = leg.from.hand ? chakram.releaseDiameter : nil
        let width = cellSize * (diameter ?? projectile?.widthCells ?? 0.68)
        var from = field(leg.from, at: leg.start)
        var to = field(leg.to, at: leg.end)
        if let bridge = chakram.bridges.first(where: { $0.contains(legIndex) }) {
            let first = chakram.legs[bridge.lowerBound]
            let last = chakram.legs[bridge.upperBound - 1]
            let cutFrom = zenaCut(first.from.victim, at: first.start)
            let cutTo = zenaCut(last.to.victim, at: last.end)
            if !first.from.neck && !last.to.neck && (cutFrom != nil || cutTo != nil) {
                let route = [ground(first.from)] + chakram.legs[bridge].map { ground($0.to) }
                let points = BattleChakram.alignBridge(route, from: cutFrom ?? field(first.from, at: first.start),
                    to: cutTo ?? field(last.to, at: last.end))
                let offset = legIndex - bridge.lowerBound
                from = points[offset]
                to = points[offset + 1]
            }
        }
        let t = (elapsed - leg.start) / (leg.end - leg.start)
        let center = CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t)
        let age = elapsed - leg.flightStart
        var disc = context
        disc.translateBy(x: center.x, y: center.y)
        disc.rotate(by: .radians(-(projectile?.spin ?? 22.5) * age))
        if let image = projectile?.image(at: age, inBackground: true) {
            let size = width * (projectile?.atlasCanvasScale ?? 1)
            let bounds = CGRect(x: -size / 2, y: -size / 2, width: size, height: size)
            disc.draw(Image(decorative: image, scale: 1).interpolation(.high), in: bounds)
        } else {
            let bounds = CGRect(x: -width / 2, y: -width / 2, width: width, height: width)
            disc.stroke(Path(ellipseIn: bounds), with: .color(BattlePalette.gold), lineWidth: max(1, width * 0.08))
        }
    }

    private func drawActionGuides(elapsed: TimeInterval, in context: GraphicsContext) {
        let holes = Set(battle.holes)
        for action in playback.actions {
            if (action.start..<action.moveEnd).contains(elapsed), let anchor = action.route.last,
               let stack = battle.stacks.first(where: { $0.id == action.moment.actor }),
               stack.footprint != .single {
                BattlefieldGuides.landing(stack.footprint.cells(at: anchor), projection: projection, in: context)
            }
            if let splash = action.moment.splash {
                let time = elapsed - action.impact
                let hold = action.projectile?.impact?.duration ?? 0.20
                if (0..<hold).contains(time) {
                    BattlefieldGuides.splash(splash.cells(size: battle.size, excluding: holes), center: splash.center,
                                             opacity: 1 - time / hold, projection: projection, in: context)
                }
            }
        }
    }

    private func drawSkewerLight(from: CGPoint, target: CGPoint, through: CGPoint, age: TimeInterval,
                                 in canvas: GraphicsContext) {
        let travel = 0.19
        let fade = 0.15
        guard age >= 0, age < travel + fade else { return }
        let cell = projection.spriteCellSize
        let waypoints = [from, target, through].map { logical in
            let ground = projection.point(x: logical.x, y: logical.y)
            return CGPoint(x: ground.x, y: ground.y - cell * 0.48)
        }
        let first = hypot(waypoints[1].x - waypoints[0].x, waypoints[1].y - waypoints[0].y)
        let second = hypot(waypoints[2].x - waypoints[1].x, waypoints[2].y - waypoints[1].y)
        guard first > 0, second > 0 else { return }
        let progress = min(1, age / travel)
        let lead = (1 - pow(1 - progress, 3)) * (first + second)
        let opacity = min(1, (travel + fade - age) / fade)
        var context = canvas
        context.blendMode = .plusLighter
        for index in (0...7).reversed() {
            let distance = lead - cell * 0.32 * CGFloat(index)
            guard distance >= 0 else { continue }
            let start = distance < first ? waypoints[0] : waypoints[1]
            let end = distance < first ? waypoints[1] : waypoints[2]
            let ratio = distance < first ? distance / first : (distance - first) / second
            let point = CGPoint(x: start.x + (end.x - start.x) * ratio, y: start.y + (end.y - start.y) * ratio)
            let strength = 1 - Double(index) / 8
            let alpha = opacity * (index == 0 ? 1 : 0.55 * strength)
            let radius = cell * 0.475 * (index == 0 ? 1 : 0.45 + 0.5 * strength)
            let disc = CGRect(x: point.x - radius, y: point.y - radius, width: 2 * radius, height: 2 * radius)
            let gradient = Gradient(stops: [
                .init(color: .white.opacity(alpha), location: 0),
                .init(color: Color(red: 0.87, green: 0.96, blue: 1).opacity(alpha * 0.85), location: 0.35),
                .init(color: .cyan.opacity(alpha * 0.32), location: 0.7),
                .init(color: .clear, location: 1),
            ])
            context.fill(Path(ellipseIn: disc), with: .radialGradient(gradient, center: point, startRadius: 0, endRadius: radius))
        }
    }

    @discardableResult
    private func drawImage(_ image: CGImage, at ground: CGPoint, width: CGFloat, height: CGFloat, anchorX: CGFloat,
                           foot: CGFloat, facing: CGFloat, trim: CGRect? = nil, tint: UInt32? = nil,
                           statusTint: UInt32? = nil, paralyzed: Bool = false,
                           miss: BattleStatusEffects.MissStealth.Frame? = nil, in canvas: GraphicsContext) -> TargetHighlight? {
        var context = canvas
        context.translateBy(x: ground.x, y: ground.y)
        context.scaleBy(x: facing, y: 1)
        let crop = trim ?? CGRect(x: 0, y: 0, width: 1, height: 1)
        let rect = CGRect(x: width * (crop.minX - anchorX), y: height * (crop.minY - foot),
                          width: width * crop.width, height: height * crop.height)
        let transform = context.transform
        let art = Image(decorative: image, scale: 1).interpolation(.high)
        var body = context
        if let miss { body.opacity *= miss.opacity }
        if let statusTint { body.addFilter(.colorMultiply(BattlePalette.color(statusTint))) }
        if paralyzed { body.addFilter(.colorMatrix(BattleStatusEffects.paralysisWashMatrix)) }
        body.draw(art, in: rect)
        if let miss { drawMissStealth(miss, art: art, rect: rect, in: context) }
        guard let tint else { return nil }
        return { canvas in
            var overlay = canvas
            overlay.transform = transform
            overlay.opacity *= 0.72
            overlay.addFilter(.colorMultiply(BattlePalette.color(tint)))
            overlay.draw(art, in: rect)
        }
    }

    private func drawMissStealth(_ frame: BattleStatusEffects.MissStealth.Frame, art: Image, rect: CGRect,
                                 in context: GraphicsContext) {
        let style = BattleStatusEffects.missStealthStyle
        guard frame.strength > 0, let echo = style.echo, let scan = style.scan, let bands = style.bands else { return }
        var trail = context
        trail.blendMode = .plusLighter
        trail.opacity *= echo.opacity * frame.strength
        trail.addFilter(.colorMultiply(BattlePalette.color(echo.color)))
        trail.draw(art, in: rect.offsetBy(dx: rect.width * echo.shift * frame.echoTravel, dy: 0))

        let shifted = rect.offsetBy(dx: rect.width * scan.shift * frame.strength, dy: 0)
        let mask = Path { path in
            for band in bands {
                path.addRect(CGRect(x: shifted.minX + rect.width * band.x,
                                    y: shifted.minY + rect.height * (frame.scanLine + band.y),
                                    width: rect.width * band.width, height: rect.height * band.height))
            }
        }
        var scanner = context
        scanner.blendMode = .plusLighter
        scanner.opacity *= scan.opacity * frame.strength
        scanner.clip(to: mask)
        scanner.addFilter(.colorMultiply(BattlePalette.color(scan.color)))
        scanner.draw(art, in: shifted)
    }

}
