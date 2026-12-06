import { Filter, GlProgram, Matrix, type Sprite } from "pixi.js";
import { WHITE_TIGER_TAIL_GLSL, WHITE_TIGER_TAIL_SPEED } from "./WhiteTigerIdleTail";

/** The tail's sway phase, in radians, at a clock time. */
export function whiteTigerTailPhase(nowMs: number): number {
    return (nowMs * 0.001 * WHITE_TIGER_TAIL_SPEED) % (Math.PI * 2);
}

const vertex = /* glsl */ `
in vec2 aPosition;
out vec2 vBodyCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
uniform mat3 uBodyMatrix;
void main() {
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    gl_Position = vec4(position, 0.0, 1.0);
    vec2 uv = aPosition * uOutputFrame.zw * uInputSize.zw;
    vBodyCoord = (uBodyMatrix * vec3(uv, 1.0)).xy;
}`;
export const WHITE_TIGER_TAIL_FRAGMENT = /* glsl */ `
in vec2 vBodyCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform mat3 uInputMatrix;
uniform float uPhase;
uniform vec4 uInputClamp;
${WHITE_TIGER_TAIL_GLSL}
void main() {
    vec2 destination = vBodyCoord * 768.0;
    vec2 source = destination;
    for (int i = 0; i < 8; i++) source = destination - tigerTailOffset(source);
    vec2 uv = (uInputMatrix * vec3(source / 768.0, 1.0)).xy;
    finalColor = texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw));
}`;

class WhiteTigerTailFilter extends Filter {
    public constructor(private readonly sprite: Sprite) {
        super({
            glProgram: GlProgram.from({ vertex, fragment: WHITE_TIGER_TAIL_FRAGMENT }),
            resolution: "inherit",
            antialias: "inherit",
            resources: {
                tail: {
                    uBodyMatrix: { value: new Matrix(), type: "mat3x3<f32>" },
                    uInputMatrix: { value: new Matrix(), type: "mat3x3<f32>" },
                    uPhase: { value: 0, type: "f32" },
                },
            },
        });
    }
    public update(nowMs: number): void {
        this.resources.tail.uniforms.uPhase = whiteTigerTailPhase(nowMs);
    }
    public override apply(...args: Parameters<Filter["apply"]>): void {
        const uniforms = this.resources.tail.uniforms;
        args[0].calculateSpriteMatrix(uniforms.uBodyMatrix, this.sprite);
        uniforms.uInputMatrix.copyFrom(uniforms.uBodyMatrix).invert();
        super.apply(...args);
    }
}

const filters = new WeakMap<Sprite, WhiteTigerTailFilter>();

/** Keep tail phase continuous through atlas holds and loop boundaries. */
export function syncWhiteTigerIdleTail(sprite: Sprite, enabled: boolean, nowMs: number): void {
    let filter = filters.get(sprite);
    if (enabled && !filter) {
        filter = new WhiteTigerTailFilter(sprite);
        filters.set(sprite, filter);
        const owned = filter;
        sprite.once("destroyed", () => owned.destroy());
    }
    if (!filter) return;
    if (enabled) filter.update(nowMs);
    const installed = sprite.filters ?? [];
    if (installed.includes(filter) === enabled) return;
    const remaining = installed.filter((entry) => entry !== filter);
    sprite.filters = enabled ? [...remaining, filter] : remaining.length ? remaining : null;
}
