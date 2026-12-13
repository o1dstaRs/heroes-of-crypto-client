import { describe, expect, test } from "bun:test";

import { Ticker } from "pixi.js";

import { FramePacer, paceTicker } from "./framePacer";

const STEP_MS = 1000 / 60;

interface Drawn {
    refresh: number;
    steps: number;
}

/** Feeds `refreshes` frame timestamps at `hz`, each off by up to ±`jitterMs`, and returns the drawn frames. */
function play(pacer: FramePacer, hz: number, refreshes: number, jitterMs = 0, start = 1000, seed = 7): Drawn[] {
    let state = seed;
    const random = () => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state / 0x7fffffff;
    };
    const drawn: Drawn[] = [];
    let clock = pacer.clock;
    for (let refresh = 0; refresh < refreshes; refresh++) {
        const timestamp = start + (refresh * 1000) / hz + (random() * 2 - 1) * jitterMs;
        if (pacer.frame(timestamp)) {
            drawn.push({ refresh, steps: (pacer.clock - clock) / STEP_MS });
            clock = pacer.clock;
        }
    }
    return drawn;
}

const histogram = (values: number[]) =>
    values.reduce<Record<number, number>>((counts, value) => {
        const key = Math.round(value * 1e6) / 1e6;
        counts[key] = (counts[key] ?? 0) + 1;
        return counts;
    }, {});
const gaps = (drawn: Drawn[]) => drawn.slice(1).map((frame, index) => frame.refresh - drawn[index].refresh);

describe("FramePacer", () => {
    test("draws every refresh of a 60 Hz display and advances one step on each", () => {
        // ±0.05 ms is the 100 µs timestamp rounding browsers apply; ±3 ms is WebKit, which stamps the frame
        // when its rendering update starts rather than at the refresh.
        for (const jitter of [0, 0.05, 3]) {
            const pacer = new FramePacer(60);
            const drawn = play(pacer, 60, 3600, jitter).slice(1);
            expect(drawn).toHaveLength(3599);
            expect(histogram(drawn.map((frame) => frame.steps))).toEqual({ 1: 3599 });
        }
    });

    test("holds a 59.94 Hz display to one step per refresh instead of an occasional double step", () => {
        const drawn = play(new FramePacer(60), 59.94, 3600, 0.05).slice(1);
        expect(drawn).toHaveLength(3599);
        expect(histogram(drawn.map((frame) => frame.steps))).toEqual({ 1: 3599 });
    });

    test("draws every other refresh of a 120 Hz display, evenly", () => {
        for (const jitter of [0, 0.05, 1.5]) {
            const drawn = play(new FramePacer(60), 120, 7200, jitter).slice(1);
            expect(histogram(gaps(drawn))).toEqual({ 2: drawn.length - 1 });
            expect(histogram(drawn.map((frame) => frame.steps))).toEqual({ 1: drawn.length });
        }
    });

    test("draws every fourth refresh of a 240 Hz display", () => {
        const drawn = play(new FramePacer(60), 240, 14_400, 0.05).slice(1);
        expect(histogram(gaps(drawn))).toEqual({ 4: drawn.length - 1 });
        expect(histogram(drawn.map((frame) => frame.steps))).toEqual({ 1: drawn.length });
    });

    test("keeps 60 drawn frames a second on a 144 Hz display, one step each", () => {
        const drawn = play(new FramePacer(60), 144, 8640, 0.05);
        expect(drawn.length).toBeGreaterThanOrEqual(3599);
        expect(drawn.length).toBeLessThanOrEqual(3601);
        expect(Object.keys(histogram(gaps(drawn))).sort()).toEqual(["2", "3"]);
        expect(histogram(drawn.slice(1).map((frame) => frame.steps))).toEqual({ 1: drawn.length - 1 });
    });

    test("advances two steps per refresh when the browser throttles to 30 Hz", () => {
        const drawn = play(new FramePacer(60), 30, 1800, 0.05).slice(1);
        expect(drawn).toHaveLength(1799);
        expect(histogram(drawn.map((frame) => frame.steps))).toEqual({ 2: 1799 });
    });

    test("catches a missed refresh up on the next frame", () => {
        const pacer = new FramePacer(60);
        play(pacer, 60, 120);
        const before = pacer.clock;
        // Refresh 120 never arrives (a long frame): 121 is the next one.
        expect(pacer.frame(1000 + (121 * 1000) / 60)).toBe(true);
        expect((pacer.clock - before) / STEP_MS).toBeCloseTo(2, 9);
        expect(pacer.frame(1000 + (122 * 1000) / 60)).toBe(true);
        expect((pacer.clock - before) / STEP_MS).toBeCloseTo(3, 9);
    });

    test("resumes after a hidden tab without fast-forwarding through the gap", () => {
        const pacer = new FramePacer(60);
        play(pacer, 60, 60);
        const before = pacer.clock;
        expect(pacer.frame(1000 + 60_000)).toBe(true);
        expect(pacer.clock - before).toBeLessThanOrEqual(250);
        const after = play(pacer, 60, 120, 0.05, 1000 + 60_000 + STEP_MS).map((frame) => frame.steps);
        expect(histogram(after)).toEqual({ 1: 120 });
    });

    test("follows the window onto a display with another refresh rate", () => {
        const pacer = new FramePacer(60);
        play(pacer, 120, 240);
        expect(pacer.refreshIntervalMs).toBeCloseTo(1000 / 120, 6);
        const drawn = play(pacer, 60, 600, 0.05, 1000 + 2000 + 1000 / 60);
        expect(pacer.refreshIntervalMs).toBeCloseTo(1000 / 60, 1);
        expect(drawn.length).toBe(600);
        expect(histogram(drawn.slice(1).map((frame) => frame.steps))).toEqual({ 1: 599 });
    });

    test("never stalls or races when refreshes go missing and the display changes", () => {
        let state = 11;
        const random = () => {
            state = (state * 1103515245 + 12345) & 0x7fffffff;
            return state / 0x7fffffff;
        };
        const pacer = new FramePacer(60);
        let time = 1000;
        let drawnSteps = 0;
        let clock = pacer.clock;
        pacer.frame(time);
        for (const hz of [60, 120, 144, 60, 90, 240, 59.94, 120]) {
            const segmentStart = time;
            let longestGap = 0;
            let sinceDrawn = 0;
            for (let refresh = 0; refresh < hz * 20; refresh++) {
                // One refresh in fifty is missed (a long frame); every stamp is off by up to ±0.3 ms.
                time += (1000 / hz) * (random() < 0.02 ? 2 : 1);
                sinceDrawn += 1000 / hz;
                if (pacer.frame(time + (random() * 2 - 1) * 0.3)) {
                    drawnSteps += Math.round((pacer.clock - clock) / STEP_MS);
                    clock = pacer.clock;
                    longestGap = Math.max(longestGap, sinceDrawn);
                    sinceDrawn = 0;
                }
            }
            // The game keeps pace with real time and never waits more than two steps for a frame.
            expect(Math.abs(clock - time)).toBeLessThan(250);
            expect(longestGap).toBeLessThanOrEqual(2 * STEP_MS + 1000 / hz + 0.5);
            expect(time - segmentStart).toBeGreaterThan(0);
        }
        expect(drawnSteps).toBeGreaterThan(0);
    });

    test("ignores a timestamp it has already seen and anything that is not a time", () => {
        const pacer = new FramePacer(60);
        expect(pacer.frame(500)).toBe(true);
        expect(pacer.clock).toBe(500);
        expect(pacer.frame(500)).toBe(false);
        expect(pacer.frame(Number.NaN)).toBe(false);
        expect(pacer.frame(500 + STEP_MS)).toBe(true);
        expect(pacer.clock).toBeCloseTo(500 + STEP_MS, 9);
    });
});

describe("paceTicker", () => {
    /** Runs a real Pixi ticker through `refreshes` 60 Hz frame stamps and counts the frames its listeners saw. */
    function listenerFrames(paced: boolean, refreshes: number, jitterMs: number): number {
        const ticker = new Ticker();
        ticker.autoStart = false;
        if (paced) {
            paceTicker(ticker, new FramePacer(60));
        } else {
            ticker.maxFPS = 60;
        }
        let frames = 0;
        ticker.add(() => frames++);
        let state = 3;
        for (let refresh = 0; refresh < refreshes; refresh++) {
            state = (state * 1103515245 + 12345) & 0x7fffffff;
            ticker.update(1000 + (refresh * 1000) / 60 + ((state / 0x7fffffff) * 2 - 1) * jitterMs);
        }
        ticker.destroy();
        return frames;
    }

    test("runs the ticker on every refresh of a 60 Hz display, which Pixi's maxFPS does not", () => {
        // Pixi truncates the elapsed time to whole milliseconds, so 16.67 ms reads as 16 and the frame is skipped.
        expect(listenerFrames(false, 1200, 0.05)).toBeLessThan(1190);
        expect(listenerFrames(true, 1200, 0.05)).toBe(1200);
    });

    test("gives listeners the time since the last frame that ran", () => {
        const ticker = new Ticker();
        ticker.autoStart = false;
        paceTicker(ticker, new FramePacer(60));
        const deltas: number[] = [];
        ticker.add(() => deltas.push(ticker.deltaMS));
        for (let refresh = 0; refresh < 8; refresh++) {
            ticker.update(1000 + (refresh * 1000) / 120);
        }
        ticker.destroy();
        // A 120 Hz display: every other refresh runs, each one two refreshes after the last.
        expect(deltas.slice(1).map((delta) => Math.round(delta * 1000) / 1000)).toEqual([16.667, 16.667, 16.667]);
        expect(ticker.maxFPS).toBe(0);
    });
});
