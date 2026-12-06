import CoreGraphics
import Foundation
import JavaScriptCore
import Metal

extension SkirmishSmoke {
    @MainActor
    static func checkStatusEffects(_ setup: SandboxSetup, resources: URL) throws {
        let art = try BattleStatusEffects.load(resources.appendingPathComponent("status-effects.json"))
        let motions = try art.flagMotions.unwrap("missing the web flag animations")
        try require(motions["Stun"]?.kind == "stun" && motions["Stun"]?.duration == 2.95 &&
                    motions["Triumphant Roar"]?.kind == "triumphant_roar" && motions["Triumphant Roar"]?.restarts == true &&
                    art.clips["Stun"] == nil && art.clips["Triumphant Roar"] == nil,
                    "Stun and Triumphant Roar must route to the shared flag animations")
        let wash = BattleStatusEffects.paralysisWashMatrix
        try require(art.paralysisWashStrength == 0.3 && wash.r5 == 0.3 && wash.g5 == 0.3 && wash.b5 == 0.3 &&
                    wash.r1 == 0.7 && wash.g2 == 0.7 && wash.b3 == 0.7 && wash.a4 == 1 && wash.a5 == 0,
                    "the Paralysis wash must use the browser's white lift and preserve alpha")
        let brain = try art.aiTurnBrain.unwrap("missing the web AI turn animation")
        try require(brain.durationMs == 650 && brain.cols == 4 && brain.rows == 2 && brain.durations.count == 8 &&
                    brain.frame(at: 0, reducedMotion: false) == 0 && brain.frame(at: 0.33, reducedMotion: false) == 4 &&
                    brain.frame(at: 0.64, reducedMotion: false) == 7 && brain.frame(at: 0.66, reducedMotion: false) == 0 &&
                    brain.frame(at: 0.33, reducedMotion: true) == 0, "the AI turn brain lost its web loop or still frame")
        let flag = CGPoint(x: 160, y: 150)
        let brainBounds = brain.bounds(above: flag, cellWidth: 64, cellHeight: 48)
        try require(brainBounds.midX == flag.x && brainBounds.height == brainBounds.width &&
                    abs(brainBounds.width - 64 * 1.45 * 0.9 * 0.83) < 0.001 &&
                    abs(brainBounds.minY + brainBounds.height * 0.82 + 48 * 0.07 - flag.y) < 0.001,
                    "the AI turn animation drifted from the stack flag position")
        var brainClock = BattleStatusEffects.AiTurnBrain.Clock()
        let now = Date(timeIntervalSinceReferenceDate: 1)
        try require(brainClock.age(for: 1, at: now) == 0 && brainClock.age(for: 1, at: now + 0.25) == 0.25 &&
                    brainClock.age(for: 2, at: now + 0.5) == 0 && brainClock.age(for: nil, at: now + 1) == nil &&
                    brainClock.age(for: 2, at: now + 2) == 0, "the AI turn loop should restart only on a new target")
        let teamBlessings = ["Arrows Wingshield Blessing", "Angelic Host Blessing", "Warding Mane Blessing",
                             "Arcane Ward Blessing", "Rallying Volley Blessing", "Ember Covenant Blessing"]
        try require(art.duration == 1.30 && art.appearanceSpeed == 1.25 && !art.passive.contains("Stun") &&
                    art.passive.isSuperset(of: teamBlessings + ["Pegasus Light"]), "status timing or passive filtering drifted from web")
        for level in 1...3 {
            let cut = try art.clips["Deep Wounds \(level)"].unwrap("missing the Deep Wounds atlas")
            try require(cut.style == .cut && cut.restarts == true && cut.fades != true &&
                        cut.sample(at: 0, appearanceSpeed: art.appearanceSpeed, reducedMotion: false)?.frame == 0,
                        "Deep Wounds must restart on contact and use the atlas fade")
        }
        let result = try art.floatingResult.unwrap("missing the browser's combat result presentation")
        let worldScale = CGSize(width: 1, height: 1)
        try require(result.displayDuration == 1.30 && result.opacity(at: 0) == 0 && result.opacity(at: 0.08125) == 1 &&
                    result.opacity(at: 1.0) == 1 && abs(result.opacity(at: 1.1765) - 0.5) < 0.0001 &&
                    result.opacity(at: 1.30) == 0, "damage and kill counts lost the longer reading hold or the web fade")
        try require(result.offset(for: 0, casualties: 0, flagX: 512, boardWidth: 1024, scale: worldScale) ==
                    CGPoint(x: 0, y: -42) &&
                    result.offset(for: 1, casualties: 10, flagX: 512, boardWidth: 1024, scale: worldScale) ==
                    CGPoint(x: -160, y: -86) &&
                    result.offset(for: 1, casualties: 10, flagX: 40, boardWidth: 1024, scale: worldScale) ==
                    CGPoint(x: 160, y: -86), "damage results lost the web flag gaps or inward columns")
        let flank = result.effectFlanks(artWidths: [100, 100], captionWidths: [145, 145], damage: -80...80,
                                        flagX: 512, boardWidth: 1024, scale: 1, center: true)
        let edge = result.effectFlanks(artWidths: [100], captionWidths: [145], damage: -80...80,
                                       flagX: 930, boardWidth: 1024, scale: 1, center: false)
        try require(flank.centers == [136, 264.5] && flank.shift == -60 && edge.centers == [-136],
                    "on-hit effects lost the art gap, capped centering, or inward edge fallback")
        try require(art.clips["Mass Riot"]?.resource == art.clips["Riot"]?.resource &&
                    art.clips["Mass Magic Mirror"]?.resource == art.clips["Magic Mirror"]?.resource,
                    "mass casts lost the single-target art they share on web")
        let blessing = try art.clips["Blessing"].unwrap("missing the web Blessing atlas")
        let spiritualArmor = try art.clips["Spiritual Armor"].unwrap("missing the web Spiritual Armor atlas")
        let speed = art.appearanceSpeed
        try require(blessing.resource != spiritualArmor.resource && blessing.restarts == true && spiritualArmor.fades == true &&
                    blessing.sample(at: 0.10, appearanceSpeed: speed, reducedMotion: false)?.frame !=
                    blessing.sample(at: 0.55, appearanceSpeed: speed, reducedMotion: false)?.frame &&
                    blessing.sample(at: 1, appearanceSpeed: speed, reducedMotion: false) == nil,
                    "authored buffs did not advance their own cels and expire")
        try require(spiritualArmor.sample(at: 0.10, appearanceSpeed: speed, reducedMotion: true)?.frame ==
                    spiritualArmor.sample(at: 0.75, appearanceSpeed: speed, reducedMotion: true)?.frame &&
                    art.clips["Quagmire"]?.registration?.count == 16 && art.icons["Morale"] == "morale_256",
                    "reduced-motion, Beholder registration, or morale art is missing")
        if Bundle.main.url(forResource: "animations", withExtension: "json") != nil {
            let spellArt = try BattleDamageSpellRules.bundled.unwrap("missing shared combat artwork")
            let mace = try spellArt.atlases.first { $0.resource == "vfx_stun_pop_atlas.webp" }
                .unwrap("missing the Dazed Halo mace atlas")
            try require(BattlefieldAtlas.frame(mace.resource, columns: mace.cols, rows: mace.rows, index: 0) != nil,
                        "the Dazed Halo mace cel could not be drawn offline")
            for index in brain.durations.indices {
                try require(BattlefieldAtlas.frame(brain.resource, columns: brain.cols, rows: brain.rows, index: index,
                                                   maxDimension: brain.pixelLimit) != nil,
                            "the AI turn atlas frame \(index) could not be drawn offline")
            }
            for clip in art.clips.values {
                let frame = try clip.sample(at: 0.49, appearanceSpeed: speed, reducedMotion: false).unwrap("missing a status cel")
                try require(BattlefieldAtlas.frame(clip.resource, columns: clip.cols, rows: clip.rows, index: frame.frame,
                                                   maxDimension: clip.pixelLimit) != nil,
                            "the status atlas \(clip.resource) could not be drawn offline")
            }
        }

        func encounter(_ name: String, enemy: String = "Squire", enemyAmount: Int? = nil) throws -> (NativeBattle, BattleView) {
            let actor = try setup.creatures.first { $0.name == name }.unwrap("missing \(name)")
            let squire = try setup.creatures.first { $0.name == "Squire" }.unwrap("missing allied target")
            let hostile = try setup.creatures.first { $0.name == enemy }.unwrap("missing \(enemy)")
            let battle = try setup.makeBattle(map: .normal, stacks: [
                SandboxStack(creature: actor.id, team: .player, amount: actor.amount, x: 3, y: 7),
                SandboxStack(creature: squire.id, team: .player, amount: squire.amount, x: 3, y: 9),
                SandboxStack(creature: hostile.id, team: .opponent, amount: enemyAmount ?? hostile.amount, x: 13, y: 7),
            ], automated: [], resources: resources)
            try require(battle.ready(), "could not start the \(name) status fixture")
            var view = try battle.view()
            for _ in 0..<10 where view.activeStack?.name != name {
                try require(battle.perform(.endTurn), "could not reach \(name)'s turn")
                view = try battle.view()
            }
            try require(view.activeStack?.name == name, "wrong stack active in the \(name) fixture")
            return (battle, view)
        }

        let (controllable, manual) = try encounter("Squire")
        let player = try manual.activeStack.unwrap("missing the manually controlled Squire")
        let idlePlayback = BattlePlayback()
        try require(idlePlayback.aiTurnBrainTarget(in: manual, animating: false, elapsed: 0) == nil &&
                    controllable.setAutomation([player.team]), "a manual turn showed the brain or did not pass to autoplay")
        let automated = try controllable.view()
        try require(idlePlayback.aiTurnBrainTarget(in: automated, animating: false, elapsed: 0) == player.id,
                    "autoplay did not show the brain on the active stack")
        let (mindless, driven) = try encounter("Berserker")
        let berserker = try driven.activeStack.unwrap("missing the AI Driven Berserker")
        try require(idlePlayback.aiTurnBrainTarget(in: driven, animating: false, elapsed: 0) == berserker.id &&
                    mindless.playOpponent(), "AI Driven did not show the brain with team automation disabled")
        let after = try mindless.view()
        let action = BattlePlayback(moments: after.moments, previous: driven, next: after)
        if action.duration > 0 {
            try require(action.aiTurnBrainTarget(in: after, animating: true, elapsed: action.duration / 2) == berserker.id,
                        "the brain left its owner before movement and combat finished")
        }
        try require(action.aiTurnBrainTarget(in: after, animating: false, elapsed: action.duration) == nil,
                    "the brain stayed on the board after a manual turn began")

        let (_, wingshield) = try encounter("Angel")
        let angel = try wingshield.activeStack.unwrap("missing the Angel's turn")
        let ally = try wingshield.stacks.first { $0.name == "Squire" && $0.team == angel.team }.unwrap("missing the Angel's ally")
        try require(ally.statuses.contains { $0.name == "Arrows Wingshield Blessing" }, "the army blessing was absent from the stack")
        let refresh = Moment(kind: .endTurn, actor: angel.id, target: nil, aim: nil, aimSide: nil, spell: nil,
                             route: [], hurt: nil, healthChanges: nil,
                             statusApplications: teamBlessings.map { .init(target: ally.id, kind: .buff, name: $0) })
        let refreshed = BattlePlayback(moments: [refresh], previous: wingshield, next: wingshield, replay: true)
        try require(refreshed.combatCues.isEmpty && refreshed.statusTints(at: refreshed.started).isEmpty,
                    "a recorded team blessing refresh popped or tinted the recipient")

        let (_, archery) = try encounter("Monk")
        let monk = try archery.activeStack.unwrap("missing the Monk's turn")
        let cleanserTarget = try archery.stacks.first { $0.id != monk.id && $0.team == monk.team }
            .unwrap("missing the Monk's ally")
        let archerTarget = try archery.stacks.first { $0.team != monk.team }.unwrap("missing the arrow's target")
        var arrow = Moment(kind: .shot, actor: monk.id, target: archerTarget.id, aim: nil, aimSide: nil, spell: nil,
                           route: [], hurt: nil, healthChanges: nil,
                           statusApplications: [.init(target: cleanserTarget.id, kind: .buff, name: "Absolving Arrow")])
        let noLift = BattlePlayback(moments: [arrow], previous: archery, next: archery, replay: true)
        try require(noLift.combatCues.isEmpty && art.clips["Absolving Arrow"] == nil,
                    "the old Absolving Arrow badge appeared without a recorded cleanse")
        let stealth = try art.missStealth.unwrap("missing the shared miss opacity timing")
        try checkFairyDodge(setup, resources: resources, stealth: stealth)
        var missedArrow = arrow
        missedArrow.misses = [.init(actor: monk.id, target: archerTarget.id)]
        let dodged = BattlePlayback(moments: [missedArrow], previous: archery, next: archery, replay: true)
        let miss = try dodged.combatCues.first.unwrap("the missed arrow has no caption")
        let missedImpact = try dodged.actions.first.unwrap("the missed arrow has no impact").impact
        let peak = miss.started.addingTimeInterval(stealth.peakMs / 1000)
        let frames = dodged.missStealthFrames(at: peak)
        let halfway = stealth.frame(at: (stealth.peakMs / 1000 + stealth.duration) / 2)
        try require(dodged.combatCues.count == 1 && miss.statusName == "Miss" && miss.statusClip == nil &&
                    art.clips["Miss"] == nil && miss.stack.id == archerTarget.id &&
                    miss.started == dodged.started.addingTimeInterval(missedImpact) &&
                    dodged.missStealthFrames(at: miss.started - 0.001).isEmpty &&
                    frames.count == 1 && abs((frames[archerTarget.id]?.opacity ?? 1) - stealth.minimumOpacity) < 0.0001 &&
                    abs((halfway?.strength ?? 0) - 0.5) < 0.0001 &&
                    (halfway?.scanLine ?? 0) > (frames[archerTarget.id]?.scanLine ?? 1) &&
                    stealth.echo?.color == 0x20f696 && (stealth.scan?.shift ?? 0) > 0 && stealth.bands?.count == 4 &&
                    dodged.missStealthFrames(at: miss.started + stealth.duration + 0.001).isEmpty && miss.endsAt > peak,
                    "a miss must keep its caption and run the browser's moving stealth effect only on the target")
        arrow.cleanses = [.init(actor: monk.id, target: cleanserTarget.id, progress: 0.4)]
        let cleanse = BattlePlayback(moments: [arrow], previous: archery, next: archery, replay: true)
        let flight = try cleanse.actions.first.unwrap("missing the cleansing arrow flight")
        let release = try flight.release.unwrap("missing the cleansing arrow's release")
        let crossing = cleanse.started.addingTimeInterval(release + 0.4 * (flight.impact - release))
        let cue = try cleanse.combatCues.first.unwrap("the confirmed cleanse was silent")
        try require(cleanse.combatCues.count == 1 && cue.statusName == "Cleansed" && cue.statusClip == nil &&
                    cue.stack.id == cleanserTarget.id && cue.started == crossing &&
                    cleanse.statusTints(at: crossing)[cleanserTarget.id] != nil,
                    "the cleanse feedback must start on the ally as the arrow passes")

        let halo = try art.borrowedGraceHalo.unwrap("missing the browser's Borrowed Grace pulse")
        try require(halo.sample(at: 0).opacity == 0 && halo.sample(at: 0.1).opacity > 0.5 &&
                    halo.sample(at: 0.3).radius > halo.sample(at: 0.1).radius && halo.sample(at: 0.7).opacity == 0,
                    "the receipt pulse must expand and fade after the buff lands")
        try require(art.borrowedClips.isSuperset(of: ["Blessing", "Spiritual Armor", "Courage", "Helping Hand",
                                                    "Fireforged Sword", "Wind Flow", "Armor Rune", "Weapon Rune"]),
                    "a copy lost its authored buff animation")
        for name in ["Blessing", "Wild Regeneration"] {
            var copy = Moment(kind: .shot, actor: monk.id, target: archerTarget.id, aim: nil, aimSide: nil, spell: nil,
                              route: [], hurt: nil, healthChanges: nil,
                              statusApplications: [.init(target: monk.id, kind: .buff, name: name, borrowedFrom: archerTarget.id)])
            copy.rayContacts = [.init(target: archerTarget.id, progress: 0.6)]
            let timeline = BattlePlayback(moments: [copy], previous: archery, next: archery, replay: true)
            let shot = try timeline.actions.first.unwrap("missing the Monk's shot")
            let release = try shot.release.unwrap("missing the Monk's release")
            let contact = timeline.started.addingTimeInterval(release + (shot.impact - release) * 0.6)
            let hand = try timeline.combatCues.first { $0.statusName == "Borrowed Grace" }.unwrap("missing the copy hand")
            let receipt = try timeline.combatCues.first { $0.statusName == name }.unwrap("missing the copy receipt")
            let reveal = contact.addingTimeInterval(art.duration)
            try require(timeline.combatCues.count == 2 && hand.stack.id == archerTarget.id && hand.started == contact &&
                        !hand.flashes && receipt.stack.id == monk.id && abs(receipt.started.timeIntervalSince(reveal)) < 0.0001 &&
                        receipt.flashes && receipt.borrowedIcon == (name == "Wild Regeneration") &&
                        (name == "Wild Regeneration" ? receipt.statusClip == nil : receipt.statusClip?.resource == blessing.resource),
                        "the buff gain must play on the Monk after the hand at the donor's contact")
        }

        for (caster, name, cell, expectedKind) in [
            ("Healer", "Blessing", Cell(x: 3, y: 9), StackStatus.Kind.buff),
            ("Healer", "Spiritual Armor", Cell(x: 3, y: 9), StackStatus.Kind.buff),
            ("Wandering Mage", "Fireforged Sword", Cell(x: 3, y: 9), .buff),
            ("Wandering Mage", "Misfortune", Cell(x: 13, y: 7), .debuff),
        ] {
            let (battle, before) = try encounter(caster)
            let spell = try before.spells.first { $0.name == name && $0.available }.unwrap("missing \(name)")
            try require(battle.chooseSpell(spell.id), "could not arm \(name)")
            let armed = try battle.view()
            let recipient = try armed.stacks.first { $0.anchor == cell }.unwrap("missing the \(name) recipient")
            try require(battle.choose(cell), "the engine refused the \(name) cast")
            let cast = try battle.view()
            let timeline = BattlePlayback(moments: cast.moments, previous: armed, next: cast, replay: true)
            let cue = try timeline.combatCues.first { $0.statusName == name }.unwrap("no \(name) cue for the landed cast")
            guard case .status(name, expectedKind) = cue.kind else { throw EngineError(message: "wrong \(name) cue") }
            let action = try timeline.actions.first.unwrap("missing \(name) cast")
            try require(cue.stack.id == recipient.id && cue.started == timeline.started.addingTimeInterval(action.impact) &&
                        cue.statusClip?.resource == art.clips[name]?.resource &&
                        timeline.statusTints(at: cue.started.addingTimeInterval(-0.005))[recipient.id] == nil &&
                        timeline.statusTints(at: cue.started.addingTimeInterval(0.25))[recipient.id] ==
                            BattleStatusEffects.washTint(kind: expectedKind, age: 0.25),
                        "\(name) was out of sync with the recipient, sprite flash, or action")
            let next = BattlePlayback(previous: cast, next: cast, priorCombatCues: timeline.combatCues)
            try require(next.combatCues.contains { $0.statusName == name && $0.started == cue.started } &&
                        BattlePlayback(priorCombatCues: next.combatCues).combatCues.isEmpty,
                        "\(name) was dropped during turn handoff or survived a reset")
        }

        let (beholder, targetTime) = try encounter("Beholder", enemy: "Squire", enemyAmount: 225)
        let defender = try targetTime.stacks.first { $0.team == .opponent }.unwrap("no damage result target")
        let hitTime = Date()
        let firstHit = BattleCombatCue(stack: defender, position: BattlefieldProjection.logicalCenter(defender.cells),
                                       kind: .health(delta: -140, casualties: 15), started: hitTime)
        let secondHit = BattleCombatCue(stack: defender, position: firstHit.position,
                                        kind: .health(delta: -23.25, casualties: 0), started: hitTime.addingTimeInterval(0.3))
        let fight = BattlePlayback(previous: targetTime, next: targetTime, priorCombatCues: [firstHit, secondHit])
        let handoff = BattlePlayback(previous: targetTime, next: targetTime, priorCombatCues: [fight.combatCues[1]])
        try require(fight.combatCues.map(\.resultLane) == [0, 1] && handoff.combatCues.first?.resultLane == 1 &&
                    abs(fight.combatCues[0].endsAt.timeIntervalSince(hitTime) - result.displayDuration) < 0.0001,
                    "a later hit skipped a column or moved during turn handoff")
        let target = Cell(x: 13, y: 7)
        var shot = targetTime
        var sawSpit = false
        for _ in 0..<5 {
            for _ in 0..<8 where shot.activeStack?.name != "Beholder" {
                try require(beholder.perform(.endTurn), "could not continue the Beholder fixture")
                shot = try beholder.view()
            }
            try require(beholder.choose(target), "Beholder could not hit the test target")
            let result = try beholder.view()
            let playback = BattlePlayback(moments: result.moments, previous: shot, next: result)
            let debuffs = playback.combatCues.filter { $0.statusClip?.style == .beholder }
            if !debuffs.isEmpty {
                let victim = try result.stacks.first { $0.anchor == target }.unwrap("the Spit Ball fixture's target died")
                let attack = try playback.actions.first { $0.moment.kind == .shot }.unwrap("missing the Beholder shot")
                let release = try attack.release.unwrap("missing the Beholder release")
                let damage = try playback.combatCues.first {
                    guard $0.stack.id == victim.id, case .health = $0.kind else { return false }
                    return true
                }.unwrap("missing Beholder damage")
                let contact = playback.started.addingTimeInterval(playback.impactTime(for: victim))
                // The web eye covers this straight lane in about 0.52 seconds at 60 Hz.
                try require((0.50...0.54).contains(attack.impact - release), "the eye used the longer logical grid distance")
                try require(damage.started == contact &&
                            playback.reactions[victim.id]?.first?.start == attack.impact &&
                            debuffs.allSatisfy { $0.stack.id == victim.id && $0.started == contact } &&
                            Set(debuffs.compactMap(\.statusName)).count == debuffs.count,
                            "Spit Ball split or delayed its recipient's impact row")
                sawSpit = true
                break
            }
            shot = result
        }
        try require(sawSpit, "the Beholder fixture never applied an authored debuff")
        try checkRangedDeathEffects(setup, resources: resources)

        let (fireMage, caster) = try encounter("Battle Mage", enemy: "Hydra")
        let fire = try caster.spells.first { $0.name == "Fire Strike" && $0.available }.unwrap("missing Fire Strike")
        try require(fireMage.chooseSpell(fire.id), "could not arm Fire Strike against Ember Covenant")
        let armedFire = try fireMage.view()
        let hydra = try armedFire.stacks.first { $0.name == "Hydra" }.unwrap("missing the Ember Covenant holder")
        try require(hydra.hasEmberCovenant && fireMage.choose(target), "the initial protection was missing")
        let absorbed = try fireMage.view()
        let flare = BattlePlayback(moments: absorbed.moments, previous: armedFire, next: absorbed)
        try require(absorbed.stacks.first { $0.id == hydra.id }?.hasEmberCovenant == true &&
                    absorbed.moments.first?.covenantAbsorbs == [hydra.id] &&
                    flare.covenantAbsorbs[hydra.id] == flare.started.addingTimeInterval(flare.impactTime(for: hydra)) &&
                    flare.covenantBreaks.isEmpty, "Fire Strike did not flash the intact Covenant at contact")
        let (archer, ranged) = try encounter("Arbalester", enemy: "Hydra")
        let shielded = try ranged.stacks.first { $0.name == "Hydra" }.unwrap("missing the physical Covenant target")
        try require(archer.choose(target), "Arbalester could not strike the Covenant target")
        let spent = try archer.view()
        let shatter = BattlePlayback(moments: spent.moments, previous: ranged, next: spent)
        try require(spent.stacks.first { $0.id == shielded.id }?.hasEmberCovenant == false &&
                    shatter.covenantBreaks[shielded.id] == shatter.started.addingTimeInterval(shatter.impactTime(for: shielded)),
                    "a blocked physical shot did not break the Covenant at impact")
        // The ring breaks over 0.85 s of the browser's quarter-speed effect clock, so the next turn keeps it for 3.4 s.
        let carried = { (age: TimeInterval) in
            BattlePlayback(previous: spent, next: spent,
                           priorCovenantBreaks: [shielded.id: Date().addingTimeInterval(-age)]).covenantBreaks[shielded.id]
        }
        try require(carried(3.3) != nil && carried(3.45) == nil, "the Covenant break must last the browser's 3.4 s into the next turn")

        let js = try JSContext().unwrap("the status renderer had no JavaScript context")
        js.evaluateScript(try String(contentsOf: resources.appendingPathComponent("damage-spells.js"), encoding: .utf8))
        let motionResult = js.evaluateScript("""
            (() => {
                const {sampleFlagMotion: sample} = hocSpellEffects;
                const start = sample('stun', 0, false);
                const held = sample('stun', 1500, false);
                const tail = sample('stun', 2500, false);
                if (start.commands.length || !held.commands.includes(-4) || !tail.commands.length ||
                    tail.commands.includes(-4) || tail.captionOpacity !== 1 || sample('stun', 2950, false)) return false;
                const still = sample('stun', 800, true);
                if (String(still.commands) !== String(sample('stun', 1300, true).commands)) return false;
                const roar = sample('triumphant_roar', 420, false);
                return roar.commands.length > 0 && roar.captionOpacity === 1 &&
                    String(roar.commands) !== String(sample('triumphant_roar', 550, false).commands) &&
                    !sample('triumphant_roar', 1300, false);
            })();
            """)?.toBool()
        try require(motionResult == true, "the native flag renderer lost the shared mace, orbits or roar waves")
        let starResult = js.evaluateScript("""
            (() => {
                const {sampleStunFeedback: sample, endStunFrame: finish} = hocSpellEffects;
                const flag = {id: 1, name: 'Squire', x: 81, y: 109, width: 26, height: 12, perspective: 0.85};
                const near = (a, b) => Math.abs(a - b) < 0.0001;
                const enter = sample(0, 60, flag);
                if (enter.commands.length || enter.bodyX !== 0 || !finish()) return false;
                const half = sample(70, 60, flag);
                if (!half.commands.length || !near(half.bodyX, 0.34708894) || !finish()) return false;
                const full = sample(140, 60, flag);
                const opposite = sample(1040, 60, flag);
                if (!near(full.bodyX, 0.88680633) || !near(opposite.bodyX, -full.bodyX) ||
                    String(full.commands) === String(opposite.commands)) return false;

                const moved = sample(140, 60, {...flag, x: flag.x + 30, y: flag.y - 20});
                if (!near(moved.commands[9] - full.commands[9], 30) ||
                    !near(moved.commands[10] - full.commands[10], -20)) return false;
                const taller = sample(140, 60, {...flag, height: flag.height + 13});
                const wider = sample(140, 60, {...flag, width: flag.width + 20});
                if (near(taller.commands[10], full.commands[10]) || near(wider.commands[9], full.commands[9])) return false;

                if (!finish() || finish()) return false;
                const reapplied = sample(1500, 60, flag);
                return reapplied.commands.length === 0 && reapplied.bodyX === 0 && !finish(true);
            })();
            """)?.toBool()
        try require(starResult == true, "Stun did not share the web's sway, reveal, flag geometry and cleanup")
        try checkStunContact(setup, resources: resources)
        try checkParalysisContact(setup, resources: resources)
    }

    @MainActor
    private static func checkParalysisContact(_ setup: SandboxSetup, resources: URL) throws {
        let mantis = try setup.creatures.first { $0.name == "Mantis" }.unwrap("missing Mantis")
        let squire = try setup.creatures.first { $0.name == "Squire" }.unwrap("missing Squire")
        let target = Cell(x: 12, y: 8)
        let army = [SandboxStack(creature: mantis.id, team: .player, amount: mantis.amount, x: 3, y: 8),
                    SandboxStack(creature: squire.id, team: .opponent, amount: 150, x: target.x, y: target.y)]
        let loadouts = try SandboxLoadoutEngine(resources: resources)
        for seed in UInt32(142)...156 {
            let (battle, _) = try loadouts.prepare(map: .normal, stacks: army, catalogue: setup.creatures,
                                                   loadouts: [:], automated: [], boardSeed: seed)
            try require(battle.ready(), "could not start the Mantis fixture")
            func mantisTurn() throws -> BattleView {
                var view = try battle.view()
                for _ in 0..<3 where view.activeStack?.name != mantis.name {
                    try require(battle.perform(.endTurn), "could not pass to Mantis")
                    view = try battle.view()
                }
                return view
            }
            _ = try mantisTurn()
            try require(battle.choose(Cell(x: 8, y: 8)), "Mantis could not move into attack range")
            let before = try mantisTurn()
            try require(before.activeStack?.name == mantis.name && battle.choose(target), "Mantis could not attack the target")
            let after = try battle.view()
            guard let victim = after.stacks.first(where: { $0.anchor == target && $0.isParalyzed }) else { continue }
            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            let impact = playback.impactTime(for: victim)
            func washed(_ elapsed: TimeInterval, fallen: Bool = false) -> Bool {
                playback.showsParalysisWash(victim, elapsed: elapsed, reducedMotion: false, fallen: fallen)
            }
            let cue = try playback.combatCues.first { $0.statusName == "Paralysis" }.unwrap("missing the Paralysis caption")
            try require(impact > 0 && !washed(impact.nextDown) && washed(impact) && washed(impact + 2) &&
                        !washed(impact, fallen: true) && cue.stack.id == victim.id && cue.statusClip != nil &&
                        cue.started == playback.started.addingTimeInterval(impact),
                        "Paralysis missed the hit, wore off early, or kept drawing on a fallen creature")
            var cleared = after
            for _ in 0..<5 where cleared.stacks.first(where: { $0.id == victim.id })?.isParalyzed == true {
                try require(battle.perform(.endTurn), "could not advance to Paralysis expiry")
                cleared = try battle.view()
            }
            let recovered = try cleared.stacks.first { $0.id == victim.id }.unwrap("the Paralysis target disappeared")
            let handoff = BattlePlayback(previous: after, next: cleared)
            try require(!handoff.showsParalysisWash(recovered, elapsed: 0, reducedMotion: false, fallen: false),
                        "the wash outlasted Paralysis")
            return
        }
        throw EngineError(message: "the Mantis fixture never applied Paralysis")
    }

    @MainActor
    private static func checkStunContact(_ setup: SandboxSetup, resources: URL) throws {
        let orc = try setup.creatures.first { $0.name == "Orc" }.unwrap("missing Orc")
        let peasant = try setup.creatures.first { $0.name == "Peasant" }.unwrap("missing Peasant")
        let squire = try setup.creatures.first { $0.name == "Squire" }.unwrap("missing Squire")
        let target = Cell(x: 12, y: 8)
        let army = [SandboxStack(creature: orc.id, team: .player, amount: orc.amount, x: 3, y: 8),
                    SandboxStack(creature: peasant.id, team: .opponent, amount: 300, x: target.x, y: target.y),
                    SandboxStack(creature: squire.id, team: .opponent, amount: squire.amount, x: 14, y: 11)]
        let configurator = try SandboxLoadoutEngine(resources: resources)
        for seed in UInt32(142)...156 {
            let (battle, _) = try configurator.prepare(map: .normal, stacks: army, catalogue: setup.creatures,
                                                       loadouts: [:], automated: [], boardSeed: seed)
            try require(battle.ready(), "could not start the ranged Stun fixture")
            var before = try battle.view()
            for _ in army where before.activeStack?.name != "Orc" {
                try require(battle.perform(.endTurn), "could not reach the Orc's shot")
                before = try battle.view()
            }
            try require(before.activeStack?.name == "Orc" && battle.choose(target), "the Orc could not shoot the Stun target")
            let after = try battle.view()
            guard let victim = after.stacks.first(where: { $0.anchor == target && $0.statuses.contains { $0.name == "Stun" } })
            else { continue }
            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            let impact = playback.impactTime(for: victim)
            let halo = try playback.combatCues.first {
                $0.statusName == "Stun" && $0.stack.id == victim.id
            }.unwrap("the Orc's arrow did not cue Dazed Halo")
            try require(halo.statusMotion?.kind == "stun" && halo.duration == 2.95 &&
                        abs(halo.started.timeIntervalSince(playback.started) - impact) < 0.001,
                        "Dazed Halo must start on arrow contact and use the longer visual timer")
            func stunned(at elapsed: TimeInterval) -> Bool {
                playback.flagStatus(for: victim, elapsed: elapsed, now: playback.started.addingTimeInterval(elapsed),
                                    reducedMotion: false).stunned
            }
            try require(impact > 0.02 && !stunned(at: impact - 0.01) && stunned(at: impact + 0.01) && stunned(at: impact + 2),
                        "the Stun status appeared before arrow contact or disappeared with the impact animation")
            return
        }
        throw EngineError(message: "the ranged Stun fixture never landed a persistent Stun")
    }

    @MainActor
    private static func checkRangedDeathEffects(_ setup: SandboxSetup, resources: URL) throws {
        let cyclops = try setup.creatures.first { $0.name == "Cyclops" }.unwrap("missing Cyclops")
        let arbalester = try setup.creatures.first { $0.name == "Arbalester" }.unwrap("missing Arbalester")
        let peasant = try setup.creatures.first { $0.name == "Peasant" }.unwrap("missing Peasant")
        let squire = try setup.creatures.first { $0.name == "Squire" }.unwrap("missing Squire")
        let target = Cell(x: 12, y: 8)
        let neighbor = Cell(x: 12, y: 9)
        let configurator = try SandboxLoadoutEngine(resources: resources)
        let fuse = try configurator.options.artifacts.first { $0.name == "Last Fuse" }.unwrap("missing Last Fuse")

        for shooter in [cyclops, arbalester] {
            let hasFuse = shooter.name == arbalester.name
            var stacks = [
                SandboxStack(creature: shooter.id, team: .player, amount: shooter.amount, x: 3, y: 8),
                SandboxStack(creature: peasant.id, team: .opponent, amount: 1, x: target.x, y: target.y),
                SandboxStack(creature: squire.id, team: .opponent, amount: 225, x: 13, y: 10),
            ]
            if hasFuse { stacks.append(SandboxStack(creature: peasant.id, team: .opponent, amount: 1, x: neighbor.x, y: neighbor.y)) }
            let (battle, _) = try configurator.prepare(map: .normal, stacks: stacks, catalogue: setup.creatures,
                                                        loadouts: hasFuse ? [.player: SandboxLoadout(tier2: fuse.id)] : [:],
                                                        automated: [])
            try require(battle.ready(), "could not start the ranged finishing hit")
            var before = try battle.view()
            for _ in stacks where before.activeStack?.name != shooter.name {
                try require(battle.perform(.endTurn), "could not reach \(shooter.name)'s turn")
                before = try battle.view()
            }
            let victim = try before.stacks.first { $0.anchor == target }.unwrap("missing shot target")
            try require(battle.choose(target), "could not hit the single-stack victim")
            let after = try battle.view()
            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            try require(after.stacks.allSatisfy { $0.id != victim.id }, "the ranged finisher must destroy its primary target")
            if hasFuse {
                let child = try before.stacks.first { $0.anchor == neighbor }.unwrap("missing Last Fuse chain target")
                let blasts = after.moments.flatMap(\.playbackMoments).flatMap { $0.lastFuseExplosions ?? [] }
                try require(blasts.map(\.source) == [victim.id, child.id] && blasts[0].hits.contains { $0.target == child.id && $0.lethal },
                            "the native trace lost the root blast or its chain")
                let times = playback.lastFuseTimes
                try require(times.count == 2 && abs(times[0] - playback.impactTime) < 0.001 &&
                            abs(times[1] - times[0] - BattleFuseBlast.chainDelay) < 0.001 && abs(BattleFuseBlast.chainDelay - 0.72) < 0.001,
                            "the chain's explosion audio did not follow contact")
                let damage = playback.combatCues.filter { cue in
                    if case let .health(delta, _) = cue.kind { return delta < 0 }
                    return false
                }
                try require(damage.count == 3 && damage.allSatisfy(\.silentHurt),
                            "a killing hit or blast added an ordinary unit hurt cue")
                // The browser's blast: each fused body bursts on its position and vanishes into it, each creature a blast
                // damages takes a smaller burst, an orange count and a scorch, and only the first blast shakes the board.
                let hits = blasts.flatMap(\.hits).filter { $0.damage > 0 }
                let roots = playback.fuseBlasts.filter { $0.victim == nil }
                let struck = playback.fuseBlasts.filter { $0.victim != nil }
                try require(roots.map(\.start) == times && struck.count == hits.count &&
                            Set(struck.map { $0.victim?.id }) == Set(hits.map(\.target)) &&
                            abs(roots[1].start - roots[0].start - BattleFuseBlast.chainDelay) < 0.001 &&
                            abs((roots.first?.ends ?? 0) - times[0] - 5.8) < 0.001,
                            "each Last Fuse blast must burst at its detonation and hit every creature it damages")
                let fused = [victim.id: times[0], child.id: times[1]]
                for (id, time) in fused {
                    let death = try playback.reactions[id]?.last.unwrap("missing the fused stack's death")
                    try require(death?.action == .death && abs((death?.end ?? 0) - time) < 0.001,
                                "a fused body must vanish into its own blast instead of finishing its death clip")
                }
                let blastCues = damage.filter { $0.damageTone == .lastFuse }
                try require(blastCues.count == hits.count && playback.shakes.count == 1 &&
                            abs((playback.shakes.first?.start ?? -1) - times[0]) < 0.001 &&
                            playback.shakes.first?.magnitude == 11 && playback.shakes.first?.duration == 1.6,
                            "the blasts must show orange counts and shake the board once, at the first blast")
                let shake = BattleScreenShake.offset(playback.shakes, at: times[0] + 0.1)
                try require(hypot(shake.width, shake.height) > 0 &&
                            BattleScreenShake.offset(playback.shakes, at: times[0] + 1.61) == .zero,
                            "the board shake must decay to rest within the browser's 1.6 s")
                if let standing = struck.first(where: { blast in after.stacks.contains { $0.id == blast.victim?.id } }),
                   let id = standing.victim?.id {
                    let at = playback.started.addingTimeInterval(standing.start + 0.325)
                    try require(playback.statusTints(at: at)[id] == BattleStatusEffects.washTint(color: 0xff6a1a, age: 0.325),
                                "a creature the blast hits must flash the browser's scorch")
                }
            } else {
                let death = try playback.cyclopsDeaths.first.unwrap("missing Cyclops fragmentation")
                try require(death.stack.id == victim.id &&
                            abs(death.started.timeIntervalSince(playback.started) - playback.impactTime) < 0.0001 &&
                            abs(death.endsAt.timeIntervalSince(death.started) - 2.15 * 4 / 1.1) < 0.0001,
                            "a single Cyclops kill missed the faster fragmentation at contact")
                let handoff = BattlePlayback(previous: after, next: after, priorCyclopsDeaths: playback.cyclopsDeaths)
                try require(death.endsAt > playback.started.addingTimeInterval(playback.duration) &&
                            handoff.cyclopsDeaths.first?.started == death.started &&
                            BattlePlayback(priorCyclopsDeaths: handoff.cyclopsDeaths).cyclopsDeaths.isEmpty,
                            "the Cyclops burst blocked the next turn, restarted at handoff, or survived a reset")
                try require(playback.lastFuseTimes.isEmpty && playback.combatCues.contains {
                    $0.stack.id == victim.id && !$0.silentHurt
                }, "an ordinary kill lost its hurt sound")

                let freeze = Moment.StatusApplication(target: victim.id, kind: .effect, name: "Freeze")
                let actor = try before.activeStack.unwrap("missing fixture's attacker")
                let application = Moment(kind: .melee, actor: actor.id,
                                         target: victim.id, aim: nil, aimSide: nil, spell: nil,
                                         route: [], hurt: nil, healthChanges: nil, statusApplications: [freeze])
                let frozenKill = BattlePlayback(moments: [application] + after.moments, previous: before, next: after)
                let ice = try frozenKill.iceDeaths.first.unwrap("the follow-up kill did not shatter the frozen victim")
                let freezeAt = try (frozenKill.actions.first?.impact).unwrap("missing the freeze impact")
                let killAt = ice.started.timeIntervalSince(frozenKill.started)
                let shatterEnd = ice.endsAt.timeIntervalSince(frozenKill.started)
                let resultDelay = BattleResultsTiming.bundled.revealDelay(afterAnimation: max(frozenKill.duration, shatterEnd))
                try require(abs(resultDelay - frozenKill.fightResultsDelay) < 0.0001 &&
                            frozenKill.fightResultsDelay > shatterEnd,
                            "results covered the last ice fragments or skipped the beat after the final hit")
                try require(ice.stack.id == victim.id && frozenKill.cyclopsDeaths.isEmpty &&
                            frozenKill.iceDeaths.count == 1 && freezeAt < killAt &&
                            !frozenKill.isFrozen(victim, elapsed: freezeAt - 0.001, reducedMotion: false) &&
                            frozenKill.isFrozen(victim, elapsed: (freezeAt + killAt) / 2, reducedMotion: false) &&
                            frozenKill.reactions[victim.id]?.last?.end == frozenKill.impactTime(for: victim),
                            "freeze preceded contact, the normal death competed with the ice, or the corpse outlived the fracture")
                let later = BattlePlayback(previous: after, next: after, priorIceDeaths: frozenKill.iceDeaths)
                try require(later.iceDeaths.first?.started == ice.started &&
                            BattlePlayback(priorIceDeaths: later.iceDeaths).iceDeaths.isEmpty,
                            "ice fragments restarted at handoff or survived a battle reset")
            }
        }

        guard MTLCreateSystemDefaultDevice() != nil else { return }
        let source = try CGContext(data: nil, width: 64, height: 64, bitsPerComponent: 8, bytesPerRow: 0,
                                   space: CGColorSpaceCreateDeviceRGB(),
                                   bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue).unwrap("could not create the test cutout")
        source.setFillColor(CGColor(red: 0.2, green: 0.7, blue: 0.4, alpha: 1))
        source.fill(CGRect(x: 12, y: 4, width: 31, height: 57))
        let figure = try source.makeImage().unwrap("missing test cutout")
        let statue = try BattleIceMaterial.image(figure, trim: nil, fractured: false).unwrap("missing the frozen statue material")
        let cracked = try BattleIceMaterial.image(figure, trim: nil, fractured: true).unwrap("missing the fractured statue material")
        let reflected = try BattleIceMaterial.image(figure, trim: nil, fractured: false, facing: -1)
            .unwrap("missing the frozen material for the opposite facing")
        let solidPixels = try (statue.dataProvider?.data).unwrap("missing statue pixels") as Data
        let crackPixels = try (cracked.dataProvider?.data).unwrap("missing fractured pixels") as Data
        let reflectedPixels = try (reflected.dataProvider?.data).unwrap("missing oppositely facing statue pixels") as Data
        let alpha = stride(from: 3, to: solidPixels.count, by: 4)
        let opaque = alpha.filter { solidPixels[$0] == 255 }
        let blueBias = opaque.reduce(0) { $0 + Int(solidPixels[$1 - 1]) - Int(solidPixels[$1 - 3]) }
        try require(opaque.count == 31 * 57 && blueBias > 0 && solidPixels != crackPixels &&
                    alpha.allSatisfy { solidPixels[$0] == crackPixels[$0] && solidPixels[$0] == reflectedPixels[$0] },
                    "the ice lost its cool tint, changed the silhouette, or did not fracture")
        func edgeLight(_ pixels: Data, column: Int) -> Int {
            (16..<48).reduce(0) { $0 + Int(pixels[$1 * statue.bytesPerRow + column * 4 + 1]) }
        }
        try require(edgeLight(solidPixels, column: 12) > edgeLight(solidPixels, column: 42) &&
                    edgeLight(reflectedPixels, column: 42) > edgeLight(reflectedPixels, column: 12),
                    "turning the sprite moved its reflected light to the other side of the board")
        let script = try Bundle.main.url(forResource: "damage-spells", withExtension: "js").unwrap("missing shared ice shards")
        let js = try JSContext().unwrap("could not load the ice shard motion")
        js.evaluateScript(try String(contentsOf: script, encoding: .utf8))
        let counts = js.evaluateScript("""
            [0, 0.34, 1.02].map(age => hocSpellEffects.sampleIceShatter(40, age, 100, 120).length)
            """)?.toArray() as? [Int]
        try require(counts?.count == 3 && counts?[0] == 0 && (counts?[1] ?? 0) > 500 && counts?[2] == 0,
                    "the shared ice fragments did not appear and expire in the native display list")
        let pose = BattleCyclopsDeath.Pose(ground: CGPoint(x: 169, y: 168), size: CGSize(width: 64, height: 64),
                                          facing: 1, foot: 0.97, stretch: 0.7, cell: 38,
                                          direction: CGPoint(x: 1, y: 0), seed: 101)
        let viewport = CGRect(x: 0, y: 0, width: 336, height: 240)
        let initial = try BattleCyclopsDeath.frame(figure, key: "cyclops-test-cutout", pose: pose, elapsed: 0,
                                                   scale: 1, viewport: viewport).unwrap("could not render native Cyclops fragments")
        let burst = try BattleCyclopsDeath.frame(figure, key: "cyclops-test-cutout", pose: pose, elapsed: 1.08,
                                                 scale: 1, viewport: viewport).unwrap("could not render their motion")
        let pixels = try (initial.image.dataProvider?.data).unwrap("missing the intact fragment pixels") as Data
        let fragmented = try (burst.image.dataProvider?.data).unwrap("missing the fragmented pixels") as Data
        try require(stride(from: 3, to: pixels.count, by: 4).contains { pixels[$0] > 200 } && pixels != fragmented,
                    "the Metal effect did not preserve and fragment the cutout")
    }

    @MainActor
    private static func checkFairyDodge(_ setup: SandboxSetup, resources: URL, stealth: BattleStatusEffects.MissStealth) throws {
        let hydra = try setup.creatures.first { $0.name == "Hydra" }.unwrap("missing Hydra")
        let fairy = try setup.creatures.first { $0.name == "Fairy" }.unwrap("missing Fairy")
        let stacks = [SandboxStack(creature: hydra.id, team: .player, amount: hydra.amount, x: 3, y: 8),
                      SandboxStack(creature: fairy.id, team: .opponent, amount: fairy.amount, x: 12, y: 8)]
        let configurator = try SandboxLoadoutEngine(resources: resources)
        var outcomes = Set<Bool>()
        for seed: UInt32 in 142..<158 where outcomes.count < 2 {
            let (battle, _) = try configurator.prepare(map: .normal, stacks: stacks, catalogue: setup.creatures,
                                                       loadouts: [:], automated: [], boardSeed: seed)
            try require(battle.ready(), "could not start Hydra's duel against Fairy")
            var before = try battle.view()
            let target = try before.stacks.first { $0.name == fairy.name }.unwrap("missing the Fairy stack")
            var angle: BattleAttackAngle?
            for _ in 0..<8 {
                if before.activeStack?.name == hydra.name {
                    angle = before.attackOptions.first { $0.target == target.id }?.angles.first
                    if angle != nil { break }
                    let approach = try before.moves.min {
                        distance(from: hydra.footprint.cells(at: $0), to: target.cells) <
                            distance(from: hydra.footprint.cells(at: $1), to: target.cells)
                    }.unwrap("Hydra could not approach Fairy")
                    try require(battle.choose(approach), "Hydra's approach failed")
                } else {
                    try require(battle.perform(.endTurn), "could not advance to Hydra's turn")
                }
                before = try battle.view()
            }
            let attack = try angle.unwrap("Hydra could not aim Lightning Spin at Fairy")
            try require(battle.attack(target.id, from: attack), "Hydra's Lightning Spin failed")
            let after = try battle.view()
            let swing = try after.moments.first { $0.kind == .melee }.unwrap("missing Hydra's strike")
            let missed = swing.hurt?.contains(target.id) != true
            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            let impact = playback.started + playback.impactTime(for: target)
            let captions = playback.combatCues.filter { $0.statusName == "Miss" }
            let faded = playback.missStealthFrames(at: impact + stealth.peakMs / 1000)[target.id]?.opacity
            try require(missed ? captions.count == 1 && captions.first?.stack.id == target.id &&
                captions.first?.started == impact && faded.map { abs($0 - stealth.minimumOpacity) < 0.001 } == true :
                captions.isEmpty && faded == nil, "Fairy's miss feedback disagreed with Lightning Spin's damage for seed \(seed)")
            outcomes.insert(missed)
        }
        try require(outcomes.count == 2, "the Lightning Spin fixture must exercise both hits and Small Specie dodges")
    }
}
