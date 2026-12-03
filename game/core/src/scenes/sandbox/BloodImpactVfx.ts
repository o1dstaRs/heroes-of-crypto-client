import { type Container, Graphics } from "pixi.js";
import type { HoCMath } from "@heroesofcrypto/common";

export interface ISlashDrop {
    x: number;
    y: number;
    vx: number;
    vy: number; // world px/s; gravity pulls it down so the blood drips
    r: number;
    age: number;
    life: number;
}

export interface ISlash {
    container: Container;
    gfx: Graphics; // wound shape + drops, redrawn each frame
    poly: HoCMath.XY[]; // jagged wound outline (closed loop)
    centerline: HoCMath.XY[]; // deepest part of the cut (bright red streak)
    drops: ISlashDrop[]; // blood droplets that drip from the wound
    age: number; // seconds since spawn
    life: number; // total seconds (covers the wound flash + the longest drip)
    woundLife: number; // how long the wound mark itself stays before it has faded
}

/** One flung droplet of a directional blood spray (see spawnBloodSpray). */
interface IBloodSprayDrop {
    x: number;
    y: number;
    vx: number;
    vy: number; // world px/s; y-up world, so gravity SUBTRACTS (matches the death-debris convention)
    r: number;
    age: number; // negative = staggered, not yet released
    life: number;
}

export interface IBloodSpray {
    container: Container;
    gfx: Graphics; // mist + droplets, redrawn each frame
    drops: IBloodSprayDrop[];
    mist: HoCMath.XY; // the brief red puff right at the wound
    mistR: number;
    age: number;
    life: number;
}

const SLASH_WOUND_LIFE = 0.5; // seconds the gash itself stays before it has faded
export const SLASH_DROP_LIFE = 0.85; // a blood droplet's max life as it drips and fades
const SLASH_GRAVITY = 1000; // world px/s^2 pulling droplets down (the drip)
const SLASH_FILL = 0x8a0000; // blood-red wound fill
const SLASH_RIM = 0x300000; // near-black-red torn edge
const SLASH_CORE = 0xe00000; // bright red deepest part of the cut
export const SLASH_DROP = 0xa80000; // dripping blood droplets

// Tuning for the directional blood spray (chakram ricochets): droplets flung THE WAY THE BLOW WAS
// TRAVELLING as it struck, plus a brief red mist at the wound. Where the slash gash is the wound left
// ON the unit, the spray is the blood leaving it — together they mark "the disc cut through HERE".
// Droplets streak along their velocity so fast blood reads as spray, not confetti.
const BLOOD_SPRAY_LIFE = 0.7; // seconds the whole spray lives (longest droplet)
const BLOOD_SPRAY_DROPS = 13;
const BLOOD_SPRAY_CONE = 0.5; // half-angle (radians) of the fan around the strike direction
const BLOOD_SPRAY_SPEED_CELLS = 4.6; // fastest droplets, in cells/second
const BLOOD_SPRAY_GRAVITY = 900; // world px/s^2 pulling the spray down (y-up world: subtracted)
const BLOOD_MIST_LIFE = 0.24; // the red puff at the wound is gone before the droplets land

export function createSlash(container: Container, center: HoCMath.XY, cellSize: number): ISlash {
    const gfx = new Graphics();
    gfx.visible = false; // normal blend — blood, not glow
    container.addChild(gfx);

    const ang = Math.random() * Math.PI * 2; // random trajectory
    const len = cellSize * (1.1 + Math.random() * 0.6);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const px = -uy; // unit perpendicular to the cut
    const py = ux;
    const maxHalfW = cellSize * (0.14 + Math.random() * 0.07);
    const bow = (Math.random() - 0.5) * cellSize * 0.5; // one-sided curve so the cut isn't straight
    const N = 12;
    const top: HoCMath.XY[] = [];
    const bot: HoCMath.XY[] = [];
    const centerline: HoCMath.XY[] = [];
    for (let i = 0; i <= N; i++) {
        const t = i / N;
        const along = (t - 0.5) * len;
        const taper = Math.sin(Math.PI * t); // 0 at the ends, 1 in the middle → tapered gash
        // Jagged, asymmetric half-width so the edges look torn rather than drawn.
        const wTop = maxHalfW * taper * (0.55 + Math.random() * 0.7);
        const wBot = maxHalfW * taper * (0.55 + Math.random() * 0.7);
        const curve = bow * taper;
        const cx = center.x + ux * along + px * curve;
        const cy = center.y + uy * along + py * curve;
        centerline.push({ x: cx, y: cy });
        top.push({ x: cx + px * wTop, y: cy + py * wTop });
        bot.push({ x: cx - px * wBot, y: cy - py * wBot });
    }
    const poly: HoCMath.XY[] = [...top, ...bot.reverse()];

    // A few blood droplets along the gash, given a downward (gravity) velocity so they drip.
    const drops: ISlashDrop[] = [];
    const dropCount = 4 + Math.floor(Math.random() * 4);
    for (let d = 0; d < dropCount; d++) {
        const c = centerline[1 + Math.floor(Math.random() * (centerline.length - 2))];
        drops.push({
            x: c.x,
            y: c.y,
            vx: (Math.random() - 0.5) * cellSize * 0.6,
            vy: -(Math.random() * cellSize * 0.5), // small initial upward fleck before gravity wins
            r: cellSize * (0.04 + Math.random() * 0.05),
            age: -Math.random() * 0.08, // slight stagger
            life: SLASH_DROP_LIFE * (0.6 + Math.random() * 0.4),
        });
    }

    return {
        container,
        gfx,
        poly,
        centerline,
        drops,
        age: 0,
        life: Math.max(SLASH_WOUND_LIFE, SLASH_DROP_LIFE),
        woundLife: SLASH_WOUND_LIFE,
    };
}

export function advanceSlash(slash: ISlash, dt: number): boolean {
    slash.age += dt;
    if (slash.age >= slash.life) return false;
    const gfx = slash.gfx;
    gfx.clear();
    gfx.visible = true;

    // Wound: flash in fast, hold, then bleed out over its life.
    const wt = slash.age / slash.woundLife;
    const woundAlpha = slash.age >= slash.woundLife ? 0 : wt < 0.1 ? wt / 0.1 : 1 - (wt - 0.1) / 0.9;
    if (woundAlpha > 0.01 && slash.poly.length > 2) {
        gfx.moveTo(slash.poly[0].x, slash.poly[0].y);
        for (let p = 1; p < slash.poly.length; p++) {
            gfx.lineTo(slash.poly[p].x, slash.poly[p].y);
        }
        gfx.closePath();
        gfx.fill({ color: SLASH_FILL, alpha: 0.92 * woundAlpha });
        gfx.stroke({ width: 2, color: SLASH_RIM, alpha: 0.85 * woundAlpha });
        // Bright deepest part of the cut, down the centerline.
        gfx.moveTo(slash.centerline[0].x, slash.centerline[0].y);
        for (let p = 1; p < slash.centerline.length; p++) {
            gfx.lineTo(slash.centerline[p].x, slash.centerline[p].y);
        }
        gfx.stroke({ width: 2, color: SLASH_CORE, alpha: 0.9 * woundAlpha, cap: "round", join: "round" });
    }

    // Blood droplets dripping down with gravity.
    for (const drop of slash.drops) {
        drop.age += dt;
        if (drop.age < 0 || drop.age >= drop.life) {
            continue;
        }
        drop.vy += SLASH_GRAVITY * dt;
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        const dropAlpha = 1 - drop.age / drop.life;
        gfx.circle(drop.x, drop.y, drop.r * (0.7 + 0.3 * dropAlpha));
        gfx.fill({ color: SLASH_DROP, alpha: 0.9 * dropAlpha });
    }
    return true;
}

export function createBloodSpray(
    container: Container,
    center: HoCMath.XY,
    cellSize: number,
    dir?: HoCMath.XY,
): IBloodSpray {
    const dirLen = dir ? Math.hypot(dir.x, dir.y) : 0;
    const baseAng = dirLen > 0.001 ? Math.atan2(dir!.y, dir!.x) : Math.PI / 2;
    const gfx = new Graphics();
    container.addChild(gfx);

    const drops: IBloodSprayDrop[] = [];
    for (let d = 0; d < BLOOD_SPRAY_DROPS; d++) {
        const ang = baseAng + (Math.random() - 0.5) * 2 * BLOOD_SPRAY_CONE;
        const speed = cellSize * BLOOD_SPRAY_SPEED_CELLS * (0.35 + Math.random() * 0.65);
        drops.push({
            x: center.x + Math.cos(ang) * cellSize * 0.12,
            y: center.y + Math.sin(ang) * cellSize * 0.12,
            vx: Math.cos(ang) * speed,
            // Slight upward kick on top of the fling, so the arcs open before gravity closes them.
            vy: Math.sin(ang) * speed + cellSize * (0.3 + Math.random() * 0.8),
            r: cellSize * (0.03 + Math.random() * 0.05),
            age: -Math.random() * 0.06, // tiny stagger off the impact frame
            life: BLOOD_SPRAY_LIFE * (0.5 + Math.random() * 0.5),
        });
    }

    return {
        container,
        gfx,
        drops,
        mist: { x: center.x, y: center.y },
        mistR: cellSize * 0.34,
        age: 0,
        life: BLOOD_SPRAY_LIFE,
    };
}

export function advanceBloodSpray(spray: IBloodSpray, dt: number): boolean {
    spray.age += dt;
    if (spray.age >= spray.life) return false;
    const gfx = spray.gfx;
    gfx.clear();

    if (spray.age < BLOOD_MIST_LIFE) {
        const mt = spray.age / BLOOD_MIST_LIFE;
        gfx.circle(spray.mist.x, spray.mist.y, spray.mistR * (0.5 + mt * 0.9)).fill({
            color: SLASH_FILL,
            alpha: 0.42 * (1 - mt),
        });
    }

    for (const drop of spray.drops) {
        drop.age += dt;
        if (drop.age < 0 || drop.age >= drop.life) {
            continue;
        }
        drop.vy -= BLOOD_SPRAY_GRAVITY * dt;
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        const k = 1 - drop.age / drop.life;
        // A short streak back along the velocity: fast blood reads as spray, not confetti.
        gfx.moveTo(drop.x - drop.vx * 0.03, drop.y - drop.vy * 0.03)
            .lineTo(drop.x, drop.y)
            .stroke({ width: drop.r * (1.1 + k), color: SLASH_DROP, alpha: 0.9 * k, cap: "round" });
        gfx.circle(drop.x, drop.y, drop.r * (0.7 + 0.3 * k)).fill({ color: SLASH_CORE, alpha: 0.75 * k });
    }
    return true;
}
