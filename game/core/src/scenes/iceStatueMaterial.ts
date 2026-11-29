// GLSL and Metal use the same palette, facets and fracture lines. The renderer
// supplies body-local UVs and the premultiplied pixels of the creature itself.
export const ICE_STATUE_MATERIAL = /* glsl */ `
float iceFacet(vec2 p) {
    vec2 cell = floor(p);
    vec2 face = fract(p);
    cell += step(1.0, face.x + face.y) * vec2(1.43, 2.37);
    return fract(dot(cell, vec2(0.371, 0.619)));
}

float iceSeam(vec2 p, vec2 a, vec2 b) {
    vec2 line = b - a;
    vec2 delta = p - a;
    float t = clamp(dot(delta, line) / dot(line, line), 0.0, 1.0);
    return length(delta - line * t);
}

vec4 iceStatue(vec2 p, vec4 pixel, float bevel, float broken) {
    vec3 source = pixel.rgb / max(0.00001, pixel.a);
    float relief = pow(clamp(dot(source, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), 0.62);
    vec2 plane = vec2(p.x * 7.0 + p.y * 3.1, p.y * 7.5 - p.x * 1.9);
    float facet = iceFacet(plane);
    float smallerFacet = iceFacet(plane * 2.17 + vec2(1.9, 0.6));
    float shine = pow(max(0.0, 1.0 - abs(p.x * 0.83 + p.y - 0.66) * 2.1), 4.0);
    float lighting = clamp(0.12 + 0.56 * relief + 0.19 * facet + 0.075 * smallerFacet + 0.13 * shine, 0.0, 1.0);
    vec3 blue = mix(vec3(0.035, 0.29, 0.58), vec3(0.38, 0.78, 0.98), smoothstep(0.08, 0.66, lighting));
    blue = mix(blue, vec3(0.90, 0.98, 1.0), smoothstep(0.56, 1.0, lighting) * 0.86);
    blue = mix(blue, vec3(0.79, 0.96, 1.0), clamp(bevel * 1.1, 0.0, 0.85));
    if (broken > 0.0) {
        vec2 hub = vec2(0.49, 0.47);
        vec2 top = vec2(0.41, 0.34);
        vec2 left = vec2(0.32, 0.56);
        vec2 bottom = vec2(0.56, 0.62);
        vec2 right = vec2(0.65, 0.40);
        float crack = min(iceSeam(p, hub, top), iceSeam(p, top, vec2(0.46, 0.06)));
        crack = min(crack, min(iceSeam(p, hub, left), iceSeam(p, left, vec2(0.02, 0.65))));
        crack = min(crack, min(iceSeam(p, hub, bottom), iceSeam(p, bottom, vec2(0.44, 1.04))));
        crack = min(crack, min(iceSeam(p, hub, right), iceSeam(p, right, vec2(0.94, 0.42))));
        crack = min(crack, min(iceSeam(p, right, vec2(0.70, 0.23)), iceSeam(p, bottom, vec2(0.85, 0.75))));
        blue = mix(blue, vec3(0.10, 0.45, 0.77), (1.0 - smoothstep(0.008, 0.021, crack)) * 0.7);
        blue = mix(blue, vec3(0.93, 0.99, 1.0), (1.0 - smoothstep(0.002, 0.008, crack)) * broken);
    }
    return vec4(blue * pixel.a, pixel.a);
}
`;
