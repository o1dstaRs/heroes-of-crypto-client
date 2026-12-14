import { PortalMatchKind, type ResponsePlayerPortalObject } from "@heroesofcrypto/common";
import { siteUrlBase } from "../../api/site_origin";
import { getLanguage, intlLocale, siteLanguagePrefix, tf } from "../../i18n/i18n";
import { casualtyPercent } from "../exitRules/exitRulesModel";

type PortalMatchBase = NonNullable<ResponsePlayerPortalObject["recent_matches"]>[number];

export interface PortalUnitPerformanceData {
    creature_id?: number;
    damage_dealt?: number;
}

export interface PortalMatchSetupData {
    artifact_tier_1?: number;
    artifact_tier_2?: number;
    doctrine?: number;
    augment_placement?: number;
    augment_armor?: number;
    augment_might?: number;
    augment_empower?: number;
    augment_sniper?: number;
    augment_movement?: number;
    synergies?: string[];
    complete?: boolean;
}

export type MatchAugmentKind = "Placement" | "Armor" | "Might" | "Empower" | "Sniper" | "Movement";

export interface MatchAugmentChoice {
    kind: MatchAugmentKind;
    level: number;
}

export interface MatchTeamSetup {
    artifactTier1: number;
    artifactTier2: number;
    doctrine: number;
    augments: MatchAugmentChoice[];
    synergies: string[];
    available: boolean;
    complete: boolean;
}

/**
 * Forward-compatible view of PortalMatch. The optional fields are duplicated here so the client can
 * ship alongside the protobuf update without coupling this component to generated-code timing.
 */
export type PortalMatchData = PortalMatchBase & {
    duration_ms?: number;
    total_laps?: number;
    player_damage?: number;
    opponent_damage?: number;
    replay_available?: boolean;
    player_top_units?: PortalUnitPerformanceData[];
    opponent_top_units?: PortalUnitPerformanceData[];
    draw?: boolean;
    player_abandoned?: boolean;
    player_setup?: PortalMatchSetupData;
    opponent_setup?: PortalMatchSetupData;
    match_kind?: PortalMatchKind;
    mmr_before?: number;
    mmr_after?: number;
    mmr_delta?: number;
    gold_earned?: number;
    opponent_player_id?: string;
    outcome_reason?: string;
    // Exit rules: the board casualties when an early ending resolved, and who left ("player", "opponent", "both").
    exit_recorded?: boolean;
    exit_casualty_bp?: number;
    exit_leaver?: string;
    /** Dev-preview enrichment; live history resolves the opponent's current public standing on demand. */
    opponent_mmr?: number;
    opponent_standing_title?: string;
    opponent_leaderboard_rank?: number;
};

export type MatchHistoryFilter = "all" | "wins" | "losses";
export type MatchResultTone = "draw" | "loss" | "win";

export interface MatchResultPresentation {
    detail: string;
    // Slots for a detail template ("You abandoned at {pct}% casualties"); render with tf.
    detailParams?: Record<string, number>;
    // "Unscored" / "Voided": an early exit or a server problem left the match without a result (exit rules).
    label: "Defeat" | "Draw" | "Victory" | "Unscored" | "Voided";
    tone: MatchResultTone;
}

export type MatchKindTone = "calibration" | "lobby" | "ranked" | "unknown";

export interface MatchKindPresentation {
    label: "Calibration" | "Lobby" | "Match" | "Ranked";
    /**
     * Why a CALIBRATION match's own outcome_reason kept it from advancing the calibration counter —
     * empty for every other reason (a fully played-out "normal" game, or a non-calibration match kind).
     * Only "normal" advances the counter (ranked_math.ts RankedOutcomeReason); a forfeit or disconnect
     * still moves MMR and win/loss at reduced weight, so the badge alone reads identically to a game
     * that counted, and this is the string that explains the difference.
     */
    detail: string;
    /**
     * Whether this kind's MMR movement is shown to the player. Calibration games DO move a rating, but
     * it is the *provisional* one the server deliberately keeps hidden (ranked_math.ts: "Calibrating
     * players track a hidden provisional MMR"), and for a fresh calibrator it does not even decide
     * where they place — that comes from the calibration WIN COUNT via seedMmrForCalibrationWins. So a
     * "MMR -40" on a placement game reads as a penalty the player can neither see the total of nor act
     * on. The number stays in the history record for audit; it just is not surfaced here.
     */
    showsMmr: boolean;
    /**
     * Whether this kind can pay currency. Calibration CAN: placement games mint nothing from the
     * result itself (the server gates that on `goldMintingEnabled && !calibrating`), but a player who
     * wagered on their own game still takes the pot, credited straight to the profile by wager.ts with
     * no calibration gate. So the reward is real during placement and the chip stays.
     */
    showsGold: boolean;
    tone: MatchKindTone;
}

const finiteNonNegative = (value: number | undefined): number =>
    Number.isFinite(value) ? Math.max(0, Number(value)) : 0;

const nonNegativeInteger = (value: number | undefined): number => Math.floor(finiteNonNegative(value));

/** Normalizes the optional wire setup while preserving message presence for legacy-match fallback UI. */
export const normalizeMatchSetup = (setup: PortalMatchSetupData | undefined): MatchTeamSetup => {
    const complete = setup?.complete === true;
    const placement = Math.min(2, nonNegativeInteger(setup?.augment_placement));
    const leveledAugments: Array<[MatchAugmentKind, number]> = [
        ["Armor", Math.min(3, nonNegativeInteger(setup?.augment_armor))],
        ["Might", Math.min(3, nonNegativeInteger(setup?.augment_might))],
        ["Empower", Math.min(3, nonNegativeInteger(setup?.augment_empower))],
        ["Sniper", Math.min(3, nonNegativeInteger(setup?.augment_sniper))],
        ["Movement", Math.min(2, nonNegativeInteger(setup?.augment_movement))],
    ];

    return {
        artifactTier1: nonNegativeInteger(setup?.artifact_tier_1),
        artifactTier2: nonNegativeInteger(setup?.artifact_tier_2),
        doctrine: nonNegativeInteger(setup?.doctrine),
        // Placement's enum is zero-based: value 0 is the free Level 1 choice, not "none".
        augments: complete
            ? [
                  { kind: "Placement", level: placement + 1 },
                  ...leveledAugments.filter(([, level]) => level > 0).map(([kind, level]) => ({ kind, level })),
              ]
            : [],
        synergies: complete
            ? [
                  ...new Set(
                      (setup?.synergies ?? []).map((synergy) => synergy.trim()).filter((synergy) => synergy.length > 0),
                  ),
              ]
            : [],
        available: !!setup,
        complete,
    };
};

// The same details with the board casualties the exit resolved at, when the result recorded them.
const DETAIL_WITH_CASUALTIES: Record<string, string> = {
    "You abandoned": "You abandoned at {pct}% casualties",
    "Opponent abandoned": "Opponent abandoned at {pct}% casualties",
    "You conceded": "You conceded at {pct}% casualties",
    "Opponent conceded": "Opponent conceded at {pct}% casualties",
};

export const matchResultPresentation = (match: PortalMatchData): MatchResultPresentation => {
    const reason = match.outcome_reason ?? "";
    const exitParams = match.exit_recorded ? { pct: casualtyPercent(match.exit_casualty_bp ?? 0) } : undefined;
    if (reason === "void") {
        return { detail: "Server problem, match voided", label: "Voided", tone: "draw" };
    }
    if (reason === "unscored") {
        if (exitParams && (match.exit_leaver === "player" || match.exit_leaver === "opponent")) {
            const detail =
                match.exit_leaver === "player"
                    ? "You left at {pct}% casualties, so the match is unscored"
                    : "Your opponent left at {pct}% casualties, so the match is unscored";
            return { detail, detailParams: exitParams, label: "Unscored", tone: "draw" };
        }
        return { detail: "An early exit left this match unscored", label: "Unscored", tone: "draw" };
    }
    let detail = match.abandoned ? (match.player_abandoned ? "You left" : "Opponent left") : "";
    if (reason === "abandon") {
        detail = match.won ? "Opponent abandoned" : "You abandoned";
    } else if (reason === "concede" && !match.abandoned && !match.draw) {
        detail = match.won ? "Opponent conceded" : "You conceded";
    }
    const withCasualties = exitParams ? DETAIL_WITH_CASUALTIES[detail] : undefined;
    const shown = withCasualties ? { detail: withCasualties, detailParams: exitParams } : { detail };
    if (match.draw) {
        return { ...shown, label: "Draw", tone: "draw" };
    }
    return match.won ? { ...shown, label: "Victory", tone: "win" } : { ...shown, label: "Defeat", tone: "loss" };
};

// No "concede" entry: under the exit rules a Concede counts toward calibration, and the history row can't tell a
// concede settled before the rules from one settled after them.
const CALIBRATION_MISS_DETAIL: Record<string, string> = {
    abandon: "Didn't count toward calibration — the opponent abandoned",
    unscored: "Didn't count — an early exit left the match unscored",
    void: "Didn't count — the match was voided",
    disconnect: "Didn't count toward calibration — a player disconnected",
    double_disconnect: "Didn't count toward calibration — both players disconnected",
    cancel: "Didn't count toward calibration — cancelled before it started",
};

export const matchKindPresentation = (match: PortalMatchData): MatchKindPresentation => {
    const reason = match.outcome_reason ?? "";
    const calibrationDetail = reason && reason !== "normal" ? (CALIBRATION_MISS_DETAIL[reason] ?? "") : "";
    switch (match.match_kind) {
        case PortalMatchKind.RANKED:
            return { detail: "", label: "Ranked", showsGold: true, showsMmr: true, tone: "ranked" };
        case PortalMatchKind.CALIBRATION:
            return {
                detail: calibrationDetail,
                label: "Calibration",
                showsGold: true,
                showsMmr: false,
                tone: "calibration",
            };
        case PortalMatchKind.LOBBY:
            return { detail: "", label: "Lobby", showsGold: false, showsMmr: false, tone: "lobby" };
        default:
            return { detail: "", label: "Match", showsGold: false, showsMmr: false, tone: "unknown" };
    }
};

export const formatSignedMatchValue = (value: number | undefined): string => {
    if (!Number.isFinite(value)) {
        return "";
    }
    const normalized = Math.round(Number(value));
    return normalized > 0 ? `+${normalized}` : String(normalized);
};

export const filterPortalMatches = (
    matches: readonly PortalMatchData[],
    filter: MatchHistoryFilter,
): PortalMatchData[] => {
    if (filter === "wins") {
        return matches.filter((match) => !match.draw && !!match.won);
    }
    if (filter === "losses") {
        return matches.filter((match) => !match.draw && !match.won);
    }
    return [...matches];
};

export const formatMatchDuration = (durationMs: number | undefined): string => {
    const totalSeconds = Math.floor(finiteNonNegative(durationMs) / 1000);
    if (totalSeconds <= 0) {
        return "";
    }
    if (totalSeconds < 60) {
        return tf("{seconds}s", { seconds: totalSeconds });
    }
    const totalMinutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (totalMinutes < 60) {
        return seconds
            ? tf("{minutes}m {seconds}s", { minutes: totalMinutes, seconds })
            : tf("{minutes}m", { minutes: totalMinutes });
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes ? tf("{hours}h {minutes}m", { hours, minutes }) : tf("{hours}h", { hours });
};

export const formatMatchDamage = (damage: number | undefined, language: string = getLanguage()): string => {
    const normalized = Math.round(finiteNonNegative(damage));
    if (normalized < 1000) {
        return String(normalized);
    }
    if (language !== "en") {
        // "12,3 тыс." / "1.2万": each language abbreviates large numbers its own way (Chinese counts in 万).
        return new Intl.NumberFormat(intlLocale(language), { notation: "compact", maximumFractionDigits: 1 }).format(
            normalized,
        );
    }
    if (normalized < 1_000_000) {
        const value = normalized / 1000;
        return `${value >= 100 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, "")}k`;
    }
    const value = normalized / 1_000_000;
    return `${value.toFixed(1).replace(/\.0$/, "")}m`;
};

export const normalizePerformances = (
    performances: readonly PortalUnitPerformanceData[] | undefined,
): PortalUnitPerformanceData[] =>
    (performances ?? [])
        .filter((performance) => finiteNonNegative(performance.creature_id) > 0)
        .map((performance) => ({
            creature_id: finiteNonNegative(performance.creature_id),
            damage_dealt: finiteNonNegative(performance.damage_dealt),
        }))
        .sort((a, b) => (b.damage_dealt ?? 0) - (a.damage_dealt ?? 0));

export const matchReplayPath = (match: PortalMatchData): string =>
    `/game/${encodeURIComponent(match.game_id ?? "")}/replay?team=${encodeURIComponent(String(match.team ?? 0))}`;

export const matchOpponentProfileHref = (match: PortalMatchData, language: string): string => {
    const playerId = (match.opponent_player_id ?? "").trim();
    if (!playerId) {
        return "";
    }

    const url = new URL(`${siteLanguagePrefix(language)}/profile/`, siteUrlBase());
    url.searchParams.set("playerId", playerId);
    const username = (match.opponent_username ?? "").trim();
    if (username) {
        url.searchParams.set("username", username);
    }
    return url.toString();
};
