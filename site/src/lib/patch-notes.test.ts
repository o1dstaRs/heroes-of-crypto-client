import { describe, expect, test } from "bun:test";
import { RU_NAMES } from "../../../game/core/src/i18n/ruGameNames";
import { ZH_NAMES } from "../../../game/core/src/i18n/zhGameNames";
import { patchNotes, type PatchNote } from "./patch-notes";

/**
 * Roster names that left the game before its dictionaries existed (the auras later became blessings), so the
 * dictionaries cannot be the source; every other roster name must be the game's own translation.
 */
const RETIRED_NAMES: Record<string, { ru: string; zh: string }> = {
    "Leather Armor": { ru: "Кожаная броня", zh: "皮甲" },
    "Sharpened Weapons Aura": { ru: "Аура заточенного оружия", zh: "利刃光环" },
    "Arrows Wingshield Aura": { ru: "Аура крылатого щита от стрел", zh: "箭矢翼盾光环" },
};
/** The roster's English spelling of a dictionary key. */
const DICTIONARY_KEYS: Record<string, string> = { "Small Species": "Small Specie" };

const gameName = (language: "ru" | "zh", english: string): string => {
    const retired = RETIRED_NAMES[english];
    if (retired) return retired[language];
    const key = DICTIONARY_KEYS[english] ?? english;
    const name = (language === "ru" ? RU_NAMES : ZH_NAMES)[key];
    if (!name) throw new Error(`No ${language} game name for ${english}`);
    return name;
};

/** The roster line the page shows, written the way each language lists names. */
const rosterLine = (language: "ru" | "zh", english: string): string => {
    const [book, spells] = english.split("; spells: ");
    const names = (list: string) =>
        list
            .split(", ")
            .map((name) => (language === "ru" ? `«${gameName(language, name)}»` : gameName(language, name)));
    const abilities = names(book!).join(language === "ru" ? ", " : "、");
    if (spells === undefined) return abilities;
    return language === "ru"
        ? `${abilities}; заклинания: ${names(spells).join(", ")}`
        : `${abilities}；法术：${names(spells).join("、")}`;
};

/** Every prose string of a note, for the script checks. */
const proseOf = (note: PatchNote): string[] => [
    note.title,
    note.impact,
    note.closing,
    ...note.stats.flatMap((stat) => [stat.value, stat.label]),
    ...note.sections.flatMap((section) => [section.title, ...section.items]),
    ...note.roster.flatMap((faction) => faction.units.flatMap((unit) => [unit.name, unit.abilities])),
];

/** Numbers that carry balance: anything from 10 up, any decimal and any percentage ("1,000" counts as 1000). */
const balanceNumbers = (text: string, language: "en" | "ru" | "zh"): string[] => {
    const plain = language === "ru" ? text.replace(/(\d),(\d)/g, "$1.$2") : text.replace(/(\d),(\d{3})\b/g, "$1$2");
    return [...plain.matchAll(/\d+(?:\.\d+)?%?/g)]
        .map((match) => match[0])
        .filter((value) => value.includes(".") || value.endsWith("%") || Number(value) >= 10)
        .map((value) => value.replace(/%$/, ""));
};

/** Latin words a translated note may keep: brands and file formats. */
const KEPT_LATIN = /Heroes of Crypto|Google|PixiJS|JavaScript|WebP|PNG|Web|MB|AI|v\d/g;

describe.each(["ru", "zh"] as const)("%s patch notes", (language) => {
    const notes: PatchNote[] = patchNotes[language];

    test("match the English releases one for one, links and layout included", () => {
        expect(notes.map((note) => note.version)).toEqual(patchNotes.en.map((note) => note.version));
        patchNotes.en.forEach((english: PatchNote, index) => {
            const note = notes[index]!;
            expect([note.commit, note.href, note.releaseHref]).toEqual([
                english.commit,
                english.href,
                english.releaseHref,
            ]);
            expect(note.commits?.map((entry) => [entry.commit, entry.href])).toEqual(
                english.commits?.map((entry) => [entry.commit, entry.href]),
            );
            expect(note.stats.length).toBe(english.stats.length);
            expect(note.sections.map((section) => section.items.length)).toEqual(
                english.sections.map((section) => section.items.length),
            );
        });
    });

    test("keep every balance number of the English text", () => {
        patchNotes.en.forEach((english: PatchNote, index) => {
            const note = notes[index]!;
            const pairs: Array<[string, string, string]> = [
                ["title", english.title, note.title],
                ["impact", english.impact, note.impact],
                ["closing", english.closing, note.closing],
                ...english.stats.map(
                    (stat, i) => [`stat ${i}`, stat.value, note.stats[i]!.value] as [string, string, string],
                ),
                ...english.sections.flatMap((section, i) =>
                    section.items.map(
                        (item, j) =>
                            [`section ${i} item ${j}`, item, note.sections[i]!.items[j]!] as [string, string, string],
                    ),
                ),
            ];
            for (const [where, source, translation] of pairs) {
                const kept = balanceNumbers(translation, language);
                for (const value of balanceNumbers(source, "en")) {
                    expect(kept, `${english.version} ${where}: ${value}`).toContain(value);
                }
            }
        });
    });

    test("list the release-candidate roster with the game's own names", () => {
        patchNotes.en.forEach((english: PatchNote, index) => {
            const roster = notes[index]!.roster;
            expect(roster.map((faction) => faction.faction)).toEqual(english.roster.map((faction) => faction.faction));
            english.roster.forEach((faction, i) => {
                expect(roster[i]!.units).toEqual(
                    faction.units.map((unit) => ({
                        name: gameName(language, unit.name),
                        abilities: rosterLine(language, unit.abilities),
                    })),
                );
            });
        });
    });

    test("leave no English words or other scripts in the text", () => {
        for (const note of notes) {
            for (const text of proseOf(note)) {
                expect(text.replace(KEPT_LATIN, ""), note.version).not.toMatch(/[A-Za-z]/);
                if (language === "zh") expect(text, note.version).not.toMatch(/[Ѐ-ӿ]/);
            }
        }
    });
});
