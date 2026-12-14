import { cells, valid, type PublicInput, type Point } from "@heroesofcrypto/common/src/ai/placement/layout";
import type { finalizeA19Placement } from "@heroesofcrypto/common/src/ai/placement/adapter";
import { applyTacticalSplitPlacement } from "@heroesofcrypto/common/src/ai/tactical_split_placement";
import {
    resolveCrewSynergies,
    crewSynergyEffects,
    crewSynergySplitPlans,
    renderCrewSynergyChoices,
    type CrewResolvedSynergies,
    type CrewSynergyVariants,
} from "./premium-crew-synergies";
import { creatureInfo } from "@heroesofcrypto/common/src/ai/setup/creature_score";
import { dualStrikeRelativeDamageGain } from "@heroesofcrypto/common/src/ai/setup/dual_strike_fit";
import { DOUBLE_SHOT_ABILITY_NAMES } from "@heroesofcrypto/common/src/abilities/double_shot_names";
import { RectanglePlacement } from "@heroesofcrypto/common/src/grid/rectangle_placement";
import { PlacementPositionType, PlacementType } from "@heroesofcrypto/common/src/grid/placement_properties";
import {
    DefaultPlacementLevel1,
    getPlacementSizes,
    PlacementAugment,
} from "@heroesofcrypto/common/src/augments/augment_properties";
import { GridSettings } from "@heroesofcrypto/common/src/grid/grid_settings";
import {
    GRID_SIZE,
    MAX_Y,
    MIN_Y,
    MAX_X,
    MIN_X,
    MOVEMENT_DELTA,
    UNIT_SIZE_DELTA,
} from "@heroesofcrypto/common/src/grid/grid_constants";
import { SynergyKeysToPower } from "@heroesofcrypto/common/src/synergies/synergy_properties";
import {
    escapePremiumHtml as e,
    premiumEnglishName,
    premiumKnowledgeHref,
    premiumText,
    premiumTierShort,
    rankPremiumRows,
    type PremiumCatalog,
    type PremiumLibrary,
} from "./premium-library";
import type { Language } from "./site-data";
import { portraitMarkup } from "./portrait";
import { compareCrewHistory, type PremiumCrewHistory } from "./premium-crew-history";
import {
    CREW_UPGRADE_DOCTRINE,
    DEFAULT_CREW_UPGRADES,
    crewUpgradeLevel,
    type CrewUpgrade,
} from "./premium-crew-upgrades";

type Lang = Language;
/** A list of names: commas in English and Russian, the enumeration comma in Chinese. */
export const premiumNameList = (lang: Lang, names: readonly string[]): string =>
    names.join(lang === "zh" ? "、" : ", ");
/** Old style values remain readable, but only the AI chooses the formation. */
export type CrewLayout = "auto" | "screen" | "spread";
export const CREW_SIZE = 6;
export const CREW_LEVELS = [1, 1, 2, 2, 3, 4] as const;
export type PremiumCrewPlanner = typeof finalizeA19Placement;

/** The deployment zone's depth for a Placement level (0-2), from the game's own table: 3, 4, then 6. */
export const premiumCrewZoneDepth = (level: number): number =>
    getPlacementSizes(
        PlacementType.RECTANGLE,
        Math.max(PlacementAugment.LEVEL_1, Math.min(PlacementAugment.LEVEL_3, Math.trunc(level) || 0)),
        DefaultPlacementLevel1.THREE_BY_THREE,
    )[0];

/** Draw without replacement, preserving any enemy picks that are still available. */
export function randomPremiumEnemy(
    own: readonly number[],
    catalog: PremiumCatalog,
    random: () => number = Math.random,
    retained: readonly number[] = [],
): number[] {
    const available = Object.keys(catalog.units)
        .map(Number)
        .filter((id) => catalog.units[id].kit?.amount && !own.includes(id));
    const kept = CREW_LEVELS.map((level, index) => {
        const id = retained[index];
        return available.includes(id) && catalog.units[id].level === level && retained.indexOf(id) === index
            ? id
            : undefined;
    });
    const picked: number[] = [];
    for (const [index, level] of CREW_LEVELS.entries()) {
        if (kept[index] !== undefined) {
            picked.push(kept[index]!);
            continue;
        }
        const pool = available.filter(
            (id) => catalog.units[id].level === level && !picked.includes(id) && !kept.includes(id),
        );
        if (!pool.length) return [];
        picked.push(pool[Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)))]);
    }
    return picked;
}
export function premiumCrewSlots(ids: readonly number[], catalog: PremiumCatalog): (number | undefined)[] {
    const remaining = [...ids];
    return CREW_LEVELS.map((level) => {
        const index = remaining.findIndex((id) => catalog.units[id]?.level === level);
        return index < 0 ? undefined : remaining.splice(index, 1)[0];
    });
}
export const crewRole = (role: string | undefined, lang: Lang) => {
    const t = premiumText(lang);
    return {
        ranged: t("Ranged", "Стрелок", "远程"),
        support: t("Magic / support", "Магия / поддержка", "魔法 / 辅助"),
        flyer: t("Flying", "Летающий", "飞行"),
        melee: t("Melee", "Ближний бой", "近战"),
    }[role ?? "melee"];
};
const unitPortrait = (item: PremiumCatalog["units"][string], eager = false) =>
    portraitMarkup(item.slug, item.name, { className: "premium-portrait", eager });
/** A board token shows the square portrait once per square cell: a 1x2 body reads as two portraits, not one stretched frame. */
const tokenPortraits = (item: PremiumCatalog["units"][string], body: { width: number; height: number }) => {
    const side = Math.max(1, Math.min(body.width, body.height));
    const columns = Math.max(1, Math.round(body.width / side)),
        rows = Math.max(1, Math.round(body.height / side));
    if (columns * rows === 1) return `<span class="premium-crew-token-crop">${unitPortrait(item)}</span>`;
    const tile = `<span class="premium-crew-token-tile">${unitPortrait(item)}</span>`;
    return `<span class="premium-crew-token-crop premium-crew-token-tiles" style="grid-template-columns:repeat(${columns},minmax(0,1fr));grid-template-rows:repeat(${rows},minmax(0,1fr))">${tile.repeat(columns * rows)}</span>`;
};
const kb = (anchor: string, lang: Lang) => premiumKnowledgeHref(lang, e(anchor));

/** Fill a legal starting crew, retaining saved picks and using current rules when battle data is missing. */
export function samplePremiumCrew(
    library: PremiumLibrary | null | undefined,
    catalog: PremiumCatalog,
    existing: readonly number[] = [],
): number[] {
    const rows = library?.units ?? [];
    const fallback = Object.keys(catalog.units)
        .map(Number)
        .filter((id) => catalog.units[id].kit?.amount)
        .sort((a, b) => premiumEnglishName(catalog.units[a]).localeCompare(premiumEnglishName(catalog.units[b])));
    const pool = [
        ...rankPremiumRows(rows, 50).map((row) => row.ids[0]),
        ...rankPremiumRows(rows, 1).map((row) => row.ids[0]),
        ...fallback,
    ];
    const chosen = premiumCrewSlots(existing, catalog).filter(
        (id, index, slots): id is number =>
            id !== undefined && Boolean(catalog.units[id]?.kit?.amount) && slots.indexOf(id) === index,
    );
    const slots = premiumCrewSlots(chosen, catalog);
    for (const [index, level] of CREW_LEVELS.entries()) {
        if (slots[index] !== undefined) continue;
        const id = pool.find(
            (id) => !chosen.includes(id) && catalog.units[id]?.level === level && catalog.units[id]?.kit?.amount,
        );
        if (id !== undefined) {
            slots[index] = id;
            chosen.push(id);
        }
    }
    return slots.filter((id): id is number => id !== undefined);
}

/** Legal starting positions, optionally refined by the unchanged game's A19 final-placement planner. */
export function premiumCrewFormation(
    ids: readonly number[],
    catalog: PremiumCatalog,
    _legacyLayout: CrewLayout = "auto",
    map = 1,
    opponent: readonly number[] = [],
    left = true,
    planner?: PremiumCrewPlanner,
    artifacts: readonly [number, number] = [1, 1],
    synergies: CrewResolvedSynergies = [],
    augments: readonly CrewUpgrade[] = DEFAULT_CREW_UPGRADES,
) {
    if (ids.length > CREW_SIZE || new Set(ids).size !== ids.length || ids.some((id) => !catalog.units[id]?.kit?.amount))
        throw new Error("Choose up to six distinct draftable units");
    for (const level of [1, 2, 3, 4]) {
        if (
            ids.filter((id) => catalog.units[id].level === level).length >
            CREW_LEVELS.filter((value) => value === level).length
        )
            throw new Error(`No free level ${level} draft slot`);
    }
    const zone = new RectanglePlacement(
        new GridSettings(GRID_SIZE, MAX_Y, MIN_Y, MAX_X, MIN_X, MOVEMENT_DELTA, UNIT_SIZE_DELTA),
        left ? PlacementPositionType.LEFT_BOTTOM : PlacementPositionType.RIGHT_TOP,
        // The game's zone per Placement level: 3 or 4 columns, then 6 with the board's edge column.
        premiumCrewZoneDepth(crewUpgradeLevel(augments, "Placement")),
        true,
    );
    const input: PublicInput = {
        bodies: ids.map((id) => {
            const item = catalog.units[id],
                kit = item.kit!,
                info = creatureInfo(id)!;
            return {
                id: String(id),
                creature: id,
                // The game's English name: the placement planner and the AI's facts read it.
                name: premiumEnglishName(item),
                amount: kit.amount,
                width: kit.width,
                height: kit.height,
                ranged: info.ranged,
                caster: info.caster,
                healer: premiumEnglishName(item) === "Healer",
                aura: info.auraCount > 0,
                fly: info.canFly,
                driven: info.abilities.includes("AI Driven"),
                hp: kit.hp,
                damage: info.maxDamage,
                range: info.distance,
                steps: kit.steps,
                initiative: kit.initiative,
                level: item.level,
            };
        }),
        enemyIds: [...new Set(opponent)].sort((a, b) => a - b),
        enemyKits: [...new Set(opponent)].sort((a, b) => a - b).map((id) => creatureInfo(id)?.abilities ?? ""),
        map,
        artifacts: [...artifacts],
        doctrine: CREW_UPGRADE_DOCTRINE,
        augments: augments.map((choice) => ({ ...choice })),
        left,
        legal: [...zone.possibleCellHashes()],
    };
    const effects = crewSynergyEffects(synergies);
    const splitStacks: { unitId: string; role: "aura" | "support" | "shield" | "cover" | "bait" }[] = [];
    for (const [index, split] of crewSynergySplitPlans(ids, catalog, synergies).entries()) {
        const source = input.bodies.find((body) => body.id === split.sourceUnitId);
        if (!source || source.amount <= split.amount) continue;
        source.amount -= split.amount;
        const id = `${source.id}-split-${index + 1}`;
        input.bodies.push({ ...source, id, amount: split.amount });
        splitStacks.push({ unitId: id, role: split.role });
    }
    const positions: Point[] = new Array(input.bodies.length);
    const occupied = new Set<number>();
    const ordered = input.bodies
        .map((body, index) => ({ body, index }))
        .sort((a, b) => b.body.width * b.body.height - a.body.width * a.body.height || a.index - b.index);
    for (const { body, index } of ordered) {
        const back = body.ranged || body.caster;
        const targetY = 3 + (index % 3) * 4;
        const anchors = zone
            .possibleCellPositions(true, body.width, body.height)
            .filter((p) => cells(body, p).every((c) => !occupied.has((c.x << 4) | c.y)));
        anchors.sort((a, b) => {
            const targetX = back ? body.width : 3;
            const score = (p: Point) =>
                Math.abs(p.x - (left ? targetX : 15 - targetX + body.width - 1)) * 10 + Math.abs(p.y - targetY);
            return score(a) - score(b) || a.y - b.y || a.x - b.x;
        });
        const anchor = anchors[0];
        if (!anchor) throw new Error("Crew does not fit the base deployment zone");
        positions[index] = anchor;
        cells(body, anchor).forEach((c) => occupied.add((c.x << 4) | c.y));
    }
    if (!valid(input, positions)) throw new Error("Invalid crew formation");
    let baseline = positions;
    if (splitStacks.length) {
        const splitPlacement = applyTacticalSplitPlacement(
            new Map(input.bodies.map((body, i) => [body.id, baseline[i]])),
            input.bodies.map((body) => ({
                id: body.id,
                small: body.width === 1 && body.height === 1,
                footprintWidth: body.width,
                footprintHeight: body.height,
            })),
            {
                team: left ? 2 : 1,
                gridType: map,
                legalCellHashes: new Set(input.legal),
                splitStacks,
                sideOrientedPlacement: true,
            },
        );
        baseline = input.bodies.map((body) => splitPlacement.get(body.id)!);
        if (!valid(input, baseline)) throw new Error("Invalid split-stack formation");
    }
    const planned = !!planner && ids.length === CREW_SIZE && input.enemyIds.length === CREW_SIZE;
    let selected = baseline;
    if (planned) {
        const units = input.bodies.map((body) => ({
            getId: () => body.id,
            getName: () => body.name,
            getAmountAlive: () => body.amount,
            getFootprintWidth: () => body.width,
            getFootprintHeight: () => body.height,
        }));
        const result = planner!(
            units,
            {
                team: left ? 2 : 1,
                gridType: map,
                sideOrientedPlacement: true,
                legalCellHashes: new Set(input.legal),
                publicOpponentCreatureIds: input.enemyIds,
                artifacts,
                doctrine: input.doctrine,
                augments: input.augments,
            },
            new Map(input.bodies.map((body, i) => [body.id, baseline[i]])),
        );
        selected = input.bodies.map((body) => result.get(body.id)!);
        if (selected.some((point) => !point) || !valid(input, selected)) throw new Error("Invalid AI crew formation");
    }
    const baseAmounts = input.bodies.map((body) => body.amount);
    // The game's placement model takes original roster totals. Supply is applied per stack at fight start.
    const displayBodies = input.bodies.map((body) => ({
        ...body,
        amount: Math.floor(body.amount * (1 + effects.supply / 100)),
        steps: body.steps + (creatureInfo(body.creature)?.melee ? effects.movement : 0),
    }));
    return {
        input,
        displayBodies,
        positions: selected,
        planned,
        baseAmounts,
        effects,
        capacity: 6 + effects.extraStacks,
        synergies,
    };
}

export function premiumCrewBoardPlan(
    ids: readonly number[],
    enemyIds: readonly number[],
    catalog: PremiumCatalog,
    layout: CrewLayout,
    map: number,
    planner?: PremiumCrewPlanner,
    library?: PremiumLibrary | null,
    history?: PremiumCrewHistory,
    artifactIds: readonly number[] = [],
    synergyVariants: CrewSynergyVariants = {},
    upgrades: readonly CrewUpgrade[] = DEFAULT_CREW_UPGRADES,
) {
    const artifactOptions = premiumCrewArtifacts(ids, catalog, 3, library, history);
    const artifacts = [1, 2].map((tier) => {
        const chosen = artifactIds[tier - 1];
        const item = catalog.artifacts[`${tier}:${chosen}`];
        return item && premiumCrewArtifactBenefit(item.slug, ids, "en").names.length
            ? chosen
            : (artifactOptions.find((item) => item.tier === tier)?.id ?? 1);
    }) as [number, number];
    const synergies = resolveCrewSynergies(ids, catalog, synergyVariants, library, history);
    const variants = Object.fromEntries(synergies.map((item) => [item.faction, item.variant])) as CrewSynergyVariants;
    const enemySynergies = resolveCrewSynergies(enemyIds, catalog, variants);
    return {
        artifactOptions,
        variants,
        synergies,
        enemySynergies,
        own: premiumCrewFormation(ids, catalog, layout, map, enemyIds, true, planner, artifacts, synergies, upgrades),
        enemy: premiumCrewFormation(enemyIds, catalog, "auto", map, ids, false, planner, [1, 1], enemySynergies),
    };
}
export type PremiumCrewBoardPlan = ReturnType<typeof premiumCrewBoardPlan>;

export function premiumCrewArtifacts(
    ids: readonly number[],
    catalog: PremiumCatalog,
    perTier = 1,
    library?: PremiumLibrary | null,
    history?: PremiumCrewHistory,
) {
    if (!ids.length) return [];
    return ([1, 2] as const).flatMap((tier) => {
        const group = history?.artifacts.find((item) => item.tier === tier);
        const rows = group?.rows ?? (tier === 1 ? library?.artifactsTier1 : library?.artifactsTier2) ?? [];
        return [...rows]
            .sort(compareCrewHistory)
            .flatMap((evidence) => {
                const id = evidence.ids[0],
                    key = `${tier}:${id}`,
                    item = catalog.artifacts[key];
                if (!item || !premiumCrewArtifactBenefit(item.slug, ids, "en").names.length) return [];
                return [
                    {
                        key,
                        id,
                        tier,
                        item,
                        score: evidence.interval[0],
                        evidence,
                        contextUnits: group?.contextUnits ?? [],
                        opponentUnits: group?.opponentUnits ?? [],
                    },
                ];
            })
            .slice(0, Math.max(1, perTier));
    });
}

export function premiumCrewSynergies(ids: readonly number[], catalog: PremiumCatalog) {
    return ["Life", "Nature", "Chaos", "Might"]
        .map((faction) => {
            const count = ids.filter((id) => catalog.units[id]?.faction === faction).length;
            const level = count >= 6 ? 3 : count >= 4 ? 2 : count >= 2 ? 1 : 0;
            return {
                faction,
                count,
                level,
                next: level === 3 ? 6 : [2, 4, 6][level],
                variants: [1, 2].map((variant) => ({
                    variant,
                    power: level ? SynergyKeysToPower[`${faction}:${variant}:${level}`] : [],
                })),
            };
        })
        .filter((item) => item.count > 0)
        .sort(
            (a, b) => a.next - a.count - (b.next - b.count) || b.level - a.level || a.faction.localeCompare(b.faction),
        );
}

export function premiumCrewArtifactBenefit(slug: string, ids: readonly number[], lang: Lang) {
    const crew = ids.flatMap((id) => {
        const unit = creatureInfo(id);
        return unit ? [{ id, unit }] : [];
    });
    const own = crew.map(({ unit }) => unit);
    const t = premiumText(lang);
    let kind = "crew";
    const beneficiaries = crew.filter(({ unit }) => {
        if (["hunters_longbow", "farsight_quiver", "quiver_of_echoes"].includes(slug)) {
            kind = "ranged";
            return (
                unit.ranged &&
                (slug !== "quiver_of_echoes" ||
                    unit.shots > (DOUBLE_SHOT_ABILITY_NAMES.some((name) => unit.abilities.includes(name)) ? 2 : 1))
            );
        }
        if (slug === "winged_boots") {
            kind = "flying";
            return unit.canFly;
        }
        if (slug === "swift_boots") {
            kind = "melee";
            return unit.melee;
        }
        if (["mages_ring", "archmages_ring"].includes(slug)) {
            kind = "magic";
            return unit.dealsMagicDamage;
        }
        if (slug === "tome_of_amplification") {
            kind = "buff";
            return unit.castsAmplifiableBuff;
        }
        if (slug === "dual_strike_charm") {
            kind = "extra";
            return dualStrikeRelativeDamageGain(unit, own) > 0;
        }
        return true;
    });
    const n = beneficiaries.length;
    const labels: Record<string, string> = {
        crew: t("Whole crew", "Вся армия", "全阵容"),
        ranged: t(`For ${n} ranged ${n === 1 ? "unit" : "units"}`, `Стрелков: ${n}`, `适用于${n}个远程单位`),
        flying: t(`For ${n} flying ${n === 1 ? "unit" : "units"}`, `Летающих: ${n}`, `适用于${n}个飞行单位`),
        melee: t(`For ${n} melee ${n === 1 ? "unit" : "units"}`, `Ближний бой: ${n}`, `适用于${n}个近战单位`),
        magic: t(
            `For ${n} magic-damage ${n === 1 ? "unit" : "units"}`,
            `Магический урон: ${n}`,
            `适用于${n}个魔法伤害单位`,
        ),
        buff: t(
            `For ${n} buff ${n === 1 ? "caster" : "casters"}`,
            `Заклинания усиления: ${n}`,
            `适用于${n}个增益施法者`,
        ),
        extra: t(
            `For ${n} extra-attack ${n === 1 ? "unit" : "units"}`,
            `Дополнительные атаки: ${n}`,
            `适用于${n}个可额外攻击的单位`,
        ),
    };
    return {
        label: labels[kind],
        /** The game's English names of the units the artifact helps. */
        names: beneficiaries.map(({ unit }) => unit.name),
        ids: beneficiaries.map(({ id }) => id),
    };
}

export function premiumCrewShell(lang: Lang): string {
    const t = premiumText(lang);
    return `<section id="premium-crew" class="premium-section premium-crew"><header class="premium-section-heading"><span>02</span><div><h2>${t("Build your crew", "Соберите армию", "组建你的阵容")}</h2><p>${t("Pick a slot, then a unit. Your formation, battle plan and bonuses update automatically.", "Выберите слот, затем отряд. Расстановка, план боя и бонусы обновятся автоматически.", "先选择一个栏位，再选择单位。阵型、作战计划和加成会自动更新。")}</p></div></header><div data-crew-content></div></section>`;
}

export function renderPremiumCrew(
    ids: number[],
    catalog: PremiumCatalog,
    lang: Lang,
    layout: CrewLayout,
    map: number,
    _hasEvidence = true,
    library?: PremiumLibrary | null,
    history?: PremiumCrewHistory,
    enemyIds: readonly number[] = [],
    planner?: PremiumCrewPlanner,
    plan = premiumCrewBoardPlan(ids, enemyIds, catalog, layout, map, planner, library, history),
    upgradesMarkup = "",
) {
    const t = premiumText(lang);
    const { artifactOptions, own: formation, enemy } = plan;
    const names = (units: readonly number[]) =>
        premiumNameList(
            lang,
            units.map((id) => catalog.units[id].name),
        );
    const stackNote = (body: { id: string; amount: number }, supply: number) =>
        t(
            `Board stack: ${body.amount} creatures`,
            `Отряд на поле: ${body.amount} {существо|существа|существ}`,
            `场上部队：${body.amount}个生物`,
        ) +
        (body.id.includes("-split-") ? t(" · AI split stack", " · ИИ разделил отряд", " · AI 拆分的部队") : "") +
        (supply ? t(` · Life supply +${supply}%`, ` · Запас Жизни +${supply}%`, ` · 生命兵力+${supply}%`) : "");
    const ownZone = new Set(formation.input.legal);
    const slots = premiumCrewSlots(ids, catalog)
        .map((id, index) => {
            const item = id ? catalog.units[id] : undefined;
            return `<div class="premium-crew-slot ${item ? "premium-crew-slot-filled" : ""}"><span class="premium-crew-slot-level">${t(`Level ${CREW_LEVELS[index]}`, `Уровень ${CREW_LEVELS[index]}`, `${CREW_LEVELS[index]}级`)}</span><button type="button" data-crew-slot="${index}" ${item ? `data-knowledge-reference="${e(item.anchor)}"` : ""} aria-label="${e(item ? t(`Replace ${item.name}`, `Заменить «${item.name}»`, `替换${item.name}`) : t(`Choose level ${CREW_LEVELS[index]} unit, slot ${index + 1}`, `Выбрать отряд ${CREW_LEVELS[index]}-го уровня, слот ${index + 1}`, `选择${CREW_LEVELS[index]}级单位，第${index + 1}栏`))}">${item ? `<span class="premium-crew-slot-portrait">${unitPortrait(item, true)}</span><strong>${e(item.name)}</strong><small>${crewRole(item.kit?.role, lang)}</small>` : `<span class="premium-crew-add" aria-hidden="true">+</span><strong>${t("Add unit", "Добавить", "添加单位")}</strong><small>${index + 1} / 6</small>`}</button>${item ? `<button type="button" class="premium-crew-remove" data-crew-remove="${index}" aria-label="${e(t(`Remove ${item.name}`, `Убрать «${item.name}»`, `移除${item.name}`))}">×</button>` : ""}</div>`;
        })
        .join("");
    const boardCells = Array.from({ length: 256 }, (_, i) => {
        const x = i % 16,
            y = 15 - Math.floor(i / 16);
        // A planned Placement upgrade deepens the zone; the enemy's upgrades are unknown, so its zone stays base.
        const zone = ownZone.has((x << 4) | y);
        const enemyZone = x >= 12 && x <= 14 && y >= 1 && y <= 14;
        const lava = map === 3 && x >= 6 && x < 10 && y >= 6 && y < 10;
        const block = map === 4 && [5, 6, 9, 10].includes(x) && [7, 8].includes(y);
        return `<i style="grid-column:${x + 1};grid-row:${16 - y}" class="${zone ? "crew-zone" : enemyZone ? "crew-zone-enemy" : ""}${lava ? " crew-lava" : ""}${block ? " crew-block" : ""}" aria-hidden="true"></i>`;
    }).join("");
    const tokens = formation.displayBodies
        .map((body, index) => {
            const id = body.creature;
            const item = catalog.units[id],
                point = formation.positions[index];
            const coordinate = `${String.fromCharCode(65 + point.x)}${point.y + 1}`;
            const slot = premiumCrewSlots(ids, catalog).indexOf(id);
            return `<button type="button" class="premium-crew-token" data-crew-slot="${slot}" data-knowledge-reference="${e(item.anchor)}" data-premium-reference-note="${e(stackNote(body, formation.effects.supply))}" style="grid-column:${point.x - body.width + 2} / span ${body.width};grid-row:${16 - point.y} / span ${body.height}" aria-label="${e(t(`Replace ${item.name} at ${coordinate} · ${body.amount} units`, `Заменить «${item.name}» на ${coordinate} · ${body.amount} {существо|существа|существ}`, `替换位于${coordinate}的${item.name} · ${body.amount}个生物`))}">${tokenPortraits(item, body)}<b aria-hidden="true">${body.amount}</b></button>`;
        })
        .join("");
    const enemyTokens = enemy.displayBodies
        .map((body, index) => {
            const id = body.creature;
            const item = catalog.units[id],
                point = enemy.positions[index];
            const coordinate = `${String.fromCharCode(65 + point.x)}${point.y + 1}`;
            return `<button type="button" class="premium-crew-token premium-crew-token-enemy" data-crew-enemy="${id}" data-knowledge-reference="${e(item.anchor)}" data-premium-reference-note="${e(stackNote(body, enemy.effects.supply))}" style="grid-column:${point.x - body.width + 2} / span ${body.width};grid-row:${16 - point.y} / span ${body.height}" aria-label="${e(t(`Enemy ${item.name} at ${coordinate} · ${body.amount} units`, `Враг: «${item.name}» на ${coordinate} · ${body.amount} {существо|существа|существ}`, `位于${coordinate}的敌方${item.name} · ${body.amount}个生物`))}">${tokenPortraits(item, body)}<b aria-hidden="true">${body.amount}</b></button>`;
        })
        .join("");
    const axes = Array.from(
        { length: 16 },
        (_, i) =>
            `<span class="premium-crew-axis" style="left:${(i + 0.5) * 6.25}%;top:2px" aria-hidden="true">${String.fromCharCode(65 + i)}</span><span class="premium-crew-axis" style="left:3px;top:${(15 - i + 0.5) * 6.25}%" aria-hidden="true">${i + 1}</span>`,
    ).join("");
    const bestArtifacts = [1, 2].flatMap((tier) => artifactOptions.find((item) => item.tier === tier) ?? []);
    const renderArtifact = (
        { item, tier, key, evidence, contextUnits, opponentUnits }: (typeof artifactOptions)[number],
        alternative = false,
    ) => {
        const benefit = premiumCrewArtifactBenefit(item.slug, ids, lang);
        const rank = artifactOptions.filter((item) => item.tier === tier).findIndex((item) => item.key === key) + 1;
        const population = [
            contextUnits.length
                ? t(`With ${names(contextUnits)}`, `В армии: ${names(contextUnits)}`, `搭配${names(contextUnits)}`)
                : t("All selected armies", "Все выбранные армии", "所有所选军队"),
            opponentUnits.length
                ? t(`vs ${names(opponentUnits)}`, `против ${names(opponentUnits)}`, `对阵${names(opponentUnits)}`)
                : "",
        ]
            .filter(Boolean)
            .join(" · ");
        return `<a class="premium-crew-artifact" href="${kb(item.anchor, lang)}" data-premium-applies-to="${e(names(benefit.ids))}" data-premium-reference-note="${e(`${(evidence.score * 100).toFixed(1)}% · n=${evidence.families} · 95%: ${(evidence.interval[0] * 100).toFixed(1)}%–${(evidence.interval[1] * 100).toFixed(1)}%`)}"><img src="${e(item.icon)}" alt="" width="52" height="52"/><span><small>${t(`Tier ${tier}`, `Уровень ${tier}`, `${tier}阶`)}${alternative ? ` · #${rank}` : ""}${(item.cursed ?? /^(Cursed|Проклятие):/.test(item.description)) ? ` · <em class="premium-crew-cursed">${t("Cursed", "Проклятие", "诅咒")}</em>` : ""}</small><strong>${e(item.name)}</strong><small class="premium-crew-benefit">${(evidence.score * 100).toFixed(1)}% · n=${evidence.families}${evidence.families < 50 ? ` · ${t("Small sample", "Малая выборка", "样本较少")}` : ""}</small><small>${e(population)}</small></span></a>`;
    };
    const artifactMarkup =
        bestArtifacts.map((item) => renderArtifact(item)).join("") ||
        `<p class="premium-fine">${t("No recorded artifact results for these filters.", "Нет результатов артефактов для этих фильтров.", "在这些筛选条件下没有神器的记录结果。")}</p>`;
    const alternatives = artifactOptions
        .filter((option) => !bestArtifacts.some((best) => best.key === option.key))
        .map((item) => renderArtifact(item, true))
        .join("");
    const synergyMarkup = renderCrewSynergyChoices(plan.synergies, plan.enemySynergies, lang);
    return `<div class="premium-crew-toolbar"><span role="status" aria-live="polite">${t(`${ids.length} / 6 units`, `${ids.length} / 6 отрядов`, `${ids.length} / 6 个单位`)}</span><div>${library?.units.length ? `<button type="button" class="premium-text-button" data-crew-sample>${t("Fill from battle data", "Взять из записанных боёв", "按战斗数据填充")}</button>` : ""}${ids.length ? `<button type="button" class="premium-text-button" data-crew-share>${t("Copy crew link", "Скопировать ссылку на состав", "复制阵容链接")}</button><button type="button" class="premium-text-button" data-crew-clear>${t("Clear", "Очистить", "清空")}</button>` : ""}</div></div><div class="premium-crew-slots" role="group" aria-label="${t("Your six crew slots", "Шесть слотов армии", "阵容的六个栏位")}">${slots}</div><div data-crew-roster class="premium-crew-roster"></div><section class="premium-crew-picks" data-crew-recommendations aria-label="${t("Best next picks", "Что выбрать дальше", "推荐的下一步选择")}"></section><div data-crew-share-fallback hidden><label>${t("Crew link", "Ссылка на состав", "阵容链接")}<input type="text" readonly data-crew-share-link /></label></div>
    <div class="premium-crew-layout"><div><div class="premium-subheading"><h3>${formation.planned ? t("AI-recommended formation", "Расстановка по рекомендации ИИ", "AI 推荐阵型") : t("Starting formation", "Начальная расстановка", "初始阵型")}</h3><small>${t("Automatic", "Автоматически", "自动")}</small></div>${
        ids.length
            ? `<div class="premium-crew-equipped" role="group" aria-label="${t("Equipped artifacts", "Выбранные артефакты", "已装备神器")}">${formation.input.artifacts
                  .map((id, index) => {
                      const item = catalog.artifacts[`${index + 1}:${id}`];
                      return item
                          ? `<a href="${kb(item.anchor, lang)}"><img src="${e(item.icon)}" width="26" height="26" alt=""/><span><small>${premiumTierShort(lang, index + 1)}</small>${e(item.name)}</span></a>`
                          : "";
                  })
                  .join(
                      "",
                  )}<button type="button" class="premium-text-button" data-crew-artifacts-auto>${t("Use suggestions", "По рекомендациям", "使用推荐")}</button></div>`
            : ""
    }<div class="premium-crew-board-sides" data-board-sides><span data-board-side="own"><span aria-hidden="true">← </span>${t("Your side", "Ваша сторона", "我方")}</span><span data-board-side="enemy">${t("Enemy side", "Сторона врага", "敌方")}<span aria-hidden="true"> →</span></span></div><div class="premium-crew-board" role="group" aria-label="${t("16 by 16 board, your army on the left and enemy on the right", "Поле 16 на 16, ваша армия слева, враг справа", "16×16 战场，我方军队在左，敌方在右")}">${boardCells}${tokens}${enemyTokens}${axes}<button type="button" class="premium-crew-randomize" data-crew-randomize aria-label="${t("Randomize the enemy and recommend artifacts, synergies and formation", "Выбрать случайного врага и подобрать артефакты, синергии и расстановку", "随机生成敌方，并推荐神器、羁绊与阵型")}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h3c4 0 8 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 4-3 6-7s4-7 6-7h3m-4-4 4 4-4 4"/></svg> ${t("Randomize enemy", "Случайный враг", "随机敌方")}</button></div><p class="premium-fine">${formation.planned ? t("You on the left · Enemy on the right · AI rearranges as you pick", "Вы слева · Враг справа · ИИ перестраивает при выборе", "我方在左 · 敌方在右 · AI 会随你的选择重新布阵") : enemyIds.length ? (ids.length === 6 ? t("Game AI pending · click Randomize enemy to retry if loading fails", "Ожидание игрового ИИ · при ошибке нажмите «Случайный враг» повторно", "正在等待游戏 AI · 如加载失败，请再次点击「随机敌方」") : t("Complete your six picks to arrange against this enemy", "Выберите шесть отрядов для расстановки против этого врага", "选满六个单位后即可针对此敌方布阵")) : t("Randomize an enemy to arrange your crew against it", "Выберите случайного врага для расстановки против него", "随机生成一个敌方，即可针对它安排你的阵容")}</p><details class="premium-crew-notes"><summary>${t("Positions & details", "Клетки и подробности", "位置与详情")}</summary><ul>${formation.displayBodies.map((body, i) => `<li><a href="${kb(catalog.units[body.creature].anchor, lang)}">${e(catalog.units[body.creature].name)} ×${body.amount}</a><b>${String.fromCharCode(65 + formation.positions[i].x)}${formation.positions[i].y + 1}</b></li>`).join("")}</ul><p>${formation.planned ? t("Uses the game’s A19 formation planner against the public enemy roster, with Battle Trance, Armor 3 / Might 3 / Sniper 1 and equipped artifacts. Nature’s extra stacks change the layout. Other bonuses update the counts and strategy brief; the current formation model does not directly evaluate their effects. These positions are suggestions. Recorded percentages describe dataset armies, not odds against this opponent.", "Игровой планировщик A19 учитывает открытый состав врага, перк «Боевой транс», усиления Броня 3 / Мощь 3 / Снайпер 1 и выбранные артефакты. Дополнительные отряды Природы меняют расстановку. Остальные бонусы обновляют численность и план боя; текущая модель расстановки напрямую не оценивает их эффекты. Позиции предложены для проверки. Исторические проценты описывают армии из набора, а не шансы против этого врага.", "使用游戏的 A19 阵型规划器，依据公开的敌方阵容、战略「战斗恍惚」、护甲3 / 力量3 / 狙击手1强化以及已装备的神器进行布阵。自然阵营的额外部队会改变布局。其他加成会更新部队数量和作战简报，但当前的阵型模型不会直接评估它们的效果。这些位置仅供参考。记录的百分比描述的是数据集中的军队，而非对阵此对手的胜率。") : t("A legal starting layout based on roles and unit footprints. Choose six units and randomize an enemy to use the game’s formation planner.", "Допустимая начальная расстановка по ролям и размерам отрядов. Выберите шесть отрядов и случайного врага, чтобы задействовать игровой планировщик.", "根据定位和单位占地生成的合法初始布阵。选择六个单位并随机生成敌方，即可使用游戏的阵型规划器。")}</p></details></div><aside class="premium-crew-recommendations">${synergyMarkup}${upgradesMarkup}<section class="premium-crew-strategy" data-crew-strategy aria-label="${t("Battle plan", "План боя", "作战计划")}"></section><h3>${t("Artifact results", "Результаты артефактов", "神器战绩")}</h3><p>${t("Recorded battle scores · applicable to these units", "Результаты записанных боёв · подходят этим отрядам", "记录的战斗得分 · 适用于这些单位")}</p>${artifactMarkup}${alternatives ? `<details class="premium-crew-artifact-options"><summary>${t("More artifact options", "Другие артефакты", "更多神器选择")}</summary>${alternatives}</details>` : ""}<div data-crew-evidence role="status" aria-live="polite"></div></aside></div>`;
}

export { premiumCrewSynergyEffect } from "./premium-crew-synergies";
