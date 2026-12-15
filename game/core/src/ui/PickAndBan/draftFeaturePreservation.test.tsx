import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { Artifact, CreatureLevelList, Doctrine, GridVals, PickPhaseVals, TeamVals } from "@heroesofcrypto/common";
import { expect, mock, test } from "bun:test";
import React, { createContext, useContext } from "react";
import { renderToStaticMarkup } from "react-dom/server.node";

import { PickBanContext, type PickBanContextType } from "../context/PickBanContextDefs";
import { UNIT_ID_TO_NAME } from "../unit_ui_constants";

const advice = { entitlement: { active: true }, recommendation: "preserved" };
const premiumContext = createContext<typeof advice | undefined>(undefined);
mock.module("../premium/PremiumAdvisor", () => ({
    PremiumContext: premiumContext,
    PremiumMark: () => <span data-recommendation={useContext(premiumContext)?.recommendation} />,
    PremiumDraftGuide: ({
        advice: current,
        expanded,
        children,
    }: {
        advice?: typeof advice;
        expanded?: boolean;
        children: React.ReactNode;
    }) => (
        <div data-draft-advice={current?.recommendation} data-draft-plan-open={expanded}>
            {children}
        </div>
    ),
    usePremiumAdvisor: () => ({ advice, retainedAdvice: advice }),
}));
mock.module("../premium/usePremiumPreference", () => ({ usePremiumCapability: () => true }));
mock.module("../premium/PremiumSearchMatchContext", () => ({ useReportPremiumSearchMatch: () => {} }));
mock.module("../premium/PremiumSearch", () => ({
    usePremiumSearchVisible: () => false,
    PremiumSearchSlot: () => null,
}));
mock.module("../auth/context/auth_context", () => ({ useAuthContext: () => ({}) }));
mock.module("../MatchupOverlay", () => ({ PickMatchupOverlay: () => null }));
mock.module("../CreaturePortraitImage", () => ({ CreaturePortraitImage: () => null }));
mock.module("./PickLanternFire", () => ({ PickLanternFire: () => null }));
mock.module("./MapReveal", () => ({
    MapBadge: ({ mapType }: { mapType: number }) => <div data-map-badge={mapType} />,
    StartingMapPreview: ({ mapType }: { mapType: number }) => (mapType ? <div data-starting-map={mapType} /> : null),
    MapRevealModal: ({ mapType }: { mapType: number }) => <div data-map-reveal={mapType} />,
}));
mock.module("../GameSystemControls", () => ({
    GAME_SYSTEM_CONTROL_SIZE_PX: 32,
    GAME_SYSTEM_CONTROLS_BOTTOM_INSET: "1rem",
    GameSystemControls: () => null,
}));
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
const { default: StainedGlassWindow, OpponentDraftBar } = await import("./runtime");

const draft: PickBanContextType = {
    isConnected: true,
    error: null,
    banned: [],
    picked: [],
    opponentPicked: [],
    watchedSlots: [],
    isYourTurn: true,
    isAbandoned: false,
    pickPhase: PickPhaseVals.ARTIFACT_2,
    phaseIdentity: "artifact-step",
    initialBundles: [],
    tier2Offers: [1, 2, 3],
    doctrine: 1,
    upgradePoints: 0,
    artifactTier1: 0,
    artifactTier2: 0,
    requiredLevel: 0,
    mapType: GridVals.LAVA_CENTER,
    secondsRemaining: 30,
    revealsRemaining: 0,
    autoPickedSignal: 0,
};

const render = (state: PickBanContextType): string =>
    renderToStaticMarkup(
        <CacheProvider value={createCache({ key: "draft-preservation" })}>
            <PickBanContext.Provider value={state}>
                <StainedGlassWindow gameId="match" userTeam={TeamVals.LEFT} />
            </PickBanContext.Provider>
        </CacheProvider>,
    );

test("Premium drafts open the plan alongside the existing card advice and single commit action", () => {
    const html = render(draft);
    expect(html.match(/<button /g)).toHaveLength(1);
    expect(html.match(/data-recommendation="preserved"/g)).toHaveLength(3);
    expect(html).toContain('data-draft-advice="preserved"');
    expect(html).toContain('data-draft-plan-open="true"');
    expect(html.indexOf('data-draft-advice="preserved"')).toBeGreaterThan(
        html.indexOf('data-testid="draft-choice-zone"'),
    );
    expect(html.indexOf('data-draft-advice="preserved"')).toBeLessThan(html.indexOf("data-touch-draft-commit"));
    expect(html.match(/data-map-reveal="3"/g)).toHaveLength(1);
    expect(html).toContain("hocCommitAvailable");
});

test("waiting for the opponent keeps a single disabled commit action", () => {
    const html = render({ ...draft, isYourTurn: false, artifactTier2: 1 });
    expect(html.match(/<button /g)).toHaveLength(1);
    expect(html).toContain('disabled=""');
    expect(html).toContain("WAITING OPPONENT");
    expect(html).toContain('data-draft-plan-open="true"');
    expect(html).not.toContain('data-recommendation="preserved"');
});

test("the live draft exposes the server's authorized future-level bans through its ban summary", () => {
    const banned = [CreatureLevelList[1][0], CreatureLevelList[4][0]];
    const html = render({ ...draft, doctrine: Doctrine.Doctrine.SEE_ALL, banned });
    expect(html).toContain('data-testid="draft-ban-summary"');
    for (const id of banned) expect(html).toContain(`aria-label="${UNIT_ID_TO_NAME[id]}"`);
    expect(html.match(/<button /g)).toHaveLength(1);
});

test("the live draft hides the ban summary for Battle Trance throughout picks and artifacts", () => {
    for (const pickPhase of [PickPhaseVals.INITIAL_PICK, PickPhaseVals.PICK, PickPhaseVals.ARTIFACT_2]) {
        const html = render({
            ...draft,
            doctrine: Doctrine.Doctrine.SEE_NONE,
            pickPhase,
            requiredLevel: 4,
            banned: [CreatureLevelList[1][0], CreatureLevelList[4][0]],
        });
        expect(html).not.toContain('data-testid="draft-ban-summary"');
    }
});

test("scouting summaries never invent bans absent from the private stream", () => {
    const html = render({ ...draft, doctrine: Doctrine.Doctrine.THREE_REVEALS, banned: [CreatureLevelList[1][0]] });
    expect(html).toContain('data-testid="draft-ban-summary"');
    expect(html).not.toContain(`aria-label="${UNIT_ID_TO_NAME[CreatureLevelList[4][0]]}"`);
});

const renderOpponent = (artifacts: { artifactTier1?: number; artifactTier2?: number }): string =>
    renderToStaticMarkup(
        <CacheProvider value={createCache({ key: "opponent-artifacts" })}>
            <OpponentDraftBar
                opponentPicked={[12, 33, 24, 51, 17, 40]}
                opponentLabel="Opponent"
                watchedSlots={[0, 1, 2, 3, 4, 5]}
                {...artifacts}
            />
        </CacheProvider>,
    );

test("the augment opponent rail shows both artifact images and accessible names", () => {
    const tier1 = Artifact.Tier1Artifact.AMULET_OF_RESOLVE;
    const tier2 = Artifact.Tier2Artifact.TITAN_PLATE;
    const html = renderOpponent({ artifactTier1: tier1, artifactTier2: tier2 });
    expect(html).toContain(`alt="${Artifact.TIER1_ARTIFACTS[tier1].name}"`);
    expect(html).toContain(`alt="${Artifact.TIER2_ARTIFACTS[tier2].name}"`);
    expect(html.match(/aria-label="Tier-[12] artifact:/g)).toHaveLength(2);
});

test("the pick-phase opponent rail does not invent artifact slots before the reveal", () => {
    const html = renderOpponent({});
    expect(html).not.toContain('aria-label="Tier-1 artifact:');
    expect(html).not.toContain('aria-label="Tier-2 artifact:');
});

test("missing or unknown artifacts leave safe empty slots in the setup recap", () => {
    const html = renderOpponent({ artifactTier1: 0, artifactTier2: 999999 });
    expect(html).toContain('aria-label="Tier-1 artifact: none picked"');
    expect(html).toContain('aria-label="Tier-2 artifact: none picked"');
});

test("scouting bans stay between the armies and the choices throughout picks", () => {
    for (const doctrine of [1, 2]) {
        for (const pickPhase of [PickPhaseVals.INITIAL_PICK, PickPhaseVals.PICK, PickPhaseVals.ARTIFACT_2]) {
            const html = render({ ...draft, doctrine, pickPhase, requiredLevel: 1, banned: [CreatureLevelList[4][0]] });
            const bans = html.indexOf('data-testid="draft-ban-summary"');
            expect(bans).toBeGreaterThan(html.indexOf('data-testid="draft-armies-zone"'));
            expect(bans).toBeLessThan(html.indexOf('data-testid="draft-choice-action-zone"'));
            expect(html).not.toContain("<details");
        }
    }
});

test("a touch draft keeps both armies' picks in view and opens the scouting bans from a chip in that row", () => {
    touchLayout = true;
    try {
        const banned = [CreatureLevelList[1][0], CreatureLevelList[4][0]];
        const scouting = { ...draft, pickPhase: PickPhaseVals.PICK, requiredLevel: 1, banned };
        const html = render({ ...scouting, doctrine: Doctrine.Doctrine.SEE_ALL });
        const chip = html.match(/<button[^>]*class="hoc-touch-draft-bans-toggle"[^>]*>([^<]*)<\/button>/);
        expect(chip?.[1]).toBe("Bans 2");
        expect(chip?.[0]).toContain('aria-expanded="false"');
        expect(html).toContain('data-touch-draft-bans-open="false"');
        const panel = chip?.[0].match(/aria-controls="([^"]+)"/)?.[1];
        expect(html).toMatch(new RegExp(`<section[^>]*id="${panel}"[^>]*data-testid="draft-ban-summary"`));
        const at = html.indexOf(chip?.[0] ?? "<missing>");
        expect(at).toBeGreaterThan(html.indexOf('data-testid="draft-armies-zone"'));
        expect(at).toBeLessThan(html.indexOf('data-testid="draft-ban-summary"'));
        expect(html).not.toContain("hoc-touch-draft-army-toggle");

        const trance = render({ ...scouting, doctrine: Doctrine.Doctrine.SEE_NONE });
        expect(trance).toContain('data-testid="draft-armies-zone"');
        expect(trance).not.toContain("hoc-touch-draft-bans-toggle");
    } finally {
        touchLayout = false;
    }
});

test("Spymaster sees the map alongside the first bundle choices, with no blocking reveal", () => {
    for (const mapType of [GridVals.NORMAL, GridVals.BLOCK_CENTER, GridVals.LAVA_CENTER]) {
        const html = render({
            ...draft,
            doctrine: Doctrine.Doctrine.SEE_ALL,
            pickPhase: PickPhaseVals.INITIAL_PICK,
            mapType,
        });
        expect(html).toContain(`data-starting-map="${mapType}"`);
        expect(html.indexOf("data-starting-map")).toBeGreaterThan(html.indexOf('data-testid="draft-armies-zone"'));
        expect(html.indexOf("data-starting-map")).toBeLessThan(html.indexOf('data-testid="draft-choice-zone"'));
        expect(html).not.toContain("data-map-badge");
        expect(html).toContain('data-map-reveal="0"');
    }
});

test("hidden maps are never invented; other doctrines retain their usual reveal", () => {
    const spymaster = render({
        ...draft,
        doctrine: Doctrine.Doctrine.SEE_ALL,
        pickPhase: PickPhaseVals.INITIAL_PICK,
        mapType: 0,
    });
    expect(spymaster).not.toContain("data-starting-map");
    for (const doctrine of [Doctrine.Doctrine.THREE_REVEALS, Doctrine.Doctrine.SEE_NONE]) {
        const early = render({ ...draft, doctrine, pickPhase: PickPhaseVals.INITIAL_PICK, mapType: 0 });
        expect(early).not.toContain("data-starting-map");
        expect(early).toContain('data-map-badge="0"');
        const late = render({ ...draft, doctrine, pickPhase: PickPhaseVals.PICK, requiredLevel: 3 });
        expect(late).not.toContain("data-starting-map");
        expect(late).toContain(`data-map-reveal="${draft.mapType}"`);
    }
});
