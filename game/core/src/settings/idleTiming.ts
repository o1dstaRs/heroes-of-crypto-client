import { onMacPreferenceChange } from "./macPreferences";

/** Stable per-stack phase for idle and status motion, including recreated ranked units. */
export function refreshedIdlePhaseRatio(unitId: string, unitName: string): number {
    const value = `${unitName}:${unitId}`;
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 0x100000000;
}

const STORAGE_KEY = "hoc:staggerDuplicateIdle";
const listeners = new Set<() => void>();
let enabled = true;
try {
    enabled = globalThis.localStorage?.getItem(STORAGE_KEY) !== "0";
} catch {
    // Keep the default when browser storage is unavailable.
}

export const getStaggerDuplicateIdle = (): boolean => enabled;
export const subscribeStaggerDuplicateIdle = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};
const applyStaggerDuplicateIdle = (value: boolean): void => {
    enabled = value;
    for (const listener of listeners) listener();
};
export function setStaggerDuplicateIdle(value: boolean): void {
    try {
        globalThis.localStorage?.setItem(STORAGE_KEY, value ? "1" : "0");
    } catch {
        // The preference still applies for the current session.
    }
    applyStaggerDuplicateIdle(value);
}

onMacPreferenceChange([STORAGE_KEY], () => {
    try {
        const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
        if (stored !== null && stored !== undefined && (stored !== "0") !== enabled) {
            applyStaggerDuplicateIdle(stored !== "0");
        }
    } catch {
        // Keep the current preference when browser storage is unavailable.
    }
});

// Each board owns its ordering. Recreated units retain their slot; removal never
// renumbers survivors or jumps their phase. The whole registry expires with the board.
interface IdleSlot {
    ordinal: number;
    alive?: () => boolean;
}
const boards = new WeakMap<object, Map<string, Map<string, IdleSlot>>>();
export function duplicateIdleOrdinal(board: object, name: string, id: string, alive?: () => boolean): number {
    let names = boards.get(board);
    if (!names) boards.set(board, (names = new Map()));
    let ids = names.get(name);
    if (!ids) names.set(name, (ids = new Map()));
    let slot = ids.get(id);
    if (!slot) {
        // Rematches may reuse the same container after destroying its entire army.
        if ([...ids.values()].every((entry) => entry.alive && !entry.alive())) ids.clear();
        ids.set(id, (slot = { ordinal: ids.size, alive }));
    }
    return slot.ordinal;
}

/** Only the idle clock changes; the first instance keeps its existing timing. */
export function duplicateIdleOffsetMs(ordinal: number): number {
    return enabled && Number.isFinite(ordinal) ? Math.max(0, Math.floor(ordinal)) * 733 : 0;
}
