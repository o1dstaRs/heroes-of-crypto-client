import effectsJson from "@heroesofcrypto/common/src/configuration/effects.json";

import { artifacts } from "./artifacts-data";
import type { KnowledgeNode } from "./knowledge/graph-types";
import { localizedGameName } from "./localized-game-name";
import { abilityNote, artifactNote, effectNote, spellNote } from "./mechanics";
import { spells } from "./spells-data";
import { abilityDescription, gameCardTemplate } from "./units-data";

const spellsByName = new Map(spells.map((spell) => [spell.name, spell]));
const artifactsByName = new Map(artifacts.map((artifact) => [artifact.name, artifact]));
const rawEffects = effectsJson as unknown as Record<string, { desc: string; power: number } | number>;

/** A status effect's card in the game's Chinese, filled like the graph's English (see graph-builder). */
function effectCard(name: string): string | undefined {
    const raw = rawEffects[name];
    if (typeof raw !== "object") return undefined;
    // graph-builder corrects the game's Deep Wounds text the same way in English: every attacker reads the total.
    if (name === "Deep Wounds")
        return "拥有深度创伤技能的单位每次攻击此目标都会造成额外伤害，提高的百分比等于创伤总值。";
    return gameCardTemplate("zh", raw.desc)?.replace(/\{\}/g, raw.power > 0 ? String(raw.power) : "由施加者决定的数值");
}

/**
 * The Chinese preview of an entry the game itself describes (its card text in the game's Chinese, then the site's
 * "How it works" note). The graph is written in English and Russian only; other entries have no Chinese preview and
 * the page offers to open the Chinese knowledge base instead.
 */
function chineseText(node: KnowledgeNode, nameZh: string): string | undefined {
    const [card, note] =
        node.type === "ability"
            ? [abilityDescription(node.name, "zh"), abilityNote(node.name, "zh")]
            : node.type === "effect"
              ? [effectCard(node.name), effectNote(node.name, "zh")]
              : node.type === "spell"
                ? [spellsByName.get(node.name)?.descriptionZh, spellNote(node.name, "zh")]
                : node.type === "artifact"
                  ? [artifactsByName.get(node.name)?.descriptionZh, artifactNote(node.name, "zh")]
                  : [];
    if (!card) return undefined;
    return [`**${nameZh}**`, card, note ? `机制说明：${note}` : ""].filter(Boolean).join("\n\n");
}

/** The Chinese page an entry lives on: the Russian page's path under /zh/, else the English one's. */
const chineseHref = (node: KnowledgeNode): string =>
    node.hrefRu?.startsWith("/ru/") ? `/zh/${node.hrefRu.slice("/ru/".length)}` : `/zh${node.href}`;

/** The hover-preview catalogue (/knowledge-preview.json): each entry's name, page and text in all three languages. */
export const knowledgePreviewEntries = (nodes: readonly KnowledgeNode[]) =>
    nodes.map((node) => {
        const { id, name, nameRu, type, href, hrefRu, text, textRu } = node;
        const nameZh = localizedGameName("zh", name);
        return {
            id,
            name,
            nameRu,
            nameZh: nameZh === name ? undefined : nameZh,
            type,
            href,
            hrefRu,
            hrefZh: chineseHref(node),
            text,
            textRu,
            textZh: chineseText(node, nameZh),
        };
    });
