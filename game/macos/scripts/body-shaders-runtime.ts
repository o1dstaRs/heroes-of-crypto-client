import { bodyShade } from "./body-shaders";

// The app calls this from JavaScriptCore for each cel of a creature with a browser body filter.
(globalThis as Record<string, unknown>).hocBodyShade = (
    creature: string,
    key: string,
    frame: number,
    idleMs: number,
    nowMs: number,
) => {
    const shade = bodyShade(creature, key, frame, idleMs, nowMs);
    return shade ? { program: shade.program, uniforms: shade.uniforms } : null;
};
