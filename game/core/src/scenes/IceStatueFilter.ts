import { Filter, GlProgram, Matrix, type Sprite } from "pixi.js";

import { ICE_RELIEF_SAMPLE_RADIUS, ICE_STATUE_MATERIAL } from "./iceStatueMaterial";

const vertex = /* glsl */ `
in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vBodyCoord;
uniform mat3 uBodyMatrix;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main(void) {
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    gl_Position = vec4(position, 0.0, 1.0);
    vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
    vBodyCoord = (uBodyMatrix * vec3(vTextureCoord, 1.0)).xy;
}
`;

const fragment = /* glsl */ `
in vec2 vTextureCoord;
in vec2 vBodyCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform mat3 uBodyMatrix;
uniform vec4 uInputPixel;
uniform vec4 uInputClamp;
uniform float uBroken;
${ICE_STATUE_MATERIAL}

vec4 iceNeighbor(vec2 offset) {
    return texture(uTexture, clamp(vTextureCoord + offset, uInputClamp.xy, uInputClamp.zw));
}
void main(void) {
    const float radius = ${ICE_RELIEF_SAMPLE_RADIUS};
    vec2 texel = uInputPixel.zw;
    vec2 bodyStep = vec2(length(uBodyMatrix[0].xy), length(uBodyMatrix[1].xy)) * texel;
    vec2 distance = texel * max(vec2(1.0), radius / max(vec2(0.00001), bodyStep));
    vec2 x = vec2(distance.x, 0.0);
    vec2 y = vec2(0.0, distance.y);
    finalColor = iceStatue(vBodyCoord, texture(uTexture, vTextureCoord),
                           iceNeighbor(-x), iceNeighbor(x), iceNeighbor(-y), iceNeighbor(y), 1.0, uBroken);
}
`;

class IceStatueFilter extends Filter {
    public constructor(private readonly body: Sprite) {
        super({
            glProgram: GlProgram.from({ vertex, fragment, preferredFragmentPrecision: "highp" }),
            resolution: "inherit",
            padding: 2,
            resources: {
                ice: {
                    uBodyMatrix: { value: new Matrix(), type: "mat3x3<f32>" },
                    uBroken: { value: 0, type: "f32" },
                },
            },
        });
    }
    public override apply(...args: Parameters<Filter["apply"]>): void {
        args[0].calculateSpriteMatrix(this.resources.ice.uniforms.uBodyMatrix, this.body);
        super.apply(...args);
    }
}

const filters = new WeakMap<Sprite, IceStatueFilter>();

export function syncIceStatue(sprite: Sprite, frozen: boolean, fracture = 0): void {
    let filter = filters.get(sprite);
    if (!filter) {
        if (!frozen) return;
        filter = new IceStatueFilter(sprite);
        filters.set(sprite, filter);
        const owned = filter;
        sprite.once("destroyed", () => owned.destroy());
    }
    const installed = sprite.filters ?? [];
    if (!frozen) {
        if (installed.includes(filter)) {
            const remaining = installed.filter((entry) => entry !== filter);
            sprite.filters = remaining.length ? remaining : null;
        }
        return;
    }
    filter.resources.ice.uniforms.uBroken = fracture;
    if (installed.at(-1) !== filter) {
        sprite.filters = [...installed.filter((entry) => entry !== filter), filter];
    }
}
