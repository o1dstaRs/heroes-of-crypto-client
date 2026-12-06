import Foundation
import Metal

extension SkirmishSmoke {
    @MainActor
    static func checkGravechain(_ setup: SandboxSetup, artwork: BattlefieldArtwork, resources: URL) throws {
        let configurator = try SandboxLoadoutEngine(resources: resources)
        let artifact = try configurator.options.artifacts.first { $0.name == "Gravechain" }.unwrap("missing Gravechain")
        let elf = try setup.creatures.first { $0.name == "Elf" }.unwrap("missing Elf")
        let peasant = try setup.creatures.first { $0.name == "Peasant" }.unwrap("missing Peasant")
        let dragon = try setup.creatures.first { $0.name == "Black Dragon" }.unwrap("missing Black Dragon")
        let root = SandboxStack(creature: peasant.id, team: .opponent, amount: 250, x: 12, y: 5)
        let relay = SandboxStack(creature: dragon.id, team: .opponent, amount: 4, x: 13, y: 7)
        let last = SandboxStack(creature: peasant.id, team: .opponent, amount: 250, x: 12, y: 8)
        let army = [SandboxStack(creature: elf.id, team: .player, amount: 4, x: 3, y: 5), root, relay, last]
        let style = try BattleGravechain.Style.bundled.unwrap("missing shared Gravechain timing")

        // Find a deterministic roll sequence that binds the root on the first arrow and the far stack on the second.
        for seed in UInt32(1)...64 {
            let (battle, _) = try configurator.prepare(map: .normal, stacks: army, catalogue: setup.creatures,
                loadouts: [.player: SandboxLoadout(tier2: artifact.id)], automated: [], boardSeed: seed)
            try require(battle.ready(), "could not start the Gravechain fight")
            var before = try battle.view()
            for _ in army where before.activeStack?.name != elf.name {
                try require(battle.perform(.endTurn), "could not reach the Gravechain carrier")
                before = try battle.view()
            }
            let shooter = try before.activeStack.unwrap("missing the Gravechain shooter")
            let struck = try before.stacks.first { $0.anchor == root.anchor }.unwrap("missing the initial target")
            let bridge = try before.stacks.first { $0.anchor == relay.anchor }.unwrap("missing the magic-immune relay")
            let distant = try before.stacks.first { $0.anchor == last.anchor }.unwrap("missing the last target")
            try require(shooter.name == elf.name && battle.choose(root.anchor), "the Gravechain shot was refused")
            let after = try battle.view()
            let strikes = after.moments.flatMap(\.playbackMoments).filter { $0.kind == .shot }
            guard strikes.count == 2, let first = strikes[0].gravechains?.first, let second = strikes[1].gravechains?.first,
                  first.links.filter(\.applied).map(\.target) == [struck.id],
                  second.links.filter(\.applied).map(\.target) == [distant.id] else { continue }

            let parents: [Int?] = [nil, struck.id, bridge.id]
            let targets = [struck.id, bridge.id, distant.id]
            for wave in [first, second] {
                try require(wave.source == shooter.id, "Gravechain lost its source")
                try require(wave.links.map(\.target) == targets && wave.links.map(\.parent) == parents,
                            "Gravechain lost its path through the magic-immune footprint")
                try require(wave.links.map(\.depth) == [0, 1, 2], "Gravechain lost the hop order")
            }
            try require(second.links.allSatisfy { link in
                let cells = before.stacks.first { $0.id == link.target }?.cells ?? []
                return link.position.point == BattlefieldProjection.logicalCenter(cells)
            }, "Gravechain anchors must use the actual footprint centers")

            let playback = BattlePlayback(moments: after.moments, previous: before, next: after)
            let shots = playback.actions.filter { $0.moment.actor == shooter.id }
            let cues = playback.combatCues.filter { $0.statusName == "Gravebound" }
            try require(shots.count == 2 && playback.gravechains.count == 2 && cues.map(\.stack.id) == [struck.id, distant.id],
                        "each shot needs its own wave and only applied links need a status cue")
            for (wave, shot) in zip(playback.gravechains, shots) {
                try require(abs(wave.started.timeIntervalSince(playback.started) - shot.impact) < 0.00001,
                            "Gravechain started before its arrow hit")
            }
            // The browser's hops run on its quarter-speed effect clock: two of them take 2.72 real seconds.
            let hops = BrowserEffectClock.real(2 * style.hop)
            try require(abs(cues[1].started.timeIntervalSince(playback.gravechains[1].started) - hops) < 0.00001 &&
                        abs(hops - 2.72) < 0.00001, "the far Gravebound cue must appear as the chain arrives")

            if MTLCreateSystemDefaultDevice() != nil {
                let projection = BattlefieldProjection(data: artwork, width: 1200, height: 850, legacySize: 850)
                let material = BattleGravechain()
                let wave = playback.gravechains[1]
                func draw(_ time: TimeInterval) -> [BattleGravechain.Frame] {
                    material.frames(waves: [wave], projection: projection, now: wave.started.addingTimeInterval(time), scale: 1)
                }
                try require(draw(-0.01).isEmpty, "the shader rendered before arrow contact")
                let frame = try draw(hops + 0.2).first.unwrap("Metal did not render the Gravechain shader")
                let pixels = try (frame.image.dataProvider?.data).unwrap("missing Metal render pixels") as Data
                try require(stride(from: 3, to: pixels.count, by: 4).contains { pixels[$0] > 170 },
                            "the shackle produced no visible metal")
                try require(!draw(hops + BrowserEffectClock.real(style.afterglow) - 0.05).isEmpty &&
                            draw(hops + BrowserEffectClock.real(style.afterglow) + 0.01).isEmpty,
                            "Gravechain must hold its afterglow, then expire")
            }
            return
        }
        throw EngineError(message: "could not exercise separate Gravechain waves on two real arrows")
    }
}
