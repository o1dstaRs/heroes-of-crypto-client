import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { hocColors, hocTooltipSx } from "../hocTheme";

const read = (name: string): string => readFileSync(join(import.meta.dir, name), "utf8");

/** `$name: value;` pairs from a SCSS file. */
const variables = (scss: string): Record<string, string> =>
    Object.fromEntries([...scss.matchAll(/^\$([\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]));

/** The declarations directly inside the first `selector {` block (nested rules skipped). */
const declarations = (scss: string, selector: string): Record<string, string> => {
    const start = scss.indexOf(`${selector} {`);
    let depth = 0;
    const out: Record<string, string> = {};
    let line = "";
    for (const char of scss.slice(start + selector.length + 2)) {
        if (char === "{") depth++;
        else if (char === "}") {
            if (depth === 0) break;
            depth--;
            line = "";
        } else if (char === ";" && depth === 0) {
            const [name, ...value] = line.split(":");
            if (name.trim() && !name.trim().startsWith("//")) out[name.trim()] = value.join(":").trim();
            line = "";
        } else if (depth === 0) line = char === "\n" ? line.replace(/\/\/.*$/, "") + " " : line + char;
    }
    return out;
};

describe("the tooltip stylesheet keeps the theme's slab", () => {
    const tokens = variables(read("_tokens.scss"));
    const slab = declarations(read("Tooltip.scss"), ".hoc-tooltip");

    test("colour tokens match hocTheme", () => {
        expect(tokens["hoc-gold"]).toBe(hocColors.gold);
        expect(tokens["hoc-parchment"]).toBe(hocColors.parchment);
        expect(tokens["hoc-tooltip-wood"]).toBe(hocTooltipSx.backgroundColor);
    });

    test("the slab's declarations match hocTooltipSx", () => {
        expect(slab["background-color"]).toBe("$hoc-tooltip-wood");
        expect(slab.color).toBe("$hoc-parchment");
        expect(hocTooltipSx.color).toBe(hocColors.parchment);
        expect(slab.border.replace("$hoc-gold", hocColors.gold)).toBe(hocTooltipSx.border);
        expect(slab["border-radius"]).toBe(hocTooltipSx.borderRadius);
        expect(slab["font-size"]).toBe(hocTooltipSx.fontSize);
        expect(slab["font-weight"]).toBe(String(hocTooltipSx.fontWeight));
        expect(slab["max-width"]).toBe(hocTooltipSx.maxWidth);
        expect(slab["z-index"]).toBe(String(hocTooltipSx.zIndex));
        // Stylelint writes rgba(0,0,0,0.8) as rgb(0 0 0 / 80%).
        expect(hocTooltipSx.boxShadow).toBe("0 6px 12px rgba(0,0,0,0.8)");
        expect(slab["box-shadow"]).toBe("0 6px 12px rgb(0 0 0 / 80%)");
    });
});
