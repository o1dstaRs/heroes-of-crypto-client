import { describe, expect, it } from "bun:test";

import { GAME_SYSTEM_CONTROL_SIZE_PX, GAME_SYSTEM_CONTROLS_STACK_GAP_PX } from "../GameSystemControls";
import {
    isHoverPointer,
    isKeyboardFocus,
    shouldShowSystemMenuLabel,
    SYSTEM_DOCK_ARTWORK_BACKGROUND_SIZE,
    SYSTEM_DOCK_BUTTON_SIZE_PX,
    SYSTEM_DOCK_GAP_PX,
    SYSTEM_DOCK_STEP_PX,
    SYSTEM_MENU_ITEM_OFFSETS,
} from "./systemControlsMode";

describe("system controls label visibility", () => {
    it("hides the master hint immediately when the fan opens", () => {
        expect(shouldShowSystemMenuLabel(false, "System controls")).toBe(true);
        expect(shouldShowSystemMenuLabel(true, "System controls")).toBe(false);
    });

    it("keeps child-button hints available while the fan is open", () => {
        expect(shouldShowSystemMenuLabel(true, "Friends")).toBe(true);
        expect(shouldShowSystemMenuLabel(true, undefined)).toBe(false);
    });
});

describe("system controls on touch", () => {
    it("opens on hover and shows hints only for a mouse", () => {
        expect(isHoverPointer("mouse")).toBe(true);
        // A tap that reveals a hint is taken by iPhone Safari as a hover, and the tap's click never arrives.
        expect(isHoverPointer("touch")).toBe(false);
        expect(isHoverPointer("pen")).toBe(false);
    });

    it("treats a focus that is not from the keyboard as no reason to open", () => {
        expect(isKeyboardFocus(null)).toBe(false);
        expect(isKeyboardFocus({} as EventTarget)).toBe(false);
    });
});

describe("system controls fan geometry", () => {
    const master = { left: 0, right: SYSTEM_DOCK_BUTTON_SIZE_PX, top: 0, bottom: SYSTEM_DOCK_BUTTON_SIZE_PX };
    const childRect = ({ x, y }: Readonly<{ x: number; y: number }>) => ({
        // A child fills the master's own box and a negative CSS X translation carries it left — away
        // from the bottom-right corner the master occupies.
        left: x,
        right: SYSTEM_DOCK_BUTTON_SIZE_PX + x,
        top: y,
        bottom: SYSTEM_DOCK_BUTTON_SIZE_PX + y,
    });
    const overlaps = (
        left: Readonly<{ left: number; right: number; top: number; bottom: number }>,
        right: Readonly<{ left: number; right: number; top: number; bottom: number }>,
    ): boolean =>
        left.left < right.right && left.right > right.left && left.top < right.bottom && left.bottom > right.top;

    it("keeps every opened child clear of the master medallion and its siblings", () => {
        const children = Object.values(SYSTEM_MENU_ITEM_OFFSETS).map(childRect);
        for (const child of children) {
            expect(overlaps(child, master)).toBe(false);
        }
        for (let left = 0; left < children.length; left += 1) {
            for (let right = left + 1; right < children.length; right += 1) {
                expect(overlaps(children[left], children[right])).toBe(false);
            }
        }
    });

    it("opens the three controls on one aligned row", () => {
        const centers = Object.values(SYSTEM_MENU_ITEM_OFFSETS).map(({ y }) => y + SYSTEM_DOCK_BUTTON_SIZE_PX / 2);
        expect(new Set(centers).size).toBe(1);
    });

    it("stays on the master's own line, so the open dock is one row ending at fullscreen", () => {
        for (const { y } of Object.values(SYSTEM_MENU_ITEM_OFFSETS)) {
            expect(y).toBe(0);
        }
    });

    it("opens away from the corner the medallion occupies", () => {
        for (const { x } of Object.values(SYSTEM_MENU_ITEM_OFFSETS)) {
            expect(x).toBeLessThan(0);
        }
    });

    it("is built from the corner controls' own square and gap", () => {
        expect(SYSTEM_DOCK_BUTTON_SIZE_PX).toBe(GAME_SYSTEM_CONTROL_SIZE_PX);
        expect(SYSTEM_DOCK_GAP_PX).toBe(GAME_SYSTEM_CONTROLS_STACK_GAP_PX);
        expect(SYSTEM_DOCK_STEP_PX).toBe(GAME_SYSTEM_CONTROL_SIZE_PX + GAME_SYSTEM_CONTROLS_STACK_GAP_PX);
    });

    it("paints the dock ring on both axes, large enough to meet the corner medallions", () => {
        const [width, height] = SYSTEM_DOCK_ARTWORK_BACKGROUND_SIZE.split(/\s+/).map((part) =>
            Number(part.replace("%", "")),
        );
        // One value is `N% auto`. Safari keeps that auto height at the contained size, so the ring
        // stays small on Mac. The ring artwork fills ~86% of its canvas; 116% of that meets the 32px box.
        expect(height).toBe(width);
        expect(width).toBeGreaterThanOrEqual(116);
    });

    it("spaces the children one control apart, nearest first", () => {
        expect(SYSTEM_MENU_ITEM_OFFSETS.notifications.x).toBe(-SYSTEM_DOCK_STEP_PX);
        expect(SYSTEM_MENU_ITEM_OFFSETS.friends.x).toBe(-2 * SYSTEM_DOCK_STEP_PX);
        expect(SYSTEM_MENU_ITEM_OFFSETS.predictions.x).toBe(-3 * SYSTEM_DOCK_STEP_PX);
    });
});

describe("system controls screen handoff", () => {
    it("keeps the compact dock when an outgoing screen cleans up after the next screen mounts", async () => {
        const { registerBattleSystemControls, getBattleSystemControlsActive, subscribeBattleSystemControls } =
            await import("./systemControlsMode");
        const changes: boolean[] = [];
        const unsubscribe = subscribeBattleSystemControls(() => changes.push(getBattleSystemControlsActive()));
        const releaseDraft = registerBattleSystemControls();
        const releasePlacement = registerBattleSystemControls();
        releaseDraft();
        expect(getBattleSystemControlsActive()).toBe(true);
        releaseDraft(); // An effect cleanup is safe even if repeated.
        expect(getBattleSystemControlsActive()).toBe(true);
        const releaseCombat = registerBattleSystemControls();
        releasePlacement();
        expect(getBattleSystemControlsActive()).toBe(true);
        releaseCombat();
        expect(getBattleSystemControlsActive()).toBe(false);
        expect(changes).toEqual([true, false]);
        unsubscribe();
    });
});
