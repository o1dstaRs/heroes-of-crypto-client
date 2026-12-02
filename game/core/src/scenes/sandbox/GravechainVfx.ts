import { Container, GlProgram, Mesh, MeshGeometry, Shader } from "pixi.js";
import type { IGravechainWave, HoCMath } from "@heroesofcrypto/common";

import { GRAVECHAIN_MATERIAL, GRAVECHAIN_STYLE as style } from "./GravechainMaterial";

type Link = IGravechainWave["links"][number];

interface Patch {
    mesh: Mesh<MeshGeometry, Shader>;
    parameters: Float32Array;
}

interface ChainLink {
    unitId: string;
    applied: boolean;
    arrival: number;
    chain?: Patch;
    burst?: Patch;
    arrived: boolean;
}

interface ChainWave {
    container: Container;
    links: ChainLink[];
    age: number;
    duration: number;
    onBind: (unitId: string) => void;
}

const vertex = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vPoint;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
void main() {
    vPoint = aUV;
    vColor = uColor * uWorldColorAlpha;
    gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;

const fragment = /* glsl */ `#version 300 es
precision highp float;
in vec2 vPoint;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uGravechain;
${GRAVECHAIN_MATERIAL}
void main() {
    finalColor = gravechainColor(vPoint, uGravechain) * vColor;
}`;

/** Footprint branches unfurl together at each hop; only actual bindings close a shackle. */
export class GravechainVfx {
    private waves: ChainWave[] = [];
    public constructor(private readonly attach: (container: Container) => number) {}
    public get active(): boolean {
        return this.waves.length > 0;
    }
    public spawn(links: readonly Link[], cellSize: number, onBind: (unitId: string) => void): void {
        if (!links.some((link) => link.applied)) return;
        const positions = new Map(links.map((link) => [link.unitId, link.position]));
        const container = new Container();
        const stretch = this.attach(container);
        const draw = typeof document !== "undefined" && Number.isFinite(cellSize) && cellSize > 0;
        const routes = new Container();
        const impacts = new Container();
        container.addChild(routes, impacts);
        const wave: ChainWave = {
            container,
            age: 0,
            duration: Math.max(...links.map((link) => link.depth)) * style.hop + style.afterglow,
            onBind,
            links: links.map((link) => {
                const from = link.fromUnitId ? positions.get(link.fromUnitId) : undefined;
                return {
                    unitId: link.unitId,
                    applied: link.applied,
                    arrival: link.depth * style.hop,
                    chain: draw && from ? routePatch(routes, from, link.position, cellSize, stretch) : undefined,
                    burst: draw ? impactPatch(impacts, link.position, cellSize, stretch, link.applied) : undefined,
                    arrived: false,
                };
            }),
        };
        this.waves.push(wave);
        this.draw(wave);
    }
    public update(dt: number): void {
        for (let index = this.waves.length - 1; index >= 0; index--) {
            const wave = this.waves[index];
            if (!wave.container.destroyed) {
                wave.age += dt;
                this.draw(wave);
            }
            if (wave.container.destroyed || wave.age >= wave.duration) {
                if (!wave.container.destroyed) wave.container.destroy({ children: true });
                this.waves.splice(index, 1);
            }
        }
    }
    public clear(): void {
        for (const wave of this.waves) {
            if (!wave.container.destroyed) wave.container.destroy({ children: true });
        }
        this.waves = [];
    }
    private draw(wave: ChainWave): void {
        for (const link of wave.links) {
            const age = wave.age - link.arrival;
            if (age >= 0 && !link.arrived) {
                link.arrived = true;
                if (link.applied) wave.onBind(link.unitId);
            }
            updatePatch(link.chain, age, -style.travel, style.chainHold + style.chainFade);
            updatePatch(link.burst, age, 0, link.applied ? style.afterglow : style.hop);
        }
    }
}

function routePatch(parent: Container, from: HoCMath.XY, to: HoCMath.XY, cellSize: number, stretch: number) {
    const dx = (to.x - from.x) / cellSize;
    const dy = (to.y - from.y) / (cellSize * stretch);
    const span = Math.hypot(dx, dy);
    if (span < style.minimumSpan) return undefined;
    const cos = dx / span;
    const sin = dy / span;
    return gravechainPatch(
        parent,
        [-style.chainMargin, style.chainBottom, span + style.chainMargin, style.chainTop],
        (x, y) => [from.x + (x * cos - y * sin) * cellSize, from.y + (x * sin + y * cos) * cellSize * stretch],
        span,
        0,
    );
}

function impactPatch(parent: Container, center: HoCMath.XY, cellSize: number, stretch: number, applied: boolean) {
    return gravechainPatch(
        parent,
        [-style.shackleWidth, -style.shackleHeight, style.shackleWidth, style.shackleHeight],
        (x, y) => [center.x + x * cellSize, center.y + y * cellSize * stretch],
        0,
        applied ? 1 : 2,
    );
}

function gravechainPatch(
    parent: Container,
    [left, bottom, right, top]: [number, number, number, number],
    project: (x: number, y: number) => [number, number],
    span: number,
    kind: number,
): Patch {
    const corners = [
        [left, bottom],
        [right, bottom],
        [right, top],
        [left, top],
    ] as const;
    const geometry = new MeshGeometry({
        positions: new Float32Array(corners.flatMap(([x, y]) => project(x, y))),
        uvs: new Float32Array(corners.flat()),
        indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const parameters = new Float32Array([0, span, kind, 0]);
    const shader = new Shader({
        glProgram: GlProgram.from({ name: "gravechain", vertex, fragment, preferredFragmentPrecision: "highp" }),
        resources: { gravechain: { uGravechain: { value: parameters, type: "vec4<f32>" } } },
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.visible = false;
    mesh.once("destroyed", () => {
        shader.destroy();
        geometry.destroy(true);
    });
    parent.addChild(mesh);
    return { mesh, parameters };
}

function updatePatch(patch: Patch | undefined, age: number, start: number, end: number): void {
    if (!patch || patch.mesh.destroyed) return;
    patch.mesh.visible = age >= start && age < end;
    if (patch.mesh.visible) patch.parameters[0] = age;
}
