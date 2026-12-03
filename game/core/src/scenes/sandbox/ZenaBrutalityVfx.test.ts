import { describe, expect, test } from "bun:test";
import { Container, Graphics, Sprite, Texture, TextureSource } from "pixi.js";
import { BrutalityMotion, ZenaBrutalityVfx, prepareBrutalityTarget, type BrutalityPose } from "./ZenaBrutalityVfx";
import { BRUTALITY_ANATOMY } from "./brutality_anatomy";
import { FINAL_STATIC_BATTLEFIELD_TEXTURES } from "../../pixi/battlefieldTextureKeys";

const setup = (stretch = 1, facing = 1) => {
    const texture = new Texture({ source: new TextureSource({ width: 512, height: 512 }) });
    const world = new Container();
    world.scale.set(1, -1 / stretch);
    const pose: BrutalityPose = {
        texture,
        x: 150,
        y: 200,
        anchorX: 0.5,
        anchorY: 0.97,
        scaleX: facing * 0.5,
        scaleY: -0.5 * stretch,
    };
    const effect = new ZenaBrutalityVfx((container) => {
        world.addChild(container);
        return stretch;
    });
    return { texture, world, pose, effect };
};

describe("Zena brutality", () => {
    test.each([
        ["Peasant", 0.47, 0.235],
        ["Wolf", 0.72, 0.475],
        ["Arachna Queen", 0.535, 0.575],
    ] as const)("%s contact lies on its actual removal seam", (name, x, y) => {
        const { effect, pose, texture } = setup();
        const target = prepareBrutalityTarget(pose, name)!;
        expect(target.point.x).toBeCloseTo(pose.x + (x - pose.anchorX) * texture.width * pose.scaleX, 6);
        expect(target.point.y).toBeCloseTo(pose.y + (y - pose.anchorY) * texture.height * pose.scaleY, 6);
        effect.clear();
        texture.destroy(true);
    });

    test.each([-1, 1])(
        "the preflight contact matches the death's neck through board stretch and mirror, facing=%s",
        (facing) => {
            for (const stretch of [1, 1.8]) {
                const { effect, pose, world, texture } = setup(stretch, facing);
                world.scale.x = -1;
                const target = prepareBrutalityTarget(pose, "Wolf")!;
                expect(target.pose).not.toBe(pose);
                expect(effect.spawn(target.pose, "Wolf", 128, { x: facing, y: 0.5 })).toBe(true);
                const root = world.children[0];
                const slash = root.getChildByLabel("neck-cut") as Graphics;
                const stroke = slash.context.instructions.find((instruction) => instruction.action === "stroke")!;
                const [start, end] = stroke.data.path.instructions;
                const seam = {
                    x: start.data[0] + (end.data[0] - start.data[0]) * (0.43 / 0.81),
                    y: start.data[1] + (end.data[1] - start.data[1]) * (0.43 / 0.81),
                };
                const contact = world.toGlobal(target.point);
                const neck = root.toGlobal(seam);
                expect(neck.x).toBeCloseTo(contact.x, 5);
                expect(neck.y).toBeCloseTo(contact.y, 5);
                effect.clear();
                texture.destroy(true);
                world.destroy({ children: true });
            }
        },
    );

    test.each([-1, 1])("the victim's real head lifts, spins away from the strike and lands, facing=%s", (facing) => {
        const { effect, pose, world, texture } = setup(1, facing);
        expect(effect.spawn(pose, "Peasant", 128, { x: facing, y: 0 }, 1847)).toBe(true);
        const root = world.children[0];
        const head = root.getChildByLabel("severed-head")!;
        const start = { x: head.x, y: head.y };
        const body = root.getChildByLabel("headless-body")!;
        expect((body.children[0] as Sprite).texture).toBe(texture);
        expect(((head.children[0] as Container).children[0] as Sprite).texture).toBe(texture);
        expect(body.mask).toBeInstanceOf(Graphics);
        expect((head.children[0] as Container).mask).toBeInstanceOf(Graphics);
        effect.update(0.2 / 1.2);
        expect((head.x - start.x) * facing).toBeGreaterThan(0);
        expect(head.y).toBeGreaterThan(start.y);
        expect(Math.abs(head.rotation)).toBeGreaterThan(0.8);
        effect.update(1.2 / 1.2);
        expect(Math.abs(head.y)).toBeLessThan(128 * 0.24);
        const landed = { x: head.x, y: head.y, rotation: head.rotation };
        effect.update(0.3 / 1.2);
        expect({ x: head.x, y: head.y, rotation: head.rotation }).toEqual(landed);
        expect(body.alpha).toBe(0);
        effect.clear();
        texture.destroy(true);
    });

    test("the same strike has varied landings and collapses, fixed within each death", () => {
        const paint = { ink: new Graphics(), ground: new Graphics(), slash: new Graphics() };
        const pose = { width: 192, height: -256, anchorX: 0.5, anchorY: 0.97 };
        const cell = 128;
        const motion = (seed: number) => BrutalityMotion.create("Peasant", pose, cell, { x: 1, y: 0 }, seed)!;
        try {
            const outcomes = Array.from({ length: 12 }, (_, index) => {
                const seed = index * 1_288_123;
                const fall = motion(seed);
                const contact = fall.draw(0, paint);
                expect(contact.head.x).toBe(fall.headStart.x);
                expect(contact.head.y).toBe(fall.headStart.y);
                const midair = fall.draw(0.9, paint);
                const landed = fall.draw(1.6, paint);
                expect(landed.head.x - contact.head.x).toBeGreaterThan(0);
                expect(landed.head.x - contact.head.x).toBeLessThan(cell * 1.63);
                expect(Math.abs(landed.head.y)).toBeLessThan(cell * 0.24);
                expect(Math.abs(landed.body.x)).toBeLessThan(cell * 0.38);
                expect(fall.draw(0.9, paint)).toEqual(midair);
                expect(motion(seed).draw(1.6, paint)).toEqual(landed);
                return { midair, landed };
            });
            const count = (values: number[]) => new Set(values.map((value) => Math.round(value))).size;
            expect(count(outcomes.map(({ landed }) => landed.head.x))).toBeGreaterThan(8);
            expect(count(outcomes.map(({ landed }) => landed.head.y))).toBeGreaterThan(8);
            expect(count(outcomes.map(({ midair }) => midair.head.y))).toBeGreaterThan(8);
            expect(count(outcomes.map(({ landed }) => landed.body.x))).toBeGreaterThan(7);
            expect(new Set(outcomes.map(({ landed }) => Math.sign(landed.body.rotation))).size).toBe(2);
            expect(new Set(outcomes.map(({ landed }) => Math.sign(landed.head.rotation))).size).toBe(2);
        } finally {
            for (const graphics of Object.values(paint)) graphics.destroy();
        }
    });

    test.each([1, 1.8])("initial split preserves the exact world pose and artwork aspect, stretch=%s", (stretch) => {
        const { effect, pose, world, texture } = setup(stretch);
        effect.spawn(pose, "Wolf", 128, { x: -1, y: 0.5 });
        const root = world.children[0];
        const head = root.getChildByLabel("severed-head")!;
        const [left, top, right, bottom] = BRUTALITY_ANATOMY.Wolf.head;
        const expected = {
            x: pose.x + ((left + right) / 2 - pose.anchorX) * texture.width * pose.scaleX,
            y: (pose.y + ((top + bottom) / 2 - pose.anchorY) * texture.height * pose.scaleY) * world.scale.y,
        };
        const global = head.toGlobal({ x: 0, y: 0 });
        expect(global.x).toBeCloseTo(expected.x, 5);
        expect(global.y).toBeCloseTo(expected.y, 5);
        const sprite = root.getChildByLabel("headless-body")!.children[0] as Sprite;
        expect(Math.abs(sprite.getGlobalTransform().a)).toBeCloseTo(0.5, 5);
        expect(Math.abs(sprite.getGlobalTransform().d)).toBeCloseTo(0.5, 5);
        effect.clear();
        texture.destroy(true);
    });

    test("expiry and repeated clears release every effect child without destroying shared creature textures", () => {
        const { effect, pose, world, texture } = setup();
        effect.spawn(pose, "Manticore", 128, { x: 1, y: 1 });
        const root = world.children[0];
        const head = root.getChildByLabel("severed-head")!;
        expect(effect.active).toBe(true);
        effect.update(2.65 / 1.2 - 0.001);
        expect(effect.active).toBe(true);
        expect(root.destroyed).toBe(false);
        effect.update(0.002);
        expect(effect.active).toBe(false);
        expect(root.destroyed).toBe(true);
        expect(head.destroyed).toBe(true);
        expect(texture.destroyed).toBe(false);
        effect.spawn(pose, "Elf", 128, { x: -1, y: 0 });
        const second = world.children[0];
        effect.clear();
        effect.clear();
        expect(second.destroyed).toBe(true);
        expect(texture.source.destroyed).toBe(false);
        texture.destroy(true);
    });

    test("an army-wide kill stays bounded and the cannon ejects its muzzle using the same art", () => {
        const { effect, pose, world, texture } = setup();
        expect(effect.spawn({ ...pose, texture: Texture.WHITE }, "Peasant", 128, { x: 1, y: 0 })).toBe(false);
        expect(world.children).toHaveLength(0);
        expect(effect.spawn(pose, "Tsar Cannon", 128, { x: 1, y: 0 })).toBe(true);
        const oldest = world.children[0];
        const muzzle = oldest.getChildByLabel("severed-head")!.children[0].children[0] as Sprite;
        expect(muzzle.texture).toBe(texture);
        for (let i = 0; i < 30; i++) effect.spawn(pose, "Peasant", 128, { x: 1, y: 0 });
        expect(world.children).toHaveLength(24);
        expect(oldest.destroyed).toBe(true);
        expect(texture.destroyed).toBe(false);
        effect.clear();
        texture.destroy(true);
    });

    test("every current battlefield creature has an explicit severed part", () => {
        const names = new Set(Object.keys(BRUTALITY_ANATOMY).map((name) => name.toLowerCase().replaceAll(" ", "_")));
        for (const name of Object.keys(FINAL_STATIC_BATTLEFIELD_TEXTURES)) {
            expect(names.has(name)).toBe(true);
        }
        for (const { head, neck } of Object.values(BRUTALITY_ANATOMY)) {
            expect(head[0]).toBeLessThan(head[2]);
            expect(head[1]).toBeLessThan(head[3]);
            expect(head.every((value) => value >= 0 && value <= 1)).toBe(true);
            if (neck) expect(neck.every((value) => value >= 0 && value <= 1)).toBe(true);
        }
    });
});
