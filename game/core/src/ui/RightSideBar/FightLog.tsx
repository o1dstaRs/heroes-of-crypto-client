import React, { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/joy/Box";
import Typography from "@mui/joy/Typography";
import { keyframes } from "@emotion/react";

import { TeamVals } from "@heroesofcrypto/common";

import { drawnSideOf } from "../../pixi/boardMirror";
import { personalArmyCssColor } from "../../scenes/personalArmyTint";
import { getLanguage, t, useTranslation } from "../../i18n/i18n";
import { translateSceneLogLine } from "../../scenes/sceneLogTranslation";
import { fightLogDisplay } from "./fightLogDisplay";
import { fightLogClipboardText, groupFightLogEntries } from "./fightLogGrouping";
import { fightLogMarkTeam, fightLogSegments, type IFightLogSegment } from "./fightLogTeamNames";

import { hocColors, hocDisplayFontFamily } from "../hocTheme";
import { ImageScrollbar } from "./ImageScrollbar";
import { FIGHT_LOG_SCROLLBAR_LANE_WIDTH_PX } from "./fightLogLayout";

export { ImageScrollbar } from "./ImageScrollbar";
export { FIGHT_LOG_SCROLLBAR_LANE_WIDTH_PX } from "./fightLogLayout";

const FIGHT_LOG_SCROLL_RAIL_EXTENSION_PX = FIGHT_LOG_SCROLLBAR_LANE_WIDTH_PX;

/**
 * FightLog - a custom, animated combat chronicle that replaces the old read-only <Textarea>.
 *
 * The scene feeds us a single newline-joined string (newest line first). We diff it against the
 * previous render to find the freshly-prepended lines, give each a stable id, and let CSS animate
 * ONLY the new rows in: they slide down from above, fade up, and flash a warm ember highlight that
 * settles into a thin left accent bar. The panel scrolls (themed thin scrollbar) so the full history
 * remains reachable.
 *
 * The flat list renders GROUPED BY TURN: the scenes emit a marked header line whenever the active
 * unit changes ("⌖ 🟢 Fairy — Lap 2"), and groupFightLogEntries folds the stream into turn cards —
 * newest turn on top, each card's actions reading chronologically under its header.
 */

// New row drops in from above and fades up.
const rowAppear = keyframes`
  from { opacity: 0; transform: translateY(-9px); }
  to   { opacity: 1; transform: translateY(0); }
`;

// A restrained bronze arrival highlight. It keeps new events discoverable without bringing the old
// orange/red fill back into the otherwise near-black HUD material.
const emberFlash = keyframes`
  0%   { background-color: rgba(148, 103, 54, 0.16); box-shadow: inset 2px 0 0 0 rgba(190, 145, 78, 0.62); }
  60%  { background-color: rgba(112, 75, 42, 0.06); }
  100% { background-color: rgba(112, 75, 42, 0.00); box-shadow: inset 1px 0 0 0 rgba(148, 98, 53, 0.28); }
`;

interface ILogEntry {
    id: number;
    text: string;
}

// Render the WHOLE fight (owner call 2026-08-01: the log must scroll back to the first event —
// the old 60-row cap silently discarded everything older). The bound is a runaway backstop only:
// real fights produce a few hundred lines, far below it.
const MAX_ENTRIES = 5000;

const splitLines = (text: string): string[] => (text ? text.split("\n").filter((l) => l.length > 0) : []);
const formatFightLogLine = (text: string): string => text.replace(/\bto\s*\(/gi, "TO (");

/** The actor's name in its army's colour, labelled with the side of the board it plays on. */
const paintedName = (name: string, segment: IFightLogSegment, key: React.Key): React.ReactNode => {
    const team = segment.mark ? fightLogMarkTeam(segment.mark) : undefined;
    const personal = team === undefined ? undefined : personalArmyCssColor(team);
    const drawnSide = team === undefined ? undefined : drawnSideOf(team);
    return (
        <span
            key={key}
            style={{ color: personal ?? segment.color, fontWeight: 700 }}
            aria-label={
                drawnSide === undefined
                    ? undefined
                    : `${name}, ${drawnSide === TeamVals.LEFT ? t("Left side") : t("Right side")}`
            }
        >
            {name}
        </span>
    );
};

/**
 * Another language translates the whole line, so its words can come in their own order, and then paints the
 * actor's translated name wherever the translation put it. Undefined when no log template knows the line.
 */
const renderTranslatedFightLogRow = (segments: IFightLogSegment[]): React.ReactNode | undefined => {
    const translated = translateSceneLogLine(segments.map((segment) => segment.text).join(""));
    if (!translated) return undefined;
    const marked = segments.find((segment) => segment.color);
    const at = marked && translated.actor ? translated.text.indexOf(translated.actor) : -1;
    if (!marked || !translated.actor || at < 0) return translated.text;
    return [
        translated.text.slice(0, at),
        paintedName(translated.actor, marked, "actor"),
        translated.text.slice(at + translated.actor.length),
    ];
};

/**
 * Paint the actor's name in its army's colour and drop the bead that used to carry it. The emitted line
 * and the clipboard export are untouched — see fightLogTeamNames.
 */
const renderFightLogMarkers = (text: string): React.ReactNode => {
    const segments = fightLogSegments(text);
    const translated = getLanguage() === "en" ? undefined : renderTranslatedFightLogRow(segments);
    if (translated !== undefined) return translated;
    return segments.map((segment, index) =>
        segment.color ? paintedName(t(segment.text), segment, index) : fightLogDisplay(segment.text),
    );
};

const headerSx = {
    mx: "8px",
    px: "2px",
    pt: "2px",
    pb: "3px",
    fontSize: "10.5px",
    fontWeight: 600,
    lineHeight: 1.3,
    letterSpacing: "0.04em",
    color: "rgba(217, 179, 108, 0.82)",
    whiteSpace: "normal",
    wordBreak: "break-word",
    background: "none",
    border: "none",
    borderBottom: "1px solid rgba(186, 148, 90, 0.22)",
    borderRadius: 0,
    boxShadow: "none",
    animation: `${rowAppear} 280ms cubic-bezier(0.22, 1, 0.36, 1)`,
} as const;
const firstHeaderSx = { ...headerSx, mt: 0 } as const;
const laterHeaderSx = { ...headerSx, mt: "6px" } as const;

const rowSx = {
    position: "relative",
    // Keep events indented beneath their turn header without decorative bullets.
    pl: "10px",
    pr: "10px",
    py: "3px",
    fontSize: "10.5px",
    lineHeight: 1.32,
    letterSpacing: "0.015em",
    color: "rgba(220, 177, 100, .94)",
    whiteSpace: "normal",
    wordBreak: "break-word",
    // Only freshly-mounted rows run the entrance + ember flash; existing rows keep their key, so React
    // never remounts them and they stay calm.
    animation: `${rowAppear} 280ms cubic-bezier(0.22, 1, 0.36, 1), ${emberFlash} 1200ms ease-out`,
} as const;
// The very newest line glows a touch hotter than the rest.
const newestSx = { color: "#d4ae6c", textShadow: "0 0 4px rgba(188, 143, 75, 0.22)" } as const;
const rowVariantSx = {
    plain: { ...rowSx, ml: 0 },
    indented: { ...rowSx, ml: "14px" },
    plainNewest: { ...rowSx, ml: 0, ...newestSx },
    indentedNewest: { ...rowSx, ml: "14px", ...newestSx },
} as const;

interface IFightLogHeaderProps {
    label: string;
    first: boolean;
    /** Not read here: a changed paint re-renders the memoized header (see fightLogPaintKey). */
    paintKey: string;
}

/**
 * Rows and turn headers are memoized: the log's parent re-renders several times a second during a
 * fight, and re-resolving every row's styles each time was the largest share of the sidebar's React
 * work (measured 2026-11-20). A new line now renders only itself and the previously newest row.
 */
const FightLogHeader = React.memo((props: IFightLogHeaderProps) => (
    <Box sx={props.first ? firstHeaderSx : laterHeaderSx}>{renderFightLogMarkers(props.label)}</Box>
));
FightLogHeader.displayName = "FightLogHeader";

interface IFightLogRowProps {
    text: string;
    newest: boolean;
    indented: boolean;
    /** Not read here: a changed paint re-renders the memoized row (see fightLogPaintKey). */
    paintKey: string;
}

const FightLogRow = React.memo((props: IFightLogRowProps) => (
    <Box
        sx={
            rowVariantSx[
                props.indented ? (props.newest ? "indentedNewest" : "indented") : props.newest ? "plainNewest" : "plain"
            ]
        }
    >
        {renderFightLogMarkers(formatFightLogLine(props.text))}
    </Box>
));
FightLogRow.displayName = "FightLogRow";

interface IFightLogProps {
    text: string;
    copyText?: (text: string) => Promise<void>;
    /** fightLogPaintKey() as of the parent's render: the log is memoized, so a repaint arrives through it. */
    paintKey: string;
}

/**
 * Memoized: the sidebar re-renders several times a second in a fight while the log text changes once per
 * event. Rows and turn headers are memoized again inside, so a new line renders only itself.
 */
export const FightLog = React.memo(({ text, paintKey, copyText }: IFightLogProps) => {
    const [entries, setEntries] = useState<ILogEntry[]>([]);
    const prevLinesRef = useRef<string[]>([]);
    const idRef = useRef(0);

    useEffect(() => {
        const lines = splitLines(text);
        const prev = prevLinesRef.current;
        prevLinesRef.current = lines;

        if (lines.length === 0) {
            setEntries([]);
            return;
        }

        const rebuildAll = (): void => {
            const rebuilt = lines.slice(0, MAX_ENTRIES).map((t) => ({ id: idRef.current++, text: t }));
            setEntries(rebuilt);
        };

        // Newest-first: any growth is prepended at the front. The old lines should still be a suffix
        // of the new list - if they aren't (log cleared / reset between fights), rebuild from scratch.
        const newCount = lines.length - prev.length;
        if (newCount < 0) {
            rebuildAll();
            return;
        }
        for (let i = 0; i < prev.length; i++) {
            if (lines[i + newCount] !== prev[i]) {
                rebuildAll();
                return;
            }
        }
        if (newCount === 0) {
            return;
        }
        const fresh = lines.slice(0, newCount).map((t) => ({ id: idRef.current++, text: t }));
        setEntries((curr) => [...fresh, ...curr].slice(0, MAX_ENTRIES));
    }, [text]);

    const hasEntries = entries.length > 0;
    const groups = useMemo(() => groupFightLogEntries(entries, (entry) => entry.text), [entries]);
    const newestEntryId = entries[0]?.id;

    const { t, language } = useTranslation();
    const localizedPaintKey = `${paintKey}:${language}`;
    const [copied, setCopied] = useState(false);
    const copyResetRef = useRef<number | undefined>(undefined);
    useEffect(
        () => () => {
            if (copyResetRef.current !== undefined) {
                window.clearTimeout(copyResetRef.current);
            }
        },
        [],
    );
    const copyLog = (): void => {
        // Chronological export: oldest first, turn headers as "── label ──" dividers — the readable
        // form for pasting into a bug report or chat, not the panel's newest-first display order.
        const clipboardText = fightLogClipboardText(entries.map((entry) => entry.text));
        const markCopied = (): void => {
            setCopied(true);
            if (copyResetRef.current !== undefined) {
                window.clearTimeout(copyResetRef.current);
            }
            copyResetRef.current = window.setTimeout(() => setCopied(false), 1500);
        };
        if (copyText) {
            copyText(clipboardText).then(markCopied, () => {});
        } else if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(clipboardText).then(markCopied, () => {});
        } else {
            // Older/embedded browsers: the textarea fallback still works everywhere.
            const scratch = document.createElement("textarea");
            scratch.value = clipboardText;
            document.body.appendChild(scratch);
            scratch.select();
            try {
                document.execCommand("copy");
                markCopied();
            } finally {
                document.body.removeChild(scratch);
            }
        }
    };
    const scrollViewportRef = useRef<HTMLDivElement>(null);

    return (
        // Grows upward into the bar's spare height, stopping under the button column. The 168px floor lives
        // here rather than on the well inside: put it on the well and a short sidebar hands this box less
        // than that, the well overruns it, and the log spills over the controls below. On the box, the
        // whole block simply stops shrinking and the sidebar scrolls.
        <Box
            sx={{
                position: "relative",
                width: "100%",
                flex: "1 1 auto",
                minHeight: "168px",
                display: "flex",
                flexDirection: "column",
                textTransform: "uppercase",
            }}
        >
            <Box
                sx={{
                    flex: "0 0 34px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "5px",
                    px: "8px",
                    borderBottom: "1px solid rgba(112,75,42,.48)",
                }}
            >
                <Typography
                    sx={{
                        textAlign: "center",
                        fontFamily: hocDisplayFontFamily,
                        fontSize: "0.989rem",
                        fontWeight: 500,
                        letterSpacing: "0.13em",
                        color: hocColors.gold,
                    }}
                >
                    {t("BATTLE LOG")}
                </Typography>
                {hasEntries && (
                    <Box
                        component="button"
                        type="button"
                        onClick={copyLog}
                        title={copied ? t("Copied") : t("Copy battle log")}
                        aria-label={t("Copy battle log")}
                        sx={{
                            flex: "0 0 18px",
                            width: "18px",
                            height: "18px",
                            p: 0,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "12px",
                            fontWeight: 700,
                            lineHeight: 1,
                            cursor: "pointer",
                            border: "1px solid rgba(205, 151, 67, 0.35)",
                            borderRadius: "4px",
                            color: copied ? "#8fcd7d" : "rgba(217, 179, 108, 0.85)",
                            background: "rgba(15, 11, 7, 0.85)",
                            transition: "color 0.2s, border-color 0.2s, background 0.2s",
                            "&:hover": {
                                color: copied ? "#8fcd7d" : "#ffcf87",
                                borderColor: "rgba(205, 151, 67, 0.65)",
                                background: "rgba(30, 20, 10, 0.92)",
                            },
                        }}
                    >
                        {copied ? "✓" : "⧉"}
                    </Box>
                )}
            </Box>
            <Box
                ref={scrollViewportRef}
                sx={{
                    width: `calc(100% + ${FIGHT_LOG_SCROLL_RAIL_EXTENSION_PX}px)`,
                    // Sized by the bar, never by its contents: the well used to start at 56px and grow to
                    // 168px as entries arrived, which nudged everything around it for the first few turns
                    // of every fight. It now opens at whatever height the block above hands it and simply
                    // fills up. The floor lives on that block, so here it must be free to shrink to it.
                    flex: "1 1 auto",
                    minHeight: 0,
                    overflowY: "auto",
                    overflowX: "hidden",
                    // Contain wheel scrolling here so it doesn't bubble to the sidebar when over the log.
                    overscrollBehavior: "contain",
                    border: "none",
                    // The enclosing 9-slice host owns the continuous surface, including beneath its rails.
                    background: "transparent",
                    pt: "5px",
                    pb: 0,
                    // The visible control is a picture-backed overlay in the frame corridor. Keep the
                    // browser scrollbar hidden so it neither steals row width nor paints over the artwork.
                    scrollbarWidth: "none",
                    "&::-webkit-scrollbar": { display: "none", width: 0, height: 0 },
                }}
            >
                <Box
                    sx={{
                        width: `calc(100% - ${FIGHT_LOG_SCROLL_RAIL_EXTENSION_PX}px)`,
                        minHeight: "100%",
                    }}
                >
                    {!hasEntries ? (
                        <Box
                            sx={{
                                px: "10px",
                                py: "8px",
                                fontSize: "10px",
                                fontStyle: "italic",
                                letterSpacing: "0.04em",
                                color: "rgba(199, 163, 102, 0.46)",
                                userSelect: "none",
                            }}
                        >
                            {t("Fight log")}
                        </Box>
                    ) : (
                        groups.map((group, groupIdx) => (
                            <Box
                                key={group.headerEntry?.id ?? group.entries[0]?.id ?? `tail-${groupIdx}`}
                                // Only separate neighbouring turns. The final turn reaches the lower frame
                                // with no artificial padding after it when scrolled all the way down.
                                sx={{ pb: groupIdx === groups.length - 1 ? 0 : "4px" }}
                            >
                                {group.headerEntry && (
                                    <FightLogHeader
                                        label={group.headerLabel ?? ""}
                                        first={groupIdx === 0}
                                        paintKey={localizedPaintKey}
                                    />
                                )}
                                {group.entries.map((entry) => (
                                    <FightLogRow
                                        key={entry.id}
                                        text={entry.text}
                                        newest={entry.id === newestEntryId}
                                        indented={!!group.headerEntry}
                                        paintKey={localizedPaintKey}
                                    />
                                ))}
                            </Box>
                        ))
                    )}
                </Box>
            </Box>
            <ImageScrollbar viewportRef={scrollViewportRef} />
        </Box>
    );
});
FightLog.displayName = "FightLog";
