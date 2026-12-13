/**
 * Frame pacing for the game loop: which display refreshes to draw, and how far the game clock moves on each.
 *
 * Pixi's own `maxFPS` limiter truncates the time since the last drawn frame to whole milliseconds, so on a
 * 60 Hz display a 16.67 ms refresh reads as 16 ms and is skipped every so often (27 of 1,200 refreshes in a
 * 20 s headless run: a 33 ms hitch about every 0.75 s). The simulation clock was `performance.now()` read
 * inside the frame, 4 to 11 ms after the refresh depending on what ran first, so the 60 Hz fixed-step
 * simulation advanced 0, 1 or 2 steps per drawn frame (one step on only 35% of them): the same picture twice,
 * then a jump.
 *
 * The pacer reads the browser's frame timestamp instead and moves its clock in whole steps. On 60, 120, 180
 * and 240 Hz displays it counts refreshes, so every drawn frame advances the simulation by exactly one step
 * however late the browser stamps it. Other rates (75, 90, 100, 144 Hz) draw on the refresh nearest each step:
 * still 60 fps, with the uneven 2/3-refresh rhythm a 60 Hz simulation cannot avoid there.
 */
import type { Ticker } from "pixi.js";

/** Refreshes per step on displays locked to the step: 60, 120, 180 and 240 Hz for a 60 Hz simulation. */
const LOCKED_DIVISORS = [1, 2, 3, 4] as const;
/** How close the measured refresh must come to step / divisor to lock onto that rate (59.94 Hz is 0.1% off). */
const LOCK_TOLERANCE = 0.03;
/** A locked rate is kept until the measurement strays this far, so a noisy estimate cannot flap the mode. */
const UNLOCK_TOLERANCE = 0.1;
/** Refresh intervals kept to estimate the display rate (median, so a dropped frame doesn't skew it). */
const REFRESH_SAMPLES = 15;
/** A gap longer than this (a hidden tab, a debugger pause) is not a refresh interval. */
const MAX_REFRESH_SAMPLE_MS = 100;
/** Steps owed after a stall are capped: the simulation resumes instead of fast-forwarding through it. */
const MAX_CATCH_UP_STEPS = 15;

export class FramePacer {
    private readonly stepMs: number;
    private readonly refreshSamples = new Float64Array(REFRESH_SAMPLES);
    private readonly sortedSamples = new Float64Array(REFRESH_SAMPLES);
    private sampleCount = 0;
    private sampleIndex = 0;
    private refreshMs: number;
    /** Refreshes per step while the display rate is a whole multiple of the step rate, else 0. */
    private divisor = 1;
    private lastTimestamp = Number.NaN;
    /** Refreshes counted toward the next step (locked displays). */
    private pendingRefreshes = 0;
    /** Milliseconds counted toward the next step (other displays). */
    private dueMs = 0;
    private clockMs = 0;
    public constructor(stepsPerSecond: number) {
        this.stepMs = 1000 / stepsPerSecond;
        this.refreshMs = this.stepMs;
    }
    /**
     * Feed the timestamp of every animation frame, in milliseconds. Returns whether this refresh should be
     * drawn; when it returns true, `clock` has advanced by the whole steps that fell due.
     */
    public frame(timestamp: number): boolean {
        if (!Number.isFinite(timestamp)) {
            return false;
        }
        if (Number.isNaN(this.lastTimestamp)) {
            this.lastTimestamp = timestamp;
            this.clockMs = timestamp;
            return true;
        }
        const elapsed = timestamp - this.lastTimestamp;
        if (elapsed <= 0) {
            // The same frame delivered twice; its work has already run.
            return false;
        }
        this.recordRefresh(elapsed);
        const steps = this.divisor ? this.lockedSteps(elapsed) : this.freeSteps(elapsed);
        if (steps < 0) {
            // Less than half a refresh since the last frame: not a new refresh. Keep counting from the old one.
            return false;
        }
        this.lastTimestamp = timestamp;
        if (steps === 0) {
            return false;
        }
        this.clockMs += steps * this.stepMs;
        return true;
    }
    /** The game clock in milliseconds: starts at the first frame's timestamp and moves in whole steps. */
    public get clock(): number {
        return this.clockMs;
    }
    /** The display's current refresh interval estimate, in milliseconds. */
    public get refreshIntervalMs(): number {
        return this.refreshMs;
    }
    /**
     * A display locked to the step rate: count whole refreshes, so timestamp jitter of up to half a refresh
     * cannot accumulate, and a 59.94 Hz display runs the game 0.1% slow instead of doubling a step now and then.
     */
    private lockedSteps(elapsed: number): number {
        const refreshes = Math.round((elapsed * this.divisor) / this.stepMs);
        if (refreshes < 1) {
            return -1;
        }
        this.pendingRefreshes = Math.min(this.pendingRefreshes + refreshes, MAX_CATCH_UP_STEPS * this.divisor);
        const steps = Math.floor(this.pendingRefreshes / this.divisor);
        this.pendingRefreshes -= steps * this.divisor;
        return steps;
    }
    /**
     * Any other rate: draw on the refresh nearest each step boundary rather than the first one past it. Raw
     * elapsed times telescope, so jitter shifts single frames but never drifts.
     */
    private freeSteps(elapsed: number): number {
        this.dueMs = Math.min(this.dueMs + elapsed, MAX_CATCH_UP_STEPS * this.stepMs);
        const slack = Math.min(this.refreshMs / 2, this.stepMs / 2 - 0.01);
        const steps = Math.max(0, Math.floor((this.dueMs + slack) / this.stepMs));
        this.dueMs -= steps * this.stepMs;
        return steps;
    }
    private recordRefresh(elapsed: number): void {
        if (elapsed > MAX_REFRESH_SAMPLE_MS) {
            return;
        }
        this.refreshSamples[this.sampleIndex] = elapsed;
        this.sampleIndex = (this.sampleIndex + 1) % REFRESH_SAMPLES;
        this.sampleCount = Math.min(this.sampleCount + 1, REFRESH_SAMPLES);
        const sorted = this.sortedSamples.subarray(0, this.sampleCount);
        sorted.set(this.refreshSamples.subarray(0, this.sampleCount));
        sorted.sort();
        this.refreshMs = sorted[this.sampleCount >> 1];
        const offBy = (divisor: number) => Math.abs(this.refreshMs * divisor - this.stepMs) / this.stepMs;
        if (this.divisor && offBy(this.divisor) <= UNLOCK_TOLERANCE) {
            return;
        }
        const divisor = LOCKED_DIVISORS.find((candidate) => offBy(candidate) <= LOCK_TOLERANCE) ?? 0;
        if (divisor === this.divisor) {
            return;
        }
        // The window moved to a display with another rate. Carry the time already counted toward the next step.
        if (this.divisor) {
            this.dueMs = (this.pendingRefreshes * this.stepMs) / this.divisor;
        }
        this.pendingRefreshes = divisor
            ? Math.min(Math.max(Math.round((this.dueMs * divisor) / this.stepMs), 0), divisor - 1)
            : 0;
        if (divisor) {
            this.dueMs = 0;
        }
        this.divisor = divisor;
    }
}

/**
 * Lets the pacer decide which animation frames the ticker runs, in place of Pixi's `maxFPS` limiter. A skipped
 * refresh runs no listener at all, as with `maxFPS`, so the next frame's `deltaMS` spans both.
 */
export function paceTicker(ticker: Ticker, pacer: FramePacer): void {
    ticker.maxFPS = 0;
    const update = ticker.update.bind(ticker);
    ticker.update = (currentTime = performance.now()) => {
        if (pacer.frame(currentTime)) {
            update(currentTime);
        }
    };
}
