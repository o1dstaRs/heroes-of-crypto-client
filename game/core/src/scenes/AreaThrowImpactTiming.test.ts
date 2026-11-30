import { afterEach, expect, test } from "bun:test";
import {
    Grid,
    GridConstants,
    GridMath,
    GridSettings,
    GridVals,
    type GameEvent,
    type HoCMath,
} from "@heroesofcrypto/common";
import { Container } from "pixi.js";

import { RenderableUnit } from "./RenderableUnit";
import { Sandbox } from "./Sandbox";
import { projectBattlefieldPoint } from "./sandbox/BattlefieldVisualGrid";
import { RangedProjectiles, type IFireProjectileOptions } from "./sandbox/RangedProjectiles";

const gs = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((dispose) => dispose()));
const flush = async () => {
    for (let index = 0; index < 30; index++) await Promise.resolve();
};

const fixture = (redirect = false, shooter = "Gargantuan") => {
    const events: string[] = [];
    const width = gs.getMaxX() - gs.getMinX();
    const logical = (fraction: number) => ({ x: gs.getMinX() + width * fraction, y: gs.getMaxY() * 0.5 });
    const makeUnit = (id: string, fraction: number) => {
        const position = logical(fraction);
        const center = projectBattlefieldPoint(position, gs);
        const unit = Object.assign(Object.create(RenderableUnit.prototype) as RenderableUnit, {
            amount: 3,
            getId: () => id,
            getName: () => (id === "giant" ? shooter : "Squire"),
            getPosition: () => position,
            getCells: () => [GridMath.getCellForPosition(gs, position)],
            getTeam: () => (id === "giant" ? 1 : 2),
            getVisualCenter: () => center,
            getProjectileImpactPoint: () => center,
            getProjectileGroundPoint: () => center,
            getDamagePredictionAnchor: () => center,
            getRangedProjectileOrigin: () => center,
            getAnimationTextureKey: () => undefined,
            getAttackAnimationStateForTarget: () => "attack",
            faceBoardTarget: () => {},
            getUnitProperties: () => ({ level: 1 }),
            getAmountAlive: () => unit.amount,
            getCumulativeHp: () => unit.amount * 10,
            isDead: () => unit.amount <= 0,
            getAbility: (name: string) => (id === "giant" && name === "Double Throw" ? {} : undefined),
            hasAbilityActive: (name: string) =>
                id === "giant" && name === (shooter === "Cyclops" ? "Large Caliber" : "Area Throw"),
            hasAnimationState: () => false,
            playCyclopsLabRangedThrow: () => false,
        });
        return unit;
    };
    const giant = makeUnit("giant", 0.1);
    const near = makeUnit("near", redirect ? 0.35 : 0.7);
    const far = makeUnit("far", 0.75);
    const units = new Map([giant, near, far].map((unit) => [unit.getId(), unit]));
    const attachments: Container[] = [];
    const projectiles = new RangedProjectiles({
        getGridSettings: () => gs,
        attachToWorldRoot: (object) => attachments.push(object),
    });
    Object.assign(projectiles, {
        ensureProjectileTexture: () => Promise.resolve(),
        spawnGargantuanImpact: () => {},
        spawnCyclopsImpact: () => {},
        ensureGargantuanImpactTexture: () => Promise.resolve(),
    });
    cleanup.push(() => {
        projectiles.destroy();
        attachments.forEach((object) => {
            if (!object.destroyed) object.destroy({ children: true });
        });
    });
    const shots: IFireProjectileOptions[] = [];
    const fire = (options: IFireProjectileOptions) => {
        shots.push(options);
        return projectiles.fire(options);
    };
    const damage = {
        amount: 0,
        rangedVolleyCount: 2,
        splash: [
            { unitId: "near", position: near.getPosition(), amount: 11, unitsDied: 1 },
            { unitId: "far", position: far.getPosition(), amount: 22, unitsDied: 3 },
            { unitId: "near", position: near.getPosition(), amount: 7, unitsDied: 1 },
        ],
    };
    if (redirect) {
        damage.splash = [
            { unitId: "near", position: near.getPosition(), amount: 30, unitsDied: 3 },
            { unitId: "far", position: far.getPosition(), amount: 7, unitsDied: 1 },
        ];
    }
    const areaEvent = {
        type: "area_attacked",
        attackerId: "giant",
        targetCell: { x: 11, y: 7 },
        targetPosition: near.getPosition(),
        unitIdsDied: [redirect ? "near" : "far"],
        damage,
        animations: [] as Extract<GameEvent, { type: "area_attacked" }>["animations"],
    };
    const record = {
        action: { type: "area_throw_attack", attackerId: "giant", targetCell: areaEvent.targetCell },
        events: [areaEvent, { type: "unit_destroyed", unitId: "far", reason: "dead_cleanup" }] as GameEvent[],
    };
    const grid = new Grid(gs, GridVals.NORMAL);
    const removedBarrels: HoCMath.XY[] = [];
    const addBarrel = (legacy = false) => {
        const cell = { x: 10, y: 8 };
        grid.setScatteredMountains([cell]);
        record.events.unshift({
            type: "obstacle_attacked",
            attackerId: "giant",
            targetPosition: GridMath.getPositionForCell(cell, gs.getMinX(), gs.getStep(), gs.getHalfStep()),
            hitsBefore: 0,
            hitsAfter: 0,
            animations: [],
            ...(legacy ? {} : { source: "ranged_splash" as const }),
        });
        return cell;
    };
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        sc_sceneSettings: { getGridSettings: () => gs },
        grid,
        dungeonVisuals: { removeScatteredMountainAt: (x: number, y: number) => removedBarrels.push({ x, y }) },
        unitsHolder: { getAllUnits: () => units, refreshStackPowerForAllUnits: () => {} },
        dyingVisualUnits: new Set(),
        sceneDestroyed: false,
        isSceneDestroyed: () => scene.sceneDestroyed,
        snapshotRenderableUnits: () => new Map(units),
        shouldDeferActionToAuthoritativeReplay: () => false,
        getAreaThrowImpactCell: () => areaEvent.targetCell,
        preparePyreDeaths: () => {},
        spawnBorrowedGraceVfx: () => {},
        waitForProjectileHitReaction: () => Promise.resolve(true),
        prepareDirectionalAttackState: () => "attack",
        popRecordedDullingDefense: () => {},
        showGravechainVfx: () => {},
        noteDeathBlowsFromAttackEvent: () => {},
        renderAreaImpactVfx: (hits: unknown[]) => events.push(`blast:${hits.length}`),
        showFleshShieldAbsorbedDamage: () => new Map(),
        showShieldAbsorbs: () => {},
        offsetReplayDamagePosition: (position: HoCMath.XY) => position,
        playUnitCombatSound: (unit: typeof giant, role: string) => events.push(`${unit.getId()}:${role}`),
        playReplayOneShot: (unit: typeof giant, state: string) => {
            events.push(`${unit.getId()}:${state}`);
            return Promise.resolve();
        },
        combatVisuals: {
            noteCyclopsKill: (_attacker: RenderableUnit, victim: RenderableUnit) =>
                events.push(`${victim.getId()}:gore`),
            showFloatingDamage: (_position: HoCMath.XY, amount: number) => events.push(`damage:${amount}`),
            showDamageVisualsFromDiff: () => {},
        },
        rangedProjectiles: { fire },
        fireUnitProjectile: (_unit: typeof giant, options: IFireProjectileOptions) => fire(options),
        hoverManager: { clearAOEArea: () => {}, clearAttackVisuals: () => {}, clearHoverSilhouette: () => {} },
        createActionEngine: () => ({
            apply: () => {
                events.push("resolve");
                near.amount = 1;
                far.amount = 0;
                units.delete("far");
                return { completed: true, events: record.events };
            },
        }),
        destroyReplayAttackUnitsAtImpact: (ids: string[]) => events.push(...ids.map((id) => `${id}:death`)),
        applyTurnEngineEvents: () => events.push("turn"),
        applyReplayEvents: () => events.push("reconcile"),
        cleanupDeadUnits: () => {},
        refreshUnits: () => {},
    });
    const plan = [0, 1].map((hitIndex) => ({
        attackerId: "giant",
        targetId: redirect && hitIndex === 1 ? "far" : "near",
        amount: hitIndex === 0 ? 11 : 7,
        unitsDied: 1,
        response: false,
        hitIndex,
        lethal: false,
    }));
    const playTargeted = (deadIds = new Set(areaEvent.unitIdsDied)) =>
        scene.playCombatExchange(
            giant,
            near,
            { ...areaEvent, type: "unit_attacked", attackType: "range", targetId: "near" },
            plan,
            (unit: typeof giant) => events.push(`${unit.getId()}:death`),
            new Map(units),
            record.events,
            false,
            {
                amountsBefore: new Map([...units].map(([id, unit]) => [id, unit.amount])),
                deadIds,
            },
        );
    const playFree = (replay = false) =>
        scene.performAreaThrow(giant, areaEvent.targetCell, areaEvent.targetPosition, replay ? record : undefined);
    const advance = (fraction: number) => {
        const shot = shots.at(-1)!;
        const distance = Math.hypot(shot.to.x - shot.from.x, shot.to.y - shot.from.y);
        projectiles.update((distance * fraction) / (gs.getCellSize() * 64));
    };
    return {
        scene,
        grid,
        addBarrel,
        removedBarrels,
        giant,
        near,
        far,
        units,
        damage,
        areaEvent,
        record,
        events,
        shots,
        projectiles,
        playTargeted,
        playFree,
        advance,
    };
};

test("several misses from one area impact share one swish and no hurt cues", async () => {
    const f = fixture();
    f.scene.playSceneGameSound = (name: string) => f.events.push(name);
    f.scene.showAttackMissedVfx = (_source: unknown, unit: typeof f.near) =>
        f.events.push(`${unit.getId()}:miss-label`);
    const hits = [f.near, f.far].map((unit) => ({
        unitId: unit.getId(),
        position: unit.getPosition(),
        amount: 0,
        unitsDied: 0,
        missed: true,
    }));
    await f.scene.playAreaThrowImpact(f.giant, hits, {
        damage: { splash: hits },
        hitIndex: 0,
        units: f.units,
        remainingAmounts: new Map(),
        deadIds: new Set(),
        onDeath: () => {},
    });
    expect(f.events.filter((event) => event === "miss")).toHaveLength(1);
    expect(f.events.filter((event) => event.endsWith(":miss-label"))).toHaveLength(2);
    expect(f.events.some((event) => event.endsWith(":hurt"))).toBe(false);
});

test.each([false, true])("free Double Throw honors a single recorded projectile, replay=%s", async (replay) => {
    const f = fixture();
    Object.assign(f.damage, { rangedVolleyCount: undefined });
    f.damage.splash = f.damage.splash.slice(0, 2);
    f.areaEvent.animations.push({
        fromPosition: f.giant.getPosition(),
        toPosition: f.near.getPosition(),
        affectedUnitId: f.near.getId(),
    });
    const pending = f.playFree(replay);
    await flush();
    expect(f.shots).toHaveLength(1);
    f.advance(1.01);
    await flush();
    expect(f.shots).toHaveLength(1);
    await pending;
    expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual(["damage:11", "damage:22"]);
});

test.each(["targeted", "free", "replay"])(
    "%s Double Throw lands every victim's damage and reaction at each rock's impact",
    async (mode) => {
        const f = fixture();
        const pops: string[] = [];
        f.scene.combatVisuals.spawnCommonFlagPop = (unit: typeof f.giant, kind: string) =>
            pops.push(`${unit.getId()}:${kind}`);
        const pending = mode === "targeted" ? f.playTargeted() : f.playFree(mode === "replay");
        await flush();
        expect(pops).toEqual([]);
        f.advance(0.99);
        expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual([]);
        expect([f.near.getDisplayedAmount(), f.far.getDisplayedAmount()]).toEqual([3, 3]);
        f.advance(0.02);
        expect(f.events).toContain("near:hit");
        expect(f.events).toContain("far:death");
        expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual(["damage:11", "damage:22"]);
        expect([f.near.getDisplayedAmount(), f.far.getDisplayedAmount()]).toEqual([2, 0]);
        expect(f.shots).toHaveLength(1);
        await flush();
        expect(f.shots).toHaveLength(2);
        expect(pops).toEqual(["giant:multi_attack"]);
        f.advance(0.99);
        expect(f.near.getDisplayedAmount()).toBe(2);
        f.advance(0.02);
        expect(f.near.getDisplayedAmount()).toBe(1);
        expect(f.events.filter((entry) => entry === "near:hit")).toHaveLength(2);
        await pending;
        expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual(["damage:11", "damage:22", "damage:7"]);
        expect(f.events.filter((entry) => entry === "far:death")).toHaveLength(1);
        expect(f.events.filter((entry) => entry.startsWith("blast:"))).toEqual(["blast:2", "blast:1"]);
        expect(pops).toHaveLength(1);
    },
);

test.each(["targeted", "free"])(
    "%s Covenant absorbs land with each rock, without the former extra delay",
    async (mode) => {
        const f = fixture();
        const shown: number[] = [];
        const secondary = [47, 53].map((amount) => ({
            source: "ember_covenant",
            unitId: "near",
            position: f.near.getPosition(),
            amount,
            unitsDied: 0,
        }));
        Object.assign(f.damage, { secondary });
        f.scene.showShieldAbsorbs = Sandbox.prototype["showShieldAbsorbs"];
        f.scene.combatVisuals.showFloatingAbsorbed = (_position: unknown, amount: number) => shown.push(amount);
        const pending = mode === "targeted" ? f.playTargeted() : f.playFree();
        await flush();
        f.advance(0.99);
        expect(shown).toEqual([]);
        f.advance(0.02);
        expect(shown).toEqual([47]);
        await flush();
        f.advance(0.99);
        expect(shown).toEqual([47]);
        f.advance(0.02);
        expect(shown).toEqual([47, 53]);
        await pending;
        f.scene.showShieldAbsorbs(secondary, { x: 0, y: 0 });
        expect(shown).toEqual([47, 53]);
    },
);

test.each(["targeted", "free"])("%s Water Shield absorption appears at the first rock impact", async (mode) => {
    const f = fixture();
    const shown: number[] = [];
    const removed: string[] = [];
    f.near.deleteBuff = (name: string) => {
        removed.push(name);
    };
    const secondary = [
        { source: "water_shield", unitId: "near", position: f.near.getPosition(), amount: 47, unitsDied: 0 },
    ];
    Object.assign(f.damage, { secondary });
    Object.assign(f.damage.splash[0], { amount: 0, unitsDied: 0 });
    f.scene.showShieldAbsorbs = Sandbox.prototype["showShieldAbsorbs"];
    f.scene.combatVisuals.showFloatingAbsorbed = (_position: unknown, amount: number) => shown.push(amount);
    const pending = mode === "targeted" ? f.playTargeted() : f.playFree();
    await flush();
    f.advance(0.99);
    expect(shown).toEqual([]);
    expect(removed).toEqual([]);
    f.advance(0.02);
    expect(shown).toEqual([47]);
    expect(removed).toEqual(["Water Shield"]);
    await flush();
    f.advance(1.01);
    await pending;
    f.scene.showShieldAbsorbs(secondary, { x: 0, y: 0 });
    expect(shown).toEqual([47]);
    expect(removed).toEqual(["Water Shield"]);
});

test("live free throws resolve once and retain first-wave victims until their impact", async () => {
    const f = fixture();
    const pending = f.playFree();
    await flush();
    expect(f.events[0]).toBe("resolve");
    expect([f.near.amount, f.far.amount]).toEqual([1, 0]);
    expect([f.near.getDisplayedAmount(), f.far.getDisplayedAmount()]).toEqual([3, 3]);
    expect(f.scene.dyingVisualUnits.has(f.far)).toBe(true);
    f.advance(1);
    expect(f.events).toContain("far:death");
    expect(f.events).not.toContain("turn");
    await flush();
    f.advance(1);
    await pending;
    expect(f.events.filter((entry) => entry === "resolve")).toHaveLength(1);
    expect(f.events.at(-1)).toBe("turn");
    expect(f.scene.sc_moveBlocked).toBe(false);
});

test("a second rock that passes a slain interceptor only hits its new victim at the second landing", async () => {
    const f = fixture(true);
    const pending = f.playTargeted();
    await flush();
    f.advance(1);
    expect(f.events).toContain("near:death");
    expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual(["damage:30"]);
    expect(f.far.getDisplayedAmount()).toBe(3);
    await flush();
    expect(f.shots).toHaveLength(2);
    expect(f.shots[0].to).toEqual(f.near.getProjectileImpactPoint());
    expect(f.shots[1].to).toEqual(f.far.getProjectileImpactPoint());
    f.advance(1);
    await pending;
    expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual(["damage:30", "damage:7"]);
    expect(f.far.getDisplayedAmount()).toBe(2);
});

test("a rejected local replay still uses both authoritative damage waves at impact", async () => {
    const f = fixture();
    f.scene.createActionEngine = () => ({ apply: () => ({ completed: false, events: [] }) });
    const pending = f.playFree(true);
    await flush();
    f.advance(1);
    expect(f.events).toContain("far:death");
    expect(f.events).not.toContain("damage:7");
    await flush();
    f.advance(1);
    await pending;
    expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual(["damage:11", "damage:22", "damage:7"]);
    expect(f.events.at(-1)).toBe("reconcile");
});

test("a first-wave death keeps the second empty rock without repeating its casualty", async () => {
    const f = fixture();
    f.damage.splash = [f.damage.splash[1]];
    const pending = f.playFree();
    await flush();
    f.advance(1);
    expect(f.events).toContain("far:death");
    await flush();
    expect(f.shots).toHaveLength(2);
    f.advance(1);
    await pending;
    expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual(["damage:22"]);
    expect(f.events.filter((entry) => entry === "far:death")).toHaveLength(1);
});

test.each(["targeted", "free"])(
    "a revived %s victim reacts without a final death and restores its living stack count",
    async (mode) => {
        const f = fixture();
        f.scene.createActionEngine = () => ({ apply: () => ({ completed: true, events: f.record.events }) });
        const pending = mode === "targeted" ? f.playTargeted(new Set()) : f.playFree();
        await flush();
        f.advance(1);
        expect(f.events).toContain("far:hit");
        expect(f.events).not.toContain("far:death");
        await flush();
        f.advance(1);
        await pending;
        expect(f.far.getAmountAlive()).toBe(3);
        expect(f.far.getDisplayedAmount()).toBe(3);
    },
);

test.each(["local", "replay"])("a %s free throw consumes death attribution once across turn events", async (mode) => {
    const f = fixture();
    const attributed: string[] = [];
    const outstanding = new Set<string>();
    const prototype = Sandbox.prototype as unknown as {
        noteDeathBlowsFromAttackEvent: (event: GameEvent) => void;
    };
    Object.assign(f.scene, {
        notedDeathBlowEvents: new WeakSet(),
        noteDeathBlowsFromAttackEvent: prototype.noteDeathBlowsFromAttackEvent,
        destroyReplayAttackUnitsAtImpact: (ids: string[]) => ids.forEach((id) => outstanding.delete(id)),
        applyTurnEngineEvents: (events: GameEvent[]) => {
            for (const event of events) {
                if (event.type === "area_attacked") f.scene.noteDeathBlowsFromAttackEvent(event);
            }
        },
    });
    Object.assign(f.scene.combatVisuals, {
        noteDeathBlow: (id: string) => {
            attributed.push(id);
            outstanding.add(id);
        },
    });
    if (mode === "replay") {
        const apply = f.scene.createActionEngine().apply;
        const localAreaEvent = { ...f.areaEvent, unitIdsDied: ["far", "rerolled-victim"] };
        f.scene.createActionEngine = () => ({
            apply: () => ({
                ...apply(),
                events: [localAreaEvent, { type: "unit_destroyed", unitId: "far", reason: "dead_cleanup" }],
            }),
        });
    }
    const pending = f.playFree(mode === "replay");
    await flush();
    expect(attributed).toEqual(["far"]);
    expect([...outstanding]).toEqual(["far"]);
    f.advance(1);
    expect(outstanding.size).toBe(0);
    await flush();
    f.advance(1);
    await pending;
    expect(attributed).toEqual(["far"]);
    expect(outstanding.size).toBe(0);
});

test.each(["local", "replay"])("a %s free throw projects its landing and keeps logical facing", async (mode) => {
    const f = fixture();
    const originTargets: HoCMath.XY[] = [];
    const facingTargets: HoCMath.XY[] = [];
    const animationTargets: HoCMath.XY[] = [];
    const origin = f.giant.getVisualCenter();
    Object.assign(f.giant, {
        getRangedProjectileOrigin: (position: HoCMath.XY) => {
            originTargets.push(position);
            return origin;
        },
        faceBoardTarget: (position: HoCMath.XY) => facingTargets.push(position),
        getAttackAnimationStateForTarget: (position: HoCMath.XY) => {
            animationTargets.push(position);
            return "attack";
        },
    });
    const logicalTarget =
        mode === "replay"
            ? f.areaEvent.targetPosition
            : GridMath.getPositionForCell(f.areaEvent.targetCell, gs.getMinX(), gs.getStep(), gs.getHalfStep());
    const projectedTarget = projectBattlefieldPoint(logicalTarget, gs);
    const pending = f.playFree(mode === "replay");
    await flush();
    const shot = f.shots[0];
    f.scene.sceneDestroyed = true;
    f.projectiles.destroy();
    await pending;
    expect(shot.to).toEqual(projectedTarget);
    expect(shot.gargantuanImpactPosition).toEqual(projectedTarget);
    expect(originTargets).toEqual([projectedTarget]);
    expect(facingTargets).toEqual([logicalTarget]);
    expect(animationTargets).toEqual([logicalTarget]);
});

test.each(["targeted", "free"])("cancelling a %s throw suppresses damage and the next rock", async (mode) => {
    const f = fixture();
    const pending = mode === "targeted" ? f.playTargeted() : f.playFree();
    await flush();
    f.advance(0.5);
    f.scene.sceneDestroyed = true;
    f.projectiles.destroy();
    await pending;
    expect(f.shots).toHaveLength(1);
    expect(f.events.filter((entry) => entry.startsWith("damage:"))).toEqual([]);
    expect([f.near.getDisplayedAmount(), f.far.getDisplayedAmount()]).toEqual([3, 3]);
    expect(f.events).not.toContain("turn");
});

test.each(["targeted", "live free", "replay free"])(
    "Cyclops %s multi-stack deaths are marked only at each killing boulder's contact",
    async (mode) => {
        const f = fixture(false, "Cyclops");
        f.damage.splash[2].unitsDied = 2;
        f.areaEvent.unitIdsDied = ["near", "far"];
        f.record.events.push({ type: "unit_destroyed", unitId: "near", reason: "dead_cleanup" });
        if (mode !== "targeted") {
            f.scene.createActionEngine = () => ({
                apply: () => {
                    f.near.amount = 0;
                    f.far.amount = 0;
                    f.units.clear();
                    return { completed: true, events: f.record.events };
                },
            });
        }
        const pending = mode === "targeted" ? f.playTargeted() : f.playFree(mode === "replay free");
        await flush();
        expect(f.events.filter((entry) => entry.endsWith(":gore"))).toEqual([]);
        f.advance(0.99);
        expect(f.events.filter((entry) => entry.endsWith(":gore"))).toEqual([]);
        f.advance(0.02);
        expect(f.events.filter((entry) => entry.endsWith(":gore"))).toEqual(["far:gore"]);
        expect(f.events.indexOf("far:gore")).toBeLessThan(f.events.indexOf("far:death"));
        expect(f.events).toContain("near:hit");
        await flush();
        expect(f.shots).toHaveLength(2);
        f.advance(1.01);
        await pending;
        expect(f.events.filter((entry) => entry.endsWith(":gore"))).toEqual(["far:gore", "near:gore"]);
        expect(f.events.indexOf("near:gore")).toBeLessThan(f.events.indexOf("near:death"));
    },
);

test.each(["Cyclops", "Gargantuan"])("%s keeps its own death presentation for one destroyed stack", async (shooter) => {
    const f = fixture(false, shooter);
    const pending = f.playTargeted();
    await flush();
    f.advance(1.01);
    await flush();
    f.advance(1.01);
    await pending;
    expect(f.events).toContain("far:death");
    expect(f.events.filter((entry) => entry.endsWith(":gore"))).toEqual(shooter === "Cyclops" ? ["far:gore"] : []);
});

test("a Cyclops counter owns only its enemy splash deaths at its boulder's contact", async () => {
    const f = fixture(false, "Cyclops");
    f.near.getName = () => "Elf";
    const barrel = f.addBarrel();
    const splash = [
        { unitId: "giant", position: f.giant.getPosition(), amount: 1, unitsDied: 0 },
        { unitId: "near", position: f.near.getPosition(), amount: 30, unitsDied: 3 },
        { unitId: "far", position: f.far.getPosition(), amount: 30, unitsDied: 3 },
    ];
    const pending = f.scene.playCombatExchange(
        f.near,
        f.giant,
        { ...f.areaEvent, type: "unit_attacked", attackType: "range", damage: { amount: 1, splash } },
        [
            { attackerId: "near", targetId: "giant", amount: 1, unitsDied: 0, response: false, hitIndex: 0 },
            {
                attackerId: "giant",
                targetId: "near",
                amount: 30,
                unitsDied: 3,
                lethal: true,
                response: true,
                hitIndex: 0,
            },
        ],
        (unit: RenderableUnit) => f.events.push(`${unit.getId()}:death`),
        new Map(f.units),
        f.record.events,
        false,
        { amountsBefore: new Map([...f.units.keys()].map((id) => [id, 3])), deadIds: new Set(["near", "far"]) },
    );
    await flush();
    // Both opening boulders launch together; each contact still owns its own deaths.
    expect(f.shots).toHaveLength(2);
    f.shots[0].onImpact?.();
    expect(f.grid.getOccupantUnitId(barrel)).toBe("B");
    f.advance(0.99);
    expect(f.events.filter((entry) => entry.endsWith(":gore"))).toEqual([]);
    f.advance(0.02);
    await pending;
    expect(f.grid.getOccupantUnitId(barrel)).not.toBe("B");
    expect(f.removedBarrels).toEqual([barrel]);
    expect(f.events.filter((entry) => entry.endsWith(":gore"))).toEqual(["near:gore", "far:gore"]);
    expect(f.events.filter((entry) => entry.endsWith(":death")).sort()).toEqual(["far:death", "near:death"]);
    expect(f.events.filter((entry) => entry.startsWith("damage:")).sort()).toEqual([
        "damage:1",
        "damage:30",
        "damage:30",
    ]);
});

for (const name of ["Cyclops", "Gargantuan"]) {
    test.each(["targeted", "free", "replay", "legacy"])(
        `${name} %s splash removes barrels at contact, once`,
        async (mode) => {
            const f = fixture(false, name);
            const barrel = f.addBarrel(mode === "legacy");
            if (mode === "replay")
                f.scene.createActionEngine = () => ({ apply: () => ({ completed: false, events: [] }) });
            const pending = mode === "targeted" ? f.playTargeted() : f.playFree(mode === "replay");
            await flush();
            f.advance(0.99);
            expect(f.grid.getOccupantUnitId(barrel)).toBe("B");
            expect(f.removedBarrels).toEqual([]);
            f.advance(0.02);
            expect(f.grid.getOccupantUnitId(barrel)).not.toBe("B");
            expect(f.removedBarrels).toEqual([barrel]);
            await flush();
            f.advance(1.01);
            await pending;
            f.scene.presentRangedSplashObstacles(f.giant, f.record.events);
            expect(f.removedBarrels).toEqual([barrel]);
        },
    );
}

test("a splash impact keeps numbers and passive hit reactions but never appends a counterattacker's flinch", async () => {
    const f = fixture();
    for (const unit of [f.near, f.far]) unit.continueDamagePresentation(3);
    const hits = [f.near, f.far].map((unit) => ({
        unitId: unit.getId(),
        position: unit.getPosition(),
        amount: 11,
        unitsDied: 1,
    }));
    let finishCounter!: () => void;
    const counter = new Promise<void>((resolve) => {
        finishCounter = resolve;
    });
    const pending = f.scene.playAreaThrowImpact(f.giant, hits, {
        damage: { splash: hits },
        hitIndex: 0,
        units: f.units,
        remainingAmounts: new Map(hits.map((hit) => [hit.unitId, 3])),
        deadIds: new Set(),
        onDeath: () => {},
        simultaneousAttackers: new Set([f.near.getId()]),
        activeAttacks: new Map([[f.near.getId(), counter]]),
    });
    await flush();
    expect(f.events.filter((event) => event.startsWith("damage:"))).toEqual(["damage:11", "damage:11"]);
    expect(f.events).not.toContain("near:hit");
    expect(f.events).toContain("far:hit");
    expect(f.near.getDisplayedAmount()).toBe(2);
    finishCounter();
    await pending;
    expect(f.events).not.toContain("near:hit");
});
