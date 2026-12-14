import { useGameLayout } from "../mobile/GameViewport";
import { useContext, useMemo } from "react";
import { PremiumFightControls } from "../premium/PremiumFightControls";
import { usePremiumAccess } from "../premium/PremiumAccess";
import { usePremiumPreference } from "../premium/usePremiumPreference";
import { IDamageStatistic } from "@heroesofcrypto/common";
import { FIGHT_LOG_SURFACE_BACKGROUND } from "./fightLogLayout";
import { fightLogPaintKey } from "./fightLogTeamNames";
import { toolbarColumnHeightPx, toolbarSlotCount } from "../DraggableToolbar/toolbarMetrics";
import { ButtonContext } from "../context/ButtonContextDefs";
import {
    RIGHT_SIDEBAR_BG_IMAGE,
    RIGHT_SIDEBAR_BG_POSITION,
    SIDEBAR_BG,
    SIDEBAR_BG_REPEAT,
    sidebarBackgroundSize,
} from "../LeftSideBar";
import Divider from "@mui/joy/Divider";
import Box from "@mui/joy/Box";
import List from "@mui/joy/List";
import Sheet from "@mui/joy/Sheet";
import Typography from "@mui/joy/Typography";
import React, { useEffect, useState, useLayoutEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useAuthContext } from "../auth/context/auth_context";
import { usePixiManager } from "../../pixi/PixiGameManager";
import { battleSidebarWidth } from "../../pixi/boardFit";
import { images } from "../../generated/image_imports";
import { hocColors, hocDisplayFontFamily, hocSidebarSectionSx } from "../hocTheme";
import FightControlToggler from "./FightControlToggler";
import { AccountSignInMethods } from "../AccountSignInMethods";
import { IWindowSize } from "../../scenes/VisibleState";
import { sidebarPlainFrameSideInsetPx, sidebarPlainFrameVerticalInsetPx } from "../LeftSideBar/sidebarMetrics";
import { GameCornerExitButton, GameCornerSlot, GameCornerStartOverButton } from "../GameCornerExit";
import { GAME_SYSTEM_CONTROLS_STACK_HEIGHT_PX, GameSystemControls } from "../GameSystemControls";
import { t } from "../../i18n/i18n";

const TouchArmyRoster = React.lazy(() => import("../mobile/TouchArmyRoster"));
const DraggableToolbar = React.lazy(() => import("../DraggableToolbar"));
const FightLog = React.lazy(() => import("./FightLog").then(({ FightLog }) => ({ default: FightLog })));

// Floor for the fight log. Below this the bar as a whole scrolls rather than squeezing the log to nothing.
const LOG_MIN_HEIGHT_PX = 168;
// One complete damage entry (name/value plus its framed meter). The viewport is rounded down to a whole
// number of these rows so the next creature never peeks out without its meter at the bottom edge.
const DAMAGE_ROW_HEIGHT_PX = 54;
const DAMAGE_LIST_VERTICAL_PADDING_PX = 20;

// Same slim bronze scrollbar the fight log and the left bar's wells use, so every scrollable block in the
// sidebar reads as the same kind of surface.
const hocBronzeScrollSx = {
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
    scrollbarColor: "rgba(255, 143, 0, 0.35) transparent",
    "&::-webkit-scrollbar": { width: "6px" },
    "&::-webkit-scrollbar-track": { background: "transparent" },
    "&::-webkit-scrollbar-thumb": { backgroundColor: "rgba(255, 143, 0, 0.32)", borderRadius: "3px" },
    "&::-webkit-scrollbar-thumb:hover": { backgroundColor: "rgba(255, 143, 0, 0.55)" },
} as const;

const damageIcon = images.damage_analytics_icon;
export default function RightSideBar({
    gameStarted,
    windowSize,
    rankedPanel,
    rankedFooter,
    footerLeading,
    showAccount = false,
    showSystemControls = true,
    showPremiumFightControls = false,
    onClose,
    onStartOver,
}: {
    gameStarted: boolean;
    windowSize: IWindowSize;
    rankedPanel?: React.ReactNode;
    rankedFooter?: React.ReactNode;
    footerLeading?: React.ComponentProps<typeof GameSystemControls>["leading"];
    showAccount?: boolean;
    showSystemControls?: boolean;
    showPremiumFightControls?: boolean;
    onClose?: () => void;
    onStartOver?: () => void;
}) {
    const navigate = useNavigate();
    const { authenticated } = useAuthContext();
    const manager = usePixiManager();
    const premiumAccess = usePremiumAccess();
    const premiumEnabled = usePremiumPreference("enabled");
    const premiumFightVisible = gameStarted && showPremiumFightControls && premiumAccess?.active && premiumEnabled;
    const [footerHeight, setFooterHeight] = useState(GAME_SYSTEM_CONTROLS_STACK_HEIGHT_PX);
    const [sandboxSetupRevision, setSandboxSetupRevision] = useState(0);
    const handleStartOver = () => {
        const run = () => {
            if (onStartOver) onStartOver();
            else manager.StartOver();
            setSandboxSetupRevision((revision) => revision + 1);
        };
        if (touch) manager.RequestTouchConfirmation("Start a new battle?", run);
        else run();
    };
    const [unitDamageStatistics, setUnitDamageStatistics] = useState<IDamageStatistic[]>(() =>
        gameStarted ? manager.GetCurrentDamageStatistics() : [],
    );

    // See the note at the log itself: its height is measured on the first layout and then held, so nothing
    // that happens later in the fight can re-deal it. The window size, leaving the fight and the button row
    // settling on its slot count are the only things that release it — each changes what "the spare height" means.
    const logBoxRef = useRef<HTMLDivElement>(null);
    const [frozenLogHeight, setFrozenLogHeight] = useState<number | null>(null);
    const damageListSpaceRef = useRef<HTMLDivElement>(null);
    const damageListViewportRef = useRef<HTMLDivElement>(null);
    const [damageListViewportHeight, setDamageListViewportHeight] = useState<number | null>(null);
    // The button row gives up its AI slot when the scene offers no AI toggle (ranked, lobby, vs-AI), and the
    // log takes that height. Read without the throwing hook: the draft screen mounts this bar with no ButtonProvider.
    const toolbarSlots = toolbarSlotCount(useContext(ButtonContext)?.buttons ?? []);

    useLayoutEffect(() => {
        setFrozenLogHeight(null);
    }, [windowSize.width, windowSize.height, gameStarted, toolbarSlots, footerHeight]);

    useLayoutEffect(() => {
        if (frozenLogHeight !== null) {
            return;
        }
        const measured = logBoxRef.current?.offsetHeight ?? 0;
        if (measured > 0) {
            setFrozenLogHeight(Math.max(LOG_MIN_HEIGHT_PX, Math.round(measured)));
        }
    }, [frozenLogHeight]);

    useLayoutEffect(() => {
        const space = damageListSpaceRef.current;
        if (!space) {
            return;
        }

        const fitWholeRows = () => {
            const availableHeight = space.clientHeight;
            const contentHeight = Math.max(0, availableHeight - DAMAGE_LIST_VERTICAL_PADDING_PX);
            const wholeRowsHeight = Math.floor(contentHeight / DAMAGE_ROW_HEIGHT_PX) * DAMAGE_ROW_HEIGHT_PX;
            setDamageListViewportHeight(wholeRowsHeight + DAMAGE_LIST_VERTICAL_PADDING_PX);
        };

        fitWholeRows();
        const resizeObserver = new ResizeObserver(fitWholeRows);
        resizeObserver.observe(space);
        return () => resizeObserver.disconnect();
    }, [gameStarted]);

    useLayoutEffect(() => {
        // Damage rows can reorder after every attack. Do not let browser scroll anchoring keep an old
        // creature in view and hide the leaders; each new snapshot starts at the top of the standings.
        if (damageListViewportRef.current) {
            damageListViewportRef.current.scrollTop = 0;
        }
    }, [unitDamageStatistics, gameStarted, damageListViewportHeight]);

    const { touch, panel } = useGameLayout();
    const barSize = touch ? 320 : battleSidebarWidth(windowSize.width, windowSize.height);

    useEffect(() => {
        manager.HomeCamera();
    }, [windowSize.width, windowSize.height, manager]);

    const [attackText, setAttackText] = useState("");

    useEffect(() => {
        const connection1 = manager.onAttackLanded.connect(setAttackText);
        return () => {
            connection1.disconnect();
        };
    }, [manager]);

    useEffect(() => {
        const connection2 = manager.onDamageStatisticsUpdated.connect(setUnitDamageStatistics);
        // Replay can publish damage before the fight chrome mounts (or before this sidebar reopens).
        // Subscribe first, then read the current totals so an already-presented action is not missed.
        setUnitDamageStatistics(gameStarted ? manager.GetCurrentDamageStatistics() : []);
        return () => {
            connection2.disconnect();
        };
    }, [gameStarted, manager]);

    // Log updates keep the same damage totals, so reuse their rows until a statistics snapshot changes.
    const unitStatsElements = useMemo(() => {
        const unitStats: IDamageStatistic[] = [];
        let maxDmg = Number.MIN_SAFE_INTEGER;
        for (const s of unitDamageStatistics) {
            const shownName = t(s.unitName);
            let unitName = shownName;
            if (shownName.includes(" ")) {
                const stringParts = shownName.split(/\s/);
                unitName = `${stringParts[0][0]}. ${stringParts[1]}`;
            }
            unitStats.push({ unitName: unitName.toLocaleUpperCase(), damage: s.damage, team: s.team, lap: s.lap });
            maxDmg = Math.max(maxDmg, s.damage);
        }

        return unitStats.map((stat) => {
            const isEnemy = stat.team === 1;
            const teamColor = isEnemy ? hocColors.danger : hocColors.green;
            const value = maxDmg > 0 ? (stat.damage / maxDmg) * 100 : 0;
            const key = `${stat.unitName}-${stat.team}`;

            return (
                <Box
                    key={key}
                    sx={{
                        height: `${DAMAGE_ROW_HEIGHT_PX}px`,
                        boxSizing: "border-box",
                        pt: "2px",
                        scrollSnapAlign: "start",
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
                        <Typography
                            sx={{
                                minWidth: 0,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                fontFamily: hocDisplayFontFamily,
                                fontSize: "0.72rem",
                                fontWeight: 600,
                                letterSpacing: "0.045em",
                                color: teamColor,
                            }}
                        >
                            {stat.unitName}
                        </Typography>
                        <Typography
                            sx={{
                                flexShrink: 0,
                                fontFamily: hocDisplayFontFamily,
                                fontSize: "0.73rem",
                                color: teamColor,
                            }}
                        >
                            {stat.damage}
                        </Typography>
                    </Box>
                    <Box
                        sx={{
                            position: "relative",
                            mt: "6px",
                            mx: "5px",
                            height: 10.35,
                            p: "1px",
                            border: "2px solid rgba(118,76,30,.94)",
                            bgcolor: "rgba(3,3,2,.72)",
                            boxShadow: "inset 0 1px 2px rgba(0,0,0,.9)",
                            "&::before, &::after": {
                                content: '""',
                                position: "absolute",
                                top: "50%",
                                width: 8.05,
                                height: 8.05,
                                border: "2px solid rgba(118,76,30,.94)",
                                bgcolor: "#100b06",
                                transform: "translateY(-50%) rotate(45deg)",
                                zIndex: 1,
                            },
                            "&::before": { left: -6 },
                            "&::after": { right: -6 },
                        }}
                    >
                        <Box
                            sx={{
                                width: `${value}%`,
                                height: "100%",
                                bgcolor: teamColor,
                                boxShadow: `inset 0 1px 0 rgba(255,255,255,.18), 0 0 3px ${teamColor}`,
                            }}
                        />
                    </Box>
                </Box>
            );
        });
    }, [unitDamageStatistics]);

    return (
        <Sheet
            className="Sidebar"
            data-right-sidebar
            data-touch-panel={touch ? "army" : undefined}
            data-touch-panel-open={touch ? panel === "army" : undefined}
            sx={{
                position: "fixed",
                zIndex: 1, // Lower z-index to allow overlays on top
                height: "100dvh",
                width: `${barSize}px`,
                top: 0,
                right: 0,
                // All combat blocks share one left edge. The compensation preserves the existing visual
                // gap at the right rail and mirrors that gap on the board-facing side.
                pl:
                    rankedPanel && !gameStarted
                        ? `${Math.max(sidebarPlainFrameSideInsetPx(barSize), Math.round(barSize * 0.06))}px`
                        : gameStarted
                          ? `${Math.max(0, sidebarPlainFrameSideInsetPx(barSize) - 6)}px`
                          : "6px",
                // Setup keeps its safer inset for wide accordion controls and scrollbars.
                pr:
                    rankedPanel && !gameStarted
                        ? `${Math.max(sidebarPlainFrameSideInsetPx(barSize), Math.round(barSize * 0.06))}px`
                        : gameStarted
                          ? 0
                          : `${sidebarPlainFrameSideInsetPx(barSize)}px`,
                // Joy's small List adds another 4px above its first item. Include that fixed inset in the
                // calculation so the complete visible gap above Damage is exactly halved in combat.
                // The released space is absorbed by the flexible log; setup keeps its original framing.
                pt: `${gameStarted ? Math.max(0, Math.round((sidebarPlainFrameVerticalInsetPx(windowSize.height) - 4) / 2)) : sidebarPlainFrameVerticalInsetPx(windowSize.height)}px`,
                pb: `${sidebarPlainFrameVerticalInsetPx(windowSize.height)}px`,
                // flexShrink: 0,
                display: "flex",
                flexDirection: "column",
                gap: 2,
                // The background image includes the complete frame; keep the root free of a second rail,
                // shadow frame or 9-slice overlay.
                // Keep the Sandbox shell and its footer fixed; FightControlToggler owns the localized scroll
                // fallback when a player deliberately opens more setup tools than the viewport can hold.
                // Combat/ranked screens can still scroll here when their server-provided panels exceed it.
                overflowY: !gameStarted ? "hidden" : "auto",
                overflowX: "hidden", // Prevent horizontal scrolling
                // Reserve the scrollbar lane even while the short/collapsed layout does not need it.
                // Otherwise opening an augment makes the scrollbar appear, steals width, and visibly
                // jerks every 9-slice container frame and its right rail to the left.
                scrollbarGutter: !gameStarted ? "auto" : "stable",
                // Same ground as the left bar.
                // The base remains fully opaque. Only the brown inner sheet and READY plate above it are
                // translucent, so they reveal the mirrored left-deck stone rather than map fog/blackness.
                backgroundColor: SIDEBAR_BG,
                backgroundImage: RIGHT_SIDEBAR_BG_IMAGE,
                backgroundSize: sidebarBackgroundSize(barSize),
                backgroundRepeat: SIDEBAR_BG_REPEAT,
                backgroundPosition: RIGHT_SIDEBAR_BG_POSITION,
            }}
        >
            {/* Back out of the sandbox. Same plate as every other in-game exit, in the same corner —
                the sandbox used to spend its own gothic button on this in the bar's title row. */}
            {onClose && (
                <GameCornerSlot>
                    {onStartOver && <GameCornerStartOverButton onClick={handleStartOver} />}
                    <GameCornerExitButton onClick={onClose} label={t("Back")} />
                </GameCornerSlot>
            )}
            <Box
                sx={{
                    minHeight: 0,
                    flexGrow: 1,
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                <List
                    size="sm"
                    sx={{
                        gap: 1,
                        px: 0,
                        "--ListItem-paddingX": "0px",
                        // Claim the bar's full height so the bottom control strip can sit on the very edge.
                        flexGrow: 1,
                        minHeight: 0,
                        "--List-nestedInsetStart": "30px",
                        "--ListItem-radius": (t) => t.vars.radius.sm,
                    }}
                >
                    {touch && !gameStarted && (!rankedPanel || manager.GetTouchCreatureChoices().length > 0) && (
                        <React.Suspense fallback={null}>
                            <TouchArmyRoster />
                        </React.Suspense>
                    )}
                    {/* The ranked sheet is placement-only; during the fight the same slot ships just the
                        forfeit control, which is parked at the bottom of the bar instead (see below). */}
                    {rankedPanel && !gameStarted && (
                        <Box sx={{ flex: "1 1 0", minHeight: 0, display: "flex", width: "100%" }}>{rankedPanel}</Box>
                    )}
                    {!gameStarted && !rankedPanel && (
                        <FightControlToggler
                            key={sandboxSetupRevision}
                            scrollRailInsetPx={sidebarPlainFrameSideInsetPx(barSize)}
                        />
                    )}
                    {/* Turn actions live here rather than floating over the board — those cells have to stay
                        clickable to move and attack. The buttons keep their own narrow column and the damage
                        table takes the rest of the width beside them. */}
                    {gameStarted && (
                        <Box
                            sx={{
                                display: "flex",
                                // Both children keep their content height: neither the button column nor
                                // the damage table has anything to gain from the bar's spare height, and
                                // claiming it here is what pushed the log down the bar.
                                alignItems: "flex-start",
                                // No bottom margin of its own: the List already puts a gap between every
                                // child, and carrying a second one here opened a band of bare leather
                                // between the button column and the log. The log is measured on the first
                                // layout, so the 8px this gives back goes straight into its height — it
                                // starts higher and its bottom edge does not move.
                                // Fixed, and fixed to the button column rather than to anything's content:
                                // this row is the one place in the bar whose height would otherwise swing
                                // with the turn, and everything under it — the log especially — is pinned
                                // by where it ends.
                                // Five slots when the scene offers no AI toggle, six otherwise.
                                height: `${toolbarColumnHeightPx(toolbarSlots)}px`,
                                flexShrink: 0,
                                gap: "6px",
                            }}
                        >
                            <React.Suspense fallback={null}>{!touch && <DraggableToolbar />}</React.Suspense>
                            {/* Shown from the first turn, not from the first hit: the table keeps its place
                                and simply lists nothing until damage is dealt, instead of appearing out of
                                nowhere mid-fight and pushing everything below it. */}
                            {/* The table is absolutely positioned inside a stretched wrapper so its rows
                                never feed back into the row's height: a long fight lists a dozen creatures,
                                and letting that drive the layout pushed the log off the bottom of the bar.
                                It fills the button column's height and scrolls past it. */}
                            <Box
                                sx={{
                                    flex: "1 1 auto",
                                    minWidth: 0,
                                    alignSelf: "stretch",
                                    ...hocSidebarSectionSx("board"),
                                    display: "flex",
                                    flexDirection: "column",
                                    p: 0,
                                }}
                            >
                                <Box
                                    sx={{
                                        flex: "0 0 48px",
                                        display: "flex",
                                        alignItems: "center",
                                        px: "10px",
                                        gap: "8px",
                                        borderBottom: "1px solid rgba(112,75,42,.48)",
                                    }}
                                >
                                    <Box component="img" src={damageIcon} sx={{ width: 38.7, height: 38.7 }} />
                                    <Typography
                                        sx={{
                                            flex: 1,
                                            alignSelf: "flex-end",
                                            mb: "2px",
                                            textAlign: "center",
                                            fontFamily: hocDisplayFontFamily,
                                            fontSize: "1.139rem",
                                            // The display face has no intermediate 575 file. Ask the browser
                                            // to synthesize the next visible weight and reinforce it with a
                                            // hairline stroke so the requested heavier title survives scaling.
                                            fontWeight: 570,
                                            fontSynthesis: "weight",
                                            WebkitTextStroke: "0.0114em currentColor",
                                            paintOrder: "stroke fill",
                                            letterSpacing: "0.13em",
                                            color: hocColors.gold,
                                        }}
                                    >
                                        {t("DAMAGE")}
                                    </Typography>
                                </Box>
                                <Box ref={damageListSpaceRef} sx={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
                                    <Box
                                        ref={damageListViewportRef}
                                        sx={{
                                            height:
                                                damageListViewportHeight === null
                                                    ? "100%"
                                                    : `${damageListViewportHeight}px`,
                                            maxHeight: "100%",
                                            overflowY: "auto",
                                            overflowX: "hidden",
                                            scrollSnapType: "y mandatory",
                                            scrollPaddingBlock: "10px",
                                            overflowAnchor: "none",
                                            p: "10px",
                                            ...hocBronzeScrollSx,
                                        }}
                                    >
                                        {unitStatsElements}
                                    </Box>
                                </Box>
                            </Box>
                        </Box>
                    )}
                    {/* Measured once, then frozen.
                        The log opens at whatever height the bar has spare and keeps it for the rest of the
                        fight — it never grows again, whatever lands in it or beside it. Elastic, it kept
                        being re-dealt as blocks around it came and went, and every one of those swings moved
                        the controls underneath. A plain fixed number could not do the job either: the spare
                        height depends on the window. So the flex height is taken on the first layout and
                        pinned, and only a resize (or leaving the fight) hands it back to be measured again.
                        Past that height the entries scroll inside the well. */}
                    {gameStarted && (
                        <Box
                            ref={logBoxRef}
                            sx={{
                                display: "flex",
                                flexDirection: "column",
                                minHeight: `${LOG_MIN_HEIGHT_PX}px`,
                                ...hocSidebarSectionSx("team"),
                                // Let the log's scroll rail occupy the empty corridor to the right of the
                                // frame. Vertical overflow remains contained by the dedicated scroll well.
                                overflow: "visible",
                                // Paint one uninterrupted log material underneath the transparent parts of
                                // every 9-slice rail, all the way out to the frame's exterior boundaries.
                                background: FIGHT_LOG_SURFACE_BACKGROUND,
                                // Gradients normally position from the padding box even when they are clipped
                                // to the border box. Anchor them to the exterior box as well, so the stripes
                                // and base fill meet every rail without an unpainted top/side/bottom band.
                                backgroundOrigin: "border-box",
                                backgroundClip: "border-box",
                                // Only the exterior cast shadow stays separate. The vignette is in the
                                // border-box background stack above, while border-image remains foreground.
                                boxShadow: "0 7px 16px rgba(0,0,0,.72)",
                                p: 0,
                                ...(frozenLogHeight === null
                                    ? { flex: "1 1 auto" }
                                    : { flex: "0 0 auto", height: `${frozenLogHeight}px` }),
                            }}
                        >
                            <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
                                <React.Suspense fallback={null}>
                                    <FightLog text={attackText} paintKey={fightLogPaintKey()} />
                                </React.Suspense>
                            </Box>
                        </Box>
                    )}
                    {/* Combat's former divider is now the log's own lower frame: removing the extra item
                        lets the flexible log grow exactly into its old position. Setup keeps its separator. */}
                    {!rankedPanel && !gameStarted && <Divider />}
                    {showAccount && <AccountSignInMethods />}
                </List>
            </Box>
            {touch && <div id="hoc-touch-panel-system-slot" />}
            {/* Reserve space beneath the log for the sidebar's fixed footer row. */}
            {/* INTENDED main parity: keep the full wrapped-footer clearance in setup and combat,
                even while the measured row is temporarily only one line tall. */}
            {showSystemControls && !touch && (
                <Box sx={{ height: Math.max(GAME_SYSTEM_CONTROLS_STACK_HEIGHT_PX, footerHeight), flexShrink: 0 }} />
            )}
            {showSystemControls && (
                <GameSystemControls
                    mobileBattleStarted={gameStarted}
                    leading={footerLeading}
                    onHeightChange={setFooterHeight}
                    sidebarWidth={barSize}
                    rightStack
                    // Main centres every placement plate, including Ready without a leading guide.
                    centerInRow={Boolean(rankedFooter)}
                    centerMinWidth={rankedFooter ? 224 : premiumFightVisible ? 176 : undefined}
                    center={
                        premiumFightVisible ? (
                            <>
                                <PremiumFightControls />
                                {rankedPanel}
                            </>
                        ) : rankedFooter ? (
                            rankedFooter
                        ) : rankedPanel && gameStarted ? (
                            rankedPanel
                        ) : undefined
                    }
                />
            )}
            {showSystemControls && !rankedPanel && gameStarted && (
                // Sandbox exit: an anonymous player has nothing behind /play but the login
                // gate, so leaving the fight just resets the sandbox to a fresh placement
                // (start over). A signed-in player keeps the trip to the play hub. The control
                // itself paints in the shared top-right corner, not in this centre slot.
                <GameCornerSlot>
                    {onStartOver && <GameCornerStartOverButton onClick={handleStartOver} />}
                    <GameCornerExitButton
                        onClick={() => {
                            if (authenticated) {
                                navigate("/play");
                            } else {
                                handleStartOver();
                            }
                        }}
                    />
                </GameCornerSlot>
            )}
        </Sheet>
    );
}
