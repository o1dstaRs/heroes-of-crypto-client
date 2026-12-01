import type { TeamType } from "@heroesofcrypto/common";
import { battlefieldStackFlag } from "../scenes/battlefieldStackFlag";
import { teamFlagClothStops } from "../scenes/personalArmyTint";
import Box from "@mui/joy/Box";
import React from "react";

type TeamAmountFlagProps = {
    amount: number | string;
    teamType: TeamType;
    top?: string;
    right?: string;
    scale?: number;
};

const hex = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

/** Compact pips use the edge shade of the flag cloth. */
export const getTeamFlagBackground = (teamType: TeamType): string => hex(teamFlagClothStops(teamType)?.[0] ?? 0x8b94a6);

export const getTeamFlagCloth = (teamType: TeamType | undefined): string | undefined => {
    const stops = teamFlagClothStops(teamType);
    return stops && `linear-gradient(90deg, ${stops.map(hex).join(", ")})`;
};

const CLOTH_HEIGHT = 20;
export const TEAM_AMOUNT_FLAG_HEIGHT = CLOTH_HEIGHT + 3;
export const teamAmountFlagWidth = (amount: number | string): number => Math.max(26, String(amount).length * 8 + 16);

export const TeamAmountFlag = ({ amount, teamType, top = "0px", right = "-5px", scale = 1 }: TeamAmountFlagProps) => {
    const label = String(amount);
    const width = teamAmountFlagWidth(label);
    const cloth = battlefieldStackFlag.cloth;

    return (
        <Box
            sx={{
                position: "absolute",
                top,
                right,
                width: `${width}px`,
                height: `${TEAM_AMOUNT_FLAG_HEIGHT}px`,
                transform: `scale(${scale})`,
                transformOrigin: "top right",
                pointerEvents: "none",
                zIndex: 12,
            }}
        >
            <Box
                sx={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    width: "2px",
                    height: `${TEAM_AMOUNT_FLAG_HEIGHT}px`,
                    borderRadius: "2px",
                    backgroundColor: "#1b140f",
                    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.6)",
                }}
            />
            <Box
                sx={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    width: `${width}px`,
                    height: `${CLOTH_HEIGHT}px`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    pl: "5px",
                    pr: "7px",
                    boxSizing: "border-box",
                    clipPath: "polygon(0 0, 100% 0, calc(100% - 4px) 50%, 100% 100%, 0 100%)",
                    background: getTeamFlagCloth(teamType) ?? getTeamFlagBackground(teamType),
                    color: "#ffffff",
                    fontSize: "0.9rem",
                    lineHeight: 1,
                    fontWeight: 900,
                    WebkitTextStroke: "0.2px currentColor",
                    textShadow:
                        "0 1px 1px rgba(0, 0, 0, 0.95), 1px 0 1px rgba(0, 0, 0, 0.95), -1px 0 1px rgba(0, 0, 0, 0.95), 0 -1px 1px rgba(0, 0, 0, 0.95)",
                    filter: "drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6))",
                    "&::before": {
                        content: '""',
                        position: "absolute",
                        inset: `${cloth.panelY}px ${4 + cloth.panelRight}px ${cloth.panelY}px ${cloth.panelLeft}px`,
                        borderRadius: `${cloth.panelRadius}px`,
                        backgroundColor: `rgba(0, 0, 0, ${cloth.panelAlpha})`,
                    },
                    "&::after": {
                        content: '""',
                        position: "absolute",
                        top: "2px",
                        left: "3px",
                        right: "5px",
                        height: "1px",
                        backgroundColor: `rgba(255, 255, 255, ${cloth.hemAlpha})`,
                    },
                }}
            >
                <Box component="span" sx={{ position: "relative", zIndex: 1 }}>
                    {label}
                </Box>
            </Box>
        </Box>
    );
};
