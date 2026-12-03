import { DRAFT_BAN_SIDE_OFFSET, draftBanRailWidth } from "./draftBanLayout";

const MIN_SIDE_WIDTH = 140;
const SIDE_GAP = 16;
const EDGE_GUTTER = 8;

export interface DraftPlanDock {
    width: number;
    ownOffset: number;
    enemyOffset: number;
}

/** Fit two readable side boards around the scaled choice frame. Compact drafts scroll to the boards. */
export function draftPlanScale(
    viewport: { width: number; touch: boolean },
    scale: number,
    boardWidth: number,
): number | undefined {
    if (viewport.touch) return undefined;
    const fitted = Math.min(scale, (viewport.width - 2 * (MIN_SIDE_WIDTH + SIDE_GAP + EDGE_GUTTER)) / boardWidth);
    return fitted >= 0.65 && fitted >= scale * 0.75 ? fitted : undefined;
}

/** Keep a detached ban rail beside the picks wherever the enemy board can fit farther out. */
export function draftPlanDock(
    viewport: { width: number; height: number },
    scale: number,
    boardWidth: number,
    boardPadding: number,
    banSide?: "left" | "right",
) {
    const gutter = (viewport.width - boardWidth * scale) / 2;
    const available = gutter - SIDE_GAP - EDGE_GUTTER;
    const columns = ([4, 3, 2] as const).find(
        (count) => banSide && available - (DRAFT_BAN_SIDE_OFFSET + draftBanRailWidth(count)) * scale >= MIN_SIDE_WIDTH,
    );
    const banWidth = columns ? DRAFT_BAN_SIDE_OFFSET + draftBanRailWidth(columns) : 0;
    const width = Math.min(available - banWidth * scale, Math.max(MIN_SIDE_WIDTH, (viewport.height - 150) / 3), 224);
    const offset = boardPadding + SIDE_GAP / scale;
    return {
        columns,
        sides: {
            width: width / scale,
            ownOffset: offset + (banSide === "left" ? banWidth : 0),
            enemyOffset: offset + (banSide === "right" ? banWidth : 0),
        } satisfies DraftPlanDock,
    };
}
