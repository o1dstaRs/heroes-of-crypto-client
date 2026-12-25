import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { GridConstants, GridSettings } from "@heroesofcrypto/common";
import { Container, DOMAdapter, type Mesh, type MeshGeometry, type Shader } from "pixi.js";
import { projectBattlefieldPoint } from "./BattlefieldVisualGrid";
import type { SpellAtmosphereSample } from "./SpellAtmosphere";
import { WHIRLPOOL_MESH_REACH } from "./WhirlpoolShaders";
import {
    WHIRLPOOL_CAST_MS,
    WHIRLPOOL_DRAIN_MS,
    WHIRLPOOL_FLOOR_Z,
    WHIRLPOOL_GRID,
    WHIRLPOOL_OPEN_MS,
    whirlpoolSite,
    WhirlpoolVfx,
    type WhirlpoolSite,
} from "./WhirlpoolVfx";

let adapter: ReturnType<typeof DOMAdapter.get>;
beforeEach(() => {
    adapter = DOMAdapter.get();
    DOMAdapter.set({ ...adapter, createCanvas: () => ({ getContext: () => null }) as unknown as HTMLCanvasElement });
});
afterEach(() => DOMAdapter.set(adapter));

const gs = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
const cell = gs.getCellSize();
/** The middle of the board, or a spot some cells away from it. */
const at = (right = 0, up = 0) => ({
    x: (gs.getMinX() + gs.getMaxX()) / 2 + right * cell,
    y: (gs.getMinY() + gs.getMaxY()) / 2 + up * cell,
});
const ground = (position = at(), side = 1) => ({ position, across: side, deep: side, stretch: 1.4 });
const site = (right = 0, up = 0, side = 1, depth = 3500) =>
    whirlpoolSite(gs, { ...ground(at(right, up), side), depth });

type PoolMesh = Mesh<MeshGeometry, Shader>;
const uniforms = (mesh: PoolMesh) => mesh.shader!.resources.whirlpool.uniforms as Record<string, number>;

function fixture() {
    const floor = new Container();
    const creatures = new Container();
    const samples: SpellAtmosphereSample[] = [];
    const clock = { now: 1000 };
    const attach = (parent: Container) => (container: Container, zIndex: number) => {
        if (container.parent !== parent) parent.addChild(container);
        container.zIndex = zIndex;
    };
    const vfx = new WhirlpoolVfx(
        attach(floor),
        attach(creatures),
        () => clock.now,
        (sample) => samples.push(sample),
    );
    return {
        floor,
        creatures,
        samples,
        clock,
        vfx,
        water: () => floor.children[0]?.children[0] as PoolMesh,
        lap: () => creatures.children[0]?.children[0] as PoolMesh,
        spray: () => creatures.children[0]?.children[1] as PoolMesh,
        /** Runs `ms` of frames, each with the same held creatures. */
        run(ms: number, held: ReadonlyMap<string, WhirlpoolSite> = new Map()) {
            for (const end = clock.now + ms; clock.now < end;) {
                clock.now = Math.min(end, clock.now + 16);
                vfx.update(held);
            }
        },
    };
}

describe("the Whirlpool that holds a creature", () => {
    test("opens under it, stays exactly as long as the status and leaves nothing behind", () => {
        const f = fixture();
        const held = new Map([["wolf", site()]]);
        f.vfx.update(held);
        expect(f.floor.children).toHaveLength(1);
        expect(f.floor.children[0].zIndex).toBe(WHIRLPOOL_FLOOR_Z);
        // Its front laps over the feet: above this creature's own figure, below the next one's and below its flag.
        expect(f.creatures.children[0].zIndex).toBeGreaterThan(3500);
        expect(f.creatures.children[0].zIndex).toBeLessThan(3501);
        expect(uniforms(f.water())).toMatchObject({ uOpen: 0, uDrain: 0, uFront: 0 });
        expect(uniforms(f.lap()).uFront).toBe(1);

        f.run(WHIRLPOOL_OPEN_MS, held);
        expect(uniforms(f.water()).uOpen).toBe(1);
        // However long the status lasts, the water keeps turning.
        f.run(20_000, held);
        expect(uniforms(f.water())).toMatchObject({ uOpen: 1, uDrain: 0 });
        expect(uniforms(f.water()).uTime).toBeCloseTo((20_000 + WHIRLPOOL_OPEN_MS) / 1000);

        const meshes = [f.water(), f.lap(), f.spray()];
        const geometries = meshes.map((mesh) => mesh.geometry);
        f.run(WHIRLPOOL_DRAIN_MS / 2);
        expect(uniforms(f.water()).uDrain).toBeGreaterThan(0.4);
        expect(uniforms(f.lap()).uDrain).toBe(uniforms(f.water()).uDrain);
        expect(uniforms(f.spray()).uDrain).toBe(uniforms(f.water()).uDrain);
        expect(f.vfx.active).toBe(true);
        f.run(WHIRLPOOL_DRAIN_MS / 2 + 16);
        expect(f.vfx.active).toBe(false);
        expect(f.floor.children).toHaveLength(0);
        expect(f.creatures.children).toHaveLength(0);
        for (const mesh of meshes) expect(mesh.destroyed).toBe(true);
        // A destroyed Pixi geometry has no buffers left.
        for (const geometry of geometries) expect(geometry.buffers).toBeNull();
    });

    test("does not blink when a frame passes without the status", () => {
        const f = fixture();
        const held = new Map([["wolf", site()]]);
        f.vfx.update(held);
        f.run(2000, held);
        const water = f.water();
        f.run(16);
        expect(uniforms(water).uDrain).toBeLessThan(0.05);
        f.run(32, held);
        expect(f.water()).toBe(water);
        expect(uniforms(water)).toMatchObject({ uOpen: 1, uDrain: 0 });
        expect(uniforms(water).uTime).toBeCloseTo(2.048);
    });

    test("drains by itself when a cast never takes hold", () => {
        const f = fixture();
        f.vfx.cast("mirror", site());
        f.vfx.update(new Map());
        f.run(WHIRLPOOL_CAST_MS - 16);
        expect(uniforms(f.water())).toMatchObject({ uOpen: 1, uDrain: 0 });
        f.run(WHIRLPOOL_DRAIN_MS + 32);
        expect(f.vfx.active).toBe(false);
        expect(f.floor.children).toHaveLength(0);
    });

    test("is one pool and one splash for a cast and the status it leaves, and splashes again for a second cast", () => {
        const f = fixture();
        const held = new Map([["wolf", site()]]);
        f.vfx.update(held);
        f.run(96, held);
        f.vfx.cast("wolf", site());
        f.run(16, held);
        expect(f.floor.children).toHaveLength(1);
        expect(uniforms(f.spray()).uTime).toBeCloseTo(0.112);
        f.run(5000, held);
        f.vfx.cast("wolf", site());
        f.run(16, held);
        expect(f.floor.children).toHaveLength(1);
        expect(uniforms(f.spray()).uTime).toBeCloseTo(0.016);
        expect(uniforms(f.water()).uOpen).toBe(1);
        expect(uniforms(f.water()).uTime).toBeGreaterThan(5);
        // The cast's own minimum never outlasts the status by more than the drain once it has passed.
        f.run(WHIRLPOOL_CAST_MS + WHIRLPOOL_DRAIN_MS + 32);
        expect(f.vfx.active).toBe(false);
    });

    test("follows its creature's ground and depth", () => {
        const f = fixture();
        f.vfx.update(new Map([["wolf", site()]]));
        const before = f.water().geometry.positions;
        f.vfx.update(new Map([["wolf", site(0, 0, 1, 3600)]]));
        expect(f.water().geometry.positions).toBe(before);
        expect(f.creatures.children[0].zIndex).toBeCloseTo(3600.3);
        const moved = site(3, 1);
        f.vfx.update(new Map([["wolf", moved]]));
        for (const mesh of [f.water(), f.lap()]) expect(mesh.geometry.positions).toBe(moved.floor);
        const [left, bottom, right] = f.spray().geometry.positions;
        expect((left + right) / 2).toBeCloseTo(moved.center.x, 3);
        expect(bottom).toBeLessThan(moved.center.y);
    });

    test("holds several creatures apart and lets go of each on its own", () => {
        const f = fixture();
        const both = new Map([
            ["wolf", site(-2)],
            ["angel", site(2, 0, 2)],
        ]);
        f.vfx.update(both);
        f.run(1000, both);
        expect(f.floor.children).toHaveLength(2);
        f.run(WHIRLPOOL_DRAIN_MS + 32, new Map([["angel", both.get("angel")!]]));
        expect(f.floor.children).toHaveLength(1);
        expect(f.vfx.siteOf("wolf")).toBeUndefined();
        expect(f.vfx.siteOf("angel")).toBe(both.get("angel")!);
    });

    test("reopens for a creature still held after a rebuilt board destroyed its layer", () => {
        const f = fixture();
        const held = new Map([["wolf", site()]]);
        f.vfx.update(held);
        f.run(1000, held);
        f.creatures.children[0].destroy({ children: true });
        expect(f.floor.children).toHaveLength(0);
        expect(f.vfx.active).toBe(false);
        f.vfx.update(held);
        expect(f.floor.children).toHaveLength(1);
        expect(f.creatures.children).toHaveLength(1);
    });

    test("goes at once when the scene is cleared", () => {
        const f = fixture();
        f.vfx.update(new Map([["wolf", site()]]));
        f.vfx.cast("angel", site(3, 0, 2));
        f.vfx.clear();
        expect(f.vfx.active).toBe(false);
        expect(f.floor.children).toHaveLength(0);
        expect(f.creatures.children).toHaveLength(0);
    });

    test("lights and refracts the board for its splash only: that pass filters the whole world", () => {
        const f = fixture();
        const held = new Map([["wolf", site()]]);
        f.vfx.update(held);
        f.run(200, held);
        expect(f.samples.length).toBeGreaterThan(0);
        expect(f.samples[0]).toMatchObject({ x: site().center.x, y: site().center.y, cool: 1 });
        f.run(WHIRLPOOL_CAST_MS, held);
        f.samples.length = 0;
        f.run(1000, held);
        expect(f.samples).toHaveLength(0);
    });
});

describe("the ground a Whirlpool takes", () => {
    /** The projected floor point `right` and `up` pool radii from the middle. */
    const floorAt = (pool: WhirlpoolSite, right: number, up: number) => {
        const column = Math.round((right / WHIRLPOOL_MESH_REACH / 2 + 0.5) * WHIRLPOOL_GRID),
            row = Math.round((0.5 - up / WHIRLPOOL_MESH_REACH / 2) * WHIRLPOOL_GRID);
        const i = (row * (WHIRLPOOL_GRID + 1) + column) * 2;
        return { x: pool.floor[i], y: pool.floor[i + 1] };
    };

    test("covers the body and a little more, in the painted floor's perspective", () => {
        const one = site();
        const four = site(0, 0, 2);
        const middle = projectBattlefieldPoint(at(), gs);
        // The painted seams are hand-traced, so the pool's middle and the body's differ by a hair.
        expect(Math.abs(one.center.x - middle.x)).toBeLessThan(cell / 50);
        expect(one.center.y).toBeCloseTo(middle.y);
        expect(one.wide / one.cell).toBeCloseTo(0.76);
        expect(four.wide / four.cell).toBeCloseTo(1.26);
        expect(one.scale).toBeCloseTo(1);
        expect(four.scale).toBeCloseTo(1.26 / 0.76);
        expect(floorAt(one, 0, 0).x).toBeCloseTo(middle.x, 3);
        expect(floorAt(one, 0, 0).y).toBeCloseTo(middle.y, 3);
        // A point one reach out is where the board's own projection puts it.
        const right = projectBattlefieldPoint(at(0.76 * WHIRLPOOL_MESH_REACH), gs);
        expect(floorAt(one, WHIRLPOOL_MESH_REACH, 0).x).toBeCloseTo(right.x, 2);
    });

    test("shrinks beside the edge of the board, so its whole rim stays on the floor", () => {
        const corner = { x: gs.getMinX() + cell / 2, y: gs.getMinY() + cell / 2 };
        const edge = whirlpoolSite(gs, ground(corner));
        const low = projectBattlefieldPoint({ x: gs.getMinX(), y: gs.getMinY() }, gs);
        // The waterline, at one radius: inside on both edges, its full reach on the open sides.
        const leftmost = edge.center.x - edge.wide,
            lowest = edge.center.y - edge.tall;
        expect(leftmost).toBeGreaterThan(projectBattlefieldPoint({ x: gs.getMinX(), y: corner.y }, gs).x);
        expect(lowest).toBeGreaterThan(low.y);
        expect(edge.wide / edge.cell).toBeCloseTo((0.5 / 1.06 + 0.76) / 2);
        expect(edge.scale).toBeLessThan(1);
        // The body still stands in the eye: the pool gives way, it does not slide off.
        const stands = projectBattlefieldPoint(corner, gs);
        expect(floorAt(edge, 0, 0).x).toBeCloseTo(stands.x, 3);
        expect(floorAt(edge, 0, 0).y).toBeCloseTo(stands.y, 3);
    });

    test("gives way to the cells a shrinking board has lost", () => {
        const second = { x: gs.getMinX() + cell * 1.5, y: at().y };
        const whole = whirlpoolSite(gs, ground(second));
        const lost = whirlpoolSite(gs, { ...ground(second), narrowed: 1 });
        expect(whole.wide / whole.cell).toBeCloseTo(0.76);
        expect(lost.center.x - lost.wide).toBeGreaterThan(
            projectBattlefieldPoint({ x: gs.getMinX() + cell, y: second.y }, gs).x,
        );
        // Never less than a puddle, even on a cell that is going.
        const going = whirlpoolSite(gs, { ...ground({ x: gs.getMinX() + cell / 2, y: at().y }), narrowed: 1 });
        expect(going.wide / going.cell).toBeGreaterThan(0.4);
    });

    test("is reused while nothing but the depth changes", () => {
        const first = site();
        const again = whirlpoolSite(gs, { ...ground(), depth: 3650 }, first);
        expect(again).toBe(first);
        expect(first.depth).toBe(3650);
        expect(whirlpoolSite(gs, ground(at(1)), first)).not.toBe(first);
        expect(whirlpoolSite(gs, { ...ground(), narrowed: 1 }, first)).not.toBe(first);
        expect(whirlpoolSite(gs, ground()).depth).toBeCloseTo(4000 - projectBattlefieldPoint(at(), gs).y);
    });
});
