import {
    ARACHNA_SPIDER_FRAME_PALETTE_GLSL,
    ARACHNA_SPIDER_MATERIAL_GLSL,
    spiderFrameNeedsPalette,
    spiderFramePaletteUniforms,
} from "../../core/src/scenes/ArachnaSpiderLabPalette";
import { HEALER_LAB_WALK_COLOR_MATRIX } from "../../core/src/scenes/HealerLabWalkPalette";
import {
    MANTICORE_WALK_REGISTRATION,
    manticoreWalkUsesBodyCalibration,
} from "../../core/src/scenes/ManticoreLabPoseCalibration";
import {
    MANTICORE_LAB_TRANSITION_POSES,
    MANTICORE_WALK_LIMBS_GLSL,
} from "../../core/src/scenes/ManticoreLabWalkGeometry";
import { MANTICORE_WALK_PALETTE_GLSL } from "../../core/src/scenes/ManticoreLabWalkPalette";
import { TROLL_LAB_WALK_COLOR_TRANSFERS } from "../../core/src/scenes/TrollLabWalkVisuals";
import {
    VALKYRIE_WALK_PALETTE_GLSL,
    valkyrieUsesFlightPalette,
    valkyrieUsesWalkPalette,
} from "../../core/src/scenes/ValkyrieLabWalk";
import {
    VALKYRIE_WALK_LIMBS_GLSL,
    valkyrieLimbWidth,
    valkyrieWalkPose,
} from "../../core/src/scenes/ValkyrieLabWalkGeometry";

const inputs = /* glsl */ `
in vec2 vBodyCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform mat3 uInputMatrix;

vec4 walkPixel(vec2 uv) {
    // Keep the linear sampler inside the source cel near the atlas edge.
    vec2 tile = vec2(textureSize(uTexture, 0)) * vec2(uInputMatrix[0][0], uInputMatrix[1][1]);
    vec2 edge = 0.5 / tile;
    uv = clamp(uv, edge, 1.0 - edge);
    return texture(uTexture, (uInputMatrix * vec3(uv, 1.0)).xy);
}`;

type Uniforms = Record<string, number | readonly number[]>;
type WalkShader = { fragment: string; uniforms: (frame: number) => Uniforms };

/** A colour pass, `vec4 actionGrade(vec4 premultiplied)`, with its uniforms for one cel. */
type ActionGrade = { glsl: string; uniforms: (frame: number) => Uniforms };

/**
 * Static colour passes the browser runs after every other body pass of a creature, on each action, idle included.
 * The Mac bakes them into each action's atlas, and into the baked idle after the idle's own shader.
 */
const actionGrades: Readonly<Partial<Record<string, (action: string) => ActionGrade>>> = {
    // ArachnaSpiderLabPalette: a painted cel's frame palette, then the material grade.
    "Arachna Spider": (action) => ({
        glsl: /* glsl */ `
uniform float uMatch;
${ARACHNA_SPIDER_FRAME_PALETTE_GLSL}
${ARACHNA_SPIDER_MATERIAL_GLSL}
vec4 actionGrade(vec4 pixel) {
    vec3 rgb = pixel.rgb / max(pixel.a, 0.0001);
    if (uMatch > 0.5) rgb = spiderFramePalette(rgb);
    return vec4(clamp(spiderMaterial(rgb), 0.0, 1.0) * pixel.a, pixel.a);
}`,
        uniforms: (frame) => ({
            uMatch: Number(spiderFrameNeedsPalette(action, frame)),
            ...spiderFramePaletteUniforms(action, frame),
        }),
    }),
};

/** The creature's colour pass over an action's painted cels. */
export function actionShader(creature: string, action: string): WalkShader | undefined {
    const grade = actionGrades[creature]?.(action);
    return (
        grade && {
            fragment: /* glsl */ `${inputs}
${grade.glsl}
void main() {
    finalColor = actionGrade(walkPixel(vBodyCoord));
}`,
            uniforms: grade.uniforms,
        }
    );
}

/** The browser's procedural idle shader followed by the creature's colour pass, as one program. */
export function gradedIdle(
    creature: string,
    fragment: string,
    uniforms: readonly Uniforms[],
): { fragment: string; uniforms: Uniforms[] } | undefined {
    const grade = actionGrades[creature]?.("idle");
    if (!grade) return undefined;
    const entry = /void\s+main\s*\(\s*\)/g;
    if (fragment.match(entry)?.length !== 1) throw new Error("Could not find the idle shader entry for " + creature);
    return {
        fragment: `${fragment.replace(entry, "void idleMain()")}
${grade.glsl}
void main() {
    idleMain();
    finalColor = actionGrade(finalColor);
}`,
        uniforms: uniforms.map((frame, index) => ({ ...frame, ...grade.uniforms(index) })),
    };
}

/** Static passes from the web movement cels, applied before the native atlas is packaged. */
export const walkShaders: Readonly<Partial<Record<string, WalkShader>>> = {
    Manticore: {
        fragment: /* glsl */ `${inputs}
${MANTICORE_WALK_LIMBS_GLSL}
${MANTICORE_WALK_PALETTE_GLSL}
uniform vec4 uRegistration;
uniform float uCalibrated;
uniform float uHasLimbs;
void main() {
    vec2 p = vBodyCoord * 768.0;
    if (uCalibrated > 0.5) p = (p - uRegistration.xy) / uRegistration.z + uRegistration.xy;
    if (min(p.x, p.y) < 0.0 || max(p.x, p.y) > 768.0) {
        finalColor = vec4(0.0);
        return;
    }
    vec4 pixel = walkPixel((uHasLimbs > 0.5 ? manticoreWalkLimbSource(p) : p) / 768.0);
    if (uCalibrated > 0.5) {
        pixel.rgb = manticoreWalkMaterial(pixel.rgb / max(pixel.a, 0.00001)) * pixel.a;
    }
    finalColor = pixel;
}`,
        uniforms: (frame) => {
            const pose = MANTICORE_LAB_TRANSITION_POSES[frame];
            const uniforms: Uniforms = {
                uRegistration: MANTICORE_WALK_REGISTRATION,
                uCalibrated: Number(manticoreWalkUsesBodyCalibration(frame)),
                uHasLimbs: Number(!!pose),
            };
            pose?.bones.forEach((bone, index) => (uniforms[`uBone${index}`] = bone));
            pose?.paws.forEach((paw, index) => (uniforms[`uPaw${index}`] = paw));
            return uniforms;
        },
    },
    Troll: {
        fragment: /* glsl */ `${inputs}
uniform vec3 uGain;
uniform vec3 uOffset;
void main() {
    vec4 pixel = walkPixel(vBodyCoord);
    vec3 rgb = pixel.rgb / max(pixel.a, 0.00001);
    finalColor = vec4(clamp(rgb * uGain + uOffset, 0.0, 1.0) * pixel.a, pixel.a);
}`,
        uniforms: (frame) => {
            const transfer = TROLL_LAB_WALK_COLOR_TRANSFERS[frame];
            return { uGain: transfer?.slice(0, 3) ?? [1, 1, 1], uOffset: transfer?.slice(3) ?? [0, 0, 0] };
        },
    },
    Valkyrie: {
        fragment: /* glsl */ `${inputs}
${VALKYRIE_WALK_LIMBS_GLSL}
${VALKYRIE_WALK_PALETTE_GLSL}
uniform float uRedrawn;
uniform float uInFlight;
void main() {
    if (uRedrawn < 0.5) {
        finalColor = walkPixel(vBodyCoord);
        return;
    }
    vec2 source = valkyrieWalkLimbSource(vBodyCoord * 512.0) / 512.0;
    finalColor = valkyrieGrade(walkPixel(source), uInFlight > 0.5);
}`,
        uniforms: (frame) => ({
            ...valkyrieWalkPose(frame),
            uLegWidth: valkyrieLimbWidth(frame),
            uRedrawn: Number(valkyrieUsesWalkPalette(frame)),
            uInFlight: Number(valkyrieUsesFlightPalette(frame)),
        }),
    },
    Healer: {
        fragment: /* glsl */ `${inputs}
void main() {
    vec4 pixel = walkPixel(vBodyCoord);
    vec3 rgb = pixel.rgb / max(pixel.a, 0.00001);
    vec3 grade = vec3(${[0, 5, 10]
        .map((row) => {
            const gains = HEALER_LAB_WALK_COLOR_MATRIX.slice(row, row + 3).join(", ");
            return `dot(vec3(${gains}), rgb) + (${HEALER_LAB_WALK_COLOR_MATRIX[row + 4]})`;
        })
        .join(", ")});
    finalColor = vec4(clamp(grade, 0.0, 1.0) * pixel.a, pixel.a);
}`,
        uniforms: () => ({}),
    },
};
