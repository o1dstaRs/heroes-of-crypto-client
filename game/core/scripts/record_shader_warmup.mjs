#!/usr/bin/env node
/**
 * Records the WebGL programs the game compiles and writes src/pixi/shaderWarmupManifest.json, the list
 * ShaderWarmer compiles in the background before a fight (see src/pixi/shaderWarmup.ts).
 *
 * The animation lab places every creature, plays each animation and effect it has, walks it, and casts each lab
 * spell; every program linked along the way is recorded with the exact text Pixi sends to the driver. Re-run it
 * after adding or editing a shader: a program missing from the manifest still works, it just compiles on the frame
 * that first draws it, as it would without the warm-up.
 *
 *   bun --cwd game/core start                          # the dev server, in another terminal
 *   node game/core/scripts/record_shader_warmup.mjs    # [--url http://localhost:5173] [--pages 2]
 *   bun fmt --no-script game/core/src/pixi/shaderWarmupManifest.json
 *
 * PLAYWRIGHT_LOC can point at a playwright package if it is not installed here; CHROME_PATH at a browser.
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const COMMON_SRC = fileURLToPath(new URL("../../heroes-of-crypto-common/src", import.meta.url));
const OUT = `${SRC}/pixi/shaderWarmupManifest.json`;
const LAB_SPELLS = ["Lightning Strike", "Whirlpool", "Fireball", "Smoke", "Ring of Fire", "Meteor Shower", "Fire Wall"];
// Every creature can show these; the rest are offered only to creatures with the ability (lab capabilities).
const BASIC_STATES = new Set(["idle", "attack", "attack_up", "attack_down", "melee_attack", "melee_attack_up"]);
for (const state of ["melee_attack_down", "multi_attack", "hit", "death"]) BASIC_STATES.add(state);

const option = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > 0 ? process.argv[at + 1] : fallback;
};
const url = `${option("url", "http://localhost:5173").replace(/\/$/, "")}/dev/creature-animation-lab`;
const pages = Math.max(1, Number(option("pages", "2")));

/** The lab's states, read from the CreatureAnimationLabState union so this list cannot fall behind it. */
function labStates() {
    const source = readFileSync(`${SRC}/pixi/PixiScene.ts`, "utf8");
    const union = source.slice(source.indexOf("export type CreatureAnimationLabState ="));
    const body = union.slice(0, union.indexOf(";"));
    const template = /`beholder_debuff_\$\{([^}]*)\}\$\{([^}]*)\}`/.exec(body);
    const plain = template ? body.replace(template[0], "") : body;
    const states = [...plain.matchAll(/"([a-z0-9_]+)"/g)].map((match) => match[1]);
    if (template) {
        const options = (text) => [...text.matchAll(/"([a-z0-9_]*)"/g)].map((match) => match[1]);
        for (const debuff of options(template[1])) {
            for (const suffix of options(template[2])) states.push(`beholder_debuff_${debuff}${suffix}`);
        }
    }
    return states;
}

function loadPlaywright() {
    const require = createRequire(import.meta.url);
    for (const candidate of [process.env.PLAYWRIGHT_LOC, "playwright"].filter(Boolean)) {
        try {
            return require(candidate);
        } catch {
            // try the next location
        }
    }
    console.error("Playwright is not installed. Set PLAYWRIGHT_LOC to a playwright package.");
    process.exit(1);
}

/** Runs in the page before the game: notes every program linked, with the label of what the lab was doing. */
const RECORDER = () => {
    const record = (window.__shaderRecord = { programs: new Map(), label: "boot" });
    for (const Context of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        if (!Context) continue;
        const proto = Context.prototype;
        const { shaderSource, attachShader, linkProgram, useProgram } = proto;
        const sources = new WeakMap();
        const attached = new WeakMap();
        const keys = new WeakMap();
        proto.shaderSource = function (shader, source) {
            sources.set(shader, source);
            return shaderSource.call(this, shader, source);
        };
        proto.attachShader = function (program, shader) {
            if (!attached.has(program)) attached.set(program, []);
            attached.get(program).push(shader);
            return attachShader.call(this, program, shader);
        };
        proto.linkProgram = function (program) {
            const texts = (attached.get(program) ?? []).map((shader) => sources.get(shader) ?? "");
            const vertex = texts.find((text) => text.includes("gl_Position")) ?? "";
            const fragment = texts.find((text) => text !== vertex) ?? "";
            const key = `${vertex}\u0000${fragment}`;
            if (!record.programs.has(key)) record.programs.set(key, { vertex, fragment, uses: new Set() });
            record.programs.get(key).uses.add(record.label);
            keys.set(program, key);
            return linkProgram.call(this, program);
        };
        // A program is compiled once per page but drawn for every creature that shows it.
        proto.useProgram = function (program) {
            const key = program && keys.get(program);
            if (key) record.programs.get(key).uses.add(record.label);
            return useProgram.call(this, program);
        };
    }
};

async function recordPage(browser, creatures, states, { castSpells }) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.addInitScript(RECORDER);
    await page.goto(url, { waitUntil: "load" });
    await page.waitForFunction(() => !!window.__hocPixiApp, null, { timeout: 120000 });
    await page.waitForTimeout(5000);
    // The lab's scene and manager are reached by wrapping their per-frame methods.
    await page.evaluate(async (SRC) => {
        const { Sandbox } = await import(`/@fs${SRC}/scenes/Sandbox.ts`);
        const { PixiGameManager } = await import(`/@fs${SRC}/pixi/PixiGameManager.ts`);
        const step = Sandbox.prototype.Step;
        Sandbox.prototype.Step = function (...args) {
            window.__labScene = this;
            return step.apply(this, args);
        };
        const loop = PixiGameManager.prototype.SimulationLoop;
        PixiGameManager.prototype.SimulationLoop = function (...args) {
            window.__labManager = this;
            return loop.apply(this, args);
        };
    }, SRC);
    await page.waitForFunction(() => !!window.__labScene && !!window.__labManager, null, { timeout: 30000 });
    for (const [faction, name] of creatures) {
        const placed = await page.evaluate(
            async ({ SRC, COMMON_SRC, faction, name }) => {
                const { HoCConfig, TeamVals } = await import(`/@fs${COMMON_SRC}/index.ts`);
                const { unitToTextureName, TextureType } = await import(`/@fs${SRC}/pixi/PixiUnitsFactory.ts`);
                const { canPreviewCreatureLabState } = await import(
                    `/@fs${SRC}/ui/creatureAnimationLabCapabilities.ts`
                );
                const scene = window.__labScene;
                const config = (team, f, n) =>
                    HoCConfig.getCreatureConfig(team, f, n, unitToTextureName(n, TextureType.LARGE), 10);
                const properties = config(TeamVals.LEFT, faction, name);
                window.__shaderRecord.label = name;
                const at = (x, y) => ({ cells: [{ x, y }], baseCell: { x, y }, placed: true, dead: false });
                scene.hydrateSceneState({
                    units: [
                        { properties, team: TeamVals.LEFT, ...at(6, 7) },
                        { properties: config(TeamVals.RIGHT, "Life", "Peasant"), team: TeamVals.RIGHT, ...at(9, 7) },
                    ],
                    fightStarted: false,
                });
                window.__labManager.SetCreatureAnimationLabEnabled(true);
                const unit = [...scene.unitsHolder.getAllUnits().values()].find((u) => u.getName() === name);
                if (!unit) return false;
                scene.selectCreatureAnimationLabUnit(unit);
                window.__labCanPreview = (state) => canPreviewCreatureLabState(properties, state);
                return true;
            },
            { SRC, COMMON_SRC, faction, name },
        );
        if (!placed) {
            errors.push(`${name}: could not be placed`);
            continue;
        }
        await page.waitForTimeout(2500);
        for (const state of states) {
            const result = await page.evaluate(
                ({ state, basic }) => {
                    if (!basic && !window.__labCanPreview(state)) return undefined;
                    try {
                        return window.__labManager.PlayCreatureAnimationLabState(state);
                    } catch (error) {
                        return { ok: false, message: String(error) };
                    }
                },
                { state, basic: BASIC_STATES.has(state) },
            );
            if (result) await page.waitForTimeout(result.ok ? 1800 : 100);
        }
        await page.evaluate(() => {
            try {
                window.__labManager.MoveCreatureAnimationLabSelection(0, 2);
            } catch {
                // a creature that cannot walk there still showed everything else
            }
        });
        await page.waitForTimeout(2500);
        console.log(`  ${name}`);
    }
    if (castSpells) {
        for (const spell of LAB_SPELLS) {
            await page.evaluate((spell) => {
                window.__shaderRecord.label = spell;
                window.__labScene.creatureAnimationLabSpellCell = { x: 9, y: 7 };
                window.__labManager.SetCreatureAnimationLabSpell(spell);
                window.__labManager.CastCreatureAnimationLabSpell();
            }, spell);
            await page.waitForTimeout(3000);
        }
    }
    const programs = await page.evaluate(() =>
        [...window.__shaderRecord.programs.values()].map((p) => ({ ...p, uses: [...p.uses] })),
    );
    await page.close();
    return { programs, errors };
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--disable-background-timer-throttling"],
});
const creaturesJson = JSON.parse(readFileSync(`${COMMON_SRC}/configuration/creatures.json`, "utf8"));
const creatures = Object.entries(creaturesJson)
    .filter(([, units]) => units && typeof units === "object")
    .flatMap(([faction, units]) => Object.keys(units).map((name) => [faction, name]));
const states = labStates();
console.log(`${creatures.length} creatures, ${states.length} lab states, ${pages} pages`);
const results = await Promise.all(
    Array.from({ length: pages }, (_, page) =>
        recordPage(
            browser,
            creatures.filter((_, i) => i % pages === page),
            states,
            { castSpells: page === 0 },
        ),
    ),
);
await browser.close();

const merged = new Map();
for (const { programs } of results) {
    for (const { vertex, fragment, uses } of programs) {
        const key = `${vertex}\u0000${fragment}`;
        if (!merged.has(key)) merged.set(key, { vertex, fragment, uses: new Set() });
        for (const use of uses) merged.get(key).uses.add(use);
    }
}
// Programs compiled while the page started are compiled at every start anyway, before a warm-up could run.
const programs = [...merged.values()]
    .filter((program) => !program.uses.has("boot"))
    .map(({ vertex, fragment, uses }) => ({
        name: /#define SHADER_NAME (\S+)-fragment/.exec(fragment)?.[1] ?? "unnamed",
        uses: [...uses].sort(),
        vertex,
        fragment,
    }))
    // Spells and effects many creatures share first, so a short session still warms what it is likeliest to need.
    .sort((a, b) => b.uses.length - a.uses.length || a.name.localeCompare(b.name));
const errors = results.flatMap((result) => result.errors);
writeFileSync(OUT, `${JSON.stringify({ programs }, null, 4)}\n`);
console.log(`${programs.length} programs -> ${OUT}`);
if (errors.length) {
    console.error(`${errors.length} page errors:\n${errors.slice(0, 10).join("\n")}`);
    process.exitCode = 1;
}
