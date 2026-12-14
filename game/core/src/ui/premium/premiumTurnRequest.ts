import type { PlaySnapshot } from "../../api/play_protocol";
import {
    fetchPremium,
    reportPremiumTurn,
    type PremiumAdvice,
    type PremiumTurnAdvice,
    type PremiumTurnPreview,
    type PremiumTurnRequest,
} from "../../api/premium_client";
import type { IPremiumTurnBrainClient } from "../../premiumBrain/premiumTurnBrain";
import { currentPremiumTurn } from "./premiumFightState";

export interface IPremiumTurnPreviewDeps {
    /** The player's team: a browser brain suggests only for its own stacks. */
    readonly team: number;
    readonly load?: (gameId: string, signal: AbortSignal, turn?: PremiumTurnRequest) => Promise<PremiumAdvice>;
    /** This page's Premium brain, if it has one (premiumBrain/premiumTurnBrain.ts); undefined keeps the server's search. */
    readonly brain?: () => Promise<IPremiumTurnBrainClient | undefined>;
    readonly report?: typeof reportPremiumTurn;
}

/** The page's Premium brain, loaded only now: a player without Premium never downloads it. */
export const loadPremiumTurnBrain = (): Promise<IPremiumTurnBrainClient | undefined> =>
    import("../../premiumBrain/premiumTurnBrain").then(
        ({ premiumTurnBrain }) => premiumTurnBrain(),
        () => undefined,
    );

/**
 * One request per battlefield revision, with bounded retries and no publishing after cleanup. With a brain, the server
 * hands over the battle and this browser searches it; a brain that fails leaves the turn to the server's search.
 */
export const startPremiumTurnPreview = (
    snapshot: PlaySnapshot,
    publish: (turn?: PremiumTurnPreview) => void,
    { team, load = fetchPremium, brain, report = reportPremiumTurn }: IPremiumTurnPreviewDeps,
): (() => void) => {
    const controller = new AbortController();
    const signal = controller.signal;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let useBrain = Boolean(brain);
    publish(undefined);
    /** The brain's suggestions for a handed-over turn, reported for measurement; undefined if the brain failed. */
    const searchInBrowser = async (
        client: IPremiumTurnBrainClient,
        turn: PremiumTurnAdvice,
    ): Promise<{ turn: PremiumTurnAdvice; adviceId?: string } | undefined> => {
        if (!turn.state || !turn.seed) return undefined;
        const searched = await client.suggest({ gameId: snapshot.gameId, team, state: turn.state, seed: turn.seed });
        if (!searched || signal.aborted) return undefined;
        if (searched.status !== "ready") return { turn: searched };
        const adviceId = await report(
            snapshot.gameId,
            {
                sequence: searched.sequence,
                lap: searched.lap,
                unitId: searched.unitId,
                options: searched.options.map(({ id, actions }) => ({ id, actions: actions ?? [] })),
            },
            signal,
        ).catch(() => undefined);
        return { turn: searched, ...(adviceId ? { adviceId } : {}) };
    };
    const request = async (): Promise<void> => {
        attempts += 1;
        try {
            const client = useBrain ? await brain?.() : undefined;
            if (signal.aborted) return;
            const advice = await load(
                snapshot.gameId,
                signal,
                client ? { mode: "browser", brain: client.brain } : undefined,
            );
            if (signal.aborted) return;
            let adviceId = advice.adviceId;
            let served = advice;
            if (client && advice.turn?.status === "browser") {
                const searched = await searchInBrowser(client, advice.turn);
                if (signal.aborted) return;
                if (!searched) {
                    // The brain failed: ask the server for this turn's suggestions instead.
                    useBrain = false;
                    void request();
                    return;
                }
                served = { ...advice, turn: searched.turn };
                adviceId = searched.adviceId;
            }
            const turn = currentPremiumTurn(served, snapshot);
            if (turn?.status === "ready") {
                publish({
                    ...turn,
                    gameId: snapshot.gameId,
                    ...(adviceId ? { adviceId } : {}),
                });
                return;
            }
            if (!advice.entitlement.active || turn?.status === "automatic") return;
        } catch {
            if (signal.aborted) return;
        }
        if (attempts < 3) retry = setTimeout(() => void request(), 1500);
    };
    void request();
    return () => {
        controller.abort();
        clearTimeout(retry);
        publish(undefined);
    };
};
