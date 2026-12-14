import type { PlayAim, OpponentAim } from "../api/play_protocol";
import type { SandboxSetupPick } from "./PixiScene";
import type { CyclopsImpactMode } from "../scenes/sandbox/CyclopsFracturePhysics";
import type { FireSpellRenderMode } from "../settings/fireSpellTiming";
// game/core/src/pixi/PixiGameManager.ts
import type { Application, Container } from "pixi.js";
import {
    UnitProperties,
    GridSettings,
    HoCConstants,
    Augment,
    IDamageStatistic,
    SynergyWithLevel,
    FactionVals,
    TeamType,
    TeamVals,
    FactionType,
    GridType,
    GridVals,
    FightStateManager,
    HoCMath,
    type GameAction,
    type GameEvent,
} from "@heroesofcrypto/common";
import { createContext, useContext } from "react";
import { Signal } from "typed-signals";

import {
    IHoverInfo,
    type BattlefieldCursor,
    IUnitInspection,
    IVisibleButton,
    IVisibleOverallImpact,
    IVisibleState,
    VisibleButtonState,
} from "../scenes/VisibleState";
import { MAX_FPS } from "../statics";
import { boardBottomInset, boardFitHeight, boardFitPadding } from "./boardFit";
import { resizeBoard } from "./boardResize";
import { GAME_VIEWPORT_CHANGED, pointInGameElement, readGameViewport } from "../viewport/gameViewport";
import { TouchBoardInput } from "./TouchBoardInput";
import { observeElementBox } from "./observeElementBox";
import { FpsCalculator } from "./FpsCalculator";
import { HotKey, hotKeyPress } from "../utils/hotkeys";
import { shortcutLetter } from "../utils/shortcutLetter";
import type { UnitsOverlay } from "../scenes/UnitsOverlay";
import type { PixiApp } from "./PixiApp";
import type { PreloadedPixiTextures } from "./PixiTextureLoader";
import { LOADING_STARTUP_PROGRESS, minimumLoadingScreenDurationMs } from "./loadingProgress";
import { collectStageTextureSources, prewarmTextureSources } from "./prewarmStageTextures";

import type {
    CreatureAnimationLabResult,
    CreatureAnimationLabSpell,
    CreatureAnimationLabState,
    PixiScene,
    PixiSceneContext,
    SceneConstructor,
    SceneEntry,
} from "./PixiScene";
import type { AuthoritativeSnapshotOptions } from "./PixiScene";
import type { LoadingScreen } from "../scenes/LoadingScreen";
import { getScenesGrouped } from "./sceneRegistry";
import type { AuthoritativeGameSnapshot, SceneGameActionTransport } from "../game_action_transport";
import type { PremiumTurnPreview } from "../api/premium_client";
import type { SandboxReplay, SandboxReplayPlaybackOptions } from "../replay/sandbox_replay";

// Every fight this client hosts — sandbox, vs-AI, previews, ranked hydration — plays the
// SIDE-oriented board (owner call 2026-08-25: everything fights left-to-right now). Set as the
// process default so it survives every FightStateManager.reset() a scene performs; the ranked
// server enforces the same geometry on its side.
FightStateManager.setDefaultSideOrientedPlacement(true);

// A scene that (optionally) exposes the overlay
type SceneWithUnitsOverlay = PixiScene & {
    getUnitsOverlay?: () => UnitsOverlay | undefined;
};

// Safe accessor
function getUnitsOverlayFromScene(scene: PixiScene | null): UnitsOverlay | undefined {
    const s = scene as SceneWithUnitsOverlay | null;
    return s?.getUnitsOverlay?.();
}

export interface TouchActionPreview {
    label: string;
    anchor?: HoCMath.XY;
}

export class PixiGameManager {
    public m_fpsCalculator = new FpsCalculator(200, 1000, MAX_FPS);
    public m_scene: PixiScene | null = null;
    public m_lMouseDown = false;
    public m_rMouseDown = false;
    private m_mouse = { x: 0, y: 0 };
    private sceneBaseHotKeys: HotKey[] = [];
    private sceneHotKeys: HotKey[] = [];
    private allHotKeys: HotKey[] = [];
    private stepHotKeys: HotKey[] = [];
    public get groupedScenes(): { name: string; scenes: SceneEntry[] }[] {
        return getScenesGrouped();
    }
    public get flatScenes(): SceneEntry[] {
        return this.groupedScenes.flatMap(({ scenes }) => scenes);
    }
    private sceneConstructor: SceneConstructor | null = null;
    private sceneTitle = "Heroes";
    private testBoardBackground = false;
    private testBoardNarrowingLevel = 1;
    private creatureAnimationLabEnabled = false;
    public readonly onHasStarted = new Signal<(started: boolean) => void>();
    private readonly onSceneHasStarted = new Signal<(started: boolean) => void>();
    public readonly onHasButtonsGroupUpdate = new Signal<(buttons: IVisibleButton[]) => void>();
    public readonly onPlacementChanged = new Signal<(changed: boolean) => void>();
    public readonly onAugmentChanged = new Signal<(changed: boolean) => void>();
    public readonly onArtifactChanged = new Signal<(changed: boolean) => void>();
    public readonly onGridTypeChanged = new Signal<(gridType: GridType) => void>();
    public readonly onTestBoardBackgroundChanged = new Signal<(enabled: boolean) => void>();
    public readonly onTestBoardNarrowingLevelChanged = new Signal<(level: number) => void>();
    public readonly onAttackLanded = new Signal<(attackMessage: string) => void>();
    public readonly onDamageReceived = new Signal<(attackDamage: number) => void>();
    public readonly onScreenBlood = new Signal<(impacts: number) => void>();
    // public readonly onUnitSelected = new Signal<(unitProperties: UnitProperties) => void>();
    public readonly onDamageStatisticsUpdated = new Signal<(damageStats: IDamageStatistic[]) => void>();
    public readonly onPossibleSynergiesUpdated = new Signal<(possible: Map<TeamType, SynergyWithLevel[]>) => void>();
    public readonly onVisibleStateUpdated = new Signal<(visibleState: IVisibleState) => void>();
    public readonly onHoverInfoUpdated = new Signal<(hover: IHoverInfo) => void>();
    public readonly onBattlefieldPointerChanged = new Signal<(point: HoCMath.XY | undefined) => void>();
    private battlefieldPointer?: HoCMath.XY;
    public readonly onUnitInspectionUpdated = new Signal<(inspection: IUnitInspection | null) => void>();
    private lastInspectedUnit: UnitProperties | undefined;
    public readonly onSelectionCombined = new Signal<
        (payload: { unit: UnitProperties | null; impact: IVisibleOverallImpact | null; faction: FactionType }) => void
    >();
    public readonly onLoadingChanged = new Signal<(loading: boolean) => void>();
    private m_hoveringCanvas = false;
    private m_keyMap: Record<string, boolean> = {};
    private isInitialized = false;
    private _isLoading = true;
    public get isLoading(): boolean {
        return this._isLoading;
    }
    private activateScene: (entry: SceneEntry) => void = () => {};
    private started = false;
    public get hasStarted(): boolean {
        return this.started;
    }
    private lastSentEmptyHoverInfo = false;
    private lastSentBattlefieldCursor: BattlefieldCursor = "default";
    private amountOfSelectedObjects = 1;
    private pixiApp: PixiApp | null = null;
    private textures: PreloadedPixiTextures | null = null;
    private forwardOverlayInteraction?: (e: PointerEvent) => void;
    private overlayDebugCanvas?: HTMLCanvasElement;
    private gameActionTransport?: SceneGameActionTransport;
    private aimIntentSink?: (aim: PlayAim | undefined) => void;
    private moveIntentSink?: (unitId: string | undefined, cell: HoCMath.XY | undefined) => void;
    private spellIntentSink?: (unitId: string | undefined, spellName: string | undefined) => void;
    private lastAuthoritativeViewportKey = "";
    private overlayMouseSuppression?: {
        clientX: number;
        clientY: number;
        expiresAt: number;
        down: boolean;
        up: boolean;
    };
    private lifecycleId = 0;
    private initEventCleanups: Array<() => void> = [];
    private touchBoardInput?: TouchBoardInput;
    private touchAction?: TouchActionPreview & { scene: PixiScene; key: string; run: () => void };
    private confirmingTouchAction = false;
    private touchSnapshotKey = "";
    public readonly onTouchActionChanged = new Signal<(label: string | null) => void>();
    public readonly onTouchInspection = new Signal<() => void>();
    private static readonly OVERLAY_MOUSE_SUPPRESSION_MS = 350;
    private static readonly OVERLAY_MOUSE_SUPPRESSION_DISTANCE_PX = 8;
    public constructor() {
        this.onSceneHasStarted.connect((started) => this.onHasStarted.emit(started), { isPublic: false });
    }
    private emitHasStarted(started: boolean): void {
        this.onSceneHasStarted.emit(started);
    }
    private disconnectSceneStartListeners(): void {
        // disconnectAll removes public scene subscriptions while preserving the manager's private bridge.
        this.onSceneHasStarted.disconnectAll();
    }
    private get _pixiApp(): PixiApp {
        if (!this.pixiApp) throw new Error("PixiGameManager: pixiApp not initialized yet");
        return this.pixiApp;
    }
    private get _textures(): PreloadedPixiTextures {
        if (!this.textures) throw new Error("PixiGameManager: textures not initialized yet");
        return this.textures;
    }
    private shouldSuppressOverlayMouseEvent(e: MouseEvent, phase: "down" | "up"): boolean {
        const suppression = this.overlayMouseSuppression;
        if (!suppression) return false;

        if (performance.now() > suppression.expiresAt) {
            this.overlayMouseSuppression = undefined;
            return false;
        }

        const dx = e.clientX - suppression.clientX;
        const dy = e.clientY - suppression.clientY;
        const maxDistance = PixiGameManager.OVERLAY_MOUSE_SUPPRESSION_DISTANCE_PX;
        if (dx * dx + dy * dy > maxDistance * maxDistance) return false;

        if (phase === "down") {
            if (!suppression.down) return false;
            suppression.down = false;
        } else {
            if (!suppression.up) return false;
            suppression.up = false;
        }

        if (!suppression.down && !suppression.up) this.overlayMouseSuppression = undefined;
        return true;
    }
    private addInitEventListener(
        target: EventTarget,
        type: string,
        listener: EventListenerOrEventListenerObject,
        options?: boolean | AddEventListenerOptions,
    ): void {
        target.addEventListener(type, listener, options);
        this.initEventCleanups.push(() => target.removeEventListener(type, listener, options));
    }
    private removeInitEventListeners(): void {
        for (const cleanup of this.initEventCleanups.splice(0)) {
            cleanup();
        }
    }
    public async init(
        glCanvas: HTMLCanvasElement,
        debugCanvas: HTMLCanvasElement,
        wrapper: HTMLDivElement,
        activateScene: (entry: SceneEntry) => void,
    ) {
        if (this.isInitialized) return;
        const lifecycleId = ++this.lifecycleId;
        const isCurrentLifecycle = () => lifecycleId === this.lifecycleId;
        this.activateScene = activateScene;

        // Input handlers (unchanged) ...
        this.addInitEventListener(debugCanvas, "mousedown", (e) => this.HandleMouseDown(e as MouseEvent));
        this.addInitEventListener(debugCanvas, "mouseup", (e) => this.HandleMouseUp(e as MouseEvent));
        this.addInitEventListener(debugCanvas, "mousemove", (e) => this.HandleMouseMove(e as MouseEvent));
        this.addInitEventListener(window, "keydown", (e) => {
            if (!(e instanceof KeyboardEvent)) return;
            if (e.key === "Escape") this.HandleEscapeKey(true);
            // Shift is a live aiming modifier (Fire Wall turns its footprint on each press). `e.repeat`
            // filters out the auto-repeat storm from a held key, so the scene sees one press per press.
            if (e.key === "Shift" && !e.repeat) this.m_scene?.ShiftKey(true);
        });
        this.addInitEventListener(window, "keyup", (e) => {
            if (!(e instanceof KeyboardEvent)) return;
            if (e.key === "Shift") this.m_scene?.ShiftKey(false);
        });
        this.addInitEventListener(debugCanvas, "mouseenter", () => {
            if (!this.touchBoardInput?.ignoreMouse()) this.m_hoveringCanvas = true;
        });
        this.addInitEventListener(debugCanvas, "mouseleave", () => {
            if (this.touchBoardInput?.ignoreMouse()) return;
            this.m_hoveringCanvas = false;
            this.updateBattlefieldPointer();
            this.m_scene?.clearLocalAimTarget();
            if (this.lastSentBattlefieldCursor !== "default") this.UpdateHoverInfo();
        });

        // Pull in Pixi's renderer only when a battlefield actually mounts. PixiGameManager is also
        // imported by menu, login, lobby, and profile UI for its shared context; keeping PixiApp out of
        // that eager graph avoids downloading and evaluating WebGL/WebGPU renderer code on those routes.
        const { PixiApp } = await import("./PixiApp");
        if (!isCurrentLifecycle()) return;

        // Init Pixi using wrapper size
        const pixiApp = new PixiApp(); // sync constructor
        this.pixiApp = pixiApp;
        // Start at the real viewport size. The old fixed 2048x2048 boot allocated a large throwaway
        // Retina framebuffer before onResize immediately replaced it, causing an avoidable memory spike.
        const initialRect = wrapper.getBoundingClientRect();
        await pixiApp.init(
            glCanvas,
            Math.max(1, Math.floor(readGameViewport().touch ? wrapper.clientWidth : initialRect.width)),
            Math.max(1, Math.floor(readGameViewport().touch ? wrapper.clientHeight : initialRect.height)),
        ); // async init, safe to await here
        if (!isCurrentLifecycle()) {
            pixiApp.destroy();
            return;
        }

        // Declare loadingScreen early so onResize can close over it
        let loadingScreen: LoadingScreen | undefined;
        const cleanupLoadingScreen = () => {
            if (!loadingScreen) return;
            if (!loadingScreen.destroyed) {
                loadingScreen.removeFromParent();
                loadingScreen.destroy();
            }
            loadingScreen.releaseAssets();
            loadingScreen = undefined;
        };

        // --- IMPORTANT: don't set glCanvas.width/height; let Pixi own it. ---
        // Only resize via Pixi + notify scene.
        const onResize = () => {
            const rect = wrapper.getBoundingClientRect();
            const w = Math.max(1, Math.floor(readGameViewport().touch ? wrapper.clientWidth : rect.width));
            const h = Math.max(1, Math.floor(readGameViewport().touch ? wrapper.clientHeight : rect.height));

            // keep debugCanvas in CSS pixels for overlays if you use it
            if (debugCanvas.width !== w || debugCanvas.height !== h) {
                debugCanvas.width = w;
                debugCanvas.height = h;
            }

            // The camera is fitted even if the scene's resize throws; see resizeBoard.
            resizeBoard({
                resizeCanvas: () => this.pixiApp!.resize(w, h),
                resizeScene: () => this.m_scene?.Resize(w, h),
                resizeLoader: () => loadingScreen?.resize(w, h),
                fitCamera: () => this.fitViewToWindow(),
            });
        };

        this.addInitEventListener(window, "resize", onResize);
        this.addInitEventListener(window, "orientationchange", onResize);
        this.addInitEventListener(window, GAME_VIEWPORT_CHANGED, onResize);
        // The window is not the only thing that resizes the board. Its wrapper is a flex item sitting next
        // to the sidebars, so a panel that mounts or grows mid-match — ranked placement mounts several —
        // re-lays the board out while the window never changes. The canvas then kept the pixel size it was
        // last given (PixiApp.resize writes explicit px) and the camera stayed fit to that stale box: the
        // board slid up-left off centre and the sidebar was pushed past the window edge.
        this.initEventCleanups.push(
            observeElementBox(wrapper, () => {
                if (isCurrentLifecycle()) onResize();
            }),
        );
        onResize(); // first sizing pass to set correct canvas size
        if (!isCurrentLifecycle()) {
            pixiApp.destroy();
            return;
        }

        // --- NEW: TIERED LOADING ---
        const stage = this.pixiApp.getStage();
        // Now use the CORRECT CURRENT dimensions after onResize()
        const { width, height } = this.pixiApp.getApplication().renderer;

        // Request the cover first so its artwork can arrive promptly on a cold cache. Core assets
        // load alongside it, even if the cover takes longer to fetch or decode.
        const loadingScreenLoad = import("../scenes/LoadingScreen").then(({ LoadingScreen }) =>
            isCurrentLifecycle() ? LoadingScreen.create(width, height) : undefined,
        );
        let actualLoadingProgress = LOADING_STARTUP_PROGRESS;
        const reportLoadingProgress = (progress: number): void => {
            if (!isCurrentLifecycle() || !Number.isFinite(progress)) return;
            actualLoadingProgress = Math.max(actualLoadingProgress, progress);
            loadingScreen?.animateProgress(actualLoadingProgress);
        };
        const textureLoader = import("./PixiTextureLoader");
        const coreAssets = textureLoader.then(({ preloadCoreAssets }) =>
            preloadCoreAssets((p) => {
                reportLoadingProgress(LOADING_STARTUP_PROGRESS + p * (0.9 - LOADING_STARTUP_PROGRESS));
            }),
        );
        // An init superseded before it awaits this must not surface the failure as an unhandled rejection.
        coreAssets.catch(() => undefined);

        // 1. Show Blocking Loading Screen
        loadingScreen = await loadingScreenLoad;
        if (!isCurrentLifecycle() || !loadingScreen) {
            cleanupLoadingScreen();
            pixiApp.destroy();
            return;
        }
        // The scene is constructed underneath this screen, including its stage-level creature roster.
        stage.sortableChildren = true;
        loadingScreen.zIndex = 10000;
        stage.addChild(loadingScreen);
        // The sandbox keeps its loading art up for a moment; a ranked or co-op board (the augment step
        // waits behind it) shows the loader only as long as the assets actually take.
        const minimumDurationMs = minimumLoadingScreenDurationMs(this.sceneTitle);
        const minimumDurationEndsAt = performance.now() + minimumDurationMs;
        loadingScreen.startProgress(minimumDurationMs, this.pixiApp.getTicker());
        loadingScreen.animateProgress(actualLoadingProgress);
        const nextLoadingFrame = (): Promise<void> =>
            new Promise((resolve) => {
                // Background tabs may not run animation frames.
                const timeout = window.setTimeout(() => {
                    window.cancelAnimationFrame(frame);
                    resolve();
                }, 100);
                const frame = window.requestAnimationFrame(() => {
                    window.clearTimeout(timeout);
                    resolve();
                });
            });
        // On a warm cache, leave room to paint the opening movement before synchronous board setup.
        const openingFrame = minimumDurationMs > 0 ? nextLoadingFrame().then(nextLoadingFrame) : Promise.resolve();

        // 2. Load Core Assets (Blocking)
        // Ensure starting state
        this._isLoading = true;
        this.onLoadingChanged.emit(true);

        const { preloadIdleAtlasAssets, preloadAnimationAssets } = await textureLoader;
        const { boardFirstTextureLoads } = await import("./boardFirstTextureLoads");
        if (!isCurrentLifecycle()) {
            cleanupLoadingScreen();
            pixiApp.destroy();
            return;
        }

        const [coreTextures] = await Promise.all([coreAssets, openingFrame]);
        this.textures = coreTextures as PreloadedPixiTextures;
        reportLoadingProgress(0.9);
        if (!isCurrentLifecycle()) {
            cleanupLoadingScreen();
            pixiApp.destroy();
            return;
        }

        // 3. Construct the scene behind the loading screen so its selected map can request its layers.
        // const gridSettings = new GridSettings(32, 1024, 0, 1024, 0, 32, 16);
        // this.pixiSceneManager = new PixiSceneManager(this.pixiApp, gridSettings);

        this.addInitEventListener(window, "keydown", (e) => this.HandleKey(e as KeyboardEvent, true));
        this.addInitEventListener(window, "keyup", (e) => this.HandleKey(e as KeyboardEvent, false));
        this.addInitEventListener(
            window,
            "contextmenu",
            (e) => {
                if (!(e instanceof MouseEvent)) return;
                if (e.target instanceof HTMLElement && e.target.closest("main")) e.preventDefault();
            },
            true,
        );

        this.LoadGame();
        await this.m_scene?.prepareMapTextures();
        if (!isCurrentLifecycle()) {
            cleanupLoadingScreen();
            pixiApp.destroy();
            return;
        }
        reportLoadingProgress(0.95);
        // Upload the board's textures behind the loading screen, a few per frame, so its first visible
        // frame does not hand them all to the GPU at once (a freeze right after the bar disappeared).
        const renderer = this.pixiApp.getApplication().renderer;
        await prewarmTextureSources({
            sources: collectStageTextureSources(stage, loadingScreen),
            upload: (source) => renderer.texture.initSource(source),
            onProgress: (fraction) => reportLoadingProgress(0.95 + 0.05 * fraction),
            nextFrame: nextLoadingFrame,
            isCancelled: () => !isCurrentLifecycle(),
        });
        reportLoadingProgress(1);
        const minimumDurationRemaining = minimumDurationEndsAt - performance.now();
        if (minimumDurationRemaining > 0) {
            await new Promise<void>((resolve) => window.setTimeout(resolve, minimumDurationRemaining));
        }
        if (!isCurrentLifecycle()) {
            cleanupLoadingScreen();
            pixiApp.destroy();
            return;
        }
        // Sweep the bar to 100% and fade the screen over the board instead of cutting to it mid-bar.
        await loadingScreen?.playExit();
        if (!isCurrentLifecycle()) {
            cleanupLoadingScreen();
            pixiApp.destroy();
            return;
        }
        cleanupLoadingScreen();

        // 5. Tier 2: Background Load Animations — idle atlases FIRST, then the rest.
        //
        // Two hard-learned rules live here (the "board keeps its old disc art on first load" bug):
        // - MUTATE this.textures, never replace it. Every scene captured this exact object in its
        //   constructor (PixiScene: `this.textures = context.textures`), so assigning a fresh object
        //   here stranded them on the Tier-1 snapshot forever — texAny could not see a single atlas
        //   and units limped along on the lazy per-URL fallback instead.
        // - Tell the scene each time a bundle lands. ensureVisual only runs on sync points, so an
        //   already-spawned unit showing its static fallback keeps it until something pokes it.
        const applyLoadedTextures = (newTextures: Partial<PreloadedPixiTextures>) => {
            Object.assign(this.textures as Record<string, unknown>, newTextures);
            this.m_scene?.onSupplementaryTexturesLoaded?.();
        };
        // The bundles are extras: the creatures' board images go first (boardFirstTextureLoads). Two frames let the
        // scene's first sync pass request those images; the bundles start once they have settled.
        const nextFrame = (): Promise<void> => new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
        nextFrame()
            .then(nextFrame)
            .then(() => boardFirstTextureLoads.afterBoardImages())
            .then(() =>
                isCurrentLifecycle()
                    ? preloadIdleAtlasAssets((p) => {
                          if (!isCurrentLifecycle()) return;
                          // The idle bundle is ~5% of the payload; report it as the first slice of the bar.
                          this.m_scene?.onBackgroundAssetLoad?.(p * 0.1);
                      })
                    : undefined,
            )
            .then((idleTextures) => {
                if (!isCurrentLifecycle() || !idleTextures) return undefined;
                applyLoadedTextures(idleTextures);
                return preloadAnimationAssets((p) => {
                    if (!isCurrentLifecycle()) return;
                    this.m_scene?.onBackgroundAssetLoad?.(0.1 + p * 0.9);
                });
            })
            .then((newTextures) => {
                if (!isCurrentLifecycle() || !newTextures) return;
                applyLoadedTextures(newTextures);
                this.m_scene?.onBackgroundAssetLoad?.(1.0);
            });

        // Wire the roster-overlay pointer forwarding for ANY scene that can host the overlay, not only one
        // that exposes it at init: the ranked scene hides it (getUnitsOverlay -> undefined) until a snapshot
        // marks the game a friend co-op sandbox, and each handler re-reads the overlay at event time anyway.
        const supportsUnitsOverlay =
            typeof (this.m_scene as SceneWithUnitsOverlay | null)?.getUnitsOverlay === "function";
        if (supportsUnitsOverlay) {
            const forwardOverlayInteraction = (e: PointerEvent) => {
                // 🔥 FIX: If the fight has started, do not let the overlay intercept clicks.
                // This ensures clicks pass through to HandleMouseDown for unit movement.
                if (this.started) return;

                // Use debugCanvas for bounds (assuming it overlays the Pixi canvas perfectly)
                const canvas = debugCanvas;
                const point = pointInGameElement(
                    e.clientX,
                    e.clientY,
                    canvas.getBoundingClientRect(),
                    canvas.width,
                    canvas.height,
                );
                const gx = point.x;
                const gy = point.y;
                const overlay = getUnitsOverlayFromScene(this.m_scene);
                if (overlay && overlay.handlePointerDown(gx, gy)) {
                    this.overlayMouseSuppression = {
                        clientX: e.clientX,
                        clientY: e.clientY,
                        expiresAt: performance.now() + PixiGameManager.OVERLAY_MOUSE_SUPPRESSION_MS,
                        down: true,
                        up: true,
                    };
                    e.preventDefault();
                    e.stopPropagation();
                }
            };
            debugCanvas.addEventListener("pointerdown", forwardOverlayInteraction);
            this.initEventCleanups.push(() =>
                debugCanvas.removeEventListener("pointerdown", forwardOverlayInteraction),
            );
            const canvasPoint = (clientX: number, clientY: number) => {
                return pointInGameElement(
                    clientX,
                    clientY,
                    debugCanvas.getBoundingClientRect(),
                    debugCanvas.width,
                    debugCanvas.height,
                );
            };
            this.addInitEventListener(
                debugCanvas,
                "wheel",
                (event) => {
                    if (!(event instanceof WheelEvent) || this.started) return;
                    const overlay = getUnitsOverlayFromScene(this.m_scene);
                    if (!overlay) return;
                    const point = canvasPoint(event.clientX, event.clientY);
                    const lineScale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 24 : 1;
                    const pageScale = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? debugCanvas.width : 1;
                    const deltaScale = lineScale * pageScale;
                    if (overlay.handleWheel(point.x, point.y, event.deltaX * deltaScale, event.deltaY * deltaScale)) {
                        event.preventDefault();
                        event.stopPropagation();
                    }
                },
                { passive: false },
            );
            this.addInitEventListener(window, "pointermove", (event) => {
                if (!(event instanceof PointerEvent) || this.started) return;
                const overlay = getUnitsOverlayFromScene(this.m_scene);
                if (!overlay) return;
                const point = canvasPoint(event.clientX, event.clientY);
                if (overlay.handlePointerMove(point.x, point.y)) event.preventDefault();
            });
            this.addInitEventListener(window, "pointerup", () => {
                getUnitsOverlayFromScene(this.m_scene)?.handlePointerUp();
            });
            this.forwardOverlayInteraction = forwardOverlayInteraction; // For cleanup if needed
            this.overlayDebugCanvas = debugCanvas;
        }

        // Do a second fit on the next frame after scene/backdrop layout
        this._pixiApp.getTicker().addOnce(() => this.fitViewToWindow());

        this.isInitialized = true;
        // Keep the handler ready for a later coarse-pointer layout without recreating the live Pixi
        // renderer. Each contact below still checks the current layout before owning a touch event.
        this.installTouchBoardInput(glCanvas, debugCanvas, wrapper);
        // Signal readiness only after LoadGame() has created m_scene. Ranked routes apply the
        // authoritative snapshot as soon as this flips; emitting earlier can drop the first PLAY
        // snapshot and leave a direct fight link with an empty board until another SSE event arrives.
        this._isLoading = false;
        this.onLoadingChanged.emit(false);
    }
    private screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
        if (!this.pixiApp) return { x: screenX, y: screenY };
        return this.pixiApp.screenToWorld(screenX, screenY);
    }
    public getApplication(): Application {
        return this._pixiApp.getApplication();
    }
    /** The clock `SimulationLoop` runs on: the drawn frame's display time, moved in whole simulation steps. */
    public getFrameClockMs(): number {
        return this._pixiApp.getFrameClockMs();
    }
    public getTerrainContainer(): Container {
        return this._pixiApp.getTerrainContainer();
    }
    public setScene(title: string, constructor: SceneConstructor) {
        const changed = this.sceneTitle !== title || this.sceneConstructor !== constructor;
        this.sceneTitle = title;
        this.sceneConstructor = constructor;
        if (this.isInitialized && changed) {
            this.LoadGame(true);
        }
    }
    public SetGameActionTransport(transport?: SceneGameActionTransport): void {
        this.gameActionTransport = transport;
        this.m_scene?.setGameActionTransport(transport);
    }
    public SetMoveIntentSink(sink?: (unitId: string | undefined, cell: HoCMath.XY | undefined) => void): void {
        this.moveIntentSink = sink;
        this.m_scene?.setMoveIntentSink(sink);
    }
    public SetOpponentMoveIntent(intent?: { unitId: string; cell: HoCMath.XY }): void {
        this.m_scene?.setOpponentMoveIntent(intent);
    }
    public SetAimIntentSink(sink?: (aim: PlayAim | undefined) => void): void {
        this.aimIntentSink = sink;
        this.m_scene?.setAimIntentSink(sink);
    }
    public SetOpponentAim(intent?: OpponentAim): void {
        this.m_scene?.setOpponentAim(intent);
    }
    public ApplyAuthoritativeSnapshot(
        snapshot: AuthoritativeGameSnapshot,
        options?: AuthoritativeSnapshotOptions,
    ): void {
        const touchKey = `${snapshot.gameId}:${snapshot.latestSequence}:${snapshot.phase}:${snapshot.currentUnitId}`;
        if (touchKey !== this.touchSnapshotKey) this.CancelTouchAction();
        this.touchSnapshotKey = touchKey;
        this.m_scene?.applyAuthoritativeSnapshot(snapshot, options);
        const wasStarted = this.started;
        this.started = snapshot.fightStarted && !snapshot.fightFinished;
        this.emitHasStarted(this.started);
        if (this.shouldFitAuthoritativeSnapshot(snapshot, wasStarted)) {
            this.fitViewToWindow();
        }
        this.emitAuthoritativeDamageStats(snapshot);
        this.UpdateHoverInfo();
    }
    public ApplyAuthoritativeVfx(events: GameEvent[]): void {
        this.m_scene?.applyAuthoritativeVfx(events);
    }
    public ApplyAuthoritativeReplaySnapshot(snapshot: AuthoritativeGameSnapshot): void {
        this.m_scene?.applyAuthoritativeReplaySnapshot(snapshot);
        const wasStarted = this.started;
        this.started = snapshot.fightStarted && !snapshot.fightFinished;
        this.emitHasStarted(this.started);
        if (this.shouldFitAuthoritativeSnapshot(snapshot, wasStarted)) {
            this.fitViewToWindow();
        }
        this.emitAuthoritativeDamageStats(snapshot);
        this.UpdateHoverInfo();
    }
    public PlayAuthoritativeActionRecord(
        action: GameAction,
        events: GameEvent[],
        stateAfter?: AuthoritativeGameSnapshot,
        recordSequence?: number,
    ): Promise<boolean> {
        return (
            this.m_scene?.playAuthoritativeActionRecord(action, events, stateAfter, recordSequence) ??
            Promise.resolve(false)
        );
    }
    public SelectAuthoritativeUnit(unitId: string): void {
        this.m_scene?.selectAuthoritativeUnit(unitId);
        this.UpdateHoverInfo();
    }
    private fitViewToWindow(): void {
        if (!this.m_scene) return;

        const gs = this.m_scene?.sc_sceneSettings?.getGridSettings?.();
        if (!gs) return;

        // Breathing room around the grid — see boardFit. The stone backdrop reads the same padding, so the
        // painted squares and the logical grid stay the same size; they must, or units drift off their cells.
        const { width, height } = this.m_scene.getViewportSize();
        const padding = boardFitPadding(width, height);

        this.m_scene.fitWorldToViewport(gs.getMinX(), gs.getMinY(), gs.getMaxX(), gs.getMaxY(), padding);

        this.m_scene?.CameraChanged?.();
    }
    private emitAuthoritativeDamageStats(snapshot: AuthoritativeGameSnapshot): void {
        if (snapshot.damageStats) {
            // The scene may have rejected a stale/live snapshot while full replay owns the board.
            // Publish the totals it actually accepted, just as the regular frame update does.
            this.onDamageStatisticsUpdated.emit(this.GetCurrentDamageStatistics());
        }
    }
    private shouldFitAuthoritativeSnapshot(snapshot: AuthoritativeGameSnapshot, wasStarted: boolean): boolean {
        // The board itself does not move when a fight ends. Refitting then — started flips off, and the
        // results panel is mounting in the same turn — read a transient viewport and slid the whole
        // battlefield up-left. Fit when the grid, the narrowing, or the dried centre actually changes,
        // and once when the fight begins. Ending it leaves the camera where the fight put it.
        const viewportKey = [snapshot.gridType, snapshot.narrowingLayers ?? 0, snapshot.centerDried ? 1 : 0].join(":");
        const fightBeginning = !wasStarted && this.started;
        const shouldFit = viewportKey !== this.lastAuthoritativeViewportKey || fightBeginning;
        this.lastAuthoritativeViewportKey = viewportKey;
        return shouldFit;
    }
    public HomeCamera(): void {
        this.touchBoardInput?.reset();
        this.fitViewToWindow();
    }
    public ZoomTouchBoard(factor: number): void {
        this.touchBoardInput?.zoomBy(factor);
    }
    public GetTouchCreatureChoices(): { name: string; creatureId: number; level: number }[] {
        return getUnitsOverlayFromScene(this.m_scene)?.getCreatureChoices() ?? [];
    }
    public SelectTouchCreature(name: string): boolean {
        this.CancelTouchAction();
        this.updateBattlefieldPointer();
        const selected = getUnitsOverlayFromScene(this.m_scene)?.selectCreatureByName(name) ?? false;
        this.UpdateHoverInfo();
        return selected;
    }
    public RotateTouchSpell(): void {
        this.CancelTouchAction();
        this.m_scene?.ShiftKey(true);
    }
    public GetTouchActionLabel(): string | null {
        return this.touchAction?.label ?? null;
    }
    public GetTouchActionPreview(): TouchActionPreview | null {
        const action = this.touchAction;
        return action ? { label: action.label, ...(action.anchor ? { anchor: { ...action.anchor } } : {}) } : null;
    }
    public RequestTouchConfirmation(label: string, run: () => void, anchor?: HoCMath.XY): void {
        const scene = this.m_scene;
        if (!scene) return;
        this.touchInspectMode = false;
        this.touchAction = { scene, key: scene.getTouchInteractionKey(), label, run, anchor: anchor && { ...anchor } };
        this.onTouchActionChanged.emit(label);
    }
    public CancelTouchAction(): void {
        if (!this.touchAction) return;
        this.touchAction = undefined;
        this.m_hoveringCanvas = false;
        this.m_scene?.clearLocalAimTarget?.();
        this.onTouchActionChanged.emit(null);
    }
    public ConfirmTouchAction(): void {
        const pending = this.touchAction;
        this.CancelTouchAction();
        if (!pending || pending.scene !== this.m_scene || pending.key !== this.m_scene.getTouchInteractionKey()) return;
        this.confirmingTouchAction = true;
        try {
            pending.run();
        } finally {
            this.confirmingTouchAction = false;
        }
    }
    private deferTouchAction(label: string, run: () => void): boolean {
        if (!readGameViewport().touch || this.confirmingTouchAction) return false;
        this.RequestTouchConfirmation(label, run);
        return true;
    }
    private installTouchBoardInput(
        glCanvas: HTMLCanvasElement,
        canvas: HTMLCanvasElement,
        wrapper: HTMLDivElement,
    ): void {
        const canvasPoint = (clientX: number, clientY: number) =>
            pointInGameElement(clientX, clientY, canvas.getBoundingClientRect(), canvas.width, canvas.height);
        const input = new TouchBoardInput({
            size: () => ({ width: wrapper.clientWidth, height: wrapper.clientHeight }),
            zoomAnchor: () => {
                const width = wrapper.clientWidth;
                const height = wrapper.clientHeight;
                // Centre button zoom on the playable floor below the painted wall.
                return { x: width / 2, y: height - boardBottomInset() - boardFitHeight(width, height) / 2 };
            },
            toPoint: ({ x, y }) =>
                pointInGameElement(x, y, wrapper.getBoundingClientRect(), wrapper.clientWidth, wrapper.clientHeight),
            onGesture: () => {
                this.CancelTouchAction();
                this.m_hoveringCanvas = false;
                this.updateBattlefieldPointer();
                this.m_scene?.clearLocalAimTarget();
            },
            onView: ({ zoom, x, y }) => {
                for (const surface of [glCanvas, canvas]) {
                    surface.style.transformOrigin = "center";
                    surface.style.transform = zoom === 1 ? "" : `translate(${x}px, ${y}px) scale(${zoom})`;
                }
            },
            onScroll: (client, delta) => {
                const point = canvasPoint(client.x, client.y);
                const overlay = !this.started ? getUnitsOverlayFromScene(this.m_scene) : undefined;
                return !!overlay?.container.visible && overlay.handleWheel(point.x, point.y, -delta.x, -delta.y);
            },
            onDragStart: (client) => {
                const scene = this.m_scene;
                if (!scene || scene.isMapLoading?.() || this.touchInspectMode) return false;
                const point = canvasPoint(client.x, client.y);
                if (!scene.beginTouchDrag(this.screenToWorld(point.x, point.y))) return false;
                this.CancelTouchAction();
                this.m_hoveringCanvas = true;
                this.UpdateHoverInfo();
                return true;
            },
            onDrag: (client) => {
                const point = canvasPoint(client.x, client.y);
                const world = this.screenToWorld(point.x, point.y);
                this.updateBattlefieldPointer({ x: client.x, y: client.y }, world);
                this.m_scene?.MouseMove(world, false);
            },
            onDrop: (client) => {
                const point = canvasPoint(client.x, client.y);
                this.m_scene?.endTouchDrag(this.screenToWorld(point.x, point.y));
                this.UpdateHoverInfo();
            },
            onDragCancel: () => {
                // The stack stays picked up; the next tap on a cell drops it, as after a tap.
                this.updateBattlefieldPointer();
            },
            onTap: (client, inspect) => {
                const scene = this.m_scene;
                if (!scene || scene.isMapLoading?.()) return;
                this.CancelTouchAction();
                this.m_hoveringCanvas = true;
                const point = canvasPoint(client.x, client.y);
                const overlay = !this.started ? getUnitsOverlayFromScene(scene) : undefined;
                if (overlay?.container.visible && overlay.handlePointerDown(point.x, point.y)) {
                    overlay.handlePointerUp();
                    this.UpdateHoverInfo();
                    return;
                }
                const world = this.screenToWorld(point.x, point.y);
                if (inspect || this.touchInspectMode || scene.isTouchInspectionOnly()) {
                    this.updateBattlefieldPointer();
                    scene.InspectTouchUnit(world);
                    this.onTouchInspection.emit();
                    this.UpdateHoverInfo();
                    return;
                }
                this.updateBattlefieldPointer({ x: client.x, y: client.y }, world);
                scene.MouseMove(world, false);
                this.UpdateHoverInfo();
                const run = () => {
                    scene.MouseMove(world, false);
                    scene.MouseDown(world);
                    scene.MouseUp();
                    this.UpdateHoverInfo();
                };
                const label = scene.getTouchConfirmationLabel(world);
                if (label) {
                    const viewport = readGameViewport();
                    // The bubble lives on the landscape page, outside the independently zoomed canvas.
                    const anchor = pointInGameElement(
                        client.x,
                        client.y,
                        document.body.getBoundingClientRect(),
                        viewport.width,
                        viewport.height,
                    );
                    this.RequestTouchConfirmation(label, run, anchor);
                } else run();
            },
        });
        this.touchBoardInput = input;
        canvas.style.touchAction = "none";
        for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const) {
            this.addInitEventListener(
                canvas,
                type,
                (event) => {
                    const e = event as PointerEvent;
                    if (e.pointerType === "mouse") {
                        input.allowMouse();
                        this.m_hoveringCanvas = true;
                        return;
                    }
                    if ((e.pointerType !== "touch" && e.pointerType !== "pen") || !readGameViewport().touch) return;
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    if (type === "pointerdown") {
                        canvas.setPointerCapture(e.pointerId);
                        input.down(e.pointerId, { x: e.clientX, y: e.clientY }, e.timeStamp);
                    } else if (type === "pointermove") input.move(e.pointerId, { x: e.clientX, y: e.clientY });
                    else if (type === "pointerup") {
                        input.move(e.pointerId, { x: e.clientX, y: e.clientY });
                        input.up(e.pointerId, e.timeStamp);
                    } else input.cancel();
                },
                { capture: true, passive: false },
            );
        }
        this.addInitEventListener(window, "resize", () => {
            this.CancelTouchAction();
            input.reset(false);
            this.updateBattlefieldPointer();
        });
        this.addInitEventListener(window, GAME_VIEWPORT_CHANGED, () => {
            this.CancelTouchAction();
            const touch = readGameViewport().touch;
            input.reset(!touch);
            this.updateBattlefieldPointer();
            if (!touch) input.allowMouse();
        });
        this.addInitEventListener(window, "blur", () => {
            input.cancel();
            this.updateBattlefieldPointer();
        });
        this.addInitEventListener(document, "visibilitychange", () => {
            if (document.hidden) input.cancel();
        });
        this.initEventCleanups.push(() => {
            input.reset();
            this.touchBoardInput = undefined;
            canvas.style.touchAction = "";
        });
    }
    private touchInspectMode = false;
    public SetTouchInspectMode(enabled: boolean): void {
        this.touchInspectMode = enabled;
        this.CancelTouchAction();
    }
    public HandleEscapeKey(down: boolean): void {
        if (down) this.CancelTouchAction();
        if (down && this.m_scene) this.m_scene.Deselect(true);
    }
    public getBattlefieldPointer(): HoCMath.XY | undefined {
        return this.battlefieldPointer;
    }
    private updateBattlefieldPointer(client?: HoCMath.XY, world?: HoCMath.XY): void {
        const point = world && this.m_scene?.containsBattlefieldPoint?.(world) ? client : undefined;
        if (point?.x === this.battlefieldPointer?.x && point?.y === this.battlefieldPointer?.y) return;
        this.battlefieldPointer = point;
        this.onBattlefieldPointerChanged.emit(point);
    }
    public HandleMouseMove(e: MouseEvent): void {
        if (this.touchBoardInput?.ignoreMouse()) return;
        this.m_mouse.x = e.offsetX;
        this.m_mouse.y = e.offsetY;

        // Convert from canvas pixels → world coords
        const world = this.screenToWorld(e.offsetX, e.offsetY);
        this.updateBattlefieldPointer({ x: e.clientX, y: e.clientY }, world);
        this.m_scene?.MouseMove(world, this.m_lMouseDown);

        // Keep optional right-click panning (no zoom UI) - DISABLED by request
        // if (this.m_rMouseDown && this.pixiSceneManager) {
        //     const cameraPos = this.pixiSceneManager.getCameraPosition();
        //     const z = this.pixiSceneManager.getCameraZoom();
        //     const f = 1 / z;
        //     this.pixiSceneManager.setCameraPosition(cameraPos.x - e.movementX * f, cameraPos.y + e.movementY * f);
        // }
    }
    public HandleMouseDown(e: MouseEvent): void {
        if (this.touchBoardInput?.ignoreMouse()) return;
        if (this.m_scene?.isMapLoading?.()) return;
        if (this.shouldSuppressOverlayMouseEvent(e, "down")) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }

        const world = this.screenToWorld(e.offsetX, e.offsetY);

        switch (e.button) {
            case 0: // left
                this.updateBattlefieldPointer({ x: e.clientX, y: e.clientY }, world);
                this.m_lMouseDown = true;
                if (e.shiftKey) this.m_scene?.ShiftMouseDown(world);
                else this.m_scene?.MouseDown(world);
                this.UpdateHoverInfo();
                break;
            case 2: // right
                this.m_rMouseDown = true;
                break;
        }
    }
    public getAmountOfSelectedObjects(): number {
        return this.amountOfSelectedObjects;
    }
    public setAmountOfSelectedObjects(newAmount: number): void {
        if (newAmount >= 0) {
            this.amountOfSelectedObjects = newAmount;
        }
    }
    public HandleMouseUp(e: MouseEvent): void {
        if (this.touchBoardInput?.ignoreMouse()) return;
        if (this.shouldSuppressOverlayMouseEvent(e, "up")) {
            this.m_lMouseDown = false;
            e.preventDefault();
            e.stopPropagation();
            return;
        }

        switch (e.button) {
            case 0:
                this.m_lMouseDown = false;
                this.m_scene?.MouseUp();
                break;
            case 2:
                this.m_rMouseDown = false;
                break;
        }
    }
    private HandleKey(e: KeyboardEvent, down: boolean): void {
        if (this.m_hoveringCanvas || !down) {
            const letter = shortcutLetter(e);
            const hotKey = this.allHotKeys.find(
                (hk) => hk.key === e.key || (letter !== "" && hk.key.toLowerCase() === letter),
            );
            if (hotKey) {
                const wasDown = !!this.m_keyMap[hotKey.key];
                if (wasDown !== down) {
                    if (!hotKey.step) hotKey.callback(down);
                    this.m_keyMap[hotKey.key] = down;
                }
                if (this.m_hoveringCanvas) e.preventDefault();
                if (e.key === "Escape") this.UpdateHoverInfo();
            }
        }
    }
    public DecrementTest(): void {
        const index = this.flatScenes.findIndex((e) => e.name === this.sceneTitle) - 1;
        if (index < 0) this.activateScene(this.flatScenes[this.flatScenes.length - 1]);
        else this.activateScene(this.flatScenes[index]);
    }
    public IncrementTest(): void {
        const index = this.flatScenes.findIndex((e) => e.name === this.sceneTitle) + 1;
        if (index >= this.flatScenes.length) this.activateScene(this.flatScenes[0]);
        else this.activateScene(this.flatScenes[index]);
    }
    public StartGame(): void {
        if (this.m_scene?.isMapLoading?.()) return;
        if (this.m_scene && this.m_scene.startScene()) this.started = true;
        this.emitHasStarted(this.started);
        this.fitViewToWindow(); // keep neutral after start too
    }
    public SetTeamAiControlled(team: TeamType, enabled: boolean): void {
        this.m_scene?.setTeamAiControlled(team, enabled);
    }
    public IsTeamAiControlled(team: TeamType): boolean {
        return this.m_scene?.isTeamAiControlled(team) ?? false;
    }
    public SetCreatureAnimationLabEnabled(enabled: boolean): void {
        this.creatureAnimationLabEnabled = enabled;
        this.m_scene?.setCreatureAnimationLabEnabled(enabled);
    }
    public SetCreatureAnimationLabCyclopsImpactMode(mode: CyclopsImpactMode): void {
        this.m_scene?.setCreatureAnimationLabCyclopsImpactMode(mode);
    }
    public SetCreatureAnimationLabFireMode(mode: FireSpellRenderMode): void {
        this.m_scene?.setCreatureAnimationLabFireMode(mode);
    }
    public SetCreatureAnimationLabRapidCharge(enabled: boolean): void {
        this.m_scene?.setCreatureAnimationLabRapidCharge(enabled);
    }
    public SetCreatureAnimationLabSpell(spell?: CreatureAnimationLabSpell): void {
        this.m_scene?.setCreatureAnimationLabSpell(spell);
    }
    public CastCreatureAnimationLabSpell(): CreatureAnimationLabResult {
        return this.m_scene?.castCreatureAnimationLabSpell() ?? { ok: false, message: "Sandbox ещё загружается" };
    }
    public PlayCreatureAnimationLabState(state: CreatureAnimationLabState): CreatureAnimationLabResult {
        return (
            this.m_scene?.playCreatureAnimationLabState(state) ?? {
                ok: false,
                message: "Sandbox ещё загружается",
            }
        );
    }
    public MoveCreatureAnimationLabSelection(dx: number, dy: number): CreatureAnimationLabResult {
        return (
            this.m_scene?.moveCreatureAnimationLabSelection(dx, dy) ?? {
                ok: false,
                message: "Sandbox ещё загружается",
            }
        );
    }
    public SetLegacyBoardBackground(enabled: boolean): void {
        this.m_scene?.setLegacyBoardBackground(enabled);
    }
    public IsLegacyBoardBackground(): boolean {
        return this.m_scene?.isLegacyBoardBackground() ?? false;
    }
    public SetTestBoardBackground(enabled: boolean): void {
        this.testBoardBackground = enabled;
        this.m_scene?.setTestBoardBackground(enabled);
        this.onTestBoardBackgroundChanged.emit(enabled);
    }
    public IsTestBoardBackground(): boolean {
        return this.m_scene?.isTestBoardBackground() ?? this.testBoardBackground;
    }
    public SetTestBoardNarrowingLevel(level: number): void {
        const nextLevel = Math.max(0, Math.min(5, Math.round(level)));
        this.testBoardNarrowingLevel = nextLevel;
        this.m_scene?.setTestBoardNarrowingLevel(nextLevel);
        this.onTestBoardNarrowingLevelChanged.emit(nextLevel);
    }
    public GetTestBoardNarrowingLevel(): number {
        return this.m_scene?.getTestBoardNarrowingLevel() ?? this.testBoardNarrowingLevel;
    }
    public Rematch(): void {
        console.log("[Rematch] manager.Rematch; m_scene =", !!this.m_scene);
        if (this.m_scene && this.m_scene.rematchLastFight()) this.started = true;
        this.emitHasStarted(this.started);
        this.fitViewToWindow();
    }
    public GetCurrentSandboxReplay(): SandboxReplay | undefined {
        return this.m_scene?.getCurrentSandboxReplay();
    }
    public CanPlayCurrentSandboxReplay(): boolean {
        return this.m_scene?.canPlayCurrentSandboxReplay() ?? false;
    }
    public GetCurrentVisibleState(): IVisibleState {
        return this.m_scene?.sc_visibleState
            ? structuredClone(this.m_scene.sc_visibleState as IVisibleState)
            : ({} as IVisibleState);
    }
    public async PlaySandboxReplay(
        replay: SandboxReplay,
        throughSequence?: number,
        options?: SandboxReplayPlaybackOptions,
    ): Promise<boolean> {
        const applied = (await this.m_scene?.playSandboxReplay(replay, throughSequence, options)) ?? false;
        if (applied) {
            const sequence = throughSequence ?? replay.actions.length;
            const state =
                sequence <= 0
                    ? replay.initialState
                    : replay.actions[Math.min(sequence, replay.actions.length) - 1]?.stateAfter;
            this.started = state ? state.fightStarted && !state.fightFinished : false;
            this.emitHasStarted(this.started);
            this.fitViewToWindow();
            this.UpdateHoverInfo();
        }
        return applied;
    }
    public StartOver(): void {
        FightStateManager.getInstance().reset();
        this.LoadGame(true); // destroys the scene, rebuilds it fresh, sets started = false
        this.emitHasStarted(false);
        this.fitViewToWindow();
    }
    public Uninitialize(): void {
        this.CancelTouchAction();
        this.updateBattlefieldPointer();
        this.touchSnapshotKey = "";
        this.touchInspectMode = false;
        this.lifecycleId++;
        this.removeInitEventListeners();
        this.disconnectSceneStartListeners();
        if (this.overlayDebugCanvas && this.forwardOverlayInteraction) {
            this.overlayDebugCanvas.removeEventListener("pointerdown", this.forwardOverlayInteraction);
        }
        this.overlayDebugCanvas = undefined;
        this.forwardOverlayInteraction = undefined;
        this.overlayMouseSuppression = undefined;

        this.m_scene?.Destroy();
        this.m_scene = null;
        // Only destroy pixiApp here if a PRIOR init() fully completed (isInitialized was true) — its
        // pixi.js Application had finished Application.init() and all plugins (ResizePlugin etc.) are
        // installed, so Application.destroy()'s teardown loop can run cleanly. If init() is still IN
        // FLIGHT (isInitialized is still false — e.g. the boot effect's async init() hasn't resolved
        // its `await pixiApp.init(...)` yet), destroying pixiApp here tears down a half-constructed
        // pixi.js Application whose plugins haven't been installed: Application.destroy() then throws
        // ("this._cancelResize is not a function" from ResizePlugin.destroy(), which assumes ITS OWN
        // init() already ran) and ABORTS its teardown loop before the renderer/stage are released,
        // leaking the WebGL context. The in-flight init() already guards itself with
        // `if (!isCurrentLifecycle()) { pixiApp.destroy(); return; }` immediately after its
        // `await pixiApp.init(...)` truly resolves — defer destruction to that instead of racing it here.
        // NOTE (nightly QA #3, 2026-07-16): this removes ONE confirmed contributor — reproduced via the
        // exact TypeError above during a same-tab "Play Again vs AI" transition, and confirmed this fix
        // stops that specific throw from firing. The remaining same-tab "Play Again vs AI" FREEZE was
        // subsequently root-caused and fixed: react-router's useNavigate() changes identity on every
        // navigation and sat in GameScreen's boot-effect deps, so a same-tab route change re-ran the
        // effect without unmounting — Uninitialize() here force-lost the canvas's WebGL context (pixi's
        // GlContextSystem.destroy() -> loseContext()) and the immediate re-init on the SAME canvas
        // adopted the lost context, spinning forever in pixi's checkMaxIfStatementsInShader. See
        // ui/Main/index.tsx (boot strictly once per canvas mount) and pixi/webglContextGuard.ts
        // (restore-or-throw guard for any residual same-canvas re-init).
        const pixiAppWasFullyInitialized = this.isInitialized;
        this.isInitialized = false;
        this._isLoading = true;
        if (pixiAppWasFullyInitialized) {
            this.pixiApp?.destroy();
        }
        this.pixiApp = null;
        this.textures = null;
        this.started = false;
        this.lastTime = 0;
        this.simAccumulator = 0;
    }
    public RequestTime(team?: number): void {
        if (this.started && this.m_scene && team !== undefined) this.m_scene.requestTime(team);
    }
    public GetButtonGroup(): IVisibleButton[] {
        return this.m_scene?.sc_visibleButtonGroup ?? [];
    }
    public PropagateButtonClicked(buttonName: string, buttonState: VisibleButtonState): void {
        const labels: Record<string, string> = {
            Next: "End turn?",
            Hourglass: "Wait this turn?",
            TimeDenial: "Wait this turn?",
            LuckShield: "Use Luck Shield and end turn?",
            AI: "Switch automatic play?",
        };
        if (
            labels[buttonName] &&
            !(buttonName === "AI" && buttonState === VisibleButtonState.SECOND) &&
            this.deferTouchAction(labels[buttonName], () => this.PropagateButtonClicked(buttonName, buttonState))
        )
            return;
        this.CancelTouchAction();
        this.m_scene?.propagateButtonClicked(buttonName, buttonState);
    }
    public LoadGame(_restartScene = false): void {
        this.CancelTouchAction();
        const SceneClass = this.sceneConstructor;
        if (!SceneClass) return;

        this.disconnectSceneStartListeners();
        this.m_scene?.Destroy();
        this.started = false;
        this.lastInspectedUnit = undefined;
        this.onUnitInspectionUpdated.emit(null);
        this.lastAuthoritativeViewportKey = "";
        if (_restartScene) {
            this.onSelectionCombined.emit({
                unit: null,
                impact: null,
                faction: FactionVals.NO_FACTION as FactionType,
            });
        }

        const gridSettings = new GridSettings(32, 1024, 0, 1024, 0, 32, 16);

        const context: PixiSceneContext = {
            pixiApp: this._pixiApp,
            textures: this._textures,
            gridSettings: gridSettings,
            onHasStarted: this.onSceneHasStarted,
            gameActionTransport: this.gameActionTransport,
        };
        // A brand-new LOCAL scene must never inherit the previous game's fight state. This manager lives
        // for the whole app, and a route change (a co-op or ranked board back to the offline sandbox) only
        // swaps the scene class — the process-global FightProperties kept the old game's map, placement
        // upgrades, doctrine and artifacts, and the sandbox constructor's default-placement call is a
        // no-op once a team already has one. Live report: the offline sandbox opened with the previous
        // game's deployment zones drawn.
        //
        // An AUTHORITATIVE board (ranked / co-op sandbox — the ones that carry a game action transport)
        // is deliberately left alone: hydrateSceneState performs this same reset itself, but around a
        // capture/restore of the server's setup (doctrine, augments, artifacts, synergies), which the
        // snapshot does not re-send on every delivery. Resetting here would drop that setup for however
        // long it takes the next snapshot to re-sync it.
        if (!this.gameActionTransport) {
            FightStateManager.getInstance().reset();
        }
        this.m_scene = new SceneClass(context);
        this.m_scene.setMoveIntentSink(this.moveIntentSink);
        this.m_scene.setAimIntentSink(this.aimIntentSink);
        this.m_scene.setSpellIntentSink(this.spellIntentSink);
        this.m_scene.setPremiumSandboxGuidance?.(this.premiumSandboxGuidanceEnabled);
        this.m_scene.setCreatureAnimationLabEnabled?.(this.creatureAnimationLabEnabled);
        this.m_scene.setTestBoardBackground?.(this.testBoardBackground);
        this.m_scene.setTestBoardNarrowingLevel?.(this.testBoardNarrowingLevel);

        this.m_scene.setupControls();
        this.sceneBaseHotKeys = this.m_scene.getBaseHotkeys();
        this.sceneHotKeys = this.m_scene.getHotkeys();
        this.allHotKeys = [
            hotKeyPress("r", "Reset Camera", () => this.HomeCamera()),
            hotKeyPress("R", "Reset Camera", () => this.HomeCamera()),
            ...this.sceneBaseHotKeys,
            ...this.sceneHotKeys,
        ];
        this.stepHotKeys = this.allHotKeys.filter((hk) => hk.step);

        for (const hk of this.allHotKeys) {
            const firstHk = this.allHotKeys.find((hk2) => hk.key === hk2.key);
            if (firstHk && hk !== firstHk)
                console.error(`Conflicting keys "${hk.description}" and "${firstHk.description}"`);
        }

        // Initial neutral view (no zoom math); then one more on next frame
        this.fitViewToWindow();
        this._pixiApp.getTicker().addOnce(() => this.fitViewToWindow());

        this.UpdateHoverInfo();
    }
    public Accept(): void {
        if (this.m_scene?.sc_selectedUnitProperties && !this.started) {
            const newAmount = this.getAmountOfSelectedObjects();
            if (newAmount > 0) {
                this.m_scene.refreshScene({
                    ...this.m_scene.sc_selectedUnitProperties,
                    amount_alive: Math.floor(newAmount),
                });
                this.m_scene.sc_unitPropertiesUpdateNeeded = true;
                this.UpdateHoverInfo();
            }
        }
    }
    public Clone(): void {
        if (this.m_scene?.sc_selectedUnitProperties && !this.started) {
            this.m_scene.cloneObject();
            // Cloning adds a unit stack but leaves the selection unchanged, so flag a refresh —
            // otherwise onSelectionCombined won't fire and the placement-slots UI would go stale.
            this.m_scene.sc_unitPropertiesUpdateNeeded = true;
            this.UpdateHoverInfo();
        }
    }
    public Delete(): void {
        if (this.m_scene?.sc_selectedUnitProperties && !this.started) this.m_scene.deleteObject();
    }
    public Split(newAmount: number): void {
        if (this.m_scene?.sc_selectedUnitProperties && !this.started) {
            const isCloned = this.m_scene.cloneObject(newAmount);
            if (isCloned) {
                const amountAlive = this.m_scene?.sc_selectedUnitProperties?.amount_alive;
                if (amountAlive > 0) {
                    const secondPart = Math.floor(amountAlive - newAmount);
                    if (secondPart > 0) {
                        this.setAmountOfSelectedObjects(secondPart);
                        this.Accept();
                    }
                }
            }
        }
    }
    public PropagateAugmentation(teamType: TeamType, augmentType: Augment.AugmentType): boolean {
        const augmented = this.m_scene?.propagateAugmentation(teamType, augmentType);
        if (augmented && augmentType.type === "Placement") this.onPlacementChanged.emit(true);
        if (augmented) {
            this.m_scene!.sc_augmentChanged = true;
            this.onAugmentChanged.emit(augmented);
        }
        return augmented || false;
    }
    public PropagateArtifact(teamType: TeamType, tier: number, artifactId: number): boolean {
        const applied = this.m_scene?.propagateArtifact(teamType, tier, artifactId);
        if (applied) {
            this.m_scene!.sc_artifactChanged = true;
            this.onArtifactChanged.emit(applied);
        }
        return applied || false;
    }
    public PropagateSynergy(
        teamType: TeamType,
        faction: FactionType,
        synergyName: string,
        synergyLevel: number,
    ): boolean {
        return this.m_scene?.propagateSynergy(teamType, faction, synergyName, synergyLevel) ?? false;
    }
    public SelectSynergyVariant(teamType: TeamType, factionName: string, synergyName: string): boolean {
        const scene = this.m_scene;
        if (scene && "selectSynergyVariant" in scene) {
            return (
                scene as { selectSynergyVariant(team: TeamType, faction: string, synergy: string): boolean }
            ).selectSynergyVariant(teamType, factionName, synergyName);
        }
        return false;
    }
    public GetAppliedSynergies(teamType: TeamType): string[] {
        return FightStateManager.getInstance().getFightProperties().getSynergiesPerTeam(teamType);
    }
    public GetNumberOfUnitsAvailableForPlacement(teamType: TeamType): number {
        return this.m_scene?.getNumberOfUnitsAvailableForPlacement(teamType) ?? HoCConstants.MAX_UNITS_PER_TEAM;
    }
    public GetNumberOfPlacedUnits(teamType: TeamType): number {
        return this.m_scene?.getNumberOfPlacedUnits(teamType) ?? 0;
    }
    public IsStarted(): boolean {
        return this.started;
    }
    public SetGridType(gridType: GridType): void {
        this.m_scene?.setGridType(gridType);
        // grid change might affect ideal zoom; refit
        this.fitViewToWindow();
    }
    public RerollScatteredMountains(): void {
        const scene = this.m_scene;
        if (scene && "rerollScatteredMountains" in scene) {
            (scene as { rerollScatteredMountains(): void }).rerollScatteredMountains();
        }
    }
    private lastTime = 0;
    private simAccumulator = 0;
    private static readonly SIM_HZ = 60;
    private static readonly SIM_DT = 1 / PixiGameManager.SIM_HZ;
    private static readonly SIM_STEP = 1 / 240;
    private static readonly MAX_SIM_STEPS = 5;
    private static readonly SIM_DT_TOLERANCE = 1e-6;
    private publishBattleLog(): void {
        const scene = this.m_scene;
        if (scene?.sc_sceneLog.hasBeenUpdated() && scene.canPublishBattleLog()) {
            this.onAttackLanded.emit(scene.sc_sceneLog.getLog());
        }
    }
    public SimulationLoop(currentTime: number): void {
        if (this.m_fpsCalculator.addFrame() <= 0) return;

        // First frame init
        if (this.lastTime === 0) {
            this.lastTime = currentTime;
            return;
        }

        // Calculate delta time in seconds
        let dt = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;

        // Cap dt to prevent huge jumps (e.g. if tab was backgrounded)
        // 0.1s = 10fps minimum
        if (dt > 0.1) dt = 0.1;

        // Smoothed FPS for the on-screen counter — once per rendered frame.
        if (this.m_scene) this.m_scene.sc_fps = this.m_fpsCalculator.getFps();

        // Fixed-timestep simulation. Advance the sim in constant SIM_DT real-time slices, as many
        // as fit this frame, so game/animation speed is independent of frame rate and hardware.
        // The step cap (plus the dt clamp above) prevents a "spiral of death" on very slow frames.
        // The frame clock moves in whole steps; the tolerance keeps float rounding from turning one step
        // into none followed by two.
        this.simAccumulator += dt;
        let simSteps = 0;
        while (
            this.simAccumulator >= PixiGameManager.SIM_DT - PixiGameManager.SIM_DT_TOLERANCE &&
            simSteps < PixiGameManager.MAX_SIM_STEPS
        ) {
            this.m_scene?.RunStep(PixiGameManager.SIM_STEP);
            this.simAccumulator -= PixiGameManager.SIM_DT;
            simSteps++;
        }
        if (simSteps >= PixiGameManager.MAX_SIM_STEPS) {
            // Hit the cap on a heavy frame — drop the backlog instead of accumulating lag.
            this.simAccumulator = 0;
        }

        // Hotkeys
        if (this.m_hoveringCanvas) {
            for (const hk of this.stepHotKeys) if (this.m_keyMap[hk.key]) hk.callback(true);
            if (this.battlefieldPointer && !this.m_lMouseDown && !this.touchBoardInput?.ignoreMouse()) {
                this.m_scene?.refreshBattlefieldHover();
            }
        } else {
            if (this.sceneHasHoverInfo()) {
                this.onHoverInfoUpdated.emit({} as IHoverInfo);
                this.m_scene?.cleanupHoverText();
            }
        }

        // Publish cursor changes even when the pointer stays still through an action.
        if (this.m_scene?.sc_hoverTextUpdateNeeded || this.battlefieldCursor() !== this.lastSentBattlefieldCursor) {
            this.UpdateHoverInfo();
            if (this.m_scene) this.m_scene.sc_hoverTextUpdateNeeded = false;
        }

        // Logs
        this.publishBattleLog();
        const noticeScene = this.m_scene;
        const playerNotice = noticeScene?.sc_playerNotice;
        if (noticeScene && playerNotice) {
            noticeScene.sc_playerNotice = "";
            this.onPlayerNotice.emit(playerNotice);
        }

        // Unit / faction updates
        const scene = this.m_scene;
        this.updateUnitInspection();
        if (scene) {
            // ✅ Combined selection: unit + impact + faction
            if (scene.sc_unitPropertiesUpdateNeeded || scene.sc_factionNameUpdateNeeded) {
                const unit = (scene.sc_selectedUnitProperties ?? null) as UnitProperties | null;
                const impact = (scene.sc_visibleOverallImpact ?? null) as IVisibleOverallImpact | null;
                const faction = (scene.sc_selectedFactionType ??
                    (FactionVals.NO_FACTION as FactionType)) as FactionType;
                this.onSelectionCombined.emit({ unit, impact, faction });

                // mark both handled
                scene.sc_unitPropertiesUpdateNeeded = false;
                scene.sc_factionNameUpdateNeeded = false;
            }

            // 🧹 remove the old separate emitters here:
            // - onUnitSelected
            // - onOverallImpactUpdated
            // - onFactionSelected (for selection purposes)
        }

        // Damage animation surface
        if (scene && scene.sc_screenBloodImpacts > 0) {
            const impacts = scene.sc_screenBloodImpacts;
            scene.sc_screenBloodImpacts = 0;
            this.onScreenBlood.emit(impacts);
        }
        if (this.m_scene?.sc_damageForAnimation.render) {
            this.onDamageReceived.emit(this.m_scene.sc_damageForAnimation.amount);
            this.m_scene.sc_damageForAnimation.render = false;
            this.m_scene.sc_damageForAnimation.amount = 0;
            this.m_scene.sc_damageForAnimation.unitPosition = { x: 0, y: 0 };
            this.m_scene.sc_damageForAnimation.unitIsSmall = true;
        }

        // Damage stats
        if (this.m_scene?.sc_damageStatsUpdateNeeded) {
            this.onDamageStatisticsUpdated.emit(this.GetCurrentDamageStatistics());
            this.m_scene.sc_damageStatsUpdateNeeded = false;
        }

        // Synergies
        if (this.m_scene?.sc_possibleSynergiesUpdateNeeded) {
            this.onPossibleSynergiesUpdated.emit(this.m_scene.sc_possibleSynergiesPerTeam);
            this.m_scene.sc_possibleSynergiesUpdateNeeded = false;
        }

        // Visible state. The results hold is refreshed first, so a finish never reaches React without it.
        this.m_scene?.updateResultsHold();
        if (this.m_scene?.sc_visibleStateUpdateNeeded) {
            if (this.m_scene.sc_visibleState) {
                const cloned = structuredClone(this.m_scene.sc_visibleState as IVisibleState);
                this.onVisibleStateUpdated.emit(cloned);
            } else {
                this.onVisibleStateUpdated.emit({} as IVisibleState);
            }
            this.m_scene.sc_visibleStateUpdateNeeded = false;
        }

        // Grid type
        if (this.m_scene?.sc_gridTypeUpdateNeeded) {
            this.onGridTypeChanged.emit(this.m_scene.getGridType());
            this.m_scene.sc_gridTypeUpdateNeeded = false;
        }

        // Buttons group
        if (this.m_scene?.sc_buttonGroupUpdated) {
            this.onHasButtonsGroupUpdate.emit(this.m_scene?.sc_visibleButtonGroup ?? []);
            this.m_scene.sc_buttonGroupUpdated = false;
        }
    }
    private updateUnitInspection(): void {
        const scene = this.m_scene;
        const inspectedUnit =
            this.m_hoveringCanvas && !this.started
                ? getUnitsOverlayFromScene(scene)?.getHoveredUnitProperties()
                : undefined;
        if (inspectedUnit === this.lastInspectedUnit && !(inspectedUnit && scene?.sc_unitPropertiesUpdateNeeded)) {
            return;
        }
        this.lastInspectedUnit = inspectedUnit;
        this.onUnitInspectionUpdated.emit(
            inspectedUnit && scene ? { unit: inspectedUnit, impact: scene.getUnitVisibleImpact(inspectedUnit) } : null,
        );
    }
    private sceneHasHoverInfo(): boolean {
        return (
            !!this.m_scene?.sc_attackDamageSpreadStr ||
            !!this.m_scene?.sc_attackRangeDamageDivisorStr ||
            !!this.m_scene?.sc_hoverUnitNameStr ||
            !!this.m_scene?.sc_hoverInfoArr?.length
        );
    }
    private battlefieldCursor(): BattlefieldCursor {
        return this.m_hoveringCanvas ? (this.m_scene?.getBattlefieldCursor?.() ?? "default") : "default";
    }
    public UpdateHoverInfo(): void {
        if (
            this.touchAction &&
            (this.touchAction.scene !== this.m_scene || this.touchAction.key !== this.m_scene?.getTouchInteractionKey())
        )
            this.CancelTouchAction();
        const battlefieldCursor = this.battlefieldCursor();
        this.lastSentBattlefieldCursor = battlefieldCursor;
        if ((battlefieldCursor !== "default" || this.sceneHasHoverInfo()) && this.m_scene) {
            this.onHoverInfoUpdated.emit({
                attackType: this.m_scene.sc_selectedAttackType,
                damageSpread: this.m_scene.sc_attackDamageSpreadStr,
                damageRangeDivisor: this.m_scene.sc_attackRangeDamageDivisorStr,
                killsSpread: this.m_scene.sc_attackKillSpreadStr,
                unitName: this.m_scene.sc_hoverUnitNameStr,
                unitLevel: this.m_scene.sc_hoverUnitLevel,
                unitMovementType: this.m_scene.sc_hoverUnitMovementType,
                information: this.m_scene.sc_hoverInfoArr,
                spellElement: this.m_scene.sc_hoverSpellElement,
                spellEffectSummary: this.m_scene.sc_hoverSpellEffectSummary,
                battlefieldCursor,
            });
            this.lastSentEmptyHoverInfo = false;
        } else if (!this.lastSentEmptyHoverInfo) {
            this.onHoverInfoUpdated.emit({} as IHoverInfo);
            this.lastSentEmptyHoverInfo = true;
        }
    }
    public readonly onPlayerNotice = new Signal<(message: string) => void>();
    private premiumSandboxGuidanceEnabled = false;
    public SetSandboxSetupTransport(transport?: (pick: SandboxSetupPick) => void): void {
        this.m_scene?.setSandboxSetupTransport(transport);
    }
    public GetGridType(): GridType {
        return this.m_scene?.getGridType() ?? (GridVals.NORMAL as GridType);
    }
    public SetSpellIntentSink(sink?: (unitId: string | undefined, spellName: string | undefined) => void): void {
        this.spellIntentSink = sink;
        this.m_scene?.setSpellIntentSink(sink);
    }
    public SetOpponentSpellIntent(intent?: { unitId: string; spellName: string }): void {
        this.m_scene?.setOpponentSpellIntent(intent);
    }
    public SetPremiumTurnPreview(turn?: PremiumTurnPreview): void {
        this.m_scene?.setPremiumTurnPreview(turn);
    }
    public SetPremiumSandboxGuidance(enabled: boolean): void {
        this.premiumSandboxGuidanceEnabled = enabled;
        this.m_scene?.setPremiumSandboxGuidance(enabled);
    }
    public GetSandboxCarryOver():
        { gridType: number; army: { unitName: string; cells: { x: number; y: number }[] }[] } | undefined {
        if (!this.m_scene || this.started) {
            return undefined;
        }
        return { gridType: this.m_scene.getGridType(), army: this.m_scene.getPlacedArmyExport(TeamVals.LEFT) };
    }
    public GetCurrentDamageStatistics(): IDamageStatistic[] {
        return structuredClone(this.m_scene?.getDamageStatisics() ?? []);
    }
    public BeginBarrelPlacement(team: TeamType, index: number): boolean {
        return this.m_scene?.beginBarrelPlacement(team, index) ?? false;
    }
    public GetBarrelPlacementIndex(team: TeamType): number | undefined {
        return this.m_scene?.getBarrelPlacementIndex(team);
    }
    public CancelBarrelPlacement(): void {
        this.m_scene?.cancelBarrelPlacement();
    }
    public RemovePlacedBarrel(team: TeamType, index: number): boolean {
        return this.m_scene?.removePlacedBarrel(team, index) ?? false;
    }
    public GetBarrelPlacementState(team: TeamType): { index: number; cell: { x: number; y: number } }[] {
        return this.m_scene?.getBarrelPlacementState(team) ?? [];
    }
    public GetPossibleSynergies(): Map<TeamType, SynergyWithLevel[]> {
        return new Map(this.m_scene?.sc_possibleSynergiesPerTeam ?? []);
    }
}

export const PixiManagerContext = createContext(new PixiGameManager());
export const usePixiManager = () => useContext(PixiManagerContext);
