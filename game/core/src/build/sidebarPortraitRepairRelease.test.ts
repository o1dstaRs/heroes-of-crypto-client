import { expect, test } from "bun:test";
import release from "../../animation-release.json";
import catalog from "../ui/sidebarPortraitPages.json";
import type { SidebarPortraitRepair } from "./sidebarPortraitRepair";

test("every portrait master, optional repair and runtime page is pinned", () => {
    const files = release.files as Record<string, { bytes: number; sha256: string }>;
    for (const animation of Object.values(catalog.animations)) {
        const repair = (animation as typeof animation & { repair?: SidebarPortraitRepair }).repair;
        expect(files[animation.sourcePath]?.sha256).toBe(animation.sourceSha256);
        if (repair) {
            expect(repair.format).toBe("normalized-rgba-replace-v1");
            expect(repair.frameCount).toBeGreaterThanOrEqual(animation.frameCount);
            expect(repair.decodedBytes).toBeLessThanOrEqual(128 * 1024 * 1024);
            expect(files[repair.path]).toEqual({ bytes: repair.bytes, sha256: repair.sha256 });
        }
        for (const page of animation.pages) {
            expect(files[page.releasePath]).toEqual({ bytes: page.bytes, sha256: page.sha256 });
        }
    }
});
