import { expect, test } from "bun:test";
import { POISON_SPLASH_DROPLETS, POISON_SPLASH_DURATION, poisonDropletPose, poisonDroplets } from "./PoisonSplash";

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
        return state / 2 ** 32;
    };
}

test("the venom splits evenly to both sides and leaves the body roughly sideways", () => {
    const droplets = poisonDroplets(seeded(7));
    expect(droplets).toHaveLength(POISON_SPLASH_DROPLETS);
    expect(droplets.filter((d) => d.vx > 0)).toHaveLength(POISON_SPLASH_DROPLETS / 2);
    expect(droplets.filter((d) => d.vx < 0)).toHaveLength(POISON_SPLASH_DROPLETS / 2);
    // Launch within ~60 degrees of horizontal: a sideways spray, not a fountain.
    for (const d of droplets) expect(Math.abs(Math.atan2(d.vy, Math.abs(d.vx)))).toBeLessThan(1.05);
});

test("each droplet arcs out, falls under gravity and fades inside the splash's duration", () => {
    // A crisp splash on screen: under 0.8 s of real time (the effect clock runs at a quarter speed).
    expect(POISON_SPLASH_DURATION * 4).toBeLessThan(0.8);
    for (const d of Array.from({ length: 50 }, (_, seed) => poisonDroplets(seeded(seed + 1))).flat()) {
        expect(poisonDropletPose(d, d.delay - 0.001)).toBeUndefined();
        const early = poisonDropletPose(d, d.delay + 0.0125)!;
        const start = poisonDropletPose(d, d.delay + 1e-6)!;
        const late = poisonDropletPose(d, d.delay + d.life * 0.95)!;
        expect(Math.sign(early.x - start.x)).toBe(Math.sign(d.vx));
        expect(Math.abs(late.x)).toBeGreaterThan(Math.abs(early.x));
        // Gravity: by the end the droplet is heading down, and below where it was early on.
        expect(Math.sin(late.angle)).toBeLessThan(0);
        expect(late.y).toBeLessThan(early.y);
        expect(late.alpha).toBeLessThan(0.2);
        // Liquid stretches along its flight.
        expect(early.length).toBeGreaterThan(early.width);
        expect(poisonDropletPose(d, d.delay + d.life + 1e-9)).toBeUndefined();
        expect(d.delay + d.life).toBeLessThanOrEqual(POISON_SPLASH_DURATION);
        // It lands within about two cells of the body.
        expect(Math.abs(late.x)).toBeLessThan(2.2);
    }
});

test("each droplet leaves from the body around the spray's origin", () => {
    for (const d of poisonDroplets(seeded(3))) {
        expect(Math.abs(d.x0)).toBeLessThanOrEqual(0.08);
        expect(Math.abs(d.y0)).toBeLessThanOrEqual(0.1);
    }
});
