import { describe, expect, test } from "bun:test";

import { LIVE_STREAM_RESYNC_MS, LIVE_STREAM_SILENCE_MS, shouldPollSnapshot } from "./snapshotPollPolicy";

const at = 1_000_000;

describe("shouldPollSnapshot", () => {
    test("the first poll always runs", () => {
        expect(shouldPollSnapshot({ now: at, streamDataAt: at, lastPollAt: 0, matchFinished: false })).toBe(true);
    });

    test("a live stream holds the poll back until the 30s resync", () => {
        const state = { now: at, streamDataAt: at - 1_000, matchFinished: false };
        expect(shouldPollSnapshot({ ...state, lastPollAt: at - 4_000 })).toBe(false);
        expect(shouldPollSnapshot({ ...state, lastPollAt: at - LIVE_STREAM_RESYNC_MS })).toBe(true);
    });

    test("a silent or closed stream polls every time", () => {
        const recent = { now: at, lastPollAt: at - 4_000, matchFinished: false };
        expect(shouldPollSnapshot({ ...recent, streamDataAt: at - LIVE_STREAM_SILENCE_MS })).toBe(true);
        expect(shouldPollSnapshot({ ...recent, streamDataAt: 0 })).toBe(true);
    });

    test("a finished match keeps polling for the co-op rematch flow", () => {
        expect(shouldPollSnapshot({ now: at, streamDataAt: at, lastPollAt: at - 4_000, matchFinished: true })).toBe(
            true,
        );
    });
});
