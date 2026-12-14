/*
 * The page's bot brain engine: one worker (botBrainWorker.ts) per page, started on first use (brainWorkerHost.ts). It
 * refuses a browser too slow for a full-strength search.
 */
import type { IBrowserBotBrainEngine } from "./runBrowserBotBrain";
import { startBrainWorker } from "./brainWorkerHost";
import type { BotBrainWorkerReply, BotBrainWorkerRequest } from "./protocol";

type Decided = BotBrainWorkerReply & { op: "decided" };

let pageEngine: Promise<IBrowserBotBrainEngine | undefined> | undefined;

/** The page's one engine, started on first use; undefined when this browser cannot search at full strength. */
export function browserBotBrainEngine(): Promise<IBrowserBotBrainEngine | undefined> {
    pageEngine ??= startPageEngine().catch((error: unknown) => {
        console.info(`[bot-brain] the server searches this fight's bot turns: ${(error as Error).message}`);
        return undefined;
    });
    return pageEngine;
}

async function startPageEngine(): Promise<IBrowserBotBrainEngine> {
    const host = await startBrainWorker<BotBrainWorkerRequest, Decided>(
        () => new Worker(new URL("./botBrainWorker.ts", import.meta.url), { type: "module" }),
        (id) => ({ op: "decided", id, ok: false, reason: "worker_failed" }),
    );
    console.info(`[bot-brain] this browser searches vs-AI bot turns (${host.turnsPerMs.toFixed(0)} rollout turns/ms)`);
    return {
        commonSha: host.commonSha,
        turnsPerMs: host.turnsPerMs,
        decide: (request) => host.request({ op: "decide", ...request } as BotBrainWorkerRequest),
        release: (gameId) => host.post({ op: "release", gameId }),
    };
}
