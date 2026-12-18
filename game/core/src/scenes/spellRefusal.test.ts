import { afterEach, describe, expect, test } from "bun:test";

import {
    AbilityFactory,
    CREATURES_JSON,
    EffectFactory,
    GridConstants,
    GridSettings,
    HoCConfig,
    SpellHelper,
    SpellTargetType,
    TeamVals,
    Unit,
    UnitVals,
    type HoCMath,
    type Spell,
    type TeamType,
} from "@heroesofcrypto/common";

import { DEFAULT_LANGUAGE, setLanguage } from "../i18n/i18n";
import { hasTranslationIn } from "../i18n/translate";
import { translateSceneLogLine } from "./sceneLogTranslation";
import {
    classifySpellRefusal,
    genericSpellRefusal,
    spellRefusalLine,
    spellRefusalText,
    type ISpellRefusal,
} from "./spellRefusal";
import { SPELL_REFUSAL_TEMPLATES } from "./spellRefusalTemplates";

afterEach(() => setLanguage(DEFAULT_LANGUAGE, { persist: false }));

const gridSettings = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);

const FACTION_OF = new Map<string, string>();
for (const faction of Object.keys(CREATURES_JSON)) {
    const roster = (CREATURES_JSON as Record<string, unknown>)[faction];
    if (roster && typeof roster === "object") for (const name of Object.keys(roster)) FACTION_OF.set(name, faction);
}

let nextId = 0;
/** A stack as a live fight holds it: its stats derived once, so Enchanted Skin has raised its magic resist. */
const createUnit = (creatureName: string, team: TeamType = TeamVals.LEFT): Unit => {
    const faction = FACTION_OF.get(creatureName);
    if (!faction) throw new Error(`no creature ${creatureName}`);
    const effectFactory = new EffectFactory();
    const unit = Unit.createUnit(
        { ...HoCConfig.getCreatureConfig(team, faction, creatureName, "", 10), id: `refusal-${nextId++}` },
        gridSettings,
        team,
        UnitVals.CREATURE,
        new AbilityFactory(effectFactory),
        effectFactory,
        false,
    );
    unit.setStackPower(5);
    unit.adjustBaseStats(true, 1, 0, 0, 0, 0, 0);
    return unit;
};

const UNIT_TARGETS = new Set([
    SpellTargetType.ANY_ALLY,
    SpellTargetType.ANY_ENEMY,
    SpellTargetType.ENEMY_WITHIN_MOVEMENT_RANGE,
]);
const unitSpells = (caster: Unit): Spell[] =>
    caster.getSpells().filter((spell) => UNIT_TARGETS.has(spell.getSpellTargetType()));
const spellOf = (caster: Unit, name: string): Spell => {
    const spell = caster.getSpells().find((candidate) => candidate.getName() === name);
    if (!spell) throw new Error(`${caster.getName()} has no ${name}`);
    return spell;
};

const canCast = (caster: Unit, target: Unit, spell: Spell, cells?: HoCMath.XY[]): boolean =>
    !!SpellHelper.canCastSpell(
        false,
        gridSettings,
        [],
        caster,
        target,
        spell,
        target.getBaseCell(),
        target.getMagicResist(),
        target.hasMindAttackResistance(),
        target.canBeHealed(),
        cells,
    );

const isGeneric = (refusal: ISpellRefusal): boolean => refusal.template === "Cannot cast {spell} on {target}";

describe("the refusal names the rule canCastSpell refused by", () => {
    // Every creature that holds a unit-targeted spell, aimed at the whole roster on both sides, fresh, wounded with
    // losses, and carrying every status a spell can leave. Castling is asked with and without the target in reach.
    test("every refused target gets a reason, and no accepted target matches one", () => {
        const names = [...FACTION_OF.keys()];
        const casters = names.map((name) => createUnit(name)).filter((caster) => unitSpells(caster).length > 0);
        expect(casters.length).toBeGreaterThan(10);

        const statusNames = new Set<string>();
        for (const caster of casters) {
            for (const spell of unitSpells(caster)) {
                statusNames.add(spell.getName());
                for (const conflict of spell.getConflictsWith()) statusNames.add(conflict);
            }
        }
        const targets: Unit[] = [];
        for (const team of [TeamVals.LEFT, TeamVals.RIGHT]) {
            for (const name of names) {
                targets.push(createUnit(name, team));
                const hurt = createUnit(name, team);
                const properties = hurt.getUnitProperties();
                Object.assign(properties, { amount_died: 2, hp: Math.max(1, properties.max_hp - 1) });
                targets.push(hurt);
                const marked = createUnit(name, team);
                marked.getUnitProperties().applied_buffs.push(...statusNames);
                marked.getUnitProperties().applied_debuffs.push(...statusNames);
                targets.push(marked);
            }
        }

        const disagreements: string[] = [];
        const reasons = new Set<string>();
        let refused = 0;
        for (const caster of casters) {
            for (const spell of unitSpells(caster)) {
                const castling = spell.getSpellTargetType() === SpellTargetType.ENEMY_WITHIN_MOVEMENT_RANGE;
                for (const target of [caster, ...targets]) {
                    for (const cells of castling ? [[target.getBaseCell()], []] : [undefined]) {
                        const accepted = canCast(caster, target, spell, cells);
                        const refusal = classifySpellRefusal(caster, target, spell, {
                            enemyCellsWithinMovementRange: cells,
                        });
                        if (accepted !== isGeneric(refusal)) {
                            disagreements.push(
                                `${caster.getName()} ${spell.getName()} -> ${target.getName()} (team ${target.getTeam()}): ` +
                                    `canCastSpell ${accepted}, reason "${spellRefusalLine(refusal)}"`,
                            );
                        }
                        if (!accepted) {
                            refused++;
                            reasons.add(refusal.template);
                        }
                    }
                }
            }
        }
        expect(disagreements.slice(0, 10)).toEqual([]);
        expect(refused).toBeGreaterThan(1000);
        // The roster reaches every reason a fight can produce: a dead branch here means a rule changed underneath.
        expect([...reasons].sort()).toEqual(
            [
                "{target} is immune to magic",
                "{target} is immune to mind spells",
                "{target} is immune to {spell}",
                "{spell} can only target enemies",
                "{spell} can only target allies",
                "{target} cannot receive its own {spell}",
                "{target} already has {effect}",
                "{target} cannot be healed",
                "{target} is at full health",
                "{target} has no fallen creatures",
                "{target} cannot be resurrected",
                "{spell} can only be gifted up to level {level}",
                "{spell} needs a creature of the same size",
                "{target} is out of reach",
            ].sort(),
        );
    });

    test("a Black Dragon's Enchanted Skin turns Whirlpool away as magic immunity", () => {
        const magicDragon = createUnit("Magic Dragon");
        const blackDragon = createUnit("Black Dragon", TeamVals.RIGHT);
        const whirlpool = spellOf(magicDragon, "Whirlpool");

        expect(canCast(magicDragon, blackDragon, whirlpool)).toBe(false);
        const refusal = classifySpellRefusal(magicDragon, blackDragon, whirlpool);
        expect(spellRefusalLine(refusal)).toBe("Black Dragon is immune to magic");
        expect(spellRefusalText(refusal)).toBe("Black Dragon is immune to magic");
        setLanguage("ru", { persist: false });
        expect(spellRefusalText(refusal)).toBe("Отряд «Чёрный дракон» невосприимчив к магии");
        setLanguage("zh", { persist: false });
        expect(spellRefusalText(refusal)).toBe("黑龙免疫魔法");
    });

    test("the other common refusals read in plain words", () => {
        const magicDragon = createUnit("Magic Dragon");
        const whirlpool = spellOf(magicDragon, "Whirlpool");
        const line = (refusal: ISpellRefusal) => spellRefusalLine(refusal);

        expect(line(classifySpellRefusal(magicDragon, createUnit("Mermaid", TeamVals.RIGHT), whirlpool))).toBe(
            "Mermaid is immune to Whirlpool",
        );
        expect(line(classifySpellRefusal(magicDragon, createUnit("Berserker"), whirlpool))).toBe(
            "Whirlpool can only target enemies",
        );

        const mage = createUnit("Wandering Mage");
        expect(
            line(classifySpellRefusal(mage, createUnit("Tsar Cannon", TeamVals.RIGHT), spellOf(mage, "Misfortune"))),
        ).toBe("Tsar Cannon is immune to mind spells");

        const healer = createUnit("Healer");
        expect(line(classifySpellRefusal(healer, createUnit("Pikeman"), spellOf(healer, "Heal")))).toBe(
            "Pikeman is at full health",
        );
        expect(
            line(classifySpellRefusal(healer, createUnit("Pikeman", TeamVals.RIGHT), spellOf(healer, "Blessing"))),
        ).toBe("Blessing can only target allies");
    });

    test("a castable target is the generic line only, never a reason", () => {
        const magicDragon = createUnit("Magic Dragon");
        const berserker = createUnit("Berserker", TeamVals.RIGHT);
        const whirlpool = spellOf(magicDragon, "Whirlpool");
        expect(canCast(magicDragon, berserker, whirlpool)).toBe(true);
        expect(classifySpellRefusal(magicDragon, berserker, whirlpool)).toEqual(
            genericSpellRefusal(whirlpool, berserker),
        );
    });
});

describe("refusal wording", () => {
    test("every reason has Russian and Chinese", () => {
        for (const template of SPELL_REFUSAL_TEMPLATES) {
            expect({ template, ru: hasTranslationIn("ru", template), zh: hasTranslationIn("zh", template) }).toEqual({
                template,
                ru: true,
                zh: true,
            });
        }
    });

    test("the fight log translates the logged reason where it is read", () => {
        setLanguage("ru", { persist: false });
        expect(translateSceneLogLine("Black Dragon is immune to magic")?.text).toBe(
            "Отряд «Чёрный дракон» невосприимчив к магии",
        );
        expect(translateSceneLogLine("Mermaid is immune to Whirlpool")?.text).toBe(
            "Отряд «Русалка» невосприимчив к заклинанию «Водоворот»",
        );
        setLanguage("zh", { persist: false });
        expect(translateSceneLogLine("Wild Regeneration can only be gifted up to level 3")?.text).toBe(
            "「野性再生」只能赠予3级及以下的生物",
        );
    });
});
