import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Container, Texture } from "pixi.js";
import {
    AbilityFactory,
    CreatureVals,
    EffectFactory,
    FightStateManager,
    GridConstants,
    GridSettings,
    HoCConfig,
    TeamVals,
    Unit,
    UnitVals,
    type ISceneLog,
    type UnitsHolder,
} from "@heroesofcrypto/common";

import type { AuthoritativeGameSnapshot } from "../game_action_transport";
import { applyRankedUnitSnapshotStats, RankedPlayScene } from "./RankedPlayScene";
import { RenderableUnit } from "./RenderableUnit";
import { Sandbox } from "./Sandbox";
import type { SandboxReplayActionRecord } from "../replay/sandbox_replay";
import { CombatVisuals } from "./sandbox/CombatVisuals";
import * as combatSounds from "../ui/audio/combatSounds";

const gs = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
const sceneLog: ISceneLog = { getLog: () => "", updateLog: () => {}, hasBeenUpdated: () => false };
const createUnit = () => {
    const effects = new EffectFactory();
    return RenderableUnit.fromBase(
        Unit.createUnit(
            HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Squire", "squire_512", 10),
            gs,
            TeamVals.LEFT,
            UnitVals.CREATURE,
            new AbilityFactory(effects),
            effects,
            false,
        ),
        () => Texture.WHITE,
    );
};
const containers: Container[] = [];
const visualsFor = (unit: RenderableUnit, onPop = () => {}, hasLastFuseDeath?: (id: string) => boolean) =>
    new CombatVisuals({
        hasLastFuseDeath,
        getGridSettings: () => gs,
        getUnitsHolder: () => ({ getAllUnits: () => new Map([[unit.getId(), unit]]) }) as unknown as UnitsHolder,
        getSelectedUnitProperties: () => undefined,
        updateSelectedUnitProperties: () => {},
        setUnitPropertiesUpdateNeeded: () => {},
        attachToWorldRoot: (container) => {
            containers.push(container);
            onPop();
        },
    });
let textureFrom: ReturnType<typeof spyOn<typeof Texture, "from">>;
beforeEach(() => {
    FightStateManager.getInstance().reset();
    textureFrom = spyOn(Texture, "from").mockReturnValue(Texture.WHITE);
});
afterEach(() => {
    textureFrom.mockRestore();
    for (const container of containers.splice(0)) {
        if (!container.destroyed) container.destroy({ children: true });
    }
    FightStateManager.getInstance().reset();
});
const flush = async () => {
    for (let index = 0; index < 12; index++) await Promise.resolve();
};

describe("stack counts at damage impact", () => {
    test("local resolved casualties stay on the ribbon until each damage bubble appears", () => {
        const unit = createUnit();
        expect(unit.getDisplayedAmount()).toBe(10);
        FightStateManager.getInstance().getFightProperties().startFight();
        const scene = Object.assign(Object.create(Sandbox.prototype), {
            replayRecordingSuspended: true,
            unitsHolder: { getAllUnits: () => new Map([[unit.getId(), unit]]) },
        });
        const engine = scene.createReplayRecordingActionEngine({
            apply: () => {
                unit.applyDamage(3 * unit.getMaxHp(), 0, sceneLog);
                return { completed: true, events: [] };
            },
        });
        engine.apply({ type: "end_turn", unitId: unit.getId() });
        expect(unit.getAmountAlive()).toBe(7);
        expect(unit.getDisplayedAmount()).toBe(10);

        const countsAtPop: number[] = [];
        const visuals = visualsFor(unit, () => countsAtPop.push(unit.getDisplayedAmount()));
        visuals.showFloatingDamage({ x: 0, y: 0 }, 20, undefined, 2, undefined, undefined, undefined, unit);
        expect(unit.getDisplayedAmount()).toBe(8);
        visuals.showFloatingDamage({ x: 0, y: 0 }, 10, undefined, 1, undefined, undefined, undefined, unit);
        expect(countsAtPop).toEqual([8, 7]);
        expect(unit.getAmountAlive()).toBe(7);
    });

    test("ranked bubbles change the visible count without applying combat damage twice", () => {
        const unit = createUnit();
        unit.beginDamagePresentation();
        const visuals = visualsFor(unit);
        visuals.showFloatingDamage({ x: 0, y: 0 }, 20, undefined, 2, undefined, undefined, undefined, unit);
        expect(unit.getDisplayedAmount()).toBe(8);
        expect(unit.getAmountAlive()).toBe(10);
        applyRankedUnitSnapshotStats(unit, { ...unit.getUnitProperties(), amount_alive: 8, amount_died: 2 });
        expect(unit.getAmountAlive()).toBe(8);
        expect(unit.getDisplayedAmount()).toBe(8);
    });

    test("damage with no kills preserves the count, and a lethal result cannot make it negative", () => {
        const unit = createUnit();
        unit.beginDamagePresentation();
        const visuals = visualsFor(unit);
        visuals.showFloatingDamage({ x: 0, y: 0 }, 1, undefined, 0, undefined, undefined, undefined, unit);
        expect(unit.getDisplayedAmount()).toBe(10);
        visuals.showFloatingDamage({ x: 0, y: 0 }, 1000, undefined, 10, undefined, undefined, undefined, unit);
        expect(unit.getDisplayedAmount()).toBe(0);
        unit.presentDamageCasualties(2);
        expect(unit.getDisplayedAmount()).toBe(0);
    });

    test("a delayed burn subtracts casualties when its bubble starts, not when it is queued", () => {
        const unit = createUnit();
        unit.beginDamagePresentation();
        const visuals = visualsFor(unit);
        visuals.showFloatingDamageDelayed({ x: 0, y: 0 }, 20, 2, 0.5, "#ffb347", "#5a1500", unit);
        visuals.update(0.3);
        expect(unit.getDisplayedAmount()).toBe(10);
        visuals.update(0.3);
        expect(unit.getDisplayedAmount()).toBe(8);
    });

    test("Last Fuse replaces the fatal hurt cue and leaves earlier hits and the blast's casualty counters intact", () => {
        const unit = createUnit();
        const hurt = spyOn(combatSounds, "playCombatSound").mockImplementation(() => {});
        const visuals = visualsFor(unit, undefined, (id) => id === unit.getId());
        const pos = { x: 0, y: 0 };
        unit.beginDamagePresentation(3);
        try {
            visuals.showFloatingDamage(pos, 20, undefined, 1, undefined, undefined, undefined, unit);
            expect(unit.getDisplayedAmount()).toBe(2);
            expect(hurt).toHaveBeenCalledTimes(1);
            visuals.showFloatingDamage(pos, 40, undefined, 2, undefined, undefined, undefined, unit);
            expect(unit.getDisplayedAmount()).toBe(0);
            expect(hurt).toHaveBeenCalledTimes(1);

            unit.beginDamagePresentation(3);
            visuals.showFloatingDamageDelayed(pos, 20, 1, 0.18, "#ff9a48", "#4a1208", unit, 4560, false);
            visuals.update(0.2);
            expect(unit.getDisplayedAmount()).toBe(2);
            expect(hurt).toHaveBeenCalledTimes(1);
        } finally {
            hurt.mockRestore();
        }
    });

    test.each([8, 12])("a late burn cannot subtract from a reconciled or resurrected stack of %i", (amount) => {
        const unit = createUnit();
        unit.beginDamagePresentation();
        const visuals = visualsFor(unit);
        visuals.showFloatingDamageDelayed({ x: 0, y: 0 }, 20, 2, 0.5, "#ffb347", "#5a1500", unit);
        unit.setRemainingStats(amount, unit.getMaxHp(), 2);
        unit.beginDamagePresentation();
        visuals.update(0.6);
        expect(unit.getDisplayedAmount()).toBe(amount);
        expect(unit.getAmountAlive()).toBe(amount);
    });

    test.each(["secondary", "flesh shield", "splash", "replay hits"])(
        "delayed %s cannot change a subsequent action's count",
        (kind) => {
            const unit = createUnit();
            const callbacks: (() => void)[] = [];
            const scene = Object.assign(Object.create(Sandbox.prototype), {
                sc_sceneSettings: { getGridSettings: () => gs },
                unitsHolder: { getAllUnits: () => new Map([[unit.getId(), unit]]) },
                combatVisuals: visualsFor(unit),
                showShieldAbsorbs: () => {},
                showDevourEssenceHeals: () => {},
                renderAreaImpactVfx: () => {},
                spawnDeepWoundsClaws: () => {},
                spawnLuckyStrikeVfx: () => {},
                flushEffectPops: () => {},
                scheduleSceneTimeout: (callback: () => void) => callbacks.push(callback),
            });
            unit.beginDamagePresentation();
            const hit = { unitId: unit.getId(), position: { x: 0, y: 0 }, amount: 20, unitsDied: 2 };
            const remaining = kind === "splash" || kind === "replay hits" ? 6 : 8;
            if (kind === "splash") {
                scene.showSplashDamage([hit, hit], { x: 0, y: 0 });
            } else if (kind === "replay hits") {
                scene.showReplayAttackDamage(
                    unit,
                    unit,
                    {
                        targetId: unit.getId(),
                        damage: { render: true, amount: 40, hits: [hit, hit] },
                    },
                    {},
                );
            } else {
                scene.showSecondaryDamageNumbers(
                    [{ ...hit, source: kind === "flesh shield" ? "flesh_shield" : "fire_shield" }],
                    { x: 0, y: 0 },
                );
            }
            expect(callbacks).toHaveLength(kind === "replay hits" ? 2 : 1);
            unit.setRemainingStats(remaining, unit.getMaxHp(), 10 - remaining);
            unit.beginDamagePresentation();
            for (const callback of callbacks) callback();
            expect(unit.getDisplayedAmount()).toBe(remaining);
        },
    );

    test.each([
        { losses: [2, 3], counts: [8, 5] },
        { losses: [2, 0, 3], counts: [8, 8, 5] },
    ])(
        "a melee exchange presents each hit and keeps its final count without a snapshot: %j",
        async ({ losses, counts }) => {
            FightStateManager.getInstance().getFightProperties().startFight();
            const attacker = createUnit();
            const target = createUnit();
            attacker.syncVisual = () => {};
            attacker.getAnimationTextureKey = target.getAnimationTextureKey = () => undefined;
            const units = new Map([attacker, target].map((unit) => [unit.getId(), unit]));
            const finishSwings: (() => void)[] = [];
            const countsAtWindup: number[] = [];
            const countsAtImpact: number[] = [];
            const scene = Object.assign(Object.create(RankedPlayScene.prototype), {
                lastAuthoritativeSequence: 0,
                currentActiveUnit: attacker,
                sc_sceneSettings: { getGridSettings: () => gs },
                sc_sceneLog: sceneLog,
                unitsHolder: { getAllUnits: () => units },
                drawer: { getUnitsContainer: () => undefined },
                captureSceneState: () => ({
                    units: [...units.values()].map((unit) => ({ properties: unit.getUnitProperties() })),
                }),
                combatVisuals: visualsFor(target, () => countsAtImpact.push(target.getDisplayedAmount())),
                pendingEffectPops: [],
                isSceneDestroyed: () => false,
                scheduleSceneTimeout: () => 1,
                clearSceneTimeout: () => {},
                prepareDirectionalAttackState: () => "attack",
                offsetReplayDamagePosition: (pos: unknown) => pos,
                playUnitCombatSound: () => {},
                applyReplayEvents: () => {},
                delayReplay: async () => {},
                playReplayOneShot: (unit: RenderableUnit, state: string) => {
                    if (unit !== attacker || state !== "attack") return Promise.resolve();
                    countsAtWindup.push(target.getDisplayedAmount());
                    return new Promise<void>((resolve) => finishSwings.push(resolve));
                },
            });
            const playback = scene.playAuthoritativeActionRecord(
                { type: "melee_attack", attackerId: attacker.getId(), targetId: target.getId() },
                [
                    {
                        type: "unit_attacked",
                        attackType: "melee",
                        attackerId: attacker.getId(),
                        targetId: target.getId(),
                        unitIdsDied: [],
                        animations: [],
                        damage: {
                            render: true,
                            amount: losses.length * 20,
                            hits: losses.map((unitsDied) => ({ amount: 20, unitsDied })),
                        },
                    },
                ],
                undefined,
                1,
            );
            for (const count of counts) {
                await flush();
                expect(finishSwings).toHaveLength(1);
                expect(target.getDisplayedAmount()).toBe(count);
                finishSwings.shift()!();
            }
            expect(await playback).toBe(true);
            expect(countsAtWindup).toEqual([10, ...counts.slice(0, -1)]);
            expect(countsAtImpact).toEqual([...counts]);
            expect(target.getAmountAlive()).toBe(10);
            expect(target.getDisplayedAmount()).toBe(5);

            expect(
                await scene.playAuthoritativeActionRecord(
                    { type: "end_turn", unitId: attacker.getId() },
                    [{ type: "unit_waited", unitId: attacker.getId() }],
                    undefined,
                    2,
                ),
            ).toBe(true);
            expect(target.getDisplayedAmount()).toBe(5);
            applyRankedUnitSnapshotStats(target, { ...target.getUnitProperties(), amount_alive: 5, amount_died: 5 });
            expect(target.getAmountAlive()).toBe(5);
            expect(target.getDisplayedAmount()).toBe(5);
        },
    );

    test("queued ranked actions reconcile counts before the next record starts", async () => {
        const unit = createUnit();
        const counts: number[] = [];
        const scene = Object.assign(Object.create(RankedPlayScene.prototype), {
            lastAuthoritativeSequence: 0,
            playedAuthoritativeActionSequences: new Set<number>(),
            unitsHolder: { getAllUnits: () => new Map([[unit.getId(), unit]]) },
            refreshUnits: () => {},
            isSceneDestroyed: () => false,
            scheduleSceneTimeout: () => 1,
            clearSceneTimeout: () => {},
            playSandboxReplayRecord: async (record: SandboxReplayActionRecord) => {
                scene.beginStackCountPresentation();
                counts.push(unit.getDisplayedAmount());
                const hit = record.events.find((event) => event.type === "fire_wall_burned");
                unit.presentDamageCasualties(hit?.unitsDied ?? 0);
                counts.push(unit.getDisplayedAmount());
                return true;
            },
        });
        const snapshot = (amount: number, sequence: number): AuthoritativeGameSnapshot => ({
            gameId: "stack-counts",
            viewerTeam: TeamVals.LEFT,
            phase: 2,
            gridType: 1,
            currentLap: 1,
            fightStarted: true,
            fightFinished: false,
            currentUnitId: unit.getId(),
            currentTurnTeam: TeamVals.LEFT,
            latestSequence: sequence,
            narrowingLayers: 0,
            centerDried: false,
            upNext: [],
            units: [
                {
                    id: unit.getId(),
                    team: TeamVals.LEFT,
                    name: "Squire",
                    creatureId: CreatureVals.SQUIRE,
                    amountAlive: amount,
                    amountDied: 10 - amount,
                    hp: unit.getMaxHp(),
                    maxHp: unit.getMaxHp(),
                    attackType: unit.getAttackType(),
                    size: 1,
                    baseCell: { x: 0, y: 0 },
                    cells: [{ x: 0, y: 0 }],
                    initiative: 0,
                    morale: 0,
                    dead: false,
                    placed: true,
                    stackPower: 1,
                    rangeShots: 0,
                    luck: 0,
                    onHourglass: false,
                },
            ],
        });
        const play = (amount: number, sequence: number) =>
            scene.playAuthoritativeActionRecord(
                { type: "end_turn", unitId: unit.getId() },
                [
                    {
                        type: "fire_wall_burned",
                        unitId: unit.getId(),
                        position: { x: 0, y: 0 },
                        cells: [],
                        amount: 20,
                        unitsDied: 2,
                    },
                ],
                snapshot(amount, sequence),
            );
        await play(8, 1);
        expect(unit.getAmountAlive()).toBe(8);
        await play(6, 2);
        expect(counts).toEqual([10, 8, 8, 6]);
        expect(unit.getAmountAlive()).toBe(6);
        expect(unit.getDisplayedAmount()).toBe(6);
        await play(8, 1);
        expect(counts).toEqual([10, 8, 8, 6]);
        expect(unit.getDisplayedAmount()).toBe(6);
    });

    test("Flesh Shield losses update the bearer's count with its absorbed-damage bubble", () => {
        const unit = createUnit();
        unit.beginDamagePresentation();
        const visuals = visualsFor(unit);
        visuals.showFloatingAbsorbed({ x: 0, y: 0 }, 30, undefined, 3, unit);
        expect(unit.getDisplayedAmount()).toBe(7);
    });

    test("a subsequent model change or unchanged authoritative snapshot clears the presentation", () => {
        const unit = createUnit();
        unit.beginDamagePresentation();
        unit.presentDamageCasualties(2);
        expect(unit.getDisplayedAmount()).toBe(8);
        applyRankedUnitSnapshotStats(unit, { ...unit.getUnitProperties() });
        expect(unit.getDisplayedAmount()).toBe(10);
        unit.beginDamagePresentation();
        unit.presentDamageCasualties(2);
        unit.setAmountAlive(12);
        expect(unit.getDisplayedAmount()).toBe(12);
    });

    test.each([
        { approachLosses: 0, pendingBurn: false },
        { approachLosses: 2, pendingBurn: false },
        { approachLosses: 2, pendingBurn: true },
    ])("each projectile and counter preserves approach damage: %j", async ({ approachLosses, pendingBurn }) => {
        const attacker = createUnit();
        const target = createUnit();
        attacker.beginDamagePresentation();
        const presentBurn = attacker.captureDamageCasualties(approachLosses);
        if (!pendingBurn) presentBurn();
        attacker.getAnimationTextureKey = target.getAnimationTextureKey = () => undefined;
        const units = new Map([
            [attacker.getId(), attacker],
            [target.getId(), target],
        ]);
        const contacts: (() => void)[] = [];
        const countsAtPop: number[][] = [];
        const scene = Object.assign(Object.create(Sandbox.prototype), {
            sc_sceneSettings: { getGridSettings: () => gs },
            unitsHolder: { getAllUnits: () => units },
            dyingVisualUnits: new Set(),
            isSceneDestroyed: () => false,
            prepareDirectionalAttackState: () => "attack",
            offsetReplayDamagePosition: (position: unknown) => position,
            popRecordedDullingDefense: () => {},
            playUnitCombatSound: () => {},
            playReplayOneShot: () => Promise.resolve(),
            combatVisuals: visualsFor(target, () =>
                countsAtPop.push([attacker.getDisplayedAmount(), target.getDisplayedAmount()]),
            ),
            playReplayProjectile: (_a: unknown, _b: unknown, _position: unknown, onImpact: () => void) =>
                new Promise<void>((resolve) =>
                    contacts.push(() => {
                        onImpact();
                        resolve();
                    }),
                ),
        });
        const plan = [
            { attackerId: attacker.getId(), targetId: target.getId(), unitsDied: 2, response: false, hitIndex: 0 },
            { attackerId: target.getId(), targetId: attacker.getId(), unitsDied: 1, response: true, hitIndex: 0 },
            { attackerId: attacker.getId(), targetId: target.getId(), unitsDied: 3, response: false, hitIndex: 1 },
        ].map((strike) => ({ ...strike, amount: 20, lethal: false }));
        const playback = scene.playCombatExchange(
            attacker,
            target,
            { attackType: "range", damage: {} },
            plan,
            () => {},
        );
        await flush();
        expect(countsAtPop).toEqual([]);
        // Opening projectiles start together; their independently recorded contacts still own losses.
        expect(contacts).toHaveLength(2);
        expect(attacker.getDisplayedAmount()).toBe(10 - (pendingBurn ? 0 : approachLosses));
        if (pendingBurn) presentBurn();
        expect(target.getDisplayedAmount()).toBe(10);
        contacts.shift()!();
        await flush();
        expect(countsAtPop).toEqual([[10 - approachLosses, 8]]);
        expect(contacts).toHaveLength(1);
        contacts.shift()!();
        await flush();
        expect(countsAtPop).toEqual([
            [10 - approachLosses, 8],
            [9 - approachLosses, 8],
        ]);
        contacts.shift()!();
        await playback;
        expect(countsAtPop).toEqual([
            [10 - approachLosses, 8],
            [9 - approachLosses, 8],
            [9 - approachLosses, 5],
        ]);
        expect(attacker.getAmountAlive()).toBe(10);
        expect(target.getAmountAlive()).toBe(10);
    });
});
