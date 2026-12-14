// Army-wide artifacts chosen during the pick phase (one Tier 1 + one Tier 2 per team).
//
// DERIVED from the game, not mirrored by hand. This file used to carry its own copy of every effect string
// with the numbers already written in, and it silently went stale: a balance pass moved Rime Charm's proc
// 30% -> 60%, Giant's Maul 35% -> 40% and Iron Plate 0.7 -> 1, and the codex kept
// advertising the old figures. Reading the same ARTIFACT_POWER table the engine reads means the site cannot
// disagree with the game again, and a rebalance needs no edit here at all.

import {
    formatArtifactDescription,
    TIER1_ARTIFACT_LIST,
    TIER2_ARTIFACT_LIST,
    type ArtifactProperties,
} from "@heroesofcrypto/common/src/artifacts/artifact_properties";
import { catalogIconUrl } from "./catalog-icon";

export type ArtifactTier = 1 | 2;

export interface Artifact {
    tier: ArtifactTier;
    slug: string;
    name: string;
    aliases?: string[];
    icon: string;
    description: string;
    /** The same effect in Russian, with the same numbers. */
    descriptionRu: string;
    /** The same effect in Simplified Chinese, with the same numbers. */
    descriptionZh: string;
    /** True for the "cursed" artifacts that carry a downside — surfaced as a small tag. */
    cursed?: boolean;
}

export const artifactIconUrl = (tier: ArtifactTier, slug: string): string =>
    catalogIconUrl(`/assets/images/artifacts/artifact_t${tier}_${slug}_256.webp`);

/**
 * The codex prints the effect on its own, so it drops the "Artifact." marker the in-game tooltip needs to
 * distinguish an artifact buff from a spell, and the trailing "Lasts till the end of the fight." line that
 * is true of every artifact and therefore says nothing on a page that lists only artifacts.
 */
const codexDescription = (props: ArtifactProperties): string =>
    formatArtifactDescription(props)
        .replace(/^Artifact\.\s*/, "")
        .replace(/\s*Lasts till the end of the fight\.\s*$/, "")
        .trim();

type CardTranslator = (language: "ru" | "zh", english: string) => string;
let cardTranslator: CardTranslator | undefined;

/**
 * The effect in Russian and Chinese is the game's own translation of the English text, numbers included, so a
 * rebalance reaches every language with no edit here, the same way it reaches the English one. The game's
 * dictionaries are far too large for the browser scripts that read this catalogue only for names and icons
 * (the profile and match pages), so units-data, which every page and build step showing a translated effect
 * already loads, hands its translator in, and each card translates its effect when it is first read.
 */
export const provideArtifactTranslator = (translator: CardTranslator): void => {
    cardTranslator = translator;
};

const toArtifact =
    (tier: ArtifactTier) =>
    (props: ArtifactProperties): Artifact => {
        const description = codexDescription(props);
        const translated = new Map<"ru" | "zh", string>();
        const inLanguage = (language: "ru" | "zh"): string => {
            if (!cardTranslator) return description;
            let text = translated.get(language);
            if (text === undefined) {
                text = cardTranslator(language, description);
                translated.set(language, text);
            }
            return text;
        };
        return {
            tier,
            slug: props.slug,
            name: props.name,
            ...(props.slug === "last_fuse" ? { aliases: ["Pyre Oath", "sticky dynamite", "динамит"] } : {}),
            icon: artifactIconUrl(tier, props.slug),
            description,
            get descriptionRu() {
                return inLanguage("ru");
            },
            get descriptionZh() {
                return inLanguage("zh");
            },
            // The downside is stated by the effect text itself, so the tag follows it rather than being a second
            // fact to keep in sync.
            cursed: props.description.startsWith("Cursed:") || undefined,
        };
    };

// Both lists already exclude NO_ARTIFACT and anything disabled, so the codex shows exactly what a player
// can actually be offered in the pick phase.
export const artifacts: Artifact[] = [
    ...TIER1_ARTIFACT_LIST.map(toArtifact(1)),
    ...TIER2_ARTIFACT_LIST.map(toArtifact(2)),
];

export const artifactsCount = artifacts.length;
export const tier1Count = artifacts.filter((a) => a.tier === 1).length;
export const tier2Count = artifacts.filter((a) => a.tier === 2).length;
