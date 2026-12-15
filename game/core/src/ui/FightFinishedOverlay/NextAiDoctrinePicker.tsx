import { Doctrine } from "@heroesofcrypto/common";
import { Box, Tooltip, Typography } from "@mui/joy";
import React, { useRef, useState } from "react";

import { t } from "../../i18n/i18n";
import { getPreGameDoctrine, setPreGameDoctrine } from "../../utils/preGameDoctrine";
import { DoctrineIcon } from "../DoctrineIcon";
import { getDoctrineCopy } from "../doctrineCopy";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { HOC_GAME_FONT_FAMILY } from "../../fontFamilies";

const choices = [...Doctrine.DOCTRINE_LIST].sort((a, b) => a.upgradePoints - b.upgradePoints);
const POINTER_HOVER = "(hover: hover) and (pointer: fine)";

/**
 * The next draft reads this same saved choice when its doctrine phase opens. `compact` is the phone's form:
 * smaller icons beside the Play Again button, with the radio group's own name in place of the caption.
 */
export const NextAiDoctrinePicker: React.FC<{ disabled?: boolean; compact?: boolean }> = ({
    disabled = false,
    compact = false,
}) => {
    const [selected, setSelected] = useState(getPreGameDoctrine);
    const canHover = useMediaQuery(POINTER_HOVER);
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);
    const select = (id: Doctrine.Doctrine) => {
        if (disabled) return;
        setSelected(id);
        setPreGameDoctrine(id);
    };
    return (
        <Box sx={{ display: "grid", justifyItems: "center", gap: 0.6, mb: compact ? 0 : 1 }}>
            {!compact && (
                <Typography level="body-xs" sx={{ color: "#d8bd88", fontFamily: HOC_GAME_FONT_FAMILY }}>
                    {t("Doctrine for next game")}
                </Typography>
            )}
            <Box
                role="radiogroup"
                aria-label={t("Doctrine for next AI game")}
                sx={{ display: "flex", gap: compact ? 0.75 : 1.5 }}
            >
                {choices.map((choice, index) => {
                    const letter = String.fromCharCode(65 + index);
                    const copy = getDoctrineCopy(choice.id);
                    const label = `${letter} · ${t(choice.name)}`;
                    return (
                        <Tooltip
                            key={choice.id}
                            placement="top"
                            arrow
                            enterDelay={100}
                            disableTouchListener
                            disableHoverListener={!canHover}
                            disableFocusListener={!canHover}
                            sx={{ maxWidth: 320, bgcolor: "#17130ff5", color: "#f0d7bd" }}
                            title={
                                <Box sx={{ display: "grid", gap: 0.75, p: 0.5 }}>
                                    <Typography level="title-sm" sx={{ color: "#ffdc8f" }}>
                                        {label}
                                    </Typography>
                                    <Typography level="body-xs" sx={{ color: "inherit" }}>
                                        {t(copy?.detail ?? choice.description)}
                                    </Typography>
                                    {copy && (
                                        <Typography level="body-xs" sx={{ color: "#ffdc8f" }}>
                                            {t(copy.budget)}
                                        </Typography>
                                    )}
                                </Box>
                            }
                        >
                            <Box
                                component="button"
                                type="button"
                                role="radio"
                                aria-label={label}
                                aria-checked={selected === choice.id}
                                disabled={disabled}
                                tabIndex={selected === choice.id ? 0 : -1}
                                ref={(element: HTMLButtonElement | null) => {
                                    buttons.current[index] = element;
                                }}
                                onClick={() => select(choice.id)}
                                onKeyDown={(event) => {
                                    const direction = ["ArrowRight", "ArrowDown"].includes(event.key)
                                        ? 1
                                        : ["ArrowLeft", "ArrowUp"].includes(event.key)
                                          ? -1
                                          : 0;
                                    if (!direction && event.key !== "Home" && event.key !== "End") return;
                                    event.preventDefault();
                                    const next =
                                        event.key === "Home"
                                            ? 0
                                            : event.key === "End"
                                              ? choices.length - 1
                                              : (index + direction + choices.length) % choices.length;
                                    select(choices[next].id);
                                    buttons.current[next]?.focus();
                                }}
                                sx={{
                                    display: "grid",
                                    justifyItems: "center",
                                    gap: compact ? 0 : 0.25,
                                    p: compact ? 0.25 : 0.5,
                                    minWidth: compact ? 44 : undefined,
                                    border: "2px solid",
                                    borderColor: selected === choice.id ? "#ffd889" : "#745035",
                                    borderRadius: 6,
                                    bgcolor: selected === choice.id ? "#80562166" : "#17130faa",
                                    color: "#f7d99b",
                                    cursor: disabled ? "default" : "pointer",
                                    opacity: disabled ? 0.55 : 1,
                                    fontFamily: HOC_GAME_FONT_FAMILY,
                                    fontSize: compact ? 9 : 12,
                                    lineHeight: compact ? 1.1 : undefined,
                                    maxWidth: 94,
                                    touchAction: "manipulation",
                                    WebkitTapHighlightColor: "transparent",
                                    "&:active": { borderColor: "#ffd889" },
                                    [`@media ${POINTER_HOVER}`]: { "&:hover": { borderColor: "#ffd889" } },
                                    "&:focus-visible": { outline: "2px solid #ffad45", outlineOffset: 3 },
                                }}
                            >
                                <DoctrineIcon doctrineId={choice.id} size={compact ? 28 : 44} />
                                <span>{canHover ? letter : t(choice.name)}</span>
                            </Box>
                        </Tooltip>
                    );
                })}
            </Box>
        </Box>
    );
};
