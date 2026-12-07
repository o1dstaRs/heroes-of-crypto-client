import { getLanguage } from "./i18n";
import { russianAbilityDescription } from "./russianAbilityDescription";

/** Use the game’s live values when its description follows the shared ability template. */
export function localizeAbilityDescription(name: string, english: string): string {
    return getLanguage() === "ru" ? russianAbilityDescription(name, english) : english;
}
