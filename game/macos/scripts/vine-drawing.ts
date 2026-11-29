import { Container as DisplayContainer, type Graphics } from "./spell-drawing";

export { GlProgram, Graphics } from "./spell-drawing";

export class Container extends DisplayContainer {
    setChildIndex(child: DisplayContainer, index: number): void {
        const oldIndex = this.children.indexOf(child);
        if (oldIndex >= 0 && oldIndex !== index) {
            this.children.splice(oldIndex, 1);
            this.children.splice(index, 0, child);
        }
    }
}

type Point = { x: number; y: number };

class VertexBuffer {
    readonly data: Float32Array;

    constructor(values: ArrayLike<number>) {
        this.data = Float32Array.from(values);
    }

    update(): void {}
}

export class MeshGeometry {
    private readonly position: VertexBuffer;
    private readonly uv: VertexBuffer;
    readonly indices: Uint32Array;

    constructor(options: { positions: ArrayLike<number>; uvs: ArrayLike<number>; indices: ArrayLike<number> }) {
        this.position = new VertexBuffer(options.positions);
        this.uv = new VertexBuffer(options.uvs);
        this.indices = Uint32Array.from(options.indices);
    }

    getBuffer(name: "aPosition" | "aUV"): VertexBuffer {
        return name === "aPosition" ? this.position : this.uv;
    }

    destroy(): void {}
}

/** The same two vertices per spline point as Pixi's RopeGeometry. */
export class RopeGeometry extends MeshGeometry {
    constructor(private readonly options: { points: Point[]; width: number }) {
        const { points } = options;
        const indices: number[] = [];
        const uvs: number[] = [];
        for (let i = 0; i < points.length; i++) {
            const u = i / Math.max(1, points.length - 1);
            uvs.push(u, 0, u, 1);
            if (i < points.length - 1) {
                const a = i * 2;
                indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
            }
        }
        super({ positions: new Float32Array(points.length * 4), uvs, indices });
        this.updateVertices();
    }

    updateVertices(): void {
        const { points, width } = this.options;
        const vertices = this.getBuffer("aPosition").data;
        for (let i = 0; i < points.length; i++) {
            const previous = points[Math.max(0, i - 1)];
            const next = points[Math.min(i + 1, points.length - 1)];
            const x = next.y - previous.y;
            const y = previous.x - next.x;
            const length = Math.hypot(x, y);
            const halfWidth = length < 1e-6 ? 0 : width / (2 * length);
            const { x: cx, y: cy } = points[i];
            vertices.set([cx + x * halfWidth, cy + y * halfWidth, cx - x * halfWidth, cy - y * halfWidth], i * 4);
        }
    }
}

export class Texture {
    readonly source = { style: { addressModeU: "clamp-to-edge" }, alphaMode: "premultiply-alpha" };

    constructor(
        public readonly width: number,
        public readonly height: number,
    ) {}
}

type Resource = Record<string, { value: number }>;

function capture(uniformGroup: Resource | undefined): { uniforms: Record<string, number> } | undefined {
    if (!uniformGroup) return undefined;
    return { uniforms: Object.fromEntries(Object.entries(uniformGroup).map(([name, value]) => [name, value.value])) };
}

export class Shader {
    readonly resources;

    constructor({ resources }: { resources: { vine?: Resource; particle?: Resource } }) {
        this.resources = { vine: capture(resources.vine), particle: capture(resources.particle) };
    }

    destroy(): void {}
}

export class Mesh extends Container {
    readonly geometry: MeshGeometry;
    readonly shader: Shader;
    mask?: Graphics;
    tint = 0xffffff;

    constructor(options: { geometry: MeshGeometry; shader: Shader }) {
        super();
        this.geometry = options.geometry;
        this.shader = options.shader;
    }
}
