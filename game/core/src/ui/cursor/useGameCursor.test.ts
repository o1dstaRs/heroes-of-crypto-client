import { describe, expect, it } from "bun:test";

import { images } from "../../generated/image_imports";
import { cursorCss, meleeCursorGeometry } from "./useGameCursor";
import type { BattlefieldCursor, MeleeCursor } from "../../scenes/VisibleState";

describe("battlefield cursors", () => {
    const cases: [BattlefieldCursor, string, string][] = [
        ["default", images.cursor_default, "auto"],
        ["interactive", images.cursor_interactive_point_x, "pointer"],
        ["ranged", images.cursor_ranged, "crosshair"],
        ["magic", images.cursor_magic, "crosshair"],
    ];

    it.each(cases)("uses the %s artwork with a native fallback", (mode, image, fallback) => {
        expect(cursorCss(mode)).toBe(`url("${image}") 0 0, ${fallback}`);
    });

    it("uses the rotated sword when ready and a crosshair while it loads", () => {
        const swords = new Map<MeleeCursor, string>([["melee-5", 'url("sword.png") 12 5, crosshair']]);
        expect(cursorCss("melee-5", swords)).toBe('url("sword.png") 12 5, crosshair');
        expect(cursorCss("melee-6", swords)).toBe("crosshair");
    });

    it("rotates the blade to all eight approaches and keeps the tip on the hotspot", () => {
        for (let direction = 0; direction < 8; direction++) {
            const { rotation, width, height, offsetX, offsetY, hotX, hotY } = meleeCursorGeometry(20, 24, direction);
            const angle = (-direction * Math.PI) / 4;
            const length = Math.hypot(18, 23);
            expect(-18 * Math.cos(rotation) + 23 * Math.sin(rotation)).toBeCloseTo(length * Math.cos(angle));
            expect(-18 * Math.sin(rotation) - 23 * Math.cos(rotation)).toBeCloseTo(length * Math.sin(angle));
            expect(hotX).toBeGreaterThanOrEqual(0);
            expect(hotY).toBeGreaterThanOrEqual(0);
            expect(hotX).toBeLessThan(width);
            expect(hotY).toBeLessThan(height);
            expect(Math.abs(hotX - offsetX)).toBeLessThanOrEqual(1);
            expect(Math.abs(hotY - offsetY)).toBeLessThanOrEqual(1);
        }
    });
});
