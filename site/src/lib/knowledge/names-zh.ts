import { RU_NAMES } from "../../../../game/core/src/i18n/ruGameNames";
import { ZH_NAMES } from "../../../../game/core/src/i18n/zhGameNames";
import type { Language } from "../site-data";

export { ZH_NAMES } from "../../../../game/core/src/i18n/zhGameNames";

/** The Chinese name of an English game name, if there is one. */
export const zhName = (name: string): string | undefined => ZH_NAMES[name];

const NAME_TABLES: Readonly<Record<Language, Readonly<Record<string, string>> | undefined>> = {
    en: undefined,
    ru: RU_NAMES,
    zh: ZH_NAMES,
};

/**
 * A unit, ability, spell, effect or artifact as the game names it in the page's language: "Медуза" on Russian
 * pages, "美杜莎" on Chinese ones, the English game name otherwise (and for anything the game has no name for).
 */
export const gameName = (language: Language, name: string): string => NAME_TABLES[language]?.[name] ?? name;

/** Every name a player may type or read for a game name: the English one, then the Russian and Chinese ones. */
export const gameNameVariants = (name: string): string[] => [
    ...new Set([name, RU_NAMES[name], ZH_NAMES[name]].filter((variant): variant is string => Boolean(variant))),
];
