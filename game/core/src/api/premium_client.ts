import { axiosGameInstance, endpoints } from "./axios";
import type { GameAction, IDraftScoutingContext } from "@heroesofcrypto/common";

import type { PremiumEvidence } from "./premium_search_stream";
export type { PremiumEvidence, PremiumMetricEvidence } from "./premium_search_stream";

export interface PremiumChoice {
    kind: "creature" | "bundle" | "artifact" | "doctrine";
    value: number;
    label: string;
    reasons: string[];
    evidence?: PremiumEvidence;
}
export interface PremiumTurnAdvice {
    sequence: number;
    lap: number;
    unitId: string;
    /** "browser": the server handed this page the battle to search itself (premiumBrain/premiumTurnBrain.ts). */
    status: "ready" | "waiting" | "automatic" | "unavailable" | "browser";
    /** A "browser" turn's battle and its brain's seed (common's capturePremiumTurnState, IPremiumTurnBrainSeed). */
    state?: string;
    seed?: { gridType: number; searchSeed: number };
    options: {
        id: string;
        label: string;
        reasons: string[];
        actions?: GameAction[];
        assessment?: PremiumTurnAssessment;
    }[];
}

export interface PremiumTurnAssessment {
    recommended: boolean;
    purpose: "attack" | "ally-spell" | "enemy-spell" | "spell" | "move" | "wait" | "defend" | "obstacle";
    attackMode: number;
    resources: {
        usesAmmunition: boolean;
        usesSpellCharge: boolean;
        spendsSelfResurrection: boolean;
        usesHourglass: boolean;
        baseMoraleChange: number;
        baseLuckChange: number;
    };
    position?: {
        plannedAnchor: { x: number; y: number };
        crossesLava: boolean;
        crossesWater: boolean;
        touchingEnemies: { id: string; name: string }[];
    };
    rangedInterception?: {
        barrelCells: { x: number; y: number }[];
        continuesAfterBarrels: boolean;
    };
    damage?: {
        kind: "chance-weighted-shot-hp";
        enemyHpLoss: number;
        alliedHpLoss: number;
        primaryHpLoss: number;
        primaryTarget: { id: string; name: string };
        aimedTarget?: { id: string; name: string; hpLoss?: number };
        limits: string[];
    };
}

export interface PremiumTurnPreview extends PremiumTurnAdvice {
    gameId: string;
    adviceId?: string;
}
export interface PremiumSetupComparison {
    budget: number;
    selected: { spent: number; remaining: number };
    recommended: { spent: number; remaining: number };
    changes: {
        kind: string;
        selectedLevel: number;
        recommendedLevel: number;
        pointChange: number;
        selectedEffect: string;
        recommendedEffect: string;
        beneficiaries: string[];
    }[];
    publicOpponentArtifacts: { tier: number; id: number; name: string; effect: string }[];
    caveat: string;
}
export interface PremiumAdvice {
    gameId?: string;
    adviceId?: string;
    setupComparison?: PremiumSetupComparison;
    entitlement: { active: boolean; reason: string };
    stage?: "draft" | "setup" | "board" | "fight";
    revision: string;
    choices?: PremiumChoice[];
    offers?: Pick<PremiumChoice, "kind" | "value" | "label">[];
    draftLevel?: number;
    scouting?: IDraftScoutingContext;
    ownUnits?: number[];
    opponentUnits?: number[];
    doctrine?: number;
    artifactT1?: number;
    artifactT2?: number;
    augments?: { kind: string; value: number }[];
    synergies?: { faction: number; synergy: number; factionName: string; name: string; level: number }[];
    reasons?: string[];
    evidence?: PremiumEvidence;
    snapshot?: { snapshotId: string; fights: number; status: string } | null;
    canAutoArrange?: boolean;
    canUndo?: boolean;
    ready?: boolean;
    budget?: number;
    policy?: string;
    turn?: PremiumTurnAdvice;
}
export type PremiumOperation = "setup" | "automatic" | "formation" | "undo";
const premiumUrl = (id: string): string =>
    `${endpoints.game.playSnapshot.replace("play-snapshot", "premium")}/${encodeURIComponent(id)}`;
/**
 * What a read wants for a fight turn: nothing (`none`: a view that shows no turn, so the server does not search), or the
 * battle for this page's Premium brain (`browser`, with the brain's `<state version>:<common commit>`). Omitted: the
 * server's own suggestions.
 */
export type PremiumTurnRequest = { readonly mode: "none" } | { readonly mode: "browser"; readonly brain: string };
export const fetchPremium = async (
    id = "account",
    signal?: AbortSignal,
    turn?: PremiumTurnRequest,
): Promise<PremiumAdvice> =>
    (
        await axiosGameInstance.get<PremiumAdvice>(premiumUrl(id), {
            signal,
            ...(turn
                ? { params: turn.mode === "none" ? { turn: "none" } : { turn: "browser", brain: turn.brain } }
                : {}),
        })
    ).data;

/** The options this page's brain suggested for the player's turn, measured like the server's; resolves the advice id. */
export const reportPremiumTurn = async (
    gameId: string,
    report: { sequence: number; lap: number; unitId: string; options: { id: string; actions: GameAction[] }[] },
    signal?: AbortSignal,
): Promise<string | undefined> =>
    (
        await axiosGameInstance.post<{ adviceId: string | null }>(
            premiumUrl(gameId),
            { operation: "turn", ...report },
            { signal },
        )
    ).data.adviceId ?? undefined;
export const applyPremium = async (
    gameId: string,
    revision: string,
    operation: PremiumOperation,
): Promise<PremiumAdvice> =>
    (await axiosGameInstance.post<PremiumAdvice>(premiumUrl(gameId), { revision, operation })).data;

export const reportPremiumAdviceView = async (
    gameId: string,
    adviceId: string,
    signal?: AbortSignal,
): Promise<void> => {
    await axiosGameInstance.post(premiumUrl(gameId), { operation: "view", adviceId }, { signal });
};
