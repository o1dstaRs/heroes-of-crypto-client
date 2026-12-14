import { describe, expect, test } from "bun:test";

import {
    buildSeasonCurrencyCatalogUrl,
    LEGACY_SEASON_CURRENCY,
    LEGACY_SEASON_CURRENCY_ICON_URL,
    localizedCurrencyName,
    localizedSeasonCurrency,
    localizedSeasonName,
    normalizeSeasonCurrency,
    normalizeSeasonCurrencyCatalog,
    seasonCurrencyForTimestamp,
    seasonCurrencyIconUrl,
} from "./season-currency";

describe("season currency", () => {
    test("normalizes public metadata and trims the validated SVG", () => {
        expect(
            normalizeSeasonCurrency({
                name: "  Ember Shards ",
                symbol: " ES ",
                iconSvg: '  <svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>  ',
            }),
        ).toEqual({
            name: "Ember Shards",
            symbol: "ES",
            iconSvg: '<svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>',
        });
    });

    test("preserves the canonical gold fallback for legacy payloads", () => {
        expect(normalizeSeasonCurrency(undefined)).toEqual(LEGACY_SEASON_CURRENCY);
        expect(seasonCurrencyIconUrl(null)).toBe(LEGACY_SEASON_CURRENCY_ICON_URL);
        expect(seasonCurrencyIconUrl({ iconSvg: "not svg" })).toBe(LEGACY_SEASON_CURRENCY_ICON_URL);
        expect(seasonCurrencyIconUrl("<svg>\ud800</svg>")).toBe(LEGACY_SEASON_CURRENCY_ICON_URL);
    });

    test("encodes SVG markup for image src instead of returning injectable markup", () => {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><circle r="4"/></svg>';
        const url = seasonCurrencyIconUrl(svg);

        expect(url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
        expect(url).not.toContain("<svg");
        expect(url).not.toContain("<script");
        expect(decodeURIComponent(url.split(",", 2)[1] ?? "")).toBe(svg);
    });

    test("normalizes the public season catalog and resolves historical branding by time window", () => {
        const catalog = normalizeSeasonCurrencyCatalog({
            currentSequence: 2,
            seasons: [
                {
                    sequence: 2,
                    name: "Ashfall",
                    startsAt: 200,
                    endsAt: 300,
                    currency: { name: "Embers", symbol: "EM", iconSvg: "<svg></svg>" },
                },
                {
                    sequence: 1,
                    name: "First Flame",
                    startsAt: 100,
                    endsAt: 200,
                    currency: { name: "Crowns", symbol: "CR", iconSvg: "" },
                },
                { sequence: 0, startsAt: 0, endsAt: 100 },
            ],
        });

        expect(catalog.current?.currency.name).toBe("Embers");
        expect(catalog.seasons.map((season) => season.sequence)).toEqual([1, 2]);
        expect(seasonCurrencyForTimestamp(catalog, 199).name).toBe("Crowns");
        expect(seasonCurrencyForTimestamp(catalog, 200).name).toBe("Embers");
        expect(seasonCurrencyForTimestamp(catalog, 99)).toEqual(LEGACY_SEASON_CURRENCY);
    });

    test("builds production and local public season catalog URLs", () => {
        expect(buildSeasonCurrencyCatalogUrl({ baseUrl: "https://mm.test/", production: true })).toBe(
            "https://mm.test/v1/seasons",
        );
        expect(buildSeasonCurrencyCatalogUrl({ baseUrl: "http://localhost:3001", production: false })).toBe(
            "http://localhost:3001/v1/mm/seasons",
        );
    });
});

describe("a season that carries a prize pool", () => {
    const window = (overrides: Record<string, unknown> = {}) => ({
        sequence: 4,
        name: "Season 4",
        startsAt: 1_000,
        endsAt: 2_000,
        currency: { name: "Embers", symbol: "EM", iconSvg: "" },
        ...overrides,
    });

    test("the flag travels with each season, and anything but true reads as no prize pool", () => {
        const catalog = normalizeSeasonCurrencyCatalog({
            currentSequence: 4,
            seasons: [
                window({ hasPrizePool: true }),
                window({ sequence: 5, startsAt: 2_000, endsAt: 3_000, hasPrizePool: "yes" }),
            ],
        });
        expect(catalog.seasons.map((season) => season.hasPrizePool)).toEqual([true, false]);
        expect(catalog.current?.hasPrizePool).toBe(true);
    });

    test("a season from an older server, with no such field, reads as no prize pool", () => {
        const catalog = normalizeSeasonCurrencyCatalog({ currentSequence: 4, seasons: [window()] });
        expect(catalog.seasons[0].hasPrizePool).toBe(false);
    });
});

describe("season names in the page language", () => {
    test("the default gold currency reads as the game names it; a custom currency keeps its name", () => {
        expect(localizedCurrencyName("en", "Gold")).toBe("Gold");
        expect(localizedCurrencyName("ru", "Gold")).toBe("Золото");
        expect(localizedCurrencyName("zh", "Gold")).toBe("金币");
        expect(localizedCurrencyName("zh", "Ember Shards")).toBe("Ember Shards");
        expect(localizedSeasonCurrency("zh", LEGACY_SEASON_CURRENCY)).toEqual({
            ...LEGACY_SEASON_CURRENCY,
            name: "金币",
        });
        expect(localizedSeasonCurrency("en", LEGACY_SEASON_CURRENCY)).toBe(LEGACY_SEASON_CURRENCY);
    });

    test("a numbered season is translated like the game does; a titled season keeps its title", () => {
        expect(localizedSeasonName("en", "Season 3")).toBe("Season 3");
        expect(localizedSeasonName("ru", "Season 3")).toBe("Сезон 3");
        expect(localizedSeasonName("zh", "Season 3")).toBe("第3赛季");
        expect(localizedSeasonName("zh", "First Flame")).toBe("First Flame");
    });
});
