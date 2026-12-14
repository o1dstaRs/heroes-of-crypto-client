import { applyPlurals } from "../../../game/core/src/i18n/plural";
import { byLanguage, intlLocale } from "./localization";
import type { Language } from "./site-data";

export interface PremiumEntitlement {
    active: boolean;
    reason: string;
}
export interface PremiumSnapshot {
    snapshotId: string;
    sourceSha256: string;
    status: string;
    studyProfile: string;
    fights: number;
    createdAt?: string;
    caveats?: string[];
    default?: boolean;
}
export interface PremiumRow {
    key: string;
    ids: number[];
    families: number;
    observations: number;
    score: number;
    interval: [number, number];
    frequency: number;
}
export interface PremiumLibrary {
    scope: { cohort: string; map?: number };
    families: number;
    armies: number;
    maps: { map: number; families: number }[];
    units: PremiumRow[];
    pairs: PremiumRow[];
    triples: PremiumRow[];
    artifactsTier1: PremiumRow[];
    artifactsTier2: PremiumRow[];
    synergies: PremiumRow[];
    plans: PremiumRow[];
    doctrines: PremiumRow[];
    matchups?: PremiumRow[];
}
export interface PremiumLibraryResponse {
    entitlement: PremiumEntitlement;
    snapshots: PremiumSnapshot[];
    snapshot?: PremiumSnapshot;
    library: PremiumLibrary | null;
}
export interface PremiumCatalog {
    units: Record<
        string,
        {
            /** The unit's name in the page's language. */
            name: string;
            /** The game's English name, for rules lookups and the AI's facts; `name` when absent. */
            englishName?: string;
            slug: string;
            anchor: string;
            level: number;
            /** The faction's English key (Life, Nature, Chaos, Might); display it through localizedFactionName. */
            faction: string;
            kit?: {
                role: "ranged" | "support" | "flyer" | "melee";
                width: number;
                height: number;
                amount: number;
                hp: number;
                armor: number;
                damage: string;
                steps: number;
                initiative: number;
                abilities: { name: string; description: string; icon: string }[];
            };
        }
    >;
    artifacts: Record<
        string,
        {
            name: string;
            /** The game's English name, for the AI's facts; `name` when absent. */
            englishName?: string;
            icon: string;
            description: string;
            slug: string;
            anchor: string;
            /** A cursed artifact carries a downside, stated by its description. */
            cursed?: boolean;
        }
    >;
    doctrines: Record<string, { name: string; points: number; description: string }>;
}
export const PREMIUM_COHORTS = [
    "ranked-draft",
    "uniform-mixed",
    "ranged-heavy",
    "ground-melee",
    "flyer-heavy",
    "caster-support",
    "cross-archetype",
] as const;
export const escapePremiumHtml = (value: unknown): string =>
    String(value ?? "").replace(
        /[&<>"']/g,
        (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
    );
export const premiumPercent = (value: number): string => `${(value * 100).toFixed(1)}%`;
/**
 * The page language's text: `t("Level", "Уровень", "等级")`. Russian agrees a noun with the number before it
 * through `{один|несколько|много}` ("5 {пара|пары|пар}" reads "5 пар").
 */
export const premiumText =
    (lang: Language) =>
    (en: string, ru: string, zh: string): string =>
        byLanguage(lang, { en, ru: applyPlurals(ru), zh });
/** A count in the page's number format. */
export const premiumCount = (lang: Language, value: number): string => value.toLocaleString(intlLocale(lang));
/** A Knowledge Base entry on the page language's site. */
export const premiumKnowledgeHref = (lang: Language, anchor: string): string =>
    `${lang === "en" ? "" : `/${lang}`}/knowledge-base/#${anchor}`;
/** A draft level in a tight label: L2, Ур. 2, 2级. */
export const premiumLevelShort = (lang: Language, level: number | string): string =>
    byLanguage(lang, { en: `L${level}`, ru: `Ур. ${level}`, zh: `${level}级` });
/** An artifact tier in a tight label: T1, Т1, 1阶. */
export const premiumTierShort = (lang: Language, tier: number | string): string =>
    byLanguage(lang, { en: `T${tier}`, ru: `Т${tier}`, zh: `${tier}阶` });
/** The English name a catalog unit or artifact is known by in the game's rules and to the AI. */
export const premiumEnglishName = (item: { name: string; englishName?: string }): string =>
    item.englishName ?? item.name;
export function rankPremiumRows(rows: readonly PremiumRow[], minimum: number, sort = "confidence"): PremiumRow[] {
    return rows
        .filter((row) => row.families >= minimum)
        .sort((a, b) => {
            const difference =
                sort === "score"
                    ? b.score - a.score
                    : sort === "frequency"
                      ? b.frequency - a.frequency
                      : b.interval[0] - a.interval[0];
            return difference || b.families - a.families || a.key.localeCompare(b.key);
        });
}
export function premiumPlanLevels(key: string): number[] | null {
    const match = /^P([0-2])-A([0-3])-M([0-3])-S([0-3])-V([0-2])(?:-E([1-3]))?$/.exec(key);
    return match ? match.slice(1).map((value) => Number(value ?? 0)) : null;
}
export function premiumApiUrl(
    resource: "account" | "library" | "crew",
    options: { hostname: string; protocol: string; api?: string; port?: string; production: boolean },
): string {
    const production =
        options.hostname === "heroesofcrypto.io" ||
        options.hostname.endsWith(".heroesofcrypto.io") ||
        options.production;
    const origin = options.port
        ? `${options.protocol}//${options.hostname}:${options.port}`
        : options.api || (production ? "https://game.heroesofcrypto.io" : "http://localhost:3001");
    return `${origin.replace(/\/+$/, "")}/v1/${production ? "" : "game/"}premium/${resource}`;
}
