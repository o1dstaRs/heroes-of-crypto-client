import { join } from "node:path";

import { GRAVECHAIN_MATERIAL, GRAVECHAIN_STYLE } from "../../core/src/scenes/sandbox/GravechainMaterial";

const output = process.argv[2];
if (!output) throw new Error("Pass the app's Resources directory.");

await Promise.all([
    Bun.write(join(output, "gravechain.json"), JSON.stringify(GRAVECHAIN_STYLE)),
    Bun.write(
        join(output, "gravechain.metal"),
        `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
#define atan(y, x) atan2(y, x)
#define dFdx dfdx
#define dFdy dfdy

${GRAVECHAIN_MATERIAL}

struct GravechainVertex { float2 position; float2 local; };
struct GravechainSample { float4 position [[position]]; float2 local; };

vertex GravechainSample gravechainVertex(uint id [[vertex_id]], const device GravechainVertex* vertices [[buffer(0)]]) {
    return {float4(vertices[id].position, 0., 1.), vertices[id].local};
}

fragment float4 gravechainFragment(GravechainSample sample [[stage_in]], constant float4* patches [[buffer(0)]],
                                   constant float& patch [[buffer(1)]]) {
    return gravechainColor(sample.local, patches[uint(patch)]);
}
`,
    ),
]);
