import { expect, test } from "bun:test";

import {
    compactAtlasViewport,
    halvedAtlasCandidateKeys,
    isHalfSizeAtlasKey,
    runtimeAtlasDivider,
} from "./runtimeAtlasScale";

test("large-frame creature body clips are halved; effect, portrait and fixed-pixel sheets are not", () => {
    // Halved by the release (halfBodyAtlases.json) or, below its quality floor, by the browser.
    const keys = [...halvedAtlasCandidateKeys()];
    expect(keys.length).toBeGreaterThan(100);
    expect(isHalfSizeAtlasKey("griffin_lab_idle_atlas")).toBe(true);
    expect(isHalfSizeAtlasKey("hydra_lab_melee_attack_up_atlas")).toBe(true);
    // Arbalester's 384 px idle frames already draw near 1:1.
    expect(isHalfSizeAtlasKey("arbalester_idle_atlas")).toBe(false);
    for (const key of keys) {
        expect(key).toMatch(/_(idle|walk|flight_walk|hit|death|cast|(melee_)?attack(_up|_down)?)_atlas$/);
        expect(key.startsWith("vfx_")).toBe(false);
        expect(key).not.toContain("left_screen");
        expect(/^(leprechaun_lab_|troll_|tsar_cannon)/.test(key)).toBe(false);
    }
});

test("the divider measures halved atlases and keeps suffix variants and fallbacks exact", () => {
    const meta = { atlasWidth: 6144 };
    expect(runtimeAtlasDivider("griffin_lab_idle_atlas", meta, 3072)).toBe(2);
    // A browser without createImageBitmap resizing keeps the full-size sheet.
    expect(runtimeAtlasDivider("griffin_lab_idle_atlas", meta, 6144)).toBe(1);
    expect(runtimeAtlasDivider("griffin_idle_atlas_half", meta, 3072)).toBe(2);
    expect(runtimeAtlasDivider("griffin_idle_atlas_quarter", meta, 1536)).toBe(4);
    // Unlisted sheets, such as single-frame static sprites, never derive a divider from their size.
    expect(runtimeAtlasDivider("static_battlefield_sprite", { atlasWidth: 768 }, 512)).toBe(1);
    // Only an exact half counts; a sheet of any other size keeps the authored frame rectangles.
    expect(runtimeAtlasDivider("griffin_lab_idle_atlas", meta, 4096)).toBe(1);
});

test("only a touch board that renders at most 1,000 px tall decodes motion atlases at a further half", () => {
    // iPhone 844x390 and 932x430, and an upright page turned to the same game size, at 3x (rendered at 2x).
    expect(compactAtlasViewport(true, 844, 390, 3)).toBe(true);
    expect(compactAtlasViewport(true, 932, 430, 3)).toBe(true);
    // A small Android phone at 2.6x.
    expect(compactAtlasViewport(true, 800, 360, 2.625)).toBe(true);
    // iPad landscape and desktop boards keep the shipped atlases.
    expect(compactAtlasViewport(true, 1024, 768, 2)).toBe(false);
    expect(compactAtlasViewport(true, 1366, 1024, 2)).toBe(false);
    expect(compactAtlasViewport(false, 844, 390, 3)).toBe(false);
});

test("an atlas the release ships at half size is sliced at half and never halved again", async () => {
    const scale = await import("./runtimeAtlasScale");
    const catalog = (await import("./halfBodyAtlases.json")).default as { atlases: Record<string, unknown> };
    const rules = scale.halvedAtlasCandidateKeys();
    const transport = scale.halfTransportCandidateKeys();
    for (const key of Object.keys(catalog.atlases)) {
        // Every catalogued file stands for a body atlas by rule, whatever this build's image map holds,
        // and the browser never halves it again.
        expect(rules.has(key) || transport.has(key), key).toBe(true);
        expect(rules.has(key) && transport.has(key), key).toBe(false);
        if (transport.has(key)) {
            // Fixed-pixel creatures: restored to their authored size, sliced as authored.
            expect(scale.isPrebuiltHalfAtlasKey(key), key).toBe(false);
            expect(scale.runtimeAtlasDivider(key, { atlasWidth: 4096 }, 4096), key).toBe(1);
            continue;
        }
        expect(scale.isRuntimeHalvedAtlasKey(key), key).toBe(false);
        // Loaded by this build: decoded off the main thread and sliced from the measured half.
        if (scale.isHalfSizeAtlasKey(key)) {
            expect(scale.isPrebuiltHalfAtlasKey(key), key).toBe(true);
            expect(scale.runtimeAtlasDivider(key, { atlasWidth: 4096 }, 2048), key).toBe(2);
        }
    }
    // The browser halves only body atlases the release does not already ship halved.
    for (const key of scale.runtimeHalvedAtlasKeys()) {
        expect(rules.has(key)).toBe(true);
        expect(key in catalog.atlases).toBe(false);
    }
});

test("fixed-pixel creatures are shipped halved for transport only", async () => {
    const scale = await import("./runtimeAtlasScale");
    const transport = [...scale.halfTransportCandidateKeys()];
    expect(transport.length).toBeGreaterThan(20);
    for (const key of transport) {
        expect(/^(leprechaun_lab_|troll_|tsar_cannon)/.test(key), key).toBe(true);
        expect(scale.halvedAtlasCandidateKeys().has(key), key).toBe(false);
        expect(scale.isRuntimeHalvedAtlasKey(key), key).toBe(false);
    }
});

test("only the release's halved file is restored; an authored master under the same URL is not doubled", async () => {
    const scale = await import("./runtimeAtlasScale");
    const { images } = await import("../imageAssets");
    const catalog = (await import("./halfBodyAtlases.json")).default as {
        atlases: Record<string, { width: number }>;
    };
    let checked = 0;
    for (const key of scale.halfTransportCandidateKeys()) {
        const url = (images as Record<string, unknown>)[key];
        if (typeof url !== "string" || !catalog.atlases[key]) continue;
        const half = catalog.atlases[key].width;
        expect(scale.isRestoredHalfAtlasUrl(url), key).toBe(true);
        expect(scale.isRestoredHalfAtlasUrl(url, half), key).toBe(true);
        // A development checkout serves the authored master here (Troll 3072 px wide, its half 1536).
        expect(scale.isRestoredHalfAtlasUrl(url, half * 2), key).toBe(false);
        checked++;
    }
    expect(checked).toBe([...scale.halfTransportCandidateKeys()].filter((key) => scale.isHalfSizeAtlasKey(key)).length);
});

test("a phone halves motion clips only: idle, quarter, effect and fixed-pixel sheets keep the shipped pixels", async () => {
    const { images } = await import("../imageAssets");
    const scale = await import("./runtimeAtlasScale");
    const url = (key: string) => (images as Record<string, string>)[key];
    const compact = (key: string) => scale.isCompactAtlasPath(url(key));
    expect(compact("angel_lab_walk_atlas")).toBe(true);
    expect(compact("wolf_attack_atlas_half")).toBe(true);
    expect(compact("griffin_lab_idle_atlas")).toBe(false);
    expect(compact("wolf_idle_atlas_half")).toBe(false);
    expect(compact("griffin_walk_atlas_quarter")).toBe(false);
    expect(compact("troll_attack_atlas")).toBe(false);
});
