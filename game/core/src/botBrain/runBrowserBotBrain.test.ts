import { describe, expect, test } from "bun:test";

import type { BrowserBrainClaimResponse, IBrowserBrainClaimBody } from "../api/ranked_play_client";
import type { BotBrainWorkerReply } from "./protocol";
import { BROWSER_BRAIN_PROTOCOL, runBrowserBotBrain, type IBrowserBotBrainEngine } from "./runBrowserBotBrain";

const SEED = { gameId: "g1" } as never;
const DECISION = { actions: [{ type: "wait_turn", unitId: "u1" }], journalVersion: "v0.8+raws", targetMemory: [] };

type Decided = BotBrainWorkerReply & { op: "decided" };

/** A scripted server and engine: claims answer from a queue; the run ends when the queue does. */
const harness = (claims: BrowserBrainClaimResponse[], replies: Decided[] = []) => {
    const claimed: IBrowserBrainClaimBody[] = [];
    const answers: object[] = [];
    const decided: Array<{ team: number; state: string; seed?: unknown }> = [];
    const released: string[] = [];
    let done!: () => void;
    const finished = new Promise<void>((resolve) => {
        done = resolve;
    });
    const engine: IBrowserBotBrainEngine = {
        commonSha: "c".repeat(40),
        turnsPerMs: 75,
        decide: (request) => {
            decided.push({ team: request.team, state: request.state, ...(request.seed ? { seed: request.seed } : {}) });
            return Promise.resolve(
                replies.shift() ?? {
                    op: "decided",
                    id: 1,
                    ok: true,
                    decision: DECISION as never,
                    thinkMs: 90,
                    clockCuts: 0,
                    finalistPass: "kept",
                },
            );
        },
        release: (gameId) => {
            released.push(gameId);
            done();
        },
    };
    const stop = runBrowserBotBrain("g1", {
        engine: () => Promise.resolve(engine),
        claim: (_gameId, body) => {
            claimed.push(body);
            const next = claims.shift();
            return next ? Promise.resolve(next) : Promise.reject(new Error("offline"));
        },
        answer: (_gameId, body) => {
            answers.push(body);
            return Promise.resolve("accepted");
        },
        sleep: () => Promise.resolve(),
        log: () => undefined,
    });
    return { claimed, answers, decided, released, finished, stop };
};

const turn = (ticket: string, seed?: unknown): BrowserBrainClaimResponse => ({
    kind: "turn",
    claim: { ticket, team: 2, state: `state-${ticket}`, ...(seed ? { seed: seed as never } : {}) },
});

describe("a browser searching its vs-AI fight's bot turns", () => {
    test("claims, decides each turn on its engine and answers, until the server refuses", async () => {
        const run = harness([{ kind: "none" }, turn("t1", SEED), turn("t2"), { kind: "refused", reason: "game_over" }]);
        await run.finished;
        expect(run.claimed.map((body) => body.seeded)).toEqual([false, false, true, true]);
        expect(run.claimed[0]).toEqual({
            protocol: BROWSER_BRAIN_PROTOCOL,
            commonPin: "c".repeat(40),
            turnsPerMs: 75,
            seeded: false,
            waitMs: 20_000,
        });
        expect(run.decided).toEqual([
            { team: 2, state: "state-t1", seed: SEED },
            { team: 2, state: "state-t2" },
        ]);
        expect(run.answers).toEqual([
            { ticket: "t1", ok: true, decision: DECISION, thinkMs: 90, clockCuts: 0, finalistPass: "kept" },
            { ticket: "t2", ok: true, decision: DECISION, thinkMs: 90, clockCuts: 0, finalistPass: "kept" },
        ]);
        expect(run.released).toEqual(["g1"]);
    });

    test("passes a failed decision on and asks for the seed again", async () => {
        const run = harness(
            [turn("t1", SEED), turn("t2"), { kind: "refused", reason: "game_over" }],
            [
                { op: "decided", id: 1, ok: true, decision: DECISION as never, thinkMs: 90, clockCuts: 0 },
                { op: "decided", id: 2, ok: false, reason: "unknown_game" },
            ],
        );
        await run.finished;
        expect(run.answers[1]).toEqual({ ticket: "t2", ok: false, reason: "unknown_game" });
        expect(run.claimed.map((body) => body.seeded)).toEqual([false, true, false]);
    });

    test("stops after a decision its clock cut, leaving the bot to the server", async () => {
        const run = harness(
            [turn("t1", SEED), turn("t2")],
            [{ op: "decided", id: 1, ok: true, decision: DECISION as never, thinkMs: 3_900, clockCuts: 1 }],
        );
        await run.finished;
        expect(run.answers).toEqual([{ ticket: "t1", ok: true, decision: DECISION, thinkMs: 3_900, clockCuts: 1 }]);
        expect(run.claimed.length).toBe(1);
    });

    test("gives up after repeated failed claims", async () => {
        const run = harness([]);
        await run.finished;
        expect(run.claimed.length).toBe(6);
        expect(run.decided).toEqual([]);
    });

    test("does nothing when this browser has no engine", async () => {
        let claims = 0;
        runBrowserBotBrain("g1", {
            engine: () => Promise.resolve(undefined),
            claim: () => {
                claims += 1;
                return Promise.resolve({ kind: "none" });
            },
            answer: () => Promise.resolve(),
        });
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(claims).toBe(0);
    });
});
