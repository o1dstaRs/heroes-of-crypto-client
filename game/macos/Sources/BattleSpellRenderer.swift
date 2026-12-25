import JavaScriptCore
import OSLog
import SwiftUI

/// Runs the same spell effects as the browser, with Canvas drawing their recorded display list.
@MainActor
final class BattleSpellRenderer {
    struct Layer {
        let depth: CGFloat
        let commands: [Float]
        /// Stands among the creatures and sorts with them.
        var upright = false
    }

    struct Frame {
        let layers: [Layer]
        let lights: [Float]
        let heat: [BattlefieldOptics.Field]
        let mirrors: [Mirror]
    }

    struct Mirror {
        let from: CGPoint
        let to: CGPoint
        let age: TimeInterval
    }

    struct StunFeedback {
        let bodyX: CGFloat
        let stars: Layer
    }

    struct FlagMotionFrame {
        let art: Layer
        let captionOpacity: Double
    }

    struct ZenaFrame {
        struct Figure {
            let position: CGPoint
            let rotation: Double

            init?(_ value: JSValue?) {
                guard let value, let x = value.forProperty("x")?.toDouble(), let y = value.forProperty("y")?.toDouble(),
                      let rotation = value.forProperty("rotation")?.toDouble() else { return nil }
                position = CGPoint(x: x, y: y)
                self.rotation = rotation
            }

            func layer(in context: GraphicsContext) -> GraphicsContext {
                var result = context
                result.translateBy(x: position.x, y: position.y)
                result.rotate(by: .radians(rotation))
                return result
            }
        }

        let outline: Path
        let headStart: CGPoint
        let alpha: Double
        let body: Figure
        let bodyAlpha: Double
        let head: Figure
        let headScale: CGFloat
        let ground: Layer
        let ink: Layer
        let slash: Layer
    }

    private struct Scheduled {
        enum Effect {
            case cast(BattleDamageCast)
            case crossing(BattleFireTraversal)
            case sword(BattleSwordImpact)
            case fireShield(BattleFireShieldImpact)
            case fireBreath(BattleFireBreathBurn)
            case fuse(BattleFuseBlast)
            case lightning(BattleChainLightning)
            case wound(BattleChakram.Wound)
            case piercingSpear(BattleProjectile.SpearImpact)
            case stone(BattleProjectile.StoneFracture)
            case whirlpool(BattleWhirlpoolCast)
            case resurrection(BattleResurrection)
        }

        let effect: Effect
        let playbackStart: Date
        var sent = false

        var starts: Date {
            switch effect {
            case let .cast(cast): playbackStart.addingTimeInterval(cast.start)
            case let .crossing(move): playbackStart.addingTimeInterval(move.start)
            case let .sword(impact): playbackStart.addingTimeInterval(impact.start)
            case let .fireShield(impact): playbackStart.addingTimeInterval(impact.start)
            case let .fireBreath(burn): playbackStart.addingTimeInterval(burn.start)
            case let .fuse(blast): playbackStart.addingTimeInterval(blast.start)
            case let .lightning(chain): playbackStart.addingTimeInterval(chain.start)
            case let .wound(hit): playbackStart.addingTimeInterval(hit.start)
            case let .piercingSpear(hit): playbackStart.addingTimeInterval(hit.start)
            case let .stone(fracture): playbackStart.addingTimeInterval(fracture.start)
            case let .whirlpool(pool): playbackStart.addingTimeInterval(pool.start)
            case let .resurrection(rise): playbackStart.addingTimeInterval(rise.start)
            }
        }

        var ends: Date {
            switch effect {
            case let .cast(cast): playbackStart.addingTimeInterval(cast.ends)
            case let .crossing(move): playbackStart.addingTimeInterval(move.ends)
            case let .sword(impact): playbackStart.addingTimeInterval(impact.ends)
            case let .fireShield(impact): playbackStart.addingTimeInterval(impact.ends)
            case let .fireBreath(burn): playbackStart.addingTimeInterval(burn.ends)
            case let .fuse(blast): playbackStart.addingTimeInterval(blast.ends)
            case let .lightning(chain): playbackStart.addingTimeInterval(chain.ends)
            case let .wound(hit): playbackStart.addingTimeInterval(hit.ends)
            case let .piercingSpear(hit): playbackStart.addingTimeInterval(hit.ends)
            case let .stone(fracture): playbackStart.addingTimeInterval(fracture.ends)
            case let .whirlpool(pool): playbackStart.addingTimeInterval(pool.ends)
            case let .resurrection(rise): playbackStart.addingTimeInterval(rise.ends)
            }
        }
    }

    private struct Material {
        let bytes: Data
        let image: CGImage
        let isWhite: Bool
    }

    private struct Runtime {
        let context: JSContext
        let api: JSValue
        let materials: [Int: Material]
    }

    private enum RuntimeState {
        case unprepared, prewarming, ready(Runtime?)
    }

    private nonisolated static let log = Logger(subsystem: "io.heroesofcrypto.skirmish", category: "SpellRenderer")
    private let atlases = Dictionary(uniqueKeysWithValues: (BattleDamageSpellRules.bundled?.atlases ?? []).map { ($0.id, $0) })
    private var runtimeState = RuntimeState.unprepared
    private var runtime: Runtime? {
        guard case let .ready(runtime) = runtimeState else { return nil }
        return runtime
    }
    private var api: JSValue? { runtime?.api }
    private var tinted: [UInt64: CGImage] = [:]
    private var playbackStart: Date?
    private var scheduled: [Scheduled] = []
    private var projectedTo: CGRect?
    private var activeWalls: [BattleTerrainTile] = []
    private var wallDecay: Date?
    private var hasStunFeedback = false
    /// The runtime still draws a pool: one that is held, or one that is draining.
    private var hasWhirlpools = false
    private var stillWhirlpools: (ground: [Pool], artwork: CGRect, layers: [Layer]) = ([], .zero, [])

    /// A body the Whirlpool holds: where it stands, in board cells.
    private struct Pool: Equatable {
        let id: String
        let center: CGPoint
        let width: Int32
        let height: Int32
        let narrowed: Int

        var ground: [String: Any] {
            ["id": id, "x": center.x, "y": center.y, "across": width, "deep": height, "narrowed": narrowed]
        }
    }

    func prewarm() {
        for atlas in BattleDamageSpellRules.bundled?.atlases ?? [] { BattlefieldAtlas.prefetch(atlas.resource, combat: true) }
        guard case .unprepared = runtimeState else { return }
        runtimeState = .prewarming
        Task { [weak self] in
            let runtime = await Self.loadRuntimeInBackground()
            guard let self, case .prewarming = self.runtimeState else { return }
            self.runtimeState = .ready(runtime)
        }
    }

    func stunFeedback(for stack: Stack, flag: BattleStackFlagLayout, cell: CGFloat, perspective: CGFloat,
                      at seconds: TimeInterval) -> StunFeedback? {
        prepare()
        let target: [String: Any] = ["id": stack.id, "name": stack.name, "x": flag.center.x, "y": flag.center.y,
                                     "width": flag.width, "height": flag.height, "perspective": perspective]
        guard let sample = api?.invokeMethod("sampleStunFeedback", withArguments: [seconds * 1000, cell, target]),
              let bodyX = sample.forProperty("bodyX")?.toDouble(), bodyX.isFinite,
              let commands = sample.forProperty("commands"), commands.isObject else { return nil }
        hasStunFeedback = true
        return StunFeedback(bodyX: CGFloat(bodyX), stars: Layer(depth: 0, commands: copyBuffer(commands)))
    }

    func flagMotion(_ kind: String, elapsed: TimeInterval, reduceMotion: Bool) -> FlagMotionFrame? {
        if case .unprepared = runtimeState { prewarm() }
        guard let sample = api?.invokeMethod("sampleFlagMotion", withArguments: [kind, elapsed * 1000, reduceMotion]),
              let commands = sample.forProperty("commands"), commands.isObject,
              let caption = sample.forProperty("captionOpacity")?.toDouble(), caption.isFinite else { return nil }
        return FlagMotionFrame(art: Layer(depth: 0, commands: copyBuffer(commands)), captionOpacity: caption)
    }

    func endStunFrame() {
        guard hasStunFeedback else { return }
        hasStunFeedback = api?.invokeMethod("endStunFrame", withArguments: [])?.toBool() == true
    }

    func iceShatter(id: Int, age: TimeInterval, size: CGSize) -> Layer? {
        prepare()
        guard let commands = api?.invokeMethod("sampleIceShatter", withArguments: [id, age, size.width, size.height]),
              commands.isObject else { return nil }
        return Layer(depth: 0, commands: copyBuffer(commands))
    }

    func helpingHandLink(from: CGPoint, to: CGPoint, cell: CGFloat, stretch: CGFloat, time: TimeInterval, key: String) -> Layer? {
        guard cell > 0, stretch > 0 else { return nil }
        prepare()
        let arguments: [Any] = [["x": from.x, "y": from.y], ["x": to.x, "y": to.y], cell, stretch, time, key]
        guard let commands = api?.invokeMethod("sampleHelpingHandLink", withArguments: arguments),
              commands.isObject else { return nil }
        return Layer(depth: 5502, commands: copyBuffer(commands))
    }

    func zenaBrutality(_ death: BattleZenaDeath, pose: BattleZenaDeath.Pose, elapsed: TimeInterval, cell: CGFloat) -> ZenaFrame? {
        guard let rules = BattleZenaDeath.rules else { return nil }
        prepare()
        let size = pose.cutoutSize
        let arguments: [Any] = [death.stack.name, elapsed * rules.agePerSecond, size.width, size.height, pose.foot,
                                cell, death.direction.x, death.direction.y, Double(death.motionSeed)]
        guard let frame = api?.invokeMethod("sampleZenaBrutality", withArguments: arguments), frame.isObject,
              let outline = frame.forProperty("outline")?.toArray() as? [NSNumber], outline.count >= 6,
              let headStart = frame.forProperty("headStart"), let x = headStart.forProperty("x")?.toDouble(),
              let y = headStart.forProperty("y")?.toDouble(), let alpha = frame.forProperty("alpha")?.toDouble(),
              let body = frame.forProperty("body"), let bodyFigure = ZenaFrame.Figure(body),
              let bodyAlpha = body.forProperty("alpha")?.toDouble(),
              let head = frame.forProperty("head"), let headFigure = ZenaFrame.Figure(head),
              let headScale = head.forProperty("scale")?.toDouble(),
              let pool = frame.forProperty("ground"), let spray = frame.forProperty("ink"),
              let slash = frame.forProperty("slash") else { return nil }
        var path = Path()
        path.move(to: CGPoint(x: outline[0].doubleValue, y: outline[1].doubleValue))
        for index in stride(from: 2, to: outline.count - 1, by: 2) {
            path.addLine(to: CGPoint(x: outline[index].doubleValue, y: outline[index + 1].doubleValue))
        }
        path.closeSubpath()
        return .init(outline: path, headStart: CGPoint(x: x, y: y), alpha: alpha, body: bodyFigure,
                     bodyAlpha: bodyAlpha, head: headFigure, headScale: headScale,
                     ground: .init(depth: 0, commands: copyBuffer(pool)), ink: .init(depth: 0, commands: copyBuffer(spray)),
                     slash: .init(depth: 0, commands: copyBuffer(slash)))
    }

    func frame(playback: BattlePlayback, battle: BattleView, projection: BattlefieldProjection, now: Date) -> Frame? {
        if playbackStart != playback.started {
            playbackStart = playback.started
            if playback.resetsCombatCues { clear() }
            scheduled += playback.swordImpacts.map { Scheduled(effect: .sword($0), playbackStart: playback.started) }
            scheduled += playback.fireShieldImpacts.map { Scheduled(effect: .fireShield($0), playbackStart: playback.started) }
            scheduled += playback.fireBreathBurns.map { Scheduled(effect: .fireBreath($0), playbackStart: playback.started) }
            scheduled += playback.fuseBlasts.map { Scheduled(effect: .fuse($0), playbackStart: playback.started) }
            scheduled += playback.chainLightning.map { Scheduled(effect: .lightning($0), playbackStart: playback.started) }
            scheduled += playback.chakramWounds.map { Scheduled(effect: .wound($0), playbackStart: playback.started) }
            scheduled += playback.piercingSpearImpacts.map { Scheduled(effect: .piercingSpear($0), playbackStart: playback.started) }
            scheduled += playback.whirlpools.map { Scheduled(effect: .whirlpool($0), playbackStart: playback.started) }
            scheduled += playback.resurrections.map { Scheduled(effect: .resurrection($0), playbackStart: playback.started) }
            for action in playback.actions {
                if let cast = action.damageCast, cast.spell != .fireWall {
                    scheduled.append(Scheduled(effect: .cast(cast), playbackStart: playback.started))
                }
                if let move = action.fireTraversal {
                    scheduled.append(Scheduled(effect: .crossing(move), playbackStart: playback.started))
                }
                if let fracture = action.stoneFracture {
                    scheduled.append(Scheduled(effect: .stone(fracture), playbackStart: playback.started))
                }
            }
        }
        scheduled.removeAll { $0.ends <= now }
        let revealed = (battle.fireTiles ?? []).filter { tile in
            guard let transition = playback.fireTransitions[tile.cell], transition.ignites else { return true }
            return now >= transition.started
        }
        let burning = revealed + activeWalls.filter { tile in
            guard let transition = playback.fireTransitions[tile.cell], !transition.ignites else { return false }
            return now < transition.started
        }
        let elapsed = now.timeIntervalSince(playback.started)
        let pools = whirlpools(playback: playback, battle: battle, elapsed: elapsed, reducedMotion: false)
        if burning.isEmpty && activeWalls.isEmpty && scheduled.isEmpty && (wallDecay ?? .distantPast) <= now &&
            pools.isEmpty && !hasWhirlpools { return nil }
        prepare()
        guard let api else { return nil }

        if projectedTo != projection.artworkRect {
            resetRenderer(resized: projectedTo != nil)
            projectedTo = projection.artworkRect
            for index in scheduled.indices { scheduled[index].sent = false }
        }
        if burning != activeWalls {
            if burning.count < activeWalls.count { wallDecay = now.addingTimeInterval(BattlePlayback.FireTransition.burnout) }
            activeWalls = burning
            let cells = burning.map { tile -> [String: Any] in
                let metrics = projection.terrainMetrics(tile.cell)
                return ["x": tile.cell.x, "y": tile.cell.y, "l": tile.laps,
                        "world": ["x": metrics.center.x, "y": -metrics.center.y,
                                  "width": metrics.width, "height": metrics.height,
                                  "cellSize": metrics.cellSize, "depthY": -projection.terrainDepth(tile.cell)]]
            }
            api.invokeMethod("setWalls", withArguments: [cells, projection.spriteCellSize, now.timeIntervalSince1970 * 1000])
        }

        for index in scheduled.indices where !scheduled[index].sent && scheduled[index].starts <= now {
            let event = scheduled[index]
            let payload = project(event, onto: projection, narrowed: battle.narrowing)
            api.invokeMethod("begin", withArguments: [payload])
            scheduled[index].sent = true
        }
        var burningBodies: [String: [String: CGFloat]] = [:]
        for event in scheduled where event.sent {
            guard case let .crossing(move) = event.effect, let stack = battle.stacks.first(where: { $0.id == move.actor }) else { continue }
            let position = playback.logicalPosition(stack, at: elapsed)
            let facing = playback.facing(for: stack, elapsed: elapsed, reducedMotion: false)
            let pose = playback.pose(for: stack, elapsed: elapsed, idleTime: 0, fallen: false)
            let center = spriteAnchor(stack, position: position, facing: facing, projection: projection, pose: pose, x: 0.5, y: 0.5)
            burningBodies[String(move.actor)] = ["x": center.x, "y": -center.y]
        }
        guard let value = api.invokeMethod("render", withArguments: [now.timeIntervalSince1970 * 1000, burningBodies,
                                                                     Self.payload(pools, on: projection)]), value.isObject,
              let layers = value.forProperty("layers") else { return nil }
        hasWhirlpools = value.forProperty("whirlpools")?.toBool() == true
        let display = copyLayers(layers)
        let lights: [Float] = value.forProperty("lights").map { copyBuffer($0) } ?? []
        let heat: [Float] = value.forProperty("heat").map { copyBuffer($0) } ?? []
        let mirrors = scheduled.flatMap { event -> [Mirror] in
            guard case let .cast(cast) = event.effect, !cast.mirrors.isEmpty else { return [] }
            let age = now.timeIntervalSince(event.playbackStart) - cast.impact
            guard age >= 0 && age < BattleDamageCast.mirrorDuration else { return [] }
            @MainActor func body(_ stack: Stack) -> CGPoint {
                spriteAnchor(stack, position: BattlefieldProjection.logicalCenter(stack.cells),
                             facing: stack.team == .player ? 1 : -1, projection: projection,
                             pose: CreaturePose(action: .idle, time: 0), x: 0.5, y: 0.5)
            }
            return cast.mirrors.map { Mirror(from: body($0), to: body(cast.actor), age: age) }
        }
        return Frame(layers: display, lights: lights, heat: BattlefieldOptics.heatSources(heat), mirrors: mirrors)
    }

    /// Reduce Motion keeps a settled, motionless pool under every creature the Whirlpool holds.
    func stillWhirlpools(playback: BattlePlayback, battle: BattleView, projection: BattlefieldProjection) -> [Layer] {
        let pools = whirlpools(playback: playback, battle: battle, elapsed: 0, reducedMotion: true)
        guard !pools.isEmpty else { return [] }
        if stillWhirlpools.ground != pools || stillWhirlpools.artwork != projection.artworkRect {
            prepare()
            let layers = api?.invokeMethod("sampleStillWhirlpools", withArguments: [Self.payload(pools, on: projection)])
            stillWhirlpools = (pools, projection.artworkRect, layers.map { copyLayers($0) } ?? [])
        }
        return stillWhirlpools.layers
    }

    private func whirlpools(playback: BattlePlayback, battle: BattleView, elapsed: TimeInterval, reducedMotion: Bool) -> [Pool] {
        (battle.stacks + (reducedMotion ? [] : playback.fallen)).compactMap { stack in
            guard playback.isHeldByWhirlpool(stack, elapsed: elapsed, reducedMotion: reducedMotion) else { return nil }
            let center = reducedMotion ? BattlefieldProjection.logicalCenter(stack.cells)
                : playback.logicalPosition(stack, at: elapsed)
            return Pool(id: String(stack.id), center: center, width: stack.footprint.width, height: stack.footprint.height,
                        narrowed: battle.narrowing)
        }
    }

    private static func payload(_ pools: [Pool], on projection: BattlefieldProjection) -> [String: Any] {
        ["board": board(projection), "held": pools.map(\.ground)]
    }

    /// The board's edges on the screen, y up. The browser's painted floor laid between them is this projection's.
    private static func board(_ projection: BattlefieldProjection) -> [String: CGFloat] {
        ["minX": 0, "maxX": projection.screenCellWidth * 16,
         "minY": -projection.point(x: 8, y: 0).y, "maxY": -projection.point(x: 8, y: 16).y]
    }

    private func copyLayers(_ layers: JSValue) -> [Layer] {
        (0..<Int(layers.forProperty("length")?.toInt32() ?? 0)).compactMap { index in
            guard let layer = layers.atIndex(index), let data = layer.forProperty("commands"),
                  let depth = layer.forProperty("depth")?.toDouble() else { return nil }
            let commands: [Float] = copyBuffer(data)
            return commands.isEmpty ? nil : Layer(depth: depth, commands: commands,
                                                  upright: layer.forProperty("upright")?.toBool() == true)
        }
    }

    private func prepare() {
        if case .ready = runtimeState { return }
        // A real effect may arrive before prewarming has finished. Preserve its first frame.
        runtimeState = .ready(Self.loadRuntime())
    }

    private nonisolated static func loadRuntimeInBackground() async -> sending Runtime? {
        await withCheckedContinuation { continuation in
            DispatchQueue.global(qos: .userInitiated).async {
                // The render thread takes sole ownership of the context and its values.
                continuation.resume(returning: Self.loadRuntime())
            }
        }
    }

    private nonisolated static func loadRuntime() -> Runtime? {
        guard let url = Bundle.main.url(forResource: "damage-spells", withExtension: "js"),
              let script = try? String(contentsOf: url, encoding: .utf8), let context = JSContext() else { return nil }
        context.exceptionHandler = { _, error in
            if let message = error?.toString() { Self.log.error("\(message, privacy: .public)") }
        }
        context.evaluateScript(script)
        guard let api = context.objectForKeyedSubscript("hocSpellEffects"), api.isObject,
              let pixels = api.forProperty("materialPixels"), let count = pixels.forProperty("length")?.toInt32(), count > 0 else { return nil }
        var materials: [Int: Material] = [:]
        for index in 0..<Int(count) {
            guard let value = pixels.atIndex(index) else { continue }
            let bytes: [UInt8] = copyBuffer(value, in: context)
            let data = Data(bytes)
            guard let image = Self.materialImage(data) else { continue }
            let white = stride(from: 0, to: bytes.count, by: 4).allSatisfy {
                bytes[$0] == 255 && bytes[$0 + 1] == 255 && bytes[$0 + 2] == 255
            }
            materials[index + 1] = Material(bytes: data, image: image, isWhite: white)
        }
        return Runtime(context: context, api: api, materials: materials)
    }

    private func clear() {
        if hasStunFeedback {
            api?.invokeMethod("endStunFrame", withArguments: [true])
            hasStunFeedback = false
        }
        scheduled = []
        projectedTo = nil
        resetRenderer()
    }

    private func resetRenderer(resized: Bool = false) {
        api?.invokeMethod("clear", withArguments: [resized])
        if !resized { hasWhirlpools = false }
        activeWalls = []
        wallDecay = nil
    }

    private func copyBuffer<T>(_ value: JSValue) -> [T] {
        guard let context = runtime?.context else { return [] }
        return Self.copyBuffer(value, in: context)
    }

    private nonisolated static func copyBuffer<T>(_ value: JSValue, in context: JSContext) -> [T] {
        guard let object = value.jsValueRef else { return [] }
        let length = JSObjectGetTypedArrayLength(context.jsGlobalContextRef, object, nil)
        guard length > 0, let bytes = JSObjectGetTypedArrayBytesPtr(context.jsGlobalContextRef, object, nil) else { return [] }
        return Array(UnsafeBufferPointer(start: bytes.assumingMemoryBound(to: T.self), count: length))
    }

    private func project(_ event: Scheduled, onto projection: BattlefieldProjection, narrowed: Int) -> [String: Any] {
        let size = projection.spriteCellSize
        func coords(_ point: CGPoint) -> [String: CGFloat] { ["x": point.x, "y": -point.y] }
        let start = event.starts.timeIntervalSince1970 * 1000
        if case let .lightning(chain) = event.effect {
            let targets = chain.targets.map { target in
                coords(CreatureAnimation.boardPresentation(target.stack, position: target.position, projection: projection,
                                                          facing: target.facing).ground)
            }
            return ["kind": "Chain Lightning", "start": start, "size": size, "targets": targets]
        }
        if case let .wound(hit) = event.effect {
            let origin = projection.point(x: hit.origin.x, y: hit.origin.y)
            let target = CreatureAnimation.boardPresentation(hit.stack, position: hit.position, projection: projection,
                                                             facing: hit.facing).ground
            let scale = max(0.001, projection.worldPointScale)
            let stretch = projection.screenCellHeight / max(1, projection.screenCellWidth)
            return ["kind": "Chakram Wound", "start": start, "size": projection.screenCellWidth / scale,
                    "from": coords(origin), "to": coords(target), "scale": ["x": scale, "y": max(0.001, scale * stretch)]]
        }
        if case let .stone(fracture) = event.effect {
            return ["kind": "Stone Fracture", "start": start, "size": size, "to": coords(fracture.ground(in: projection))]
        }
        if case let .resurrection(rise) = event.effect {
            // ResurrectionVfx's floor disk: 1.25 cells around the stack (1.4× for a large body), clipped to the board.
            let center = rise.position, radius = 1.25 * (rise.large ? 1.4 : 1)
            let left = max(center.x - radius, 0), right = min(center.x + radius, 16)
            let bottom = max(center.y - radius, 0), top = min(center.y + radius, 16)
            var positions = [CGFloat](), uvs = [CGFloat]()
            let steps = 24
            if right > left && top > bottom {
                for row in 0...steps {
                    for column in 0...steps {
                        let x = left + (right - left) * CGFloat(column) / CGFloat(steps)
                        let y = top - (top - bottom) * CGFloat(row) / CGFloat(steps)
                        let point = projection.point(x: x, y: y)
                        positions += [point.x, -point.y]
                        uvs += [0.5 + (x - center.x) / radius * 0.5, 0.5 - (y - center.y) / radius * 0.5]
                    }
                }
            }
            return ["kind": "Resurrection", "start": start, "size": size, "large": rise.large,
                    "to": coords(projection.point(x: center.x, y: center.y)),
                    "cellWidth": projection.screenCellWidth, "cellHeight": projection.screenCellHeight,
                    "sigil": ["positions": positions, "uvs": uvs, "columns": positions.isEmpty ? 0 : steps + 1]]
        }
        if case let .whirlpool(pool) = event.effect {
            let id = pool.victim.map(String.init) ?? "\(pool.center.x):\(pool.center.y)"
            return ["kind": "Whirlpool", "start": start, "size": size, "board": Self.board(projection),
                    "pool": Pool(id: id, center: pool.center, width: pool.width, height: pool.height, narrowed: narrowed).ground]
        }
        if case let .piercingSpear(hit) = event.effect {
            let path = hit.strike.path(in: projection, direction: hit.direction)
            return ["kind": "Piercing Spear Impact", "start": start, "size": size, "from": coords(path.from), "to": coords(path.to)]
        }
        if case let .fireShield(impact) = event.effect {
            let target = spriteAnchor(impact.target, position: impact.position, facing: impact.facing, projection: projection,
                                      pose: CreaturePose(action: .idle, time: 0), x: 0.5, y: 0.5)
            return ["kind": "Fire Shield", "start": start, "size": size, "to": coords(target)]
        }
        if case let .fuse(blast) = event.effect {
            // The stack's own blast is on its position; a hit lands on the struck creature's body, thrown from the blast.
            let origin = projection.point(x: blast.origin.x, y: blast.origin.y)
            var cast: [String: Any] = ["kind": blast.victim == nil ? "Last Fuse" : "Last Fuse Hit", "start": start, "size": size,
                                       "from": coords(origin), "to": coords(origin),
                                       "cellWidth": projection.screenCellWidth, "cellHeight": projection.screenCellHeight]
            if let victim = blast.victim {
                let facing: CGFloat = victim.team == .player ? 1 : -1
                cast["to"] = coords(spriteAnchor(victim, position: blast.position, facing: facing, projection: projection,
                                                 pose: CreaturePose(action: .idle, time: 0), x: 0.5, y: 0.5))
            }
            return cast
        }
        if case let .fireBreath(burn) = event.effect {
            let target = spriteAnchor(burn.target, position: burn.position, facing: burn.facing, projection: projection,
                                      pose: CreaturePose(action: .idle, time: 0), x: 0.5, y: 0.5)
            return ["kind": "Fire Breath", "start": start, "size": size, "to": coords(target)]
        }
        if case let .sword(impact) = event.effect {
            let origin = projection.point(x: impact.origin.x, y: impact.origin.y)
            let target = spriteAnchor(impact.target, position: impact.position,
                                      facing: impact.target.team == .player ? 1 : -1, projection: projection,
                                      pose: CreaturePose(action: .idle, time: 0), x: 0.5, y: 0.5)
            return ["kind": "Fireforged Sword Impact", "start": start, "size": size,
                    "from": coords(origin), "to": coords(target), "targetUnitId": String(impact.target.id)]
        }
        if case let .crossing(move) = event.effect {
            let cells = move.cells.map { cell -> [String: Any] in
                var entry: [String: Any] = ["cell": ["x": CGFloat(cell.x), "y": CGFloat(cell.y)],
                                             "center": coords(projection.center([cell]))]
                if let charge = move.rapidCharge { entry["delaySec"] = charge.crossingTime(at: cell) }
                return entry
            }
            return ["kind": "Fire Wall Crossing", "start": start, "size": size, "flying": move.flying, "actor": move.actor,
                    "moveDuration": move.arrival - move.start, "speed": move.speed, "crossings": cells,
                    "path": move.path.map { ["x": $0.x, "y": $0.y] }]
        }
        guard case let .cast(cast) = event.effect else { return [:] }
        func footprint(_ cells: [Cell], padding: Int32 = 0) -> [String: Any] {
            guard let x1 = cells.map(\.x).min(), let x2 = cells.map(\.x).max(),
                  let y1 = cells.map(\.y).min(), let y2 = cells.map(\.y).max() else { return [:] }
            let bounds = projection.quad(centerX: CGFloat(x1 + x2 + 1) / 2, centerY: CGFloat(y1 + y2 + 1) / 2,
                                         width: CGFloat(x2 - x1 + 1 + 2 * padding),
                                         height: CGFloat(y2 - y1 + 1 + 2 * padding)).bounds
            return ["center": coords(CGPoint(x: bounds.midX, y: bounds.midY)), "width": bounds.width, "height": bounds.height]
        }
        let targetCells = cast.target?.cells ?? cast.centreCell.map { [$0] } ?? []
        let facing: CGFloat = if let destination = cast.destination, abs(destination.x - cast.origin.x) > 0.03 {
            destination.x > cast.origin.x ? 1 : -1
        } else { cast.actor.team == .player ? 1 : -1 }
        let origin = spriteAnchor(cast.actor, position: cast.origin, facing: facing, projection: projection,
                                  pose: CreaturePose(action: .cast, time: cast.start - cast.poseStart, verticalAttack: cast.direction),
                                  x: cast.actor.name == "Battle Mage" ? 0.67 : 0.5, y: cast.actor.name == "Battle Mage" ? 0.37 : 0.5)
        var payload: [String: Any] = ["kind": cast.spell.rawValue, "size": size,
                                      "start": start, "from": coords(origin)]
        if let flight = cast.flight { payload["flight"] = flight }
        switch cast.spell {
        case .fireStrike, .fireball, .lightningStrike:
            if let victim = cast.target {
                let position = BattlefieldProjection.logicalCenter(victim.cells)
                let point = spriteAnchor(victim, position: position, facing: victim.team == .player ? 1 : -1,
                                         projection: projection, pose: CreaturePose(action: .idle, time: 0),
                                         x: 0.5, y: cast.spell == .lightningStrike ? 0.5 : 0.45)
                payload["to"] = coords(point)
                let centre = projection.center(victim.cells)
                payload["ground"] = ["center": coords(centre), "width": size, "height": size * 0.65]
            } else if let destination = cast.destination {
                payload["to"] = coords(projection.point(x: destination.x, y: destination.y))
            }
            if cast.spell == .fireball, let centre = cast.centreCell {
                payload["ground"] = footprint([centre])
                payload["area"] = footprint([centre], padding: 1)
            }
            if cast.spell == .fireStrike, let release = cast.release, release > cast.start {
                payload["handDuration"] = (release - cast.start) * 1000
                payload["hand"] = (0..<12).map { index in
                    let t = cast.start - cast.poseStart + Double(index) / 11 * (release - cast.start)
                    return coords(spriteAnchor(cast.actor, position: cast.origin, facing: facing, projection: projection,
                                               pose: CreaturePose(action: .cast, time: t, verticalAttack: cast.direction),
                                               x: cast.actor.name == "Battle Mage" ? 0.67 : 0.5,
                                               y: cast.actor.name == "Battle Mage" ? 0.37 : 0.5))
                }
            }
        case .ringOfFire:
            payload["ground"] = footprint(targetCells)
            payload["area"] = footprint(targetCells, padding: 1)
        case .meteorShower, .meteorite:
            payload["cells"] = cast.area.map { footprint([$0]) }
        case .fireWall: break
        }
        return payload
    }

    private func spriteAnchor(_ stack: Stack, position: CGPoint, facing: CGFloat, projection: BattlefieldProjection,
                              pose: CreaturePose, x: CGFloat, y: CGFloat) -> CGPoint {
        let body = CreatureAnimation.boardPresentation(stack, position: position, projection: projection, facing: facing)
        guard let frame = CreatureAnimation.frame(stack.name, pose: pose, inBackground: true) else {
            return CGPoint(x: body.ground.x + (x - 0.5) * body.height * facing, y: body.ground.y - body.height * (1 - y))
        }
        let height = body.height * frame.heightScale
        let width = height * CGFloat(frame.image.width) / CGFloat(frame.image.height) * body.widthScale * frame.widthRatio
        return CGPoint(x: body.ground.x + (x - frame.anchorX) * width * facing,
                       y: body.ground.y + (y - frame.foot) * height)
    }

    func draw(_ layer: Layer, in canvas: GraphicsContext) {
        let list = layer.commands
        var offset = 0
        while offset + 10 < list.count {
            let type = Int(list[offset])
            let value = { (index: Int) in CGFloat(list[offset + index]) }
            let color = UInt32(list[offset + 3])
            var styled = canvas
            styled.opacity *= Double(list[offset + 1])
            if list[offset + 2] == 1 { styled.blendMode = .plusLighter }
            if list[offset + 4] > 0 { styled.addFilter(.blur(radius: value(4))) }
            let transform = CGAffineTransform(a: value(5), b: value(6), c: value(7), d: value(8), tx: value(9), ty: value(10))
            var context = styled
            context.concatenate(transform)

            switch type {
            case 0:
                guard offset + 16 < list.count else { return }
                let key = Int(list[offset + 11]), frame = Int(list[offset + 12])
                let rect = CGRect(x: value(13), y: value(14), width: value(15), height: value(16))
                drawTexture(key, frame: frame, color: color, rect: rect, in: context)
                offset += 17
            case 1:
                guard offset + 12 < list.count else { return }
                let width = value(11), count = Int(list[offset + 12])
                guard count >= 4, count.isMultiple(of: 2), offset + 13 + count <= list.count else { return }
                var path = Path()
                path.move(to: CGPoint(x: value(13), y: value(14)))
                for point in stride(from: 15, to: 13 + count, by: 2) {
                    path.addLine(to: CGPoint(x: value(point), y: value(point + 1)))
                }
                if width > 0 {
                    context.stroke(path, with: .color(BattlePalette.color(color)),
                                   style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))
                } else {
                    path.closeSubpath()
                    context.fill(path, with: .color(BattlePalette.color(color)))
                }
                offset += 13 + count
            case 2:
                guard offset + 13 < list.count else { return }
                let radius = value(13)
                let rect = CGRect(x: value(11) - radius, y: value(12) - radius, width: radius * 2, height: radius * 2)
                context.fill(Path(ellipseIn: rect), with: .color(BattlePalette.color(color)))
                offset += 14
            case 3:
                guard offset + 15 < list.count else { return }
                let rx = value(13), ry = value(14)
                let rect = CGRect(x: value(11) - rx, y: value(12) - ry, width: rx * 2, height: ry * 2)
                let path = Path(ellipseIn: rect)
                let paint = GraphicsContext.Shading.color(BattlePalette.color(color))
                let width = value(15)
                if width > 0 { context.stroke(path, with: paint, lineWidth: width) }
                else { context.fill(path, with: paint) }
                offset += 16
            case 4:
                // A shaded mesh: program, uniforms, then interleaved triangle vertices.
                guard offset + 12 < list.count else { return }
                let program = Int(list[offset + 11]), uniformCount = Int(list[offset + 12])
                let layout = offset + 13 + uniformCount
                guard uniformCount >= 0, layout + 1 < list.count else { return }
                let stride = Int(list[layout]), count = Int(list[layout + 1])
                let end = layout + 2 + stride * count
                guard stride > 0, count >= 0, end <= list.count else { return }
                BattleEffectMeshes.draw(program: program, tint: color, uniforms: list[(offset + 13)..<layout], stride: stride,
                                        vertices: list[(layout + 2)..<end], transform: transform, in: styled)
                offset = end
            case 5:
                // A textured plane: atlas, frame, then x, y, u, v for each triangle vertex.
                guard offset + 13 < list.count else { return }
                let key = Int(list[offset + 11]), frame = Int(list[offset + 12]), count = Int(list[offset + 13])
                let end = offset + 14 + count * 4
                guard count >= 0, end <= list.count else { return }
                if let atlas = atlases[key],
                   let image = BattlefieldAtlas.frame(atlas.resource, columns: atlas.cols, rows: atlas.rows, index: frame,
                                                      inBackground: true, combat: true) {
                    BattleEffectMeshes.drawTextured(image, key: "\(atlas.resource)#\(frame)", tint: color,
                                                    vertices: list[(offset + 14)..<end], transform: transform, in: styled)
                }
                offset = end
            default: return
            }
        }
    }

    func drawLights(_ samples: [Float], in canvas: GraphicsContext) {
        for offset in stride(from: 0, to: samples.count, by: 6) where offset + 5 < samples.count {
            let light = Double(samples[offset + 4]), cool = Double(samples[offset + 5])
            guard light > 0 else { continue }
            var context = canvas
            context.blendMode = .plusLighter
            context.translateBy(x: CGFloat(samples[offset]), y: CGFloat(samples[offset + 1]))
            context.scaleBy(x: CGFloat(samples[offset + 2]), y: CGFloat(samples[offset + 3]))
            let tint = Color(red: 1 - cool * 0.75, green: 0.34 + cool * 0.31, blue: 0.065 + cool * 0.935)
            let strength = min(0.52, light * 0.32)
            let glow = Path(ellipseIn: CGRect(x: -1, y: -1, width: 2, height: 2))
            context.fill(glow, with: .radialGradient(Gradient(colors: [tint.opacity(strength), tint.opacity(strength * 0.36), .clear]),
                                                     center: .zero, startRadius: 0.15, endRadius: 1))
        }
    }

    func drawMirror(_ mirror: Mirror, size: CGFloat, in canvas: GraphicsContext) {
        let dx = mirror.to.x - mirror.from.x, dy = mirror.to.y - mirror.from.y
        let distance = max(1, hypot(dx, dy))
        let ux = dx / distance, uy = dy / distance
        let glass = BattlePalette.color(0x9fe8ff), rim = BattlePalette.color(0xe8fbff)
        var context = canvas
        context.blendMode = .plusLighter
        if mirror.age < 0.42 {
            let progress = mirror.age / 0.42
            let opening = min(1, progress / 0.25)
            let fade = min(1, (1 - progress) / 0.55)
            let w = size * 0.52 * opening, h = size * 0.2 * opening
            var pane = context
            pane.translateBy(x: mirror.from.x + ux * size * 0.42, y: mirror.from.y + uy * size * 0.42)
            pane.rotate(by: .radians(atan2(uy, ux) + .pi / 2))
            let frame = Path(ellipseIn: CGRect(x: -w, y: -h, width: w * 2, height: h * 2))
            pane.fill(frame, with: .color(glass.opacity(0.3 * fade)))
            pane.stroke(frame, with: .color(rim.opacity(0.95 * fade)), lineWidth: size * 0.05)
            let streak = Path { path in
                path.move(to: CGPoint(x: -w * 0.55, y: -h * 0.5))
                path.addLine(to: CGPoint(x: w * 0.55, y: h * 0.5))
            }
            pane.stroke(streak, with: .color(rim.opacity(0.75 * fade)), lineWidth: size * 0.03)
        }
        guard mirror.age >= BattleDamageCast.mirrorWindup else { return }
        let progress = (mirror.age - BattleDamageCast.mirrorWindup) / BattleDamageCast.mirrorTravel
        let travel = 1 - (1 - progress) * (1 - progress)
        let fade = min(1, (1 - progress) / 0.3)
        let head = CGPoint(x: mirror.from.x + dx * travel, y: mirror.from.y + dy * travel)
        let tail = min(distance * travel, size * 1.15)
        let shaft = Path { path in
            path.move(to: CGPoint(x: head.x - ux * tail, y: head.y - uy * tail))
            path.addLine(to: head)
        }
        context.stroke(shaft, with: .color(glass.opacity(0.32 * fade)), style: StrokeStyle(lineWidth: size * 0.14, lineCap: .round))
        context.stroke(shaft, with: .color(BattlePalette.color(0xd6f4ff).opacity(0.95 * fade)),
                       style: StrokeStyle(lineWidth: size * 0.05, lineCap: .round))
        let radius = size * 0.09 * (0.7 + 0.3 * fade)
        context.fill(Path(ellipseIn: CGRect(x: head.x - radius, y: head.y - radius, width: radius * 2, height: radius * 2)),
                     with: .color(rim.opacity(0.9 * fade)))
    }

    private func drawTexture(_ key: Int, frame: Int, color: UInt32, rect: CGRect, in context: GraphicsContext) {
        if let atlas = atlases[key] {
            if let image = BattlefieldAtlas.frame(atlas.resource, columns: atlas.cols, rows: atlas.rows, index: frame,
                                                  inBackground: true, combat: true) {
                context.draw(Image(decorative: image, scale: 1), in: rect)
            }
            return
        }
        guard let material = runtime?.materials[key] else { return }
        let image = color == 0xffffff || material.isWhite ? material.image : tintedImage(material, key: key, color: color)
        var resolved = context.resolve(Image(decorative: image, scale: 1))
        if material.isWhite && color != 0xffffff { resolved.shading = .color(BattlePalette.color(color)) }
        context.draw(resolved, in: rect)
    }

    private func tintedImage(_ material: Material, key: Int, color: UInt32) -> CGImage {
        let cacheKey = UInt64(key) << 24 | UInt64(color)
        if let image = tinted[cacheKey] { return image }
        let red = Int((color >> 16) & 255), green = Int((color >> 8) & 255), blue = Int(color & 255)
        var data = material.bytes
        data.withUnsafeMutableBytes { buffer in
            let pixels = buffer.bindMemory(to: UInt8.self)
            for i in stride(from: 0, to: pixels.count, by: 4) {
                pixels[i] = UInt8(Int(pixels[i]) * red / 255)
                pixels[i + 1] = UInt8(Int(pixels[i + 1]) * green / 255)
                pixels[i + 2] = UInt8(Int(pixels[i + 2]) * blue / 255)
            }
        }
        guard let image = Self.materialImage(data) else { return material.image }
        if tinted.count >= 512 { tinted.removeAll(keepingCapacity: true) }
        tinted[cacheKey] = image
        return image
    }

    private nonisolated static func materialImage(_ data: Data) -> CGImage? {
        let size = 64
        guard data.count == size * size * 4, let provider = CGDataProvider(data: data as CFData),
              let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        return CGImage(width: size, height: size, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: size * 4,
                       space: space, bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue),
                       provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }
}
