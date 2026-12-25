import { describe, expect, test } from "bun:test";
import {
    AbilityFactory,
    CreatureVals,
    EffectFactory,
    GridSettings,
    GridVals,
    HoCConfig,
    Spell,
    TeamVals,
    Unit,
    UnitVals,
} from "@heroesofcrypto/common";

import type { AuthoritativeUnitState } from "../game_action_transport";
import { applyRankedUnitSnapshotStats, authoritativeSnapshotToSandboxSceneState } from "./RankedPlayScene";
import { RenderableUnit } from "./RenderableUnit";
import { IMPACT_STATUS_NAMES } from "./sandbox/combatStatusPresentation";

const properties = (overrides: Partial<AuthoritativeUnitState> = {}) =>
    authoritativeSnapshotToSandboxSceneState({
        gameId: "held-status",
        phase: 2,
        gridType: GridVals.NORMAL,
        currentLap: 1,
        fightStarted: true,
        fightFinished: false,
        currentUnitId: "held",
        currentTurnTeam: TeamVals.LEFT,
        latestSequence: 3,
        narrowingLayers: 0,
        centerDried: false,
        units: [
            {
                id: "held",
                team: TeamVals.LEFT,
                name: "Squire",
                creatureId: CreatureVals.SQUIRE,
                amountAlive: 10,
                amountDied: 0,
                hp: 10,
                maxHp: 10,
                attackType: 0,
                size: 1,
                baseCell: { x: 2, y: 2 },
                cells: [{ x: 2, y: 2 }],
                initiative: 0,
                morale: 0,
                dead: false,
                placed: true,
                stackPower: 1,
                rangeShots: 1,
                luck: 0,
                onHourglass: false,
                statModsAuthoritative: true,
                attackMod: 6,
                armorMod: 4,
                ...overrides,
            },
        ],
        upNext: [],
    }).units[0]!.properties;

const effects = new EffectFactory();
const liveUnit = () =>
    RenderableUnit.fromBase(
        Unit.createUnit(
            properties(),
            new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
            TeamVals.LEFT,
            UnitVals.CREATURE,
            new AbilityFactory(effects),
            effects,
            false,
        ),
        undefined as never,
    );

/** What the local replay of a recorded action leaves on the creature: the engine's own status object. */
const holdLocally = (unit: RenderableUnit, name: (typeof IMPACT_STATUS_NAMES)[number]) => {
    if (name === "Whirlpool") {
        unit.applyDebuff(new Spell({ spellProperties: HoCConfig.getSpellConfig("Nature", name), amount: 1 }), 1);
    } else unit.applyEffect(effects.makeEffect(name)!);
};

describe("a replayed disable on a creature the ranked board keeps", () => {
    for (const name of IMPACT_STATUS_NAMES) {
        test(`${name} ends with the server's snapshot`, () => {
            const unit = liveUnit();
            holdLocally(unit, name);

            applyRankedUnitSnapshotStats(unit, properties({ debuffs: [name], debuffLaps: [1] }));
            expect(unit.hasPresentedStatus(name)).toBe(true);

            expect(applyRankedUnitSnapshotStats(unit, properties())).toBe(true);
            expect(unit.hasPresentedStatus(name)).toBe(false);
            expect(unit.hasStatusApplied(name)).toBe(false);
            expect(unit.canMove()).toBe(true);
            expect(unit.isSkippingThisTurn()).toBe(false);
        });
    }
});
