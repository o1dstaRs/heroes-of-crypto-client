import SwiftUI

@MainActor
struct BattleCombatOverlay {
    fileprivate struct MotionKey: Hashable {
        let kind: String
        let elapsed: TimeInterval
    }

    @MainActor
    final class Layout {
        fileprivate var flanks = [UUID: CGPoint]()
        fileprivate var numberShifts = [UUID: CGFloat]()
        fileprivate var motionFrames = [MotionKey: BattleSpellRenderer.FlagMotionFrame]()

        fileprivate func retain(_ ids: Set<UUID>) {
            flanks = flanks.filter { ids.contains($0.key) }
            numberShifts = numberShifts.filter { ids.contains($0.key) }
        }
    }

    let playback: BattlePlayback
    let projection: BattlefieldProjection
    let battle: BattleView
    let reduceMotion: Bool
    let locale: Locale
    let layout: Layout
    let spellRenderer: BattleSpellRenderer

    private static let resultStyle = BattleFloatingResult.style
    private static let damageFont = BattleGlyphFont(size: resultStyle.damage.fontSize, shadowDistance: resultStyle.damage.shadow.distance)
    private static let killFont = BattleGlyphFont(size: resultStyle.kills.fontSize)
    private static let raisedFont = BattleGlyphFont(size: 26, shadowDistance: 2)

    private var resultScale: CGSize {
        let x = projection.worldPointScale
        return CGSize(width: x, height: x * projection.screenCellHeight / max(0.001, projection.screenCellWidth))
    }

    func draw(at now: Date, size: CGSize, in canvas: GraphicsContext) {
        layout.motionFrames.removeAll(keepingCapacity: true)
        let visible = playback.combatCues.filter { now >= $0.started && now < $0.endsAt }
        layout.retain(Set(visible.map(\.id)))
        var numbers = [Int: [BattleCombatCue]]()
        var statusRows = [Int: [BattleCombatCue]]()
        var petrifications = [(BattleCombatCue, BattleStatusEffects.Clip)]()
        let cell = projection.spriteCellSize
        for cue in visible {
            switch cue.kind {
            case .health:
                numbers[cue.stack.id, default: []].append(cue)
            case .status:
                if cue.isDeepWoundsImpact { continue }
                if let clip = cue.statusClip, clip.style == .petrifying {
                    petrifications.append((cue, clip))
                } else {
                    statusRows[cue.stack.id, default: []].append(cue)
                }
            }
        }
        let elapsed = max(0, now.timeIntervalSince(playback.started))
        var statusDraws = [(GraphicsContext) -> Void]()
        for id in statusRows.keys.sorted() {
            guard let row = statusRows[id], let first = row.first else { continue }
            let live = battle.stacks.first { $0.id == id }
            let captured = row.first {
                $0.statusName == "Borrowed Grace" || $0.statusName == "Magic Reflection" || $0.statusName == "Miss"
            }
            guard let stack = live ?? captured?.stack else { continue }
            let edge = flagTop(stack, live: live != nil, fallback: captured?.position ?? first.position, elapsed: elapsed)
            let tiles = statusTiles(row, cell: cell, now: now)
            placeEffects(tiles, beside: numbers[id] ?? [], flag: edge, boardWidth: size.width, now: now)
            statusDraws.append { context in
                drawStatusRow(tiles, flag: edge, viewport: size, in: context)
            }
        }
        if !reduceMotion {
            // Over the figures and under the numbers, like the browser's FIRE_Z puffs.
            for cloud in playback.poisonClouds {
                drawPoisonCloud(cloud, age: now.timeIntervalSince(playback.started.addingTimeInterval(cloud.start)), in: canvas)
            }
        }
        for cue in visible {
            guard case let .health(delta, casualties) = cue.kind else { continue }
            var context = canvas
            let origin = resultOrigin(for: cue, casualties: casualties, boardWidth: size.width)
            context.translateBy(x: origin.x + (layout.numberShifts[cue.id] ?? 0), y: origin.y)
            context.scaleBy(x: resultScale.width, y: resultScale.height)
            if !reduceMotion { context.opacity *= Self.resultStyle.opacity(at: now.timeIntervalSince(cue.started)) }
            drawHealth(delta, casualties: casualties, tone: cue.damageTone, in: context)
        }
        for (cue, clip) in petrifications { drawPetrification(cue, clip: clip, at: now, in: canvas) }
        if !reduceMotion {
            for rise in playback.resurrections where rise.raised > 0 {
                drawRaised(rise, age: now.timeIntervalSince(playback.started.addingTimeInterval(rise.start)), in: canvas)
            }
        }
        drawAbilitySteals(at: now, in: canvas)
        for draw in statusDraws { draw(canvas) }
    }

    /// The top of a stack's flag, where the browser anchors its overhead effects.
    private func flagTop(_ stack: Stack, live: Bool, fallback: CGPoint, elapsed: TimeInterval) -> CGPoint {
        let position = live && !reduceMotion ? playback.logicalPosition(stack, at: elapsed) :
            live ? BattlefieldProjection.logicalCenter(stack.cells) : fallback
        let facing = playback.facing(for: stack, elapsed: elapsed, reducedMotion: reduceMotion)
        let figure = CreatureAnimation.boardPresentation(stack, position: position, projection: projection, facing: facing)
        let flag = playback.stackFlag(for: stack, at: position, board: figure, projection: projection,
                                      facing: facing, elapsed: elapsed, reduceMotion: reduceMotion)
        return flag?.top ?? CGPoint(x: figure.ground.x, y: figure.ground.y - figure.height)
    }

    /// The browser's PredatoryAssimilationPops: the claw closes on the card above the victim's flag, arcs over to the
    /// thief's flag, lets go, and the card is revealed there, larger.
    private func drawAbilitySteals(at now: Date, in canvas: GraphicsContext) {
        guard !reduceMotion, !playback.abilitySteals.isEmpty,
              let style = BattleStatusEffects.bundled?.predatoryAssimilation else { return }
        let cell = projection.spriteCellSize
        let squash = projection.screenCellHeight / max(1, projection.screenCellWidth)
        for steal in playback.abilitySteals {
            guard let pose = style.pose(at: now.timeIntervalSince(steal.started)), now >= steal.started else { continue }
            let atTheft = steal.started.timeIntervalSince(playback.started)
            let victimLive = battle.stacks.contains { $0.id == steal.victim.id }
            let thief = battle.stacks.first { $0.id == steal.thief.id }
            // Lifted in board cells above each flag; a second card from the same strike sits a row higher.
            let lift = cell * (style.layout.lift + CGFloat(steal.index) * style.layout.stackLift) * squash
            var from = flagTop(steal.victim, live: victimLive, fallback: steal.victimPosition, elapsed: max(0, atTheft))
            var to = flagTop(thief ?? steal.thief, live: thief != nil, fallback: steal.thiefPosition,
                             elapsed: max(0, now.timeIntervalSince(playback.started)))
            from.y -= lift
            to.y -= lift
            let travel = pose.travel
            let center = CGPoint(x: from.x + (to.x - from.x) * travel,
                                 y: from.y + (to.y - from.y) * travel - sin(travel * .pi) * cell * style.layout.arc * squash)
            let slug = BattleResources.creature(steal.name)
            let card = BattleResources.cgImage("ability-\(slug)") ?? BattleResources.cgImage("spell-\(slug)")
            if pose.captured > 0, let card {
                var layer = canvas
                layer.opacity *= pose.captured
                let side = cell * style.layout.captured
                draw(card, at: center, size: CGSize(width: side, height: side), in: layer)
            }
            if pose.claw > 0, let claw = BattlefieldAtlas.frame(style.resource, columns: style.cols, rows: style.rows,
                                                               index: pose.frame, maxDimension: style.pixelLimit,
                                                               inBackground: true, combat: true) {
                var layer = canvas
                layer.opacity *= pose.claw
                let side = cell * style.layout.claw
                draw(claw, at: center, size: CGSize(width: side, height: side), in: layer)
            }
            if pose.acquired > 0, let card {
                var layer = canvas
                layer.opacity *= pose.acquired
                let side = cell * style.layout.acquired * pose.acquiredScale
                draw(card, at: center, size: CGSize(width: side, height: side), in: layer)
            }
        }
    }

    private func placeEffects(_ tiles: [StatusTile], beside numbers: [BattleCombatCue], flag: CGPoint,
                              boardWidth: CGFloat, now: Date) {
        let pending = tiles.filter { layout.flanks[$0.cue.id] == nil }
        guard !pending.isEmpty, !numbers.isEmpty else { return }
        let scale = resultScale
        var left = CGFloat.infinity
        var right = -CGFloat.infinity
        var centerY: CGFloat = 0
        let resultWidth = Self.resultStyle.columnWidth * scale.width
        for cue in numbers {
            guard case let .health(_, casualties) = cue.kind else { continue }
            let anchor = resultAnchor(for: cue)
            let offset = Self.resultStyle.offset(for: cue.resultLane ?? 0, casualties: casualties, flagX: anchor.x,
                                                 boardWidth: boardWidth, scale: scale)
            let x = offset.x + (layout.numberShifts[cue.id] ?? 0)
            left = min(left, x - resultWidth / 2)
            right = max(right, x + resultWidth / 2)
            let bottom = casualties > 0 ? Self.resultStyle.kills.bottom : Self.resultStyle.damage.bottom
            centerY += anchor.y - flag.y + offset.y + (bottom - Self.resultStyle.damage.bottom) * scale.height / 2
        }
        for tile in tiles {
            guard let placed = layout.flanks[tile.cue.id] else { continue }
            left = min(left, placed.x - tile.layoutWidth / 2)
            right = max(right, placed.x + tile.layoutWidth / 2)
        }
        let canCenter = pending.count == tiles.count &&
            numbers.allSatisfy { layout.numberShifts[$0.id] == nil && now.timeIntervalSince($0.started) <= 0.25 }
        let placed = Self.resultStyle.effectFlanks(
            artWidths: pending.map { $0.size.width > 0 ? $0.size.width : $0.layoutWidth },
            captionWidths: pending.map(\.layoutWidth), damage: left...right, flagX: flag.x, boardWidth: boardWidth,
            scale: scale.width, center: canCenter
        )
        for (tile, x) in zip(pending, placed.centers) {
            layout.flanks[tile.cue.id] = CGPoint(x: x + placed.shift, y: centerY / CGFloat(numbers.count))
        }
        if canCenter {
            for cue in numbers { layout.numberShifts[cue.id] = placed.shift }
        }
    }

    private func resultAnchor(for cue: BattleCombatCue) -> CGPoint {
        let homeFacing: CGFloat = cue.stack.team == .player ? 1 : -1
        let facing = reduceMotion ? homeFacing : cue.resultFacing ?? homeFacing
        let figure = CreatureAnimation.boardPresentation(cue.stack, position: cue.position, projection: projection, facing: facing)
        let flag = CreatureAnimation.flagLayout(for: cue.stack.name, presentation: figure, projection: projection, facing: facing)
        return flag?.effectAnchor(responded: cue.resultResponded) ??
            CGPoint(x: figure.ground.x, y: figure.ground.y - figure.height)
    }

    private func resultOrigin(for cue: BattleCombatCue, casualties: Int, boardWidth: CGFloat) -> CGPoint {
        let flag = resultAnchor(for: cue)
        let offset = Self.resultStyle.offset(for: cue.resultLane ?? 0, casualties: casualties,
                                             flagX: flag.x, boardWidth: boardWidth, scale: resultScale)
        return CGPoint(x: flag.x + offset.x, y: flag.y + offset.y)
    }

    private func drawPetrification(_ cue: BattleCombatCue, clip: BattleStatusEffects.Clip,
                                   at now: Date, in canvas: GraphicsContext) {
        let progress = now.timeIntervalSince(cue.started) / cue.duration
        guard let pose = clip.sample(at: progress, appearanceSpeed: 1, reducedMotion: reduceMotion),
              let image = BattlefieldAtlas.frame(clip.resource, columns: clip.cols, rows: clip.rows, index: pose.frame,
                                                 maxDimension: clip.pixelLimit, inBackground: !reduceMotion, combat: true) else { return }
        let elapsed = max(0, now.timeIntervalSince(playback.started))
        let facing = playback.facing(for: cue.stack, elapsed: elapsed, reducedMotion: reduceMotion)
        let logical = reduceMotion ? cue.position : playback.logicalPosition(cue.stack, at: elapsed)
        let figure = CreatureAnimation.boardPresentation(cue.stack, position: logical, projection: projection, facing: facing)
        let flag = playback.stackFlag(for: cue.stack, at: logical, board: figure, projection: projection,
                                      facing: facing, elapsed: elapsed, reduceMotion: reduceMotion)?.center ??
            CGPoint(x: figure.ground.x, y: figure.ground.y - figure.height)
        let side = projection.screenCellWidth * 1.45
        let rect = CGRect(x: flag.x - side / 2, y: flag.y - side * 0.86 - projection.screenCellHeight * 0.07,
                          width: side, height: side)
        var context = canvas
        context.opacity *= pose.opacity
        context.draw(Image(decorative: image, scale: 1).interpolation(.high), in: rect)
    }

    /// The web's free floating label: it pops from 0.55 with a slight overshoot, rises 72 world pixels and fades.
    private func drawRaised(_ rise: BattleResurrection, age: TimeInterval, in canvas: GraphicsContext) {
        let style = Self.resultStyle
        let life = style.duration
        guard age >= 0, age < life else { return }
        let t = age / life
        let ease = 1 - pow(1 - t, 3)
        let pop = life * 0.2
        var scale = 1.0
        if age < pop {
            let x = age / pop - 1, overshoot = 1.70158
            scale = 0.55 + 0.45 * (1 + (overshoot + 1) * x * x * x + overshoot * x * x)
        }
        let opacity = age < life * style.fadeIn ? age / (life * style.fadeIn) :
            t > style.fadeOutFrom ? 1 - (t - style.fadeOutFrom) / (1 - style.fadeOutFrom) : 1
        let ground = projection.point(x: rise.position.x, y: rise.position.y)
        let world = resultScale
        var context = canvas
        context.opacity *= max(0, min(1, opacity))
        context.translateBy(x: ground.x, y: ground.y - projection.screenCellHeight * 1.4 - (20 + 72 * ease) * world.height)
        context.scaleBy(x: world.width * scale, y: world.height * scale)
        let shadow = style.damage.shadow
        var caption = context
        caption.translateBy(x: 0, y: -34)
        caption.addFilter(.shadow(color: .black, radius: 2, x: cos(.pi / 6) * 2, y: sin(.pi / 6) * 2))
        Self.raisedFont.draw("RAISED", strokeWidth: 5, fill: BattlePalette.color(0xfff3c4),
                             outline: BattlePalette.color(0x7a5b12), in: caption)
        var count = context
        count.translateBy(x: 0, y: 16)
        count.addFilter(.shadow(color: .black, radius: shadow.blur / 2,
                                x: cos(shadow.angle) * shadow.distance, y: sin(shadow.angle) * shadow.distance))
        Self.damageFont.draw("+\(rise.raised)", strokeWidth: style.damage.strokeWidth, fill: BattlePalette.color(0xffd76a),
                             outline: BattlePalette.color(0x5c4600), in: count)
    }

    private static let poisonTints: [UInt32] = [0x9be15a, 0x6fd23a, 0x4caf2e, 0xbdf06a]
    /// The browser's 64 px poison puff: a radial gradient from pale lime to transparent green.
    private static let poisonStops: [(location: CGFloat, red: Double, green: Double, blue: Double, alpha: Double)] = [
        (0, 226, 255, 188, 0.95), (0.35, 126, 226, 86, 0.7), (0.7, 60, 170, 54, 0.3), (1, 28, 120, 42, 0),
    ]

    /// The browser's spawnPoisonCloud: fourteen additive, tinted puffs billow up from the creature's feet, swelling
    /// as they rise 44 world pixels and fading over about a second of its effect clock.
    private func drawPoisonCloud(_ cloud: BattlePoisonCloud, age realAge: TimeInterval, in canvas: GraphicsContext) {
        guard realAge >= 0, realAge < BattlePoisonCloud.duration else { return }
        let age = realAge * BrowserEffectClock.effectSecondsPerSecond
        let ground = projection.point(x: cloud.position.x, y: cloud.position.y)
        let world = resultScale
        let cell = projection.screenCellWidth / max(0.001, projection.worldPointScale)
        var state = UInt64(truncatingIfNeeded: cloud.stack.id &* 7_919) &+ UInt64(max(0, cloud.start * 1_000).rounded())
        func random() -> Double {
            state &+= 0x9E37_79B9_7F4A_7C15
            var z = state
            z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
            z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
            return Double((z ^ (z >> 31)) >> 11) / Double(1 << 53)
        }
        var context = canvas
        context.blendMode = .plusLighter
        for _ in 0..<BattlePoisonCloud.particles {
            let spread = random()
            let delay = random() * 0.18
            let tint = Self.poisonTints[min(Self.poisonTints.count - 1, Int(random() * Double(Self.poisonTints.count)))]
            let x = (random() - 0.5) * cell * 0.34
            let y = (random() - 0.5) * cell * 0.34 * 0.5
            let drift = (random() - 0.5) * cell * 0.3
            let life = BattlePoisonCloud.life * (0.75 + 0.5 * spread)
            let t = (age - delay) / life
            guard t >= 0, t < 1 else { continue }
            let ease = 1 - pow(1 - t, 3)
            let rise = 44 * (0.7 + 0.7 * spread)
            let center = CGPoint(x: ground.x + (x + drift * ease) * world.width, y: ground.y - (y + rise * ease) * world.height)
            // The browser compensates the board's vertical stretch, so each puff stays round on screen.
            let radius = cell * (0.34 + 0.4 * spread) * (0.5 + 1.15 * ease) / 2 * world.width
            let tr = Double((tint >> 16) & 0xff) / 255, tg = Double((tint >> 8) & 0xff) / 255, tb = Double(tint & 0xff) / 255
            let gradient = Gradient(stops: Self.poisonStops.map { stop in
                .init(color: Color(.sRGB, red: stop.red / 255 * tr, green: stop.green / 255 * tg, blue: stop.blue / 255 * tb,
                                   opacity: stop.alpha), location: stop.location)
            })
            var puff = context
            puff.opacity = max(0, min(1, t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88)) * 0.85
            puff.fill(Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)),
                      with: .radialGradient(gradient, center: center, startRadius: 0, endRadius: radius))
        }
    }

    private func drawHealth(_ delta: Double, casualties: Int, tone: BattleCombatCue.DamageTone?, in context: GraphicsContext) {
        let healing = delta > 0
        let colors: (UInt32, UInt32) = if healing { (0x66ff99, 0x0b3d1e) }
            else if tone == .fireWall { (0xffb347, 0x5a1500) }
            else if tone == .fireShield || tone == .fireBreath { (0xffb13c, 0x7a3800) }
            else if tone == .reflection { (0xbfefff, 0x12384d) }
            else if tone == .petrifyingGaze { (0xd8d8d8, 0x5a5a5a) }
            else if tone == .chainLightning { (0xb86bff, 0x3b0a5c) }
            else if tone == .poison { (0x7be639, 0x123d0a) }
            else if tone == .lastFuse { (0xff9a48, 0x4a1208) }
            else { (0xff3333, 0x4a0000) }
        let style = Self.resultStyle
        let shadow = style.damage.shadow
        let amount = abs(delta).formatted(.number.locale(Locale(identifier: "en_US_POSIX"))
            .grouping(.never).rounded(rule: .toNearestOrAwayFromZero).precision(.fractionLength(0...2)))
        var damage = context
        damage.addFilter(.shadow(color: .black, radius: shadow.blur / 2,
                                 x: cos(shadow.angle) * shadow.distance, y: sin(shadow.angle) * shadow.distance))
        Self.damageFont.draw((healing ? "+" : "-") + amount, strokeWidth: style.damage.strokeWidth,
                             fill: BattlePalette.color(colors.0), outline: BattlePalette.color(colors.1), in: damage)
        guard casualties > 0 else { return }
        let kills = style.kills
        let icon = CGRect(x: -kills.halfSpacing - kills.iconSize / 2, y: kills.y - kills.iconSize / 2,
                          width: kills.iconSize, height: kills.iconSize)
        if let art = BattleResources.cgImage("combat_kills_skull_icon_v1") {
            context.draw(Image(decorative: art, scale: 1), in: icon)
        } else {
            context.draw(Image(systemName: "skull"), in: icon)
        }
        var count = context
        count.translateBy(x: kills.halfSpacing, y: kills.y)
        Self.killFont.draw(String(casualties), strokeWidth: kills.strokeWidth, fill: .white, outline: .black, in: count)
    }

    private struct StatusTile {
        let cue: BattleCombatCue
        let name: String
        let clip: BattleStatusEffects.Clip?
        let motion: BattleStatusEffects.FlagMotion?
        let icon: String?
        let size: CGSize
        let cell: CGFloat
        let progress: Double

        var compact: Bool { clip?.style == .beholder }
        var hasCaption: Bool { !cue.borrowedIcon && clip?.style != .borrow }
        var captionSize: CGFloat { cell * (compact ? 0.20 : 0.25) }
        var captionWidth: CGFloat { cell * (compact ? 1 : 1.9) }
        var captionHeight: CGFloat { hasCaption ? captionSize * 2.4 + cell * 0.055 : 0 }
        var layoutWidth: CGFloat {
            if compact { return cell * 1.04 }
            return max(size.width, hasCaption ? captionWidth : 0)
        }
    }

    private func statusTiles(_ row: [BattleCombatCue], cell: CGFloat, now: Date) -> [StatusTile] {
        let art = BattleStatusEffects.bundled
        return row.compactMap { cue in
            guard case let .status(name, kind) = cue.kind else { return nil }
            let clip = cue.statusClip
            let motion = cue.statusMotion
            let icon = motion == nil && clip == nil && (cue.borrowedIcon || kind == .buff || name == "Dismorale") ? art?.icons[name] : nil
            let size: CGSize
            if let motion {
                let width = cell * 1.45 * 0.9
                size = CGSize(width: width, height: width * motion.heightRatio)
            } else {
                switch clip?.style {
                case .beholder:
                    size = CGSize(width: cell, height: cell)
                case .procedural:
                    let width = cell * 1.45
                    size = CGSize(width: width, height: width * 0.82)
                case .some:
                    let width = cell * 1.45 * 0.9
                    size = CGSize(width: width, height: width)
                case nil:
                    let width = cue.borrowedIcon ? cell * 0.65 : icon == nil ? 0 : cell * 0.72
                    size = CGSize(width: width, height: width)
                }
            }
            return StatusTile(cue: cue, name: name, clip: clip, motion: motion, icon: icon, size: size,
                              cell: cell, progress: now.timeIntervalSince(cue.started) / cue.duration)
        }
    }

    private func drawStatusRow(_ tiles: [StatusTile], flag: CGPoint, viewport: CGSize, in canvas: GraphicsContext) {
        for tile in tiles {
            guard let point = layout.flanks[tile.cue.id] else { continue }
            let x = flag.x + point.x
            let y = flag.y + point.y
            let bottom = y + (tile.size.height > 0 ? tile.captionHeight + tile.size.height / 2 : tile.captionHeight / 2)
            drawStatusTile(tile, center: x, bottom: bottom, in: canvas)
        }
        let centered = tiles.filter { layout.flanks[$0.cue.id] == nil }
        let gap = Self.resultStyle.flagGap * resultScale.width
        let totalWidth = centered.reduce(0) { $0 + $1.layoutWidth } + max(0, CGFloat(centered.count - 1)) * gap
        let rowWidth = min(totalWidth, viewport.width - 8)
        guard rowWidth > 0 else { return }
        let rowStart = min(max(4, flag.x - rowWidth / 2), viewport.width - rowWidth - 4)
        let scale = min(1, rowWidth / totalWidth)
        let rowHeight = centered.map { $0.size.height + $0.captionHeight }.max() ?? 0
        let rowBottom = max(4 + rowHeight * scale, flag.y - gap)
        var rowContext = canvas
        rowContext.translateBy(x: rowStart, y: rowBottom)
        rowContext.scaleBy(x: scale, y: scale)
        var left: CGFloat = 0
        for tile in centered {
            let center = left + tile.layoutWidth / 2
            drawStatusTile(tile, center: center, bottom: 0, in: rowContext)
            left += tile.layoutWidth + gap
        }
    }

    private func drawStatusTile(_ tile: StatusTile, center: CGFloat, bottom: CGFloat, in canvas: GraphicsContext) {
        var context = canvas
        var artCenter = CGPoint(x: center, y: bottom - tile.captionHeight - tile.size.height / 2)
        var dimensions = tile.size
        if let motion = tile.motion {
            let key = MotionKey(kind: motion.kind, elapsed: tile.progress * tile.cue.duration)
            guard let frame = layout.motionFrames[key] ??
                spellRenderer.flagMotion(key.kind, elapsed: key.elapsed, reduceMotion: reduceMotion) else { return }
            // All allies rallied by one kill can share the same display list.
            layout.motionFrames[key] = frame
            var artContext = canvas
            artContext.translateBy(x: artCenter.x, y: artCenter.y)
            artContext.scaleBy(x: tile.size.width, y: tile.size.width)
            spellRenderer.draw(frame.art, in: artContext)
            context.opacity *= frame.captionOpacity
        } else if let clip = tile.clip,
           let pose = clip.sample(at: tile.progress, appearanceSpeed: BattleStatusEffects.bundled?.appearanceSpeed ?? 1.25,
                                  reducedMotion: reduceMotion) {
            context.opacity *= pose.opacity
            if let offsets = clip.registration?[pose.frame] {
                artCenter.x += offsets[0] * tile.cell / 256
                let bottomExtent = clip.registration?.map { $0[1] / 256 + $0[2] / 2 }.max() ?? 0.5
                artCenter.y += (offsets[1] / 256 + 0.5 - bottomExtent) * tile.cell
                dimensions.width *= offsets[2]
                dimensions.height *= offsets[2]
            }
            if let art = BattlefieldAtlas.frame(clip.resource, columns: clip.cols, rows: clip.rows, index: pose.frame,
                                                maxDimension: clip.pixelLimit,
                                                inBackground: !reduceMotion, combat: true) {
                draw(art, at: artCenter, size: dimensions, in: context)
            }
        } else {
            if tile.cue.borrowedIcon, let halo = BattleStatusEffects.bundled?.borrowedGraceHalo {
                let pose = halo.sample(at: reduceMotion ? 0.16 : tile.progress)
                if pose.opacity > 0 {
                    for (radius, color, opacity, width) in [
                        (pose.radius + halo.spread, halo.green, pose.opacity * 0.45, halo.stroke * 2),
                        (pose.radius, halo.gold, pose.opacity, halo.stroke),
                    ] {
                        let r = tile.cell * radius
                        let outline = Path(ellipseIn: CGRect(x: artCenter.x - r, y: artCenter.y - r, width: r * 2, height: r * 2))
                        canvas.stroke(outline, with: .color(BattlePalette.color(color).opacity(opacity)),
                                      lineWidth: tile.cell * width)
                    }
                }
            }
            let alpha = if tile.cue.borrowedIcon { min(1, tile.progress / 0.12, (1 - tile.progress) / 0.24) }
                else { min(1, tile.progress / (0.16 / 1.8 / 1.25), (1 - tile.progress) / 0.30) }
            context.opacity *= reduceMotion ? 1 : alpha
            if let icon = tile.icon.flatMap({ BattleResources.cgImage($0) }) {
                if tile.cue.borrowedIcon && !reduceMotion {
                    let scale = min(1, 0.9 + tile.progress * 0.1 / 0.16)
                    dimensions.width *= scale
                    dimensions.height *= scale
                }
                draw(icon, at: artCenter, size: dimensions, in: context)
            }
        }
        guard tile.hasCaption else { return }
        let fill = BattlePalette.color(BattleStatusEffects.captionColor(tile.name, source: tile.cue.statusSource))
        let font = Font.custom("Arial", size: tile.captionSize).weight(.bold)
        var caption = GameLocalization.text(tile.name, locale: locale)
        if let attackGain = tile.cue.attackGain {
            caption += " +\(attackGain.formatted(.number.locale(locale)))"
        }
        let lines = wrap(caption, font: font, width: tile.captionWidth, in: context)
        let artBottom = bottom - tile.captionHeight
        for (index, line) in lines.enumerated() {
            let point = CGPoint(x: center, y: artBottom + tile.cell * 0.055 + tile.captionSize * (0.6 + CGFloat(index) * 1.2))
            outlined(line, at: point, font: font, fill: fill, outline: BattlePalette.color(0x101319), in: context)
        }
    }

    private func draw(_ image: CGImage, at point: CGPoint, size: CGSize, in context: GraphicsContext) {
        context.draw(Image(decorative: image, scale: 1), in: CGRect(x: point.x - size.width / 2, y: point.y - size.height / 2,
                                                                    width: size.width, height: size.height))
    }

    private func wrap(_ name: String, font: Font, width: CGFloat, in context: GraphicsContext) -> [String] {
        let words = name.split(separator: " ").map(String.init)
        var lines: [String] = []
        var line = ""
        for word in words {
            let proposal = line.isEmpty ? word : "\(line) \(word)"
            if !line.isEmpty && context.resolve(Text(proposal).font(font)).measure(in: CGSize(width: 2000, height: 200)).width > width {
                lines.append(line)
                line = word
            } else {
                line = proposal
            }
        }
        if !line.isEmpty { lines.append(line) }
        return lines
    }

    private func outlined(_ text: String, at center: CGPoint, font: Font, fill: Color, outline: Color,
                          in context: GraphicsContext) {
        let edge = context.resolve(Text(text).font(font).foregroundStyle(outline))
        for offset in [CGPoint(x: -1, y: 0), CGPoint(x: 1, y: 0), CGPoint(x: 0, y: -1), CGPoint(x: 0, y: 1)] {
            context.draw(edge, at: CGPoint(x: center.x + offset.x, y: center.y + offset.y))
        }
        context.draw(Text(text).font(font).foregroundStyle(fill), at: center)
    }
}
