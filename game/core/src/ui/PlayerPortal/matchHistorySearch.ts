import { Artifact } from "@heroesofcrypto/common";

import type { MatchHistoryScope } from "../../api/player_portal_client";
import { getLanguage, t } from "../../i18n/i18n";
import { UNIT_ID_TO_NAME } from "../unit_ui_constants";
import type { PortalMatchData } from "./matchHistoryModel";

export interface MatchHistorySuggestion {
    label: string;
    kind: "artifact" | "creature";
    creatureId?: number;
    imageKey?: string;
    tier?: number;
}

export const normalizeHistorySearch = (value: string): string =>
    value
        .normalize("NFKC")
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();

const artifacts = ([1, 2] as const).flatMap((tier) =>
    Object.entries(tier === 1 ? Artifact.TIER1_ARTIFACTS : Artifact.TIER2_ARTIFACTS)
        .filter(([id]) => Number(id) > 0)
        .map(([id, artifact]) => ({ ...artifact, id: Number(id), tier })),
);

export const matchHistorySuggestions: MatchHistorySuggestion[] = [
    ...[...new Map(artifacts.map((artifact) => [artifact.name, artifact])).values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((artifact): MatchHistorySuggestion => ({
            label: artifact.name,
            kind: "artifact",
            imageKey: artifact.imageKey,
            tier: artifact.tier,
        })),
    ...Object.entries(UNIT_ID_TO_NAME)
        .filter(([id]) => Number(id) > 0)
        .sort(([, a], [, b]) => a.localeCompare(b))
        .map(([id, label]): MatchHistorySuggestion => ({ label, kind: "creature", creatureId: Number(id) })),
];

const catalogNames = [
    ...new Set([
        ...artifacts.map((artifact) => normalizeHistorySearch(artifact.name)),
        ...Object.entries(UNIT_ID_TO_NAME)
            .filter(([id]) => Number(id) > 0)
            .map(([, name]) => normalizeHistorySearch(name)),
    ]),
];

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Per language: each catalogue name as the player reads it, paired with the English name, longest first. */
const localizedNames = new Map<string, Array<{ pattern: RegExp; english: string }>>();

/**
 * The query with every artifact or creature name written in the player's language replaced by its English name:
 * the history (here and on the server) is searched by the English catalogue names, while the box shows and
 * suggests the translated ones. Returns the normalized query.
 */
export const englishHistoryQuery = (query: string, language: string = getLanguage()): string => {
    const normalized = normalizeHistorySearch(query);
    if (!normalized || language === "en") return normalized;
    let names = localizedNames.get(language);
    if (!names) {
        const english = [
            ...new Set([
                ...artifacts.map((artifact) => artifact.name),
                ...Object.entries(UNIT_ID_TO_NAME)
                    .filter(([id]) => Number(id) > 0)
                    .map(([, name]) => name),
            ]),
        ];
        names = english
            .map((name) => ({ local: normalizeHistorySearch(t(name)), english: normalizeHistorySearch(name) }))
            .filter(({ local, english: name }) => local && local !== name)
            .sort((a, b) => b.local.length - a.local.length)
            .map(({ local, english: name }) => ({
                pattern: new RegExp(`(?<=^| )${escapeRegExp(local)}(?= |$)`, "gu"),
                english: name,
            }));
        localizedNames.set(language, names);
    }
    return names.reduce((text, { pattern, english }) => text.replace(pattern, english), normalized);
};

const searchClauses = (query: string): Array<{ text: string; names: string[] }> => {
    const words = normalizeHistorySearch(query).split(/\s+/).filter(Boolean);
    const clauses: Array<{ text: string; names: string[] }> = [];
    for (let start = 0; start < words.length;) {
        let text = words[start];
        let next = start + 1;
        for (let end = words.length; end > start; end--) {
            const phrase = words.slice(start, end).join(" ");
            if (catalogNames.some((name) => name.includes(phrase))) {
                text = phrase;
                next = end;
                break;
            }
        }
        const exact = catalogNames.filter((name) => name === text);
        clauses.push({ text, names: exact.length ? exact : catalogNames.filter((name) => name.includes(text)) });
        start = next;
    }
    return clauses;
};

export const searchPortalMatches = (
    matches: readonly PortalMatchData[],
    query: string,
    scope: MatchHistoryScope = "either",
): PortalMatchData[] => {
    const clauses = searchClauses(query);
    if (clauses.length === 0) return [...matches];
    return matches.filter((match) => {
        const names: string[] = [];
        for (const side of ["player", "opponent"] as const) {
            if (scope !== "either" && scope !== side) continue;
            const creatureIds = side === "player" ? match.creature_ids : match.opponent_creature_ids;
            for (const id of creatureIds ?? []) {
                if (id > 0 && UNIT_ID_TO_NAME[id]) names.push(UNIT_ID_TO_NAME[id]);
            }
            const setup = side === "player" ? match.player_setup : match.opponent_setup;
            for (const artifact of artifacts) {
                const id = artifact.tier === 1 ? setup?.artifact_tier_1 : setup?.artifact_tier_2;
                if (id === artifact.id) names.push(artifact.name);
            }
        }
        const haystack = new Set(names.map(normalizeHistorySearch));
        const opponent = normalizeHistorySearch(match.opponent_username ?? "");
        return clauses.every(
            (clause) =>
                clause.names.some((name) => haystack.has(name)) ||
                clause.text.split(" ").every((word) => opponent.includes(word)),
        );
    });
};

export const matchHistoryPageCursor = (match: PortalMatchData | undefined): string | null => {
    if (!match?.game_id || !Number.isSafeInteger(match.finished_time) || (match.finished_time ?? 0) < 0) return null;
    return btoa(JSON.stringify([match.finished_time, match.game_id]))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
};
