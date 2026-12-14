import type { IPremiumTurnAdvice } from "@heroesofcrypto/common/src/premium/fight";
import type { IPremiumTurnBrainSeed } from "@heroesofcrypto/common/src/premium/turn_brain";

import type { BrainWorkerStarted, IBrainWorkerStart } from "../botBrain/protocol";

/** What the page asks its Premium brain worker (premiumBrainWorker.ts). */
export type PremiumBrainWorkerRequest =
    | IBrainWorkerStart
    | {
          readonly op: "suggest";
          readonly id: number;
          readonly gameId: string;
          readonly team: number;
          /** The battle at the player's turn, as the server handed it over (common's capturePremiumTurnState). */
          readonly state: string;
          readonly seed: IPremiumTurnBrainSeed;
      };

/** The worker's answers. */
export type PremiumBrainWorkerReply =
    | BrainWorkerStarted
    | {
          readonly op: "suggested";
          readonly id: number;
          readonly ok: true;
          readonly advice: IPremiumTurnAdvice;
          readonly thinkMs: number;
          /** Searches the clock stopped before the turn budget (a shallower search than the server's). */
          readonly clockCuts: number;
      }
    | { readonly op: "suggested"; readonly id: number; readonly ok: false; readonly reason: string };
