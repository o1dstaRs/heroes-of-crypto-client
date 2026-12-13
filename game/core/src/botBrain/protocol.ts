import type { IBotSeatBrainDecision, IBotSeatBrainSeed } from "@heroesofcrypto/common/src/simulation/bot_seat/brain";

/** What the page asks its bot brain worker (botBrainWorker.ts). */
export type BotBrainWorkerRequest =
    | {
          readonly op: "start";
          /** hocsim.wasm, and the self-test fixture its speed is measured on. */
          readonly wasmUrl: string;
          readonly stateUrl: string;
          readonly requestsUrl: string;
          /** The common commit this bundle was built from (the module must come from the same). */
          readonly commonSha: string;
      }
    | {
          readonly op: "decide";
          readonly id: number;
          readonly gameId: string;
          readonly team: number;
          readonly state: string;
          readonly seed?: IBotSeatBrainSeed;
      }
    | { readonly op: "release"; readonly gameId: string };

/** The worker's answers. A refused start is final for the page: the server's workers keep the turns. */
export type BotBrainWorkerReply =
    | { readonly op: "started"; readonly ok: true; readonly turnsPerMs: number }
    | { readonly op: "started"; readonly ok: false; readonly reason: string; readonly turnsPerMs?: number }
    | {
          readonly op: "decided";
          readonly id: number;
          readonly ok: true;
          readonly decision: IBotSeatBrainDecision;
          readonly thinkMs: number;
          /** Searches of this turn the clock stopped before the turn budget (a weaker decision). */
          readonly clockCuts: number;
      }
    | { readonly op: "decided"; readonly id: number; readonly ok: false; readonly reason: string };
