import {
    DUST_FRAGMENT,
    DUST_VERTEX,
    STONE_FRAGMENT,
    STONE_VERTEX,
} from "../../core/src/scenes/sandbox/CyclopsFractureShaders";
import { CANNON_GAS_FRAGMENT } from "../../core/src/scenes/TsarCannonGas";
import {
    RESURRECTION_LIGHT_FRAGMENT,
    RESURRECTION_SIGIL_FRAGMENT,
    RESURRECTION_VERTEX,
} from "../../core/src/scenes/sandbox/ResurrectionShaders";
import {
    WHIRLPOOL_FRAGMENT,
    WHIRLPOOL_SPRAY_FRAGMENT,
    WHIRLPOOL_VERTEX,
} from "../../core/src/scenes/sandbox/WhirlpoolShaders";

// The browser shades the Tsar Cannon's engine bursts as a filter over a 640 x 480 sprite. The Mac draws the same
// rectangle as a two-triangle mesh whose UVs span it, so the filter's fragment runs unchanged.
const CANNON_GAS_QUAD_VERTEX = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUv;
void main(){vUv=aUV;}
`;

// Web effects that draw Pixi meshes with their own GLSL. The damage-spell runtime registers these with the mock Pixi
// layer, which records each mesh with its program id, and the bundler converts the same sources to Metal, so the Mac
// shades the browser's geometry with the browser's math. The mock itself never imports them: other native bundles
// share it and must not pull these effect modules in.
export const NATIVE_MESH_PROGRAMS = [
    { id: 1, vertex: STONE_VERTEX, fragment: STONE_FRAGMENT },
    { id: 2, vertex: DUST_VERTEX, fragment: DUST_FRAGMENT },
    { id: 3, vertex: RESURRECTION_VERTEX, fragment: RESURRECTION_LIGHT_FRAGMENT },
    { id: 4, vertex: RESURRECTION_VERTEX, fragment: RESURRECTION_SIGIL_FRAGMENT },
    // Drawn by Swift on the cannon's body (`BattleCannonGas.program`), not by the effect runtime.
    { id: 5, vertex: CANNON_GAS_QUAD_VERTEX, fragment: CANNON_GAS_FRAGMENT },
    { id: 6, vertex: WHIRLPOOL_VERTEX, fragment: WHIRLPOOL_FRAGMENT },
    { id: 7, vertex: WHIRLPOOL_VERTEX, fragment: WHIRLPOOL_SPRAY_FRAGMENT },
] as const;
