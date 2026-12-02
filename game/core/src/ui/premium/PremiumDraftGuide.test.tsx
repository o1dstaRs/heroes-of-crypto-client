import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server.node";

import type { PremiumAdvice, PremiumChoice } from "../../api/premium_client";
import { PremiumDraftGuide } from "./PremiumAdvisor";
import { PremiumDraftPlanner } from "./PremiumDraftPlanner";

const draft = {
    gameId: "draft-test",
    picked: [],
    opponentPicked: [],
    artifactTier1: 0,
    artifactTier2: 0,
    isYourTurn: true,
};

const recommendations = (kind: PremiumChoice["kind"] = "creature"): PremiumChoice[] =>
    [1, 2, 3, 4].map((value) => ({ kind, value, label: `Choice ${value}`, reasons: [`Army fit ${value}`] }));

const advice: PremiumAdvice = {
    entitlement: { active: true, reason: "test" },
    revision: "draft-test",
    choices: recommendations(),
};

const markup = (children: React.ReactNode) =>
    renderToStaticMarkup(<CacheProvider value={createCache({ key: "premium-inline" })}>{children}</CacheProvider>);

const render = (props: Partial<React.ComponentProps<typeof PremiumDraftGuide>> = {}) =>
    markup(
        <PremiumDraftGuide advice={advice} draft={draft} kind="creature" phaseKey="first-pick" {...props}>
            <div>Choice grid</div>
        </PremiumDraftGuide>,
    );

test("a fresh recommendation and the plan control are part of the choices by default", () => {
    const html = render();
    expect(html).toContain('aria-label="Premium draft advice"');
    expect(html).toContain("Premium suggests Choice 1");
    expect(html).toContain("Army fit 1");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Draft plan");
    expect(html).toContain("var(--hoc-premium-accent)");
    expect(html.indexOf("Draft plan")).toBeLessThan(html.indexOf("Choice grid"));
    expect(html).not.toContain("data-premium-draft-planner");
});

test("an inactive entitlement displays the original choices without reserving Premium space", () => {
    const html = render({ advice: { ...advice, entitlement: { active: false, reason: "test" } } });
    expect(html).toContain("<div>Choice grid</div>");
    expect(html).not.toContain("data-premium-draft-advice");
    expect(html).not.toContain("Draft plan");
});

test("the guide control can sit inside picks when draft advice is switched off", () => {
    const html = render({ advice: undefined, guideControl: <button type="button">Ask Premium</button> });
    expect(html).toContain("data-premium-draft-advice");
    expect(html).toContain("Ask Premium");
    expect(html).not.toContain("Premium suggests");
    expect(html).not.toContain("Draft plan");
});

test.each([
    ["creature", 3, 3],
    ["creature", 4, 1],
    ["bundle", 2, 1],
    ["artifact", 2, 2],
] as const)("a focused %s choice %i keeps the draft's advice limit", (kind, focusedValue, expected) => {
    const html = render({ advice: { ...advice, choices: recommendations(kind) }, kind, focusedValue });
    expect(html).toContain(`Premium suggests Choice ${expected}`);
    expect(html).toContain(`Army fit ${expected}`);
});

test("the plan stays available between turns without surfacing old advice", () => {
    for (const html of [
        render({ draft: { ...draft, isYourTurn: false } }),
        render({ advice: undefined, retainedAdvice: advice }),
        render({ kind: "artifact" }),
    ]) {
        expect(html).toContain("Draft plan");
        expect(html).not.toContain("Premium suggests");
        expect(html).not.toContain("Army fit");
    }
});

test("the embedded plan retains the board and analysis without floating window controls", () => {
    const html = markup(
        <PremiumDraftPlanner inline draft={draft} advice={advice}>
            <span>Full recommendation reasons</span>
        </PremiumDraftPlanner>,
    );
    expect(html).toContain("data-premium-inline-plan");
    expect(html).toContain('aria-label="Your army"');
    expect(html).toContain('aria-label="Enemy cells"');
    expect(html).toContain("var(--hoc-premium-border)");
    expect(html.indexOf('aria-label="Your army"')).toBeLessThan(html.indexOf('aria-label="Enemy cells"'));
    expect(html).toContain("Match synergies");
    expect(html).toContain("Draft routes &amp; details");
    expect(html).toContain("Full recommendation reasons");
    expect(html).not.toContain("position:fixed");
    expect(html).not.toContain("Move draft planner with arrow keys or drag");
    expect(html).not.toContain("Resize draft planner with arrow keys or drag");
});
