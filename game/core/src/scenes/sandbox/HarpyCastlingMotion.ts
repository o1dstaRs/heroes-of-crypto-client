import type { HoCMath } from "@heroesofcrypto/common";

const phases = [
    ["takeoff", 0.16, 0],
    ["approach", 0.2, 0.06],
    ["grip", 0.06, 0],
    ["lift", 0.1, 0],
    ["carry", 0.32, 0.1],
    ["drop", 0.2, 0],
    ["release", 0.12, 0],
    ["return", 0.28, 0.075],
    ["land", 0.2, 0],
] as const;
export type HarpyCastlingPhase = (typeof phases)[number][0];

export const castlingAnimation = {
    swapSeconds: 0.225,
    swapBow: 0.3,
    harpy: {
        // Owner tuning: speed up the base flight 1.4 × 1.2 × 1.3, then play Castling twice as fast.
        speed: 1.4 * 1.2 * 1.3 * 2,
        phases: phases.map(([phase, seconds, secondsPerCell]) => ({ phase, seconds, secondsPerCell })),
        passengerLiftCells: 0.65,
        flightLiftCells: 0.35,
        carryCadenceCells: 1.3,
        carryCadenceSpeed: 1.35,
    },
};
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: HoCMath.XY, b: HoCMath.XY, t: number): HoCMath.XY => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
});

/** Ground travel and elevation are separate: lifting a passenger must not change its perspective row. */
export function harpyCastlingDurations(distanceCells: number): number[] {
    const travel = Math.max(0, distanceCells);
    const { harpy } = castlingAnimation;
    return harpy.phases.map(({ seconds, secondsPerCell }) => (seconds + travel * secondsPerCell) / harpy.speed);
}

export function sampleHarpyCastling(
    elapsed: number,
    durations: readonly number[],
    from: HoCMath.XY,
    pickup: HoCMath.XY,
    delivery: HoCMath.XY,
    destination: HoCMath.XY,
) {
    let phaseIndex = 0;
    let remaining = Math.max(0, elapsed);
    while (phaseIndex < durations.length - 1 && remaining >= durations[phaseIndex])
        remaining -= durations[phaseIndex++];
    const progress = Math.min(1, remaining / durations[phaseIndex]);
    const t = ease(progress);
    const phase = phases[phaseIndex][0];
    let caster = from;
    let passenger = pickup;
    let passengerLift = 0;
    let casterLift = 0;
    if (phase === "takeoff") casterLift = t;
    if (phase === "approach") {
        caster = mix(from, pickup, t);
        casterLift = 1;
    }
    if (["grip", "lift"].includes(phase)) caster = pickup;
    if (phase === "grip") casterLift = 1 - t;
    if (phase === "lift") passengerLift = t;
    if (phase === "carry") {
        // Immediate departure after pickup; avoid another zero-speed ease-in at the target.
        passenger = mix(pickup, delivery, progress);
        caster = passenger;
        passengerLift = 1;
    }
    if (["drop", "release", "return", "land"].includes(phase)) {
        passenger = delivery;
        caster = delivery;
    }
    if (phase === "drop") passengerLift = 1 - t;
    if (phase === "return") {
        caster = mix(delivery, destination, t);
        casterLift = 1;
    }
    if (phase === "land") {
        caster = destination;
        casterLift = 1 - t;
    }
    return {
        phase,
        progress,
        caster,
        passenger,
        passengerLift,
        casterLift,
        attached: ["lift", "carry", "drop", "release"].includes(phase),
        finished: phase === "land" && progress === 1,
    };
}
