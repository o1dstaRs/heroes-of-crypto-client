/// <reference lib="webworker" />
/*
 * A brain worker's engine start (botBrainWorker.ts, premiumBrain/premiumBrainWorker.ts): hocsim.wasm checked against the
 * page's common commit and timed on common's self-test fixture (common's zig/ffi/wasm_brain.ts startWasmBrainHost).
 */
import { startWasmBrainHost } from "@heroesofcrypto/common/zig/ffi/wasm_brain";

import type { BrainWorkerStarted, IBrainWorkerStart } from "./protocol";

export const startWorkerEngine = async (request: IBrainWorkerStart): Promise<BrainWorkerStarted> => {
    try {
        const [state, requests] = await Promise.all([
            fetch(request.stateUrl).then((response) => response.text()),
            fetch(request.requestsUrl).then((response) => response.json()),
        ]);
        const result = await startWasmBrainHost(fetch(request.wasmUrl), {
            commonSha: request.commonSha,
            benchmark: { state, requests },
        });
        return result.ok
            ? { op: "started", ok: true, turnsPerMs: result.turnsPerMs }
            : {
                  op: "started",
                  ok: false,
                  reason: result.reason,
                  ...(result.turnsPerMs === undefined ? {} : { turnsPerMs: result.turnsPerMs }),
              };
    } catch (error) {
        return { op: "started", ok: false, reason: (error as Error).message };
    }
};
