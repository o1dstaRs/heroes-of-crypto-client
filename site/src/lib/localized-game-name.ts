import { RU_NAMES } from "../../../game/core/src/i18n/ruGameNames";
import { ZH_NAMES } from "../../../game/core/src/i18n/zhGameNames";
import type { Language } from "./site-data";

const GAME_NAMES: Readonly<Record<Exclude<Language, "en">, Readonly<Record<string, string>>>> = {
    ru: RU_NAMES,
    zh: ZH_NAMES,
};

/**
 * A creature, artifact, doctrine, ability or spell name as the game itself shows it in the page language: the game's
 * own name tables, so the site never invents a second translation. English, and a name the tables do not know, pass
 * through unchanged.
 */
export const localizedGameName = (language: Language, name: string): string =>
    language === "en" ? name : (GAME_NAMES[language][name] ?? name);
