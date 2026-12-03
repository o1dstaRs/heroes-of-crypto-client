import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import type { HoCMath } from "@heroesofcrypto/common";
import { BRUTALITY_ANATOMY, type BrutalityAnatomy } from "./brutality_anatomy";

export interface BrutalityPose {
    texture: Texture;
    x: number;
    y: number;
    anchorX: number;
    anchorY: number;
    scaleX: number;
    scaleY: number;
}

export interface BrutalityTarget {
    pose: BrutalityPose;
    point: HoCMath.XY;
}

interface BrutalityDimensions {
    width: number;
    height: number;
    anchorX: number;
    anchorY: number;
}

function brutalityGeometry(anatomy: BrutalityAnatomy): {
    outline: HoCMath.XY[];
    cut: HoCMath.XY;
    axis: HoCMath.XY;
} {
    const [left, top, right, bottom] = anatomy.head;
    const bevelX = (right - left) * 0.12;
    const bevelY = (bottom - top) * 0.07;
    const outline = [
        { x: left + bevelX, y: top },
        { x: right - bevelX, y: top },
        { x: right, y: top + bevelY },
        { x: right, y: bottom - bevelY },
        { x: right - bevelX, y: bottom },
        { x: left + bevelX, y: bottom },
        { x: left, y: bottom - bevelY },
        { x: left, y: top + bevelY },
    ];
    const [x, y] = anatomy.neck ?? [(left + right) / 2, bottom];
    let cut = outline[0];
    let axis = { x: 1, y: 0 };
    let nearest = Infinity;
    for (let i = 0; i < outline.length; i++) {
        const a = outline[i];
        const b = outline[(i + 1) % outline.length];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
        const point = { x: a.x + dx * t, y: a.y + dy * t };
        const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
        if (distance < nearest) {
            nearest = distance;
            cut = point;
            axis = { x: dx, y: dy };
        }
    }
    return { outline, cut, axis };
}

export function brutalityCut(name: string): HoCMath.XY | undefined {
    const anatomy = BRUTALITY_ANATOMY[name];
    return anatomy && brutalityGeometry(anatomy).cut;
}

/** Freeze the same canonical pose and mask seam used by the detached death effect. */
export function prepareBrutalityTarget(pose: BrutalityPose, name: string): BrutalityTarget | undefined {
    if (pose.texture.destroyed || pose.texture.width <= 1 || pose.texture.height <= 1) return undefined;
    // Custom neck markers describe anatomy; the visible seam is the boundary of the head mask.
    const cut = brutalityCut(name);
    if (!cut) return undefined;
    return {
        pose: { ...pose },
        point: {
            x: pose.x + (cut.x - pose.anchorX) * pose.texture.width * pose.scaleX,
            y: pose.y + (cut.y - pose.anchorY) * pose.texture.height * pose.scaleY,
        },
    };
}

interface Drop {
    birth: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    landing: number;
}

interface BrutalityPaint {
    ink: Graphics;
    ground: Graphics;
    slash: Graphics;
}

export const ZENA_BRUTALITY_LIFE = 2.65;
export const ZENA_BRUTALITY_PLAYBACK_SPEED = 1.2;
const BLOOD = 0xa10e24;
const DARK_BLOOD = 0x4b0715;
const clampProgress = (t: number): number => Math.min(1, Math.max(0, t));
const ease = (t: number): number => 1 - (1 - clampProgress(t)) ** 3;
const noise = (i: number, salt: number): number => {
    const value = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
};

const splat = (
    graphics: Graphics,
    x: number,
    y: number,
    rx: number,
    ry: number,
    salt: number,
    alpha: number,
    blood: number,
    dark: number,
): void => {
    const points: number[] = [];
    for (let i = 0; i < 15; i++) {
        const angle = (i / 15) * Math.PI * 2;
        const radius = 0.7 + noise(i, salt) * 0.4;
        points.push(x + Math.cos(angle) * rx * radius, y + Math.sin(angle) * ry * radius);
    }
    graphics.poly(points).fill({ color: dark, alpha });
    graphics.ellipse(x - rx * 0.12, y + ry * 0.08, rx * 0.57, ry * 0.43).fill({ color: blood, alpha: alpha * 0.47 });
};

/** The head masks, ballistics and paint in the victim's local y-up space. */
export class BrutalityMotion {
    public readonly outline: number[];
    public readonly headStart: HoCMath.XY;
    private readonly size: number;
    private readonly neck: HoCMath.XY;
    private readonly cutAxis: HoCMath.XY;
    private readonly floor: number;
    private readonly side: number;
    private readonly headFall: {
        flight: number;
        travel: number;
        landingY: number;
        launchY: number;
        gravity: number;
        spin: number;
        roll: number;
        rollTurn: number;
        bounceTime: number;
        bounceHeight: number;
    };
    private readonly bodyFall: { delay: number; duration: number; x: number; y: number; rotation: number };
    private readonly mechanical: boolean;
    private readonly blood: number;
    private readonly dark: number;
    private readonly drops: Drop[] = [];
    public static create(
        name: string,
        pose: BrutalityDimensions,
        cellSize: number,
        direction: HoCMath.XY,
        seed: number,
    ) {
        const anatomy = BRUTALITY_ANATOMY[name];
        return anatomy && new BrutalityMotion(anatomy, pose, cellSize, direction, seed);
    }
    private constructor(
        anatomy: BrutalityAnatomy,
        pose: BrutalityDimensions,
        cellSize: number,
        direction: HoCMath.XY,
        seed: number,
    ) {
        const { width, height, anchorX, anchorY } = pose;
        const point = (x: number, y: number): HoCMath.XY => ({
            x: (x - anchorX) * width,
            y: (y - anchorY) * height,
        });
        const [left, top, right, bottom] = anatomy.head;
        const geometry = brutalityGeometry(anatomy);
        this.outline = geometry.outline.flatMap(({ x, y }) => {
            const p = point(x, y);
            return [p.x, p.y];
        });
        this.headStart = point((left + right) / 2, (top + bottom) / 2);
        this.neck = point(geometry.cut.x, geometry.cut.y);
        const axisX = geometry.axis.x * width;
        const axisY = geometry.axis.y * height;
        const axisLength = Math.hypot(axisX, axisY) || 1;
        this.cutAxis = { x: axisX / axisLength, y: axisY / axisLength };
        const size = Math.max(1, cellSize);
        // Sample once per victim so seeking, resizing or redrawing never changes a fall in progress.
        const vary = (min: number, max: number): number => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return min + (max - min) * (seed / 4294967296);
        };
        const sideways = Math.abs(direction.x) / (Math.hypot(direction.x, direction.y) || 1);
        const verticalSide = vary(0, 1) < 0.5 ? -1 : 1;
        const side = sideways > 0.12 ? Math.sign(direction.x) : verticalSide;
        const floor = point(0.5, 0.97).y;
        this.size = size;
        this.side = side;
        this.floor = floor;
        const flight = vary(0.77, 1.04);
        const landingY = floor + size * vary(-0.22, 0.23);
        const apex = Math.max(this.headStart.y, landingY) + size * vary(0.08, 0.36);
        const rise = Math.sqrt(apex - this.headStart.y);
        const fall = Math.sqrt(apex - landingY);
        // Solve the parabola through the actual head height, chosen apex and chosen floor contact.
        const rate = (rise + fall) / flight;
        const spinSide = vary(0, 1) < 0.22 ? -side : side;
        this.headFall = {
            flight,
            travel: side * size * vary(0.6, 1.33) * (0.82 + 0.18 * sideways),
            landingY,
            launchY: 2 * rate * rise,
            gravity: rate * rate,
            spin: spinSide * vary(4.4, 7.5),
            roll: side * size * vary(0.06, 0.29),
            rollTurn: side * vary(0.26, 0.92),
            bounceTime: vary(0.16, 0.29),
            bounceHeight: size * vary(0.02, 0.19),
        };
        const bodySide = vary(0, 1) < 0.2 ? -side : side;
        this.bodyFall = {
            delay: vary(0.035, 0.15),
            duration: vary(0.49, 0.76),
            x: bodySide * size * vary(0.12, 0.37),
            y: size * vary(-0.19, 0.09),
            rotation: -bodySide * vary(1.05, 1.58),
        };
        this.mechanical = anatomy.mechanical ?? false;
        this.blood = this.mechanical ? 0x453329 : BLOOD;
        this.dark = this.mechanical ? 0x100f0b : DARK_BLOOD;
        for (let i = 0; i < 62; i++) {
            const birth = i < 18 ? noise(i, 1) * 0.075 : 0.06 + noise(i, 2) * 0.49;
            const origin = this.neckAt(birth);
            const dvx = size * ((noise(i, 3) - 0.5) * 1.55 + side * 0.24);
            const dvy = size * (2.05 + noise(i, 4) * 1.65);
            const gravity = size * 7;
            this.drops.push({
                birth,
                x: origin.x,
                y: origin.y,
                vx: dvx,
                vy: dvy,
                radius: size * (0.009 + noise(i, 5) * 0.019),
                landing: (dvy + Math.sqrt(dvy ** 2 + 2 * gravity * Math.max(0, origin.y - floor))) / gravity,
            });
        }
    }
    private bodyAt(age: number) {
        const { delay, duration, x, y, rotation } = this.bodyFall;
        const progress = clampProgress((age - delay) / duration);
        const fall = progress * progress * (3 - 2 * progress);
        return {
            x: x * fall,
            y: y * fall,
            rotation: rotation * fall,
            alpha: 1 - ease((age - (delay + duration - 0.09)) / 0.48),
        };
    }
    private neckAt(age: number): HoCMath.XY {
        const { x, y, rotation } = this.bodyAt(age);
        const cs = Math.cos(rotation);
        const sn = Math.sin(rotation);
        return {
            x: this.neck.x * cs - this.neck.y * sn + x,
            y: this.neck.x * sn + this.neck.y * cs + y,
        };
    }
    private headAt(age: number) {
        const { flight, travel, landingY, launchY, gravity, spin, roll, rollTurn, bounceTime, bounceHeight } =
            this.headFall;
        const t = Math.min(flight, age);
        const progress = t / flight;
        const bounce = clampProgress((age - flight) / bounceTime);
        const rollProgress = ease(bounce);
        return {
            x: this.headStart.x + travel * progress + roll * rollProgress,
            y:
                age < flight
                    ? this.headStart.y + launchY * t - gravity * t * t
                    : landingY + 4 * bounceHeight * bounce * (1 - bounce),
            rotation: spin * progress + rollTurn * rollProgress,
        };
    }
    public draw(age: number, { ground, ink, slash }: BrutalityPaint) {
        const { size, side, floor, blood, dark, neck } = this;
        const { flight, landingY, travel } = this.headFall;
        const headPoint = this.headAt(age);
        ground.clear();
        ink.clear();
        slash.clear();
        const pool = ease(age / 0.7);
        splat(ground, neck.x, floor, size * 0.33 * pool, size * 0.105 * pool, 12, 0.8, blood, dark);
        const shadowY = floor + (landingY - floor) * clampProgress(age / flight);
        const shadow = Math.max(0.15, 1 - Math.max(0, headPoint.y - shadowY) / (size * 2.4));
        ground
            .ellipse(headPoint.x, shadowY - size * 0.025, size * 0.105, size * 0.035)
            .fill({ color: 0x10050a, alpha: shadow * 0.45 });
        if (age < 0.65) {
            const origin = this.neckAt(age);
            const pulse = Math.max(0, 1 - age / 0.65) * (0.82 + Math.sin(age * 49) * 0.18);
            for (let jet = 0; jet < 3; jet++) {
                const vx = size * ((jet - 1) * 0.47 + side * 0.12);
                const vy = size * (3 + noise(jet, 9) * 0.9) * (0.65 + pulse * 0.35);
                const travel = Math.min(0.32, age + 0.025);
                for (const [color, thickness] of [
                    [dark, 0.066],
                    [blood, 0.04],
                ] as const) {
                    const left: number[] = [];
                    const right: number[] = [];
                    for (let step = 0; step <= 9; step++) {
                        const t = (step / 9) * travel;
                        const width = size * thickness * pulse * (1 - step / 12) * (0.85 + noise(step, jet + 16) * 0.3);
                        const wobble = Math.sin(t * 34 + jet) * size * 0.012 * (step / 9);
                        const x = origin.x + vx * t + wobble;
                        const y = origin.y + vy * t - size * 3.5 * t * t;
                        left.push(x - width, y);
                        right.unshift(x + width, y);
                    }
                    ink.poly([...left, ...right]).fill({ color, alpha: 0.95 * pulse });
                }
            }
        }
        for (const [index, drop] of this.drops.entries()) {
            const t = age - drop.birth;
            if (t < 0) continue;
            const spark = this.mechanical && index < 12;
            if (spark && t > 0.34) continue;
            if (t >= drop.landing) {
                const spread = ease((t - drop.landing) / 0.12);
                ground
                    .ellipse(
                        drop.x + drop.vx * drop.landing,
                        floor + noise(index, 8) * size * 0.06,
                        drop.radius * (1.6 + spread),
                        drop.radius * 0.55,
                    )
                    .fill({ color: index % 3 ? dark : blood, alpha: 0.65 });
                continue;
            }
            const x = drop.x + drop.vx * t;
            const y = drop.y + drop.vy * t - size * 3.5 * t ** 2;
            const tail = Math.max(0, t - 0.022);
            ink.moveTo(drop.x + drop.vx * tail, drop.y + drop.vy * tail - size * 3.5 * tail ** 2)
                .lineTo(x, y)
                .stroke({
                    color: spark ? 0xffc281 : dark,
                    width: drop.radius * (spark ? 0.7 : 1.75),
                    alpha: 0.95,
                    cap: "round",
                });
            ink.circle(x, y, drop.radius * 0.78).fill({ color: spark ? 0xffd49a : blood, alpha: 0.94 });
        }
        if (age > 0.04 && age < flight) {
            for (let i = 1; i <= 6; i++) {
                const t = Math.max(0, age - i * 0.022);
                const p = this.headAt(t);
                ink.circle(p.x, p.y - size * i * 0.007, size * (0.022 - i * 0.002)).fill({
                    color: blood,
                    alpha: (1 - i / 7) * 0.7,
                });
            }
        }
        if (age >= flight)
            splat(ground, this.headStart.x + travel, landingY, size * 0.15, size * 0.05, 14, 0.8, blood, dark);
        if (age < 0.17) {
            const t = age / 0.17;
            const axis = this.cutAxis;
            slash
                .moveTo(neck.x - axis.x * size * 0.43, neck.y - axis.y * size * 0.43)
                .lineTo(neck.x + axis.x * size * 0.38, neck.y + axis.y * size * 0.38)
                .stroke({ color: 0xffc9b4, width: size * 0.032 * (1 - t), alpha: (1 - t) * 0.9 });
        }
        return {
            alpha: 1 - ease((age - 1.8) / (ZENA_BRUTALITY_LIFE - 1.8)),
            body: this.bodyAt(age),
            head: { ...headPoint, scale: 1 + 0.12 * ease(age / 0.12) },
        };
    }
}

interface Brutality extends BrutalityPaint {
    container: Container;
    body: Container;
    head: Container;
    motion: BrutalityMotion;
    age: number;
}

export class ZenaBrutalityVfx {
    private readonly deaths: Brutality[] = [];
    public constructor(private readonly attach: (container: Container) => number) {}
    public get active(): boolean {
        return this.deaths.length > 0;
    }
    public spawn(
        pose: BrutalityPose,
        name: string,
        cellSize: number,
        direction: HoCMath.XY,
        seed = Math.floor(Math.random() * 4294967296),
    ): boolean {
        if (!prepareBrutalityTarget(pose, name)) return false;
        const container = new Container({ eventMode: "none", label: "zena-brutality" });
        container.position.set(pose.x, pose.y);
        const stretch = this.attach(container);
        container.scale.y = stretch;
        const width = pose.texture.width * pose.scaleX;
        const height = (pose.texture.height * pose.scaleY) / stretch;
        const motion = BrutalityMotion.create(
            name,
            { width, height, anchorX: pose.anchorX, anchorY: pose.anchorY },
            cellSize,
            direction,
            seed,
        )!;
        const createFigure = (): Sprite => {
            const sprite = new Sprite(pose.texture);
            sprite.anchor.set(pose.anchorX, pose.anchorY);
            sprite.scale.set(pose.scaleX, pose.scaleY / stretch);
            return sprite;
        };
        const body = new Container({ label: "headless-body" });
        const bodyMask = new Graphics()
            .rect(-Math.abs(width), -Math.abs(height), Math.abs(width) * 2, Math.abs(height) * 2)
            .fill(0xffffff)
            .poly(motion.outline)
            .cut();
        body.addChild(createFigure(), bodyMask);
        body.mask = bodyMask;
        const head = new Container({ label: "severed-head" });
        const headArt = new Container();
        const headMask = new Graphics().poly(motion.outline).fill(0xffffff);
        headArt.addChild(createFigure(), headMask);
        headArt.mask = headMask;
        headArt.position.set(-motion.headStart.x, -motion.headStart.y);
        head.addChild(headArt);
        const ground = new Graphics({ label: "blood-pool" });
        const ink = new Graphics({ label: "blood-fountain" });
        const slash = new Graphics({ label: "neck-cut" });
        container.addChild(ground, body, ink, head, slash);
        const death: Brutality = { container, body, head, ground, ink, slash, motion, age: 0 };
        if (this.deaths.length >= 24) this.deaths.shift()?.container.destroy({ children: true });
        this.deaths.push(death);
        this.draw(death);
        return true;
    }
    public update(dt: number): void {
        for (let i = this.deaths.length - 1; i >= 0; i--) {
            const death = this.deaths[i];
            death.age += Math.max(0, dt) * ZENA_BRUTALITY_PLAYBACK_SPEED;
            if (death.age >= ZENA_BRUTALITY_LIFE) {
                death.container.destroy({ children: true });
                this.deaths.splice(i, 1);
            } else this.draw(death);
        }
    }
    public clear(): void {
        for (const death of this.deaths) death.container.destroy({ children: true });
        this.deaths.length = 0;
    }
    private draw(death: Brutality): void {
        const { alpha, body, head } = death.motion.draw(death.age, death);
        death.container.alpha = alpha;
        death.body.rotation = body.rotation;
        death.body.position.set(body.x, body.y);
        death.body.alpha = body.alpha;
        death.head.position.set(head.x, head.y);
        death.head.rotation = head.rotation;
        death.head.scale.set(head.scale);
    }
}
