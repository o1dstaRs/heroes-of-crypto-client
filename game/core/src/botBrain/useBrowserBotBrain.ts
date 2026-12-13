import { useEffect } from "react";

import { answerBrowserBrainTurn, claimBrowserBrainTurn } from "../api/ranked_play_client";
import { browserBotBrainEngine } from "./pageEngine";
import { runBrowserBotBrain } from "./runBrowserBotBrain";

/**
 * While `active` (this player's own casual vs-AI fight is on), this browser searches the bot's turns
 * (runBrowserBotBrain.ts). The server decides whether the fight qualifies and takes every turn the page does not answer.
 */
export function useBrowserBotBrain(gameId: string | undefined, active: boolean): void {
    useEffect(() => {
        if (!gameId || !active) return undefined;
        return runBrowserBotBrain(gameId, {
            engine: browserBotBrainEngine,
            claim: claimBrowserBrainTurn,
            answer: answerBrowserBrainTurn,
        });
    }, [gameId, active]);
}
