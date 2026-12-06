import { CRUSADER_FIRE_FRAGMENT, crusaderFirePose } from "../../core/src/scenes/CrusaderLabIdle";
import { isCrusaderAttack } from "../../core/src/scenes/CrusaderLabAttack";
import { EFREET_FIRE_GLSL, efreetFireUniforms } from "../../core/src/scenes/EfreetLabIdleFire";
import {
    GOBLIN_ETCH_CONTACTS,
    GOBLIN_IDLE_FRAGMENT,
    goblinKnightIdleUniforms,
} from "../../core/src/scenes/GoblinKnightIdleVisuals";
import { GOBLIN_ACTION_FRAGMENT, goblinActionUniforms } from "../../core/src/scenes/GoblinKnightPalette";
import { DRYAD_IDLE_COLOR_MATRIX } from "../../core/src/scenes/DryadIdlePalette";
import { hydraCrestAnchor, hydraCrestFirePhase } from "../../core/src/scenes/HydraCrestFire";
import { HYDRA_TAIL_GLSL, HYDRA_TAIL_WAVE_SPEED } from "../../core/src/scenes/HydraIdleTail";
import { MONK_IDLE_FRAGMENT, monkIdleUniforms } from "../../core/src/scenes/MonkLabIdleVisuals";
import { SCAVENGER_HIT_COLOR_GAINS, SCAVENGER_IDLE_COLOR_GAINS } from "../../core/src/scenes/ScavengerIdleColorFilter";

// The browser's per-creature body filters (fire, ice, glows and palettes) as the Mac runs them on each cel. The
// bundler writes each program's fragment and extra textures to body-shaders.json; this module's `bodyShade`, bundled
// into body-shaders.js, runs in the app's JavaScriptCore and returns the uniforms the browser would set for a cel,
// from the same functions the browser's filters call.

export type BodyUniforms = Record<string, number | readonly number[]>;
/** A texture besides the cel: a bundled atlas, a runtime image, or a sheet from the animations output. */
export type BodySampler = { file: string; from: "atlases" | "images" | { animation: string } };
export type BodyProgram = { fragment: string; samplers?: Record<string, BodySampler> };

// Pixi's ColorMatrixFilter at full strength: the matrix applies to straight colour, without clamping.
const COLOR_MATRIX_FRAGMENT = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float uColorMatrix[20];
void main() {
    vec4 color = texture(uTexture, vTextureCoord);
    if (color.a > 0.0) color.rgb /= color.a;
    vec4 result;
    for (int row = 0; row < 4; row++) {
        result[row] = uColorMatrix[row * 5] * color.r + uColorMatrix[row * 5 + 1] * color.g
            + uColorMatrix[row * 5 + 2] * color.b + uColorMatrix[row * 5 + 3] * color.a + uColorMatrix[row * 5 + 4];
    }
    finalColor = vec4(result.rgb * result.a, result.a);
}`;

// HydraIdleTailVisuals' travelling tail wave on the idle, and HydraCrestFireVisuals' two cross-faded flame cels,
// drawn additively at 70% over the crest of the idle and walk. The browser adds the flames to whatever lies below;
// over the body that is exact, and beyond it the flame keeps its own brightness as coverage.
const HYDRA_FRAGMENT = /* glsl */ `
in vec2 vBodyCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uFire;
uniform float uPhase;
uniform float uTail;
uniform vec2 uCrest;
uniform vec2 uFireFrames;
uniform float uFireBlend;
${HYDRA_TAIL_GLSL}
vec4 flame(float index, vec2 uv) {
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec4(0.0);
    return texture(uFire, (vec2(mod(index, 4.0), floor(index / 4.0)) + uv) / 4.0);
}
void main() {
    vec2 destination = vBodyCoord * 768.0;
    vec2 source = destination;
    if (uTail > 0.5) {
        for (int i = 0; i < 8; i++) source = destination - hydraTailOffset(source);
    }
    vec4 body = texture(uTexture, clamp(source / 768.0, vec2(0.0), vec2(1.0)));
    // The flame sprite is anchored at (0.5, 0.88) on the crest, 92 by 88 canvas pixels, turned by -0.32 rad.
    vec2 d = destination - uCrest;
    vec2 local = vec2(cos(0.32) * d.x - sin(0.32) * d.y, sin(0.32) * d.x + cos(0.32) * d.y);
    vec2 uv = local / vec2(92.0, 88.0) + vec2(0.5, 0.88);
    vec4 fire = 0.7 * mix(flame(uFireFrames.x, uv), flame(uFireFrames.y, uv), uFireBlend);
    vec3 rgb = min(body.rgb + fire.rgb, vec3(1.0));
    finalColor = vec4(rgb, max(body.a, max(rgb.r, max(rgb.g, rgb.b))));
}`;

export const bodyPrograms = {
    crusaderFire: { fragment: CRUSADER_FIRE_FRAGMENT },
    goblinAction: {
        fragment: GOBLIN_ACTION_FRAGMENT,
        samplers: { uNeutral: { file: "goblin_knight_etch_atlas.webp", from: "atlases" } },
    },
    goblinIdle: {
        fragment: GOBLIN_IDLE_FRAGMENT,
        samplers: {
            uAtlas: { file: "goblin_knight_etch_atlas.webp", from: "atlases" },
            uFissure: { file: "goblin_knight_ice_fissure_v2.webp", from: "images" },
        },
    },
    efreetFire: { fragment: EFREET_FIRE_GLSL },
    monk: {
        fragment: MONK_IDLE_FRAGMENT,
        samplers: { uCanonical: { file: "monk_battlefield_side_right_distance_readable_v1.webp", from: "images" } },
    },
    colorMatrix: { fragment: COLOR_MATRIX_FRAGMENT },
    hydra: {
        fragment: HYDRA_FRAGMENT,
        samplers: { uFire: { file: "hydra_lab_crest_fire_atlas.webp", from: { animation: "hydra_lab_crest_fire" } } },
    },
} satisfies Record<string, BodyProgram>;

type ProgramName = keyof typeof bodyPrograms;
type Shade = { program: ProgramName; uniforms: BodyUniforms };
/** A cel's filter: the clip key, its frame, the creature's idle age and the battle clock, in milliseconds. */
type Creature = (key: string, frame: number, idleMs: number, nowMs: number) => Shade | undefined;

// Browser clocks run from page load. An hour's wrap keeps single-precision noise smooth.
const seconds = (ms: number) => (ms % 3_600_000) / 1000;

/** A ColorMatrixFilter matrix that scales each channel. */
const gains = ([r, g, b]: readonly number[]) => [r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0];

/** Canvas sizes of the Efreet Lab sheets the browser plays: the walk floats on the idle cels. */
const EFREET_SHEETS: Record<string, readonly [number, number]> = {
    idle: [512, 768],
    walk: [512, 768],
    hit: [512, 768],
    cast: [768, 768],
    melee_attack: [768, 768],
    melee_attack_up: [768, 768],
    melee_attack_down: [768, 768],
};
const EFREET_WALK_FRAMES = 12;
const GOBLIN_ACTIONS = new Set(["walk", "hit", "death", "melee_attack", "melee_attack_up", "melee_attack_down"]);
const MONK_ACTIONS = new Set([
    "idle",
    "walk",
    "hit",
    "death",
    "attack",
    "attack_up",
    "attack_down",
    "melee_attack",
    "melee_attack_up",
    "melee_attack_down",
]);

export const bodyCreatures: Record<string, Creature> = {
    // CrusaderLabIdle: the flaming blade and eye slit follow every walk, hit and melee pose. The idle is baked whole.
    Crusader: (key, frame, _idle, now) => {
        const pose =
            key === "walk"
                ? crusaderFirePose(frame)
                : key === "hit"
                  ? crusaderFirePose(-1, frame)
                  : isCrusaderAttack(key)
                    ? crusaderFirePose(-1, -1, key, frame)
                    : undefined;
        return (
            pose && {
                program: "crusaderFire",
                uniforms: {
                    uTime: seconds(now),
                    uStrength: 1,
                    uEffectAlpha: 1,
                    uIdle: pose.idleDeformation,
                    uAttack: pose.attack,
                    uEyes: pose.eyesEnabled,
                    uEye: pose.eye,
                    uCanvasSize: pose.canvasSize,
                    uBlade: pose.blade,
                },
            }
        );
    },
    // GoblinKnightPalette and GoblinKnightIdleVisuals: the palette with the ice glow round the blade in motion, and
    // the idle's sway, cape, palette, glow and floor fissure. Reactions other than death borrow the idle's blade and
    // boots from the gesture sheet's first cel.
    "Goblin Knight": (key, frame, idle, now) => {
        if (key === "idle") {
            return {
                program: "goblinIdle",
                uniforms: {
                    ...goblinKnightIdleUniforms(idle, true, true),
                    uTintAlpha: [1, 1, 1, 1],
                    uContacts01: GOBLIN_ETCH_CONTACTS.slice(0, 2).flat(),
                    uContacts23: GOBLIN_ETCH_CONTACTS.slice(2, 4).flat(),
                },
            };
        }
        if (!GOBLIN_ACTIONS.has(key)) return undefined;
        const reaction = key === "walk" ? undefined : key;
        return {
            program: "goblinAction",
            uniforms: {
                ...goblinActionUniforms(!!reaction, reaction, frame, !!reaction && reaction !== "death"),
                uTime: seconds(now),
            },
        };
    },
    // EfreetLabIdleFire: hand and lower-body fire with the hair and skirt wind at rest, floating, hit, casting and in
    // melee. Its eased movement strength settles at 1 while it moves; the wind phase advances one cycle per gait loop.
    Efreet: (key, frame, _idle, now) => {
        const sheet = EFREET_SHEETS[key];
        if (!sheet) return undefined;
        const moving = key === "walk";
        const [width, height] = sheet;
        return {
            program: "efreetFire",
            uniforms: {
                ...efreetFireUniforms(frame, moving, !moving && key !== "idle", key),
                uTime: seconds(now),
                uMoving: moving ? 1 : 0,
                uWindPhase: moving ? (2 * Math.PI * frame) / EFREET_WALK_FRAMES : 0,
                uAlpha: 1,
                uPoseFrame: [0, 0, 1, 1],
                uPoseSize: [width, height],
                uCanvasOffset: [(width - 512) / 2, (height - 768) / 2],
            },
        };
    },
    // MonkLabIdleVisuals: the orb's glow, the robe and gold grade, the hood's nod and the reactions' fit.
    Monk: (key, frame, idle) =>
        MONK_ACTIONS.has(key)
            ? {
                  program: "monk",
                  uniforms: {
                      ...monkIdleUniforms(idle, frame, key === "idle" ? undefined : key),
                      uTintAlpha: [1, 1, 1, 1],
                  },
              }
            : undefined,
    // DryadIdlePalette: one grade fitted to the walking frames, on the painted idle.
    Dryad: (key) =>
        key === "idle"
            ? { program: "colorMatrix", uniforms: { uColorMatrix: [...DRYAD_IDLE_COLOR_MATRIX] } }
            : undefined,
    // ScavengerIdleColorFilter: the idle matches the combat sheets' palette; each hit frame is capped at the idle's.
    Scavenger: (key, frame) => {
        const grade =
            key === "idle" ? SCAVENGER_IDLE_COLOR_GAINS : key === "hit" ? SCAVENGER_HIT_COLOR_GAINS[frame] : undefined;
        return grade && { program: "colorMatrix", uniforms: { uColorMatrix: gains(grade) } };
    },
    // HydraCrestFireVisuals and HydraIdleTailVisuals: the crest burns at rest and walking; the tail waves at rest.
    Hydra: (key, frame, _idle, now) => {
        if (key !== "idle" && key !== "walk") return undefined;
        const fire = hydraCrestFirePhase(now % 3_600_000);
        return {
            program: "hydra",
            uniforms: {
                uTail: key === "idle" ? 1 : 0,
                uPhase: (now * 0.001 * HYDRA_TAIL_WAVE_SPEED) % (Math.PI * 2),
                uCrest: [...hydraCrestAnchor(key, frame)],
                uFireFrames: [fire.frame, fire.next],
                uFireBlend: fire.blend,
            },
        };
    },
};

/** The program and uniforms for a cel, or undefined when the browser draws it as painted. */
export function bodyShade(creature: string, key: string, frame: number, idleMs: number, nowMs: number) {
    return bodyCreatures[creature]?.(key, frame, idleMs, nowMs);
}
