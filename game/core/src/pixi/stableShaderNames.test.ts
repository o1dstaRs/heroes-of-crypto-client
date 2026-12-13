import { afterEach, beforeEach, expect, test } from "bun:test";
import { DOMAdapter, GlProgram } from "pixi.js";

import { installStableShaderNames, nameShaderSource } from "./stableShaderNames";

const vertex = (n: number) =>
    `in vec2 aPosition;\nout vec2 vUv;\nvoid main(){ vUv = aPosition * ${n}.0; gl_Position = vec4(aPosition, 0.0, 1.0); }`;
const fragment = (n: number) =>
    `#version 300 es\nprecision mediump float;\nin vec2 vUv;\nout vec4 color;\nvoid main(){ color = vec4(vUv, ${n}.0, 1.0); }`;
const shaderNames = (text: string | undefined) => text?.match(/#define SHADER_NAME .*/g) ?? [];

// Pixi probes the fragment precision on a canvas; tests have no DOM.
const adapter = DOMAdapter.get();
beforeEach(() => {
    DOMAdapter.set({ ...adapter, createCanvas: () => ({ getContext: () => null }) as unknown as HTMLCanvasElement });
});
afterEach(() => DOMAdapter.set(adapter));

test("a shader's compiled text does not depend on which other shaders were built before it", () => {
    installStableShaderNames();
    const seed = 9000 + Math.floor(Math.random() * 1000);
    const early = GlProgram.from({ vertex: vertex(seed), fragment: fragment(seed) });
    // Other unnamed programs, some sharing a name, and a destroyed-then-rebuilt one: Pixi would have numbered
    // each of these, shifting the next program's name.
    for (let i = 1; i <= 3; i++)
        GlProgram.from({ vertex: vertex(seed + i), fragment: fragment(seed + i), name: "glow" });
    const vertexText = early.vertex;
    const fragmentText = early.fragment;
    early.destroy();
    const rebuilt = GlProgram.from({ vertex: vertex(seed), fragment: fragment(seed) });
    expect(rebuilt).not.toBe(early);
    expect(rebuilt.vertex).toBe(vertexText);
    expect(rebuilt.fragment).toBe(fragmentText);
    // One name per stage, and the version directive still comes first.
    expect(shaderNames(rebuilt.fragment)).toHaveLength(1);
    expect(shaderNames(rebuilt.vertex)).toHaveLength(1);
    expect(rebuilt.fragment?.startsWith("#version 300 es")).toBe(true);
    expect(rebuilt.vertex?.startsWith("#version 300 es")).toBe(true);
    // Same given name, different source: different programs, told apart by the hash.
    const glows = [1, 2].map((i) =>
        GlProgram.from({ vertex: vertex(seed + i), fragment: fragment(seed + i), name: "glow" }),
    );
    expect(shaderNames(glows[0]?.fragment)[0]).toMatch(/^#define SHADER_NAME glow-[0-9a-f]{8}-fragment$/);
    expect(shaderNames(glows[0]?.fragment)[0]).not.toBe(shaderNames(glows[1]?.fragment)[0]);
});

test("a source keeps a name it already declares and a version line stays first", () => {
    expect(nameShaderSource("#define SHADER_NAME mine\nvoid main(){}", "other")).toBe(
        "#define SHADER_NAME mine\nvoid main(){}",
    );
    expect(nameShaderSource("  #version 300 es\nvoid main(){}", "x")).toBe(
        "  #version 300 es\n#define SHADER_NAME x\nvoid main(){}",
    );
    expect(nameShaderSource("void main(){}", "x")).toBe("#define SHADER_NAME x\nvoid main(){}");
});
