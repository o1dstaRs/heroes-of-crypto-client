// GLSL declaration parsing for mesh programs. Kept free of effect imports: every native effect bundle loads it.
export type GlslDeclaration = { type: string; name: string };

export function glslDeclarations(source: string, qualifier: "in" | "out" | "uniform"): GlslDeclaration[] {
    return [...source.matchAll(new RegExp(`^\\s*${qualifier}\\s+(\\w+)\\s+(\\w+)\\s*;`, "gm"))].map(
        ([, type, name]) => ({
            type,
            name,
        }),
    );
}

/** Scalar uniforms in declaration order. `uColor` (tint and alpha) is supplied separately. */
export function meshUniformNames(fragment: string): string[] {
    return glslDeclarations(fragment, "uniform")
        .filter(({ name }) => name !== "uColor")
        .map(({ type, name }) => {
            if (type !== "float") throw new Error(`Mesh uniform ${name} is ${type}; only float uniforms are supported`);
            return name;
        });
}
