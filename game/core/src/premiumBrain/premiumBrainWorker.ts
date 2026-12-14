/// <reference lib="webworker" />
/*
 * The page's Premium brain: common's PremiumTurnBrain on the WebAssembly engine (common's zig/ffi/wasm_premium_brain.ts),
 * suggesting the player's own fight turns as the game server's Premium search would, from the battle the server hands
 * over. Its own worker, so only a player with Premium (or in calibration) downloads it, and a vs-AI bot brain and Premium
 * never wait on each other.
 */
import { createWasmPremiumTurnBrain } from "@heroesofcrypto/common/zig/ffi/wasm_premium_brain";

import type { BrainWorkerStarted } from "../botBrain/protocol";
import { startWorkerEngine } from "../botBrain/workerEngine";
import type { PremiumBrainWorkerReply, PremiumBrainWorkerRequest } from "./protocol";

type Brain = ReturnType<typeof createWasmPremiumTurnBrain>;
type Suggest = PremiumBrainWorkerRequest & { op: "suggest" };

/** A page plays one fight at a time; a second covers a fight opened in the same tab right after. */
const MAX_BRAINS = 2;
const brains = new Map<string, Brain>();
let started: Promise<BrainWorkerStarted> | undefined;
const scope = self as unknown as DedicatedWorkerGlobalScope;
const reply = (message: PremiumBrainWorkerReply): void => scope.postMessage(message);

const release = (key: string): void => {
    brains.get(key)?.end();
    brains.delete(key);
};

const suggest = (request: Suggest): PremiumBrainWorkerReply => {
    // One brain per fight and side, kept between turns: its search drivers persist as the server's did.
    const key = `${request.gameId}:${request.team}:${request.seed.gridType}:${request.seed.searchSeed}`;
    try {
        let brain = brains.get(key);
        if (!brain) {
            while (brains.size >= MAX_BRAINS) release(brains.keys().next().value!);
            brain = createWasmPremiumTurnBrain(request.seed, { warn: console.warn });
            brains.set(key, brain);
        }
        const cutsBefore = brain.searchClockCuts;
        const startedAt = performance.now();
        const advice = brain.suggest(request.state, request.team as never);
        return {
            op: "suggested",
            id: request.id,
            ok: true,
            advice,
            thinkMs: Math.round(performance.now() - startedAt),
            clockCuts: brain.searchClockCuts - cutsBefore,
        };
    } catch (error) {
        release(key);
        console.error("[premium] turn suggestions failed:", error);
        return { op: "suggested", id: request.id, ok: false, reason: `error:${(error as Error).message}`.slice(0, 64) };
    }
};

scope.onmessage = (event: MessageEvent<PremiumBrainWorkerRequest>) => {
    const request = event.data;
    if (request.op === "start") {
        started ??= startWorkerEngine(request);
        void started.then(reply);
    } else if (request.op === "suggest") {
        reply(suggest(request));
    }
};
