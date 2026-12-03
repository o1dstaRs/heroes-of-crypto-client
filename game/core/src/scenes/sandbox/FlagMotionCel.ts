import { Container, Graphics, Rectangle, Sprite, type Texture } from "pixi.js";

import { OVERHEAD_EFFECT_DURATION_MS } from "../../settings/statusEffectTiming";

export const FLAG_MOTION_WIDTH = 200;
export const FLAG_MOTION_HEIGHT_RATIO = 0.8;
export const FLAG_MOTIONS = {
    stun: { durationMs: 2950, stillAtMs: 800, captionIn: [250, 540], captionOut: [2580, 2930] },
    triumphant_roar: {
        durationMs: OVERHEAD_EFFECT_DURATION_MS,
        stillAtMs: 350,
        captionIn: [70, 210],
        captionOut: [970, OVERHEAD_EFFECT_DURATION_MS],
    },
} as const;

export type FlagMotionKind = keyof typeof FLAG_MOTIONS;

export function isFlagMotionKind(kind: string): kind is FlagMotionKind {
    return kind === "stun" || kind === "triumphant_roar";
}

const TAU = Math.PI * 2;

function ease(start: number, end: number, age: number): number {
    const t = Math.max(0, Math.min(1, (age - start) / (end - start)));
    return t * t * (3 - 2 * t);
}

function traceArc(
    art: Graphics,
    rx: number,
    ry: number,
    tilt: number,
    start: number,
    end: number,
    segments: number,
): Graphics {
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    for (let i = 0; i <= segments; i++) {
        const phase = start + ((end - start) * i) / segments;
        const u = rx * Math.cos(phase);
        const v = ry * Math.sin(phase);
        const x = u * cos - v * sin;
        const y = u * sin + v * cos;
        if (i === 0) art.moveTo(x, y);
        else art.lineTo(x, y);
    }
    return art;
}

function dazedStar(): Graphics {
    const art = new Graphics();
    const outline = Array.from({ length: 10 }, (_, i): [number, number] => {
        const angle = -Math.PI / 2 + (i * TAU) / 10;
        const radius = i % 2 === 0 ? 10 : 4.2;
        return [radius * Math.cos(angle), radius * Math.sin(angle)];
    });
    art.poly(outline.flatMap(([x, y]) => [x + 0.46, y + 0.92])).fill(0x542c10);
    const gold = [0xfff4be, 0xdeb054, 0xcf8a32, 0xffd376, 0xffd885, 0xc48022, 0x996019, 0xebad48, 0xffebaa, 0xbe7a2d];
    outline.forEach(([x, y], i) => {
        art.poly([-0.46, -0.7, x, y, ...outline[(i + 1) % outline.length]]).fill(gold[i]);
    });
    art.poly([...outline.flat(), ...outline[0]]).stroke({ color: 0xffdfa0, width: 0.46 });
    art.moveTo(...outline[0])
        .lineTo(-0.46, -0.7)
        .lineTo(...outline[4]);
    art.stroke({ color: 0xffedb1, width: 0.46 });
    art.circle(-0.35, -0.58, 0.58).fill(0xfff4ce);
    return art;
}

function dazedHalo(root: Container, maceFrame: Texture): (ageMs: number) => void {
    const tilt = -0.2;
    const haloY = 16;
    const blue = 0x84c0e5;
    const half = (start: number, end: number): Graphics => {
        const art = new Graphics();
        traceArc(art, 80, 34, tilt, start, end, 28).stroke({ color: blue, width: 6, alpha: 0.14 });
        traceArc(art, 80, 34, tilt, start, end, 28).stroke({ color: blue, width: 1.6 });
        art.position.y = haloY;
        return art;
    };
    const back = half(Math.PI, TAU);
    const front = half(0, Math.PI);
    const mace = new Sprite(maceFrame);
    mace.anchor.set(0.5);
    const stars = [dazedStar(), dazedStar(), dazedStar()];
    mace.zIndex = 2;
    front.zIndex = 3;
    root.sortableChildren = true;
    root.addChild(back, mace, front, ...stars);

    return (age) => {
        const seconds = age / 1000;
        const visibility = ease(80, 460, age) * (1 - ease(2350, FLAG_MOTIONS.stun.durationMs, age));
        back.alpha = visibility * 0.33;
        front.alpha = visibility * 0.56;

        const settle = ease(80, 520, age);
        mace.alpha = ease(0, 260, age) * (1 - ease(1500, 2240, age));
        mace.position.set(2 * Math.sin(seconds * 2.2), -7 + 17 * settle - 2.5 * Math.sin(seconds * 2.8));
        mace.width = mace.height = 119 + 2 * settle;
        mace.rotation = ((8 * settle - 7) * Math.PI) / 180;

        for (const [i, star] of stars.entries()) {
            const phase = -2.36 + (seconds * TAU) / 4.4 + (i * TAU) / 3;
            const depth = Math.sin(phase);
            const x = 80 * Math.cos(phase);
            const y = 34 * depth;
            star.position.set(x * Math.cos(tilt) - y * Math.sin(tilt), haloY + x * Math.sin(tilt) + y * Math.cos(tilt));
            star.scale.set((19 + 3.1 * depth) / 20);
            star.rotation = (-(5 + 8 * depth) * Math.PI) / 180;
            star.zIndex = depth < 0 ? 1 : 4;
            star.alpha = visibility * (depth < 0 ? 0.8 + 0.1 * depth : 0.92 + 0.08 * depth);
        }
    };
}

function triumphantRoar(root: Container): (ageMs: number) => void {
    const echoes = Array.from({ length: 3 }, () => {
        const wave = new Graphics();
        for (const center of [0, Math.PI]) {
            traceArc(wave, 68, 56, 0, center - 0.73, center + 0.73, 18).stroke({
                color: 0xffa928,
                width: 9,
                alpha: 0.17,
            });
            traceArc(wave, 68, 56, 0, center - 0.73, center + 0.73, 18).stroke({
                color: 0xffc260,
                width: 4,
                alpha: 0.65,
            });
            traceArc(wave, 68, 56, 0, center - 0.64, center + 0.64, 18).stroke({
                color: 0xffe5a0,
                width: 1.4,
            });
        }
        return wave;
    });
    const eye = new Graphics();
    const lid = [
        -38, 0, -29, -9, -16, -17, 0, -20, 16, -17, 29, -9, 38, 0, 29, 9, 16, 17, 0, 20, -16, 17, -29, 9, -38, 0,
    ];
    eye.poly(lid).fill({ color: 0x201104, alpha: 0.82 });
    eye.poly(lid).stroke({ color: 0xc67a25, width: 5, alpha: 0.37 });
    eye.poly(lid).stroke({ color: 0xffda86, width: 2 });
    eye.circle(0, 0, 13).fill(0x975217);
    eye.poly([0, -11, 8, 0, 0, 11, -8, 0]).fill(0xffc354);
    eye.poly([0, -9, 2, 0, 0, 9, -2, 0]).fill(0xfff6d0);
    eye.circle(-3, -6, 2).fill(0xfff6d0);
    root.addChild(...echoes, eye);

    return (age) => {
        for (const [i, wave] of echoes.entries()) {
            const elapsed = age - i * 130;
            const travel = Math.max(0, Math.min(1, elapsed / 1000));
            wave.scale.set(0.54 + 0.77 * travel);
            wave.alpha = ease(0, 95, elapsed) * (1 - ease(310, 990, elapsed));
        }
        eye.alpha = ease(0, 120, age) * (1 - ease(770, FLAG_MOTIONS.triumphant_roar.durationMs, age));
        eye.scale.set(0.78 + 0.34 * ease(0, 145, age) - 0.12 * ease(145, 360, age));
        eye.position.y = -5 * ease(20, 420, age);
    };
}

/** Shared by Pixi and the native display-list renderer. Coordinates are centred in the flag art slot. */
export class FlagMotionCel extends Container {
    public readonly durationMs: number;
    public captionOpacity = 0;
    public attackGain = 0;
    private readonly applyPose: (ageMs: number) => void;
    public constructor(
        private readonly kind: FlagMotionKind,
        size: number,
        maceFrame?: Texture,
    ) {
        super();
        const art = new Container();
        art.scale.set(size / FLAG_MOTION_WIDTH);
        this.addChild(art);
        const height = size * FLAG_MOTION_HEIGHT_RATIO;
        this.boundsArea = new Rectangle(-size / 2, -height / 2, size, height);
        this.durationMs = FLAG_MOTIONS[kind].durationMs;
        this.applyPose = kind === "stun" ? dazedHalo(art, maceFrame!) : triumphantRoar(art);
        this.setAge(0);
    }
    public setAge(ageMs: number, reducedMotion = false): void {
        const { stillAtMs, captionIn, captionOut } = FLAG_MOTIONS[this.kind];
        this.captionOpacity = ease(captionIn[0], captionIn[1], ageMs) * (1 - ease(captionOut[0], captionOut[1], ageMs));
        this.alpha = reducedMotion
            ? ease(0, 130, ageMs) * (1 - ease(this.durationMs - 260, this.durationMs, ageMs))
            : 1;
        this.applyPose(reducedMotion ? stillAtMs : ageMs);
    }
}
