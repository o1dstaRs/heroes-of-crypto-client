import { resolve } from "node:path";
import { workspaceTestBatchSize } from "./workspace_test_batches";

// `bun run test:common`: common's parallel runner, or serial recycled batches for an explicitly memory-limited run.
// Core runs its own sharded runner (game/core/scripts/run_tests.ts).
if (process.argv[2] !== "common") throw new Error("Expected the common workspace");
const root = resolve(import.meta.dir, "../game/heroes-of-crypto-common");
if (process.env.HOC_WORKSPACE_TEST_BATCH_SIZE === undefined) {
    const result = Bun.spawnSync({
        cmd: [process.execPath, "scripts/run_tests.ts"],
        cwd: root,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
    });
    process.exit(result.exitCode);
}

// Recycle the process as well as each test VM for an explicit memory-limited common run.
const files = [...new Bun.Glob("{src,test}/**/*.{test,spec}.{ts,tsx,js,jsx}").scanSync({ cwd: root })].sort();
if (!files.length) throw new Error("No workspace tests discovered");
let failed = false;
// Release qualification can require a tighter process-tree RSS cap than normal local/CI runs.
const batchSize = workspaceTestBatchSize(process.env.HOC_WORKSPACE_TEST_BATCH_SIZE);
for (let offset = 0; offset < files.length;) {
    const batch = files.slice(offset, offset + batchSize);
    console.log(`common tests ${offset + 1}–${offset + batch.length}/${files.length}`);
    const result = Bun.spawnSync({
        cmd: [
            process.execPath,
            "--smol",
            "test",
            "--isolate",
            "--timeout",
            "90000",
            ...batch.map((file) => `./${file}`),
        ],
        cwd: root,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
    });
    failed ||= result.exitCode !== 0;
    offset += batch.length;
}
process.exit(failed ? 1 : 0);
