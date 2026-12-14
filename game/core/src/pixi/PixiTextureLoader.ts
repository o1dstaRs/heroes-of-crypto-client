import { Assets, Texture, extensions, loadTextures } from "pixi.js";
import { createDecodedSceneTextureParser } from "./decodedSceneTextures";
import {
    isCompactAtlasUrl,
    isHalfSizeAtlasKey,
    isRestoredHalfAtlasUrl,
    isRuntimeHalvedAtlasUrl,
} from "./runtimeAtlasScale";
import { images as rawImages } from "../imageAssets";
import { CREATURE_SPRITE_ANIMATION_SETTINGS, shouldPreloadUnitAnimationAtlas } from "./creatureAnimationSettings";
import {
    NARROWING_BACKGROUND_KEYS,
    isDeferredEnvironmentAssetKey,
    isDeferredLegacyCreatureAssetKey,
    isDeferredPlacementAssetKey,
    isDeferredReactUiAssetKey,
    isDeferredUnitCardAssetKey,
    isIdleAtlasKey,
    isLazyAbilityAssetKey,
    isLazyBattlefieldCreatureAssetKey,
    isLazyCombatEffectAssetKey,
    isLazyProjectileAssetKey,
    isLazyRosterAssetKey,
    isLazySpellAssetKey,
    isLivePlacementAssetKey,
    isRedundantFullResolutionUnitAtlasKey,
    isTransientLoadingScreenAssetKey,
} from "./imageAssetTiers";
import { isUnitAnimationAtlasKey } from "./unitAtlasKeys";
import { isNamedUnitStateSheetKey } from "./unitStateSheetKeys";

export {
    isDeferredEnvironmentAssetKey,
    isDeferredLegacyCreatureAssetKey,
    isDeferredPlacementAssetKey,
    isDeferredReactUiAssetKey,
    isDeferredUnitCardAssetKey,
    isIdleAtlasKey,
    isLazyAbilityAssetKey,
    isLazyBattlefieldCreatureAssetKey,
    isLazyCombatEffectAssetKey,
    isLazyMapTextureAssetKey,
    isLazyProjectileAssetKey,
    isLazyRosterAssetKey,
    isLazySpellAssetKey,
    isLivePlacementAssetKey,
    isProductionOmittedAssetKey,
    isRedundantFullResolutionUnitAtlasKey,
    isTransientLoadingScreenAssetKey,
} from "./imageAssetTiers";

// Decode textures via <img> instead of createImageBitmap. Chrome intermittently throws
// "InvalidStateError: The source image could not be decoded" from createImageBitmap when many large
// WebP atlases decode concurrently — and our core bundle preloads every `_atlas_quarter` at once, so a
// single flaky decode aborts the whole bundle and blocks init. The <img> path (img.decode()) is a hair
// slower but reliable and still off the main thread, with no createImageBitmap/worker concurrency flake.
if (loadTextures.config) {
    loadTextures.config.preferWorkers = false;
    loadTextures.config.preferCreateImageBitmap = false;
}

extensions.add(
    createDecodedSceneTextureParser(
        Object.entries(rawImages)
            .filter(
                ([key]) =>
                    isUnitAnimationAtlasKey(key) ||
                    isNamedUnitStateSheetKey(key) ||
                    isLazyBattlefieldCreatureAssetKey(key) ||
                    isDeferredUnitCardAssetKey(key) ||
                    key.startsWith("portrait_aaa_front_") ||
                    isLazyRosterAssetKey(key) ||
                    isHalfSizeAtlasKey(key),
            )
            .map(([, url]) => url),
        undefined,
        // Large-frame creature atlases upload at half size: most ship halved, the rest are halved
        // here. See runtimeAtlasScale.ts.
        isRuntimeHalvedAtlasUrl,
        // Fixed-pixel creatures ship halved for transport and are restored to their authored size here.
        isRestoredHalfAtlasUrl,
        // A phone's board decodes creature motion atlases at a further half.
        isCompactAtlasUrl,
    ),
);

// Pixi's default load strategy is "throw", under which the retry loop never retries: one
// transient network error across the 1000+ parallel core-bundle requests aborts the whole
// init ("Initialization failed"). Assets.loadBundle() takes no per-call load options, so
// configure the shared loader here; the implicit Assets.init() run on first load merges
// nothing over these (it only assigns loadOptions when explicitly given).
Assets.loader.loadOptions = {
    ...Assets.loader.loadOptions,
    strategy: "retry",
    retryCount: 4,
    retryDelay: 500,
};

type ImagesMap = typeof rawImages;

function hasStringProp<T extends string>(obj: Record<string, unknown>, prop: T): obj is Record<T, string> {
    return typeof obj[prop] === "string";
}

// Strong runtime guard: make *anything* stringy or throw with context.
function normalizeUrl(v: unknown, key: string): string {
    if (typeof v === "string") return v;

    if (v && typeof v === "object") {
        const obj = v as Record<string, unknown>;

        // Parcel/Bundlers sometimes return a URL-like with href
        if (hasStringProp(obj, "href")) return obj.href;

        // Some loaders shape as { src }, some as { default }
        if (hasStringProp(obj, "src")) return obj.src;
        if (hasStringProp(obj, "default")) return obj.default;

        // Last resort: objects that stringify to a URL
        const toStr = obj.toString;
        if (typeof toStr === "function") {
            const s = toStr.call(obj);
            if (typeof s === "string" && /^(?:\/|https?:|blob:|data:)/.test(s)) return s;
        }
    }
    throw new TypeError(`Image "${key}" is not a URL-like string (got ${typeof v}).`);
}

/** Exact texture map keyed by your generated `images` object */
export type PreloadedPixiTextures = { [K in keyof ImagesMap]: Texture };

let loadedTextures: Partial<PreloadedPixiTextures> = {};
const pendingTextureUnloads = new Map<string, Promise<void>>();
const registeredBundlesKey = "__hocPixiTextureLoaderRegisteredBundles";
const coreBundleName = "hoc_core";
const idleAtlasesBundleName = "hoc_idle_atlases";
const animationsBundleName = "hoc_animations";

interface SplitBundleOptions {
    animationsEnabled?: boolean;
}

function getRegisteredBundles(): Set<string> {
    const globalState = globalThis as Record<string, unknown>;
    const registeredBundles = globalState[registeredBundlesKey];
    if (registeredBundles instanceof Set) {
        return registeredBundles as Set<string>;
    }

    const nextRegisteredBundles = new Set<string>();
    globalState[registeredBundlesKey] = nextRegisteredBundles;
    return nextRegisteredBundles;
}

function addBundleOnce(bundleName: string, bundle: Record<string, { src: string }>): void {
    const registeredBundles = getRegisteredBundles();
    if (registeredBundles.has(bundleName)) {
        return;
    }

    Assets.addBundle(bundleName, bundle);
    registeredBundles.add(bundleName);
}

export function getSplitBundles(options: SplitBundleOptions = {}) {
    const animationsEnabled = options.animationsEnabled ?? CREATURE_SPRITE_ANIMATION_SETTINGS.enabled;
    const core: Record<string, { src: string }> = {};
    const idleAtlases: Record<string, { src: string }> = {};
    const animations: Record<string, { src: string }> = {};
    const deferredUnitAtlases: Record<string, { src: string }> = {};
    const deferredReactUiAssets: Record<string, { src: string }> = {};
    const deferredEnvironmentAssets: Record<string, { src: string }> = {};
    const deferredPlacementAssets: Record<string, { src: string }> = {};
    const deferredLegacyCreatureAssets: Record<string, { src: string }> = {};
    const deferredUnitCardAssets: Record<string, { src: string }> = {};
    const transientLoadingScreenAssets: Record<string, { src: string }> = {};
    const lazyBattlefieldCreatureAssets: Record<string, { src: string }> = {};
    const lazyCombatEffectAssets: Record<string, { src: string }> = {};
    const lazyProjectileAssets: Record<string, { src: string }> = {};
    const lazyRosterAssets: Record<string, { src: string }> = {};
    const lazyAbilityAssets: Record<string, { src: string }> = {};
    const lazySpellAssets: Record<string, { src: string }> = {};
    const excludedFullResolutionUnitAtlases: Record<string, { src: string }> = {};

    for (const [k, v] of Object.entries(rawImages)) {
        const src = normalizeUrl(v, k);
        // Sidebar sheets also appear in the generated unit metadata. React owns their loading,
        // including authoring variants, so route them before the battlefield animation tiers.
        if (isDeferredReactUiAssetKey(k)) {
            deferredReactUiAssets[k] = { src };
        } else if (isRedundantFullResolutionUnitAtlasKey(k)) {
            // Only per-unit atlases are supplementary. Terrain and VFX atlases belong to core because the
            // board uses them at first paint. Unit source-resolution sheets are authoring duplicates: the
            // renderer exclusively asks for their quarter/half variants, so never decode those originals.
            excludedFullResolutionUnitAtlases[k] = { src };
        } else if (isUnitAnimationAtlasKey(k) || isNamedUnitStateSheetKey(k)) {
            if (!shouldPreloadUnitAnimationAtlas(k, animationsEnabled)) {
                deferredUnitAtlases[k] = { src };
            } else if (isIdleAtlasKey(k)) {
                idleAtlases[k] = { src };
            } else {
                animations[k] = { src };
            }
        } else if (isDeferredEnvironmentAssetKey(k)) {
            deferredEnvironmentAssets[k] = { src };
        } else if (isDeferredPlacementAssetKey(k)) {
            deferredPlacementAssets[k] = { src };
        } else if (isDeferredLegacyCreatureAssetKey(k)) {
            deferredLegacyCreatureAssets[k] = { src };
        } else if (isDeferredUnitCardAssetKey(k)) {
            deferredUnitCardAssets[k] = { src };
        } else if (isTransientLoadingScreenAssetKey(k)) {
            transientLoadingScreenAssets[k] = { src };
        } else if (isLazyBattlefieldCreatureAssetKey(k)) {
            lazyBattlefieldCreatureAssets[k] = { src };
        } else if (isLazyCombatEffectAssetKey(k)) {
            lazyCombatEffectAssets[k] = { src };
        } else if (isLazyProjectileAssetKey(k)) {
            lazyProjectileAssets[k] = { src };
        } else if (isLazyRosterAssetKey(k)) {
            lazyRosterAssets[k] = { src };
        } else if (isLazyAbilityAssetKey(k)) {
            lazyAbilityAssets[k] = { src };
        } else if (isLazySpellAssetKey(k)) {
            lazySpellAssets[k] = { src };
        } else {
            // Tier 1: Core
            core[k] = { src };
        }
    }
    return {
        core,
        idleAtlases,
        animations,
        deferredUnitAtlases,
        deferredReactUiAssets,
        deferredEnvironmentAssets,
        deferredPlacementAssets,
        deferredLegacyCreatureAssets,
        deferredUnitCardAssets,
        transientLoadingScreenAssets,
        lazyBattlefieldCreatureAssets,
        lazyCombatEffectAssets,
        lazyProjectileAssets,
        lazyRosterAssets,
        lazyAbilityAssets,
        lazySpellAssets,
        excludedFullResolutionUnitAtlases,
    };
}

async function unloadCachedTexture(url: string): Promise<void> {
    const pending = pendingTextureUnloads.get(url);
    if (pending) return pending;
    if (!Assets.cache.has(url)) return;

    let unload: Promise<void>;
    unload = Promise.resolve()
        .then(async () => {
            // Another owner may have released the same URL before this microtask ran.
            if (Assets.cache.has(url)) await Assets.unload(url);
        })
        .catch(() => undefined)
        .finally(() => {
            if (pendingTextureUnloads.get(url) === unload) pendingTextureUnloads.delete(url);
        });
    pendingTextureUnloads.set(url, unload);
    return unload;
}

async function unloadLoadedBundle(bundle: Record<string, { src: string }>): Promise<void> {
    const loadedEntries = Object.entries(bundle).filter(([, asset]) => Assets.cache.has(asset.src));
    await Promise.all(loadedEntries.map(([, asset]) => unloadCachedTexture(asset.src)));
    for (const [key] of loadedEntries) {
        delete (loadedTextures as Record<string, Texture | undefined>)[key];
    }
}

/** Drop pre-fight roster textures after their overlay is destroyed; a rematch loads them again on demand. */
export async function unloadRosterAssets(): Promise<void> {
    const { lazyRosterAssets } = getSplitBundles();
    await unloadLoadedBundle(lazyRosterAssets);
}

/** Drop the placement carpet/border that this fight actually decoded; the next match loads its size again. */
export async function unloadPlacementAssets(): Promise<void> {
    const { deferredPlacementAssets } = getSplitBundles();
    const livePlacementAssets = Object.fromEntries(
        Object.entries(deferredPlacementAssets).filter(([key]) => isLivePlacementAssetKey(key)),
    );
    await unloadLoadedBundle(livePlacementAssets);
}

export async function preloadCoreAssets(onProgress?: (p: number) => void): Promise<Partial<PreloadedPixiTextures>> {
    const { core } = getSplitBundles();
    if (Object.keys(core).length === 0) return loadedTextures;

    addBundleOnce(coreBundleName, core);
    const loaded = await Assets.loadBundle(coreBundleName, onProgress);
    loadedTextures = { ...loadedTextures, ...loaded };
    return loadedTextures;
}

let narrowingBackgroundLoad: Promise<void> | undefined;

/** Warm later floors one at a time after scene creation. texAny also resolves this shared URL cache. */
export function preloadNarrowingBackgroundAssets(): Promise<void> {
    if (narrowingBackgroundLoad) return narrowingBackgroundLoad;
    narrowingBackgroundLoad = (async () => {
        for (const key of NARROWING_BACKGROUND_KEYS) {
            const src = rawImages[key];
            if (!src) continue;
            try {
                await Assets.load<Texture>(normalizeUrl(src, key));
            } catch (error) {
                // Optional warmup must not block the scene or the remaining stages. texAny retries on use.
                console.warn(`Could not preload narrowing background ${key}`, error);
            }
        }
    })().finally(() => {
        narrowingBackgroundLoad = undefined;
    });
    return narrowingBackgroundLoad;
}

/** Tier 2a: the idle/default board atlases only — small, and every visible creature needs one. */
export async function preloadIdleAtlasAssets(
    onProgress?: (p: number) => void,
): Promise<Partial<PreloadedPixiTextures>> {
    // PixiGameManager calls this only after LoadGame; never wait for future floors here.
    void preloadNarrowingBackgroundAssets();
    if (!CREATURE_SPRITE_ANIMATION_SETTINGS.enabled && CREATURE_SPRITE_ANIMATION_SETTINGS.approvedBaseEnabled) {
        return loadedTextures;
    }
    const { idleAtlases } = getSplitBundles();
    if (Object.keys(idleAtlases).length === 0) return loadedTextures;

    const bundleName = `${idleAtlasesBundleName}_${CREATURE_SPRITE_ANIMATION_SETTINGS.enabled ? "full" : "static"}`;
    addBundleOnce(bundleName, idleAtlases);
    const loaded = await Assets.loadBundle(bundleName, onProgress);
    loadedTextures = { ...loadedTextures, ...loaded };
    return loadedTextures;
}

/** Tier 2b: the remaining walk/attack/VFX atlases. */
export async function preloadAnimationAssets(
    onProgress?: (p: number) => void,
): Promise<Partial<PreloadedPixiTextures>> {
    // Approved creatures request their own sheets after their base portrait is available.
    // Loading the whole roster here starves placement textures on slower connections.
    if (!CREATURE_SPRITE_ANIMATION_SETTINGS.enabled && CREATURE_SPRITE_ANIMATION_SETTINGS.approvedBaseEnabled) {
        return loadedTextures;
    }
    const { animations } = getSplitBundles();
    if (Object.keys(animations).length === 0) return loadedTextures;

    const bundleName = `${animationsBundleName}_${CREATURE_SPRITE_ANIMATION_SETTINGS.enabled ? "full" : "static"}`;
    addBundleOnce(bundleName, animations);
    const loaded = await Assets.loadBundle(bundleName, onProgress);
    loadedTextures = { ...loadedTextures, ...loaded };
    return loadedTextures;
}
