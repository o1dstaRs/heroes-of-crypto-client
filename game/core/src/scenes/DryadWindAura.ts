import { type GridSettings, type HoCMath } from "@heroesofcrypto/common";
import { Container, Mesh, MeshGeometry, type Shader } from "pixi.js";
import { arachnaWebProjection } from "./ArachnaQueenWebAura";
import { auraProjectionKey } from "./auraProjectionKey";
import { whiteTigerPawProjection } from "./WhiteTigerPawAura";
import { createDryadWindShader } from "./DryadWindShader";

type Entry = { meshes: Mesh<MeshGeometry, Shader>[]; layout: string; seen: number };
const owners = new WeakMap<Container, Map<string, Entry>>();
export const DRYAD_WIND_AURA_LIMIT = 16;

export function resetDryadWindAuras(container?: Container, now = performance.now()): void {
    if (!container) return;
    const entries = owners.get(container);
    if (!entries) return;
    for (const [id, entry] of entries) {
        for (const mesh of entry.meshes) mesh.visible = false;
        if (entry.meshes.some((mesh) => mesh.destroyed) || now - entry.seen > 5000) {
            for (const mesh of entry.meshes) if (!mesh.destroyed) mesh.destroy();
            entries.delete(id);
        }
    }
}

/** Circular wind waves with an inward range ribbon for the Peasant. */
export function drawDryadWindAura(
    container: Container | undefined,
    center: HoCMath.XY,
    footprint: { width: number; height: number },
    range: number,
    gs: GridSettings,
    ownerId: string,
    alpha: number,
    narrowing = 0,
    now = performance.now(),
    inward = false,
): void {
    if (!container || !(alpha > 0) || !(range > 0)) return;
    let entries = owners.get(container);
    if (!entries) owners.set(container, (entries = new Map()));
    let entry = entries.get(ownerId);
    if (entry && (entry.meshes.length !== (inward ? 2 : 1) || entry.meshes.some((mesh) => mesh.destroyed))) {
        for (const mesh of entry.meshes) if (!mesh.destroyed) mesh.destroy();
        entries.delete(ownerId);
        entry = undefined;
    }
    const layout = auraProjectionKey(center, footprint, range, gs, narrowing);
    if (!entry || entry.layout !== layout) {
        const field = arachnaWebProjection(center, footprint, range, gs, narrowing);
        const ribbon = inward ? whiteTigerPawProjection(center, footprint, range, gs, narrowing) : undefined;
        if (!field || (inward && !ribbon)) {
            if (entry) for (const mesh of entry.meshes) mesh.visible = false;
            return;
        }
        const aspect = (range * 2 + footprint.width) / (range * 2 + footprint.height);
        const projections = ribbon ? [field, ribbon] : [field];
        const perimeter = ribbon?.perimeter ?? 1;
        if (entry) {
            entry.meshes.forEach((mesh, i) => {
                mesh.geometry.positions = projections[i].positions;
                mesh.geometry.uvs = projections[i].uvs;
                mesh.geometry.indices = projections[i].indices;
                mesh.shader!.resources.aura.uniforms.uPerimeter = perimeter;
                mesh.shader!.resources.aura.uniforms.uAspect = aspect;
            });
            entry.layout = layout;
        } else {
            if (entries.size >= DRYAD_WIND_AURA_LIMIT) {
                const oldest = [...entries].reduce((a, b) => (a[1].seen < b[1].seen ? a : b));
                for (const mesh of oldest[1].meshes) mesh.destroy();
                entries.delete(oldest[0]);
            }
            const meshes = projections.map((projection, i) => {
                const geometry = new MeshGeometry(projection);
                const shader = createDryadWindShader(perimeter, aspect, i === 0);
                const mesh = new Mesh({ geometry, shader });
                mesh.label = i === 0 ? "dryad-wind-waves" : "dryad-wind-perimeter";
                mesh.eventMode = "none";
                mesh.once("destroyed", () => {
                    geometry.destroy(true);
                    shader.destroy();
                });
                container.addChild(mesh);
                return mesh;
            });
            entry = { meshes, layout, seen: now };
            entries.set(ownerId, entry);
        }
    }
    for (const mesh of entry.meshes) {
        mesh.visible = true;
        mesh.alpha = Math.min(1, alpha);
        mesh.shader!.resources.aura.uniforms.uTime = now / 1000;
        mesh.shader!.resources.aura.uniforms.uInward = inward ? 1 : 0;
    }
    entry.seen = now;
}
