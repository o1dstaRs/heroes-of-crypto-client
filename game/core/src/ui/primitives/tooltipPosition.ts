export type TooltipSide = "top" | "bottom" | "left" | "right";
export type TooltipPlacement = TooltipSide | `${TooltipSide}-start` | `${TooltipSide}-end`;

export interface TooltipRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface TooltipLayout {
    /** Top-left corner of the tooltip, in viewport pixels. */
    x: number;
    y: number;
    /** The side of the anchor the tooltip ended up on, after flipping. */
    side: TooltipSide;
    /** The placement it ended up with: flipping may change the side and swap a start/end alignment. */
    placement: TooltipPlacement;
    /** Where the arrow sits along the tooltip's edge facing the anchor: from that edge's start, inside the border,
     *  since that is where an absolutely placed arrow's `left`/`top` counts from. */
    arrow: number;
}

/** Gap between the anchor and the tooltip, as Joy's tooltip had it. */
export const TOOLTIP_OFFSET = 10;
/** The arrow keeps clear of the rounded corners (Joy's arrow modifier padding). */
const ARROW_PADDING = 6;

const OPPOSITE: Record<TooltipSide, TooltipSide> = { top: "bottom", bottom: "top", left: "right", right: "left" };

const room = (side: TooltipSide, anchor: TooltipRect, viewport: { width: number; height: number }): number => {
    switch (side) {
        case "top":
            return anchor.top;
        case "bottom":
            return viewport.height - (anchor.top + anchor.height);
        case "left":
            return anchor.left;
        case "right":
            return viewport.width - (anchor.left + anchor.width);
    }
};

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

type Align = "start" | "end" | undefined;
const OTHER_END: Record<"start" | "end", "start" | "end"> = { start: "end", end: "start" };

/**
 * Places a tooltip next to its anchor exactly as Joy's Popper did: `offset` pixels off the requested side, aligned
 * to its start, centre or end; flipped to the opposite side, or from start to end, when that fits better (Popper's
 * `flip` with `flipVariations`); slid along the edge to stay on screen, unless that would leave its anchor behind
 * (an anchor at or past the screen's edge keeps its tooltip, which then hangs off the screen with it).
 */
export function layoutTooltip(
    anchor: TooltipRect,
    /** The tooltip's border-box size and, for the arrow, its inner (padding-box) size as `clientWidth` and
     *  `clientHeight` report it (whole pixels, which is what the arrow centres in) and its uniform border width. */
    tooltip: { width: number; height: number; clientWidth?: number; clientHeight?: number; border?: number },
    viewport: { width: number; height: number },
    placement: TooltipPlacement = "bottom",
    arrowSize = 0,
    offset = TOOLTIP_OFFSET,
): TooltipLayout {
    const [preferred, requestedAlign] = placement.split("-") as [TooltipSide, Align];
    const vertical = preferred === "top" || preferred === "bottom";
    const need = (vertical ? tooltip.height : tooltip.width) + offset;

    // Along the edge facing the anchor.
    const anchorStart = vertical ? anchor.left : anchor.top;
    const anchorSize = vertical ? anchor.width : anchor.height;
    const size = vertical ? tooltip.width : tooltip.height;
    const limit = vertical ? viewport.width : viewport.height;
    const aligned = (align: Align): number =>
        align === "start"
            ? anchorStart
            : align === "end"
              ? anchorStart + anchorSize - size
              : anchorStart + (anchorSize - size) / 2;

    // Popper's flip: the candidates in order, each judged on whether it fits on its own side, then at the end it
    // extends towards, then at the other end. The first candidate passing all three checks wins; failing that, the
    // first passing two, then one; failing everything, the requested placement stays.
    const opposite = OPPOSITE[preferred];
    const candidates: [TooltipSide, Align][] = requestedAlign
        ? [
              [preferred, requestedAlign],
              [preferred, OTHER_END[requestedAlign]],
              [opposite, requestedAlign],
              [opposite, OTHER_END[requestedAlign]],
          ]
        : [
              [preferred, undefined],
              [opposite, undefined],
          ];
    const checks = candidates.map(([candidateSide, align]) => {
        const at = aligned(align);
        const startFits = at >= 0;
        const endFits = at + size <= limit;
        const mainFits = room(candidateSide, anchor, viewport) >= need;
        return align === "start" ? [mainFits, endFits, startFits] : [mainFits, startFits, endFits];
    });
    let chosen = 0;
    for (let count = 3; count > 0; count--) {
        const fitting = checks.findIndex((passed) => passed.slice(0, count).every(Boolean));
        if (fitting >= 0) {
            chosen = fitting;
            break;
        }
    }
    const [side, align] = candidates[chosen];
    let cross = aligned(align);

    // Popper's tether: the screen's edges hold the tooltip, but only as far as it keeps overlapping its anchor by
    // the arrow's length (the arrow counted inside the border it is positioned from).
    const arrowLength = Math.min(arrowSize, anchorSize);
    const border = arrowSize > 0 ? (tooltip.border ?? 0) : 0;
    cross = clamp(
        cross,
        Math.min(0, anchorStart + anchorSize - arrowLength - border),
        Math.max(limit - size, anchorStart - size + arrowLength),
    );

    const main =
        side === "top"
            ? anchor.top - offset - tooltip.height
            : side === "bottom"
              ? anchor.top + anchor.height + offset
              : side === "left"
                ? anchor.left - offset - tooltip.width
                : anchor.left + anchor.width + offset;

    const inner = (vertical ? tooltip.clientWidth : tooltip.clientHeight) ?? size;
    const arrow = clamp(
        inner / 2 - arrowSize / 2 + (anchorStart + anchorSize / 2) - (cross + size / 2),
        ARROW_PADDING,
        inner - arrowSize - ARROW_PADDING,
    );
    const final: TooltipPlacement = align ? `${side}-${align}` : side;
    return vertical
        ? { x: cross, y: main, side, placement: final, arrow }
        : { x: main, y: cross, side, placement: final, arrow };
}
