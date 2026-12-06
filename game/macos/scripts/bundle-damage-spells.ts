import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { resolveAnimationsOutputLocation } from "../../core/src/assetLocations";
import { animationAtlases } from "../../core/src/generated/animation_atlases";
import { ICE_RELIEF_SAMPLE_RADIUS, ICE_STATUE_MATERIAL } from "../../core/src/scenes/iceStatueMaterial";
import { SLASH_DROP_LIFE } from "../../core/src/scenes/sandbox/BloodImpactVfx";
import { BRUTALITY_ANATOMY } from "../../core/src/scenes/sandbox/brutality_anatomy";
import { FIRE_SHIELD_REFLECTION_DELAY_MS } from "../../core/src/scenes/sandbox/fireShieldCasters";
import { ICE_FRACTURE_SECONDS, ICE_SHATTER_SECONDS } from "../../core/src/scenes/sandbox/IceShatter";
import { LAST_FUSE_CHAIN_DELAY_S } from "../../core/src/scenes/sandbox/LastFuseDeaths";
import { LAST_FUSE_LIFE_S } from "../../core/src/scenes/sandbox/LastFuseVfx";
import { PIERCING_SPEAR_IMPACT_MS } from "../../core/src/scenes/sandbox/PiercingSpearImpact";
import { FIRE_BURN_MAX_SECONDS, FIRE_WALL_AFTERBURN_SEC } from "../../core/src/scenes/sandbox/FireWallCrossingEffect";
import { FIRE_RING_LIFE_MS, METEOR_FALL_MS, METEOR_IMPACT_MS } from "../../core/src/scenes/sandbox/SpellFireSprites";
import {
    FIREFORGED_SWORD_BURN_MS,
    FIRE_STRIKE_BURN_MS,
    FIRE_STRIKE_EXPLOSION_SPEED,
} from "../../core/src/scenes/sandbox/SpellFireParticles";
import {
    LIGHTNING_JUMP_MS,
    LIGHTNING_LEAD_MS,
    LIGHTNING_LIFE_MS,
} from "../../core/src/scenes/sandbox/ThunderbirdLightningTiming";
import {
    brutalityCut,
    ZENA_BRUTALITY_LIFE,
    ZENA_BRUTALITY_PLAYBACK_SPEED,
} from "../../core/src/scenes/sandbox/ZenaBrutalityVfx";
import {
    FIREBALL_FLIGHT,
    FIRE_SPELL_PLAYBACK_SPEED,
    FIRE_STRIKE_FLIGHT,
    FIRE_STRIKE_RELEASE_MS,
    SPELL_PROJECTILE_CAST_RELEASE_FRACTION,
} from "../../core/src/settings/fireSpellTiming";
import { glslDeclarations, meshUniformNames } from "./glsl-declarations";
import { NATIVE_MESH_PROGRAMS } from "./native-mesh-programs";

const output = process.argv[2];
const artwork = [
    { id: -1, key: "vfx_ring_fire_hollow_burst_atlas", name: "Vfx Ring Fire Hollow", clip: "burst" },
    { id: -2, key: "vfx_ring_fire_burst_atlas", name: "Vfx Ring Fire", clip: "burst" },
    { id: -3, key: "vfx_meteor_shower_impact_atlas", name: "Vfx Meteor Shower", clip: "impact" },
    { id: -4, key: "vfx_stun_pop_atlas", name: "Vfx Stun", clip: "pop" },
    { id: -5, key: "vfx_whirlpool_swirl_atlas", name: "Vfx Whirlpool", clip: "swirl" },
] as const;
const atlases = [
    animationAtlases["Vfx Ring Fire Hollow"].burst,
    animationAtlases["Vfx Ring Fire"].burst,
    animationAtlases["Vfx Meteor Shower"].impact,
    animationAtlases["Vfx Stun"].pop,
    animationAtlases["Vfx Whirlpool"].swirl,
];
const assets = Object.fromEntries(artwork.map(({ key }) => [key, key]));
const metadata = Object.fromEntries(artwork.map(({ name, clip }, index) => [name, { [clip]: atlases[index] }]));
if (process.env.HOC_ANIMATIONS_LOC) {
    const masters = resolveAnimationsOutputLocation(process.env);
    const releases = join(masters, "q93_atlases_v1");
    const directory = join(output, "Atlases");
    mkdirSync(directory, { recursive: true });
    for (const { key } of artwork) {
        // The status bundler copies the existing mace atlas from the web's asset set.
        if (key === "vfx_stun_pop_atlas") continue;
        // The web ships a Q93 release copy when one exists, and the animation master otherwise.
        const release = join(releases, key, "atlas", `${key}.webp`);
        const stem = key.replace(/_atlas$/, "");
        const source = existsSync(release) ? release : join(masters, stem, "atlas", `${key}.webp`);
        copyFileSync(source, join(directory, `${key}.webp`));
    }
}
writeFileSync(
    join(output, "damage-spells.json"),
    JSON.stringify({
        atlases: artwork.map(({ id, key }, index) => ({ id, resource: `${key}.webp`, ...atlases[index].layout })),
        speed: FIRE_SPELL_PLAYBACK_SPEED,
        releaseFraction: SPELL_PROJECTILE_CAST_RELEASE_FRACTION,
        strikeWindup: FIRE_STRIKE_RELEASE_MS,
        strikeFlight: FIRE_STRIKE_FLIGHT,
        ballFlight: FIREBALL_FLIGHT,
        strikeBurn: FIRE_STRIKE_BURN_MS / FIRE_STRIKE_EXPLOSION_SPEED,
        swordBurn: FIREFORGED_SWORD_BURN_MS,
        fireShieldDelay: FIRE_SHIELD_REFLECTION_DELAY_MS / 1000,
        fireShieldBurn: FIRE_BURN_MAX_SECONDS,
        // CombatVisuals and the screen shake age by 1/240 s on each 60 Hz simulation tick, so one of their seconds
        // lasts four real ones. The Mac schedules the blast, its chain and the shake in real seconds.
        lastFuse: {
            blast: LAST_FUSE_LIFE_S.blast * 4,
            hit: LAST_FUSE_LIFE_S.hit * 4,
            chain: LAST_FUSE_CHAIN_DELAY_S * 4,
        },
        piercingSpearImpact: PIERCING_SPEAR_IMPACT_MS,
        ringLife: FIRE_RING_LIFE_MS,
        meteorLife: METEOR_FALL_MS + METEOR_IMPACT_MS,
        lightningLead: LIGHTNING_LEAD_MS,
        lightningJump: LIGHTNING_JUMP_MS,
        lightningLife: LIGHTNING_LIFE_MS,
        fireWallAfterburn: FIRE_WALL_AFTERBURN_SEC,
        iceFracture: ICE_FRACTURE_SECONDS,
        iceShatter: ICE_SHATTER_SECONDS,
        chakramWoundLife: SLASH_DROP_LIFE,
        zenaBrutality: {
            life: ZENA_BRUTALITY_LIFE,
            // A 60 Hz browser simulation tick advances the effect by 1/240 s.
            agePerSecond: ZENA_BRUTALITY_PLAYBACK_SPEED / 4,
            cuts: Object.fromEntries(Object.keys(BRUTALITY_ANATOMY).map((name) => [name, brutalityCut(name)])),
        },
    }),
);

const iceMaterial = ICE_STATUE_MATERIAL.replace(/\bvec([234])\b/g, "float$1").replace(/\b\d+\.\d+\b/g, "$&f");
writeFileSync(
    join(output, "ice-statue.metal"),
    /* metal */ `
#include <metal_stdlib>
using namespace metal;

struct Vertex { float2 position; float2 uv; };
struct Raster { float4 position [[position]]; float2 uv; };
vertex Raster iceVertex(uint id [[vertex_id]], const device Vertex *vertices [[buffer(0)]]) {
    return {float4(vertices[id].position, 0.0, 1.0), vertices[id].uv};
}

${iceMaterial}

struct IceSurface { float4 crop; float lightFacing; };
fragment float4 iceFragment(Raster in [[stage_in]], constant IceSurface &surface [[buffer(0)]],
                            constant float &broken [[buffer(1)]], texture2d<float> body [[texture(0)]]) {
    constexpr sampler image(coord::normalized, address::clamp_to_zero, filter::linear);
    const float4 crop = surface.crop;
    const float2 texel = 1.0f / float2(body.get_width(), body.get_height());
    const float2 radius = max(texel, ${ICE_RELIEF_SAMPLE_RADIUS}f / max(crop.zw, float2(0.00001f)));
    const float2 x = float2(radius.x, 0);
    const float2 y = float2(0, radius.y);
    return iceStatue(crop.xy + in.uv * crop.zw, body.sample(image, in.uv),
                     body.sample(image, in.uv - x), body.sample(image, in.uv + x),
                     body.sample(image, in.uv - y), body.sample(image, in.uv + y), surface.lightFacing, broken);
}
`,
);

// The effect runtime sends each mesh's triangles already projected to clip space, followed by the remaining
// attributes in declaration order. Each program keeps its helpers in its own namespace.
function meshProgramMetal({ id, vertex, fragment }: (typeof NATIVE_MESH_PROGRAMS)[number]): string {
    const attributes = glslDeclarations(vertex, "in");
    const varyings = glslDeclarations(vertex, "out");
    if (attributes[0]?.name !== "aPosition" || attributes[0].type !== "vec2") {
        throw new Error(`Mesh program ${id} must start with a vec2 aPosition`);
    }
    const width: Record<string, number> = { float: 1, vec2: 2, vec3: 3, vec4: 4 };
    const offsets = new Map<string, number>();
    let stride = 0;
    for (const { type, name } of attributes) {
        if (!width[type]) throw new Error(`Mesh attribute ${name} has unsupported type ${type}`);
        offsets.set(name, stride);
        stride += width[type];
    }
    const assignments = new Map([...vertex.matchAll(/\b(v\w+)\s*=\s*(\w+)\s*;/g)].map(([, to, from]) => [to, from]));
    // Pixi's per-node colour reaches a varying as uWorldColorAlpha; the Canvas applies the alpha, so it is the tint.
    const tinted = varyings.filter(({ name }) => assignments.get(name) === "uWorldColorAlpha");
    const interpolated = varyings.filter((varying) => !tinted.includes(varying));
    const copies = interpolated.map(({ type, name }) => {
        const source = assignments.get(name);
        const offset = source === undefined ? undefined : offsets.get(source);
        if (offset === undefined) throw new Error(`Mesh varying ${name} does not copy an attribute`);
        const parts = Array.from({ length: width[type] }, (_, index) => `a[${offset + index}]`).join(", ");
        return `    out.${name} = ${type}(${parts});`;
    });
    const declarations = /^\s*(in|out|uniform)\s+\w+\s+\w+\s*;\s*$/gm;
    // GLSL's two-argument atan and pow of a negative base with an even whole exponent need explicit Metal forms.
    const source = fragment
        .replace(/^\s*#version[^\n]*$/gm, "")
        .replace(/^\s*precision\s+\w+\s+\w+\s*;\s*$/gm, "")
        .replace(declarations, "")
        .replace(/\bpow\(/g, "glslPow(")
        .replace(/\batan\(/g, "glslAtan(");
    const main = source.indexOf("void main(){");
    if (main < 0) throw new Error(`Mesh program ${id} has no main()`);
    const helpers = source.slice(0, main);
    // An early GLSL return leaves finalColor as written so far.
    const body = source
        .slice(main + "void main(){".length, source.lastIndexOf("}"))
        .replace(/\breturn\s*;/g, "return finalColor;");
    const uniforms = meshUniformNames(fragment).map((name, index) => `    const float ${name} = u[${index + 4}];`);
    return `
namespace program${id} {
${helpers}
struct Raster {
    float4 position [[position]];
${interpolated.map(({ type, name }) => `    ${type} ${name};`).join("\n")}
};
}

vertex program${id}::Raster meshVertex${id}(uint id [[vertex_id]], const device float* data [[buffer(0)]]) {
    const device float* a = data + id * ${stride};
    program${id}::Raster out;
    out.position = float4(a[0], a[1], 0.0, 1.0);
${copies.join("\n")}
    return out;
}

fragment float4 meshFragment${id}(program${id}::Raster raster [[stage_in]], constant float* u [[buffer(0)]]) {
    using namespace program${id};
    const vec4 uColor = vec4(u[0], u[1], u[2], u[3]);
${uniforms.join("\n")}
${interpolated.map(({ type, name }) => `    const ${type} ${name} = raster.${name};`).join("\n")}
${tinted.map(({ type, name }) => `    const ${type} ${name} = uColor;`).join("\n")}
    vec4 finalColor = vec4(0.0);
${body}
    return finalColor;
}
`;
}
writeFileSync(
    join(output, "effect-meshes.metal"),
    `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
// An even whole exponent is a square-like power, whose sign the browser's shader math relies on.
inline float glslPow(float x, float y) {
    return y == floor(y) && fmod(y, 2.0) == 0.0 ? metal::pow(abs(x), y) : metal::pow(x, y);
}
template <typename T> inline T glslPow(T x, T y) { return metal::pow(x, y); }
inline float glslAtan(float y, float x) { return metal::atan2(y, x); }
template <typename T> inline T glslAtan(T value) { return metal::atan(value); }
${NATIVE_MESH_PROGRAMS.map(meshProgramMetal).join("")}
// Pixi's MeshPlane: a premultiplied texture frame on deformed triangles, multiplied by the tint.
struct TexturedRaster { float4 position [[position]]; float2 uv; };
vertex TexturedRaster texturedVertex(uint id [[vertex_id]], const device float* data [[buffer(0)]]) {
    const device float* a = data + id * 4;
    return { float4(a[0], a[1], 0.0, 1.0), float2(a[2], a[3]) };
}
fragment float4 texturedFragment(TexturedRaster raster [[stage_in]], texture2d<float> image [[texture(0)]],
                                 constant float4& tint [[buffer(0)]]) {
    constexpr sampler linear(coord::normalized, address::clamp_to_edge, filter::linear);
    return image.sample(linear, raster.uv) * tint;
}
`,
);

const bundle = await Bun.build({
    entrypoints: [join(import.meta.dir, "native-spell-effects.ts")],
    target: "browser",
    format: "iife",
    minify: true,
    define: { "process.env": "{}" },
    plugins: [
        {
            name: "native-spell-display-list",
            setup(build) {
                build.onResolve({ filter: /^pixi\.js$/ }, () => ({ path: join(import.meta.dir, "spell-drawing.ts") }));
                build.onResolve(
                    { filter: /^(\.\.\/){2}(core\/src\/)?generated\/(image_imports|animation_atlases)$/ },
                    ({ path }) => ({ path, namespace: "mac-spell-assets" }),
                );
                build.onLoad({ filter: /.*/, namespace: "mac-spell-assets" }, () => ({
                    contents: `export const images = ${JSON.stringify(assets)}; export const animationAtlases = ${JSON.stringify(metadata)};`,
                    loader: "js",
                }));
            },
        },
    ],
});
if (!bundle.success) throw new AggregateError(bundle.logs, "Could not bundle the web damage spell renderer");
await Bun.write(join(output, "damage-spells.js"), bundle.outputs[0]);
