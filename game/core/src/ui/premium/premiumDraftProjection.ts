import {
    Artifact,
    Augment,
    GridConstants,
    GridSettings,
    GridVals,
    PlacementPositionType,
    PlacementType,
    RectanglePlacement,
    SynergyKeysToPower,
    ToFactionName,
    type PremiumSplitRole,
    creatureInfo,
    synergyVariantsForSeed,
} from "@heroesofcrypto/common";
import {
    cells,
    valid,
    type Body,
    type Point,
    type PublicInput,
} from "../../../../heroes-of-crypto-common/src/ai/placement/layout";
import { t, tf } from "../../i18n/i18n";
import { synergyEffectAtLevel, synergyNextLevel } from "../LeftSideBar/synergyLadder";
import type { PremiumDraftState } from "./premiumDraftAssessment";
import { recommendPremiumDraftFormation } from "./premiumDraftFormation";
import { listOf, nameList } from "./premiumText";

export const DRAFT_PLANNER_FACTIONS = ["Life", "Nature", "Chaos", "Might"] as const;
export type DraftProjectedStack = Body & {
    position: Point;
    role: string;
    /** Set on a stack Premium's arrangement splits off its creature's main stack to use a spare slot. */
    split?: PremiumSplitRole;
};
export interface DraftPlanStep {
    /** In the player's language, like `text`; the step's identity is its position. */
    title: string;
    text: string;
    unitIds: number[];
    /** Exact projected stacks to highlight when one creature has more than one stack. */
    stackIds?: string[];
}
export interface DraftPlanArrow {
    from: Point;
    to: Point;
    kind: "advance" | "support";
    creature: number;
}
const distinctUnits = (ids: readonly number[]) =>
    [...new Set(ids)].flatMap((id) => {
        const info = Number.isSafeInteger(id) && id > 0 ? creatureInfo(id) : undefined;
        return info ? [info] : [];
    });
const splitRoles: Record<PremiumSplitRole, string> = {
    aura: "Split aura carrier",
    support: "Split spell support",
    shield: "Split shield",
    cover: "Split ranged cover",
    bait: "Split decoy",
    rune: "Rune caster",
};
const synergyLabels: Record<string, readonly string[]> = {
    Life: ["Supply", "Morale & luck"],
    Nature: ["Extra stacks", "Flying armor"],
    Chaos: ["Movement", "Break on attack"],
    Might: ["Aura range", "Ability power"],
};

export interface DraftUpgrade {
    kind: string;
    value: number;
}
/** Where the board's upgrades come from: the player's own Setup choices, or Premium's plan for the army. */
export type DraftUpgradeSource = "selected" | "planned";
const PLACEMENT_BASE_DEPTH = 3;
const PLACEMENT_MAX_LEVEL = Augment.PlacementAugment.LEVEL_3;
/** The zone's depth for a Placement level, from the game's own table: 3, 4, then 6 with the board's edge column. */
const placementDepth = (level: number): number =>
    Augment.getPlacementSizes(
        PlacementType.RECTANGLE,
        Math.trunc(level) || 0,
        Augment.DefaultPlacementLevel1.THREE_BY_THREE,
    )[0];
const cellPoint = (hash: number): Point => ({ x: hash >> 4, y: hash & 15 });

/** Detached public-information projection. Never reads a fight, predicts enemy positions as fact,
 * applies a loadout, or supplies actions/placements to the match or the shipped AI.
 *
 * `plannedUpgrades` is Premium's upgrade plan for this army. Until the player spends a Setup point the board is
 * drawn as that plan would leave it (a planned Placement upgrade widens the zone and the formation uses it);
 * once they spend one, their own choices replace the plan. */
export function projectPremiumDraft(draft: PremiumDraftState, plannedUpgrades: readonly DraftUpgrade[] = []) {
    const selectedUpgrades = (draft.setup?.augments ?? []).filter((augment) => augment.value > 0);
    const upgrades = selectedUpgrades.length
        ? selectedUpgrades
        : plannedUpgrades.filter((augment) => augment.value > 0).map(({ kind, value }) => ({ kind, value }));
    const upgradeSource: DraftUpgradeSource | undefined = selectedUpgrades.length
        ? "selected"
        : upgrades.length
          ? "planned"
          : undefined;
    const placementLevel = Math.max(
        0,
        Math.min(PLACEMENT_MAX_LEVEL, upgrades.find((augment) => augment.kind === "Placement")?.value ?? 0),
    );
    const own = distinctUnits(draft.picked),
        enemy = distinctUnits(draft.opponentPicked);
    const variants = draft.gameId ? synergyVariantsForSeed(draft.gameId) : undefined;
    const synergies = DRAFT_PLANNER_FACTIONS.map((faction) => {
        const count = own.filter((unit) => ToFactionName[unit.faction] === faction).length;
        const enemyCount = enemy.filter((unit) => ToFactionName[unit.faction] === faction).length;
        const variant = variants?.[faction];
        const level = Math.min(3, Math.floor(count / 2));
        const enemyLevel = Math.min(3, Math.floor(enemyCount / 2));
        return {
            faction,
            variant,
            count,
            level,
            enemyCount,
            enemyLevel,
            label: variant ? synergyLabels[faction][variant - 1] : "Variant not known",
            effect: variant && level ? synergyEffectAtLevel(faction, variant, level) : "Not active yet",
            enemyEffect:
                variant && enemyLevel
                    ? synergyEffectAtLevel(faction, variant, enemyLevel)
                    : "Not active among revealed picks",
            next: synergyNextLevel(count),
        };
    });
    const revealedMap = draft.scouting?.map ?? draft.revealedMap;
    const map = [GridVals.NORMAL, GridVals.LAVA_CENTER, GridVals.BLOCK_CENTER].includes(revealedMap ?? 0)
        ? revealedMap
        : undefined;
    const { GRID_SIZE, MAX_Y, MIN_Y, MAX_X, MIN_X, MOVEMENT_DELTA, UNIT_SIZE_DELTA } = GridConstants;
    const settings = new GridSettings(GRID_SIZE, MAX_Y, MIN_Y, MAX_X, MIN_X, MOVEMENT_DELTA, UNIT_SIZE_DELTA);
    // The enemy's upgrades are private, so its zone is always drawn at the base depth.
    const placementZone = (left: boolean, depth: number) =>
        new RectanglePlacement(
            settings,
            left ? PlacementPositionType.LEFT_BOTTOM : PlacementPositionType.RIGHT_TOP,
            depth,
            true,
        );
    const ownDepth = placementDepth(placementLevel);
    const zoneCells = (left: boolean, depth: number) =>
        [...placementZone(left, depth).possibleCellHashes()].sort((a, b) => a - b).map(cellPoint);
    const zones = {
        own: zoneCells(true, ownDepth),
        ownBase: zoneCells(true, PLACEMENT_BASE_DEPTH),
        enemy: zoneCells(false, PLACEMENT_BASE_DEPTH),
    };
    const formation = (units: typeof own, opposing: typeof enemy, left: boolean): DraftProjectedStack[] => {
        if (!units.length) return [];
        const depth = left ? ownDepth : PLACEMENT_BASE_DEPTH;
        const zone = placementZone(left, depth);
        const life = synergies.find((item) => item.faction === "Life")!;
        const supplyLevel = left ? life.level : life.enemyLevel;
        const supply = life.variant === 1 && supplyLevel ? (SynergyKeysToPower[`Life:1:${supplyLevel}`]?.[0] ?? 0) : 0;
        const bodies: Body[] = units.map((unit) => ({
            id: String(unit.id),
            creature: unit.id,
            name: unit.name,
            amount:
                left && draft.setup
                    ? (draft.setup.amounts[unit.id] ?? Math.ceil(1000 / unit.exp))
                    : Math.floor(Math.ceil(1000 / unit.exp) * (1 + supply / 100)),
            width: unit.footprintWidth,
            height: unit.footprintHeight,
            ranged: unit.ranged,
            caster: unit.caster,
            healer: unit.name === "Healer",
            aura: unit.auraCount > 0,
            fly: unit.canFly,
            driven: unit.abilities.includes("AI Driven"),
            hp: unit.hp,
            damage: unit.maxDamage,
            range: unit.distance,
            steps: unit.movementSteps ?? 0,
            initiative: unit.initiative,
            level: unit.level,
        }));
        const input: PublicInput = {
            bodies,
            enemyIds: opposing.map((unit) => unit.id),
            enemyKits: opposing.map((unit) => unit.abilities),
            map: map ?? GridVals.NORMAL,
            artifacts: left ? [draft.artifactTier1, draft.artifactTier2] : [],
            doctrine: left ? (draft.doctrine ?? 0) : 0,
            augments: left ? upgrades : [],
            left,
            legal: [...zone.possibleCellHashes()],
        };
        const positions: Point[] = new Array(bodies.length),
            occupied = new Set<number>();
        const ordered = bodies
            .map((body, index) => ({ body, index }))
            .sort((a, b) => b.body.width * b.body.height - a.body.width * a.body.height || a.index - b.index);
        for (const { body, index } of ordered) {
            const back = body.ranged || (body.caster && !units[index].melee);
            const targetX = back ? body.width : depth;
            const targetY = 3 + (index % 3) * 4;
            const anchors = zone
                .possibleCellPositions(true, body.width, body.height)
                .filter((p) => cells(body, p).every((c) => !occupied.has((c.x << 4) | c.y)))
                .sort((a, b) => {
                    const score = (p: Point) =>
                        Math.abs(p.x - (left ? targetX : 15 - targetX + body.width - 1)) * 10 + Math.abs(p.y - targetY);
                    return score(a) - score(b) || a.y - b.y || a.x - b.x;
                });
            if (!anchors[0]) return []; // a malformed/off-roster draft must not break picking
            positions[index] = anchors[0];
            cells(body, anchors[0]).forEach((p) => occupied.add((p.x << 4) | p.y));
        }
        if (!valid(input, positions)) return [];
        const planned = recommendPremiumDraftFormation(
            input,
            positions,
            settings,
            depth,
            variants,
            map ? draft.gameId : undefined,
            // Own army only: Premium's arrangement spends this seat's spare slots. An opponent's split
            // depends on setup they have not revealed, so revealed enemy stacks stay whole.
            left,
        );
        if (!planned) return [];
        const splits = new Map(planned.splitStacks.map((split) => [split.unitId, split.role]));
        return planned.bodies.map((body, index) => {
            const split = splits.get(body.id);
            const melee = creatureInfo(body.creature)?.melee;
            return {
                ...body,
                position: planned.positions[index],
                ...(split ? { split } : {}),
                role: split
                    ? splitRoles[split]
                    : body.ranged
                      ? "Ranged pressure"
                      : body.caster && !melee
                        ? "Support"
                        : body.fly
                          ? "Flank"
                          : "Front line",
            };
        });
    };
    const ownStacks = formation(own, enemy, true),
        enemyStacks = formation(enemy, own, false);
    const carriers = ownStacks.filter((unit) => unit.role === "Ranged pressure");
    const supports = ownStacks.filter((unit) => unit.role === "Support");
    const guards = ownStacks.filter((unit) => unit.role === "Front line" || unit.role === "Flank");
    const threats = enemy.filter((unit) => unit.ranged || unit.rangedSpellDamage);
    const steps: DraftPlanStep[] = [];
    if (carriers.length)
        steps.push({
            title: t("Protect your damage"),
            text: tf("{units} behind the front line; preserve room to shoot.", {
                units: nameList(carriers.map((u) => u.name)),
            }),
            unitIds: carriers.map((u) => u.creature),
        });
    if (guards.length)
        steps.push({
            title: t(carriers.length ? "Screen and advance" : "Close the distance"),
            text: tf(
                carriers.length
                    ? "{units} cover the approach to your back line, then contest the center."
                    : "{units} need contact; approach with cover and avoid bunching up.",
                { units: nameList(guards.map((u) => u.name)) },
            ),
            unitIds: guards.map((u) => u.creature),
        });
    if (supports.length)
        steps.push({
            title: t("Keep support safe"),
            text: tf("{units} start behind the screen. Keep useful spell targets in reach.", {
                units: nameList(supports.map((u) => u.name)),
            }),
            unitIds: supports.map((u) => u.creature),
        });
    const splitOff = ownStacks.filter((unit) => unit.split);
    if (splitOff.length) {
        const runeSplits = splitOff.filter((unit) => unit.split === "rune").length;
        const splits = splitOff.map((u) => tf("{amount} {creature}", { amount: u.amount, creature: t(u.name) }));
        steps.push({
            title: t("Split stacks"),
            text:
                runeSplits === splitOff.length
                    ? tf(
                          runeSplits === 1
                              ? "Create {count} one-model Blacksmith stack for Armor Rune and Weapon Rune."
                              : "Create {count} one-model Blacksmith stacks for Armor Rune and Weapon Rune.",
                          { count: runeSplits },
                      )
                    : tf(
                          runeSplits
                              ? "Arrange army splits {splits} into spare slots as separate stacks. Use the Blacksmith splits for Armor Rune and Weapon Rune."
                              : "Arrange army splits {splits} into spare slots as separate stacks.",
                          { splits: listOf(splits) },
                      ),
            unitIds: [...new Set(splitOff.map((u) => u.creature))],
            stackIds: splitOff.map((u) => u.id),
        });
    }
    if (threats.length)
        steps.push({
            title: t("Revealed threats"),
            text: tf("{units} provide enemy ranged pressure. Use cover or a safe approach.", {
                units: nameList(threats.map((u) => u.name)),
            }),
            unitIds: threats.map((u) => u.id),
        });
    const center = (unit: DraftProjectedStack): Point => ({
        x: unit.position.x - (unit.width - 1) / 2 + 0.5,
        y: unit.position.y - (unit.height - 1) / 2 + 0.5,
    });
    const arrows: DraftPlanArrow[] = guards.map((unit) => {
        const from = center(unit);
        // Strategic staging direction, not an asserted legal move or shot through hidden obstacles.
        const y = map && map !== GridVals.NORMAL && from.y >= 6 && from.y <= 10 ? (from.y < 8 ? 4.5 : 11.5) : from.y;
        return { from, to: { x: 6, y }, kind: "advance", creature: unit.creature };
    });
    for (const unit of supports) {
        const target = carriers[0] ?? guards[0];
        if (target) arrows.push({ from: center(unit), to: center(target), kind: "support", creature: unit.creature });
    }
    const artifacts = [
        draft.artifactTier1 ? Artifact.getTier1ArtifactProperties(draft.artifactTier1) : undefined,
        draft.artifactTier2 ? Artifact.getTier2ArtifactProperties(draft.artifactTier2) : undefined,
    ].flatMap((artifact, index) => (artifact ? [{ ...artifact, tier: index + 1 }] : []));
    return {
        own: ownStacks,
        enemy: enemyStacks,
        map,
        synergies,
        steps,
        arrows,
        artifacts,
        zones,
        placementLevel,
        placementDepth: ownDepth,
        upgrades,
        upgradeSource,
        setup: !!draft.setup,
        formationUnavailable: own.length > 0 && ownStacks.length === 0,
        hiddenEnemy: Math.max(0, 6 - enemy.length),
    };
}

export interface DraftPanelRect {
    x: number;
    y: number;
    width: number;
    height: number;
}
/** Also clamps restored geometry after window resize/zoom; the drag handle always remains reachable. */
export function clampDraftPanel(rect: DraftPanelRect, viewport: { width: number; height: number }): DraftPanelRect {
    const width = Math.min(Math.max(300, rect.width), Math.max(1, viewport.width - 24));
    const height = Math.min(Math.max(140, rect.height), Math.max(1, viewport.height - 24));
    return {
        width,
        height,
        x: Math.max(12, Math.min(rect.x, viewport.width - width - 12)),
        y: Math.max(12, Math.min(rect.y, viewport.height - height - 12)),
    };
}
