import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { resolveAnimationsOutputLocation } from "../../core/src/assetLocations";
import { animationAtlases } from "../../core/src/generated/animation_atlases";
import { ICE_RELIEF_SAMPLE_RADIUS, ICE_STATUE_MATERIAL } from "../../core/src/scenes/iceStatueMaterial";
import { SLASH_DROP_LIFE } from "../../core/src/scenes/sandbox/BloodImpactVfx";
import { BRUTALITY_ANATOMY } from "../../core/src/scenes/sandbox/brutality_anatomy";
import { FIRE_SHIELD_REFLECTION_DELAY_MS } from "../../core/src/scenes/sandbox/fireShieldCasters";
import { ICE_FRACTURE_SECONDS, ICE_SHATTER_SECONDS } from "../../core/src/scenes/sandbox/IceShatter";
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

const output = process.argv[2];
const artwork = [
    { id: -1, key: "vfx_ring_fire_hollow_burst_atlas", name: "Vfx Ring Fire Hollow", clip: "burst" },
    { id: -2, key: "vfx_ring_fire_burst_atlas", name: "Vfx Ring Fire", clip: "burst" },
    { id: -3, key: "vfx_meteor_shower_impact_atlas", name: "Vfx Meteor Shower", clip: "impact" },
    { id: -4, key: "vfx_stun_pop_atlas", name: "Vfx Stun", clip: "pop" },
] as const;
const atlases = [
    animationAtlases["Vfx Ring Fire Hollow"].burst,
    animationAtlases["Vfx Ring Fire"].burst,
    animationAtlases["Vfx Meteor Shower"].impact,
    animationAtlases["Vfx Stun"].pop,
];
const assets = Object.fromEntries(artwork.map(({ key }) => [key, key]));
const metadata = Object.fromEntries(artwork.map(({ name, clip }, index) => [name, { [clip]: atlases[index] }]));
if (process.env.HOC_ANIMATIONS_LOC) {
    const releases = join(resolveAnimationsOutputLocation(process.env), "q93_atlases_v1");
    const directory = join(output, "Atlases");
    mkdirSync(directory, { recursive: true });
    for (const { key } of artwork) {
        // The status bundler copies the existing mace atlas from the web's asset set.
        if (key === "vfx_stun_pop_atlas") continue;
        copyFileSync(join(releases, key, "atlas", `${key}.webp`), join(directory, `${key}.webp`));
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
