import { beforeAll, expect, spyOn, test } from "bun:test";
import {
    AbilityFactory,
    EffectFactory,
    GridConstants,
    GridSettings,
    HoCConfig,
    TeamVals,
    Unit,
    UnitVals,
} from "@heroesofcrypto/common";
import { BufferImageSource, Container, Text, Texture } from "pixi.js";
import { LOADING_TOKEN_DELAY_MS, RenderableUnit, type TexResolver } from "./RenderableUnit";
import { createBoardFirstLoads, MAX_CONCURRENT_EXTRA_TEXTURE_LOADS } from "../pixi/boardFirstTextureLoads";
import { Sandbox } from "./Sandbox";
import { images } from "../generated/image_imports";
import { usesApprovedBaseAnimations } from "../pixi/creatureAnimationSettings";
import { isProductionOmittedAssetKey } from "../pixi/imageAssetTiers";
import { isProductionOmittedDisabledUnitAnimationAssetKey } from "../pixi/productionImageAssetPolicy";
import assets from "../animations/levelOneAssets.json";

const roster = [
    ["Life", "Peasant"],
    ["Life", "Squire"],
    ["Life", "Arbalester"],
    ["Life", "Blacksmith"],
    ["Nature", "Wolf"],
    ["Nature", "Fairy"],
    ["Nature", "Leprechaun"],
    ["Nature", "Dryad"],
    ["Chaos", "Orc"],
    ["Chaos", "Scavenger"],
    ["Chaos", "Troglodyte"],
    ["Chaos", "Wandering Mage"],
    ["Might", "Centaur"],
    ["Might", "Berserker"],
    ["Might", "Wolf Rider"],
    ["Might", "Mermaid"],
];
const grid = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
const texture = new Texture({
    source: new BufferImageSource({ resource: new Uint8Array(4), width: 8192, height: 8192 }),
});
const resolve = (key: string) => (Object.hasOwn(images, key) ? texture : undefined);
test("approved renderer replaces the stun hand with orbit stars and clears them with status/visibility", () => {
    const effects = new EffectFactory();
    const requests: string[] = [];
    const unit = RenderableUnit.fromBase(
        Unit.createUnit(
            HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Squire", "squire_512", 10),
            grid,
            TeamVals.LEFT,
            UnitVals.CREATURE,
            new AbilityFactory(effects),
            effects,
            false,
        ),
        (key) => {
            requests.push(key);
            return resolve(key);
        },
    );
    const root = new Container();
    const view = unit as unknown as { stunStars?: { root: Container }; stunContainer?: Container };
    try {
        unit.setPosition(0, 1024);
        unit.setSkipping(true);
        unit.ensureVisual(root, grid);
        expect(view.stunStars?.root.visible).toBe(true);
        expect(view.stunContainer).toBeUndefined();
        expect(requests).not.toContain("stun_hand_forged");
        unit.setVisualGhost(true);
        expect(view.stunStars?.root.visible).toBe(false);
        unit.setVisualGhost(false);
        unit.ensureVisual(root, grid);
        expect(view.stunStars?.root.visible).toBe(true);
        unit.setSkipping(false);
        expect(view.stunStars?.root.visible).toBe(false);
    } finally {
        unit.destroyVisuals();
        root.destroy({ children: true });
    }
});
beforeAll(() => {
    if (typeof document === "undefined")
        (globalThis as { document?: unknown }).document = {
            cookie: "",
            createElement: () => ({ getContext: () => null, setAttribute: () => {} }),
            querySelector: () => null,
            querySelectorAll: () => [],
        };
});

test.each(roster)("%s/%s retains the package after authoritative unit reconstruction", (faction, name) => {
    const effects = new EffectFactory(),
        abilityFactory = new AbilityFactory(effects);
    const properties = HoCConfig.getCreatureConfig(
        TeamVals.LEFT,
        faction,
        name,
        name.toLowerCase().replaceAll(" ", "_") + "_512",
        10,
    );
    const placement = RenderableUnit.fromBase(
        Unit.createUnit(properties, grid, TeamVals.LEFT, UnitVals.CREATURE, abilityFactory, effects, false),
        resolve,
    );
    expect(placement instanceof RenderableUnit).toBe(true);
    placement.destroyVisuals();
    const hydrate = Sandbox.prototype as unknown as {
        createRenderableUnitFromSceneState(this: unknown, state: unknown): RenderableUnit;
    };
    const unit = hydrate.createRenderableUnitFromSceneState.call(
        {
            sc_sceneSettings: { getGridSettings: () => grid },
            abilityFactory,
            texAny: resolve,
            ensureDigitTextures: () => {},
        },
        { properties, team: TeamVals.LEFT },
    );
    const root = new Container();
    unit.setPosition(0, 1024);
    unit.ensureVisual(root, grid);
    expect(usesApprovedBaseAnimations(name)).toBe(true);
    unit.setCreatureAnimationLabPreviewEnabled(false);
    const internals = unit as unknown as {
        walkAnim?: { frameIndex: number; frames: Texture[] };
        creatureAnimationLabPreviewEnabled: boolean;
    };
    expect(internals.creatureAnimationLabPreviewEnabled).toBe(true);
    expect(unit.hasAnimationState("idle"), name + "/idle").toBe(true);
    expect(
        (unit as unknown as { selectionAnimFrames?: Texture[] }).selectionAnimFrames?.length,
        name + "/idle frames",
    ).toBeGreaterThan(0);
    unit.startBoardWalkAnimation(1, 3);
    expect(internals.walkAnim?.frames.length).toBeGreaterThan(1);
    const frames = new Set<number>();
    for (let distance = 0; distance < 3; distance += 0.1) {
        unit.setBoardWalkDistanceCells(distance);
        unit.stepSpawnAnimation(1 / 60);
        frames.add(internals.walkAnim!.frameIndex);
    }
    expect(frames.size).toBeGreaterThan(1);
    unit.stopBoardWalkAnimation();
    const melee = [
        "Blacksmith",
        "Arbalester",
        "Fairy",
        "Dryad",
        "Leprechaun",
        "Orc",
        "Centaur",
        "Berserker",
        "Mermaid",
        "Wandering Mage",
    ].includes(name)
        ? "melee_attack"
        : "attack";
    const states = ["hit", "death", melee, melee + "_up", melee + "_down"];
    if (["Orc", "Arbalester", "Dryad", "Centaur"].includes(name)) states.push("attack", "attack_up", "attack_down");
    if (["Blacksmith", "Wandering Mage"].includes(name)) states.push("cast");
    for (const state of states) expect(unit.hasAnimationState(state), name + "/" + state).toBe(true);
    unit.destroyVisuals();
    root.destroy({ children: true });
});

test("paged Arbalester idle survives production pruning without eager decoding", () => {
    const pages = assets.filter((a) => /^arbalester_idle_page_\d{2}_atlas$/.test(a.key));
    expect(pages.length).toBeGreaterThan(1);
    for (const { key } of pages) {
        expect(isProductionOmittedAssetKey(key)).toBe(false);
        expect(isProductionOmittedDisabledUnitAnimationAssetKey(key)).toBe(false);
        expect(Object.hasOwn(images, key)).toBe(true);
    }
});

test.each([TeamVals.LEFT, TeamVals.RIGHT])(
    "Peasant retains its approved idle after production pruning on team %s",
    (team) => {
        const mutableImages = images as Record<string, string | undefined>;
        const legacyKey = "peasant_idle_atlas_quarter";
        const legacyPresent = Object.hasOwn(mutableImages, legacyKey);
        const legacySource = mutableImages[legacyKey];
        const root = new Container();
        let unit: RenderableUnit | undefined;
        delete mutableImages[legacyKey];
        try {
            expect(Object.hasOwn(images, "peasant_idle_red_atlas_quarter")).toBe(true);
            const effects = new EffectFactory();
            const abilityFactory = new AbilityFactory(effects);
            const properties = HoCConfig.getCreatureConfig(team, "Life", "Peasant", "peasant_512", 10);
            const hydrate = Sandbox.prototype as unknown as {
                createRenderableUnitFromSceneState(this: unknown, state: unknown): RenderableUnit;
            };
            unit = hydrate.createRenderableUnitFromSceneState.call(
                {
                    sc_sceneSettings: { getGridSettings: () => grid },
                    abilityFactory,
                    texAny: resolve,
                    ensureDigitTextures: () => {},
                },
                { properties, team },
            );
            expect(unit.hasAnimationState("idle")).toBe(true);
            expect(unit.getAnimationTextureKey("idle")).toBe("peasant_idle_red_atlas_quarter");
            unit.setPosition(0, 1024);
            unit.ensureVisual(root, grid);
            expect((unit as unknown as { selectionAnimFrames?: Texture[] }).selectionAnimFrames).toHaveLength(12);
        } finally {
            if (legacyPresent) mutableImages[legacyKey] = legacySource;
            unit?.destroyVisuals();
            root.destroy({ children: true });
        }
    },
);

test("a slow base portrait does not enqueue combat sheets before the creature can appear", () => {
    const effects = new EffectFactory();
    const properties = HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Peasant", "peasant_512", 10);
    const requests: string[] = [];
    let baseAvailable = false;
    const unit = RenderableUnit.fromBase(
        Unit.createUnit(
            properties,
            grid,
            TeamVals.LEFT,
            UnitVals.CREATURE,
            new AbilityFactory(effects),
            effects,
            false,
        ),
        (key) => {
            requests.push(key);
            return baseAvailable && !key.includes("atlas") ? texture : undefined;
        },
    );
    requests.length = 0;
    const root = new Container();
    unit.setPosition(0, 1024);
    unit.ensureVisual(root, grid);
    expect(requests.some((key) => key.includes("_attack_"))).toBe(false);
    baseAvailable = true;
    unit.ensureVisual(root, grid);
    expect(requests).toContain("peasant_walk_atlas_quarter");
    expect(requests).toContain("peasant_attack_down_atlas_quarter");
    expect(requests.some((key) => key.startsWith("wolf_"))).toBe(false);
    unit.destroyVisuals();
    root.destroy();
});

const tokensOn = (root: Container) => root.children.filter((child) => child.label === "unit-loading-placeholder");
const approvedWolf = (resolveTexture: TexResolver) => {
    const effects = new EffectFactory();
    const properties = HoCConfig.getCreatureConfig(TeamVals.RIGHT, "Nature", "Wolf", "wolf_512", 10);
    return RenderableUnit.fromBase(
        Unit.createUnit(
            properties,
            grid,
            TeamVals.RIGHT,
            UnitVals.CREATURE,
            new AbilityFactory(effects),
            effects,
            false,
        ),
        resolveTexture,
    );
};

test.each(roster)("%s/%s requests a visible idle while its placement cutout is still cold", (faction, name) => {
    const effects = new EffectFactory();
    const requested: { key: string; visible: boolean }[] = [];
    const unit = RenderableUnit.fromBase(
        Unit.createUnit(
            HoCConfig.getCreatureConfig(
                TeamVals.LEFT,
                faction,
                name,
                name.toLowerCase().replaceAll(" ", "_") + "_512",
                10,
            ),
            grid,
            TeamVals.LEFT,
            UnitVals.CREATURE,
            new AbilityFactory(effects),
            effects,
            false,
        ),
        (key, options) => {
            requested.push({ key, visible: options?.priority === "visible" });
            return undefined;
        },
    );
    const root = new Container();
    try {
        unit.ensureVisual(root, grid);
        const visible = requested.filter((request) => request.visible);
        expect(
            visible.some(({ key }) => (name === "Arbalester" ? key.includes("_hit_") : /_(idle|default)_/.test(key))),
            name,
        ).toBe(true);
        expect(
            requested.some(({ key }) => key.includes("_attack_") || key.includes("_death_")),
            name,
        ).toBe(false);
        if (name === "Arbalester") expect(visible.some(({ key }) => key.includes("_hit_"))).toBe(true);
    } finally {
        unit.destroyVisuals();
        root.destroy({ children: true });
    }
});

test("a placed idle bypasses stalled combat sheets and advances without waiting for them", async () => {
    const flush = async () => {
        for (let i = 0; i < 30; i++) await Promise.resolve();
    };
    let finishBackground!: (value: Texture) => void;
    let finishIdle!: (value: Texture) => void;
    const background = new Promise<Texture>((resolve) => {
        finishBackground = resolve;
    });
    const idle = new Promise<Texture>((resolve) => {
        finishIdle = resolve;
    });
    const queue = createBoardFirstLoads();
    const started: string[] = [];
    const backgroundLoads = Array.from({ length: MAX_CONCURRENT_EXTRA_TEXTURE_LOADS }, (_, i) =>
        queue.load(`old_attack_${i}`, () => {
            started.push(`background:${i}`);
            return background;
        }),
    );
    await flush();
    const idleKey = "wolf_idle_atlas_half";
    // Another warmup may already have queued this same URL as optional work.
    const idleLoad = queue.load(idleKey, () => {
        started.push("idle");
        return idle;
    });
    let idleTexture: Texture | undefined;
    void idleLoad.then((loaded) => {
        idleTexture = loaded;
    });
    let now = 10_000;
    const clock = spyOn(performance, "now").mockImplementation(() => now);
    const root = new Container();
    const unit = approvedWolf((key, options) => {
        if (key === idleKey) {
            if (options) queue.promote(idleLoad, options);
            return idleTexture;
        }
        return key.includes("atlas") ? undefined : texture;
    });
    try {
        unit.ensureVisual(root, grid);
        await flush();
        expect(started).toEqual(["background:0", "background:1", "idle"]);
        finishIdle(texture);
        await idleLoad;
        await flush();
        const scale = unit.ensureVisual(root, grid);
        expect(scale).toBeGreaterThan(0);
        unit.startSpawnAnimation(scale!);
        const frames = new Set<number>();
        for (let i = 0; i < 12; i++) {
            now += 100;
            unit.stepSelectionAnimation(now);
            frames.add((unit as unknown as { selectionAnimFrameIndex: number }).selectionAnimFrameIndex);
        }
        expect(frames.size).toBeGreaterThan(1);
        expect(started).toHaveLength(MAX_CONCURRENT_EXTRA_TEXTURE_LOADS + 1);
    } finally {
        finishBackground(texture);
        finishIdle(texture);
        await Promise.all([...backgroundLoads, idleLoad]);
        clock.mockRestore();
        unit.destroyVisuals();
        root.destroy({ children: true });
    }
});

test("an approved creature shows its team token with the stack count until its board image lands", () => {
    let baseAvailable = false;
    const unit = approvedWolf((key) => (baseAvailable && !key.includes("atlas") ? texture : undefined));
    expect(unit instanceof RenderableUnit).toBe(true);
    const root = new Container();
    unit.setPosition(0, 1024);

    unit.ensureVisual(root, grid, 1000);
    // A cutout that lands within a moment never shows a token at all.
    expect(tokensOn(root)).toHaveLength(0);
    unit.ensureVisual(root, grid, 1000 + LOADING_TOKEN_DELAY_MS - 1);
    expect(tokensOn(root)).toHaveLength(0);
    unit.ensureVisual(root, grid, 1000 + LOADING_TOKEN_DELAY_MS);
    expect(tokensOn(root)).toHaveLength(1);
    const count = tokensOn(root)[0].children.find((child) => child instanceof Text) as Text | undefined;
    expect(count?.text).toBe(String(unit.getAmountAlive()));
    expect((unit as unknown as { sprite?: unknown }).sprite).toBeUndefined();

    baseAvailable = true;
    unit.ensureVisual(root, grid, 2000);
    expect(tokensOn(root)).toHaveLength(0);
    expect((unit as unknown as { sprite?: unknown }).sprite).toBeDefined();
    unit.destroyVisuals();
    root.destroy();
});

test("destroying an approved creature that never got its board image removes its token", () => {
    const unit = approvedWolf(() => undefined);
    const root = new Container();
    unit.setPosition(0, 1024);
    unit.ensureVisual(root, grid, 1000);
    unit.ensureVisual(root, grid, 1000 + LOADING_TOKEN_DELAY_MS);
    expect(tokensOn(root)).toHaveLength(1);

    unit.destroyVisuals();
    expect(tokensOn(root)).toHaveLength(0);
    root.destroy();
});
