type Point = { x: number; y: number };
type Shape = { fill(style: { color: number; alpha: number }): unknown };
type ImpactGraphics = {
    position: { set(x: number, y: number): unknown };
    rotation: number;
    clear(): unknown;
    poly(points: number[]): Shape;
    ellipse(x: number, y: number, rx: number, ry: number): Shape;
    destroy(): void;
};

export const PIERCING_SPEAR_IMPACT_MS = 300;
const IMPACT_DEPTH = 5060;
const CHIP_ANGLES = [-0.91, 0.64, -0.36, 0.92, 0.19, -0.63, 0.4, -0.12];

/** The spear enters along +x. A hot puncture opens into a fan of cold armor chips. */
function drawImpact(graphics: ImpactGraphics, cell: number, age: number): void {
    graphics.clear();
    const progress = age / PIERCING_SPEAR_IMPACT_MS;
    const expansion = 1 - (1 - progress) ** 2;
    const flash = Math.max(0, 1 - age / 126) ** 1.6;
    if (flash > 0) {
        const reach = cell * (0.26 + 0.64 * expansion);
        const radius = cell * (0.11 + 0.12 * expansion);
        graphics.ellipse(0, 0, radius * 1.45, radius).fill({ color: 0xb45019, alpha: flash * 0.24 });
        graphics.ellipse(0, 0, radius * 0.86, radius * 0.71).fill({ color: 0xff9a3d, alpha: flash * 0.46 });
        graphics
            .poly([-reach * 0.7, 0, 0, -radius * 0.4, reach, 0, 0, radius * 0.4])
            .fill({ color: 0xffb654, alpha: flash * 0.85 });
        graphics
            .poly([-reach * 0.54, 0, 0, -radius * 0.17, reach * 0.77, 0, 0, radius * 0.17])
            .fill({ color: 0xfff1cf, alpha: flash });
    }
    for (const [index, angle] of CHIP_ANGLES.entries()) {
        const forward = Math.cos(angle);
        const side = Math.sin(angle);
        const reach = cell * (0.035 + expansion * (0.37 + (index % 3) * 0.095));
        const x = forward * reach;
        const y = side * reach;
        const length = cell * (0.073 - progress * 0.044);
        const width = cell * (0.018 + (index % 3) * 0.006) * (1 - progress * 0.62);
        const alpha = (1 - progress) ** 1.35;
        graphics
            .poly([
                x - forward * length,
                y - side * length,
                x - side * width * 0.55,
                y + forward * width * 0.55,
                x + forward * length * 0.45,
                y + side * length * 0.45,
                x + side * width,
                y - forward * width,
            ])
            .fill({ color: index % 3 === 0 ? 0xccd5dc : 0xfac487, alpha: alpha * 0.86 });
    }
}

export class PiercingSpearImpacts<Graphics extends ImpactGraphics> {
    private impacts: { graphics: Graphics; cell: number; startedAt: number }[] = [];
    public constructor(
        private readonly makeGraphics: () => Graphics,
        private readonly attach: (graphics: Graphics, depth: number) => void,
    ) {}
    public spawn(point: Point, incoming: Point, cell: number, startedAt: number): void {
        const graphics = this.makeGraphics();
        graphics.position.set(point.x, point.y);
        graphics.rotation = Math.atan2(incoming.y, incoming.x);
        drawImpact(graphics, cell, 0);
        this.attach(graphics, IMPACT_DEPTH);
        this.impacts.push({ graphics, cell, startedAt });
    }
    public update(now: number): void {
        if (!this.impacts.length) return;
        this.impacts = this.impacts.filter(({ graphics, cell, startedAt }) => {
            const age = Math.max(0, now - startedAt);
            if (age >= PIERCING_SPEAR_IMPACT_MS) {
                graphics.destroy();
                return false;
            }
            drawImpact(graphics, cell, age);
            return true;
        });
    }
    public clear(): void {
        for (const { graphics } of this.impacts) graphics.destroy();
        this.impacts.length = 0;
    }
}
