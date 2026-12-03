import Foundation
import Metal

extension SkirmishSmoke {
    @MainActor
    static func checkVineThrow(_ setup: SandboxSetup, artwork: BattlefieldArtwork, resources: URL) throws {
        let trent = try setup.creatures.first { $0.name == "Trent" }.unwrap("missing Trent")
        let squire = try setup.creatures.first { $0.name == "Squire" }.unwrap("missing Squire")
        let origin = Cell(x: 3, y: 8)
        let target = Cell(x: 13, y: 8)
        let battle = try setup.makeBattle(map: .normal, stacks: [
            SandboxStack(creature: trent.id, team: .player, amount: trent.amount, x: origin.x, y: origin.y),
            SandboxStack(creature: squire.id, team: .opponent, amount: squire.amount, x: target.x, y: target.y),
        ], automated: [], resources: resources)
        try require(battle.ready(), "could not start the Vine Throw duel")
        var before = try battle.view()
        if before.activeStack?.name != trent.name {
            try require(battle.perform(.endTurn), "could not reach Trent's casting turn")
            before = try battle.view()
        }
        let throwSpell = try before.spells.first { $0.name == "Vine Throw" }.unwrap("missing Vine Throw")
        try require(throwSpell.available && battle.chooseSpell(throwSpell.id), "could not arm Vine Throw")
        let armed = try battle.view()
        let opposing = try armed.stacks.first { $0.team == .opponent }.unwrap("missing Vine Throw target")
        try require(armed.vineAimTargets == [opposing.id], "the lane preview included an ineligible stack")
        let obstruction = Cell(x: 7, y: 8)
        let blocked = try BattleVineEffects.aim(from: origin, to: target, blockers: [obstruction]).unwrap("missing lane")
        try require(blocked.blocked && blocked.cells == (4...7).map { Cell(x: $0, y: 8) },
                    "the preview did not stop at the screening unit")
        try require(battle.choose(target), "the clear Vine Throw lane was refused")
        let after = try battle.view()
        let tiles = after.vineTiles ?? []
        let path = try BattleVineEffects.aim(from: origin, to: target).unwrap("missing clear lane")
        let unrootable = Set(armed.stones + armed.holes)
        try require(!path.blocked && tiles.map(\.cell) == path.cells.filter { !unrootable.contains($0) },
                    "native Vine Throw planted a different set of cells")
        let playback = BattlePlayback(moments: after.moments, previous: armed, next: after)
        let cast = try playback.vineCasts.first.unwrap("missing Vine Throw presentation cue")
        let windup = 0.376
        let flight = (0.22 + Double(path.cells.count) * 0.065) / (1.4 * 1.5 * 0.25)
        let contact = windup + flight
        try require(cast.origin == origin && cast.target == target &&
                    abs(cast.release.timeIntervalSince(playback.started) - windup) < 0.001,
                    "the native cast did not use the shortened web wind-up")
        try require(abs(playback.impactTime - contact) < 0.001 && playback.duration >= playback.impactTime,
                    "the snare and turn handoff did not wait for the web's travel time")

        if MTLCreateSystemDefaultDevice() != nil, Bundle.main.url(forResource: "trent-vine", withExtension: "webp") != nil {
            let vines = BattleVineEffects()
            let projection = BattlefieldProjection(data: artwork, width: 932, height: 900, legacySize: 900)
            func frame(_ tick: Int, tiles: [BattleTerrainTile]) -> BattleVineEffects.Frame? {
                vines.frame(tiles: tiles, playback: playback, projection: projection,
                            now: playback.started.addingTimeInterval(Double(tick) / 60), scale: 1, reduceMotion: false)
            }
            for tick in 0...22 {
                try require(frame(tick, tiles: tiles)?.layers.isEmpty == true, "the vine appeared before its release")
            }
            let halfway = Int(((windup + flight * 0.5) * 60).rounded())
            let settled = Int((contact * 60).rounded(.up)) + 1
            for tick in 23..<halfway { _ = frame(tick, tiles: tiles) }
            let partialFrame = try frame(halfway, tiles: tiles).unwrap("the vine disappeared during growth")
            let partial = try partialFrame.layers.first.unwrap("missing the growing vine")
            for tick in (halfway + 1)..<settled { _ = frame(tick, tiles: tiles) }
            let grown = try frame(settled, tiles: tiles).unwrap("the released vine disappeared")
            let art = try grown.layers.first.unwrap("Metal did not draw the vine ribbon")
            let progress = partial.bounds.width / art.bounds.width
            try require((0.42...0.58).contains(progress), "the vine did not reach the middle at half the web's travel time")
            let bytes = try (art.image.dataProvider?.data).unwrap("missing vine pixels") as Data
            try require(stride(from: 3, to: bytes.count, by: 4).contains { bytes[$0] > 0 },
                        "the web bark material produced a transparent vine on Mac")
            for tick in stride(from: settled + 1, through: settled + 260, by: 3) { _ = frame(tick, tiles: []) }
            try require(!vines.isVisible, "the expired vine still occupies a rendering layer")
        }

        var turn = after
        for _ in 0..<8 where turn.vineTiles?.isEmpty == false {
            try require(battle.perform(.endTurn), "could not advance through the vine's lifespan")
            turn = try battle.view()
        }
        try require(turn.vineTiles?.isEmpty == true, "the engine kept vines after their three laps")
    }
}
