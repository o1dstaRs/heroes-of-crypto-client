import type { Language } from "./site-data";

export const knowledgeSections = ["overview", "rules", "units", "abilities", "spells", "artifacts"] as const;
export type KnowledgeSection = (typeof knowledgeSections)[number];
export type KnowledgeCatalogSection = Exclude<KnowledgeSection, "overview">;

export interface KnowledgeEntry {
    key: string;
    section: KnowledgeCatalogSection;
    /** The name the page shows: the game's Russian or Chinese name on those pages. */
    name: string;
    /** The game's English name, which links, AI answers and English searches use (the topic title for rules). */
    englishName: string;
    description: string;
    meta: string;
    image: string;
    /** Set for creature entries, so the result row can compose a portrait instead of showing bare art. */
    creatureSlug?: string;
    target: string;
    searchText: string;
}

interface KnowledgePathOptions {
    section?: KnowledgeSection;
    entry?: string;
    faction?: string;
    query?: string;
}

export const isKnowledgeSection = (value: string | null | undefined): value is KnowledgeSection =>
    knowledgeSections.includes(value as KnowledgeSection);

export const normalizeKnowledgeQuery = (value: string): string =>
    value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase()
        .replace(/[^a-zа-яё0-9%+.\p{Script=Han}-]+/giu, " ")
        .trim();

/** Chinese writes no spaces between words, so a Chinese query or name is matched inside the text, not word by word. */
const HAN = /\p{Script=Han}/u;

export const knowledgeEntryMatches = (searchText: string, query: string): boolean => {
    const normalizedQuery = normalizeKnowledgeQuery(query);
    if (!normalizedQuery) return true;
    const haystack = normalizeKnowledgeQuery(searchText);
    return normalizedQuery.split(/\s+/).every((token) => haystack.includes(token));
};

const knowledgeAiStopWords = new Set([
    "a",
    "about",
    "all",
    "an",
    "and",
    "any",
    "are",
    "best",
    "bring",
    "can",
    "could",
    "do",
    "does",
    "find",
    "for",
    "from",
    "give",
    "how",
    "i",
    "in",
    "is",
    "me",
    "of",
    "on",
    "show",
    "describe",
    "explain",
    "please",
    "say",
    "talk",
    "talking",
    "tell",
    "that",
    "the",
    "to",
    "unit",
    "units",
    "what",
    "which",
    "with",
    "you",
    "а",
    "в",
    "все",
    "где",
    "для",
    "есть",
    "и",
    "из",
    "как",
    "какие",
    "какой",
    "который",
    "мне",
    "может",
    "можно",
    "на",
    "найди",
    "о",
    "покажи",
    "про",
    "с",
    "что",
    "кто",
    "это",
    "юнит",
    "юниты",
    "отряд",
    "отряды",
]);

const knowledgeAiConcepts = [
    [
        "heal",
        "healer",
        "healing",
        "heals",
        "regenerate",
        "regeneration",
        "restore",
        "restoration",
        "revive",
        "resurrect",
        "resurrection",
        "лечит",
        "лечить",
        "лечение",
        "регенерация",
        "восстановление",
        "возрождение",
        "воскресить",
        "воскрешение",
        "治疗",
        "恢复",
        "再生",
        "复活",
    ],
    [
        "dead",
        "death",
        "die",
        "fallen",
        "kill",
        "revive",
        "resurrect",
        "resurrection",
        "смерть",
        "погиб",
        "убить",
        "воскрешение",
        "死亡",
        "阵亡",
        "消灭",
        "复活",
    ],
    [
        "armor",
        "barrier",
        "defence",
        "defense",
        "protect",
        "protection",
        "resist",
        "resistance",
        "shield",
        "броня",
        "защита",
        "сопротивление",
        "щит",
        "护甲",
        "防御",
        "抗性",
        "护盾",
    ],
    ["attack", "damage", "hit", "power", "strike", "атака", "атаковать", "сила", "удар", "урон", "攻击", "伤害"],
    [
        "fast",
        "initiative",
        "move",
        "movement",
        "quick",
        "speed",
        "быстрый",
        "движение",
        "инициатива",
        "скорость",
        "先攻",
        "移动",
        "速度",
    ],
    ["fly", "flying", "flight", "airborne", "летающий", "летать", "полет", "飞行"],
    [
        "archer",
        "distance",
        "range",
        "ranged",
        "shoot",
        "shooter",
        "дальний",
        "дистанция",
        "стрелок",
        "стрельба",
        "远程",
        "射手",
        "射击",
        "射程",
    ],
    ["cast", "caster", "magic", "spell", "колдовство", "маг", "магия", "заклинание", "法术", "魔法", "施法"],
    ["burn", "fire", "flame", "ignite", "lava", "огонь", "ожог", "пламя", "поджог", "лава", "火焰", "灼烧", "熔岩"],
    ["poison", "toxic", "venom", "яд", "ядовитый", "отравление", "中毒", "毒"],
    ["control", "disable", "skip", "stun", "контроль", "оглушение", "пропуск", "眩晕", "控制"],
    ["create", "spawn", "summon", "призвать", "призыв", "создать", "召唤"],
    ["critical", "crit", "luck", "крит", "критический", "удача", "幸运", "暴击"],
    ["morale", "tempo", "turn", "мораль", "темп", "ход", "士气", "回合"],
] as const;

const knowledgeAiConceptByToken = new Map<string, readonly string[]>(
    knowledgeAiConcepts.flatMap((concept) => concept.map((token) => [token, concept] as const)),
);
knowledgeAiConceptByToken.set("back", knowledgeAiConcepts[0]);

const knowledgeAiQueryTokens = (query: string): string[] => {
    const tokens = normalizeKnowledgeQuery(query).split(/\s+/).filter(Boolean);
    const meaningfulTokens = tokens.filter((token) => !knowledgeAiStopWords.has(token));
    return meaningfulTokens.length > 0 ? meaningfulTokens : tokens;
};

const knowledgeAiTermsForToken = (token: string): readonly string[] => knowledgeAiConceptByToken.get(token) ?? [token];

/** The Chinese words of the concepts above, longest first. */
const chineseConceptTerms = [...knowledgeAiConceptByToken.keys()]
    .filter((term) => HAN.test(term))
    .sort((a, b) => b.length - a.length);

/** The game words a Chinese question uses ("哪些单位能治疗" → 治疗), each found once and never inside a longer one. */
const chineseConceptsIn = (token: string): string[] => {
    let rest = token;
    const found: string[] = [];
    for (const term of chineseConceptTerms) {
        if (!rest.includes(term)) continue;
        found.push(term);
        rest = rest.split(term).join(" ");
    }
    return found;
};

/** A term is in the text: as a whole word for alphabetic terms, anywhere for Chinese ones. */
const textHasTerm = (haystack: string, words: ReadonlySet<string>, term: string): boolean =>
    HAN.test(term) ? haystack.includes(term) : words.has(term);

/**
 * A small deterministic semantic rank for the static Knowledge Base index.
 * Exact lexical matches keep their normal rank; related gameplay terms are ranked after them.
 */
export function knowledgeAiSearchRank(name: string, searchText: string, query: string): number {
    const normalizedQuery = normalizeKnowledgeQuery(query);
    if (!normalizedQuery) return 100;
    if (knowledgeEntryMatches(searchText, query)) return knowledgeSearchRank(name, searchText, query);

    const normalizedName = normalizeKnowledgeQuery(name);
    const haystack = normalizeKnowledgeQuery(searchText);
    const nameWords = new Set(normalizedName.split(/\s+/));
    const haystackWords = new Set(haystack.split(/\s+/));
    const queryTokens = knowledgeAiQueryTokens(query);
    let rank = 10;

    for (const token of queryTokens) {
        if (HAN.test(token) && !knowledgeAiConceptByToken.has(token)) {
            // A Chinese question is one unbroken token: it names this entry when it contains the name, and asks
            // about a concept when it contains one of the concept's words.
            if (HAN.test(normalizedName) && token.includes(normalizedName)) continue;
            const concepts = chineseConceptsIn(token);
            if (concepts.length === 0) return Number.POSITIVE_INFINITY;
            for (const concept of concepts) {
                const terms = knowledgeAiTermsForToken(concept);
                if (!terms.some((term) => textHasTerm(haystack, haystackWords, term))) return Number.POSITIVE_INFINITY;
                rank += 2;
            }
            continue;
        }
        const terms = knowledgeAiTermsForToken(token);
        const nameMatch = terms.some((term) => textHasTerm(normalizedName, nameWords, term));
        const textMatch = nameMatch || terms.some((term) => textHasTerm(haystack, haystackWords, term));
        if (!textMatch) return Number.POSITIVE_INFINITY;
        rank += nameMatch ? 0 : 2;
    }

    return rank;
}

/** Lower scores sort closer to the top of search results. */
export function knowledgeSearchRank(name: string, searchText: string, query: string): number {
    const normalizedName = normalizeKnowledgeQuery(name);
    const normalizedQuery = normalizeKnowledgeQuery(query);
    if (!normalizedQuery) return 100;
    if (normalizedName === normalizedQuery) return 0;
    if (normalizedName.startsWith(normalizedQuery)) return 1;
    const nameWords = normalizedName.split(/\s+/);
    const queryWords = normalizedQuery.split(/\s+/);
    if (queryWords.every((queryWord) => nameWords.some((nameWord) => nameWord.startsWith(queryWord)))) return 2;
    if (normalizedName.includes(normalizedQuery)) return 3;
    return normalizeKnowledgeQuery(searchText).indexOf(normalizedQuery) >= 0 ? 4 : 5;
}

const knowledgeEntryPrefixes: Record<KnowledgeCatalogSection, string> = {
    rules: "rule",
    units: "unit",
    abilities: "ability",
    spells: "spell",
    artifacts: "artifact",
};

/** Locale-independent fragment identifier used by catalogue cards and cross-links. */
export function knowledgeEntryId(section: KnowledgeCatalogSection, value: string): string {
    if (section === "rules" && value.startsWith("rules-")) return value.replace(/^rules-/, "rule-");
    const slug = normalizeKnowledgeQuery(value).replace(/[+%.]/g, " ").replace(/\s+/g, "-").replace(/^-|-$/g, "");
    return `${knowledgeEntryPrefixes[section]}-${slug}`;
}

export function searchKnowledgeEntries(
    entries: readonly KnowledgeEntry[],
    query: string,
    section: KnowledgeCatalogSection | "all" = "all",
    limit = 60,
): KnowledgeEntry[] {
    if (!normalizeKnowledgeQuery(query)) return [];
    // A Russian or Chinese page shows the localized name; a player may still type the English one.
    const rank = (entry: KnowledgeEntry) =>
        Math.min(
            knowledgeSearchRank(entry.name, entry.searchText, query),
            knowledgeSearchRank(entry.englishName, entry.searchText, query),
        );
    return entries
        .filter(
            (entry) =>
                (section === "all" || entry.section === section) && knowledgeEntryMatches(entry.searchText, query),
        )
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
        .slice(0, Math.max(0, limit));
}

// The same prefixes as site-data's languagePrefix, which this browser-side module cannot import: site-data pulls
// in the whole unit, ability and spell catalogue.
const knowledgePathPrefix: Readonly<Record<Language, string>> = { en: "", ru: "/ru", zh: "/zh" };

export function knowledgePath(language: Language, options: KnowledgePathOptions = {}): string {
    const base = `${knowledgePathPrefix[language]}/knowledge-base/`;
    const params = new URLSearchParams();
    const section = options.section ?? "overview";
    if (options.entry?.trim()) params.set("entry", options.entry.trim());
    if (options.faction?.trim()) params.set("faction", options.faction.trim().toLowerCase());
    if (options.query?.trim()) params.set("q", options.query.trim());
    const query = params.toString();
    const hash =
        options.entry?.trim() && section !== "overview"
            ? knowledgeEntryId(section, options.entry.trim())
            : section !== "overview"
              ? section
              : "";
    return `${base}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}
