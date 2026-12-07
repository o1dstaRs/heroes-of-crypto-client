import { HoCConfig } from "@heroesofcrypto/common";

import { abilityDescriptionRuTemplates } from "./ruAbilityDescriptions";

/**
 * The Russian card for an English ability description that carries the game's live values: the numbers filling the
 * English template's {} are moved into the Russian template. Anything that does not follow the template stays English.
 * The web's localizeAbilityDescription and the Mac app's sidebar both use it.
 */
export function russianAbilityDescription(name: string, english: string): string {
    const translation = abilityDescriptionRuTemplates[name];
    if (!translation) return english;
    try {
        const template = HoCConfig.getAbilityConfig(name).desc.join(" ").trim().replace(/\s+/g, " ");
        const fields = template.split("{}").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
        const russian = translation.join("\n");
        if (fields.length !== russian.split("{}").length) return english;
        const match = new RegExp(`^${fields.join("([+-]?[0-9]+(?:[.,][0-9]+)?)")}$`).exec(
            english.trim().replace(/\s+/g, " "),
        );
        if (!match) return english;
        let index = 0;
        return russian.replaceAll("{}", () => match[++index]);
    } catch {
        return english;
    }
}
