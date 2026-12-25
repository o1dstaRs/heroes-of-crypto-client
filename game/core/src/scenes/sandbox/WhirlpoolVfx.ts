import type { GridSettings, HoCMath } from "@heroesofcrypto/common";
import { Container, GlProgram, Mesh, MeshGeometry, Shader } from "pixi.js";
import { projectBattlefieldPoint } from "../../pixi/battlefieldArtwork";
import type { SpellAtmosphereEmitter } from "./SpellAtmosphere";
import {
    WHIRLPOOL_FRAGMENT,
    WHIRLPOOL_MESH_REACH,
    WHIRLPOOL_SPRAY_FRAGMENT,
    WHIRLPOOL_VERTEX,
} from "./WhirlpoolShaders";

/** The water breaks open around the creature. */
export const WHIRLPOOL_OPEN_MS = 600;
/** A cast whose status never takes hold still shows its pool this long before it drains. */
export const WHIRLPOOL_CAST_MS = 1100;
/** Once the status is over the pool empties this fast. */
export const WHIRLPOOL_DRAIN_MS = 550;
/** On the floor: over smoke, vines and fire walls (50-53), under cell highlights (60) and every creature. */
export const WHIRLPOOL_FLOOR_Z = 54;
/** Just over the held creature's own figure, under its flag (+1). */
const LAP_ABOVE_CREATURE = 0.3;
/** Room around the pool for the drops that fly off it, in cells. */
const SPRAY_MARGIN = 0.5;
const SPRAY_BELOW = 0.35;
const SPRAY_ABOVE = 1.2;

/** The floor under a pool is a grid this many squares a side, its first row the farthest. */
export const WHIRLPOOL_GRID = 12;
const GRID_UVS = new Float32Array((WHIRLPOOL_GRID + 1) ** 2 * 2);
const GRID_INDICES = new Uint32Array(WHIRLPOOL_GRID ** 2 * 6);
for (let row = 0, vertex = 0, index = 0; row <= WHIRLPOOL_GRID; row++) {
    for (let column = 0; column <= WHIRLPOOL_GRID; column++, vertex++) {
        GRID_UVS.set([column / WHIRLPOOL_GRID, row / WHIRLPOOL_GRID], vertex * 2);
        if (row === WHIRLPOOL_GRID || column === WHIRLPOOL_GRID) continue;
        const below = vertex + WHIRLPOOL_GRID + 1;
        GRID_INDICES.set([vertex, below, vertex + 1, vertex + 1, below, below + 1], index);
        index += 6;
    }
}

/** Half a pool's extent along a body side `cells` long, in cells: its own ground and a little of its neighbours'. */
const reach = (cells: number): number => 0.76 + 0.5 * (cells - 1);
/** Its waterline wavers this far past its radius; next to the edge of the board the pool shrinks to stay on it. */
const WAVER = 1.06;

/** Where a pool lies, as drawn. */
export interface WhirlpoolSite {
    /** Changes whenever anything but the depth does. */
    key: string;
    /** The pool's middle. */
    center: Readonly<HoCMath.XY>;
    /** One cell across at this spot, and how much taller than wide the board squashes it. */
    cell: number;
    stretch: number;
    /** The pool's half extents. */
    wide: number;
    tall: number;
    /** Its size against a one-cell creature's pool. */
    scale: number;
    /** The held creature's own z. */
    depth: number;
    /** The projected points of the floor grid, which reaches `WHIRLPOOL_MESH_REACH` radii out. */
    floor: Float32Array;
}

/** The ground a body stands on, in board coordinates. */
export interface WhirlpoolGround {
    position: Readonly<HoCMath.XY>;
    /** The body's sides, in cells. */
    across: number;
    deep: number;
    /** Rings of cells the board has already lost. */
    narrowed?: number;
    stretch: number;
    /** Without one the pool sorts where a creature standing there would. */
    depth?: number;
}

export function whirlpoolSite(gs: GridSettings, ground: WhirlpoolGround, previous?: WhirlpoolSite): WhirlpoolSite {
    const { position, across, deep, narrowed = 0, stretch, depth } = ground;
    const { x, y } = position;
    const board = [gs.getMinX(), gs.getMaxX(), gs.getMinY(), gs.getMaxY()];
    const key = [x, y, across, deep, narrowed, stretch, ...board].join(":");
    if (previous?.key === key) {
        previous.depth = depth ?? previous.depth;
        return previous;
    }
    // The macOS client lays its board out in screen points, where a row is lower than a column is wide.
    const column = (board[1] - board[0]) / gs.getGridSize(),
        row = (board[3] - board[2]) / gs.getGridSize();
    const radius = (side: number, room: number) => Math.min(reach(side), Math.max(0.4, (room - narrowed) / WAVER));
    const left = radius(across, (x - board[0]) / column),
        right = radius(across, (board[1] - x) / column),
        near = radius(deep, (y - board[2]) / row),
        far = radius(deep, (board[3] - y) / row);
    const floor = new Float32Array(GRID_UVS.length);
    const point = { x: 0, y: 0 },
        drawn = { x: 0, y: 0 };
    for (let i = 0; i < floor.length; i += 2) {
        const dx = (GRID_UVS[i] * 2 - 1) * WHIRLPOOL_MESH_REACH,
            dy = (1 - GRID_UVS[i + 1] * 2) * WHIRLPOOL_MESH_REACH;
        point.x = x + dx * (dx < 0 ? left : right) * column;
        point.y = y + dy * (dy < 0 ? near : far) * row;
        projectBattlefieldPoint(point, gs, drawn);
        floor[i] = drawn.x;
        floor[i + 1] = drawn.y;
    }
    const middle = projectBattlefieldPoint({ x, y }, gs);
    const west = projectBattlefieldPoint({ x: x - left * column, y }, gs).x,
        east = projectBattlefieldPoint({ x: x + right * column, y }, gs).x;
    return {
        key,
        center: { x: (west + east) / 2, y: middle.y },
        cell: (east - west) / (left + right),
        stretch,
        wide: (east - west) / 2,
        tall: middle.y - projectBattlefieldPoint({ x, y: y - near * row }, gs).y,
        scale: Math.sqrt((left + right) * (near + far)) / (2 * reach(1)),
        depth: depth ?? 4000 - middle.y,
        floor,
    };
}

type PoolMesh = Mesh<MeshGeometry, Shader>;
/** One name, one compiled program: the water under the creature and over its feet is the same shader. */
const WATER = { name: "whirlpool", vertex: WHIRLPOOL_VERTEX, fragment: WHIRLPOOL_FRAGMENT };
const SPRAY = { name: "whirlpool-spray", vertex: WHIRLPOOL_VERTEX, fragment: WHIRLPOOL_SPRAY_FRAGMENT };

interface Pool {
    site: WhirlpoolSite;
    /** Under the creature. */
    floor: Container;
    /** Over its feet. */
    beside: Container;
    water: PoolMesh;
    lap: PoolMesh;
    spray: PoolMesh;
    openedAt: number;
    splashedAt: number;
    /** A cast keeps its pool until then, held or not. */
    castUntil: number;
    /** 0 full, 1 gone. */
    drain: number;
}

function createMesh(
    label: string,
    program: typeof WATER,
    geometry: MeshGeometry,
    uniforms: Record<string, number>,
): PoolMesh {
    const shader = new Shader({
        glProgram: GlProgram.from(program),
        resources: {
            whirlpool: Object.fromEntries(
                Object.entries(uniforms).map(([key, value]) => [key, { value, type: "f32" }]),
            ),
        },
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.label = label;
    mesh.eventMode = "none";
    mesh.once("destroyed", () => {
        shader.destroy();
        geometry.destroy(true);
    });
    return mesh;
}

function setUniforms(mesh: PoolMesh, values: Record<string, number>): void {
    const group = mesh.shader?.resources.whirlpool;
    if (!group) return;
    Object.assign(group.uniforms, values);
    group.update();
}

/**
 * Whirlpool: water breaks open under a creature, holds it for as long as the status does, and drains away when that
 * ends. The status alone keeps a pool: whatever takes it off the creature, or the creature off the board, drains it.
 * It runs on a real-time clock and follows its creature by id, so rebuilding the board does not restart it.
 */
export class WhirlpoolVfx {
    private readonly pools = new Map<string, Pool>();
    private updatedAt?: number;
    public constructor(
        private readonly attachFloor: (container: Container, zIndex: number) => void,
        /** Attaches among the creatures, where z is their depth. */
        private readonly attachBeside: (container: Container, zIndex: number) => void,
        private readonly now: () => number = () => performance.now(),
        private readonly emitAtmosphere?: SpellAtmosphereEmitter,
    ) {}
    public get active(): boolean {
        return this.pools.size > 0;
    }
    /** The site a creature's pool was last drawn at, for `whirlpoolSite` to reuse while nothing moves. */
    public siteOf(id: string): WhirlpoolSite | undefined {
        return this.pools.get(id)?.site;
    }
    /** The spell lands. In a pool that has stood for a while, the water leaps up again. */
    public cast(id: string, site: WhirlpoolSite): void {
        const now = this.now();
        const pool = this.pools.get(id) ?? this.open(id, site, now);
        this.place(pool, site);
        // The status may show a moment before its cast does: that is one splash, not two.
        if (now - pool.splashedAt > WHIRLPOOL_OPEN_MS) pool.splashedAt = now;
        pool.castUntil = now + WHIRLPOOL_CAST_MS;
    }
    /** @param held every creature the status holds right now, by id. */
    public update(held: ReadonlyMap<string, WhirlpoolSite>): void {
        const now = this.now();
        const elapsed = Math.max(0, now - (this.updatedAt ?? now));
        this.updatedAt = now;
        for (const [id, site] of held) this.place(this.pools.get(id) ?? this.open(id, site, now), site);
        for (const [id, pool] of this.pools) {
            const kept = held.has(id) || now < pool.castUntil;
            pool.drain = Math.max(0, Math.min(1, pool.drain + ((kept ? -1 : 1) * elapsed) / WHIRLPOOL_DRAIN_MS));
            if (pool.drain >= 1) this.close(id, pool);
            else this.paint(pool, now);
        }
    }
    public clear(): void {
        for (const [id, pool] of this.pools) this.close(id, pool);
    }
    private open(id: string, site: WhirlpoolSite, now: number): Pool {
        const floorGeometry = () => new MeshGeometry({ positions: site.floor, uvs: GRID_UVS, indices: GRID_INDICES });
        const surface = { uTime: 0, uOpen: 0, uDrain: 0, uScale: site.scale };
        const pool: Pool = {
            site,
            floor: new Container(),
            beside: new Container(),
            water: createMesh("whirlpool-water", WATER, floorGeometry(), { ...surface, uFront: 0 }),
            lap: createMesh("whirlpool-lap", WATER, floorGeometry(), { ...surface, uFront: 1 }),
            spray: createMesh(
                "whirlpool-spray",
                SPRAY,
                new MeshGeometry({
                    positions: new Float32Array(8),
                    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
                    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
                }),
                { uTime: 0, uOpen: 0, uDrain: 0, uWide: 1, uTall: 1, uSpanX: 1, uSpanY: 1, uFloor: 0 },
            ),
            openedAt: now,
            splashedAt: now,
            castUntil: 0,
            drain: 0,
        };
        pool.floor.label = "whirlpool";
        pool.beside.label = "whirlpool-front";
        pool.floor.eventMode = pool.beside.eventMode = "none";
        pool.floor.addChild(pool.water);
        pool.beside.addChild(pool.lap, pool.spray);
        this.pools.set(id, pool);
        this.attachFloor(pool.floor, WHIRLPOOL_FLOOR_Z);
        // A torn-down board destroys whatever stood among its creatures; the rest of that pool goes with it.
        for (const layer of [pool.floor, pool.beside]) {
            layer.once("destroyed", () => {
                if (this.pools.get(id) === pool) this.close(id, pool);
            });
        }
        this.placeSpray(pool);
        return pool;
    }
    private place(pool: Pool, site: WhirlpoolSite): void {
        const moved = pool.site.key !== site.key;
        pool.site = site;
        this.attachBeside(pool.beside, site.depth + LAP_ABOVE_CREATURE);
        if (!moved) return;
        for (const mesh of [pool.water, pool.lap]) {
            mesh.geometry.positions = site.floor;
            setUniforms(mesh, { uScale: site.scale });
        }
        this.placeSpray(pool);
    }
    /** The spray stands upright: a quad in cells, squashed with the board and stretched back on the screen. */
    private placeSpray({ site, spray }: Pool): void {
        const { center, cell, stretch, wide, tall } = site;
        const high = cell * stretch;
        const uWide = wide / cell,
            uTall = tall / high,
            uSpanX = 2 * (uWide + SPRAY_MARGIN),
            uFloor = uTall + SPRAY_BELOW,
            uSpanY = uFloor + SPRAY_ABOVE;
        const left = center.x - (uSpanX * cell) / 2,
            right = left + uSpanX * cell,
            bottom = center.y - uFloor * high,
            top = bottom + uSpanY * high;
        spray.geometry.positions = new Float32Array([left, bottom, right, bottom, right, top, left, top]);
        setUniforms(spray, { uWide, uTall, uSpanX, uSpanY, uFloor });
    }
    private paint(pool: Pool, now: number): void {
        const uDrain = pool.drain;
        const age = Math.max(0, now - pool.openedAt);
        const surface = { uTime: age / 1000, uOpen: Math.min(1, age / WHIRLPOOL_OPEN_MS), uDrain };
        setUniforms(pool.water, surface);
        setUniforms(pool.lap, surface);
        const splash = Math.max(0, now - pool.splashedAt);
        setUniforms(pool.spray, {
            uTime: splash / 1000,
            uOpen: Math.min(1, splash / WHIRLPOOL_OPEN_MS),
            uDrain,
        });
        // The cold flash and the refraction belong to the splash. They filter the whole board, so they never idle.
        const flash = Math.max(0, 1 - splash / WHIRLPOOL_CAST_MS) * (1 - uDrain);
        if (flash > 0) {
            const { center, wide, tall } = pool.site;
            this.emitAtmosphere?.({
                x: center.x,
                y: center.y,
                width: wide,
                height: tall,
                light: flash * 0.16,
                water: flash,
                cool: 1,
            });
        }
    }
    private close(id: string, pool: Pool): void {
        if (this.pools.get(id) === pool) this.pools.delete(id);
        for (const layer of [pool.floor, pool.beside]) {
            if (!layer.destroyed) layer.destroy({ children: true });
        }
    }
}
