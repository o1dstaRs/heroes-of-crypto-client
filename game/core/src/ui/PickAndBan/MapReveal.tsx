import { GridVals } from "@heroesofcrypto/common";
import { Box, Button, Modal, ModalDialog, Sheet, Tooltip, Typography } from "@mui/joy";
import React, { useEffect, useState } from "react";

import { images as rawImages } from "../../generated/image_imports";
import { t, tf, useTranslation } from "../../i18n/i18n";
import { useGameLayout } from "../mobile/GameViewport";
import { getMapDisplay, type IMapDisplay } from "./mapDisplay";

const images = rawImages as Record<string, string>;

// How long the reveal modal stays up before auto-dismissing (the player can dismiss instantly via Continue).
const AUTO_DISMISS_MS = 7000;

// The pop-in keyframes are color-independent, so they live in a single injected style block (the per-map
// accent glow is applied inline via sx). Mirrors the AiControlBadge approach.
const REVEAL_KEYFRAMES = `
@keyframes hocMapRevealPop {
    0% { transform: scale(0.6); opacity: 0; }
    60% { transform: scale(1.06); opacity: 1; }
    100% { transform: scale(1); opacity: 1; }
}`;

// The maps ranked rolls. Their pictures load with the draft, so the reveal never opens on an empty frame
// (owner, 2026-12-15: the barrels picture was a black box first, on the phone and on the web).
const RANKED_MAPS = [GridVals.NORMAL, GridVals.LAVA_CENTER, GridVals.BLOCK_CENTER];
// Kept referenced so each decoded picture stays ready for the reveal.
const warmMaps: HTMLImageElement[] = [];

export const preloadMapImages = (): void => {
    if (warmMaps.length || typeof Image === "undefined") return;
    for (const mapType of RANKED_MAPS) {
        const src = images[getMapDisplay(mapType)?.imageKey ?? ""];
        if (!src) continue;
        const image = new Image();
        image.decoding = "async";
        image.src = src;
        warmMaps.push(image);
        image.decode?.().catch(() => undefined);
    }
};

const MapThumb: React.FC<{ display: IMapDisplay; size: number; radius: number }> = ({ display, size, radius }) => {
    const thumb = images[display.imageKey];
    return (
        <Box
            component="img"
            src={thumb}
            alt={tf("{name} map", { name: t(display.name) })}
            sx={{
                width: size,
                height: size,
                borderRadius: `${radius}px`,
                display: "block",
                objectFit: "cover",
            }}
        />
    );
};

// Persistent map indicator between the two armies: the map's thumbnail — the name
// itself only on hover, so the badge stays narrow and the armies sit close to it. Shows "?" until the
// server reveals the map (with Spymaster's bundle choices, otherwise before the L3 picks).
export const MapBadge: React.FC<{ mapType: number }> = ({ mapType }) => {
    useTranslation();
    const display = getMapDisplay(mapType);
    return (
        <Tooltip
            title={display ? `${t(display.name)}. ${t(display.blurb)}` : tf("Map type — {name}", { name: "?" })}
            variant="soft"
        >
            <Sheet
                variant="soft"
                sx={{
                    position: "relative",
                    display: "grid",
                    placeItems: "center",
                    p: "2px",
                    minHeight: 65,
                    width: 65,
                    flex: "0 0 auto",
                    borderRadius: "10px",
                    background:
                        "radial-gradient(circle at 50% 46%, rgba(121,87,43,.14) 0%, rgba(23,26,35,.24) 58%, rgba(8,8,10,.38) 100%)",
                    border: "1px solid rgba(151,103,52,.66)",
                    boxShadow: "inset 0 0 0 1px rgba(10,8,5,.88), 0 1px 3px rgba(0,0,0,.65)",
                    "&::after": {
                        content: '\"\"',
                        position: "absolute",
                        zIndex: 10,
                        pointerEvents: "none",
                        boxSizing: "border-box",
                        inset: "2px",
                        border: "1px solid rgba(52,44,38,.92)",
                        borderRadius: "8px",
                    },
                }}
            >
                {display ? (
                    <MapThumb display={display} size={59} radius={7} />
                ) : (
                    <Box
                        sx={{
                            width: 59,
                            height: 59,
                            borderRadius: "7px",
                            display: "grid",
                            placeItems: "center",
                            fontSize: 26,
                            fontWeight: 700,
                            color: "rgba(255,255,255,0.7)",
                            bgcolor: "rgba(255,255,255,0.02)",
                        }}
                    >
                        ?
                    </Box>
                )}
            </Sheet>
        </Tooltip>
    );
};

export const StartingMapPreview: React.FC<{ mapType: number }> = ({ mapType }) => {
    useTranslation();
    const display = getMapDisplay(mapType);
    if (!display) return null;
    return (
        <Box
            data-testid="starting-map-preview"
            aria-label={`${t("Map type")}: ${t(display.name)}. ${t(display.blurb)}`}
        >
            <MapBadge mapType={mapType} />
        </Box>
    );
};

// Blocking reveal shown ONCE at the usual L3 reveal. Spymaster uses the inline bundle preview instead. Auto-dismisses
// after a few seconds; the acting player can dismiss instantly with Continue and pick straight away.
export const MapRevealModal: React.FC<{ mapType: number }> = ({ mapType }) => {
    useTranslation();
    const { touch } = useGameLayout();
    const [open, setOpen] = useState(false);
    // The map value we've already announced — so the modal fires exactly once per reveal (and not again on
    // every subsequent SSE frame, which keeps re-sending the same map type).
    const [announced, setAnnounced] = useState(0);

    useEffect(preloadMapImages, []);

    useEffect(() => {
        if (!mapType || mapType === announced) {
            return undefined;
        }
        setAnnounced(mapType);
        setOpen(true);
        const timer = setTimeout(() => setOpen(false), AUTO_DISMISS_MS);
        return () => clearTimeout(timer);
    }, [mapType, announced]);

    const display = getMapDisplay(mapType);
    if (!display) {
        return null;
    }

    const label = (
        <Typography level="body-xs" sx={{ textTransform: "uppercase", letterSpacing: 4, opacity: 0.55, mb: 1.5 }}>
            {t("Map type")}
        </Typography>
    );
    const thumb = (
        <Box
            sx={{
                borderRadius: "14px",
                boxShadow: `0 0 30px ${display.accent}66`,
                animation: "hocMapRevealPop 0.55s ease-out",
                lineHeight: 0,
                flex: "0 0 auto",
            }}
        >
            <MapThumb display={display} size={touch ? 148 : 176} radius={12} />
        </Box>
    );
    const details = (
        <>
            <Typography
                sx={{
                    mt: touch ? 0 : 2,
                    fontSize: touch ? "2.1rem" : "2.6rem",
                    fontWeight: 800,
                    lineHeight: 1.05,
                    color: display.accent,
                    textShadow: `0 0 18px ${display.accent}66`,
                    animation: "hocMapRevealPop 0.55s ease-out",
                }}
            >
                {t(display.name)}
            </Typography>
            <Typography level="body-sm" sx={{ mt: 1, opacity: 0.75, maxWidth: 320 }}>
                {t(display.blurb)}
            </Typography>
            <Button
                variant="solid"
                onClick={() => setOpen(false)}
                sx={{
                    mt: touch ? 2 : 2.5,
                    px: 4,
                    minHeight: touch ? 44 : undefined,
                    bgcolor: display.accent,
                    color: "#0b0d16",
                    fontWeight: 700,
                    "&:hover": { bgcolor: display.accent, filter: "brightness(1.1)" },
                }}
            >
                {t("Continue")}
            </Button>
        </>
    );

    return (
        <Modal open={open} onClose={() => setOpen(false)}>
            <ModalDialog
                sx={{
                    bgcolor: "rgba(8,10,18,0.98)",
                    border: `1px solid ${display.accent}66`,
                    color: "#e7e9f0",
                    borderRadius: "16px",
                    maxWidth: 420,
                    width: "92vw",
                    textAlign: "center",
                    alignItems: "center",
                    py: 3,
                    boxShadow: `0 0 46px ${display.accent}33`,
                    // A phone is too short for the stacked card: the map sits beside its name and Continue, and
                    // the card stays clear of the draft's right-hand control column.
                    ...(touch && {
                        flexDirection: "row",
                        gap: 3,
                        width: "auto",
                        maxWidth: "min(560px, calc(var(--hoc-game-width) - 240px)) !important",
                        textAlign: "left",
                        py: 2.5,
                        px: 3,
                    }),
                }}
            >
                <style>{REVEAL_KEYFRAMES}</style>
                {touch ? (
                    <>
                        {thumb}
                        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", minWidth: 0 }}>
                            {label}
                            {details}
                        </Box>
                    </>
                ) : (
                    <>
                        {label}
                        {thumb}
                        {details}
                    </>
                )}
            </ModalDialog>
        </Modal>
    );
};
