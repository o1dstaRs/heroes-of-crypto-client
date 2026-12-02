/*
 * The shot-range overlay is the player's contract with the damage model: whatever it encloses takes a
 * full 1/1 arrow, everything past it is halved. The selected presentation is concept 06: one thin,
 * continuous cold-steel frame and four authored bitmap corners.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { GridConstants, GridMath, GridSettings } from "@heroesofcrypto/common";
import { Container, DOMAdapter, Graphics, Texture, TextureSource } from "pixi.js";

import {
    ALLY_HOVERED_SHOT_RANGE_COLOR,
    ENEMY_HOVERED_SHOT_RANGE_COLOR,
    SHOT_RANGE_COLOR,
    SHOT_RANGE_CORNER_SPRITE_ANCHOR,
    SHOT_RANGE_CORNER_SPRITE_SIZE_CELLS,
    SandboxDrawer,
    shotRangeCornerSpriteMatrix,
    shotRangeCornerSpritePlacements,
    type IGameplayDrawContext,
    type ShotRangeCornerSpritePool,
} from "./SandboxDrawer";
import { projectedPolyline, projectedRectPoints } from "./sandbox/BattlefieldVisualGrid";

const adapter = DOMAdapter.get();
beforeAll(() =>
    DOMAdapter.set({ ...adapter, createCanvas: () => ({ getContext: () => null }) as unknown as HTMLCanvasElement }),
);
afterAll(() => DOMAdapter.set(adapter));

const gridSettings = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);

interface RecordedStroke {
    width?: number;
    pixelLine?: boolean;
    color?: number;
    alpha?: number;
    cap?: string;
    join?: string;
}

/** Just enough of the Pixi Graphics chaining API to record what the drawer asked for. */
const recorder = () => {
    const polygons: number[][] = [];
    const polygonClosed: Array<boolean | undefined> = [];
    const strokes: RecordedStroke[] = [];
    const graphics = {
        poly(points: number[], close?: boolean) {
            polygons.push([...points]);
            polygonClosed.push(close);
            return graphics;
        },
        rect: () => graphics,
        circle: () => graphics,
        moveTo: () => graphics,
        lineTo: () => graphics,
        stroke: (style?: RecordedStroke) => {
            strokes.push(style ?? {});
            return graphics;
        },
        fill: () => graphics,
    };
    return { graphics, polygons, polygonClosed, strokes };
};

const cellCenter = (cell: { x: number; y: number }) =>
    GridMath.getPositionForCell(cell, gridSettings.getMinX(), gridSettings.getStep(), gridSettings.getHalfStep());

const drawRange = (
    shotDistance: number,
    footprintWidth: number,
    cell: { x: number; y: number },
    phase = 0,
    footprintHeight = footprintWidth,
) => {
    const recorded = recorder();
    const context = {
        fightProps: { hasFightStarted: () => true, getLapsNarrowed: () => 0 },
        currentActiveShotRange: {
            xy: GridMath.getPositionForFootprintAnchor(gridSettings, cell, footprintWidth, footprintHeight),
            distance: GridMath.getFullDamageSquareHalfExtent(shotDistance, footprintWidth, GridConstants.STEP),
            verticalDistance: GridMath.getFullDamageSquareHalfExtent(shotDistance, footprintHeight, GridConstants.STEP),
        },
        isActiveUnitMoving: false,
        gridSettings,
        hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
        hoverGlowPhase: phase,
        sc_isAnimating: false,
    } as unknown as IGameplayDrawContext;

    SandboxDrawer.drawGameplayVisuals(recorded.graphics as never, context);
    return recorded;
};

const logicalBounds = (
    shotDistance: number,
    footprintWidth: number,
    cell: { x: number; y: number },
    footprintHeight = footprintWidth,
) => {
    const center = GridMath.getPositionForFootprintAnchor(gridSettings, cell, footprintWidth, footprintHeight);
    const horizontalHalfExtent = GridMath.getFullDamageSquareHalfExtent(
        shotDistance,
        footprintWidth,
        GridConstants.STEP,
    );
    const verticalHalfExtent = GridMath.getFullDamageSquareHalfExtent(
        shotDistance,
        footprintHeight,
        GridConstants.STEP,
    );
    return {
        left: Math.max(center.x - horizontalHalfExtent, gridSettings.getMinX()),
        right: Math.min(center.x + horizontalHalfExtent, gridSettings.getMaxX()),
        bottom: Math.max(center.y - verticalHalfExtent, gridSettings.getMinY()),
        top: Math.min(center.y + verticalHalfExtent, gridSettings.getMaxY()),
    };
};

/** Cell borders are the only x/y a whole-cell square may end on. */
const onCellBorder = (value: number, axisMin: number) => (value - axisMin) % gridSettings.getStep() === 0;

describe("the full-damage shot square", () => {
    for (const overlay of ["currentActiveShotRange", "hoveredShotRange", "shiftSelectedShotRange"] as const) {
        for (const layers of [0, 1, 2, 3, 4, 5, 9]) {
            test(`${overlay} stays on surviving cells after ${layers} narrowing laps`, () => {
                const recorded = recorder();
                const cornerContainer = new Container();
                const cornerPool: ShotRangeCornerSpritePool = { sprites: [], matrices: [], placements: [], used: 0 };
                const context = {
                    fightProps: { hasFightStarted: () => true, getLapsNarrowed: () => layers },
                    [overlay]: { xy: cellCenter({ x: 7, y: 7 }), distance: gridSettings.getCellSize() * 20 },
                    isActiveUnitMoving: false,
                    gridSettings,
                    hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
                    hoverGlowPhase: 0,
                    sc_isAnimating: false,
                    shotRangeCornerContainer: cornerContainer,
                    shotRangeCornerPool: cornerPool,
                    shotRangeCornerTexture: Texture.WHITE,
                } as unknown as IGameplayDrawContext;
                SandboxDrawer.drawGameplayVisuals(recorded.graphics as never, context);
                const inset = Math.min(layers, 5) * gridSettings.getCellSize();
                const left = gridSettings.getMinX() + inset;
                const bottom = gridSettings.getMinY() + inset;
                const right = gridSettings.getMaxX() - inset;
                const top = gridSettings.getMaxY() - inset;
                expect(recorded.polygons).toEqual([]);
                const endpoints = [
                    { x: left, y: bottom },
                    { x: right, y: bottom },
                    { x: right, y: top },
                    { x: left, y: top },
                ].map((point) => projectedPolyline([point], gridSettings));
                expect(cornerPool.rails).toHaveLength(4);
                cornerPool.rails!.forEach((rail, index) => {
                    const start = endpoints[index];
                    const end = endpoints[(index + 1) % 4];
                    expect(rail.x).toBeCloseTo(start[0]);
                    expect(rail.y).toBeCloseTo(start[1]);
                    expect(rail.x + Math.cos(rail.rotation) * rail.width).toBeCloseTo(end[0]);
                    expect(rail.y + Math.sin(rail.rotation) * rail.width).toBeCloseTo(end[1]);
                });
                expect(cornerPool.placements).toEqual(
                    shotRangeCornerSpritePlacements({ left, bottom, width: right - left, height: top - bottom }),
                );
                cornerContainer.destroy({ children: true });
            });
        }
    }

    test("intersects a rectangular cannon range with the surviving board and restores full bounds before combat", () => {
        const recorded = recorder();
        let started = true;
        const center = cellCenter({ x: 6, y: 6 });
        const cell = gridSettings.getCellSize();
        const context = {
            fightProps: { hasFightStarted: () => started, getLapsNarrowed: () => 5 },
            currentActiveShotRange: { xy: center, distance: 4.5 * cell, verticalDistance: 3.5 * cell },
            isActiveUnitMoving: false,
            gridSettings,
            hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
            hoverGlowPhase: 0,
            sc_isAnimating: false,
        } as unknown as IGameplayDrawContext;
        SandboxDrawer.drawGameplayVisuals(recorded.graphics as never, context);
        expect(recorded.polygons).toEqual([
            projectedRectPoints(
                gridSettings.getMinX() + 5 * cell,
                gridSettings.getMinY() + 5 * cell,
                center.x + 4.5 * cell,
                center.y + 3.5 * cell,
                gridSettings,
            ),
        ]);
        started = false;
        recorded.polygons.length = 0;
        SandboxDrawer.drawGameplayVisuals(recorded.graphics as never, context);
        expect(recorded.polygons).toEqual([
            projectedRectPoints(
                center.x - 4.5 * cell,
                center.y - 3.5 * cell,
                center.x + 4.5 * cell,
                center.y + 3.5 * cell,
                gridSettings,
            ),
        ]);
    });

    test("draws concept 06 as one continuous single-tone perimeter", () => {
        const shotDistance = 3.5;
        const cell = { x: 5, y: 5 };
        const bounds = logicalBounds(shotDistance, 1, cell);
        const expectedFrame = projectedRectPoints(bounds.left, bounds.bottom, bounds.right, bounds.top, gridSettings);
        const { polygons, polygonClosed, strokes } = drawRange(shotDistance, 1, cell);

        // One opaque path gives every side the exact same hue instead of blending layers over the floor.
        expect(polygons).toEqual([expectedFrame]);
        expect(strokes).toHaveLength(1);
        expect(expectedFrame.slice(0, 2)).toEqual(expectedFrame.slice(-2));
        expect(polygonClosed).toEqual([undefined]);
        expect(strokes[0].width).toBeLessThanOrEqual(1.5);
        // Subpixel world strokes lose horizontal rails under the perspective camera.
        expect(strokes[0].pixelLine).toBe(true);
        expect(strokes[0].color).toBe(SHOT_RANGE_COLOR);
        expect(strokes[0].alpha).toBe(0.75);
        expect(strokes[0].cap).toBe("square");
        expect(strokes[0].join).toBe("miter");
    });

    test("paints an identical enemy hover range after the active friendly range", () => {
        const range = {
            xy: cellCenter({ x: 5, y: 5 }),
            distance: GridMath.getFullDamageSquareHalfExtent(3.5, 1, GridConstants.STEP),
        };
        const recorded = recorder();
        const context = {
            fightProps: { hasFightStarted: () => true, getLapsNarrowed: () => 0 },
            currentActiveShotRange: { ...range, color: ALLY_HOVERED_SHOT_RANGE_COLOR },
            hoveredShotRange: { ...range, color: ENEMY_HOVERED_SHOT_RANGE_COLOR },
            isActiveUnitMoving: false,
            gridSettings,
            hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
            hoverGlowPhase: 0,
            sc_isAnimating: false,
        } as unknown as IGameplayDrawContext;

        SandboxDrawer.drawGameplayVisuals(recorded.graphics as never, context);

        expect(recorded.strokes).toHaveLength(2);
        expect(recorded.strokes[0].color).toBe(ALLY_HOVERED_SHOT_RANGE_COLOR);
        expect(recorded.strokes[1].color).toBe(ENEMY_HOVERED_SHOT_RANGE_COLOR);
        expect(recorded.strokes[0].alpha).toBe(0.75);
        expect(recorded.strokes[1].alpha).toBe(0.75);
    });

    test("does not stack the active range over itself when the active creature is hovered", () => {
        const range = {
            xy: cellCenter({ x: 5, y: 5 }),
            distance: GridMath.getFullDamageSquareHalfExtent(3.5, 1, GridConstants.STEP),
            color: ALLY_HOVERED_SHOT_RANGE_COLOR,
        };
        const recorded = recorder();
        const context = {
            fightProps: { hasFightStarted: () => true, getLapsNarrowed: () => 0 },
            currentActiveShotRange: range,
            hoveredShotRange: { ...range },
            isActiveUnitMoving: false,
            gridSettings,
            hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
            hoverGlowPhase: 0,
            sc_isAnimating: false,
        } as unknown as IGameplayDrawContext;

        SandboxDrawer.drawGameplayVisuals(recorded.graphics as never, context);

        expect(recorded.strokes).toHaveLength(1);
        expect(recorded.strokes[0].alpha).toBe(0.75);
    });

    test("the sidebar uses the same cell-aligned team frame as hover and does not draw it twice", () => {
        const cell = { x: 5, y: 5 };
        const center = cellCenter(cell);
        const xy = { x: center.x + gridSettings.getCellSize() * 0.22, y: center.y - gridSettings.getCellSize() * 0.29 };
        const shotRange = {
            xy,
            distance: GridMath.getFullDamageSquareHalfExtent(3.8, 1, GridConstants.STEP),
            color: ENEMY_HOVERED_SHOT_RANGE_COLOR,
        };
        const context = {
            fightProps: { hasFightStarted: () => true, getLapsNarrowed: () => 0 },
            sidebarUnitRanges: { xy, shotRange, footprint: { width: 1, height: 1 }, auraRanges: [] },
            isActiveUnitMoving: false,
            gridSettings,
            hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
            hoverGlowPhase: 0,
            sc_isAnimating: false,
        } as unknown as IGameplayDrawContext;
        const sidebar = recorder();
        SandboxDrawer.drawGameplayVisuals(sidebar.graphics as never, context);
        expect(sidebar.polygons).toEqual(drawRange(3.8, 1, cell).polygons);
        expect(sidebar.strokes.map((stroke) => stroke.color)).toEqual([ENEMY_HOVERED_SHOT_RANGE_COLOR]);
        const hovered = recorder();
        SandboxDrawer.drawGameplayVisuals(hovered.graphics as never, { ...context, hoveredShotRange: shotRange });
        expect(hovered.polygons).toEqual(sidebar.polygons);
        expect(hovered.strokes).toEqual(sidebar.strokes);
    });

    test("places the same authored bitmap at all four actual perimeter corners", () => {
        const bounds = { left: 256, bottom: 256, width: 896, height: 768 };
        const placements = shotRangeCornerSpritePlacements(bounds);
        const expectedCorners = [
            { x: bounds.left, y: bounds.bottom },
            { x: bounds.left + bounds.width, y: bounds.bottom },
            { x: bounds.left + bounds.width, y: bounds.bottom + bounds.height },
            { x: bounds.left, y: bounds.bottom + bounds.height },
        ];

        expect(placements.map(({ xy }) => xy)).toEqual(expectedCorners);
        expect(placements.map(({ horizontal }) => horizontal)).toEqual([
            { x: 1, y: 0 },
            { x: -1, y: 0 },
            { x: -1, y: 0 },
            { x: 1, y: 0 },
        ]);
        expect(placements.map(({ vertical }) => vertical)).toEqual([
            { x: 0, y: 1 },
            { x: 0, y: 1 },
            { x: 0, y: -1 },
            { x: 0, y: -1 },
        ]);
    });

    test("affine-aligns both ornament rails with the two projected main lines", () => {
        const bounds = { left: 256, bottom: 256, width: 896, height: 768 };
        const cellSize = gridSettings.getCellSize();

        for (const placement of shotRangeCornerSpritePlacements(bounds)) {
            const matrix = shotRangeCornerSpriteMatrix(placement, 0.1, cellSize, gridSettings);
            const horizontalEnd = {
                x: placement.xy.x + placement.horizontal.x * cellSize,
                y: placement.xy.y + placement.horizontal.y * cellSize,
            };
            const verticalEnd = {
                x: placement.xy.x + placement.vertical.x * cellSize,
                y: placement.xy.y + placement.vertical.y * cellSize,
            };
            const horizontal = projectedPolyline([placement.xy, horizontalEnd], gridSettings);
            const vertical = projectedPolyline([placement.xy, verticalEnd], gridSettings);
            const projectedHorizontal = {
                x: horizontal[horizontal.length - 2] - horizontal[0],
                y: horizontal[horizontal.length - 1] - horizontal[1],
            };
            const projectedVertical = {
                x: vertical[vertical.length - 2] - vertical[0],
                y: vertical[vertical.length - 1] - vertical[1],
            };

            expect(matrix.a * projectedHorizontal.y - matrix.b * projectedHorizontal.x).toBeCloseTo(0);
            expect(-matrix.c * projectedVertical.y + matrix.d * projectedVertical.x).toBeCloseTo(0);
            expect(matrix.a * projectedHorizontal.x + matrix.b * projectedHorizontal.y).toBeGreaterThan(0);
            expect(-matrix.c * projectedVertical.x - matrix.d * projectedVertical.y).toBeGreaterThan(0);
            expect(Math.hypot(matrix.a, matrix.b)).toBeCloseTo(0.1);
            expect(Math.hypot(matrix.c, matrix.d)).toBeCloseTo(0.1);
            expect({ x: matrix.tx, y: matrix.ty }).toEqual({ x: horizontal[0], y: horizontal[1] });
        }
    });

    test("uses the selected concept-06 corner artwork at its approved size and anchor", () => {
        expect(SHOT_RANGE_CORNER_SPRITE_SIZE_CELLS).toBeCloseTo(0.92 * 0.85 * 0.8 * 0.6 * 1.15);
        expect(SHOT_RANGE_CORNER_SPRITE_ANCHOR).toEqual({ x: 0.137, y: 0.891 });
        const sandboxSource = readFileSync(join(import.meta.dir, "Sandbox.ts"), "utf8");
        expect(sandboxSource).toContain('this.texAny("shot_range_corner_aaa_v4_green")');
        expect(sandboxSource).toContain('this.texAny("shot_range_corner_aaa_v4_red")');
    });

    test("reuses the same four ornament sprites across animated redraws", () => {
        const graphics = new Graphics();
        const cornerContainer = new Container();
        const cornerPool: ShotRangeCornerSpritePool = { sprites: [], matrices: [], placements: [], used: 0 };
        const context = {
            fightProps: { hasFightStarted: () => true, getLapsNarrowed: () => 0 },
            currentActiveShotRange: {
                xy: cellCenter({ x: 5, y: 5 }),
                distance: GridMath.getFullDamageSquareHalfExtent(3.5, 1, GridConstants.STEP),
            },
            isActiveUnitMoving: false,
            gridSettings,
            hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
            hoverGlowPhase: 0,
            sc_isAnimating: false,
            shotRangeCornerContainer: cornerContainer,
            shotRangeCornerPool: cornerPool,
            shotRangeCornerTexture: Texture.WHITE,
        } as unknown as IGameplayDrawContext;

        SandboxDrawer.drawGameplayVisuals(graphics, context);
        const firstSprites = [...cornerPool.sprites];
        const firstMatrices = [...cornerPool.matrices];
        const firstPlacements = [...cornerPool.placements];
        expect(firstSprites).toHaveLength(4);
        for (const corner of firstSprites) {
            // The authored bitmap carries its own palette: never tinted, drawn at a fixed 80%.
            expect(corner.ornament.texture).toBe(Texture.WHITE);
            expect(corner.ornament.tint).toBe(0xffffff);
            expect(corner.alpha).toBe(0.8);
        }
        expect(firstMatrices).toHaveLength(4);
        expect(firstPlacements).toHaveLength(4);
        expect(cornerContainer.children).toHaveLength(8);

        cornerPool.used = 0;
        SandboxDrawer.drawGameplayVisuals(graphics, context);

        expect(cornerPool.sprites).toEqual(firstSprites);
        expect(cornerPool.matrices).toEqual(firstMatrices);
        expect(cornerPool.placements).toEqual(firstPlacements);
        expect(cornerContainer.children).toHaveLength(8);
        const restingMatrices = cornerPool.matrices.map((matrix) => matrix.clone());
        const firstGlows = cornerPool.sprites.map((corner) => corner.glow);
        for (const [phase, scale, glowAlpha] of [
            [Math.PI / 2, 1.08, 1],
            [(3 * Math.PI) / 2, 0.92, 0.1],
            [2 * Math.PI, 1, 0.55],
        ]) {
            context.shotRangePulsePhase = phase;
            cornerPool.used = 0;
            SandboxDrawer.drawGameplayVisuals(graphics, context);
            cornerPool.matrices.forEach((matrix, index) => {
                const resting = restingMatrices[index];
                for (const coefficient of ["a", "b", "c", "d"] as const) {
                    expect(matrix[coefficient]).toBeCloseTo(resting[coefficient] * scale);
                }
                expect(matrix.tx).toBe(resting.tx);
                expect(matrix.ty).toBe(resting.ty);
                expect(cornerPool.sprites[index].glow).toBe(firstGlows[index]);
                expect(firstGlows[index].alpha).toBeCloseTo(glowAlpha);
            });
            expect(cornerContainer.children).toHaveLength(8);
        }
        cornerContainer.destroy({ children: true });
        graphics.destroy();
    });

    test("downsamples the detailed corner without camera shimmer", () => {
        const source = new TextureSource({ width: 512, height: 512, scaleMode: "nearest", autoGenerateMipmaps: false });
        const cornerTexture = new Texture({ source });
        const cornerContainer = new Container();
        const cornerPool: ShotRangeCornerSpritePool = { sprites: [], matrices: [], placements: [], used: 0 };
        const context = {
            fightProps: { hasFightStarted: () => true, getLapsNarrowed: () => 0 },
            currentActiveShotRange: { xy: cellCenter({ x: 5, y: 5 }), distance: 3.5 * GridConstants.STEP },
            isActiveUnitMoving: false,
            gridSettings,
            hoverManager: { drawHoverBattlefieldFootprint: () => undefined },
            hoverGlowPhase: 0,
            sc_isAnimating: false,
            shotRangeCornerContainer: cornerContainer,
            shotRangeCornerPool: cornerPool,
            shotRangeCornerTexture: cornerTexture,
        } as unknown as IGameplayDrawContext;

        SandboxDrawer.drawGameplayVisuals(recorder().graphics as never, context);

        // Mipmapped linear sampling keeps the tiny highlights from flickering while the camera moves.
        expect(source.scaleMode).toBe("linear");
        expect(source.autoGenerateMipmaps).toBe(true);
        cornerContainer.destroy({ children: true });
        cornerTexture.destroy(true);
    });

    // Sandbox.hover() is a ~1,900-line method that needs a full scene; these pins guard past regressions in it.
    test("keeps the hover() range guards that fixed past regressions", () => {
        const source = readFileSync(join(import.meta.dir, "Sandbox.ts"), "utf8");
        const slice = (start: string, end: string) => {
            const from = source.indexOf(start);
            expect(from).toBeGreaterThan(-1);
            return source.slice(from, source.indexOf(end, from + 1));
        };

        // Enemy hover ranges stay read-only while the AI locks board input.
        const beforeGenericHover = slice("protected override hover(): void", "Generic Hover Logic");
        expect(beforeGenericHover).toContain("const boardInputLockedByAI = this.isBoardInputLockedByAI()");
        expect(beforeGenericHover).not.toContain("this.clearBoardHoverPreviews()");
        expect(beforeGenericHover).toContain("!boardInputLockedByAI &&");

        // Attack targeting does not erase a directly hovered enemy range.
        const fallback = slice("The generic block above resolves the unit directly", "Movement Visualization");
        expect(fallback).toContain(
            "if (!this.sc_hoveredShotRange && targetUnit && targetUnit.getAttackType() === AttackVals.RANGE)",
        );
        expect(fallback).toContain("else if (!this.sc_hoveredShotRange)");

        // Handyman shooters (Centaur, Zena) still show the enemy shot frame.
        const genericRange = slice("// Range Attack Visuals (Only if Ranged)", "// Movement range:");
        expect(genericRange).toContain("hoverTargetUnit.getAttackType() === AttackVals.RANGE");
        expect(genericRange).not.toContain('hasAbilityActive("Handyman")');

        // An unreachable target does not revive its trajectory from the geometric edge fallback.
        const guard = slice(
            "if (isRangeAttackContext && shootableRangeEdges.length === 0)",
            "if (isRangeAttackContext) {",
        );
        expect(guard).toContain("this.attackHandler.evaluateRangeAttack(");
        expect(guard).toContain("if (!fallbackEvaluation.attackObstacle)");
        expect(guard).toContain("this.hoverManager.clearAttackVisuals()");
        expect(guard).toContain("return;");
    });

    test("keeps the vector frame static during the corner pulse", () => {
        const atStart = drawRange(3.5, 1, { x: 5, y: 5 }, 0);
        const later = drawRange(3.5, 1, { x: 5, y: 5 }, Math.PI / 3);

        expect(later.polygons).toEqual(atStart.polygons);
        expect(later.strokes).toEqual(atStart.strokes);
    });

    test("floors a fractional shot distance and keeps the frame on exact cell borders", () => {
        const bounds = logicalBounds(3.5, 1, { x: 5, y: 5 });

        expect(bounds.right - bounds.left).toBe(7 * GridConstants.STEP);
        expect(bounds.top - bounds.bottom).toBe(7 * GridConstants.STEP);
        expect(onCellBorder(bounds.left, gridSettings.getMinX())).toBe(true);
        expect(onCellBorder(bounds.bottom, gridSettings.getMinY())).toBe(true);
    });

    test("wraps a 2x2 attacker's whole footprint", () => {
        const bounds = logicalBounds(3, 2, { x: 5, y: 5 });
        expect(bounds.right - bounds.left).toBe(8 * GridConstants.STEP);
    });

    test("uses the Centaur's 2x1 footprint without adding half a cell below it", () => {
        const bounds = logicalBounds(4, 2, { x: 5, y: 5 }, 1);
        const { polygons } = drawRange(4, 2, { x: 5, y: 5 }, 0, 1);
        const expectedFrame = projectedRectPoints(bounds.left, bounds.bottom, bounds.right, bounds.top, gridSettings);

        expect(bounds.right - bounds.left).toBe(10 * GridConstants.STEP);
        expect(bounds.top - bounds.bottom).toBe(9 * GridConstants.STEP);
        expect(onCellBorder(bounds.left, gridSettings.getMinX())).toBe(true);
        expect(onCellBorder(bounds.bottom, gridSettings.getMinY())).toBe(true);
        expect(polygons).toEqual([expectedFrame]);
    });

    test("never claims cells beyond the arena", () => {
        const bounds = logicalBounds(6.5, 1, { x: 0, y: 0 });

        expect(bounds.left).toBe(gridSettings.getMinX());
        expect(bounds.bottom).toBe(gridSettings.getMinY());
        expect(bounds.right).toBeLessThanOrEqual(gridSettings.getMaxX());
        expect(bounds.top).toBeLessThanOrEqual(gridSettings.getMaxY());
    });
});
