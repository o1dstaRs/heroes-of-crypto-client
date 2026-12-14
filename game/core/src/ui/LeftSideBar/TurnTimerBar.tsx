import type { TeamType } from "@heroesofcrypto/common";
import Box from "@mui/joy/Box";
import Typography from "@mui/joy/Typography";
import React from "react";

import { hocColors } from "../hocTheme";
import { getTeamFlagBackground, getTeamFlagCloth } from "../TeamAmountFlag";
import { useSidebarMetrics } from "./sidebarMetrics";
import { t, tf } from "../../i18n/i18n";

// The turn timer ticks every 500ms (see Sandbox.updateVisibleTurnTimer), so matching the bar's
// width transition to that cadence makes it drain continuously instead of stepping twice a second.
const TICK_TRANSITION = "width 0.5s linear, box-shadow 0.5s linear";
// Below this many seconds the frame pulses red to signal the turn is almost over.
const CRITICAL_SECONDS = 5;

interface TurnTimerBarProps {
    lapNumber: number;
    secondsRemaining: number;
    secondsMax: number;
    heading?: React.ReactNode;
    teamType?: TeamType;
    footer?: React.ReactNode;
    footerIndicator?: React.ReactNode;
}

export const TurnTimerBar: React.FC<TurnTimerBarProps> = ({
    lapNumber,
    secondsRemaining,
    secondsMax,
    heading,
    teamType,
    footer,
    footerIndicator,
}) => {
    const metrics = useSidebarMetrics();
    const hasTimer = Number.isFinite(secondsMax) && secondsMax > 0 && secondsRemaining >= 0;
    const remainingPct = hasTimer ? Math.max(0, Math.min(100, (secondsRemaining / secondsMax) * 100)) : 0;
    const secondsLeft = Math.max(0, Math.ceil(secondsRemaining));
    const critical = hasTimer && secondsRemaining > 0 && secondsRemaining <= CRITICAL_SECONDS;
    // Medallion, groove and seconds together must fit a 116px-wide bar on 1024x768, so all three come off
    // the same measured width instead of the 40px/18px constants that used to push the timer off-screen.
    const medallion = Math.round(Math.max(26, Math.min(40, metrics.contentWidth * 0.22)));
    const grooveHeight = Math.round(Math.max(12, medallion * 0.45));

    const cloth = getTeamFlagCloth(teamType);
    const fill = cloth ?? "linear-gradient(180deg, #ffe6ab, #e8b558 52%, #a87526)";
    const glow = cloth && teamType !== undefined ? getTeamFlagBackground(teamType) : hocColors.gold;

    const gapPx = Math.round(metrics.gapPx * 0.7);
    const secondsWidth = Math.round(24 * metrics.fontScale);
    // Drawn a touch narrower than the groove on each side rather than flush with it: matching the groove
    // exactly made the two edges fight, the pill's round end against the bar's square one.
    const footerInsetPx = 8;

    return (
        <Box sx={{ width: "100%", my: "2px", position: "relative" }}>
            {heading && (
                <Box
                    sx={{
                        pl: `${medallion + gapPx + footerInsetPx}px`,
                        pr: `${secondsWidth + gapPx + footerInsetPx}px`,
                        // Let the turn label sit lower than the medallion's top and tuck it tightly against
                        // the timer groove without moving the groove itself.
                        mb: "-3px",
                        position: "relative",
                        zIndex: 1,
                        transform: "translateY(2px)",
                        textAlign: "center",
                    }}
                >
                    {heading}
                </Box>
            )}
            <Box sx={{ display: "flex", alignItems: "center", gap: `${gapPx}px`, width: "100%" }}>
                {/* Lap medallion — a gold coin so the lap number reads as part of the timer. */}
                <Box
                    sx={{
                        flexShrink: 0,
                        width: medallion,
                        height: medallion,
                        borderRadius: "50%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        background: "radial-gradient(circle at 50% 32%, rgba(74, 50, 20, 0.96), rgba(18, 11, 4, 0.98))",
                        border: `2px solid ${hocColors.gold}`,
                        boxShadow:
                            "0 0 0 1px rgba(0,0,0,0.55), inset 0 1px 2px rgba(255, 220, 150, 0.3), 0 2px 5px rgba(0,0,0,0.6), 0 0 4px rgba(220, 177, 88, 0.25)",
                    }}
                >
                    <Typography
                        sx={{
                            fontSize: `${medallion * 0.0125}rem`,
                            lineHeight: 1,
                            letterSpacing: "0.1em",
                            fontWeight: "xl",
                            textTransform: "uppercase",
                            color: hocColors.gold,
                        }}
                    >
                        {t("Lap")}
                    </Typography>
                    <Typography
                        sx={{
                            fontSize: `${medallion * 0.0263}rem`,
                            lineHeight: 1.15,
                            fontWeight: "xl",
                            color: hocColors.parchment,
                            fontVariantNumeric: "tabular-nums",
                        }}
                    >
                        {lapNumber || 1}
                    </Typography>
                </Box>

                {/* Gold-framed groove holding the gradient fill. */}
                <Box
                    sx={{
                        position: "relative",
                        flex: 1,
                        minWidth: 0,
                        height: grooveHeight,
                        borderRadius: `${grooveHeight / 2}px`,
                        padding: "2px",
                        boxSizing: "border-box",
                        background: "linear-gradient(180deg, rgba(0,0,0,0.5), rgba(0,0,0,0.32))",
                        border: `1.5px solid ${hocColors.gold}`,
                        boxShadow: "inset 0 2px 4px rgba(0,0,0,0.65), 0 0 0 1px rgba(0,0,0,0.45)",
                        overflow: "hidden",
                        ...(critical
                            ? {
                                  animation: "hocTimerCritical 0.9s ease-in-out infinite",
                                  "@keyframes hocTimerCritical": {
                                      "0%, 100%": {
                                          borderColor: hocColors.gold,
                                          boxShadow: "inset 0 2px 4px rgba(0,0,0,0.65), 0 0 0 1px rgba(0,0,0,0.45)",
                                      },
                                      "50%": {
                                          borderColor: hocColors.danger,
                                          boxShadow: `inset 0 2px 4px rgba(0,0,0,0.65), 0 0 9px 1px ${hocColors.danger}`,
                                      },
                                  },
                                  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                              }
                            : {}),
                    }}
                >
                    <Box
                        // The width changes on every 500 ms tick: an inline style, not a new emotion class per value.
                        style={{ width: `${remainingPct}%` }}
                        sx={{
                            position: "relative",
                            height: "100%",
                            borderRadius: "7px",
                            transition: TICK_TRANSITION,
                            background: fill,
                            boxShadow: `0 0 5px ${glow}55`,
                        }}
                    />
                </Box>

                {/* Seconds remaining. */}
                <Typography
                    sx={{
                        flexShrink: 0,
                        minWidth: `${secondsWidth}px`,
                        textAlign: "right",
                        fontWeight: "xl",
                        fontSize: `${0.85 * metrics.fontScale}rem`,
                        fontVariantNumeric: "tabular-nums",
                        color: critical ? hocColors.danger : hocColors.parchment,
                        textShadow: "0 1px 2px rgba(0,0,0,0.7)",
                    }}
                >
                    {tf("{seconds}s", { seconds: secondsLeft })}
                </Typography>
            </Box>

            {(footer || footerIndicator) && (
                <Box
                    sx={{
                        display: "grid",
                        gridTemplateColumns: `${medallion}px minmax(0, 1fr) ${secondsWidth}px`,
                        alignItems: "center",
                        columnGap: `${gapPx}px`,
                        minHeight: `${Math.round(28 * metrics.fontScale)}px`,
                        mt: `${Math.max(3, Math.round(metrics.gapPx * 0.35))}px`,
                    }}
                >
                    {footer && (
                        <Box
                            sx={{
                                display: "flex",
                                gridColumn: 2,
                                minWidth: 0,
                                alignItems: "center",
                                justifyContent: "center",
                                "& > *": { maxWidth: "100%", whiteSpace: "nowrap" },
                            }}
                        >
                            {footer}
                        </Box>
                    )}
                    {footerIndicator && (
                        <Box
                            sx={{
                                gridColumn: 3,
                                width: `${secondsWidth}px`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: hocColors.gold,
                                filter: `drop-shadow(0 0 3px ${hocColors.gold}66)`,
                                "& svg": {
                                    color: "inherit",
                                    fontSize: `${Math.round(20 * metrics.fontScale)}px`,
                                },
                            }}
                        >
                            {footerIndicator}
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
};
