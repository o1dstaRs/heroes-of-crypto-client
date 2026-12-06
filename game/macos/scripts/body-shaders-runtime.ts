import { bodyLight, bodyShade } from "./body-shaders";

// The app calls this from JavaScriptCore for each cel of a creature with a browser body filter.
(globalThis as Record<string, unknown>).hocBodyShade = (
    creature: string,
    key: string,
    frame: number,
    idleMs: number,
    nowMs: number,
    actionMs: number,
) => bodyShade(creature, key, frame, idleMs, nowMs, actionMs) ?? null;

// And for the additive light a creature's overlay adds over its cel, `progress` of the way through the frame.
(globalThis as Record<string, unknown>).hocBodyLight = (
    creature: string,
    key: string,
    frame: number,
    progress: number,
) => bodyLight(creature, key, frame, progress) ?? null;
