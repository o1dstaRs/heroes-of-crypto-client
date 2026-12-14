import { Assets } from "pixi.js";

import { boardFirstTextureLoads } from "./boardFirstTextureLoads";

export interface ImageBytePrefetchDeps {
    afterBoardImages(): Promise<void>;
    fetchBytes(url: string): Promise<void>;
    isLoaded(url: string): boolean;
}

const browserDeps: ImageBytePrefetchDeps = {
    afterBoardImages: () => boardFirstTextureLoads.afterBoardImages(),
    fetchBytes: async (url) => {
        const response = await fetch(url, { cache: "force-cache" });
        if (response.ok) await response.blob();
    },
    isLoaded: (url) => Assets.cache.has(url),
};

const fetched = new Set<string>();

/**
 * Bring image files the player is likely to need next into the browser's HTTP cache, one at a time and only after
 * the board's own images, without decoding them. Wanting one later then costs a decode rather than a download, and
 * nothing is held in memory meanwhile. Stops as soon as `keepGoing` turns false.
 */
export async function prefetchImageBytes(
    urls: readonly string[],
    keepGoing: () => boolean,
    deps: ImageBytePrefetchDeps = browserDeps,
): Promise<void> {
    for (const url of urls) {
        if (fetched.has(url) || deps.isLoaded(url)) continue;
        await deps.afterBoardImages();
        if (!keepGoing()) return;
        fetched.add(url);
        try {
            await deps.fetchBytes(url);
        } catch {
            fetched.delete(url);
        }
    }
}

/** Tests only. */
export const resetImageBytePrefetch = (): void => fetched.clear();
