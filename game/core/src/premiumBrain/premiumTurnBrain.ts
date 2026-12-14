/*
 * Premium's turn suggestions searched in this browser (owner, 2026-12-13: Premium "calculated out of webassembly on client
 * side … loaded only if player really on calibration or have premium"). The page imports this file only for a player
 * whose Premium is active, and starts its worker (premiumBrainWorker.ts) on their first fight turn. The server hands the
 * battle over only to a page built from its own common commit (`brain`); without this brain the server suggests the
 * turn itself, as before.
 */
import { PREMIUM_TURN_STATE_VERSION } from "@heroesofcrypto/common";
import type { IPremiumTurnBrainSeed } from "@heroesofcrypto/common/src/premium/turn_brain";

import type { PremiumTurnAdvice } from "../api/premium_client";
import { startBrainWorker } from "../botBrain/brainWorkerHost";
import type { PremiumBrainWorkerReply, PremiumBrainWorkerRequest } from "./protocol";

type Suggested = PremiumBrainWorkerReply & { op: "suggested" };

/** This page's Premium brain. */
export interface IPremiumTurnBrainClient {
    /** What the page tells the server it can search: `<state version>:<common commit>`. */
    readonly brain: string;
    /** The player's suggestions for the battle the server handed over; undefined when the brain failed. */
    suggest(request: {
        gameId: string;
        team: number;
        state: string;
        seed: IPremiumTurnBrainSeed;
    }): Promise<PremiumTurnAdvice | undefined>;
}

let pageBrain: Promise<IPremiumTurnBrainClient | undefined> | undefined;

/** The page's one Premium brain, started on first use; undefined when this browser cannot search at full strength. */
export function premiumTurnBrain(): Promise<IPremiumTurnBrainClient | undefined> {
    pageBrain ??= startPageBrain().catch((error: unknown) => {
        console.info(`[premium] the server suggests this player's turns: ${(error as Error).message}`);
        return undefined;
    });
    return pageBrain;
}

async function startPageBrain(): Promise<IPremiumTurnBrainClient> {
    const host = await startBrainWorker<PremiumBrainWorkerRequest, Suggested>(
        () => new Worker(new URL("./premiumBrainWorker.ts", import.meta.url), { type: "module" }),
        (id) => ({ op: "suggested", id, ok: false, reason: "worker_failed" }),
    );
    console.info(`[premium] this browser suggests the player's turns (${host.turnsPerMs.toFixed(0)} rollout turns/ms)`);
    return {
        brain: `${PREMIUM_TURN_STATE_VERSION}:${host.commonSha}`,
        suggest: async (request) => {
            const reply = await host.request({ op: "suggest", ...request } as PremiumBrainWorkerRequest);
            if (!reply.ok) {
                console.warn(`[premium] the browser could not suggest this turn: ${reply.reason}`);
                // A dead worker answers every later turn the same way: leave the rest of the session to the server.
                if (reply.reason === "worker_failed") pageBrain = Promise.resolve(undefined);
                return undefined;
            }
            return reply.advice as PremiumTurnAdvice;
        },
    };
}
