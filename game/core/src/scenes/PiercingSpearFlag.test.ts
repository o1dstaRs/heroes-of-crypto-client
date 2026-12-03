import { expect, mock, test } from "bun:test";
import type { GridSettings } from "@heroesofcrypto/common";
import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { Sandbox } from "./Sandbox";
import { OneInTheFieldTriggers } from "./sandbox/OneInTheFieldTriggers";
import { commonFlagFrameAt } from "./sandbox/CommonFlagPops";
import { PIERCING_SPEAR_IMPACT_MS, PiercingSpearImpacts } from "./sandbox/PiercingSpearImpact";
import { RangedProjectiles, type ProjectileContact } from "./sandbox/RangedProjectiles";
import { CENTAUR_SPEAR_TIP_OFFSET_CELLS, RANGED_FLIGHT_SPEED } from "./sandbox/rangedProjectileAssets";
import { canPreviewCreatureLabState } from "../ui/creatureAnimationLabCapabilities";
import { isLazyCombatEffectAssetKey, isProductionOmittedAssetKey } from "../pixi/imageAssetTiers";

const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
};

test.each(["melee", "range"])(
    "Piercing Spear %s follows each damaging hit and counter at the point of contact",
    async (attackType) => {
        for (const active of [true, false]) {
            for (const outcome of ["hit", "miss", "absorbed"]) {
                const pops: ProjectileContact[] = [];
                const flights: { contact: () => void; land: () => void }[] = [];
                const unit = (id: string) => ({
                    getId: () => id,
                    getName: () => "Centaur",
                    hasAbilityActive: (name: string) => active && name === "Piercing Spear",
                    isDead: () => false,
                    isPlayingOneShotAnimation: () => false,
                    getAnimationTextureKey: () => undefined,
                    getVisualCenter: () => ({ x: id === "A" ? 0 : 100, y: 0 }),
                    getProjectileImpactPoint: () => ({ x: id === "A" ? 0 : 100, y: 24 }),
                    getDamagePredictionAnchor: () => ({ x: 0, y: 100 }),
                });
                const a = unit("A"),
                    b = unit("B");
                const scene = Object.assign(Object.create(Sandbox.prototype), {
                    oneInTheFieldTriggers: new OneInTheFieldTriggers(),
                    sc_sceneSettings: { getGridSettings: () => ({}) },
                    unitsHolder: {
                        getAllUnits: () =>
                            new Map([
                                ["A", a],
                                ["B", b],
                            ]),
                    },
                    isSceneDestroyed: () => false,
                    prepareDirectionalAttackState: () => "attack",
                    offsetReplayDamagePosition: (to: unknown) => to,
                    combatVisuals: {
                        showFloatingDamage() {},
                        prepareCommonFlagPop() {},
                        spawnPiercingSpearImpact: (
                            point: ProjectileContact["point"],
                            direction: ProjectileContact["direction"],
                        ) => pops.push({ point, direction }),
                    },
                    showAttackMissedVfx() {},
                    playReplayOneShot: () => Promise.resolve(),
                    waitForProjectileHitReaction: () => Promise.resolve(),
                    playReplayProjectile: (
                        source: typeof a,
                        victim: typeof b,
                        _p: unknown,
                        onImpact: (hit: ProjectileContact) => void,
                    ) =>
                        new Promise<void>((resolve) =>
                            flights.push({
                                contact: () => onImpact(contact(source.getId(), victim.getId())),
                                land: resolve,
                            }),
                        ),
                });
                // A ranged contact carries the projected endpoint and the actual angle from the hand.
                const contact = (source: string, victim: string): ProjectileContact => ({
                    point: { x: victim === "A" ? 2 : 98, y: 21 },
                    direction: { x: source === "A" ? 58 : -58, y: 7 },
                });
                const strikes = [
                    { attackerId: "A", targetId: "B", response: false, hitIndex: 0 },
                    { attackerId: "B", targetId: "A", response: true, hitIndex: 0 },
                    { attackerId: "A", targetId: "B", response: false, hitIndex: 1 },
                ].map((s) => ({
                    ...s,
                    amount: outcome === "hit" ? 10 : 0,
                    missed: outcome === "miss",
                    lethal: false,
                    unitsDied: 0,
                }));
                const pending = scene.playCombatExchange(a, b, { attackType }, strikes, () => {});
                await flush();
                if (attackType === "range") {
                    expect(pops).toEqual([]);
                    for (let i = 0; i < 6; i++) {
                        for (const f of flights.splice(0)) {
                            f.contact();
                            f.contact(); // Duplicate arrival callbacks must not replay the passive.
                            f.land();
                        }
                        await flush();
                    }
                }
                await pending;
                const towardB = { point: { x: 100, y: 24 }, direction: { x: 100, y: 0 } };
                const towardA = { point: { x: 0, y: 24 }, direction: { x: -100, y: 0 } };
                const expected =
                    attackType === "range"
                        ? [contact("A", "B"), contact("B", "A"), contact("A", "B")]
                        : [towardB, towardA, towardB];
                expect(pops).toEqual(active && outcome === "hit" ? expected : []);
            }
        }
    },
);

test("the contact flash points along the shot and expires on the shared clock", () => {
    const world = new Container();
    const graphics = new Graphics();
    const effects = new PiercingSpearImpacts(
        () => graphics,
        (impact, depth) => {
            impact.zIndex = depth;
            world.addChild(impact);
        },
    );
    try {
        effects.spawn({ x: 100, y: 50 }, { x: -2, y: 2 }, 64, 1000);
        expect(world.children).toEqual([graphics]);
        expect([graphics.x, graphics.y, graphics.rotation]).toEqual([100, 50, Math.PI * 0.75]);
        const flash = graphics.context.instructions.length;
        effects.update(1150);
        expect(graphics.context.instructions.length).toBeLessThan(flash);
        expect(graphics.context.instructions.length).toBeGreaterThan(0);
        effects.update(1000 + PIERCING_SPEAR_IMPACT_MS);
        expect(world.children).toHaveLength(0);
    } finally {
        effects.clear();
        world.destroy({ children: true });
    }
});

test("the painted spear tip arrives at the same point as the impact callback", async () => {
    const world = new Container();
    const cell = 64;
    const projectiles = new RangedProjectiles({
        getGridSettings: () => ({ getCellSize: () => cell }) as GridSettings,
        attachToWorldRoot: (effect) => world.addChild(effect),
    });
    Object.assign(projectiles, { centaurSpearTexture: Texture.WHITE });
    try {
        const target = { x: 192, y: 40 };
        const onImpact = mock((_contact?: ProjectileContact) => {});
        const flight = projectiles.fire({
            from: { x: 0, y: 40 },
            to: target,
            centaurSpear: true,
            big: false,
            onImpact,
        });
        await flush();
        const spear = world.children.find((child) => child instanceof Sprite) as Sprite;
        expect(spear.x).toBe(0);
        const duration = target.x / (cell * RANGED_FLIGHT_SPEED);
        projectiles.update(duration * 0.999_999);
        expect(spear.x + cell * CENTAUR_SPEAR_TIP_OFFSET_CELLS).toBeCloseTo(target.x, 3);
        expect(onImpact).not.toHaveBeenCalled();
        projectiles.update(duration * 0.001);
        await flight;
        expect(onImpact).toHaveBeenCalledTimes(1);
        expect(onImpact).toHaveBeenCalledWith({ point: target, direction: { x: 192, y: 0 } });
    } finally {
        world.destroy({ children: true });
    }
});

test("Piercing Spear cels and lab control are available only for the matching passive", () => {
    expect(commonFlagFrameAt("piercing_spear", 0)).toBe(0);
    expect(commonFlagFrameAt("piercing_spear", 999)).toBe(15);
    expect(commonFlagFrameAt("piercing_spear", 1000)).toBeUndefined();
    expect(
        canPreviewCreatureLabState({ name: "Centaur", abilities: ["Piercing Spear"], spells: [] }, "piercing_spear"),
    ).toBe(true);
    expect(canPreviewCreatureLabState({ name: "Squire", abilities: [], spells: [] }, "piercing_spear")).toBe(false);
    expect(isLazyCombatEffectAssetKey("vfx_piercing_spear_pop_atlas")).toBe(true);
    expect(isProductionOmittedAssetKey("vfx_piercing_spear_pop_atlas")).toBe(false);
});
