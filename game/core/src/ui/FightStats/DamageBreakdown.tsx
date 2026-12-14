import { TeamVals } from "@heroesofcrypto/common";

import Avatar from "@mui/joy/Avatar";
import Box from "@mui/joy/Box";
import Stack from "@mui/joy/Stack";
import Tooltip from "@mui/joy/Tooltip";
import Typography from "@mui/joy/Typography";
import { motion } from "framer-motion";
import React from "react";

import { IFightDamageEntry } from "../../scenes/VisibleState";
import { CreaturePortraitImage } from "../CreaturePortraitImage";
import { UNIT_NAME_TO_ID } from "../unit_ui_constants";
import { GOLD, PARCHMENT, WOOD_DARK, creatureImgSrc, teamColor, teamName } from "./CasualtyChart";
import { intlLocale, t, tf } from "../../i18n/i18n";

const fmt = (n: number): string => Math.round(n).toLocaleString(intlLocale());

/** One creature: icon, name, share-of-the-best bar, damage number. */
const DamageRow: React.FC<{ entry: IFightDamageEntry; max: number; index: number }> = ({ entry, max, index }) => {
    const color = teamColor(entry.team);
    // Bars are relative to the single best performer of the fight, so the two armies stay
    // directly comparable on one scale (a per-team scale would make a losing army look equal).
    const share = max > 0 ? Math.max(0, entry.damage / max) : 0;
    const src = creatureImgSrc(entry.smallTextureName, entry.name);
    const creatureId = UNIT_NAME_TO_ID[entry.name.trim()];

    return (
        <Tooltip
            title={tf("{name} ({team}): {amount} damage dealt", {
                name: t(entry.name),
                team: teamName(entry.team),
                amount: fmt(entry.damage),
            })}
            placement="top"
            sx={{
                backgroundColor: "#2d1606",
                border: `2px solid ${GOLD}`,
                color: PARCHMENT,
                zIndex: 10001,
            }}
        >
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 0.4 }}>
                {creatureId !== undefined ? (
                    <CreaturePortraitImage
                        creatureId={creatureId}
                        alt={t(entry.name)}
                        sx={{
                            width: 34,
                            height: 46,
                            flexShrink: 0,
                            borderRadius: "7px",
                            border: "none",
                            boxShadow: "none",
                        }}
                    />
                ) : src ? (
                    <Avatar
                        src={src}
                        variant="plain"
                        sx={{
                            width: 34,
                            height: 46,
                            flexShrink: 0,
                            borderRadius: "7px",
                            border: "none",
                            boxShadow: "none",
                        }}
                    />
                ) : (
                    <Box
                        sx={{
                            width: 34,
                            height: 46,
                            flexShrink: 0,
                            borderRadius: "7px",
                            border: "none",
                            boxShadow: "none",
                            backgroundColor: WOOD_DARK,
                            color,
                            fontWeight: 800,
                            fontSize: "0.9rem",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        {t(entry.name).charAt(0).toLocaleUpperCase()}
                    </Box>
                )}

                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" sx={{ alignItems: "baseline", gap: 1 }}>
                        <Typography
                            sx={{
                                color: GOLD,
                                fontWeight: 700,
                                fontSize: "0.82rem",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                            }}
                        >
                            {t(entry.name)}
                        </Typography>
                        <Typography
                            sx={{
                                color,
                                fontWeight: 800,
                                fontSize: "0.82rem",
                                ml: "auto",
                                flexShrink: 0,
                                opacity: entry.damage > 0 ? 1 : 0.45,
                            }}
                        >
                            {fmt(entry.damage)}
                        </Typography>
                    </Stack>
                    <Box
                        sx={{
                            mt: 0.4,
                            height: 8,
                            position: "relative",
                            mx: 1.25,
                            border: "2px solid #443225",
                            backgroundColor: "rgba(4,3,2,.72)",
                            boxShadow: "inset 0 0 0 1px rgba(205,128,35,.18), 0 1px 2px rgba(0,0,0,.65)",
                            "&::before": {
                                content: '\"\"',
                                position: "absolute",
                                left: -7,
                                top: "50%",
                                width: 9,
                                height: 9,
                                transform: "translateY(-50%) rotate(45deg)",
                                backgroundColor: "#17100a",
                                border: "2px solid #443225",
                                boxSizing: "border-box",
                                zIndex: 2,
                            },
                            "&::after": {
                                content: '\"\"',
                                position: "absolute",
                                right: -7,
                                top: "50%",
                                width: 9,
                                height: 9,
                                transform: "translateY(-50%) rotate(45deg)",
                                backgroundColor: "#17100a",
                                border: "2px solid #443225",
                                boxSizing: "border-box",
                                zIndex: 2,
                            },
                        }}
                    >
                        <Box
                            component={motion.div}
                            initial={{ width: 0 }}
                            animate={{ width: `${share * 100}%` }}
                            transition={{ duration: 0.7, delay: 0.1 + Math.min(index, 12) * 0.04, ease: "easeOut" }}
                            sx={{
                                height: "100%",
                                position: "relative",
                                zIndex: 1,
                                backgroundColor: color,
                                boxShadow: `inset 0 1px rgba(255,255,255,.35), 0 0 5px ${color}88`,
                            }}
                        />
                    </Box>
                </Box>
            </Stack>
        </Tooltip>
    );
};

/**
 * Per-creature damage breakdown for the end-of-fight overlay: every creature that was
 * fielded, both armies on one scale, ordered by damage dealt.
 */
export const DamageBreakdown: React.FC<{
    entries: IFightDamageEntry[];
    /** Rendered at the top of each army column, directly under the section heading. */
    armyHeader?: (team: IFightDamageEntry["team"]) => React.ReactNode;
}> = ({ entries, armyHeader }) => {
    const noDamage = !entries.length ? (
        <Typography sx={{ color: PARCHMENT, opacity: 0.6, fontStyle: "italic", fontSize: "0.82rem" }}>
            {t("No damage was dealt.")}
        </Typography>
    ) : null;
    if (noDamage && !armyHeader) return noDamage;

    const max = entries.reduce((acc, e) => Math.max(acc, e.damage), 0);
    // Keep one army per column, matching the green-left / red-right comparison used throughout
    // the results plaque. Each army remains ordered by damage dealt.
    const columns = [TeamVals.LEFT, TeamVals.RIGHT]
        .map((team) => ({
            team,
            entries: entries.filter((entry) => entry.team === team).sort((a, b) => b.damage - a.damage),
        }))
        // A recorded build still belongs to its own side when that army dealt no damage.
        .filter((column) => column.entries.length > 0 || armyHeader);

    return (
        <>
            {noDamage}
            <Stack
                direction="row"
                spacing={3}
                sx={{
                    position: "relative",
                    alignItems: "flex-start",
                    ...(columns.length > 1
                        ? {
                              "&::before": {
                                  content: '\"\"',
                                  position: "absolute",
                                  top: 3,
                                  bottom: 3,
                                  left: "50%",
                                  width: "1px",
                                  transform: "translateX(-50%)",
                                  background:
                                      "linear-gradient(180deg, transparent, rgba(70,62,54,.5) 26%, rgba(70,62,54,.5) 74%, transparent)",
                                  boxShadow: "0 0 4px rgba(0,0,0,.34)",
                                  pointerEvents: "none",
                              },
                          }
                        : {}),
                }}
            >
                {columns.map((column, ci) => (
                    <Box
                        key={column.team}
                        data-result-damage-army={column.team}
                        sx={{
                            flex: 1,
                            minWidth: 0,
                            width: "100%",
                        }}
                    >
                        {armyHeader?.(column.team)}
                        {column.entries.map((entry, i) => (
                            <DamageRow
                                key={`${entry.team}_${entry.name}`}
                                entry={entry}
                                max={max}
                                index={ci * columns[0].entries.length + i}
                            />
                        ))}
                    </Box>
                ))}
            </Stack>
        </>
    );
};
