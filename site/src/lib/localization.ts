import type { Language } from "./site-data";

export const factionDisplayNames: Record<Language, Record<string, string>> = {
    en: {
        Chaos: "Chaos",
        Life: "Life",
        Might: "Might",
        Nature: "Nature",
        Death: "Death",
    },
    ru: {
        Chaos: "Хаос",
        Life: "Жизнь",
        Might: "Мощь",
        Nature: "Природа",
        Death: "Смерть",
    },
    zh: {
        Chaos: "混沌",
        Life: "生命",
        Might: "力量",
        Nature: "自然",
        Death: "死亡",
    },
};

export function localizedFactionName(language: Language, faction: string) {
    return factionDisplayNames[language][faction] ?? faction;
}

/** One value per language: `byLanguage(lang, { en: "Search", ru: "Поиск", zh: "搜索" })`. */
export const byLanguage = <T>(language: Language, values: Readonly<Record<Language, T>>): T => values[language];

/** The `<html lang>` value: zh-CN picks Simplified Chinese glyphs and fonts. */
export const htmlLang = (language: Language): string => (language === "zh" ? "zh-CN" : language);

/** Intl locale for dates and numbers. */
export const intlLocale = (language: Language): string =>
    language === "ru" ? "ru-RU" : language === "zh" ? "zh-CN" : "en-US";

/** The page's language in browser scripts, read from `<html lang>` (en, ru or zh-CN). */
export const documentLanguage = (): Language => {
    const lang = typeof document === "undefined" ? "" : document.documentElement.lang.toLowerCase();
    return lang.startsWith("ru") ? "ru" : lang.startsWith("zh") ? "zh" : "en";
};
