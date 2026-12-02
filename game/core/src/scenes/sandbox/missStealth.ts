export const MISS_STEALTH = { durationMs: 300, peakMs: 65, minimumOpacity: 0.72 } as const;

export function missStealthOpacity(elapsedMs: number): number {
    const { durationMs, peakMs, minimumOpacity } = MISS_STEALTH;
    const strength = Math.max(0, Math.min(elapsedMs / peakMs, (durationMs - elapsedMs) / (durationMs - peakMs)));
    return 1 - (1 - minimumOpacity) * strength * strength * (3 - 2 * strength);
}
