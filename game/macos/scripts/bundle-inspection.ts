import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { translateTo } from "../../core/src/i18n/translate";
import abilities from "../../heroes-of-crypto-common/src/configuration/abilities.json";
import auras from "../../heroes-of-crypto-common/src/configuration/aura_effects.json";
import { getAbilityConfig, getSpellConfig } from "../../heroes-of-crypto-common/src/configuration/config_provider";
import effects from "../../heroes-of-crypto-common/src/configuration/effects.json";
import spells from "../../heroes-of-crypto-common/src/configuration/spells.json";
import { NUMBER_OF_LAPS_TOTAL } from "../../heroes-of-crypto-common/src/constants";

/** The languages the app ships besides English; each card carries its text in every one of them. */
export const INSPECTION_LANGUAGES = ["ru", "zh"] as const;

export const inspectionSpellNames = Object.values(spells).flatMap((faction) =>
    typeof faction === "object" ? Object.keys(faction) : [],
);

const spellEntries = () =>
    Object.entries(spells).flatMap(([faction, entries]) =>
        typeof entries !== "object" ? [] : Object.keys(entries).map((name) => [faction, name] as const),
    );

/** A status hover's spell lines: the "Lasts" line and the leading "Level []." go, as the sidebar shows it. */
const appliedLines = (desc: readonly string[]): string[] => {
    const lines = desc.filter((line) => !line.startsWith("Lasts "));
    if (lines[0] === "Level [].") return lines.slice(1);
    if (lines[0]?.startsWith("Level []. ")) return [lines[0].slice("Level []. ".length), ...lines.slice(1)];
    return lines;
};

/** Translate English text line by line, joining the lines as the English joins them (Chinese needs no spaces). */
const translateLines = (language: string, lines: readonly string[], separator: string): string =>
    lines.map((line) => translateTo(language, line)).join(language === "zh" && separator === " " ? "" : separator);

const translations = (lines: readonly string[], separator: string): Record<string, string> =>
    Object.fromEntries(
        INSPECTION_LANGUAGES.map((language) => [language, translateLines(language, lines, separator)] as const),
    );

/**
 * Every status template the app fills with numbers (spell buffs/debuffs, effects, auras), with its translation in
 * each app language; the strings tables key them by the English template.
 */
export function inspectionStatusTemplates(language: string): Array<readonly [string, string]> {
    const spellTemplates = spellEntries().map(([faction, name]) => {
        const lines = appliedLines(getSpellConfig(faction, name).desc);
        return [lines.join(" "), translateLines(language, lines, " ")] as const;
    });
    const statusTemplates = [effects, auras].flatMap((definitions) =>
        Object.values(definitions).flatMap((value) =>
            typeof value === "object"
                ? [[value.desc, translateLines(language, value.desc.split("\n"), "\n")] as const]
                : [],
        ),
    );
    return [...spellTemplates, ...statusTemplates].filter(([english, translated]) => english && translated !== english);
}

export function bundleInspection(output: string, abilityDescriptions: ReadonlyMap<string, string>): void {
    const spellDetails = spellEntries().map(([faction, name]) => {
        const { desc, power, minimal_caster_stack_power } = getSpellConfig(faction, name);
        const filled = desc.map((line) => line.replaceAll("{}", String(power)));
        return [
            name,
            {
                description: filled.join(" "),
                translations: translations(filled, " "),
                applied: appliedLines(desc).join(" "),
                stackPower: minimal_caster_stack_power,
            },
        ] as const;
    });
    const abilityDetails = Object.entries(abilities).flatMap(([name, definition]) => {
        if (typeof definition !== "object") return [];
        const { desc, power, stack_powered } = getAbilityConfig(name);
        const description = abilityDescriptions.get(name) || desc.join("\n").replaceAll("{}", String(power));
        return [
            [
                name,
                { description, translations: translations([description], "\n"), stackPowered: stack_powered },
            ] as const,
        ];
    });
    const statusDescriptions = (definitions: Record<string, number | { desc: string }>) =>
        Object.fromEntries(
            Object.entries(definitions).flatMap(([name, value]) =>
                typeof value === "object" ? [[name, value.desc]] : [],
            ),
        );
    writeFileSync(
        join(output, "unit-inspection.json"),
        JSON.stringify({
            abilities: Object.fromEntries(abilityDetails),
            spells: Object.fromEntries(spellDetails),
            effects: statusDescriptions(effects),
            auras: statusDescriptions(auras),
            wholeBattle: NUMBER_OF_LAPS_TOTAL,
        }),
    );
}
