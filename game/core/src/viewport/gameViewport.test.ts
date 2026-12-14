import { describe, expect, test } from "bun:test";

import { defaultTouchQuarterTurn, isGameplayPath, pointInGameElement, resolveGameViewport } from "./gameViewport";

describe("landscape gameplay viewport", () => {
    test.each([
        [390, 844],
        [430, 932],
        [768, 1024],
        [1024, 1366],
    ])("draws an upright touch %d×%d page a quarter turn round, at the swapped landscape size", (width, height) => {
        expect(resolveGameViewport(width, height, true, true, -90)).toEqual({
            width: height,
            height: width,
            physicalWidth: width,
            physicalHeight: height,
            touch: true,
            rotation: -90,
        });
        expect(resolveGameViewport(width, height, true, true, 90)).toMatchObject({ rotation: 90 });
    });
    test.each([
        [844, 390],
        [1024, 768],
        [1366, 1024],
    ])("retains a touch %d×%d landscape surface", (width, height) => {
        expect(resolveGameViewport(width, height, true, true, -90)).toMatchObject({
            width,
            height,
            touch: true,
            rotation: 0,
        });
    });
    test("desktop dimensions and upright account pages remain unrotated", () => {
        expect(resolveGameViewport(1440, 900, false, true)).toMatchObject({ width: 1440, height: 900, touch: false });
        expect(resolveGameViewport(390, 844, false, true)).toMatchObject({ width: 390, height: 844, rotation: 0 });
        expect(resolveGameViewport(390, 844, true, false)).toMatchObject({ width: 390, height: 844, rotation: 0 });
    });
    test("the quarter turn puts the browser's bar on the board's left", () => {
        // iPhone Safari's bar is at the foot of an upright page; iPad Safari's and Android's at the top.
        expect(
            defaultTouchQuarterTurn("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"),
        ).toBe(-90);
        expect(defaultTouchQuarterTurn("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36")).toBe(90);
        expect(defaultTouchQuarterTurn("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15")).toBe(
            90,
        );
    });
    test("only gameplay routes opt into landscape", () => {
        for (const path of [
            "/",
            "/game/123",
            "/game/123/replay",
            "/sandbox/123",
            "/preview/placement",
            "/preview/picks/local",
            "/preview/augments",
        ])
            expect(isGameplayPath(path)).toBe(true);
        for (const path of ["/portal", "/login", "/lobby/123", "/dev/portrait-framing"])
            expect(isGameplayPath(path)).toBe(false);
    });
    test("input undoes the board zoom", () => {
        const rect = { left: -50, top: -100, width: 1600, height: 800 };
        expect(pointInGameElement(750, 300, rect, 800, 400)).toEqual({ x: 400, y: 200 });
        expect(pointInGameElement(-50, -100, rect, 800, 400)).toEqual({ x: 0, y: 0 });
        expect(pointInGameElement(1550, 700, rect, 800, 400)).toEqual({ x: 800, y: 400 });
    });
    test.each([90, -90] as const)("input undoes a %d° quarter turn", (rotation) => {
        // An 844×390 game on a 390×844 page: its on-screen box is upright.
        const rect = { left: 0, top: 0, width: 390, height: 844 };
        const turned = (x: number, y: number) => (rotation === 90 ? { x: 390 - y, y: x } : { x: y, y: 844 - x }); // the CSS rotate about the top-left
        for (const [x, y] of [
            [0, 0],
            [844, 390],
            [100, 300],
            [700, 20],
        ]) {
            const screen = turned(x, y);
            const point = pointInGameElement(screen.x, screen.y, rect, 844, 390, rotation);
            expect(point.x).toBeCloseTo(x);
            expect(point.y).toBeCloseTo(y);
        }
    });
});
