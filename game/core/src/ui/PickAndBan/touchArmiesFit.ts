import { useLayoutEffect, useRef, type RefObject } from "react";

/** The zoom the touch armies row applies to its bars and map; the bans chip keeps its own size. */
export const TOUCH_ARMIES_FIT = "--hoc-touch-draft-picks-fit";
const TOUCH_ARMIES_ZOOM = "--hoc-touch-draft-picks-zoom";
const UNSCALED = "hoc-touch-draft-bans-toggle";

/**
 * The largest zoom, up to the row's own, at which the scaled items fit whole. Lengths are measured at the zoom
 * applied now; a scaled item's length is proportional to its zoom.
 */
export function armiesRowZoom(row: {
    base: number;
    current: number;
    length: number;
    fixed: number;
    scaled: number;
}): number {
    const room = row.length - row.fixed;
    if (!(row.base > 0) || !(row.current > 0) || !(row.scaled > 0) || room <= 0) return row.base;
    // Rounded down so sub-pixel layout never tips the row into clipping.
    return Math.min(row.base, Math.floor(((row.current * room) / row.scaled) * 1000) / 1000);
}

function fitArmiesRow(zone: HTMLElement): void {
    const style = getComputedStyle(zone);
    const base = Number.parseFloat(style.getPropertyValue(TOUCH_ARMIES_ZOOM));
    const zoneBox = zone.getBoundingClientRect();
    // A phone held upright shows the game turned a quarter, so the row runs along the screen's height.
    const vertical = zoneBox.height > zoneBox.width;
    const length = vertical ? zoneBox.height : zoneBox.width;
    if (!(base > 0) || !length || !zone.offsetWidth) return;
    const screenPx = length / zone.offsetWidth;
    const items = [...zone.children] as HTMLElement[];
    const gap = Number.parseFloat(style.columnGap) || 0;
    const padding = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
    let fixed = (gap * Math.max(0, items.length - 1) + padding) * screenPx;
    let scaled = 0;
    for (const item of items) {
        const box = item.getBoundingClientRect();
        const size = vertical ? box.height : box.width;
        if (item.classList.contains(UNSCALED)) fixed += size;
        else scaled += size;
    }
    const current = Number.parseFloat(style.getPropertyValue(TOUCH_ARMIES_FIT)) || base;
    const zoom = armiesRowZoom({ base, current, length, fixed, scaled });
    if (zoom !== current) zone.style.setProperty(TOUCH_ARMIES_FIT, String(zoom));
}

/**
 * Keeps a touch draft's armies row whole: both armies' bars, sized to their content, share the largest zoom that
 * fits them beside the map and the bans chip (owner, 2026-12-15: "Artifacts seem cut").
 */
export function useTouchArmiesFit<T extends HTMLElement>(touch: boolean): RefObject<T | null> {
    const ref = useRef<T>(null);
    // Every pick, reveal and artifact changes the bars, so the row refits after each render.
    useLayoutEffect(() => {
        if (touch && ref.current) fitArmiesRow(ref.current);
    });
    useLayoutEffect(() => {
        const zone = ref.current;
        if (!touch || !zone) return;
        const observer = new ResizeObserver(() => fitArmiesRow(zone));
        observer.observe(zone);
        return () => {
            observer.disconnect();
            zone.style.removeProperty(TOUCH_ARMIES_FIT);
        };
    }, [touch]);
    return ref;
}
