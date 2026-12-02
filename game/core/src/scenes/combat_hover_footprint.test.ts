import { describe, expect, test } from "bun:test";
import { FightProperties, GridConstants, GridMath, GridSettings, TeamVals, type HoCMath } from "@heroesofcrypto/common";
import { combatFootprintCellsForBase } from "./HoverManager";
import { Sandbox } from "./Sandbox";
import type { IHoveredUnitFootprint } from "./SandboxDrawer";

describe("combat hover footprint", () => {
    test("a small unit highlights its anchor cell", () => {
        expect(combatFootprintCellsForBase({ x: 8, y: 9 }, 1)).toEqual([{ x: 8, y: 9 }]);
    });

    test("a large unit highlights every occupied cell down-left from its anchor", () => {
        expect(combatFootprintCellsForBase({ x: 8, y: 9 }, 2)).toEqual([
            { x: 8, y: 9 },
            { x: 7, y: 9 },
            { x: 8, y: 8 },
            { x: 7, y: 8 },
        ]);
    });

    test("a 2x1 unit highlights only two horizontal cells", () => {
        expect(combatFootprintCellsForBase({ x: 8, y: 9 }, 2, 1)).toEqual([
            { x: 8, y: 9 },
            { x: 7, y: 9 },
        ]);
    });
});

describe("hovering an occupied footprint", () => {
    function fixture() {
        const gs = new GridSettings(
            GridConstants.GRID_SIZE,
            GridConstants.MAX_Y,
            GridConstants.MIN_Y,
            GridConstants.MAX_X,
            GridConstants.MIN_X,
            GridConstants.MOVEMENT_DELTA,
            GridConstants.UNIT_SIZE_DELTA,
        );
        const unit = {
            getId: () => "unit",
            getTeam: () => TeamVals.RIGHT,
            isDead: () => false,
            hasBuffActive: () => false,
        };
        const cells = [
            { x: 4, y: 7 },
            { x: 5, y: 7 },
        ];
        const lookAt = (cell: HoCMath.XY) =>
            GridMath.getPositionForCell(cell, gs.getMinX(), gs.getStep(), gs.getHalfStep());
        const fight = new FightProperties();
        const scene = Object.assign(Object.create(Sandbox.prototype), {
            unitHoverPosition: lookAt(cells[0]),
            sc_sceneSettings: { getGridSettings: () => gs },
            grid: {
                getOccupantUnitId: ({ x, y }: HoCMath.XY) =>
                    cells.some((cell) => cell.x === x && cell.y === y) ? unit.getId() : undefined,
                getRegisteredCells: () => cells,
            },
            unitsHolder: { getAllUnits: () => new Map([[unit.getId(), unit]]) },
            pixiApp: { getCamera: () => ({ scale: { x: -0.7 } }) },
            hoverManager: { hasTargetHighlight: () => false },
            syncLocalAim: () => undefined,
        }) as {
            unitHoverPosition?: HoCMath.XY;
            currentActiveUnit?: typeof unit;
            currentShiftedUnit?: typeof unit;
            hoverManager: { hasTargetHighlight: () => boolean };
            getViewerTeam: () => number | undefined;
            hoveredUnitFootprint: (fight: FightProperties) => IHoveredUnitFootprint | undefined;
            clearLocalAimTarget: () => void;
        };
        return { scene, cells, fight, unit, lookAt };
    }

    test("each occupied tile selects the whole stack, and leaving the board clears it", () => {
        const { scene, cells, fight, lookAt } = fixture();
        for (const cell of cells) {
            scene.unitHoverPosition = lookAt(cell);
            expect(scene.hoveredUnitFootprint(fight)).toEqual({ cells, color: 0xdcb158, strokeWidth: 2 });
        }
        scene.unitHoverPosition = lookAt({ x: 6, y: 7 });
        expect(scene.hoveredUnitFootprint(fight)).toBeUndefined();
        scene.unitHoverPosition = lookAt(cells[0]);
        scene.clearLocalAimTarget();
        expect(scene.hoveredUnitFootprint(fight)).toBeUndefined();
    });

    test("uses the Mac active, attack and inspection colors while keeping a hidden opponent concealed", () => {
        const { scene, fight, unit } = fixture();
        fight.startFight();
        scene.currentActiveUnit = unit;
        expect(scene.hoveredUnitFootprint(fight)?.color).toBe(0xffffff);
        scene.currentActiveUnit = undefined;
        scene.hoverManager.hasTargetHighlight = () => true;
        expect(scene.hoveredUnitFootprint(fight)?.color).toBe(0xff5a3f);
        scene.currentShiftedUnit = unit;
        expect(scene.hoveredUnitFootprint(fight)?.color).toBe(0xdcb158);
        scene.getViewerTeam = () => TeamVals.LEFT;
        unit.hasBuffActive = () => true;
        expect(scene.hoveredUnitFootprint(fight)).toBeUndefined();
    });
});
