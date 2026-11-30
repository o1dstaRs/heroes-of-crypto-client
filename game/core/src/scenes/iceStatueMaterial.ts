// Match the scale of the relief samples on atlas frames and filtered sprites.
export const ICE_RELIEF_SAMPLE_RADIUS = 0.007;

// The same surface shading runs in GLSL and Metal on the creature's premultiplied pixels.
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

float iceRelief(vec4 pixel, float fallback) {
    float luminance = dot(pixel.rgb / max(0.06, pixel.a), vec3(0.2126, 0.7152, 0.0722));
    return mix(fallback, luminance, smoothstep(0.12, 0.9, pixel.a));
}

vec4 iceStatue(vec2 p, vec4 pixel, vec4 leftPixel, vec4 rightPixel, vec4 topPixel, vec4 bottomPixel,
               float lightFacing, float broken) {
    if (pixel.a <= 0.0) return vec4(0.0);
    vec3 source = pixel.rgb / max(0.00001, pixel.a);
    float luminance = clamp(dot(source, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    float relief = pow(luminance, 0.72);
    vec2 plane = vec2(p.x * 6.7 + p.y * 2.9, p.y * 7.4 - p.x * 1.6) + relief * 0.48;
    float facet = iceFacet(plane);
    float fine = iceFacet(plane * 2.36 + vec2(1.9, 0.6));

    // Shade the creature's painted relief and round off its silhouette. Facets add a little
    // variation to the reflected light without replacing the underlying detail.
    vec2 bodySlope = vec2(iceRelief(leftPixel, luminance) - iceRelief(rightPixel, luminance),
                          iceRelief(topPixel, luminance) - iceRelief(bottomPixel, luminance));
    vec2 edgeSlope = vec2(leftPixel.a - rightPixel.a, topPixel.a - bottomPixel.a);
    vec2 slope = bodySlope * 2.0 + edgeSlope * 0.60 + (vec2(facet, fine) - 0.5) * 0.15;
    vec3 normal = normalize(vec3(slope.x * lightFacing, slope.y, 1.0));
    float upperLight = 1.0 - smoothstep(0.16, 0.92, p.y);
    float diffuse = max(0.0, dot(normal, vec3(-0.43, -0.52, 0.738)));
    float sky = pow(max(0.0, dot(normal, vec3(-0.17, -0.23, 0.958))), 8.0);
    float highlight = pow(max(0.0, dot(normal, vec3(-0.29, -0.29, 0.912))), 25.0);
    float glancing = smoothstep(0.12, 0.63, dot(normal.xy, vec2(-0.78, -0.62)));
    float torch = pow(max(0.0, dot(normal, vec3(0.44, 0.13, 0.889))), 21.0);

    float depth = clamp(relief * (0.80 + 0.20 * diffuse) + facet * 0.065 + fine * 0.035, 0.0, 1.0);
    vec3 ice = mix(vec3(0.083, 0.16, 0.23), vec3(0.56, 0.74, 0.84), depth);
    ice = mix(ice, vec3(0.61, 0.76, 0.84), sky * (0.18 + 0.16 * upperLight));
    ice = mix(ice, vec3(0.70, 0.87, 0.95), glancing * (0.13 + 0.075 * facet));
    ice = mix(ice, vec3(0.96, 0.99, 1.0), highlight * (0.58 + 0.21 * upperLight) * (0.68 + 0.32 * fine));
    ice = mix(ice, vec3(0.91, 0.76, 0.58), torch * (0.12 + 0.05 * facet));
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
        ice = mix(ice, vec3(0.10, 0.25, 0.34), (1.0 - smoothstep(0.007, 0.018, crack)) * 0.55 * broken);
        ice = mix(ice, vec3(0.90, 0.97, 0.99), (1.0 - smoothstep(0.0015, 0.006, crack)) * 0.9 * broken);
    }
    return vec4(ice * pixel.a, pixel.a);
}
`;
