import { Box, Button, Input, Modal, ModalDialog, Sheet, Stack, Typography } from "@mui/joy";
import React, { useEffect, useMemo, useState } from "react";

import { getFactionOf, getLevelOf, ToFactionName, type CreatureId } from "@heroesofcrypto/common";

import { fetchRankedBan, setRankedBan } from "../api/social_client";
import { intlLocale, useTranslation } from "../i18n/i18n";
import { CreaturePortraitImage } from "./CreaturePortraitImage";
import { CREATURE_PORTRAIT_ASPECT } from "./creaturePortraitVisual";
import { hocColors, hocInputSx, hocPanelSx, hocPrimaryButtonSx, hocSoftButtonSx } from "./hocTheme";
import { UNIT_ID_TO_NAME } from "./unit_ui_constants";

/**
 * Pre-game ranked ban: the ONE unit this player never wants to see offered in their ranked drafts.
 * Stored server-side (both players' preferences must meet at match creation): same pick by both =
 * banned; only one side set = banned; different picks = a deterministic 50/50 — at most ONE extra
 * banned creature per game on top of the automatic bans.
 */

/**
 * Portrait sizes for the two ban surfaces.
 *
 * Both used to be SQUARES (26x26 and 52x52), and a square is the one shape a creature portrait cannot
 * be: every per-creature crop, scale and offset in the framing editor was reviewed against the approved
 * 190x256 pick-card frame, with scales up to ~3x and downward offsets up to +100%. Forcing that into a
 * square keeps the offsets but changes the visible window, so heads ride up out of the crop — the
 * off-centre portraits on the ban row. Deriving the height from the shared aspect is what UpNext,
 * UpNextOverlay and UnitStatsListItem already do; this was the odd surface out.
 */
const BAN_CHIP_PORTRAIT_WIDTH = 26;
const BAN_GRID_PORTRAIT_WIDTH = 52;
/** A phone keeps all four faction columns side by side (owner, 2026-12-14), so its portraits are a little smaller. */
const BAN_GRID_PHONE_PORTRAIT_WIDTH = 44;
const banPortraitHeight = (width: number): number => Math.round(width / CREATURE_PORTRAIT_ASPECT);

const ALL_CREATURES = Object.entries(UNIT_ID_TO_NAME)
    .map(([id, name]) => ({ id: Number(id), name, faction: ToFactionName[getFactionOf(Number(id) as CreatureId)] }))
    // Draft level >= 1 keeps the list to creatures a draft can actually offer: summon-only units
    // (Arachna Spider sits in the NO_LEVEL bucket) can never appear in a draft, so banning one
    // would silently waste the player's single ban.
    .filter((creature) => creature.id > 0 && creature.name !== "Unknown" && getLevelOf(creature.id as CreatureId) >= 1)
    .sort((a, b) => a.name.localeCompare(b.name));

// One column per faction (owner call). Alphabetical across all the creatures made the list a wall of names
// you had to read; by faction you can go straight to the roster you actually play against. Order matches
// the draft's own.
const FACTION_ORDER = ["Life", "Nature", "Chaos", "Might"] as const;

const FACTION_COLOR: Record<string, string> = {
    Life: "#e0d3b0",
    Nature: "#aebf92",
    Chaos: "#e0a06a",
    Might: "#9fb6d4",
    Death: "#b9a2c8",
};

export const RankedBanPicker: React.FC = () => {
    const { t, language } = useTranslation();
    const [creatureId, setCreatureId] = useState(0);
    const [creatureName, setCreatureName] = useState("");
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void fetchRankedBan()
            .then((ban) => {
                if (!cancelled) {
                    setCreatureId(ban.creatureId);
                    setCreatureName(ban.creatureName || UNIT_ID_TO_NAME[ban.creatureId] || "");
                }
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    const choose = async (id: number): Promise<void> => {
        if (busy) return;
        setBusy(true);
        try {
            const saved = await setRankedBan(id);
            setCreatureId(saved.creatureId);
            setCreatureName(saved.creatureName || UNIT_ID_TO_NAME[saved.creatureId] || "");
            setOpen(false);
        } catch {
            /* keep the previous state; the lobby is not a place for hard errors */
        } finally {
            setBusy(false);
        }
    };

    // Grouped, not flat: search still narrows the list, and a faction whose whole roster is filtered out
    // drops its column rather than leaving a labelled gap.
    const columns = useMemo(() => {
        const needle = query.trim().toLowerCase();
        // Players search in the language they read the names in; the English name still matches too.
        const locale = intlLocale(language);
        const matching = ALL_CREATURES.filter(
            (creature) =>
                creature.name.toLowerCase().includes(needle) ||
                t(creature.name).toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)),
        ).sort((a, b) => t(a.name).localeCompare(t(b.name), locale));
        return FACTION_ORDER.map((faction) => ({
            faction,
            creatures: matching.filter((creature) => creature.faction === faction),
        })).filter((column) => column.creatures.length > 0);
    }, [query, language, t]);

    return (
        <>
            <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                // border-box, stated: /play renders outside any <CssBaseline />, so the document keeps the
                // browser's content-box default. Without this, `width: 100%` measures the panel's full inner
                // width and then ADDS the 24px of px, so the row runs 23px past the panel and the enclosing
                // Sheet's overflow:hidden shears the right edge off the Choose button.
                sx={{
                    boxSizing: "border-box",
                    width: "100%",
                    flexWrap: "wrap",
                    gap: 0.75,
                    px: { xs: 1, sm: 1.5 },
                    py: 0.6,
                }}
            >
                <Typography level="body-sm" sx={{ color: hocColors.muted }}>
                    {t("Draft ban")}
                </Typography>
                <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    justifyContent={{ xs: "space-between", sm: "flex-end" }}
                    sx={{ minWidth: 0 }}
                >
                    {creatureId > 0 ? (
                        <Sheet
                            variant="outlined"
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.75,
                                minWidth: 0,
                                px: 1,
                                py: 0.4,
                                borderRadius: "md",
                                borderColor: "rgba(255,90,63,0.55)",
                                bgcolor: "rgba(255,90,63,0.12)",
                            }}
                        >
                            <CreaturePortraitImage
                                creatureId={creatureId}
                                alt=""
                                sx={{
                                    width: BAN_CHIP_PORTRAIT_WIDTH,
                                    height: banPortraitHeight(BAN_CHIP_PORTRAIT_WIDTH),
                                    borderRadius: 4,
                                    // The chip is a flex row; without this the name beside it can squeeze the
                                    // portrait narrower than its box and skew the crop again.
                                    flexShrink: 0,
                                }}
                            />
                            <Typography
                                level="body-sm"
                                sx={{ overflow: "hidden", color: hocColors.parchment, textOverflow: "ellipsis" }}
                            >
                                {t(creatureName)}
                            </Typography>
                        </Sheet>
                    ) : (
                        <Typography level="body-sm" sx={{ color: hocColors.parchment, opacity: 0.7 }}>
                            {t("None")}
                        </Typography>
                    )}
                    <Button
                        size="sm"
                        variant="outlined"
                        sx={{ ...hocSoftButtonSx, minHeight: 44 }}
                        onClick={() => setOpen(true)}
                    >
                        {creatureId > 0 ? t("Change") : t("Choose")}
                    </Button>
                    {creatureId > 0 ? (
                        <Button
                            size="sm"
                            variant="plain"
                            sx={{ color: hocColors.muted, minHeight: 44 }}
                            disabled={busy}
                            onClick={() => void choose(0)}
                        >
                            {t("Clear")}
                        </Button>
                    ) : null}
                </Stack>
            </Stack>

            {/* Above the social dock (1400), which otherwise sits on the dialog's Close row on a phone. */}
            <Modal open={open} onClose={() => setOpen(false)} sx={{ zIndex: 1410 }}>
                <ModalDialog
                    variant="outlined"
                    aria-labelledby="ranked-ban-title"
                    sx={{
                        ...hocPanelSx,
                        width: "min(880px, calc(100% - 24px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)))",
                        maxHeight:
                            "calc(100dvh - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))",
                        boxSizing: "border-box",
                        p: { xs: 1.5, sm: 2 },
                        overflow: "hidden",
                    }}
                >
                    <Typography id="ranked-ban-title" level="title-lg" sx={{ color: hocColors.gold }}>
                        {t("Ban one unit")}
                    </Typography>
                    <Typography level="body-xs" sx={{ color: hocColors.muted }}>
                        {t(
                            "It will never be offered in your ranked drafts. If your opponent bans a different unit, one of the two is chosen 50/50 — only one extra ban applies per game.",
                        )}
                    </Typography>
                    <Input
                        size="sm"
                        placeholder={t("Search units…")}
                        slotProps={{ input: { "aria-label": t("Search units…") } }}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        sx={{ ...hocInputSx, mt: 0.5, minHeight: 44, fontSize: "1rem", flexShrink: 0 }}
                    />
                    <Box
                        sx={{
                            display: "grid",
                            // One column per faction at every width: on a phone, finding a creature by its faction
                            // beats bigger portraits in two columns that hide half the roster below the fold.
                            gridTemplateColumns: `repeat(${Math.max(1, columns.length)}, minmax(0, 1fr))`,
                            alignItems: "start",
                            gap: { xs: 0.5, sm: 1 },
                            minHeight: 0,
                            maxHeight: "52dvh",
                            overflowY: "auto",
                            overscrollBehavior: "contain",
                            mt: 0.5,
                            pr: 0.5,
                        }}
                    >
                        {columns.map(({ faction, creatures }) => (
                            <Box key={faction} sx={{ display: "grid", gap: 0.75, minWidth: 0 }}>
                                <Typography
                                    level="body-xs"
                                    sx={{
                                        color: FACTION_COLOR[faction],
                                        textTransform: "uppercase",
                                        letterSpacing: "0.08em",
                                        textAlign: "center",
                                        borderBottom: `1px solid ${FACTION_COLOR[faction]}55`,
                                        pb: 0.25,
                                        position: "sticky",
                                        top: 0,
                                        // The list scrolls, so the captions ride along at the top of their
                                        // column — otherwise you lose track of which roster you are in.
                                        bgcolor: "rgba(12,10,9,0.92)",
                                        zIndex: 1,
                                    }}
                                >
                                    {t(faction)}
                                </Typography>
                                {creatures.map((creature) => (
                                    <Sheet
                                        key={creature.id}
                                        component="button"
                                        type="button"
                                        disabled={busy}
                                        aria-pressed={creature.id === creatureId}
                                        variant="outlined"
                                        onClick={() => void choose(creature.id)}
                                        sx={{
                                            cursor: "pointer",
                                            p: { xs: 0.5, sm: 0.75 },
                                            borderRadius: "md",
                                            display: "flex",
                                            flexDirection: "column",
                                            alignItems: "center",
                                            gap: 0.5,
                                            minHeight: 44,
                                            touchAction: "manipulation",
                                            borderColor:
                                                creature.id === creatureId ? hocColors.danger : "rgba(255,143,0,0.25)",
                                            bgcolor:
                                                creature.id === creatureId ? "rgba(255,90,63,0.15)" : "rgba(0,0,0,0.3)",
                                            "@media (hover: hover) and (pointer: fine)": {
                                                "&:hover": {
                                                    borderColor: hocColors.danger,
                                                    bgcolor: "rgba(255,90,63,0.12)",
                                                },
                                            },
                                            "&:focus-visible": {
                                                outline: `2px solid ${hocColors.gold}`,
                                                outlineOffset: -2,
                                            },
                                        }}
                                    >
                                        <CreaturePortraitImage
                                            creatureId={creature.id}
                                            alt=""
                                            sx={{
                                                width: {
                                                    xs: BAN_GRID_PHONE_PORTRAIT_WIDTH,
                                                    sm: BAN_GRID_PORTRAIT_WIDTH,
                                                },
                                                height: {
                                                    xs: banPortraitHeight(BAN_GRID_PHONE_PORTRAIT_WIDTH),
                                                    sm: banPortraitHeight(BAN_GRID_PORTRAIT_WIDTH),
                                                },
                                                borderRadius: 6,
                                            }}
                                        />
                                        <Typography
                                            level="body-xs"
                                            sx={{
                                                color: hocColors.parchment,
                                                textAlign: "center",
                                                maxWidth: "100%",
                                                overflowWrap: "anywhere",
                                                // Below Joy's sm breakpoint. Two lines for every name, so the rows
                                                // line up across the four narrow faction columns.
                                                "@media (max-width: 599.95px)": {
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    minHeight: "2.4em",
                                                    fontSize: "0.68rem",
                                                    lineHeight: 1.2,
                                                },
                                            }}
                                        >
                                            {t(creature.name)}
                                        </Typography>
                                    </Sheet>
                                ))}
                            </Box>
                        ))}
                    </Box>
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                        <Button
                            variant="outlined"
                            sx={{ ...hocSoftButtonSx, minHeight: 44 }}
                            onClick={() => setOpen(false)}
                        >
                            {t("Close")}
                        </Button>
                        {creatureId > 0 ? (
                            <Button
                                variant="solid"
                                sx={{ ...hocPrimaryButtonSx, minHeight: 44 }}
                                disabled={busy}
                                onClick={() => void choose(0)}
                            >
                                {t("Remove my ban")}
                            </Button>
                        ) : null}
                    </Stack>
                </ModalDialog>
            </Modal>
        </>
    );
};
