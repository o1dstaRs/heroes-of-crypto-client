import { getLanguage, t, tf } from "../../i18n/i18n";

/** Chinese lists names with the enumeration comma and ends sentences with a full-width stop, without spaces. */
const chinese = (): boolean => getLanguage() === "zh";

/** Items already in the player's language as one list: "a, b" (Chinese "a、b"). */
export const listOf = (items: readonly string[]): string => items.join(chinese() ? "、" : ", ");

/** Game names in the player's language as one list: "Orc, Troll" (Chinese "兽人、巨魔"). */
export const nameList = (names: readonly string[]): string => listOf(names.map(t));

/** Clauses of one note: "a; b" (Chinese "a；b"). */
export const clauseList = (clauses: readonly string[]): string => clauses.join(chinese() ? "；" : "; ");

/** Close a sentence the game built from names or clauses with the language's full stop. */
export const endSentence = (text: string): string => `${text}${chinese() ? "。" : "."}`;

/** Sentences in a row: a space between them, except in Chinese. Empty parts are left out. */
export const joinSentences = (...sentences: (string | false | undefined)[]): string =>
    sentences.filter(Boolean).join(chinese() ? "" : " ");

/** "1 shooter" / "3 shooters": both English forms are dictionary keys; Russian picks its form from the number. */
export const countText = (count: number, one: string, many: string): string => tf(count === 1 ? one : many, { count });
