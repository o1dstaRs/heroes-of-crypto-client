import { beforeEach, describe, expect, mock, test } from "bun:test";
import {
    FightStateManager,
    GridMath,
    GridSettings,
    SpellTargetType,
    type HoCMath,
    type UnitProperties,
} from "@heroesofcrypto/common";

import { RenderableUnit } from "./RenderableUnit";
import { Sandbox } from "./Sandbox";

beforeEach(() => FightStateManager.getInstance().reset());

describe("touch inspection", () => {
    test("inspecting an own stack stays read-only and never invokes shift-splitting", () => {
        const properties = { id: "inspected", name: "Berserker", amount_alive: 10 } as UnitProperties;
        const unit = Object.create(RenderableUnit.prototype) as RenderableUnit;
        Object.assign(unit, { getUnitProperties: () => properties, setBoardSelected: mock(() => {}) });
        const scene = Object.create(Sandbox.prototype) as Sandbox;
        const split = mock(() => true);
        const select = mock(() => {});
        Object.assign(scene, {
            getLogicalBattlefieldPoint: (point: { x: number; y: number }) => point,
            getInspectableUnitAtPosition: () => unit,
            tryBeginPlacementSplit: split,
            setSelectedUnitProperties: select,
            hasActiveSelection: false,
        });
        scene.InspectTouchUnit({ x: 100, y: 200 });
        expect(scene.sc_selectedUnitProperties).toBe(properties);
        expect(select).toHaveBeenCalledWith(properties);
        expect(split).not.toHaveBeenCalled();
        expect(Reflect.get(scene, "hasActiveSelection")).toBe(false);
    });
    test.each([false, true])("placement drops need no confirmation (visual animation: %s)", (sc_isAnimating) => {
        const scene = Object.create(Sandbox.prototype) as Sandbox;
        Object.assign(scene, {
            hasActiveSelection: true,
            pendingBarrelPlacement: { team: 2, index: 0 },
            sc_isAnimating,
        });
        expect(scene.getTouchConfirmationLabel({ x: 100, y: 200 })).toBeNull();
    });
    test("combat moves, attacks and spell casts retain their confirmation", () => {
        FightStateManager.getInstance().getFightProperties().startFight();
        const { scene, at, setMelee } = combatScene();
        expect(scene.getTouchConfirmationLabel(at(6, 5))).toBe("Confirm action");
        setMelee(true);
        expect(scene.getTouchConfirmationLabel(at(9, 9))).toBe("Confirm action");
        setMelee(false);
        Object.assign(scene, {
            hoverManager: { ...Reflect.get(scene, "hoverManager"), hoverAttackFromCell: { x: 8, y: 9 } },
        });
        expect(scene.getTouchConfirmationLabel(at(9, 9))).toBe("Confirm action");
        // A castable target (Sandbox.spellRefusal.test.ts asks the real rules, with real creatures).
        Object.assign(scene, {
            currentActiveSpell: { getSpellTargetType: () => SpellTargetType.ANY_ENEMY },
            armedSpellRefusal: () => undefined,
        });
        expect(scene.getTouchConfirmationLabel(at(9, 9))).toBe("Cast spell");
        // A block the spell can land on (Sandbox.touchHints.test.ts covers one it cannot).
        Object.assign(scene, {
            currentActiveSpell: { getSpellTargetType: () => SpellTargetType.FREE_CELL },
            canAimAreaSpellAt: () => true,
        });
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBe("Cast spell");
        Object.assign(scene, { sc_renderSpellBookOverlay: true });
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBeNull();
    });
    test("a combat tap that would not act runs without a confirmation", () => {
        FightStateManager.getInstance().getFightProperties().startFight();
        const { scene, at } = combatScene();
        // Outside the unit's reach, its own cell, and a bare scene without an active unit.
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBeNull();
        expect(scene.getTouchConfirmationLabel(at(5, 5))).toBeNull();
        expect(scene.getTouchConfirmationLabel(at(9, 9))).toBeNull();
        Object.assign(scene, { sc_moveBlocked: true });
        expect(scene.getTouchConfirmationLabel(at(6, 5))).toBeNull();
        // An armed unit spell on bare ground only cancels the spell, as the mouse click does.
        Object.assign(scene, { currentActiveSpell: { getSpellTargetType: () => SpellTargetType.ANY_ENEMY } });
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBeNull();
        expect((Object.create(Sandbox.prototype) as Sandbox).getTouchConfirmationLabel(at(6, 5))).toBeNull();
    });
    test("cosmetic animation does not invalidate an otherwise unchanged confirmation", () => {
        const scene = Object.create(Sandbox.prototype) as Sandbox;
        Object.assign(scene, { sc_isAnimating: false });
        const before = scene.getTouchInteractionKey();
        Object.assign(scene, { sc_isAnimating: true });
        expect(scene.getTouchInteractionKey()).toBe(before);
    });
});

const gs = new GridSettings(16, 2048, 0, 1024, -1024, 5, 0.06);

// An active one-cell stack on (5, 5) that can walk to (6, 5); an enemy stands on (9, 9).
function combatScene() {
    const at = (x: number, y: number): HoCMath.XY =>
        GridMath.getPositionForCell({ x, y }, gs.getMinX(), gs.getStep(), gs.getHalfStep());
    const unitAt = (cell: HoCMath.XY) => (cell.x === 9 && cell.y === 9 ? enemy : undefined);
    const cellOf = (point: HoCMath.XY) => GridMath.getCellForPosition(gs, point);
    const active = { getPosition: () => at(5, 5), isSmallSize: () => true, getTeam: () => 1 };
    const enemy = { getTeam: () => 2, isDead: () => false, getId: () => "enemy" };
    const route = (x: number, y: number) => [
        {
            route: [
                { x: 5, y: 5 },
                { x, y },
            ],
        },
    ];
    let melee = false;
    const scene = Object.create(Sandbox.prototype) as Sandbox;
    Object.assign(scene, {
        currentActiveUnit: active,
        currentActiveKnownPaths: new Map([
            [(6 << 4) | 5, route(6, 5)],
            [(5 << 4) | 5, route(5, 5)],
        ]),
        sc_moveBlocked: false,
        sc_sceneSettings: { getGridSettings: () => gs },
        grid: { getOccupantUnitId: (cell: HoCMath.XY) => unitAt(cell)?.getId() },
        unitsHolder: { getAllUnits: () => new Map([["enemy", enemy]]) },
        hoverManager: {
            hoverAttackFromCell: undefined,
            isCellReachableForActiveUnit: (cell: HoCMath.XY) => cell.y === 5 && (cell.x === 5 || cell.x === 6),
        },
        isBoardInputLockedByAI: () => false,
        getLogicalBattlefieldPoint: (point: HoCMath.XY) => point,
        getUnitAtPosition: (point: HoCMath.XY) => {
            const cell = cellOf(point);
            return cell ? unitAt(cell) : undefined;
        },
        resolveObstacleAttack: () => undefined,
        getAreaThrowCells: () => undefined,
        isFreeThroughShotAiming: () => false,
        clickFiresStaticRangeAttack: () => false,
        resolveUnitMeleeAttack: (point: HoCMath.XY) => (melee && cellOf(point) ? { target: enemy } : undefined),
    });
    return { scene, at, setMelee: (value: boolean) => (melee = value) };
}
