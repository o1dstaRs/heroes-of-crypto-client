import { describe, expect, test } from "bun:test";
import { TeamVals } from "@heroesofcrypto/common";

import { getTeamFlagBackground, getTeamFlagCloth } from "./TeamAmountFlag";
import { TEAM_FLAG_PALETTE_GREEN, TEAM_FLAG_PALETTE_RED } from "../scenes/teamColors";

describe("team amount flag palette", () => {
    test.each([
        [TeamVals.LEFT, TEAM_FLAG_PALETTE_GREEN],
        [TeamVals.RIGHT, TEAM_FLAG_PALETTE_RED],
    ] as const)("uses the battlefield cloth palette for team %i", (team, palette) => {
        const edge = `#${palette.edge.toString(16).padStart(6, "0")}`;
        const center = `#${palette.center.toString(16).padStart(6, "0")}`;
        expect(getTeamFlagBackground(team)).toBe(edge);
        expect(getTeamFlagCloth(team)).toBe(`linear-gradient(90deg, ${edge}, ${center}, ${edge})`);
    });
});
