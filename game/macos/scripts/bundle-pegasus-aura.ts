import { join } from "node:path";

import {
    pegasusFeatherMaterial,
    pegasusFloorMaterial,
    pegasusWindMaterial,
} from "../../core/src/scenes/PegasusFloorAuraShader";
import { PEGASUS_POWER_CORE, pegasusPowerCoreMaterial } from "../../core/src/scenes/PegasusPowerCore";
import { PEGASUS_AURA_ART } from "../../core/src/scenes/PegasusWingedSwordAura";

const resources = process.argv[2];
if (!resources) throw new Error("Pass the app's Resources directory.");

await Bun.write(
    join(resources, "pegasus-aura.metal"),
    `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
using mat2 = float2x2;
#define mod(x, y) ((x) - (y) * floor((x) / (y)))

struct PegasusVertex { float2 position; float2 uv; };
struct PegasusSample { float4 position [[position]]; float2 uv; };

vertex PegasusSample pegasusVertex(uint id [[vertex_id]], const device PegasusVertex* vertices [[buffer(0)]]) {
    return {float4(vertices[id].position, 0, 1), vertices[id].uv};
}

${pegasusFloorMaterial.replace("const float TAU", "constant float TAU")}
${pegasusWindMaterial}
${pegasusPowerCoreMaterial}

constexpr sampler featherSampler(coord::normalized, address::clamp_to_edge, filter::linear);
#define PEGASUS_ATLAS_ARGUMENT , texture2d<float> atlas
#define PEGASUS_ATLAS_FORWARD , atlas
#define PEGASUS_SAMPLE(uv) atlas.sample(featherSampler, uv)
${pegasusFeatherMaterial}

fragment float4 pegasusWind(PegasusSample sample [[stage_in]], constant float4& clock [[buffer(0)]]) {
    return pegasusWindColor(sample.uv, clock.x) * clock.w;
}

fragment float4 pegasusFeathers(PegasusSample sample [[stage_in]], constant float4& clock [[buffer(0)]],
                               texture2d<float> atlas [[texture(0)]]) {
    return pegasusFeatherColor(sample.uv, clock.x, 0.0, atlas) * clock.w;
}

fragment float4 pegasusCore(PegasusSample sample [[stage_in]], constant float4& clock [[buffer(0)]]) {
    return pegasusPowerCoreColor(sample.uv, clock.x) * clock.w;
}
`,
);
await Bun.write(
    join(resources, "pegasus-aura.json"),
    JSON.stringify({ ...PEGASUS_AURA_ART, core: PEGASUS_POWER_CORE }),
);
