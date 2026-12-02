import { join } from "node:path";

import { BLOOD_PULSE_SPEED } from "../../core/src/scenes/ValkyrieBloodMotion";
import { valkyrieBloodRibbonMaterial } from "../../core/src/scenes/ValkyrieBloodShader";
import { valkyrieBloodDropMaterial } from "../../core/src/scenes/ValkyrieBloodSpray";

const resources = process.argv[2];
if (!resources) throw new Error("Pass the app's Resources directory.");

await Bun.write(
    join(resources, "valkyrie-aura.metal"),
    `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
#define atan(y, x) atan2(y, x)
#define mod(x, y) ((x) - (y) * floor((x) / (y)))

struct BloodVertex { float2 position; float2 uv; };
struct BloodSample { float4 position [[position]]; float2 uv; };

vertex BloodSample bloodVertex(uint id [[vertex_id]], const device BloodVertex* vertices [[buffer(0)]]) {
    return {float4(vertices[id].position, 0.0, 1.0), vertices[id].uv};
}

${valkyrieBloodRibbonMaterial}
${valkyrieBloodDropMaterial}

fragment float4 bloodRibbon(BloodSample sample [[stage_in]], constant float4& clock [[buffer(0)]]) {
    return valkyrieBloodRibbon(sample.uv, clock.x, clock.y, ${BLOOD_PULSE_SPEED}) * clock.z;
}

fragment float4 bloodDrop(BloodSample sample [[stage_in]], constant float4* uniforms [[buffer(0)]],
                          constant float& index [[buffer(1)]]) {
    return valkyrieBloodDrop(sample.uv, uniforms[uint(index)]) * uniforms[0].w;
}
`,
);

const bundle = await Bun.build({
    entrypoints: [join(import.meta.dir, "valkyrie-blood-frames.ts")],
    outdir: resources,
    format: "iife",
    target: "browser",
    minify: true,
    define: { "process.env": "{}" },
});
if (!bundle.success) throw new Error("Could not bundle Valkyrie's blood motion.");
