import { expect, test } from "bun:test";
import { CacheProvider } from "@emotion/react";
import createCache from "@emotion/cache";
import { CssVarsProvider } from "@mui/joy/styles";
import { renderToStaticMarkup } from "react-dom/server.node";
import React from "react";

import { TurnTimerBar } from "./TurnTimerBar";
import { hocJoyTheme } from "../hocTheme";

const rendered = (secondsRemaining: number) => {
    const cache = createCache({ key: "hoc-timer-test" });
    const html = renderToStaticMarkup(
        <CacheProvider value={cache}>
            <CssVarsProvider theme={hocJoyTheme}>
                <TurnTimerBar lapNumber={2} secondsRemaining={secondsRemaining} secondsMax={30} />
            </CssVarsProvider>
        </CacheProvider>,
    );
    return { html, rules: Object.keys(cache.inserted).length };
};

test("draining the timer changes an inline width, not the generated styles", () => {
    const full = rendered(30);
    const half = rendered(15);
    const later = rendered(14.5);

    expect(full.html).toContain('style="width:100%"');
    expect(half.html).toContain('style="width:50%"');
    // Every tick used to mint a new emotion class (and stylesheet rule) for its width.
    const classes = (html: string) => [...html.matchAll(/class="([^"]*)"/g)].map((match) => match[1]).join(" ");
    expect(classes(half.html)).toBe(classes(later.html));
    expect(half.rules).toBe(later.rules);
});
