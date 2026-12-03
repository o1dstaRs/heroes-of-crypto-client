/** Time from the start of Trent's cast to the first visible vine growth. */
export const VINE_THROW_WINDUP_MS = 376;

/** The browser advances VineLayer by 1/240 s on each of its 60 scene ticks per second. */
export const VINE_LAYER_TIME_SCALE = 60 / 240;

/** Travel duration in VineLayer's simulation time. */
export function vineThrowGrowthSeconds(cells: number): number {
    return (0.22 + cells * 0.065) / (1.4 * 1.5);
}

export const VINE_THROW_AIM = {
    openFill: 0x3f8f3a,
    openStroke: 0x86d16a,
    openEnd: 0xbff59a,
    blockedFill: 0x8f3a3a,
    blockedStroke: 0xd16a6a,
    blockedEnd: 0xff9a9a,
    strokeWidth: 2,
    strokeAlpha: 0.75,
    pathAlpha: 0.18,
    endAlpha: 0.3,
    pulseAlpha: 0.14,
} as const;
