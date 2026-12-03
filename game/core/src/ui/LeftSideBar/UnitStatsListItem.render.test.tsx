import { expect, test } from "bun:test";
import {
    AttackVals,
    FactionVals,
    HoCConfig,
    HoCConstants,
    TeamVals,
    type UnitProperties,
} from "@heroesofcrypto/common";
import { CacheProvider } from "@emotion/react";
import createCache from "@emotion/cache";
import { CssVarsProvider } from "@mui/joy/styles";
import { renderToStaticMarkup } from "react-dom/server.node";
import React from "react";

import { UnitStatsListItem } from "./UnitStatsListItem";
import { formatSidebarStat } from "./sidebarMetrics";
import { SYNERGY_KEY_TO_IMAGE } from "./SynergiesConstants";
import { hocJoyTheme } from "../hocTheme";
import { PixiScene } from "../../pixi/PixiScene";
import type { IVisibleOverallImpact } from "../../scenes/VisibleState";

const shooter = (shots: number): UnitProperties => {
    const unit = HoCConfig.getCreatureConfig(TeamVals.LEFT, "Chaos", "Orc", "orc_512", 2);
    // A shooter can also carry artifact-granted scrolls. This used to push ammunition into a fourth row.
    return { ...unit, range_shots: shots, range_shots_mod: 0, spells: ["Bless"], can_cast_spells: true };
};

const renderedUnit = (
    unitProperties: UnitProperties,
    overallImpact: IVisibleOverallImpact = { abilities: [], buffs: [], debuffs: [] },
) =>
    renderToStaticMarkup(
        <CacheProvider value={createCache({ key: "hoc-stats-test" })}>
            <CssVarsProvider theme={hocJoyTheme}>
                <UnitStatsListItem
                    unitProperties={unitProperties}
                    overallImpact={overallImpact}
                    factionType={FactionVals.NO_FACTION}
                />
            </CssVarsProvider>
        </CacheProvider>,
    );

const renderedStats = async (unitProperties: UnitProperties) => {
    const html = renderedUnit(unitProperties);
    const stats = { cells: 0, shots: "", distance: "", scrolls: "" };
    const readText = (key: "shots" | "distance" | "scrolls") => ({
        text(chunk: { text: string }) {
            stats[key] += chunk.text;
        },
    });
    await new HTMLRewriter()
        .on('[aria-label="Unit stats"] > div', {
            element() {
                stats.cells += 1;
            },
        })
        .on('[aria-label="Number of ranged shots"] span', readText("shots"))
        .on('[aria-label="Ranged shot distance in cells"] span', readText("distance"))
        .on('[aria-label="Magic scrolls left to cast"] span', readText("scrolls"))
        .transform(new Response(html))
        .text();
    return stats;
};

test.each([0, 1, 4])("shows Bitter Experience at %i stacks with its accumulated bonus", async (stacks) => {
    const unit = HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Peasant", "peasant_512", 10);
    unit.bitter_experience_stacks = stacks;
    const impact = (Object.create(PixiScene.prototype) as PixiScene).getUnitVisibleImpact(unit);
    const ability = impact.abilities.find((candidate) => candidate.name === "Bitter Experience")!;
    expect(ability.stacks).toBe(stacks);
    expect(ability.description).toContain(`Current stacks: ${stacks} (+${stacks} armor, +${stacks} movement).`);

    let displayed = "";
    await new HTMLRewriter()
        .on(`[aria-label="Current stacks: ${stacks}"]`, {
            text(chunk) {
                displayed += chunk.text;
            },
        })
        .transform(new Response(renderedUnit(unit, impact)))
        .text();
    expect(displayed).toBe(String(stacks));
});

test("leaves the Bitter Experience count unknown when an older ranked server omits it", () => {
    const unit = HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Peasant", "peasant_512", 10);
    delete unit.bitter_experience_stacks;
    const impact = (Object.create(PixiScene.prototype) as PixiScene).getUnitVisibleImpact(unit);
    const ability = impact.abilities.find((candidate) => candidate.name === "Bitter Experience")!;
    expect(ability.stacks).toBeUndefined();
    expect(ability.description).not.toContain("Current stacks:");
});

test.each([1, 3])("shows the Triumphant Roar buff's %i accumulated Attack points", (stacks) => {
    const unit = HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Squire", "squire_512", 10);
    unit.applied_buffs = [HoCConstants.TRIUMPHANT_ROAR];
    unit.applied_buffs_laps = [HoCConstants.NUMBER_OF_LAPS_TOTAL];
    unit.applied_buffs_descriptions = ["Earned Attack for the rest of the fight.;;"];
    unit.applied_buffs_powers = [stacks];
    const impact = (Object.create(PixiScene.prototype) as PixiScene).getUnitVisibleImpact(unit);
    expect(impact.buffs[0]).toMatchObject({ smallTextureName: "triumphant_roar_256", stacks });
    expect(renderedUnit(unit, impact)).toContain('aria-label="Current stacks: ' + stacks + '"');
});

test.each([
    { power: 2, description: "Base attack permanently reduced by 2.;;", amount: 2 },
    { power: 0, description: "Base attack permanently reduced by {}.;4.5;", amount: 4.5 },
])(
    "shows Dulling Defense's $amount points of base attack loss on the debuff icon",
    async ({ power, description, amount }) => {
        const unit = HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Squire", "squire_512", 10);
        unit.applied_debuffs = ["Dulling Defense"];
        unit.applied_debuffs_laps = [HoCConstants.NUMBER_OF_LAPS_TOTAL];
        unit.applied_debuffs_descriptions = [description];
        unit.applied_debuffs_powers = [power];
        const impact = (Object.create(PixiScene.prototype) as PixiScene).getUnitVisibleImpact(unit);
        expect(impact.debuffs[0]).toMatchObject({ name: "Dulling Defense", baseAttackReduction: amount });

        let displayed = "";
        await new HTMLRewriter()
            .on(`[aria-label="Dulling Defense"] [aria-label="${amount} base attack lost"]`, {
                text(chunk) {
                    displayed += chunk.text;
                },
            })
            .transform(new Response(renderedUnit(unit, impact)))
            .text();
        expect(displayed).toBe(`−${amount}`);
    },
);

test.each([{ shots: 6 }, { shots: 5 }, { shots: 0 }])(
    "shows $shots remaining shots alongside scrolls within the three-row stat grid",
    async ({ shots }) => {
        const unit = shooter(shots);
        expect(await renderedStats(unit)).toEqual({
            cells: 9,
            shots: String(shots),
            distance: formatSidebarStat(unit.shot_distance),
            scrolls: "1",
        });
    },
);

test("keeps a native shooter's ammunition visible while melee is selected", async () => {
    const unit = { ...shooter(3), attack_type_selected: AttackVals.MELEE };
    expect((await renderedStats(unit)).shots).toBe("3");
});

test("uses granted ammunition for a melee creature that gains ranged attacks", async () => {
    const unit = { ...shooter(0), attack_type: AttackVals.MELEE, range_shots_mod: 9 };
    expect((await renderedStats(unit)).shots).toBe("9");
});

test("does not add ranged stats for a melee-only creature", async () => {
    const unit = { ...shooter(0), attack_type: AttackVals.MELEE, shot_distance: 0 };
    expect(await renderedStats(unit)).toEqual({ cells: 8, shots: "", distance: "", scrolls: "1" });
});

test("new temporary statuses render before older effects, permanent bonuses and synergy badges", async () => {
    const unit = shooter(6);
    const synergy = Object.keys(SYNERGY_KEY_TO_IMAGE).find((key) => key.startsWith("Life:"))!;
    unit.synergies = [synergy];
    unit.applied_buffs = ["Riot", "Spiritual Armor", "Water Shield"];
    unit.applied_buffs_laps = [5, 1, Number.MAX_SAFE_INTEGER];
    unit.applied_buffs_descriptions = ["Old attack buff.;", "New armor buff.;", "Permanent shield.;"];
    unit.applied_debuffs = ["Weakness", "Quagmire"];
    unit.applied_debuffs_laps = [1, 4];
    unit.applied_debuffs_descriptions = ["Old weakness.;", "New slow.;"];
    const impact = (Object.create(PixiScene.prototype) as PixiScene).getUnitVisibleImpact(unit);
    const icons: string[] = [];
    const statusNames = new Set(["Riot", "Spiritual Armor", "Water Shield", "Weakness", "Quagmire"]);
    await new HTMLRewriter()
        .on("[aria-label]", {
            element(element) {
                const label = element.getAttribute("aria-label")!;
                if (statusNames.has(label)) icons.push(label);
            },
        })
        .on("img", {
            element(element) {
                if (
                    element.getAttribute("src") === SYNERGY_KEY_TO_IMAGE[synergy as keyof typeof SYNERGY_KEY_TO_IMAGE]
                ) {
                    icons.push("synergy");
                }
            },
        })
        .transform(new Response(renderedUnit(unit, impact)))
        .text();
    expect(icons).toEqual(["Spiritual Armor", "Riot", "Water Shield", "synergy", "Quagmire", "Weakness"]);
});

test("an effect tooltip keeps its whole description: a rune reads +2 attack, not +2 attac", async () => {
    const unit = shooter(6);
    unit.applied_buffs = ["Weapon Rune", "Armor Rune", "Riot"];
    unit.applied_buffs_laps = [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 5];
    unit.applied_buffs_descriptions = ["+{} attack;2;", "+{} armor;1;", "Old attack buff.;"];
    unit.applied_debuffs = [];
    unit.applied_debuffs_laps = [];
    unit.applied_debuffs_descriptions = [];
    const impact = (Object.create(PixiScene.prototype) as PixiScene).getUnitVisibleImpact(unit);
    const titles: string[] = [];
    await new HTMLRewriter()
        .on("[title]", {
            element(element) {
                const title = element.getAttribute("title")!;
                if (/Rune|Riot/.test(title)) titles.push(title);
            },
        })
        .transform(new Response(renderedUnit(unit, impact)))
        .text();
    expect(titles).toContain("Weapon Rune: +2 attack");
    expect(titles).toContain("Armor Rune: +1 armor");
    // A description that ends with a period still loses it before the remaining laps.
    expect(titles.find((title) => title.startsWith("Riot: "))).toMatch(/^Riot: Old attack buff \(remaining /);
});

test.each(["Disguise", "Disguise Aura"])(
    "White Tiger shows active %s without duplicate Hidden/Visible markers",
    async (auraName) => {
        const unit = HoCConfig.getCreatureConfig(TeamVals.LEFT, "Nature", "White Tiger", "white_tiger_512", 10);
        for (const hidden of [true, false]) {
            const effect = (name: string) => ({
                name,
                description: `${name}.`,
                smallTextureName: "riot_256",
                laps: 2,
                stackPower: 0,
                isStackPowered: false,
                isAura: name === auraName,
            });
            const impact = {
                abilities: [],
                buffs: [...(hidden ? [effect("Hidden")] : []), effect(auraName), effect("Riot")],
                debuffs: [effect("Visible"), effect("Weakness")],
            };
            const before = structuredClone(impact);
            const labels: string[] = [];
            await new HTMLRewriter()
                .on("[aria-label]", {
                    element(element) {
                        labels.push(element.getAttribute("aria-label")!);
                    },
                })
                .transform(new Response(renderedUnit(unit, impact)))
                .text();
            expect(labels).not.toContain("Hidden");
            expect(labels).not.toContain("Visible");
            expect(labels.includes(auraName)).toBe(hidden);
            expect(labels).toContain("Riot");
            expect(labels).toContain("Weakness");
            expect(impact).toEqual(before);
        }
    },
);

test.each([1, 2, 3])("synergy buffs show %i level dots below their own icon", async (level) => {
    const unit = shooter(6);
    unit.synergies = [`Chaos:1:${level}`];
    const dots: string[] = [];
    await new HTMLRewriter()
        .on(
            `[data-sidebar-synergy="Chaos:1:${level}"] [aria-label="Synergy level ${level}"] [data-synergy-level-dot]`,
            {
                element() {
                    dots.push("dot");
                },
            },
        )
        .transform(new Response(renderedUnit(unit)))
        .text();
    expect(dots).toHaveLength(level);
});
