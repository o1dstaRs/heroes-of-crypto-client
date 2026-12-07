import { expect, test } from "bun:test";

import { Sandbox } from "./Sandbox";

const unit = (id: string) => ({
    getId: () => id,
    setBoardSelected: () => {},
    refreshPossibleAttackTypes: () => false,
    setActiveTurn: () => {},
    syncVisual: () => {},
});

const finishTurn = (active: ReturnType<typeof unit>, selected: ReturnType<typeof unit> | undefined) => {
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        buttonManager: { setButtonsRefreshLocked: () => {}, refreshButtons: () => {} },
        hoverManager: { clearAttackVisuals: () => {} },
        dungeonVisuals: { clearScatteredMountainHighlight: () => {} },
        sc_sceneSettings: { getGridSettings: () => ({}) },
        drawer: { getUnitsContainer: () => ({}) },
        setSpellBookOverlayState: () => {},
        currentActiveUnit: active,
        selectedBoardUnit: selected,
    }) as { finishTurnVisualState(): void; selectedBoardUnit?: unknown; currentActiveUnit?: unknown };
    scene.finishTurnVisualState();
    return scene;
};

test("a finished turn releases its unit's board selection, so its aura is not drawn until the next activation", () => {
    const attacker = unit("aura-owner");
    const scene = finishTurn(attacker, attacker);
    expect(scene.currentActiveUnit).toBeUndefined();
    // drawGameplayVisuals paints a selected non-active unit's aura and shot range: nothing may be left selected.
    expect(scene.selectedBoardUnit).toBeUndefined();
});

test("a shift-inspected unit stays selected when another unit's turn ends", () => {
    const inspected = unit("inspected");
    expect(finishTurn(unit("attacker"), inspected).selectedBoardUnit).toBe(inspected);
});
