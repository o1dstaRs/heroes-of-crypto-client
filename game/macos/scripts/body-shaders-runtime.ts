import { bodyShade } from "./body-shaders";

// The app calls this from JavaScriptCore for each cel of a creature with a browser body filter.
(globalThis as Record<string, unknown>).hocBodyShade = (
    creature: string,
    key: string,
    frame: number,
    idleMs: number,
    nowMs: number,
    actionMs: number,
) => bodyShade(creature, key, frame, idleMs, nowMs, actionMs) ?? null;
