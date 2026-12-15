/*
 * Builds the browser's engine, src/generated/hocsim.wasm, from the common submodule's checked-out commit (zig build wasm,
 * stamped with that commit). A casual vs-AI fight's browser searches its bot's turns on it
 * (src/ai/browserBrain); without it the game server's workers search them, as before.
 *
 *   bun scripts/build_hocsim_wasm.ts            # build when the module is missing or from another commit
 *   bun scripts/build_hocsim_wasm.ts --required # fail when it cannot be built (production builds)
 *
 * Needs Zig 0.17.1 on the PATH. A checkout whose zig/ has uncommitted changes builds with a "-dirty" stamp, which the
 * browser and the server refuse: the bot then searches on the server.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const common = path.resolve(root, "../heroes-of-crypto-common");
const output = path.join(root, "src/generated/hocsim.wasm");
const stampFile = `${output}.commit`;
const required = process.argv.includes("--required");

const fail = (message: string): never => {
    if (required) {
        console.error(`[hocsim.wasm] ${message}`);
        process.exit(1);
    }
    console.warn(`[hocsim.wasm] ${message}; vs-AI bot turns will search on the server`);
    process.exit(0);
};

const git = (...args: string[]): string => {
    const result = spawnSync("git", ["-C", common, ...args], { encoding: "utf8" });
    return result.status === 0 ? result.stdout.trim() : "";
};

const head = git("rev-parse", "HEAD");
if (!/^[0-9a-f]{40}$/.test(head)) fail(`no common checkout at ${common}`);
const dirty = git("status", "--porcelain", "--", "zig").length > 0;
const stamp = dirty ? `${head}-dirty` : head;

if (existsSync(output) && existsSync(stampFile) && readFileSync(stampFile, "utf8").trim() === stamp && !dirty) {
    process.exit(0);
}

const zig = spawnSync("zig", ["version"], { encoding: "utf8" });
if (zig.status !== 0) fail("zig is not on the PATH");
const zigVersion = zig.stdout.trim();
if (!zigVersion.startsWith("0.17.")) fail(`common's engine builds with Zig 0.17.1, found ${zigVersion}`);

const build = mkdtempSync(path.join(tmpdir(), "hocsim-wasm-"));
try {
    const started = performance.now();
    const result = spawnSync(
        "zig",
        [
            "build",
            "wasm",
            "-Drelease=true",
            `-Dcommon-sha=${stamp}`,
            "--cache-dir",
            path.join(build, "cache"),
            "--prefix",
            build,
        ],
        { cwd: path.join(common, "zig"), stdio: "inherit" },
    );
    if (result.status !== 0) fail("zig build wasm failed");
    mkdirSync(path.dirname(output), { recursive: true });
    copyFileSync(path.join(build, "bin/hocsim.wasm"), output);
    writeFileSync(stampFile, `${stamp}\n`);
    const kb = Math.round(readFileSync(output).length / 1024);
    console.log(
        `[hocsim.wasm] built ${kb} KB from common ${stamp} in ${((performance.now() - started) / 1000).toFixed(1)} s`,
    );
} finally {
    rmSync(build, { recursive: true, force: true });
}
