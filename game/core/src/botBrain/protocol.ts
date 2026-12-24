import type { IBotSeatBrainDecision, IBotSeatBrainSeed } from "@heroesofcrypto/common/src/simulation/bot_seat/brain";
import type { FinalistPassOutcome } from "@heroesofcrypto/common/src/simulation/bot_seat/finalist_pass";

/** Starts a brain worker's engine: hocsim.wasm, and the self-test fixture its speed is measured on. */
export interface IBrainWorkerStart {
    readonly op: "start";
    readonly wasmUrl: string;
    readonly stateUrl: string;
    readonly requestsUrl: string;
    /** The common commit this bundle was built from (the module must come from the same). */
    readonly commonSha: string;
}

/** A worker's engine start. A refused start is final for the page: the server keeps the work. */
export type BrainWorkerStarted =
    | { readonly op: "started"; readonly ok: true; readonly turnsPerMs: number }
    | { readonly op: "started"; readonly ok: false; readonly reason: string; readonly turnsPerMs?: number };

/** What the page asks its bot brain worker (botBrainWorker.ts). */
export type BotBrainWorkerRequest =
    | IBrainWorkerStart
    | {
          readonly op: "decide";
          readonly id: number;
          readonly gameId: string;
          readonly team: number;
          readonly state: string;
          readonly seed?: IBotSeatBrainSeed;
      }
    | { readonly op: "release"; readonly gameId: string };

/** The worker's answers. */
export type BotBrainWorkerReply =
    | BrainWorkerStarted
    | {
          readonly op: "decided";
          readonly id: number;
          readonly ok: true;
          readonly decision: IBotSeatBrainDecision;
          readonly thinkMs: number;
          /** Searches of this turn the clock stopped before the turn budget (a weaker decision). */
          readonly clockCuts: number;
          /** How the search's finalist pass ended, for the server's fight log; absent when it had none. */
          readonly finalistPass?: FinalistPassOutcome;
      }
    | { readonly op: "decided"; readonly id: number; readonly ok: false; readonly reason: string };
