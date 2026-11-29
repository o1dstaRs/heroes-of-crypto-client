import { GridConstants } from "@heroesofcrypto/common";
import { TEAM_FLAG_PALETTE_GREEN, TEAM_FLAG_PALETTE_RED } from "./teamColors";

/** Authored in board-world units, except the head clearance and the one-pixel outlines. */
export const battlefieldStackFlag = {
    cellSize: GridConstants.STEP,
    size: {
        width: 0.42,
        height: 0.2,
        minWidth: 29,
        minHeight: 13,
        minAspect: 0.75,
        maxAspect: 2.5,
        notch: 0.14,
        minNotch: 3,
        clearance: 0.04,
        minClearance: 2,
    },
    text: {
        minPreferred: 11,
        minScreen: 9,
        minFitted: 8,
        usableWidth: 0.84,
        estimatedGlyphWidth: 0.62,
        normalScale: 1.15,
        threeDigitScale: 1.45,
        sizeScale: 1.06,
        notchOffset: 0.18,
        shadowBlur: 1,
        shadowDistance: 1,
        shadowAngle: Math.PI / 4,
    },
    cloth: {
        green: TEAM_FLAG_PALETTE_GREEN,
        red: TEAM_FLAG_PALETTE_RED,
        border: 0xb08a45,
        panelLeft: 2,
        panelRight: 1,
        panelY: 2,
        panelRadius: 1,
        panelAlpha: 0.1,
        hemInset: 0.05,
        minHemInset: 1,
        hemWidth: 0.75,
        hemAlpha: 0.32,
    },
    wave: {
        frameMs: 1000 / 20,
        segments: 12,
        amplitude: 0.14,
        cycles: 1.15,
        speed: 2.6,
        topFactor: 0.82,
        cyclopsScale: 1.45,
    },
    pointer: {
        sizeScale: 1.06 * 1.3 * 1.5,
        height: 0.82,
        halfWidth: 0.16,
        minHeight: 8,
        minHalfWidth: 4,
        shaft: 0.42,
        head: 0.47,
        minGap: 2,
        gapHeight: 0.13,
        liftCells: 0.06,
        period: 1.4,
        pulse: 0.08,
        glowMin: 0.32,
        glowPulse: 0.58,
        glowColor: 0xffd05a,
        fill: 0xffc83d,
        border: 0x100d08,
    },
    statuses: { respondSide: 2.25, respondHeight: 0.8 },
} as const;

export function stackFlagClearance(iconSide: number): number {
    const { clearance, minClearance } = battlefieldStackFlag.size;
    return Math.max(minClearance, Math.floor(iconSide * clearance));
}

export function stackFlagPhase(id: string): number {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
    return ((hash % 1000) / 1000) * Math.PI * 2;
}
