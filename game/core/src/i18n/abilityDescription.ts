import { t } from "./i18n";

/**
 * An ability card in the picked language. The card carries the game's live numbers; the description dictionaries
 * key each ability by its English template, so the numbers move into the translation (see translate.ts).
 */
export function localizeAbilityDescription(_name: string, english: string): string {
    return t(english);
}
