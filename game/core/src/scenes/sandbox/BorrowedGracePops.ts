import type { FlagOverlayAttach } from "./FlagOverlayLayout";
import { overheadEffectElapsedMs } from "../../settings/statusEffectTiming";
import { Assets, Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";
import { animationAtlases } from "../../generated/animation_atlases";
import { images } from "../../imageAssets";
import { BORROWED_GRACE_HALO as HALO } from "./borrowedGraceTransfers";

type Anchor = Readonly<{ x: number; y: number }>;
const atlasUrl = images.vfx_borrowed_grace_pop_atlas;
const meta = animationAtlases["Vfx Borrowed Grace"].pop;
const AUTHORED_REVEAL_MS = 1000;
const LIFE_MS = 2000;
let leases = 0;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** The enemy's hand finishes before the actual stolen buff appears above the monk. */
export function borrowedGracePose(age: number) {
    let end = 0;
    const frame = meta.frameDurationsMs!.findIndex((duration) => {
        end += duration;
        return Math.max(0, age) < end;
    });
    const revealAge = age - AUTHORED_REVEAL_MS;
    const haloProgress = clamp(revealAge / (AUTHORED_REVEAL_MS * HALO.duration));
    return {
        frame,
        reveal: age >= AUTHORED_REVEAL_MS,
        iconAlpha: clamp(revealAge / 120) * clamp((LIFE_MS - age) / 240),
        iconScale: 0.9 + 0.1 * clamp(revealAge / 160),
        haloAlpha: clamp(haloProgress / HALO.fadeIn) * (1 - haloProgress) ** 2,
        haloRadius: HALO.startRadius + (HALO.endRadius - HALO.startRadius) * (1 - (1 - haloProgress) ** 3),
        finished: age >= LIFE_MS,
    };
}

export class BorrowedGracePops {
    private frames?: Texture[];
    private load?: Promise<Texture[] | undefined>;
    private generation = 0;
    private leased = false;
    private pops: {
        enemy: Container;
        monk: Container;
        hand: Sprite;
        icon?: Sprite;
        halo?: Graphics;
        from: Anchor;
        cell: number;
        started: number;
        source: () => Anchor | undefined;
        recipient: () => Anchor | undefined;
        onReveal?: () => void;
        revealed: boolean;
    }[] = [];
    public constructor(
        private readonly attach: FlagOverlayAttach,
        private readonly now: () => number = () => performance.now(),
    ) {}
    public get active(): boolean {
        return this.pops.length > 0;
    }
    private loadFrames(): Promise<Texture[] | undefined> {
        if (this.frames) return Promise.resolve(this.frames);
        if (this.load) return this.load;
        if (!this.leased) {
            this.leased = true;
            leases++;
        }
        const generation = this.generation;
        this.load = Assets.load<Texture>(atlasUrl).then(
            (atlas) => {
                if (generation !== this.generation) return undefined;
                this.frames = Array.from(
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
                return this.frames;
            },
            () => {
                if (generation === this.generation) this.load = undefined;
                return undefined;
            },
        );
        return this.load;
    }
    public async spawn(
        from: Anchor,
        cell: number,
        texture: Texture | Promise<Texture | undefined> | undefined,
        source: () => Anchor | undefined,
        recipient: () => Anchor | undefined,
        onReveal?: () => void,
    ): Promise<void> {
        if (!recipient()) return;
        const generation = this.generation;
        const started = this.now();
        const loading = this.loadFrames();
        const enemy = new Container(),
            monk = new Container();
        const hand = new Sprite(this.frames?.[0] ?? Texture.EMPTY);
        const icon = texture ? new Sprite(texture instanceof Texture ? texture : Texture.EMPTY) : undefined;
        const halo = icon ? new Graphics() : undefined;
        hand.anchor.set(0.5, 1);
        hand.width = hand.height = cell * 1.45 * 0.9;
        enemy.addChild(hand);
        if (icon && halo) {
            icon.anchor.set(0.5);
            monk.addChild(halo, icon);
            if (texture && !(texture instanceof Texture)) {
                void texture.then(
                    (loaded) => {
                        if (loaded && !icon.destroyed) icon.texture = loaded;
                    },
                    () => undefined,
                );
            }
        }
        this.attach(enemy, 5520, () => source() ?? from);
        this.attach(monk, 5520, recipient);
        this.pops.push({
            enemy,
            monk,
            hand,
            icon,
            halo,
            from,
            cell,
            started,
            source,
            recipient,
            onReveal,
            revealed: false,
        });
        this.update(0);
        await loading;
        if (generation === this.generation) this.update(0);
    }
    public update(_dt: number): void {
        for (let i = this.pops.length - 1; i >= 0; i--) {
            const pop = this.pops[i];
            // The donor's hand and the receipt each use one shared overhead cue.
            const age = overheadEffectElapsedMs(this.now() - pop.started, AUTHORED_REVEAL_MS),
                pose = borrowedGracePose(age);
            const to = pop.recipient();
            if (to && pose.reveal && !pop.revealed) {
                pop.revealed = true;
                pop.onReveal?.();
            }
            if (pose.finished || !to || (pose.reveal && !pop.icon)) {
                pop.enemy.destroy({ children: true });
                pop.monk.destroy({ children: true });
                this.pops.splice(i, 1);
                continue;
            }
            // Preserve the victim's last flag position if it dies or a snapshot rebuild removes it.
            pop.from = pop.source() ?? pop.from;
            pop.enemy.position.set(pop.from.x, pop.from.y + pop.cell * 0.07);
            pop.monk.position.set(to.x, to.y + pop.cell * 0.72);
            pop.enemy.visible = !pose.reveal;
            pop.monk.visible = pose.reveal;
            if (pose.frame >= 0 && this.frames) pop.hand.texture = this.frames[pose.frame];
            if (pop.halo) {
                pop.halo.clear();
                if (pose.haloAlpha > 0) {
                    pop.halo
                        .circle(0, 0, pop.cell * (pose.haloRadius + HALO.spread))
                        .stroke({ color: HALO.green, width: pop.cell * HALO.stroke * 2, alpha: pose.haloAlpha * 0.45 })
                        .circle(0, 0, pop.cell * pose.haloRadius)
                        .stroke({ color: HALO.gold, width: pop.cell * HALO.stroke, alpha: pose.haloAlpha });
                }
            }
            if (pop.icon) {
                pop.icon.alpha = pose.iconAlpha;
                pop.icon.width = pop.icon.height = pop.cell * 0.65 * pose.iconScale;
            }
            for (const root of [pop.enemy, pop.monk]) {
                const transform = root.parent?.getGlobalTransform();
                root.scale.set(
                    1,
                    transform
                        ? -Math.hypot(transform.a, transform.b) / Math.max(0.001, Math.hypot(transform.c, transform.d))
                        : -1,
                );
            }
        }
    }
    public clear(): void {
        this.generation++;
        for (const pop of this.pops) {
            pop.enemy.destroy({ children: true });
            pop.monk.destroy({ children: true });
        }
        this.pops.length = 0;
        for (const frame of this.frames ?? []) frame.destroy();
        this.frames = undefined;
        this.load = undefined;
        if (this.leased) {
            this.leased = false;
            leases--;
            queueMicrotask(() => {
                if (leases === 0) void Assets.unload(atlasUrl).catch(() => undefined);
            });
        }
    }
}
