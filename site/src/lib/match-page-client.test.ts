import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { localizedGameName } from "./localized-game-name";
import { creatureById } from "./portal-data";
import { normalizeRankedMatchExit, rankedExitLabel, rankedExitPreviewLabel } from "./ranked-exit";

type Lang = "en" | "ru" | "zh";

const matchPageCopy = (lang: Lang) => {
    const source = readFileSync(resolve(import.meta.dir, "../components/MatchPage.astro"), "utf8");
    const expression = source.match(/const matchCopy = ([\s\S]*?) satisfies Record</)?.[1];
    if (!expression) throw new Error("Match page copy is missing");
    return (new Function(`return (${expression});`)() as Record<Lang, Record<string, unknown>>)[lang];
};

/** The same expectation in each shipped language. */
const inLanguage = (lang: Lang, values: Record<Lang, string>): string => values[lang];

test.each(["en", "ru", "zh"] as const)(
    "the shipped match page renders portraits and exit labels (%s)",
    async (lang) => {
        const components = resolve(import.meta.dir, "../components");
        const source = readFileSync(resolve(components, "MatchPage.astro"), "utf8");
        const script = source.match(/<script>\s*([\s\S]*?)<\/script>/i)?.[1];
        expect(script).toBeDefined();
        // Bun.build tolerates duplicate bindings that the production Astro bundler rejects.
        expect(() => new Bun.Transpiler({ loader: "ts" }).transformSync(script!)).not.toThrow();
        const temporaryRoot = resolve(import.meta.dir, "../../tmp");
        mkdirSync(temporaryRoot, { recursive: true });
        const temporary = mkdtempSync(resolve(temporaryRoot, "match-page-client-"));
        try {
            const entry = resolve(temporary, "entry.ts");
            writeFileSync(
                entry,
                script!.replace(/from "(\.[^"]+)"/g, (_match, id) => `from ${JSON.stringify(resolve(components, id))}`),
            );
            const bundle = await Bun.build({
                entrypoints: [entry],
                target: "browser",
                format: "iife",
                define: {
                    "import.meta.env": JSON.stringify({ PROD: true, VITE_HOST_MATCHMAKING_API: "https://api.test" }),
                },
            });
            expect(bundle.success).toBe(true);
            const nodes = new Map<
                string,
                {
                    hidden: boolean;
                    innerHTML: string;
                    textContent: string;
                    href: string;
                    setAttribute: (name: string) => void;
                    addEventListener: () => void;
                }
            >();
            for (const name of ["copy", "loading", "error", "error-message", "content", "retry", "back"]) {
                const node = {
                    hidden: name !== "loading",
                    innerHTML: "",
                    textContent: name === "copy" ? JSON.stringify(matchPageCopy(lang)) : "",
                    href: "",
                    setAttribute(name: string) {
                        if (name === "hidden") this.hidden = true;
                    },
                    addEventListener() {},
                };
                nodes.set(`[data-match-${name}]`, node);
            }
            const gameId = "11111111-1111-4111-8111-111111111111";
            const payload = {
                gameId,
                outcome: "win",
                reason: "abandon",
                exit: { kind: "abandon", phase: "fight", scored: true, boardBp: 3100, enforced: true },
                players: [
                    {
                        playerId: "22222222-2222-4222-8222-222222222222",
                        username: "Alice",
                        side: "left",
                        result: "win",
                    },
                    {
                        playerId: "33333333-3333-4333-8333-333333333333",
                        username: "Bob",
                        side: "right",
                        result: "loss",
                    },
                ],
                stats: {
                    totalLaps: 1,
                    gridType: 1,
                    leftDamage: 12,
                    rightDamage: 4,
                    leftPerformers: [{ creatureId: 31, damageDealt: 12 }],
                    rightPerformers: [],
                },
            };
            let requested = "";
            const run = new Function("document", "window", "fetch", await bundle.outputs[0].text());
            run(
                {
                    querySelector: (selector: string) => nodes.get(selector),
                    documentElement: { lang: lang === "zh" ? "zh-CN" : lang },
                },
                { location: { href: `https://site.test/match/?gameId=${gameId}` } },
                async (url: string) => {
                    requested = url;
                    return Response.json(payload);
                },
            );
            for (let attempt = 0; attempt < 50 && nodes.get("[data-match-loading]")!.hidden === false; attempt++) {
                await new Promise((done) => setTimeout(done, 1));
            }
            expect(requested).toBe(`https://api.test/v1/ranked-match/${gameId}`);
            expect(nodes.get("[data-match-error]")!.hidden).toBe(true);
            const content = nodes.get("[data-match-content]")!;
            expect(content.hidden).toBe(false);
            expect(content.innerHTML).toContain("damage-row");
            expect(content.innerHTML).toContain("portrait__art");
            expect(content.innerHTML).toContain("Alice");
            expect(content.innerHTML).toContain(
                inLanguage(lang, {
                    en: "Abandoned at 31% casualties",
                    ru: "Выход при потерях 31%",
                    zh: "伤亡31%时弃赛",
                }),
            );
            expect(content.innerHTML).toContain(
                inLanguage(lang, { en: "How leaving works", ru: "Как работает выход", zh: "退出规则说明" }),
            );
            // Units are named as the game names them in the page language, and links stay in that language.
            expect(content.innerHTML).toContain(localizedGameName(lang, creatureById(31).name));
            expect(content.innerHTML).toContain(
                inLanguage(lang, { en: '"/profile/?', ru: '"/ru/profile/?', zh: '"/zh/profile/?' }),
            );
            expect(content.innerHTML).toContain(inLanguage(lang, { en: "Normal", ru: "Обычная", zh: "普通" }));
        } finally {
            rmSync(temporary, { recursive: true, force: true });
        }
    },
);

test.each(["en", "ru", "zh"] as const)(
    "match page explains every early result in its shipped language (%s)",
    (lang) => {
        const copy = matchPageCopy(lang);
        const labels = (key: string) => (typeof copy[key] === "string" ? copy[key] : "");
        for (const key of ["abandon", "unscored", "void", "exitRules"]) expect(labels(key).length).toBeGreaterThan(0);
        const cases = [
            [
                { kind: "concede", boardBp: 6500 },
                ["Conceded at 65% casualties", "Сдача при потерях 65%", "伤亡65%时认输"],
            ],
            [
                { kind: "abandon", phase: "placement" },
                ["Abandoned before the fight", "Выход до начала боя", "战斗开始前弃赛"],
            ],
            [{ kind: "void" }, ["Voided: server problem", "Аннулирован: проблема сервера", "已作废：服务器问题"]],
            [
                { kind: "abandon", cause: "double", scored: false },
                ["Unscored: both players left", "Без результата: оба игрока вышли", "不计结果：双方玩家均已退出"],
            ],
            [
                { kind: "abandon", scored: false, unscoredReason: "leaver_calibrating" },
                [
                    "Unscored: abandoned during calibration",
                    "Без результата: выход во время калибровки",
                    "不计结果：定级赛期间弃赛",
                ],
            ],
            [
                { kind: "abandon", cause: "absence" },
                [
                    "Abandoned at 31% casualties (away time ran out)",
                    "Выход при потерях 31% (закончилось время отсутствия)",
                    "伤亡31%时弃赛 (暂离时间耗尽)",
                ],
            ],
            [
                { kind: "abandon", cause: "afk" },
                [
                    "Abandoned at 31% casualties (missed turns)",
                    "Выход при потерях 31% (пропущенные ходы)",
                    "伤亡31%时弃赛 (错过回合)",
                ],
            ],
        ] as const;
        for (const [fields, expected] of cases) {
            const exit = normalizeRankedMatchExit({
                phase: "fight",
                scored: true,
                boardBp: 3100,
                enforced: true,
                ...fields,
            });
            // Chinese may set the cause in full-width brackets; either form reads the same.
            const brackets = (text: string): string => text.replace(/\s*（/g, " (").replace(/）/g, ")");
            expect(brackets(rankedExitLabel(exit, labels))).toBe(expected[{ en: 0, ru: 1, zh: 2 }[lang]]);
            const preview = rankedExitPreviewLabel({ ...exit!, enforced: false, kind: "abandon" }, labels);
            expect(preview).toContain(
                inLanguage(lang, {
                    en: "Under the new leaving rules:",
                    ru: "По новым правилам выхода:",
                    zh: "按新的退出规则：",
                }),
            );
        }
    },
);
