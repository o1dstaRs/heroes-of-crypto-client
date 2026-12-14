import { expect, test } from "bun:test";

import { decodePlaySnapshot, PlayPhase } from "../../api/play_protocol";
import type { PremiumAdvice, PremiumTurnPreview } from "../../api/premium_client";
import { startPremiumTurnPreview } from "./premiumTurnRequest";

const snapshot = {
    ...decodePlaySnapshot(new Uint8Array()),
    gameId: "game",
    phase: PlayPhase.PLAY,
    latestSequence: 7,
    currentLap: 2,
    currentUnitId: "actor",
};
const advice: PremiumAdvice = {
    entitlement: { active: true, reason: "test" },
    revision: "7",
    stage: "fight",
    turn: {
        sequence: 7,
        lap: 2,
        unitId: "actor",
        status: "ready",
        options: [{ id: "wait", label: "Wait", reasons: [], actions: [{ type: "wait_turn", unitId: "actor" }] }],
    },
};
const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

test("automatically loads once for the revision and clears the board when released", async () => {
    const published: (PremiumTurnPreview | undefined)[] = [];
    let calls = 0;
    const stop = startPremiumTurnPreview(snapshot, (turn) => published.push(turn), {
        team: 1,
        load: async () => {
            calls++;
            return advice;
        },
    });
    await flush();
    expect(calls).toBe(1);
    expect(published).toEqual([undefined, { ...advice.turn!, gameId: "game" }]);
    stop();
    expect(published.at(-1)).toBeUndefined();
});

test("an aborted slow response cannot repaint the next unit's board", async () => {
    const published: (PremiumTurnPreview | undefined)[] = [];
    let signal: AbortSignal | undefined;
    let resolve!: (advice: PremiumAdvice) => void;
    const stop = startPremiumTurnPreview(snapshot, (turn) => published.push(turn), {
        team: 1,
        load: (_gameId, requestSignal) => {
            signal = requestSignal;
            return new Promise((done) => {
                resolve = done;
            });
        },
    });
    stop();
    resolve(advice);
    await flush();
    expect(signal?.aborted).toBe(true);
    expect(published.every((turn) => turn === undefined)).toBe(true);
});

test("advice for a stale revision or revoked entitlement cannot paint the board", async () => {
    for (const response of [
        { ...advice, turn: { ...advice.turn!, sequence: 6 } },
        { ...advice, entitlement: { active: false, reason: "expired" } },
    ]) {
        const published: (PremiumTurnPreview | undefined)[] = [];
        const stop = startPremiumTurnPreview(snapshot, (turn) => published.push(turn), {
            team: 1,
            load: () => Promise.resolve(response),
        });
        await flush();
        expect(published.every((turn) => turn === undefined)).toBe(true);
        stop();
    }
});

test("the visible preview retains the server-issued measurement identity", async () => {
    const published: (PremiumTurnPreview | undefined)[] = [];
    const stop = startPremiumTurnPreview(snapshot, (turn) => published.push(turn), {
        team: 1,
        load: async () => ({ ...advice, adviceId: "issued-advice" }),
    });
    await flush();
    expect(published.at(-1)?.adviceId).toBe("issued-advice");
    stop();
});

const handedOver: PremiumAdvice = {
    ...advice,
    turn: {
        sequence: 7,
        lap: 2,
        unitId: "actor",
        status: "browser",
        options: [],
        state: "{battle}",
        seed: { gridType: 1, searchSeed: 42 },
    },
};

test("a page with a Premium brain searches the handed-over battle itself and reports what it suggests", async () => {
    const published: (PremiumTurnPreview | undefined)[] = [];
    const reads: unknown[] = [];
    const searched: unknown[] = [];
    const reports: unknown[] = [];
    const stop = startPremiumTurnPreview(snapshot, (turn) => published.push(turn), {
        team: 2,
        load: async (_gameId, _signal, turn) => {
            reads.push(turn);
            return handedOver;
        },
        brain: async () => ({
            brain: "1:abc",
            suggest: async (request) => {
                searched.push(request);
                return advice.turn!;
            },
        }),
        report: async (gameId, report) => {
            reports.push({ gameId, report });
            return "browser-advice";
        },
    });
    for (let i = 0; i < 6; i++) await flush();
    expect(reads).toEqual([{ mode: "browser", brain: "1:abc" }]);
    expect(searched).toEqual([{ gameId: "game", team: 2, state: "{battle}", seed: { gridType: 1, searchSeed: 42 } }]);
    expect(reports).toEqual([
        {
            gameId: "game",
            report: {
                sequence: 7,
                lap: 2,
                unitId: "actor",
                options: [{ id: "wait", actions: advice.turn!.options[0].actions }],
            },
        },
    ]);
    expect(published.at(-1)).toEqual({ ...advice.turn!, gameId: "game", adviceId: "browser-advice" });
    stop();
});

test("a brain that fails leaves the turn to the server's search", async () => {
    const published: (PremiumTurnPreview | undefined)[] = [];
    const reads: unknown[] = [];
    const stop = startPremiumTurnPreview(snapshot, (turn) => published.push(turn), {
        team: 2,
        load: async (_gameId, _signal, turn) => {
            reads.push(turn);
            return turn ? handedOver : advice;
        },
        brain: async () => ({ brain: "1:abc", suggest: async () => undefined }),
        report: async () => "unused",
    });
    for (let i = 0; i < 8; i++) await flush();
    expect(reads).toEqual([{ mode: "browser", brain: "1:abc" }, undefined]);
    expect(published.at(-1)).toEqual({ ...advice.turn!, gameId: "game" });
    stop();
});

test("a browser that cannot search keeps the server's suggestions", async () => {
    const published: (PremiumTurnPreview | undefined)[] = [];
    const reads: unknown[] = [];
    const stop = startPremiumTurnPreview(snapshot, (turn) => published.push(turn), {
        team: 2,
        load: async (_gameId, _signal, turn) => {
            reads.push(turn);
            return advice;
        },
        brain: async () => undefined,
    });
    for (let i = 0; i < 4; i++) await flush();
    expect(reads).toEqual([undefined]);
    expect(published.at(-1)).toEqual({ ...advice.turn!, gameId: "game" });
    stop();
});
