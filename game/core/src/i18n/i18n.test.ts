import { describe, expect, it, afterEach } from "bun:test";
import { GridVals } from "@heroesofcrypto/common";
import { fightLogDisplay } from "../ui/RightSideBar/fightLogDisplay";
import { ARMY_COLOR_PRESETS } from "../settings/playerArmyColor";
import { getMapDisplay } from "../ui/PickAndBan/mapDisplay";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, getLanguage, hasTranslation, setLanguage, t, tf } from "./i18n";
import { localizeAbilityDescription } from "./abilityDescription";
import { RU_TRANSLATIONS } from "./ru";
import { russianDecimal, translateTo } from "./translate";
import abilitiesJson from "@heroesofcrypto/common/src/configuration/abilities.json";
import { standingLabel } from "./standing";

afterEach(() => {
    setLanguage(DEFAULT_LANGUAGE);
});

/** Keys without their own text in any shipped language besides English. */
const untranslated = (keys: readonly string[]): string[] =>
    SUPPORTED_LANGUAGES.filter(({ code }) => code !== "en").flatMap(({ code }) =>
        keys.filter((key) => !hasTranslation(key, code)).map((key) => `${code}: ${key}`),
    );

/** Every literal key handed to t()/tf() in a directory — dynamic keys (t(variable)) are invisible here. */
const literalKeysUnder = (path: string): string[] => {
    const keys: string[] = [];
    const files: string[] = [];
    const visit = (candidate: string): void => {
        if (statSync(candidate).isDirectory()) {
            for (const name of readdirSync(candidate)) {
                visit(join(candidate, name));
            }
        } else if (/\.tsx?$/.test(candidate) && !candidate.includes(".test.")) {
            files.push(candidate);
        }
    };
    visit(path);
    for (const file of files) {
        const source = readFileSync(file, "utf8");
        for (const pattern of [/(?<![\w.])t\(\s*"((?:[^"\\]|\\.)*)"/g, /(?<![\w.])tf\(\s*"((?:[^"\\]|\\.)*)"/g]) {
            for (const match of source.matchAll(pattern)) {
                keys.push(match[1]);
            }
        }
    }
    return [...new Set(keys)];
};

const literalKeysAcross = (paths: string[]): string[] => [...new Set(paths.flatMap(literalKeysUnder))];

describe("game-client i18n", () => {
    it("registers at least English and Russian, English first as the default", () => {
        expect(SUPPORTED_LANGUAGES[0].code).toBe("en");
        expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(["en", "ru", "zh"]);
        expect(DEFAULT_LANGUAGE).toBe("en");
    });

    it("renders English keys verbatim and switches to the picked language", () => {
        expect(t("Your turn")).toBe("Your turn");
        setLanguage("ru");
        expect(getLanguage()).toBe("ru");
        expect(t("Your turn")).toBe("Ваш ход");
        expect(t("Pick a creature")).toBe("Выберите существо");
    });

    it("falls back to the English key for untranslated strings and rejects unknown codes", () => {
        setLanguage("ru");
        expect(t("Some brand new chrome string")).toBe("Some brand new chrome string");
        expect(t("constructor")).toBe("constructor");
        setLanguage("xx");
        expect(getLanguage()).toBe("ru");
    });

    it("localizes canonical game names and keeps live values in ability descriptions", () => {
        const name = "Deep Wounds Level 2";
        const description =
            "Applies Deep Wounds effect on attack or response to deal 19.5% more damage next time. Only for the ability owner. The effect stacks";
        expect(localizeAbilityDescription(name, description)).toBe(description);
        setLanguage("ru");
        expect(t("Troglodyte")).toBe("Троглодит");
        expect(localizeAbilityDescription(name, description)).toContain("«Глубокие раны»");
        expect(localizeAbilityDescription(name, description)).toContain("19,5%");
        setLanguage("zh");
        expect(t("Troglodyte")).toBe("穴居人");
        expect(localizeAbilityDescription(name, description)).toContain("深度创伤");
        expect(localizeAbilityDescription(name, description)).toContain("19.5%");
    });

    it("localizes visible battle log values while preserving an unknown line", () => {
        const hit = " takes 82.5 damage from Fire Wall 💀 4";
        expect(fightLogDisplay(hit)).toBe(hit);
        setLanguage("ru");
        expect(fightLogDisplay(hit)).toBe(` получает 82,5 урона от «${t("Fire Wall")}» 💀 4`);
        expect(fightLogDisplay(" moved TO (3, 9)")).toBe(" перемещается на (3, 9)");
        expect(fightLogDisplay("Unrecognized event")).toBe("Unrecognized event");
    });

    it("has no empty or accidental identity Russian entries", () => {
        for (const [english, russian] of Object.entries(RU_TRANSLATIONS)) {
            expect(russian.trim().length).toBeGreaterThan(0);
            // Only a template of bare slots ("{amount} {creature}") may read the same in Russian.
            if (/[A-Za-z]/.test(english.replace(/\{\w*\}/g, ""))) expect(russian).not.toBe(english);
        }
    });
});

describe("tf interpolation", () => {
    it("fills named slots and lets a translation reorder them", () => {
        expect(tf("{count} games", { count: 7 })).toBe("7 games");
        setLanguage("ru");
        // The Russian noun agrees with the filled number through its {one|few|many} group.
        expect(tf("{count} games", { count: 7 })).toBe("7 партий");
        expect(tf("{count} games", { count: 1 })).toBe("1 партия");
        expect(tf("{count} games", { count: 22 })).toBe("22 партии");
        // Russian writes a decimal comma, and a fraction takes the genitive singular.
        expect(tf("{count} games", { count: 1.5 })).toBe("1,5 партии");
        setLanguage("zh");
        expect(tf("{count} games", { count: 7 })).toBe("7 场");
        expect(tf("{count} games", { count: 1.5 })).toBe("1.5 场");
    });

    it("moves a card's live decimals over in each language's notation", () => {
        const vineThrow = (abilitiesJson as Record<string, { desc?: string[] }>)["Vine Throw"].desc!.join("\n");
        const filled = vineThrow.replace("{}", "1.5");
        expect(translateTo("ru", filled)).toContain("1,5 шага");
        expect(translateTo("zh", filled)).toContain("1.5步");
        expect(russianDecimal("+2.1")).toBe("+2,1");
        expect(russianDecimal("33.75%")).toBe("33,75%");
        expect(russianDecimal("v0.1.8")).toBe("v0.1.8");
    });

    it("leaves unsupplied slots verbatim instead of dropping them", () => {
        expect(tf("Level {level}: {description}", { level: 2 })).toBe("Level 2: {description}");
    });
});

describe("player portal localization", () => {
    // The shared settings panel hosts the language picker, so a portal key must repaint immediately.
    it("has a Russian entry for every literal key the portal renders", () => {
        const keys = literalKeysUnder(join(import.meta.dir, "..", "ui", "PlayerPortal"));
        expect(keys.length).toBeGreaterThan(50);
        expect(untranslated(keys)).toEqual([]);
    });
});

describe("ranked flow localization", () => {
    it("has Russian entries for every literal key from arena through draft and fight", () => {
        const ui = join(import.meta.dir, "..", "ui");
        const keys = literalKeysAcross([
            join(ui, "MatchmakingRoute.tsx"),
            join(ui, "ArenaNavBar.tsx"),
            join(ui, "LobbiesBrowse.tsx"),
            join(ui, "PublicLobbiesPanelRuntime.tsx"),
            join(ui, "RankedBanPicker.tsx"),
            join(ui, "RankedGameViewRuntime.tsx"),
            join(ui, "SandboxCoopControls.tsx"),
            join(ui, "SandboxCoopRoute.tsx"),
            join(ui, "LiveMatchBanner.tsx"),
            join(ui, "OpponentConnectionBadge.tsx"),
            join(ui, "liveMatchBannerModel.ts"),
            join(ui, "PlayerSettingsPanel.tsx"),
            join(ui, "AugmentStepPreviewRuntime.tsx"),
            join(ui, "ExitReplayBadge.tsx"),
            join(ui, "NextLapHazardBadge.tsx"),
            join(ui, "PickAndBan"),
            join(ui, "LeftSideBar"),
            join(ui, "RightSideBar"),
            join(ui, "FightFinishedOverlay"),
            join(ui, "FightStats"),
            join(ui, "DraggableToolbar"),
            join(ui, "UpNextOverlay"),
            join(ui, "exitRules"),
            join(ui, "Reputation"),
            join(ui, "PickExitFightControl.tsx"),
            join(ui, "PlayerPortal", "LivePredictionMarkets.tsx"),
            join(ui, "WagerStakeBox.tsx"),
            join(ui, "audio", "ThemeMusic.tsx"),
            join(ui, "index.tsx"),
            join(import.meta.dir, "..", "scenes", "LoadingScreen.ts"),
            join(import.meta.dir, "..", "scenes", "sandbox", "CombatVisuals.ts"),
        ]);
        expect(keys.length).toBeGreaterThan(190);
        expect(untranslated(keys)).toEqual([]);
    });

    // The army-colour presets are rendered through t(preset.label), so the literal scan above cannot see
    // them; an untranslated swatch name would otherwise ship silently.
    it("has a Russian entry for every army colour preset name", () => {
        expect(ARMY_COLOR_PRESETS.length).toBe(11);
        expect(untranslated(ARMY_COLOR_PRESETS.map((preset) => preset.label))).toEqual([]);
    });

    it("covers data-driven doctrine, map, and hazard copy", () => {
        const dynamicKeys = [
            "Scout",
            "Spymaster",
            "Blind Fury",
            "Half their army, spread across every tier",
            "The whole enemy draft, live",
            "Draft blind, field the strongest army",
            "Standard",
            "FIRE PIT",
            "Barrels",
            "Water",
            "Open stone field — no central hazard.",
            "A lava pool scars the center of the board.",
            "Destructible barrels obstruct routes across the board.",
            "A pool of water splits the center of the board.",
            "Armageddon next lap",
            "Map narrows next lap",
            "No spells to cast",
            "Cannot cast spells right now",
        ];
        expect(untranslated(dynamicKeys)).toEqual([]);
    });

    it("has Russian for every map name and blurb the map reveal shows", () => {
        // The reveal reads these from getMapDisplay at runtime, outside the literal key scan.
        const missing = [GridVals.NORMAL, GridVals.LAVA_CENTER, GridVals.BLOCK_CENTER, GridVals.WATER_CENTER]
            .map((mapType) => getMapDisplay(mapType))
            .flatMap((display) => (display ? [display.name, display.blurb] : ["<no display>"]));
        expect(untranslated(missing)).toEqual([]);
    });

    it("covers the league and wealth names the server renders into a standing", () => {
        // These come back from the server already rendered (its LEAGUE_NAMES / WEALTH_NAMES tables,
        // worst -> best) and reach t() as a variable, so the literal scan above cannot see them.
        const leagueNames = ["Aspirant", "Vanguard", "Marshal", "Overlord", "Demigod", "Unranked"];
        const wealthNames = ["Ragged", "Stacked", "Whale"];
        expect(untranslated([...leagueNames, ...wealthNames])).toEqual([]);
    });
});

describe("standing label", () => {
    it("leads with the adjective tiers and trails with the noun one, in the picked language", () => {
        expect(standingLabel(1, "Ragged", "Aspirant")).toBe("Ragged Aspirant");
        expect(standingLabel(2, "Stacked", "Marshal")).toBe("Stacked Marshal");
        expect(standingLabel(3, "Whale", "Demigod")).toBe("Demigod Whale");
        setLanguage("ru");
        expect(standingLabel(1, "Ragged", "Aspirant")).toBe("Нищий Новобранец");
        expect(standingLabel(3, "Whale", "Marshal")).toBe("Маршал Кит");
        setLanguage("zh");
        expect(standingLabel(1, "Ragged", "Aspirant")).toBe("落魄新秀");
        expect(standingLabel(3, "Whale", "Demigod")).toBe("半神巨鲸");
    });

    it("shows no wealth standing while the player has no league cohort", () => {
        // Calibrating players come back as tier 0 with an empty wealth name.
        expect(standingLabel(0, "", "Unranked")).toBe("Unranked");
        expect(standingLabel(0, "", "Demigod")).toBe("Demigod");
        expect(standingLabel(3, "Whale", "")).toBe("Whale");
        expect(standingLabel(0, "", "")).toBe("");
    });
});
