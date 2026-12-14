import { Artifact, HoCConfig } from "@heroesofcrypto/common";

import abilitiesJson from "../../../heroes-of-crypto-common/src/configuration/abilities.json";
import auraEffectsJson from "../../../heroes-of-crypto-common/src/configuration/aura_effects.json";
import creaturesJson from "../../../heroes-of-crypto-common/src/configuration/creatures.json";
import effectsJson from "../../../heroes-of-crypto-common/src/configuration/effects.json";
import spellsJson from "../../../heroes-of-crypto-common/src/configuration/spells.json";
import { SYNERGY_NAME_TO_DESCRIPTION } from "../ui/LeftSideBar/SynergiesConstants";

/**
 * Every name and description the game data can put on screen, as the English keys the dictionaries translate:
 * units, abilities, spells, effects, auras, artifacts and synergies. Descriptions are templates ({} = a live
 * number), one key per line as the hovers show them. The coverage test holds every language to this list.
 */
export interface GameTextInventory {
    names: string[];
    descriptions: string[];
}

const lines = (text: string | string[] | undefined): string[] =>
    (Array.isArray(text) ? text : [text ?? ""])
        .flatMap((line) => line.split("\n"))
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean);

export const gameTextInventory = (): GameTextInventory => {
    const names = new Set<string>();
    const descriptions = new Set<string>();
    const records = (json: Record<string, unknown>) =>
        Object.entries(json).filter(([key, value]) => key !== "version" && typeof value === "object") as [
            string,
            Record<string, unknown>,
        ][];
    for (const [, faction] of records(creaturesJson as Record<string, unknown>)) {
        for (const [name] of records(faction)) names.add(name);
    }
    // An ability's card shows its whole description (the config may compose it, e.g. Chakram's).
    for (const [name] of records(abilitiesJson as Record<string, unknown>)) {
        names.add(name);
        const description = HoCConfig.getAbilityConfig(name).desc.join("\n").trim();
        if (description) descriptions.add(description);
    }
    for (const json of [effectsJson, auraEffectsJson] as Record<string, unknown>[]) {
        for (const [name, effect] of records(json)) {
            names.add(name);
            for (const line of lines(effect.desc as string)) descriptions.add(line);
        }
    }
    for (const [faction, book] of records(spellsJson as Record<string, unknown>)) {
        names.add(faction);
        for (const [name, spell] of records(book)) {
            names.add(name);
            for (const line of lines(spell.desc as string[])) descriptions.add(line);
        }
    }
    for (const artifact of [...Artifact.TIER1_ARTIFACT_LIST, ...Artifact.TIER2_ARTIFACT_LIST]) {
        names.add(artifact.name);
        for (const line of lines(artifact.description)) descriptions.add(line);
    }
    for (const template of Object.values(SYNERGY_NAME_TO_DESCRIPTION as Record<string, string>)) {
        for (const line of lines(template)) descriptions.add(line);
    }
    return { names: [...names].sort(), descriptions: [...descriptions].sort() };
};
