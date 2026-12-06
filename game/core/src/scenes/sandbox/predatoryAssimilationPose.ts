// Predatory Assimilation's claw timeline, dependency-free so the macOS client samples the same curve.

/** Authored milliseconds: the claw closes, travels, arrives, releases the card, and the reveal ends. */
export const ASSIMILATION_GRIP_MS = 420;
export const ASSIMILATION_ARRIVAL_MS = 980;
export const ASSIMILATION_RELEASE_MS = 1200;
export const ASSIMILATION_LIFE_MS = 2200;
/** Sizes and offsets in board cells: the claw, the card it carries, the card it reveals, and the lift above the flag. */
export const ASSIMILATION_LAYOUT = {
    claw: 1.5,
    captured: 0.26,
    acquired: 0.78,
    lift: 0.85,
    stackLift: 0.9,
    arc: 0.35,
} as const;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const smoothAssimilation = (v: number) => {
    const t = clamp(v);
    return t * t * (3 - 2 * t);
};

/** Claw closes before travelling; the acquired card appears only after the claw releases it. */
export function assimilationPose(age: number) {
    const smooth = smoothAssimilation;
    return {
        travel: smooth((age - ASSIMILATION_GRIP_MS) / (ASSIMILATION_ARRIVAL_MS - ASSIMILATION_GRIP_MS)),
        frame:
            age < 140
                ? 0
                : age < 260
                  ? 1
                  : age < 340
                    ? 2
                    : age < ASSIMILATION_GRIP_MS
                      ? 3
                      : age < 700
                        ? 4
                        : age < ASSIMILATION_ARRIVAL_MS
                          ? 5
                          : age < 1090
                            ? 6
                            : 7,
        clawAlpha: smooth(age / 120) * (1 - smooth((age - 1090) / 110)),
        capturedAlpha: smooth((age - 260) / 120) * (1 - smooth((age - ASSIMILATION_ARRIVAL_MS) / 100)),
        acquiredAlpha: smooth((age - ASSIMILATION_RELEASE_MS) / 130) * smooth((ASSIMILATION_LIFE_MS - age) / 250),
        /** The revealed card grows from 85% to full size as the claw lets go. */
        acquiredScale: 0.85 + 0.15 * smooth((age - ASSIMILATION_RELEASE_MS) / 160),
        finished: age >= ASSIMILATION_LIFE_MS,
    };
}
