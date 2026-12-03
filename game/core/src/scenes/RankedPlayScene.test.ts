import { describe, expect, test } from "bun:test";

import {
    AbilityFactory,
    CreatureVals,
    EffectFactory,
    FightStateManager,
    Grid,
    GridConstants,
    GridMath,
    GridSettings,
    GridVals,
    TeamVals,
    Unit,
    UnitVals,
    UnitsHolder,
    scatteredMountainsForSeed,
    SCATTERED_MOUNTAIN_BAND_ROWS,
    SCATTERED_MOUNTAIN_MAX_COUNT,
    SCATTERED_MOUNTAIN_MIN_COUNT,
    SCATTERED_MOUNTAIN_VARIANTS,
    scatteredMountainCountForSeed,
    type GameEvent,
} from "@heroesofcrypto/common";

import type { AuthoritativeGameSnapshot, AuthoritativeUnitState } from "../game_action_transport";
import { PlayTransientCellKind } from "../api/play_protocol";
import {
    authoritativeSnapshotToSandboxSceneState,
    canMoveRankedArtifactBarrel,
    planScatteredMountainSync,
    applyRankedUnitMechanicalEffects,
    applyRankedUnitSnapshotStats,
    effectsAppliedSceneLogLines,
    rankedUnitMechanicsMatch,
    rankedUnitAliveHealth,
    rankedSecondarySceneLogLines,
    rankedBlastDamageSceneLogLines,
    rankedPerVictimSpellHeadline,
    rankedSpellPrimaryDamageSummary,
    spellReportsDamagePerVictim,
    rankedSystemMoveSceneLogLine,
    rankedUnitStartAmount,
    rankedUnitStartHealth,
    multiHitSceneLogLines,
    restoreRankedStepsMoraleMultiplier,
    RankedPlayScene,
    centeredPlacementColumnCells,
    centeredPlacementLineCells,
    placementFootprintOfUnitState,
    revealedOpponentRowScale,
    shouldPublishRankedFinish,
    spellAbilityTransferSceneLogSuffix,
    spellCastNarratedPairs,
    spellOutcomeSceneLogLines,
} from "./RankedPlayScene";
import { RenderableUnit } from "./RenderableUnit";
import { PixiScene, shouldDisplayAppliedBuff } from "../pixi/PixiScene";
import type { SandboxReplayActionRecord } from "../replay/sandbox_replay";

const unitState = (overrides: Partial<AuthoritativeUnitState>): AuthoritativeUnitState => ({
    id: "unit",
    team: TeamVals.LEFT,
    name: "Peasant",
    creatureId: CreatureVals.PEASANT,
    amountAlive: 10,
    amountDied: 0,
    hp: 10,
    maxHp: 10,
    attackType: 0,
    size: 1,
    baseCell: { x: 0, y: 0 },
    cells: [],
    initiative: 0,
    morale: 0,
    dead: false,
    placed: false,
    stackPower: 0,
    rangeShots: 0,
    luck: 0,
    onHourglass: false,
    ...overrides,
});

const placementSnapshot = (units: AuthoritativeUnitState[]): AuthoritativeGameSnapshot => ({
    gameId: "game-1",
    viewerTeam: TeamVals.LEFT,
    phase: 1,
    gridType: 1,
    currentLap: 0,
    fightStarted: false,
    fightFinished: false,
    currentUnitId: "",
    currentTurnTeam: 0,
    latestSequence: 1,
    narrowingLayers: 0,
    centerDried: false,
    units,
    upNext: [],
});

test("a ranked snapshot restores the Triumphant Roar count to the unit card", () => {
    const unit = unitState({
        buffs: ["Triumphant Roar"],
        buffLaps: [15],
        buffDescriptions: ["+3 Attack from enemy stacks destroyed.;3;"],
    });
    const state = authoritativeSnapshotToSandboxSceneState({
        ...placementSnapshot([unit]),
        phase: 2,
        fightStarted: true,
    });
    expect(PixiScene.prototype.getUnitVisibleImpact(state.units[0].properties).buffs).toEqual([
        expect.objectContaining({
            name: "Triumphant Roar",
            stacks: 3,
            description: "+3 Attack from enemy stacks destroyed.",
        }),
    ]);
});

describe("ranked barrel placement permissions", () => {
    test("allows only the viewer's editable board placement, including legacy placement", () => {
        const snapshot = placementSnapshot([]);
        expect(canMoveRankedArtifactBarrel(snapshot, TeamVals.LEFT)).toBe(true);
        expect(canMoveRankedArtifactBarrel(snapshot, TeamVals.RIGHT)).toBe(false);
        expect(canMoveRankedArtifactBarrel({ ...snapshot, viewerTeam: undefined }, TeamVals.LEFT)).toBe(false);
        expect(canMoveRankedArtifactBarrel({ ...snapshot, viewerPlacementReady: true }, TeamVals.LEFT)).toBe(false);
        expect(
            canMoveRankedArtifactBarrel({ ...snapshot, placementSplit: true, placementStage: 0 }, TeamVals.LEFT),
        ).toBe(false);
        expect(
            canMoveRankedArtifactBarrel({ ...snapshot, placementSplit: true, placementStage: 1 }, TeamVals.LEFT),
        ).toBe(true);
        expect(canMoveRankedArtifactBarrel({ ...snapshot, phase: 2 }, TeamVals.LEFT)).toBe(false);
        expect(canMoveRankedArtifactBarrel({ ...snapshot, fightStarted: true }, TeamVals.LEFT)).toBe(false);
        expect(canMoveRankedArtifactBarrel({ ...snapshot, fightFinished: true }, TeamVals.LEFT)).toBe(false);
    });
});

describe("ranked smoke hydration", () => {
    for (const team of [TeamVals.LEFT, TeamVals.RIGHT]) {
        test(`team ${team}: reconnect and replay states exclude smoke under the whole placed footprint`, () => {
            const cells = GridMath.getFootprintCellsForAnchor({ x: 6, y: 6 }, 2, 2);
            const neighbor = { x: 7, y: 7 };
            const snapshot: AuthoritativeGameSnapshot = {
                ...placementSnapshot([
                    unitState({
                        name: "Angel",
                        creatureId: CreatureVals.ANGEL,
                        team,
                        placed: true,
                        size: 2,
                        footprintWidth: 2,
                        footprintHeight: 2,
                        baseCell: { x: 6, y: 6 },
                        cells,
                    }),
                ]),
                fightStarted: true,
                transientCellsCount: cells.length + 3,
                transientCells: [
                    ...[...cells, neighbor].map((cell) => ({
                        kind: PlayTransientCellKind.SMOKE,
                        ...cell,
                        lapsRemaining: 3,
                        team: 0,
                    })),
                    { kind: PlayTransientCellKind.VINE, ...cells[0], lapsRemaining: 2, team },
                    { kind: PlayTransientCellKind.FIRE_WALL, ...cells[0], lapsRemaining: 2, team: 0 },
                ],
            };
            const before = JSON.stringify(snapshot);
            expect(authoritativeSnapshotToSandboxSceneState(snapshot).terrainCells).toEqual([
                { kind: "smoke", ...neighbor, lapsRemaining: 3, team: 0 },
                { kind: "vine", ...cells[0], lapsRemaining: 2, team },
                { kind: "fire_wall", ...cells[0], lapsRemaining: 2, team: 0 },
            ]);
            expect(JSON.stringify(snapshot)).toBe(before);
        });
    }
});

describe("ranked rectangular footprints", () => {
    const GRID = new GridSettings(
        GridConstants.GRID_SIZE,
        GridConstants.MAX_Y,
        GridConstants.MIN_Y,
        GridConstants.MAX_X,
        GridConstants.MIN_X,
        GridConstants.MOVEMENT_DELTA,
        GridConstants.UNIT_SIZE_DELTA,
    );

    /**
     * No shipped creature declares a rectangle yet — turning one rectangular is a balance and art call.
     * The engine's QA override is the supported way to exercise the shape without touching creature data,
     * and it is re-read on every config build, so it can be set and cleared around a single test.
     */
    const withFootprintOverride = <T>(override: string, body: () => T): T => {
        const holder = globalThis as { __hocFootprintOverrides?: string };
        const previous = holder.__hocFootprintOverrides;
        holder.__hocFootprintOverrides = override;
        try {
            return body();
        } finally {
            holder.__hocFootprintOverrides = previous;
        }
    };

    test("hydrates a 2x1 snapshot unit and re-derives exactly the cells it arrived with", () => {
        withFootprintOverride("White Tiger=2x1", () => {
            const baseCell = { x: 7, y: 3 };
            const cells = GridMath.getFootprintCellsForAnchor(baseCell, 2, 1);
            const state = authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: "white-tiger-1",
                        name: "White Tiger",
                        creatureId: CreatureVals.WHITE_TIGER,
                        // `size` is max(width, height), so a 2x1 is indistinguishable from a 2x2 by it alone.
                        size: 2,
                        footprintWidth: 2,
                        footprintHeight: 1,
                        placed: true,
                        baseCell,
                        cells,
                    }),
                ]),
            );
            const hydrated = state.units[0];

            expect(hydrated).toBeDefined();
            expect(hydrated.properties.footprint_width).toBe(2);
            expect(hydrated.properties.footprint_height).toBe(1);
            expect(placementFootprintOfUnitState(hydrated)).toEqual({ width: 2, height: 1 });

            // Re-serialise: the cells resolve to a centre, and that centre resolves back to the same cells
            // and the same max-corner anchor. That round trip is what every hydrate, occupancy heal and
            // placement submit rides on, and it used to have no answer at all for a two-cell body.
            const position = GridMath.getPositionForCells(GRID, hydrated.cells);
            expect(position).toBeDefined();
            expect(GridMath.getFootprintCellsForPosition(GRID, position!, 2, 1)).toEqual(cells);
            expect(GridMath.getFootprintAnchorForCells(hydrated.cells)).toEqual(baseCell);
        });
    });

    test("keeps the two shipped square shapes square when the snapshot carries no footprint", () => {
        // An older server sends neither field, and the wire type defaults them to `size` x `size`. Every
        // creature in the catalog is one of these two, so this is the path that must not move an inch.
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({ id: "peasant-1", name: "Peasant", creatureId: CreatureVals.PEASANT, size: 1 }),
                unitState({ id: "angel-1", name: "Angel", creatureId: CreatureVals.ANGEL, size: 2 }),
            ]),
        );

        expect(placementFootprintOfUnitState(state.units[0])).toEqual({ width: 1, height: 1 });
        expect(placementFootprintOfUnitState(state.units[1])).toEqual({ width: 2, height: 2 });
    });
});

describe("ranked system movement log", () => {
    test("includes the narrowing destination cell instead of exposing the world position", () => {
        const gridSettings = new GridSettings(
            GridConstants.GRID_SIZE,
            GridConstants.MAX_Y,
            GridConstants.MIN_Y,
            GridConstants.MAX_X,
            GridConstants.MIN_X,
            GridConstants.MOVEMENT_DELTA,
            GridConstants.UNIT_SIZE_DELTA,
        );
        const destination = { x: 10, y: 8 };
        const worldPosition = GridMath.getPositionForCell(
            destination,
            gridSettings.getMinX(),
            gridSettings.getStep(),
            gridSettings.getHalfStep(),
        );

        expect(rankedSystemMoveSceneLogLine("Arbalester", "narrowing", worldPosition, gridSettings)).toBe(
            "Arbalester moved by narrowing to(10, 8)",
        );
    });
});

describe("ranked placement scene state", () => {
    test("carries authoritative mountain HP into the scene state for reconnect hydrates", () => {
        // The live report (game 89ec52d4 on prod): the right BLOCK_CENTER mountain was mined to 0 and
        // the server legally moved a Frenzied Boar onto its freed cells, but a client that loads after
        // the fact never sees the obstacle_attacked events (SSE starts after the snapshot's sequence)
        // and re-drew the destroyed rock solid — with the boar standing on it. The snapshot now carries
        // the counts, and hydrateSceneState prefers them and re-clears a side at 0.
        const withHits = authoritativeSnapshotToSandboxSceneState({
            ...placementSnapshot([]),
            gridType: 4,
            fightStarted: true,
            centerObstacleHitsLeft: 2,
            centerObstacleHitsRight: 0,
        });
        expect(withHits.obstacleHitsLeftLeft).toBe(2);
        expect(withHits.obstacleHitsLeftRight).toBe(0);

        // An older server omits the fields — the scene must keep its locally-tracked values.
        const withoutHits = authoritativeSnapshotToSandboxSceneState(placementSnapshot([]));
        expect(withoutHits.obstacleHitsLeftLeft).toBeUndefined();
        expect(withoutHits.obstacleHitsLeftRight).toBeUndefined();
    });

    test("restores the server movement penalty used by ranked AI pathfinding", () => {
        const manager = FightStateManager.getInstance();
        manager.reset();
        const fightProperties = manager.getFightProperties();

        try {
            expect(restoreRankedStepsMoraleMultiplier(0.15)).toBe(true);
            expect(fightProperties.getStepsMoraleMultiplier()).toBeCloseTo(0.15);
            expect(restoreRankedStepsMoraleMultiplier(0.15)).toBe(false);

            // An older snapshot omits the field; it must clear any value retained from a previous game.
            expect(restoreRankedStepsMoraleMultiplier(undefined)).toBe(true);
            expect(fightProperties.getStepsMoraleMultiplier()).toBe(0);
        } finally {
            manager.reset();
        }
    });

    test("publishes terminal stats when finishFight retained a pre-final ranked report", () => {
        const terminalSnapshot = {
            ...placementSnapshot([]),
            phase: 3,
            fightStarted: true,
            fightFinished: true,
        };
        const preFinalStats = {
            winner: TeamVals.NO_TEAM,
            series: [],
            leftDeaths: [],
            rightDeaths: [],
            leftStartTotal: 10,
            rightStartTotal: 12,
            leftKilledTotal: 0,
            rightKilledTotal: 0,
            totalLaps: 1,
        };
        const visibleStateAfterFinishEvent = {
            hasFinished: true,
            teamWin: TeamVals.RIGHT,
            fightStats: preFinalStats,
        };

        // A terminal snapshot must replace these pre-final stats even though their roster totals are
        // populated. The results overlay requires fightStats.winner to match teamWin.
        expect(shouldPublishRankedFinish(terminalSnapshot, visibleStateAfterFinishEvent)).toBe(true);
        expect(
            shouldPublishRankedFinish(terminalSnapshot, {
                ...visibleStateAfterFinishEvent,
                fightStats: { ...preFinalStats, winner: TeamVals.RIGHT },
            }),
        ).toBe(false);
        expect(
            shouldPublishRankedFinish(terminalSnapshot, {
                ...visibleStateAfterFinishEvent,
                fightStats: { ...preFinalStats, winner: TeamVals.LEFT },
            }),
        ).toBe(true);
    });

    test("carries server-computed morale and initiative onto reconstructed units", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([unitState({ id: "own", team: TeamVals.LEFT, morale: 9, initiative: 7 })]),
        );
        const own = state.units.find((unit) => unit.properties.id === "own");
        // The server (common engine) computes these and ships them in the snapshot; the client must
        // not reset them to base creature config.
        expect(own?.properties.morale).toBe(9);
        expect(own?.properties.initiative).toBe(7);
    });

    test("carries the server hasHourglassed flag onto reconstructed units (drives ranked canHourglass sync)", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({ id: "waited", team: TeamVals.LEFT, hasHourglassed: true }),
                unitState({ id: "fresh", team: TeamVals.LEFT, hasHourglassed: false }),
            ]),
        );
        // Sandbox.applyAuthoritativeSnapshot folds this per-unit flag into fightProperties.alreadyHourglass so
        // the ranked client's canHourglass matches the server (else the AI re-requests a rejected wait -> skip).
        expect(state.units.find((unit) => unit.properties.id === "waited")?.hasHourglassed).toBe(true);
        expect(state.units.find((unit) => unit.properties.id === "fresh")?.hasHourglassed).toBe(false);
    });

    test("populates applied_debuffs (name/laps/description) so the ranked HUD renders server-applied effects", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "victim",
                    team: TeamVals.RIGHT,
                    debuffs: ["Deep Wounds"],
                    debuffLaps: [3],
                    debuffDescriptions: ["Next attack with Deep Wounds ability will deal 12% more damage."],
                }),
            ]),
        );
        // The ranked client can't run the engine, so it fills the DISPLAY arrays (only) from the snapshot; the
        // HUD reads applied_debuffs to show combat debuffs/effects (Deep Wounds, Rime slow, Shatter Armor, …).
        const props = state.units.find((unit) => unit.properties.id === "victim")?.properties;
        expect(props?.applied_debuffs).toEqual(["Deep Wounds"]);
        expect(props?.applied_debuffs_laps).toEqual([3]);
        expect(props?.applied_debuffs_descriptions).toEqual([
            "Next attack with Deep Wounds ability will deal 12% more damage.",
        ]);
        // All four applied_debuffs* arrays MUST be equal length: deleteBuff/deleteDebuff only prune them
        // when the lengths match, so a desynced powers array made artifact-debuff cleanup silently no-op
        // and every refreshUnits() re-appended the cursed-artifact marker (the "million debuffs" runaway).
        expect(props?.applied_debuffs_powers).toEqual([0]);
        expect(props?.applied_debuffs_powers?.length).toBe(props?.applied_debuffs?.length);
    });

    test("mechanically applies and clears ranked Break before Angelic Host Blessing refresh", () => {
        FightStateManager.getInstance().reset();
        const angelCell = { x: 2, y: 2 };
        const flyerCell = { x: 10, y: 8 };
        const snapshotWithBreak = authoritativeSnapshotToSandboxSceneState({
            ...placementSnapshot([
                unitState({
                    id: "angel",
                    name: "Angel",
                    creatureId: CreatureVals.ANGEL,
                    placed: true,
                    baseCell: angelCell,
                    cells: [angelCell],
                    debuffs: ["Break", "Deep Wounds"],
                    debuffLaps: [1, 3],
                    debuffDescriptions: [
                        "Disables all the unit's abilities for one turn.",
                        "Next attack with Deep Wounds ability will deal 12% more damage.",
                    ],
                }),
                unitState({
                    id: "flyer",
                    name: "Griffin",
                    creatureId: CreatureVals.GRIFFIN,
                    placed: true,
                    baseCell: flyerCell,
                    cells: [flyerCell],
                }),
            ]),
            phase: 2,
            fightStarted: true,
            currentLap: 1,
        });
        const angelState = snapshotWithBreak.units.find((state) => state.properties.id === "angel")!;
        const flyerState = snapshotWithBreak.units.find((state) => state.properties.id === "flyer")!;

        // Break is the sole mechanical effect reconstructed from ranked's combined debuff/effect list;
        // unrelated effects remain display-only and their parallel metadata stays aligned.
        expect(angelState.mechanicalBreakLaps).toBe(1);
        expect(angelState.properties.applied_debuffs).toEqual(["Deep Wounds"]);
        expect(angelState.properties.applied_debuffs_laps).toEqual([3]);
        expect(angelState.properties.applied_debuffs_descriptions).toEqual([
            "Next attack with Deep Wounds ability will deal 12% more damage.",
        ]);

        const gridSettings = new GridSettings(
            GridConstants.GRID_SIZE,
            GridConstants.MAX_Y,
            GridConstants.MIN_Y,
            GridConstants.MAX_X,
            GridConstants.MIN_X,
            GridConstants.MOVEMENT_DELTA,
            GridConstants.UNIT_SIZE_DELTA,
        );
        const grid = new Grid(gridSettings, GridVals.NORMAL);
        const unitsHolder = new UnitsHolder(grid);
        const makeRenderable = (properties: typeof angelState.properties): RenderableUnit => {
            const effectFactory = new EffectFactory();
            return RenderableUnit.fromBase(
                Unit.createUnit(
                    structuredClone(properties),
                    gridSettings,
                    properties.team,
                    UnitVals.CREATURE,
                    new AbilityFactory(effectFactory),
                    effectFactory,
                    false,
                ),
                undefined as never,
            );
        };
        const place = (unit: RenderableUnit, cell: { x: number; y: number }): void => {
            const position = GridMath.getPositionForCell(
                cell,
                gridSettings.getMinX(),
                gridSettings.getStep(),
                gridSettings.getHalfStep(),
            );
            unit.setPosition(position.x, position.y);
            grid.occupyCell(
                cell,
                unit.getId(),
                unit.getTeam(),
                unit.getAttackRange(),
                unit.hasAbilityActive("Made of Fire"),
                unit.hasAbilityActive("Made of Water"),
            );
            unitsHolder.addUnit(unit);
        };
        const angel = makeRenderable(angelState.properties);
        const flyer = makeRenderable(flyerState.properties);
        place(angel, angelCell);
        place(flyer, flyerCell);

        expect(applyRankedUnitMechanicalEffects(angel, angelState)).toBe(true);
        unitsHolder.refreshStackPowerForAllUnits();
        const stepsWhileBroken = flyer.getSteps();
        expect(angel.hasEffectActive("Break")).toBe(true);
        expect(angel.hasAbilityActive("Angelic Host Blessing")).toBe(false);
        expect(flyer.hasBuffActive("Angelic Host Blessing")).toBe(false);

        const stateWithoutBreak = { ...angelState, mechanicalBreakLaps: undefined };
        expect(applyRankedUnitMechanicalEffects(angel, stateWithoutBreak)).toBe(true);
        unitsHolder.refreshStackPowerForAllUnits();
        expect(angel.hasEffectActive("Break")).toBe(false);
        expect(angel.hasAbilityActive("Angelic Host Blessing")).toBe(true);
        expect(flyer.hasBuffActive("Angelic Host Blessing")).toBe(true);
        expect(flyer.getSteps()).toBe(stepsWhileBroken + 1);

        // A later same-board snapshot can re-apply Break and immediately remove the movement preview bonus.
        expect(applyRankedUnitMechanicalEffects(angel, angelState)).toBe(true);
        unitsHolder.refreshStackPowerForAllUnits();
        expect(flyer.hasBuffActive("Angelic Host Blessing")).toBe(false);
        expect(flyer.getSteps()).toBe(stepsWhileBroken);
    });

    test("collapses the Visible debuff the ranked seam applies on top of the snapshot's own entry", () => {
        FightStateManager.getInstance().reset();
        const tigerCell = { x: 4, y: 4 };
        const enemyCell = { x: 5, y: 4 };
        const state = authoritativeSnapshotToSandboxSceneState({
            ...placementSnapshot([
                unitState({
                    id: "tiger",
                    name: "White Tiger",
                    creatureId: CreatureVals.WHITE_TIGER,
                    team: TeamVals.LEFT,
                    placed: true,
                    baseCell: tigerCell,
                    cells: [tigerCell],
                    // The server ships its engine's own applied_debuffs verbatim, so a White Tiger with an
                    // enemy inside its Disguise Aura arrives already carrying Visible.
                    debuffs: ["Visible"],
                    debuffLaps: [1],
                    debuffDescriptions: ["This unit is visible."],
                }),
                unitState({
                    id: "enemy",
                    team: TeamVals.RIGHT,
                    placed: true,
                    baseCell: enemyCell,
                    cells: [enemyCell],
                }),
            ]),
            phase: 2,
            fightStarted: true,
            currentLap: 1,
        });

        const gridSettings = new GridSettings(
            GridConstants.GRID_SIZE,
            GridConstants.MAX_Y,
            GridConstants.MIN_Y,
            GridConstants.MAX_X,
            GridConstants.MIN_X,
            GridConstants.MOVEMENT_DELTA,
            GridConstants.UNIT_SIZE_DELTA,
        );
        const grid = new Grid(gridSettings, GridVals.NORMAL);
        const unitsHolder = new UnitsHolder(grid);
        const place = (id: string, cell: { x: number; y: number }): RenderableUnit => {
            const properties = state.units.find((unit) => unit.properties.id === id)!.properties;
            const effectFactory = new EffectFactory();
            const unit = RenderableUnit.fromBase(
                Unit.createUnit(
                    structuredClone(properties),
                    gridSettings,
                    properties.team,
                    UnitVals.CREATURE,
                    new AbilityFactory(effectFactory),
                    effectFactory,
                    false,
                ),
                undefined as never,
            );
            const position = GridMath.getPositionForCell(
                cell,
                gridSettings.getMinX(),
                gridSettings.getStep(),
                gridSettings.getHalfStep(),
            );
            unit.setPosition(position.x, position.y);
            grid.occupyCell(cell, unit.getId(), unit.getTeam(), unit.getAttackRange(), false, false);
            unitsHolder.addUnit(unit);
            return unit;
        };
        const tiger = place("tiger", tigerCell);
        place("enemy", enemyCell);

        expect(tiger.getUnitProperties().applied_debuffs).toEqual(["Visible"]);

        unitsHolder.refreshAuraEffectsForAllUnits();
        unitsHolder.refreshStackPowerForAllUnits();

        // Reproduces the report: ranked fills the DISPLAY arrays but leaves this.debuffs empty, so common's
        // "if (!u.hasDebuffActive('Visible'))" guard sees nothing and appends a SECOND entry — the sidebar
        // then lists Visible twice. If this expectation ever drops to 1, common stopped diverging and the
        // collapse below is redundant rather than wrong.
        expect(tiger.getUnitProperties().applied_debuffs.filter((name) => name === "Visible")).toHaveLength(2);

        expect(tiger.dropDuplicateAppliedDisplayEntries()).toBe(true);
        const properties = tiger.getUnitProperties();
        expect(properties.applied_debuffs.filter((name) => name === "Visible")).toHaveLength(1);
        expect(properties.applied_debuffs_laps).toHaveLength(properties.applied_debuffs.length);
        expect(properties.applied_debuffs_descriptions).toHaveLength(properties.applied_debuffs.length);
        expect(properties.applied_debuffs_powers).toHaveLength(properties.applied_debuffs.length);
        // The kept entry is the snapshot's, so the HUD keeps the server's laps/description.
        expect(properties.applied_debuffs_descriptions[properties.applied_debuffs.indexOf("Visible")]).toBe(
            "This unit is visible.",
        );
        expect(tiger.hasDebuffActive("Visible")).toBe(true);
    });

    test("suppresses only the redundant Angelic Host Blessing beneficiary marker on its active provider", () => {
        expect(shouldDisplayAppliedBuff("Angelic Host Blessing", ["Angelic Host Blessing"])).toBe(false);
        expect(shouldDisplayAppliedBuff("Angelic Host Blessing", [])).toBe(true);
        expect(shouldDisplayAppliedBuff("Morale", ["Morale"])).toBe(true);
    });

    test("maps 1-based ranged shots, falling back to base when the field is absent", () => {
        const rangedOf = (rangeShots: number) => {
            const state = authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: "archer",
                        team: TeamVals.LEFT,
                        name: "Orc",
                        creatureId: CreatureVals.ORC,
                        rangeShots,
                    }),
                ]),
            );
            return state.units.find((unit) => unit.properties.id === "archer")!.properties.range_shots;
        };

        // Absent on the wire (older server / proto3 zero-default) => fall back to base config (Orc = 6),
        // so ranged units never read as 0 just because the server didn't send the field.
        expect(rangedOf(0)).toBe(6);
        // 1-based: wire 1 => a genuine 0 shots left; wire 5 => 4 shots remaining.
        expect(rangedOf(1)).toBe(0);
        expect(rangedOf(5)).toBe(4);
    });

    test("syncs authoritative remaining shots without refilling from a legacy snapshot", () => {
        const snapshotProperties = (rangeShots: number) =>
            authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: "ranked-orc",
                        team: TeamVals.LEFT,
                        name: "Orc",
                        creatureId: CreatureVals.ORC,
                        rangeShots,
                    }),
                ]),
            ).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(7),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );

        expect(liveUnit.getRangeShots()).toBe(6);
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(4))).toBe(true);
        expect(liveUnit.getRangeShots()).toBe(3);
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(4))).toBe(false);

        // Wire 0 means the field was absent on an older server. The mapper retains the base-config value
        // for hydration compatibility, but an in-place reconcile must not refill locally-spent arrows.
        liveUnit.decreaseNumberOfShots();
        expect(liveUnit.getRangeShots()).toBe(2);
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(0))).toBe(false);
        expect(liveUnit.getRangeShots()).toBe(2);
    });

    test("keeps revealed opponent units visible while hiding unknown opponent placeholders", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({ id: "own", team: TeamVals.LEFT, name: "Peasant", creatureId: CreatureVals.PEASANT }),
                unitState({
                    id: "known-op",
                    team: TeamVals.RIGHT,
                    name: "Orc",
                    creatureId: CreatureVals.ORC,
                    placed: true,
                    cells: [{ x: 9, y: 13 }],
                    baseCell: { x: 9, y: 13 },
                }),
                unitState({
                    id: "hidden-op",
                    team: TeamVals.RIGHT,
                    name: "Unknown",
                    creatureId: CreatureVals.NO_CREATURE,
                    amountAlive: 0,
                    hp: 0,
                    maxHp: 0,
                }),
            ]),
            { hideOpponentPlacements: true },
        );

        expect(state.units.map((unit) => unit.properties.id).sort()).toEqual(["known-op", "own"]);
        expect(state.units.find((unit) => unit.properties.id === "known-op")).toMatchObject({
            team: TeamVals.RIGHT,
            placed: false,
            cells: [],
        });
    });

    test("applies explicit Setup roster privacy while preserving the public default and Board reveal", () => {
        const units = [
            unitState({ id: "own", team: TeamVals.LEFT, name: "Peasant", creatureId: CreatureVals.PEASANT }),
            unitState({
                id: "known-op",
                team: TeamVals.RIGHT,
                name: "Orc",
                creatureId: CreatureVals.ORC,
                placed: true,
                cells: [{ x: 9, y: 13 }],
                baseCell: { x: 9, y: 13 },
                amountAlive: 0,
            }),
        ];
        const privateSetup = authoritativeSnapshotToSandboxSceneState(
            {
                ...placementSnapshot(units),
                placementSplit: true,
                placementStage: 0,
                hideOpponentRosterDuringSetup: true,
            },
            { hideOpponentPlacements: true },
        );
        const publicSetup = authoritativeSnapshotToSandboxSceneState(
            { ...placementSnapshot(units), placementSplit: true, placementStage: 0 },
            { hideOpponentPlacements: true },
        );
        const board = authoritativeSnapshotToSandboxSceneState(
            {
                ...placementSnapshot(units),
                placementSplit: true,
                placementStage: 1,
                hideOpponentRosterDuringSetup: true,
            },
            { hideOpponentPlacements: true },
        );
        const privateObserverSetup = authoritativeSnapshotToSandboxSceneState(
            {
                ...placementSnapshot(units),
                viewerTeam: undefined,
                placementSplit: true,
                placementStage: 0,
                hideOpponentRosterDuringSetup: true,
            },
            { hideOpponentPlacements: true },
        );

        expect(privateSetup.units.map((unit) => unit.properties.id)).toEqual(["own"]);
        expect(privateObserverSetup.units).toEqual([]);
        expect(publicSetup.units.map((unit) => unit.properties.id).sort()).toEqual(["known-op", "own"]);
        expect(board.units.map((unit) => unit.properties.id).sort()).toEqual(["known-op", "own"]);
        expect(board.units.find((unit) => unit.properties.id === "known-op")).toMatchObject({
            team: TeamVals.RIGHT,
            placed: false,
            cells: [],
            properties: { amount_alive: 1 },
        });
    });

    test("drops a spent ability the snapshot no longer lists (Angel's Resurrection), keeping the rest", () => {
        // Ranked rebuilds units from the base creature config, which always lists Resurrection. After the
        // Angel resurrects, the server drops it from the unit's live abilities — the client must honour that
        // (and, since Resurrection's spell is ability-derived, this also clears it from the spellbook).
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "angel",
                    team: TeamVals.LEFT,
                    name: "Angel",
                    creatureId: CreatureVals.ANGEL,
                    abilities: ["Arrows Wingshield Blessing", "Angelic Host Blessing"], // Resurrection already spent
                }),
            ]),
        );

        const angel = state.units.find((unit) => unit.properties.id === "angel");
        expect(angel?.properties.abilities).toContain("Arrows Wingshield Blessing");
        expect(angel?.properties.abilities).toContain("Angelic Host Blessing");
        expect(angel?.properties.abilities).not.toContain("Resurrection");
    });

    test("keeps all base abilities when the snapshot omits the live ability list (older server)", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({ id: "angel", team: TeamVals.LEFT, name: "Angel", creatureId: CreatureVals.ANGEL }),
            ]),
        );

        const angel = state.units.find((unit) => unit.properties.id === "angel");
        expect(angel?.properties.abilities).toContain("Resurrection");
    });

    test("reconstructs a runtime-granted ability that is absent from the creature's base config", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "assimilator",
                    abilities: ["Backstab"],
                }),
            ]),
        );

        const properties = state.units.find((unit) => unit.properties.id === "assimilator")?.properties;
        expect(properties?.abilities).toEqual(["Backstab"]);
        expect(properties?.abilities_descriptions[0]).toContain("25% higher damage");
        expect(properties?.abilities_stack_powered).toEqual([true]);
        expect(properties?.abilities_auras).toEqual([false]);
    });

    test("prints Blind Fury's live bonus, not the config's 0", () => {
        // The ability's configured power is 0 -- its real power is the share of the stack already lost.
        // Both sources this scene builds cards from (the creature config and the ability catalogue) bake
        // that 0 into the text, so a ranked player used to read "Current power: 0%" all fight while the
        // unit swung at +40%. The snapshot carries the counts; the card has to use them.
        const descriptionFor = (amountAlive: number, amountDied: number): string => {
            const state = authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({ id: "trog", name: "Troglodyte", abilities: ["Blind Fury"], amountAlive, amountDied }),
                ]),
            );
            const properties = state.units.find((unit) => unit.properties.id === "trog")?.properties;
            const index = properties?.abilities.indexOf("Blind Fury") ?? -1;
            expect(index).toBeGreaterThanOrEqual(0);
            return properties?.abilities_descriptions[index] ?? "";
        };

        expect(descriptionFor(10, 0)).toContain("Current power: 0.0%");
        expect(descriptionFor(6, 4)).toContain("Current power: 40.0%");
        expect(descriptionFor(1, 9)).toContain("Current power: 90.0%");
        expect(descriptionFor(6, 4)).not.toContain("{}");
    });

    test("prints Magic Reflection's stack-scaled share, not the config's full-stack 75", () => {
        // The card is built from static config, which only knows the FULL-stack figure. A depleted or
        // unlucky dragon returns a different share, and the card has to say so -- it advertised a flat
        // 75% while the engine charged the caster 30%.
        const descriptionFor = (stackPower: number, luck: number): string => {
            const state = authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: "dragon",
                        name: "Magic Dragon",
                        creatureId: CreatureVals.MAGIC_DRAGON,
                        abilities: ["Magic Reflection"],
                        stackPower,
                        luck,
                    }),
                ]),
            );
            const properties = state.units.find((unit) => unit.properties.id === "dragon")?.properties;
            const index = properties?.abilities.indexOf("Magic Reflection") ?? -1;
            expect(index).toBeGreaterThanOrEqual(0);
            return properties?.abilities_descriptions[index] ?? "";
        };

        expect(descriptionFor(1, 0)).toContain("caster takes 15%");
        expect(descriptionFor(3, 0)).toContain("caster takes 45%");
        expect(descriptionFor(5, 0)).toContain("caster takes 75%");
        expect(descriptionFor(5, 10)).toContain("caster takes 85%");
        expect(descriptionFor(2, 5)).toContain("caster takes 35%");
    });

    test("prints Chakram's live target and damage limits for native and stolen cards", () => {
        const descriptionFor = (stackPower: number, native: boolean, luck = 0): string => {
            const state = authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: native ? "zena" : "assimilator",
                        name: native ? "Zena" : "Peasant",
                        creatureId: native ? CreatureVals.ZENA : CreatureVals.PEASANT,
                        abilities: ["Chakram"],
                        stackPower,
                        luck,
                    }),
                ]),
            );
            const properties = state.units[0]?.properties;
            const index = properties?.abilities.indexOf("Chakram") ?? -1;
            expect(index).toBeGreaterThanOrEqual(0);
            return properties?.abilities_descriptions[index] ?? "";
        };

        for (let stackPower = 1; stackPower <= 5; stackPower += 1) {
            expect(descriptionFor(stackPower, true)).toContain(`Maximum targets: ${stackPower}.`);
            expect(descriptionFor(stackPower, false)).toContain(`Maximum targets: ${stackPower}.`);
            for (const native of [true, false]) {
                expect(descriptionFor(stackPower, native)).toContain(
                    `deal ${stackPower * 20}% of normal ranged damage`,
                );
                expect(descriptionFor(stackPower, native)).toContain(
                    `deals ${stackPower * 10}% of normal ranged damage`,
                );
            }
        }
        expect(descriptionFor(2, true, 10)).toContain("deal 44% of normal ranged damage");
        expect(descriptionFor(2, false, 10)).toContain("deals 22% of normal ranged damage");
    });

    test("reconstructs runtime-granted aura mechanics and removes stolen native aura mechanics", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "assimilator",
                    abilities: ["Web Aura"],
                }),
                unitState({
                    id: "aura-victim",
                    team: TeamVals.RIGHT,
                    name: "Angel",
                    creatureId: CreatureVals.ANGEL,
                    abilities: ["Resurrection"],
                    stolenAbilities: ["Arrows Wingshield Blessing"],
                }),
            ]),
        );

        const assimilator = state.units.find((unit) => unit.properties.id === "assimilator")?.properties;
        expect(assimilator?.aura_effects).toEqual(["Web"]);
        // Range comes straight from common's aura_effects.json — 1 -> 2 with the Arachna balance pass
        // ("Web aura reaches 2 cells"). What this test guards is that the runtime-granted aura is
        // reconstructed at all, not the particular number, so it follows the config.
        expect(assimilator?.aura_ranges).toEqual([2]);
        expect(assimilator?.aura_is_buff).toEqual([false]);

        const victim = state.units.find((unit) => unit.properties.id === "aura-victim")?.properties;
        expect(victim?.abilities).toEqual(["Resurrection"]);
        expect(victim?.aura_effects).toEqual([]);
        expect(victim?.aura_ranges).toEqual([0]);
        expect(victim?.aura_is_buff).toEqual([true]);
    });

    test("reconstructs castable ability spells and removes spells for stolen abilities", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({ id: "spell-thief", abilities: ["Resurrection"] }),
                unitState({
                    id: "spell-victim",
                    team: TeamVals.RIGHT,
                    name: "Angel",
                    creatureId: CreatureVals.ANGEL,
                    abilities: ["Arrows Wingshield Blessing"],
                    stolenAbilities: ["Resurrection"],
                }),
            ]),
        );

        const thief = state.units.find((unit) => unit.properties.id === "spell-thief")?.properties;
        expect(thief?.spells).toContain(":Resurrection");
        expect(thief?.can_cast_spells).toBe(true);

        const victim = state.units.find((unit) => unit.properties.id === "spell-victim")?.properties;
        expect(victim?.spells).not.toContain(":Resurrection");
        expect(victim?.can_cast_spells).toBe(false);
    });

    test("reconstructs an authoritative stolen spellbook with its exact remaining casts", () => {
        const transferredEntries = ["Life:Heal", "Life:Spiritual Armor", "Life:Spiritual Armor"];
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "spellbook-thief",
                    abilities: ["Book of Healing"],
                    spellEntries: transferredEntries,
                    spellEntriesAuthoritative: true,
                }),
                unitState({
                    id: "spellbook-victim",
                    team: TeamVals.RIGHT,
                    name: "Healer",
                    creatureId: CreatureVals.HEALER,
                    abilities: [],
                    stolenAbilities: ["Book of Healing"],
                    spellEntriesAuthoritative: true,
                }),
            ]),
        );

        const thief = state.units.find((unit) => unit.properties.id === "spellbook-thief")?.properties;
        expect(thief?.spells).toEqual(transferredEntries);
        expect(thief?.can_cast_spells).toBe(true);

        const victim = state.units.find((unit) => unit.properties.id === "spellbook-victim")?.properties;
        expect(victim?.spells).toEqual([]);
        expect(victim?.can_cast_spells).toBe(false);
    });

    test("carries permanently stolen abilities separately from live abilities", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "victim",
                    abilities: ["Absorb Penalties Aura"],
                    stolenAbilities: ["Bitter Experience"],
                }),
            ]),
        );

        const properties = state.units.find((unit) => unit.properties.id === "victim")?.properties;
        const stolenAbilities = (
            properties as typeof properties & {
                stolen_abilities?: string[];
            }
        )?.stolen_abilities;
        expect(properties?.abilities).toEqual(["Absorb Penalties Aura"]);
        expect(stolenAbilities).toEqual(["Bitter Experience"]);
    });

    test("carries the authoritative turn-start Web movement lock", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([unitState({ id: "webbed", webMovementLocked: true })]),
        );

        const properties = state.units.find((unit) => unit.properties.id === "webbed")?.properties;
        const webMovementLocked = (
            properties as typeof properties & {
                web_movement_locked?: boolean;
            }
        )?.web_movement_locked;
        expect(webMovementLocked).toBe(true);
    });

    test("syncs Web lock changes onto a live unit without rebuilding the board", () => {
        const snapshotProperties = (webMovementLocked: boolean) =>
            authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: "webbed-flyer",
                        name: "Griffin",
                        creatureId: CreatureVals.GRIFFIN,
                        webMovementLocked,
                    }),
                ]),
            ).units[0]!.properties;
        const initialProperties = snapshotProperties(false);
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                initialProperties,
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );

        // Same-signature and skip-rebuild snapshots both take this non-destructive reconciliation path.
        expect(liveUnit.isWebMovementLocked()).toBe(false);
        expect(liveUnit.canMove()).toBe(true);
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(true))).toBe(true);
        expect(liveUnit.isWebMovementLocked()).toBe(true);
        expect(liveUnit.canMove()).toBe(false);

        // The next activation snapshot can authoritatively clear the lock without recreating the unit.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(false))).toBe(true);
        expect(liveUnit.isWebMovementLocked()).toBe(false);
        expect(liveUnit.canMove()).toBe(true);
    });

    test("syncs authoritative movement (Quagmire-class steps changes) without rebuilding the unit", () => {
        const snapshotProperties = (steps: number) =>
            authoritativeSnapshotToSandboxSceneState({
                ...placementSnapshot([
                    unitState({
                        id: "quagmired-wolf",
                        name: "Wolf",
                        creatureId: CreatureVals.WOLF,
                        statModsAuthoritative: true,
                        steps,
                        stepsMod: 0,
                        armorMod: 0,
                        attackMod: 0,
                    }),
                ]),
                fightStarted: true,
            }).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(3.7),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );
        // Steps are a PURE fractional budget since common 640736b — no rounding, ever.
        expect(liveUnit.getSteps()).toBe(3.7);

        // The live case (game 7a2b509d): Quagmire cut the Wolf's steps server-side (3.7 -> 2.8) but the
        // animation-preserving snapshot paths never carried movement, so the client kept previewing
        // wider attacks than the server accepted. The reconcile must land the authoritative steps in place.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(2.8))).toBe(true);
        expect(liveUnit.getSteps()).toBe(2.8);

        // Idempotent: an unchanged snapshot must not report churn.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(2.8))).toBe(false);
    });

    test("syncs zero luck when Misfortune lands on a unit with Luck Blessing", () => {
        const snapshotProperties = (luck: number, misfortune = false) =>
            authoritativeSnapshotToSandboxSceneState({
                ...placementSnapshot([
                    unitState({
                        luck,
                        buffs: ["Luck Blessing"],
                        buffLaps: [15],
                        debuffs: misfortune ? ["Misfortune"] : [],
                        debuffLaps: misfortune ? [2] : [],
                    }),
                ]),
                fightStarted: true,
            }).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(6),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );
        expect(liveUnit.getLuck()).toBe(6);

        const cursed = snapshotProperties(0, true);
        expect(applyRankedUnitSnapshotStats(liveUnit, cursed)).toBe(true);
        liveUnit.adjustBaseStats(true, 1, 0, 0, 0, 0, 0, 1);
        expect(liveUnit.getLuck()).toBe(0);
        expect(liveUnit.getUnitProperties()).toMatchObject({
            luck: 0,
            luck_mod: 0,
            applied_buffs: ["Luck Blessing"],
            applied_debuffs: ["Misfortune"],
        });
        expect(applyRankedUnitSnapshotStats(liveUnit, cursed)).toBe(false);

        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(6))).toBe(true);
        expect(liveUnit.getLuck()).toBe(6);
    });

    test("presents authoritative luck at Misfortune's replay impact for each actual recipient", () => {
        const stateFor = (...units: AuthoritativeUnitState[]) =>
            authoritativeSnapshotToSandboxSceneState({ ...placementSnapshot(units), fightStarted: true });
        const target = unitState({ id: "target", luck: 6, buffs: ["Luck Blessing"], buffLaps: [15] });
        const caster = unitState({ id: "caster", team: TeamVals.RIGHT, luck: 2 });
        const resisted = unitState({ id: "resisted", luck: 4 });
        const effectFactory = new EffectFactory();
        const gridSettings = new GridSettings(16, 1600, 0, 1600, 0, 0, 0);
        const abilityFactory = new AbilityFactory(effectFactory);
        const units = new Map(
            stateFor(target, caster, resisted).units.map(({ properties }) => [
                properties.id,
                RenderableUnit.fromBase(
                    Unit.createUnit(
                        properties,
                        gridSettings,
                        properties.team,
                        UnitVals.CREATURE,
                        abilityFactory,
                        effectFactory,
                        false,
                    ),
                    undefined as never,
                ),
            ]),
        );
        const luckyTarget = units.get(target.id)!;
        const scene = Object.assign(Object.create(RankedPlayScene.prototype), {
            unitsHolder: { getAllUnits: () => units },
            refreshUnits: () => undefined,
            sc_selectedUnitProperties: luckyTarget.getUnitProperties(),
        }) as { onReplaySpellImpact(record: SandboxReplayActionRecord): void };
        const record: SandboxReplayActionRecord = {
            action: { type: "cast_spell", casterId: caster.id, targetId: target.id, spellName: "Misfortune" },
            sequence: 2,
            clientTimeMs: 0,
            events: [
                {
                    type: "effects_applied",
                    applications: [
                        { unitId: target.id, name: "Misfortune", kind: "debuff", laps: 3 },
                        { unitId: caster.id, name: "Misfortune", kind: "debuff", laps: 3 },
                        { unitId: resisted.id, name: "Misfortune", kind: "debuff", resisted: true },
                    ],
                },
            ],
            stateAfter: stateFor(
                { ...target, luck: 0, debuffs: ["Misfortune"], debuffLaps: [3] },
                { ...caster, luck: -10, debuffs: ["Misfortune"], debuffLaps: [3] },
                { ...resisted, luck: 5 },
            ),
        };

        scene.onReplaySpellImpact({ ...record, stateAfter: stateFor(target, caster, resisted) });
        expect(luckyTarget.getLuck()).toBe(6);
        expect(luckyTarget.getUnitProperties().applied_debuffs).not.toContain("Misfortune");

        scene.onReplaySpellImpact(record);
        expect(luckyTarget.getLuck()).toBe(0);
        expect(luckyTarget.getUnitProperties().applied_debuffs).toContain("Misfortune");
        expect(units.get(caster.id)?.getLuck()).toBe(-10);
        expect(units.get(resisted.id)?.getLuck()).toBe(4);
    });

    test("syncs authoritative base armor (Bitter Experience gains) without rebuilding the unit", () => {
        const snapshotProperties = (baseArmor: number) =>
            authoritativeSnapshotToSandboxSceneState({
                ...placementSnapshot([
                    unitState({
                        id: "seasoned-peasant",
                        statModsAuthoritative: true,
                        armorMod: 0,
                        attackMod: 0,
                        baseArmor,
                        baseAttack: 5,
                    }),
                ]),
                fightStarted: true,
            }).units[0]!.properties;
        // The hydrate must land the wire value AND flag it, or adjustBaseStats re-derives the config base.
        const hydrated = snapshotProperties(7);
        expect(hydrated.base_armor).toBe(7);
        expect(hydrated.base_armor_authoritative).toBe(true);
        expect(hydrated.base_attack_authoritative).toBe(true);

        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(7),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );
        expect(liveUnit.getUnitProperties().base_armor).toBe(7);

        // The live report: a Peasant stack losing members gains +1 base armor per death server-side
        // (Bitter Experience), but the animation-preserving snapshot paths never carried base stats, so
        // the sidebar showed the config armor for the whole fight. The reconcile lands the gain in place.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(8))).toBe(true);
        expect(liveUnit.getUnitProperties().base_armor).toBe(8);
        expect(liveUnit.getArmor()).toBe(8);

        // Idempotent: an unchanged snapshot must not report churn.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(8))).toBe(false);
    });

    test("hydrates and updates Bitter Experience stacks without rebuilding the unit", () => {
        const snapshotProperties = (stacks?: number) =>
            authoritativeSnapshotToSandboxSceneState({
                ...placementSnapshot([unitState({ bitterExperienceStacks: stacks })]),
                fightStarted: true,
            }).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(0),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );
        expect(liveUnit.getUnitProperties().bitter_experience_stacks).toBe(0);
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(3))).toBe(true);
        expect(liveUnit.getUnitProperties().bitter_experience_stacks).toBe(3);
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(3))).toBe(false);
        expect(snapshotProperties(3).bitter_experience_stacks).toBe(3);
        expect(snapshotProperties().bitter_experience_stacks).toBeUndefined();
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties())).toBe(false);
        expect(liveUnit.getUnitProperties().bitter_experience_stacks).toBe(3);
    });

    test("syncs Dulling Defense into the ranked debuff display without rebuilding the unit", () => {
        const snapshotProperties = (totalReduced?: number) =>
            authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: "dulled-attacker",
                        debuffs: totalReduced === undefined ? [] : ["Dulling Defense"],
                        debuffLaps: totalReduced === undefined ? [] : [15],
                        debuffDescriptions:
                            totalReduced === undefined
                                ? []
                                : [`Base attack permanently reduced by {} by Dulling Defense.;${totalReduced};`],
                    }),
                ]),
            ).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );

        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(2))).toBe(true);
        expect(liveUnit.getUnitProperties().applied_debuffs).toEqual(["Dulling Defense"]);
        expect(liveUnit.getUnitProperties().applied_debuffs_laps).toEqual([15]);
        expect(liveUnit.getUnitProperties().applied_debuffs_descriptions).toEqual([
            "Base attack permanently reduced by {} by Dulling Defense.;2;",
        ]);
        expect(liveUnit.getUnitProperties().applied_debuffs_powers).toEqual([0]);
        expect(
            PixiScene.prototype.getUnitVisibleImpact(liveUnit.getUnitProperties()).debuffs[0]?.baseAttackReduction,
        ).toBe(2);

        // Repeated triggers replace the row's accumulated value rather than duplicating it.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(4.5))).toBe(true);
        expect(liveUnit.getUnitProperties().applied_debuffs).toEqual(["Dulling Defense"]);
        expect(liveUnit.getUnitProperties().applied_debuffs_descriptions).toEqual([
            "Base attack permanently reduced by {} by Dulling Defense.;4.5;",
        ]);
        expect(
            PixiScene.prototype.getUnitVisibleImpact(liveUnit.getUnitProperties()).debuffs[0]?.baseAttackReduction,
        ).toBe(4.5);

        // The same non-destructive path must remove effects absent from a later authoritative snapshot.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties())).toBe(true);
        expect(liveUnit.getUnitProperties().applied_debuffs).toEqual([]);
        expect(liveUnit.getUnitProperties().applied_debuffs_laps).toEqual([]);
        expect(liveUnit.getUnitProperties().applied_debuffs_descriptions).toEqual([]);
        expect(liveUnit.getUnitProperties().applied_debuffs_powers).toEqual([]);
        expect(PixiScene.prototype.getUnitVisibleImpact(liveUnit.getUnitProperties()).debuffs).toEqual([]);
    });

    test("syncs the accumulated Miner armor loss into the ranked debuff display", () => {
        const snapshotProperties = (totalMined?: number) =>
            authoritativeSnapshotToSandboxSceneState(
                placementSnapshot([
                    unitState({
                        id: "mined-defender",
                        debuffs: totalMined === undefined ? [] : ["Miner"],
                        debuffLaps: totalMined === undefined ? [] : [15],
                        debuffDescriptions:
                            totalMined === undefined ? [] : [`Base armor permanently reduced by {}.;${totalMined};`],
                    }),
                ]),
            ).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );

        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(0.6))).toBe(true);
        expect(liveUnit.getUnitProperties().applied_debuffs).toEqual(["Miner"]);
        expect(liveUnit.getUnitProperties().applied_debuffs_laps).toEqual([15]);
        expect(liveUnit.getUnitProperties().applied_debuffs_descriptions).toEqual([
            "Base armor permanently reduced by {}.;0.6;",
        ]);

        // Repeated hits update the one authoritative row instead of accumulating duplicate icons.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(1.2))).toBe(true);
        expect(liveUnit.getUnitProperties().applied_debuffs).toEqual(["Miner"]);
        expect(liveUnit.getUnitProperties().applied_debuffs_descriptions).toEqual([
            "Base armor permanently reduced by {}.;1.2;",
        ]);
    });

    test("preserves Amulet resistance when ranked and replay buffs are hydrated as display state", () => {
        const properties = authoritativeSnapshotToSandboxSceneState({
            ...placementSnapshot([
                unitState({
                    buffs: ["Amulet of Resolve"],
                    buffLaps: [15],
                    buffDescriptions: ["Artifact. Increases status and mind resistance by 25%.;25;"],
                }),
            ]),
            fightStarted: true,
        }).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const unit = RenderableUnit.fromBase(
            Unit.createUnit(
                properties,
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );

        expect(unit.getBuff("Amulet of Resolve")).toBeUndefined();
        expect(properties.applied_buffs_powers).toEqual([0]);
        expect(unit.getStatusResist()).toBe(25);
        expect(unit.getMindResist()).toBe(25);
        expect(unit.getPhysicalAoeDamageMultiplier()).toBe(0.75);
    });

    test("syncs authoritative rune attack and armor modifiers without rebuilding the ranked unit", () => {
        const snapshotProperties = (attackMod: number, armorMod: number, runeStacks = 0) =>
            authoritativeSnapshotToSandboxSceneState({
                ...placementSnapshot([
                    unitState({
                        id: "enchanted-arbalester",
                        name: "Arbalester",
                        creatureId: CreatureVals.ARBALESTER,
                        attackMod,
                        armorMod,
                        statModsAuthoritative: true,
                        buffs: runeStacks ? ["Weapon Rune", "Armor Rune"] : [],
                        buffLaps: runeStacks ? [15, 15] : [],
                        buffDescriptions: runeStacks ? [`+{} attack;${runeStacks};`, `+{} armor;${runeStacks};`] : [],
                    }),
                ]),
                fightStarted: true,
            }).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                snapshotProperties(0.92, 0),
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );
        const attackBefore = liveUnit.getAttack();
        const armorBefore = liveUnit.getArmor();

        // Exact shape of the reported ranked match after its third successful rune: the server's modifier
        // advanced by three and the display description independently carries the same running total.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(3.92, 3, 3))).toBe(true);
        expect(liveUnit.getUnitProperties()).toMatchObject({
            attack_mod: 3.92,
            attack_mod_authoritative: true,
            armor_mod: 3,
            armor_mod_authoritative: true,
            applied_buffs: ["Weapon Rune", "Armor Rune"],
        });
        expect(liveUnit.getAttack()).toBeCloseTo(attackBefore + 3);
        expect(liveUnit.getArmor()).toBeCloseTo(armorBefore + 3);

        // Re-applying the same authoritative snapshot is a no-op, preserving the persistent sprite.
        expect(applyRankedUnitSnapshotStats(liveUnit, snapshotProperties(3.92, 3, 3))).toBe(false);
    });

    test("detects authoritative ability and remaining-spell changes before a skip-rebuild is cached", () => {
        const initialProperties = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({ id: "queen", name: "Arachna Queen", creatureId: CreatureVals.ARACHNA_QUEEN }),
            ]),
        ).units[0]!.properties;
        const grantedProperties = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "queen",
                    name: "Arachna Queen",
                    creatureId: CreatureVals.ARACHNA_QUEEN,
                    abilities: [...initialProperties.abilities, "Book of Healing"],
                    spellEntries: ["Life:Heal", "Life:Spiritual Armor", "Life:Spiritual Armor"],
                    spellEntriesAuthoritative: true,
                }),
            ]),
        ).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const liveUnit = RenderableUnit.fromBase(
            Unit.createUnit(
                initialProperties,
                new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effectFactory),
                effectFactory,
                false,
            ),
            undefined as never,
        );

        expect(rankedUnitMechanicsMatch(liveUnit, initialProperties)).toBe(true);
        expect(
            rankedUnitMechanicsMatch(liveUnit, {
                ...initialProperties,
                stolen_abilities: ["Predatory Assimilation"],
            }),
        ).toBe(false);
        expect(
            rankedUnitMechanicsMatch(liveUnit, {
                ...initialProperties,
                spells: ["Life:Heal"],
            }),
        ).toBe(false);
        expect(rankedUnitMechanicsMatch(liveUnit, grantedProperties)).toBe(false);
    });

    test("keeps an authoritative spent stolen direct spell empty when rebuilding the Queen", () => {
        const properties = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({
                    id: "spent-spell-queen",
                    name: "Arachna Queen",
                    creatureId: CreatureVals.ARACHNA_QUEEN,
                    abilities: ["Web Aura", "Infest", "Predatory Assimilation", "Wind Flow"],
                    spellEntries: [],
                    spellEntriesAuthoritative: true,
                }),
            ]),
        ).units[0]!.properties;
        const effectFactory = new EffectFactory();
        const rebuilt = Unit.createUnit(
            properties,
            new GridSettings(16, 1600, 0, 1600, 0, 0, 0),
            TeamVals.LEFT,
            UnitVals.CREATURE,
            new AbilityFactory(effectFactory),
            effectFactory,
            false,
        );

        expect(properties.spell_entries_authoritative).toBe(true);
        expect(rebuilt.hasAbilityActive("Wind Flow")).toBe(true);
        expect(rebuilt.hasSpellRemaining("Wind Flow")).toBe(false);
        expect(rebuilt.getUnitProperties().spells).toEqual([]);
    });

    test("renders a redacted opponent placement unit as a live 1-stack silhouette, not a corpse", () => {
        // The server hides the opponent's live stack size during simultaneous placement by sending
        // amountAlive = 0. The client shows the opponent's roster as ghost silhouettes on their edge, so it
        // must NOT treat that 0 as dead — cleanupDeadUnits() reaps amountAlive<=0 units WITH a death
        // animation every tick, which was the "opponent army getting killed on the edge every second" bug.
        const state = authoritativeSnapshotToSandboxSceneState(
            placementSnapshot([
                unitState({ id: "own", team: TeamVals.LEFT, name: "Peasant", creatureId: CreatureVals.PEASANT }),
                unitState({
                    id: "op",
                    team: TeamVals.RIGHT,
                    name: "Orc",
                    creatureId: CreatureVals.ORC,
                    placed: true,
                    cells: [{ x: 9, y: 13 }],
                    baseCell: { x: 9, y: 13 },
                    amountAlive: 0, // server-redacted stack size
                }),
            ]),
            { hideOpponentPlacements: true },
        );

        const op = state.units.find((unit) => unit.properties.id === "op");
        expect(op).toMatchObject({ placed: false, cells: [] });
        expect(op?.properties.amount_alive).toBeGreaterThanOrEqual(1);
    });

    test("keeps real opponent placement once fight starts", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            {
                ...placementSnapshot([
                    unitState({
                        id: "known-op",
                        team: TeamVals.RIGHT,
                        name: "Orc",
                        creatureId: CreatureVals.ORC,
                        placed: true,
                        cells: [{ x: 9, y: 13 }],
                        baseCell: { x: 9, y: 13 },
                    }),
                ]),
                phase: 2,
                fightStarted: true,
                currentLap: 1,
            },
            { hideOpponentPlacements: true },
        );

        expect(state.units).toHaveLength(1);
        expect(state.units[0]).toMatchObject({
            team: TeamVals.RIGHT,
            placed: true,
            cells: [{ x: 9, y: 13 }],
            baseCell: { x: 9, y: 13 },
        });
    });

    test("computes ranked HP damage for partially wounded stacks", () => {
        const state = authoritativeSnapshotToSandboxSceneState({
            ...placementSnapshot([
                unitState({ id: "healthy", amountAlive: 10, amountDied: 0, hp: 10, maxHp: 10 }),
                unitState({ id: "wounded", amountAlive: 10, amountDied: 0, hp: 4, maxHp: 10 }),
                unitState({ id: "losses", amountAlive: 8, amountDied: 2, hp: 3, maxHp: 10 }),
            ]),
            phase: 2,
            fightStarted: true,
            currentLap: 1,
        });

        const byId = new Map(state.units.map((unit) => [unit.properties.id, unit]));
        const healthy = byId.get("healthy")!;
        const wounded = byId.get("wounded")!;
        const losses = byId.get("losses")!;

        expect(rankedUnitStartAmount(healthy)).toBe(10);
        expect(rankedUnitStartHealth(healthy)).toBe(100);
        expect(rankedUnitAliveHealth(healthy)).toBe(100);
        expect(rankedUnitStartHealth(wounded) - rankedUnitAliveHealth(wounded)).toBe(6);
        expect(rankedUnitStartHealth(losses) - rankedUnitAliveHealth(losses)).toBe(27);
    });
});

describe("revealed opponent roster row", () => {
    // Real board geometry: 16 cells, x in [-1024, 1024], y in [0, 2048], step 128.
    const MIN_X = GridConstants.MIN_X;
    const MAX_X = GridConstants.MAX_X;

    // The five shipped shapes these layouts have to serve. Only the squares exist in the catalog today;
    // the rectangles are the shapes the layout must not collapse back into a square.
    const SMALL = { width: 1, height: 1 };
    const LARGE = { width: 2, height: 2 };
    const WIDE = { width: 2, height: 1 };
    const TALL = { width: 1, height: 2 };
    /** Cell sets, not cell lists: every one of these layouts is consumed as an unordered footprint. */
    const cellSet = (cells: { x: number; y: number }[]): string[] => cells.map((cell) => `${cell.x}:${cell.y}`).sort();

    test("centres revealed opponents on the front cells of the right placement zone", () => {
        const footprints = centeredPlacementLineCells([SMALL, SMALL, SMALL, SMALL, SMALL, LARGE], 1, 14, 12, true);
        const occupiedXs = footprints.flat().map((cell) => cell.x);

        expect(Math.min(...occupiedXs)).toBe(2);
        expect(Math.max(...occupiedXs)).toBe(13);
        expect(footprints.slice(0, 5).every((cells) => cells.length === 1 && cells[0].y === 12)).toBe(true);
        expect(cellSet(footprints[5])).toEqual(
            cellSet([
                { x: 12, y: 12 },
                { x: 13, y: 12 },
                { x: 12, y: 13 },
                { x: 13, y: 13 },
            ]),
        );
    });

    test("centres the full red army vertically inside its baseline right-side zone", () => {
        const footprints = centeredPlacementColumnCells([SMALL, SMALL, SMALL, SMALL, SMALL, LARGE], 1, 14, 12, true);
        const occupied = footprints.flat();

        expect(footprints.slice(0, 5).map((cells) => cells[0])).toEqual([
            { x: 12, y: 2 },
            { x: 12, y: 4 },
            { x: 12, y: 6 },
            { x: 12, y: 8 },
            { x: 12, y: 10 },
        ]);
        expect(cellSet(footprints[5])).toEqual(
            cellSet([
                { x: 12, y: 12 },
                { x: 13, y: 12 },
                { x: 12, y: 13 },
                { x: 13, y: 13 },
            ]),
        );
        expect(occupied.every((cell) => cell.x >= 12 && cell.x <= 14 && cell.y >= 1 && cell.y <= 14)).toBe(true);
    });

    test("mirrors large creatures inward from the green zone's front column", () => {
        expect(cellSet(centeredPlacementColumnCells([LARGE], 1, 14, 3, false)[0])).toEqual(
            cellSet([
                { x: 2, y: 7 },
                { x: 3, y: 7 },
                { x: 2, y: 8 },
                { x: 3, y: 8 },
            ]),
        );
    });

    test("mirrors a large creature away from the battlefield for the left zone", () => {
        expect(cellSet(centeredPlacementLineCells([LARGE], 1, 14, 3, false)[0])).toEqual(
            cellSet([
                { x: 7, y: 2 },
                { x: 8, y: 2 },
                { x: 7, y: 3 },
                { x: 8, y: 3 },
            ]),
        );
    });

    test("lays a 2x1 out two cells wide and one row tall, on the front row itself", () => {
        // The old layout keyed the row offset off the WIDTH, so a wide-but-short body was pushed a row
        // back and reserved a row it does not occupy. Its front edge belongs on the front row like a 1x1's.
        expect(cellSet(centeredPlacementLineCells([WIDE], 1, 14, 3, false)[0])).toEqual(
            cellSet([
                { x: 7, y: 3 },
                { x: 8, y: 3 },
            ]),
        );
        expect(cellSet(centeredPlacementLineCells([WIDE], 1, 14, 12, true)[0])).toEqual(
            cellSet([
                { x: 7, y: 12 },
                { x: 8, y: 12 },
            ]),
        );
    });

    test("lays a 1x2 out one cell wide and two rows deep, away from the battlefield", () => {
        expect(cellSet(centeredPlacementLineCells([TALL], 1, 14, 3, false)[0])).toEqual(
            cellSet([
                { x: 7, y: 2 },
                { x: 7, y: 3 },
            ]),
        );
        expect(cellSet(centeredPlacementLineCells([TALL], 1, 14, 12, true)[0])).toEqual(
            cellSet([
                { x: 7, y: 12 },
                { x: 7, y: 13 },
            ]),
        );
    });

    test("advances the line cursor by each unit's own width, so rectangles never overlap", () => {
        const footprints = centeredPlacementLineCells([WIDE, SMALL, WIDE], 1, 14, 3, false);
        const keys = footprints.flat().map((cell) => `${cell.x}:${cell.y}`);

        expect(footprints.map((cells) => cells.length)).toEqual([2, 1, 2]);
        expect(new Set(keys).size).toBe(keys.length);
    });

    test("advances the column cursor by each unit's own height, so rectangles never overlap", () => {
        const footprints = centeredPlacementColumnCells([TALL, SMALL, TALL], 1, 14, 12, true);
        const keys = footprints.flat().map((cell) => `${cell.x}:${cell.y}`);

        expect(footprints.map((cells) => cells.length)).toEqual([2, 1, 2]);
        expect(new Set(keys).size).toBe(keys.length);
    });

    test("shrinks the silhouettes only once the slots get tighter than a large unit", () => {
        expect(revealedOpponentRowScale(6)).toBe(0.85);
        expect(revealedOpponentRowScale(1)).toBe(0.85);
        expect(revealedOpponentRowScale(10)).toBeLessThan(0.85);
        expect(revealedOpponentRowScale(50)).toBeGreaterThanOrEqual(0.55);

        // The point of shrinking: a 2x2 silhouette must still fit its slot.
        for (const total of [6, 8, 10, 12]) {
            const slot = (MAX_X - MIN_X) / total;
            expect(256 * revealedOpponentRowScale(total)).toBeLessThanOrEqual(slot + 1);
        }
    });
});

describe("ranked multi-hit scene log", () => {
    // Berserker's Double Punch: the authoritative journal carries ONE unit_attacked event whose
    // damage.amount (11) is the SUM of both strikes, with the per-strike breakdown in hits[]. Ranked
    // must report the two strikes it animated, not a single 11-damage hit.
    const doublePunch = {
        amount: 11,
        hits: [
            { amount: 7, unitsDied: 0 },
            { amount: 4, unitsDied: 1 },
        ],
    } as never;

    test("logs one line per landed strike, with that strike's own damage and kills", () => {
        expect(multiHitSceneLogLines(doublePunch, "Berserker", "Peasant", "⚔️", "🟢")).toEqual([
            "🟢 Berserker ⚔️ Peasant (7)",
            "🟢 Berserker ⚔️ Peasant (4) 💀 1",
        ]);
    });

    test("omits the team flag when the attacker has none", () => {
        expect(multiHitSceneLogLines(doublePunch, "Berserker", "Peasant", "⚔️", "")).toEqual([
            "Berserker ⚔️ Peasant (7)",
            "Berserker ⚔️ Peasant (4) 💀 1",
        ]);
    });

    test("leaves single-hit, dodged and splash attacks to the existing lines", () => {
        const singleHit = { amount: 7, hits: [{ amount: 7, unitsDied: 0 }] } as never;
        const dodged = { ...(doublePunch as object), missed: true } as never;
        const splashed = {
            ...(doublePunch as object),
            splash: [{ unitId: "a", amount: 3, unitsDied: 0 }],
        } as never;

        expect(multiHitSceneLogLines(singleHit, "Peasant", "Orc", "⚔️", "🟢")).toEqual([]);
        expect(multiHitSceneLogLines(dodged, "Berserker", "Peasant", "⚔️", "🟢")).toEqual([]);
        expect(multiHitSceneLogLines(splashed, "Cyclops", "Peasant", "🏹💥", "🟢")).toEqual([]);
        expect(multiHitSceneLogLines(undefined, "Peasant", "Orc", "⚔️", "🟢")).toEqual([]);
    });

    test("logs a landed second punch even when it deals zero damage", () => {
        const secondAbsorbed = {
            amount: 7,
            hits: [
                { amount: 7, unitsDied: 0 },
                { amount: 0, unitsDied: 0 },
            ],
        } as never;

        expect(multiHitSceneLogLines(secondAbsorbed, "Berserker", "Peasant", "⚔️", "🟢")).toEqual([
            "🟢 Berserker ⚔️ Peasant (7)",
            "🟢 Berserker ⚔️ Peasant (0)",
        ]);
    });

    test("logs the missed opening punch separately from the landed follow-up", () => {
        const damage = {
            amount: 7,
            hits: [
                { amount: 0, unitsDied: 0, missed: true },
                { amount: 7, unitsDied: 1 },
            ],
        } as never;

        expect(multiHitSceneLogLines(damage, "Berserker", "Peasant", "⚔️", "🟢")).toEqual([
            "🟢 Berserker misses ⚔️ on Peasant",
            "🟢 Berserker ⚔️ Peasant (7) 💀 1",
        ]);
    });

    test("logs both punches when Flesh Shield absorbs all primary damage", () => {
        const attack: Extract<GameEvent, { type: "unit_attacked" }> = {
            type: "unit_attacked",
            attackType: "melee",
            attackerId: "berserker",
            targetId: "leprechaun",
            unitIdsDied: [],
            animations: [],
            damage: {
                amount: 0,
                render: true,
                unitId: "leprechaun",
                unitPosition: { x: 2, y: 3 },
                unitIsSmall: true,
                hits: [
                    { amount: 0, unitsDied: 0 },
                    { amount: 0, unitsDied: 0 },
                ],
                secondary: [
                    {
                        source: "flesh_shield",
                        unitId: "abomination",
                        position: { x: 2, y: 1 },
                        amount: 239,
                        unitsDied: 0,
                    },
                ],
            },
        };
        const unitNames = new Map([
            ["berserker", "Berserker"],
            ["leprechaun", "Leprechaun"],
            ["abomination", "Abomination"],
        ]);

        expect([
            ...multiHitSceneLogLines(attack.damage, "Berserker", "Leprechaun", "⚔️", "🔴"),
            ...rankedSecondarySceneLogLines(attack, unitNames, () => "🟢"),
        ]).toEqual([
            "🔴 Berserker ⚔️ Leprechaun (0)",
            "🔴 Berserker ⚔️ Leprechaun (0)",
            "🟢 Abomination absorbed (239) with Flesh Shield",
        ]);
    });
});

describe("ranked spell secondary-damage scene log", () => {
    const spellEvent = {
        type: "spell_cast",
        casterId: "mage",
        spellName: "Lightning Strike",
        targetId: "target",
        unitIdsDied: ["mage"],
        animations: [],
        damaged: [
            {
                unitId: "target",
                position: { x: 1, y: 2 },
                amount: 70,
                unitsDied: 0,
            },
            {
                unitId: "mage",
                position: { x: 3, y: 4 },
                amount: 570,
                unitsDied: 1,
                rebounded: true,
            },
        ],
        secondary: [
            {
                source: "flesh_shield",
                unitId: "shield",
                position: { x: 5, y: 6 },
                amount: 500,
                unitsDied: 0,
            },
        ],
    } as unknown as GameEvent;
    const names = new Map([
        ["mage", "Battle Mage"],
        ["target", "Satyr"],
        ["shield", "Abomination"],
    ]);

    test("does not roll a Magic Mirror rebound into the cast's primary total", () => {
        expect(rankedSpellPrimaryDamageSummary(spellEvent)).toEqual({
            total: 70,
            unitsDied: 0,
            unitCount: 1,
        });
    });

    test("reports Flesh Shield and Magic Mirror as separate authoritative follow-ups", () => {
        expect(rankedSecondarySceneLogLines(spellEvent, names, () => "🟢")).toEqual([
            "🟢 Abomination absorbed (500) with Flesh Shield",
            "🟢 Battle Mage received (570) from Magic Mirror rebound 💀 1",
        ]);
    });

    test("a Water Shield break names the shield owner AND the striker", () => {
        const attackEvent = {
            type: "unit_attacked",
            attackType: "melee",
            attackerId: "orc",
            targetId: "mermaid",
            unitIdsDied: [],
            animations: [],
            damage: {
                amount: 0,
                secondary: [
                    {
                        source: "water_shield",
                        unitId: "mermaid",
                        position: { x: 5, y: 6 },
                        amount: 44,
                        unitsDied: 0,
                    },
                ],
            },
        } as unknown as GameEvent;
        const shieldNames = new Map([
            ["orc", "Orc"],
            ["mermaid", "Mermaid"],
        ]);
        expect(rankedSecondarySceneLogLines(attackEvent, shieldNames, () => "🔴")).toEqual([
            "🔴 Mermaid's Water Shield absorbs Orc's hit and breaks",
        ]);
    });

    test("Ember Covenant reports blocked damage without claiming the recipient was hurt", () => {
        const event = {
            type: "unit_attacked",
            damage: {
                amount: 0,
                secondary: [{ source: "ember_covenant", unitId: "hydra", amount: 44, unitsDied: 0 }],
            },
        } as unknown as GameEvent;
        expect(rankedSecondarySceneLogLines(event, new Map([["hydra", "Hydra"]]))).toEqual([
            "Hydra's Ember Covenant absorbed (44)",
        ]);
    });

    test("a Lightning Spin off a barrel strike logs each enemy it caught", () => {
        // The spin's unit hits ride the first obstacle_attacked of the action — a barrel has no attack payload.
        const obstacleEvent = {
            type: "obstacle_attacked",
            attackerId: "hydra",
            targetPosition: { x: -64, y: 256 },
            hitsBefore: 6,
            hitsAfter: 6,
            animations: [],
            unitIdsDied: ["goblin"],
            damage: {
                amount: 0,
                render: false,
                unitPosition: { x: 0, y: 0 },
                unitIsSmall: true,
                secondary: [
                    { source: "lightning_spin", unitId: "goblin", position: { x: 1, y: 2 }, amount: 30, unitsDied: 3 },
                    { source: "lightning_spin", unitId: "orc", position: { x: 3, y: 2 }, amount: 25, unitsDied: 0 },
                ],
            },
        } as unknown as GameEvent;
        const spinNames = new Map([
            ["hydra", "Hydra"],
            ["goblin", "Goblin"],
            ["orc", "Orc"],
        ]);
        expect(rankedSecondarySceneLogLines(obstacleEvent, spinNames, () => "🟢")).toEqual([
            "🟢 Goblin hit 30 by Lightning Spin 💀 3",
            "🟢 Orc hit 25 by Lightning Spin",
        ]);
    });
});

describe("ranked effects_applied scene log", () => {
    const names = new Map([
        ["healer", "Healer"],
        ["pikeman", "Pikeman"],
        ["squire", "Squire"],
        ["hyena", "Hyena"],
    ]);
    const flags = (unitId: string): string => (unitId === "hyena" ? "🔴" : "🟢");

    const massEvent = {
        type: "effects_applied",
        applications: [
            { unitId: "pikeman", name: "Mass Riot", kind: "buff", laps: 3 },
            { unitId: "squire", name: "Mass Riot", kind: "buff", laps: 3 },
            { unitId: "hyena", name: "Quagmire", kind: "debuff", laps: 2 },
            { unitId: "hyena", name: "Stun", kind: "effect", laps: 1 },
            { unitId: "hyena", name: "Misfortune", kind: "debuff", resisted: true },
        ],
    } as unknown as Parameters<typeof effectsAppliedSceneLogLines>[0];

    test("names EVERY recipient of a mass cast, on-hit riders and resists, each with its own flag", () => {
        expect(effectsAppliedSceneLogLines(massEvent, names, flags)).toEqual([
            "🟢 Pikeman gains Mass Riot for 3 laps",
            "🟢 Squire gains Mass Riot for 3 laps",
            "🔴 Hyena suffers Quagmire for 2 laps",
            "🔴 Hyena got Stun for 1 lap",
            "🔴 Hyena resisted Misfortune",
        ]);
    });

    test("a whole-fight duration reads as permanent (no lap suffix)", () => {
        const permanent = {
            type: "effects_applied",
            applications: [{ unitId: "pikeman", name: "Dulling Defense", kind: "debuff", laps: 15 }],
        } as unknown as Parameters<typeof effectsAppliedSceneLogLines>[0];
        expect(effectsAppliedSceneLogLines(permanent, names, flags)).toEqual(["🟢 Pikeman suffers Dulling Defense"]);
    });

    test("skips the pair the cast line already narrates, keeps everything else", () => {
        const events = [
            { type: "spell_cast", casterId: "healer", spellName: "Quagmire", targetId: "hyena" },
        ] as unknown as Parameters<typeof spellCastNarratedPairs>[0];
        const narrated = spellCastNarratedPairs(events);
        expect(narrated.has("hyena|Quagmire")).toBe(true);
        const lines = effectsAppliedSceneLogLines(massEvent, names, flags, narrated);
        expect(lines.some((line) => line.includes("suffers Quagmire"))).toBe(false);
        expect(lines.some((line) => line.includes("got Stun"))).toBe(true);
    });

    test("returns nothing for other event types", () => {
        const other = { type: "unit_waited", unitId: "pikeman", team: 2 } as unknown as Parameters<
            typeof effectsAppliedSceneLogLines
        >[0];
        expect(effectsAppliedSceneLogLines(other, names, flags)).toEqual([]);
    });

    test("names Madness and keeps resisted spells visible after the cast is narrated", () => {
        const event = {
            type: "effects_applied",
            applications: [
                { unitId: "trog", name: "Blindness", kind: "effect", resisted: true, resistedBy: "Madness" },
                { unitId: "trog", name: "Sadness", kind: "debuff", resisted: true, resistedBy: "Madness" },
                { unitId: "hyena", name: "Misfortune", kind: "debuff", resisted: true },
            ],
        } as const;
        const lines = effectsAppliedSceneLogLines(
            { ...event, applications: [...event.applications] },
            new Map([...names, ["trog", "Troglodyte"]]),
            flags,
            new Set(["trog|Sadness", "hyena|Misfortune"]),
        );
        expect(lines).toEqual([
            "🟢 Troglodyte resisted Blindness (Madness)",
            "🟢 Troglodyte resisted Sadness (Madness)",
            "🔴 Hyena resisted Misfortune",
        ]);
    });
});

describe("ranked rolled-cast outcome lines", () => {
    const names = new Map([
        ["smith", "Blacksmith"],
        ["arb", "Arbalester"],
    ]);
    const event = (spellName: string, outcomes: object[]): Parameters<typeof spellOutcomeSceneLogLines>[0] =>
        ({ type: "spell_cast", casterId: "smith", spellName, targetId: "arb", outcomes }) as unknown as Parameters<
            typeof spellOutcomeSceneLogLines
        >[0];

    test("weapon rune: enchant success carries the running total, failure says which enchant", () => {
        expect(
            spellOutcomeSceneLogLines(
                event("Weapon Rune", [{ unitId: "arb", outcome: "enchanted", amount: 2 }]),
                names,
                () => "🟢",
            ),
        ).toEqual(["🟢 Arbalester enchanted: +2 attack"]);
        expect(spellOutcomeSceneLogLines(event("Weapon Rune", [{ unitId: "arb", outcome: "failed" }]), names)).toEqual([
            "Arbalester's weapon enchant failed",
        ]);
        expect(spellOutcomeSceneLogLines(event("Armor Rune", [{ unitId: "arb", outcome: "failed" }]), names)).toEqual([
            "Arbalester's armor enchant failed",
        ]);
    });

    test("craft: grants, backfire and no-op all read like the engine's own lines", () => {
        expect(
            spellOutcomeSceneLogLines(
                event("Craft", [
                    { unitId: "arb", outcome: "double", grantedAbility: "Crafted Double Shot" },
                    { unitId: "smith", outcome: "nothing" },
                ]),
                names,
            ),
        ).toEqual(["Arbalester was crafted with Crafted Double Shot", "Blacksmith's craft found nothing to improve"]);
        expect(spellOutcomeSceneLogLines(event("Craft", [{ unitId: "arb", outcome: "stun" }]), names)).toEqual([
            "Arbalester's craft backfired — stunned",
        ]);
    });

    test("non-outcome casts contribute nothing", () => {
        expect(spellOutcomeSceneLogLines(event("Heal", []), names)).toEqual([]);
    });
});

describe("ranked ability-transfer scene log", () => {
    const transferEvent = (mode: "gifted" | "copied"): GameEvent =>
        ({
            type: "spell_cast",
            casterId: "troll",
            spellName: "Wild Regeneration",
            targetId: "ally",
            abilityTransfers: [
                {
                    abilityName: "Wild Regeneration",
                    fromUnitId: "troll",
                    toUnitId: "ally",
                    mode,
                },
            ],
        }) as GameEvent;

    test("restores sandbox's gifted/copied wording from the authoritative cast event", () => {
        expect(spellAbilityTransferSceneLogSuffix(transferEvent("gifted"))).toBe(" => gifted");
        expect(spellAbilityTransferSceneLogSuffix(transferEvent("copied"))).toBe(" => copied");
    });

    test("keeps older server events and unrelated events unchanged", () => {
        expect(
            spellAbilityTransferSceneLogSuffix({
                type: "spell_cast",
                casterId: "troll",
                spellName: "Wild Regeneration",
                targetId: "ally",
            } as GameEvent),
        ).toBe("");
        expect(spellAbilityTransferSceneLogSuffix({ type: "unit_waited", unitId: "ally" } as GameEvent)).toBe("");
    });
});

// Ranked and the sandbox build a cemetery through the SAME seeded generator, so the count is derived on
// both sides rather than restated on either. Sandbox.ts used to keep a Math.random() twin of that
// generator, which meant a ranked-side change left static games scattering the old number. Ranked rolls
// 9-12 from the game id.
describe("cemetery barrel count", () => {
    test("every board rolls a count inside the range, and derives exactly that many stones", () => {
        expect(SCATTERED_MOUNTAIN_MIN_COUNT).toBe(9);
        expect(SCATTERED_MOUNTAIN_MAX_COUNT).toBe(12);
        for (let i = 0; i < 200; i++) {
            const gameId = `cemetery-game-${i}`;
            const rolled = scatteredMountainCountForSeed(gameId);
            expect(rolled).toBeGreaterThanOrEqual(SCATTERED_MOUNTAIN_MIN_COUNT);
            expect(rolled).toBeLessThanOrEqual(SCATTERED_MOUNTAIN_MAX_COUNT);
            expect(scatteredMountainsForSeed(gameId).length).toBe(rolled);
        }
    });

    test("ranked boards roll every count from 9 through 12", () => {
        const seen = new Set<number>();
        for (let i = 0; i < 400; i++) {
            seen.add(scatteredMountainCountForSeed(`ranked-spread-${i}`));
        }
        expect([...seen].sort((a, b) => a - b)).toEqual([9, 10, 11, 12]);
    });

    test("even the largest roll fits the neutral band with room to spare", () => {
        expect(SCATTERED_MOUNTAIN_MAX_COUNT).toBeLessThanOrEqual(
            GridConstants.GRID_SIZE * SCATTERED_MOUNTAIN_BAND_ROWS,
        );
    });
});

/**
 * The server owns the board, so its stone list is installed verbatim — not used as a filter over what we
 * happened to derive.
 *
 * This was harmless while the barrel count was a compile-time 9 in every bundle: two sides could not
 * disagree about how many stones exist. The count is ROLLED per game now (9-12), and client and server pin
 * common independently and deploy separately, so a bundle from before the roll derives 9 against a server
 * board of 10-12 — and ~75% of game ids roll above 9. Every stone the old code failed to derive became an
 * invisible wall: the server refuses moves through it from its own matrix, while the client offers them and
 * draws no sprite. That is precisely the "invisible walls for everyone" failure the scattered-ranked work
 * was written to kill, so it must not be reachable by version skew either.
 */
describe("planScatteredMountainSync follows the server, not our own roll", () => {
    const packed = (cell: { x: number; y: number }) => cell.x * GridConstants.GRID_SIZE + cell.y;

    test("installs stones the local derivation never produced", () => {
        const gameId = "skew-guard-game";
        const derived = scatteredMountainsForSeed(gameId);
        const derivedKeys = new Set(derived.map((rock) => packed(rock.cell)));
        // Two cells in the neutral band that this seed did NOT roll — what a newer server would hold.
        const extra: number[] = [];
        for (let x = 6; x <= 9 && extra.length < 2; x++) {
            for (let y = 0; y < GridConstants.GRID_SIZE && extra.length < 2; y++) {
                const key = x * GridConstants.GRID_SIZE + y;
                if (!derivedKeys.has(key)) extra.push(key);
            }
        }
        expect(extra).toHaveLength(2);

        const serverStanding = [...derived.map((rock) => packed(rock.cell)), ...extra];
        const plan = planScatteredMountainSync(gameId, serverStanding, serverStanding.length);
        expect(plan).toBeDefined();
        const installed = new Set(plan!.standing.map((stone) => packed(stone)));
        for (const key of serverStanding) {
            expect(installed.has(key)).toBe(true);
        }
        // An undrawn stone still gets stable art rather than a missing sprite.
        for (const stone of plan!.standing) {
            expect(stone.variant).toBeGreaterThanOrEqual(0);
            expect(stone.variant).toBeLessThan(SCATTERED_MOUNTAIN_VARIANTS);
        }
    });

    test("a stone the server dropped is still reported destroyed so its collapse plays", () => {
        const gameId = "skew-guard-destroyed";
        const derived = scatteredMountainsForSeed(gameId);
        const survivors = derived.slice(1).map((rock) => packed(rock.cell));
        const plan = planScatteredMountainSync(gameId, survivors, survivors.length);
        expect(plan!.destroyed).toContainEqual({ x: derived[0].cell.x, y: derived[0].cell.y });
        expect(plan!.standing).toHaveLength(survivors.length);
    });
});

describe("planScatteredMountainSync", () => {
    const gameId = "36f05c02-d25a-4ea6-87ed-d852a333ae83";
    const layout = scatteredMountainsForSeed(gameId);
    const packed = (cell: { x: number; y: number }) => cell.x * GridConstants.GRID_SIZE + cell.y;

    test("no scattered state at all (older server / classic game) -> no plan", () => {
        expect(planScatteredMountainSync(gameId, undefined, undefined)).toBeUndefined();
        // A stray cells list without the count marker must not fabricate a scattered board either.
        expect(planScatteredMountainSync(gameId, [1, 2, 3], undefined)).toBeUndefined();
    });

    test("every seeded stone standing -> full layout with variants, nothing destroyed", () => {
        const plan = planScatteredMountainSync(
            gameId,
            layout.map((rock) => packed(rock.cell)),
            layout.length,
        );
        expect(plan?.destroyed).toEqual([]);
        expect(plan?.standing).toEqual(
            layout.map((rock) => ({ x: rock.cell.x, y: rock.cell.y, variant: rock.variant })),
        );
    });

    test("a mined stone lands in destroyed; the packing mirrors the server encoder", () => {
        const downed = layout[0];
        const plan = planScatteredMountainSync(
            gameId,
            layout.slice(1).map((rock) => packed(rock.cell)),
            layout.length - 1,
        );
        expect(plan?.destroyed).toEqual([{ x: downed.cell.x, y: downed.cell.y }]);
        expect(plan?.standing).toHaveLength(layout.length - 1);
        expect(plan?.standing.every((rock) => rock.x !== downed.cell.x || rock.y !== downed.cell.y)).toBe(true);
    });

    test("count 0 with no cells = scattered board with every stone destroyed", () => {
        const plan = planScatteredMountainSync(gameId, undefined, 0);
        expect(plan?.standing).toEqual([]);
        expect(plan?.destroyed).toHaveLength(layout.length);
    });
});

/**
 * A replay does NOT take the live snapshot path (applyAuthoritativeSnapshot, which syncs these flags onto
 * the units it finds): it converts each snapshot into a scene state and hydrates it, rebuilding every unit
 * from scratch. Anything the scene state drops is therefore invisible for the whole replayed fight — which
 * is what happened to the stun badge (Stun/Blindness are effects, and effects are not on the wire) and to
 * the Up Next order (frozen at the fight's opening queue, so its markers never lit either).
 */
describe("replay carries the turn-status state the icons are drawn from", () => {
    const fightSnapshot = (units: AuthoritativeUnitState[], upNext: string[] = []): AuthoritativeGameSnapshot => ({
        ...placementSnapshot(units),
        phase: 2,
        fightStarted: true,
        currentLap: 3,
        currentUnitId: units[0]?.id ?? "",
        upNext,
    });

    test("the waiting unit keeps its hourglass and the stunned unit keeps its stun", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            fightSnapshot([
                unitState({
                    id: "waiter",
                    placed: true,
                    baseCell: { x: 2, y: 2 },
                    cells: [{ x: 2, y: 2 }],
                    onHourglass: true,
                    hasHourglassed: true,
                }),
                unitState({
                    id: "stunned",
                    placed: true,
                    baseCell: { x: 4, y: 2 },
                    cells: [{ x: 4, y: 2 }],
                    skipping: true,
                }),
            ]),
        );

        const waiter = state.units.find((unit) => unit.properties.id === "waiter");
        expect(waiter?.onHourglass).toBe(true);
        expect(waiter?.hasHourglassed).toBe(true);
        expect(waiter?.skipping).toBeFalsy();

        const stunned = state.units.find((unit) => unit.properties.id === "stunned");
        expect(stunned?.skipping).toBe(true);
        expect(stunned?.onHourglass).toBe(false);
    });

    test("replay carries owned deployment barrels on every map, including cells outside the neutral band", () => {
        for (const gridType of [GridVals.NORMAL, GridVals.WATER_CENTER, GridVals.LAVA_CENTER, GridVals.BLOCK_CENTER]) {
            const barrels = [
                { team: TeamVals.LEFT, index: 0, cell: { x: 1, y: 2 } },
                { team: TeamVals.LEFT, index: 1, cell: { x: 4, y: 15 } },
            ];
            const state = authoritativeSnapshotToSandboxSceneState({
                ...fightSnapshot([]),
                gridType,
                artifactBarrels: barrels,
                artifactBarrelsCount: 2,
                scatteredStandingCells: [18, 79],
                scatteredStandingCount: 2,
            });
            expect(state.artifactBarrels).toEqual(barrels);
            expect(state.scatteredMountains?.map(({ x, y }) => ({ x, y }))).toEqual(
                barrels.map((barrel) => barrel.cell),
            );
        }
    });

    test("the turn queue travels with the snapshot, so Up Next follows the replayed moment", () => {
        const state = authoritativeSnapshotToSandboxSceneState(
            fightSnapshot(
                [
                    unitState({ id: "first", placed: true, baseCell: { x: 1, y: 1 }, cells: [{ x: 1, y: 1 }] }),
                    unitState({ id: "second", placed: true, baseCell: { x: 3, y: 1 }, cells: [{ x: 3, y: 1 }] }),
                ],
                ["second", "first"],
            ),
        );
        expect(state.upNext).toEqual(["second", "first"]);
    });

    test("a snapshot without a queue leaves the scene state's queue unset rather than empty", () => {
        const snapshot = fightSnapshot([
            unitState({ id: "only", placed: true, baseCell: { x: 1, y: 1 }, cells: [{ x: 1, y: 1 }] }),
        ]);
        const state = authoritativeSnapshotToSandboxSceneState({ ...snapshot, upNext: undefined });
        expect(state.upNext).toBeUndefined();
    });
});

// A blast prices every victim separately, so the ranked log breaks the damage out per creature rather than
// reporting one summed number — matching the engine's own sandbox lines (owner report 2026-09-20).
describe("blast spell damage lines", () => {
    const blast = (damaged: { unitId: string; amount: number; unitsDied: number; rebounded?: boolean }[]) =>
        ({
            type: "spell_cast",
            casterId: "mage",
            spellName: "Fireball",
            targetId: "centaur",
            unitIdsDied: [],
            animations: [],
            damaged: damaged.map((entry) => ({ ...entry, position: { x: 0, y: 0 } })),
        }) as unknown as GameEvent;

    const names = new Map([
        ["mage", "Wandering Mage"],
        ["centaur", "Centaur"],
        ["peasant", "Peasant"],
        ["wolf", "Wolf"],
    ]);

    test("only a blast reports per victim; ordinary casts keep their single line", () => {
        expect(spellReportsDamagePerVictim("Fireball")).toBe(true);
        expect(spellReportsDamagePerVictim("Meteor Shower")).toBe(true);
        expect(spellReportsDamagePerVictim("Fire Strike")).toBe(false);
        expect(spellReportsDamagePerVictim("Ring of Fire")).toBe(false);
        expect(spellReportsDamagePerVictim("Meteorite")).toBe(false);
    });

    test("Meteor Shower names the cast, then each creature and what it took", () => {
        expect(rankedPerVictimSpellHeadline("Magic Dragon", "Meteor Shower")).toBe("Magic Dragon cast Meteor Shower");
        expect(rankedPerVictimSpellHeadline("Wandering Mage", "Fireball", "Wolf")).toBe(
            "Wandering Mage burst a Fireball on Wolf",
        );

        const shower = {
            ...(blast([{ unitId: "centaur", amount: 200, unitsDied: 11 }]) as object),
            spellName: "Meteor Shower",
            targetId: undefined,
            damaged: [
                { unitId: "centaur", amount: 200, unitsDied: 11, position: { x: 0, y: 0 } },
                { unitId: "wolf", amount: 119, unitsDied: 5, position: { x: 1, y: 0 } },
            ],
        } as GameEvent;
        const lines = rankedBlastDamageSceneLogLines(shower, names);

        expect(lines).toEqual([
            "Centaur hit for (200) by Meteor Shower 💀11",
            "Wolf hit for (119) by Meteor Shower 💀5",
        ]);
        expect(lines.some((line) => line.includes("319") || line.includes("across"))).toBe(false);
    });

    test("writes one line per creature with its own damage and kills", () => {
        const lines = rankedBlastDamageSceneLogLines(
            blast([
                { unitId: "centaur", amount: 412, unitsDied: 2 },
                { unitId: "peasant", amount: 300, unitsDied: 0 },
                { unitId: "wolf", amount: 272, unitsDied: 0 },
            ]),
            names,
        );

        expect(lines).toEqual([
            "Centaur burned for (412) by Fireball 💀2",
            "Peasant burned for (300) by Fireball",
            "Wolf burned for (272) by Fireball",
        ]);
        // The number a player could not act on: nothing reports the sum.
        expect(lines.some((line) => line.includes("984"))).toBe(false);
    });

    test("leaves a Magic Mirror rebound to its own follow-up line", () => {
        const lines = rankedBlastDamageSceneLogLines(
            blast([
                { unitId: "centaur", amount: 412, unitsDied: 0 },
                { unitId: "mage", amount: 90, unitsDied: 0, rebounded: true },
            ]),
            names,
        );

        expect(lines).toEqual(["Centaur burned for (412) by Fireball"]);
    });

    test("ignores events that are not a per-victim blast", () => {
        const fireStrike = {
            ...(blast([{ unitId: "centaur", amount: 10, unitsDied: 0 }]) as object),
            spellName: "Fire Strike",
        } as GameEvent;
        expect(rankedBlastDamageSceneLogLines(fireStrike, names)).toEqual([]);
    });
});
