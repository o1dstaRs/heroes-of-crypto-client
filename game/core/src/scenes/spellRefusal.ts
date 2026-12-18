import {
    elementalSpellMultiplier,
    SpellHelper,
    SpellPowerType,
    SpellTargetType,
    type HoCMath,
    type Spell,
    type Unit,
} from "@heroesofcrypto/common";

import { t, tf } from "../i18n/i18n";
import type { SPELL_REFUSAL_TEMPLATES } from "./spellRefusalTemplates";

/**
 * Why an armed spell cannot land on the creature the player chose, in the words the board and the fight log show.
 *
 * SpellHelper.canCastSpell stays the only rule that decides a cast: the click, the touch confirmation and the hover
 * ask it. This module only NAMES the rule that said no, so it walks canCastSpell's branches in the same order and
 * reads the same inputs. spellRefusal.test.ts runs every unit-targeted spell against the roster and holds the two
 * together: a target canCastSpell accepts is never explained, and one it refuses always gets a reason.
 *
 * The owner's report (2026-12-17): Whirlpool armed on a phone, a Black Dragon tapped, "Cast spell / Confirm" asked,
 * then nothing. "Mb it should tell something that I cannot cast on black dragon".
 */

/** Lines the fight log already knew before this module, reused for the refusals they describe. */
type ExistingRefusalTemplate =
    | "Cannot cast {spell} on {target}"
    | "Cannot cast {spell}"
    | "{spell} is blocked by {blocker}"
    | "{spell} is blocked by an obstacle"
    | "{actor} cannot cast spells right now"
    | "{spell} has no casts left"
    | "{spell} needs stack power {power} — {caster} has {own}";

export type SpellRefusalTemplate = (typeof SPELL_REFUSAL_TEMPLATES)[number] | ExistingRefusalTemplate;

export interface ISpellRefusal {
    template: SpellRefusalTemplate;
    /** English values. Names are translated where the line is shown, numbers are kept. */
    values: Readonly<Record<string, string>>;
}

/** Slots that hold a unit, spell or effect name; the rest are numbers. */
const NAME_SLOTS = new Set(["target", "spell", "effect", "blocker", "actor", "caster"]);

const fill = (template: string, values: Readonly<Record<string, string>>): string =>
    template.replace(/\{(\w+)\}/g, (slot, name: string) => values[name] ?? slot);

/** The English line: what the fight log stores (it is translated where it is read). */
export const spellRefusalLine = (refusal: ISpellRefusal): string => fill(refusal.template, refusal.values);

/** The line in the picked language, as the board shows it. */
export const spellRefusalText = (refusal: ISpellRefusal): string =>
    tf(
        refusal.template,
        Object.fromEntries(
            Object.entries(refusal.values).map(([slot, value]) => [slot, NAME_SLOTS.has(slot) ? t(value) : value]),
        ),
    );

export const genericSpellRefusal = (spell: Spell, target: Unit): ISpellRefusal => ({
    template: "Cannot cast {spell} on {target}",
    values: { spell: spell.getName(), target: target.getName() },
});

/** Inputs canCastSpell takes beyond the caster, target and spell. */
export interface ISpellRefusalContext {
    /** Castling's swap targets: the anchor cells of the enemies inside the caster's reach. */
    enemyCellsWithinMovementRange?: readonly HoCMath.XY[];
}

/**
 * The rule canCastSpell refused this target by. Ask only after canCastSpell said no: a target it would accept may
 * still match a branch here. Returns the generic line when no branch explains the refusal (a forced Aggr target is
 * reported by its own hint before this is asked).
 */
export const classifySpellRefusal = (
    caster: Unit,
    target: Unit,
    spell: Spell,
    context: ISpellRefusalContext = {},
): ISpellRefusal => {
    const spellName = spell.getName();
    const targetName = target.getName();
    const named = (template: SpellRefusalTemplate, extra: Record<string, string> = {}): ISpellRefusal => ({
        template,
        values: { spell: spellName, target: targetName, ...extra },
    });

    // isSpellUsableByCaster, then a remaining copy of the spell in the caster's book.
    if (caster.hasEffectActive("Break")) {
        return { template: "{actor} cannot cast spells right now", values: { actor: caster.getName() } };
    }
    const remaining = caster
        .getSpells()
        .some((candidate) => candidate.getName() === spellName && candidate.isRemaining());
    if (!spell.isRemaining() || !remaining) {
        return { template: "{spell} has no casts left", values: { spell: spellName } };
    }
    if (spell.getMinimalCasterStackPower() > caster.getStackPower()) {
        return {
            template: "{spell} needs stack power {power} — {caster} has {own}",
            values: {
                spell: spellName,
                power: `${spell.getMinimalCasterStackPower()}`,
                caster: caster.getName(),
                own: `${caster.getStackPower()}`,
            },
        };
    }
    if (spell.getLapsTotal() <= 0) {
        return genericSpellRefusal(spell, target);
    }

    const sameTeam = caster.getTeam() === target.getTeam();
    // canCastSpell's isSelfCast: the caster itself, or another stack of the same creature on its side.
    const selfCastRefused =
        !spell.isSelfCastAllowed() &&
        (caster.getId() === target.getId() || (caster.getName() === target.getName() && sameTeam));
    const magicImmune = target.getMagicResist() === 100;
    const alreadyApplied = (): ISpellRefusal | undefined => {
        const carries = (name: string): boolean =>
            spell.isBuff() ? target.hasStatusBuffApplied(name) : target.hasStatusApplied(name);
        // The Blacksmith's runes stack, so carrying one is no reason to refuse another.
        const stacks = spell.isBuff() && (spellName === "Armor Rune" || spellName === "Weapon Rune");
        if (!stacks && carries(spellName)) {
            return named("{target} already has {effect}", { effect: spellName });
        }
        const conflict = spell.getConflictsWith().find(carries);
        return conflict ? named("{target} already has {effect}", { effect: conflict }) : undefined;
    };

    if (spell.getPowerType() === SpellPowerType.RESURRECT) {
        if (!sameTeam) return named("{spell} can only target allies");
        if (target.getAmountDied() <= 0) return named("{target} has no fallen creatures");
        if (!target.canBeResurrected()) return named("{target} cannot be resurrected");
        if (selfCastRefused) return named("{target} cannot receive its own {spell}");
        return genericSpellRefusal(spell, target);
    }

    if (spell.getPowerType() === SpellPowerType.HEAL) {
        if (!sameTeam) return named("{spell} can only target allies");
        if (spell.isGiftable()) {
            if (target.hasAbilityActive(spellName))
                return named("{target} already has {effect}", { effect: spellName });
            if (target.getLevel() > spell.getMaximumGiftLevel()) {
                return named("{spell} can only be gifted up to level {level}", {
                    level: `${spell.getMaximumGiftLevel()}`,
                });
            }
        } else {
            if (magicImmune) return named("{target} is immune to magic");
            if (!target.canBeHealed()) return named("{target} cannot be healed");
            if (target.getHp() >= target.getMaxHp()) return named("{target} is at full health");
        }
        if (selfCastRefused) return named("{target} cannot receive its own {spell}");
        return genericSpellRefusal(spell, target);
    }

    const targetType = spell.getSpellTargetType();
    if (targetType === SpellTargetType.ANY_ALLY) {
        if (!sameTeam) return named("{spell} can only target allies");
        if (magicImmune) return named("{target} is immune to magic");
        if (selfCastRefused) return named("{target} cannot receive its own {spell}");
        return alreadyApplied() ?? genericSpellRefusal(spell, target);
    }

    if (targetType === SpellTargetType.ANY_ENEMY || targetType === SpellTargetType.ENEMY_WITHIN_MOVEMENT_RANGE) {
        if (sameTeam) return named("{spell} can only target enemies");
        if (targetType === SpellTargetType.ENEMY_WITHIN_MOVEMENT_RANGE) {
            if (!SpellHelper.hasSwappableFootprint(caster, target))
                return named("{spell} needs a creature of the same size");
            const anchor = target.getBaseCell();
            const reachable = context.enemyCellsWithinMovementRange?.some(
                (cell) => cell.x === anchor?.x && cell.y === anchor?.y,
            );
            if (!reachable) return named("{target} is out of reach");
        }
        if (magicImmune) return named("{target} is immune to magic");
        if (spell.getPowerType() === SpellPowerType.MIND && target.hasMindAttackResistance()) {
            return named("{target} is immune to mind spells");
        }
        const elementMultiplier = elementalSpellMultiplier({
            element: spell.getElement(),
            targetIsFireElement: target.hasAbilityActive("Fire Element"),
            targetIsWaterElement: target.hasAbilityActive("Water Element"),
            targetIsWindElement: target.hasAbilityActive("Wind Element"),
            targetIsEarthElement: target.hasAbilityActive("Earth Element"),
        });
        if (elementMultiplier <= 0) return named("{target} is immune to {spell}");
        return alreadyApplied() ?? genericSpellRefusal(spell, target);
    }

    return genericSpellRefusal(spell, target);
};
