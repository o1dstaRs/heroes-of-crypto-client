/*
 * The page's bot brain engine: one worker (botBrainWorker.ts) per page, started on first use. It loads hocsim.wasm (built
 * from the common submodule by scripts/build_hocsim_wasm.ts), checks it against the common commit this bundle was built
 * from, and measures its speed on common's self-test fixture; it refuses a browser too slow for a full-strength search.
 */
import type { IBrowserBotBrainEngine } from "./runBrowserBotBrain";
import type { BotBrainWorkerReply, BotBrainWorkerRequest } from "./protocol";

declare const __HOC_COMMON_SHA__: string | undefined;

const ENGINE_START_MS = 60_000;

/** Vite emits each file as an asset; a build without hocsim.wasm keeps a URL that answers 404 (no browser brain). */
const assetUrls = () => ({
    wasmUrl: new URL("../generated/hocsim.wasm", import.meta.url).href,
    stateUrl: new URL("../../../heroes-of-crypto-common/zig/src/selftest/state.json", import.meta.url).href,
    requestsUrl: new URL("../../../heroes-of-crypto-common/zig/src/selftest/requests.json", import.meta.url).href,
});

let pageEngine: Promise<IBrowserBotBrainEngine | undefined> | undefined;

/** The page's one engine, started on first use; undefined when this browser cannot search at full strength. */
export function browserBotBrainEngine(): Promise<IBrowserBotBrainEngine | undefined> {
    pageEngine ??= startPageEngine().catch((error: unknown) => {
        console.info(`[bot-brain] the server searches this fight's bot turns: ${(error as Error).message}`);
        return undefined;
    });
    return pageEngine;
}

async function startPageEngine(): Promise<IBrowserBotBrainEngine | undefined> {
    const commonSha = typeof __HOC_COMMON_SHA__ === "string" ? __HOC_COMMON_SHA__ : "";
    if (typeof Worker === "undefined" || typeof WebAssembly === "undefined")
        throw new Error("no Web Worker or WebAssembly");
    if (!/^[0-9a-f]{40}$/.test(commonSha)) throw new Error("this build does not know its common commit");
    const { wasmUrl, stateUrl, requestsUrl } = assetUrls();
    const worker = new Worker(new URL("./botBrainWorker.ts", import.meta.url), { type: "module" });
    const pending = new Map<number, (reply: BotBrainWorkerReply & { op: "decided" }) => void>();
    let nextId = 0;
    let dead: string | undefined;
    let failStart: (reason: string) => void = () => undefined;
    const started = new Promise<BotBrainWorkerReply & { op: "started" }>((resolve) => {
        const timer = setTimeout(
            () => resolve({ op: "started", ok: false, reason: "the engine did not start" }),
            ENGINE_START_MS,
        );
        failStart = (reason) => {
            clearTimeout(timer);
            resolve({ op: "started", ok: false, reason });
        };
        worker.onmessage = (event: MessageEvent<BotBrainWorkerReply>) => {
            const message = event.data;
            if (message.op === "started") {
                clearTimeout(timer);
                resolve(message);
            } else {
                pending.get(message.id)?.(message);
                pending.delete(message.id);
            }
        };
    });
    worker.onerror = (event) => {
        dead = event.message || "the worker failed";
        failStart(dead);
        for (const [id, settle] of pending) settle({ op: "decided", id, ok: false, reason: "worker_failed" });
        pending.clear();
    };
    const post = (message: BotBrainWorkerRequest) => worker.postMessage(message);
    post({ op: "start", wasmUrl, stateUrl, requestsUrl, commonSha });
    const result = await started;
    if (!result.ok) {
        worker.terminate();
        throw new Error(result.reason);
    }
    console.info(
        `[bot-brain] this browser searches vs-AI bot turns (${result.turnsPerMs.toFixed(0)} rollout turns/ms)`,
    );
    return {
        commonSha,
        turnsPerMs: result.turnsPerMs,
        decide: (request) =>
            dead
                ? Promise.resolve({ op: "decided", id: -1, ok: false, reason: "worker_failed" })
                : new Promise((resolve) => {
                      const id = (nextId += 1);
                      pending.set(id, resolve);
                      post({ op: "decide", id, ...request });
                  }),
        release: (gameId) => {
            if (!dead) post({ op: "release", gameId });
        },
    };
}
