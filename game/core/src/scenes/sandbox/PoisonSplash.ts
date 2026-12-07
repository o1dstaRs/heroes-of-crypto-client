/**
 * A poison tick sprays green venom droplets sideways out of the poisoned creature (owner request 2026-12-06:
 * "брызки зеленые яда в сторону от юнита"; the rising gas cloud it replaces looked wrong). The droplets leave the
 * body in both directions, arc under gravity and fall, stretched along their flight like liquid. The creature's
 * own hit animation plays with them.
 *
 * The Mac app draws the same spray from these numbers (`BattleCombatOverlay.drawPoisonCloud`). Distances are in
 * cells and y points up. Times are seconds of the scene's effect clock, which runs at a quarter of real time
 * (PixiGameManager steps 1/240 s per 1/60 s tick; the Mac's BrowserEffectClock), so 0.1 here is 0.4 s on screen.
 * The spray's space is round on screen: the browser counter-stretches its container and the Mac uses the cell
 * width along both axes, so a droplet keeps its shape on a vertically squashed board.
 */

export const POISON_SPLASH_DROPLETS = 26;
/** Effect-clock seconds: the droplets leave within 80 ms of real time and live 0.44 to 0.68 s. */
export const POISON_SPLASH_MAX_DELAY = 0.02;
export const POISON_SPLASH_MIN_LIFE = 0.11;
export const POISON_SPLASH_LIFE_SPREAD = 0.06;
export const POISON_SPLASH_DURATION = POISON_SPLASH_MAX_DELAY + POISON_SPLASH_MIN_LIFE + POISON_SPLASH_LIFE_SPREAD;
/** Cells per effect second squared: 6 cells/s² of real time. */
export const POISON_SPLASH_GRAVITY = 96;
/** Near-white multipliers over the venom texture: each droplet a slightly different green. */
export const POISON_SPLASH_TINTS = [0xffffff, 0xeaffd8, 0xd6f5b8, 0xc8e8a8] as const;
/** Venom texture colours: a dark rim, a bright body and a pale highlight on the droplet's head. */
export const POISON_SPLASH_RIM = 0x1f5d12;
export const POISON_SPLASH_BODY = 0x7fd63a;
export const POISON_SPLASH_HIGHLIGHT = 0xebffc8;
/** The droplet's tail, from the head's centre, in head radii, and the bright body's size inside the rim. */
export const POISON_SPLASH_TAIL = 2.86;
export const POISON_SPLASH_BODY_SCALE = 0.8;

/** The spray leaves the body at this fraction of the creature's drawn height over its ground point. */
export const POISON_SPLASH_BODY_HEIGHT = 0.48;

export interface PoisonDroplet {
    delay: number;
    life: number;
    /** Launch velocity, cells per effect second. */
    vx: number;
    vy: number;
    /** Head radius, cells. */
    radius: number;
    tint: number;
    /** Where on the body it leaves from, cells from the spray's origin. */
    x0: number;
    y0: number;
}

export interface PoisonDropletPose {
    /** Offset from the spray's origin, cells, y up. */
    x: number;
    y: number;
    /** Direction of flight, radians, y up. */
    angle: number;
    /** Head radius along and across the flight, cells. */
    length: number;
    width: number;
    alpha: number;
}

/**
 * The spray's droplets. Even ones fly right and odd ones left. Most are small specks and a few are drops; small ones
 * fly faster. The Mac draws the same sequence of random numbers in the same order.
 */
export function poisonDroplets(random: () => number): PoisonDroplet[] {
    const droplets: PoisonDroplet[] = [];
    for (let i = 0; i < POISON_SPLASH_DROPLETS; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const size = random();
        droplets.push({
            delay: random() * POISON_SPLASH_MAX_DELAY,
            life: POISON_SPLASH_MIN_LIFE + POISON_SPLASH_LIFE_SPREAD * random(),
            // 1.2 to 2.8 cells/s sideways and -0.2 to 1.2 cells/s up, in real time.
            vx: side * (4.8 + 4.8 * (1 - size) + 1.6 * random()),
            vy: -0.8 + 5.6 * random(),
            radius: 0.014 + 0.042 * size ** 1.6,
            tint: POISON_SPLASH_TINTS[Math.min(POISON_SPLASH_TINTS.length - 1, Math.floor(random() * 4))],
            x0: (random() - 0.5) * 0.16,
            y0: (random() - 0.5) * 0.2,
        });
    }
    return droplets;
}

/** Where a droplet is `age` seconds after the tick, or undefined before it leaves and after it has faded. */
export function poisonDropletPose(droplet: PoisonDroplet, age: number): PoisonDropletPose | undefined {
    const t = age - droplet.delay;
    if (t < 0 || t >= droplet.life) return undefined;
    const progress = t / droplet.life;
    const vy = droplet.vy - POISON_SPLASH_GRAVITY * t;
    const speed = Math.hypot(droplet.vx, vy);
    const shrink = 1 - 0.35 * progress;
    return {
        x: droplet.x0 + droplet.vx * t,
        y: droplet.y0 + droplet.vy * t - 0.5 * POISON_SPLASH_GRAVITY * t * t,
        angle: Math.atan2(vy, droplet.vx),
        length: droplet.radius * shrink * (1 + 0.9 * Math.min(2, speed / 8)),
        width: droplet.radius * shrink,
        alpha: t < 0.01 ? t / 0.01 : progress < 0.6 ? 1 : (1 - progress) / 0.4,
    };
}

/** Texture geometry: the head's centre and radius inside a 64 x 32 canvas, the tail pointing left. */
export const POISON_DROPLET_TEXTURE = { width: 64, height: 32, headX: 44, headY: 16, headRadius: 14 } as const;

/** Draw the teardrop (head radius 1 at the origin, tail along -x) into a 2D path, scaled and offset. */
export function tracePoisonDroplet(
    path: Pick<CanvasPath, "moveTo" | "arc" | "quadraticCurveTo">,
    cx: number,
    cy: number,
    r: number,
): void {
    path.moveTo(cx, cy - r);
    path.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
    path.quadraticCurveTo(cx - 1.2 * r, cy + 0.95 * r, cx - POISON_SPLASH_TAIL * r, cy);
    path.quadraticCurveTo(cx - 1.2 * r, cy - 0.95 * r, cx, cy - r);
}
