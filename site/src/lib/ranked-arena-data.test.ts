import { describe, expect, test } from "bun:test";

import {
    filterLeagues,
    filterLiveGames,
    filterRankedPlayers,
    liveGameFormSlots,
    livePredictionMarketState,
    livePlayerRankedState,
    normalizeLiveGamesResponse,
    normalizeStandingsResponse,
    normalizeTopResponse,
    playerInitials,
    playersInLeague,
    relativeArenaTime,
    type LiveGame,
    type RankedPlayer,
} from "./ranked-arena-data";
import { joinStanding, localizedLeagueName, localizedPredictionError, rankedArenaCopy } from "./ranked-arena-copy";
import { RU_NAMES } from "../../../game/core/src/i18n/ruGameNames";
import { ZH_NAMES } from "../../../game/core/src/i18n/zhGameNames";

const player = (overrides: Partial<RankedPlayer> = {}): RankedPlayer => ({
    position: 1,
    playerId: "11111111-1111-4111-8111-111111111111",
    username: "Artemis",
    mmr: 1800,
    gold: 420,
    league: 5,
    leagueName: "Demigod",
    leaderboardRank: 1,
    wins: 12,
    losses: 4,
    draws: 1,
    totalGames: 17,
    dcWins: 0,
    dcLosses: 0,
    winRatePct: 70.6,
    winStreak: 3,
    lossStreak: 0,
    recentResults: [],
    peakMmr: 1842,
    lastRankedGameAt: 1_750_000_000_000,
    ...overrides,
});

describe("ranked arena response normalization", () => {
    test("keeps valid ladder data and rejects malformed players", () => {
        const response = normalizeTopResponse({
            computedAt: 123,
            players: [
                { ...player(), position: 2, recentResults: ["win", "invalid", "draw", "loss", "win", "draw"] },
                { username: "Missing id" },
                null,
                { ...player({ playerId: "22222222-2222-4222-8222-222222222222", username: "Nyx" }), mmr: NaN },
            ],
        });

        expect(response.computedAt).toBe(123);
        expect(response.players).toHaveLength(2);
        expect(response.players[0].position).toBe(2);
        expect(response.players[0].recentResults).toEqual(["win", "draw", "loss", "win", "draw"]);
        expect(response.players[1].mmr).toBe(0);
    });

    test("normalizes league rosters and sorts the strongest league first", () => {
        const response = normalizeStandingsResponse({
            activeCount: 24,
            calibratingCount: 3,
            collapsed: false,
            season: {
                sequence: 7,
                name: "Ashfall",
                status: "active",
                currency: {
                    name: "Ember Shards",
                    symbol: "ES",
                    iconSvg: '<svg viewBox="0 0 8 8"><circle r="4"/></svg>',
                },
            },
            leagues: [
                { league: 1, players: [] },
                {
                    league: 5,
                    name: "Demigod",
                    playerCount: 1,
                    minMmr: 1800,
                    maxMmr: 1800,
                    players: [player()],
                },
                { league: 0, players: [] },
            ],
        });

        expect(response.activeCount).toBe(24);
        expect(response.leagues.map((league) => league.league)).toEqual([5, 1]);
        expect(response.leagues[0].players[0].username).toBe("Artemis");
        expect(response.season?.currency).toEqual({
            name: "Ember Shards",
            symbol: "ES",
            iconSvg: '<svg viewBox="0 0 8 8"><circle r="4"/></svg>',
        });
    });

    test("accepts only known live stages and caps every game at two seats", () => {
        const response = normalizeLiveGamesResponse({
            count: 99,
            games: [
                {
                    gameId: "game-new",
                    stage: "fight",
                    observable: true,
                    initTime: 200,
                    players: [
                        { playerId: "p1", username: "One", ranked: { mmr: 1400, league: 3 } },
                        { playerId: "p2", username: "Two", isBot: true, aiVersion: "v0.8" },
                        { playerId: "p3", username: "Ignored" },
                    ],
                },
                { gameId: "game-old", stage: "pick", initTime: 100, players: [] },
                { gameId: "bad-stage", stage: "settled" },
                { stage: "fight" },
            ],
        });

        expect(response.count).toBe(2);
        // Open prediction markets (pick phase) outrank every later stage regardless of age.
        expect(response.games.map((game) => game.gameId)).toEqual(["game-old", "game-new"]);
        const fight = response.games.find((game) => game.gameId === "game-new")!;
        expect(fight.players).toHaveLength(2);
        expect(fight.players[0].ranked?.state).toBe("placed");
        expect(fight.players[1].aiVersion).toBe("v0.8");
    });

    test("orders live games by open market first, then pool size, then recency", () => {
        const response = normalizeLiveGamesResponse({
            games: [
                { gameId: "fight-newest", stage: "fight", initTime: 900, predictionPool: 9999 },
                { gameId: "pick-small", stage: "pick", initTime: 800, predictionPool: 10 },
                { gameId: "pick-rich", stage: "pick", initTime: 100, predictionPool: 500 },
                { gameId: "pick-empty-new", stage: "pick", initTime: 700 },
                { gameId: "pick-empty-old", stage: "pick", initTime: 200 },
            ],
        });

        expect(response.games.map((game) => game.gameId)).toEqual([
            "pick-rich",
            "pick-small",
            "pick-empty-new",
            "pick-empty-old",
            // A fight cannot be predicted, so even the biggest historical pool sinks below every draft.
            "fight-newest",
        ]);
    });

    test("carries a closed prediction pool through a live fight", () => {
        const response = normalizeLiveGamesResponse({
            games: [
                {
                    gameId: "market-game",
                    stage: "fight",
                    initTime: 10,
                    predictionPool: 250,
                    predictionBets: 4,
                    players: [
                        { playerId: "p1", username: "One", predictionPool: 200 },
                        { playerId: "p2", username: "Two", predictionPool: 50 },
                    ],
                },
            ],
        });

        const game = response.games[0];
        expect(game.predictionPool).toBe(250);
        expect(game.predictionBets).toBe(4);
        expect(game.players.map((player) => player.predictionPool)).toEqual([200, 50]);
        expect(livePredictionMarketState(game)).toBe("closed");
    });

    test("opens ranked draft markets and hides casual or incomplete markets", () => {
        const base = {
            stage: "pick" as const,
            casual: false,
            players: [{}, {}] as LiveGame["players"],
        };
        expect(livePredictionMarketState(base)).toBe("open");
        expect(livePredictionMarketState({ ...base, casual: true })).toBe("hidden");
        expect(livePredictionMarketState({ ...base, players: base.players.slice(0, 1) })).toBe("hidden");
    });

    test("keeps a calibrated ranked bot placed in active games", () => {
        const response = normalizeLiveGamesResponse({
            games: [
                {
                    gameId: "ranked-bot-game",
                    stage: "fight",
                    players: [
                        {
                            playerId: "ai:v0.2:rb03:00000000000000000000000",
                            username: "AI v0.2 #03",
                            isBot: true,
                            rankedBot: true,
                            ranked: {
                                state: "placed",
                                mmr: 803,
                                league: 1,
                                leaderboardRank: 17,
                                recentResults: ["win", "invalid", "loss", "draw", "win", "loss", "draw"],
                            },
                        },
                    ],
                },
            ],
        });

        expect(response.games[0].players[0].ranked).toEqual({
            state: "placed",
            mmr: 803,
            league: 1,
            // The payload carried no wealth third for this seat; it degrades to "no tier".
            wealth: 0,
            leaderboardRank: 17,
            recentResults: ["win", "loss", "draw", "win", "loss"],
        });
        expect(livePlayerRankedState(response.games[0].players[0])).toBe("placed");
    });

    test("pads and orders the five-game form with the newest result on the right", () => {
        expect(liveGameFormSlots(["win", "draw", "loss"])).toEqual(["empty", "empty", "loss", "draw", "win"]);
        expect(liveGameFormSlots(["win", "loss", "draw", "win", "loss", "draw"])).toEqual([
            "loss",
            "win",
            "draw",
            "loss",
            "win",
        ]);
    });
});

describe("ranked arena discovery", () => {
    const players = [
        player(),
        player({
            position: 2,
            playerId: "22222222-2222-4222-8222-222222222222",
            username: "Green Knight",
            mmr: 1710,
            league: 4,
            leagueName: "Overlord",
            wins: 22,
            totalGames: 40,
            gold: 700,
            winRatePct: 55,
            winStreak: 0,
            lossStreak: 2,
        }),
        player({
            position: 3,
            playerId: "33333333-3333-4333-8333-333333333333",
            username: "Árcher Queen",
            mmr: 1660,
            league: 4,
            leagueName: "Overlord",
            wins: 18,
            totalGames: 20,
            gold: 50,
            winRatePct: 90,
            winStreak: 7,
        }),
    ];

    test("searches without accents, filters leagues, and supports useful sorts", () => {
        expect(filterRankedPlayers(players, { query: "archer" }).map((entry) => entry.username)).toEqual([
            "Árcher Queen",
        ]);
        expect(filterRankedPlayers(players, { league: 5 })).toHaveLength(1);
        expect(filterRankedPlayers(players, { sort: "wins" })[0].username).toBe("Green Knight");
        expect(filterRankedPlayers(players, { sort: "winRate" })[0].username).toBe("Árcher Queen");
        expect(filterRankedPlayers(players, { sort: "streak" })[0].username).toBe("Árcher Queen");
        expect(filterRankedPlayers(players, { sort: "gold" })[0].username).toBe("Green Knight");
        expect(filterRankedPlayers(players, { sort: "player" })[0].username).toBe("Árcher Queen");
        expect(filterRankedPlayers(players, { sort: "rank", direction: "desc" })[0].username).toBe("Árcher Queen");
    });

    test("searches active games across both seats and filters their stage", () => {
        const games = normalizeLiveGamesResponse({
            games: [
                {
                    gameId: "one",
                    stage: "fight",
                    initTime: 20,
                    players: [
                        { playerId: "p1", username: "Artemis" },
                        { playerId: "bot", username: "Oracle", isBot: true, aiVersion: "v0.8" },
                    ],
                },
                {
                    gameId: "two",
                    stage: "placement",
                    initTime: 10,
                    players: [{ playerId: "p2", username: "Knight" }],
                },
            ],
        }).games;

        expect(filterLiveGames(games, { query: "v0.8" }).map((game) => game.gameId)).toEqual(["one"]);
        expect(filterLiveGames(games, { stage: "placement" }).map((game) => game.gameId)).toEqual(["two"]);
    });

    test("flattens league rosters once and lets league search find a member", () => {
        const league = {
            league: 5,
            name: "Demigod",
            isTopLeague: true,
            playerCount: 2,
            minMmr: 1700,
            maxMmr: 1800,
            players: [players[0], players[1]],
        };

        expect(playersInLeague(league)).toHaveLength(2);
        expect(filterLeagues([league], "Green Knight")).toHaveLength(1);
        expect(filterLeagues([league], "nobody")).toHaveLength(0);
        expect(filterLeagues([league], localizedLeagueName("ru", league.name))).toHaveLength(1);
        expect(filterLeagues([league], localizedLeagueName("zh", league.name))).toHaveLength(1);
    });
});

describe("ranked arena display helpers", () => {
    test("builds compact initials and relative timestamps", () => {
        expect(playerInitials("Green Knight")).toBe("GK");
        expect(playerInitials(" artemis ")).toBe("A");
        expect(playerInitials(" ")).toBe("?");

        const now = 2_000_000;
        expect(relativeArenaTime(0, now)).toBe("");
        expect(relativeArenaTime(now - 20_000, now)).toBe("now");
        expect(relativeArenaTime(now - 2 * 60_000, now)).toBe("2m");
        expect(relativeArenaTime(now - 3 * 60 * 60_000, now)).toBe("3h");
        expect(relativeArenaTime(now - 2 * 24 * 60 * 60_000, now)).toBe("2d");
    });

    test.each(["ru", "zh"] as const)("keeps the %s UI copy complete with the English templates", (language) => {
        expect(Object.keys(rankedArenaCopy[language]).sort()).toEqual(Object.keys(rankedArenaCopy.en).sort());

        for (const key of Object.keys(rankedArenaCopy.en) as Array<keyof typeof rankedArenaCopy.en>) {
            // Named slots only: a Russian plural group such as {игрок|игрока|игроков} is not a slot.
            const placeholders = (value: string): string[] =>
                [...value.matchAll(/\{([^}|]+)\}/g)].map((match) => match[1]);
            // Most entries are one string; the league names are a 1..5 list, so compare item by item.
            const asList = (value: string | readonly string[]): readonly string[] =>
                typeof value === "string" ? [value] : value;
            const english = asList(rankedArenaCopy.en[key]);
            const translated = asList(rankedArenaCopy[language][key]);

            expect(translated).toHaveLength(english.length);
            for (const [index, value] of english.entries()) {
                expect(value.trim()).not.toBe("");
                expect(translated[index].trim()).not.toBe("");
                expect(placeholders(value).sort()).toEqual(placeholders(translated[index]).sort());
            }
        }
    });

    test("writes Chinese copy without Cyrillic or English words (brand terms aside)", () => {
        for (const value of Object.values(rankedArenaCopy.zh).flat()) {
            expect(value).not.toMatch(/[А-Яа-яЁё]/);
            const latin = value.replace(/\{[^}]+\}|MMR|AI|JavaScript/g, "");
            expect(latin, value).not.toMatch(/[A-Za-z]/);
        }
    });

    test("names all five leagues without reusing a creature, ability, or spell name", () => {
        for (const copy of Object.values(rankedArenaCopy)) {
            expect(copy.leagueNames).toHaveLength(5);
            expect(new Set(copy.leagueNames).size).toBe(5);
        }
        // Guard the rename rule: a league must not share its name with anything on the board.
        expect(rankedArenaCopy.en.leagueNames).toEqual(["Aspirant", "Vanguard", "Marshal", "Overlord", "Demigod"]);
        // The game's own words for the standings (game/core i18n), never a unit, ability or spell name there.
        expect(rankedArenaCopy.ru.leagueNames).toEqual(["Новобранец", "Авангард", "Маршал", "Владыка", "Полубог"]);
        expect(rankedArenaCopy.zh.leagueNames).toEqual(["新秀", "先锋", "元帅", "霸主", "半神"]);
        expect(rankedArenaCopy.ru.wealthNames).toEqual(["Нищий", "Зажиточный", "Кит"]);
        expect(rankedArenaCopy.zh.wealthNames).toEqual(["落魄", "富足", "巨鲸"]);
        const gameNames = { ru: new Set(Object.values(RU_NAMES)), zh: new Set(Object.values(ZH_NAMES)) };
        for (const language of ["ru", "zh"] as const) {
            for (const name of [...rankedArenaCopy[language].leagueNames, ...rankedArenaCopy[language].wealthNames]) {
                expect(gameNames[language].has(name), name).toBe(false);
            }
        }
    });

    test("joins a standing the way each language reads it", () => {
        expect(joinStanding("en", "Aspirant", "Ragged", false)).toBe("Ragged Aspirant");
        expect(joinStanding("en", "Demigod", "Whale", true)).toBe("Demigod Whale");
        expect(joinStanding("ru", "Маршал", "Кит", true)).toBe("Маршал Кит");
        expect(joinStanding("zh", "新秀", "落魄", false)).toBe("落魄新秀");
        expect(joinStanding("zh", "半神", "巨鲸", true)).toBe("半神巨鲸");
        expect(joinStanding("zh", "元帅", "", false)).toBe("元帅");
    });

    test("names a league the server sent in English in the page language", () => {
        expect(localizedLeagueName("zh", "Marshal")).toBe("元帅");
        expect(localizedLeagueName("ru", "Demigod")).toBe("Полубог");
        expect(localizedLeagueName("zh", "Unranked")).toBe("未定级");
        expect(localizedLeagueName("en", "Marshal")).toBe("Marshal");
        expect(localizedLeagueName("ru", "Champion")).toBe("Champion");
    });

    test("shows a refused prediction in the page language", () => {
        expect(localizedPredictionError("en", "You already predicted this game")).toBe(
            "You already predicted this game",
        );
        expect(localizedPredictionError("zh", "You already predicted this game")).toBe("你已预测过这场对局");
        expect(localizedPredictionError("ru", "Predictions close when the draft ends")).toBe(
            "Прогнозы закрываются, когда заканчивается драфт",
        );
        // Unknown server text never reaches a Russian or Chinese page untranslated.
        expect(localizedPredictionError("zh", "Something unexpected")).toBe(rankedArenaCopy.zh.marketError);
        expect(localizedPredictionError("ru", "")).toBe(rankedArenaCopy.ru.marketError);
    });

    test("uses the compact matchup separator in English", () => {
        expect(rankedArenaCopy.en.versus).toBe("vs");
        expect(rankedArenaCopy.ru.versus).toBe("против");
        expect(rankedArenaCopy.zh.versus).toBe("对阵");
    });

    test("keeps prediction-market prose neutral or seasonal", () => {
        for (const copy of Object.values(rankedArenaCopy)) {
            expect(copy.marketSignInHint).toContain("{currency}");
            expect(copy.marketAmountPlaceholder).toContain("{currency}");
        }
        expect(rankedArenaCopy.en.marketRules.toLowerCase()).not.toContain("gold");
        expect(rankedArenaCopy.ru.marketRules.toLowerCase()).not.toContain("золот");
        expect(rankedArenaCopy.zh.marketRules).not.toContain("金币");
    });
});
