import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { resolveAnimationsOutputLocation, resolveImagesLocation } from "../../core/src/assetLocations";
import { animationAtlases } from "../../core/src/generated/animation_atlases";
import { battlefieldStackFlag } from "../../core/src/scenes/battlefieldStackFlag";
import {
    ANGEL_CALIBRATED_SHEETS,
    ARBALESTER_CEL_WIDTHS,
    BERSERKER_IDLE_DURATIONS,
    GENERATED_SAMPLERS,
    UNICORN_WIND_SPEED,
    VALKYRIE_HIT_ANCHOR_Y,
    VALKYRIE_MELEE_SHEET,
    VALKYRIE_MELEE_SHEETS,
    ARBALESTER_HEAD_MASK,
    ANGEL_CAST_FRAME_MS,
    type BodyProgram,
    type BodySampler,
    WANDERING_MAGE_IDLE_SHEET,
    bodyCreatures,
    bodyPrograms,
    bodyShade,
} from "./body-shaders";

// Writes body-shaders.json (each creature body filter's fragment and extra textures) and body-shaders.js (the
// browser's uniform functions for every cel, run by the app in JavaScriptCore).
const resources = process.argv[2];
if (!resources) throw new Error("Pass the app's Resources directory.");
const atlases = join(resources, "Atlases");

// The browser builds these tables in JavaScript; write them as sRGB PNGs, which the app uploads texel for texel.
for (const [file, { width, height, rgba }] of Object.entries(GENERATED_SAMPLERS)) {
    await sharp(Buffer.from(rgba()), { raw: { width, height, channels: 4 } })
        .withIccProfile("srgb")
        .png()
        .toFile(join(atlases, file));
}

function sampler({ file, from }: BodySampler): string {
    const target = join(atlases, file);
    if (from === "generated") {
        if (!GENERATED_SAMPLERS[file]) throw new Error(`${file} is not a generated body-shader table`);
        return file;
    }
    if (from === "atlases") {
        if (!existsSync(target)) throw new Error(`${file} must be bundled before the body shaders that read it`);
        return file;
    }
    const source =
        from === "images"
            ? join(resolveImagesLocation(process.env), file)
            : join(resolveAnimationsOutputLocation(process.env), from.animation, "atlas", file);
    if (!existsSync(source)) throw new Error(`Missing ${file} for a creature body shader (${source})`);
    copyFileSync(source, target);
    return file;
}

// Desktop GLSL 1.50 runs Pixi's GLSL ES fragments unchanged once the inputs Pixi's preamble supplies are declared.
function desktop(fragment: string): string {
    let source = fragment.replace(/^\s*#version[^\n]*$/gm, "").replace(/^\s*precision\s+\w+\s+\w+\s*;\s*$/gm, "");
    if (!/\bout\s+vec4\s+finalColor\s*;/.test(source)) source = "out vec4 finalColor;\n" + source;
    for (const input of ["vTextureCoord", "vBodyCoord"]) {
        if (source.includes(input) && !new RegExp(`\\bin\\s+vec2\\s+${input}\\s*;`).test(source)) {
            source = `in vec2 ${input};\n` + source;
        }
    }
    return "#version 150\n" + source;
}

// The Efreet's canvas sizes are those of the Lab sheets the browser plays; its walk floats on the idle cels.
for (const key of ["idle", "walk", "hit", "cast", "melee_attack", "melee_attack_up", "melee_attack_down"]) {
    const sheet = animationAtlases["Efreet Lab"][key === "walk" ? "idle" : key];
    const shade = bodyShade("Efreet", key, 0, 0, 0);
    if (!sheet || String(shade?.uniforms.uPoseSize) !== String([sheet.frameWidth, sheet.frameHeight])) {
        throw new Error(`The Efreet ${key} body shader must use the Lab sheet's canvas`);
    }
}

for (const [state, [width, height]] of Object.entries(ANGEL_CALIBRATED_SHEETS)) {
    const sheet = animationAtlases["Angel Lab"][state];
    if (sheet?.frameWidth !== width || sheet.frameHeight !== height) {
        throw new Error(`The Angel ${state} body shader must use the Lab sheet's canvas`);
    }
}
const castFrames = animationAtlases["Angel Lab"].cast.frameDurationsMs ?? [];
if (
    castFrames.length !== ANGEL_CAST_FRAME_MS.length ||
    castFrames.some((ms, i) => Math.abs(ms - ANGEL_CAST_FRAME_MS[i]) > 1e-6)
) {
    throw new Error("The Angel's blessing aura must follow the Lab cast's frame lengths");
}

for (const [key, width] of Object.entries(ARBALESTER_CEL_WIDTHS)) {
    const clip = animationAtlases.Arbalester[key as keyof typeof animationAtlases.Arbalester];
    if (clip?.frameWidth !== width) throw new Error(`The Arbalester's ${key} frames must be ${width} px wide`);
}
const headMask = await sharp(join(resolveImagesLocation(process.env), ARBALESTER_HEAD_MASK.file)).metadata();
if (headMask.width !== ARBALESTER_HEAD_MASK.width || headMask.height !== ARBALESTER_HEAD_MASK.height) {
    throw new Error("The Arbalester's head repair needs the 504 × 318 walk mask");
}

// The Valkyrie's geometry reads its idle blade from each melee sheet's tile zero, and its hit support plants the
// soles about the anchor the Mac's hit framing uses.
const bundledAnimations = JSON.parse(readFileSync(join(resources, "animations.json"), "utf8"));
const bundledClips = bundledAnimations.Valkyrie;
for (const [key, file] of Object.entries(VALKYRIE_MELEE_SHEETS)) {
    const source = bundledClips[key]?.frameSources?.[0];
    const sheet = await sharp(join(atlases, file)).metadata();
    const { columns, rows } = VALKYRIE_MELEE_SHEET;
    if (
        source?.resource !== file ||
        source.columns !== columns ||
        source.rows !== rows ||
        sheet.width! * rows !== sheet.height! * columns
    ) {
        throw new Error(`The Valkyrie's ${key} geometry must read the bundled ${columns} × ${rows} sheet`);
    }
}
if (bundledClips.hit?.footAnchor !== VALKYRIE_HIT_ANCHOR_Y) {
    throw new Error("The Valkyrie's hit support must plant the soles about the hit framing's anchor");
}

if (UNICORN_WIND_SPEED !== battlefieldStackFlag.wave.speed) {
    throw new Error("The Unicorn's wind must follow the battlefield flag's wave speed");
}

// The Berserker's rest pose shifts its weight over the idle's first hold; the app must play the same holds.
if (JSON.stringify(bundledAnimations.Berserker?.idle?.durations) !== JSON.stringify(BERSERKER_IDLE_DURATIONS)) {
    throw new Error("The Berserker's idle weight shift must follow the bundled sword idle's holds");
}

const wanderingMageIdle = animationAtlases["Wandering Mage"].idle;
if (
    wanderingMageIdle.frameCount !== WANDERING_MAGE_IDLE_SHEET.frames ||
    wanderingMageIdle.layout?.cols !== WANDERING_MAGE_IDLE_SHEET.columns ||
    wanderingMageIdle.layout?.rows !== WANDERING_MAGE_IDLE_SHEET.rows
) {
    throw new Error("The Wandering Mage's fire must address the idle sheet's grid");
}

// A NaN would reach GL as an undefined colour.
for (const creature of Object.keys(bodyCreatures)) {
    for (const key of [
        "idle",
        "walk",
        "hit",
        "death",
        "cast",
        "attack",
        "attack_up",
        "melee_attack",
        "melee_attack_up",
    ]) {
        for (let frame = 0; frame < 40; frame++) {
            for (const ms of [0, 333, 1234.5, 7400, 9100]) {
                const shade = bodyShade(creature, key, frame, ms, ms, ms);
                const passes = [...(shade?.before ?? []), ...(shade ? [shade] : [])];
                const values = passes.flatMap((pass) => Object.values(pass.uniforms).flat());
                for (const value of [...values, ...(shade?.bodyRect ?? []), shade?.padding ?? 0]) {
                    if (!Number.isFinite(value))
                        throw new Error(`${creature} ${key} ${frame} has a non-finite uniform`);
                }
            }
        }
    }
}

const programs = Object.fromEntries(
    Object.entries(bodyPrograms).map(([name, program]: [string, BodyProgram]) => [
        name,
        {
            fragment: desktop(program.fragment),
            samplers:
                program.samplers &&
                Object.fromEntries(Object.entries(program.samplers).map(([key, spec]) => [key, sampler(spec)])),
        },
    ]),
);
writeFileSync(
    join(resources, "body-shaders.json"),
    JSON.stringify({ programs, creatures: Object.keys(bodyCreatures) }),
);

const bundle = await Bun.build({
    entrypoints: [join(import.meta.dir, "body-shaders-runtime.ts")],
    format: "iife",
    target: "browser",
    minify: true,
    define: { "process.env": "{}" },
});
if (!bundle.success) throw new AggregateError(bundle.logs, "Could not bundle the body shader uniforms");
// JavaScriptCore evaluates a classic script; module-only syntax would fail there.
new Function(await bundle.outputs[0].text());
await Bun.write(join(resources, "body-shaders.js"), bundle.outputs[0]);
