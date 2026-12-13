// Bun eagerly loads game/core/.env before it runs package scripts. Those values then look like
// explicit shell environment variables to Vite and override the mode-specific .env.production or
// .env.test file. Clear only the public build variables that belong to Vite before importing it so
// `build({ mode })` can resolve the requested environment normally.
import { prepareBuildEnvironment } from "../../../scripts/build_environment";
import { checkCombatTiming } from "./check_combat_timing";

const mode = process.argv[2] || "production";

// Include direct builds and build:skip: a timing regression must fail before assets or Vite run.
await checkCombatTiming();

// Bun sets NODE_ENV=development for every package script, and Vite only FILLS NODE_ENV when it is unset
// — so `bun scripts/vite_build.js production` inherited "development" and built the app in dev mode:
// import.meta.env.DEV stayed true, React shipped the development JSX transform (+520 KB of jsxDEV calls
// carrying fileName/lineNumber), and every `{import.meta.env.DEV && ...}` block survived tree-shaking,
// leaving the /dev/* calibration editors registered as routes in the production entry bundle.
// The `build` script's `cross-env NODE_ENV=production` only covers build:images, never this step.
//
// Set it here, before Vite is imported, because NODE_ENV is read during config resolution. A build is a
// build whatever its mode: `test` differs from `production` only in which .env file and API hosts it
// targets, not in whether the output should be optimized. Override with HOC_BUILD_NODE_ENV if a
// development-mode bundle is ever genuinely wanted.
prepareBuildEnvironment(process.env);

// Tests and the dev server need authoring assets that production omits. Rebuild a real image map for
// this build's mode so its size does not depend on which command ran last; CI keeps its private-art stubs.
const { readFileSync } = await import("node:fs");
const generatedImageMap = new URL("../src/generated/image_imports.ts", import.meta.url);
if (!readFileSync(generatedImageMap, "utf8").includes("/* CI stub")) {
    await import("./generate_image_imports.js");
}

// build:skip must not silently publish an old generated image map or incomplete animation checkout.
const { verifyLevelOneBuildAssets } = await import("./verify_level_one_build_assets.ts");
verifyLevelOneBuildAssets();

// Check every creature against this mode's actual asset manifest before producing a bundle.
// Keeping the gate here also covers build:skip and direct invocations of this build entry point.
const { checkPlacementRendering } = await import("./check_placement_rendering.ts");
checkPlacementRendering();

// The browser's bot brain engine (src/botBrain): every release ships hocsim.wasm from the pinned common, so a casual
// vs-AI fight's bot turns can search in the player's browser. A build without it would quietly leave them on the server.
const { spawnSync } = await import("node:child_process");
const wasm = spawnSync("bun", [new URL("./build_hocsim_wasm.ts", import.meta.url).pathname, "--required"], {
    stdio: "inherit",
});
if (wasm.status !== 0) {
    throw new Error("hocsim.wasm did not build (scripts/build_hocsim_wasm.ts)");
}

const { build } = await import("vite");

await build({ mode });
