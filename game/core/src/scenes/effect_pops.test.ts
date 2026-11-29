import { dullingDefenseRecipientIds } from "./effect_pops";
import { describe, expect, test } from "bun:test";

import {
    animatableEffectNames,
    diffUnitEffects,
    dullingDefenseApplicationCount,
    battleRoarAppliedUnitIds,
    isAuraEffectName,
} from "./effect_pops";
import type { GameEvent } from "@heroesofcrypto/common";

const set = (...names: string[]): Set<string> => new Set(names);

test("Battle Roar animates actual successful recipients once per cast, including refreshes", () => {
    const event: GameEvent = {
        type: "effects_applied",
        applications: [
            { unitId: "ally-a", name: "Battle Roar", kind: "buff" },
            { unitId: "ally-b", name: "Battle Roar", kind: "buff" },
            { unitId: "ally-a", name: "Battle Roar", kind: "buff" },
            { unitId: "resisted", name: "Battle Roar", kind: "buff", resisted: true },
            { unitId: "other", name: "Courage", kind: "buff" },
        ],
    };
    expect(battleRoarAppliedUnitIds([event])).toEqual(["ally-a", "ally-b"]);
    expect(battleRoarAppliedUnitIds([event])).toEqual(["ally-a", "ally-b"]);
    expect(battleRoarAppliedUnitIds(undefined)).toEqual([]);
    expect(animatableEffectNames(["Battle Roar"]).size).toBe(0);
});

describe("isAuraEffectName / animatableEffectNames", () => {
    test("recognises aura effects by their real applied effect name (aura_effects.json) and the ' Aura' suffix", () => {
        // The ABILITY name carries the suffix...
        expect(isAuraEffectName("Luck Aura")).toBe(true);
        expect(isAuraEffectName("War Anger Aura")).toBe(true);
        expect(isAuraEffectName("Range Null Field Aura")).toBe(true);
        // ...but the EFFECT that actually lands on a unit is the SHORT name (ability "Pegasus Might Aura"
        // applies effect "Pegasus Might") — the real source of the aura-pop bug. Those must count too.
        expect(isAuraEffectName("Luck")).toBe(true);
        expect(isAuraEffectName("Pegasus Might")).toBe(true);
        expect(isAuraEffectName("War Anger")).toBe(true);
        expect(isAuraEffectName("Disguise")).toBe(true);
        expect(isAuraEffectName("Flesh Shield Aura")).toBe(true);
        expect(isAuraEffectName("Flesh Shield")).toBe(true);
        // Directly-applied (cast) debuffs are not auras.
        expect(isAuraEffectName("Sadness")).toBe(false);
        expect(isAuraEffectName("Quagmire")).toBe(false);
        // A name that merely contains the word isn't an aura.
        expect(isAuraEffectName("Aura Blade")).toBe(false);
    });

    test("filters out aura effects (short applied names) and empties, keeping directly-applied effects", () => {
        const names = animatableEffectNames(["Sadness", "Luck", "", "Quagmire", "Pegasus Might", "War Anger Aura"]);
        expect([...names]).toEqual(["Sadness", "Quagmire"]);
    });

    test("continuous auras and army blessings do not pop or tint the unit when refreshed", () => {
        expect(
            animatableEffectNames([
                "Luck",
                "Sharpened Weapons Blessing",
                "Pegasus Might",
                "Luck Blessing",
                "Sylvan Focus Blessing",
                "Tie up the Horses Blessing",
                "Pegasus Might Blessing",
                "Wolf Trail Blessing",
                "Angelic Host Blessing",
                "Arcane Ward Blessing",
                "Warding Mane Blessing",
                "Arrows Wingshield Blessing",
                "Rallying Volley Blessing",
                "Ember Covenant Blessing",
            ]).size,
        ).toBe(0);
        const refreshed = animatableEffectNames(["Arrows Wingshield Blessing", "Warding Mane Blessing"]);
        const diff = diffUnitEffects(new Set(), new Set(), new Set(), refreshed);
        expect(diff.newBuffs).toEqual([]);
        expect(diff.flash).toBe("none");
    });

    test("the passive 'Pegasus Light' team mark is never animated (not an aura, but still excluded)", () => {
        expect(isAuraEffectName("Pegasus Light")).toBe(false);
        expect(animatableEffectNames(["Pegasus Light"]).size).toBe(0);
        expect([...animatableEffectNames(["Pegasus Light", "Sadness"])]).toEqual(["Sadness"]);
    });

    test("Dulling Defense is event-driven instead of appearing from persistent snapshot state", () => {
        expect([...animatableEffectNames(["Dulling Defense", "Sadness"])]).toEqual(["Sadness"]);
    });
});

describe("dullingDefenseApplicationCount", () => {
    const applied = (applications: Extract<GameEvent, { type: "effects_applied" }>["applications"]): GameEvent => ({
        type: "effects_applied",
        applications,
    });

    test("returns zero before a connecting strike applies the debuff", () => {
        const miss = {
            type: "unit_attacked",
            attackerId: "orc",
            targetId: "goblin",
            attackType: "melee",
            damage: { missed: true },
        } as unknown as GameEvent;
        expect(dullingDefenseApplicationCount([miss], "orc")).toBe(0);
    });

    test("targets only the unit actually dulled by the hit", () => {
        const events = [
            applied([
                { unitId: "orc", name: "Dulling Defense", kind: "debuff", laps: 15 },
                { unitId: "goblin", name: "Stun", kind: "effect", laps: 1 },
            ]),
        ];
        expect(dullingDefenseApplicationCount(events, "orc")).toBe(1);
        expect(dullingDefenseApplicationCount(events, "goblin")).toBe(0);
    });

    test("counts each landed application and ignores resisted or unrelated records", () => {
        const events = [
            applied([
                { unitId: "orc", name: "Dulling Defense", kind: "debuff", laps: 15 },
                { unitId: "orc", name: "Dulling Defense", kind: "debuff", laps: 15 },
                { unitId: "orc", name: "Dulling Defense", kind: "debuff", resisted: true },
                { unitId: "orc", name: "Weakness", kind: "debuff", laps: 2 },
            ]),
        ];
        expect(dullingDefenseApplicationCount(events, "orc")).toBe(2);
    });

    test("names each dulled unit once, attacker or target", () => {
        const events = [
            applied([
                { unitId: "orc", name: "Dulling Defense", kind: "debuff", laps: 15 },
                { unitId: "knight", name: "Dulling Defense", kind: "debuff", laps: 15 },
                { unitId: "orc", name: "Dulling Defense", kind: "debuff", laps: 15 },
            ]),
        ];
        expect(dullingDefenseRecipientIds(events)).toEqual(["orc", "knight"]);
        expect(dullingDefenseRecipientIds(undefined)).toEqual([]);
    });
});

describe("diffUnitEffects", () => {
    test("seeds silently on first sight (previous sets missing) — animates nothing", () => {
        const diff = diffUnitEffects(undefined, undefined, set("Sadness"), set("Courage"));
        expect(diff.seeded).toBe(true);
        expect(diff.newDebuffs).toEqual([]);
        expect(diff.newBuffs).toEqual([]);
        expect(diff.flash).toBe("none");
    });

    test("seeds when only one of the two previous sets is missing", () => {
        // Defensive: the maps are written together, but a single missing set must still seed (not crash
        // / not treat every current effect as brand new).
        expect(diffUnitEffects(set(), undefined, set("Sadness"), set()).seeded).toBe(true);
        expect(diffUnitEffects(undefined, set(), set(), set("Courage")).seeded).toBe(true);
    });

    test("pops only the newly-applied debuff, not ones already shown", () => {
        const diff = diffUnitEffects(set("Sadness"), set(), set("Sadness", "Quagmire"), set());
        expect(diff.seeded).toBe(false);
        expect(diff.newDebuffs).toEqual(["Quagmire"]);
        expect(diff.newBuffs).toEqual([]);
        expect(diff.flash).toBe("debuff");
    });

    test("pops a newly-applied buff with the green wash", () => {
        const diff = diffUnitEffects(set(), set(), set(), set("Courage"));
        expect(diff.newBuffs).toEqual(["Courage"]);
        expect(diff.newDebuffs).toEqual([]);
        expect(diff.flash).toBe("buff");
    });

    test("a debuff hit takes wash priority over a simultaneously-applied buff", () => {
        const diff = diffUnitEffects(set(), set(), set("Weakness"), set("Courage"));
        expect(diff.newDebuffs).toEqual(["Weakness"]);
        expect(diff.newBuffs).toEqual(["Courage"]);
        expect(diff.flash).toBe("debuff");
    });

    test("no change → nothing pops and no wash", () => {
        const diff = diffUnitEffects(set("Sadness"), set("Courage"), set("Sadness"), set("Courage"));
        expect(diff.newDebuffs).toEqual([]);
        expect(diff.newBuffs).toEqual([]);
        expect(diff.flash).toBe("none");
        expect(diff.seeded).toBe(false);
    });

    test("a removed (expired) effect does not pop, and re-applying it later pops again", () => {
        // Expire: Sadness drops off — no pop.
        const expired = diffUnitEffects(set("Sadness"), set(), set(), set());
        expect(expired.newDebuffs).toEqual([]);
        expect(expired.flash).toBe("none");
        // Re-apply: Sadness comes back after being absent — pops again.
        const reapplied = diffUnitEffects(set(), set(), set("Sadness"), set());
        expect(reapplied.newDebuffs).toEqual(["Sadness"]);
        expect(reapplied.flash).toBe("debuff");
    });

    test("reports multiple newly-applied debuffs from a single Spit Ball volley in order", () => {
        const diff = diffUnitEffects(set(), set(), set("Sadness", "Quagmire", "Weakness"), set());
        expect(diff.newDebuffs).toEqual(["Sadness", "Quagmire", "Weakness"]);
        expect(diff.flash).toBe("debuff");
    });

    test("an aura gained as a unit moves into range does NOT pop (filtered before diff)", () => {
        // Raw buff lists as the scene would read them, using the REAL applied effect names (short, no
        // " Aura" suffix): the unit moves into a Luck aura and gains the Hidden buff.
        // The generic pop draws Hidden.
        const prevBuffs = animatableEffectNames(["War Anger"]); // already standing in an aura
        const currentBuffs = animatableEffectNames(["War Anger", "Luck", "Hidden"]);
        const diff = diffUnitEffects(set(), prevBuffs, set(), currentBuffs);
        expect(diff.newBuffs).toEqual(["Hidden"]);
        expect(diff.flash).toBe("buff");
    });
});
