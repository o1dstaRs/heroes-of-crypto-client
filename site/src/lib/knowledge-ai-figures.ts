/**
 * Which cited knowledge-base entries can be drawn as a picture in an AI answer, and how to find
 * the picture the catalog already rendered for them.
 */

import { catalogIconUrl } from "./catalog-icon";
import type { KnowledgeAiLanguage } from "./knowledge-ai-client";

const VISUAL_SOURCE_TYPES = new Set(["unit", "faction", "ability", "artifact", "spell"]);
const FACTION_SLUGS = new Set(["life", "chaos", "might", "nature"]);

export const isVisualKnowledgeSource = (type: string): boolean => VISUAL_SOURCE_TYPES.has(type);

/**
 * The catalog fragment for a source (`unit-hydra`), from its link hash or, failing that, its id.
 * Russian answers name a unit "Медуза (Medusa)", so the id is the stable key, not the label.
 */
export const knowledgeSourceTarget = (source: { id: string; href: string }): string => {
    const hashIndex = source.href.lastIndexOf("#");
    if (hashIndex >= 0 && hashIndex < source.href.length - 1) {
        const hash = source.href.slice(hashIndex + 1);
        try {
            return decodeURIComponent(hash);
        } catch {
            return hash;
        }
    }
    const colon = source.id.indexOf(":");
    if (colon > 0) return `${source.id.slice(0, colon)}-${source.id.slice(colon + 1)}`;
    return "";
};

/** The in-game English name, pulled out of a Russian or Chinese label that keeps it in brackets. */
export const englishNameInSource = (name: string): string => {
    const match = name.match(/[(（]([^()（）]+)[)）]\s*$/);
    return (match?.[1] ?? name).trim();
};

/**
 * A site link in an answer, on the answer language's pages. The service links a Chinese answer to the English
 * pages (its knowledge graph has English and Russian paths only), so a Chinese reader is sent to the same page
 * under /zh/, which mirrors every English and Russian page.
 */
export const localizedKnowledgeHref = (href: string, language: KnowledgeAiLanguage): string => {
    const path = href.replace(/[?#].*$/, "");
    const isPage =
        href.startsWith("/") && !href.startsWith("//") && !/^\/(?:assets|api|ai)\//.test(path) && !/\.\w+$/.test(path);
    if (language !== "zh" || !isPage || /^\/zh(?:\/|$)/.test(path)) {
        return href;
    }
    return /^\/ru(?:\/|$)/.test(path) ? `/zh${href.slice("/ru".length)}` : `/zh${href}`;
};

/**
 * "Curse (downside)" is an artifact penalty, not the Curse spell. The answer linker must leave that
 * label as plain text, or the spell icon appears beside a cost that spell does not apply.
 */
export const isDownsideQualifier = (textAfterName: string): boolean =>
    /^\s*[(（]\s*(?:(?:downside|недостаток)(?![\p{L}\p{N}])|代价)/iu.test(textAfterName);

/** Faction crest, or undefined when the source is not one of the four factions. */
export const factionImagePath = (source: { id: string; name: string }): string | undefined => {
    const fromId = source.id.startsWith("faction:") ? source.id.slice("faction:".length) : "";
    const slug = (fromId || source.name).toLowerCase().replace(/[^a-z]/g, "");
    if (!FACTION_SLUGS.has(slug)) return undefined;
    return catalogIconUrl(`/assets/images/units/factions/${slug}_128.webp`);
};
