import { UPDATE_PRIORITY } from "pixi.js";
// game/core/src/pixi/PixiApp.ts
// Side-effect import: patches PIXI's renderer to use eval-free polyfills for shader/UBO
// codegen, so it works under a CSP without 'unsafe-eval'. MUST run before Application.init().
import "pixi.js/unsafe-eval";
// Before any effect builds a program: shader text must not depend on the order effects first appear.
import "./stableShaderNames";
import { Application, Container, Ticker } from "pixi.js";
import { releaseIdlePixiTextures } from "./releaseIdlePixiTextures";

import { boardFitVerticalShift } from "./boardFit";
import { FramePacer, paceTicker } from "./framePacer";
import { ShaderWarmer } from "./shaderWarmup";
import { isBoardMirrored, subscribeBoardMirror } from "./boardMirror";
import { renderWithFilterRecovery } from "./recoverInterruptedFilters";
import { renderResolutionForViewport, renderTexturePoolBucket, shouldUseRenderAntialias } from "./renderResolution";
import { ensureCanvasContextUsable, recordContextAboutToBeLost } from "./webglContextGuard";
import { MAX_FPS } from "../statics";
import type { TouchBoardView } from "./TouchBoardInput";
import { getTouchGameRotation, pointInGameElement } from "../viewport/gameViewport";
import { touchViewStageTransform } from "./touchView";

/** The warm-up waits for the game's own start-up downloads and first draws. */
const SHADER_WARMUP_DELAY_MS = 1500;

export class PixiApp {
    private app!: Application;
    private stage!: Container;
    private ticker!: Ticker;
    private readonly framePacer = new FramePacer(MAX_FPS);
    private shaderWarmer?: ShaderWarmer;
    private camera!: Container;
    private worldRoot!: Container;
    private cursorOverlayRoot!: Container;
    private backgroundContainer!: Container;
    private terrainContainer!: Container;
    private unitsContainer!: Container;
    private effectsContainer!: Container;
    private uiContainer!: Container;
    private renderTexturePoolBucket?: readonly [number, number];
    private destroyed = false;
    public constructor() {}
    public async init(canvas: HTMLCanvasElement, width = 2048, height = 2048): Promise<void> {
        // Never hand pixi a canvas whose WebGL context a previous PixiApp.destroy() force-lost:
        // pixi would adopt the same, permanently-lost context and spin forever inside
        // checkMaxIfStatementsInShader — a total main-thread freeze (nightly QA #3's P0), not an
        // error. Restores the context when possible; throws (recoverable) when it can't.
        await ensureCanvasContextUsable(canvas);

        // Preserve 2x on ordinary Retina layouts, but cap the complete backing store at 1440p pixels.
        // Full-screen filters allocate buffers at this size too, so pixel area—not DPR alone—is the
        // reliable bound for GPU memory on large/high-DPI displays.
        const DPR = renderResolutionForViewport(width, height, window.devicePixelRatio);

        this.app = new Application();
        await this.app.init({
            canvas,
            width,
            height,
            resolution: DPR,
            antialias: shouldUseRenderAntialias(DPR, width, height),
            // Fire refraction samples the already-rendered battlefield behind the plume.
            useBackBuffer: true,
            background: 0x000000,
            // pixi 8.22 restores Tab-activates-accessibility as the default. The game's Tab belongs to
            // the surrounding React UI (sidebar, dialogs, match controls), and an unprompted accessible
            // layer over the canvas steals the key; keep the pre-8.14 behaviour the game shipped with.
            accessibilityOptions: { activateOnTab: false },
        });
        this.renderTexturePoolBucket = renderTexturePoolBucket(width, height, DPR);
        this.mapPointerThroughQuarterTurn();
        // Dev-only handle for headless probes (walk the stage after a render error); never set in builds.
        if (import.meta.env.DEV) {
            (globalThis as { __hocPixiApp?: Application }).__hocPixiApp = this.app;
        }

        // --- World containers ---
        this.camera = new Container(); // we pan/zoom this one
        this.worldRoot = new Container(); // we flip Y here ONCE to get y-up
        this.worldRoot.scale.set(1, -1); // flip once so world coords are y-up
        this.cursorOverlayRoot = new Container();
        this.cursorOverlayRoot.scale.set(1, -1);

        // Layers go under worldRoot (so they inherit y-up + camera transforms)
        this.backgroundContainer = new Container();
        this.terrainContainer = new Container();
        this.unitsContainer = new Container();
        this.effectsContainer = new Container();
        this.worldRoot.addChild(
            this.backgroundContainer,
            this.terrainContainer,
            this.unitsContainer,
            this.effectsContainer,
        );

        // Screen-space UI (no camera / no y-flip)
        this.uiContainer = new Container();

        // Stage wiring
        this.stage = this.app.stage;
        // Keep pointer-like battlefield markers in a sibling rendered after the entire world. A very
        // large zIndex inside worldRoot is still part of the world's depth sort and can be obscured by
        // later composite layers; sibling order makes the foreground guarantee structural.
        this.camera.addChild(this.worldRoot, this.cursorOverlayRoot);
        this.boardRoot = new Container();
        // The floor painting and its lights sit below the camera by zIndex (DungeonVisuals).
        this.boardRoot.sortableChildren = true;
        this.boardRoot.addChild(this.camera);
        this.stage.addChild(this.boardRoot, this.uiContainer);
        this.unsubscribeBoardMirror = subscribeBoardMirror(() => this.applyBoardMirror());
        this.applyBoardMirror();

        this.ticker = this.app.ticker;
        // The simulation advances at MAX_FPS too. ProMotion/high-refresh displays otherwise make Pixi
        // draw the same state two or more times and run every filter again for no visible game update.
        // The pacer draws one frame per simulation step; Pixi's own maxFPS limiter drops refreshes.
        paceTicker(this.ticker, this.framePacer);
        this.installGuardedRender();
        this.startShaderWarmup();

        // Default camera: center world and fit bounds once caller sets zoom
        this.setupRendering(width, height);
    }
    /**
     * Compiles the game's recorded shaders in the background, so a creature's first aura or attack and the first
     * spell do not stall on the driver (src/pixi/shaderWarmup.ts). The list loads after the game has started.
     */
    private startShaderWarmup(): void {
        const warmer = ShaderWarmer.create((this.app.renderer as { gl?: WebGL2RenderingContext }).gl);
        if (!warmer) return;
        this.shaderWarmer = warmer;
        this.ticker.add(this.stepShaderWarmup, undefined, UPDATE_PRIORITY.UTILITY);
        setTimeout(() => {
            if (this.shaderWarmer !== warmer) return;
            import("./shaderWarmupManifest.json").then(
                ({ default: manifest }) => {
                    if (this.shaderWarmer === warmer) warmer.enqueue(manifest.programs);
                },
                // An old tab after a deploy may not find the chunk; its shaders compile on first use as before.
                () => undefined,
            );
        }, SHADER_WARMUP_DELAY_MS);
    }
    private readonly stepShaderWarmup = (): void => this.shaderWarmer?.step();
    /** Pixi's own pointer events (the units overlay's scroll bar and hover) map a screen point through the canvas's
     *  on-screen box, which an upright touch page's quarter turn swaps (viewport/gameViewport.ts). */
    private mapPointerThroughQuarterTurn(): void {
        const events = this.app.renderer.events;
        const mapPositionToPoint = events.mapPositionToPoint.bind(events);
        events.mapPositionToPoint = (point, x, y) => {
            const rotation = getTouchGameRotation();
            const canvas = this.app.canvas as HTMLCanvasElement;
            if (!rotation || !canvas.isConnected) return mapPositionToPoint(point, x, y);
            const mapped = pointInGameElement(
                x,
                y,
                canvas.getBoundingClientRect(),
                canvas.width / events.resolution,
                canvas.height / events.resolution,
                rotation,
            );
            point.x = mapped.x;
            point.y = mapped.y;
        };
    }
    private setupRendering(width: number, height: number): void {
        const c = this.app.canvas as HTMLCanvasElement;
        c.style.position = "absolute";
        c.style.display = "block";
        c.style.width = `${width}px`;
        c.style.height = `${height}px`;
    }
    public getApplication(): Application {
        return this.app;
    }
    public getStage(): Container {
        return this.stage;
    }
    /** The game clock in milliseconds: the drawn frame's display time, moved in whole simulation steps. */
    public getFrameClockMs(): number {
        return this.framePacer.clock;
    }
    public getTicker(): Ticker {
        return this.ticker;
    }
    public getUIContainer(): Container {
        return this.uiContainer;
    }
    public getCamera(): Container {
        return this.camera;
    }
    public getWorldRoot(): Container {
        return this.worldRoot;
    }
    public getCursorOverlayRoot(): Container {
        return this.cursorOverlayRoot;
    }
    public getBackgroundContainer(): Container {
        return this.backgroundContainer;
    }
    public getTerrainContainer(): Container {
        return this.terrainContainer;
    }
    public getUnitsContainer(): Container {
        return this.unitsContainer;
    }
    public getEffectsContainer(): Container {
        return this.effectsContainer;
    }
    public resize(width = 2048, height = 2048): void {
        const DPR = renderResolutionForViewport(width, height, window.devicePixelRatio);
        const nextPoolBucket = renderTexturePoolBucket(width, height, DPR);
        const previousPoolBucket = this.renderTexturePoolBucket;
        if (
            previousPoolBucket &&
            (previousPoolBucket[0] !== nextPoolBucket[0] || previousPoolBucket[1] !== nextPoolBucket[1])
        ) {
            // Pixi's global filter pool otherwise retains the previous full-screen buffers forever. This
            // runs between animation frames and only at a physical power-of-two boundary, avoiding churn
            // during the many small resize events emitted while a window is dragged.
            releaseIdlePixiTextures(this.app.renderer);
        }
        this.renderTexturePoolBucket = nextPoolBucket;
        // Sandbox installs its camera-wide cinematic pass at the renderer resolution that existed when
        // the scene was created. If a player later enters fullscreen, the canvas cap may lower DPR while
        // that numeric filter resolution stays at (typically) 2x, silently recreating a multi-4K temporary
        // target around the 1440p canvas. Treat display-matched camera filters as inherited from now on so
        // they follow every capped resize; deliberately lower-resolution filters remain untouched.
        const previousResolution = this.app.renderer.resolution;
        for (const filter of this.camera?.filters ?? []) {
            if (filter.resolution === previousResolution) filter.resolution = "inherit";
        }
        this.app.renderer.resolution = DPR;
        this.app.renderer.resize(width, height);
        const c = this.app.canvas as HTMLCanvasElement;
        c.style.width = `${width}px`;
        c.style.height = `${height}px`;
        // A touch zoom is centred on the canvas, whose centre just moved.
        this.applyTouchView();
        // A mirrored board turns about the centre of the screen, which just moved.
        this.applyBoardMirror();
    }
    public destroy(): void {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.unsubscribeBoardMirror?.();
        this.unsubscribeBoardMirror = undefined;
        this.ticker?.stop();
        this.shaderWarmer?.dispose();
        this.shaderWarmer = undefined;
        // Filter render targets live in Pixi's process-wide pool, outside Application ownership. Clear
        // the idle pool before losing this renderer so a later game mount cannot retain buffers from the
        // previous WebGL context (including a former fullscreen bucket).
        releaseIdlePixiTextures(this.app?.renderer);
        // pixi's GlContextSystem.destroy() (run inside app.destroy below) unconditionally calls
        // WEBGL_lose_context.loseContext(), permanently disabling this canvas's WebGL context.
        // Record the context + restore handle FIRST, so a later PixiApp.init() against the same
        // canvas can restore it (or fail loudly) instead of freezing the tab in pixi's context
        // re-init loop. Recorded before the destroy because pixi nulls its renderer refs during it.
        try {
            const renderer = this.app?.renderer as
                | {
                      gl?: WebGLRenderingContext & {
                          getExtension(name: "WEBGL_lose_context"): WEBGL_lose_context | null;
                      };
                  }
                | undefined;
            const canvas = this.app?.canvas;
            if (renderer?.gl && canvas) {
                recordContextAboutToBeLost(canvas, renderer.gl, renderer.gl.getExtension("WEBGL_lose_context"));
            }
        } catch {
            // Never let diagnostics-keeping block the teardown itself.
        }
        try {
            this.app?.destroy(true, {
                children: true,
                // Textures are owned by Pixi's global Assets cache. Destroying them here leaves the
                // resolver/cache believing bundles are loaded while their texture sources are gone,
                // which can strand later scene mounts on the loading screen.
                texture: false,
                textureSource: false,
                context: true,
            });
        } catch (err) {
            console.warn("Pixi app destroy skipped after partial teardown", err);
        }
        releaseIdlePixiTextures();
    }
    public setCameraPosition(cx: number, cy: number): void {
        if (!this.app?.renderer || !this.camera) {
            return;
        }
        const zoomX = this.camera.scale.x || 1;
        const zoomY = this.camera.scale.y || 1;
        const { width: W, height: H } = this.app.renderer;
        // X and Y deliberately use different scales: columns consume the space freed by narrower sidebars,
        // while rows are 13% shorter. The backdrop applies the same dimensions and vertical offset.
        this.camera.position.set(W / 2 - zoomX * cx, H / 2 + zoomY * cy - boardFitVerticalShift(W, H));
    }
    public setCameraZoom(zoom: number): void {
        this.setCameraScale(zoom, zoom);
    }
    public setCameraScale(zoomX: number, zoomY: number): void {
        if (!this.app?.renderer || !this.camera) {
            return;
        }
        const { x, y } = this.getCameraPosition(); // current world center
        this.camera.scale.set(zoomX, zoomY);
        this.setCameraPosition(x, y); // keep same center after zoom
    }
    public getCameraPosition(): { x: number; y: number } {
        if (!this.app?.renderer || !this.camera) {
            return { x: 0, y: 0 };
        }
        const zoomX = this.camera.scale.x || 1;
        const zoomY = this.camera.scale.y || 1;
        const { width: W, height: H } = this.app.renderer;
        // invert formulas:
        // cx = (W/2 - pos.x) / zoomX
        // cy = (pos.y - H/2 + verticalShift) / zoomY
        return {
            x: (W / 2 - this.camera.position.x) / zoomX,
            y: (this.camera.position.y - H / 2 + boardFitVerticalShift(W, H)) / zoomY,
        };
    }
    public getCameraZoom(): number {
        // Camera may be absent before init completes or after teardown (e.g. a stale mouse-move
        // listener firing across an HMR reload); the sibling camera methods guard the same way.
        return this.camera?.scale.x || 1;
    }
    /** The touch pinch/pan, drawn by the renderer so a zoomed board stays sharp (pixi/touchView.ts). */
    public setTouchView(view: TouchBoardView): void {
        this.touchView = { zoom: view.zoom, x: view.x, y: view.y };
        this.applyTouchView();
    }
    private touchView: TouchBoardView = { zoom: 1, x: 0, y: 0 };
    private applyTouchView(): void {
        if (!this.app?.renderer || !this.stage) return;
        const { width, height } = this.app.renderer.screen;
        const { scale, x, y } = touchViewStageTransform(this.touchView, width, height);
        this.stage.scale.set(scale);
        this.stage.position.set(x, y);
    }
    public screenToWorld(screenX: number, screenY: number) {
        // Undo the touch zoom first: the stage carries it, and every layer below sees stage coordinates.
        const stageScale = this.stage?.scale.x || 1;
        const sx = this.stage ? (screenX - this.stage.x) / stageScale : screenX;
        const sy = this.stage ? (screenY - this.stage.y) / stageScale : screenY;
        if (!this.camera) {
            return { x: sx, y: sy };
        }
        const zoomX = this.camera.scale.x || 1;
        const zoomY = this.camera.scale.y || 1;
        // Undo the board root first: on a mirrored board a click on the left of the screen lands on the
        // right of the world, which is where the unit drawn under the pointer actually stands.
        const boardX = this.boardRoot ? (sx - this.boardRoot.x) / (this.boardRoot.scale.x || 1) : sx;
        return {
            x: (boardX - this.camera.position.x) / zoomX,
            y: (this.camera.position.y - sy) / zoomY, // note the minus
        };
    }
    public worldToScreen(wx: number, wy: number) {
        if (!this.camera) {
            return { x: wx, y: wy };
        }
        const zoomX = this.camera.scale.x || 1;
        const zoomY = this.camera.scale.y || 1;
        const boardX = this.camera.position.x + wx * zoomX;
        const stageX = this.boardRoot ? this.boardRoot.x + this.boardRoot.scale.x * boardX : boardX;
        const stageY = this.camera.position.y - wy * zoomY; // note the minus
        const stageScale = this.stage?.scale.x || 1;
        return {
            x: (this.stage?.x ?? 0) + stageScale * stageX,
            y: (this.stage?.y ?? 0) + stageScale * stageY,
        };
    }
    public render(): void {
        /* no-op hook */
    }
    private boardRoot!: Container;
    private unsubscribeBoardMirror?: () => void;
    private installGuardedRender(): void {
        // Pixi registers `app.render` on the ticker at LOW priority (TickerPlugin). A single destroyed
        // texture reaching a bind — an async Assets.unload racing a sprite that still holds a derived
        // frame (pager page, atlas frame, leased texture) — throws inside renderer.render with
        // "Cannot read properties of null (reading 'addressModeU')" and, uncaught, kills EVERY
        // subsequent frame: the canvas goes permanently blank. Re-register the same call behind a
        // guard so one bad texture only skips the visual frame; the simulation keeps running and
        // rendering resumes once the emitter is gone (texture re-resolved, scene rebuilt).
        const app = this.app;
        app.ticker.remove(app.render, app);
        const render = () => app.render();
        let renderFailures = 0;
        app.ticker.add(
            () => {
                try {
                    renderWithFilterRecovery(app.renderer, render);
                    renderFailures = 0;
                } catch (error) {
                    renderFailures += 1;
                    if (renderFailures === 1 || renderFailures % 600 === 0) {
                        console.error("[PixiApp] render failed; skipping frame and continuing", error);
                    }
                }
            },
            undefined,
            UPDATE_PRIORITY.LOW,
        );
    }
    public getBoardRoot(): Container {
        return this.boardRoot;
    }
    private applyBoardMirror(): void {
        if (!this.boardRoot || !this.app?.renderer) {
            return;
        }
        const mirrored = isBoardMirrored();
        this.boardRoot.scale.x = mirrored ? -1 : 1;
        this.boardRoot.x = mirrored ? this.app.renderer.width : 0;
    }
}
