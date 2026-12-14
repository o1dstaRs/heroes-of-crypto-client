/*
 * The page's side of a brain worker (botBrainWorker.ts, premiumBrain/premiumBrainWorker.ts): starts its engine with
 * hocsim.wasm (built from the common submodule by scripts/build_hocsim_wasm.ts) and the self-test fixture, and pairs each
 * request with its reply. A worker that fails answers every pending and later request with `failed`.
 */
import type { BrainWorkerStarted, IBrainWorkerStart } from "./protocol";

declare const __HOC_COMMON_SHA__: string | undefined;

const ENGINE_START_MS = 60_000;

/** Vite emits each file as an asset; a build without hocsim.wasm keeps a URL that answers 404 (no browser brain). */
const assetUrls = () => ({
    wasmUrl: new URL("../generated/hocsim.wasm", import.meta.url).href,
    stateUrl: new URL("../../../heroes-of-crypto-common/zig/src/selftest/state.json", import.meta.url).href,
    requestsUrl: new URL("../../../heroes-of-crypto-common/zig/src/selftest/requests.json", import.meta.url).href,
});

/** A started worker: its engine's speed and a request/reply channel. */
export interface IBrainWorkerHost<Request, Reply> {
    readonly commonSha: string;
    readonly turnsPerMs: number;
    /** Send `message` with a fresh id; resolves with the reply carrying that id, or `failed(id)` if the worker died. */
    request(message: Request): Promise<Reply>;
    /** Send a message that has no reply. */
    post(message: Request | { readonly op: string }): void;
}

/** The common commit this bundle was built from: a worker's engine must come from the same. */
export const bundleCommonSha = (): string => (typeof __HOC_COMMON_SHA__ === "string" ? __HOC_COMMON_SHA__ : "");

/**
 * Start `worker`'s engine. Rejects when this browser cannot search at full strength (no WebAssembly, an engine from
 * another commit, or too slow); the worker is terminated then.
 */
export async function startBrainWorker<Request extends object, Reply extends { readonly id: number }>(
    createWorker: () => Worker,
    failed: (id: number) => Reply,
): Promise<IBrainWorkerHost<Request & { readonly id?: number }, Reply>> {
    const commonSha = bundleCommonSha();
    if (typeof Worker === "undefined" || typeof WebAssembly === "undefined")
        throw new Error("no Web Worker or WebAssembly");
    if (!/^[0-9a-f]{40}$/.test(commonSha)) throw new Error("this build does not know its common commit");
    const worker = createWorker();
    const pending = new Map<number, (reply: Reply) => void>();
    let nextId = 0;
    let dead = false;
    let failStart: (reason: string) => void = () => undefined;
    const started = new Promise<BrainWorkerStarted>((resolve) => {
        const timer = setTimeout(
            () => resolve({ op: "started", ok: false, reason: "the engine did not start" }),
            ENGINE_START_MS,
        );
        failStart = (reason) => {
            clearTimeout(timer);
            resolve({ op: "started", ok: false, reason });
        };
        worker.onmessage = (event: MessageEvent<BrainWorkerStarted | Reply>) => {
            const message = event.data;
            if ((message as { op?: string }).op === "started") {
                clearTimeout(timer);
                resolve(message as BrainWorkerStarted);
                return;
            }
            const reply = message as Reply;
            pending.get(reply.id)?.(reply);
            pending.delete(reply.id);
        };
    });
    worker.onerror = (event) => {
        dead = true;
        failStart(event.message || "the worker failed");
        for (const [id, settle] of pending) settle(failed(id));
        pending.clear();
    };
    const start: IBrainWorkerStart = { op: "start", ...assetUrls(), commonSha };
    worker.postMessage(start);
    const result = await started;
    if (!result.ok) {
        worker.terminate();
        throw new Error(result.reason);
    }
    return {
        commonSha,
        turnsPerMs: result.turnsPerMs,
        request: (message) => {
            const id = (nextId += 1);
            if (dead) return Promise.resolve(failed(id));
            return new Promise((resolve) => {
                pending.set(id, resolve);
                worker.postMessage({ ...message, id });
            });
        },
        post: (message) => {
            if (!dead) worker.postMessage(message);
        },
    };
}
