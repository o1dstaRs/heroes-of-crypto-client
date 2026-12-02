import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";

import { Assets, Container, DOMAdapter, Graphics, Sprite, Texture, TextureSource } from "pixi.js";
import { GridConstants, GridSettings, type UnitsHolder } from "@heroesofcrypto/common";

import { images } from "../../generated/image_imports";
import { CombatVisuals } from "./CombatVisuals";
import { ICE_FRACTURE_SECONDS, ICE_SHATTER_SECONDS } from "./IceShatter";
import { isLazyCombatEffectAssetKey, isProductionOmittedAssetKey } from "../../pixi/imageAssetTiers";

// spawnDeathVfx / the death animations only touch attachToWorldRoot; the rest of the context is
// never reached by these paths.
const makeVisuals = (
    gs?: GridSettings,
    legacyEffectsEnabled = true,
): { visuals: CombatVisuals; attached: Container[] } => {
    const attached: Container[] = [];
    const visuals = new CombatVisuals({
        legacyEffectsEnabled,
        getGridSettings: () => gs as GridSettings,
        attachToWorldRoot: (obj: Container) => {
            attached.push(obj);
        },
        getUnitsHolder: () => undefined as unknown as UnitsHolder,
        getSelectedUnitProperties: () => undefined,
        updateSelectedUnitProperties: () => undefined,
        setUnitPropertiesUpdateNeeded: () => undefined,
    });
    return { visuals, attached };
};

const boardGrid = () =>
    new GridSettings(
        GridConstants.GRID_SIZE,
        GridConstants.MAX_Y,
        GridConstants.MIN_Y,
        GridConstants.MAX_X,
        GridConstants.MIN_X,
        GridConstants.MOVEMENT_DELTA,
        GridConstants.UNIT_SIZE_DELTA,
    );

// A real (headless) texture big enough to slice — the death effects bail on frames <= 1px.
const makeInfo = () => ({
    texture: new Texture({ source: new TextureSource({ width: 32, height: 32 }) }),
    x: 100,
    y: 200,
    scaleX: 2,
    scaleY: -2, // the y-up flip the unit sprites carry
});

type VisualsInternals = {
    floatingTexts: {
        container: Container;
    }[];
    shatterGroups: unknown[];
    iceBreaks: {
        container: Container;
        body: Sprite;
        shards: Graphics;
        fragments: { size: number }[];
    }[];
    cleaveDeaths: unknown[];
    dissolveDeaths: unknown[];
    abilitySteals: {
        payload: Container;
        stolenLabel: { text: string };
        arrived: boolean;
        drawWeb: boolean;
        keepAcrossHydrate: boolean;
    }[];
    craftForges: {
        container: Container;
        anvil: Container;
        hammer: Container;
        contactY: number;
        sparks: unknown[];
    }[];
    fireBurns: {
        container: Container;
        particles: {
            sprite: { alpha: number; visible: boolean; blendMode: string; x: number; y: number; scale: { x: number } };
            age: number;
            life: number;
            y: number;
            riseY: number;
        }[];
    }[];
    areaImpacts: { graphics: Container }[];
    resurrections: { active: boolean; containers: Container[] };
    mirrorRebounds: { container: Container }[];
    skewerSpears?: { active: boolean };
    slashes: { container: Container }[];
    bloodSprays: { container: Container }[];
    fireTexture?: Texture;
    poisonTexture?: Texture;
    lightTexture?: Texture;
};
const internals = (visuals: CombatVisuals): VisualsInternals => visuals as unknown as VisualsInternals;

let adapter: ReturnType<typeof DOMAdapter.get>;
beforeAll(() => {
    adapter = DOMAdapter.get();
    DOMAdapter.set({ ...adapter, createCanvas: () => ({ getContext: () => null }) as unknown as HTMLCanvasElement });
});
afterAll(() => DOMAdapter.set(adapter));

const originalRandom = Math.random;
afterEach(() => {
    Math.random = originalRandom;
});

describe("floating received damage", () => {
    let now = 1000;
    let clock: { mockRestore(): void };
    beforeEach(() => {
        now = 1000;
        clock = spyOn(performance, "now").mockImplementation(() => now);
    });
    afterEach(() => clock.mockRestore());
    test("uses the hover kill icon and holds a fixed position above the stack flag", () => {
        const { visuals, attached } = makeVisuals();
        const skullTexture = new Texture({ source: new TextureSource({ width: 256, height: 256 }) });
        const textureFrom = spyOn(Texture, "from").mockReturnValue(skullTexture);
        const flagTop = { x: 120, y: 200 };

        visuals.showFloatingDamage({ x: 900, y: 10 }, 140, { x: 1, y: -1 }, 15, undefined, undefined, flagTop);

        expect(textureFrom).toHaveBeenCalledWith(images.combat_kills_skull_icon_v1);
        textureFrom.mockRestore();
        expect(attached).toHaveLength(1);
        const floating = internals(visuals).floatingTexts[0].container;
        const skull = floating.children.find((child) => child instanceof Sprite) as Sprite | undefined;
        expect(skull).toBeDefined();
        expect(skull?.width).toBe(40);
        expect(skull?.height).toBe(40);
        expect(floating.x).toBe(flagTop.x);

        // 80px reserves the complete damage + deaths block and another 6px clears the banner. The label
        // starts at the flag anchor, never down at the old impact position passed as the first argument.
        expect(floating.y).toBe(flagTop.y + 80 + 6);

        const startY = floating.y;
        for (const age of [20, 65, 125, 325, 600]) {
            now = 1000 + age;
            visuals.update(0);
            expect(floating.x).toBe(flagTop.x);
            expect(floating.y).toBe(startY);
            expect(Math.abs(floating.scale.x)).toBe(1);
            expect(floating.scale.y).toBe(-1);
        }
    });

    test("keeps consecutive hits in separate fixed positions above the same flag", () => {
        const { visuals } = makeVisuals();
        const flagTop = { x: 120, y: 200 };
        for (const direction of [
            { x: -1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: -1 },
        ]) {
            visuals.showFloatingDamage({ x: 900, y: 10 }, 52, direction, 0, undefined, undefined, flagTop);
        }
        const labels = internals(visuals).floatingTexts.map(({ container }) => container);
        const previousY = labels.map((label) => label.y);
        expect(new Set(previousY).size).toBe(1);
        const previousX = labels.map((label) => label.x);
        expect(new Set(previousX).size).toBe(3);
        for (let frame = 0; frame < 7; frame++) {
            now += 50;
            visuals.update(0.05);
            labels.forEach((label, index) => {
                expect(label.x).toBe(previousX[index]);
                expect(label.y).toBe(previousY[index]);
                expect(label.y).toBeGreaterThan(flagTop.y);
            });
        }
    });

    test.each([40, 984])("repeated results at board x=%s use inward columns", (x) => {
        const { visuals } = makeVisuals();
        const context = (visuals as unknown as { context: { getGridSettings: () => GridSettings } }).context;
        context.getGridSettings = () => ({ getMinX: () => 0, getMaxX: () => 1024 }) as GridSettings;
        const flag = { x, y: 200, unitId: "edge" };
        for (let i = 0; i < 3; i++) visuals.showFloatingDamage(flag, 20, undefined, 0, undefined, undefined, flag);
        const labels = internals(visuals).floatingTexts.map(({ container }) => container);
        expect(new Set(labels.map((label) => label.x)).size).toBe(3);
        for (const label of labels) {
            expect(label.x).toBeGreaterThanOrEqual(0);
            expect(label.x).toBeLessThanOrEqual(1024);
            expect(label.y).toBe(labels[0].y);
        }
        visuals.clear();
    });

    test("destroys text and icon children when a floating result expires", () => {
        const { visuals } = makeVisuals();
        const skullTexture = new Texture({ source: new TextureSource({ width: 256, height: 256 }) });
        const textureFrom = spyOn(Texture, "from").mockReturnValue(skullTexture);
        visuals.showFloatingDamage({ x: 100, y: 200 }, 140, undefined, 2);
        textureFrom.mockRestore();

        const floating = internals(visuals).floatingTexts[0].container;
        const children = [...floating.children];
        now += 1000;
        visuals.update(1);

        expect(floating.destroyed).toBe(true);
        expect(children.length).toBeGreaterThan(1);
        expect(children.every((child) => child.destroyed)).toBe(true);
    });

    test("destroys floating text children during a full scene clear", () => {
        const { visuals } = makeVisuals();
        visuals.showResurrectedCount({ x: 100, y: 200 }, 3);

        const floating = internals(visuals).floatingTexts[0].container;
        const children = [...floating.children];
        visuals.clear();

        expect(floating.destroyed).toBe(true);
        expect(children).toHaveLength(2);
        expect(children.every((child) => child.destroyed)).toBe(true);
    });
});

describe("idle combat visual stepping", () => {
    test("skips every effect updater when no visual is alive", () => {
        const { visuals } = makeVisuals();
        const state = visuals as unknown as {
            shatterGroups: unknown[];
            stepShatters(dt: number): void;
        };
        let calls = 0;
        state.stepShatters = () => calls++;

        visuals.update(1 / 60);
        expect(calls).toBe(0);

        state.shatterGroups.push({});
        visuals.update(1 / 60);
        expect(calls).toBe(1);
    });
});

describe("spawnDeathVfx kill-specific death animations", () => {
    test("no recorded blow -> the classic mirror shatter, even when the roll favors the new animations", () => {
        Math.random = () => 0.25; // < 0.5 would pick a blow-specific animation IF a blow were recorded
        const { visuals } = makeVisuals();
        visuals.spawnDeathVfx(makeInfo(), "u1");
        expect(internals(visuals).shatterGroups.length).toBe(1);
        expect(internals(visuals).cleaveDeaths.length).toBe(0);
        expect(internals(visuals).dissolveDeaths.length).toBe(0);
    });

    test("melee blow + winning roll -> cleave death", () => {
        Math.random = () => 0.25;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "melee", { x: 1, y: 0 });
        visuals.spawnDeathVfx(makeInfo(), "u1");
        expect(internals(visuals).cleaveDeaths.length).toBe(1);
        expect(internals(visuals).shatterGroups.length).toBe(0);
        expect(internals(visuals).dissolveDeaths.length).toBe(0);
    });

    test("range blow + winning roll -> dissolve death (works without a direction too)", () => {
        Math.random = () => 0.25;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "range");
        visuals.spawnDeathVfx(makeInfo(), "u1");
        expect(internals(visuals).dissolveDeaths.length).toBe(1);
        expect(internals(visuals).shatterGroups.length).toBe(0);
        expect(internals(visuals).cleaveDeaths.length).toBe(0);
    });

    test("losing roll -> the recorded blow still gives the classic mirror shatter (the 50/50)", () => {
        Math.random = () => 0.75;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "melee", { x: 0, y: 1 });
        visuals.spawnDeathVfx(makeInfo(), "u1");
        expect(internals(visuals).shatterGroups.length).toBe(1);
        expect(internals(visuals).cleaveDeaths.length).toBe(0);
    });

    test("live frozen deaths crack from the matching body, then release big and small shards", () => {
        const { visuals } = makeVisuals(undefined, false);
        let now = 1000;
        const clock = spyOn(performance, "now").mockImplementation(() => now);
        const releaseTexture = mock();
        const pose = { ...makeInfo(), frozen: true, rotation: 0.13, releaseTexture };
        visuals.noteDeathBlow("frozen-unit", "melee", { x: 1, y: 0 });
        try {
            visuals.spawnDeathVfx(pose, "frozen-unit");
            expect(internals(visuals).iceBreaks.length).toBe(1);
            expect(internals(visuals).shatterGroups.length).toBe(0);
            expect(internals(visuals).cleaveDeaths.length).toBe(0);
            expect(internals(visuals).dissolveDeaths.length).toBe(0);

            const iceBreak = internals(visuals).iceBreaks[0];
            expect(iceBreak.body.texture).toBe(pose.texture);
            expect(iceBreak.body.rotation).toBe(pose.rotation);
            expect(iceBreak.body.filters).toHaveLength(1);
            expect(releaseTexture).not.toHaveBeenCalled();
            expect(iceBreak.body.visible).toBe(true);
            expect(iceBreak.container.position).toMatchObject({ x: pose.x, y: pose.y });
            expect(iceBreak.fragments.filter((fragment) => fragment.size >= 0.069)).toHaveLength(15);
            expect(iceBreak.fragments.filter((fragment) => fragment.size < 0.069)).toHaveLength(33);
            visuals.clear({ keepDetachedOverlays: true });
            expect(iceBreak.container.destroyed).toBe(false);

            now += ICE_FRACTURE_SECONDS * 1000 + 60;
            visuals.update(1 / 240);
            expect(iceBreak.body.visible).toBe(false);
            expect(iceBreak.shards.getLocalBounds().width).toBeGreaterThan(0);
            now += ICE_SHATTER_SECONDS * 1000;
            visuals.update(1 / 240);
            expect(iceBreak.container.destroyed).toBe(true);
            expect(releaseTexture).toHaveBeenCalledTimes(1);
        } finally {
            visuals.clear();
            clock.mockRestore();
        }
    });

    test("a blow is consumed by the death it colors — a second death of the same id gets the default burst", () => {
        Math.random = () => 0.25;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "range", { x: -1, y: 0 });
        visuals.spawnDeathVfx(makeInfo(), "u1");
        visuals.spawnDeathVfx(makeInfo(), "u1");
        expect(internals(visuals).dissolveDeaths.length).toBe(1);
        expect(internals(visuals).shatterGroups.length).toBe(1);
    });

    test("dissolve is angle-aware: shards are carried along the shot and erode entry-side first", () => {
        Math.random = () => 0.25;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "range", { x: 0, y: 1 }); // shot flying straight up
        visuals.spawnDeathVfx(makeInfo(), "u1");
        type Shard = { y: number; vy: number; delay: number };
        const dissolve = (internals(visuals).dissolveDeaths as { shards: Shard[] }[])[0];
        // Every shard is thrown along the shot direction (+y), not sideways or down.
        for (const shard of dissolve.shards) {
            expect(shard.vy).toBeGreaterThan(0);
        }
        // The erosion wave enters on the side facing the shooter (lowest y) and exits at the top.
        const byDelay = [...dissolve.shards].sort((a, b) => a.delay - b.delay);
        expect(byDelay[0].y).toBeLessThan(byDelay[byDelay.length - 1].y);
    });

    test("cleave is angle-aware: the cut runs perpendicular to the blow and the halves separate along it", () => {
        Math.random = () => 0.25;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "melee", { x: 1, y: 0 }); // struck from the left
        visuals.spawnDeathVfx(makeInfo(), "u1");
        type Cleave = { cutU: { x: number; y: number }; halves: { vx: number; vy: number }[] };
        const cleave = (internals(visuals).cleaveDeaths as Cleave[])[0];
        // Cut tangent is near-perpendicular to the strike line (only the small blade lean remains).
        expect(Math.abs(cleave.cutU.x * 1 + cleave.cutU.y * 0)).toBeLessThan(0.25);
        // Both halves get shoved away from the attacker overall, and asymmetrically: the far half
        // flies off along the blow while the near half mostly crumples in place.
        const alongBlow = cleave.halves.map((h) => h.vx * 1 + h.vy * 0);
        expect(Math.max(...alongBlow)).toBeGreaterThan(100);
        expect(Math.min(...alongBlow)).toBeLessThan(50);
        expect(alongBlow[0] + alongBlow[1]).toBeGreaterThan(0);
    });

    test("a late directionless re-note cannot downgrade the recorded blow angle", () => {
        Math.random = () => 0.25;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "melee", { x: 1, y: 0 }); // impact-time attribution, angle known
        // The live path attributes the same kill again in the turn-event sweep AFTER teardown, when no
        // positions remain — so the re-note arrives directionless. It must keep the impact-time angle:
        // this exact clobber is why real melee cleaves used to render on the random near-vertical
        // fallback instead of following the strike line.
        visuals.noteDeathBlow("u1", "melee");
        visuals.spawnDeathVfx(makeInfo(), "u1");
        type Cleave = { cutU: { x: number; y: number } };
        const cleave = (internals(visuals).cleaveDeaths as Cleave[])[0];
        expect(cleave).toBeDefined();
        // Still near-perpendicular to the (1,0) blow — the no-direction fallback would lean well past this.
        expect(Math.abs(cleave.cutU.x)).toBeLessThan(0.25);
    });

    test("all death animations run to completion and tear their containers down", () => {
        Math.random = () => 0.25;
        const { visuals, attached } = makeVisuals();
        visuals.noteDeathBlow("melee-kill", "melee", { x: 1, y: 0.5 });
        visuals.noteDeathBlow("range-kill", "range", { x: 0, y: -1 });
        visuals.spawnDeathVfx(makeInfo(), "melee-kill");
        visuals.spawnDeathVfx(makeInfo(), "range-kill");
        visuals.spawnDeathVfx(makeInfo(), "spell-kill"); // no blow -> mirror
        expect(attached.length).toBe(3);
        for (let i = 0; i < 80; i++) {
            visuals.update(0.05); // 4 simulated seconds, far past every effect's life
        }
        expect(internals(visuals).shatterGroups.length).toBe(0);
        expect(internals(visuals).iceBreaks.length).toBe(0);
        expect(internals(visuals).cleaveDeaths.length).toBe(0);
        expect(internals(visuals).dissolveDeaths.length).toBe(0);
        for (const container of attached) {
            expect(container.destroyed).toBe(true);
        }
    });

    test("clear() drops in-flight death animations and pending blows", () => {
        Math.random = () => 0.25;
        const { visuals } = makeVisuals();
        visuals.noteDeathBlow("u1", "melee");
        visuals.noteDeathBlow("u2", "range");
        visuals.spawnDeathVfx(makeInfo(), "u1");
        visuals.spawnDeathVfx(makeInfo(), "u2");
        visuals.spawnDeathVfx({ ...makeInfo(), frozen: true }, "frozen-unit");
        visuals.clear();
        expect(internals(visuals).cleaveDeaths.length).toBe(0);
        expect(internals(visuals).dissolveDeaths.length).toBe(0);
        expect(internals(visuals).iceBreaks.length).toBe(0);
        // u2's blow was consumed and the registry cleared: a re-death of either id is the default shatter.
        visuals.spawnDeathVfx(makeInfo(), "u2");
        expect(internals(visuals).shatterGroups.length).toBe(1);
        expect(internals(visuals).dissolveDeaths.length).toBe(0);
    });

    test("a full clear tears down every detached combat overlay and its owned textures", () => {
        const { visuals } = makeVisuals(boardGrid());
        visuals.spawnMagicMirrorRebound({ x: 0, y: 0 }, { x: 100, y: 0 }, 80);
        visuals.spawnSlash({ x: 50, y: 50 }, 80);
        visuals.spawnBloodSpray({ x: 50, y: 50 }, 80, { x: 1, y: 0 });
        visuals.spawnResurrectionBurst({ x: 50, y: 50 });
        visuals.spawnAreaImpact({ x: 50, y: 50 }, 80);

        const ownedTextures = [
            new Texture({ source: new TextureSource({ width: 64, height: 64 }) }),
            new Texture({ source: new TextureSource({ width: 64, height: 64 }) }),
            new Texture({ source: new TextureSource({ width: 64, height: 64 }) }),
        ];
        const state = internals(visuals);
        [state.fireTexture, state.poisonTexture, state.lightTexture] = ownedTextures;
        const overlays = [
            ...state.areaImpacts.map((effect) => effect.graphics),
            ...state.resurrections.containers,
            ...state.mirrorRebounds.map((effect) => effect.container),
            ...state.slashes.map((effect) => effect.container),
            ...state.bloodSprays.map((effect) => effect.container),
        ];

        visuals.clear();

        expect(state.areaImpacts).toHaveLength(0);
        expect(state.resurrections.active).toBe(false);
        expect(state.mirrorRebounds).toHaveLength(0);
        expect(state.skewerSpears?.active ?? false).toBe(false);
        expect(state.slashes).toHaveLength(0);
        expect(state.bloodSprays).toHaveLength(0);
        expect(overlays.every((overlay) => overlay.destroyed)).toBe(true);
        expect(ownedTextures.every((texture) => texture.destroyed)).toBe(true);
        expect(state.fireTexture).toBeUndefined();
        expect(state.poisonTexture).toBeUndefined();
        expect(state.lightTexture).toBeUndefined();
    });

    test("a ranked hydrate keeps detached overlays and reusable textures alive", () => {
        const { visuals } = makeVisuals(boardGrid());
        visuals.spawnMagicMirrorRebound({ x: 0, y: 0 }, { x: 100, y: 0 }, 80);
        visuals.spawnResurrectionBurst({ x: 50, y: 50 });
        const fireTexture = new Texture({ source: new TextureSource({ width: 64, height: 64 }) });
        const state = internals(visuals);
        state.fireTexture = fireTexture;

        visuals.clear({ keepDetachedOverlays: true });

        expect(state.mirrorRebounds).toHaveLength(1);
        expect(state.resurrections.containers).toHaveLength(1);
        expect(state.fireTexture).toBe(fireTexture);
        expect(fireTexture.destroyed).toBe(false);
        visuals.clear();
    });
});

describe("Predatory Assimilation ability-steal VFX", () => {
    test("carries the ability from victim to Queen, fires arrival once, and tears itself down", () => {
        const { visuals, attached } = makeVisuals();
        let arrivals = 0;
        visuals.spawnAbilitySteal({ x: 20, y: 30 }, { x: 220, y: 130 }, 80, "Dodge", undefined, () => {
            arrivals++;
        });

        expect(attached.length).toBe(1);
        expect(internals(visuals).abilitySteals.length).toBe(1);
        visuals.update(0.23);
        const inFlight = internals(visuals).abilitySteals[0];
        expect(inFlight.payload.x).toBeGreaterThan(20);
        expect(inFlight.payload.x).toBeLessThan(220);
        expect(arrivals).toBe(0);

        visuals.update(0.24);
        expect(arrivals).toBe(1);
        expect(internals(visuals).abilitySteals[0].arrived).toBe(true);
        visuals.update(0.2);
        expect(arrivals).toBe(1);
        visuals.update(0.2);
        expect(internals(visuals).abilitySteals.length).toBe(0);
        expect(attached[0].destroyed).toBe(true);
    });

    test("clear removes an in-flight transfer without applying its arrival flash", () => {
        const { visuals, attached } = makeVisuals();
        let arrived = false;
        visuals.spawnAbilitySteal({ x: 0, y: 0 }, { x: 100, y: 0 }, 80, "Dodge", undefined, () => {
            arrived = true;
        });
        visuals.update(0.1);
        visuals.clear();

        expect(arrived).toBe(false);
        expect(internals(visuals).abilitySteals.length).toBe(0);
        expect(attached[0].destroyed).toBe(true);
    });

    test("Wild Regeneration flies to its recipient as a gift rather than a stolen web", () => {
        const { visuals } = makeVisuals();
        let arrivals = 0;
        visuals.spawnAbilityGift(
            { x: 20, y: 30 },
            { x: 220, y: 130 },
            80,
            "Wild Regeneration",
            "gifted",
            undefined,
            () => arrivals++,
        );

        const transfer = internals(visuals).abilitySteals[0];
        expect(transfer.stolenLabel.text).toBe("GIFTED");
        expect(transfer.drawWeb).toBe(false);
        visuals.update(0.47);
        expect(arrivals).toBe(1);
        visuals.update(0.4);
        expect(internals(visuals).abilitySteals).toHaveLength(0);
    });

    test("Holy Cross labels the same recipient-side transfer as copied", () => {
        const { visuals } = makeVisuals();
        visuals.spawnAbilityGift({ x: 20, y: 30 }, { x: 220, y: 130 }, 80, "Wild Regeneration", "copied");

        expect(internals(visuals).abilitySteals[0].stolenLabel.text).toBe("COPIED");
    });

    test("a gift finishes across a ranked board hydrate while a theft arc is discarded", () => {
        const { visuals } = makeVisuals();
        let arrivals = 0;
        visuals.spawnAbilityGift(
            { x: 20, y: 30 },
            { x: 220, y: 130 },
            80,
            "Wild Regeneration",
            "gifted",
            undefined,
            () => arrivals++,
        );
        visuals.spawnAbilitySteal({ x: 0, y: 0 }, { x: 100, y: 0 }, 80, "Dodge");

        visuals.update(0.15); // ranked's normal replay hold before the authoritative hydrate
        visuals.clear({ keepDetachedOverlays: true });

        expect(internals(visuals).abilitySteals).toHaveLength(1);
        expect(internals(visuals).abilitySteals[0].keepAcrossHydrate).toBe(true);
        visuals.update(0.32);
        expect(arrivals).toBe(1);
        visuals.update(0.4);
        expect(internals(visuals).abilitySteals).toHaveLength(0);
    });
});

describe("fire damage burst VFX", () => {
    const spawnBurn = (scale = 1) => {
        const { visuals, attached } = makeVisuals();
        const fireTexture = new Texture({ source: new TextureSource({ width: 64, height: 64 }) });
        const textureFrom = spyOn(Texture, "from").mockReturnValue(fireTexture);
        visuals.spawnFireBurn({ x: 100, y: 200 }, 80, scale);
        textureFrom.mockRestore();
        return { visuals, attached, burn: internals(visuals).fireBurns[0] };
    };

    test("erupts embers over the burned unit and curls smoke up behind them", () => {
        const { visuals, attached, burn } = spawnBurn();

        expect(attached).toEqual([burn.container]);
        // Core flash + embers + smoke, all parented to the one burst container.
        expect(burn.particles.length).toBeGreaterThan(15);
        const additive = burn.particles.filter((p) => p.sprite.blendMode === "add");
        expect(additive.length).toBeGreaterThan(10); // flames glow
        expect(burn.particles.length - additive.length).toBeGreaterThan(0); // smoke does not

        // Nothing is drawn before its own ignition delay elapses.
        expect(burn.particles.every((p) => !p.sprite.visible)).toBe(true);
        visuals.update(0.02);
        expect(burn.particles.some((p) => p.sprite.visible)).toBe(true);
        expect(burn.particles.some((p) => !p.sprite.visible)).toBe(true); // the smoke is still waiting

        // Everything rises: y climbs while the burst plays out.
        const lit = burn.particles.find((p) => p.sprite.visible)!;
        const yAfterIgnition = lit.sprite.y;
        visuals.update(0.15);
        expect(lit.sprite.y).toBeGreaterThan(yAfterIgnition);
    });

    test("smoke outlives the flames, then the whole burst tears itself down", () => {
        const { visuals, burn } = spawnBurn();
        const flames = burn.particles.filter((p) => p.sprite.blendMode === "add");
        const smoke = burn.particles.filter((p) => p.sprite.blendMode !== "add");
        expect(Math.max(...smoke.map((p) => p.life))).toBeGreaterThan(Math.max(...flames.map((p) => p.life)));

        // 0.7s: past the longest ember (0.09 ignition delay + 0.575 life), short of the earliest smoke
        // puff burning out (0.1 + 0.736).
        visuals.update(0.7);
        expect(flames.every((p) => !p.sprite.visible)).toBe(true);
        expect(smoke.every((p) => p.sprite.visible)).toBe(true);
        expect(internals(visuals).fireBurns.length).toBe(1);

        visuals.update(0.8);
        expect(internals(visuals).fireBurns.length).toBe(0);
        expect(burn.container.destroyed).toBe(true);
    });

    test("scale shrinks the whole burst (a shield reflect is smaller than a dragon breath)", () => {
        const big = spawnBurn(1);
        const small = spawnBurn(0.5);
        const spread = (burn: (typeof big)["burn"]): number => Math.max(...burn.particles.map((p) => p.riseY));

        expect(spread(small.burn)).toBeLessThan(spread(big.burn));
    });

    test("survives a ranked board rebuild but not a full clear", () => {
        const { visuals } = spawnBurn();
        visuals.update(0.1);

        visuals.clear({ keepDetachedOverlays: true });
        expect(internals(visuals).fireBurns.length).toBe(1);

        visuals.clear();
        expect(internals(visuals).fireBurns.length).toBe(0);
    });
});

describe("Blacksmith Craft forge VFX", () => {
    const flushAssets = async () => {
        for (let index = 0; index < 12; index++) await Promise.resolve();
    };

    test("a cold forge survives animation ticks and ranked hydration until both textures arrive", async () => {
        const { visuals, attached } = makeVisuals();
        const texture = new Texture({ source: new TextureSource({ width: 128, height: 128 }) });
        let resolveLoad!: (texture: Texture) => void;
        const pending = new Promise<Texture>((resolve) => {
            resolveLoad = resolve;
        });
        const load = spyOn(Assets, "load").mockImplementation(() => pending);
        const unload = spyOn(Assets, "unload").mockResolvedValue();
        try {
            // A prior floating result makes the frame advance procedural overlays while the forge
            // list is still empty. This used to release/cancel the first texture download.
            visuals.showCraftFail({ x: 20, y: 30 });
            visuals.spawnCraftForge({ x: 100, y: 200 }, 80);
            visuals.update(1 / 240);
            visuals.clear({ keepDetachedOverlays: true });
            visuals.update(1 / 240);
            expect(unload).not.toHaveBeenCalled();
            expect(internals(visuals).craftForges).toHaveLength(0);
            resolveLoad(texture);
            await flushAssets();
            expect(internals(visuals).craftForges).toHaveLength(1);
            expect(attached).toContain(internals(visuals).craftForges[0].container);
            visuals.update(0.126);
            expect(internals(visuals).craftForges[0].container.alpha).toBeGreaterThan(0);
        } finally {
            visuals.clear();
            await flushAssets();
            load.mockRestore();
            unload.mockRestore();
            texture.destroy(true);
        }
    });

    test("arming Craft retains warm textures until the accepted cast and releases them after its forge", async () => {
        const { visuals } = makeVisuals();
        const texture = new Texture({ source: new TextureSource({ width: 128, height: 128 }) });
        const load = spyOn(Assets, "load").mockResolvedValue(texture as never);
        const unload = spyOn(Assets, "unload").mockResolvedValue();
        try {
            visuals.prepareCraftForge();
            await flushAssets();
            visuals.showCraftFail({ x: 20, y: 30 });
            visuals.update(0.1);
            expect(internals(visuals).craftForges).toHaveLength(0);
            expect(unload).not.toHaveBeenCalled();
            visuals.spawnCraftForge({ x: 100, y: 200 }, 80);
            await flushAssets();
            expect(internals(visuals).craftForges).toHaveLength(1);
            visuals.update(1);
            await flushAssets();
            expect(internals(visuals).craftForges).toHaveLength(0);
            expect(unload).toHaveBeenCalledTimes(2);
        } finally {
            visuals.clear();
            await flushAssets();
            load.mockRestore();
            unload.mockRestore();
            texture.destroy(true);
        }
    });

    test("a unit forge sits above the flag and follows it without changing height during the hammer swing", async () => {
        const { visuals } = makeVisuals();
        const texture = new Texture({ source: new TextureSource({ width: 128, height: 128 }) });
        const load = spyOn(Assets, "load").mockResolvedValue(texture as never);
        const unload = spyOn(Assets, "unload").mockResolvedValue();
        const anchor = { x: 100, y: 200, unitId: "smith" };
        try {
            visuals.spawnCraftForge(anchor, 80, () => anchor);
            await flushAssets();
            const forge = internals(visuals).craftForges[0];
            expect(forge.container.getBounds().minY).toBeGreaterThanOrEqual(anchor.y + 5.9);
            const firstX = forge.container.x;
            const firstY = forge.container.y;
            visuals.update(0.126);
            visuals.update(0);
            expect(forge.container.y).toBeCloseTo(firstY);
            expect(forge.container.x).toBeCloseTo(firstX);
            const before = { x: forge.container.x, y: forge.container.y };
            anchor.x += 80;
            anchor.y += 100;
            visuals.clear({ keepDetachedOverlays: true });
            visuals.update(0);
            expect(forge.container.x).toBeCloseTo(before.x + 80);
            expect(forge.container.y).toBeCloseTo(before.y + 100);
            expect(forge.container.destroyed).toBe(false);
        } finally {
            visuals.clear();
            await flushAssets();
            load.mockRestore();
            unload.mockRestore();
            texture.destroy(true);
        }
    });

    test("loads the exact forge art on first cast and preserves its authored proportions", async () => {
        for (const key of ["craft_anvil", "craft_hammer"]) {
            expect(isProductionOmittedAssetKey(key)).toBe(false);
            expect(isLazyCombatEffectAssetKey(key)).toBe(true);
        }
        const { visuals, attached } = makeVisuals();
        const forgeTexture = new Texture({ source: new TextureSource({ width: 128, height: 128 }) });
        const assetLoad = spyOn(Assets, "load").mockImplementation(() => Promise.resolve(forgeTexture));
        const assetUnload = spyOn(Assets, "unload").mockImplementation(() => Promise.resolve());
        const durationMs = visuals.spawnCraftForge({ x: 100, y: 200 }, 80);
        await new Promise((resolve) => setTimeout(resolve, 0));
        const forge = internals(visuals).craftForges[0];

        expect(durationMs).toBe(900);
        expect(assetLoad).toHaveBeenCalledTimes(2);
        expect(assetLoad).toHaveBeenCalledWith(images.craft_anvil);
        expect(assetLoad).toHaveBeenCalledWith(images.craft_hammer);
        expect(attached).toEqual([forge.container]);
        expect(forge.container.position.x).toBe(100);
        expect(forge.container.position.y).toBe(200);
        expect(forge.container.scale.y).toBe(-1); // cancels worldRoot's y flip for upright source art
        expect(forge.anvil.y).toBeGreaterThan(forge.contactY);

        const pivot = { x: forge.hammer.x, y: forge.hammer.y };
        const impactRotation = forge.hammer.rotation;
        visuals.update(0.126); // halfway through the shortened 0.252s cycle: hammer is raised
        const raisedRotation = forge.hammer.rotation;
        expect(raisedRotation - impactRotation).toBeGreaterThan(1);
        expect(forge.hammer.position).toMatchObject(pivot);

        visuals.update(0.06); // crosses the first impact at phase 0.72
        expect(forge.hammer.rotation).toBeLessThan(raisedRotation - 1);
        expect(forge.hammer.position).toMatchObject(pivot);
        expect(forge.sparks.length).toBeGreaterThan(0);
        visuals.clear();
        await Promise.resolve();
        expect(assetUnload).toHaveBeenCalledTimes(2);
        assetLoad.mockRestore();
        assetUnload.mockRestore();
    });

    test("survives a board rebuild, then releases its large textures when the forge ends", async () => {
        const { visuals } = makeVisuals();
        const forgeTexture = new Texture({ source: new TextureSource({ width: 128, height: 128 }) });
        const assetLoad = spyOn(Assets, "load").mockImplementation(() => Promise.resolve(forgeTexture));
        const assetUnload = spyOn(Assets, "unload").mockImplementation(() => Promise.resolve());
        visuals.spawnCraftForge({ x: 100, y: 200 }, 80);
        await new Promise((resolve) => setTimeout(resolve, 0));
        const forge = internals(visuals).craftForges[0];
        visuals.update(0.15);

        // Ranked hydrates the whole board on the snapshot that lands ~150ms into the 1.5s cast; the forge
        // is a detached world overlay, so it must keep playing rather than be wiped with the units.
        visuals.clear({ keepDetachedOverlays: true });
        expect(internals(visuals).craftForges.length).toBe(1);
        expect(forge.container.destroyed).toBe(false);

        visuals.update(1.5);
        await Promise.resolve();
        expect(internals(visuals).craftForges.length).toBe(0);
        expect(forge.container.destroyed).toBe(true);
        expect(assetUnload).toHaveBeenCalledTimes(2);
        assetLoad.mockRestore();
        assetUnload.mockRestore();
    });

    test("a full clear drops an in-flight forge and releases its textures", async () => {
        const { visuals } = makeVisuals();
        const forgeTexture = new Texture({ source: new TextureSource({ width: 128, height: 128 }) });
        const assetLoad = spyOn(Assets, "load").mockImplementation(() => Promise.resolve(forgeTexture));
        const assetUnload = spyOn(Assets, "unload").mockImplementation(() => Promise.resolve());
        visuals.spawnCraftForge({ x: 100, y: 200 }, 80);
        await new Promise((resolve) => setTimeout(resolve, 0));
        const forge = internals(visuals).craftForges[0];

        visuals.clear();
        await Promise.resolve();
        expect(internals(visuals).craftForges.length).toBe(0);
        expect(forge.container.destroyed).toBe(true);
        expect(assetUnload).toHaveBeenCalledTimes(2);
        assetLoad.mockRestore();
        assetUnload.mockRestore();
    });

    test.each([false, true])("a full clear cancels pending forge textures, armed-only=%s", async (armedOnly) => {
        const { visuals, attached } = makeVisuals();
        const forgeTexture = new Texture({ source: new TextureSource({ width: 128, height: 128 }) });
        let resolveLoad: ((texture: Texture) => void) | undefined;
        const pending = new Promise<Texture>((resolve) => {
            resolveLoad = resolve;
        });
        const assetLoad = spyOn(Assets, "load").mockImplementation(() => pending);
        const assetUnload = spyOn(Assets, "unload").mockImplementation(() => Promise.resolve());

        if (armedOnly) visuals.prepareCraftForge();
        else visuals.spawnCraftForge({ x: 100, y: 200 }, 80);
        visuals.clear();
        resolveLoad?.(forgeTexture);
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(attached).toHaveLength(0);
        expect(internals(visuals).craftForges).toHaveLength(0);
        expect(assetUnload).toHaveBeenCalledTimes(2);
        assetLoad.mockRestore();
        assetUnload.mockRestore();
    });
});
