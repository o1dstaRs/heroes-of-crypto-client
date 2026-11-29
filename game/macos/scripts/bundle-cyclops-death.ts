import { join } from "node:path";
import {
    GORE_FRAGMENT_MATH,
    GORE_HASH,
    GORE_MIST_MATH,
    GORE_MIST_NOISE,
    GORE_VERTEX_MATH,
} from "../../core/src/scenes/sandbox/CyclopsGoreShaders.js";

const resources = process.argv[2];
if (!resources) throw new Error("Pass the app's Resources directory.");

await Bun.write(
    join(resources, "cyclops-death.metal"),
    `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
using mat2 = float2x2;

struct Uniforms {
    vec4 bodyAnchor;
    vec4 directionTimeCell;
    vec4 floorSeedRadius;
    vec4 projection;
};

struct Fragment {
    float4 position [[position]];
    float2 uv;
    float2 centerUV;
    float2 corner;
    float release;
    float fade;
    float seed;
};

struct Mist {
    float4 position [[position]];
    float2 point;
};

constant vec2 corners[] = {
    vec2(0,0), vec2(1,0), vec2(1,1), vec2(0,0), vec2(1,1), vec2(0,1)
};

float4 project(vec2 point, vec4 projection) {
    return vec4(projection.xy + point * projection.zw, 0.0, 1.0);
}

${GORE_HASH}
vertex Fragment fragmentVertex(uint vertexID [[vertex_id]], uint particle [[instance_id]],
                               constant Uniforms& u [[buffer(0)]]) {
    const vec2 corner = corners[vertexID];
    const vec2 grid = vec2(particle % 64, particle / 64);
    const vec2 aPosition = (grid + corner) / vec2(64,80);
    const vec2 aCenter = (grid + .5) / vec2(64,80);
    const vec2 aCorner = corner * 2.0 - 1.0;
    const float aSeed = float(particle);
    const vec2 uBody = u.bodyAnchor.xy, uAnchor = u.bodyAnchor.zw;
    const vec2 uDirection = u.directionTimeCell.xy;
    const float uTime = u.directionTimeCell.z, uCell = u.directionTimeCell.w;
    const float uFloor = u.floorSeedRadius.x, uSeed = u.floorSeedRadius.y;
    const vec2 uUvOrigin = vec2(0), uUvX = vec2(1,0), uUvY = vec2(0,1);
    vec2 vUV, vCenterUV, vCorner;
    float vRelease, vFade, vSeed;
    ${GORE_VERTEX_MATH}
    return {project(position, u.projection), vUV, vCenterUV, vCorner, vRelease, vFade, vSeed};
}

constexpr sampler figureSampler(coord::normalized, address::clamp_to_edge, filter::linear);
#define sampleFigure(p) uFigure.sample(figureSampler,p)
fragment float4 fragmentColor(Fragment sample [[stage_in]], texture2d<float> uFigure [[texture(0)]],
                              constant Uniforms& u [[buffer(0)]]) {
    const vec2 vUV = sample.uv, vCenterUV = sample.centerUV, vCorner = sample.corner;
    const float vRelease = sample.release, vFade = sample.fade, vSeed = sample.seed;
    const float uTime = u.directionTimeCell.z;
    const vec4 uColor = vec4(1);
    ${GORE_FRAGMENT_MATH.replace("discard;", "discard_fragment();")}
}

vertex Mist mistVertex(uint vertexID [[vertex_id]], constant Uniforms& u [[buffer(0)]]) {
    const vec2 point = corners[vertexID] * 2.0 - 1.0;
    const float center = u.floorSeedRadius.x + abs(u.bodyAnchor.y) * .43;
    return {project(point * u.floorSeedRadius.z + vec2(0, center), u.projection), point};
}

${GORE_MIST_NOISE}
fragment float4 mistColor(Mist sample [[stage_in]], constant Uniforms& u [[buffer(0)]]) {
    const vec2 vPoint = sample.point;
    const float uTime = u.directionTimeCell.z, uSeed = fmod(u.floorSeedRadius.y, 100.0);
    const vec4 uColor = vec4(1);
    ${GORE_MIST_MATH}
}
`,
);
