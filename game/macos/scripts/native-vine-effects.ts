import type { Texture as PixiTexture } from "pixi.js";

import { VineLayer, type IVineCell } from "../../core/src/scenes/sandbox/VineLayer";
import { VINE_LAYER_TIME_SCALE } from "../../core/src/settings/vineThrowTiming";
import { vinePathCells } from "../../heroes-of-crypto-common/src/spells/vines";
import { type Container, Graphics, recordLayer } from "./spell-drawing";
import { Mesh, Texture } from "./vine-drawing";

type Point = { x: number; y: number };
type Projection = Point & { cellSize: number; cellPoints: number[] };
type Cast = { origin: Point; cells: Point[]; releases: number };

let clock = 0;
let previous: number | undefined;
let projection = new Map<number, Projection>();
let layer: VineLayer | undefined;
const key = ({ x, y }: Point) => (x << 8) | y;
Object.assign(globalThis, { performance: { now: () => clock * 1000 } });

function updateProjection(cells: readonly (Projection & { cell: Point })[]): void {
    projection = new Map(cells.map((entry) => [key(entry.cell), entry]));
    layer?.invalidateProjection();
}

function resetVines(width: number, height: number): VineLayer {
    layer?.destroy();
    const art = width > 0 && height > 0 ? new Texture(width, height) : undefined;
    layer = new VineLayer(() => art as unknown as PixiTexture | undefined);
    previous = undefined;
    return layer;
}

function barkVertices(mesh: Mesh, aspect: number): number[] {
    const mask = mesh.mask?.context.shapes[0]?.shape;
    if (mask?.kind !== "points") return [];
    const points = mask.points;
    const count = points.length / 4;
    if (count < 2) return [];
    const position = mesh.geometry.getBuffer("aPosition").data;
    const uv = mesh.geometry.getBuffer("aUV").data;
    const last = (count - 1) * 4;
    const start = last - 4;
    // The web mask cuts both rope edges at the same fraction of the final segment. Trim the
    // triangle strip there and interpolate the UV too, so the painted bark never stretches.
    const lx = points[(count - 1) * 2] - position[start];
    const ly = points[(count - 1) * 2 + 1] - position[start + 1];
    const dx = position[last] - position[start];
    const dy = position[last + 1] - position[start + 1];
    const fraction = Math.max(0, Math.min(1, (lx * dx + ly * dy) / (dx * dx + dy * dy || 1)));
    const vertices: number[] = [];
    for (const index of mesh.geometry.indices.subarray(0, (count - 1) * 6)) {
        const row = index >> 1;
        const side = index & 1;
        const offset = side ? points.length - (row + 1) * 2 : row * 2;
        const u = row === count - 1 ? uv[start] + (uv[last] - uv[start]) * fraction : uv[index * 2];
        vertices.push(points[offset], -points[offset + 1] * aspect, u, uv[index * 2 + 1]);
    }
    return vertices;
}

function particleVertices(mesh: Mesh, aspect: number): number[] {
    const { a, b, c, d, tx, ty } = mesh.getGlobalTransform();
    const positions = mesh.geometry.getBuffer("aPosition").data;
    const uvs = mesh.geometry.getBuffer("aUV").data;
    const vertices: number[] = [];
    for (const index of mesh.geometry.indices) {
        const offset = index * 2;
        const x = positions[offset],
            y = positions[offset + 1];
        vertices.push(a * x + c * y + tx, -(b * x + d * y + ty) * aspect, uvs[offset], uvs[offset + 1]);
    }
    return vertices;
}

function frame(now: number, cells: IVineCell[], casts: Cast[], cellSize: number, reduceMotion = false, aspect = 1) {
    const vines = layer ?? resetVines(0, 0);
    clock = now;
    const dt = previous !== undefined ? Math.min(0.05, Math.max(0, now - previous)) * VINE_LAYER_TIME_SCALE : 0;
    previous = now;
    for (const cast of casts) {
        vines.delayGrowth(cast.cells, reduceMotion ? 0 : Math.max(0, cast.releases - now) * 1000, cast.origin);
    }
    const toWorld = (cell: Point) => projection.get(key(cell));
    vines.update(reduceMotion ? 0 : dt, cells, cellSize, toWorld);
    if (reduceMotion) vines.update(1, cells, cellSize, toWorld);
    const root = vines.getContainer() as unknown as Container;
    const [ground] = root.children;
    const meshes: number[] = [];
    function draw(node: Container): void {
        if (!node.visible || !node.renderable || node.destroyed || node.alpha <= 0) return;
        if (node instanceof Mesh) {
            const { vine, particle } = node.shader.resources;
            if (vine) {
                const vertices = barkVertices(node, aspect);
                if (vertices.length) {
                    meshes.push(
                        0,
                        vine.uniforms.uTime,
                        vine.uniforms.uLife,
                        node.tint,
                        node.alpha,
                        vertices.length / 4,
                    );
                    meshes.push(...vertices);
                }
            } else if (particle && !reduceMotion) {
                const { uAge, uSeed, uKind } = particle.uniforms;
                const vertices = particleVertices(node, aspect);
                meshes.push(node.blendMode === "add" ? 2 : 1, uAge, uSeed, uKind, node.alpha, vertices.length / 4);
                meshes.push(...vertices);
            }
        }
        for (const child of node.children) draw(child);
    }
    draw(root);
    return {
        geometry: ground instanceof Graphics ? recordLayer(ground, [1, 0, 0, -aspect, 0, 0]) : new Float32Array(),
        meshes: new Float32Array(meshes),
        active: vines.active,
    };
}

function aim(origin: Point, target: Point, blockers: Point[]): { cells: Point[]; blocked: boolean } {
    const path = vinePathCells(origin, target);
    const occupied = new Set(blockers.map(key));
    const blocked = path.findIndex((cell, i) => i < path.length - 1 && occupied.has(key(cell)));
    return { cells: blocked < 0 ? path : path.slice(0, blocked + 1), blocked: blocked >= 0 };
}

Object.assign(globalThis, { vineEffects: { updateProjection, resetVines, frame, aim } });
