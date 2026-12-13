import { expect, test } from "bun:test";
import { BufferImageSource, Container, Texture } from "pixi.js";
import { GridSettings } from "@heroesofcrypto/common";

import { DungeonVisuals } from "./DungeonVisuals";

const backgrounds = [
    "background_stone_tiles_sinister_16x16_first_ring_destroyed_aaa_v3",
    "background_stone_tiles_sinister_16x16_two_rings_destroyed_aaa_v7",
    "background_stone_tiles_sinister_16x16_three_rings_destroyed_aaa_v3",
    "background_stone_tiles_sinister_16x16_four_rings_destroyed_aaa_v7",
    "background_stone_tiles_sinister_16x16_five_rings_destroyed_aaa_v4",
];

test("each lap offers the next ring's painting and glow, drawn the way the collapse will draw them", () => {
    const stage = new Container();
    const worldRoot = new Container();
    const loaded = new Map<string, Texture>();
    const requested: string[] = [];
    const visuals = new DungeonVisuals({
        getStage: () => stage,
        getWorldRoot: () => worldRoot,
        getViewportSize: () => ({ width: 1280, height: 720 }),
        getGridSettings: () => new GridSettings(16, 2048, 0, 1024, -1024, 128, 64),
        texAny: (key) => {
            requested.push(key);
            return loaded.get(key);
        },
        attachToWorldRoot: (object) => {
            worldRoot.addChild(object);
        },
    });

    // Not downloaded yet: nothing to upload, but asking starts both downloads.
    expect(visuals.upcomingNarrowingTextures()).toEqual([]);
    expect(requested).toEqual([backgrounds[0], "lava_chasm_glow_narrowing_level_1_atlas"]);

    for (let layer = 0; layer < 5; layer++) {
        const painting = new Texture({ source: Texture.WHITE.source });
        const glow = new Texture({
            source: new BufferImageSource({ resource: new Uint8Array(4), width: 1, height: 1 }),
        });
        glow.source.autoGenerateMipmaps = false;
        glow.source.scaleMode = "nearest";
        loaded.set(backgrounds[layer], painting);
        loaded.set(`lava_chasm_glow_narrowing_level_${layer + 1}_atlas`, glow);
        visuals.setNarrowingLayers(layer);
        expect(visuals.upcomingNarrowingTextures()).toEqual([painting, glow]);
        expect(glow.source.autoGenerateMipmaps).toBe(true);
        expect(String(glow.source.scaleMode)).toBe("linear");
        glow.destroy(true);
    }
    visuals.setNarrowingLayers(5);
    expect(visuals.upcomingNarrowingTextures()).toEqual([]);
    visuals.destroy();
});
