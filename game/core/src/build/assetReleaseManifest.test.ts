import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

test("every pinned runtime file names one exact file in the shared art folders", () => {
    const { files } = JSON.parse(readFileSync(new URL("../../animation-release.json", import.meta.url), "utf8")) as {
        files: Record<string, { bytes: number; sha256: string }>;
    };
    for (const [name, pin] of Object.entries(files)) {
        // The build reads images/ and animations/output/ only, each file under its own path.
        expect(name).toMatch(/^(images|animations\/output)\/[^/\\]/);
        expect(name.split(/[\\/]/), name).not.toContain("..");
        expect(pin.sha256, name).toMatch(/^[0-9a-f]{64}$/);
        expect(pin.bytes, name).toBeGreaterThan(0);
    }
    // INTENDED: retirement cleanup removed the old alias. The approved floor stays pinned under its surviving name.
    expect(files["images/background_stone_tiles_sinister_16x16_original_restored.webp"]).toBeDefined();
    expect(files["images/background_stone_tiles_sinister_16x16.webp"]).toBeUndefined();
});
