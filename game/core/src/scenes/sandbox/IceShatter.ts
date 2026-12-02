import { Graphics } from "pixi.js";

export const ICE_FRACTURE_SECONDS = 0.13;
export const ICE_SHATTER_SECONDS = 1.02;
const COLORS = [0x8bd9ff, 0xc6f1ff, 0x63b9ef, 0xa6e6ff] as const;

export function iceShatterSeed(id: string): number {
    let seed = 2166136261;
    for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
    return seed;
}

export function createIceFragments(seed: number) {
    const random = (): number => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    return Array.from({ length: 48 }, (_, index) => {
        const large = index < 15;
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random());
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        return {
            x,
            y,
            vx: x * (0.55 + random() * 0.7) + (random() - 0.5) * 0.55,
            vy: y * 0.38 + 0.36 + random() * 0.71,
            spin: (random() - 0.5) * (large ? 12 : 24),
            angle,
            size: large ? 0.069 + random() * 0.11 : 0.014 + random() * 0.039,
            aspect: 0.33 + random() * 0.57,
            delay: random() * 0.04,
            life: large ? 0.55 + random() * 0.26 : 0.32 + random() * 0.36,
            color: COLORS[index % COLORS.length],
        };
    });
}

// Coordinates are y-up like the battlefield. Native records the same drawing
// commands and flips them in its canvas, just like the web's world root.
export function drawIceFragments(
    g: Graphics,
    fragments: ReturnType<typeof createIceFragments>,
    age: number,
    width: number,
    height: number,
): void {
    g.clear();
    const burst = age - ICE_FRACTURE_SECONDS;
    if (burst < 0 || age >= ICE_SHATTER_SECONDS) return;
    const size = Math.min(width, height * 1.15);
    const flash = Math.max(0, 1 - burst / 0.1);
    if (flash > 0) {
        g.circle(0, height * 0.045, size * (0.16 + burst * 2.1)).fill({
            color: 0xb8ebff,
            alpha: 0.23 * flash * flash,
        });
    }
    for (const shard of fragments) {
        const time = burst - shard.delay;
        if (time < 0 || time >= shard.life) continue;
        const distance = (1 - Math.exp(-2.1 * time)) / 2.1;
        const x = shard.x * width * 0.33 + shard.vx * distance * size;
        const y = shard.y * height * 0.36 + (shard.vy * distance - 1.8 * time * time) * size;
        const opacity = Math.min(1, (1 - time / shard.life) * 2.8);
        const radius = shard.size * size * (0.72 + 0.28 * Math.min(1, time * 26));
        const angle = shard.angle + shard.spin * time;
        const ux = Math.cos(angle) * radius;
        const uy = Math.sin(angle) * radius;
        const vx = -uy * shard.aspect;
        const vy = ux * shard.aspect;
        const ax = x + ux;
        const ay = y + uy;
        const bx = x + vx + ux * 0.12;
        const by = y + vy + uy * 0.12;
        const cx = x - ux * 0.65 + vx * 0.45;
        const cy = y - uy * 0.65 + vy * 0.45;
        const dx = x - ux * 0.81 - vx * 0.37;
        const dy = y - uy * 0.81 - vy * 0.37;
        const ex = x - vx * 0.68 + ux * 0.21;
        const ey = y - vy * 0.68 + uy * 0.21;
        g.poly([ax, ay, bx, by, cx, cy, dx, dy, ex, ey]).fill({ color: shard.color, alpha: opacity * 0.94 });
        g.poly([ax, ay, bx, by, x, y, ex, ey]).fill({ color: 0xf1fcff, alpha: opacity * 0.68 });
        g.poly([x, y, cx, cy, dx, dy, ex, ey]).fill({ color: 0x337db5, alpha: opacity * 0.65 });
        g.moveTo(ex, ey)
            .lineTo(ax, ay)
            .lineTo(bx, by)
            .stroke({
                color: 0xe3f9ff,
                width: Math.max(size * 0.005, radius * 0.043),
                alpha: opacity * 0.86,
            });
    }
}
