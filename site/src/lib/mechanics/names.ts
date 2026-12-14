import { RU_NAMES } from "../../../../game/core/src/i18n/ruGameNames";
import { ZH_NAMES } from "../../../../game/core/src/i18n/zhGameNames";
import { byLanguage } from "../localization";
import type { NoteLanguage } from "./format";

const LOCAL_NAMES: Readonly<Record<NoteLanguage, Readonly<Record<string, string>>>> = {
    en: {},
    ru: RU_NAMES,
    zh: ZH_NAMES,
};

/** A unit, ability, spell, effect or artifact name as the game itself shows it in that language. */
export const gameName = (name: string, language: NoteLanguage): string => LOCAL_NAMES[language][name] ?? name;

/** A game name set off in running text: bare in English, «Имя» in Russian, 「名称」 in Chinese. */
export const quotedName = (name: string, language: NoteLanguage): string =>
    byLanguage(language, {
        en: name,
        ru: `«${gameName(name, "ru")}»`,
        zh: `「${gameName(name, "zh")}」`,
    });

/** "A, B and C" / «А, Б и В» / 「甲、乙和丙」: a list in the language's own style. */
export const joinList = (items: readonly string[], language: NoteLanguage): string => {
    if (items.length <= 1) {
        return items.join("");
    }
    const head = items.slice(0, -1);
    const last = items.at(-1);
    return byLanguage(language, {
        en: `${head.join(", ")} and ${last}`,
        ru: `${head.join(", ")} и ${last}`,
        zh: `${head.join("、")}和${last}`,
    });
};
