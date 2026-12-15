import { ExpandMoreRounded } from "../icons";
import { Box, CircularProgress, Sheet, Tooltip, Typography } from "@mui/joy";
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { isAxiosError } from "axios";
import { createPremiumRequestGate } from "./premiumRequestGate";
import type { PremiumDraftState } from "./premiumDraftAssessment";
import { PremiumThumbIcon, PremiumThumbStyleContext, type PremiumThumbMedal } from "./PremiumThumbIcon";

import {
    applyPremium,
    fetchPremium,
    type PremiumAdvice,
    type PremiumChoice,
    type PremiumOperation,
} from "../../api/premium_client";
import { useAuthContext } from "../auth/context/auth_context";
import { EvidenceText } from "./PremiumEvidenceText";
import { usePremiumCapability } from "./usePremiumPreference";
import { PremiumIcon } from "../PremiumIcon";
import { PremiumButton } from "./PremiumButton";
import { useAskPremiumQuestion } from "./PremiumSearchPromptContext";
import { PremiumSetupComparison } from "./PremiumSetupComparison";
import { usePremiumAdviceView } from "./usePremiumAdviceView";
import { PremiumPreviewContext } from "./PremiumPreviewContext";
import { premiumDraftChoices } from "./premiumDraftChoices";
import { useGameLayout } from "../mobile/GameViewport";
import { t, tf, useTranslation } from "../../i18n/i18n";
import type { DraftPlanDock } from "../PickAndBan/draftPlanLayout";
import type { PremiumDraftPickPreview } from "./premiumDraftForecast";

/**
 * The draft planner projects formations with common's A19 placement model, whose weights are 4.3 MB of
 * the bundle. Every ranked fight imports this module for its advice hooks, so a static import made all
 * players download the planner's model before the board appeared. Keep it in the planner chunk so picks
 * can render while an entitled player's plan loads.
 */
type PlannerModule = typeof import("./PremiumDraftPlanner");
let plannerModule: PlannerModule | undefined;
let plannerLoad: Promise<PlannerModule> | undefined;
export const loadPremiumDraftPlanner = (): Promise<PlannerModule> =>
    (plannerLoad ??= import("./PremiumDraftPlanner").then((module) => (plannerModule = module)));
const LazyPremiumDraftPlanner = React.lazy(() =>
    loadPremiumDraftPlanner().then((module) => ({ default: module.PremiumDraftPlanner })),
);
/** Start the planner download once a Premium entitlement is known; non-Premium players never fetch it. */
const usePremiumDraftPlannerPreload = (entitled: boolean): void => {
    useEffect(() => {
        if (entitled) void loadPremiumDraftPlanner().catch(() => undefined);
    }, [entitled]);
};
const PremiumDraftPlanner: React.FC<React.ComponentProps<PlannerModule["PremiumDraftPlanner"]>> = (props) => {
    if (plannerModule) return <plannerModule.PremiumDraftPlanner {...props} />;
    return (
        <React.Suspense
            fallback={
                props.draftSides || props.sides ? (
                    <Box
                        sx={
                            props.draftSides?.dock
                                ? { position: "absolute", right: "calc(100% + 50px)", top: 0 }
                                : { minHeight: "100%", display: "grid", placeItems: "center" }
                        }
                    >
                        <CircularProgress size="sm" aria-label={t("Loading draft plan")} />
                    </Box>
                ) : null
            }
        >
            <LazyPremiumDraftPlanner {...props} />
        </React.Suspense>
    );
};

export { EvidenceText } from "./PremiumEvidenceText";

export const PremiumContext = createContext<PremiumAdvice | undefined>(undefined);
const orange = "var(--hoc-premium-accent)";

/** The setup advice names a synergy by its game key (PLUS_FLY_ARMOR); the draft screens call it "Flying armor". */
const SYNERGY_LABELS: Record<string, string> = {
    PLUS_SUPPLY_PERCENTAGE: "Supply",
    PLUS_MORALE_AND_LUCK: "Morale & luck",
    MOVEMENT: "Movement",
    BREAK_ON_ATTACK: "Break on attack",
    PLUS_AURAS_RANGE: "Aura range",
    PLUS_STACK_ABILITIES_POWER: "Abilities power",
    INCREASE_BOARD_UNITS: "Board units",
    PLUS_FLY_ARMOR: "Flying armor",
};

/** The recommendation button's spoken name: its medal or rank and the choice. */
const premiumMarkLabel = (thumb: boolean, index: number, choice: string): string => {
    const values = { rank: index + 1, choice: t(choice) };
    if (thumb)
        return tf(
            index === 0 ? "Premium: gold, #{rank} {choice}. Why?" : "Premium: silver, #{rank} {choice}. Why?",
            values,
        );
    return tf(index === 0 ? "Premium: preferred {choice}. Why?" : "Premium: alternative {choice}. Why?", values);
};

export const usePremiumAdvisor = (gameId?: string, refreshKey?: string | number, enabled = true) => {
    const preview = useContext(PremiumPreviewContext);
    const { authenticated, user } = useAuthContext();
    const accountKey = user?.email || user?.username;
    const [advice, setAdvice] = useState<PremiumAdvice>();
    // A new draft step makes the advice stale, not absent. Its choices are withheld until the next read
    // lands, but views that only need the match context (the draft planner) keep it and update in place.
    const [stale, setStale] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const requests = useRef(createPremiumRequestGate());
    const refresh = useCallback(
        async (signal?: AbortSignal) => {
            if (preview || !enabled || !authenticated || gameId?.startsWith("preview")) return;
            const request = requests.current.begin("read");
            if (!request) return;
            try {
                // The panel shows no fight turn: ask for none, so the server spends no search on this read.
                const next = await fetchPremium(gameId, signal, gameId ? { mode: "none" } : undefined);
                if (requests.current.isCurrent(request) && !signal?.aborted) {
                    setAdvice(next.entitlement.active ? next : undefined);
                    setStale(false);
                }
            } catch (failure) {
                if (
                    requests.current.isCurrent(request) &&
                    !signal?.aborted &&
                    isAxiosError(failure) &&
                    [401, 403].includes(failure.response?.status ?? 0)
                )
                    setAdvice(undefined);
            } finally {
                requests.current.finish(request);
            }
        },
        [authenticated, gameId, enabled, preview],
    );
    useLayoutEffect(() => {
        // The gate is created once with the ref and never replaced, so cleanup resets the same gate.
        const gate = requests.current;
        gate.reset();
        setAdvice(undefined);
        setStale(false);
        setError("");
        setBusy(false);
        return () => gate.reset();
    }, [authenticated, accountKey, gameId, enabled]);
    // Same game and account, next step: drop in-flight reads and hide the old choices, keep the context.
    const firstRefreshKey = useRef(true);
    useLayoutEffect(() => {
        if (firstRefreshKey.current) {
            firstRefreshKey.current = false;
            return;
        }
        requests.current.reset();
        setStale(true);
        setError("");
        setBusy(false);
    }, [refreshKey]);
    useEffect(() => {
        if (preview || !enabled || !authenticated) return;
        const controller = new AbortController();
        void refresh(controller.signal);
        const timer = setInterval(
            () => {
                void refresh(controller.signal);
            },
            gameId ? 3000 : 60000,
        );
        return () => {
            controller.abort();
            clearInterval(timer);
        };
    }, [refresh, refreshKey, gameId, accountKey, enabled, authenticated, preview]);
    const apply = useCallback(
        async (operation: PremiumOperation) => {
            if (preview || !enabled || !gameId || !advice || stale || busy) return;
            const request = requests.current.begin("apply");
            if (!request) return;
            let refreshAfterFailure = false;
            setBusy(true);
            setError("");
            try {
                const next = await applyPremium(gameId, advice.revision, operation);
                if (requests.current.isCurrent(request))
                    setAdvice(
                        next.entitlement.active
                            ? {
                                  ...advice,
                                  ...next,
                                  adviceId: next.adviceId,
                                  setupComparison: next.setupComparison,
                                  evidence: next.evidence,
                              }
                            : undefined,
                    );
            } catch (failure) {
                if (requests.current.isCurrent(request)) {
                    setError(
                        isAxiosError(failure) && failure.response?.status === 409
                            ? "The match changed. Refreshing advice for its current state."
                            : "Could not confirm the change. Refreshing advice; check your current choices.",
                    );
                    refreshAfterFailure = true;
                }
            } finally {
                if (requests.current.finish(request)) {
                    setBusy(false);
                    if (refreshAfterFailure) void refresh();
                }
            }
        },
        [gameId, advice, stale, busy, refresh, enabled, preview],
    );
    return {
        advice: enabled ? (preview ?? (stale ? undefined : advice)) : undefined,
        /** The latest advice for this game and account, kept through a step change until its successor lands. */
        retainedAdvice: enabled ? (preview ?? advice) : undefined,
        apply,
        busy,
        error,
    };
};

const ChoiceExplanation: React.FC<{ choice: PremiumChoice; rank?: number }> = ({ choice, rank }) => {
    return (
        <Box sx={{ maxWidth: rank ? undefined : 350, p: 0.5 }}>
            <Typography level="title-sm" sx={{ color: orange }}>
                {rank && `${rank}. `}
                {t(choice.label)}
            </Typography>
            {choice.reasons.map((reason) => (
                <Typography key={reason} level="body-sm" sx={{ mt: 0.75, color: "#f3dfcb" }}>
                    {t(reason)}
                </Typography>
            ))}
            <Box sx={{ mt: 1 }}>
                <EvidenceText evidence={choice.evidence} />
            </Box>
        </Box>
    );
};

export const PremiumMark: React.FC<{ kind: PremiumChoice["kind"]; value: number }> = ({ kind, value }) => {
    const advice = useContext(PremiumContext);
    const thumbStyle = useContext(PremiumThumbStyleContext);
    const ranked = premiumDraftChoices(advice?.choices).filter((item) => item.kind === kind);
    const thumb = kind === "creature" || kind === "bundle" || kind === "artifact";
    const index = ranked.findIndex((choice) => choice.value === value);
    const choice = index >= 0 ? ranked[index] : undefined;
    const medal: PremiumThumbMedal = index === 0 ? "gold" : "silver";
    if (!choice) return null;
    return (
        <Box
            data-testid={`premium-${kind}-${value}`}
            data-recommendation-medal={thumb ? medal : undefined}
            sx={{
                position: "absolute",
                inset: 0,
                zIndex: 9,
                pointerEvents: "none",
                border: thumb ? undefined : `${index === 0 ? 3 : 2}px solid ${index === 0 ? orange : "#a95825"}`,
                borderRadius: "inherit",
                boxShadow: !thumb && index === 0 ? "inset 0 0 18px #c764242b, 0 0 15px #d6733045" : undefined,
            }}
        >
            <Tooltip
                title={<ChoiceExplanation choice={choice} />}
                describeChild
                placement="top"
                arrow
                enterDelay={100}
                sx={{
                    bgcolor: "#21150f",
                    color: "#f3dfcb",
                    border: "1px solid #a95825",
                    boxShadow: "0 8px 24px #0009",
                    "--Tooltip-arrowBackground": "#21150f",
                }}
            >
                <Box
                    component="button"
                    type="button"
                    aria-label={premiumMarkLabel(thumb, index, choice.label)}
                    onClick={(event) => {
                        event.stopPropagation();
                    }}
                    sx={{
                        pointerEvents: "auto",
                        position: "absolute",
                        top: thumb && kind === "bundle" ? 16 : 5,
                        left: thumb && kind === "bundle" ? 16 : 5,
                        border: "1px solid #cb702c",
                        borderRadius: "5px",
                        px: 0.7,
                        py: 0.4,
                        background: "#29170ef2",
                        color: "#ffd5ad",
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "help",
                        ...(thumb
                            ? {
                                  width: 30,
                                  height: 30,
                                  p: 0,
                                  border: 0,
                                  borderRadius: 0,
                                  background: "transparent",
                                  display: "grid",
                                  placeItems: "center",
                                  filter: "drop-shadow(0 2px 2px #000) drop-shadow(0 0 3px #000)",
                                  animation: index === 0 ? "hocGoldThumbPulse 1800ms ease-in-out infinite" : undefined,
                                  "@keyframes hocGoldThumbPulse": {
                                      "0%, 100%": { transform: "scale(1)" },
                                      "50%": { transform: "scale(1.13)" },
                                  },
                                  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                                  "&:focus-visible": { outline: "1px solid #e8c476", outlineOffset: 2 },
                              }
                            : {}),
                    }}
                >
                    {thumb ? (
                        <PremiumThumbIcon medal={medal} variant={thumbStyle} />
                    ) : (
                        <>
                            <PremiumIcon size={14} style={{ marginRight: 4 }} />
                            {t(index === 0 ? "Preferred" : "Alternative")}
                        </>
                    )}
                </Box>
            </Tooltip>
        </Box>
    );
};

export const PremiumShield: React.FC<{ testOnly?: boolean; size?: number }> = ({ testOnly = false, size = 24 }) => {
    const { advice } = usePremiumAdvisor();
    const { t } = useTranslation();
    if (!advice || (testOnly && advice.entitlement.reason !== "test")) return null;
    return (
        <Tooltip
            title={t(
                advice.entitlement.reason === "test"
                    ? "Premium · free during testing"
                    : advice.entitlement.reason === "calibration"
                      ? "Premium · included during calibration"
                      : "Premium account",
            )}
        >
            <Box
                aria-label={t("Premium account")}
                sx={{
                    position: "absolute",
                    bottom: -size / 8,
                    left: -size / 5,
                    width: size,
                    height: size,
                    zIndex: 5,
                    filter: "drop-shadow(0 2px 3px #000)",
                }}
            >
                <PremiumIcon size={size} />
            </Box>
        </Tooltip>
    );
};

export const PremiumDraftGuide: React.FC<{
    advice?: PremiumAdvice;
    retainedAdvice?: PremiumAdvice;
    draft: PremiumDraftState;
    kind: PremiumChoice["kind"];
    expanded?: boolean;
    onExpandedChange?: (expanded: boolean) => void;
    scrollToPlan?: boolean;
    pendingPick?: PremiumDraftPickPreview;
    dock?: DraftPlanDock;
    focusedValue?: number;
    touch?: boolean;
    guideControl?: React.ReactNode;
    children: React.ReactNode;
}> = ({
    advice,
    retainedAdvice,
    draft,
    kind,
    expanded = false,
    onExpandedChange,
    scrollToPlan = false,
    pendingPick,
    dock,
    focusedValue,
    touch = false,
    guideControl,
    children,
}) => {
    const latest = advice ?? retainedAdvice;
    const shown = latest?.entitlement.active ? latest : undefined;
    const impression = usePremiumAdviceView(advice?.gameId, advice?.adviceId);
    const planId = useId();
    const hasToolbar = Boolean(shown || guideControl);
    const showPlan = !!shown && expanded;
    const compactPlan = showPlan && !dock;
    const choices = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const scroller = choices.current;
        // An automatically opened plan leaves the choices in view on compact screens.
        if (scroller) scroller.scrollTop = compactPlan && scrollToPlan ? scroller.clientHeight : 0;
    }, [compactPlan, scrollToPlan]);
    const recommendations =
        draft.isYourTurn && advice?.entitlement.active
            ? premiumDraftChoices(advice.choices)
                  .filter((choice) => choice.kind === kind)
                  .slice(0, 3)
            : [];
    const choice = recommendations.find((candidate) => candidate.value === focusedValue) ?? recommendations[0];
    const reason = choice?.reasons[0];
    const preload = () => void loadPremiumDraftPlanner().catch(() => undefined);
    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",
                width: "100%",
                minHeight: 0,
                gap: touch ? "8px" : "11px",
                // Use some of the existing space above the choice frame for the desktop advice row.
                mt: hasToolbar && !touch ? "-16px" : undefined,
            }}
        >
            {hasToolbar && (
                <Box
                    ref={impression}
                    role="group"
                    aria-label={t("Premium draft advice")}
                    data-premium-draft-advice
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flex: "0 0 auto",
                        minHeight: touch ? 44 : 30,
                        gap: 1,
                        px: 1,
                        pr: touch ? "48px" : undefined,
                        borderBottom: "1px solid var(--hoc-premium-border)",
                        background:
                            "linear-gradient(90deg, var(--hoc-premium-subtle), color-mix(in srgb, var(--hoc-premium-subtle) 60%, transparent), var(--hoc-premium-subtle))",
                        textShadow: "0 1px 3px #000",
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", flex: 1, minWidth: 0, gap: 0.9, py: 0.45 }}>
                        <PremiumIcon size={17} style={{ flexShrink: 0 }} />
                        <Typography
                            component="span"
                            sx={{
                                fontSize: 14,
                                fontWeight: 700,
                                color: orange,
                                minWidth: 0,
                                // A phone keeps the strip to one row so the choices below keep their height.
                                ...(touch && {
                                    flexShrink: 0,
                                    maxWidth: "60%",
                                    overflow: "hidden",
                                    whiteSpace: "nowrap",
                                    textOverflow: "ellipsis",
                                }),
                            }}
                        >
                            {choice ? tf("Premium suggests {choice}", { choice: t(choice.label) }) : t("Premium")}
                        </Typography>
                        {reason && (
                            <Typography
                                component="span"
                                title={t(reason)}
                                sx={{
                                    display: { xs: "none", sm: "block" },
                                    minWidth: 0,
                                    pl: 1,
                                    borderLeft: "1px solid var(--hoc-premium-border)",
                                    overflow: "hidden",
                                    whiteSpace: "nowrap",
                                    textOverflow: "ellipsis",
                                    color: "var(--hoc-premium-text)",
                                    fontSize: 13,
                                }}
                            >
                                {t(reason)}
                            </Typography>
                        )}
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
                        {guideControl}
                        {shown && (
                            <Box
                                component="button"
                                type="button"
                                aria-expanded={showPlan}
                                aria-controls={showPlan ? planId : undefined}
                                onPointerEnter={preload}
                                onFocus={preload}
                                onClick={() => onExpandedChange?.(!showPlan)}
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    flexShrink: 0,
                                    gap: 0.35,
                                    px: 0.5,
                                    minHeight: touch ? 44 : 28,
                                    background: "none",
                                    border: 0,
                                    color: orange,
                                    fontSize: 14,
                                    fontWeight: 600,
                                    whiteSpace: "nowrap",
                                    cursor: "pointer",
                                    '&[aria-expanded="true"]': { color: "var(--hoc-premium-text)" },
                                    "&:hover, &:focus-visible": {
                                        color: "var(--hoc-premium-text)",
                                        textDecoration: "underline",
                                    },
                                }}
                            >
                                {t("Draft plan")}
                                <ExpandMoreRounded
                                    sx={{ fontSize: 19, transform: showPlan ? "rotate(180deg)" : undefined }}
                                />
                            </Box>
                        )}
                    </Box>
                </Box>
            )}
            <Box
                ref={choices}
                sx={{
                    position: "relative",
                    flex: "1 1 0",
                    minHeight: 0,
                    ...(compactPlan && {
                        containerType: "size",
                        overflowX: "hidden",
                        overflowY: "auto",
                        overscrollBehavior: "contain",
                        scrollbarWidth: "thin",
                        scrollbarColor: "var(--hoc-premium-border) transparent",
                        touchAction: "pan-y",
                    }),
                }}
            >
                <Box sx={{ height: "100%", minHeight: 0, px: compactPlan ? "1%" : undefined }}>{children}</Box>
                {showPlan && (
                    <Box
                        id={planId}
                        sx={{ display: dock ? "contents" : "block", minHeight: dock ? undefined : "100%" }}
                    >
                        <PremiumDraftPlanner
                            draftSides={{ dock, pendingPick }}
                            advice={{ ...shown, choices: recommendations }}
                            draft={draft}
                        >
                            {!!recommendations.length && (
                                <Box
                                    component="ol"
                                    aria-label={t("Recommended draft choices")}
                                    sx={{ m: 0, mb: 1.25, p: 0, listStyle: "none" }}
                                >
                                    {recommendations.map((item, index) => (
                                        <Box
                                            component="li"
                                            key={item.value}
                                            sx={{
                                                pb: 0.65,
                                                borderBottom:
                                                    "1px solid color-mix(in srgb, var(--hoc-premium-border) 45%, transparent)",
                                            }}
                                        >
                                            <ChoiceExplanation choice={item} rank={index + 1} />
                                        </Box>
                                    ))}
                                </Box>
                            )}
                        </PremiumDraftPlanner>
                    </Box>
                )}
            </Box>
        </Box>
    );
};

export const PremiumSetupPanel: React.FC<{
    gameId: string;
    stageKey: string;
    auto?: boolean;
    setupView?: boolean;
    draft?: PremiumDraftState;
    plannerContainer?: HTMLElement | null;
    children?: React.ReactNode;
}> = ({ gameId, stageKey, auto = false, setupView = false, draft, plannerContainer, children }) => {
    const enabled = usePremiumCapability("setup");
    const { advice: currentAdvice, retainedAdvice, apply, busy, error } = usePremiumAdvisor(gameId, stageKey, enabled);
    const { t } = useTranslation();
    // Between steps keep the previous advice on screen: dropping it re-parents the board and the planner,
    // which remounts them and flashes the whole view. Applying is refused until current advice lands.
    const advice = currentAdvice ?? retainedAdvice;
    const { touch } = useGameLayout();
    const planId = useId();
    const planRef = useRef<HTMLDivElement>(null);
    const impression = usePremiumAdviceView(gameId, advice?.adviceId);
    usePremiumDraftPlannerPreload(setupView && !!draft && !!advice?.entitlement.active);
    const askQuestion = useAskPremiumQuestion();
    const autoAttempt = useRef<string | undefined>(undefined);
    useEffect(() => {
        // Only current advice may spend the one automatic attempt; a retained copy would be refused.
        if (!auto || currentAdvice?.stage !== "board" || !currentAdvice.canAutoArrange || currentAdvice.ready || busy)
            return;
        if (autoAttempt.current === gameId) return;
        autoAttempt.current = gameId;
        void apply("automatic");
    }, [auto, currentAdvice, apply, busy, gameId]);
    if (!advice || advice.stage === "fight") return <>{children}</>;
    const augmentsLine = advice.augments?.map((choice) => `${t(choice.kind)} ${choice.value}`).join(" · ");
    const guidance = (
        <>
            {advice.stage === "setup" || setupView ? (
                <>
                    <Typography level="body-xs" sx={{ color: "#efcfaf", my: 0.6 }}>
                        {advice.augments?.map((choice) => `${t(choice.kind)} ${choice.value}`).join(" · ")}
                    </Typography>
                    <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mb: 0.5 }}>
                        {advice.synergies
                            ?.filter((choice) => choice.level > 0)
                            .map((choice) => (
                                <Box
                                    key={choice.faction}
                                    sx={{
                                        border: "1px solid #a95825",
                                        borderRadius: 4,
                                        px: 0.5,
                                        color: "#eeb484",
                                        fontSize: 11,
                                    }}
                                >
                                    {t(choice.factionName)}:{" "}
                                    {t(SYNERGY_LABELS[choice.name] ?? choice.name.replaceAll("_", " ").toLowerCase())} ·{" "}
                                    {choice.level}
                                </Box>
                            ))}
                    </Box>
                    <PremiumButton
                        size="sm"
                        disabled={busy || advice.ready}
                        onClick={() => {
                            void apply("setup");
                        }}
                    >
                        {t("Use recommended build")}
                    </PremiumButton>
                </>
            ) : (
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mt: 0.75 }}>
                    <PremiumButton
                        size="sm"
                        disabled={busy || advice.ready}
                        onClick={() => {
                            void apply("formation");
                        }}
                    >
                        {t("Arrange army")}
                    </PremiumButton>
                    <PremiumButton
                        size="sm"
                        variant="outlined"
                        disabled={busy || advice.ready || !advice.canUndo}
                        onClick={() => {
                            void apply("undo");
                        }}
                    >
                        {t("Undo")}
                    </PremiumButton>
                </Box>
            )}
            <Box component="details" sx={{ mt: 0.8, color: "#d0b59c", fontSize: 12 }}>
                <summary style={{ cursor: "pointer", color: "#f0b47b" }}>{t("Why this recommendation?")}</summary>
                {advice.reasons?.map((reason) => (
                    <p key={reason}>{t(reason)}</p>
                ))}
                <EvidenceText evidence={advice.evidence} />
                {askQuestion && (
                    <PremiumButton
                        size="sm"
                        variant="plain"
                        onClick={() =>
                            askQuestion(
                                advice.stage === "setup"
                                    ? "Explain Premium's recommended build for my current army and artifacts. Compare it with my actual selected upgrades, explain the main tradeoff, and respect my current budget."
                                    : "Explain Premium's formation guidance for my current army and artifacts. Check my visible placement and spacing risks without guessing hidden opponent positions.",
                            )
                        }
                        sx={{ mt: 0.75, px: 0.5 }}
                    >
                        {t(advice.stage === "setup" ? "Explain this build" : "Explain this formation")}
                    </PremiumButton>
                )}
            </Box>
            <PremiumSetupComparison comparison={advice.setupComparison} />
            {advice.stage === "board" && !setupView && (
                <Typography level="body-xs" sx={{ mt: 0.5 }}>
                    {t(
                        "Review or edit the formation, then press Ready. Undo is available until you edit your build or board.",
                    )}
                </Typography>
            )}
            {error && (
                <Typography role="status" level="body-xs" sx={{ color: "#ffc289", mt: 0.5 }}>
                    {t(error)}
                </Typography>
            )}
        </>
    );
    if (setupView && children && touch) {
        // A phone keeps Premium to one row above full-width choices, as in the draft. The plan follows the
        // choices in the same scroll, never over them (owner, 2026-12-15: "Unable to close this left overlay on
        // mobile ... Can be on scroll down"); the row's Army plan button scrolls down to it.
        const shown = !!draft && advice.entitlement.active;
        return (
            <PremiumContext.Provider value={advice}>
                <Box
                    data-testid="premium-setup-layout"
                    data-premium-setup-touch
                    sx={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                        width: "100%",
                        minHeight: "100%",
                    }}
                >
                    <Box
                        ref={impression}
                        role="group"
                        aria-label={t("Premium guidance")}
                        data-testid="premium-setup-panel"
                        sx={{
                            // Stays at the top of the draft's scroll, so the build button is in reach beside the plan.
                            position: "sticky",
                            top: 0,
                            zIndex: 3,
                            display: "flex",
                            alignItems: "center",
                            flex: "0 0 auto",
                            gap: 1,
                            minHeight: 44,
                            px: 1,
                            borderBottom: "1px solid var(--hoc-premium-border)",
                            backgroundColor: "rgba(16, 11, 8, .94)",
                            backgroundImage:
                                "linear-gradient(90deg, var(--hoc-premium-subtle), color-mix(in srgb, var(--hoc-premium-subtle) 60%, transparent), var(--hoc-premium-subtle))",
                            textShadow: "0 1px 3px #000",
                        }}
                    >
                        <PremiumIcon size={17} style={{ flexShrink: 0 }} />
                        <Typography
                            component="span"
                            title={augmentsLine}
                            sx={{
                                flex: 1,
                                minWidth: 0,
                                overflow: "hidden",
                                whiteSpace: "nowrap",
                                textOverflow: "ellipsis",
                                color: "var(--hoc-premium-accent)",
                                fontSize: 14,
                                fontWeight: 700,
                            }}
                        >
                            {augmentsLine || t("Premium guidance")}
                        </Typography>
                        <PremiumButton
                            size="sm"
                            disabled={busy || advice.ready}
                            onClick={() => {
                                void apply("setup");
                            }}
                            sx={{ flexShrink: 0, minHeight: 36 }}
                        >
                            {t("Use recommended build")}
                        </PremiumButton>
                        <Box
                            component="button"
                            type="button"
                            aria-controls={planId}
                            onClick={() => planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                flexShrink: 0,
                                gap: 0.35,
                                px: 0.5,
                                minHeight: 44,
                                background: "none",
                                border: 0,
                                color: "var(--hoc-premium-accent)",
                                fontSize: 14,
                                fontWeight: 600,
                                whiteSpace: "nowrap",
                                cursor: "pointer",
                            }}
                        >
                            {t("Army plan")}
                            <ExpandMoreRounded sx={{ fontSize: 19 }} />
                        </Box>
                    </Box>
                    <Box sx={{ flex: "0 0 auto" }}>{children}</Box>
                    <Box
                        ref={planRef}
                        id={planId}
                        role="region"
                        aria-label={t("Army plan")}
                        data-premium-setup-plan
                        sx={{
                            flex: "0 0 auto",
                            // Scrolling to the plan leaves it just under the sticky Premium row.
                            scrollMarginTop: "50px",
                            color: "#d0b59c",
                            fontSize: 12,
                            background: "rgba(16, 11, 8, .96)",
                            border: "1px solid var(--hoc-premium-border)",
                            borderRadius: "8px",
                        }}
                    >
                        {shown && (
                            <Box
                                sx={{
                                    // The two half-boards size themselves from this box: one game-height screen.
                                    containerType: "size",
                                    height: "min(560px, calc(var(--hoc-game-height, 100vh) - 74px))",
                                    minHeight: 240,
                                }}
                            >
                                <PremiumDraftPlanner advice={advice} draft={draft} sides />
                            </Box>
                        )}
                        <Box sx={{ p: 1 }}>{guidance}</Box>
                    </Box>
                </Box>
            </PremiumContext.Provider>
        );
    }
    return (
        <PremiumContext.Provider value={advice}>
            {setupView && draft && advice.entitlement.active && (
                <PremiumDraftPlanner advice={advice} draft={draft} portalContainer={plannerContainer} />
            )}
            <Box
                data-testid={setupView ? "premium-setup-layout" : undefined}
                sx={
                    setupView && children
                        ? {
                              display: "grid",
                              gridTemplateColumns: "240px minmax(0, 1fr)",
                              gap: "12px",
                              width: "100%",
                              height: "100%",
                              minHeight: 0,
                              overflow: "hidden",
                          }
                        : { display: "contents" }
                }
            >
                <Sheet
                    ref={impression}
                    data-testid="premium-setup-panel"
                    sx={{
                        background: "linear-gradient(135deg,#302017,#1b120e)",
                        border: "1px solid #a75425",
                        borderRadius: 8,
                        p: 1,
                        my: setupView ? 0 : 1,
                        minHeight: 0,
                        flexShrink: setupView ? undefined : 0,
                        overflowY: setupView ? "auto" : undefined,
                    }}
                >
                    <Typography
                        level="title-sm"
                        startDecorator={<PremiumIcon />}
                        sx={{ color: "var(--hoc-premium-accent)" }}
                    >
                        {t("Premium guidance")}
                    </Typography>
                    {guidance}
                </Sheet>
                {children}
            </Box>
        </PremiumContext.Provider>
    );
};
