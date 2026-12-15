import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { expect, mock, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server.node";
import type { PremiumAdvice } from "../../api/premium_client";
import { PremiumPreviewContext } from "./PremiumPreviewContext";

const preferences = await import("./usePremiumPreference");
mock.module("./usePremiumPreference", () => ({ ...preferences, usePremiumCapability: () => true }));
// A touch layout for the tests that ask for one; everything else keeps the module's own viewport.
const gameViewport = await import("../mobile/GameViewport");
const readLayout = gameViewport.useGameLayout;
let touchLayout = false;
mock.module("../mobile/GameViewport", () => ({
    ...gameViewport,
    useGameLayout: () => {
        const layout = readLayout();
        return touchLayout ? { ...layout, touch: true } : layout;
    },
}));
const { PremiumSetupPanel, loadPremiumDraftPlanner } = await import("./PremiumAdvisor");
// The app loads the planner as Premium advice arrives; render it synchronously as the app does after that.
await loadPremiumDraftPlanner();

const render = (stage: "setup" | "board", active = true) => {
    const advice = {
        entitlement: { active, reason: "test" },
        stage,
        canUndo: true,
        reasons: ["Formation spacing"],
    } as PremiumAdvice;
    return renderToStaticMarkup(
        <CacheProvider value={createCache({ key: "premium-controls" })}>
            <PremiumPreviewContext.Provider value={advice}>
                <PremiumSetupPanel
                    gameId="fixture"
                    stageKey={stage}
                    setupView={stage === "setup"}
                    draft={{
                        picked: [],
                        opponentPicked: [],
                        artifactTier1: 0,
                        artifactTier2: 0,
                        isYourTurn: false,
                        setup: { placement: 0, amounts: {}, augments: [] },
                    }}
                >
                    <span>BOARD CONTENT</span>
                </PremiumSetupPanel>
            </PremiumPreviewContext.Provider>
        </CacheProvider>,
    );
};

test("ranked board guidance retains Arrange, Undo, reasons and the board content", () => {
    const html = render("board");
    for (const label of ["Arrange army", "Undo", "Why this recommendation?", "Formation spacing", "BOARD CONTENT"])
        expect(html).toContain(label);
});

test("the setup view retains its build action and comparison layout beside the army controls", () => {
    const html = render("setup");
    expect(html).toContain("Use recommended build");
    expect(html).toContain("premium-setup-layout");
    expect(html).toContain("BOARD CONTENT");
    expect(html).toContain("data-premium-draft-planner");
    expect(html).toContain("Army planner");
    expect(html).toContain("grid-template-columns:240px");
});

test("the projected setup remains gated by Premium and does not cover the actual placement board", () => {
    expect(render("setup", false)).not.toContain("data-premium-draft-planner");
    expect(render("board")).not.toContain("data-premium-draft-planner");
});

test("a touch setup keeps Premium to one row above full-width choices and the army plan below them", () => {
    touchLayout = true;
    try {
        const html = render("setup");
        expect(html).toContain("data-premium-setup-touch");
        const choices = html.indexOf("BOARD CONTENT");
        expect(html.indexOf("Use recommended build")).toBeLessThan(choices);
        // The plan follows the choices in the draft's scroll: nothing covers them, so nothing needs closing.
        expect(html.indexOf("data-premium-setup-plan")).toBeGreaterThan(choices);
        expect(html).toMatch(/<button[^>]*aria-controls="[^"]+"[^>]*>Army plan/);
        expect(html).not.toMatch(/<button[^>]*aria-expanded[^>]*>Army plan/);
        // The desktop window floats over the screen; a phone has no room for it.
        expect(html).not.toContain("data-premium-draft-planner");
        expect(html).not.toContain("grid-template-columns:240px");
    } finally {
        touchLayout = false;
    }
});
