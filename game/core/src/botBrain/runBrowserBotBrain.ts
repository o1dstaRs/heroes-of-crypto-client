/*
 * A casual vs-AI fight's bot turns, searched in this browser instead of on the game server (owner, 2026-12-13: "we should
 * do everything on the client side"). The page long-polls the server for the bot's next turn, has its worker
 * (botBrainWorker.ts) decide it exactly as the server's brain workers would, and posts the decision back; the server
 * (client_brain.ts) plays it like any bot decision. The server's workers take every turn this page cannot: an engine
 * slower than the full-strength search needs, a late answer or a lost connection. The bot is never weaker for it.
 */
import type { IBotSeatBrainSeed } from "@heroesofcrypto/common/src/simulation/bot_seat/brain";

import type { BrowserBrainClaimResponse, IBrowserBrainClaimBody } from "../api/ranked_play_client";
import type { BotBrainWorkerReply } from "./protocol";

/** The server's client_brain.ts BROWSER_BRAIN_PROTOCOL. */
export const BROWSER_BRAIN_PROTOCOL = 1;
/** How long a claim waits on the server for the bot's next turn. */
const CLAIM_WAIT_MS = 20_000;
/** Consecutive failed claims (network, server restart) after which the page leaves the fight to the server. */
const MAX_CLAIM_FAILURES = 6;

/** The page's engine: a started worker that passed its self-test and speed test. */
export interface IBrowserBotBrainEngine {
    readonly commonSha: string;
    readonly turnsPerMs: number;
    decide(request: {
        gameId: string;
        team: number;
        state: string;
        seed?: IBotSeatBrainSeed;
    }): Promise<BotBrainWorkerReply & { op: "decided" }>;
    release(gameId: string): void;
}

export interface IBrowserBotBrainDeps {
    readonly engine: () => Promise<IBrowserBotBrainEngine | undefined>;
    readonly claim: (
        gameId: string,
        body: IBrowserBrainClaimBody,
        signal: AbortSignal,
    ) => Promise<BrowserBrainClaimResponse>;
    readonly answer: (gameId: string, body: object) => Promise<unknown>;
    readonly sleep?: (ms: number) => Promise<void>;
    readonly log?: (message: string) => void;
}

/**
 * Searches the fight's bot turns in this browser until the fight ends, the server refuses the page, or the returned
 * stop is called. Never throws: whatever goes wrong, the server's workers keep the turns.
 */
export function runBrowserBotBrain(gameId: string, deps: IBrowserBotBrainDeps): () => void {
    const abort = new AbortController();
    const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const log = deps.log ?? ((message: string) => console.info(`[bot-brain] ${message}`));
    void (async () => {
        const engine = await deps.engine();
        if (!engine || abort.signal.aborted) return;
        let seeded = false;
        let failures = 0;
        try {
            while (!abort.signal.aborted) {
                let response: BrowserBrainClaimResponse;
                try {
                    response = await deps.claim(
                        gameId,
                        {
                            protocol: BROWSER_BRAIN_PROTOCOL,
                            commonPin: engine.commonSha,
                            turnsPerMs: engine.turnsPerMs,
                            seeded,
                            waitMs: CLAIM_WAIT_MS,
                        },
                        abort.signal,
                    );
                    failures = 0;
                } catch {
                    if (abort.signal.aborted || (failures += 1) >= MAX_CLAIM_FAILURES) return;
                    await sleep(Math.min(10_000, 1_000 * 2 ** failures));
                    continue;
                }
                if (response.kind === "refused") {
                    log(`the server searches this fight's bot turns (${response.reason})`);
                    return;
                }
                if (response.kind === "none" || abort.signal.aborted) continue;
                const { ticket, team, state, seed } = response.claim;
                const reply = await engine.decide({ gameId, team, state, ...(seed ? { seed } : {}) });
                seeded = reply.ok;
                await deps
                    .answer(
                        gameId,
                        reply.ok
                            ? {
                                  ticket,
                                  ok: true,
                                  decision: reply.decision,
                                  thinkMs: reply.thinkMs,
                                  clockCuts: reply.clockCuts,
                                  finalistPass: reply.finalistPass,
                              }
                            : { ticket, ok: false, reason: reply.reason },
                    )
                    .catch(() => undefined);
                if (reply.ok && reply.clockCuts > 0) {
                    log("this browser searched shallower than the server would; the server takes the bot's turns");
                    return;
                }
            }
        } finally {
            engine.release(gameId);
        }
    })();
    return () => abort.abort();
}
