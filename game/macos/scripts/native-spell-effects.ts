import type { GridSettings } from "@heroesofcrypto/common";
import type { Container as PixiContainer, Texture as PixiTexture } from "pixi.js";

import { animationAtlases } from "../../core/src/generated/animation_atlases";
import { images } from "../../core/src/generated/image_imports";
import {
    advanceBloodSpray,
    advanceSlash,
    createBloodSpray,
    createSlash,
} from "../../core/src/scenes/sandbox/BloodImpactVfx";
import { FLAG_MOTION_WIDTH, FlagMotionCel, type FlagMotionKind } from "../../core/src/scenes/sandbox/FlagMotionCel";
import { FIRE_SHIELD_BURN_SCALE } from "../../core/src/scenes/sandbox/fireShieldCasters";
import { FireWallLayer } from "../../core/src/scenes/sandbox/FireWallLayer";
import {
    ABLAZE_EMBERS_PER_SECOND,
    ABLAZE_GLOW_ALPHA,
    drawFireBurnParticle,
    FIRE_GLOW_STOPS,
    FIRE_WALL_AFTERBURN_SEC,
    fireAfterburnParticle,
    fireBurnParticles,
    fireWallCrossingParticles,
    type FireBurnParticle,
} from "../../core/src/scenes/sandbox/FireWallCrossingEffect";
import { fireWallCrossingSchedule } from "../../core/src/scenes/sandbox/fireWallCrossing";
import { drawHelpingHandLink, helpingHandLinkPhase } from "../../core/src/scenes/sandbox/HelpingHandLinks";
import { CyclopsStoneFracture } from "../../core/src/scenes/sandbox/CyclopsStoneFracture";
import { createIceFragments, drawIceFragments, iceShatterSeed } from "../../core/src/scenes/sandbox/IceShatter";
import { LastFuseVfx } from "../../core/src/scenes/sandbox/LastFuseVfx";
import { PiercingSpearImpacts } from "../../core/src/scenes/sandbox/PiercingSpearImpact";
import {
    RESURRECTION_LIGHT_FRAGMENT,
    RESURRECTION_SIGIL_FRAGMENT,
    RESURRECTION_VERTEX,
} from "../../core/src/scenes/sandbox/ResurrectionShaders";
import type { SpellAtmosphereSample } from "../../core/src/scenes/sandbox/SpellAtmosphere";
import type { SpellFootprint as Footprint } from "../../core/src/scenes/sandbox/SpellFootprint";
import { createFireParticleMaterials, SpellFireParticles } from "../../core/src/scenes/sandbox/SpellFireParticles";
import { SpellFireSprites } from "../../core/src/scenes/sandbox/SpellFireSprites";
import { ThunderbirdLightningProcedural } from "../../core/src/scenes/sandbox/ThunderbirdLightningProcedural";
import { WHIRLPOOL_CAST_MS, whirlpoolSite, WhirlpoolVfx } from "../../core/src/scenes/sandbox/WhirlpoolVfx";
import { BrutalityMotion, ZENA_BRUTALITY_LIFE } from "../../core/src/scenes/sandbox/ZenaBrutalityVfx";
import { StunStars, stunBodySway } from "../../core/src/scenes/StunStars";
import { refreshedIdlePhaseRatio } from "../../core/src/settings/idleTiming";
import { RESURRECTION_BURST_DURATION_MS } from "../../core/src/settings/statusEffectTiming";
import { STUN_ORBIT_DEFAULTS } from "../../core/src/settings/stunOrbitSettings";
import {
    atlasSources,
    Container,
    Filter,
    GlProgram,
    Graphics,
    materialPixels,
    Mesh,
    MeshGeometry,
    Rectangle,
    recordLayer,
    registerMeshPrograms,
    Shader,
    Sprite,
    Texture,
} from "./spell-drawing";
import { NATIVE_MESH_PROGRAMS } from "./native-mesh-programs";

registerMeshPrograms(NATIVE_MESH_PROGRAMS);

type Point = { x: number; y: number };
// CombatVisuals ages its effects by 1/240 s on each 60 Hz simulation tick, so they run at a quarter of real time.
// Casts arrive in real milliseconds; their delays and ages convert with this rate.
const EFFECT_SECONDS_PER_SECOND = 1 / 4;
type Cast = {
    kind: string;
    start: number;
    flight?: number;
    size: number;
    from?: Point;
    to?: Point;
    targets?: Point[];
    scale?: Point;
    targetUnitId?: string;
    hand?: Point[];
    handDuration?: number;
    ground?: Footprint;
    area?: Footprint;
    cells?: Footprint[];
    crossings?: { cell: Point; center: Point; delaySec?: number }[];
    path?: Point[];
    speed?: number;
    moveDuration?: number;
    flying?: boolean;
    actor?: number;
    cellWidth?: number;
    cellHeight?: number;
    large?: boolean;
    sigil?: { positions: number[]; uvs: number[]; columns: number };
    board?: Board;
    pool?: PoolGround;
};
/** The edges of the board as Swift draws it, in its points with y up. */
type Board = { minX: number; maxX: number; minY: number; maxY: number };
/** A body a Whirlpool holds: where it stands on the board and its sides, in cells. */
type PoolGround = Point & { id: string; across: number; deep: number; narrowed: number };
type Pools = { board: Board; held: PoolGround[] };
type Wall = { x: number; y: number; l: number; world: Point & { width: number; height: number } };

// The shared material generator only writes ImageData. JavaScriptCore supplies the same clamped RGBA
// buffer without a DOM canvas; Swift owns the textures and draws the resulting display list.
Object.assign(globalThis, {
    document: {
        createElement() {
            return {
                width: 0,
                height: 0,
                pixels: new Uint8ClampedArray(),
                getContext() {
                    return {
                        createImageData: (width: number, height: number) => ({
                            data: new Uint8ClampedArray(width * height * 4),
                        }),
                        putImageData: (image: { data: Uint8ClampedArray }) => {
                            this.pixels = image.data;
                        },
                    };
                },
            };
        },
    },
});

for (const [id, key, meta] of [
    [-1, images.vfx_ring_fire_hollow_burst_atlas, animationAtlases["Vfx Ring Fire Hollow"].burst],
    [-2, images.vfx_ring_fire_burst_atlas, animationAtlases["Vfx Ring Fire"].burst],
    [-3, images.vfx_meteor_shower_impact_atlas, animationAtlases["Vfx Meteor Shower"].impact],
    [-4, images.vfx_stun_pop_atlas, animationAtlases["Vfx Stun"].pop],
] as const) {
    atlasSources.set(key, { id, width: meta.atlasWidth, height: meta.atlasHeight });
}

const stunMeta = animationAtlases["Vfx Stun"].pop;
const maceFrame = new Texture({
    source: atlasSources.get(images.vfx_stun_pop_atlas)!,
    frame: new Rectangle(0, 0, stunMeta.frameWidth, stunMeta.frameHeight),
});
const flagMotions = {
    stun: new FlagMotionCel(
        "stun",
        FLAG_MOTION_WIDTH,
        maceFrame as unknown as ConstructorParameters<typeof FlagMotionCel>[2],
    ),
    triumphant_roar: new FlagMotionCel("triumphant_roar", FLAG_MOTION_WIDTH),
};

function sampleFlagMotion(kind: FlagMotionKind, ageMs: number, reducedMotion: boolean) {
    const art = flagMotions[kind];
    if (!art || !(ageMs >= 0 && ageMs < art.durationMs)) return undefined;
    art.setAge(ageMs, reducedMotion);
    const scale = 1 / FLAG_MOTION_WIDTH;
    return {
        commands: recordLayer(art as unknown as Container, [scale, 0, 0, scale, 0, 0]),
        captionOpacity: art.captionOpacity,
    };
}

const materials = createFireParticleMaterials();
const crossingGlow = new Uint8ClampedArray(64 * 64 * 4);
for (let i = 0; i < 64 * 64; i++) {
    const radius = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
    const stop = FIRE_GLOW_STOPS.findIndex(([distance]) => distance >= radius);
    if (stop < 1) continue;
    const first = FIRE_GLOW_STOPS[stop - 1],
        last = FIRE_GLOW_STOPS[stop];
    const weight = (radius - first[0]) / (last[0] - first[0]);
    for (let channel = 1; channel <= 4; channel++) {
        const value = first[channel] + (last[channel] - first[channel]) * weight;
        crossingGlow[i * 4 + channel - 1] = value * (channel === 4 ? 255 : 1);
    }
}
const fireGlowTexture = Texture.from({ pixels: crossingGlow, width: 64, height: 64 });
const pixiFireGlow = fireGlowTexture as unknown as Parameters<typeof fireBurnParticles>[0];
const world = new Container();
world.scale.y = -1;
const attach = (node: PixiContainer, depth: number) => {
    node.zIndex = depth;
    world.addChild(node as unknown as Container);
};
// The Last Fuse blast lies on the browser's squashed board (cell height over width), and its flying flesh and plumes
// stay upright with the inverse stretch, as CombatVisuals.attachEffect reports it.
const fuseBoard = new Container();
let fuseSquash = 1;
let fuseClock: number | undefined;
const lastFuse = new LastFuseVfx(
    (container) => {
        fuseBoard.addChild(container as unknown as Container);
        return Math.max(0.75, Math.min(2.5, 1 / fuseSquash));
    },
    () => fireGlowTexture as unknown as PixiTexture,
);
attach(fuseBoard as unknown as PixiContainer, 4555);
let time = 0;
let lastFrame: number | undefined;
let ambient: SpellAtmosphereSample[] = [];
let walls: Wall[] = [];
let wallSize = 1;
let wallStarted: number | undefined;
// Layers that stand among the creatures and sort with them, however tall the board makes their depth.
const uprightLayers = new WeakSet<Container>();
const attachUpright = (node: PixiContainer, depth: number) => {
    uprightLayers.add(node as unknown as Container);
    attach(node, depth);
};
const now = () => time;
const emit = (sample: SpellAtmosphereSample) => ambient.push(sample);
const particles = new SpellFireParticles(attach, now, () => materials, emit);
const sprites = new SpellFireSprites(attach, now, emit);
const lightning = new ThunderbirdLightningProcedural(attach, now, emit);
const piercingSpearImpacts = new PiercingSpearImpacts(
    () => new Graphics(),
    (graphics, depth) => attach(graphics as unknown as PixiContainer, depth),
);
let wall = new FireWallLayer(attachUpright, () => materials, attach);
// The browser puts the fracture on its world root above the units container, so it covers nearby creatures.
const STONE_FRACTURE_DEPTH = 5001;
const stoneFracture = new CyclopsStoneFracture((node) => attach(node, STONE_FRACTURE_DEPTH));
let stoneClock: number | undefined;
const whirlpools = new WhirlpoolVfx(attach, attachUpright, now, emit);

/** The browser's own pool on its own painted floor, which Swift lays out in points instead of world units. */
function poolSite(board: Board, { id, x, y, across, deep, narrowed }: PoolGround, pools = whirlpools) {
    const { minX, maxX, minY, maxY } = board;
    const cells = 16;
    const grid = {
        getGridSize: () => cells,
        getMinX: () => minX,
        getMaxX: () => maxX,
        getMinY: () => minY,
        getMaxY: () => maxY,
    } as unknown as GridSettings;
    const position = { x: minX + ((maxX - minX) * x) / cells, y: minY + ((maxY - minY) * y) / cells };
    return whirlpoolSite(grid, { position, across, deep, narrowed, stretch: 1 }, pools.siteOf(id));
}
const poolSites = ({ board, held }: Pools, pools = whirlpools) =>
    new Map(held.map((ground) => [ground.id, poolSite(board, ground, pools)]));

/** Reduce Motion: the settled pools, without their turning and their drops. */
function sampleStillWhirlpools(pools: Pools) {
    const floor = new Container(),
        beside = new Container();
    let clock = 0;
    const add = (parent: Container) => (node: PixiContainer, depth: number) => {
        node.zIndex = depth;
        parent.addChild(node as unknown as Container);
    };
    const still = new WhirlpoolVfx(add(floor), add(beside), () => clock);
    const sites = poolSites(pools, still);
    for (clock of [0, WHIRLPOOL_CAST_MS]) still.update(sites);
    for (const front of beside.children) front.children[1].visible = false;
    const layers = [...recordLayers(floor), ...recordLayers(beside, true)];
    still.clear();
    return layers;
}
// The browser's resurrection light: its pillar over every figure (4560 on the world root) and its sigil on the floor.
const RESURRECTION_LIGHT_DEPTH = 5002;
const RESURRECTION_SIGIL_DEPTH = 120;
let resurrections: { layers: Container[]; meshes: Mesh[]; start: number }[] = [];

function resurrectionMesh(
    positions: number[],
    uvs: number[],
    indices: number[],
    fragment: string,
    uniforms: Record<string, number>,
): Mesh {
    const mesh = new Mesh({
        geometry: new MeshGeometry({ positions: new Float32Array(positions), uvs: new Float32Array(uvs), indices }),
        shader: new Shader({
            glProgram: GlProgram.from({ vertex: RESURRECTION_VERTEX, fragment }),
            resources: {
                resurrection: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }])),
            },
        }),
    });
    mesh.blendMode = "add";
    return mesh;
}

// ResurrectionVfx.spawn with the Mac's projected board: the pillar keeps the browser's cell proportions, and the
// sigil is the same clipped floor disk, projected by the native board and textured by the web's UV rule.
function spawnResurrection(cast: Cast, to: Point): void {
    const { cellWidth = 0, cellHeight = 0, sigil } = cast;
    if (!(cellWidth > 0 && cellHeight > 0)) return;
    const scale = cast.large ? 1.4 : 1;
    const width = cellWidth * 3.2 * scale;
    const below = cellHeight * 0.55 * scale;
    const total = below + cellHeight * 6 * scale;
    const left = to.x - width / 2,
        right = to.x + width / 2,
        bottom = to.y - below,
        top = bottom + total;
    const light = new Container();
    const pillar = resurrectionMesh(
        [left, bottom, right, bottom, right, top, left, top],
        [0, 0, 1, 0, 1, 1, 0, 1],
        [0, 1, 2, 0, 2, 3],
        RESURRECTION_LIGHT_FRAGMENT,
        {
            uProgress: 0,
            uTime: 0,
            uAspect: width / total,
            uBody: (below + cellHeight * 0.75 * scale) / total,
            uCell: (cellHeight * scale) / total,
        },
    );
    light.addChild(pillar);
    attach(light as unknown as PixiContainer, RESURRECTION_LIGHT_DEPTH);
    const layers = [light],
        meshes = [pillar];
    if (sigil && sigil.columns > 1 && sigil.positions.length === sigil.columns * sigil.columns * 2) {
        const indices: number[] = [];
        for (let row = 0; row < sigil.columns - 1; row++) {
            for (let col = 0; col < sigil.columns - 1; col++) {
                const a = row * sigil.columns + col,
                    b = a + sigil.columns;
                indices.push(a, b, a + 1, a + 1, b, b + 1);
            }
        }
        const floor = new Container();
        const disk = resurrectionMesh(sigil.positions, sigil.uvs, indices, RESURRECTION_SIGIL_FRAGMENT, {
            uProgress: 0,
            uTime: 0,
        });
        floor.addChild(disk);
        attach(floor as unknown as PixiContainer, RESURRECTION_SIGIL_DEPTH);
        layers.push(floor);
        meshes.push(disk);
    }
    resurrections.push({ layers, meshes, start: cast.start });
}

type Afterburn = {
    actor: number;
    glow: Sprite;
    delay: number;
    duration: number;
    size: number;
    debt: number;
    emitted: number;
};
let fireBurns: { layer: Container; start: number; particles: FireBurnParticle[]; afterburn?: Afterburn }[] = [];
let chakramWounds: {
    layer: Container;
    start: number;
    steps: number;
    spray: ReturnType<typeof createBloodSpray>;
    slash: ReturnType<typeof createSlash>;
}[] = [];

function begin(cast: Cast): Promise<void> | void {
    const previous = time;
    time = cast.start;
    try {
        const { kind, from, to, size, ground, area } = cast;
        if (kind === "Fireforged Sword Impact" && from && to) {
            particles.swordImpact(to, size, { x: to.x - from.x, y: to.y - from.y }, cast.targetUnitId);
        }
        // A shield's reflection is a lick of flame; a dragon's breath is the full burn (Sandbox's fireBurnTargets).
        if ((kind === "Fire Shield" || kind === "Fire Breath") && to) {
            const layer = new Container();
            const scale = kind === "Fire Shield" ? FIRE_SHIELD_BURN_SCALE : 1;
            const sparks = fireBurnParticles(pixiFireGlow, to, size, scale);
            layer.addChild(...sparks.map(({ sprite }) => sprite as unknown as Container));
            attach(layer as unknown as PixiContainer, 5525);
            fireBurns.push({ layer, start: cast.start, particles: sparks });
        }
        if ((kind === "Last Fuse" || kind === "Last Fuse Hit") && to) {
            fuseSquash = cast.cellWidth && cast.cellHeight ? cast.cellHeight / cast.cellWidth : 1;
            fuseBoard.scale.y = fuseSquash;
            const board = ({ x, y }: Point) => ({ x, y: y / fuseSquash });
            if (!lastFuse.active) fuseClock = cast.start;
            if (kind === "Last Fuse") lastFuse.spawn(board(to), size);
            else if (from) lastFuse.hit(board(to), board(from), size, 0, () => {});
        }
        if (kind === "Piercing Spear Impact" && from && to) {
            piercingSpearImpacts.spawn(to, { x: to.x - from.x, y: to.y - from.y }, size, cast.start);
        }
        if (kind === "Stone Fracture" && to) {
            if (!stoneFracture.activeCount) stoneClock = cast.start;
            stoneFracture.spawn(to, size);
        }
        if (kind === "Resurrection" && to) spawnResurrection(cast, to);
        if (kind === "Whirlpool" && cast.board && cast.pool) {
            whirlpools.cast(cast.pool.id, poolSite(cast.board, cast.pool));
        }
        if (kind === "Lightning Strike" && to) lightning.spawn([to], size, "natural");
        if (kind === "Chain Lightning" && cast.targets) lightning.spawn(cast.targets, size);
        if (kind === "Chakram Wound" && from && to && cast.scale) {
            const layer = new Container();
            layer.position.set(to.x, to.y);
            layer.scale.set(cast.scale.x, cast.scale.y);
            attach(layer as unknown as PixiContainer, 5020);
            const container = layer as unknown as PixiContainer;
            const center = { x: 0, y: 0 };
            const direction = { x: (to.x - from.x) / cast.scale.x, y: (to.y - from.y) / cast.scale.y };
            const spray = createBloodSpray(container, center, size, direction);
            const slash = createSlash(container, center, size);
            advanceBloodSpray(spray, 0);
            chakramWounds.push({ layer, start: cast.start, steps: 0, spray, slash });
        }
        if (kind === "Ring of Fire" && ground && area) return sprites.ring(ground, area, true, cast.start);
        if (kind === "Meteor Shower" && cast.cells) return sprites.meteors(cast.cells, cast.start);
        if (kind === "Meteorite" && cast.cells) particles.meteors(cast.cells);
        if (kind === "Fire Wall Crossing" && cast.crossings?.length) {
            const layer = new Container();
            layer.zIndex = 5525;
            world.addChild(layer);
            const contacts = new Map(cast.crossings.map((hit) => [`${hit.cell.x},${hit.cell.y}`, hit]));
            const steps = fireWallCrossingSchedule(
                cast.path ?? [],
                cast.crossings.map(({ cell }) => cell),
                ({ x, y }) => ({ x: x + 0.5, y: y + 0.5 }),
                cast.speed ?? 0,
            ).map((step) => ({
                ...step,
                delaySec: contacts.get(`${step.cell.x},${step.cell.y}`)?.delaySec ?? step.delaySec,
            }));
            const sparks = steps.flatMap(({ cell, delaySec, direction }) =>
                fireWallCrossingParticles(
                    pixiFireGlow,
                    contacts.get(`${cell.x},${cell.y}`)!.center,
                    size,
                    (cast.flying ? (cast.moveDuration ?? delaySec) : delaySec) * EFFECT_SECONDS_PER_SECOND,
                    cast.flying ?? false,
                    direction,
                ),
            );
            layer.addChild(...sparks.map(({ sprite }) => sprite as unknown as Container));
            let afterburn: Afterburn | undefined;
            if (cast.actor !== undefined && steps.length) {
                const first = cast.flying ? (cast.moveDuration ?? 0) : steps[0].delaySec;
                const last = cast.flying ? first : steps[steps.length - 1].delaySec;
                const glow = new Sprite(fireGlowTexture);
                glow.anchor.set(0.5);
                glow.blendMode = "add";
                glow.tint = 0xff7a1a;
                glow.visible = false;
                glow.width = glow.height = size * 1.5;
                layer.addChild(glow);
                afterburn = {
                    actor: cast.actor,
                    glow,
                    delay: first * EFFECT_SECONDS_PER_SECOND,
                    duration: (last - first) * EFFECT_SECONDS_PER_SECOND + FIRE_WALL_AFTERBURN_SEC,
                    size,
                    debt: 0,
                    emitted: 0,
                };
            }
            fireBurns.push({ layer, start: cast.start, particles: sparks, afterburn });
        }
        if (!from || !to || !ground) return;
        const target = { center: to, width: size, height: size };
        if (kind === "Fire Strike") {
            const hand = cast.hand ?? [];
            const source = hand.length
                ? () => {
                      const progress = Math.max(
                          0,
                          Math.min(1, (time - cast.start) / Math.max(1, cast.handDuration ?? 1)),
                      );
                      return hand[Math.min(hand.length - 1, Math.floor(progress * hand.length))];
                  }
                : undefined;
            particles.strike(from, target, ground, source, undefined, cast.flight);
        } else if (kind === "Fireball" && area) {
            particles.fireball(from, target, ground, () => particles.fireballImpact(ground, area), cast.flight);
        }
    } finally {
        time = previous;
    }
}

const recordLayers = (root: Container, upright?: boolean) =>
    root.children
        .filter((node) => node.visible && node.renderable)
        .sort((a, b) => a.zIndex - b.zIndex)
        .map((node) => ({
            depth: node.zIndex,
            upright: upright ?? uprightLayers.has(node),
            commands: recordLayer(node),
        }));

function render(frameTime: number, actors: Record<number, Point> = {}, pools?: Pools) {
    const dt = lastFrame === undefined ? 1 / 60 : Math.max(0, (frameTime - lastFrame) / 1000);
    lastFrame = frameTime;
    time = frameTime;
    ambient = [];
    particles.update();
    sprites.update();
    whirlpools.update(pools ? poolSites(pools) : new Map());
    resurrections = resurrections.filter((burst) => {
        // ResurrectionVfx.update: a real-time burst, independent of the battle simulation.
        const age = Math.max(0, frameTime - burst.start);
        if (age >= RESURRECTION_BURST_DURATION_MS) {
            for (const layer of burst.layers) layer.destroy({ children: true });
            return false;
        }
        for (const mesh of burst.meshes) {
            const uniforms = mesh.shader.resources.resurrection.uniforms;
            uniforms.uProgress = age / RESURRECTION_BURST_DURATION_MS;
            uniforms.uTime = age / 1000;
        }
        return true;
    });
    lightning.update();
    piercingSpearImpacts.update(frameTime);
    // Projectile effects tick with the browser's quarter-second simulation delta.
    const stoneDelta = stoneClock === undefined ? 0 : Math.max(0, frameTime - stoneClock) / 1000;
    stoneFracture.update(stoneDelta / 4);
    stoneClock = stoneFracture.activeCount ? frameTime : undefined;
    // Idle gaps between effects must not age a new blast.
    const fuseDelta = fuseClock === undefined ? 0 : Math.max(0, frameTime - fuseClock) / 1000;
    lastFuse.update(fuseDelta * EFFECT_SECONDS_PER_SECOND);
    fuseClock = lastFuse.active ? frameTime : undefined;
    chakramWounds = chakramWounds.filter((hit) => {
        // The browser advances these drops by 1/240 s on each 60 Hz simulation tick.
        const steps = Math.floor(((frameTime - hit.start) * 60) / 1000);
        if (steps / 240 >= Math.max(hit.spray.life, hit.slash.life)) {
            hit.layer.destroy({ children: true });
            return false;
        }
        while (hit.steps < steps) {
            hit.spray.gfx.visible = advanceBloodSpray(hit.spray, 1 / 240);
            hit.slash.gfx.visible = advanceSlash(hit.slash, 1 / 240);
            hit.steps++;
        }
        return true;
    });
    // The display list goes idle between spells. That gap must never count as ignition time.
    const wallDelta = wallStarted === undefined ? dt : Math.min(dt, Math.max(0, (frameTime - wallStarted) / 1000));
    wall.update(wallDelta * EFFECT_SECONDS_PER_SECOND, walls, wallSize, (cell) => (cell as Wall).world);
    wallStarted = undefined;
    fireBurns = fireBurns.filter(({ layer, start, particles: sparks, afterburn }) => {
        const elapsed = ((frameTime - start) / 1000) * EFFECT_SECONDS_PER_SECOND;
        let active = false;
        if (afterburn) {
            const age = elapsed - afterburn.delay;
            const center = actors[afterburn.actor];
            active = age < afterburn.duration;
            afterburn.glow.visible = active && age >= 0 && center !== undefined;
            if (afterburn.glow.visible && center) {
                const progress = age / afterburn.duration;
                afterburn.glow.position.set(center.x, center.y + afterburn.size * 0.15);
                afterburn.glow.alpha = ABLAZE_GLOW_ALPHA * (1 - progress) * (0.8 + 0.2 * Math.sin(age * 23));
                const effectDelta = Math.min(dt, 0.1) * EFFECT_SECONDS_PER_SECOND;
                afterburn.debt += effectDelta * ABLAZE_EMBERS_PER_SECOND * (1 - progress * 0.7);
                while (afterburn.debt >= 1) {
                    afterburn.debt -= 1;
                    const ember = fireAfterburnParticle(pixiFireGlow, center, afterburn.size, ++afterburn.emitted);
                    ember.age = -elapsed;
                    layer.addChild(ember.sprite as unknown as Container);
                    sparks.push(ember);
                }
            }
        }
        for (const spark of sparks) {
            const age = elapsed + spark.age;
            drawFireBurnParticle(spark, age, 1, spark.rot + Math.max(0, age) * spark.spin);
            if (age < spark.life) active = true;
        }
        if (!active) layer.destroy({ children: true });
        return active;
    });

    const heat: number[] = [];
    for (const filter of world.filters ?? []) {
        if (!(filter instanceof Filter)) continue;
        const uniforms = filter.resources.atmosphere.uniforms;
        for (let i = 0; i < 16; i++) {
            const region = uniforms[`uRegion${i}`] as Float32Array;
            const energy = uniforms[`uEnergy${i}`] as Float32Array;
            if (region[2] > 0 && region[3] > 0 && energy[1] > 0) {
                heat.push(region[0], -region[1], region[2], region[3], energy[1], Number(uniforms.uTime));
            }
            if (region[2] > 0 && energy[0] > 0) {
                emit({
                    x: region[0],
                    y: region[1],
                    width: region[2],
                    height: region[3],
                    light: energy[0],
                    cool: energy[3],
                });
            }
        }
    }
    const lights = ambient
        .sort((a, b) => b.light - a.light)
        .slice(0, 16)
        .flatMap(({ x, y, width, height, light, cool }) => [x, -y, width, height, light, cool ?? 0]);
    return {
        layers: recordLayers(world),
        lights: new Float32Array(lights),
        heat: new Float32Array(heat),
        // A pool outlives its status while it drains.
        whirlpools: whirlpools.active,
    };
}

// Status stars have their own lifetime, independent of the cast and damage particles in the world layer.
const statusRoot = new Container();
statusRoot.scale.y = -1;
const stunned = new Map<number, { flag: Container; effect: StunStars; seen: boolean }>();
type StunStack = Point & { id: number; name: string; width: number; height: number; perspective: number };

function sampleStunFeedback(timestamp: number, cell: number, stack: StunStack) {
    let status = stunned.get(stack.id);
    if (!status) {
        status = { flag: new Container(), effect: new StunStars(), seen: true };
        statusRoot.addChild(status.flag);
        stunned.set(stack.id, status);
    }
    status.seen = true;
    status.flag.position.set(stack.x, -stack.y);
    status.effect.update(
        status.flag as unknown as PixiContainer,
        timestamp,
        cell,
        stack.width,
        stack.height,
        STUN_ORBIT_DEFAULTS,
    );
    const phase = refreshedIdlePhaseRatio(String(stack.id), stack.name);
    return {
        bodyX: stunBodySway(timestamp, cell * stack.perspective, phase).x * status.effect.root.alpha,
        commands: recordLayer(status.effect.root as unknown as Container),
    };
}

function endStunFrame(reset = false): boolean {
    for (const [id, status] of stunned) {
        if (!reset && status.seen) status.seen = false;
        else {
            status.effect.destroy();
            status.flag.destroy();
            stunned.delete(id);
        }
    }
    return stunned.size > 0;
}

const iceShards = new Graphics();
const iceFragmentSets = new Map<number, ReturnType<typeof createIceFragments>>();
function sampleIceShatter(id: number, age: number, width: number, height: number): Float32Array {
    let shards = iceFragmentSets.get(id);
    if (!shards) {
        if (iceFragmentSets.size >= 64) iceFragmentSets.clear();
        shards = createIceFragments(iceShatterSeed(String(id)));
        iceFragmentSets.set(id, shards);
    }
    drawIceFragments(iceShards as unknown as Parameters<typeof drawIceFragments>[0], shards, age, width, height);
    return recordLayer(iceShards);
}

const brutalityPaint = { ground: new Graphics(), ink: new Graphics(), slash: new Graphics() };
const brutalityMotions = new Map<string, BrutalityMotion>();
function sampleZenaBrutality(
    name: string,
    age: number,
    width: number,
    height: number,
    foot: number,
    cell: number,
    dx: number,
    dy: number,
    seed: number,
) {
    if (age < 0 || age >= ZENA_BRUTALITY_LIFE) return null;
    const key = [name, width, height, foot, cell, dx, dy, seed].join(":");
    let motion = brutalityMotions.get(key);
    if (!motion) {
        motion = BrutalityMotion.create(
            name,
            { width, height, anchorX: 0.5, anchorY: foot },
            cell,
            { x: dx, y: dy },
            seed,
        );
        if (!motion) return null;
        if (brutalityMotions.size >= 24) brutalityMotions.clear();
        brutalityMotions.set(key, motion);
    }
    const frame = motion.draw(age, brutalityPaint as unknown as Parameters<BrutalityMotion["draw"]>[1]);
    const identity = [1, 0, 0, 1, 0, 0] as const;
    return {
        ...frame,
        outline: motion.outline,
        headStart: motion.headStart,
        ground: recordLayer(brutalityPaint.ground, [...identity]),
        ink: recordLayer(brutalityPaint.ink, [...identity]),
        slash: recordLayer(brutalityPaint.slash, [...identity]),
    };
}

const helpingHandLink = new Graphics();
helpingHandLink.blendMode = "add";
function sampleHelpingHandLink(
    from: Point,
    to: Point,
    cell: number,
    stretch: number,
    elapsedSeconds: number,
    key: string,
) {
    drawHelpingHandLink(
        helpingHandLink as unknown as Parameters<typeof drawHelpingHandLink>[0],
        to.x - from.x,
        (from.y - to.y) / stretch,
        cell,
        helpingHandLinkPhase(key),
        (elapsedSeconds / 4) % 120,
    );
    return recordLayer(helpingHandLink, [1, 0, 0, -stretch, from.x, from.y]);
}

Object.assign(globalThis, {
    hocSpellEffects: {
        materialPixels,
        begin,
        render,
        sampleFlagMotion,
        sampleStunFeedback,
        endStunFrame,
        sampleIceShatter,
        sampleZenaBrutality,
        sampleHelpingHandLink,
        sampleStillWhirlpools,
        setWalls(cells: Wall[], size: number, changedAt?: number) {
            if (!walls.length && cells.length) wallStarted = changedAt;
            walls = cells;
            wallSize = size;
        },
        /** After a resize the pools stay: they follow their creatures to the new layout. */
        clear(resized = false) {
            if (!resized) whirlpools.clear();
            particles.clear();
            sprites.clear();
            lightning.clear();
            piercingSpearImpacts.clear();
            stoneFracture.clear();
            stoneClock = undefined;
            lastFuse.clear();
            fuseClock = undefined;
            for (const burst of resurrections) for (const layer of burst.layers) layer.destroy({ children: true });
            resurrections = [];
            wall.destroy();
            wall = new FireWallLayer(attachUpright, () => materials, attach);
            for (const burn of fireBurns) burn.layer.destroy({ children: true });
            fireBurns = [];
            for (const hit of chakramWounds) hit.layer.destroy({ children: true });
            chakramWounds = [];
            walls = [];
            wallStarted = undefined;
            lastFrame = undefined;
        },
    },
});
