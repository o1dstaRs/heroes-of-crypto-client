import { describe, expect, test } from "bun:test";
import { TeamVals } from "@heroesofcrypto/common";

import { getTeamFlagBackground } from "./TeamAmountFlag";
import { TEAM_FLAG_PALETTE_GREEN, TEAM_FLAG_PALETTE_RED } from "../scenes/teamColors";

describe("team amount flag palette", () => {
    test("uses the brighter portrait shades from the battlefield team palette", () => {
        expect(getTeamFlagBackground(TeamVals.LEFT)).toBe(`#${TEAM_FLAG_PALETTE_GREEN.badge.toString(16)}`);
        expect(getTeamFlagBackground(TeamVals.RIGHT)).toBe(`#${TEAM_FLAG_PALETTE_RED.badge.toString(16)}`);
    });
});
