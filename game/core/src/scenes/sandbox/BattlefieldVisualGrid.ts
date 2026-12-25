import { boardBottomInset } from "../../pixi/boardFit";
import {
    BATTLEFIELD_ARTWORK,
    BATTLEFIELD_GRID_ROWS,
    BATTLEFIELD_HORIZONTAL_BIAS,
    BATTLEFIELD_HORIZONTAL_OVERSCAN,
    projectBattlefieldPoint,
} from "../../pixi/battlefieldArtwork";
import { GridMath, GridSettings, HoCMath } from "@heroesofcrypto/common";

export {
    BATTLEFIELD_ARTWORK,
    BATTLEFIELD_GRID_ROWS,
    BATTLEFIELD_HORIZONTAL_BIAS,
    BATTLEFIELD_HORIZONTAL_OVERSCAN,
    projectBattlefieldPoint,
};

export type BattlefieldArtworkLayout = Readonly<{
    width: number;
    height: number;
    x: number;
    y: number;
}>;

/**
 * Fit the PAINTED field (not the bitmap rectangle) to the logical board. The bottom painted corners land
 * on the old square grid's bottom corners and the top painted seam lands on its top edge. Decorative walls
 * and braziers remain outside that quad and are allowed to crop at the viewport edge.
 */
export function battlefieldArtworkLayout(
    viewportWidth: number,
    viewportHeight: number,
    boardWidth: number,
    boardHeight: number,
): BattlefieldArtworkLayout {
    const field = BATTLEFIELD_ARTWORK.field;
    const fieldWidth = field.bottomRight.x - field.bottomLeft.x;
    const fieldHeight = field.bottomLeft.y - field.topLeft.y;
    const scaleX = (boardWidth * BATTLEFIELD_HORIZONTAL_OVERSCAN) / fieldWidth;
    const scaleY = boardHeight / fieldHeight;
    const bottomMidX = (field.bottomLeft.x + field.bottomRight.x) * 0.5;
    const artworkLeft = viewportWidth * 0.5 + boardWidth * BATTLEFIELD_HORIZONTAL_BIAS - bottomMidX * scaleX;
    const artworkTop = viewportHeight - boardBottomInset() - field.bottomLeft.y * scaleY;
    const width = BATTLEFIELD_ARTWORK.width * scaleX;
    const height = BATTLEFIELD_ARTWORK.height * scaleY;
    return {
        width,
        height,
        x: artworkLeft + width * 0.5,
        y: artworkTop + height * 0.5,
    };
}

type Quad = Readonly<{
    bottomLeft: HoCMath.XY;
    bottomRight: HoCMath.XY;
    topRight: HoCMath.XY;
    topLeft: HoCMath.XY;
}>;

/** The authored field quad expressed in the existing logical world coordinate system. */
export function battlefieldVisualQuad(gs: GridSettings): Quad {
    const field = BATTLEFIELD_ARTWORK.field;
    const fieldWidth = field.bottomRight.x - field.bottomLeft.x;
    const bottomMidX = (field.bottomLeft.x + field.bottomRight.x) * 0.5;
    const worldWidth = gs.getMaxX() - gs.getMinX();
    const centerX = (gs.getMinX() + gs.getMaxX()) * 0.5;
    const horizontalBias = worldWidth * BATTLEFIELD_HORIZONTAL_BIAS;
    const visualCenterX = centerX + horizontalBias;
    const sourceXToWorld = (sourceX: number): number =>
        visualCenterX + ((sourceX - bottomMidX) / fieldWidth) * worldWidth * BATTLEFIELD_HORIZONTAL_OVERSCAN;
    return {
        bottomLeft: { x: visualCenterX - worldWidth * BATTLEFIELD_HORIZONTAL_OVERSCAN * 0.5, y: gs.getMinY() },
        bottomRight: { x: visualCenterX + worldWidth * BATTLEFIELD_HORIZONTAL_OVERSCAN * 0.5, y: gs.getMinY() },
        topRight: { x: sourceXToWorld(field.topRight.x), y: gs.getMaxY() },
        topLeft: { x: sourceXToWorld(field.topLeft.x), y: gs.getMaxY() },
    };
}

function worldPointToArtwork(point: HoCMath.XY, gs: GridSettings): HoCMath.XY {
    const field = BATTLEFIELD_ARTWORK.field;
    const fieldWidth = field.bottomRight.x - field.bottomLeft.x;
    const fieldHeight = field.bottomLeft.y - field.topLeft.y;
    const bottomMidX = (field.bottomLeft.x + field.bottomRight.x) * 0.5;
    const worldWidth = gs.getMaxX() - gs.getMinX();
    const worldHeight = gs.getMaxY() - gs.getMinY();
    const centerX = (gs.getMinX() + gs.getMaxX()) * 0.5 + worldWidth * BATTLEFIELD_HORIZONTAL_BIAS;
    return {
        x: bottomMidX + ((point.x - centerX) / (worldWidth * BATTLEFIELD_HORIZONTAL_OVERSCAN)) * fieldWidth,
        y: field.topLeft.y + ((gs.getMaxY() - point.y) / worldHeight) * fieldHeight,
    };
}

export type ProjectedBattlefieldMetrics = Readonly<{
    center: HoCMath.XY;
    width: number;
    height: number;
    cellSize: number;
}>;

export type MutableProjectedBattlefieldMetrics = {
    center: HoCMath.XY;
    width: number;
    height: number;
    cellSize: number;
};

// Temporary side samples never escape this synchronous helper. Reusing them avoids eight tiny objects
// for every dust, smoke, terrain and collapse measurement while preserving a fresh result by default.
const metricsInputScratch: HoCMath.XY = { x: 0, y: 0 };
const metricsLeftScratch: HoCMath.XY = { x: 0, y: 0 };
const metricsRightScratch: HoCMath.XY = { x: 0, y: 0 };
const metricsBottomScratch: HoCMath.XY = { x: 0, y: 0 };
const metricsTopScratch: HoCMath.XY = { x: 0, y: 0 };

/** Local painted cell dimensions around a logical point, for particles that cannot be polygon-shaped. */
export function projectedBattlefieldMetricsAtPoint(
    point: HoCMath.XY,
    gs: GridSettings,
    out?: MutableProjectedBattlefieldMetrics,
): ProjectedBattlefieldMetrics {
    const half = gs.getHalfStep();
    const metrics: MutableProjectedBattlefieldMetrics = out ?? {
        center: { x: 0, y: 0 },
        width: 0,
        height: 0,
        cellSize: 0,
    };
    projectBattlefieldPoint(point, gs, metrics.center);

    metricsInputScratch.x = point.x - half;
    metricsInputScratch.y = point.y;
    const left = projectBattlefieldPoint(metricsInputScratch, gs, metricsLeftScratch);
    metricsInputScratch.x = point.x + half;
    const right = projectBattlefieldPoint(metricsInputScratch, gs, metricsRightScratch);
    metricsInputScratch.x = point.x;
    metricsInputScratch.y = point.y - half;
    const bottom = projectBattlefieldPoint(metricsInputScratch, gs, metricsBottomScratch);
    metricsInputScratch.y = point.y + half;
    const top = projectBattlefieldPoint(metricsInputScratch, gs, metricsTopScratch);
    const width = Math.hypot(right.x - left.x, right.y - left.y);
    const height = Math.hypot(top.x - bottom.x, top.y - bottom.y);
    metrics.width = width;
    metrics.height = height;
    metrics.cellSize = (width + height) * 0.5;
    return metrics;
}

/**
 * Exact logical centre of one side of a cell, without the legacy attacker-relative one-pixel nudge used
 * by combat ray traversal. Visual markers must land on the painted seam itself, while the authoritative
 * attack calculation can keep using GridMath.getRangeAttackSideCenter/getClosestSideCenterDetailed.
 */
export function rangeAttackCellSideCenter(
    cell: HoCMath.XY,
    side: GridMath.RangeAttackCellSide,
    gs: GridSettings,
): HoCMath.XY {
    const center = GridMath.getPositionForCell(cell, gs.getMinX(), gs.getStep(), gs.getHalfStep());
    switch (side) {
        case GridMath.RangeAttackCellSide.LEFT:
            return { x: center.x - gs.getHalfStep(), y: center.y };
        case GridMath.RangeAttackCellSide.RIGHT:
            return { x: center.x + gs.getHalfStep(), y: center.y };
        case GridMath.RangeAttackCellSide.DOWN:
            return { x: center.x, y: center.y - gs.getHalfStep() };
        case GridMath.RangeAttackCellSide.UP:
        default:
            return { x: center.x, y: center.y + gs.getHalfStep() };
    }
}

/** Exact centre of a ranged target edge after it is bent onto the hand-traced battlefield grid. */
export function projectedRangeAttackCellSideCenter(
    cell: HoCMath.XY,
    side: GridMath.RangeAttackCellSide,
    gs: GridSettings,
): HoCMath.XY {
    return projectBattlefieldPoint(rangeAttackCellSideCenter(cell, side, gs), gs);
}

/**
 * Point where a ray leaves the shooter's rectangular footprint.
 *
 * Unit positions are footprint centres. Starting a trajectory there is correct only for a point-sized
 * body: on a 2x2 Tsar Cannon it puts the fletching between the four occupied cells. Intersect the aiming
 * ray with the body's front edge instead, so a horizontal cannon shot begins exactly one cell to the left
 * or right of its centre and diagonal shots use the corresponding front edge/corner.
 */
export function rangeAttackFootprintEdgePoint(
    center: HoCMath.XY,
    target: HoCMath.XY,
    footprintWidth: number,
    footprintHeight: number,
    gs: GridSettings,
): HoCMath.XY {
    const dx = target.x - center.x;
    const dy = target.y - center.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    if (absDx < 0.001 && absDy < 0.001) return { ...center };

    const halfWidth = (Math.max(1, footprintWidth) * gs.getStep()) / 2;
    const halfHeight = (Math.max(1, footprintHeight) * gs.getStep()) / 2;
    const xScale = absDx > 0.001 ? halfWidth / absDx : Number.POSITIVE_INFINITY;
    const yScale = absDy > 0.001 ? halfHeight / absDy : Number.POSITIVE_INFINITY;
    // Do not overshoot an unusually close target inside the footprint.
    const scale = Math.min(1, xScale, yScale);
    return { x: center.x + dx * scale, y: center.y + dy * scale };
}

/** Resolve a pointer on the painted floor back to the unchanged square-mechanics board. */
export function unprojectBattlefieldPoint(point: HoCMath.XY, gs: GridSettings): HoCMath.XY | undefined {
    const artworkPoint = worldPointToArtwork(point, gs);
    const rowCount = BATTLEFIELD_GRID_ROWS.length - 1;
    const columnCount = BATTLEFIELD_GRID_ROWS[0].x.length - 1;
    if (artworkPoint.y < BATTLEFIELD_GRID_ROWS[0].y || artworkPoint.y > BATTLEFIELD_GRID_ROWS[rowCount].y) {
        return undefined;
    }

    let row = Math.min(
        rowCount - 1,
        BATTLEFIELD_GRID_ROWS.findIndex((candidate, index) => {
            const next = BATTLEFIELD_GRID_ROWS[index + 1];
            return !!next && artworkPoint.y >= candidate.y && artworkPoint.y <= next.y;
        }),
    );
    if (row < 0) row = rowCount - 1;
    const right = BATTLEFIELD_GRID_ROWS[row];
    const left = BATTLEFIELD_GRID_ROWS[row + 1];
    const rowFraction = (artworkPoint.y - right.y) / Math.max(1e-9, left.y - right.y);
    const xBoundaries = right.x.map((rightX, index) => rightX + (left.x[index] - rightX) * rowFraction);
    if (artworkPoint.x < xBoundaries[0] || artworkPoint.x > xBoundaries[columnCount]) return undefined;

    let column = xBoundaries.findIndex(
        (boundary, index) =>
            index < columnCount && artworkPoint.x >= boundary && artworkPoint.x <= xBoundaries[index + 1],
    );
    if (column < 0) column = columnCount - 1;
    const columnFraction =
        (artworkPoint.x - xBoundaries[column]) / Math.max(1e-9, xBoundaries[column + 1] - xBoundaries[column]);
    const width = gs.getMaxX() - gs.getMinX();
    const height = gs.getMaxY() - gs.getMinY();
    return {
        x: gs.getMinX() + ((column + columnFraction) / columnCount) * width,
        y: gs.getMaxY() - ((row + rowFraction) / rowCount) * height,
    };
}

const MAX_CACHED_PROJECTED_RECTS = 512;
const projectedRectCaches = new WeakMap<GridSettings, Map<string, number[]>>();

export function projectedRectPoints(
    left: number,
    bottom: number,
    right: number,
    top: number,
    gs: GridSettings,
): number[] {
    let cache = projectedRectCaches.get(gs);
    if (!cache) {
        cache = new Map();
        projectedRectCaches.set(gs, cache);
    }
    const cacheKey = `${left},${bottom},${right},${top}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached.slice();

    const result = projectedPolyline(
        [
            { x: left, y: bottom },
            { x: right, y: bottom },
            { x: right, y: top },
            { x: left, y: top },
            { x: left, y: bottom },
        ],
        gs,
    );
    if (cache.size >= MAX_CACHED_PROJECTED_RECTS) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(cacheKey, result.slice());
    return result;
}

const MAX_CACHED_PROJECTED_CELLS = 1024;
const projectedCellCaches = new WeakMap<GridSettings, Map<string, number[]>>();

export function projectedCellPoints(cell: HoCMath.XY, gs: GridSettings, insetCells = 0): number[] {
    let cache = projectedCellCaches.get(gs);
    if (!cache) {
        cache = new Map();
        projectedCellCaches.set(gs, cache);
    }
    const cacheKey = `${cell.x},${cell.y},${insetCells}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached.slice();

    const step = gs.getStep();
    const inset = Math.max(0, Math.min(0.49, insetCells)) * step;
    const left = gs.getMinX() + cell.x * step + inset;
    const bottom = gs.getMinY() + cell.y * step + inset;
    const result = projectedRectPoints(left, bottom, left + step - inset * 2, bottom + step - inset * 2, gs);
    if (cache.size >= MAX_CACHED_PROJECTED_CELLS) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(cacheKey, result.slice());
    return result;
}

type ProjectedPolylineCache = {
    readonly xBoundaries: readonly number[];
    readonly yBoundaries: readonly number[];
    readonly paths: Map<string, number[]>;
};

const MAX_CACHED_PROJECTED_POLYLINES = 512;
const projectedPolylineCaches = new WeakMap<GridSettings, ProjectedPolylineCache>();

const projectedPolylineCacheFor = (gs: GridSettings): ProjectedPolylineCache => {
    let cache = projectedPolylineCaches.get(gs);
    if (cache) return cache;
    const step = gs.getStep();
    cache = {
        xBoundaries: BATTLEFIELD_GRID_ROWS[0].x.map((_, index) => gs.getMinX() + index * step),
        yBoundaries: BATTLEFIELD_GRID_ROWS.map((_, index) => gs.getMaxY() - index * step),
        paths: new Map(),
    };
    projectedPolylineCaches.set(gs, cache);
    return cache;
};

const projectedPolylineCacheKey = (points: readonly HoCMath.XY[]): string => {
    let key = "";
    for (const point of points) key += `${point.x},${point.y};`;
    return key;
};

export function projectedPolyline(points: readonly HoCMath.XY[], gs: GridSettings): number[] {
    if (points.length === 0) return [];
    if (points.length === 1) {
        const projected = projectBattlefieldPoint(points[0], gs);
        return [projected.x, projected.y];
    }

    // Placement washes, borders and cell rectangles ask for the same long paths on every frame. Cache
    // those value-identical shapes per immutable GridSettings instance so their seam subdivision and
    // projection do not keep allocating arrays or feeding identical geometry back through Pixi. Two-point
    // combat/hover guides can move continuously, so leave those uncached rather than filling the bound.
    const cache = projectedPolylineCacheFor(gs);
    const cacheKey = points.length >= 4 ? projectedPolylineCacheKey(points) : undefined;
    if (cacheKey !== undefined) {
        const cached = cache.paths.get(cacheKey);
        // Existing geometry helpers adjust their returned arrays in place. Keep the cached canonical path
        // private and hand callers a cheap copy so one border's trim cannot bleed into another shape.
        if (cached) return cached.slice();
    }

    const result: number[] = [];
    for (let segment = 0; segment < points.length - 1; segment++) {
        const from = points[segment];
        const to = points[segment + 1];
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const samples = [0, 1];
        if (Math.abs(dx) > 1e-9) {
            for (const boundary of cache.xBoundaries) {
                const t = (boundary - from.x) / dx;
                if (t > 1e-9 && t < 1 - 1e-9) samples.push(t);
            }
        }
        if (Math.abs(dy) > 1e-9) {
            for (const boundary of cache.yBoundaries) {
                const t = (boundary - from.y) / dy;
                if (t > 1e-9 && t < 1 - 1e-9) samples.push(t);
            }
        }
        samples.sort((a, b) => a - b);
        for (let sampleIndex = segment === 0 ? 0 : 1; sampleIndex < samples.length; sampleIndex++) {
            if (sampleIndex > 0 && Math.abs(samples[sampleIndex] - samples[sampleIndex - 1]) < 1e-9) continue;
            const t = samples[sampleIndex];
            const projected = projectBattlefieldPoint({ x: from.x + dx * t, y: from.y + dy * t }, gs);
            result.push(projected.x, projected.y);
        }
    }
    if (cacheKey !== undefined) {
        if (cache.paths.size >= MAX_CACHED_PROJECTED_POLYLINES) {
            const oldest = cache.paths.keys().next().value;
            if (oldest !== undefined) cache.paths.delete(oldest);
        }
        cache.paths.set(cacheKey, result.slice());
    }
    return result;
}
