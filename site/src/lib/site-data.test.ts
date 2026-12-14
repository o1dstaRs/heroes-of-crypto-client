import { describe, expect, test } from "bun:test";

import { factionDisplayNames, localizedFactionName } from "./localization";
import {
    content,
    languagePrefix,
    languageSwitchPath,
    localPath,
    pageSlugs,
    pathLanguage,
    supportedLanguages,
    type PageSlug,
} from "./site-data";
import { factionOrder } from "./units-data";

const objectKeyPaths = (value: unknown, prefix = ""): string[] => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return [];
    }

    return Object.entries(value).flatMap(([key, child]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        return [path, ...objectKeyPaths(child, path)];
    });
};

/** Every string in a content tree with its path; array items are addressed by index. */
const stringLeaves = (value: unknown, prefix = ""): Array<[string, string]> => {
    if (typeof value === "string") return [[prefix, value]];
    if (!value || typeof value !== "object") return [];
    return Object.entries(value).flatMap(([key, child]) => stringLeaves(child, prefix ? `${prefix}.${key}` : key));
};

/** The structure of a content tree: object keys, array lengths and leaf types, but no text. */
const shape = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(shape);
    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, child]) => [key, shape(child)]),
        );
    }
    return typeof value;
};

const placeholders = (text: string): string[] => (text.match(/\{\w*\}/g) ?? []).sort();

// Patch notes come from their own module (patch-notes.ts) and are checked there.
const translatedContent = (language: (typeof supportedLanguages)[number]) => {
    const { patches: _patches, ...rest } = content[language];
    return rest;
};

describe("localized site routes", () => {
    test("generates canonical paths for every content page in every language", () => {
        expect(new Set(pageSlugs).size).toBe(pageSlugs.length);

        for (const slug of pageSlugs) {
            const english = localPath("en", slug);
            const expectedSuffix = slug === "game" ? "/" : `/${slug}/`;
            expect(english).toBe(expectedSuffix);

            for (const language of ["ru", "zh"] as const) {
                const localized = localPath(language, slug);
                expect(localized).toBe(slug === "game" ? `/${language}/` : `/${language}/${slug}/`);
                expect(languageSwitchPath(english, language)).toBe(localized);
                expect(languageSwitchPath(localized, "en")).toBe(english);
                expect(pathLanguage(localized)).toBe(language);
            }
            expect(languageSwitchPath(localPath("ru", slug), "zh")).toBe(localPath("zh", slug));
            expect(languageSwitchPath(localPath("zh", slug), "ru")).toBe(localPath("ru", slug));
            expect(pathLanguage(english)).toBe("en");
        }
        expect(languagePrefix("en")).toBe("");
        expect(languagePrefix("ru")).toBe("/ru");
        expect(languagePrefix("zh")).toBe("/zh");
    });

    test("switches nested application and blog paths without duplicating locale prefixes", () => {
        const paths = ["/play/ranked/", "/blog/post-name/", "/auth/login/", "/profile/"];

        for (const path of paths) {
            for (const language of ["ru", "zh"] as const) {
                const localized = languageSwitchPath(path, language);
                expect(localized).toBe(`/${language}${path}`);
                expect(languageSwitchPath(localized, language)).toBe(localized);
                expect(languageSwitchPath(localized, "en")).toBe(path);
            }
        }
    });
});

describe("localized content contract", () => {
    test("keeps the English, Russian and Chinese content trees structurally aligned", () => {
        expect(supportedLanguages).toEqual(["en", "ru", "zh"]);
        const english = objectKeyPaths(content.en).sort();
        expect(objectKeyPaths(content.ru).sort()).toEqual(english);
        expect(objectKeyPaths(content.zh).sort()).toEqual(english);
    });

    test("every list has the same length and every item the same fields in each language", () => {
        const english = shape(translatedContent("en"));
        expect(shape(translatedContent("ru"))).toEqual(english);
        expect(shape(translatedContent("zh"))).toEqual(english);
    });

    test("every translation keeps the template slots of the English text", () => {
        const english = new Map(stringLeaves(translatedContent("en")));
        for (const language of ["ru", "zh"] as const) {
            for (const [path, text] of stringLeaves(translatedContent(language))) {
                expect({ path, slots: placeholders(text) }).toEqual({
                    path,
                    slots: placeholders(english.get(path) ?? ""),
                });
            }
        }
    });

    test("the Chinese content is written in Chinese and the Russian content in Russian", () => {
        for (const [path, text] of stringLeaves(translatedContent("zh"))) {
            expect({ path, cyrillic: /[А-Яа-яЁё]/.test(text) }).toEqual({ path, cyrillic: false });
        }
        for (const [path, text] of stringLeaves(translatedContent("ru"))) {
            expect({ path, han: /\p{Script=Han}/u.test(text) && path !== "ui.chinese" }).toEqual({ path, han: false });
        }
        // Game names inside Russian prose use the game's Russian names, not the English ones.
        const russianFaq = content.ru.faq.map((item) => item.answer).join("\n");
        for (const englishName of ["Quiver", "Gravechain", "Last Fuse", "Dense Flesh", "Water Shield", "Tome"]) {
            expect(russianFaq).not.toContain(englishName);
        }
        expect(russianFaq).toContain("«Последний фитиль»");
        expect(content.zh.faq.map((item) => item.answer).join("\n")).toContain("「最后的引信」");
    });

    test("Premium is translated in the navigation", () => {
        expect(content.en.nav.premium).toBe("Premium");
        expect(content.ru.nav.premium).toBe("Премиум");
        expect(content.zh.nav.premium).toBe("高级版");
    });

    test("provides a translation for every faction displayed by the unit catalog", () => {
        for (const language of supportedLanguages) {
            for (const faction of factionOrder) {
                expect(factionDisplayNames[language][faction]).toBeTruthy();
                expect(localizedFactionName(language, faction)).toBe(factionDisplayNames[language][faction]);
            }
        }
        expect(localizedFactionName("ru", "Unknown faction")).toBe("Unknown faction");
        expect(localizedFactionName("zh", "Life")).toBe("生命");
    });

    test("has page copy for every generated slug in every language", () => {
        for (const language of supportedLanguages) {
            for (const slug of pageSlugs) {
                const pageKey: PageSlug = slug;
                expect(content[language].pages[pageKey].title).toBeTruthy();
                expect(content[language].pages[pageKey].description).toBeTruthy();
            }
        }
    });
});
