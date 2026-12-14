import { RU_TRANSLATIONS } from "./ru";
import { RU_DESCRIPTIONS } from "./ruDescriptions";
import { RU_NAMES } from "./ruGameNames";
import { ZH_TRANSLATIONS } from "./zh";
import { ZH_DESCRIPTIONS } from "./zhDescriptions";
import { ZH_NAMES } from "./zhGameNames";
import { applyPlurals, russianDecimal } from "./plural";

export { applyPlurals, russianDecimal } from "./plural";

/**
 * The translation engine without React or the DOM, so the Mac app's JavaScriptCore bundle uses the same text:
 * dictionaries per language, description templates with live numbers, and Russian plural agreement.
 */
type Dictionary = Readonly<Record<string, string>>;

/**
 * Each language's dictionaries, searched in order: interface text, game names (units, abilities, spells, effects,
 * artifacts, augments, synergies), then descriptions. A description key is the English template from the game data,
 * its numbers written as {} (artifacts also use [] and <>); see `templated` below.
 */
const DICTIONARIES: Readonly<Record<string, readonly Dictionary[]>> = {
    ru: [RU_TRANSLATIONS, RU_NAMES, RU_DESCRIPTIONS],
    zh: [ZH_TRANSLATIONS, ZH_NAMES, ZH_DESCRIPTIONS],
};

/** The BCP 47 tag for dates, numbers and the document: Simplified Chinese as used in mainland China. */
const LOCALE_TAGS: Readonly<Record<string, string>> = { en: "en-US", ru: "ru-RU", zh: "zh-CN" };

/** The BCP 47 tag for a language code (English for an unknown one). */
export const localeTag = (language: string): string => LOCALE_TAGS[language] ?? LOCALE_TAGS.en;

const NUMBER = "([+-]?[0-9]+(?:[.,][0-9]+)?)";
/** A live number in a template: {} [] <> in order, or a named {slot} (moved to the same slot in a translation). */
const PLACEHOLDER = /\{\}|\[\]|<>|\{(\w+)\}/g;
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalizeSpace = (text: string) => text.replace(/\s+/g, " ").trim();

interface CompiledTemplate {
    pattern: RegExp;
    /** The English placeholders in order: "" for a positional one, the slot name for a named one. */
    slots: string[];
    translation: string;
}

/** Per language: the description templates as patterns (longest first) and a bounded cache of resolved lines. */
const templateState = new Map<string, { templates: CompiledTemplate[]; resolved: Map<string, string | null> }>();
const TEMPLATE_CACHE_LIMIT = 4000;

const compileTemplates = (dictionaries: readonly Dictionary[]): CompiledTemplate[] => {
    const templates: CompiledTemplate[] = [];
    for (const dictionary of dictionaries) {
        for (const [english, translation] of Object.entries(dictionary)) {
            const source = normalizeSpace(english);
            const slots = [...source.matchAll(PLACEHOLDER)].map((match) => match[1] ?? "");
            if (!slots.length) continue;
            const fields = source.split(/\{\}|\[\]|<>|\{\w+\}/);
            templates.push({ pattern: new RegExp(`^${fields.map(escapeRegExp).join(NUMBER)}$`), slots, translation });
        }
    }
    return templates.sort((a, b) => b.pattern.source.length - a.pattern.source.length);
};

const fillTemplate = ({ slots, translation }: CompiledTemplate, english: string[], language: string): string => {
    // The live numbers move over in the target language's own notation: "0.7" reads "0,7" in Russian.
    const values = language === "ru" ? english.map(russianDecimal) : english;
    const positional = values.filter((_, index) => slots[index] === "");
    let next = 0;
    return translation.replace(PLACEHOLDER, (token, name?: string) => {
        if (name === undefined) return positional[next++] ?? "";
        const index = slots.indexOf(name);
        return index >= 0 ? values[index] : token;
    });
};

/**
 * A line the game built by filling an English template with live numbers ("Heal an ally for 35 health points.")
 * resolves to the same template in the picked language, with the numbers moved over in order.
 */
const templated = (english: string, language: string, dictionaries: readonly Dictionary[]): string | undefined => {
    if (!/[0-9]/.test(english)) return undefined;
    let state = templateState.get(language);
    if (!state) {
        state = { templates: compileTemplates(dictionaries), resolved: new Map() };
        templateState.set(language, state);
    }
    const cached = state.resolved.get(english);
    if (cached !== undefined) return cached ?? undefined;
    const line = normalizeSpace(english);
    let result: string | null = null;
    for (const template of state.templates) {
        const match = template.pattern.exec(line);
        if (!match) continue;
        result = fillTemplate(template, match.slice(1), language);
        break;
    }
    if (state.resolved.size >= TEMPLATE_CACHE_LIMIT) state.resolved.clear();
    state.resolved.set(english, result);
    return result ?? undefined;
};

const spacedIndex = new Map<string, Map<string, string>>();
/** Multi-line keys by their text with every run of whitespace as one space, for one-line renderings of them. */
const spacedKeys = (language: string, dictionaries: readonly Dictionary[]): Map<string, string> => {
    let index = spacedIndex.get(language);
    if (!index) {
        index = new Map();
        for (const dictionary of [...dictionaries].reverse()) {
            for (const [key, value] of Object.entries(dictionary)) {
                if (key.includes("\n"))
                    index.set(normalizeSpace(key), value.replace(/\s*\n\s*/g, language === "zh" ? "" : " "));
            }
        }
        spacedIndex.set(language, index);
    }
    return index;
};

/** The whole string's own translation: an exact entry, or a template filled with the string's live numbers. */
const whole = (language: string, english: string): string | undefined => {
    const dictionaries = DICTIONARIES[language];
    if (!dictionaries) return undefined;
    for (const dictionary of dictionaries) {
        if (Object.hasOwn(dictionary, english)) return dictionary[english];
    }
    // A description of several lines may be shown on one line ("Made of Fire: Upon coming into contact…").
    const spaced = spacedKeys(language, dictionaries).get(normalizeSpace(english));
    if (spaced !== undefined) return spaced;
    const filled = templated(english, language, dictionaries);
    return filled === undefined ? undefined : applyPlurals(filled);
};

/** Sentences a hover joined onto one line ("Transfers 30% … link. Lasts 3 laps."), when each has its own text. */
const bySentence = (language: string, english: string): string | undefined => {
    const sentences = english.trim().split(/(?<=[.!?])\s+(?=[A-Z0-9+{[<-])/);
    if (sentences.length < 2) return undefined;
    const translated = sentences.map((sentence) => whole(language, sentence));
    if (translated.some((sentence) => sentence === undefined)) return undefined;
    return translated.join(language === "zh" ? "" : " ");
};

const lookup = (language: string, english: string): string | undefined => {
    const own = whole(language, english);
    if (own !== undefined) return own;
    if (!english.includes("\n")) return bySentence(language, english);
    // A hover of several lines (a spell's description, an ability with its notes) translates line by line.
    const lines = english.split("\n").map((line) => (line.trim() ? lookup(language, line) : line));
    return lines.some((line) => line !== undefined)
        ? lines.map((line, index) => line ?? english.split("\n")[index]).join("\n")
        : undefined;
};

/** An English string in the given language, whatever the picked one is (the Mac bundle builds every language). */
export const translateTo = (language: string, english: string): string => lookup(language, english) ?? english;

/** True when the language has its own text for this English string: exact, through a template, or line by line. */
export const hasTranslationIn = (language: string, english: string): boolean => {
    if (language === "en" || whole(language, english) !== undefined) return true;
    return (
        english.includes("\n") && english.split("\n").every((line) => !line.trim() || hasTranslationIn(language, line))
    );
};
