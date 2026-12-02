import { describe, expect, it } from "bun:test";

import { TeamVals } from "@heroesofcrypto/common";

import {
    PlayActionType,
    PlayEventKind,
    PlayPhase,
    type PlayJournalEntry,
    type PlaySnapshot,
} from "../api/play_protocol";
import {
    collectRankedReplaySnapshots,
    createRankedReplayFromJournal,
    createRankedReplayFromPayload,
    createSandboxReplayFromRankedReplay,
    parseRankedReplayAction,
    withReplayJournalTails,
} from "./ranked_replay";

const createEntry = (sequence: number): PlayJournalEntry => ({
    sequence,
    actionId: `action-${sequence}`,
    playerId: "player-1",
    team: TeamVals.LEFT,
    actionType: PlayActionType.WAIT_TURN,
    actionJson: JSON.stringify({ type: "wait_turn", unitId: "u1" }),
    eventsJson: JSON.stringify([{ type: "unit_waited", unitId: "u1", team: TeamVals.LEFT }]),
    acceptedAtMs: 1000 + sequence,
});

const createProtocolEntry = (sequence: number): PlayJournalEntry => ({
    ...createEntry(sequence),
    actionType: PlayActionType.MELEE_ATTACK,
    actionJson: JSON.stringify({
        actionId: `action-${sequence}`,
        gameId: "game-1",
        playerId: "player-1",
        expectedSequence: sequence - 1,
        type: PlayActionType.MELEE_ATTACK,
        unitId: "attacker-1",
        targetUnitId: "target-1",
        attackFrom: { x: 2, y: 3 },
        path: [{ x: 2, y: 2 }],
    }),
    eventsJson: JSON.stringify([
        {
            type: "unit_attacked",
            attackType: "melee",
            attackerId: "attacker-1",
            targetId: "target-1",
            unitIdsDied: [],
            damage: { render: true, amount: 12, unitPosition: { x: 3, y: 3 }, unitIsSmall: true },
            animations: [],
        },
    ]),
});

const createReadyStartEntry = (sequence: number): PlayJournalEntry => ({
    ...createEntry(sequence),
    actionType: PlayActionType.READY_PLACEMENT,
    actionJson: JSON.stringify({
        actionId: `ready-${sequence}`,
        gameId: "game-1",
        playerId: "player-1",
        expectedSequence: sequence - 1,
        type: PlayActionType.READY_PLACEMENT,
    }),
    eventsJson: JSON.stringify([
        { type: "fight_started", leftUnitsAlive: 1, rightUnitsAlive: 1 },
        { type: "next_unit_selected", unitId: "attacker-1", team: TeamVals.LEFT },
    ]),
});

const createStartFightEntry = (sequence: number, events: unknown[]): PlayJournalEntry => ({
    ...createEntry(sequence),
    actionType: PlayActionType.START_FIGHT,
    actionJson: JSON.stringify({
        actionId: `start-${sequence}`,
        gameId: "game-1",
        playerId: "player-1",
        expectedSequence: sequence - 1,
        type: PlayActionType.START_FIGHT,
    }),
    eventsJson: JSON.stringify(events),
});

const createSnapshot = (journalTail: PlayJournalEntry[], latestSequence: number): PlaySnapshot => ({
    gameId: "game-1",
    phase: PlayPhase.PLAY,
    gridType: 1,
    currentLap: 1,
    fightStarted: true,
    fightFinished: false,
    currentUnitId: "u1",
    currentTurnTeam: TeamVals.LEFT,
    latestSequence,
    serverTimeMs: 2000,
    placementDeadlineMs: 0,
    placementStage: 1,
    placementSplit: false,
    hideOpponentRosterDuringSetup: false,
    currentTurnStartMs: 0,
    currentTurnEndMs: 0,
    units: [],
    players: [],
    readyPlayerIds: [],
    journalTail,
    upNext: [],
    maxLeftUnits: 0,
    maxRightUnits: 0,
    narrowingLayers: 0,
    centerDried: false,
    damageStats: [],
});

describe("ranked replay helpers", () => {
    it("parses a ranked journal entry into replay action data", () => {
        const record = parseRankedReplayAction(createEntry(1));

        expect(record?.sequence).toBe(1);
        expect(record?.action).toEqual({ type: "wait_turn", unitId: "u1" });
        expect(record?.events).toEqual([{ type: "unit_waited", unitId: "u1", team: TeamVals.LEFT }]);
    });

    it("parses protocol-shaped journal action data into common replay action data", () => {
        const record = parseRankedReplayAction(createProtocolEntry(2));

        expect(record?.action).toEqual({
            type: "melee_attack",
            attackerId: "attacker-1",
            targetId: "target-1",
            attackFrom: { x: 2, y: 3 },
            path: [{ x: 2, y: 2 }],
            hasLavaCell: undefined,
            hasWaterCell: undefined,
        });
    });

    it.each([
        { response: false, unitId: "target-1", missed: false },
        { response: false, unitId: "bystander", missed: true },
        { response: true, unitId: "attacker-1", missed: false },
    ])("reads Lightning Spin's recorded impact on $unitId", ({ response, unitId, missed }) => {
        const entry = createProtocolEntry(2);
        const position = { x: 704, y: 832 };
        const secondary = [{ source: "lightning_spin" as const, unitId, position, amount: 347, unitsDied: 49 }];
        entry.eventsJson = JSON.stringify([
            {
                type: "unit_attacked",
                attackType: "melee",
                attackerId: "attacker-1",
                targetId: "target-1",
                unitIdsDied: [],
                damage: {
                    render: false,
                    amount: 0,
                    unitPosition: position,
                    unitIsSmall: true,
                    hits: [],
                    secondary,
                    ...(response ? { missedResponse: { unitId: "attacker-1", position } } : { missed: true }),
                },
                animations: [],
            },
        ]);

        const attack = parseRankedReplayAction(entry)?.events.find((event) => event.type === "unit_attacked");
        expect(attack?.damage.secondary).toEqual(secondary);
        expect(Boolean(response ? attack?.damage.missedResponse : attack?.damage.missed)).toBe(missed);
    });

    it("turns a ready-placement journal row that starts the fight into a replay checkpoint", () => {
        const record = parseRankedReplayAction(createReadyStartEntry(2));

        expect(record?.action).toEqual({ type: "start_fight" });
        expect(record?.events.map((event) => event.type)).toEqual(["fight_started", "next_unit_selected"]);
    });

    it("ignores a split-setup START_FIGHT lock that did not actually start combat", () => {
        expect(parseRankedReplayAction(createStartFightEntry(2, []))).toBeUndefined();
    });

    it("keeps a START_FIGHT journal row when its events actually start combat", () => {
        const record = parseRankedReplayAction(
            createStartFightEntry(2, [
                { type: "fight_started", leftUnitsAlive: 1, rightUnitsAlive: 1 },
                { type: "next_unit_selected", unitId: "attacker-1", team: TeamVals.LEFT },
            ]),
        );

        expect(record?.action).toEqual({ type: "start_fight" });
        expect(record?.events.map((event) => event.type)).toEqual(["fight_started", "next_unit_selected"]);
    });

    it("builds a complete replay from a server-provided full journal", () => {
        const replay = createRankedReplayFromJournal({
            gameId: "game-1",
            entries: [createEntry(2), createEntry(1)],
            completeJournal: true,
        });

        expect(replay.completeJournal).toBe(true);
        expect(replay.latestSequence).toBe(2);
        expect(replay.actions.map((action) => action.sequence)).toEqual([1, 2]);
    });

    it("builds replay state from the server replay payload", () => {
        const currentSnapshot = createSnapshot([createEntry(2)], 4);
        const initialSnapshot = createSnapshot([], 1);
        const replay = createRankedReplayFromPayload({
            gameId: "game-1",
            latestSequence: 4,
            completeReplay: true,
            currentSnapshot,
            journal: [createEntry(2)],
            events: [
                {
                    sequence: 1,
                    kind: PlayEventKind.SNAPSHOT,
                    gameId: "game-1",
                    playerId: "",
                    snapshot: initialSnapshot,
                    rejectionReason: "",
                    message: "snapshot",
                    serverTimeMs: 1000,
                },
            ],
        });

        expect(replay.completeJournal).toBe(true);
        expect(replay.latestSequence).toBe(4);
        expect(replay.initialSnapshot).toBe(initialSnapshot);
        expect(replay.currentSnapshot).toBe(currentSnapshot);
        expect(replay.events).toHaveLength(1);
    });

    it("collects ranked replay snapshots by sequence", () => {
        const initialSnapshot = createSnapshot([], 1);
        const currentSnapshot = createSnapshot([], 3);
        const replay = createRankedReplayFromPayload({
            gameId: "game-1",
            latestSequence: 3,
            completeReplay: true,
            currentSnapshot,
            journal: [createEntry(2)],
            events: [
                {
                    sequence: 1,
                    kind: PlayEventKind.SNAPSHOT,
                    gameId: "game-1",
                    playerId: "",
                    snapshot: initialSnapshot,
                    rejectionReason: "",
                    message: "snapshot",
                    serverTimeMs: 1000,
                },
            ],
        });

        expect(collectRankedReplaySnapshots(replay).map((snapshot) => snapshot.latestSequence)).toEqual([1, 3]);
    });

    it("converts a ranked replay into a sandbox replay with animated action records", () => {
        const initialSnapshot = createSnapshot([], 1);
        const fightStartedSnapshot = createSnapshot([], 2);
        const afterAttackSnapshot = createSnapshot([], 3);
        const replay = createRankedReplayFromPayload({
            gameId: "game-1",
            latestSequence: 3,
            completeReplay: true,
            currentSnapshot: afterAttackSnapshot,
            journal: [createReadyStartEntry(2), createProtocolEntry(3)],
            events: [
                {
                    sequence: 1,
                    kind: PlayEventKind.SNAPSHOT,
                    gameId: "game-1",
                    playerId: "",
                    snapshot: initialSnapshot,
                    rejectionReason: "",
                    message: "snapshot",
                    serverTimeMs: 1000,
                },
                {
                    sequence: 2,
                    kind: PlayEventKind.ACTION_ACCEPTED,
                    gameId: "game-1",
                    playerId: "player-1",
                    snapshot: fightStartedSnapshot,
                    journalEntry: createReadyStartEntry(2),
                    rejectionReason: "",
                    message: "ready_placement",
                    serverTimeMs: 1050,
                },
                {
                    sequence: 3,
                    kind: PlayEventKind.ACTION_ACCEPTED,
                    gameId: "game-1",
                    playerId: "player-1",
                    snapshot: afterAttackSnapshot,
                    journalEntry: createProtocolEntry(3),
                    rejectionReason: "",
                    message: "melee_attack",
                    serverTimeMs: 1100,
                },
            ],
        });
        const sandboxReplay = createSandboxReplayFromRankedReplay(replay, {
            nowMs: 5000,
            snapshotToState: (snapshot) => ({
                gridType: snapshot.gridType,
                currentLap: snapshot.currentLap,
                fightStarted: snapshot.fightStarted,
                fightFinished: snapshot.fightFinished,
                currentUnitId: snapshot.currentUnitId || undefined,
                units: [],
            }),
        });

        expect(sandboxReplay?.kind).toBe("sandbox");
        expect(sandboxReplay?.initialState.currentLap).toBe(1);
        expect(sandboxReplay?.actions).toHaveLength(2);
        expect(sandboxReplay?.actions[0]?.sequence).toBe(2);
        expect(sandboxReplay?.actions[0]?.action.type).toBe("start_fight");
        expect(sandboxReplay?.actions[1]?.sequence).toBe(3);
        expect(sandboxReplay?.actions[1]?.action.type).toBe("melee_attack");
        expect(sandboxReplay?.actions[1]?.events[0]?.type).toBe("unit_attacked");
    });

    it("carries each action's whole snapshot, so a replay can show more than the board", () => {
        // The scene state a replay hydrates is deliberately narrow. The combat log, the stats graph, the
        // turn clock and the journal-driven VFX are fed from fields it does not carry, so the snapshot
        // itself rides along on the record and the ranked scene presents it after each hydrate.
        const initialSnapshot = createSnapshot([], 1);
        const afterAttackSnapshot = createSnapshot([], 2);
        const replay = createRankedReplayFromPayload({
            gameId: "game-1",
            latestSequence: 2,
            completeReplay: true,
            currentSnapshot: afterAttackSnapshot,
            journal: [createProtocolEntry(2)],
            events: [
                {
                    sequence: 1,
                    kind: PlayEventKind.SNAPSHOT,
                    gameId: "game-1",
                    playerId: "",
                    snapshot: initialSnapshot,
                    rejectionReason: "",
                    message: "snapshot",
                    serverTimeMs: 1000,
                },
                {
                    sequence: 2,
                    kind: PlayEventKind.ACTION_ACCEPTED,
                    gameId: "game-1",
                    playerId: "player-1",
                    snapshot: afterAttackSnapshot,
                    journalEntry: createProtocolEntry(2),
                    rejectionReason: "",
                    message: "melee_attack",
                    serverTimeMs: 1100,
                },
            ],
        });
        const toState = (snapshot: PlaySnapshot) => ({
            gridType: snapshot.gridType,
            currentLap: snapshot.currentLap,
            fightStarted: snapshot.fightStarted,
            fightFinished: snapshot.fightFinished,
            currentUnitId: snapshot.currentUnitId || undefined,
            units: [],
        });

        const withSnapshots = createSandboxReplayFromRankedReplay(replay, {
            nowMs: 5000,
            snapshotToState: toState,
            snapshotToAuthoritative: (snapshot) =>
                ({ gameId: "game-1", latestSequence: snapshot.latestSequence }) as never,
        });
        expect(withSnapshots?.actions[0]?.authoritativeSnapshot?.latestSequence).toBe(2);

        // And a caller that asks for no presentation still gets a playable board-only replay.
        const boardOnly = createSandboxReplayFromRankedReplay(replay, { nowMs: 5000, snapshotToState: toState });
        expect(boardOnly?.actions[0]?.authoritativeSnapshot).toBeUndefined();
    });

    it("restores a trimmed journal onto the snapshots a replay actually presents", () => {
        // Stored replays keep the journal beside the snapshots and leave every snapshot tail empty.
        // The opening board is not presented (playback clears the log right after it), so the first
        // presented snapshot has to carry the history and later ones only the lines since.
        const opening = createSnapshot([], 0);
        const afterWait = createSnapshot([], 1);
        const afterAttack = createSnapshot([], 2);
        const wait = createEntry(1);
        const attack = createProtocolEntry(2);
        const replay = createRankedReplayFromPayload({
            gameId: "game-1",
            latestSequence: 2,
            completeReplay: true,
            currentSnapshot: afterAttack,
            journal: [wait, attack],
            events: [
                {
                    sequence: 0,
                    kind: PlayEventKind.SNAPSHOT,
                    gameId: "game-1",
                    playerId: "",
                    snapshot: opening,
                    rejectionReason: "",
                    message: "snapshot",
                    serverTimeMs: 900,
                },
                {
                    sequence: 1,
                    kind: PlayEventKind.ACTION_ACCEPTED,
                    gameId: "game-1",
                    playerId: "player-1",
                    snapshot: afterWait,
                    journalEntry: wait,
                    rejectionReason: "",
                    message: "wait",
                    serverTimeMs: 1000,
                },
                {
                    sequence: 2,
                    kind: PlayEventKind.ACTION_ACCEPTED,
                    gameId: "game-1",
                    playerId: "player-1",
                    snapshot: afterAttack,
                    journalEntry: attack,
                    rejectionReason: "",
                    message: "melee_attack",
                    serverTimeMs: 1100,
                },
            ],
        });
        const tails: number[][] = [];
        const sandboxReplay = createSandboxReplayFromRankedReplay(replay, {
            nowMs: 5000,
            snapshotToState: (snapshot) => ({
                gridType: snapshot.gridType,
                currentLap: snapshot.currentLap,
                fightStarted: snapshot.fightStarted,
                fightFinished: snapshot.fightFinished,
                currentUnitId: snapshot.currentUnitId || undefined,
                units: [],
            }),
            snapshotToAuthoritative: (snapshot) => {
                tails.push(snapshot.journalTail.map((entry) => entry.sequence));
                return { gameId: "game-1", latestSequence: snapshot.latestSequence } as never;
            },
        });

        expect(sandboxReplay?.actions).toHaveLength(2);
        expect(tails).toEqual([[1], [2]]);
        // A tail the snapshot already carried is the one the fight showed live. Don't replace it.
        expect(withReplayJournalTails([createSnapshot([wait], 1), createSnapshot([], 2)], [wait, attack])).toEqual([
            createSnapshot([wait], 1),
            expect.objectContaining({ journalTail: [attack] }),
        ]);
    });

    it("does not build a sandbox replay when a post-action snapshot is missing", () => {
        const replay = createRankedReplayFromJournal({
            gameId: "game-1",
            entries: [createProtocolEntry(2)],
            completeJournal: true,
            initialSnapshot: createSnapshot([], 1),
        });

        expect(
            createSandboxReplayFromRankedReplay(replay, {
                snapshotToState: (snapshot) => ({
                    gridType: snapshot.gridType,
                    currentLap: snapshot.currentLap,
                    fightStarted: snapshot.fightStarted,
                    fightFinished: snapshot.fightFinished,
                    currentUnitId: snapshot.currentUnitId || undefined,
                    units: [],
                }),
            }),
        ).toBeUndefined();
    });
});
