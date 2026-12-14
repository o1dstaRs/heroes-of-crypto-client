import { describe, expect, test } from "bun:test";

import { Sandbox } from "./Sandbox";

type RangeScene = {
    Deselect(onlyWhenNotStarted?: boolean, refreshStats?: boolean): void;
    sc_placementMoveRange?: { x: number; y: number }[];
    sc_lastCalcRef?: object;
};

const sceneWithRange = (): RangeScene =>
    Object.assign(Object.create(Sandbox.prototype), {
        cancelBarrelPlacement: () => {},
        sc_renderSpellBookOverlay: false,
        sc_unitInfoLines: [],
        hoverManager: { resetBoardHoverState: () => {}, resetHover: () => {}, clear: () => {} },
        unitsHolder: { getAllUnits: () => new Map() },
        sc_placementMoveRange: [{ x: 3, y: 2 }],
        sc_lastCalcRef: { unitId: "wolf", x: 3, y: 2, steps: 4, layoutVersion: 1 },
    }) as RangeScene;

describe("the placement move range after a deselect", () => {
    // A phone sends no mouse move after a tap, so nothing else would clear the range of a unit it just moved or
    // deselected.
    test("is cleared with its cache key", () => {
        const scene = sceneWithRange();
        scene.Deselect(false, true);
        expect(scene.sc_placementMoveRange).toBeUndefined();
        expect(scene.sc_lastCalcRef).toBeUndefined();
    });
});
