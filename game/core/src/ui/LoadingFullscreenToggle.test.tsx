import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server.node";

import { LoadingFullscreenToggle, TouchLoadingControls } from "./LoadingFullscreenToggle";

const render = (node: React.ReactNode, key: string) =>
    renderToStaticMarkup(<CacheProvider value={createCache({ key })}>{node}</CacheProvider>);

test("a phone's loading screen shows only the fullscreen plate: no way back and no loose speaker", () => {
    const html = render(<TouchLoadingControls />, "touch-loading");
    expect(html).toContain('aria-label="Fullscreen"');
    // The battle corner's position rules key on this marker; it also hides the speaker's slot, as More does.
    expect(html).toContain('<div data-touch-loading-controls="true" hidden=""></div>');
    expect(html).not.toContain('aria-label="Back"');
    expect(html).not.toContain("sound");
    // Fullscreen is offered first; the unavailable notice appears only after a tap.
    expect(html).not.toContain("Fullscreen is unavailable here");
});

test("a desktop loading screen keeps its corner row and the way back", () => {
    const html = render(<LoadingFullscreenToggle onExit={() => undefined} />, "desktop-loading");
    expect(html).toContain('aria-label="Back"');
    expect(html).toContain("data-game-system-controls");
    expect(html).not.toContain("data-touch-loading-controls");
});
