import { describe, expect, test } from "bun:test";

import { isRankedAuthoritativeRecordAlreadyApplied, RankedPlayScene } from "./RankedPlayScene";

describe("ranked authoritative playback ordering", () => {
    test("skips a delayed AI move without a checkpoint after a newer board was applied", async () => {
        const scene: RankedPlayScene = Object.assign(Object.create(RankedPlayScene.prototype), {
            lastAuthoritativeSequence: 48,
            isSceneDestroyed: () => {
                throw new Error("A superseded move must never reach the animation scene");
            },
        });
        const from = { x: 4, y: 5 };
        const to = { x: 5, y: 5 };
        expect(
            await scene.playAuthoritativeActionRecord(
                { type: "move_unit", unitId: "hydra", path: [from, to], targetCells: [to] },
                [{ type: "unit_moved", unitId: "hydra", from, to, path: [from, to], targetCells: [to] }],
                undefined,
                47,
            ),
        ).toBe(true);
    });

    test("skips a duplicate record at the applied sequence", () => {
        expect(isRankedAuthoritativeRecordAlreadyApplied(47, 47)).toBe(true);
    });

    test("plays the next record in sequence", () => {
        expect(isRankedAuthoritativeRecordAlreadyApplied(46, 47)).toBe(false);
    });

    test("plays the first record before any snapshot has been applied", () => {
        expect(isRankedAuthoritativeRecordAlreadyApplied(-1, 0)).toBe(false);
    });

    test("supports the largest valid JavaScript sequence without rounding it", () => {
        expect(isRankedAuthoritativeRecordAlreadyApplied(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toBe(true);
    });

    test("does not suppress records without a sequence", () => {
        expect(isRankedAuthoritativeRecordAlreadyApplied(48, undefined)).toBe(false);
    });

    test.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, 47.5])(
        "rejects an invalid journal sequence: %p",
        (sequence) => {
            expect(isRankedAuthoritativeRecordAlreadyApplied(48, sequence)).toBe(false);
        },
    );
});
