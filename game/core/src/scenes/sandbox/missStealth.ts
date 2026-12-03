export const MISS_STEALTH = {
    durationMs: 440,
    peakMs: 72,
    minimumOpacity: 0.52,
    echo: { color: 0x20f696, opacity: 0.64, shift: -0.14 },
    scan: { color: 0xc4ffdf, opacity: 0.92, shift: 0.046 },
    // Fractions of the painted frame, measured left to right and down from the sweep.
    bands: [
        { x: 0.05, y: -0.12, width: 0.59, height: 0.019 },
        { x: 0, y: -0.035, width: 1, height: 0.053 },
        { x: 0.4, y: 0.038, width: 0.56, height: 0.028 },
        { x: 0.13, y: 0.116, width: 0.32, height: 0.014 },
    ],
} as const;

export interface MissStealthFrame {
    opacity: number;
    strength: number;
    echoTravel: number;
    scanLine: number;
}

export function sampleMissStealth(elapsedMs: number): MissStealthFrame | undefined {
    const { durationMs, peakMs, minimumOpacity } = MISS_STEALTH;
    if (!(elapsedMs >= 0 && elapsedMs < durationMs)) return undefined;
    const progress = elapsedMs / durationMs;
    const envelope = Math.min(elapsedMs / peakMs, (durationMs - elapsedMs) / (durationMs - peakMs));
    const strength = envelope * envelope * (3 - 2 * envelope);
    return {
        opacity: 1 - (1 - minimumOpacity) * strength,
        strength,
        echoTravel: 0.6 + 0.75 * progress,
        scanLine: -0.12 + 1.25 * progress,
    };
}
