import { describe, expect, test } from "bun:test";

import { layoutTooltip, TOOLTIP_OFFSET } from "./tooltipPosition";

const viewport = { width: 1000, height: 800 };
const anchor = { left: 100, top: 300, width: 40, height: 20 };
const tooltip = { width: 80, height: 30 };

describe("layoutTooltip", () => {
    test("centres the tooltip on the requested side, the offset away", () => {
        expect(layoutTooltip(anchor, tooltip, viewport, "bottom")).toMatchObject({ x: 80, y: 330, side: "bottom" });
        expect(layoutTooltip(anchor, tooltip, viewport, "top")).toMatchObject({ x: 80, y: 260, side: "top" });
        expect(layoutTooltip(anchor, tooltip, viewport, "left")).toMatchObject({ x: 10, y: 295, side: "left" });
        expect(layoutTooltip(anchor, tooltip, viewport, "right")).toMatchObject({ x: 150, y: 295, side: "right" });
        expect(TOOLTIP_OFFSET).toBe(10);
    });

    test("aligns to the anchor's start or end", () => {
        expect(layoutTooltip(anchor, tooltip, viewport, "top-start").x).toBe(100);
        expect(layoutTooltip(anchor, tooltip, viewport, "top-end").x).toBe(60);
        expect(layoutTooltip(anchor, tooltip, viewport, "right-start").y).toBe(300);
        expect(layoutTooltip(anchor, tooltip, viewport, "right-end").y).toBe(290);
    });

    test("flips to the other side only when the requested side is short and the other one fits", () => {
        const nearTop = { ...anchor, top: 20 };
        expect(layoutTooltip(nearTop, tooltip, viewport, "top")).toMatchObject({ side: "bottom", y: 50 });
        const nearRight = { ...anchor, left: 950 };
        expect(layoutTooltip(nearRight, tooltip, viewport, "right")).toMatchObject({ side: "left", x: 860 });
        // Neither side fits a tall tooltip: it stays where it was asked to go, even with more room below.
        const tall = { width: 80, height: 500 };
        expect(layoutTooltip(anchor, tall, viewport, "top").side).toBe("top");
        expect(layoutTooltip({ ...anchor, top: 200 }, tall, viewport, "top").side).toBe("bottom");
    });

    test("swaps a start or end alignment that would run off the screen, as Popper's flipVariations did", () => {
        const wide = { width: 360, height: 50 };
        // top-start from an anchor near the right edge would run off it: top-end instead.
        expect(
            layoutTooltip({ left: 960, top: 300, width: 30, height: 30 }, wide, viewport, "top-start"),
        ).toMatchObject({
            placement: "top-end",
            x: 630,
        });
        // bottom-end from an anchor near the left edge: bottom-start instead.
        expect(
            layoutTooltip({ left: 20, top: 300, width: 30, height: 30 }, wide, viewport, "bottom-end"),
        ).toMatchObject({
            placement: "bottom-start",
            x: 20,
        });
        // Both the side and the alignment flip when the corner leaves no other choice.
        expect(layoutTooltip({ left: 960, top: 20, width: 30, height: 30 }, wide, viewport, "top-start")).toMatchObject(
            {
                placement: "bottom-end",
                x: 630,
                y: 60,
            },
        );
        // A centred tooltip keeps its centre and is slid instead.
        expect(layoutTooltip({ left: 960, top: 300, width: 30, height: 30 }, wide, viewport, "top")).toMatchObject({
            placement: "top",
            x: 640,
        });
    });

    test("slides along the edge to stay on screen, but stays attached to its anchor", () => {
        const wide = { width: 200, height: 30 };
        expect(layoutTooltip({ left: 0, top: 300, width: 20, height: 20 }, wide, viewport, "bottom").x).toBe(0);
        expect(layoutTooltip({ left: 970, top: 300, width: 20, height: 20 }, wide, viewport, "bottom").x).toBe(800);
        // An anchor hanging off the right edge: the screen holds the tooltip at 800 until that would leave the
        // anchor behind; with an arrow, the tooltip keeps overlapping it by the arrow's length.
        const hanging = { left: 995, top: 300, width: 20, height: 20 };
        expect(layoutTooltip(hanging, wide, viewport, "bottom").x).toBe(800);
        expect(layoutTooltip(hanging, wide, viewport, "bottom", 10).x).toBe(805);
        const pastRight = { left: 1010, top: 300, width: 20, height: 20 };
        expect(layoutTooltip(pastRight, wide, viewport, "bottom").x).toBe(810);
        // Past the left edge, the arrow is counted inside the border it is positioned from.
        const pastLeft = { left: -30, top: 300, width: 20, height: 20 };
        expect(layoutTooltip(pastLeft, wide, viewport, "bottom").x).toBe(-10);
        expect(layoutTooltip(pastLeft, { ...wide, border: 2 }, viewport, "bottom", 10).x).toBe(-22);
    });

    test("points the arrow at the anchor's centre, measured inside the border", () => {
        // Border box 80 wide with a 2px border: the arrow counts from the padding edge, 76 wide.
        const bordered = { ...tooltip, clientWidth: 76, clientHeight: 26 };
        expect(layoutTooltip(anchor, bordered, viewport, "bottom", 10).arrow).toBe(33);
        expect(layoutTooltip(anchor, tooltip, viewport, "bottom", 10).arrow).toBe(35);
        expect(layoutTooltip(anchor, bordered, viewport, "right", 10).arrow).toBe(8);
    });

    test("keeps the arrow clear of the rounded corners", () => {
        const atLeftEdge = { left: 0, top: 300, width: 6, height: 20 };
        expect(layoutTooltip(atLeftEdge, { width: 200, height: 30 }, viewport, "bottom", 10).arrow).toBe(6);
        const atRightEdge = { left: 994, top: 300, width: 6, height: 20 };
        expect(layoutTooltip(atRightEdge, { width: 200, height: 30 }, viewport, "bottom", 10).arrow).toBe(184);
    });
});
