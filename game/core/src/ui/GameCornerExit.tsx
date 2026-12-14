import Box from "@mui/joy/Box";
import IconButton from "@mui/joy/IconButton";
import { Tooltip } from "./primitives/Tooltip";
import React from "react";
import { createPortal } from "react-dom";

import { pickExitCloseButtonSx } from "./exitFightButtonSx";
import { gameCornerStartOverArt } from "./gameCornerStartOverArt";
import { SvgIcon } from "./icons";
import { t } from "../i18n/i18n";

export const GAME_CORNER_SLOT_INSET = "1rem";
export const GAME_CORNER_SLOT_TOP = "calc(max(0px, calc(1rem - 2vh)) + 1vh)";
/** Above the sidebars and the system-control row, below Joy's modal layer (1300+ is the confirm dialog). */
export const GAME_CORNER_SLOT_Z_INDEX = 1450;

/**
 * The top-right corner every game screen reserves for leaving: draft, sandbox and ranked combat all park
 * the same control here instead of spending the bottom-centre slot on it.
 *
 * Portalled to the body so a sidebar's own overflow clipping — and its transform-created stacking context —
 * cannot swallow a control that is anchored to the VIEWPORT, not to the bar it is declared in.
 */
export const GameCornerSlot: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const slot = (
        <Box
            data-game-corner-slot
            sx={{
                position: "fixed",
                top: GAME_CORNER_SLOT_TOP,
                right: GAME_CORNER_SLOT_INSET,
                zIndex: GAME_CORNER_SLOT_Z_INDEX,
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 1,
            }}
        >
            {children}
        </Box>
    );

    return typeof document === "undefined" ? slot : createPortal(slot, document.body);
};

/** Image-only close button. Callers own the confirmation step. */
export const GameCornerExitButton: React.FC<{
    onClick: () => void;
    disabled?: boolean;
    label?: string;
}> = ({ onClick, disabled = false, label = "Exit fight" }) => (
    <Tooltip title={t(label)} variant="soft" size="sm" placement="left">
        <IconButton aria-label={t(label)} disabled={disabled} onClick={onClick} sx={pickExitCloseButtonSx} />
    </Tooltip>
);

/**
 * A glyph plate beside the close button: the close artwork's outer 32px at its native 256px proportions
 * framing a dark fill, so every corner control has the same visible frame as well as the same hit area.
 */
const cornerGlyphPlateSx = {
    ...pickExitCloseButtonSx,
    border: `${gameCornerStartOverArt.border}px solid transparent`,
    borderImageSource: pickExitCloseButtonSx.backgroundImage,
    borderImageSlice: gameCornerStartOverArt.slice,
    backgroundImage: `linear-gradient(135deg, ${gameCornerStartOverArt.gradient.join(", ")})`,
    color: gameCornerStartOverArt.glyphColor,
};

const CornerGlyph: React.FC<{ path: string; size?: number }> = ({ path, size = gameCornerStartOverArt.glyphSize }) => (
    <SvgIcon sx={{ fontSize: size, color: "inherit" }}>
        <path d={path} />
    </SvgIcon>
);

export const GameCornerStartOverButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
    <Tooltip
        title={t("Clear the board and start a new sandbox")}
        describeChild
        variant="soft"
        size="sm"
        placement="bottom"
    >
        <IconButton aria-label={t("Start over")} onClick={onClick} sx={cornerGlyphPlateSx}>
            <CornerGlyph path={gameCornerStartOverArt.glyphPath} />
        </IconButton>
    </Tooltip>
);

// Material Icons' Fullscreen Rounded and Fullscreen Exit Rounded glyphs on their 24px artboard. Their brackets span
// 14 of its 24px against start over's 16, so they draw at 20px to match its visible size.
const FULLSCREEN_GLYPH_SIZE = 20;
const FULLSCREEN_GLYPH =
    "M6 14c-.55 0-1 .45-1 1v3c0 .55.45 1 1 1h3c.55 0 1-.45 1-1s-.45-1-1-1H7v-2c0-.55-.45-1-1-1m0-4c.55 0 1-.45 1-1V7h2c.55 0 1-.45 1-1s-.45-1-1-1H6c-.55 0-1 .45-1 1v3c0 .55.45 1 1 1m11 7h-2c-.55 0-1 .45-1 1s.45 1 1 1h3c.55 0 1-.45 1-1v-3c0-.55-.45-1-1-1s-1 .45-1 1zM14 6c0 .55.45 1 1 1h2v2c0 .55.45 1 1 1s1-.45 1-1V6c0-.55-.45-1-1-1h-3c-.55 0-1 .45-1 1";
const EXIT_FULLSCREEN_GLYPH =
    "M6 16h2v2c0 .55.45 1 1 1s1-.45 1-1v-3c0-.55-.45-1-1-1H6c-.55 0-1 .45-1 1s.45 1 1 1m2-8H6c-.55 0-1 .45-1 1s.45 1 1 1h3c.55 0 1-.45 1-1V6c0-.55-.45-1-1-1s-1 .45-1 1zm7 11c.55 0 1-.45 1-1v-2h2c.55 0 1-.45 1-1s-.45-1-1-1h-3c-.55 0-1 .45-1 1v3c0 .55.45 1 1 1m1-11V6c0-.55-.45-1-1-1s-1 .45-1 1v3c0 .55.45 1 1 1h3c.55 0 1-.45 1-1s-.45-1-1-1z";

/** The touch corner's fullscreen toggle, on the same plate as start over. Touch has no hover, so no tooltip. */
export const GameCornerFullscreenButton: React.FC<{ fullscreen: boolean; onClick: () => void }> = ({
    fullscreen,
    onClick,
}) => (
    <IconButton
        aria-label={t(fullscreen ? "Exit fullscreen" : "Fullscreen")}
        aria-pressed={fullscreen}
        onClick={onClick}
        sx={cornerGlyphPlateSx}
    >
        <CornerGlyph path={fullscreen ? EXIT_FULLSCREEN_GLYPH : FULLSCREEN_GLYPH} size={FULLSCREEN_GLYPH_SIZE} />
    </IconButton>
);
