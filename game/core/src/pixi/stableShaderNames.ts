import { GlProgram, type GlProgramOptions } from "pixi.js";

/**
 * Gives every WebGL program a name that depends only on its source.
 *
 * Pixi prepends `#define SHADER_NAME <name>` to each program, numbering repeats and unnamed programs in creation
 * order (`pixi-program-fragment-5`). The browser keeps compiled programs between sessions keyed by their exact
 * source, so the same shader built in a different order (another roster, another lap) became a different program
 * and was compiled again, 50-100 ms on the frame that first drew it. Writing the define ourselves from a hash of
 * the source makes the text identical every time; Pixi leaves a source that already names itself alone.
 */
const installed = Symbol.for("hoc.stableShaderNames");

type ProgramFactory = typeof GlProgram.from & { [installed]?: true };

/** FNV-1a, 32 bit: enough to tell this game's few hundred programs apart, and cheap at creation time. */
const sourceHash = (text: string): string => {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
};

const VERSION_LINE = /^\s*#version[^\n]*\n/;

/** Names a shader stage, after its `#version` line when it has one: GLSL wants that line first. */
export const nameShaderSource = (source: string, name: string): string => {
    if (source.includes("#define SHADER_NAME")) return source;
    const define = `#define SHADER_NAME ${name}\n`;
    const version = VERSION_LINE.exec(source);
    return version ? `${version[0]}${define}${source.slice(version[0].length)}` : `${define}${source}`;
};

export const stableShaderName = (options: Pick<GlProgramOptions, "vertex" | "fragment" | "name">): string => {
    const base = (options.name ?? "pixi-program").replace(/[^\w-]+/g, "-");
    return `${base}-${sourceHash(`${options.vertex}\n//fragment\n${options.fragment}`)}`;
};

export function installStableShaderNames(): void {
    const from = GlProgram.from as ProgramFactory;
    if (from[installed]) return;
    const named: ProgramFactory = (options) => {
        if (!options.vertex || !options.fragment) return from.call(GlProgram, options);
        const name = stableShaderName(options);
        return from.call(GlProgram, {
            ...options,
            vertex: nameShaderSource(options.vertex, `${name}-vertex`),
            fragment: nameShaderSource(options.fragment, `${name}-fragment`),
        });
    };
    named[installed] = true;
    GlProgram.from = named;
}

installStableShaderNames();
