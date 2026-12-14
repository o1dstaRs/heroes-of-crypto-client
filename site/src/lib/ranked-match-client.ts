import {
    normalizeRankedMatchExit,
    normalizeRankedMatchReason,
    normalizeRankedMatchResult,
    type RankedMatchExit,
    type RankedMatchReason,
    type RankedMatchResult,
} from "./ranked-exit";
import { isPublicRankedPlayerId } from "./ranked-profile-client";
import { normalizeSeasonCurrency, type SeasonCurrency } from "./season-currency";
import type { Language } from "./site-data";

export type RankedMatchSide = "left" | "right";

export interface PublicRankedMatchPlayer {
    playerId: string;
    username: string;
    side: RankedMatchSide;
    result: RankedMatchResult;
    mmrBefore: number;
    mmrAfter: number;
    delta: number;
    goldEarned: number;
    calibration: boolean;
}

export interface RankedMatchUnitPerformance {
    creatureId: number;
    damageDealt: number;
}

export interface RankedMatchTeamSetup {
    artifactTier1: number;
    artifactTier2: number;
    doctrine: number;
    augmentPlacement: number;
    augmentArmor: number;
    augmentMight: number;
    augmentEmpower: number;
    augmentSniper: number;
    augmentMovement: number;
    synergies: string[];
}

export interface PublicRankedMatchStats {
    totalLaps: number;
    gridType: number;
    // These mirror the ranked-match wire payload verbatim. The seats are called LEFT/RIGHT in prose and UI,
    // but the API keys stay lower/upper — the server kept every stored key through that rename, so renaming
    // them here would both read nothing off the response and hand consumers fields they do not ask for.
    leftDamage: number;
    rightDamage: number;
    leftCreatureIds: number[];
    rightCreatureIds: number[];
    leftPerformers: RankedMatchUnitPerformance[];
    rightPerformers: RankedMatchUnitPerformance[];
    leftSetup: RankedMatchTeamSetup;
    rightSetup: RankedMatchTeamSetup;
    setupRecorded: boolean;
    replayAvailable: boolean;
}

export interface PublicRankedMatchSeason {
    sequence: number;
    name: string;
    startsAt: number;
    endsAt: number;
    currency: SeasonCurrency;
}

export interface PublicRankedMatch {
    gameId: string;
    finishedTime: number;
    durationMs: number;
    leftCreatureIds: number[];
    rightCreatureIds: number[];
    // "none": unscored or voided (exit rules), with no winner and no rating change.
    outcome: "win" | "draw" | "none";
    reason: RankedMatchReason;
    // How an early ending was resolved; null for a played-out game or an older record.
    exit: RankedMatchExit | null;
    winnerPlayerId: string;
    seasonSequence: number;
    season: PublicRankedMatchSeason | null;
    players: [PublicRankedMatchPlayer, PublicRankedMatchPlayer];
    stats: PublicRankedMatchStats | null;
}

type UnknownRecord = Record<string, unknown>;

const asRecord = (value: unknown): UnknownRecord | null =>
    value !== null && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;

const asString = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const asNumber = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

const asInteger = (value: unknown): number => Math.trunc(asNumber(value));

const nonNegativeInteger = (value: unknown): number => Math.max(0, asInteger(value));

const normalizeReason = normalizeRankedMatchReason;

const normalizeResult: (value: unknown) => RankedMatchResult = normalizeRankedMatchResult;

const normalizeSide = (value: unknown): RankedMatchSide | null =>
    value === "left" || value === "right" ? value : null;

const normalizePlayer = (value: unknown): PublicRankedMatchPlayer | null => {
    const row = asRecord(value);
    if (!row) return null;
    const playerId = asString(row.playerId);
    const side = normalizeSide(row.side);
    if (!isPublicRankedPlayerId(playerId) || !side) return null;
    return {
        playerId,
        username: asString(row.username) || "Unknown",
        side,
        result: normalizeResult(row.result),
        mmrBefore: nonNegativeInteger(row.mmrBefore),
        mmrAfter: nonNegativeInteger(row.mmrAfter),
        delta: asInteger(row.delta),
        goldEarned: nonNegativeInteger(row.goldEarned),
        calibration: row.calibration === true,
    };
};

const normalizePerformance = (value: unknown): RankedMatchUnitPerformance | null => {
    const row = asRecord(value);
    if (!row) return null;
    const creatureId = nonNegativeInteger(row.creatureId);
    if (!creatureId) return null;
    return { creatureId, damageDealt: nonNegativeInteger(row.damageDealt) };
};

const normalizeCreatureIds = (value: unknown): number[] =>
    (Array.isArray(value) ? value : []).map(nonNegativeInteger).filter((creatureId) => creatureId > 0);

const normalizeSetup = (value: unknown): RankedMatchTeamSetup => {
    const row = asRecord(value) ?? {};
    return {
        artifactTier1: nonNegativeInteger(row.artifactTier1),
        artifactTier2: nonNegativeInteger(row.artifactTier2),
        doctrine: nonNegativeInteger(row.doctrine),
        augmentPlacement: nonNegativeInteger(row.augmentPlacement),
        augmentArmor: nonNegativeInteger(row.augmentArmor),
        augmentMight: nonNegativeInteger(row.augmentMight),
        augmentEmpower: nonNegativeInteger(row.augmentEmpower),
        augmentSniper: nonNegativeInteger(row.augmentSniper),
        augmentMovement: nonNegativeInteger(row.augmentMovement),
        synergies: [
            ...new Set(
                (Array.isArray(row.synergies) ? row.synergies : [])
                    .map(asString)
                    .filter((synergy) => synergy.length > 0),
            ),
        ],
    };
};

const normalizeStats = (value: unknown): PublicRankedMatchStats | null => {
    const row = asRecord(value);
    if (!row) return null;
    const performances = (candidate: unknown): RankedMatchUnitPerformance[] =>
        (Array.isArray(candidate) ? candidate : [])
            .map(normalizePerformance)
            .filter((entry): entry is RankedMatchUnitPerformance => entry !== null)
            .sort((left, right) => right.damageDealt - left.damageDealt || left.creatureId - right.creatureId);
    return {
        totalLaps: nonNegativeInteger(row.totalLaps),
        gridType: nonNegativeInteger(row.gridType),
        leftDamage: nonNegativeInteger(row.leftDamage),
        rightDamage: nonNegativeInteger(row.rightDamage),
        leftCreatureIds: normalizeCreatureIds(row.leftCreatureIds),
        rightCreatureIds: normalizeCreatureIds(row.rightCreatureIds),
        leftPerformers: performances(row.leftPerformers),
        rightPerformers: performances(row.rightPerformers),
        leftSetup: normalizeSetup(row.leftSetup),
        rightSetup: normalizeSetup(row.rightSetup),
        setupRecorded: row.setupRecorded === true,
        replayAvailable: row.replayAvailable === true,
    };
};

const normalizeSeason = (value: unknown): PublicRankedMatchSeason | null => {
    const row = asRecord(value);
    if (!row) return null;
    const sequence = nonNegativeInteger(row.sequence);
    const name = asString(row.name);
    if (!sequence || !name) return null;
    return {
        sequence,
        name,
        startsAt: nonNegativeInteger(row.startsAt),
        endsAt: nonNegativeInteger(row.endsAt),
        currency: normalizeSeasonCurrency(row.currency),
    };
};

export const isPublicRankedGameId = (value: string): boolean => value.length === 36 && /^[a-zA-Z0-9-]+$/.test(value);

export function normalizePublicRankedMatch(value: unknown): PublicRankedMatch | null {
    const row = asRecord(value);
    if (!row) return null;
    const gameId = asString(row.gameId);
    if (!isPublicRankedGameId(gameId)) return null;
    const players = (Array.isArray(row.players) ? row.players : [])
        .map(normalizePlayer)
        .filter((player): player is PublicRankedMatchPlayer => player !== null)
        .sort((left, right) => (left.side === right.side ? 0 : left.side === "left" ? -1 : 1));
    if (players.length !== 2 || players[0]?.side !== "left" || players[1]?.side !== "right") return null;
    const winnerPlayerId = asString(row.winnerPlayerId);
    const season = normalizeSeason(row.season);
    return {
        gameId,
        finishedTime: nonNegativeInteger(row.finishedTime),
        durationMs: nonNegativeInteger(row.durationMs),
        leftCreatureIds: normalizeCreatureIds(row.leftCreatureIds),
        rightCreatureIds: normalizeCreatureIds(row.rightCreatureIds),
        outcome: row.outcome === "win" ? "win" : row.outcome === "none" ? "none" : "draw",
        reason: normalizeReason(row.reason),
        exit: normalizeRankedMatchExit(row.exit),
        winnerPlayerId: isPublicRankedPlayerId(winnerPlayerId) ? winnerPlayerId : "",
        seasonSequence: nonNegativeInteger(row.seasonSequence) || season?.sequence || 0,
        season,
        players: [players[0], players[1]],
        stats: normalizeStats(row.stats),
    };
}

export interface RankedMatchUrlOptions {
    baseUrl?: string;
    production?: boolean;
}

const runtimeIsProduction = (): boolean => {
    const hostname = globalThis.location?.hostname ?? "";
    return (
        hostname === "heroesofcrypto.io" ||
        hostname.endsWith(".heroesofcrypto.io") ||
        (import.meta.env.VITE_IS_PROD !== "false" && import.meta.env.PROD === true) ||
        import.meta.env.VITE_IS_PROD === "true"
    );
};

const sameHostOrigin = (port: string | number | undefined): string | undefined => {
    if (!port || typeof globalThis.location === "undefined") return undefined;
    return `${globalThis.location.protocol}//${globalThis.location.hostname}:${port}`;
};

const runtimeBaseUrl = (production: boolean): string =>
    String(
        sameHostOrigin(import.meta.env.VITE_ARENA_SAME_HOST_API_PORT as string | undefined) ||
            import.meta.env.VITE_HOST_MATCHMAKING_API ||
            import.meta.env.VITE_MATCHMAKING_API ||
            (production ? "https://mm.heroesofcrypto.io" : "http://localhost:3001"),
    ).replace(/\/+$/, "");

export function buildPublicRankedMatchUrl(gameId: string, options: RankedMatchUrlOptions = {}): string {
    if (!isPublicRankedGameId(gameId)) throw new Error("invalid_game_id");
    const production = options.production ?? runtimeIsProduction();
    const baseUrl = (options.baseUrl ?? runtimeBaseUrl(production)).replace(/\/+$/, "");
    const path = production ? "/v1/ranked-match" : "/v1/mm/ranked-match";
    return `${baseUrl}${path}/${encodeURIComponent(gameId)}`;
}

export async function fetchPublicRankedMatch(gameId: string): Promise<PublicRankedMatch> {
    const response = await fetch(buildPublicRankedMatchUrl(gameId), {
        cache: "no-store",
        headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`Ranked match request failed with status ${response.status}`);
    const match = normalizePublicRankedMatch(await response.json());
    if (!match) throw new Error("Ranked match response was malformed");
    return match;
}

export function buildRankedMatchPagePath(gameId: string, playerId: string, language: Language): string {
    const params = new URLSearchParams({ gameId });
    if (isPublicRankedPlayerId(playerId)) params.set("playerId", playerId);
    return `${language === "en" ? "" : `/${language}`}/match/?${params.toString()}`;
}
