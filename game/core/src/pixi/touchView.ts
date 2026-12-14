import type { TouchBoardView } from "./TouchBoardInput";

/**
 * A touch pinch/pan of the whole picture is `translate(x, y) scale(zoom)` about the centre of a width x height
 * canvas. Applied as the stage transform, the renderer draws the zoomed board at full resolution. Scaling the
 * canvas in CSS instead stretched an already-drawn bitmap, and phones showed blocky sprites and count chips.
 */
export const touchViewStageTransform = (
    view: TouchBoardView,
    width: number,
    height: number,
): { scale: number; x: number; y: number } => ({
    scale: view.zoom,
    x: (width / 2) * (1 - view.zoom) + view.x,
    y: (height / 2) * (1 - view.zoom) + view.y,
});
