import { join } from "node:path";

import { CHARGE_NOISE_SIZE, chargeDustMaterial } from "../../core/src/scenes/sandbox/NomadChargeDustShader";
import {
    NOMAD_CHARGE_CYCLE_CELLS,
    NOMAD_CHARGE_GAIT_MULTIPLIER,
    NOMAD_HOOF_PHASES,
    RAPID_CHARGE_TIMING,
    stepChargeEarth,
} from "../../core/src/scenes/sandbox/NomadChargeEarthPhysics";

const output = process.argv[2];
if (!output) throw new Error("Pass the app's Resources directory.");

const frameCount = 24;
const frameSize = 64;
const simulationRate = 120;
let seed = 7391;
const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
};

// Sample a few deterministic hoof contacts in cell units. Swift reuses them along the actual route.
// The web's earth integrator supplies the drag, lift, bounces and settling without tracking frame deltas.
const contacts = Array.from({ length: 4 }, () => {
    const puffs = Array.from({ length: 2 }, () => ({
        spread: (random() - 0.5) * 0.45,
        kick: 0.9 + random() * 0.9,
        rise: 0.3 + random() * 0.6,
        life: 0.85 + random() * 0.4,
        radius: 0.27 + random() * 0.28,
        aspect: 1.05 + random() * 0.8,
        seed: random() * 100,
    }));
    const clods = Array.from({ length: 9 }, (_, index) => {
        const spread = (random() - 0.5) * 1.8;
        const kick = 0.8 + random() * 1.4;
        const body = {
            x: 0,
            y: 0,
            z: 0.015,
            vx: -kick,
            vy: spread,
            vz: index < 2 ? 1.7 + random() * 1.1 : 0.6 + random() * 2.2,
            bounces: 0,
        };
        const life = 0.9 + random() * 0.5;
        const size = index < 2 ? 0.085 + random() * 0.045 : 0.012 + random() ** 2 * 0.035;
        const spin = (random() - 0.5) * 19;
        let angle = random() * Math.PI * 2;
        const frames = Array.from({ length: Math.ceil(life * simulationRate) + 1 }, () => {
            const frame = [body.x, body.y, body.z, angle].map((value) => Number(value.toFixed(5)));
            stepChargeEarth(body, 1 / simulationRate, 1);
            angle += (spin / simulationRate) * (body.z > 0 ? 1 : 0.1);
            return frame;
        });
        return { life, size, frames };
    });
    return { puffs, clods };
});

const seeds = contacts.flatMap(({ puffs }) => puffs.map((puff) => puff.seed));
await Promise.all([
    Bun.write(
        join(output, "rapid-charge.json"),
        JSON.stringify({
            ...RAPID_CHARGE_TIMING,
            cycleCells: NOMAD_CHARGE_CYCLE_CELLS,
            gaitMultiplier: NOMAD_CHARGE_GAIT_MULTIPLIER,
            hoofPhases: NOMAD_HOOF_PHASES,
            frameCount,
            frameSize,
            simulationRate,
            noiseSize: CHARGE_NOISE_SIZE,
            contacts,
        }),
    ),
    Bun.write(
        join(output, "rapid-charge.metal"),
        `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
constexpr sampler densitySampler(coord::normalized, address::repeat, filter::linear);
#define CHARGE_DUST_NOISE(p) uNoise.sample(densitySampler,p).r
struct DustMaterial {
    texture3d<float> uNoise;
    float uAge, uSeed;
    ${chargeDustMaterial}
};
struct DustVertex { float2 position; float2 uv; };
struct DustSample { float4 position [[position]]; float2 uv; };
vertex DustSample chargeVertex(uint id [[vertex_id]], const device DustVertex* vertices [[buffer(0)]]) {
    return {float4(vertices[id].position, 0.0, 1.0), vertices[id].uv};
}
constant float seeds[] = {${seeds.join(",")}};
fragment float4 chargeDust(DustSample sample [[stage_in]], texture3d<float> noise [[texture(0)]]) {
    float2 tile = sample.uv * float2(${frameCount}, ${seeds.length});
    float phase = floor(tile.x) / ${frameCount - 1}.0;
    DustMaterial dust = {noise, phase, seeds[uint(tile.y)]};
    return dust.chargeDustColor(float2(fract(tile.x), 1.0 - fract(tile.y)));
}
`,
    ),
]);
