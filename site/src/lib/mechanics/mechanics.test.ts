/*
 * Every ability, spell, artifact and status effect the Knowledge Base shows carries a "How it works" note in
 * every site language. A new card without one is a gap the AI search would otherwise fill from the one-line card
 * text alone, so the gap fails here instead of shipping.
 */

import effectsJson from "@heroesofcrypto/common/src/configuration/effects.json";
import { describe, expect, test } from "bun:test";

import { RU_NAMES } from "../../../../game/core/src/i18n/ruGameNames";
import { ZH_NAMES } from "../../../../game/core/src/i18n/zhGameNames";

import { artifacts } from "../artifacts-data";
import { spells } from "../spells-data";
import { abilities, allUnits } from "../units-data";
import {
    abilityNote,
    artifactFit,
    DURATION_NOTE,
    artifactNote,
    effectNote,
    spellNote,
    unitCounterLines,
    type NoteLanguage,
} from "./index";

const languages: NoteLanguage[] = ["en", "ru", "zh"];
const effectNames = Object.entries(effectsJson as Record<string, unknown>)
    .filter(([, value]) => typeof value === "object")
    .map(([name]) => name);

/**
 * English game names a translated note must not leave behind. Names that are only an English word by accident
 * of the inflected form ("Aggr", "Luck") or that the game keeps in both languages are not listed separately:
 * a whole-word match on every multi-word or capitalised English name catches what a reader would notice.
 */
const englishGameNames = [...new Set([...Object.keys(RU_NAMES), ...Object.keys(ZH_NAMES)])]
    .filter((name) => /^[A-Z]/.test(name))
    .sort((a, b) => b.length - a.length);
const leftoverEnglishName = (text: string): string | undefined =>
    englishGameNames.find((name) =>
        new RegExp(`(^|[^A-Za-z'])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z']|$)`).test(text),
    );
/** The one English word a translated note may keep: Last Fuse's former English name, given as such. */
const withoutAllowedLatin = (text: string): string => text.replace("Pyre Oath", "");

/** A Chinese note reads as Chinese: Han text, no Cyrillic, no English game name left in it. */
const expectChinese = (label: string, text: string | undefined): void => {
    expect(text, `${label}: the Chinese text should be Chinese`).toMatch(/[\u4e00-\u9fff]/);
    expect(text, `${label}: Cyrillic in the Chinese text`).not.toMatch(/[а-яё]/i);
    expect(
        leftoverEnglishName(withoutAllowedLatin(text ?? "")),
        `${label}: English game name in the Chinese text`,
    ).toBe(undefined);
};

/** A Russian note reads as Russian, with the game's Russian names rather than the English ones. */
const expectRussian = (label: string, text: string | undefined): void => {
    expect(text, `${label}: the Russian text should be Russian`).toMatch(/[а-яё]/i);
    expect(
        leftoverEnglishName(withoutAllowedLatin(text ?? "")),
        `${label}: English game name in the Russian text`,
    ).toBe(undefined);
};

const expectNote = (label: string, note: string | undefined, language: NoteLanguage): void => {
    expect(note, `${label} has no ${language} note`).toBeTruthy();
    // A placeholder the formatter missed, or an arithmetic slip, reads as nonsense on the page.
    expect(note, `${label} (${language})`).not.toMatch(/\{\}|NaN|undefined|Infinity/);
    if (language === "ru") {
        expect(note, `${label}: the Russian note should be Russian`).toMatch(/[а-яё]/i);
    }
    if (language === "zh") {
        expectChinese(label, note);
    }
};

/** The notes this directory writes itself (abilities have their own owner and checks). */
const ownNotes = (language: NoteLanguage): [string, string | undefined][] => [
    ...spells.map((spell): [string, string | undefined] => [spell.name, spellNote(spell.name, language)]),
    ...artifacts.map((artifact): [string, string | undefined] => [
        artifact.name,
        artifactNote(artifact.name, language),
    ]),
    ...artifacts.map((artifact): [string, string | undefined] => [
        `${artifact.name} fit`,
        artifactFit(artifact.name, language),
    ]),
    ...effectNames.map((name): [string, string | undefined] => [name, effectNote(name, language)]),
    ["duration", DURATION_NOTE[language]],
    ...allUnits.map((unit): [string, string | undefined] => [
        `${unit.name} counters`,
        unitCounterLines(unit, language).join("\n") || undefined,
    ]),
];

describe("mechanics notes", () => {
    test("cover every ability in the codex", () => {
        for (const ability of abilities) {
            for (const language of languages) expectNote(ability.name, abilityNote(ability.name, language), language);
        }
    });

    test("cover every spell in the codex", () => {
        for (const spell of spells) {
            for (const language of languages) expectNote(spell.name, spellNote(spell.name, language), language);
        }
    });

    test("cover every artifact a player can be offered", () => {
        for (const artifact of artifacts) {
            for (const language of languages)
                expectNote(artifact.name, artifactNote(artifact.name, language), language);
        }
    });

    test("cover every status effect", () => {
        for (const name of effectNames) {
            for (const language of languages) expectNote(name, effectNote(name, language), language);
        }
    });

    test("take their numbers from the game configuration", () => {
        // Stun's power is 35: 7% per stack power, 35% at full stack.
        expect(abilityNote("Stun", "en")).toContain("7% per stack power (35% at full stack)");
        expect(abilityNote("Stun", "ru")).toContain("7% за единицу силы отряда (35% при полной силе)");
        // Paralysis rolls twice its power per stack power and cuts damage by the EFFECT's power, not the card's.
        expect(abilityNote("Paralysis", "en")).toContain("20% per stack power (100% at full stack)");
        expect(abilityNote("Paralysis", "en")).toContain("8% per Mantis stack power (40% at full stack");
        // Decimals use a comma in Russian and a point in Chinese.
        expect(abilityNote("Sharpened Weapons Blessing", "ru")).toContain("3,6%");
        expect(artifactNote("Keen Blade", "zh")).toContain("+0.7");
        expect(spellNote("Spiritual Armor", "zh")).toContain("+40.5%");
    });

    test("shows Keen Blade's ranged and melee bonuses in the cards and every language's notes", () => {
        const keenBlade = artifacts.find((artifact) => artifact.slug === "keen_blade");
        expect(keenBlade?.description).toBe(
            "Increases ranged units' base attack by 1 and melee units' base attack by 0.7.",
        );
        expect(keenBlade?.descriptionRu).toBe("Повышает базовую атаку стрелков на 1, а отрядов ближнего боя — на 0,7.");
        expect(keenBlade?.descriptionZh).toBe("远程单位基础攻击提高1，近战单位基础攻击提高0.7。");
        for (const text of [artifactNote("Keen Blade", "en"), artifactFit("Keen Blade", "en")]) {
            expect(text).toContain("Ranged units get +1 base attack");
            expect(text).toContain("melee units get +0.7");
        }
        for (const text of [artifactNote("Keen Blade", "ru"), artifactFit("Keen Blade", "ru")]) {
            expect(text).toContain("+1");
            expect(text).toContain("+0,7");
        }
        for (const text of [artifactNote("Keen Blade", "zh"), artifactFit("Keen Blade", "zh")]) {
            expect(text).toContain("+1");
            expect(text).toContain("+0.7");
        }
    });
});

describe("build advice", () => {
    test("every artifact says what it suits, in every language", () => {
        for (const artifact of artifacts) {
            for (const language of languages) {
                const fit = artifactFit(artifact.name, language);
                expect(fit, `${artifact.name} ${language}`).toBeTruthy();
                expect(fit).not.toMatch(/undefined|NaN|\$\{/);
                if (language === "ru") {
                    expect(fit).toMatch(/[а-яё]/i);
                }
                if (language === "zh") {
                    expectChinese(`${artifact.name} fit`, fit);
                }
            }
        }
    });

    test("unit counters never promise what a trait rules out", () => {
        const byName = new Map(allUnits.map((unit) => [unit.name, unit]));
        const text = (name: string): string => unitCounterLines(byName.get(name)!, "en").join("\n");
        expect(text("Black Dragon")).not.toContain("Hamstring (Dryad) can take");
        expect(text("Tsar Cannon")).not.toContain("Rangebane");
        expect(text("Arbalester")).not.toContain("Farsight Quiver lengthen");
        expect(text("Abomination")).not.toContain("Splitting");
        for (const unit of allUnits) {
            for (const language of ["ru", "zh"] as const) {
                for (const line of unitCounterLines(unit, language)) {
                    expect(line).not.toMatch(/undefined|NaN/);
                }
            }
        }
    });

    test("unit counters name units and abilities the way the game does in each language", () => {
        const archer = allUnits.find((unit) => unit.name === "Arbalester")!;
        expect(unitCounterLines(archer, "ru").join("\n")).toContain("«Аура подавления стрельбы» (Грифон)");
        expect(unitCounterLines(archer, "zh").join("\n")).toContain("「禁射力场光环」（狮鹫）");
        const fit = artifactFit("Winged Boots", "zh") ?? "";
        expect(fit).toContain(ZH_NAMES.Griffin);
        expect(fit).toMatch(/、/);
    });
});

describe("translated notes", () => {
    test("Russian notes use the game's Russian names", () => {
        for (const [label, text] of ownNotes("ru")) {
            if (text) expectRussian(label, text);
        }
    });

    test("Chinese notes are Chinese, with the game's Chinese names", () => {
        for (const [label, text] of ownNotes("zh")) {
            if (text) expectChinese(label, text);
        }
    });

    test("translated notes keep every number of the English one", () => {
        const numbers = (text: string | undefined): string[] =>
            (text ?? "")
                .match(/\d+(?:[.,]\d+)?/g)
                ?.map((value) => value.replace(",", "."))
                .sort() ?? [];
        const english = new Map(ownNotes("en"));
        // Spells that are an ability (Luck Blessing, Castling…) show the ability's note, which has its own checks.
        const abilityTexts = new Set(abilities.map((ability) => abilityNote(ability.name, "en")));
        const delegated = new Set(
            spells.filter((spell) => abilityTexts.has(spellNote(spell.name, "en"))).map((spell) => spell.name),
        );
        const lost: string[] = [];
        for (const language of ["ru", "zh"] as const) {
            for (const [label, text] of ownNotes(language)) {
                if (delegated.has(label)) continue;
                // Thousands separators ("1,278") and spelled-out counts differ by language; compare the set.
                // Chinese writes "Tier 2" as 二阶, the glossary's term.
                const source = english.get(label)?.replace(/(\d),(\d{3})/g, "$1$2");
                const expected = new Set(numbers(language === "zh" ? source?.replace(/Tier 2/g, "") : source));
                const actual = new Set(numbers(text));
                const missing = [...expected].filter((value) => !actual.has(value));
                if (missing.length) lost.push(`${label} (${language}): ${missing.join(", ")}`);
            }
        }
        expect(lost).toEqual([]);
    });
});
