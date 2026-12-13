import { expect, test } from "bun:test";

import { ShaderWarmer } from "./shaderWarmup";

const COMPLETION_STATUS_KHR = 0x91b1;

interface FakeProgram {
    id: number;
    shaders: { type: number; source: string }[];
    linked: boolean;
    done: boolean;
    deleted: boolean;
    settled: boolean;
}

const fakeGl = ({ parallel = true } = {}) => {
    const programs: FakeProgram[] = [];
    let lost = false;
    const gl = {
        VERTEX_SHADER: 1,
        FRAGMENT_SHADER: 2,
        LINK_STATUS: 3,
        getExtension: (name: string) =>
            parallel && name === "KHR_parallel_shader_compile" ? { COMPLETION_STATUS_KHR } : null,
        isContextLost: () => lost,
        createProgram: () => {
            const program = {
                id: programs.length,
                shaders: [],
                linked: false,
                done: false,
                deleted: false,
                settled: false,
            };
            programs.push(program);
            return program;
        },
        createShader: (type: number) => ({ type, source: "" }),
        shaderSource: (shader: { source: string }, source: string) => (shader.source = source),
        compileShader: () => undefined,
        attachShader: (program: FakeProgram, shader: { type: number; source: string }) => program.shaders.push(shader),
        linkProgram: (program: FakeProgram) => (program.linked = true),
        deleteShader: () => undefined,
        deleteProgram: (program: FakeProgram) => (program.deleted = true),
        getProgramParameter: (program: FakeProgram, name: number) => {
            if (name === COMPLETION_STATUS_KHR) return program.done;
            if (name === gl.LINK_STATUS) return (program.settled = true);
            throw new Error(`unexpected query ${name}`);
        },
    };
    return { gl: gl as unknown as WebGL2RenderingContext, programs, loseContext: () => (lost = true) };
};

const source = (n: number) => ({ vertex: `void main(){gl_Position=vec4(${n});}`, fragment: `void main(){}//${n}` });

test("without parallel compilation there is no warm-up; shaders compile on first use as before", () => {
    expect(ShaderWarmer.create(fakeGl({ parallel: false }).gl)).toBeUndefined();
    expect(ShaderWarmer.create(undefined)).toBeUndefined();
});

test("compiles two programs at a time, settles each finished link, then throws the program away", () => {
    const { gl, programs } = fakeGl();
    const warmer = ShaderWarmer.create(gl)!;
    warmer.enqueue([source(1), source(2), source(1), source(3)]);
    expect(warmer.pending).toBe(3);
    warmer.step();
    expect(programs.map((p) => p.shaders.map((s) => s.source))).toEqual([
        [source(1).vertex, source(1).fragment],
        [source(2).vertex, source(2).fragment],
    ]);
    expect(programs.every((p) => p.linked)).toBe(true);
    // Unfinished compiles are only polled, never waited for, and nothing new starts while two are running.
    for (let frame = 0; frame < 8; frame++) warmer.step();
    expect(programs).toHaveLength(2);
    expect(programs.some((p) => p.deleted || p.settled)).toBe(false);
    programs[1]!.done = true;
    for (let frame = 0; frame < 4; frame++) warmer.step();
    expect(programs[1]).toMatchObject({ settled: true, deleted: true });
    expect(programs[0]).toMatchObject({ settled: false, deleted: false });
    expect(programs).toHaveLength(3);
    expect(warmer.pending).toBe(2);
    programs[0]!.done = true;
    programs[2]!.done = true;
    for (let frame = 0; frame < 4; frame++) warmer.step();
    expect(programs.every((p) => p.deleted && p.settled)).toBe(true);
    expect(warmer.pending).toBe(0);
    // A later request for programs already compiled is ignored.
    warmer.enqueue([source(2)]);
    expect(warmer.pending).toBe(0);
});

test("a lost context or a closed game drops the remaining work", () => {
    const lost = fakeGl();
    const warmer = ShaderWarmer.create(lost.gl)!;
    warmer.enqueue([source(1), source(2), source(3)]);
    warmer.step();
    lost.loseContext();
    warmer.step();
    expect(warmer.pending).toBe(0);
    expect(lost.programs.some((p) => p.deleted)).toBe(false);

    const closed = fakeGl();
    const other = ShaderWarmer.create(closed.gl)!;
    other.enqueue([source(1), source(2), source(3)]);
    other.step();
    other.dispose();
    expect(other.pending).toBe(0);
    expect(closed.programs.map((p) => p.deleted)).toEqual([true, true]);
});
