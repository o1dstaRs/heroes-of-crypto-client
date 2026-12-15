import { Artifact, Doctrine, TeamVals, TeamType } from "@heroesofcrypto/common";

import Avatar from "@mui/joy/Avatar";
import Box from "@mui/joy/Box";
import Stack from "@mui/joy/Stack";
import Tooltip from "@mui/joy/Tooltip";
import Typography from "@mui/joy/Typography";
import { motion } from "framer-motion";
import React, { useEffect, useRef, useState } from "react";

import { fetchPublicRankedMatch, type PublicRankedMatch } from "../../api/ranked_match_client";
import type { PlayExitResolution } from "../../api/play_protocol";
import { ExitResultBanner } from "../exitRules/ExitResultBanner";
import { fetchPublicPlayerStats, type PublicPlayerStats } from "../../api/social_client";
import { PlayerRankedRecord } from "../PlayerRankedRecord";
import { HOC_GAME_FONT_FAMILY } from "../../fontFamilies";
import { images } from "../../generated/image_imports";
import { usePixiManager } from "../../pixi/PixiGameManager";
import { IFightDeathEntry, IFightResultSetup, IVisibleState } from "../../scenes/VisibleState";
import { FIGHT_RESULTS_TIMING } from "../../settings/fightResultsTiming";
import { CreaturePortraitImage } from "../CreaturePortraitImage";
import { MatchupPlayerTooltip, type MatchupPlayer } from "../MatchupOverlay";
import { matchupTeamTone } from "../matchupOverlayTone";
import { LeagueEmblem } from "../PlayerPortal/LeagueEmblem";
import { UNIT_NAME_TO_ID } from "../unit_ui_constants";
import { GOLD, PARCHMENT, WOOD_DARK, creatureImgSrc, imgSrc, teamColor } from "../FightStats/CasualtyChart";
import { CasualtyChartPanel } from "../FightStats/CasualtyChartPanel";
import { DamageBreakdown } from "../FightStats/DamageBreakdown";
import { ReportPlayerDialog } from "../Reputation/ReportPlayerDialog";
import { intlLocale, t, tf } from "../../i18n/i18n";
import { standingLabel } from "../../i18n/standing";
import { NextAiDoctrinePicker } from "./NextAiDoctrinePicker";
import { useGameLayout } from "../mobile/GameViewport";
import { activeArmySynergies, FightArmySetupIcons, FightArmySynergies } from "./FightSetupSummary";
import { canShowFightResults, nextFinishedResultsView, type FinishedResultsView } from "./resultsVisibility";

const LEFT_TEAM = TeamVals.LEFT as TeamType;
const RIGHT_TEAM = TeamVals.RIGHT as TeamType;

/** "GREEN ARMY" / "RED ARMY": one key per side, so each language words it naturally (Армия зелёных, 绿方军队). */
const teamArmyLabel = (team: TeamType): string => t(team === LEFT_TEAM ? "Green army" : "Red army").toLocaleUpperCase();

const RESULTS_PREVIEW_STATE: IVisibleState = {
    canBeStarted: false,
    hasFinished: true,
    secondsRemaining: 0,
    secondsMax: 60,
    hasAdditionalTime: false,
    lapNumber: 5,
    numberOfLapsTillNarrowing: 0,
    numberOfLapsTillStopNarrowing: 0,
    canRequestAdditionalTime: false,
    upNext: [],
    lapsNarrowed: 0,
    teamWin: RIGHT_TEAM,
    fightStats: {
        winner: RIGHT_TEAM,
        setup: {
            armies: [
                {
                    team: LEFT_TEAM,
                    doctrine: Doctrine.Doctrine.SEE_ALL,
                    artifactTier1: Artifact.Tier1Artifact.WINGED_BOOTS,
                    artifactTier2: Artifact.Tier2Artifact.CROWN_OF_COMMAND,
                    synergies: ["Life:2:1", "Nature:2:3", "Might:2:2"],
                },
                {
                    team: RIGHT_TEAM,
                    doctrine: Doctrine.Doctrine.SEE_NONE,
                    artifactTier1: Artifact.Tier1Artifact.BARREL_BARRICADE,
                    artifactTier2: Artifact.Tier2Artifact.PENDANT_OF_VITALITY,
                    synergies: ["Chaos:1:2", "Might:2:1"],
                },
            ],
            synergyVariants: { Life: 2, Nature: 2, Chaos: 1, Might: 2 },
        },
        series: [
            { lap: 1, leftKilled: 0, rightKilled: 0, leftKilledPct: 0, rightKilledPct: 0 },
            {
                lap: 2,
                leftKilled: 74,
                rightKilled: 80,
                leftKilledPct: 37,
                rightKilledPct: 40,
                eliminations: [
                    {
                        creatureKey: "preview-lower-peasant",
                        name: "Peasant",
                        smallTextureName: "peasant_512",
                        team: LEFT_TEAM,
                    },
                    {
                        creatureKey: "preview-upper-peasant",
                        name: "Peasant",
                        smallTextureName: "peasant_512",
                        team: RIGHT_TEAM,
                    },
                ],
            },
            {
                lap: 3,
                leftKilled: 128,
                rightKilled: 126,
                leftKilledPct: 64,
                rightKilledPct: 63,
                eliminations: [
                    {
                        creatureKey: "preview-lower-squire",
                        name: "Squire",
                        smallTextureName: "squire_512",
                        team: LEFT_TEAM,
                    },
                    {
                        creatureKey: "preview-upper-squire",
                        name: "Squire",
                        smallTextureName: "squire_512",
                        team: RIGHT_TEAM,
                    },
                ],
            },
            {
                lap: 4,
                leftKilled: 160,
                rightKilled: 152,
                leftKilledPct: 80,
                rightKilledPct: 76,
                eliminations: [
                    {
                        creatureKey: "preview-lower-arbalester",
                        name: "Arbalester",
                        smallTextureName: "arbalester_512",
                        team: LEFT_TEAM,
                    },
                    {
                        creatureKey: "preview-upper-arbalester",
                        name: "Arbalester",
                        smallTextureName: "arbalester_512",
                        team: RIGHT_TEAM,
                    },
                ],
            },
            {
                lap: 5,
                leftKilled: 200,
                rightKilled: 171,
                leftKilledPct: 100,
                rightKilledPct: 86,
                eliminations: [
                    {
                        creatureKey: "preview-lower-blacksmith",
                        name: "Blacksmith",
                        smallTextureName: "blacksmith_512",
                        team: LEFT_TEAM,
                    },
                ],
            },
        ],
        leftDeaths: [
            { name: "Peasant", smallTextureName: "peasant_512", died: 50, start: 50, team: LEFT_TEAM },
            { name: "Squire", smallTextureName: "squire_512", died: 50, start: 50, team: LEFT_TEAM },
            { name: "Arbalester", smallTextureName: "arbalester_512", died: 50, start: 50, team: LEFT_TEAM },
            { name: "Blacksmith", smallTextureName: "blacksmith_512", died: 50, start: 50, team: LEFT_TEAM },
        ],
        rightDeaths: [
            { name: "Peasant", smallTextureName: "peasant_512", died: 50, start: 50, team: RIGHT_TEAM },
            { name: "Squire", smallTextureName: "squire_512", died: 50, start: 50, team: RIGHT_TEAM },
            { name: "Arbalester", smallTextureName: "arbalester_512", died: 50, start: 50, team: RIGHT_TEAM },
            { name: "Blacksmith", smallTextureName: "blacksmith_512", died: 21, start: 50, team: RIGHT_TEAM },
        ],
        damageByUnit: [
            { name: "Peasant", smallTextureName: "peasant_512", damage: 1600, team: RIGHT_TEAM },
            { name: "Squire", smallTextureName: "squire_512", damage: 1315, team: RIGHT_TEAM },
            { name: "Arbalester", smallTextureName: "arbalester_512", damage: 1080, team: RIGHT_TEAM },
            { name: "Blacksmith", smallTextureName: "blacksmith_512", damage: 760, team: RIGHT_TEAM },
            { name: "Peasant", smallTextureName: "peasant_512", damage: 1370, team: LEFT_TEAM },
            { name: "Squire", smallTextureName: "squire_512", damage: 1160, team: LEFT_TEAM },
            { name: "Arbalester", smallTextureName: "arbalester_512", damage: 920, team: LEFT_TEAM },
            { name: "Blacksmith", smallTextureName: "blacksmith_512", damage: 610, team: LEFT_TEAM },
        ],
        leftStartTotal: 200,
        rightStartTotal: 200,
        leftKilledTotal: 200,
        rightKilledTotal: 171,
        totalLaps: 5,
    },
};

const RESULTS_PREVIEW_MATCH: PublicRankedMatch = {
    gameId: "fight-results-preview",
    winnerPlayerId: "preview-upper",
    players: [
        {
            playerId: "preview-lower",
            username: "RuneWarden",
            side: "left",
            result: "loss",
            calibration: false,
            mmrBefore: 1838,
            mmrAfter: 1816,
            delta: -22,
            goldEarned: 0,
        },
        {
            playerId: "preview-upper",
            username: "VoidSeraph",
            side: "right",
            result: "win",
            calibration: false,
            mmrBefore: 1818,
            mmrAfter: 1840,
            delta: 22,
            goldEarned: 22,
        },
    ],
};

const RESULTS_PREVIEW_PROFILES: Record<string, PublicPlayerStats> = {
    "preview-lower": {
        playerId: "preview-lower",
        username: "RuneWarden",
        state: "placed",
        mmr: 1816,
        league: 3,
        leagueName: "Marshal",
        wealth: 2,
        wealthName: "Stacked",
        standingTitle: "Stacked Marshal",
        peakMmr: 1904,
        leaderboardRank: 63,
        wins: 86,
        draws: 9,
        losses: 61,
        totalGames: 156,
        winRatePct: 55,
        winStreak: 2,
    },
    "preview-upper": {
        playerId: "preview-upper",
        username: "VoidSeraph",
        state: "placed",
        mmr: 1840,
        league: 4,
        leagueName: "Overlord",
        wealth: 1,
        wealthName: "Ragged",
        standingTitle: "Ragged Overlord",
    },
};

// =============================================================================
// Casualty roster column (per team): unit icons + how many fell
// =============================================================================
const CasualtyColumn: React.FC<{
    team: TeamType;
    deaths: IFightDeathEntry[];
    killedTotal: number;
    startTotal: number;
    fallbackPct: number;
    setup?: IFightResultSetup;
}> = ({ team, deaths, killedTotal, startTotal, fallbackPct, setup }) => {
    const color = teamColor(team);
    const fellPct = Math.round(
        Math.min(100, Math.max(0, startTotal > 0 ? (killedTotal / startTotal) * 100 : fallbackPct)),
    );
    return (
        <Box sx={{ flex: 1, minWidth: { xs: 0, sm: 220 } }}>
            <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: "center", mb: 0.75, minHeight: 22, whiteSpace: "nowrap" }}
            >
                <Box
                    aria-hidden
                    sx={{
                        width: 11,
                        height: 11,
                        flexShrink: 0,
                        borderRadius: "50%",
                        backgroundColor: color,
                        boxShadow: `0 0 7px ${color}`,
                    }}
                />
                <Typography
                    sx={{
                        color: PARCHMENT,
                        fontFamily: HOC_GAME_FONT_FAMILY,
                        fontSize: "0.82rem",
                        fontWeight: 800,
                        letterSpacing: "0.025em",
                        lineHeight: 1,
                    }}
                >
                    {teamArmyLabel(team)}
                </Typography>
                <Typography
                    sx={{
                        color,
                        fontFamily: HOC_GAME_FONT_FAMILY,
                        fontSize: "0.82rem",
                        fontWeight: 800,
                        letterSpacing: "0.025em",
                        lineHeight: 1,
                    }}
                >
                    {tf("{percent}% FELL", { percent: fellPct })}
                </Typography>
            </Stack>
            <Box
                sx={{
                    display: "flex",
                    flexDirection: team === RIGHT_TEAM ? "row-reverse" : "row",
                    alignItems: "center",
                    gap: 0.75,
                }}
            >
                {/* The completed build belongs beside its army, with the opposing rail mirrored outward. */}
                <FightArmySetupIcons team={team} army={setup?.armies.find((army) => army.team === team)} />
                <Box
                    data-result-army-roster={team}
                    sx={{
                        flex: "1 1 auto",
                        minWidth: 0,
                        position: "relative",
                        display: "flex",
                        flexWrap: "nowrap",
                        gap: 1,
                        p: 0.75,
                        borderRadius: "14px",
                        border: "2px solid rgba(55,52,49,.9)",
                        backgroundColor: "transparent",
                        height: 92,
                        minHeight: 92,
                        maxHeight: 92,
                        overflowX: "auto",
                        overflowY: "hidden",
                        overscrollBehaviorX: "contain",
                        scrollbarWidth: "thin",
                        scrollbarColor: "rgba(74,67,60,.58) transparent",
                        boxShadow:
                            "inset 0 0 0 1px rgba(6,6,6,.98), inset 0 0 0 3px rgba(82,72,62,.12), 0 3px 8px rgba(0,0,0,.7)",
                        "&::-webkit-scrollbar": { height: "4px" },
                        "&::-webkit-scrollbar-track": { background: "transparent" },
                        "&::-webkit-scrollbar-thumb": {
                            backgroundColor: "rgba(74,67,60,.58)",
                            borderRadius: "2px",
                        },
                        "&::before": {
                            content: '\"\"',
                            position: "absolute",
                            inset: "4px",
                            zIndex: 0,
                            pointerEvents: "none",
                            background: "linear-gradient(160deg, rgba(30,18,7,.62), rgba(9,6,2,.62))",
                            // Combined with the 62%-alpha warm gradient, this leaves the loss well about 51%
                            // transparent without fading its portraits, counters or forged frame.
                            opacity: 0.79,
                            borderRadius: "10px",
                        },
                        "&::after": {
                            content: '""',
                            position: "absolute",
                            inset: "3px",
                            zIndex: 3,
                            pointerEvents: "none",
                            boxSizing: "border-box",
                            border: "1px solid rgba(40,39,37,.92)",
                            borderRadius: "11px",
                        },
                    }}
                >
                    {deaths.length === 0 && (
                        <Typography
                            sx={{ color: PARCHMENT, opacity: 0.6, fontStyle: "italic", p: 1, whiteSpace: "nowrap" }}
                        >
                            {t("No casualties — flawless.")}
                        </Typography>
                    )}
                    {deaths.map((d) => (
                        <Tooltip
                            key={d.name}
                            title={tf("{name}: {died} of {start} lost", {
                                name: t(d.name),
                                died: d.died,
                                start: d.start,
                            })}
                            placement="top"
                            sx={{
                                backgroundColor: "#2d1606",
                                border: `2px solid ${GOLD}`,
                                color: PARCHMENT,
                                zIndex: 10001,
                            }}
                        >
                            <Box
                                sx={{
                                    position: "relative",
                                    zIndex: 1,
                                    // Reclaim absent build-rail space without stretching the portraits;
                                    // summoned rosters keep readable cards and scroll instead.
                                    flex: deaths.length <= 6 ? "1 1 0" : "0 0 60px",
                                    minWidth: 40,
                                    maxWidth: 60,
                                    aspectRatio: "3 / 4",
                                    alignSelf: "center",
                                }}
                            >
                                {UNIT_NAME_TO_ID[d.name.trim()] !== undefined ? (
                                    <CreaturePortraitImage
                                        creatureId={UNIT_NAME_TO_ID[d.name.trim()]}
                                        alt={t(d.name)}
                                        sx={{
                                            width: "100%",
                                            height: "100%",
                                            borderRadius: "7px",
                                            border: "none",
                                            filter: "grayscale(55%) brightness(0.82)",
                                        }}
                                    />
                                ) : (
                                    <Avatar
                                        src={creatureImgSrc(d.smallTextureName, d.name)}
                                        variant="plain"
                                        sx={{
                                            width: "100%",
                                            height: "100%",
                                            borderRadius: "7px",
                                            border: "none",
                                            filter: "grayscale(55%) brightness(0.82)",
                                        }}
                                    />
                                )}
                                <Box
                                    sx={{
                                        position: "absolute",
                                        bottom: -4,
                                        right: -4,
                                        px: 0.5,
                                        minWidth: 20,
                                        height: 20,
                                        borderRadius: "10px",
                                        backgroundColor: WOOD_DARK,
                                        border: `1.5px solid ${color}`,
                                        color: PARCHMENT,
                                        fontSize: "0.72rem",
                                        fontWeight: 800,
                                        lineHeight: "17px",
                                        textAlign: "center",
                                    }}
                                >
                                    ×{d.died}
                                </Box>
                            </Box>
                        </Tooltip>
                    ))}
                </Box>
            </Box>
        </Box>
    );
};

const ActionButton: React.FC<{
    label: string;
    disabled?: boolean;
    primary?: boolean;
    tone?: "gray" | "brown" | "olive" | "gold" | "brightGold";
    frameTone?: "gray" | "brown" | "olive" | "gold" | "brightGold";
    labelColor?: string;
    leadingIcon?: string;
    backgroundOpacity?: number;
    visualOpacity?: number;
    /** A phone's footer: one line, a smaller label and tighter padding so every action fits one row. */
    compact?: boolean;
    onClick: () => void;
}> = ({
    backgroundOpacity,
    compact = false,
    disabled,
    frameTone,
    label,
    labelColor,
    leadingIcon,
    primary,
    tone,
    visualOpacity = 1,
    onClick,
}) => {
    const resolvedTone = tone ?? (primary ? "gold" : "gray");
    const resolvedFrameTone = frameTone ?? resolvedTone;
    const resolvedBackgroundOpacity = backgroundOpacity ?? visualOpacity;
    const backgroundBrightness = Math.min(1, resolvedBackgroundOpacity + 0.35);
    const hasWarmText = resolvedTone !== "gray";
    const plateImage = imgSrc("ui_start_button_plate_trimmed");
    const backgroundImage =
        resolvedFrameTone === "gray"
            ? `linear-gradient(180deg, rgba(132,138,141,.58), rgba(27,30,32,.74)), url(${plateImage})`
            : resolvedFrameTone === "brown"
              ? `linear-gradient(180deg, rgba(84,53,35,.34), rgba(29,20,15,.52)), url(${plateImage})`
              : resolvedFrameTone === "olive"
                ? `linear-gradient(180deg, rgba(104,94,48,.36), rgba(35,31,18,.5)), url(${plateImage})`
                : resolvedFrameTone === "brightGold"
                  ? `linear-gradient(180deg, rgba(255,229,145,.46), rgba(190,112,15,.3)), url(${plateImage})`
                  : `linear-gradient(180deg, rgba(255,211,111,.28), rgba(153,91,12,.16)), url(${plateImage})`;
    const hoverBackgroundImage =
        resolvedFrameTone === "gray"
            ? `linear-gradient(180deg, rgba(155,161,164,.66), rgba(38,41,43,.78)), url(${plateImage})`
            : resolvedFrameTone === "brown"
              ? `linear-gradient(180deg, rgba(105,67,43,.4), rgba(38,25,18,.56)), url(${plateImage})`
              : resolvedFrameTone === "olive"
                ? `linear-gradient(180deg, rgba(126,113,57,.44), rgba(44,39,21,.54)), url(${plateImage})`
                : resolvedFrameTone === "brightGold"
                  ? `linear-gradient(180deg, rgba(255,239,174,.58), rgba(211,133,25,.36)), url(${plateImage})`
                  : `linear-gradient(180deg, rgba(255,224,142,.38), rgba(172,105,18,.2)), url(${plateImage})`;
    const edgeColor =
        resolvedFrameTone === "gray"
            ? "rgba(61,60,58,.92)"
            : resolvedFrameTone === "brown"
              ? "rgba(60,53,47,.86)"
              : resolvedFrameTone === "olive"
                ? "rgba(65,62,51,.88)"
                : "rgba(78,65,50,.92)";
    const textColor = resolvedTone === "brown" ? "#d8b77f" : resolvedTone === "olive" ? "#dfcf91" : "#f3d08a";
    const restingShadow =
        resolvedTone === "brown"
            ? "inset 0 0 0 1px rgba(190,129,82,.05), 0 3px 8px rgba(0,0,0,.72)"
            : resolvedTone === "olive"
              ? "inset 0 0 0 1px rgba(207,190,113,.06), 0 3px 8px rgba(0,0,0,.68)"
              : hasWarmText
                ? "inset 0 0 0 1px rgba(255,221,139,.06), 0 3px 8px rgba(0,0,0,.72)"
                : "inset 0 0 0 1px rgba(214,158,101,.05), 0 3px 8px rgba(0,0,0,.7)";
    const hoverShadow = `0 0 20px ${GOLD}aa`;

    return (
        <Box
            onClick={disabled ? undefined : onClick}
            sx={{
                px: compact ? 1.5 : primary ? 3.4 : 3,
                py: 0,
                minWidth: compact ? 0 : primary ? 160 : 138,
                whiteSpace: compact ? "nowrap" : undefined,
                height: primary ? "42px" : "40px",
                boxSizing: "border-box",
                position: "relative",
                borderRadius: "10px",
                overflow: "hidden",
                cursor: disabled ? "not-allowed" : "var(--hoc-cursor-interactive), pointer",
                fontWeight: 800,
                letterSpacing: "0.04em",
                // Enlarge only the label/icon content by 20%; the fixed button dimensions stay unchanged.
                fontSize: compact ? "13px" : "16.8px",
                fontFamily: HOC_GAME_FONT_FAMILY,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                userSelect: "none",
                border: `1px solid ${edgeColor}`,
                color: disabled ? `${PARCHMENT}66` : (labelColor ?? (hasWarmText ? textColor : PARCHMENT)),
                backgroundColor: "transparent",
                backgroundClip: "padding-box",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
                backgroundSize: "100% 100%",
                textShadow: hasWarmText ? "0 2px 2px #090501, 0 0 8px rgba(225,170,67,.4)" : "0 2px 2px #090501",
                boxShadow: restingShadow,
                opacity: disabled ? 0.45 : 1,
                transition: "all 0.15s ease",
                // Repaint only the outer ring from the illustrated plate above the colour wash.
                // Its translucent edge preserves each button's tone while keeping the engraved
                // frame crisp instead of burying it under the background gradient.
                "&::after": {
                    content: '""',
                    position: "absolute",
                    inset: 0,
                    zIndex: 2,
                    p: "4px",
                    pointerEvents: "none",
                    backgroundImage: `url(${plateImage})`,
                    backgroundRepeat: "no-repeat",
                    backgroundPosition: "center",
                    backgroundSize: "100% 100%",
                    opacity: 0.32,
                    filter: "brightness(.5) saturate(.45)",
                    WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                    WebkitMaskComposite: "xor",
                    maskComposite: "exclude",
                },
                "&:hover": {
                    transform: disabled ? "none" : "translateY(-1px)",
                    boxShadow: disabled ? (hasWarmText ? `0 0 16px ${GOLD}66` : "none") : hoverShadow,
                    backgroundColor: "transparent",
                    "& .action-button-fill": { backgroundImage: hoverBackgroundImage },
                },
                "&:active": { transform: "translateY(0)" },
            }}
        >
            <Box
                aria-hidden
                className="action-button-fill"
                sx={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 0,
                    pointerEvents: "none",
                    opacity: resolvedBackgroundOpacity,
                    // Keep the translucent field readable against the newly lighter results panel;
                    // the frame and label remain on separate, fully crisp layers.
                    filter: `brightness(${backgroundBrightness})`,
                    backgroundImage,
                    backgroundRepeat: "no-repeat",
                    backgroundPosition: "center",
                    backgroundSize: "100% 100%",
                    transition: "background-image .15s ease, opacity .15s ease, filter .15s ease",
                    // Keep the plate and leather field in one opacity group. Independent translucent
                    // layers compound their alphas and make the requested transparency look denser.
                    "&::before": {
                        content: '""',
                        position: "absolute",
                        inset: "4px",
                        pointerEvents: "none",
                        borderRadius: "5px",
                        opacity: 0.85,
                        background:
                            "linear-gradient(115deg, rgba(43,24,9,.62), rgba(72,44,17,.34), rgba(28,14,6,.68)), repeating-linear-gradient(14deg, rgba(255,255,255,.018) 0 1px, rgba(0,0,0,.04) 1px 3px), #130c07",
                    },
                }}
            />
            <Box
                component="span"
                sx={{
                    position: "relative",
                    zIndex: 3,
                    opacity: visualOpacity,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.42em",
                }}
            >
                {leadingIcon && (
                    <Box
                        component="span"
                        aria-hidden
                        sx={{
                            fontSize: "1.16em",
                            lineHeight: 1,
                            display: "inline-block",
                            flexShrink: 0,
                            // Size the visible crossed swords to the REMATCH capitals rather than to
                            // the taller fallback-font line box.
                            transform: "translateY(-0.06em)",
                        }}
                    >
                        {leadingIcon}
                    </Box>
                )}
                {label}
            </Box>
        </Box>
    );
};

const ResultsSectionPlaque: React.FC<{ label: string }> = ({ label }) => (
    <Stack direction="row" sx={{ alignItems: "center", mb: 1, px: 0.25 }}>
        <Box
            sx={{
                flex: 1,
                height: "1px",
                background: "linear-gradient(90deg, transparent, rgba(66,59,52,.45))",
            }}
        />
        <Box
            sx={{
                position: "relative",
                // Both section plates use the width of the longer DAMAGE DEALT caption instead of
                // spanning a large part of the results card.
                width: "160px",
                // Five percent lower than the previous 34px plate.
                height: "32.3px",
                mx: 1.25,
                clipPath: "polygon(12px 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 12px 100%, 0 50%)",
                background: "linear-gradient(180deg, rgba(138,91,48,.05), rgba(66,36,19,.05))",
                filter: "drop-shadow(0 2px 3px rgba(0,0,0,.58))",
            }}
        >
            <Box
                sx={{
                    position: "absolute",
                    inset: "1px",
                    clipPath: "inherit",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background:
                        "linear-gradient(180deg, rgba(48,42,35,.16), rgba(22,18,15,.16)), radial-gradient(circle at 50% 0%, rgba(190,125,59,.02), transparent 68%)",
                    boxShadow: "inset 0 1px rgba(255,219,157,.12), inset 0 -1px rgba(0,0,0,.72)",
                }}
            >
                <Typography
                    sx={{
                        color: GOLD,
                        fontWeight: 700,
                        fontSize: "15px",
                        letterSpacing: "0.08em",
                        lineHeight: 1,
                        textAlign: "center",
                        textShadow: "0 2px 2px rgba(0,0,0,.9)",
                    }}
                >
                    {label}
                </Typography>
            </Box>
        </Box>
        <Box
            sx={{
                flex: 1,
                height: "1px",
                background: "linear-gradient(90deg, rgba(66,59,52,.45), transparent)",
            }}
        />
    </Stack>
);

type ResultParticipant = Readonly<{
    team: TeamType;
    playerId?: string;
    username: string;
    isAi: boolean;
    calibration: boolean;
    mmrAfter?: number;
    mmrDelta?: number;
    goldEarned?: number;
    showRewards: boolean;
    settled: boolean;
    // "none": an unscored or voided match (exit rules), where neither player won or lost.
    result: "win" | "loss" | "draw" | "none";
    profile?: PublicPlayerStats;
}>;

const signedResult = (value: number): string =>
    `${value > 0 ? "+" : ""}${Math.round(value).toLocaleString(intlLocale())}`;

const participantStanding = (participant: ResultParticipant): string => {
    if (participant.isAi) return t("AI PLAYER");
    if (participant.calibration || participant.profile?.state === "calibration") return t("CALIBRATING");
    const profile = participant.profile;
    // The server sends each half of a standing in English; standingLabel localizes and orders them.
    const standing =
        profile?.leagueName || profile?.wealthName
            ? standingLabel(profile.wealth ?? 0, profile.wealthName ?? "", profile.leagueName ?? "")
            : t(profile?.standingTitle ?? "");
    return standing || t("RANKED PLAYER");
};

export const ResultParticipantCard: React.FC<{
    participant: ResultParticipant;
    reversed?: boolean;
    showRankedDetails?: boolean;
    viewerPlayerId?: string;
}> = ({ participant, reversed = false, showRankedDetails = false, viewerPlayerId }) => {
    const color = teamColor(participant.team);
    const won = participant.result === "win";
    const resultLabel =
        participant.result === "none"
            ? t("NO RESULT")
            : participant.result === "draw"
              ? t("DRAW")
              : won
                ? t("WINNER")
                : t("DEFEATED");
    const visibleMmr = participant.calibration
        ? undefined
        : Number.isFinite(participant.mmrAfter)
          ? participant.mmrAfter
          : participant.profile?.mmr;
    const mmrDelta = Number.isFinite(participant.mmrDelta) ? Number(participant.mmrDelta) : 0;
    const goldEarned = Number.isFinite(participant.goldEarned) ? Math.max(0, Number(participant.goldEarned)) : 0;
    const isViewer = !!viewerPlayerId && participant.playerId === viewerPlayerId;
    const hoverPlayer: MatchupPlayer = {
        playerId: participant.playerId,
        team: participant.team,
        label: participant.username,
        isAi: participant.isAi,
    };
    const hoverTone = matchupTeamTone(participant.team, undefined);
    const avatar = participant.isAi ? (
        <Box
            component="img"
            src={images.combat_toolbar_ember_ai}
            alt={tf("{name} — AI", { name: participant.username })}
            sx={{
                width: 76,
                height: 76,
                objectFit: "contain",
                filter: `drop-shadow(0 3px 5px rgba(0,0,0,.78)) drop-shadow(0 0 7px ${color}38)`,
                userSelect: "none",
            }}
        />
    ) : participant.profile ? (
        <LeagueEmblem
            label={`${participant.username} — ${participantStanding(participant)}`}
            league={participant.profile.league ?? 0}
            wealth={participant.profile.wealth ?? 0}
            size={76}
            showNativeTitle={false}
        />
    ) : (
        <Avatar
            variant="solid"
            sx={{
                width: 68,
                height: 68,
                color: "#fff2cb",
                bgcolor: `${color}38`,
                border: `2px solid ${color}b8`,
                boxShadow: `0 0 16px ${color}35, inset 0 0 13px rgba(0,0,0,.58)`,
                fontFamily: HOC_GAME_FONT_FAMILY,
                fontSize: "1.45rem",
            }}
        >
            {participant.username.trim().slice(0, 1).toUpperCase() || "?"}
        </Avatar>
    );

    return (
        <Box
            data-result-player-card={participant.team}
            sx={{
                position: "relative",
                flex: "1 1 0",
                minWidth: 0,
                minHeight: 118,
                py: 1,
                px: 1.5,
                display: "flex",
                flexDirection: reversed ? "row-reverse" : "row",
                alignItems: "center",
                gap: 1.25,
                overflow: "hidden",
                borderRadius: "10px",
                border: `1px solid ${won ? `${color}bc` : "rgba(61,59,55,.94)"}`,
                background: reversed
                    ? `linear-gradient(270deg, ${color}2c, rgba(12,11,10,.94) 56%)`
                    : `linear-gradient(90deg, ${color}2c, rgba(12,11,10,.94) 56%)`,
                boxShadow: won
                    ? `inset 0 0 0 2px rgba(0,0,0,.72), 0 0 15px ${color}2c, 0 4px 10px rgba(0,0,0,.72)`
                    : "inset 0 0 0 2px rgba(0,0,0,.72), 0 4px 10px rgba(0,0,0,.7)",
                "&::after": {
                    content: '""',
                    position: "absolute",
                    inset: 4,
                    border: "1px solid rgba(255,238,194,.055)",
                    borderRadius: "6px",
                    pointerEvents: "none",
                },
            }}
        >
            <MatchupPlayerTooltip
                player={hoverPlayer}
                profile={participant.profile}
                tone={hoverTone}
                placement={reversed ? "bottom-end" : "bottom-start"}
            >
                <Box
                    tabIndex={0}
                    aria-label={tf("Show {name} details", { name: participant.username })}
                    sx={{
                        flexShrink: 0,
                        filter: won ? "none" : "saturate(.72) brightness(.82)",
                        cursor: "help",
                        outline: "none",
                    }}
                >
                    {avatar}
                </Box>
            </MatchupPlayerTooltip>
            <Box sx={{ minWidth: 0, flex: 1, textAlign: reversed ? "right" : "left", zIndex: 1 }}>
                <Stack
                    direction={reversed ? "row-reverse" : "row"}
                    spacing={0.6}
                    sx={{ alignItems: "center", mb: 0.15, minWidth: 0 }}
                >
                    <Typography
                        sx={{
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            color: PARCHMENT,
                            fontFamily: HOC_GAME_FONT_FAMILY,
                            fontSize: "1rem",
                            fontWeight: 800,
                            letterSpacing: ".035em",
                            lineHeight: 1.1,
                        }}
                    >
                        {participant.username}
                    </Typography>
                    {isViewer && (
                        <Box
                            component="span"
                            sx={{
                                px: 0.55,
                                py: 0.15,
                                borderRadius: "4px",
                                border: `1px solid ${color}82`,
                                color,
                                fontSize: "0.54rem",
                                fontWeight: 900,
                                letterSpacing: ".08em",
                                lineHeight: 1.2,
                            }}
                        >
                            {t("YOU")}
                        </Box>
                    )}
                </Stack>
                {showRankedDetails && (
                    <>
                        <Typography
                            sx={{
                                color,
                                opacity: 0.92,
                                fontFamily: HOC_GAME_FONT_FAMILY,
                                fontSize: "0.64rem",
                                fontWeight: 800,
                                letterSpacing: ".065em",
                                lineHeight: 1.15,
                            }}
                        >
                            {participantStanding(participant)}
                        </Typography>
                        <Typography
                            sx={{
                                mt: 0.45,
                                color: "#e4d4b2",
                                fontFamily: HOC_GAME_FONT_FAMILY,
                                fontSize: "0.88rem",
                                fontWeight: 800,
                                lineHeight: 1,
                            }}
                        >
                            {participant.isAi
                                ? t("RATING —")
                                : participant.calibration
                                  ? t("MMR HIDDEN")
                                  : visibleMmr !== undefined
                                    ? tf("{mmr} MMR", { mmr: Math.round(visibleMmr).toLocaleString(intlLocale()) })
                                    : t("MMR —")}
                        </Typography>
                    </>
                )}
                {!participant.isAi && (
                    <PlayerRankedRecord
                        profile={participant.profile}
                        color={color}
                        reversed={reversed}
                        compact={false}
                    />
                )}
                <Stack
                    direction={reversed ? "row-reverse" : "row"}
                    spacing={0.55}
                    sx={{ mt: 0.65, alignItems: "center", minHeight: 20 }}
                >
                    {!participant.showRewards ? (
                        <Typography sx={{ color: "#9d927e", fontSize: "0.61rem", fontWeight: 800 }}>
                            {teamArmyLabel(participant.team)}
                        </Typography>
                    ) : participant.settled ? (
                        <>
                            {!participant.calibration && !participant.isAi && (
                                <Box
                                    sx={{
                                        px: 0.75,
                                        py: 0.35,
                                        borderRadius: "5px",
                                        bgcolor: mmrDelta >= 0 ? "rgba(92,156,111,.15)" : "rgba(176,72,76,.14)",
                                        border: `1px solid ${mmrDelta >= 0 ? "rgba(116,201,138,.35)" : "rgba(223,100,105,.32)"}`,
                                        color: mmrDelta >= 0 ? "#94d9a5" : "#ee9a90",
                                        fontSize: "0.64rem",
                                        fontWeight: 900,
                                        lineHeight: 1,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    {tf("{mmr} MMR", { mmr: signedResult(mmrDelta) })}
                                </Box>
                            )}
                            {!participant.isAi && (
                                <Box
                                    sx={{
                                        px: 0.75,
                                        py: 0.35,
                                        borderRadius: "5px",
                                        bgcolor: "rgba(197,145,45,.12)",
                                        border: "1px solid rgba(225,178,82,.3)",
                                        color: "#f1cc76",
                                        fontSize: "0.64rem",
                                        fontWeight: 900,
                                        lineHeight: 1,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    +{Math.round(goldEarned).toLocaleString(intlLocale())} {t("GOLD")}
                                </Box>
                            )}
                        </>
                    ) : (
                        <Typography sx={{ color: "#9d927e", fontSize: "0.61rem", fontWeight: 800 }}>
                            {t("FINAL REWARDS PENDING…")}
                        </Typography>
                    )}
                </Stack>
            </Box>
            <Box
                sx={{
                    position: "absolute",
                    top: 7,
                    ...(reversed ? { left: 8 } : { right: 8 }),
                    color: won ? color : "rgba(207,196,174,.55)",
                    fontFamily: HOC_GAME_FONT_FAMILY,
                    fontSize: "0.55rem",
                    fontWeight: 900,
                    letterSpacing: ".1em",
                    lineHeight: 1,
                }}
            >
                {resultLabel}
            </Box>
        </Box>
    );
};

interface FightResultPlayerRef {
    playerId?: string;
    team: TeamType;
    label?: string;
    isAi?: boolean;
}

interface FightFinishedOverlayProps {
    mode?: "sandbox" | "ranked" | "vs-ai";
    canReplay?: boolean;
    /** Ranked game id used to load the authoritative post-match MMR and gold settlement. */
    gameId?: string;
    /** The two seats already known by the ranked board; profiles fill in asynchronously. */
    players?: readonly FightResultPlayerRef[];
    /** Marks the signed-in participant without exposing observer-only assumptions. */
    viewerPlayerId?: string;
    onReplay?: () => void | Promise<void>;
    backLabel?: string;
    // Ranked-only post-match actions. Both are optional so the overlay degrades to the old bare
    // "Close" button for any caller that doesn't wire them (e.g. a future non-vs-AI ranked surface).
    onPlayAgainVsAi?: () => void | Promise<void>;
    onBackToLobby?: () => void;
    /** Friendly games: open a fresh room with the same seats (the co-op sandbox re-invites the friend). */
    onRematch?: () => void | Promise<void>;
    /** How the match ended early, from the live snapshot (exit rules); the settled record's exit wins once loaded. */
    exit?: PlayExitResolution;
}

// =============================================================================
// Overlay
// =============================================================================
export const FightFinishedOverlay: React.FC<FightFinishedOverlayProps> = ({
    canReplay: canReplayOverride,
    gameId,
    mode = "sandbox",
    players = [],
    viewerPlayerId,
    onReplay,
    backLabel = "Back to Lobby",
    onPlayAgainVsAi: playAgainVsAi,
    onBackToLobby: backToLobby,
    onRematch,
    exit,
}) => {
    const manager = usePixiManager();
    const previewParams = new URLSearchParams(window.location.search);
    const previewMode = import.meta.env.DEV && previewParams.get("fight-results-preview") === "1";
    const previewAi = previewMode && previewParams.get("fight-results-ai") === "1";
    // ?fight-results-actions=vs-ai shows the buttons a finished vs-AI game offers.
    const previewVsAi = previewAi && previewParams.get("fight-results-actions") === "vs-ai";
    const onPlayAgainVsAi = previewVsAi ? () => undefined : playAgainVsAi;
    const onBackToLobby = previewVsAi ? () => undefined : backToLobby;
    // A phone shows the result on its landscape game area: a short header, the chart beside a scrolling
    // breakdown and the actions always in view (owner, 2026-12-15: "Final screen is not optimized for mobile").
    const { touch } = useGameLayout();
    const requestedPreviewBackground = previewParams.get("fight-results-bg");
    const previewBackground =
        import.meta.env.DEV && requestedPreviewBackground?.startsWith("/@fs/") ? requestedPreviewBackground : undefined;
    const [visibleState, setVisibleState] = useState<IVisibleState>({} as IVisibleState);
    const [dismissed, setDismissed] = useState(false);
    const [replayResult, setReplayResult] = useState(false);
    const [playAgainBusy, setPlayAgainBusy] = useState(false);
    const [playAgainError, setPlayAgainError] = useState("");
    const [reportOpen, setReportOpen] = useState(false);
    const [rankedMatch, setRankedMatch] = useState<PublicRankedMatch | null>(null);
    const [profiles, setProfiles] = useState<Record<string, PublicPlayerStats>>({});
    const replayInProgress = useRef(false);
    const replayTimers = useRef<number[]>([]);
    // The last results frame whose winner agreed with the finished team. A later sample can disagree for
    // a moment (the tracker rebuilds with no winner while stacks are cleaned up). Dropping the panel for
    // that moment and mounting it again is the up, then down, then up the player sees after the fight.
    const finishedView = useRef<FinishedResultsView | null>(null);

    useEffect(() => {
        setVisibleState(manager.GetCurrentVisibleState());
        const connection = manager.onVisibleStateUpdated.connect((s: IVisibleState) => {
            setVisibleState(s);
            // A new fight has begun — re-arm the overlay for next time.
            if (!s.hasFinished) {
                if (!replayInProgress.current) {
                    setDismissed(false);
                    setReplayResult(false);
                }
                setPlayAgainBusy(false);
                setPlayAgainError("");
            }
        });
        return () => {
            connection.disconnect();
            replayTimers.current.forEach(window.clearTimeout);
            replayTimers.current = [];
        };
    }, [manager]);

    const liveState = previewMode ? RESULTS_PREVIEW_STATE : visibleState;

    useEffect(() => {
        if (previewMode || mode !== "ranked" || !gameId || !liveState.hasFinished) {
            return undefined;
        }
        let cancelled = false;
        let retryTimer: number | undefined;
        const load = async (attempt: number): Promise<void> => {
            try {
                const result = await fetchPublicRankedMatch(gameId);
                if (!cancelled) setRankedMatch(result);
            } catch {
                // Settlement is intentionally written after combat completion. A short retry window keeps
                // the overlay from flashing empty rewards during that normal handoff.
                if (!cancelled && attempt < 7) {
                    retryTimer = window.setTimeout(() => void load(attempt + 1), Math.min(400 * attempt, 1600));
                }
            }
        };
        setRankedMatch(null);
        void load(1);
        return () => {
            cancelled = true;
            if (retryTimer !== undefined) window.clearTimeout(retryTimer);
        };
    }, [gameId, mode, previewMode, liveState.hasFinished]);

    const activeMatch = previewMode ? RESULTS_PREVIEW_MATCH : rankedMatch;
    const profileCandidates = activeMatch
        ? activeMatch.players.map((player) => ({
              playerId: player.playerId,
              isAi: players.some((candidate) => candidate.playerId === player.playerId && candidate.isAi),
          }))
        : players.map((player) => ({ playerId: player.playerId, isAi: player.isAi }));
    const profileKey = profileCandidates
        .map((player) => `${player.playerId ?? ""}:${player.isAi ? "ai" : "human"}`)
        .sort()
        .join("|");

    useEffect(() => {
        if (previewMode) {
            setProfiles(RESULTS_PREVIEW_PROFILES);
            return undefined;
        }
        if (mode === "sandbox") {
            setProfiles({});
            return undefined;
        }
        let cancelled = false;
        const ids = profileCandidates
            .filter((player) => player.playerId && !player.isAi)
            .map((player) => player.playerId as string);
        if (ids.length === 0) return undefined;
        void Promise.all(
            ids.map(async (playerId) => {
                try {
                    return [playerId, await fetchPublicPlayerStats(playerId)] as const;
                } catch {
                    return undefined;
                }
            }),
        ).then((results) => {
            if (cancelled) return;
            const resolved = results.filter((result): result is readonly [string, PublicPlayerStats] => !!result);
            if (resolved.length > 0) setProfiles((current) => ({ ...current, ...Object.fromEntries(resolved) }));
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- profileKey is the stable seat identity; profileCandidates is rebuilt every render.
    }, [mode, previewMode, profileKey, liveState.hasFinished, rankedMatch]);

    // A finished fight shows this overlay — for BOTH players, and when a completed game is (re)loaded.
    // teamWin === TeamVals.NO_TEAM is a genuine DRAW (e.g. armageddon wiping both sides on the same lap),
    // NOT "no winner yet" — that in-progress state is represented by teamWin === undefined instead (see
    // RankedPlayScene.applyRankedFightStats), so NO_TEAM is a valid, overlay-showing value here. We
    // intentionally do NOT gate on the per-team start totals: when a finished game is loaded cold, the
    // losing team's units have been cleaned up server-side, so its start total reconstructs as 0 — gating
    // on that would silently swallow the results overlay. The percentage math (percent() / CasualtyRoster)
    // already guards against a 0 total, so a missing start total just degrades that team's casualty
    // figures rather than hiding the whole overlay.
    finishedView.current = nextFinishedResultsView(liveState, finishedView.current);
    const finished = liveState.hasFinished ? finishedView.current : null;
    if (!finished || !canShowFightResults(liveState, dismissed)) {
        return null;
    }
    const stats = finished.stats;

    const isDraw = stats.winner === TeamVals.NO_TEAM;
    // Exit rules: the settled record's exit is authoritative (the ladder confirms calibration); the snapshot's is instant.
    const matchExit = activeMatch?.exit ?? exit;
    const noResultLabel =
        matchExit?.kind === "void"
            ? t("VOIDED")
            : matchExit && matchExit.enforced && !matchExit.scored
              ? t("UNSCORED")
              : undefined;
    const winnerColor = isDraw ? GOLD : teamColor(stats.winner);
    const canSandboxReplay = manager.CanPlayCurrentSandboxReplay();
    const canReplay = previewMode || (canReplayOverride ?? canSandboxReplay);
    const showSandboxActions = mode === "sandbox" && (previewMode || canSandboxReplay) && !previewVsAi;
    const showRematchAction = showSandboxActions && !replayResult;
    const resultParticipants = ([LEFT_TEAM, RIGHT_TEAM] as TeamType[]).map((team): ResultParticipant => {
        const side = team === LEFT_TEAM ? "left" : "right";
        const settlement = activeMatch?.players.find((player) => player.side === side);
        const seat = players.find(
            (player) => player.team === team || (!!settlement?.playerId && player.playerId === settlement.playerId),
        );
        const playerId = settlement?.playerId ?? seat?.playerId;
        const isAi = previewAi ? team === RIGHT_TEAM : !!seat?.isAi;
        const profile = !isAi && playerId ? profiles[playerId] : undefined;
        const fallbackResult = isDraw ? "draw" : stats.winner === team ? "win" : "loss";
        const fallbackName = seat?.label || t(team === LEFT_TEAM ? "Green Player" : "Red Player");
        return {
            team,
            playerId,
            username:
                previewAi && team === RIGHT_TEAM
                    ? "AI (V0.8)"
                    : settlement?.username || profile?.username || fallbackName,
            isAi,
            calibration: settlement?.calibration ?? profile?.state === "calibration",
            mmrAfter: settlement?.mmrAfter ?? profile?.mmr,
            mmrDelta: settlement?.delta,
            goldEarned: settlement?.goldEarned,
            showRewards: previewMode || mode === "ranked",
            settled: !!settlement,
            result: settlement?.result ?? fallbackResult,
            profile,
        };
    });
    // Reports (integrity phase 4): only a seated player, against their human opponent, after a ranked match.
    const viewerSeated =
        !!viewerPlayerId && resultParticipants.some((participant) => participant.playerId === viewerPlayerId);
    const reportTarget =
        mode === "ranked" && !previewMode && gameId && viewerSeated
            ? resultParticipants.find(
                  (participant) =>
                      !participant.isAi && !!participant.playerId && participant.playerId !== viewerPlayerId,
              )
            : undefined;
    const resultsBackground = previewBackground ?? imgSrc("fight_results_moonlit_castle_background");
    const splitBackgroundImage = previewBackground
        ? `url(${resultsBackground})`
        : `url(${imgSrc("fight_results_moonlit_fire_overlay_v9")}), url(${resultsBackground})`;
    const clearReplayTimers = (): void => {
        replayTimers.current.forEach(window.clearTimeout);
        replayTimers.current = [];
    };
    const replayFight = async (): Promise<void> => {
        if (previewMode) return;
        clearReplayTimers();
        setDismissed(true);
        replayInProgress.current = true;
        try {
            if (onReplay) {
                await onReplay();
                setReplayResult(true);
                return;
            }

            const replay = manager.GetCurrentSandboxReplay();
            if (!replay?.actions.length) {
                return;
            }

            await manager.PlaySandboxReplay(replay);
            setReplayResult(true);
        } finally {
            replayInProgress.current = false;
            setDismissed(false);
        }
    };

    const casualties = (
        <Stack
            direction={touch ? "column" : { xs: "column", sm: "row" }}
            spacing={touch ? 1.5 : 3}
            sx={{ px: 1, pt: 2 }}
        >
            <CasualtyColumn
                team={LEFT_TEAM}
                setup={stats.setup}
                deaths={stats.leftDeaths}
                killedTotal={stats.leftKilledTotal}
                startTotal={stats.leftStartTotal}
                fallbackPct={stats.series.at(-1)?.leftKilledPct ?? 0}
            />
            <CasualtyColumn
                team={RIGHT_TEAM}
                setup={stats.setup}
                deaths={stats.rightDeaths}
                killedTotal={stats.rightKilledTotal}
                startTotal={stats.rightStartTotal}
                fallbackPct={stats.series.at(-1)?.rightKilledPct ?? 0}
            />
        </Stack>
    );

    return (
        <Box
            sx={{
                position: "fixed",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                zIndex: 9998,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#050504",
                overflow: "hidden",
            }}
        >
            {/* Preserve both illustrated edges at tall/full-screen aspect ratios. Each half renders
                the same full canvas but pins its important outer edge; any necessary crop therefore
                disappears from the quiet centre. The animated fire uses the identical split and stays
                registered to the braziers. */}
            <Box
                aria-hidden
                sx={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 0,
                    display: "flex",
                    pointerEvents: "none",
                }}
            >
                {(["left", "right"] as const).map((edge) => (
                    <Box
                        key={edge}
                        sx={{
                            width: "50%",
                            height: "100%",
                            flexShrink: 0,
                            backgroundImage: splitBackgroundImage,
                            backgroundSize: previewBackground ? "cover" : "cover, cover",
                            backgroundPosition: previewBackground ? `${edge} center` : `${edge} center, ${edge} center`,
                            backgroundRepeat: previewBackground ? "no-repeat" : "no-repeat, no-repeat",
                        }}
                    />
                ))}
            </Box>

            <Box
                component={motion.div}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: FIGHT_RESULTS_TIMING.panelFadeSeconds, ease: "easeOut" }}
                sx={{
                    position: "relative",
                    zIndex: 2,
                    width: "94.5%",
                    maxWidth: 960,
                    boxSizing: "border-box",
                    // Grow to fit every damage row when the screen permits it. The old fixed height
                    // clipped even a six-unit army on tall monitors despite spare space outside the card.
                    minHeight: "min(97.5vh, 940px)",
                    maxHeight: "97.5vh",
                    display: "flex",
                    flexDirection: "column",
                    overflow: { xs: "auto", sm: "hidden" },
                    // Actual borders/background stay at the viewport while short/mobile content scrolls.
                    // Absolutely positioned ornamental layers otherwise scroll away halfway through setup.
                    "@media (max-height: 820px)": {
                        overflowY: "auto",
                        backgroundColor: "rgba(17,13,9,.82)",
                        border: "2px solid rgba(48,47,45,.94)",
                    },
                    overscrollBehavior: "contain",
                    isolation: "isolate",
                    textTransform: "uppercase",
                    borderRadius: "11px",
                    border: { xs: "2px solid rgba(48,47,45,.94)", sm: "none" },
                    backgroundColor: { xs: "rgba(17,13,9,.82)", sm: "transparent" },
                    boxShadow: "0 22px 60px rgba(0,0,0,.92), 0 0 24px rgba(0,0,0,.72)",
                    padding: "18px 22px 16px",
                    // vh and the width breakpoints read the phone's own screen; an upright phone shows the game
                    // turned a quarter, so the card takes its size from the game area instead.
                    ...(touch && {
                        width: "calc(var(--hoc-game-width, 100vw) - 12px - var(--hoc-safe-left, 0px) - var(--hoc-safe-right, 0px))",
                        maxWidth: "none",
                        height: "calc(var(--hoc-game-height, 100vh) - 12px - var(--hoc-safe-top, 0px) - var(--hoc-safe-bottom, 0px))",
                        minHeight: 0,
                        maxHeight: "none",
                        padding: "8px 10px",
                        overflow: "hidden",
                        border: "2px solid rgba(48,47,45,.94)",
                        backgroundColor: "rgba(17,13,9,.82)",
                        "@media (max-height: 820px)": {
                            overflowY: "hidden",
                            backgroundColor: "rgba(17,13,9,.82)",
                            border: "2px solid rgba(48,47,45,.94)",
                        },
                    }),
                    "&::before": {
                        content: '""',
                        display: { xs: "none", sm: "block" },
                        "@media (max-height: 820px)": { display: "none" },
                        position: "absolute",
                        inset: 0,
                        zIndex: -1,
                        pointerEvents: "none",
                        borderRadius: "11px",
                        // Keep only a warm tint from the dense raster while the battlefield remains clearly visible.
                        // 30% opaque means 70% transparent.
                        // Foreground UI stays fully opaque.
                        opacity: 0.3,
                        backgroundImage: `url(${imgSrc("fight_results_burnished_bronze_panel_background_v1")})`,
                        backgroundRepeat: "no-repeat",
                        backgroundPosition: "center",
                        backgroundSize: "cover",
                    },
                    "&::after": {
                        content: '""',
                        display: { xs: "none", sm: "block" },
                        "@media (max-height: 820px)": { display: "none" },
                        position: "absolute",
                        inset: 0,
                        zIndex: 5,
                        pointerEvents: "none",
                        boxSizing: "border-box",
                        border: "2px solid rgba(48,47,45,.94)",
                        borderRadius: "11px",
                        boxShadow:
                            "inset 0 0 0 2px rgba(3,3,3,.99), inset 0 0 0 4px rgba(82,72,62,.1), inset 0 0 18px rgba(0,0,0,.86)",
                    },
                }}
            >
                <Box
                    aria-hidden
                    sx={{
                        position: "absolute",
                        inset: 9,
                        display: { xs: "none", sm: "block" },
                        "@media (max-height: 820px)": { display: "none" },
                        zIndex: 4,
                        pointerEvents: "none",
                        border: "1px solid rgba(42,41,39,.66)",
                        borderRadius: "5px",
                    }}
                />
                {/* Close button */}
                <Box
                    component="button"
                    aria-label={t("Close fight results")}
                    onClick={() => setDismissed(true)}
                    sx={{
                        position: "absolute",
                        top: 10,
                        right: 12,
                        width: 27,
                        height: 27,
                        p: 0,
                        border: "1px solid rgba(88,67,47,.72)",
                        borderRadius: "50%",
                        background: "linear-gradient(180deg, rgba(44,32,23,.96), rgba(17,13,10,.98))",
                        color: "#d7b77a",
                        fontFamily: HOC_GAME_FONT_FAMILY,
                        fontSize: "28.8px",
                        fontWeight: 400,
                        lineHeight: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "var(--hoc-cursor-interactive), pointer",
                        zIndex: 6,
                        boxShadow: "inset 0 0 0 1px rgba(226,182,111,.08), 0 2px 4px rgba(0,0,0,.72)",
                        transition:
                            "transform .14s ease, border-color .14s ease, color .14s ease, box-shadow .14s ease",
                        "&:hover": {
                            transform: "scale(1.04)",
                            borderColor: "rgba(209,155,76,.92)",
                            color: "#f0cf91",
                            boxShadow: "inset 0 0 0 1px rgba(226,182,111,.12), 0 0 5px rgba(190,123,48,.3)",
                        },
                    }}
                >
                    ×
                </Box>

                {/* The fight is framed as two players, not two abstract team colours. Rank emblems
                    double as avatars; exact settlement numbers arrive from the public ranked result. */}
                <Stack
                    direction={touch ? "row" : { xs: "column", sm: "row" }}
                    spacing={0.9}
                    data-result-header
                    sx={{
                        flexShrink: 0,
                        mb: touch ? 0.6 : 0.8,
                        px: 0.25,
                        ...(touch && {
                            zoom: 0.6,
                            pr: "60px",
                            // A tablet has room for a larger header; a turned phone never matches (its screen is narrow).
                            "@media (min-width: 700px) and (min-height: 700px)": { zoom: 0.85, pr: "44px" },
                        }),
                    }}
                >
                    <ResultParticipantCard
                        participant={resultParticipants[0]}
                        showRankedDetails={mode === "ranked" || !!previewMode}
                        viewerPlayerId={viewerPlayerId}
                    />
                    <Box
                        sx={{
                            width: touch ? 126 : { xs: "100%", sm: 126 },
                            height: 118,
                            order: touch ? 0 : { xs: -1, sm: 0 },
                            flexShrink: 0,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: "10px",
                            border: "1px solid rgba(65,61,56,.94)",
                            background: "radial-gradient(circle at 50% 34%, rgba(96,69,34,.32), rgba(10,9,8,.96) 68%)",
                            boxShadow: "inset 0 0 0 2px rgba(0,0,0,.76), 0 4px 10px rgba(0,0,0,.72)",
                        }}
                    >
                        <Box
                            sx={{
                                width: 62,
                                height: 62,
                                mb: 0.2,
                                borderRadius: "50%",
                                display: "grid",
                                placeItems: "center",
                                border: `2px solid ${winnerColor}8f`,
                                background: "radial-gradient(circle at 48% 38%, #3a3026, #090909 70%)",
                                boxShadow: `inset 0 0 0 3px rgba(0,0,0,.84), 0 0 13px ${winnerColor}35`,
                            }}
                        >
                            {isDraw ? (
                                <Typography sx={{ color: GOLD, fontSize: "1.7rem", lineHeight: 1 }}>⚖</Typography>
                            ) : (
                                <Box
                                    component="img"
                                    src={imgSrc("fight_results_trophy_v1")}
                                    alt={t("Victory trophy")}
                                    sx={{ width: 45, height: 45, objectFit: "contain" }}
                                />
                            )}
                        </Box>
                        <Typography
                            sx={{
                                color: winnerColor,
                                fontFamily: HOC_GAME_FONT_FAMILY,
                                fontSize: "0.74rem",
                                fontWeight: 900,
                                letterSpacing: ".075em",
                                lineHeight: 1.05,
                                textAlign: "center",
                                textShadow: `0 0 9px ${winnerColor}45, 0 2px 2px #000`,
                            }}
                        >
                            {noResultLabel ?? t(isDraw ? "DRAW" : "VICTORY")}
                        </Typography>
                        <Typography
                            sx={{
                                mt: 0.28,
                                color: "#a99878",
                                fontSize: "0.54rem",
                                fontWeight: 800,
                                letterSpacing: ".055em",
                                lineHeight: 1,
                            }}
                        >
                            {t(mode === "ranked" || previewMode ? "RANKED" : mode === "vs-ai" ? "VS AI" : "BATTLE")} ·{" "}
                            {tf("{count} LAPS", { count: Math.max(0, stats.totalLaps) })}
                        </Typography>
                    </Box>
                    <ResultParticipantCard
                        participant={resultParticipants[1]}
                        reversed
                        showRankedDetails={mode === "ranked" || !!previewMode}
                        viewerPlayerId={viewerPlayerId}
                    />
                </Stack>

                {mode === "ranked" && matchExit && (
                    <Box sx={{ flexShrink: 0, mb: 1, px: 0.25 }}>
                        <ExitResultBanner exit={matchExit} ranked={exit?.ranked} viewerPlayerId={viewerPlayerId} />
                    </Box>
                )}

                {/* Only the damage list shrinks and scrolls when the card reaches the viewport limit.
                    Keep the chart, casualty rosters and action buttons visible. */}
                <Box
                    sx={
                        touch
                            ? {
                                  flex: "1 1 0",
                                  minHeight: 0,
                                  display: "grid",
                                  gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 1fr)",
                                  gridTemplateRows: "minmax(0, 1fr)",
                                  gap: "10px",
                                  overflow: "hidden",
                              }
                            : {
                                  flex: { xs: "0 0 auto", sm: "1 1 auto" },
                                  minHeight: { xs: "auto", sm: 0 },
                                  display: "flex",
                                  flexDirection: "column",
                                  overflow: { xs: "visible", sm: "hidden" },
                                  pb: 1.5,
                                  "@media (max-height: 820px)": {
                                      flex: "0 0 auto",
                                      minHeight: "auto",
                                      overflow: "visible",
                                  },
                              }
                    }
                >
                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "row",
                            alignItems: touch ? "stretch" : "center",
                            gap: 1.5,
                            flexShrink: 0,
                            minHeight: 0,
                        }}
                    >
                        <Box
                            data-result-chart
                            sx={{
                                flex: "1 1 auto",
                                minWidth: 0,
                                // The chart measures its own box, so on a phone it simply fills the column.
                                ...(touch && { "& > div": { height: "100% !important", mb: "0 !important" } }),
                            }}
                        >
                            <CasualtyChartPanel
                                series={stats.series}
                                deaths={[...stats.leftDeaths, ...stats.rightDeaths]}
                                ornateResultsFrame
                            />
                        </Box>
                    </Box>

                    {/* Both armies share one scroll area, used only when the screen is too short. */}
                    <Box
                        sx={{
                            flex: "1 1 auto",
                            minHeight: 0,
                            overflowY: "auto",
                            overflowX: "hidden",
                            overscrollBehavior: "contain",
                            scrollbarWidth: "thin",
                            scrollbarColor: "rgba(74,67,60,.58) transparent",
                            "@media (max-height: 820px)": touch
                                ? { flex: "1 1 auto", overflowY: "auto" }
                                : { flex: "0 0 auto", overflow: "visible" },
                            "&::-webkit-scrollbar": { width: "5px" },
                            "&::-webkit-scrollbar-track": { background: "transparent" },
                            "&::-webkit-scrollbar-thumb": {
                                backgroundColor: "rgba(74,67,60,.58)",
                                borderRadius: "3px",
                            },
                        }}
                    >
                        <ResultsSectionPlaque label={t("DAMAGE DEALT")} />
                        <DamageBreakdown
                            entries={stats.damageByUnit ?? []}
                            armyHeader={(team) => (
                                <FightArmySynergies
                                    team={team}
                                    army={stats.setup?.armies.find((army) => army.team === team)}
                                    alignWithOther={
                                        stats.setup?.armies.some(
                                            (army) => army.team !== team && activeArmySynergies(army).length > 0,
                                        ) ?? false
                                    }
                                />
                            )}
                        />
                        {touch && casualties}
                    </Box>

                    {/* Casualty rosters remain pinned to the bottom (a phone scrolls them with the damage). */}
                    {!touch && <Box sx={{ flexShrink: 0 }}>{casualties}</Box>}
                </Box>

                <Stack
                    direction={touch ? "row" : { xs: "column", sm: "row" }}
                    spacing={touch ? 1.25 : 2}
                    data-result-actions
                    sx={{
                        alignItems: touch ? "center" : { xs: "center", sm: "flex-end" },
                        justifyContent: "center",
                        mt: touch ? 0.8 : 2,
                        pt: touch ? 0 : 1,
                        flexShrink: 0,
                    }}
                >
                    {reportTarget && (
                        <ActionButton
                            compact={touch}
                            label={t("Report player")}
                            labelColor="#dfcf91"
                            tone="gray"
                            frameTone="brown"
                            backgroundOpacity={0.5}
                            visualOpacity={0.9}
                            onClick={() => setReportOpen(true)}
                        />
                    )}
                    {canReplay && (
                        <ActionButton
                            compact={touch}
                            label={t("REPLAY")}
                            labelColor="#dfcf91"
                            tone="gray"
                            frameTone="brown"
                            backgroundOpacity={0.5}
                            visualOpacity={0.9}
                            onClick={replayFight}
                        />
                    )}
                    {showRematchAction && (
                        <ActionButton
                            compact={touch}
                            label={t("REMATCH")}
                            leadingIcon="⚔"
                            labelColor="#dfcf91"
                            primary
                            tone="olive"
                            backgroundOpacity={0.56}
                            visualOpacity={0.8}
                            onClick={() => {
                                if (previewMode) return;
                                console.log("[Rematch] button clicked");
                                clearReplayTimers();
                                setDismissed(true);
                                manager.Rematch();
                            }}
                        />
                    )}
                    {showSandboxActions && (
                        <ActionButton
                            compact={touch}
                            label={t("+ NEW BATTLE")}
                            labelColor="#dfcf91"
                            tone="brown"
                            backgroundOpacity={0.5}
                            visualOpacity={0.7}
                            onClick={() => {
                                if (previewMode) return;
                                clearReplayTimers();
                                setDismissed(true);
                                manager.StartOver();
                            }}
                        />
                    )}
                    {!showSandboxActions && onPlayAgainVsAi && (
                        // A phone keeps the doctrine choice beside its button, so the row stays one button high.
                        <Box sx={touch ? { display: "flex", alignItems: "center", gap: 1.25 } : undefined}>
                            <NextAiDoctrinePicker disabled={playAgainBusy} compact={touch} />
                            <ActionButton
                                compact={touch}
                                label={playAgainBusy ? t("Starting…") : `⚔ ${t("Play Again vs AI")}`}
                                primary
                                disabled={playAgainBusy}
                                onClick={() => {
                                    if (playAgainBusy) return;
                                    setPlayAgainError("");
                                    setPlayAgainBusy(true);
                                    Promise.resolve(onPlayAgainVsAi())
                                        // On success the caller navigates away; only clear the busy flag on
                                        // failure so a rejected click stays clickable instead of stuck.
                                        .catch((err: unknown) => {
                                            setPlayAgainBusy(false);
                                            setPlayAgainError(
                                                err instanceof Error ? err.message : t("Unable to start an AI match"),
                                            );
                                        });
                                }}
                            />
                        </Box>
                    )}
                    {!showSandboxActions && onRematch && (
                        <ActionButton
                            compact={touch}
                            label={playAgainBusy ? t("Opening…") : `⚔ ${t("Rematch")}`}
                            primary
                            disabled={playAgainBusy}
                            onClick={() => {
                                if (playAgainBusy) return;
                                setPlayAgainError("");
                                setPlayAgainBusy(true);
                                Promise.resolve(onRematch()).catch((err: unknown) => {
                                    setPlayAgainBusy(false);
                                    setPlayAgainError(
                                        err instanceof Error ? err.message : t("Unable to open a rematch"),
                                    );
                                });
                            }}
                        />
                    )}
                    {!showSandboxActions && onBackToLobby && (
                        <ActionButton
                            compact={touch}
                            label={t(backLabel)}
                            primary={!onPlayAgainVsAi && !onRematch}
                            onClick={() => {
                                clearReplayTimers();
                                setDismissed(true);
                                onBackToLobby();
                            }}
                        />
                    )}
                    {!showSandboxActions && !onPlayAgainVsAi && !onBackToLobby && (
                        <ActionButton
                            compact={touch}
                            label={t("Close")}
                            primary
                            onClick={() => {
                                clearReplayTimers();
                                setDismissed(true);
                            }}
                        />
                    )}
                </Stack>
                {!showSandboxActions && playAgainError && (
                    <Typography
                        sx={{
                            color: "#ff8a8a",
                            opacity: 0.9,
                            fontSize: "0.78rem",
                            textAlign: "center",
                            mt: 1,
                            flexShrink: 0,
                        }}
                    >
                        {playAgainError}
                    </Typography>
                )}
                {reportTarget && gameId && (
                    <ReportPlayerDialog
                        open={reportOpen}
                        gameId={gameId}
                        opponentName={reportTarget.username}
                        onClose={() => setReportOpen(false)}
                    />
                )}
            </Box>
        </Box>
    );
};
