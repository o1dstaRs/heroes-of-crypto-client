import { Assets, Rectangle, Sprite, Texture } from "pixi.js";
import { images } from "../../imageAssets";
import { animationAtlases } from "../../generated/animation_atlases";
import type { RenderableUnit } from "../RenderableUnit";

const hatchAssets = {
    spider: { url: images.vfx_arachna_infest_spider_hatch_atlas, unit: "Vfx Arachna Infest Spider" },
    queen: { url: images.vfx_arachna_infest_queen_hatch_atlas, unit: "Vfx Arachna Infest Queen" },
} as const;
type HatchKind = keyof typeof hatchAssets;
export const INFEST_HATCH_SPEED = 1.35;
/** Authored length of one hatch cel, before the speed-up. */
export const INFEST_HATCH_FRAME_MS = 150;
export const INFEST_HATCH_DURATION_MS = 2250 / INFEST_HATCH_SPEED;
// Cels have 128px transparent padding around the 768px idle coordinate system.
// Padding protects unfolding legs; it must not shrink the figure to fit the atlas cell.
export const INFEST_REFERENCE_CANVAS = 768;
// Complete connected poses: top/front opening, crawl out, plant rear feet, settle.
// The final three cels use the canonical figure; hand off without any reveal mask or crossfade.
export const INFEST_BODY_HANDOFF_FRAME = 13;
/** A generic shatter gets this corpse beat before the hatch; a custom death plays out first, up to the wait cap. */
export const INFEST_CORPSE_BEAT_MS = 550;
export const INFEST_CORPSE_WAIT_MS = 6000;
/** Authored milliseconds over which the first cel fades in. */
export const INFEST_HATCH_FADE_IN_MS = 120;
export function isInfestHatchSummon(event: { sourceAbility?: string; unitName: string; merged: boolean }): boolean {
    return (
        event.sourceAbility === "Infest" &&
        !event.merged &&
        (event.unitName === "Arachna Spider" || event.unitName === "Arachna Queen")
    );
}
const hatchKindOf = (unitName: string): HatchKind => (unitName === "Arachna Queen" ? "queen" : "spider");
// Just in front of the hatching body in its own depth slot, so creatures standing nearer the viewer still
// cover the cels. On the world root at 4100 they drew over the whole units layer (which sits at 1000).
const HATCH_DEPTH_OFFSET = 0.5;
const leases: Record<HatchKind, number> = { spider: 0, queen: 0 };
export function infestHatchFrame(ageMs: number): number | undefined {
    return ageMs >= INFEST_HATCH_DURATION_MS
        ? undefined
        : Math.floor((Math.max(0, ageMs) * INFEST_HATCH_SPEED) / INFEST_HATCH_FRAME_MS);
}
/** Holds only the visual body; the authoritative summoned unit keeps its real id, stats and cells. */
export class InfestHatchPops {
    private frames = new Map<HatchKind, Texture[]>();
    private loads = new Map<HatchKind, Promise<Texture[] | undefined>>();
    private generation = 0;
    private leased = new Set<HatchKind>();
    private pops: {
        id: string;
        kind: HatchKind;
        resolve: () => RenderableUnit | undefined;
        corpseFinished: () => boolean;
        queuedAt: number;
        started?: number;
        sprite?: Sprite;
        registration?: { x: number; y: number; scaleX: number; scaleY: number };
        initialPosition: { x: number; y: number };
    }[] = [];
    public constructor(
        private readonly attach: (sprite: Sprite, z: number) => void,
        private readonly now: () => number = () => performance.now(),
    ) {}
    public get active(): boolean {
        return this.pops.length > 0;
    }
    private loadFrames(kind: HatchKind): Promise<Texture[] | undefined> {
        const frames = this.frames.get(kind),
            pending = this.loads.get(kind);
        if (frames) return Promise.resolve(frames);
        if (pending) return pending;
        const generation = this.generation;
        if (!this.leased.has(kind)) {
            this.leased.add(kind);
            leases[kind]++;
        }
        const load = Assets.load<Texture>(hatchAssets[kind].url).then(
            (atlas) => {
                if (generation !== this.generation) return undefined;
                const meta = animationAtlases[hatchAssets[kind].unit].hatch;
                const frames = Array.from(
                    { length: meta.frameCount },
                    (_, i) =>
                        new Texture({
                            source: atlas.source,
                            frame: new Rectangle(
                                (i % meta.layout.cols) * meta.frameWidth,
                                Math.floor(i / meta.layout.cols) * meta.frameHeight,
                                meta.frameWidth,
                                meta.frameHeight,
                            ),
                        }),
                );
                this.frames.set(kind, frames);
                return frames;
            },
            () => {
                if (generation === this.generation) this.clear();
                return undefined;
            },
        );
        this.loads.set(kind, load);
        return load;
    }
    /**
     * Start downloading a hatch's cels before its summon is shown. The body stays hidden from spawn until the cels
     * stand in for it, so cels fetched only at spawn left a fresh spider invisible for the whole 3 MB download.
     */
    public prepare(unitName: string): Promise<Texture[] | undefined> {
        return this.loadFrames(hatchKindOf(unitName));
    }
    public spawn(id: string, resolve: () => RenderableUnit | undefined, corpseFinished: () => boolean): void {
        if (this.pops.some((p) => p.id === id)) return;
        const unit = resolve();
        if (!unit || unit.isDead()) return;
        unit.setVisualVisible(false);
        const kind = hatchKindOf(unit.getName());
        this.pops.push({
            id,
            kind,
            resolve,
            corpseFinished,
            queuedAt: this.now(),
            initialPosition: { ...unit.getPosition() },
        });
        void this.loadFrames(kind);
    }
    public update(_dt: number): void {
        const now = this.now();
        for (let i = this.pops.length - 1; i >= 0; i--) {
            const p = this.pops[i],
                unit = p.resolve();
            const moved =
                unit &&
                Math.hypot(unit.getPosition().x - p.initialPosition.x, unit.getPosition().y - p.initialPosition.y) > 1;
            // Do not leave a newly selected/moving body hidden while the visual catch-up plays.
            if (!unit || unit.isDead() || moved || now - p.queuedAt > 12000) {
                if (unit) {
                    if (!unit.isDead()) unit.setVisualVisible(true);
                }
                p.sprite?.destroy();
                this.pops.splice(i, 1);
                continue;
            }
            unit.setVisualVisible(false);
            const frames = this.frames.get(p.kind);
            if (!frames) continue;
            if (p.started === undefined) {
                // Custom death cels finish first; generic shatter gets a short corpse beat.
                const waited = now - p.queuedAt;
                if (waited < INFEST_CORPSE_BEAT_MS || (!p.corpseFinished() && waited < INFEST_CORPSE_WAIT_MS)) continue;
                p.started = now;
            }
            // A cel torn down with the board (scene replacement destroys the units layer's children) is redrawn.
            if (p.sprite?.destroyed) p.sprite = undefined;
            const frame = infestHatchFrame(now - p.started);
            if (frame === undefined) {
                unit.setVisualVisible(true);
                p.sprite?.destroy();
                this.pops.splice(i, 1);
                continue;
            }
            if (frame >= INFEST_BODY_HANDOFF_FRAME) {
                unit.setVisualVisible(true);
                p.sprite?.destroy();
                p.sprite = undefined;
                continue;
            }
            // Register once. The hidden unit can still update its idle texture/anchor or be
            // rehydrated; those changes must not reposition or resize the authored hatch cels.
            if (!p.registration) {
                const info = unit.getShatterInfo();
                if (!info) continue;
                p.registration = {
                    x: info.x,
                    y: info.y,
                    scaleX: (info.scaleX * info.texture.width) / INFEST_REFERENCE_CANVAS,
                    scaleY: (info.scaleY * info.texture.height) / INFEST_REFERENCE_CANVAS,
                };
            }
            // Created only once it has a registration: a cel attached before one existed stood at the world
            // origin at full atlas scale, a 1024 px frame at the bottom centre of the board.
            const depth = unit.getVisualDepth?.();
            if (!p.sprite) {
                p.sprite = new Sprite(frames[frame]);
                p.sprite.anchor.set(0.5);
                if (depth) depth.container.addChild(p.sprite);
                else this.attach(p.sprite, 4100);
            }
            if (depth && p.sprite.parent === depth.container) p.sprite.zIndex = depth.zIndex + HATCH_DEPTH_OFFSET;
            const registration = p.registration;
            p.sprite.texture = frames[frame];
            p.sprite.position.set(registration.x, registration.y);
            p.sprite.scale.set(registration.scaleX, registration.scaleY);
            p.sprite.alpha = Math.min(1, ((now - p.started) * INFEST_HATCH_SPEED) / INFEST_HATCH_FADE_IN_MS);
        }
    }
    public clear(): void {
        this.generation++;
        for (const p of this.pops) {
            const unit = p.resolve();
            if (unit) {
                if (!unit.isDead()) unit.setVisualVisible(true);
            }
            p.sprite?.destroy();
        }
        this.pops.length = 0;
        for (const frames of this.frames.values()) for (const frame of frames) frame.destroy();
        this.frames.clear();
        this.loads.clear();
        for (const kind of this.leased) {
            leases[kind]--;
            queueMicrotask(() => {
                if (leases[kind] === 0) void Assets.unload(hatchAssets[kind].url).catch(() => undefined);
            });
        }
        this.leased.clear();
    }
}
