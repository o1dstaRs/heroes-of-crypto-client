/** A WebGL program as Pixi hands it to the driver: the final text of each stage. */
export interface ShaderProgramSource {
    vertex: string;
    fragment: string;
}

interface ParallelShaderCompile {
    readonly COMPLETION_STATUS_KHR: number;
}

type Gl = WebGLRenderingContext | WebGL2RenderingContext;

/** Completion is read every few frames; each read is a round trip to the GPU process. */
const POLL_EVERY_FRAMES = 4;
const MAX_IN_FLIGHT = 2;

/**
 * Compiles the game's shaders before their first draw, on the browser's shader compiler threads.
 *
 * A program the driver has never seen takes 50-100 ms (more on modest GPUs) to compile, and Pixi compiles each
 * one on the frame that first draws it: a stall on the first attack, the first spell, the first aura of a new
 * player's first fights. The browser keeps every program it has linked, keyed by its source, so linking the
 * same text here first turns that later compile into a cache hit of a millisecond or two. The programs made here
 * are thrown away; only the browser's copy matters.
 *
 * Needs KHR_parallel_shader_compile, which lets the compile run off the GPU process's main thread and be
 * checked without waiting; without it the warmer is not created and shaders compile on first use as before.
 */
export class ShaderWarmer {
    private readonly queue: ShaderProgramSource[] = [];
    private readonly inFlight: WebGLProgram[] = [];
    private readonly seen = new Set<string>();
    private frames = 0;
    private constructor(
        private readonly gl: Gl,
        private readonly parallel: ParallelShaderCompile,
    ) {}
    public static create(gl: Gl | undefined): ShaderWarmer | undefined {
        const parallel = gl?.getExtension("KHR_parallel_shader_compile") as ParallelShaderCompile | null | undefined;
        return gl && parallel ? new ShaderWarmer(gl, parallel) : undefined;
    }
    public enqueue(programs: Iterable<ShaderProgramSource>): void {
        for (const program of programs) {
            const key = `${program.vertex}\u0000${program.fragment}`;
            if (this.seen.has(key)) continue;
            this.seen.add(key);
            this.queue.push(program);
        }
    }
    /** Programs not yet compiled, including those compiling now. */
    public get pending(): number {
        return this.queue.length + this.inFlight.length;
    }
    /** Once per drawn frame: collects finished programs and starts the next ones. */
    public step(): void {
        if (!this.pending) return;
        if (this.gl.isContextLost()) {
            // Programs on a lost context are gone; Pixi compiles what it needs after a restore.
            this.queue.length = 0;
            this.inFlight.length = 0;
            return;
        }
        if (this.inFlight.length && ++this.frames % POLL_EVERY_FRAMES === 0) this.collectFinished();
        while (this.inFlight.length < MAX_IN_FLIGHT && this.queue.length) this.start(this.queue.shift()!);
    }
    public dispose(): void {
        this.queue.length = 0;
        if (!this.gl.isContextLost()) for (const program of this.inFlight) this.gl.deleteProgram(program);
        this.inFlight.length = 0;
    }
    private collectFinished(): void {
        const gl = this.gl;
        for (let i = this.inFlight.length - 1; i >= 0; i--) {
            const program = this.inFlight[i]!;
            if (!gl.getProgramParameter(program, this.parallel.COMPLETION_STATUS_KHR)) continue;
            // Reading the result settles the link; that is when the browser stores the compiled program.
            gl.getProgramParameter(program, gl.LINK_STATUS);
            gl.deleteProgram(program);
            this.inFlight.splice(i, 1);
        }
    }
    private start(source: ShaderProgramSource): void {
        const gl = this.gl;
        const program = gl.createProgram();
        if (!program) return;
        const stages: WebGLShader[] = [];
        for (const [type, text] of [
            [gl.VERTEX_SHADER, source.vertex],
            [gl.FRAGMENT_SHADER, source.fragment],
        ] as const) {
            const shader = gl.createShader(type);
            if (!shader) continue;
            gl.shaderSource(shader, text);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
            stages.push(shader);
        }
        gl.linkProgram(program);
        // Deleting attached shaders only marks them; they go with the program.
        for (const shader of stages) gl.deleteShader(shader);
        this.inFlight.push(program);
    }
}
