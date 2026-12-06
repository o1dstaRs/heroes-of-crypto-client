import {
    DUST_FRAGMENT,
    DUST_VERTEX,
    STONE_FRAGMENT,
    STONE_VERTEX,
} from "../../core/src/scenes/sandbox/CyclopsFractureShaders";
import {
    RESURRECTION_LIGHT_FRAGMENT,
    RESURRECTION_SIGIL_FRAGMENT,
    RESURRECTION_VERTEX,
} from "../../core/src/scenes/sandbox/ResurrectionShaders";

// Web effects that draw Pixi meshes with their own GLSL. The damage-spell runtime registers these with the mock Pixi
// layer, which records each mesh with its program id, and the bundler converts the same sources to Metal, so the Mac
// shades the browser's geometry with the browser's math. The mock itself never imports them: other native bundles
// share it and must not pull these effect modules in.
export const NATIVE_MESH_PROGRAMS = [
    { id: 1, vertex: STONE_VERTEX, fragment: STONE_FRAGMENT },
    { id: 2, vertex: DUST_VERTEX, fragment: DUST_FRAGMENT },
    { id: 3, vertex: RESURRECTION_VERTEX, fragment: RESURRECTION_LIGHT_FRAGMENT },
    { id: 4, vertex: RESURRECTION_VERTEX, fragment: RESURRECTION_SIGIL_FRAGMENT },
] as const;
