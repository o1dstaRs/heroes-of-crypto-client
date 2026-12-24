import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const common = resolve(root, "game/heroes-of-crypto-common");

// Release builds call this before building anything on top of common. It checks types and runs the tests; there is no
// output, because the client, the site, the MCP package and the server all read common's sources directly.
for (const args of [
    ["bun", "run", "--cwd", common, "typecheck"],
    ["bun", "run", "test:common"],
]) {
    const process = Bun.spawn(args, { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
    const code = await process.exited;
    if (code !== 0) throw new Error(`Common build failed (${code}): ${args.join(" ")}`);
}
