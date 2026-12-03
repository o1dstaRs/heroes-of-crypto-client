import Foundation
import JavaScriptCore

extension SkirmishSmoke {
    @MainActor
    static func checkHelpingHand(_ setup: SandboxSetup, resources: URL) throws {
        let satyr = try setup.creatures.first { $0.name == "Satyr" }.unwrap("missing Satyr")
        let squire = try setup.creatures.first { $0.name == "Squire" }.unwrap("missing the Helping Hand recipient")
        let arbalester = try setup.creatures.first { $0.name == "Arbalester" }.unwrap("missing the enemy shooter")
        let stacks = [SandboxStack(creature: satyr.id, team: .player, amount: satyr.amount, x: 3, y: 7),
                      SandboxStack(creature: squire.id, team: .player, amount: 1, x: 3, y: 9),
                      SandboxStack(creature: arbalester.id, team: .opponent, amount: arbalester.amount, x: 12, y: 9)]
        let engine = try setup.makeBattle(map: .normal, stacks: stacks, automated: [], resources: resources)
        func turn(_ creature: String) throws -> BattleView {
            var view = try engine.view()
            for _ in 0..<8 where view.activeStack?.name != creature {
                try require(engine.perform(.endTurn), "could not pass to \(creature)")
                view = try engine.view()
            }
            try require(view.activeStack?.name == creature, "could not reach \(creature)’s turn")
            return view
        }
        try require(engine.ready(), "could not start the Helping Hand fixture")
        let available = try turn(satyr.name)
        let caster = try available.activeStack.unwrap("missing the Helping Hand caster")
        let target = try available.stacks.first { $0.name == squire.name }.unwrap("missing the Helping Hand target")
        let cell = try target.anchor.unwrap("missing the recipient’s tile")
        let card = try available.spells.first { $0.name == "Helping Hand" && $0.available }.unwrap("Helping Hand was unavailable")
        try require(engine.chooseSpell(card.id), "could not prepare Helping Hand")
        let armed = try engine.view()
        try require(engine.choose(cell), "the engine refused the Helping Hand recipient")
        let cast = try engine.view()
        let recipient = try cast.stacks.first { $0.id == target.id }.unwrap("the recipient disappeared")
        try require(recipient.helpingHand == .init(caster: caster.id, penalty: caster.id),
                    "the Mac snapshot omitted the caster or penalty holder")
        let playback = BattlePlayback(moments: cast.moments, previous: armed, next: cast)
        let impact = try playback.actions.first { $0.moment.spell == "Helping Hand" }.unwrap("missing the recorded cast").impact
        if impact > 0 {
            try require(playback.helpingHandLinks(in: cast, elapsed: impact.nextDown, reducedMotion: false).isEmpty,
                        "the link appeared before the cast landed")
        }
        let live = playback.helpingHandLinks(in: cast, elapsed: impact, reducedMotion: false)
        try require(live.count == 1 && live.first?.caster.id == caster.id && live.first?.recipient.id == target.id,
                    "the Satyr link did not start at the cast or follow the correct recipient")
        try require(BattlePlayback().helpingHandLinks(in: cast, elapsed: 0, reducedMotion: false).count == 1,
                    "a hydrated battlefield lost its existing Helping Hand link")

        let beforeShot = try turn(arbalester.name)
        let continuing = BattlePlayback(moments: beforeShot.moments, previous: cast, next: beforeShot)
        try require(continuing.helpingHandLinks(in: beforeShot, elapsed: 0, reducedMotion: false).count == 1,
                    "the link disappeared on a turn handoff")
        try require(engine.choose(cell), "could not shoot the linked recipient")
        let defeated = try engine.view()
        try require(!defeated.stacks.contains { $0.id == target.id }, "the shot did not kill the linked recipient")
        let ending = BattlePlayback(moments: defeated.moments, previous: beforeShot, next: defeated)
        let lethalTime = ending.impactTime(for: recipient)
        try require(lethalTime > 0 && ending.helpingHandLinks(in: defeated, elapsed: lethalTime.nextDown, reducedMotion: false).count == 1 &&
                    ending.helpingHandLinks(in: defeated, elapsed: lethalTime, reducedMotion: false).isEmpty,
                    "the link must remain visible until the killing blow")

        let js = try JSContext().unwrap("could not create the Helping Hand renderer context")
        js.evaluateScript(try String(contentsOf: resources.appendingPathComponent("damage-spells.js"), encoding: .utf8))
        let checks = js.evaluateScript("""
            (() => {
                const sample = (to, time) => hocSpellEffects.sampleHelpingHandLink(
                    {x: 30, y: 70}, to, 52, 0.55, time, "satyr:ally:penalty");
                const close = (a, b) => Math.abs(a - b) < 0.0001;
                const first = sample({x: 180, y: 125}, 0);
                const moving = sample({x: 195, y: 105}, 0);
                const animated = sample({x: 180, y: 125}, 4);
                let count = 0, rings = 0;
                for (let i = 0; i < first.length; count++) {
                    if (first[i + 2] !== 1) return false;
                    if (first[i] === 1) {
                        const length = first[i + 12];
                        const last = i + 13 + length - 2;
                        if (!close(first[i + 9], 30) || !close(first[i + 10], 70) ||
                            !close(first[last], 150) || !close(first[last + 1] * first[i + 8] + 70, 125) ||
                            !close(moving[last], 165) || !close(moving[last + 1] * moving[i + 8] + 70, 105)) return false;
                        i += 13 + length;
                    } else if (first[i] === 2) {
                        i += 14;
                    } else if (first[i] === 3 && first[i + 15] > 0) {
                        rings++;
                        i += 16;
                    } else return false;
                }
                return count === 23 && rings === 4 && first.some((value, index) => value !== animated[index]);
            })()
            """)
        try require(checks?.toBool() == true, "the Mac bundle lost the web link’s motion, rings, or endpoints")
    }
}
