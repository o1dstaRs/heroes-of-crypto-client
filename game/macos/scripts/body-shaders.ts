import { CRUSADER_FIRE_FRAGMENT, crusaderFirePose } from "../../core/src/scenes/CrusaderLabIdle";
import { isCrusaderAttack } from "../../core/src/scenes/CrusaderLabAttack";
import { EFREET_FIRE_GLSL, efreetFireUniforms } from "../../core/src/scenes/EfreetLabIdleFire";
import {
    GOBLIN_ETCH_CONTACTS,
    GOBLIN_IDLE_FRAGMENT,
    goblinKnightIdleUniforms,
} from "../../core/src/scenes/GoblinKnightIdleVisuals";
import { GOBLIN_ACTION_FRAGMENT, goblinActionUniforms } from "../../core/src/scenes/GoblinKnightPalette";
import { ANGEL_ACTION_PALETTE_FRAGMENT, angelActionPaletteUniforms } from "../../core/src/scenes/AngelActionPalette";
import { angelActionState, calibratedAngelActionCanvas } from "../../core/src/scenes/AngelActionRegistration";
import { ANGEL_SWORD_GLOW_FRAGMENT, angelSwordGlowUniforms } from "../../core/src/scenes/AngelSwordGlow";
import { BLACK_DRAGON_SMOKE_FRAGMENT, blackDragonSmokeTiming } from "../../core/src/scenes/BlackDragonBreathSmoke";
import { BLACKSMITH_WALK_COLOR_TRANSFERS } from "../../core/src/scenes/BlacksmithWalkColorFilter";
import { centaurIdleWindMotion } from "../../core/src/scenes/CentaurLabIdleWind";
import { CENTAUR_IDLE_WIND_FRAGMENT } from "../../core/src/scenes/CentaurLabIdleWindVisuals";
import {
    CENTAUR_MELEE_PALETTE_FRAGMENT,
    centaurMeleePaletteUniforms,
} from "../../core/src/scenes/CentaurLabMeleeVisuals";
import { CENTAUR_LAB_WALK_COLOR_MATRIX } from "../../core/src/scenes/CentaurLabWalkVisuals";
import { CHAMPION_PLUME_FRAGMENT, championPlumeUniforms } from "../../core/src/scenes/ChampionLabPlume";
import { cyclopsClothMotion } from "../../core/src/scenes/CyclopsIdleCloth";
import { CYCLOPS_IDLE_CLOTH_FRAGMENT } from "../../core/src/scenes/CyclopsIdleClothVisuals";
import { DRYAD_IDLE_COLOR_MATRIX } from "../../core/src/scenes/DryadIdlePalette";
import { FAIRY_LAB_HEAD_FRAGMENT, fairyLabHeadUniforms } from "../../core/src/scenes/FairyLabHeadVisuals";
import { FAIRY_LAB_REACTION_FRAGMENT, fairyLabReactionUniforms } from "../../core/src/scenes/FairyLabReactionVisuals";
import { FAIRY_LAB_SURFACE_FRAGMENT, fairyLabSurfaceUniforms } from "../../core/src/scenes/FairyLabSurfaceVisuals";
import { fairyLabWalkColorMatrix } from "../../core/src/scenes/FairyLabWalkVisuals";
import { GARGANTUAN_WALK_PALETTE_FRAGMENT } from "../../core/src/scenes/GargantuanLabWalkVisuals";
import { griffinFeatherAgeMs } from "../../core/src/scenes/GriffinLabIdle";
import { GRIFFIN_FEATHER_FRAGMENT } from "../../core/src/scenes/GriffinLabIdleVisuals";
import { hydraCrestAnchor, hydraCrestFirePhase } from "../../core/src/scenes/HydraCrestFire";
import { HYDRA_TAIL_GLSL, HYDRA_TAIL_WAVE_SPEED } from "../../core/src/scenes/HydraIdleTail";
import { manticoreLabAttackEye } from "../../core/src/scenes/ManticoreLabAttackEyes";
import { MANTICORE_IDLE_FRAGMENT, manticoreIdleUniforms } from "../../core/src/scenes/ManticoreLabIdleVisuals";
import { MANTIS_EYE_FRAGMENT, mantisEyeIntensity } from "../../core/src/scenes/MantisLabIdleVisuals";
import { MONK_IDLE_FRAGMENT, monkIdleUniforms } from "../../core/src/scenes/MonkLabIdleVisuals";
import { NOMAD_IDLE_FRAGMENT, nomadIdlePhases } from "../../core/src/scenes/NomadIdleVisuals";
import {
    BATTLEFIELD_ALPHA_HOLE_FILL_FRAGMENT,
    fillsBattlefieldAlphaHoles,
} from "../../core/src/scenes/BattlefieldAlphaHoleFillFilter";
import {
    BERSERKER_IDLE_FRAGMENT,
    BERSERKER_PALETTE_SIZE,
    berserkerIdleUniforms,
    berserkerPaletteData,
} from "../../core/src/scenes/BerserkerIdleVisuals";
import {
    isNightmareLabAction,
    NIGHTMARE_FIRE_FRAGMENT,
    nightmareFireUniforms,
} from "../../core/src/scenes/NightmareLabIdleWindVisuals";
import { SCAVENGER_HIT_COLOR_GAINS, SCAVENGER_IDLE_COLOR_GAINS } from "../../core/src/scenes/ScavengerIdleColorFilter";
import { SQUIRE_PLUME_FRAGMENT, squirePlumePhase } from "../../core/src/scenes/SquireIdlePlume";
import {
    CANNON_IDLE_SMOKE_FRAGMENT,
    CANNON_SMOKE_RECT,
    cannonIdleSmokeFade,
} from "../../core/src/scenes/TsarCannonLabIdle";
import { TROLL_ATTACK_PALETTE_FRAGMENT, trollAttackPaletteUniforms } from "../../core/src/scenes/TrollLabAttackVisuals";
import { TROLL_CAST_MATCH_FRAGMENT, trollCastMatchUniforms } from "../../core/src/scenes/TrollLabCastMatch";
import {
    UNICORN_DUST_PUFF,
    UNICORN_IDLE_WIND_FRAGMENT,
    unicornDustPuff,
} from "../../core/src/scenes/UnicornLabIdleVisuals";
import { unicornDustAge } from "../../core/src/scenes/UnicornLabIdleMotion";
import { UNICORN_WALK_RGB_TRANSFERS, unicornWalkBodyScale } from "../../core/src/scenes/UnicornLabWalkVisuals";
import { UNICORN_WALK_HORN_FRAGMENT, unicornWalkHornUniforms } from "../../core/src/scenes/UnicornWalkHornVisuals";
import {
    ARBALESTER_APPEARANCE_FRAGMENT,
    arbalesterAppearanceEnabled,
    arbalesterAppearanceUniforms,
} from "../../core/src/scenes/ArbalesterAppearance";
import {
    NIGHTMARE_CAST_DURATIONS,
    NIGHTMARE_CAST_PLAYBACK_SPEED,
} from "../../core/src/scenes/NightmareLabCastCalibration";
import {
    TROLL_CAST_CANVAS,
    TROLL_CAST_GLOW_RINGS,
    trollCastFist,
    trollCastGlowStrength,
} from "../../core/src/scenes/TrollLabCastVisuals";
import { WOLF_ATTACK_REACH_FRAGMENT, wolfAttackReachPixels } from "../../core/src/scenes/WolfAttackReachVisuals";
import {
    VALKYRIE_ATTACK_GEOMETRY_FRAGMENT,
    valkyrieAttackGeometryUniforms,
    valkyrieAttackPose,
} from "../../core/src/scenes/ValkyrieAttackGeometry";
import { VALKYRIE_HIT_SUPPORT_FRAGMENT, valkyrieHitSupportUniforms } from "../../core/src/scenes/ValkyrieHitSupport";
import {
    valkyrieLabActionAnchorX,
    valkyrieReactionPaletteState,
    valkyrieReactionPoseScale,
} from "../../core/src/scenes/ValkyrieLabReactions";
import { valkyrieReactionPaletteFragment } from "../../core/src/scenes/ValkyrieReactionPalette";
import {
    WYVERN_LAB_FOOT_X,
    WYVERN_LAB_POSES,
    type WyvernLabPose,
    wyvernLabAttackPose,
    wyvernLabPaletteFragment,
    wyvernLabPoseForFrame,
} from "../../core/src/scenes/WyvernLabWalkPalette";
import {
    WANDERING_MAGE_IDLE_FIRE_FRAGMENT,
    wanderingMageIdleFireUniforms,
} from "../../core/src/scenes/WanderingMageIdleFire";
import { WHITE_TIGER_TAIL_FRAGMENT, whiteTigerTailPhase } from "../../core/src/scenes/WhiteTigerIdleTailVisuals";
import { WHITE_TIGER_WALK_RGB_TRANSFER } from "../../core/src/scenes/WhiteTigerLabWalkVisuals";

// The browser's per-creature body filters (fire, ice, glows and palettes) as the Mac runs them on each cel. The
// bundler writes each program's fragment and extra textures to body-shaders.json; this module's `bodyShade`, bundled
// into body-shaders.js, runs in the app's JavaScriptCore and returns the uniforms the browser would set for a cel,
// from the same functions the browser's filters call.

export type BodyUniforms = Record<string, number | readonly number[]>;
/**
 * A texture besides the cel: a bundled atlas, a runtime image, a sheet from the animations output, or a table the
 * browser builds in JavaScript (`generated`, one of `GENERATED_SAMPLERS`).
 */
export type BodySampler = { file: string; from: "atlases" | "images" | "generated" | { animation: string } };
/** Lookup textures the browser fills from data rather than art: RGBA rows the bundler writes as sRGB PNGs. */
export const GENERATED_SAMPLERS: Record<string, { width: number; height: number; rgba: () => Uint8Array }> = {
    "berserker_idle_palette.png": { ...BERSERKER_PALETTE_SIZE, rgba: berserkerPaletteData },
};
/** The Berserker's sword idle holds as the browser plays them, which its rest pose's weight shift follows. */
export const BERSERKER_IDLE_DURATIONS = [
    3150, 110, 110, 110, 130, 110, 110, 110, 110, 240, 1000, 240, 110, 110, 110, 110, 130, 110, 110, 110,
] as const;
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

/**
 * Sprites the browser draws just over a body from a 2 × 2 atlas, composited over the cel: frame `uOverlayStage`
 * crossfading into the next by its fraction, stretched over `uOverlayRect` (x, y, width, height) on the 768 px canvas.
 * The Nightmare's cast breath (syncCastSmokeSprites) and the Unicorn's hoof dust (syncUnicornLabIdle) draw this way.
 */
const OVERLAY_FRAGMENT = /* glsl */ `
in vec2 vBodyCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uOverlay;
uniform mat3 uInputMatrix;
uniform vec4 uOverlayRect;
uniform float uOverlayStage;
uniform float uOverlayAlpha;
vec4 overlayFrame(float index, vec2 local) {
    vec2 cell = vec2(mod(index, 2.0), floor(index / 2.0));
    vec2 inset = clamp(local, vec2(0.001), vec2(0.999));
    float inside = step(0.0, local.x) * step(0.0, local.y) * step(local.x, 1.0) * step(local.y, 1.0);
    return texture(uOverlay, (cell + inset) * 0.5) * inside;
}
void main() {
    vec4 body = texture(uTexture, (uInputMatrix * vec3(vBodyCoord, 1.0)).xy);
    vec2 local = (vBodyCoord * 768.0 - uOverlayRect.xy) / uOverlayRect.zw;
    float first = floor(uOverlayStage), blend = uOverlayStage - first;
    vec4 under = overlayFrame(min(3.0, first), local) * (1.0 - blend) * uOverlayAlpha;
    vec4 over = overlayFrame(min(3.0, first + 1.0), local) * blend * uOverlayAlpha;
    vec4 lower = under + body * (1.0 - under.a);
    finalColor = over + lower * (1.0 - over.a);
}`;
/** `source` with its single `from` replaced, failing when the browser's shader no longer holds exactly one. */
function spliceOnce(source: string, from: string, to: string): string {
    const parts = source.split(from);
    if (parts.length !== 2) throw new Error(`Expected one ${JSON.stringify(from)} in a browser shader`);
    return parts.join(to);
}
/**
 * The Tsar Cannon's idle muzzle smoke. The browser shades its volumes over a sprite at the muzzle, just above the body
 * (syncCannonLabIdle); here the same shader runs over that sprite's rectangle and is composited over the resting cel.
 */
const CANNON_SMOKE_OVER_BODY = [
    [
        "in vec2 vUv;",
        "in vec2 vBodyCoord;\nuniform sampler2D uTexture;\nuniform mat3 uInputMatrix;\nuniform vec4 uSmokeRect;",
    ],
    ["void main() {", "void main() {\n    vec2 vUv = (vBodyCoord * 768.0 - uSmokeRect.xy) / uSmokeRect.zw;"],
    [
        "finalColor=vec4(color*alpha,alpha);",
        `float inside = step(0.0, vUv.x) * step(0.0, vUv.y) * step(vUv.x, 1.0) * step(vUv.y, 1.0);
    vec4 smoke = vec4(color * alpha, alpha) * inside;
    finalColor = smoke + texture(uTexture, (uInputMatrix * vec3(vBodyCoord, 1.0)).xy) * (1.0 - smoke.a);`,
    ],
].reduce((source, [from, to]) => spliceOnce(source, from, to), CANNON_IDLE_SMOKE_FRAGMENT);
/** The browser's crack bridge reads its texel size from Pixi's filter vertex; here it comes from the input size. */
const ALPHA_HOLE_FILL = [
    ["in vec2 vTexelSize;", "uniform vec4 uInputSize;"],
    ["void main(void) {", "void main(void) {\n    vec2 vTexelSize = uInputSize.zw;"],
].reduce((source, [from, to]) => spliceOnce(source, from, to), BATTLEFIELD_ALPHA_HOLE_FILL_FRAGMENT);
/** The browser's battlefield flag wave speed (battlefieldStackFlag.wave.speed), which the Unicorn's wind follows. */
export const UNICORN_WIND_SPEED = 2.6;
/** The Valkyrie's melee lab sheets as the Mac bundles them. Tile zero of each lends the idle blade. */
export const VALKYRIE_MELEE_SHEETS = {
    melee_attack: "valkyrie_lab_current_melee_attack_atlas.webp",
    melee_attack_up: "valkyrie_lab_current_melee_attack_up_atlas.webp",
    melee_attack_down: "valkyrie_lab_current_melee_attack_down_atlas.webp",
} as const;
/** Those sheets' layout in the browser's pixels: 4 × 2 tiles of 768 px. */
export const VALKYRIE_MELEE_SHEET = { columns: 4, rows: 2, tile: 768 } as const;
/** The hit sprite's anchor y: the lab idle's foot on the 512 px hit canvas, as the Mac's hit framing records it. */
export const VALKYRIE_HIT_ANCHOR_Y = 0.9032745361328125;
/** The Arbalester's walk head mask: eight 126 × 159 cells in a 4 × 2 grid. */
export const ARBALESTER_HEAD_MASK = { file: "arbalester_walk_head_opacity_mask_v2.webp", width: 504, height: 318 };
/** Frame widths of the Arbalester clips its appearance filter changes, as the browser's atlases declare them. */
export const ARBALESTER_CEL_WIDTHS: Record<string, number> = {
    walk: 768,
    death: 384,
    attack: 512,
    attack_up: 512,
    attack_down: 512,
    melee_attack: 512,
    melee_attack_up: 512,
    melee_attack_down: 512,
};
/** The Wandering Mage's idle sheet as the Mac bundles it: 120 frames of the browser's Ash Moth idle in a 12 × 10 grid. */
export const WANDERING_MAGE_IDLE_SHEET = {
    file: "ash_moth_idle_atlas_quarter.webp",
    columns: 12,
    rows: 10,
    frames: 120,
};

// WyvernLabWalkPalette builds one fragment per pose.
const wyvernPrograms = Object.fromEntries(
    WYVERN_LAB_POSES.map((pose) => [`wyvern_${pose}`, { fragment: wyvernLabPaletteFragment(pose) }]),
) as Record<`wyvern_${WyvernLabPose}`, BodyProgram>;

export const bodyPrograms = {
    ...wyvernPrograms,
    angelPalette: { fragment: ANGEL_ACTION_PALETTE_FRAGMENT },
    angelSwordGlow: { fragment: ANGEL_SWORD_GLOW_FRAGMENT },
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
    mantisEye: { fragment: MANTIS_EYE_FRAGMENT },
    griffinFeathers: { fragment: GRIFFIN_FEATHER_FRAGMENT },
    manticore: { fragment: MANTICORE_IDLE_FRAGMENT },
    whiteTigerTail: { fragment: WHITE_TIGER_TAIL_FRAGMENT },
    centaurWind: { fragment: CENTAUR_IDLE_WIND_FRAGMENT },
    cyclopsCloth: { fragment: CYCLOPS_IDLE_CLOTH_FRAGMENT },
    nomadWind: { fragment: NOMAD_IDLE_FRAGMENT },
    gargantuanWalk: { fragment: GARGANTUAN_WALK_PALETTE_FRAGMENT },
    centaurMelee: { fragment: CENTAUR_MELEE_PALETTE_FRAGMENT },
    trollAttack: { fragment: TROLL_ATTACK_PALETTE_FRAGMENT },
    trollCast: { fragment: TROLL_CAST_MATCH_FRAGMENT },
    nightmareSmoke: {
        fragment: OVERLAY_FRAGMENT,
        samplers: {
            uOverlay: { file: "nightmare_lab_smoke_cast_atlas.webp", from: { animation: "nightmare_lab_smoke_cast" } },
        },
    },
    unicornWind: { fragment: UNICORN_IDLE_WIND_FRAGMENT },
    cannonSmoke: { fragment: CANNON_SMOKE_OVER_BODY },
    alphaHoleFill: { fragment: ALPHA_HOLE_FILL },
    fairyReaction: { fragment: FAIRY_LAB_REACTION_FRAGMENT },
    fairyHead: { fragment: FAIRY_LAB_HEAD_FRAGMENT },
    fairySurface: { fragment: FAIRY_LAB_SURFACE_FRAGMENT },
    berserkerIdle: {
        fragment: BERSERKER_IDLE_FRAGMENT,
        samplers: { uPalette: { file: "berserker_idle_palette.png", from: "generated" } },
    },
    unicornDust: {
        fragment: OVERLAY_FRAGMENT,
        samplers: { uOverlay: { file: "unicorn_lab_dust_atlas.webp", from: "images" } },
    },
    unicornHorn: { fragment: UNICORN_WALK_HORN_FRAGMENT },
    // The browser samples the bite's whole authored frame from its atlas. Left unbound here, uAtlas reads the cel on
    // texture unit 0, which is that whole frame.
    wolfReach: { fragment: WOLF_ATTACK_REACH_FRAGMENT },
    valkyrieHitPalette: { fragment: valkyrieReactionPaletteFragment("hit") },
    valkyrieDeathPalette: { fragment: valkyrieReactionPaletteFragment("death") },
    valkyrieHitSupport: { fragment: VALKYRIE_HIT_SUPPORT_FRAGMENT },
    valkyrieMelee: {
        fragment: VALKYRIE_ATTACK_GEOMETRY_FRAGMENT,
        samplers: { uIdleAtlas: { file: VALKYRIE_MELEE_SHEETS.melee_attack, from: "atlases" } },
    },
    valkyrieMeleeUp: {
        fragment: VALKYRIE_ATTACK_GEOMETRY_FRAGMENT,
        samplers: { uIdleAtlas: { file: VALKYRIE_MELEE_SHEETS.melee_attack_up, from: "atlases" } },
    },
    valkyrieMeleeDown: {
        fragment: VALKYRIE_ATTACK_GEOMETRY_FRAGMENT,
        samplers: { uIdleAtlas: { file: VALKYRIE_MELEE_SHEETS.melee_attack_down, from: "atlases" } },
    },
    arbalester: {
        fragment: ARBALESTER_APPEARANCE_FRAGMENT,
        samplers: { uHeadMask: { file: ARBALESTER_HEAD_MASK.file, from: "images" } },
    },
    // The flame comes from a faster-running frame of the idle's own sheet.
    wanderingMageFire: {
        fragment: WANDERING_MAGE_IDLE_FIRE_FRAGMENT,
        samplers: { uAtlas: { file: WANDERING_MAGE_IDLE_SHEET.file, from: "atlases" } },
    },
    squirePlume: { fragment: SQUIRE_PLUME_FRAGMENT },
    championPlume: {
        fragment: CHAMPION_PLUME_FRAGMENT,
        samplers: { uPlume: { file: "champion_lab_plume.webp", from: "images" } },
    },
    blackDragonSmoke: {
        fragment: BLACK_DRAGON_SMOKE_FRAGMENT,
        samplers: { uSmoke: { file: "black_dragon_breath_smoke_v4.webp", from: "images" } },
    },
    // The filter reads its pose from the sprite's atlas cell; on the Mac that is the cel itself.
    nightmareFire: { fragment: NIGHTMARE_FIRE_FRAGMENT },
    hydra: {
        fragment: HYDRA_FRAGMENT,
        samplers: { uFire: { file: "hydra_lab_crest_fire_atlas.webp", from: { animation: "hydra_lab_crest_fire" } } },
    },
} satisfies Record<string, BodyProgram>;

type ProgramName = keyof typeof bodyPrograms;
type Pass = { program: ProgramName; uniforms: BodyUniforms };
/**
 * A cel's filter. `before` runs earlier filters of the same sprite, in order. `bodyRect` places the cel on the
 * filter's canvas (`vBodyCoord`) when the browser draws the cel inside a larger logical canvas, as x, y, width and
 * height fractions; `padding` widens the result on every side, as a fraction of the cel, for light that spills past it.
 */
type Shade = Pass & { before?: Pass[]; bodyRect?: number[]; padding?: number };
/** A cel's filter from the clip key, its frame, the idle age, the battle clock and the action's age, in milliseconds. */
type Creature = (key: string, frame: number, idleMs: number, nowMs: number, actionMs: number) => Shade | undefined;

// Browser clocks run from page load. An hour's wrap keeps single-precision noise smooth.
const seconds = (ms: number) => (ms % 3_600_000) / 1000;

/** Lab canvases of the Angel sheets the browser calibrates per frame (calibratedAngelActionCanvas). */
export const ANGEL_CALIBRATED_SHEETS: Record<string, readonly [number, number]> = {
    cast: [768, 1280],
    hit: [1024, 896],
    death: [1024, 896],
    melee_attack: [1280, 1024],
    melee_attack_up: [1280, 1024],
    melee_attack_down: [1280, 1024],
};
/** The Lab cast's authored frame lengths; frame 9 is the overhead hold that carries the blessing's aura. */
export const ANGEL_CAST_FRAME_MS = [
    ...Array<number>(9).fill(3200 / 91),
    25600 / 91,
    ...Array<number>(9).fill(3200 / 91),
];

/** A ColorMatrixFilter matrix that scales each channel. */
const gains = ([r, g, b]: readonly number[]) => [r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0];
/** A ColorMatrixFilter matrix from per-channel slopes and offsets, `[r, g, b, ro, go, bo]`. */
const transfer = ([r, g, b, ro, go, bo]: readonly number[]) => [
    ...[r, 0, 0, 0, ro],
    ...[0, g, 0, 0, go],
    ...[0, 0, b, 0, bo],
    ...[0, 0, 0, 1, 0],
];
/** A colour grade on the walking cels alone. */
const walkGrade =
    (matrix: (frame: number) => readonly number[] | undefined): Creature =>
    (key, frame) => {
        const grade = key === "walk" ? matrix(frame) : undefined;
        return grade && { program: "colorMatrix", uniforms: { uColorMatrix: [...grade] } };
    };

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
    // BattlefieldAlphaHoleFillFilter alone: bodyShade bridges these creatures' authored alpha cracks.
    Harpy: () => undefined,
    Elf: () => undefined,
    Peasant: () => undefined,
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
    // AngelActionPalette and AngelSwordGlow: the material match on casting, hits, death and melee, then the light
    // behind the blade in every state, boosted overhead while the blessing is cast.
    Angel: (key, frame, _idle, _now, actionMs) => {
        const state = angelActionState(key);
        const castStart = ANGEL_CAST_FRAME_MS.slice(0, frame).reduce((sum, ms) => sum + ms, 0);
        const castMs = Math.min(Math.max(actionMs, castStart), castStart + (ANGEL_CAST_FRAME_MS[frame] ?? 0));
        const glow = angelSwordGlowUniforms(state, frame, true, state === "cast" ? castMs : 0);
        if (!glow) return undefined;
        const sheet = ANGEL_CALIBRATED_SHEETS[state];
        const canvas = sheet && calibratedAngelActionCanvas(sheet[0], sheet[1], state, frame);
        return {
            program: "angelSwordGlow",
            uniforms: glow,
            before: sheet ? [{ program: "angelPalette", uniforms: angelActionPaletteUniforms(state, frame) }] : [],
            bodyRect: canvas && [
                canvas.trim.x / canvas.orig.width,
                canvas.trim.y / canvas.orig.height,
                canvas.trim.width / canvas.orig.width,
                canvas.trim.height / canvas.orig.height,
            ],
            // The halo fades below a level at 37 canvas pixels in 256 from the blade, and three times as far overhead.
            padding: glow.uBlessing > 0 ? 0.5 : 0.15,
        };
    },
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
    // ChampionLabPlume: the helmet's horsehair crest waves from its fixed metal socket at rest and while walking.
    Champion: (key, frame, _idle, now) =>
        key === "idle" || key === "walk"
            ? {
                  program: "championPlume",
                  uniforms: {
                      ...championPlumeUniforms(now % 3_600_000, key === "walk" ? frame : -1),
                      uTintAlpha: [1, 1, 1, 1],
                  },
              }
            : undefined,
    // SquireIdlePlume: the helmet's red fibres ripple in a steady wind at rest.
    Squire: (key, _frame, _idle, now) =>
        key === "idle" ? { program: "squirePlume", uniforms: { uPhase: squirePlumePhase(now) } } : undefined,
    // MantisLabIdleVisuals: the eye's ember pulses at rest.
    Mantis: (key, _frame, _idle, now) =>
        key === "idle" ? { program: "mantisEye", uniforms: { uIntensity: mantisEyeIntensity(now) } } : undefined,
    // WhiteTigerIdleTailVisuals: the tail sways at rest; the walk takes the sheet's colour transfer.
    "White Tiger": (key, frame, _idle, now) =>
        key === "idle"
            ? { program: "whiteTigerTail", uniforms: { uPhase: whiteTigerTailPhase(now) } }
            : walkGrade(() => transfer(WHITE_TIGER_WALK_RGB_TRANSFER))(key, frame, 0, now, 0),
    // CentaurLabIdleWindVisuals: wind through the hair and tail at rest; the walk takes its red correction, and
    // CentaurLabMeleeVisuals matches each redrawn melee and ranged pose's horse, skin and cloth to the idle.
    Centaur: (key, frame, idle, now) => {
        if (key === "idle") return { program: "centaurWind", uniforms: { uMotion: centaurIdleWindMotion(idle) } };
        const palette = centaurMeleePaletteUniforms(key, frame);
        if (palette) return { program: "centaurMelee", uniforms: palette };
        return walkGrade(() => CENTAUR_LAB_WALK_COLOR_MATRIX)(key, frame, idle, now, 0);
    },
    // BerserkerIdleVisuals: each sword-idle pose's tones match the reference pose, the rest pose shifts its weight and
    // pose 9 dips its head with the boots planted.
    Berserker: (key, frame, idle) => {
        if (key !== "idle") return undefined;
        const uniforms = berserkerIdleUniforms(frame, idle, BERSERKER_IDLE_DURATIONS);
        if (!uniforms.uPose && !uniforms.uSway[0] && !uniforms.uSway[1]) return undefined;
        return { program: "berserkerIdle", uniforms };
    },
    // TsarCannonLabIdle: smoke breathes from the muzzle while the cannon rests, fading in as the rest begins. The lab
    // idle atlas already turns the barrel.
    "Tsar Cannon": (key, _frame, idle) => {
        const fade = key === "idle" ? cannonIdleSmokeFade(idle) : 0;
        if (!(fade > 0)) return undefined;
        const [x, y, width, height] = CANNON_SMOKE_RECT;
        // The smoke drifts past the canvas, so the result widens to hold it.
        const overflow = Math.max(0, -x, -y, x + width - 768, y + height - 768) / 768;
        return {
            program: "cannonSmoke",
            uniforms: { uSmokeRect: [...CANNON_SMOKE_RECT], uTime: idle / 1000, uFade: fade },
            padding: Math.min(1, overflow + 0.01),
        };
    },
    // TrollLabAttackVisuals and TrollLabCastMatch: the redrawn melee poses take the idle's skin and leather, and the
    // cast poses are registered onto the idle and graded.
    Troll: (key, frame) => {
        const attack = trollAttackPaletteUniforms(key, frame);
        if (attack) return { program: "trollAttack", uniforms: attack };
        const cast = key === "cast" ? trollCastMatchUniforms(frame) : undefined;
        return cast && { program: "trollCast", uniforms: cast };
    },
    // CyclopsIdleClothVisuals: the loincloth sways from each pose's belt to its hem.
    Cyclops: (key, frame, _idle, now) =>
        key === "idle" ? { program: "cyclopsCloth", uniforms: { uMotion: cyclopsClothMotion(now, frame) } } : undefined,
    // NomadIdleVisuals: wind through the tail and hair at rest.
    Nomad: (key, _frame, idle) =>
        key === "idle" ? { program: "nomadWind", uniforms: nomadIdlePhases(idle) } : undefined,
    // GargantuanLabWalkVisuals: the walk's skin, stone and cloth matched to the idle.
    Gargantuan: (key) => (key === "walk" ? { program: "gargantuanWalk", uniforms: {} } : undefined),
    // GriffinLabIdleVisuals: two feathers drift loose while the Griffin preens.
    Griffin: (key, _frame, idle) => {
        const age = key === "idle" ? griffinFeatherAgeMs(idle) : -1;
        return age >= 0 ? { program: "griffinFeathers", uniforms: { uFeatherAge: age / 1000 } } : undefined;
    },
    // ManticoreLabIdleVisuals: the eye burns through the redrawn melee frames, and the body sags as death opens. The
    // Mac bakes the idle from the same shader.
    Manticore: (key, frame, _idle, now, actionMs) => {
        if (key === "death" && frame === 0) {
            return { program: "manticore", uniforms: manticoreIdleUniforms(actionMs, 1, true) };
        }
        const eye = manticoreLabAttackEye(key, frame);
        return eye && { program: "manticore", uniforms: manticoreIdleUniforms(now % 3_600_000, 1, false, eye) };
    },
    // ArbalesterAppearance grades the redrawn walk, death and melee to the idle's palette, and re-registers the
    // native attack sheets' lower body, anatomy and materials.
    Arbalester: (key, frame) => {
        const width = ARBALESTER_CEL_WIDTHS[key] ?? 0;
        if (!arbalesterAppearanceEnabled(key, frame, width)) return undefined;
        const uniforms: Record<string, number[]> = { uGlobalAlpha: [1] };
        for (const [name, value] of Object.entries(arbalesterAppearanceUniforms(key, frame, width, true))) {
            uniforms[name] = typeof value === "number" ? [value] : Array.from(value);
        }
        return { program: "arbalester", uniforms };
    },
    // ValkyrieLabReactions: the hit and death palettes (melee poses share the hit's), then the hit's planted soles or
    // the melee's limb widths and idle blade. The approved vertical cast keeps its authored weapon and body.
    Valkyrie: (key, frame) => {
        const palette = valkyrieReactionPaletteState(key, frame);
        const passes: Pass[] = palette
            ? [{ program: palette === "hit" ? "valkyrieHitPalette" : "valkyrieDeathPalette", uniforms: {} }]
            : [];
        let padding = 0;
        if (key === "hit" && frame > 0 && frame < 7) {
            const scale = valkyrieReactionPoseScale(key, frame);
            const anchorX = valkyrieLabActionAnchorX("hit");
            passes.push({
                program: "valkyrieHitSupport",
                uniforms: valkyrieHitSupportUniforms(frame, scale, anchorX, VALKYRIE_HIT_ANCHOR_Y),
            });
            padding = 48 / 512;
        }
        const geometry = {
            melee_attack: "valkyrieMelee",
            melee_attack_up: "valkyrieMeleeUp",
            melee_attack_down: "valkyrieMeleeDown",
        } as const;
        const program = Object.hasOwn(geometry, key) ? geometry[key as keyof typeof geometry] : undefined;
        const pose = program && valkyrieAttackPose(key, frame);
        if (pose) {
            const { columns, rows, tile } = VALKYRIE_MELEE_SHEET;
            passes.push({
                program,
                uniforms: valkyrieAttackGeometryUniforms(pose, false, [columns * tile, rows * tile]),
            });
            padding = 80 / 768;
        }
        const final = passes.pop();
        return final && { ...final, before: passes, padding };
    },
    // WolfAttackReachVisuals: the bite lunges the head and body forward while every paw stays planted.
    Wolf: (key, _frame, _idle, _now, actionMs) => {
        const reach = wolfAttackReachPixels(key, actionMs);
        if (reach === 0) return undefined;
        const whole = [0, 0, 1, 1];
        return {
            program: "wolfReach",
            uniforms: { uReach: reach, uFrameRect: whole, uSliceRect: whole, uTintAlpha: [1, 1, 1, 1] },
        };
    },
    // WyvernLabWalkPalette: each walk pose's materials match the idle; strike poses also grow about the foot.
    // The cel is never mirrored here, so the pivot keeps its unmirrored x.
    Wyvern: (key, frame) => {
        const pose = key === "walk" ? wyvernLabPoseForFrame(frame) : wyvernLabAttackPose(key, frame);
        return pose && { program: `wyvern_${pose}`, uniforms: { uFootX: WYVERN_LAB_FOOT_X } };
    },
    // WanderingMageIdleFire: the palm's flame runs on its own faster clock over the breathing body.
    "Wandering Mage": (key, frame, _idle, now) => {
        const { columns, rows, frames } = WANDERING_MAGE_IDLE_SHEET;
        if (key !== "idle" || frame < 0 || frame >= frames) return undefined;
        const rect = (index: number) => [
            (index % columns) / columns,
            Math.floor(index / columns) / rows,
            1 / columns,
            1 / rows,
        ];
        return {
            program: "wanderingMageFire",
            uniforms: { ...wanderingMageIdleFireUniforms(frame, now % 3_600_000, rect), uTintAlpha: [1, 1, 1, 1] },
        };
    },
    // Walk grades that match each redrawn walking sheet to the battlefield figure.
    Blacksmith: walkGrade(
        (frame) => BLACKSMITH_WALK_COLOR_TRANSFERS[frame] && transfer(BLACKSMITH_WALK_COLOR_TRANSFERS[frame]),
    ),
    // UnicornLabIdleVisuals: wind through the mane and tail at rest, and hoof dust while it paws. Each walk pose takes
    // its UnicornLabWalkVisuals grade, and UnicornWalkHornVisuals restores the horn to the idle's length.
    Unicorn: (key, frame, idle, now) => {
        if (key === "idle") {
            const wind: Pass = { program: "unicornWind", uniforms: { uPhase: -seconds(now) * UNICORN_WIND_SPEED } };
            const age = unicornDustAge(idle);
            if (age < 0) return wind;
            const { frame: puff, hoofX } = unicornDustPuff(age);
            const { width, height, anchorX, anchorY, groundY, alpha } = UNICORN_DUST_PUFF;
            return {
                program: "unicornDust",
                uniforms: {
                    uOverlayRect: [hoofX - anchorX * width, groundY - anchorY * height, width, height],
                    uOverlayStage: puff,
                    uOverlayAlpha: alpha,
                },
                before: [wind],
            };
        }
        if (key !== "walk") return undefined;
        const rgb = UNICORN_WALK_RGB_TRANSFERS[frame];
        const grade: Pass | undefined = rgb && {
            program: "colorMatrix",
            uniforms: { uColorMatrix: [...transfer(rgb)] },
        };
        const horn = unicornWalkHornUniforms(frame, unicornWalkBodyScale(frame));
        if (!horn) return grade;
        return { program: "unicornHorn", uniforms: horn, before: grade ? [grade] : [], padding: 64 / 768 };
    },
    // The browser's Fairy chain: FairyLabReactionVisuals re-registers and grades the hit and death poses, each walk
    // pose takes FairyLabHeadVisuals' head and body registration and then its grade, and FairyLabSurfaceVisuals
    // always runs last: the matte edge clean-up, each calibrated pose's palette and the strike's lean. The Mac's
    // own FairyIdleAppearance paints the idle's breath before this chain.
    Fairy: (key, frame, _idle, _now, actionMs) => {
        const passes: Pass[] = [];
        const reaction = fairyLabReactionUniforms(key, frame);
        if (reaction) passes.push({ program: "fairyReaction", uniforms: reaction });
        if (key === "walk") {
            const head = fairyLabHeadUniforms(frame);
            if (head) passes.push({ program: "fairyHead", uniforms: head });
            passes.push({ program: "colorMatrix", uniforms: { uColorMatrix: [...fairyLabWalkColorMatrix()] } });
        }
        return {
            program: "fairySurface",
            uniforms: fairyLabSurfaceUniforms(key, actionMs, frame),
            before: passes,
        };
    },
    // BlackDragonBreathSmoke: the idle exhales a smoke plume from the mouth for part of each breath.
    "Black Dragon": (key, _frame, idle) => {
        const timing = key === "idle" ? blackDragonSmokeTiming(idle) : undefined;
        return timing?.active
            ? {
                  program: "blackDragonSmoke",
                  uniforms: { uFrame: timing.frame, uRise: timing.rise, uActive: 1, uAlpha: 1 },
              }
            : undefined;
    },
    // NightmareLabIdleWindVisuals: the fire and hide grade through hits, melee, casting and death, and the cast
    // breathes its smoke. The Mac's own NightmareIdleAppearance already burns the rest pose and walk.
    Nightmare: (key, frame, _idle, now, actionMs) => {
        if (!isNightmareLabAction(key)) return undefined;
        // The breath clock counts authored frame times; the Mac plays them at the browser's cast speed.
        const cast = key === "cast";
        const earlier = NIGHTMARE_CAST_DURATIONS.slice(0, frame).reduce<number>((sum, ms) => sum + ms, 0);
        const frameAge = cast ? Math.max(0, actionMs - earlier / NIGHTMARE_CAST_PLAYBACK_SPEED) : 0;
        const fire = nightmareFireUniforms(now % 3_600_000, 0, true, true, key, frame, cast, frameAge);
        const body: Pass = { program: "nightmareFire", uniforms: { ...fire, uAlpha: 1, uPoseFrame: [0, 0, 1, 1] } };
        if (fire.uSmokeAlpha <= 0) return body;
        // The cloud drifts past the canvas, so the result widens to hold it.
        const [x, y, width, height] = fire.uSmokeRect;
        const overflow = Math.max(0, -x, -y, x + width - 768, y + height - 768) / 768;
        return {
            program: "nightmareSmoke",
            uniforms: {
                uOverlayRect: fire.uSmokeRect,
                uOverlayStage: fire.uSmokeStage,
                uOverlayAlpha: fire.uSmokeAlpha,
            },
            before: [body],
            padding: Math.min(1, overflow + 0.01),
        };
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
export function bodyShade(
    creature: string,
    key: string,
    frame: number,
    idleMs: number,
    nowMs: number,
    actionMs = 0,
): Shade | undefined {
    const shade = bodyCreatures[creature]?.(key, frame, idleMs, nowMs, actionMs);
    // BattlefieldAlphaHoleFillFilter: the browser bridges authored alpha cracks before any other body filter. The bridge
    // reads only neighbouring texels, so a cel cut from a larger canvas needs no placement on it.
    if (!fillsBattlefieldAlphaHoles(creature, key)) return shade;
    const fill: Pass = { program: "alphaHoleFill", uniforms: {} };
    return shade ? { ...shade, before: [fill, ...(shade.before ?? [])] } : { ...fill, bodyRect: [0, 0, 1, 1] };
}

/**
 * Light a browser overlay adds over a cel: rings about a point, each a radius, an RGB colour and an alpha, with the
 * point and radii as fractions of the cel's canvas. The rings are drawn additively after the body.
 */
export type BodyLight = { x: number; y: number; rings: number[][] };
/** The overlay light for a cel `progress` of the way through its frame, or undefined when the browser adds none. */
export function bodyLight(creature: string, key: string, frame: number, progress: number): BodyLight | undefined {
    // TrollLabCastVisuals: the fist gathers green light as the hand closes on a cast, and it fades before release.
    if (creature !== "Troll" || key !== "cast") return undefined;
    const strength = trollCastGlowStrength(frame, progress);
    if (!(strength > 0)) return undefined;
    const fist = trollCastFist(frame);
    return {
        x: fist.x / TROLL_CAST_CANVAS,
        y: fist.y / TROLL_CAST_CANVAS,
        rings: TROLL_CAST_GLOW_RINGS.map(([radius, color, alpha]) => [
            radius / TROLL_CAST_CANVAS,
            ((color >> 16) & 255) / 255,
            ((color >> 8) & 255) / 255,
            (color & 255) / 255,
            alpha * strength,
        ]),
    };
}
