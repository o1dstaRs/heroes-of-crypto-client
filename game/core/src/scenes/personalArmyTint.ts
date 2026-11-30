/*
 * -----------------------------------------------------------------------------
 * This file is part of the game core of the Heroes of Crypto.
 *
 * Heroes of Crypto and Heroes of Crypto AI are registered trademarks.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 * -----------------------------------------------------------------------------
 */

import { FillGradient } from "pixi.js";

import { TeamType, TeamVals } from "@heroesofcrypto/common";

import {
    ARMY_COLOR_PRESETS,
    IArmyColorPreset,
    readPlayerArmyColorId,
    resolvePlayerArmyColor,
} from "../settings/playerArmyColor";
import {
    TEAM_COLOR_GREEN,
    TEAM_COLOR_RED,
    TEAM_FLAG_PALETTE_GREEN,
    TEAM_FLAG_PALETTE_RED,
    teamColor,
} from "./teamColors";

/**
 * Scene-side access to the player's PERSONAL army colours.
 *
 * Deliberately NOT in teamColors.ts. That module answers "what colour is this team", is team-fixed, and a
 * test asserts it exposes no way to tell it who is looking — the viewer-relative palette was introduced and
 * reverted twice, and keeping the two questions in separate modules is what stops them merging again. This
 * module answers a different question: "has the person at this keyboard chosen how the two armies are
 * PAINTED". Team identity is untouched, so the fight log, the results card and match history keep naming
 * the sides green and red exactly as they did before.
 *
 * The choice moves both armies at once — own units in the chosen colour, the enemy in red — so it is armed
 * and read as one thing. Armed only by a LIVE ranked fight the client is playing; replays and the sandbox
 * clear it, so a recorded match is always watched in its true team colours.
 */
interface IPersonalArmyTintState {
    viewerTeam: TeamType | undefined;
    presetId: string;
    live: boolean;
    leftPreset: IArmyColorPreset | undefined;
    rightPreset: IArmyColorPreset | undefined;
}

let state: IPersonalArmyTintState | undefined;

const resolveTintState = (
    viewerTeam: TeamType | undefined,
    presetId: string,
    live: boolean,
): IPersonalArmyTintState => ({
    viewerTeam,
    presetId,
    live,
    // These results change only when the seat, mode, or setting changes. Cache both teams here instead of
    // rebuilding a context object and searching the preset list several times per unit on every frame.
    leftPreset: resolvePlayerArmyColor({ team: TeamVals.LEFT, viewerTeam, presetId, live }),
    rightPreset: resolvePlayerArmyColor({ team: TeamVals.RIGHT, viewerTeam, presetId, live }),
});

/**
 * Whether a FillGradient can actually be built here.
 *
 * Pixi rasterises a gradient through a real 2D canvas, so BUILDING one under a headless test throws
 * `document is not defined` from inside Pixi. The check has to be the canvas, not `typeof FillGradient`:
 * the class is importable in any environment, so that test passes headless and the crash lands anyway.
 *
 * The default and personalized flags both use the same guard.
 */
export const CAN_RENDER_FLAG_GRADIENT =
    typeof document !== "undefined" && document.createElement("canvas").getContext("2d") !== null;

/**
 * Which seat the personal tint follows for this game, or undefined to keep the canonical team colours.
 *
 * A co-op sandbox is a shared practice board rather than a match: one player usually clashes both armies
 * without inviting anybody, and painting "the opponent" red then recolours a side that belongs to the same
 * person. Sandboxes therefore read green against red, exactly as replays and observers do (owner 2026-09-18).
 */
export const personalArmyTintSeat = (viewerTeam: TeamType | undefined, sandboxCoop: boolean): TeamType | undefined =>
    sandboxCoop ? undefined : viewerTeam;

export const setPersonalArmyTint = (viewerTeam: TeamType | undefined, live: boolean): void => {
    state = resolveTintState(viewerTeam, readPlayerArmyColorId(), live);
};

export const clearPersonalArmyTint = (): void => {
    state = undefined;
};

/**
 * The paint as a CSS colour, for the React chrome (sidebars, top bar), or undefined when this team keeps its
 * team colour. The board draws through Pixi numbers and the panels through CSS strings, so both spellings
 * read the SAME resolved preset — a player's colour cannot end up applied to their units but not their pips,
 * and neither can the enemy's red.
 */
export const personalArmyCssColor = (team: TeamType): string | undefined => {
    const preset = personalArmyPresetFor(team);
    return preset === undefined ? undefined : `#${preset.color.toString(16).padStart(6, "0")}`;
};

/**
 * Changes whenever either army's painted colour does. React panels memoized against their parent's
 * re-renders take it as a prop so a repaint (for example entering a replay) still reaches them.
 */
export const personalArmyPaintKey = (): string =>
    `${personalArmyCssColor(TeamVals.LEFT) ?? ""}|${personalArmyCssColor(TeamVals.RIGHT) ?? ""}`;

/** The preset to draw `team` with — the viewer's own choice, or the opponent's red — or undefined for the
 * canonical team colour. */
export const personalArmyPresetFor = (team: TeamType): IArmyColorPreset | undefined => {
    if (!state) return undefined;
    if (team === TeamVals.LEFT) return state.leftPreset;
    if (team === TeamVals.RIGHT) return state.rightPreset;
    return undefined;
};

const flagStopsByColor = new Map<number, readonly [number, number, number]>(
    ARMY_COLOR_PRESETS.map(({ color, gradient }) => [color, gradient]),
);
// The painted opponent flies the regular red banner. Its preset's center stop is for deployment.
for (const [color, { edge, center }] of [
    [TEAM_COLOR_GREEN, TEAM_FLAG_PALETTE_GREEN],
    [TEAM_COLOR_RED, TEAM_FLAG_PALETTE_RED],
] as const) {
    flagStopsByColor.set(color, [edge, center, edge]);
}

/** Board flag cloth shared by the count flags, turn queue and inspection overlays. */
export const teamFlagClothStops = (team: TeamType | undefined): readonly [number, number, number] | undefined =>
    team === TeamVals.LEFT || team === TeamVals.RIGHT
        ? flagStopsByColor.get(personalArmyPresetFor(team)?.color ?? teamColor(team))
        : undefined;

const gradientCache = new Map<number, FillGradient>();

/** Keep a single Pixi gradient per flag color for the board's per-frame drawing. */
export const battlefieldFlagGradient = (color: number): FillGradient | undefined => {
    if (!CAN_RENDER_FLAG_GRADIENT) {
        return undefined;
    }
    const cached = gradientCache.get(color);
    if (cached) {
        return cached;
    }
    const stops = flagStopsByColor.get(color);
    if (!stops) return undefined;
    const gradient = new FillGradient({
        end: { x: 1, y: 0 },
        textureSpace: "local",
        colorStops: [
            { offset: 0, color: stops[0] },
            { offset: 0.5, color: stops[1] },
            { offset: 1, color: stops[2] },
        ],
    });
    gradientCache.set(color, gradient);

    return gradient;
};
