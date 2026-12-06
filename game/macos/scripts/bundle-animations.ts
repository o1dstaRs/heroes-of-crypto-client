import { createHash } from "node:crypto";
import {
    closeSync,
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    openSync,
    readFileSync,
    readSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

import {
    boardAnimationReferences,
    type BoardAtlasFrame,
    type BoardProceduralIdle,
} from "../../core/scripts/board-animation-reference";
import {
    animationAtlases as approvedAtlases,
    type IAtlasAnimationMeta,
} from "../../core/src/animations/levelOneAtlases";
import { resolveAnimationsOutputLocation } from "../../core/src/assetLocations";
import { animationAtlases as generatedAtlases } from "../../core/src/generated/animation_atlases";
import {
    approvedAnimationAssetKeysForUnit,
    usesAuthoredRangedRelease,
} from "../../core/src/pixi/creatureAnimationSettings";
import halfBodyAtlases from "../../core/src/pixi/halfBodyAtlases.json";
import q93Atlases from "../../core/src/pixi/q93Atlases.json";
import {
    halfTransportCandidateKeys,
    isPrebuiltHalfAtlasKey,
    isRuntimeHalvedAtlasKey,
} from "../../core/src/pixi/runtimeAtlasScale";
import { ANGEL_LAB_FLIGHT_ANCHOR_X, ANGEL_LAB_FLIGHT_CANVAS_SCALE } from "../../core/src/scenes/AngelLabFlight";
import { BEHEMOTH_LAB_WALK_SCALE_X, BEHEMOTH_LAB_WALK_SCALE_Y } from "../../core/src/scenes/BehemothLabWalkCalibration";
import { BLACK_DRAGON_FIRE_MOUTHS } from "../../core/src/scenes/BlackDragonFireAnchors";
import {
    BLACK_DRAGON_FIRE_LENGTH_CELLS,
    BLACK_DRAGON_FIRE_WIDTH_CELLS,
} from "../../core/src/scenes/BlackDragonFireBreath";
import { BLACK_DRAGON_FIRE_MATERIAL } from "../../core/src/scenes/BlackDragonFireFlowFilter";
import {
    BLACK_DRAGON_ATTACK_DURATION_MS,
    BLACK_DRAGON_FIRE_END_MS,
    BLACK_DRAGON_FIRE_START_MS,
} from "../../core/src/scenes/BlackDragonFireTiming";
import {
    BLACK_DRAGON_LAB_FLIGHT_ANCHOR_X,
    BLACK_DRAGON_LAB_FLIGHT_CANVAS_SCALE,
} from "../../core/src/scenes/BlackDragonLabFlight";
import { BOAR_LAB_WALK_SCALE_X, BOAR_LAB_WALK_SCALE_Y } from "../../core/src/scenes/BoarLabWalkVisuals";
import { dryadRangedRegistration, isDryadRangedState } from "../../core/src/scenes/DryadRangedRegistration";
import { FAIRY_LAB_IDLE_CYCLE_MS } from "../../core/src/scenes/FairyLabIdle";
import { FAIRY_IDLE_GESTURE_HAIR_GAINS, fairyIdleMotion } from "../../core/src/scenes/FairyLabIdleVisuals";
import {
    GOBLIN_ETCH_BLADE_POSES,
    GOBLIN_ETCH_CYCLE_MS,
    GOBLIN_ETCH_FRAME_MS,
    GOBLIN_ETCH_START_MS,
} from "../../core/src/scenes/GoblinKnightIdleVisuals";
import {
    HYDRA_LAB_WALK_FOOT_ANCHOR_Y,
    HYDRA_LAB_WALK_HEIGHT_SCALE,
    HYDRA_LAB_WALK_WIDTH_SCALE,
} from "../../core/src/scenes/HydraLabWalkPalette";
import {
    LEPRECHAUN_CLOTH_GRADES,
    LEPRECHAUN_CLOTH_TARGET,
    LEPRECHAUN_IDLE_CLOTH_GRADE,
    LEPRECHAUN_IDLE_HUE_TAILS,
    LEPRECHAUN_WALK_HUE_TAILS,
} from "../../core/src/scenes/LeprechaunLabWalkVisuals";
import {
    MAGIC_DRAGON_LAB_FLIGHT_ANCHOR_X,
    MAGIC_DRAGON_LAB_FLIGHT_CANVAS_SCALE,
} from "../../core/src/scenes/MagicDragonLabFlight";
import { MANTIS_LAB_WALK_SCALE } from "../../core/src/scenes/MantisLabFlight";
import { MONK_ORB_RELEASE_FRAME, MONK_RANGED_FRAMES } from "../../core/src/scenes/MonkRangedAnimationFrames";
import { pegasusCombatCanvasScale } from "../../core/src/scenes/PegasusCombat";
import { PEGASUS_FLIGHT_ANCHOR_X, PEGASUS_FLIGHT_SCALE } from "../../core/src/scenes/PegasusFlight";
import {
    BATTLEFIELD_TOP_ROW_CREATURE_SCALE,
    EFREET_FIGURE_SCALE,
    EFREET_LAB_IDLE_SCALE_X,
    EFREET_LAB_IDLE_SCALE_Y,
    EFREET_LAB_LOWER_FIRE_BASE_Y,
    FLAG_WAVE_SPEED,
    HYENA_WALK_VISIBLE_HEIGHT_MULTIPLIER,
    SCAVENGER_BOARD_MODEL_HEIGHT_CELLS,
    SQUIRE_DEATH_HORIZONTAL_SCALE_MULTIPLIER,
    SQUIRE_WALK_VISIBLE_SCALE_MULTIPLIER,
    ashMothActionScaleMultiplier,
    battlefieldCreatureScaleMultiplier,
    battlefieldFootLineOffsetCells,
    medusaActionCanvasScale,
    nomadReactionCanvasScale,
    ogreMageDeathAnchorY,
    peasantActionScaleMultiplier,
    peasantAttackAnchorX,
    peasantAttackHorizontalScaleMultiplier,
    peasantDeathAnchorY,
    refreshedBoardVisualProfileForUnit,
    resolveAnimationAtlasState,
    squireActionCanvasScale,
    tallBoardModelFootAnchorY,
    trentActionCanvasScale,
} from "../../core/src/scenes/RenderableUnit";
import {
    THUNDERBIRD_LAB_FLIGHT_ANCHOR_X,
    THUNDERBIRD_LAB_FLIGHT_CANVAS_SCALE,
} from "../../core/src/scenes/ThunderbirdLabFlight";
import { trollAttackBodyScale } from "../../core/src/scenes/TrollLabAttackVisuals";
import { TROLL_LAB_WALK_SCALE_X, TROLL_LAB_WALK_SCALE_Y } from "../../core/src/scenes/TrollLabWalkVisuals";
import { WOLF_REACTION_METAL_HIGHLIGHT_SLOPES, WOLF_REACTION_PALETTE } from "../../core/src/scenes/WolfReactionPalette";
import { WOLF_REACTION_FRAGMENT, wolfReactionPoseIndex } from "../../core/src/scenes/WolfReactionVisuals";
import {
    ZENA_IDLE_SHARPEN_DURATIONS_MS,
    ZENA_IDLE_SHARPEN_INTERVAL_MS,
    ZENA_IDLE_WIND_FRAMES,
    ZENA_IDLE_WIND_SUBFRAMES,
} from "../../core/src/scenes/ZenaLabIdle";
import {
    CANNON_BALL_SIZE_MULTIPLIER,
    CANNON_FLIGHT_CANVAS_SCALE,
    CANNON_MUZZLE_DIAMETER_PX,
} from "../../core/src/scenes/TsarCannonImpact";
import {
    CANNON_GAS_LIFE_S,
    CANNON_GAS_PIVOT,
    CANNON_GAS_SIZE,
    cannonGasPlacement,
    type CannonGasKind,
} from "../../core/src/scenes/TsarCannonGas";
import {
    CANNON_SHOT_RELEASE_FRAME,
    cannonAttackPose,
    cannonShotOrigin,
    isCannonAttack,
} from "../../core/src/scenes/TsarCannonReactions";
import {
    GARGANTUAN_ROCK,
    ORC_AXE_RELEASE_ORIGINS,
    zenaSideThrowWidth,
} from "../../core/src/scenes/sandbox/rangedProjectileAssets";
import { duplicateIdleOffsetMs } from "../../core/src/settings/idleTiming";
import {
    BATTLEFIELD_CREATURE_FRAMING,
    DEFAULT_BATTLEFIELD_CREATURE_FRAMING,
} from "../../core/src/ui/battlefieldCreatureFraming";
import { resolveBattlefieldShadowTuningForBuild } from "../../core/src/ui/battlefieldShadowTuning";
import { idleTimeline } from "./idle-timeline";
import { actionShader, gradedIdle, walkShaders } from "./walk-shaders";

const atlasIndex: Record<string, Record<string, IAtlasAnimationMeta>> = generatedAtlases;
const actions = [
    "idle",
    "walk",
    "attack",
    "attack_up",
    "attack_down",
    "melee_attack",
    "melee_attack_up",
    "melee_attack_down",
    "hit",
    "death",
    "cast",
] as const;

const fileStem = (name: string, state: string) => `${name.toLowerCase().replaceAll(" ", "_")}_${state}`;
type AtlasSize = { width: number; height: number };
type AtlasRelease = AtlasSize & { releasePath: string };
const halfReleases: Record<string, AtlasRelease> = halfBodyAtlases.atlases;
const q93Releases: Record<string, AtlasRelease> = q93Atlases.atlases;
const isDeathAtlas = (key: string): boolean => /_death_atlas(?:_|$)/.test(key);

function webDeathAtlasSize(key: string, authored: AtlasSize): AtlasSize {
    const half = halfReleases[key];
    if (half && isPrebuiltHalfAtlasKey(key)) return half;
    // These sheets are shipped at half size and restored by the web loader for fixed-pixel slicing.
    if (half && halfTransportCandidateKeys().has(key)) return { width: half.width * 2, height: half.height * 2 };
    return isRuntimeHalvedAtlasKey(key)
        ? { width: Math.round(authored.width / 2), height: Math.round(authored.height / 2) }
        : authored;
}

const sameAtlasSize = (left: AtlasSize, right: AtlasSize): boolean =>
    left.width === right.width && left.height === right.height;
const atlasMetadata = new Map<string, { state: string; meta: IAtlasAnimationMeta }>();
const atlasPages = new Map<string, { width: number; height: number }>();
for (const registry of [atlasIndex, approvedAtlases]) {
    for (const [family, states] of Object.entries(registry)) {
        for (const [state, meta] of Object.entries(states)) {
            atlasMetadata.set(fileStem(family, state), { state, meta });
            for (const { imageKey, width, height } of meta.pages ?? []) {
                atlasPages.set(`${imageKey}.webp`, { width, height });
            }
        }
    }
}

function registeredAtlasSize(name: string): { width: number; height: number } | undefined {
    const page = atlasPages.get(name);
    if (page) return page;
    const stem = name.replace(/_atlas(?:_half|_quarter)?\.webp$/, "");
    const meta = atlasMetadata.get(stem)?.meta;
    if (!meta) return undefined;
    const divisor = name.endsWith("_quarter.webp") ? 4 : name.endsWith("_half.webp") ? 2 : 1;
    return { width: Math.round(meta.atlasWidth / divisor), height: Math.round(meta.atlasHeight / divisor) };
}

type ClipRegistration = { x: number; y: number; anchorX?: number; foot?: number };

function hasRegistration({ x, y, foot, anchorX }: ClipRegistration): boolean {
    return x !== 1 || y !== 1 || foot !== undefined || anchorX !== undefined;
}

const leprechaunIdleInset = { x: 0.125, y: 0.125, width: 0.75, height: 0.75 };

function projectileRelease(creature: string, action: string, meta?: IAtlasAnimationMeta) {
    if (action !== "attack" && action !== "attack_up" && action !== "attack_down") return {};
    if (creature !== "Tsar Cannon" && !usesAuthoredRangedRelease(creature)) return {};

    let origin = meta?.projectileOrigin as { x: number; y: number } | undefined;
    let releaseFrame = meta?.releaseFrameIndex;
    let width = meta?.frameWidth;
    let height = meta?.frameHeight;
    let length = meta?.projectileLength;
    if (creature === "Tsar Cannon") {
        // The web paints the cannon on a 1024px mechanical canvas outside the atlas registry.
        origin = cannonShotOrigin(action);
        releaseFrame = CANNON_SHOT_RELEASE_FRAME;
        width = height = 1024;
        // The flight frame includes the wake and transparent margins around the muzzle-sized ball.
        length = CANNON_MUZZLE_DIAMETER_PX * CANNON_BALL_SIZE_MULTIPLIER * CANNON_FLIGHT_CANVAS_SCALE;
    } else if (creature === "Monk") {
        const [x, y] = MONK_RANGED_FRAMES[action][MONK_ORB_RELEASE_FRAME - 1].orb;
        origin = { x, y };
    } else if (creature === "Orc") {
        origin = ORC_AXE_RELEASE_ORIGINS[action];
    } else if (creature === "Gargantuan") {
        const diameter = meta?.projectileDiameter;
        length = typeof diameter === "number" ? diameter : GARGANTUAN_ROCK.fallbackAuthoredDiameter;
    }
    if (!origin || !width || !height || typeof releaseFrame !== "number") return {};
    // These coordinates are authored against the whole cel, before atlas packing or downsampling.
    return {
        releaseFrame,
        projectileRelease: {
            x: origin.x / width,
            y: origin.y / height,
            aspect: width / height,
            length: typeof length === "number" ? length / width : undefined,
        },
    };
}

// The browser pins a muzzle-gas burst to the bore at the shot cel and a spark burst to the hull at a hit. Both cels
// are the 1024 px mechanical canvas: the 768 px cannon with a 128 px margin, which the browser adds as its pad.
// Positions and sizes are fractions of that canvas; the pivot is a fraction of the burst.
function cannonEngineGas(creature: string, action: string) {
    if (creature !== "Tsar Cannon") return {};
    const kind: CannonGasKind | undefined = action === "hit" ? "hit" : isCannonAttack(action) ? "shot" : undefined;
    if (!kind) return {};
    const frame = kind === "shot" ? CANNON_SHOT_RELEASE_FRAME : 0;
    const [canvas, margin] = cannonAttackPose("attack", frame);
    const { origin, angle } = cannonGasPlacement(kind, action, frame);
    return {
        engineGas: {
            kind: kind === "hit" ? 1 : 0,
            frame,
            x: (origin.x + margin) / canvas,
            y: (origin.y + margin) / canvas,
            angle,
            width: CANNON_GAS_SIZE.width / canvas,
            height: CANNON_GAS_SIZE.height / canvas,
            pivotX: CANNON_GAS_PIVOT[kind].x / CANNON_GAS_SIZE.width,
            pivotY: CANNON_GAS_PIVOT[kind].y / CANNON_GAS_SIZE.height,
            life: CANNON_GAS_LIFE_S[kind],
        },
    };
}

// These idles select their painted cels through a pager or shader rather than the main body sprite.
const separateIdleCels = new Set(["Abomination", "Arbalester", "Leprechaun", "Pikeman"]);

function efreetFoot(foot: number, height: number): number {
    return foot + (foot - EFREET_LAB_LOWER_FIRE_BASE_Y / height) * (1 / EFREET_FIGURE_SCALE - 1);
}

const walkRegistration: Record<string, ClipRegistration> = {
    Angel: { x: ANGEL_LAB_FLIGHT_CANVAS_SCALE, y: ANGEL_LAB_FLIGHT_CANVAS_SCALE, anchorX: ANGEL_LAB_FLIGHT_ANCHOR_X },
    Behemoth: { x: BEHEMOTH_LAB_WALK_SCALE_X, y: BEHEMOTH_LAB_WALK_SCALE_Y },
    "Black Dragon": {
        x: BLACK_DRAGON_LAB_FLIGHT_CANVAS_SCALE,
        y: BLACK_DRAGON_LAB_FLIGHT_CANVAS_SCALE,
        anchorX: BLACK_DRAGON_LAB_FLIGHT_ANCHOR_X,
    },
    "Frenzied Boar": { x: BOAR_LAB_WALK_SCALE_X, y: BOAR_LAB_WALK_SCALE_Y },
    Hydra: { x: HYDRA_LAB_WALK_WIDTH_SCALE, y: HYDRA_LAB_WALK_HEIGHT_SCALE, foot: HYDRA_LAB_WALK_FOOT_ANCHOR_Y },
    Hyena: { x: 1, y: HYENA_WALK_VISIBLE_HEIGHT_MULTIPLIER },
    "Magic Dragon": {
        x: MAGIC_DRAGON_LAB_FLIGHT_CANVAS_SCALE,
        y: MAGIC_DRAGON_LAB_FLIGHT_CANVAS_SCALE,
        anchorX: MAGIC_DRAGON_LAB_FLIGHT_ANCHOR_X,
    },
    Mantis: { x: MANTIS_LAB_WALK_SCALE, y: MANTIS_LAB_WALK_SCALE },
    Pegasus: { x: PEGASUS_FLIGHT_SCALE, y: PEGASUS_FLIGHT_SCALE, anchorX: PEGASUS_FLIGHT_ANCHOR_X },
    Squire: { x: SQUIRE_WALK_VISIBLE_SCALE_MULTIPLIER, y: SQUIRE_WALK_VISIBLE_SCALE_MULTIPLIER },
    Thunderbird: {
        x: THUNDERBIRD_LAB_FLIGHT_CANVAS_SCALE,
        y: THUNDERBIRD_LAB_FLIGHT_CANVAS_SCALE,
        anchorX: THUNDERBIRD_LAB_FLIGHT_ANCHOR_X,
    },
    Troll: { x: TROLL_LAB_WALK_SCALE_X, y: TROLL_LAB_WALK_SCALE_Y },
};

function actionRegistration(
    name: string,
    action: string,
    frame: number,
    foot: number,
    frameHeight: number,
): ClipRegistration {
    if (name === "Efreet") {
        return {
            x: EFREET_FIGURE_SCALE * EFREET_LAB_IDLE_SCALE_X,
            y: EFREET_FIGURE_SCALE * EFREET_LAB_IDLE_SCALE_Y,
            foot: efreetFoot(foot, frameHeight),
        };
    }
    if (action === "walk") return walkRegistration[name] ?? { x: 1, y: 1 };
    if (name === "Dryad" && isDryadRangedState(action)) {
        const pose = dryadRangedRegistration(action, frame);
        if (pose) return { x: 1, y: 1, anchorX: pose.anchorX, foot: pose.anchorY };
    }
    if (name === "Zena" && action === "attack") return { x: zenaSideThrowWidth(frame), y: 1 };
    if (name === "Pegasus" && action === "hit") {
        const y = pegasusCombatCanvasScale(name, action);
        return { x: y, y };
    }
    if (name === "Peasant") {
        const y = peasantActionScaleMultiplier(action, frame);
        if (action === "death") return { x: y, y, foot: peasantDeathAnchorY(foot, frame) };
        if (action.startsWith("attack"))
            return {
                x: y * peasantAttackHorizontalScaleMultiplier(action, frame),
                y,
                anchorX: peasantAttackAnchorX(action, frame),
            };
    }
    if (name === "Ogre Mage" && action === "death") return { x: 1, y: 1, foot: ogreMageDeathAnchorY(foot, frame) };
    if (name === "Squire") {
        const y = squireActionCanvasScale(action);
        return { x: y * (action === "death" ? SQUIRE_DEATH_HORIZONTAL_SCALE_MULTIPLIER : 1), y };
    }
    if (name === "Medusa" && (action === "hit" || action === "death")) {
        const y = medusaActionCanvasScale(name, action);
        return { x: y, y };
    }
    const scale = name === "Wandering Mage" ? ashMothActionScaleMultiplier(action, frame) : 1;
    const y = scale * nomadReactionCanvasScale(name, action) * trentActionCanvasScale(name, action);
    return { x: y, y };
}

function animationFamily(creature: string, action: string): string {
    if (creature === "Wandering Mage") return "Ash Moth";
    if (creature === "Scavenger" && action === "idle") return "Scavenger Homm";
    if (creature === "Scavenger" && action === "walk") return "Thief";
    if (creature === "Scavenger" && /^(attack|hit|death)/.test(action)) return "Scavenger Combat";
    return creature;
}

function webpDimensions(file: string): { width: number; height: number } {
    const header = Buffer.alloc(30);
    const descriptor = openSync(file, "r");
    try {
        readSync(descriptor, header, 0, header.length, 0);
    } finally {
        closeSync(descriptor);
    }
    switch (header.toString("ascii", 12, 16)) {
        case "VP8X":
            return { width: header.readUIntLE(24, 3) + 1, height: header.readUIntLE(27, 3) + 1 };
        case "VP8L": {
            const dimensions = header.readUInt32LE(21);
            return { width: (dimensions & 0x3fff) + 1, height: ((dimensions >>> 14) & 0x3fff) + 1 };
        }
        case "VP8 ":
            return { width: header.readUInt16LE(26) & 0x3fff, height: header.readUInt16LE(28) & 0x3fff };
        default:
            throw new Error(`Unrecognized WebP header in ${file}.`);
    }
}

async function bakeShaderAtlas(
    source: string,
    target: string,
    renderer: string,
    fragmentSource: string,
    uniforms: readonly Record<string, number | readonly number[]>[],
    tile = 256,
    samplers?: BoardProceduralIdle["samplers"],
    columns = 8,
) {
    const frameCount = uniforms.length;
    const rows = Math.ceil(frameCount / columns);
    const scratch = mkdtempSync(join(tmpdir(), "hoc-macos-shader-"));
    try {
        const shader = join(scratch, "body.frag");
        const frames = join(scratch, "frames.json");
        const png = join(scratch, "poses.png");
        // Pixi moves the output declaration into its WebGL compatibility preamble.
        const fragment = fragmentSource.slice(fragmentSource.indexOf("in vec2 vBodyCoord;"));
        const output = fragment.includes("out vec4 finalColor;") ? "" : "out vec4 finalColor;\n";
        const uv = fragment.includes("vTextureCoord") ? "in vec2 vTextureCoord;\n" : "";
        const samplerFiles = Object.fromEntries(
            Object.entries(samplers ?? {}).map(([key, { width, height, pixels }]) => {
                const path = join(scratch, `${key}.rgba`);
                writeFileSync(path, pixels);
                return [key, { path, width, height }];
            }),
        );
        writeFileSync(shader, "#version 150\n" + output + uv + fragment);
        writeFileSync(frames, JSON.stringify({ frames: uniforms, tile, samplers: samplerFiles }));
        const result = Bun.spawnSync([renderer, shader, source, png, String(columns), String(rows), frames], {
            stderr: "pipe",
        });
        if (result.exitCode !== 0) throw new Error("Could not render " + target + "\n" + result.stderr.toString());
        await sharp(png).webp({ quality: 92 }).toFile(target);
    } finally {
        rmSync(scratch, { recursive: true });
    }
    return { columns, rows, frameCount };
}

async function bundleBlackDragonFire(output: string, source: string, renderer: string) {
    const resource = "black_dragon_native_fire_atlas.webp";
    const start = BLACK_DRAGON_FIRE_START_MS / 1000;
    const end = BLACK_DRAGON_FIRE_END_MS / 1000;
    const sampleCount = Math.ceil((end - start) * 60);
    const canvasSize = 1.3;
    const canvasTop = -0.15;
    const fragment = `in vec2 vBodyCoord;
uniform float uTime, uFrame;
uniform sampler2D uFlame;
${BLACK_DRAGON_FIRE_MATERIAL}
void main() {
    vec2 uv = vBodyCoord * ${canvasSize} + vec2(0., ${canvasTop});
    vec4 fire = combustion(uv);
    vec4 smoke = coolingSmoke(uv);
    finalColor = fire + smoke * (1. - fire.a);
}`;
    const uniforms = Array.from({ length: sampleCount }, (_, index) => ({ uTime: 0.3 + index / sampleCount }));
    const atlas = await bakeShaderAtlas(
        source,
        join(output, "Atlases", resource),
        renderer,
        fragment,
        uniforms,
        320,
        undefined,
        6,
    );
    writeFileSync(
        join(output, "black-dragon-fire-breath.json"),
        JSON.stringify({
            resource,
            ...atlas,
            attackDuration: BLACK_DRAGON_ATTACK_DURATION_MS / 1000,
            start,
            end,
            mouths: BLACK_DRAGON_FIRE_MOUTHS,
            lengthCells: BLACK_DRAGON_FIRE_LENGTH_CELLS,
            widthCells: BLACK_DRAGON_FIRE_WIDTH_CELLS,
            canvasSize,
            canvasTop,
        }),
    );
}

function atlasFrameMatrix(frame: BoardAtlasFrame) {
    const { columns, rows, index } = frame;
    return [1 / columns, 0, 0, 0, 1 / rows, 0, (index % columns) / columns, Math.floor(index / columns) / rows, 1];
}

async function bakeWolfIdle(
    idle: BoardProceduralIdle,
    neutral: BoardAtlasFrame,
    source: string,
    atlases: string,
    renderer: string,
) {
    const frameSources: BoardAtlasFrame[] = [];
    const uInputMatrix = atlasFrameMatrix(neutral);
    const pageSize = 64;
    for (let start = 0; start < idle.uniforms.length; start += pageSize) {
        const resource = `wolf_web_idle_${start / pageSize}_atlas.webp`;
        const frames = idle.uniforms.slice(start, start + pageSize).map((uniforms) => ({ ...uniforms, uInputMatrix }));
        const { columns, rows, frameCount } = await bakeShaderAtlas(
            source,
            join(atlases, resource),
            renderer,
            idle.fragment,
            frames,
            384,
            idle.samplers,
        );
        for (let index = 0; index < frameCount; index++) frameSources.push({ resource, columns, rows, index });
    }
    return frameSources;
}

async function bakeWolfReaction(
    action: string,
    frames: BoardAtlasFrame[],
    source: string,
    atlases: string,
    renderer: string,
    tile = 384,
) {
    const painted = frames.flatMap((frame, index) => {
        const pose = wolfReactionPoseIndex(action, index);
        if (pose < 0) return [];
        const uniforms: Record<string, number | number[]> = {
            uInputMatrix: atlasFrameMatrix(frame),
            uMetalHighlightSlope: WOLF_REACTION_METAL_HIGHLIGHT_SLOPES[pose],
        };
        WOLF_REACTION_PALETTE[pose].forEach((patch, i) => {
            uniforms[`uRegion${i}`] = patch.slice(0, 4);
            uniforms[`uGain${i}`] = patch.slice(4);
        });
        return [{ index, uniforms }];
    });
    const resource = `wolf_web_${action}_atlas.webp`;
    const { columns, rows } = await bakeShaderAtlas(
        source,
        join(atlases, resource),
        renderer,
        WOLF_REACTION_FRAGMENT,
        painted.map(({ uniforms }) => uniforms),
        tile,
    );
    const corrected = frames.slice();
    painted.forEach(({ index }, cel) => {
        corrected[index] = { resource, columns, rows, index: cel };
    });
    return corrected;
}

export async function bundleAnimations(
    output: string,
    creatures: readonly string[],
    placementAudit?: string,
    shaderRenderer?: string,
): Promise<void> {
    if (!process.env.HOC_ANIMATIONS_LOC && !process.env.HOC_IMAGES_LOC) return;
    const location = resolveAnimationsOutputLocation(process.env);
    const images = process.env.HOC_IMAGES_LOC;
    const atlases = join(output, "Atlases");
    mkdirSync(atlases, { recursive: true });
    const files = new Map<string, AtlasSize & { path: string }>();
    const deathAtlasSizes = new Map<string, AtlasSize>();
    if (creatures.includes("Wolf Rider")) {
        // Older sheets share these filenames and dimensions but depict a different mount and facing.
        for (const action of ["hit", "death", "attack", "attack_up", "attack_down"] as const) {
            const key = `wolf_rider_${action}_atlas_quarter` as const;
            const pin = q93Atlases.atlases[key];
            const name = `${key}.webp`;
            const target = join(atlases, name);
            const candidates = [
                join(location, pin.releasePath.replace(/^animations\/output\//, "")),
                fileURLToPath(new URL(`../../core/images/${name}`, import.meta.url)),
                target,
                images && join(images, name),
                join(location, pin.sourcePath.replace(/^animations\/output\//, "")),
            ];
            let source: string | undefined;
            for (const candidate of candidates) {
                if (!candidate || !existsSync(candidate)) continue;
                let checksum: string;
                try {
                    checksum = createHash("sha256").update(readFileSync(candidate)).digest("hex");
                } catch (error) {
                    if ((error as NodeJS.ErrnoException).code === "EDEADLK") continue;
                    throw error;
                }
                if (checksum === pin.sha256) {
                    source = candidate;
                    break;
                }
                if (checksum === pin.sourceSha256) source ??= candidate;
            }
            if (!source) throw new Error(`Missing approved web atlas for Wolf Rider ${action}: ${name}`);
            if (source !== target) copyFileSync(source, target);
            files.set(name, { path: target, width: pin.width, height: pin.height });
        }
    }
    function locateAtlas(directory: string, name: string) {
        const cached = files.get(name);
        if (cached) return cached;
        const expected = registeredAtlasSize(name);
        const key = name.replace(/\.webp$/, "");
        const release = isDeathAtlas(key)
            ? ((isPrebuiltHalfAtlasKey(key) ? halfReleases[key] : undefined) ?? q93Releases[key])
            : undefined;
        const installed = isDeathAtlas(key) && fileURLToPath(new URL(`../../core/images/${name}`, import.meta.url));
        // Prefer the animation master to a same-named sheet in the images folder, as the web's
        // build:images does: it copies the images folder first and the animation atlases over it.
        // The images folder still holds older redraws, such as Satyr's hit and idle, at the same size.
        const candidates = [
            join(atlases, name),
            release && join(location, release.releasePath.replace(/^animations\/output\//, "")),
            join(directory, name),
            images && join(images, name),
            installed,
        ];
        for (const path of candidates) {
            if (!path || !existsSync(path)) continue;
            try {
                const size = webpDimensions(path);
                // A shared image can have the right filename while belonging to an older frame layout.
                if (expected && !sameAtlasSize(size, expected) && !(release && sameAtlasSize(size, release))) continue;
                const found = { path, ...size };
                files.set(name, found);
                return found;
            } catch (error) {
                // A file-provider placeholder may exist before its contents are available.
                if ((error as NodeJS.ErrnoException).code !== "EDEADLK") throw error;
            }
        }
        return undefined;
    }
    function copyFrom(directory: string, name: string): boolean {
        const target = join(atlases, name);
        if (existsSync(target)) {
            if (!files.has(name)) files.set(name, { path: target, ...webpDimensions(target) });
            return true;
        }
        const source = locateAtlas(directory, name);
        if (!source) return false;
        copyFileSync(source.path, target);
        return true;
    }
    async function copyDeathAtlas(name: string): Promise<void> {
        const source = files.get(name)!;
        const size = deathAtlasSizes.get(name) ?? source;
        const target = join(atlases, name);
        if (sameAtlasSize(source, size)) {
            if (source.path !== target) copyFileSync(source.path, target);
        } else {
            // The browser resamples some masters during decoding. Do that once in the Mac bundle.
            const resized = await sharp(source.path)
                .resize(size.width, size.height, { fit: "fill" })
                .webp({ lossless: true })
                .toBuffer();
            writeFileSync(target, resized);
        }
        files.set(name, { path: target, width: size.width, height: size.height });
    }
    const references = boardAnimationReferences(
        creatures,
        actions,
        (key) => {
            const stem = key.replace(/_atlas(?:_half|_quarter)?$/, "");
            const name = `${key}.webp`;
            const installed = fileURLToPath(new URL(name, new URL("../../core/images/", import.meta.url)));
            let bundled = locateAtlas(join(location, stem, "atlas"), name);
            if (!bundled && existsSync(installed)) {
                const live = { path: installed, ...webpDimensions(installed) };
                files.set(name, live);
                bundled = live;
            }
            const authored = registeredAtlasSize(name) ?? bundled;
            if (!authored || !isDeathAtlas(key)) return authored;
            const size = webDeathAtlasSize(key, authored);
            deathAtlasSizes.set(name, size);
            return size;
        },
        Boolean(placementAudit),
        Boolean(shaderRenderer),
    );
    const clips: Record<string, Record<string, object>> = {};
    const framing = Object.fromEntries(
        creatures.map((name) => {
            const profile = refreshedBoardVisualProfileForUnit(name);
            const editor = BATTLEFIELD_CREATURE_FRAMING[name] ?? DEFAULT_BATTLEFIELD_CREATURE_FRAMING;
            const idle = references.get(name)?.idle;
            const standing = idle?.standingPlacement;
            const shadow = resolveBattlefieldShadowTuningForBuild(name, true);
            if (standing) shadow.contactShadowVisible = standing.contactVisible;
            const mask = standing?.idleShadow;
            // A procedural standing effect animates the figure while its cast shadow uses a still cel.
            const idleShadow =
                mask &&
                (idle?.frames.length === 1 ||
                    idle?.proceduralIdle?.atlasFrame ||
                    (mask.frame.columns === 1 && mask.frame.rows === 1))
                    ? mask
                    : undefined;
            if (idleShadow) {
                const resource = idleShadow.frame.resource;
                const stem = resource.replace(/_atlas(?:_half|_quarter)?\.webp$/, "");
                if (!copyFrom(join(location, stem, "atlas"), resource)) {
                    throw new Error("Missing the web standing shadow mask for " + name);
                }
            }
            return [
                name,
                {
                    ...editor,
                    heightCells: name === "Scavenger" ? SCAVENGER_BOARD_MODEL_HEIGHT_CELLS : profile.heightCells,
                    widthScale: profile.widthScale,
                    squareScale: battlefieldCreatureScaleMultiplier(name, 2, 2),
                    offsetXCells: standing?.offsetXCells ?? editor.offsetXCells + profile.offsetXCells,
                    offsetYCells: standing?.offsetYCells ?? editor.offsetYCells,
                    tallOffsetYCells: profile.offsetYCells ?? 0,
                    groundDeltaYCells: standing?.groundDeltaYCells,
                    standingFootprintWidth: standing?.width,
                    standingFootprintHeight: standing?.height,
                    flagHead: standing?.flagHead,
                    idleShadowFootDelta:
                        standing && idle?.idleFraming ? standing.shadowFoot - idle.idleFraming.foot : 0,
                    shadow,
                    idleShadow,
                },
            ];
        }),
    );
    if (placementAudit) {
        writeFileSync(
            placementAudit,
            JSON.stringify(
                Object.fromEntries(
                    creatures.map((name) => {
                        const reference = references.get(name);
                        const idle = reference?.idle;
                        if (!idle?.placementCases?.length || !idle.standingPlacement) {
                            throw new Error("Missing the web placement reference for " + name);
                        }
                        return [
                            name,
                            {
                                cases: idle.placementCases,
                                flagAnimation: idle.flagAnimation,
                                standing: idle.standingPlacement,
                                walk: reference?.walk?.walkReference,
                                death: reference?.death && {
                                    holdsMs: reference.death.holdsMs,
                                    framing: reference.death.reactionFraming,
                                },
                                hit: reference?.hit?.reactionFraming && {
                                    holdsMs: reference.hit.holdsMs,
                                    framing: reference.hit.reactionFraming,
                                },
                                canvasInset: name === "Leprechaun" ? leprechaunIdleInset : undefined,
                            },
                        ];
                    }),
                ),
            ),
        );
    }
    writeFileSync(
        join(output, "creature-framing.json"),
        JSON.stringify({
            creatures: framing,
            topRowScale: BATTLEFIELD_TOP_ROW_CREATURE_SCALE,
            standardFootLine: battlefieldFootLineOffsetCells(1),
            tallFootLine: battlefieldFootLineOffsetCells(2),
            duplicateIdleSpacingMs: duplicateIdleOffsetMs(1),
        }),
    );
    const fps = 60;
    const poses = Math.ceil((FAIRY_LAB_IDLE_CYCLE_MS * fps) / 1000);
    const sampleFairyMotion = (start: number) =>
        Array.from({ length: poses }, (_, i) => fairyIdleMotion(start + (i * 1000) / fps));
    writeFileSync(
        join(output, "fairy-idle.json"),
        JSON.stringify({
            fps,
            cycleMs: FAIRY_LAB_IDLE_CYCLE_MS,
            initial: sampleFairyMotion(0),
            repeating: sampleFairyMotion(FAIRY_LAB_IDLE_CYCLE_MS),
            hair: FAIRY_IDLE_GESTURE_HAIR_GAINS,
        }),
    );
    writeFileSync(
        join(output, "leprechaun-cloth.json"),
        JSON.stringify({
            targetHue: LEPRECHAUN_CLOTH_TARGET.hue,
            idle: { grade: LEPRECHAUN_IDLE_CLOTH_GRADE, tails: LEPRECHAUN_IDLE_HUE_TAILS },
            walk: LEPRECHAUN_CLOTH_GRADES.map((grade, index) => ({
                grade,
                tails: LEPRECHAUN_WALK_HUE_TAILS[index],
            })),
        }),
    );
    for (const creature of creatures) {
        const idlePause = atlasIndex[`${creature} Lab`]?.idle?.cycleEndPauseMs;
        const idlePauseMs = typeof idlePause === "number" ? idlePause : undefined;
        const animations: Record<string, object> = {};
        const reference = references.get(creature);
        const neutral = reference?.idle?.standingPlacement;
        const neutralCanvas = reference?.idle?.idleFraming;
        const neutralRegistration = (
            aspect: number,
            inset?: typeof leprechaunIdleInset,
        ): ClipRegistration | undefined => {
            if (!neutral || !neutralCanvas || creature === "Arbalester" || creature === "Wolf") return undefined;
            const profile = framing[creature];
            const height = profile.heightCells * (neutralCanvas.square ? profile.squareScale : 1);
            return {
                x: neutral.widthCells / ((inset?.width ?? 1) * aspect * height * profile.scaleX * profile.widthScale),
                y: neutral.heightCells / ((inset?.height ?? 1) * height * profile.scaleY),
                anchorX: (inset?.x ?? 0) + neutralCanvas.anchorX * (inset?.width ?? 1),
                foot: (inset?.y ?? 0) + neutralCanvas.foot * (inset?.height ?? 1),
            };
        };
        const webSheets = approvedAnimationAssetKeysForUnit(creature).flatMap((imageKey) => {
            const stem = imageKey.replace(/_atlas(?:_half|_quarter)?$/, "");
            const entry = atlasMetadata.get(stem);
            return entry ? [{ stem, imageKey, ...entry }] : [];
        });
        for (const action of actions) {
            const board = reference?.[action];
            if (action === "idle" && board?.proceduralIdle && shaderRenderer) {
                const idle = board.proceduralIdle;
                const source = files.get(idle.source);
                if (!source) throw new Error("Missing the Web idle artwork for " + creature);
                const frameDuration = idle.durationMs / 1000 / idle.uniforms.length;
                if (idle.atlasFrame) {
                    const frameSources = await bakeWolfIdle(
                        idle,
                        idle.atlasFrame,
                        source.path,
                        atlases,
                        shaderRenderer,
                    );
                    animations.idle = {
                        frameSources,
                        frameCount: frameSources.length,
                        frameDuration,
                        footAnchor: board.footAnchorY,
                    };
                    continue;
                }
                const resource = fileStem(creature, "web_idle_atlas.webp");
                // The browser grades the deformed idle afterwards, as a separate filter the capture leaves out.
                const program = gradedIdle(creature, idle.fragment, idle.uniforms) ?? idle;
                const clip = await bakeShaderAtlas(
                    source.path,
                    join(atlases, resource),
                    shaderRenderer,
                    program.fragment,
                    program.uniforms,
                );
                animations.idle = {
                    resource,
                    ...clip,
                    frameDuration,
                    footAnchor: board.footAnchorY,
                    browserIdleFraming: true,
                    registration: Array.from({ length: clip.frameCount }, () => neutralRegistration(1)),
                };
                continue;
            }
            if (creature === "Goblin Knight" && action === "idle") {
                // Pixi selects the sword gesture in a shader, outside the board's body clip.
                const directory = join(location, "goblin_knight_etch", "atlas");
                const resource = "goblin_knight_etch_atlas.webp";
                const columns = 4;
                const rows = 3;
                const atlas = locateAtlas(directory, resource);
                if (atlas?.width !== columns * 768 || atlas.height !== rows * 768 || !copyFrom(directory, resource)) {
                    throw new Error(`Missing the Goblin Knight idle gesture (${resource}).`);
                }
                const gesture = GOBLIN_ETCH_BLADE_POSES.map((_, index) => ({ resource, columns, rows, index }));
                const frameSources = [neutral?.frame ?? gesture[0], ...gesture];
                animations.idle = {
                    frameSources,
                    frameCount: frameSources.length,
                    frameDuration: GOBLIN_ETCH_FRAME_MS / 1000,
                    durations: [
                        GOBLIN_ETCH_START_MS,
                        ...gesture.map(() => GOBLIN_ETCH_FRAME_MS),
                        GOBLIN_ETCH_CYCLE_MS - GOBLIN_ETCH_START_MS - gesture.length * GOBLIN_ETCH_FRAME_MS,
                    ],
                    sequence: [...frameSources.map((_, index) => index), 0],
                    footAnchor: 732 / 768,
                    browserIdleFraming: true,
                    registration: frameSources.map(() => neutralRegistration(1)),
                };
                continue;
            }
            const idleWind =
                creature === "Zena" && action === "idle"
                    ? {
                          speed: FLAG_WAVE_SPEED,
                          windFrames: ZENA_IDLE_WIND_FRAMES,
                          gestureIntervalMs: ZENA_IDLE_SHARPEN_INTERVAL_MS,
                          gestureHoldsMs: ZENA_IDLE_SHARPEN_DURATIONS_MS,
                          subframes: ZENA_IDLE_WIND_SUBFRAMES,
                      }
                    : undefined;
            // The renderer can reference a frame beyond the available pixels when its dimensions
            // came from a reduced atlas. Use the asset's registered grid for those clips.
            const usableBoardFrames = board?.frames.every(
                ({ resource, columns, rows, index }) => files.has(resource) && index >= 0 && index < columns * rows,
            );
            const reaction = board?.reactionFraming;
            const death = action === "death" ? reaction : undefined;
            if ((action === "death" || reaction) && board && !usableBoardFrames) {
                throw new Error(`Missing the approved web ${action} atlas for ${creature}.`);
            }
            const usesSeparateIdle = action === "idle" && separateIdleCels.has(creature);
            // The browser paints several idles with shaders over a single body cel. Keep their native
            // animated atlas until the corresponding shader is available, as it is for Nightmare.
            const usesIdleFallback = action === "idle" && board?.frames.length === 1 && creature !== "Nightmare";
            if (board?.frames.length && usableBoardFrames && !usesSeparateIdle && !usesIdleFallback) {
                for (const name of new Set(board.frames.map(({ resource }) => resource))) {
                    if (death) {
                        await copyDeathAtlas(name);
                    } else {
                        const stem = name.replace(/_atlas(?:_half|_quarter)?\.webp$/, "");
                        copyFrom(join(location, stem, "atlas"), name);
                    }
                }
                const timeline =
                    action === "idle" && board.frames.length > 1
                        ? idleTimeline(creature, board.holdsMs, idlePauseMs)
                        : { durations: board.holdsMs };
                const footAnchor = board.footAnchorY;
                const idleFraming = creature === "Wolf" ? undefined : board.idleFraming;
                const canvas = idleFraming ?? board.actionScale;
                const profile = framing[creature];
                const registerCanvas = (pose: NonNullable<typeof canvas>): ClipRegistration => {
                    const height = profile.heightCells * (pose.square ? profile.squareScale : 1);
                    return {
                        x: pose.xCells / (height * profile.scaleX * profile.widthScale),
                        y: pose.yCells / (height * profile.scaleY),
                    };
                };
                const canvasRegistration = canvas && registerCanvas(canvas);
                const idleRegistration = idleFraming &&
                    canvasRegistration && {
                        ...canvasRegistration,
                        anchorX: idleFraming.anchorX,
                        foot: idleFraming.foot,
                    };
                const sourceMeta = board.frames
                    .map(
                        ({ resource }) =>
                            atlasMetadata.get(resource.replace(/_atlas(?:_half|_quarter)?\.webp$/, ""))?.meta,
                    )
                    .find((meta) => meta?.frameCount === board.frames.length);
                const authoredRegistration = board.frames.map(
                    (source, frame) =>
                        idleRegistration ??
                        actionRegistration(
                            creature,
                            action,
                            frame,
                            footAnchor,
                            files.get(source.resource)!.height / source.rows / (source.trim?.height ?? 1),
                        ),
                );
                // Existing sole and per-frame registrations take precedence over a clip-wide scale.
                const walk = board.walkReference;
                const registration = reaction
                    ? reaction.map((pose) => ({ ...registerCanvas(pose), anchorX: pose.anchorX, foot: pose.foot }))
                    : walk
                      ? walk.framing.map((pose, index) =>
                            pose
                                ? { ...registerCanvas(pose), anchorX: pose.anchorX, foot: pose.foot }
                                : authoredRegistration[index],
                        )
                      : board.actionScale &&
                          canvasRegistration &&
                          creature !== "Wolf" &&
                          creature !== "Arbalester" &&
                          !authoredRegistration.some(hasRegistration)
                        ? board.frames.map(() => canvasRegistration)
                        : authoredRegistration;
                // TrollLabAttackVisuals grows each redrawn middle melee pose about the ground anchor, so the whole
                // body keeps the idle's size.
                if (creature === "Troll") {
                    registration.forEach((pose, frame) => {
                        const scale = trollAttackBodyScale(action, frame);
                        if (scale !== 1) registration[frame] = { ...pose, x: pose.x * scale, y: pose.y * scale };
                    });
                }
                const walkShader =
                    (action === "walk" ? walkShaders[creature] : undefined) ?? actionShader(creature, action);
                let frameSources = board.frames;
                if (shaderRenderer && walkShader) {
                    frameSources = board.frames.slice();
                    const pages = Map.groupBy(board.frames.keys(), (index) => board.frames[index].resource);
                    for (const [source, indices] of pages) {
                        const resource = source.replace(/\.webp$/, `_native_${action}.webp`);
                        const input = files.get(source)!;
                        const frame = board.frames[indices[0]];
                        const tile = Math.min(768, input.width / frame.columns, input.height / frame.rows);
                        const uniforms = indices.map((index) => ({
                            ...walkShader.uniforms(index),
                            uInputMatrix: atlasFrameMatrix(board.frames[index]),
                        }));
                        const { columns, rows } = await bakeShaderAtlas(
                            input.path,
                            join(atlases, resource),
                            shaderRenderer,
                            walkShader.fragment,
                            uniforms,
                            tile,
                            undefined,
                            frame.columns,
                        );
                        indices.forEach((index, pageIndex) => {
                            frameSources[index] = { ...board.frames[index], resource, columns, rows, index: pageIndex };
                        });
                    }
                } else if (creature === "Wolf" && shaderRenderer && (action === "hit" || action === "death")) {
                    frameSources = await bakeWolfReaction(
                        action,
                        board.frames,
                        files.get(board.frames[0].resource)!.path,
                        atlases,
                        shaderRenderer,
                        death?.[0]?.pixelWidth,
                    );
                }
                if (death) {
                    const maxima = new Map<string, number>();
                    frameSources = frameSources.map((source) => {
                        let maxDimension = maxima.get(source.resource);
                        if (maxDimension === undefined) {
                            const { width, height } =
                                files.get(source.resource) ?? webpDimensions(join(atlases, source.resource));
                            maxDimension = Math.max(width, height);
                            maxima.set(source.resource, maxDimension);
                        }
                        return { ...source, maxDimension };
                    });
                }
                animations[action] = {
                    frameSources,
                    frameCount: board.frames.length,
                    frameDuration: timeline.durations[0] / 1000,
                    ...timeline,
                    idleWind,
                    footAnchor,
                    walk: board.walk && {
                        ...board.walk,
                        introHoldsMs: walk?.introHoldsMs,
                        landing: walk?.landing,
                    },
                    impactFrame: sourceMeta?.impactFrameIndex,
                    releaseFrame: sourceMeta?.releaseFrameIndex,
                    ...projectileRelease(creature, action, sourceMeta),
                    ...cannonEngineGas(creature, action),
                    browserIdleFraming: idleRegistration ? true : undefined,
                    browserDeathFraming: death ? true : undefined,
                    browserHitFraming: action === "hit" && reaction ? true : undefined,
                    browserWalkFraming: action === "walk" && walk ? true : undefined,
                    registration,
                };
                continue;
            }
            let webState = resolveAnimationAtlasState(creature, action);
            if (creature === "Efreet" && action === "walk") webState = "idle";
            const preferred = webSheets.find(({ state }) => state === webState);
            const family =
                creature === "Tsar Cannon" && action === "idle"
                    ? "Tsar Cannon Lab"
                    : animationFamily(creature, webState);
            const fallback = fileStem(family, webState);
            const base = atlasMetadata.get(fallback);
            const usePagedArbalester = creature === "Arbalester" && action === "idle" && base?.meta.pages;
            const candidate = usePagedArbalester ? undefined : preferred;
            const stem = candidate?.stem ?? fallback;
            const meta = candidate?.meta ?? base?.meta;
            if (!meta || meta.frameCount <= 0) continue;

            const sourceDirectory = join(location, stem, "atlas");
            const retina = creature === "Arbalester";
            const pages = meta.pages;
            let resource: string | undefined;
            if (pages?.length) {
                for (const page of pages) {
                    const name = `${page.imageKey}.webp`;
                    if (!copyFrom(sourceDirectory, name)) {
                        throw new Error(`Missing ${name} in the configured animation and image directories.`);
                    }
                }
            } else {
                if (meta.frameCount > meta.layout.cols * meta.layout.rows) continue;
                const variants = retina ? ["_half", "", "_quarter"] : ["_quarter", "_half", ""];
                const files = variants.map((suffix) => `${stem}_atlas${suffix}.webp`);
                if (candidate) files.unshift(`${candidate.imageKey}.webp`);
                resource = files.find((name) => copyFrom(sourceDirectory, name));
                if (!resource) continue;
            }
            const footAnchor = tallBoardModelFootAnchorY(creature, action, meta);
            const frameHeight = resource ? files.get(resource)!.height / meta.layout.rows : meta.frameHeight;
            // The web's idle shader maps the padded atlas cel onto the original standing sprite.
            // Draw the whole cel at the same scale per authored pixel on Mac.
            const paddedIdleScale =
                stem === "leprechaun_lab_idle"
                    ? meta.frameHeight / approvedAtlases.Leprechaun.idle.frameHeight
                    : undefined;
            const imageSize = resource ? files.get(resource) : undefined;
            const aspect = imageSize
                ? (imageSize.width * meta.layout.rows) / (imageSize.height * meta.layout.cols)
                : meta.frameWidth / meta.frameHeight;
            const idleRegistration =
                action === "idle"
                    ? neutralRegistration(aspect, paddedIdleScale === undefined ? undefined : leprechaunIdleInset)
                    : undefined;
            const registration = Array.from(
                { length: meta.frameCount },
                (_, frame) => idleRegistration ?? actionRegistration(creature, action, frame, footAnchor, frameHeight),
            );
            const durations =
                creature === "Wolf" && action === "idle"
                    ? meta.frameDurationsMs?.map((duration) => duration / 1.3)
                    : meta.frameDurationsMs;
            const timeline = usesSeparateIdle
                ? idleTimeline(
                      creature,
                      durations ?? Array(meta.frameCount).fill(meta.frameDurationSec * 1000),
                      idlePauseMs,
                  )
                : { durations };
            animations[action] = {
                resource,
                columns: meta.layout.cols,
                rows: meta.layout.rows,
                frameCount: meta.frameCount,
                frameDuration: meta.frameDurationSec,
                ...timeline,
                idleWind,
                footAnchor,
                browserIdleFraming: idleRegistration ? true : undefined,
                impactFrame: typeof meta.impactFrameIndex === "number" ? meta.impactFrameIndex : undefined,
                releaseFrame: typeof meta.releaseFrameIndex === "number" ? meta.releaseFrameIndex : undefined,
                ...projectileRelease(creature, action, meta),
                ...cannonEngineGas(creature, action),
                registration: registration.some(hasRegistration) ? registration : undefined,
                pages: pages?.map(({ imageKey, firstFrame, frameCount, cols, rows }) => ({
                    resource: `${imageKey}.webp`,
                    firstFrame,
                    frameCount,
                    columns: cols,
                    rows,
                })),
            };
        }
        if (!animations.idle || !animations.walk || (!animations.attack && !animations.melee_attack)) {
            throw new Error(`The idle, walk, and attack atlases for ${creature} are incomplete under ${location}.`);
        }
        clips[creature] = animations;
    }
    if (shaderRenderer && creatures.includes("Black Dragon")) {
        const source = locateAtlas(location, "black_dragon_fire_breath_v1.webp");
        if (!source) throw new Error("Missing the Black Dragon Fire Breath atlas.");
        await bundleBlackDragonFire(output, source.path, shaderRenderer);
    }
    writeFileSync(join(output, "animations.json"), JSON.stringify(clips));
}
