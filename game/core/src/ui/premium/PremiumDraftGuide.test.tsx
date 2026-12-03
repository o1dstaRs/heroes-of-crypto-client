import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { Artifact, CreatureVals, Doctrine } from "@heroesofcrypto/common";
import { expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server.node";

import type { PremiumAdvice, PremiumChoice } from "../../api/premium_client";
import { loadPremiumDraftPlanner, PremiumDraftGuide } from "./PremiumAdvisor";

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
        <PremiumDraftGuide advice={advice} draft={draft} kind="creature" {...props}>
            <div>Choice grid</div>
        </PremiumDraftGuide>,
    );

test("a fresh recommendation stays above the choices when the plan is collapsed", () => {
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

test("a pending second shooter previews the range upgrade before the advice response changes", async () => {
    await loadPremiumDraftPlanner();
    const confirmed = { ...draft, picked: [CreatureVals.ARBALESTER], doctrine: Doctrine.Doctrine.SEE_ALL };
    const recommendation: PremiumAdvice = {
        ...advice,
        stage: "draft",
        doctrine: confirmed.doctrine,
        ownUnits: [...confirmed.picked],
        opponentUnits: [],
        augments: [
            { kind: "Placement", value: 1 },
            { kind: "Armor", value: 3 },
            { kind: "Might", value: 1 },
        ],
    };
    const current = render({ expanded: true, advice: recommendation, draft: confirmed });
    expect(current).not.toContain('data-build-chip="upgrade-Sniper"');
    expect(current).toContain("4 columns");

    const preview = render({
        expanded: true,
        advice: recommendation,
        draft: confirmed,
        pendingPick: { creatureIds: [CreatureVals.ELF], label: "Elf" },
    });
    expect(preview).toContain("If you pick Elf");
    expect(preview).toContain('data-projected-pick="true"');
    expect(preview).toContain('data-build-chip="upgrade-Sniper"');
    expect(preview).toContain("+70% range");
    expect(preview).not.toContain('data-build-chip="upgrade-Placement"');
    expect(preview).toContain("Your Elf");
    expect(preview).toContain("Choice grid");
});

test("drafting another striker can widen the projected zone based on two revealed shooters", async () => {
    await loadPremiumDraftPlanner();
    const roster = {
        ...draft,
        picked: [CreatureVals.SQUIRE, CreatureVals.WOLF, CreatureVals.HYENA],
        doctrine: Doctrine.Doctrine.THREE_REVEALS,
    };
    const pendingPick = { creatureIds: [CreatureVals.HARPY], label: "Harpy" };
    const visibleEnemy = [CreatureVals.DRYAD, 0, 0, 0, 0, 0];
    const oneRevealed = render({ expanded: true, draft: { ...roster, opponentPicked: visibleEnemy }, pendingPick });
    expect(oneRevealed).not.toContain('data-zone-cell="planned"');
    const twoRevealed = render({
        expanded: true,
        draft: { ...roster, opponentPicked: [...visibleEnemy.slice(0, -1), CreatureVals.CYCLOPS] },
        pendingPick,
    });
    expect(twoRevealed).toContain('data-zone-cell="planned"');
    expect(twoRevealed).toContain("6 columns");
    expect(twoRevealed).toContain("2/6 enemy picks revealed");
});

test("an unconfirmed starting bundle previews its two units and artifact in the build", async () => {
    await loadPremiumDraftPlanner();
    const preview = render({
        expanded: true,
        kind: "bundle",
        draft: { ...draft, doctrine: Doctrine.Doctrine.SEE_ALL },
        pendingPick: {
            creatureIds: [CreatureVals.ARBALESTER, CreatureVals.ELF],
            artifact: { tier: 1, id: Artifact.Tier1Artifact.HUNTERS_LONGBOW },
            label: "Arbalester + Elf",
        },
    });
    expect(preview.match(/data-projected-pick="true"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(preview).toContain('data-build-chip="artifact-t1" data-projected="true"');
    expect(preview).toContain("+70% range");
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

test("opening a docked plan keeps the choice grid and splits the analysis between the army boards", async () => {
    await loadPremiumDraftPlanner();
    const html = render({ expanded: true, dock: { width: 220, ownOffset: 38, enemyOffset: 180 } });
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('data-premium-draft-sides="docked"');
    expect(html).toContain("<div>Choice grid</div>");
    expect(html).toContain('aria-label="Your army"');
    expect(html).toContain('aria-label="Enemy cells"');
    expect(html.indexOf('data-draft-board-half="own"')).toBeLessThan(html.indexOf('data-draft-board-half="enemy"'));
    expect(html).toContain("Match synergies");
    expect(html).toContain("Draft routes &amp; details");
    expect(html).toContain("Army fit 3");
    expect(html).not.toContain("Army fit 4");
    expect(html).not.toContain("data-premium-draft-planner");
    expect(html).not.toContain("position:fixed");
    expect(html).not.toContain("Move draft planner with arrow keys or drag");
    expect(html).not.toContain("Resize draft planner with arrow keys or drag");
});

test("compact drafts can reach both boards after the picks and hide them when entitlement ends", async () => {
    await loadPremiumDraftPlanner();
    const html = render({ expanded: true, touch: true });
    expect(html.indexOf("Choice grid")).toBeLessThan(html.indexOf('data-premium-draft-sides="compact"'));
    expect(html).toContain('data-draft-board-half="own"');
    expect(html).toContain('data-draft-board-half="enemy"');
    const inactive = render({ expanded: true, advice: { ...advice, entitlement: { active: false, reason: "test" } } });
    expect(inactive).toContain("Choice grid");
    expect(inactive).not.toContain("data-premium-draft-sides");
});
