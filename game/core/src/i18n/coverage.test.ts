import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { gameTextInventory } from "./gameText";
import { RU_TRANSLATIONS } from "./ru";
import { RU_DESCRIPTIONS } from "./ruDescriptions";
import { RU_NAMES } from "./ruGameNames";
import { hasTranslationIn, translateTo } from "./translate";
import { ZH_TRANSLATIONS } from "./zh";
import { ZH_DESCRIPTIONS } from "./zhDescriptions";
import { ZH_NAMES } from "./zhGameNames";

/**
 * "No gaps": every string the client can show has Russian and Chinese, and every translation keeps the live
 * values of its English. Text that never reaches t() is caught by the hard-coded-text scan in the runtime crawl;
 * this suite holds the dictionaries to the code and the game data.
 */
type Dictionary = Readonly<Record<string, string>>;
const LANGUAGES: Record<string, { interface: Dictionary; names: Dictionary; descriptions: Dictionary }> = {
    ru: { interface: RU_TRANSLATIONS, names: RU_NAMES, descriptions: RU_DESCRIPTIONS },
    zh: { interface: ZH_TRANSLATIONS, names: ZH_NAMES, descriptions: ZH_DESCRIPTIONS },
};

const SOURCE_ROOT = join(import.meta.dir, "..");
/** Developer tools never shown to players keep English-only labels. */
const DEV_ONLY = [/Editor\.tsx?$/, /CreatureAnimationLab/, /\/preview\//, /\/dev\//];

const sourceFiles = (): string[] => {
    const files: string[] = [];
    const visit = (path: string): void => {
        if (statSync(path).isDirectory()) {
            for (const name of readdirSync(path)) {
                if (name !== "generated" && name !== "i18n") visit(join(path, name));
            }
        } else if (/\.tsx?$/.test(path) && !path.includes(".test.") && !DEV_ONLY.some((rule) => rule.test(path))) {
            files.push(path);
        }
    };
    visit(SOURCE_ROOT);
    return files;
};

const unescape = (literal: string): string => JSON.parse(`"${literal.replace(/\\'/g, "'")}"`) as string;

/** Literal keys handed to t()/tf() anywhere in the client, with the first file that uses each. */
const literalKeys = (): Map<string, string> => {
    const keys = new Map<string, string>();
    for (const file of sourceFiles()) {
        const source = readFileSync(file, "utf8");
        for (const match of source.matchAll(/(?<![\w.$])tf?\(\s*"((?:[^"\\]|\\.)*)"/g)) {
            const key = unescape(match[1]);
            if (!keys.has(key)) keys.set(key, relative(SOURCE_ROOT, file));
        }
        for (const match of source.matchAll(/(?<![\w.$])tf?\(\s*`((?:[^`\\$]|\\.)*)`/g)) {
            if (!keys.has(match[1])) keys.set(match[1], relative(SOURCE_ROOT, file));
        }
        // t(condition ? "One key" : "Another key")
        for (const match of source.matchAll(/(?<![\w.$])tf?\(\s*([^"`()]{1,80}?\?[^()]{1,300}?)\)/g)) {
            for (const literal of match[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
                const key = unescape(literal[1]);
                if (/[A-Za-z]{2}/.test(key) && !keys.has(key)) keys.set(key, relative(SOURCE_ROOT, file));
            }
        }
    }
    return keys;
};

const positional = (text: string): string[] => text.match(/\{\}|\[\]|<>/g) ?? [];
const named = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();
/** A Russian plural group is not a slot: `{круг|круга|кругов}`. */
const withoutPlurals = (text: string): string => text.replace(/\{[^{}|]*\|[^{}|]*\|[^{}|]*\}/g, "");

/** Latin words a translation may keep: brands, abbreviations players know, and units. */
const LATIN_ALLOWED = new Set([
    "AI",
    "MMR",
    "Heroes",
    "of",
    "Crypto",
    "HOCAI",
    "Google",
    "Premium",
    "ID",
    "PvP",
    "Elo",
    "px",
    "ms",
    "HP",
    "OK",
    "FPS",
    // Keyboard keys and the platform are written as printed on the keyboard; PIN reads the same in both.
    "Esc",
    "Shift",
    "Alt",
    "Option",
    "Mac",
    "PIN",
]);
const latinWords = (text: string): string[] =>
    (
        withoutPlurals(text)
            .replace(/\{\w*\}|\[\]|<>/g, "")
            .match(/[A-Za-z]{2,}/g) ?? []
    ).filter((word) => !LATIN_ALLOWED.has(word));

describe("translation coverage", () => {
    it("translates every interface string in every language", () => {
        const keys = new Set(Object.values(LANGUAGES).flatMap((language) => Object.keys(language.interface)));
        for (const [code, language] of Object.entries(LANGUAGES)) {
            const missing = [...keys].filter((key) => !Object.hasOwn(language.interface, key));
            expect({ code, missing }).toEqual({ code, missing: [] });
        }
    });

    it("translates every literal t()/tf() key in the client", () => {
        const keys = literalKeys();
        expect(keys.size).toBeGreaterThan(1000);
        for (const code of Object.keys(LANGUAGES)) {
            const missing = [...keys]
                .filter(([key]) => !hasTranslationIn(code, key))
                .map(([key, file]) => `${file}: ${key}`);
            expect({ code, missing }).toEqual({ code, missing: [] });
        }
    });

    it("names every unit, ability, spell, effect, aura, artifact and faction", () => {
        const { names } = gameTextInventory();
        expect(names.length).toBeGreaterThan(250);
        for (const code of Object.keys(LANGUAGES)) {
            const missing = names.filter((name) => !hasTranslationIn(code, name));
            expect({ code, missing }).toEqual({ code, missing: [] });
        }
    });

    it("describes every ability, spell, effect, aura, artifact and synergy", () => {
        const { descriptions } = gameTextInventory();
        expect(descriptions.length).toBeGreaterThan(250);
        for (const code of Object.keys(LANGUAGES)) {
            const missing = descriptions.filter((template) => !hasTranslationIn(code, template));
            expect({ code, missing }).toEqual({ code, missing: [] });
        }
    });

    it("keeps no description for text the game data no longer has", () => {
        const current = new Set(gameTextInventory().descriptions);
        for (const [code, language] of Object.entries(LANGUAGES)) {
            const stale = Object.keys(language.descriptions).filter((key) => !current.has(key));
            expect({ code, stale }).toEqual({ code, stale: [] });
        }
    });
});

describe("translation integrity", () => {
    const entries = (code: string) =>
        Object.values(LANGUAGES[code]).flatMap((dictionary) => Object.entries(dictionary as Dictionary));

    it("keeps every live value, named slot and line of the English", () => {
        for (const code of Object.keys(LANGUAGES)) {
            const broken = entries(code)
                .filter(([english, translation]) => {
                    const text = withoutPlurals(translation);
                    return (
                        positional(english).length !== positional(text).length ||
                        named(english).join() !== named(text).join() ||
                        english.split("\n").length !== translation.split("\n").length
                    );
                })
                .map(([english]) => english);
            expect({ code, broken }).toEqual({ code, broken: [] });
        }
    });

    it("never leaves a translation empty or in English", () => {
        for (const code of Object.keys(LANGUAGES)) {
            const english = entries(code)
                .filter(([, translation]) => !translation.trim() || latinWords(translation).length > 0)
                .map(([key, translation]) => `${key} => ${translation}`);
            expect({ code, english }).toEqual({ code, english: [] });
        }
    });

    it("agrees Russian nouns with the live number and keeps Chinese free of plural groups", () => {
        const groups = (text: string) => /\{[^{}|]*\|[^{}|]*\|[^{}|]*\}/.test(text);
        expect(entries("zh").filter(([, translation]) => groups(translation))).toEqual([]);
        const sample = Object.entries(RU_DESCRIPTIONS).find(
            ([english, russian]) => english.includes("{}") && groups(russian),
        );
        expect(sample).toBeDefined();
        if (!sample) return;
        const [template] = sample;
        for (const value of ["1", "3", "5", "2.5"]) {
            expect(groups(translateTo("ru", template.replace(/\{\}/g, value)))).toBe(false);
        }
    });
});
