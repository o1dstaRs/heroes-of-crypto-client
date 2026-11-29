import { join } from "node:path";

import {
    waterRefractionFunctions,
    waterShieldMaterial,
    waterSurfaceFunctions,
} from "../../core/src/scenes/WaterShieldShader";
import {
    WATER_SHIELD_BREAK_MS,
    WATER_SHIELD_FILM_SECONDS,
    WATER_SHIELD_LAYOUT,
    WATER_SHIELD_RING_BREAK_MS,
} from "../../core/src/scenes/waterShieldTiming";

const output = process.argv[2];
if (!output) throw new Error("Pass the app's Resources directory.");

await Bun.write(
    join(output, "water-shield.json"),
    JSON.stringify({
        ...WATER_SHIELD_LAYOUT,
        shellSeconds: WATER_SHIELD_BREAK_MS / 1000,
        ringSeconds: WATER_SHIELD_RING_BREAK_MS / 1000,
        filmSeconds: WATER_SHIELD_FILM_SECONDS,
    }),
);

const material = waterShieldMaterial("metal").replace(/(?<![\w.])(?:\d+\.\d*|\.\d+)(?![\w.])/g, "$&f");
await Bun.write(
    join(output, "water-shield.metal"),
    /* metal */ `#include <metal_stdlib>
using namespace metal;
using vec2 = float2;
using vec3 = float3;
using vec4 = float4;
#define atan(y,x) atan2(y,x)
#define mod(x,y) ((x) - (y) * floor((x) / (y)))

struct Vertex { float2 position; float2 uv; };
struct Raster { float4 position [[position]]; float2 uv; };
vertex Raster waterShieldVertex(uint id [[vertex_id]], const device Vertex *vertices [[buffer(0)]]) {
    return {float4(vertices[id].position, 0.0, 1.0), vertices[id].uv};
}

${material}

fragment float4 waterShieldFragment(Raster input [[stage_in]], constant float4 &state [[buffer(0)]],
                                    constant float &front [[buffer(1)]]) {
    return waterShieldFilm(input.uv, state.x, state.y, front, state.z, state.w);
}
`,
);

await Bun.write(
    join(output, "water-shield-optics.cikernel"),
    /* glsl */ `
${waterSurfaceFunctions}
${waterRefractionFunctions}

float bodyAlpha(sampler body, vec4 bounds, vec2 p) {
    vec2 inside = step(bounds.xy,p)*step(p,bounds.zw);
    return sample(body,samplerTransform(body,p)).a*inside.x*inside.y;
}
vec4 filmPixel(sampler film, vec4 bounds, vec2 p) {
    vec2 inside = step(bounds.xy,p)*step(p,bounds.zw);
    return sample(film,samplerTransform(film,p))*inside.x*inside.y;
}
vec4 behindFilm(vec4 composite, vec4 film) {
    return clamp((composite-film)/max(1.-film.a,.01),0.,1.);
}
kernel vec4 water(sampler scene, sampler body, sampler film, vec4 region, vec4 bounds, vec4 filmBounds,
                 vec4 state, vec2 filmState) {
    vec2 p = destCoord();
    vec4 unchanged = sample(scene,samplerTransform(scene,p));
    // Core Image is y-up. The web material measures from the sprite's top-left UV even when mirrored.
    vec2 axes = vec2(region.z*filmState.x,-region.w);
    vec2 q = (p-region.xy)/axes;
    if (length(q)>1.08 || state.z>=${WATER_SHIELD_FILM_SECONDS}) return unchanged;
    vec3 wave = waterWaves(q,state.y);
    float surface = length(q)-wave.x;
    vec2 x = q+vec2(1./axes.x,0.);
    vec2 y = q+vec2(0.,1./axes.y);
    float aa = max(abs(length(x)-waterWaves(x,state.y).x-surface)+abs(length(y)-waterWaves(y,state.y).x-surface),.002);
    float mask = (1.-smoothstep(1.-aa,1.+aa,surface))*waterRemaining(q,state.z)*state.x;
    vec2 bend = waterDisplacement(q,surface,wave.yz);
    vec2 offset = bend*axes;
    offset *= min(1.,4.*state.w/max(length(offset),.001))*state.x;
    float silhouette = max(bodyAlpha(body,bounds,p),max(bodyAlpha(body,bounds,p+offset*.5),bodyAlpha(body,bounds,p+offset)));
    offset *= mix(1.,.12,smoothstep(.015,.55,silhouette))*waterDisplacedMask(q+bend,state.y);
    vec2 displaced = p+offset;
    vec4 sceneAtDisplaced = sample(scene,samplerTransform(scene,displaced));
    // The film is already in the depth-sorted Canvas. Bend the colour behind it and keep its own highlights fixed.
    vec4 front = filmPixel(film,filmBounds,p)*filmState.y;
    vec4 displacedFilm = filmPixel(film,filmBounds,displaced)*filmState.y;
    vec4 bent = front+behindFilm(sceneAtDisplaced,displacedFilm)*(1.-front.a);
    return mix(unchanged,bent,mask);
}
`,
);
