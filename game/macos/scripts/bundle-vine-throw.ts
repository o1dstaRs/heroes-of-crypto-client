import { copyFileSync } from "node:fs";
import { join } from "node:path";

import { VINE_BARK_MATERIAL, VINE_PARTICLE_MATERIAL } from "../../core/src/scenes/sandbox/VineMaterialShader";
import {
    VINE_LAYER_TIME_SCALE,
    VINE_THROW_AIM,
    VINE_THROW_WINDUP_MS,
    vineThrowGrowthSeconds,
} from "../../core/src/settings/vineThrowTiming";

const output = process.argv[2];
if (!output) throw new Error("Pass the app's Resources directory.");

const images = process.env.HOC_IMAGES_LOC;
if (images) copyFileSync(join(images, "trent_vine_continuous.webp"), join(output, "trent-vine.webp"));

const bundle = await Bun.build({
    entrypoints: [join(import.meta.dir, "native-vine-effects.ts")],
    target: "browser",
    format: "iife",
    minify: true,
    plugins: [
        {
            name: "native-vine-display-list",
            setup(build) {
                build.onResolve({ filter: /^pixi\.js$/ }, () => ({ path: join(import.meta.dir, "vine-drawing.ts") }));
            },
        },
    ],
});
if (!bundle.success) throw new AggregateError(bundle.logs, "Could not bundle the web vine renderer");

await Promise.all([
    Bun.write(join(output, "vine-throw.js"), bundle.outputs[0]),
    Bun.write(
        join(output, "vine-throw.json"),
        JSON.stringify({
            windup: VINE_THROW_WINDUP_MS / 1000,
            growthBase: vineThrowGrowthSeconds(0) / VINE_LAYER_TIME_SCALE,
            growthPerCell: (vineThrowGrowthSeconds(1) - vineThrowGrowthSeconds(0)) / VINE_LAYER_TIME_SCALE,
            aim: VINE_THROW_AIM,
        }),
    ),
    Bun.write(
        join(output, "vine-throw.metal"),
        `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
constexpr sampler vineSampler(coord::normalized, s_address::repeat, t_address::clamp_to_edge, filter::linear);
#define VINE_SAMPLE(uv) uVine.sample(vineSampler, uv)

struct VineBark {
    texture2d<float> uVine;
    vec2 uTexel;
    float uTime, uLife;
    const float uStraightAlpha = 0;
    ${VINE_BARK_MATERIAL}
};

struct VineParticles {
    float uAge, uSeed, uKind;
    ${VINE_PARTICLE_MATERIAL}
};

struct Vertex { vec2 position; vec2 uv; };
struct Sample { vec4 position [[position]]; vec2 uv; };
vertex Sample vineVertex(uint id [[vertex_id]], const device Vertex* vertices [[buffer(0)]]) {
    return {vec4(vertices[id].position, 0.0, 1.0), vertices[id].uv};
}

fragment vec4 vineBark(Sample sample [[stage_in]], constant vec4* values [[buffer(0)]],
                       constant float& index [[buffer(1)]], texture2d<float> art [[texture(0)]]) {
    const vec4 shade = values[uint(index)];
    const uint tint = uint(shade.z);
    const vec3 color = vec3((tint >> 16) & 255, (tint >> 8) & 255, tint & 255) / 255.0;
    VineBark bark = {art, 1.0 / vec2(art.get_width(), art.get_height()), shade.x, shade.y};
    return bark.vineBarkColor(sample.uv, vec4(color, shade.w));
}

fragment vec4 vineParticle(Sample sample [[stage_in]], constant vec4* values [[buffer(0)]],
                           constant float& index [[buffer(1)]]) {
    const vec4 shade = values[uint(index)];
    VineParticles particles = {shade.x, shade.y, shade.z};
    return particles.vineParticleColor(sample.uv, vec4(1.0, 1.0, 1.0, shade.w));
}
`,
    ),
]);
