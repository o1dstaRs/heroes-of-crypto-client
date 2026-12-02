/** Board-cell units and seconds shared by the WebGL and Metal renderers. */
export const GRAVECHAIN_STYLE = {
    travel: 0.24,
    hop: 0.34,
    afterglow: 0.55,
    chainHold: 0.1,
    chainFade: 0.4,
    chainMargin: 0.27,
    chainBottom: -0.25,
    chainTop: 0.52,
    minimumSpan: 0.03,
    shackleWidth: 0.98,
    shackleHeight: 0.68,
};

/** The swept chain, closing iron cuffs, and wisps all use the same premultiplied material. */
export const GRAVECHAIN_MATERIAL = /* glsl */ `
#define PI 3.14159265
#define GHOST vec3(.49, .19, .83)
#define LILAC vec3(.77, .47, 1.)
#define WHITE vec3(.98, .90, 1.)

vec4 pigment(vec3 color, float alpha) {
    return vec4(color * alpha, alpha);
}
vec4 over(vec4 foreground, vec4 background) {
    return foreground + background * (1. - foreground.a);
}
float fillEdge(float sd, float aa) {
    return 1. - smoothstep(-aa, aa, sd);
}
float halo(float distance, float radius) {
    return pow(1. - smoothstep(0., radius, distance), 2.);
}
float arcHeight(float x, float span) {
    return sin(clamp(x / span, 0., 1.) * PI) * min(.23, span * .17);
}
float ironRadius(vec2 p) {
    return length(vec2(max(abs(p.x) - .050, 0.), p.y));
}

vec4 linkMetal(vec2 p, float index, float aa, float charge) {
    float narrow = step(.25, fract(index * .5));
    p.y /= mix(1., .51, narrow);
    float radius = ironRadius(p);
    float sd = abs(radius - .040) - .013;
    float edge = fillEdge(sd, aa * mix(.8, 1.25, narrow));
    float keyLight = smoothstep(-.040, .045, p.y - .21 * p.x);
    float bevel = 1. - smoothstep(.001, .016, abs(radius - .042));
    vec3 steel = mix(vec3(.12, .10, .20), vec3(.65, .60, .78), keyLight * (.48 + .52 * bevel));
    steel = mix(steel, LILAC, charge * bevel * .64);
    vec4 shadow = pigment(vec3(.085, .035, .13), fillEdge(sd - .012, aa) * .82);
    return over(pigment(steel, edge), shadow);
}

vec4 travellingChain(vec2 p, float age, float span, float aa) {
    float progress = clamp(1. + age / ${GRAVECHAIN_STYLE.travel}, 0., 1.);
    float head = span * progress;
    float remain = 1. - smoothstep(${GRAVECHAIN_STYLE.chainHold}, ${GRAVECHAIN_STYLE.chainHold + GRAVECHAIN_STYLE.chainFade}, age);
    float open = smoothstep(0., .12, progress);
    float dy = p.y - arcHeight(p.x, span);
    float along = clamp(p.x, 0., head);
    float distance = length(p - vec2(along, arcHeight(along, span)));
    float pulse = exp(-abs(head - p.x) * 6.) * (1. - smoothstep(.0, .22, age));
    float current = .5 + .5 * sin(p.x * 36. - age * 28.);
    vec4 color = pigment(GHOST, halo(distance, .18) * (.30 + .28 * pulse));
    float run = fillEdge(distance - .021, aa);
    color = over(pigment(GHOST, run * (.27 + .34 * current)), color);

    float count = max(3., floor(span / .142 + .5));
    float pitch = span / count;
    float nearest = floor(p.x / pitch + .5);
    // Only the three nearest lobes can overlap. With alternating flat and turned links
    // the eye reads one interlocked chain, including at oblique angles and small zooms.
    for (int order = -1; order <= 1; order++) {
        float index = nearest + float(order);
        if (index < 0. || index > count) continue;
        float x = index * pitch;
        float reveal = smoothstep(-.018, .065, head - x + .015);
        if (reveal <= 0.) continue;
        float slope = cos(x / span * PI) * PI * min(.23, span * .17) / span;
        vec2 axis = normalize(vec2(1., slope));
        vec2 offset = p - vec2(x, arcHeight(x, span));
        vec2 local = vec2(dot(offset, axis), dot(offset, vec2(-axis.y, axis.x)));
        float energy = exp(-abs(head - x) * 5.) * (.55 + .45 * current) * (1. - smoothstep(.02, .3, age));
        color = over(linkMetal(local, index, aa, energy) * reveal, color);
    }

    float trail = fillEdge(abs(dy - .053 * sin(p.x * 31. - age * 25.)) - .009, aa);
    color = over(pigment(LILAC, trail * pulse * smoothstep(0., .08, p.x) * fillEdge(p.x - head, aa) * .68), color);
    vec2 tip = p - vec2(head, arcHeight(head, span));
    float headLight = (1. - smoothstep(-.035, .19, age)) * open;
    color = over(pigment(LILAC, halo(length(tip), .23) * headLight * .81), color);
    float fang = fillEdge(abs(tip.x) * .64 + abs(tip.y) - .039, aa);
    color = over(pigment(WHITE, fang * headLight), color);
    return color * (open * remain);
}

vec4 relayWisp(vec2 p, float age, float aa) {
    float t = clamp(age / ${GRAVECHAIN_STYLE.hop}, 0., 1.);
    vec2 floorPoint = p / vec2(1., .60);
    float r = length(floorPoint);
    float wake = abs(r - (.11 + t * .43));
    float sweep = .66 + .34 * cos(8. * floorPoint.x + 3. * floorPoint.y - 5. * t);
    vec4 shade = pigment(GHOST, halo(r, .36) * .32);
    shade = over(pigment(LILAC, fillEdge(wake - .012, aa) * .48 * sweep), shade);
    return shade * pow(1. - t, 1.6);
}

vec4 closingShackle(vec2 p, float age, float aa) {
    float phase = clamp(age / ${GRAVECHAIN_STYLE.afterglow}, 0., 1.);
    float close = 1. - pow(1. - smoothstep(0., .14, age), 2.);
    float vanish = 1. - smoothstep(.32, 1., phase);
    float flash = exp(-abs(age - .12) * 17.);
    vec2 floorPoint = p / vec2(1., .60);
    float r = length(floorPoint);
    float shockRadius = .18 + phase * .61;
    float wave = abs(r - shockRadius);
    vec4 color = pigment(GHOST, halo(r, .72) * (.16 + flash * .22));
    color = over(pigment(LILAC, (fillEdge(wave - .012, aa) * .54 + halo(wave, .101) * .33) *
                         (1. - phase) * (1. - phase)), color);
    float radius = mix(.40, .29, close);
    float glow = .36 + .64 * flash;
    for (int side = -1; side <= 1; side += 2) {
        float signX = float(side);
        vec2 cuff = floorPoint - vec2(signX * (1. - close) * .175, 0.);
        float angle = atan(cuff.y, cuff.x + .000001);
        float tile = abs(fract(angle * (8. / PI) + .5) - .5);
        float rim = length(cuff) - radius;
        float halfCuff = fillEdge(-cuff.x * signX + .012, aa);
        float seams = smoothstep(.42, .50, tile);
        float collar = fillEdge(abs(rim) - (.050 - .012 * seams), aa) * halfCuff;
        float groove = halo(abs(rim + .01), .048) * (1. - seams * .66);
        float edge = fillEdge(abs(rim - .037) - .008, aa) * .87;
        float light = clamp(.27 + .57 * sin(angle + .69) + .24 * groove, .12, .94);
        vec3 metal = mix(vec3(.095, .057, .15), vec3(.51, .38, .64), light);
        metal = mix(metal, LILAC, edge * .48 + groove * flash * .61);
        color = over(pigment(GHOST, halo(abs(rim), .107) * halfCuff * glow), color);
        color = over(pigment(metal, collar * .96), color);
        float engraving = fillEdge(abs(rim - .118) + (tile * .18) - .030, aa) * halfCuff;
        color = over(pigment(LILAC, engraving * (.34 + glow * .55)), color);
    }
    float lockPins = length(vec2(p.x, abs(p.y) - .188));
    color = over(pigment(WHITE, fillEdge(lockPins - .032, aa) * close * (.24 + .76 * flash)), color);

    for (int i = 0; i < 8; i++) {
        float id = float(i);
        float angle = id * (PI * .25) + .22;
        float speed = .48 + .24 * fract(id * .37);
        vec2 center = vec2(cos(angle), sin(angle) * .55) * (.22 + phase * speed)
                    + vec2(0., .24 * sin(phase * 2.5));
        float d = length((p - center) * vec2(1.3, .71));
        float spark = fillEdge(d - (.018 + .010 * fract(id * .61)) * (1. - phase), aa);
        color = over(pigment(WHITE, spark * max(0., 1. - phase * 1.2) * .86), color);
    }
    return color * vanish;
}

vec4 gravechainColor(vec2 p, vec4 parameters) {
    float aa = clamp(max(length(dFdx(p)), length(dFdy(p))) * .64, .003, .045);
    float age = parameters.x;
    if (parameters.z < .5) return travellingChain(p, age, parameters.y, aa);
    if (parameters.z < 1.5) return closingShackle(p, age, aa);
    return relayWisp(p, age, aa);
}
`;
