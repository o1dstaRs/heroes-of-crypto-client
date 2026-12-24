/// <reference lib="webworker" />
/*
 * The page's bot brain: common's BotSeatBrain on the WebAssembly engine (common's zig/ffi/wasm_brain.ts), searching a
 * casual vs-AI fight's bot turns exactly as the game server's brain workers would. It runs off the page's thread, so the
 * fight keeps rendering while it thinks.
 */
import { createWasmBotSeatBrain } from "@heroesofcrypto/common/zig/ffi/wasm_brain";

import type { BotBrainWorkerReply, BotBrainWorkerRequest, BrainWorkerStarted } from "./protocol";
import { startWorkerEngine } from "./workerEngine";

type Brain = ReturnType<typeof createWasmBotSeatBrain>;

/** A page plays one fight at a time; a second covers a fight opened in the same tab right after. */
const MAX_BRAINS = 2;
const brains = new Map<string, Brain>();
let started: Promise<BrainWorkerStarted> | undefined;
const scope = self as unknown as DedicatedWorkerGlobalScope;
const reply = (message: BotBrainWorkerReply): void => scope.postMessage(message);
const quiet = { info: () => undefined, warn: console.warn, error: console.error };

const release = (gameId: string): void => {
    brains.get(gameId)?.end();
    brains.delete(gameId);
};

const decide = (request: BotBrainWorkerRequest & { op: "decide" }): BotBrainWorkerReply => {
    try {
        let brain = brains.get(request.gameId);
        if (request.seed) {
            release(request.gameId);
            while (brains.size >= MAX_BRAINS) release(brains.keys().next().value!);
            brain = createWasmBotSeatBrain(request.seed, { log: quiet });
            brains.set(request.gameId, brain);
        }
        if (!brain) return { op: "decided", id: request.id, ok: false, reason: "unknown_game" };
        const cutsBefore = brain.searchClockCuts;
        const startedAt = performance.now();
        const decision = brain.decide(request.team as never, request.state);
        return {
            op: "decided",
            id: request.id,
            ok: true,
            decision,
            thinkMs: Math.round(performance.now() - startedAt),
            clockCuts: brain.searchClockCuts - cutsBefore,
            finalistPass: brain.finalistPass,
        };
    } catch (error) {
        // The brain may be in any state now: the next turn rebuilds it from its seed.
        release(request.gameId);
        console.error("[bot-brain] decision failed:", error);
        return { op: "decided", id: request.id, ok: false, reason: `error:${(error as Error).message}`.slice(0, 64) };
    }
};

scope.onmessage = (event: MessageEvent<BotBrainWorkerRequest>) => {
    const request = event.data;
    if (request.op === "start") {
        started ??= startWorkerEngine(request);
        void started.then(reply);
    } else if (request.op === "decide") {
        reply(decide(request));
    } else if (request.op === "release") {
        release(request.gameId);
    }
};
