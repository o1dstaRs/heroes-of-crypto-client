import { afterEach, describe, expect, test } from "bun:test";

import { TeamVals } from "@heroesofcrypto/common";

import { getTeamFlagBackground, getTeamFlagCloth } from "./TeamAmountFlag";
import { clearPersonalArmyTint, setPersonalArmyTint } from "../scenes/personalArmyTint";
import { ARMY_COLOR_PRESETS, TEAM_DEFAULT_ARMY_COLOR_ID, writePlayerArmyColorId } from "../settings/playerArmyColor";

/**
 * The React chrome names a team's colour in exactly one place, and the stack-power pips and count flags in
 * the left and top bars all read it. So this helper is where a personal army colour has to be honoured, for
 * BOTH armies — otherwise a player's units would be repainted on the board while their pips stayed green,
 * or an enemy drawn red on the board kept a green flag in the queue. That split is what this pins shut.
 */
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
        store.set(key, value);
    },
};

const AMETHYST = ARMY_COLOR_PRESETS[0];
const GREEN = "#176238";
const RED = "#7b1928";
const AMETHYST_CLOTH = `#${AMETHYST.gradient[0].toString(16)}`;

afterEach(() => {
    clearPersonalArmyTint();
    writePlayerArmyColorId(TEAM_DEFAULT_ARMY_COLOR_ID);
});

describe("the chrome's team colour follows the player's own choice", () => {
    test("without a choice both sides keep their team colours", () => {
        setPersonalArmyTint(TeamVals.LEFT, true);

        expect(getTeamFlagBackground(TeamVals.LEFT)).toBe(GREEN);
        expect(getTeamFlagBackground(TeamVals.RIGHT)).toBe(RED);
    });

    test("the player's own side takes the chosen colour, the opponent turns red", () => {
        writePlayerArmyColorId(AMETHYST.id);
        setPersonalArmyTint(TeamVals.LEFT, true);

        expect(getTeamFlagBackground(TeamVals.LEFT)).toBe(AMETHYST_CLOTH);
        expect(getTeamFlagBackground(TeamVals.RIGHT)).toBe(RED);
    });

    test("it follows the viewer's side, not a fixed one — the GREEN side can be the enemy", () => {
        writePlayerArmyColorId(AMETHYST.id);
        setPersonalArmyTint(TeamVals.RIGHT, true);

        expect(getTeamFlagBackground(TeamVals.RIGHT)).toBe(AMETHYST_CLOTH);
        expect(getTeamFlagCloth(TeamVals.RIGHT)).toBe("linear-gradient(90deg, #5b2a86, #36194f, #5b2a86)");
        // The queue has to stay readable: whoever is opposite this player reads red, LEFT included.
        expect(getTeamFlagBackground(TeamVals.LEFT)).toBe(RED);
        expect(getTeamFlagCloth(TeamVals.LEFT)).toBe("linear-gradient(90deg, #7b1928, #510c16, #7b1928)");
    });

    test("a RIGHT seat can fly green, and then faces a red LEFT army", () => {
        const green = ARMY_COLOR_PRESETS.find((preset) => preset.id === "green")!;
        writePlayerArmyColorId(green.id);
        setPersonalArmyTint(TeamVals.RIGHT, true);

        expect(getTeamFlagBackground(TeamVals.RIGHT)).toBe(GREEN);
        expect(getTeamFlagBackground(TeamVals.LEFT)).toBe(RED);
    });

    test("a replay shows the true team colours on both sides", () => {
        writePlayerArmyColorId(AMETHYST.id);
        setPersonalArmyTint(TeamVals.LEFT, false);

        expect(getTeamFlagBackground(TeamVals.LEFT)).toBe(GREEN);
        expect(getTeamFlagBackground(TeamVals.RIGHT)).toBe(RED);
    });

    test("neutral rows keep the unowned colour", () => {
        writePlayerArmyColorId(AMETHYST.id);
        setPersonalArmyTint(TeamVals.LEFT, true);

        expect(getTeamFlagBackground(TeamVals.NO_TEAM)).toBe("#8b94a6");
    });
});
