import { beforeEach, expect, test } from "bun:test";

import { prefetchImageBytes, resetImageBytePrefetch, type ImageBytePrefetchDeps } from "./imageBytePrefetch";

beforeEach(resetImageBytePrefetch);

const deps = (loaded: string[] = []) => {
    const log: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const value: ImageBytePrefetchDeps = {
        afterBoardImages: async () => void log.push("board"),
        fetchBytes: async (url) => {
            maxInFlight = Math.max(maxInFlight, ++inFlight);
            await Promise.resolve();
            log.push(url);
            inFlight--;
        },
        isLoaded: (url) => loaded.includes(url),
    };
    return { value, log, maxInFlight: () => maxInFlight };
};

test("fetches each file once, one at a time, each after the board images, skipping loaded textures", async () => {
    const d = deps(["b.webp"]);
    await prefetchImageBytes(["a.webp", "b.webp", "c.webp", "a.webp"], () => true, d.value);
    expect(d.log).toEqual(["board", "a.webp", "board", "c.webp"]);
    expect(d.maxInFlight()).toBe(1);
    await prefetchImageBytes(["a.webp", "c.webp"], () => true, d.value);
    expect(d.log).toHaveLength(4);
});

test("stops when the player no longer needs the files", async () => {
    const d = deps();
    let remaining = 1;
    await prefetchImageBytes(["a.webp", "b.webp"], () => remaining-- > 0, d.value);
    expect(d.log).toEqual(["board", "a.webp", "board"]);
});

test("a failed download is tried again by a later prefetch", async () => {
    const d = deps();
    const failing = { ...d.value, fetchBytes: () => Promise.reject(new Error("offline")) };
    await prefetchImageBytes(["a.webp"], () => true, failing);
    await prefetchImageBytes(["a.webp"], () => true, d.value);
    expect(d.log).toContain("a.webp");
});
