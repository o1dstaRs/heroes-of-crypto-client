import { useSyncExternalStore } from "react";

import { onMacPreferenceChange } from "../settings/macPreferences";
import { applyPlurals, hasTranslationIn, localeTag, russianDecimal, translateTo } from "./translate";

export { translateTo } from "./translate";

/**
 * Lightweight game-client i18n (owner 2026-08-06): the player picks a language in their profile and
 * the pick phase + in-game chrome render in it. English text doubles as the dictionary KEY — `t()`
 * falls back to the key itself, so untranslated (or brand-new) strings degrade to English instead of
 * breaking, and adopting a string is just wrapping the literal.
 *
 * The choice persists in localStorage for now; profile-document sync can layer on later without
 * changing any call site (setLanguage is the single write path).
 */
export interface SupportedLanguage {
    code: string;
    /** Native-script label, shown as-is in the picker. */
    label: string;
}

export const SUPPORTED_LANGUAGES: readonly SupportedLanguage[] = [
    { code: "en", label: "English" },
    { code: "ru", label: "Русский" },
    { code: "zh", label: "简体中文" },
];

export const DEFAULT_LANGUAGE = "en";

const STORAGE_KEY = "hoc:language";

const isSupported = (code: string | null | undefined): code is string =>
    !!code && SUPPORTED_LANGUAGES.some((language) => language.code === code);

function readLanguage(): string {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    return isSupported(stored) ? stored : DEFAULT_LANGUAGE;
}

let currentLanguage: string = (() => {
    try {
        return readLanguage();
    } catch {
        return DEFAULT_LANGUAGE;
    }
})();

const listeners = new Set<() => void>();

export const getLanguage = (): string => currentLanguage;

/** Intl locale for dates and numbers in the picked (or given) language. */
export const intlLocale = (language: string = currentLanguage): string => localeTag(language);

/** The marketing site's page prefix: English pages have none, Russian and Chinese live under /ru/ and /zh/. */
export const siteLanguagePrefix = (language: string = currentLanguage): string =>
    language === "ru" || language === "zh" ? `/${language}` : "";

const updateDocumentLanguage = (): void => {
    const root = globalThis.document?.documentElement;
    // zh-CN, not zh: the lang attribute picks Simplified glyph shapes and a Simplified Chinese system font.
    if (root) root.lang = currentLanguage === "zh" ? intlLocale(currentLanguage) : currentLanguage;
};
updateDocumentLanguage();

const applyLanguage = (code: string): void => {
    if (code === currentLanguage) return;
    currentLanguage = code;
    updateDocumentLanguage();
    for (const listener of listeners) listener();
};

export const setLanguage = (code: string, { persist = true } = {}): void => {
    if (!isSupported(code)) return;
    if (persist) {
        try {
            if (localStorage.getItem(STORAGE_KEY) !== code) localStorage.setItem(STORAGE_KEY, code);
        } catch {
            // Storage may be unavailable (private mode); the in-memory choice still applies this session.
        }
    }
    applyLanguage(code);
};

const syncLanguage = (): void => {
    try {
        applyLanguage(readLanguage());
    } catch {
        /* Keep the current language when browser storage is unavailable. */
    }
};

onMacPreferenceChange([STORAGE_KEY], syncLanguage);
globalThis.window?.addEventListener?.("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) syncLanguage();
});

const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** Translate an English string; unknown keys (or English itself) render verbatim. */
export const t = (english: string): string => translateTo(currentLanguage, english);

/** True when the language has its own text for this English string: exact, through a template, or line by line. */
export const hasTranslation = (english: string, language: string = currentLanguage): boolean =>
    hasTranslationIn(language, english);

/**
 * Translate a template carrying `{slot}` placeholders, then fill them. The English template stays the
 * dictionary KEY (same contract as `t`), which lets a translation reorder the slots — Russian routinely
 * needs "партий: {count}" where English says "{count} games". Unfilled slots render verbatim so a typo
 * in a key shows up as `{count}` on screen instead of silently vanishing.
 */
export const tf = (english: string, params: Record<string, string | number>): string => {
    // A number fills in the language's own notation: Russian writes "1,5", not "1.5".
    const fill = (value: string | number) => (currentLanguage === "ru" ? russianDecimal(String(value)) : String(value));
    return applyPlurals(
        t(english).replace(/\{(\w+)\}/g, (slot, name: string) => (name in params ? fill(params[name]) : slot)),
    );
};

/** React binding: re-renders the caller when the language changes and returns the live `t`. */
export const useTranslation = (): { t: (english: string) => string; language: string } => {
    const language = useSyncExternalStore(subscribe, getLanguage, () => DEFAULT_LANGUAGE);
    return { t, language };
};
