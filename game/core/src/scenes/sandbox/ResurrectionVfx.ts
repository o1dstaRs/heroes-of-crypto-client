import { type GridSettings, type HoCMath } from "@heroesofcrypto/common";
import { Container, GlProgram, Mesh, MeshGeometry, Shader } from "pixi.js";
import { RESURRECTION_BURST_DURATION_MS } from "../../settings/statusEffectTiming";
import { rotatingAuraProjection } from "../RotatingAuraProjection";
import { projectBattlefieldPoint } from "./BattlefieldVisualGrid";
import {
    RESURRECTION_LIGHT_FRAGMENT as LIGHT_FRAGMENT,
    RESURRECTION_SIGIL_FRAGMENT as SIGIL_FRAGMENT,
    RESURRECTION_VERTEX as VERTEX,
} from "./ResurrectionShaders";

/**
 * On the floor: over the terrain, cell highlights (60) and hover silhouettes (110), under the units
 * container (1000), so creatures standing on the sigil cover it.
 */
export const RESURRECTION_SIGIL_Z = 120;
/** Over every figure, so the light reads on the body it raises instead of hiding behind it. */
export const RESURRECTION_LIGHT_Z = 4560;

interface ResurrectionBurst {
    container: Container;
    meshes: Mesh<MeshGeometry, Shader>[];
    startedAtMs: number;
}

function createMesh(geometry: MeshGeometry, name: string, fragment: string, uniforms: Record<string, number>) {
    const shader = new Shader({
        glProgram: GlProgram.from({ name, vertex: VERTEX, fragment }),
        resources: {
            resurrection: Object.fromEntries(
                Object.entries(uniforms).map(([key, value]) => [key, { value, type: "f32" }]),
            ),
        },
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.label = name;
    mesh.eventMode = "none";
    mesh.blendMode = "add";
    mesh.once("destroyed", () => {
        shader.destroy();
        geometry.destroy(true);
    });
    return mesh;
}

/**
 * Resurrection: a pillar of light comes down on the fallen stack, flashes as it stands, and leaves a golden
 * sigil and rising sparks. It runs on a real-time clock, like the rise it accompanies.
 */
export class ResurrectionVfx {
    private bursts: ResurrectionBurst[] = [];
    public constructor(
        private readonly attach: (container: Container, zIndex: number) => number,
        private readonly now: () => number = () => performance.now(),
    ) {}
    public get active(): boolean {
        return this.bursts.length > 0;
    }
    /** All live bursts' top-level containers (the pillar over the figures, then the sigil under them). */
    public get containers(): Container[] {
        return this.bursts.map((burst) => burst.container);
    }
    /**
     * @param position the raised stack's board position, before the battlefield projection.
     * @param large a 2x2 creature gets a wider pillar and sigil.
     */
    public spawn(position: HoCMath.XY, gs: GridSettings, large = false): void {
        const cell = gs.getCellSize();
        const scale = large ? 1.4 : 1;
        const visual = projectBattlefieldPoint(position, gs);
        const container = new Container();
        container.label = "resurrection";
        const stretch = this.attach(container, RESURRECTION_LIGHT_Z) || 1;
        const sigilLayer = new Container();
        sigilLayer.label = "resurrection-sigil";
        this.attach(sigilLayer, RESURRECTION_SIGIL_Z);
        const meshes: Mesh<MeshGeometry, Shader>[] = [];

        const width = cell * 3.2 * scale;
        const below = cell * 0.55 * scale;
        const height = cell * 6 * scale;
        const total = below + height;
        const left = visual.x - width / 2;
        const right = visual.x + width / 2;
        const bottom = visual.y - below;
        const top = visual.y + height;
        const pillar = createMesh(
            new MeshGeometry({
                positions: new Float32Array([left, bottom, right, bottom, right, top, left, top]),
                uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
                indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
            }),
            "resurrection-light",
            LIGHT_FRAGMENT,
            {
                uProgress: 0,
                uTime: 0,
                uAspect: (width * stretch) / total,
                uBody: (below + cell * 0.75 * scale) / total,
                uCell: (cell * scale) / total,
            },
        );
        container.addChild(pillar);
        meshes.push(pillar);

        const radius = cell * 1.25 * scale;
        const projection = rotatingAuraProjection(position, radius, radius, 0, gs, 0, 1, 0.5);
        if (projection) {
            const sigil = createMesh(
                new MeshGeometry({
                    positions: projection.positions,
                    uvs: projection.uvs,
                    indices: projection.indices,
                }),
                "resurrection-sigil",
                SIGIL_FRAGMENT,
                { uProgress: 0, uTime: 0 },
            );
            sigilLayer.addChild(sigil);
            meshes.push(sigil);
        }
        // The sigil layer lives and dies with the pillar's container.
        container.once("destroyed", () => sigilLayer.destroy({ children: true }));
        this.bursts.push({ container, meshes, startedAtMs: this.now() });
        this.update();
    }
    public update(): void {
        const now = this.now();
        for (let index = this.bursts.length - 1; index >= 0; index--) {
            const burst = this.bursts[index];
            const ageMs = Math.max(0, now - burst.startedAtMs);
            if (ageMs >= RESURRECTION_BURST_DURATION_MS) {
                burst.container.destroy({ children: true });
                this.bursts.splice(index, 1);
                continue;
            }
            for (const mesh of burst.meshes) {
                const group = mesh.shader?.resources.resurrection;
                if (!group) continue;
                group.uniforms.uProgress = ageMs / RESURRECTION_BURST_DURATION_MS;
                group.uniforms.uTime = ageMs / 1000;
                group.update();
            }
        }
    }
    public clear(): void {
        for (const burst of this.bursts) burst.container.destroy({ children: true });
        this.bursts = [];
    }
}
