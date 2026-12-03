import { describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { AttackVals, GridSettings } from "@heroesofcrypto/common";
import { CanvasTextMetrics, type Container, type Sprite, type Text, Texture } from "pixi.js";
import { releaseBoardMirror, setBoardMirror } from "../pixi/boardMirror";

import {
    rangedDamageModifierIcon,
    rangedDamagePredictionText,
    resolveMeleeAttackFromPointer,
    resolveMeleeCursorDirection,
} from "./Sandbox";
import { HoverManager, type ISandboxHoverContext } from "./HoverManager";

const attackFrom = { x: 4, y: 5 };

const params = (overrides: Partial<Parameters<typeof resolveMeleeAttackFromPointer>[0]> = {}) => ({
    attackTypeSelection: AttackVals.MELEE,
    hasNoMelee: false,
    hasEnemyTarget: true,
    targetIsHidden: false,
    isForcedTargetAllowed: true,
    isCowardiceBlocked: false,
    isEngineMeleeTarget: true,
    isRangeAttackPreferred: () => false,
    resolveAttackFrom: () => attackFrom,
    isAttackFromAdjacent: () => true,
    ...overrides,
});

describe("pointer-driven unit melee targeting", () => {
    test("renders every damage prediction in the cursor overlay, after the entire battlefield", () => {
        // The overlay is a camera sibling rendered after worldRoot, so nothing on the board (barrels, units,
        // target silhouettes) can cover it. Building that tree needs a real renderer, so its order is pinned.
        const pixiAppSource = readFileSync(join(import.meta.dir, "../pixi/PixiApp.ts"), "utf8");
        expect(pixiAppSource).toContain("this.camera.addChild(this.worldRoot, this.cursorOverlayRoot)");

        const overlay: { object: unknown; zIndex?: number }[] = [];
        const world: unknown[] = [];
        const hover = new HoverManager({
            sceneSettings: { getGridSettings: () => new GridSettings(16, 2048, 0, 1024, -1024, 5, 0.06) },
            getCameraScale: () => ({ x: 1, y: 1 }),
            attachToCursorOverlay: (object: Container, zIndex?: number) => overlay.push({ object, zIndex }),
            attachToWorldRoot: (object: Container) => world.push(object),
            texAny: () => Texture.WHITE,
            getCurrentActiveUnit: () => undefined,
        } as unknown as ISandboxHoverContext);
        const visuals = hover as unknown as {
            hoverDamageText?: Text;
            hoverKillText?: Text;
            hoverDamageIcon?: Sprite;
            hoverRangeModifierIcon?: Sprite;
        };
        const metrics = spyOn(CanvasTextMetrics, "measureText").mockImplementation(
            (text) => ({ width: text.length * 12, height: 24 }) as ReturnType<typeof CanvasTextMetrics.measureText>,
        );
        try {
            hover.drawDamagePrediction("126 - 314", "1–3", { x: 100, y: 150 }, false, "kills", "range_penalty");
            const predictions = [
                visuals.hoverDamageText,
                visuals.hoverKillText,
                visuals.hoverDamageIcon,
                visuals.hoverRangeModifierIcon,
            ];
            for (const prediction of predictions) {
                expect(prediction).toBeDefined();
                expect(overlay).toContainEqual({ object: prediction, zIndex: 100 });
                expect(world).not.toContain(prediction);
            }
        } finally {
            metrics.mockRestore();
            hover.clearAttackVisuals();
        }
    });

    test("shows the broken-arrow badge for every penalized ranged band", () => {
        const full = rangedDamageModifierIcon(true, AttackVals.RANGE, 1);
        const broken = rangedDamageModifierIcon(true, AttackVals.RANGE, 2);

        expect(full).toBeDefined();
        expect(broken).toBeDefined();
        expect(full).not.toBe(broken);
        expect(rangedDamageModifierIcon(true, AttackVals.RANGE, 4)).toBe(broken);
        expect(rangedDamageModifierIcon(true, AttackVals.RANGE, 8)).toBe(broken);
        expect(rangedDamageModifierIcon(true, AttackVals.MELEE, 4)).toBeUndefined();
        expect(rangedDamageModifierIcon(false, AttackVals.RANGE, 4)).toBeUndefined();
    });

    test("hides redundant 1/1 but keeps every penalized ranged fraction", () => {
        expect(rangedDamagePredictionText(true, 1, "126 - 314")).toBe("126 - 314");
        expect(rangedDamagePredictionText(true, 2, "126 - 314")).toBe("1/2  126 - 314");
        expect(rangedDamagePredictionText(true, 4, "126 - 314")).toBe("1/4  126 - 314");
        expect(rangedDamagePredictionText(true, 8, "126 - 314")).toBe("1/8  126 - 314");
        expect(rangedDamagePredictionText(false, 1, "126 - 314")).toBe("126 - 314");
    });

    test("faces the sword blade from the landing side toward the target", () => {
        const target = { x: 4, y: 4 };
        expect(resolveMeleeCursorDirection({ x: 3, y: 3 }, target)).toBe("melee-1");
        expect(resolveMeleeCursorDirection({ x: 5, y: 4 }, target)).toBe("melee-4");
        expect(resolveMeleeCursorDirection({ x: 3, y: 5 }, target)).toBe("melee-7");
        const owner = {};
        try {
            setBoardMirror(owner, true);
            expect(resolveMeleeCursorDirection({ x: 3, y: 3 }, target)).toBe("melee-3");
            expect(resolveMeleeCursorDirection({ x: 5, y: 4 }, target)).toBe("melee-0");
            expect(resolveMeleeCursorDirection({ x: 3, y: 5 }, target)).toBe("melee-5");
        } finally {
            releaseBoardMirror(owner);
        }
    });

    test("returns the pointer-selected landing for a legal melee target", () => {
        expect(resolveMeleeAttackFromPointer(params())).toEqual(attackFrom);
    });

    test("rejects a landing separated from the target by an intervening cell", () => {
        let adjacencyChecks = 0;
        expect(
            resolveMeleeAttackFromPointer(
                params({
                    isAttackFromAdjacent: () => {
                        adjacencyChecks += 1;
                        return false;
                    },
                }),
            ),
        ).toBeUndefined();
        expect(adjacencyChecks).toBe(1);
    });

    test.each([
        ["magic mode", { attackTypeSelection: AttackVals.MAGIC }],
        ["No Melee", { hasNoMelee: true }],
        ["friendly target", { hasEnemyTarget: false }],
        ["hidden target", { targetIsHidden: true }],
        ["forced-target rejection", { isForcedTargetAllowed: false }],
        ["Cowardice", { isCowardiceBlocked: true }],
        ["engine target rejection", { isEngineMeleeTarget: false }],
    ] as const)("never promises a sword for %s", (_reason, overrides) => {
        let rangeChecks = 0;
        let pathChecks = 0;
        expect(
            resolveMeleeAttackFromPointer(
                params({
                    ...overrides,
                    isRangeAttackPreferred: () => {
                        rangeChecks += 1;
                        return false;
                    },
                    resolveAttackFrom: () => {
                        pathChecks += 1;
                        return attackFrom;
                    },
                }),
            ),
        ).toBeUndefined();
        expect(rangeChecks).toBe(0);
        expect(pathChecks).toBe(0);
    });

    test("keeps a selected static range shot over melee without probing a landing", () => {
        let pathChecks = 0;
        expect(
            resolveMeleeAttackFromPointer(
                params({
                    attackTypeSelection: AttackVals.RANGE,
                    isRangeAttackPreferred: () => true,
                    resolveAttackFrom: () => {
                        pathChecks += 1;
                        return attackFrom;
                    },
                }),
            ),
        ).toBeUndefined();
        expect(pathChecks).toBe(0);
    });

    test("lets a selected ranged unit fall back to melee when it cannot shoot", () => {
        expect(
            resolveMeleeAttackFromPointer(
                params({ attackTypeSelection: AttackVals.RANGE, isRangeAttackPreferred: () => false }),
            ),
        ).toEqual(attackFrom);
    });
});
