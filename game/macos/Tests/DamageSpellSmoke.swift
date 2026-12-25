import Foundation
import JavaScriptCore

extension SkirmishSmoke {
    @MainActor
    static func checkDamageSpells(_ setup: SandboxSetup, resources: URL) throws {
        func required<T>(_ value: T?, _ description: String) throws -> T {
            guard let value else { throw EngineError(message: description) }
            return value
        }
        let centre = Cell(x: 13, y: 8)
        let side = Cell(x: 13, y: 9)
        let squire = try required(setup.creatures.first { $0.name == "Squire" }, "missing the spell target")
        let wolf = try required(setup.creatures.first { $0.name == "Wolf" }, "missing the rectangular spell target")
        let right = [SandboxStack(creature: squire.id, team: .opponent, amount: squire.amount, x: centre.x, y: centre.y),
                     SandboxStack(creature: wolf.id, team: .opponent, amount: wolf.amount, x: side.x, y: side.y)]

        func armed(_ spell: BattleDamageSpell, with name: String, enemies: [SandboxStack]) throws -> (NativeBattle, BattleView) {
            let caster = try required(setup.creatures.first { $0.name == name }, "missing \(name)")
            let stack = SandboxStack(creature: caster.id, team: .player, amount: caster.amount, x: 3, y: 8)
            let battle = try setup.makeBattle(map: .normal, stacks: [stack] + enemies, automated: [], resources: resources)
            try require(battle.ready(), "could not start the \(spell.rawValue) fixture")
            var view = try battle.view()
            for _ in 0..<8 where view.activeStack?.name != name {
                try require(battle.perform(.endTurn), "could not reach the \(spell.rawValue) caster")
                view = try battle.view()
            }
            let card = try required(view.spells.first { $0.name == spell.rawValue && $0.available }, "missing \(spell.rawValue)")
            try require(battle.chooseSpell(card.id), "could not arm \(spell.rawValue)")
            return (battle, try battle.view())
        }

        let (ring, preparedRing) = try armed(.ringOfFire, with: "Magic Dragon", enemies: right)
        let ringCentre = try required(preparedRing.stacks.first { $0.anchor == centre }, "missing the spared Ring of Fire target")
        let ringAim = try required(preparedRing.spellTargets?.first { $0.target == ringCentre.id }, "Ring of Fire had no legal aim")
        let neighbor = try required(preparedRing.stacks.first { $0.anchor == side }, "missing the Ring of Fire neighbor")
        try require(ringAim.spared && ringAim.damage == nil && ringAim.footprint?.count == 8 &&
                    ringAim.footprint?.contains(centre) == false && ringAim.secondary.map(\.target) == [neighbor.id],
                    "Ring of Fire targeted its spared centre or duplicated the Wolf")
        try require(SandboxCursorMode.resolve(at: nil, in: preparedRing, spellTarget: ringAim) == .magic &&
                    ring.choose(centre), "the painted spell target disagreed with the click")
        let afterRing = try ring.view()
        try require(afterRing.moments.first?.hurt == [neighbor.id], "Ring of Fire damaged someone outside its preview")

        // Whirlpool breaks open under the whole chained creature as the cast pose begins, and the pool lasts exactly as
        // long as the status. Teams alternate and the Wolf's next, skipped turn consumes the lock, so the faster Wolf
        // opens the lap and a distant Arbalester waits after the cast. No Squire stands by: its Arcane Ward could
        // resist the lock.
        let poolCaster = try required(setup.creatures.first { $0.name == "Magic Dragon" }, "missing the Whirlpool caster")
        let laggard = try required(setup.creatures.first { $0.name == "Arbalester" }, "missing the waiting opponent")
        let whirlpool = try setup.makeBattle(map: .normal, stacks: [
            SandboxStack(creature: poolCaster.id, team: .player, amount: poolCaster.amount, x: 3, y: 8),
            SandboxStack(creature: wolf.id, team: .opponent, amount: wolf.amount, x: side.x, y: side.y),
            SandboxStack(creature: laggard.id, team: .opponent, amount: laggard.amount, x: 14, y: 2),
        ], automated: [], resources: resources)
        try require(whirlpool.ready(), "could not start the Whirlpool fixture")
        var poolTurn = try whirlpool.view()
        for _ in 0..<8 where poolTurn.activeStack?.name != poolCaster.name {
            try require(whirlpool.perform(.endTurn), "could not reach the Whirlpool caster")
            poolTurn = try whirlpool.view()
        }
        let poolCard = try required(poolTurn.spells.first { $0.name == "Whirlpool" && $0.available }, "missing Whirlpool")
        try require(whirlpool.chooseSpell(poolCard.id), "could not arm Whirlpool")
        let armedPool = try whirlpool.view()
        let chainedWolf = try required(armedPool.stacks.first { $0.anchor == side }, "missing the Whirlpool target")
        try require(whirlpool.choose(side), "the engine refused Whirlpool")
        let chained = try whirlpool.view()
        let pool = BattlePlayback(moments: chained.moments, previous: armedPool, next: chained)
        let splash = try required(pool.whirlpools.first, "Whirlpool scheduled no splash")
        let poolCast = try required(pool.actions.first { $0.moment.spell == "Whirlpool" }, "missing the Whirlpool cast")
        try require(pool.whirlpools.count == 1 && splash.victim == chainedWolf.id && splash.start == poolCast.moveEnd &&
                    splash.center == BattlefieldProjection.logicalCenter(chainedWolf.cells) &&
                    splash.width == chainedWolf.footprint.width && splash.height == chainedWolf.footprint.height &&
                    abs(splash.ends - splash.start - 1.65) < 0.001,
                    "the water must break open under the whole chained creature as the cast pose begins")
        let heldWolf = try required(chained.stacks.first { $0.id == chainedWolf.id }, "the chained Wolf vanished")
        try require(!pool.isHeldByWhirlpool(heldWolf, elapsed: splash.start - 0.001, reducedMotion: false) &&
                    [splash.start, poolCast.impact - 0.001, pool.duration, pool.duration + 60].allSatisfy {
                        pool.isHeldByWhirlpool(heldWolf, elapsed: $0, reducedMotion: false)
                    } && pool.isHeldByWhirlpool(heldWolf, elapsed: 0, reducedMotion: true),
                    "the pool must hold the Wolf from the cast on, without a gap before the status shows")
        var last = chained, freed = chained
        func lock(_ view: BattleView) -> Bool {
            view.stacks.contains { $0.id == heldWolf.id && $0.statuses.contains { $0.name == "Whirlpool" } }
        }
        for _ in 0..<6 where lock(freed) {
            try require(whirlpool.perform(.endTurn), "could not play the Whirlpool lap out")
            (last, freed) = (freed, try whirlpool.view())
        }
        let freeWolf = try required(freed.stacks.first { $0.id == heldWolf.id }, "the freed Wolf vanished")
        let release = BattlePlayback(moments: freed.moments, previous: last, next: freed)
        try require(lock(last) && !lock(freed) &&
                    !release.isHeldByWhirlpool(freeWolf, elapsed: release.duration, reducedMotion: false) &&
                    !release.isHeldByWhirlpool(freeWolf, elapsed: 0, reducedMotion: true),
                    "the pool must let the Wolf go when its status ends")

        let meteors: [(BattleDamageSpell, String, Cell, Int)] = [
            (.meteorShower, "Magic Dragon", centre, 3),
            (.meteorite, "Battle Mage", Cell(x: 12, y: 8), 2),
        ]
        for (spell, mage, anchor, width) in meteors {
            let (battle, before) = try armed(spell, with: mage, enemies: right)
            let aim = try required(before.meteorAims?.first { $0.anchor == anchor }, "missing \(spell.rawValue) footprint")
            let empty = Cell(x: 2, y: 3), edge = Cell(x: 15, y: 8)
            try require(aim.footprint.count == width * width && aim.hits.count == 2 && Set(aim.hits.map(\.target)).count == 2 &&
                        !before.spellCells.contains(empty) && !before.spellCells.contains(edge) && !battle.choose(empty),
                        "\(spell.rawValue) promised a clipped or empty drop, or counted one unit twice")
            try require(try battle.view() == before && battle.choose(anchor), "the legal meteor footprint did not commit")
            let after = try battle.view()
            let moment = try required(after.moments.first { $0.kind == .spell }, "the meteor cast was not recorded")
            try require(moment.spellArea == aim.footprint && Set(moment.hurt ?? []) == Set(aim.hits.map(\.target)),
                        "the meteor affected cells or creatures outside its preview")
            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            try require(playback.actions.first?.damageCast?.area == aim.footprint &&
                        playback.actions.first?.damageCast?.spell == spell,
                        "the meteor animation lost its confirmed target geometry")
        }

        let screen = right[0]
        let rear = SandboxStack(creature: squire.id, team: .opponent, amount: squire.amount, x: 14, y: centre.y)
        let (lightning, lit) = try armed(.lightningStrike, with: "Magic Dragon", enemies: [screen, rear])
        let rearStack = try required(lit.stacks.first { $0.anchor == rear.anchor }, "missing screened Lightning Strike target")
        let bolt = try required(lit.spellTargets?.first { $0.target == rearStack.id }, "a creature blocked Lightning Strike")
        try require(bolt.primary == rearStack.id && lightning.choose(rear.anchor), "lightning struck the wrong creature")
        let struck = try lightning.view()
        let sequence = BattlePlayback(moments: struck.moments, previous: lit, next: struck)
        let arc = try required(sequence.actions.first?.damageCast, "Lightning Strike did not schedule its bolt")
        try require(arc.spell == .lightningStrike && arc.target?.id == rearStack.id && arc.impact > arc.start &&
                    sequence.reactions[rearStack.id]?.first?.start == arc.impact, "lightning damage and reaction missed the bolt")

        let dragon = try required(setup.creatures.first { $0.name == "Magic Dragon" }, "missing the mirror holder")
        let mirror = SandboxStack(creature: dragon.id, team: .opponent, amount: dragon.amount, x: centre.x, y: centre.y)
        let (reflect, beforeReflect) = try armed(.fireStrike, with: "Battle Mage", enemies: [mirror])
        let mirrorHolder = try required(beforeReflect.stacks.first { $0.team == .opponent }, "the mirror holder did not deploy")
        try require(reflect.choose(centre), "Fire Strike could not reach Magic Reflection")
        let reflected = try reflect.view()
        let reflection = BattlePlayback(moments: reflected.moments, previous: beforeReflect, next: reflected)
        let caster = try required(beforeReflect.activeStack, "missing the caster taking the reflection")
        let cast = try required(reflection.actions.first?.damageCast, "the reflected spell lost its flight")
        let returnTime = cast.impact + BattleDamageCast.mirrorDuration
        let casterHit = try required(reflection.reactions[caster.id]?.first, "the caster did not react to the return")
        let number = try required(reflection.combatCues.first { $0.stack.id == caster.id && $0.damageTone == .reflection },
                                  "the caster's reflected damage was not displayed")
        try require(reflected.moments.first?.mirrorSources == [mirrorHolder.id] && casterHit.start == returnTime &&
                    casterHit.action == .hit && number.started == reflection.started.addingTimeInterval(returnTime) &&
                    reflection.pose(for: caster, elapsed: cast.impact, idleTime: 0, fallen: false).action != .hit &&
                    reflection.pose(for: caster, elapsed: returnTime, idleTime: 0, fallen: false).action == .hit,
                    "the caster's damage and hit animation missed the returning shard")
        let projection = try required(BattlefieldProjection.worldUnits, "missing the board projection for reflected recoil")
        let recoil = reflection.reflectedHitOffset(for: caster, at: returnTime,
                                                   position: BattlefieldProjection.logicalCenter(caster.cells), projection: projection)
        try require(recoil.width < 0, "the reflected hit fallback did not recoil away from the mirror")

        let loss = try required(reflected.moments.first?.healthChanges?.first { $0.target == caster.id },
                                "missing the recorded reflected health loss")
        var exchange = Moment(kind: .melee, actor: caster.id, target: mirrorHolder.id, aim: nil, aimSide: nil,
                              spell: nil, route: [], hurt: [caster.id], healthChanges: [loss], statusApplications: nil)
        exchange.counterattack = .init(actor: mirrorHolder.id, target: caster.id, spent: true)
        exchange.mirrorHits = [.init(source: mirrorHolder.id, target: caster.id, damage: -loss.delta,
                                     casualties: loss.casualties, lethal: false)]
        let returned = BattlePlayback(moments: [exchange], previous: beforeReflect, next: reflected)
        let returnedHit = try required(returned.reactions[caster.id]?.first, "Magic Mirror missed a striker still in an exchange")
        let returnedNumbers = returned.combatCues.filter { $0.stack.id == caster.id && $0.damageTone == nil }
        try require(returnedHit.action == .hit && returnedHit.reflectedFrom != nil && returnedNumbers.count == 1 &&
                    returnedNumbers[0].started == returned.started.addingTimeInterval(returnedHit.start),
                    "the ability return needs one hit and one synchronized damage number")
        try checkFireforgedMirror(setup, resources: resources)
        try checkFireShield(setup, resources: resources)
        try checkSharedSpellEffects(resources)
    }

    @MainActor
    private static func checkFireShield(_ setup: SandboxSetup, resources: URL) throws {
        let configurator = try SandboxLoadoutEngine(resources: resources)
        let placement = SandboxAugment.placement.rawValue
        let extended = SandboxLoadout(augments: [placement: configurator.options.augmentLevels[placement, default: 0]])

        func exchange(_ attacker: String, _ attackers: Int, _ defender: String, _ defenders: Int) throws -> (BattleView, BattleView) {
            let left = try setup.creatures.first { $0.name == attacker }.unwrap("missing \(attacker)")
            let right = try setup.creatures.first { $0.name == defender }.unwrap("missing \(defender)")
            let stacks = [SandboxStack(creature: left.id, team: .player, amount: attackers, x: 5, y: 8),
                          SandboxStack(creature: right.id, team: .opponent, amount: defenders, x: 11, y: 8)]
            let (battle, _) = try configurator.prepare(map: .normal, stacks: stacks, catalogue: setup.creatures,
                                                       loadouts: [.player: extended, .opponent: extended], automated: [])
            try require(battle.ready(), "could not start the Fire Shield fixture")
            for _ in 0..<8 {
                let before = try battle.view()
                if before.activeStack?.team == .player {
                    let target = try before.stacks.first { $0.team == .opponent }.unwrap("missing the Fire Shield defender")
                    if let angle = before.attackOptions.first(where: { $0.target == target.id })?.angles.first {
                        try require(battle.attack(target.id, from: angle), "the Fire Shield melee attack was refused")
                        return (before, try battle.view())
                    }
                    let approach = try before.moves.max { $0.x < $1.x }.unwrap("no approach for the Fire Shield fixture")
                    try require(battle.choose(approach), "could not approach the Fire Shield defender")
                } else {
                    try require(battle.perform(.endTurn), "could not reach the Fire Shield attacker's turn")
                }
            }
            throw EngineError(message: "the Fire Shield fixture never reached melee range")
        }

        for (attacker, attackers, defender, defenders, returns, fatalExchange) in [
            ("Wolf", 90, "Efreet", 15, 2, false), ("Efreet", 8, "Squire", 120, 1, false),
            ("Efreet", 50, "Squire", 24, 1, true), ("Black Dragon", 4, "Efreet", 18, 0, false),
        ] {
            let (before, after) = try exchange(attacker, attackers, defender, defenders)
            let owner = try before.stacks.first { $0.name == "Efreet" }.unwrap("missing the shield owner")
            let victim = try before.stacks.first { $0.id != owner.id }.unwrap("missing the burned stack")
            let victimAtRest = after.stacks.first { $0.id == victim.id } ?? victim
            let strikes = after.moments.flatMap(\.playbackMoments).filter { $0.kind == .melee }
            let hits = strikes.flatMap { $0.fireShieldHits ?? [] }
            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            let burns = playback.fireShieldImpacts
            let numbers = playback.combatCues.filter { $0.damageTone == .fireShield }
            try require(hits.count == returns && burns.count == returns && numbers.count == returns,
                        "\(attacker)'s exchange with \(defender) produced \(hits.count) hits and \(burns.count) bursts, expected \(returns)")
            guard returns > 0 else { continue }
            try require(strikes.allSatisfy { $0.fireShieldHits?.count == 1 } &&
                        strikes.first?.counterattack?.spent == true,
                        "each accepted hit or response should carry its own reflection")
            let swings = playback.actions.filter { $0.counterattack == nil && $0.moment.kind == .melee }
            let firstResponse = try playback.actions.first { $0.counterattack != nil }.unwrap("missing the shield exchange's reply")
            let starts = zip(swings, burns).map { swing, burn in burn.start - swing.completesAt }
            try require(starts.allSatisfy { $0 >= 0.279 } && burns[0].start >= firstResponse.completesAt + 0.279,
                        "the burn began before the response had finished and the reflection delay had elapsed")
            var lostToShield = 0
            var expectedDamage = 0.0
            for (index, hit) in hits.enumerated() {
                let burn = burns[index]
                let cue = numbers[index]
                let damage = try (strikes[index].healthChanges?.first { $0.target == victim.id }).unwrap("missing the struck stack's HP")
                let countBefore = playback.amount(for: victim, elapsed: burn.start.nextDown, reducedMotion: false)
                try require(hit.source == owner.id && hit.target == victim.id && hit.damage > 0 &&
                            burn.target.id == victim.id && burn.position == playback.logicalPosition(victimAtRest, at: burn.start),
                            "the reflection must ignite the actual striker where its swing ended")
                guard case let .health(delta, casualties) = cue.kind else {
                    throw EngineError(message: "the Fire Shield cue did not carry damage")
                }
                try require(delta == -hit.damage && casualties == hit.casualties &&
                            cue.started == playback.started.addingTimeInterval(burn.start) &&
                            playback.amount(for: victim, elapsed: burn.start, reducedMotion: false) == countBefore - hit.casualties,
                            "the burn, damage number and casualties must share one contact")
                expectedDamage += damage.delta
                let shownDamage = playback.combatCues.filter { $0.stack.id == victim.id && $0.started <= cue.started }.reduce(0.0) {
                    if case let .health(delta, _) = $1.kind { return $0 + delta }
                    return $0
                }
                try require(abs(shownDamage - expectedDamage) < 0.001, "reflected damage was counted again with the ordinary melee hit")
                lostToShield += hit.casualties
                if Bundle.main.url(forResource: "animations", withExtension: "json") != nil {
                    let cast = try (playback.reactions[owner.id]?.first { $0.start == burn.start && $0.action == .cast })
                        .unwrap("the authored Efreet cast did not start with the burn")
                    let pose = playback.pose(for: owner, elapsed: burn.start, idleTime: 0, fallen: false)
                    try require(pose.action == .cast && CreatureAnimation.frame(owner.name, pose: pose)?.action == .cast &&
                                (index + 1 == swings.count || swings[index + 1].start >= cast.end),
                                "the Efreet's Fire Shield cast was missing or interrupted by the next swing")
                }
            }
            try require(lostToShield > 0, "the fixture never exercised reflected casualties")
            if fatalExchange {
                try require(after.stacks.allSatisfy { $0.id != victim.id } && hits.allSatisfy { !$0.lethal } &&
                            playback.reactions[victim.id]?.first { $0.action == .death }?.start == burns.last?.start,
                            "a stack killed by the combined blow and reflection must fall with its last visible casualties")
            }
        }
    }

    @MainActor
    private static func checkFireforgedMirror(_ setup: SandboxSetup, resources: URL) throws {
        let mage = try setup.creatures.first { $0.name == "Wandering Mage" }.unwrap("missing Wandering Mage")
        let archer = try setup.creatures.first { $0.name == "Elf" }.unwrap("missing the Double Shot Elf")
        let ogre = try setup.creatures.first { $0.name == "Ogre Mage" }.unwrap("missing Ogre Mage")
        let archerCell = Cell(x: 3, y: 9), mirrorCell = Cell(x: 13, y: 9)
        let battle = try setup.makeBattle(map: .normal, stacks: [
            SandboxStack(creature: mage.id, team: .player, amount: mage.amount, x: 3, y: 7),
            SandboxStack(creature: archer.id, team: .player, amount: 48, x: archerCell.x, y: archerCell.y),
            SandboxStack(creature: ogre.id, team: .opponent, amount: 100, x: mirrorCell.x, y: mirrorCell.y),
        ], automated: [], resources: resources)
        try require(battle.ready(), "could not start the Fireforged Mirror fixture")
        var sword = false, mirror = false
        for _ in 0..<12 {
            let view = try battle.view()
            if view.activeStack?.name == mage.name && !sword {
                let card = try view.spells.first { $0.name == "Fireforged Sword" && $0.available }.unwrap("no Fireforged Sword")
                try require(battle.chooseSpell(card.id) && battle.choose(archerCell), "could not enchant the archer")
                sword = true
            } else if view.activeStack?.name == ogre.name && !mirror {
                let card = try view.spells.first { $0.name == "Magic Mirror" && $0.available }.unwrap("no Magic Mirror")
                try require(battle.chooseSpell(card.id) && battle.choose(mirrorCell), "could not cast Magic Mirror")
                mirror = true
            } else if let shooter = view.activeStack, shooter.name == archer.name, sword && mirror {
                let holder = try view.stacks.first { $0.name == ogre.name }.unwrap("missing the Magic Mirror holder")
                let aim = try view.attackOptions.first { $0.target == holder.id }.unwrap("no aim at the Magic Mirror holder")
                let angle = try aim.angles.first { $0.range != nil }.unwrap("no ranged attack at the Magic Mirror holder")
                try require(battle.attack(holder.id, from: angle), "could not fire the enchanted shot")
                let after = try battle.view()
                let hit = try after.moments.flatMap { $0.mirrorHits ?? [] }.first.unwrap("no recorded Fireforged Sword return")
                try require(hit.source == holder.id && hit.target == shooter.id && hit.damage > 0,
                            "Fireforged Sword returned damage to the wrong stack")
                let playback = BattlePlayback(moments: after.moments, previous: view, next: after)
                let shots = playback.actions.filter { $0.moment.kind == .shot && $0.moment.actor == shooter.id }
                try require(shots.count == 2 && playback.swordImpacts.map(\.start) == shots.map(\.impact) &&
                            playback.swordImpacts.allSatisfy { $0.target.id == holder.id },
                            "Double Shot burn times \(playback.swordImpacts.map(\.start)) missed contacts \(shots.map(\.impact))")
                return
            } else {
                try require(battle.perform(.endTurn), "could not advance to the Magic Mirror return")
            }
        }
        throw EngineError(message: "the archer never reached a turn with both effects active")
    }

    @MainActor
    static func checkThunderbirdLightning(_ setup: SandboxSetup, resources: URL) throws {
        let bird = try setup.creatures.first { $0.name == "Thunderbird" }.unwrap("missing Thunderbird")
        let mermaid = try setup.creatures.first { $0.name == "Mermaid" }.unwrap("missing Mermaid")
        let hydra = try setup.creatures.first { $0.name == "Hydra" }.unwrap("missing Hydra")
        let config = try SandboxLoadoutEngine(resources: resources)
        let placement = SandboxAugment.placement.rawValue
        let loadout = SandboxLoadout(augments: [placement: config.options.augmentLevels[placement, default: 0]])
        let scenarios = [(mermaid, 6, 160, false, false), (mermaid, 6, 1, true, false),
                         (hydra, 6, 3, false, false), (hydra, 24, 1, true, false),
                         (hydra, 6, 20, false, true)]
        for (defender, birds, amount, lethal, devours) in scenarios {
            let cell = Cell(x: 11, y: 8)
            let neighbors = lethal ? [] : [SandboxStack(creature: mermaid.id, team: .opponent, amount: 100, x: 11, y: 9)]
            let stacks = [SandboxStack(creature: bird.id, team: .player, amount: birds, x: 5, y: 8),
                          SandboxStack(creature: defender.id, team: .opponent, amount: amount, x: cell.x, y: cell.y)] + neighbors
            let (battle, _) = try config.prepare(map: .normal, stacks: stacks, catalogue: setup.creatures,
                                                 loadouts: [.player: loadout, .opponent: loadout], automated: [])
            try require(battle.ready(), "could not start the \(defender.name) shield fixture")
            let before = try battle.view()
            let target = try before.stacks.first { $0.anchor == cell }.unwrap("missing shielded target")
            let shield = defender.id == mermaid.id ? target.hasWaterShield : target.hasEmberCovenant
            try require(before.activeStack?.name == bird.name && shield && before.attacks.contains(target.id),
                        "Thunderbird could not target shielded \(defender.name)")
            try require(battle.choose(cell), "Thunderbird could not strike \(defender.name)")
            let after = try battle.view()
            let hits = after.moments.flatMap(\.playbackMoments).flatMap { $0.lightningHits ?? [] }
            let primary = try hits.first.unwrap("missing Chain Lightning after \(defender.name)'s shield")
            let remaining = after.stacks.first { $0.id == target.id }
            let recovery = primary.damage + (remaining?.cumulativeHealth ?? 0) - target.cumulativeHealth
            try require(primary.source == before.active && primary.target == target.id && primary.damage > 0 &&
                        primary.lethal == lethal && (devours ? recovery > 0 : abs(recovery) < 0.001),
                        "Chain Lightning did not account for the damage after \(defender.name)'s shield")

            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            let opening = try playback.actions.first { $0.moment.target == target.id }.unwrap("missing the absorbed attack")
            let chain = try playback.chainLightning.first.unwrap("missing the visual Chain Lightning")
            let contact = playback.started.addingTimeInterval(chain.impact(at: 0))
            let shieldImpact = defender.id == mermaid.id
                ? playback.waterShieldBreaks.first { $0.stack.id == target.id }?.started
                : playback.covenantAbsorbs[target.id]
            let results = playback.combatCues.filter { cue in
                if case .health = cue.kind { return cue.stack.id == target.id }
                return false
            }
            let bolt = results.first { $0.damageTone == .chainLightning }
            try require(shieldImpact == playback.started.addingTimeInterval(opening.impact) &&
                        chain.start >= opening.actionEnd && bolt?.started == contact &&
                        results.count == (devours ? 2 : 1) &&
                        chain.targets.map { $0.stack.id } == hits.map(\.target),
                        "the shield and lightning on \(defender.name) did not play as separate impacts")
            if lethal {
                try require(playback.reactions[target.id]?.first?.start == chain.impact(at: 0) && chain.ends > chain.impact(at: 0),
                            "a lightning kill interrupted the shield impact or cut off the bolt")
            } else {
                let bounce = try hits.dropFirst().first.unwrap("missing the bounce onto the next Mermaid")
                let secondImpact = playback.started.addingTimeInterval(chain.impact(at: 1))
                try require(bounce.shield == .water && bounce.damage == 0 &&
                            playback.waterShieldBreaks.first { $0.stack.id == bounce.target }?.started == secondImpact,
                            "the second Mermaid's shield must break when the lightning reaches her")
                if devours {
                    let heal = try results.first { $0.damageTone == nil }.unwrap("missing Hydra’s Devour Essence recovery")
                    guard case let .health(restored, casualties) = heal.kind else {
                        throw EngineError(message: "Hydra’s recovery lost its health cue")
                    }
                    try require(heal.started >= secondImpact && abs(restored - recovery) < 0.001 && casualties == 0,
                                "Hydra’s recovery led the lightning damage")
                }
            }
        }
    }

    @MainActor
    static func checkZenaBrutality(_ setup: SandboxSetup, resources: URL) throws {
        let zena = try setup.creatures.first { $0.name == "Zena" }.unwrap("missing Zena")
        let squire = try setup.creatures.first { $0.name == "Squire" }.unwrap("missing Zena’s target")
        let thrower = SandboxStack(creature: zena.id, team: .player, amount: 50, x: 3, y: 8)
        let opponents = [(8, 1), (6, 1), (4, 500)].map { y, amount in
            SandboxStack(creature: squire.id, team: .opponent, amount: amount, x: 12, y: Int32(y))
        }
        let engine = try setup.makeBattle(map: .normal, stacks: [thrower] + opponents, automated: [], resources: resources)
        try require(engine.ready(), "could not start Zena’s brutality fixture")
        var before = try engine.view()
        for _ in opponents where before.activeStack?.name != zena.name {
            try require(engine.perform(.endTurn), "could not reach Zena’s turn")
            before = try engine.view()
        }
        let victims = try opponents.map { opponent in
            try before.stacks.first { $0.anchor == opponent.anchor }.unwrap("missing a Chakram target")
        }
        try require(before.activeStack?.name == zena.name && engine.choose(opponents[0].anchor),
                    "could not start Zena’s lethal throw")
        let after = try engine.view()
        let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
        let flight = try playback.actions.compactMap(\.chakram).first.unwrap("missing the lethal Chakram flight")
        try require(playback.chakramWounds.map { $0.stack.id } == victims.map(\.id) &&
                    playback.chakramWounds.map(\.start) == flight.impacts.map(\.time),
                    "blood and slash effects must follow each actual Chakram contact, including a surviving target")
        try require(Set(playback.zenaDeaths.map { $0.stack.id }) == Set(victims.prefix(2).map(\.id)),
                    "Zena must sever both lethal Chakram targets and leave the wounded survivor intact")
        for death in playback.zenaDeaths {
            let contact = try flight.impacts.first { $0.contact.target == death.stack.id }.unwrap("missing the lethal contact")
            try require(death.impact == playback.started.addingTimeInterval(contact.time) && death.started == death.impact &&
                        contact.point.victim == death.stack.id && death.endsAt > death.started,
                        "Zena’s death effect or projectile aim was detached from the hit")
        }
        let route = [CGPoint(x: 20, y: 10), CGPoint(x: 40, y: 10), CGPoint(x: 60, y: 10)]
        let adjusted = BattleChakram.alignBridge(route, from: CGPoint(x: 20, y: 2), to: CGPoint(x: 60, y: -6))
        try require(flight.bridges.count == 2 && adjusted == [CGPoint(x: 20, y: 2), CGPoint(x: 40, y: -2), CGPoint(x: 60, y: -6)],
                    "the ricochet stepped back to the ground between its neck contacts")
        let next = BattlePlayback(previous: after, next: after, priorZenaDeaths: playback.zenaDeaths)
        try require(next.zenaDeaths.map(\.started) == playback.zenaDeaths.map(\.started) &&
                    next.zenaDeaths.map(\.motionSeed) == playback.zenaDeaths.map(\.motionSeed) &&
                    BattlePlayback(priorZenaDeaths: playback.zenaDeaths).zenaDeaths.isEmpty,
                    "Zena's death motion restarted on turn handoff or leaked across battles")

        let rules = try BattleZenaDeath.rules.unwrap("missing the shared Zena rules")
        let cut = try rules.cuts[squire.name].unwrap("missing the authored Squire cut")
        let js = try JSContext().unwrap("could not create Zena’s renderer context")
        js.evaluateScript(try String(contentsOf: resources.appendingPathComponent("damage-spells.js"), encoding: .utf8))
        let checks = js.evaluateScript("""
            (() => {
                const sample = (age, seed = 1847) => hocSpellEffects.sampleZenaBrutality("Squire", age, 80, -180, 0.9, 60, 1, 0, seed);
                const contact = sample(0);
                const falling = sample(0.28);
                const settled = sample(2);
                const slash = contact.slash;
                const seamX = slash[13] + (slash[15] - slash[13]) * (0.43 / 0.81);
                const seamY = slash[14] + (slash[16] - slash[14]) * (0.43 / 0.81);
                return contact.outline.length === 16 && contact.head.x === contact.headStart.x &&
                    Math.abs(seamX - (\(cut.x) - 0.5) * 80) < 0.001 &&
                    Math.abs(seamY - (\(cut.y) - 0.9) * -180) < 0.001 &&
                    Math.abs(falling.body.rotation) > 0 && Math.abs(falling.head.rotation) > 0 && falling.head.x > contact.head.x &&
                    falling.ink.includes(0xa10e24) && settled.body.alpha === 0 &&
                    settled.ground.includes(0x4b0715) && settled.alpha > 0 &&
                    sample(-0.001) === null && sample(\(rules.life)) === null;
            })()
            """)
        try require(checks?.toBool() == true, "the Mac bundle lost the web neck seam, head motion, blood or effect lifetime")
        let variation = js.evaluateScript("""
            (() => {
                const at = (age, seed, scale = 1) => hocSpellEffects.sampleZenaBrutality("Squire", age, 80 * scale, -180 * scale, 0.9, 60 * scale, 1, 0, seed);
                const first = at(1.5, 3);
                const second = at(1.5, 17625);
                const repeated = at(1.5, 3);
                const resized = at(1.5, 3, 2);
                return first.head.x !== second.head.x && first.head.y !== second.head.y &&
                    first.body.x !== second.body.x && first.body.rotation !== second.body.rotation &&
                    first.head.x === repeated.head.x && first.head.rotation === repeated.head.rotation &&
                    first.body.x === repeated.body.x && first.body.rotation === repeated.body.rotation &&
                    Math.abs(resized.head.x - first.head.x * 2) < 0.00001 &&
                    Math.abs(resized.head.y - first.head.y * 2) < 0.00001 &&
                    resized.body.rotation === first.body.rotation;
            })()
            """)
        try require(variation?.toBool() == true, "the Mac renderer must retain distinct, stable motion for each death")
        let wound = js.evaluateScript("""
            (() => {
                const fx = hocSpellEffects;
                fx.begin({kind: 'Chakram Wound', start: 100, size: 96, scale: {x: 0.7, y: 0.5}, from: {x: 7, y: 0}, to: {x: 40, y: 20}});
                const layer = (frame) => fx.render(frame).layers.find((part) => part.depth === 5020)?.commands;
                const contact = layer(100);
                const bleeding = layer(550);
                return contact?.includes(0x8a0000) && bleeding?.includes(0xe00000) &&
                    bleeding.includes(0x300000) && layer(3600) === undefined;
            })()
            """)
        try require(wound?.toBool() == true, "the native Chakram hit lost its blood mist, wound, or expiry")
    }

    @MainActor
    private static func checkSharedSpellEffects(_ resources: URL) throws {
        guard let js = JSContext() else { throw EngineError(message: "could not create the native renderer context") }
        js.evaluateScript(try String(contentsOf: resources.appendingPathComponent("damage-spells.js"), encoding: .utf8))
        js.evaluateScript("""
            globalThis.testSpellEffects = async () => {
                const fx = hocSpellEffects;
                const from = {x: 100, y: -310}, to = {x: 480, y: -300};
                const ground = {center: to, width: 44, height: 31};
                const area = {center: to, width: 132, height: 93};
                const casts = [
                    ["Fire Strike", 390], ["Fireball", 400], ["Lightning Strike", 65],
                    ["Ring of Fire", 285], ["Meteor Shower", 440], ["Meteorite", 440], ["Fireforged Sword Impact", 90],
                ];
                for (const [kind, when] of casts) {
                    fx.clear();
                    await fx.begin({kind, start: 0, size: 44, from, to, ground, area, cells: [ground], flight: 490});
                    const frame = fx.render(when);
                    if (!frame.layers.some(layer => layer.commands.length > 0)) return kind;
                    if (fx.render(3500).layers.some(layer => layer.commands.length > 0)) return kind + ' did not expire';
                }
                fx.clear();
                await fx.begin({kind: 'Fire Shield', start: 100, size: 44, to});
                const shield = when => fx.render(when).layers.find(layer => layer.depth >= 5000)?.commands;
                // The burn ages on the browser's quarter-speed effect clock: its 1.42 s last 5.7 real ones.
                if (shield(99)?.length || !shield(125)?.includes(0xfff0c0) ||
                    !shield(1500)?.includes(0x4a423c) || !shield(2500)?.length || shield(5900)?.length)
                    return 'Fire Shield lost its flash, smoke, foreground, effect clock or expiry';
                fx.clear();
                const fuseCast = (kind, start, at) => fx.begin({kind, start, size: 44, from: to, to: at, cellWidth: 44, cellHeight: 31});
                await fuseCast('Last Fuse', 100, to);
                await fuseCast('Last Fuse Hit', 100, {x: 540, y: -300});
                const fuse = when => fx.render(when).layers.find(layer => layer.depth === 4555)?.commands;
                // The browser ages the blast on its quarter-speed effect clock: 1.45 s of it last 5.8 s.
                if (!fuse(100)?.includes(0xffefd1) || !fuse(700)?.includes(0x460b19) || !fuse(5850)?.length ||
                    fuse(5950)?.length)
                    return 'Last Fuse lost its flash, flesh or expiry';
                await fuseCast('Last Fuse', 9000, to);
                if (!fuse(9000)?.includes(0xffefd1)) return 'an idle gap skipped the Last Fuse blast';
                fx.clear();
                await fx.begin({kind: 'Chain Lightning', start: 100, size: 44, targets: [from, to]});
                const bolt = when => fx.render(when).layers.some(layer => layer.commands.length > 0);
                if (bolt(134) || !bolt(136) || !bolt(450) || bolt(566)) return 'Chain Lightning timing';
                fx.clear();
                fx.setWalls([{x: 3, y: 5, l: 2, world: {x: 192, y: -360, width: 42, height: 28}}], 44);
                fx.render(0);
                const walls = fx.render(320).layers;
                if (!walls.some(layer => layer.depth > 4000 && layer.depth < 5000 && layer.commands.length > 1000))
                    return 'Fire Wall failed to produce depth-sorted particles';
                fx.setWalls([], 44);
                if (fx.render(900).layers.some(layer => layer.commands.length > 0)) return 'Fire Wall did not expire';
                await fx.begin({kind: 'Fire Wall Crossing', start: 900, size: 44, flying: true, moveDuration: 0.5, actor: 7,
                    crossings: [{cell: {x: 3,y: 5}, center: {x: 192,y: -360}}]});
                if (fx.render(1200).layers.some(layer => layer.commands.length > 0)) return 'Fire Wall flared before landing';
                if (!fx.render(1450).layers.some(layer => layer.commands.length > 0)) return 'Fire Wall missed the landing';
                const afterburn = fx.render(1700, {7: {x: 400, y: -320}}).layers.flatMap(layer =>
                    Array.from(layer.commands).filter((_, index) => index % 17 === 9));
                if (!afterburn.includes(400)) return 'Fire Wall afterburn lost its moving stack';
                fx.setWalls([{x: 3, y: 5, l: 2, world: {x: 192, y: -360, depthY: -1140, width: 42, height: 28}}], 44, 8000);
                const first = fx.render(8000).layers.filter(layer => layer.upright);
                if (first.some(layer => layer.commands[1] > 0)) return 'an idle gap skipped Fire Wall ignition';
                const tall = fx.render(8320).layers.find(layer => layer.upright);
                if (!tall || tall.depth < 5000 || tall.commands.length < 1000) return 'Fire Wall lost unit depth on a tall board';
                fx.clear();
                // Whirlpool: water under the creature and over its feet for as long as Swift lists it, then a drain.
                const board = {minX: 0, maxX: 1760, minY: -1400, maxY: -60};
                const wolf = {id: '7', x: 13, y: 1.5, across: 2, deep: 1, narrowed: 0};
                const pools = (when, held) => {
                    const frame = fx.render(when, {}, {board, held});
                    const water = frame.layers.filter(layer => layer.commands[11] === 6);
                    return {frame, floor: water.filter(layer => !layer.upright), front: water.filter(layer => layer.upright),
                            drain: water[0]?.commands[15]};
                };
                const opened = pools(9000, [wolf]);
                if (opened.floor.length !== 1 || opened.floor[0].depth >= 4000 || opened.front.length !== 1 ||
                    opened.front[0].depth < 5200 || !opened.frame.lights.length)
                    return 'Whirlpool must open under the creature, over its feet, and flash';
                for (let when = 9016; when < 40000; when += 1000) pools(when, [wolf]);
                const settled = pools(40000, [wolf]);
                if (!settled.frame.whirlpools || settled.drain !== 0 || settled.frame.lights.length)
                    return 'Whirlpool must hold for as long as the status does';
                fx.clear(true);
                if (pools(40016, [wolf]).floor[0]?.commands[13] < 30) return 'a resize restarted the Whirlpool';
                const draining = pools(40300, []);
                if (!draining.frame.whirlpools || !(draining.drain > 0.4 && draining.drain < 0.6))
                    return 'Whirlpool must drain when its status ends';
                const gone = pools(40600, []);
                if (gone.frame.whirlpools || gone.floor.length || gone.front.length) return 'Whirlpool outlived its status';
                await fx.begin({kind: 'Whirlpool', start: 41000, size: 44, board, pool: wolf});
                if (!pools(41000, []).frame.whirlpools || !pools(42050, []).frame.whirlpools)
                    return 'a cast that takes no hold must still show its splash';
                for (const when of [42200, 42500, 42800]) pools(when, []);
                if (pools(42900, []).frame.whirlpools) return 'a cast that takes no hold must drain by itself';
                pools(43000, [wolf]);
                fx.clear();
                if (pools(43016, []).frame.whirlpools) return 'a new battle kept an old Whirlpool';
                const still = fx.sampleStillWhirlpools({board, held: [wolf]});
                if (still.length !== 2 || still.some(layer => layer.commands[11] !== 6) ||
                    still[0].commands.length !== still[1].commands.length || fx.render(43100).whirlpools)
                    return 'Reduce Motion must show the settled water and nothing else';
                return 'passed';
            };
            globalThis.testSpellEffects().then(result => { globalThis.spellResult = result; }, error => {
                globalThis.spellResult = String(error);
            });
            """)
        let result = js.evaluateScript("globalThis.spellResult")?.toString()
        try require(result == "passed", "the shared spell renderer failed: \(result ?? "no result")")
    }
}
