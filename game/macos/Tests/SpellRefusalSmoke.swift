import Foundation

extension SkirmishSmoke {
    /// The owner armed Whirlpool and picked a Black Dragon (2026-12-17): nothing happened, and nothing said that
    /// Enchanted Skin refuses every spell. The board names the reason over the creature, as the web's does, and a
    /// click on it keeps the spell armed.
    @MainActor
    static func checkSpellRefusals(_ setup: SandboxSetup, resources: URL) throws {
        let caster = try setup.creatures.first { $0.name == "Magic Dragon" }.unwrap("missing the Whirlpool caster")
        let dragon = try setup.creatures.first { $0.name == "Black Dragon" }.unwrap("missing Black Dragon")
        let wolf = try setup.creatures.first { $0.name == "Wolf" }.unwrap("missing the castable target")
        // Small enemy stacks keep the Magic Dragon's stack power high enough for Whirlpool.
        let immune = SandboxStack(creature: dragon.id, team: .opponent, amount: 1, x: 13, y: 4)
        let open = SandboxStack(creature: wolf.id, team: .opponent, amount: 1, x: 13, y: 11)
        let battle = try setup.makeBattle(map: .normal, stacks: [
            SandboxStack(creature: caster.id, team: .player, amount: caster.amount, x: 3, y: 8), immune, open,
        ], automated: [], resources: resources)
        try require(battle.ready(), "could not start the spell refusal fixture")
        var turn = try battle.view()
        for _ in 0..<8 where turn.activeStack?.name != caster.name {
            try require(battle.perform(.endTurn), "could not reach the Whirlpool caster")
            turn = try battle.view()
        }
        let card = try turn.spells.first { $0.name == "Whirlpool" && $0.available }
            .unwrap("missing Whirlpool for \(turn.activeStack?.name ?? "nobody"): \(turn.spells.map { "\($0.name) \($0.available) \($0.unavailableReason ?? "")" })")
        try require(battle.chooseSpell(card.id), "could not arm Whirlpool")
        let armed = try battle.view()
        let actor = try armed.activeStack.unwrap("missing the armed caster")
        let blackDragon = try armed.stacks.first { $0.anchor == immune.anchor }.unwrap("missing the Black Dragon")
        let castable = try armed.stacks.first { $0.anchor == open.anchor }.unwrap("missing the Wolf")

        let refusal = try (armed.spellRefusals ?? []).first { $0.target == blackDragon.id }.unwrap("the Black Dragon had no reason")
        try require(refusal.line == "Black Dragon is immune to magic" && !refusal.aggr && !refusal.hidden,
                    "Enchanted Skin was not named: \(refusal.line)")
        let cell = immune.anchor
        try require(armed.actionHint(at: cell, target: blackDragon, canAttackHere: false) == "Black Dragon is immune to magic" &&
                    armed.actionHint(at: cell, target: blackDragon, canAttackHere: false, locale: Locale(identifier: "ru-RU")) ==
                    "Отряд «Чёрный дракон» невосприимчив к магии" &&
                    armed.actionHint(at: cell, target: blackDragon, canAttackHere: false, locale: Locale(identifier: "zh-Hans")) ==
                    "黑龙免疫魔法", "the hover did not say why the Black Dragon refuses Whirlpool")
        try require(armed.actionHint(at: actor.anchor ?? cell, target: actor, canAttackHere: false) ==
                    "Whirlpool can only target enemies", "the caster did not say Whirlpool is for enemies")
        try require(armed.spellTargets?.contains { $0.target == castable.id } == true &&
                    armed.spellRefusals?.contains { $0.target == castable.id } == false &&
                    armed.actionHint(at: open.anchor, target: castable, canAttackHere: false) == nil,
                    "a castable target got a refusal")
        try require(blackDragon.cells.allSatisfy { armed.spellRefusal(covering: $0) == refusal },
                    "a click on part of the Black Dragon lost its reason")

        // The click on the immune creature is refused and leaves the spell armed for another pick.
        try require(!battle.choose(cell) && (try battle.view()).preparedSpell == card.id, "the refused click disarmed Whirlpool")
        try require(battle.choose(open.anchor), "the Wolf refused Whirlpool")

        // A cell spell over a tile it cannot land on: Meteorite needs an enemy under its block.
        let mage = try setup.creatures.first { $0.name == "Battle Mage" }.unwrap("missing the Meteorite caster")
        let meteorBattle = try setup.makeBattle(map: .normal, stacks: [
            SandboxStack(creature: mage.id, team: .player, amount: mage.amount, x: 3, y: 8), open,
        ], automated: [], resources: resources)
        try require(meteorBattle.ready(), "could not start the Meteorite refusal fixture")
        var mageTurn = try meteorBattle.view()
        for _ in 0..<8 where mageTurn.activeStack?.name != mage.name {
            try require(meteorBattle.perform(.endTurn), "could not reach the Meteorite caster")
            mageTurn = try meteorBattle.view()
        }
        let meteorite = try mageTurn.spells.first { $0.name == "Meteorite" && $0.available }.unwrap("missing Meteorite")
        try require(meteorBattle.chooseSpell(meteorite.id), "could not arm Meteorite")
        let aimed = try meteorBattle.view()
        let empty = Cell(x: 6, y: 2)
        try require(!aimed.spellCells.contains(empty) && aimed.actionHint(at: empty, target: nil, canAttackHere: false) ==
                    "Cannot cast Meteorite here" &&
                    aimed.actionHint(at: empty, target: nil, canAttackHere: false, locale: Locale(identifier: "zh-Hans")) ==
                    "无法在此处施放「陨石」", "an empty tile did not say Meteorite cannot land there")
        let legal = try aimed.spellCells.first.unwrap("Meteorite had no legal tile")
        try require(aimed.actionHint(at: legal, target: nil, canAttackHere: false) == nil, "a legal drop got a refusal")
        try require(!meteorBattle.choose(empty) && (try meteorBattle.view()).preparedSpell == meteorite.id,
                    "the refused drop disarmed Meteorite")
    }

    /// Cowardice keeps a stack off any enemy with more cumulative hp. The engine refused the attack and the board said
    /// nothing; the hover now names it, as the web's does.
    static func checkCowardiceHint(_ snapshot: Data, opening: BattleView) throws {
        var document = try (JSONSerialization.jsonObject(with: snapshot) as? [String: Any]).unwrap("invalid battle fixture")
        var units = try (document["units"] as? [[String: Any]]).unwrap("missing Cowardice fixture units")
        for index in units.indices {
            var fields = try (units[index]["fields"] as? [String: Any]).unwrap("missing fixture unit fields")
            var properties = try (fields["unitProperties"] as? [String: Any]).unwrap("missing fixture unit properties")
            properties["applied_debuffs"] = ["Cowardice"]
            properties["applied_debuffs_laps"] = [3]
            properties["applied_debuffs_powers"] = [0]
            fields["unitProperties"] = properties
            fields["debuffs"] = [["name": "Cowardice", "power": 0, "lapsRemaining": 3]]
            units[index]["fields"] = fields
        }
        document["units"] = units
        let battle = try NativeBattle(snapshot: JSONSerialization.data(withJSONObject: document))
        try require(battle.configureSandbox(anchors: opening.stacks.compactMap(\.anchor), automated: []) && battle.ready(),
                    "could not start the Cowardice fixture")
        let view = try battle.view()
        let actor = try view.activeStack.unwrap("missing the cowardly stack")
        let enemies = view.stacks.filter { $0.team != actor.team }
        let bigger = try enemies.first { $0.cumulativeHealth > actor.cumulativeHealth }.unwrap("no enemy outweighs the active stack")
        try require(view.cowardiceTargets?.contains(bigger.id) == true, "the bridge lost the Cowardice target")
        let cell = try bigger.anchor.unwrap("missing the bigger stack's tile")
        try require(view.actionHint(at: cell, target: bigger, canAttackHere: false) == "Cowardice — can't attack \(bigger.name)" &&
                    view.actionHint(at: cell, target: bigger, canAttackHere: false, locale: Locale(identifier: "ru-RU")) ==
                    "Трусость — нельзя атаковать «\(GameLocalization.text(bigger.name, locale: Locale(identifier: "ru-RU")))»",
                    "Cowardice did not name the stack it keeps the active one off")
        for smaller in enemies where smaller.cumulativeHealth <= actor.cumulativeHealth {
            try require(view.cowardiceTargets?.contains(smaller.id) != true, "Cowardice barred a smaller stack")
        }
    }
}
