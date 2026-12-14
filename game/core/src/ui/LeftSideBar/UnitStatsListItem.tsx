import { type LeftSidebarPortraitAnimation } from "../leftSidebarPortraitAnimation";
import {
    displayedSidebarCreatureId,
    clearLeftSidebarPortraitSelection,
    isLeftSidebarPortraitReady,
    pinLeftSidebarPortrait,
    warmLeftSidebarPortrait,
    showsSidebarAnimationFrame,
} from "../leftSidebarPortraitWarm";
import { UNIT_ID_TO_NAME } from "../unit_ui_constants";
import {
    HoCConstants,
    UnitProperties,
    AttackVals,
    MovementVals,
    TeamVals,
    AttackType,
    TeamType,
    ToFactionName,
    SynergyKeysToPower,
    isGroundedByDebuffNames,
} from "@heroesofcrypto/common";
import { KeyboardArrowDown as KeyboardArrowDownIcon } from "../icons";
import { Box } from "@mui/joy";
import Avatar from "@mui/joy/Avatar";
import List from "@mui/joy/List";
import ListItem from "@mui/joy/ListItem";
import ListItemButton from "@mui/joy/ListItemButton";
import ListItemContent from "@mui/joy/ListItemContent";
import Stack from "@mui/joy/Stack";
import { Tooltip } from "../primitives/Tooltip";
import Typography from "@mui/joy/Typography";
import React, { useCallback, useEffect, useState } from "react";

import { images, type ImageKey } from "../../generated/image_imports";
import { buildAtlasPingPongTiming } from "../../scenes/atlasAnimationTiming";
import { IVisibleImpact } from "../../scenes/VisibleState";
import { CreaturePortraitImage } from "../CreaturePortraitImage";
import { CREATURE_PORTRAIT_ASPECT } from "../creaturePortraitVisual";
import {
    DEFAULT_LEFT_SIDEBAR_PORTRAIT_TUNING,
    LEFT_SIDEBAR_PORTRAIT_TUNING_EVENT,
    LEFT_SIDEBAR_PORTRAIT_TUNING_STORAGE_KEY,
    resolveLeftSidebarPortraitTuning,
    type LeftSidebarPortraitTuning,
} from "../leftSidebarPortraitTuning";
import {
    LEFT_SIDEBAR_ART_SCALE,
    LEFT_SIDEBAR_ART_SCALE_X,
    resolveLeftSidebarPortraitArt,
} from "../leftSidebarPortraitArt";
import {
    leftSidebarPortraitPlayback,
    resolveLeftSidebarPortraitAnimation,
    sidebarPortraitFirstFrame,
} from "../leftSidebarPortraitAnimation";
import { resolveIntegratedArbalesterPortrait } from "../integratedArbalesterPortrait";
import { UNIT_NAME_TO_ID } from "../unit_ui_constants";
import Toggler from "../Toggler";
import SynergiesRow, { SYNERGY_LEVEL_INDICATOR_HEIGHT_PX } from "./SynergiesRow";
import {
    SYNERGY_KEY_TO_IMAGE,
    SYNERGY_NAME_TO_DESCRIPTION,
    isAuraRangeSynergy,
    isFlyArmorSynergy,
} from "./SynergiesConstants";
import { orderSidebarBuffs, orderSidebarDebuffs } from "./effectOrder";
import { formatSidebarStat, useSidebarMetrics, type ISidebarMetrics } from "./sidebarMetrics";

import { areUnitStatsPropsEqual, getSidebarRangedStats, type UnitStatsListItemProps } from "./unitStatsMemo";
import { getDefaultAnimationConfig, isAtlasReady, type SidebarAtlasMeta, warmAtlas } from "./unitAtlas";
import { getDecodedImage } from "../decodedImageCache";
import { playSidebarAtlas } from "./sidebarAtlasCanvas";
import { playPagedSidebarAtlas } from "./pagedSidebarAtlasCanvas";
import { stonePlateSx } from "./stonePlateStyles";
import { hocDisplayFontFamily } from "../hocTheme";
import { selectedUnitNamePlaqueBackground } from "./namePlaqueColor";
import { getTeamFlagBackground } from "../TeamAmountFlag";
import { PremiumUnitInspectionContext, PremiumUnitQuestionButton } from "../premium/PremiumUnitInspection";
import { UnitSpells, unitSpellEntries } from "./UnitSpells";
import { CreatureNameFlag } from "./CreatureNameFlag";
import { intlLocale, t, tf } from "../../i18n/i18n";
import { localizeAbilityDescription } from "../../i18n/abilityDescription";

interface IAbilityStackProps {
    abilities: IVisibleImpact[];
    teamType: TeamType;
}

const FACTION_SYNERGY_IDS = [1, 2] as const;
const FACTION_SYNERGY_LEVELS = [1, 2, 3] as const;
const FACTION_SYNERGY_LEVEL_TO_UNITS: Record<number, number> = {
    1: 2,
    2: 4,
    3: 6,
};
const FACTION_SYNERGY_LABELS: Record<string, Record<number, string>> = {
    Life: {
        1: "Supply",
        2: "Morale & Luck",
    },
    Chaos: {
        1: "Movement",
        2: "Break",
    },
    Might: {
        1: "Aura Range",
        2: "Ability Power",
    },
    Nature: {
        1: "Board Units",
        2: "Flying Armor",
    },
};

type FactionSynergyItem = Readonly<{
    key: string;
    label: string;
    level: number;
}>;

function getFactionSynergyGroups(factionName: string): FactionSynergyItem[][] {
    return FACTION_SYNERGY_IDS.map((synergyId) =>
        FACTION_SYNERGY_LEVELS.map((level) => {
            const synergyKey = `${factionName}:${synergyId}:${level}`;
            return {
                key: synergyKey,
                label: FACTION_SYNERGY_LABELS[factionName]?.[synergyId] ?? "Synergy",
                level,
            };
        }).filter((synergy) => synergy.key in SYNERGY_KEY_TO_IMAGE),
    ).filter((group) => group.length > 0);
}

function getSynergyTooltip(synergyKey: string, level: number): string {
    const description = (
        SYNERGY_NAME_TO_DESCRIPTION[synergyKey as keyof typeof SYNERGY_NAME_TO_DESCRIPTION] || "Unknown Synergy"
    )
        .replace(/\{\}/, SynergyKeysToPower[synergyKey]?.[0]?.toString() || "0")
        .replace(/\{\}/, SynergyKeysToPower[synergyKey]?.[1]?.toString() || "0");
    return tf("Level {level}: {description}", { level, description: t(description) });
}

const AtlasAnimation: React.FC<{
    meta: SidebarAtlasMeta;
    src: string;
    onLoaded: () => void;
    /** Ceiling for the rendered portrait; the frame keeps its aspect ratio and centres inside the slot. */
    maxHeight: number;
    playback?: "ping-pong" | "loop";
    /** Fit the complete authored frame into the existing portrait box. */
    fillHeight?: boolean;
    /** Enlarge the authored portrait equally in both dimensions. */
    uniformScale?: number;
}> = ({ meta, src, onLoaded, maxHeight, playback = "ping-pong", fillHeight = false, uniformScale = 1 }) => {
    const [loadedSource, setLoadedSource] = React.useState<string | undefined>(() =>
        isAtlasReady(src) ? src : undefined,
    );
    const isImageLoaded = loadedSource === src;
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
    const onLoadedRef = React.useRef(onLoaded);
    React.useLayoutEffect(() => {
        onLoadedRef.current = onLoaded;
    }, [onLoaded]);

    // Reuse the shared asynchronous decode. Frame zero stays visible until the canvas paints it too.
    React.useLayoutEffect(() => {
        let cancelled = false;
        setLoadedSource(isAtlasReady(src) ? src : undefined);
        warmAtlas(src).then((ready) => {
            if (ready && !cancelled) {
                setLoadedSource(src);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [src]);

    // Derive a stable timing config from meta primitives so the rAF loop isn't restarted on every
    // parent re-render (e.g. HP changes) — only when the actual atlas shape/timing changes.
    // Older atlases use the board sprite's ping-pong timing; full-video portraits play forward.
    const timing = React.useMemo(() => {
        if (playback === "ping-pong") return buildAtlasPingPongTiming(meta);

        const cols = meta.layout?.cols ?? 1;
        const rows = meta.layout?.rows ?? 1;
        const frameCount = Math.max(1, meta.frameCount ?? 1);
        const frameDurationMs = 1000 / Math.max(0.01, meta.fps || 4);
        return {
            cols,
            rows,
            frameCount,
            cycleMs: frameDurationMs * frameCount,
            frameForElapsed: (absMs: number) => Math.floor(absMs / frameDurationMs) % frameCount,
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on every meta field the timing reads, so a fresh meta object does not restart the rAF loop.
    }, [
        playback,
        meta.frameCount,
        meta.fps,
        meta.totalDurationSec,
        meta.loopDurationMs,
        meta.pauseMs,
        meta.layout?.cols,
        meta.layout?.rows,
    ]);

    // Only the cropped cel reaches the canvas; never repaint a 100-frame CSS background sheet.
    React.useLayoutEffect(() => {
        if (!isImageLoaded || !canvasRef.current) return;
        const image = getDecodedImage(src) as HTMLImageElement | undefined;
        if (!image) return;
        const stop = playSidebarAtlas(canvasRef.current, image, timing, () => onLoadedRef.current());
        return stop;
    }, [src, timing, isImageLoaded]);

    const frameWidth = meta.frameWidth ?? 512;
    const frameHeight = meta.frameHeight ?? 512;

    return (
        <Box
            sx={{
                position: "relative",
                width: "100%",
                height: fillHeight ? "100%" : "auto",
                // Height, not width, is the scarce resource in the sidebar: cap the portrait and let the
                // frame's own aspect ratio decide how wide it may be inside that cap.
                maxWidth: fillHeight ? "100%" : `${Math.round(maxHeight * (frameWidth / frameHeight))}px`,
                mx: "auto",
                aspectRatio: fillHeight ? undefined : `${frameWidth} / ${frameHeight}`,
                overflow: "visible",
                transform: uniformScale === 1 ? undefined : `scale(${uniformScale})`,
                transformOrigin: "center center",
            }}
        >
            {/* The backing store contains only the visible cel, capped at its source resolution. */}
            <Box
                component="canvas"
                ref={canvasRef}
                aria-hidden
                data-sidebar-atlas={src}
                sx={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: "100%",
                    imageRendering: "auto",
                    objectFit: "contain",
                    zIndex: 5,
                    opacity: isImageLoaded ? 1 : 0,
                    transform: "translateZ(0)",
                    backfaceVisibility: "hidden",
                    transition: fillHeight ? "none" : "opacity 180ms ease-out",
                }}
            />
        </Box>
    );
};

/** The loading poster and playback use the same atlas pixels and portrait placement. */
const SidebarPortraitAnimation = ({
    art,
    config,
    maxHeight,
    onLoaded,
    playback,
    play = true,
}: {
    art: React.ReactElement<React.ImgHTMLAttributes<HTMLImageElement>>;
    config: Readonly<LeftSidebarPortraitAnimation>;
    maxHeight: number;
    onLoaded: () => void;
    playback: "ping-pong" | "loop";
    /** A still inspection shows frame zero only; selecting the unit then plays from that same frame. */
    play?: boolean;
}) => {
    const [ready, setReady] = useState(false);
    const poster = sidebarPortraitFirstFrame(config);
    const markLoaded = useCallback(() => {
        setReady(true);
        onLoaded();
    }, [onLoaded]);
    // Stopping hands the picture back to the poster; the next start waits for its own first painted frame.
    React.useEffect(() => {
        if (!play) setReady(false);
    }, [play]);
    const playing = play && ready;
    return (
        <>
            {React.cloneElement(art, { style: { ...art.props.style, opacity: 0 } })}
            <svg
                aria-hidden
                data-sidebar-first-frame={poster.src}
                viewBox={`0 0 ${poster.frameWidth} ${poster.frameHeight}`}
                preserveAspectRatio="xMidYMid meet"
                style={{ ...art.props.style, overflow: "hidden", opacity: playing ? 0 : 1 }}
            >
                <image href={poster.src} width={poster.atlasWidth} height={poster.atlasHeight} />
            </svg>
            {play && (
                <Box
                    aria-label={tf("{name} animated portrait", { name: art.props.alt ?? "" })}
                    // Reuse the poster's complete placement at the first painted animation frame.
                    style={{
                        ...art.props.style,
                        zIndex: 4,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                        opacity: playing ? 1 : 0,
                    }}
                >
                    {config.pages ? (
                        <PagedPortraitCanvas config={config} playback={playback} onLoaded={markLoaded} />
                    ) : (
                        <AtlasAnimation
                            meta={config.meta}
                            src={config.src}
                            onLoaded={markLoaded}
                            maxHeight={maxHeight}
                            playback={playback}
                            fillHeight
                        />
                    )}
                </Box>
            )}
        </>
    );
};

const PagedPortraitCanvas = ({
    config,
    playback,
    onLoaded,
}: {
    config: Readonly<LeftSidebarPortraitAnimation>;
    playback: "ping-pong" | "loop";
    onLoaded: () => void;
}) => {
    const canvas = React.useRef<HTMLCanvasElement>(null);
    const ready = React.useRef(onLoaded);
    React.useLayoutEffect(() => {
        ready.current = onLoaded;
    }, [onLoaded]);
    const { meta, pages } = config;
    React.useLayoutEffect(() => {
        if (!canvas.current || !pages) return;
        const timing =
            playback === "ping-pong"
                ? buildAtlasPingPongTiming(meta)
                : { frameForElapsed: (elapsed: number) => Math.floor(elapsed / (1000 / meta.fps)) % meta.frameCount };
        return playPagedSidebarAtlas(
            canvas.current,
            { frameWidth: meta.frameWidth, frameHeight: meta.frameHeight, fps: meta.fps, pages },
            timing,
            () => ready.current(),
        );
        // Facing changes update the art transform, never the running animation clock.
    }, [meta, pages, playback]);
    return (
        <Box
            component="canvas"
            ref={canvas}
            aria-hidden
            data-sidebar-atlas={config.src}
            data-sidebar-pages={config.pages?.length}
            sx={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                zIndex: 5,
            }}
        />
    );
};

const StackPowerOverlay: React.FC<{ stackPower: number; teamType: TeamType; isAura: boolean }> = ({
    stackPower,
    teamType,
    isAura,
}) => {
    if (stackPower <= 0) return null;
    const activeColor =
        teamType === TeamVals.LEFT || teamType === TeamVals.RIGHT
            ? getTeamFlagBackground(teamType)
            : "rgba(255, 255, 255, 0.85)";
    const emptyColor = "rgba(34, 34, 34, 0.7)";

    return (
        <Box
            sx={{
                position: "absolute",
                bottom: "5%",
                left: "50%",
                transform: "translateX(-50%)",
                width: isAura ? "70%" : "85%", // Narrower for circles to stay inside curves
                height: "12%",
                minHeight: "4px",
                display: "flex",
                flexDirection: "row",
                gap: "2%",
                zIndex: 10,
                pointerEvents: "none",
            }}
        >
            {Array.from({ length: 5 }).map((_, i) => (
                <Box
                    key={`pip_${i}`}
                    sx={{
                        flex: 1,
                        backgroundColor: i < stackPower ? activeColor : emptyColor,
                        borderRadius: "2px",
                        border: `1px solid rgba(0, 0, 0, 0.8)`,
                        boxSizing: "border-box",
                    }}
                />
            ))}
        </Box>
    );
};

// Ability textures that have completed a load once this session (see the fade note in AbilityCell).
const loadedAbilityTextures = new Set<string>();

// Three tiles must fit across the actual inner sidebar column. Account for both inter-tile gaps and the
// shell/scroll-well inset; using the legacy visual metric alone made only two oversized tiles fit on the
// narrower current sidebar.
const threeAcrossTileSize = (metrics: ISidebarMetrics): number => {
    const tileGap = metrics.gapPx;
    const innerInset = Math.max(6, Math.round(metrics.padPx * 0.32) + 4);
    return Math.max(24, Math.floor((metrics.contentWidth - innerInset - tileGap * 2) / 3));
};

const baseAbilityTileSize = (metrics: ISidebarMetrics): number =>
    Math.min(Math.round(metrics.abilityCell * 1.4), threeAcrossTileSize(metrics));

// Keep the responsive three-across calculation intact, then make only the rendered ability tiles 16% smaller.
// Applying the reduction last also covers widths where the three-across cap, rather than abilityCell, wins.
const ABILITY_TILE_SCALE = 0.84;
const abilityTileSize = (metrics: ISidebarMetrics): number =>
    Math.round(baseAbilityTileSize(metrics) * ABILITY_TILE_SCALE);

// Effects retain their approved size when ability tiles are tuned independently. Fullscreen is already
// constrained to this size by the four-slot calculation; this cap only prevents a wider browser-window
// sidebar from inflating effects up to the original ability-tile size.
const EFFECT_TO_ABILITY_RATIO = 0.71;
const EFFECT_TILE_SCALE = 0.94;
const EFFECT_TILE_BORDER_PX = 2;

// Buffs and debuffs use four fixed slots across the expanded sidebar. Their wells reveal additional
// rows when the card viewport has spare height, then scroll whatever does not fit.
const effectTileSize = (metrics: ISidebarMetrics): number => {
    const tileGap = metrics.gapPx * 0.6;
    const innerInset = Math.max(6, Math.round(metrics.padPx * 0.32) + 4);
    const fourAcrossSize = Math.floor((metrics.contentWidth - innerInset - tileGap * 3) / 4);
    const proportionalSize = Math.round(baseAbilityTileSize(metrics) * EFFECT_TO_ABILITY_RATIO);
    return Math.max(24, Math.round(Math.min(fourAcrossSize, proportionalSize) * EFFECT_TILE_SCALE));
};

const INSPECTION_TILE_HOVER_INSET_PX = 3;
const inspectionTileHighlightSx = { transform: "scale(1.05)", filter: "brightness(1.12)", zIndex: 2 } as const;
const inspectionTileHoverSx = {
    zIndex: 1,
    transition: "transform 130ms ease-out, filter 130ms ease-out",
    "&:focus-visible": inspectionTileHighlightSx,
    "@media (hover: hover) and (pointer: fine)": {
        "&:hover": inspectionTileHighlightSx,
    },
    "@media (prefers-reduced-motion: reduce)": {
        transition: "none",
        "&:hover, &:focus-visible": { transform: "none" },
    },
} as const;

const AbilityCell: React.FC<{
    ability: IVisibleImpact;
    teamType: TeamType;
    size: number;
    hasBreakApplied: boolean;
}> = ({ ability, teamType, size, hasBreakApplied }) => {
    // The game renders dark-only; the light palette is gone, so this is a constant.
    const isDarkMode = true;
    const auraColor = isDarkMode ? "rgba(255, 255, 255, 0.75)" : "rgba(0, 0, 0, 0.75)";
    const disabledStatus = ability.isStolen
        ? { label: "STOLEN", color: "#9acd32", tooltip: "ABILITY STOLEN PERMANENTLY!" }
        : hasBreakApplied
          ? { label: "BREAK", color: "#ff0000", tooltip: "BREAK APPLIED!" }
          : undefined;

    // The stack-power pips and disabled-status overlay are pure CSS, so they'd otherwise pop in before the
    // ability image finishes loading (the pips visibly racing ahead). Gate them — and fade the image
    // in — on the image's load so everything appears together.
    //
    // The fade is a FIRST-load nicety only: the sidebar remounts these cells on every active-unit swap
    // (each replayed action!), and re-fading a texture that already loaded this session read as constant
    // sidebar flicker during replays. loadedAbilityTextures remembers what has loaded once so remounts
    // start visible.
    const [loaded, setLoaded] = React.useState(() => loadedAbilityTextures.has(ability.smallTextureName));
    const markLoaded = React.useCallback(() => {
        loadedAbilityTextures.add(ability.smallTextureName);
        setLoaded(true);
    }, [ability.smallTextureName]);
    const setImgRef = React.useCallback(
        (node: HTMLImageElement | null) => {
            // A cached image can already be complete before onLoad attaches — reconcile on mount.
            if (node?.complete && node.naturalWidth > 0) {
                markLoaded();
            }
        },
        [markLoaded],
    );

    return (
        <Tooltip
            title={
                <>
                    {disabledStatus ? `${t(disabledStatus.tooltip)}\n` : null}
                    {t(ability.name)}:&nbsp;
                    {t(localizeAbilityDescription(ability.name, ability.description))
                        .split("\n")
                        .map((line, idx) => (
                            <React.Fragment key={idx}>
                                {line}
                                <br />
                            </React.Fragment>
                        ))}
                    {ability.amplifiedBy && (
                        // The percentage above ALREADY includes this artifact. Name it, with its own art,
                        // so a boosted number reads as "the charm is working" rather than as a mystery.
                        <Box
                            component="span"
                            sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, marginTop: 0.5 }}
                        >
                            <Box
                                component="img"
                                // @ts-ignore: images index signature
                                src={images[ability.amplifiedBy.textureName]}
                                alt=""
                                sx={{ width: 16, height: 16, borderRadius: "20%", flex: "none" }}
                            />
                            {tf("includes +{percent}% from {name}", {
                                percent: ability.amplifiedBy.percent,
                                name: t(ability.amplifiedBy.name),
                            })}
                        </Box>
                    )}
                </>
            }
            describeChild
        >
            <Box
                tabIndex={0}
                aria-label={t(ability.name)}
                data-help-cursor
                sx={{
                    position: "relative",
                    // Sized in px from the measured bar width so the tiles neither overhang a 128px bar
                    // nor balloon to 90px squares on an ultrawide.
                    width: `${size}px`,
                    height: `${size}px`,
                    flex: "none",
                    overflow: "visible",
                    borderRadius: ability.isAura ? "50%" : "15%",
                    // Handoff tile frame — bronze rim, gold hairline, drop shadow.
                    border: "2px solid #0d0906",
                    boxShadow: "inset 0 0 0 1px rgba(150,130,98,.22), 0 2px 6px rgba(0,0,0,.7)",
                    ...inspectionTileHoverSx,
                    "&::before": {
                        content: '""',
                        position: "absolute",
                        top: "50%",
                        left: "50%",
                        width: "100%",
                        height: "100%",
                        transform: "translate(-50%, -50%)",
                        borderRadius: ability.isAura ? "50%" : "20%",
                        boxShadow: ability.isAura ? `-20px 0 -20px 60px ${auraColor}` : "none",
                        zIndex: 0,
                    },
                }}
            >
                <Box
                    component="img"
                    ref={setImgRef}
                    // @ts-ignore: images index signature
                    src={images[ability.smallTextureName]}
                    // Cached textures paint on the same frame instead of flashing one blank frame.
                    decoding="sync"
                    onLoad={markLoaded}
                    onError={markLoaded}
                    sx={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        zIndex: 1,
                        // ✅ CLIP IMAGE ONLY
                        borderRadius: ability.isAura ? "50%" : "15%",
                        imageRendering: "auto",
                        transform: "translateZ(0)",
                        opacity: loaded ? 1 : 0,
                        transition: "opacity 160ms ease-out, transform 160ms ease-out",
                        willChange: "opacity, transform",
                    }}
                />
                {loaded && disabledStatus && (
                    <AbilityStatusOverlay
                        isAura={ability.isAura}
                        label={disabledStatus.label}
                        color={disabledStatus.color}
                    />
                )}
                {loaded && (
                    <StackPowerOverlay
                        stackPower={ability.isStackPowered ? ability.stackPower : 0}
                        teamType={teamType}
                        isAura={ability.isAura}
                    />
                )}
                <StackCountBadge stacks={ability.stacks} minimum={0} tileSize={size} />
            </Box>
        </Tooltip>
    );
};

const AbilityStack: React.FC<IAbilityStackProps & { metrics: ISidebarMetrics; hasBreakApplied: boolean }> = ({
    abilities,
    teamType,
    metrics,
    hasBreakApplied,
}) => {
    const filtered = abilities.filter((ability) => ability.laps > 0);

    return (
        <Stack
            direction="row"
            flexWrap="nowrap"
            sx={{ width: "max-content", minWidth: "100%", gap: `${metrics.gapPx}px` }}
        >
            {filtered.map((ability, index) => (
                <AbilityCell
                    key={`${ability.name}-${ability.smallTextureName}-${index}`}
                    ability={ability}
                    teamType={teamType}
                    size={abilityTileSize(metrics)}
                    hasBreakApplied={hasBreakApplied}
                />
            ))}
        </Stack>
    );
};

const StatusCornerBadge: React.FC<{ value: number | string; label: string; tileSize: number }> = ({
    value,
    label,
    tileSize,
}) => {
    const fontSize = Math.min(15, Math.max(10, Math.round(tileSize * 0.24)));
    const badgeHeight = fontSize + 6;

    return (
        <Box
            aria-label={label}
            sx={{
                position: "absolute",
                // Keep the larger count inside the tile so the icon well cannot clip its top edge.
                top: "1px",
                right: "1px",
                zIndex: 11,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: `${badgeHeight}px`,
                height: `${badgeHeight}px`,
                paddingX: fontSize > 12 ? "4px" : "2px",
                boxSizing: "border-box",
                borderRadius: "7px",
                backgroundColor: "#17120e",
                border: "1px solid #d8bd84",
                boxShadow: "0 1px 4px #000c",
                color: "#fff1cc",
                fontSize: `${fontSize}px`,
                lineHeight: 1,
                fontWeight: 900,
                fontStyle: "normal",
                fontVariantNumeric: "tabular-nums",
                textAlign: "center",
                pointerEvents: "none",
            }}
        >
            {value}
        </Box>
    );
};

/**
 * Effects show a badge after stacking; accumulating abilities also show their initial zero and first stack.
 */
const StackCountBadge: React.FC<{ stacks?: number; minimum?: number; tileSize: number }> = ({
    stacks,
    minimum = 2,
    tileSize,
}) =>
    stacks === undefined || stacks < minimum ? null : (
        <StatusCornerBadge
            value={stacks}
            label={tf("Current stacks: {count}", { count: stacks })}
            tileSize={tileSize}
        />
    );

/**
 * One labelled, wrapping row of buff (or debuff) icons. Buffs used to render either as a narrow column
 * squeezed beside the portrait or as a full-width row depending on the screen, which meant two very
 * different looks and a 13%-wide icon that vanished on a narrow bar; a single row that wraps behaves the
 * same everywhere and costs one line when the unit only carries one or two effects.
 */
// Team colour lives only as a diffuse, fire-like aura behind the portrait — three blurred discs that
// breathe and flicker. No cloth banner, and nothing clips the ring.

// A slow, steady burn. Opacity barely moves (no blinking) — what changes is the silhouette: the corner
// radii creep from one irregular shape to the next over ~20s, so the edge is always drifting and never
// snaps. Long, mutually indivisible periods keep the layers from ever lining up into a visible cycle.
const teamAuraKeyframes = {
    "@keyframes hocFlameA": {
        "0%": { borderRadius: "46% 54% 43% 57% / 56% 49% 51% 44%", transform: "translate(-50%, -50%) scale(1, 1)" },
        "27%": {
            borderRadius: "55% 45% 52% 48% / 47% 57% 43% 53%",
            transform: "translate(-50%, -51%) scale(1.02, 1.05)",
        },
        "53%": {
            borderRadius: "43% 57% 47% 53% / 58% 45% 55% 42%",
            transform: "translate(-50%, -50%) scale(0.99, 1.01)",
        },
        "78%": {
            borderRadius: "52% 48% 56% 44% / 49% 54% 46% 51%",
            transform: "translate(-50%, -51%) scale(1.03, 1.06)",
        },
        "100%": { borderRadius: "46% 54% 43% 57% / 56% 49% 51% 44%", transform: "translate(-50%, -50%) scale(1, 1)" },
    },
    "@keyframes hocFlameB": {
        "0%": { borderRadius: "57% 43% 51% 49% / 45% 55% 45% 55%", transform: "translate(-50%, -50%) scale(1, 1)" },
        "31%": {
            borderRadius: "45% 55% 44% 56% / 57% 44% 56% 43%",
            transform: "translate(-50%, -51%) scale(1.03, 1.06)",
        },
        "59%": {
            borderRadius: "53% 47% 57% 43% / 44% 56% 44% 56%",
            transform: "translate(-50%, -50%) scale(0.98, 1.01)",
        },
        "84%": {
            borderRadius: "48% 52% 47% 53% / 54% 47% 53% 46%",
            transform: "translate(-50%, -51%) scale(1.02, 1.04)",
        },
        "100%": { borderRadius: "57% 43% 51% 49% / 45% 55% 45% 55%", transform: "translate(-50%, -50%) scale(1, 1)" },
    },
} as const;

// The Disguise aura reaches the card under the effect's own name from the local engine and under the
// ability's name from a ranked snapshot, so both spellings have to be recognised.
const isDisguise = (name: string): boolean => name === "Disguise" || name === "Disguise Aura";

const STAT_ROW_GAP = 8;

// Slim bronze scrollbar, shared with the Up-next strip.
/**
 * Effect tooltips append "(remaining …)" after the description, so its own closing period goes. Only a
 * period: "+1 attack" (Weapon Rune) has none, and dropping its last character read "+1 attac".
 */
const withoutFinalPeriod = (description: string): string => description.replace(/[.。]\s*$/, "");

export const hocScrollSx = {
    "&::-webkit-scrollbar": { width: "6px", height: "6px" },
    "&::-webkit-scrollbar-track": { background: "rgba(0,0,0,0.35)", borderRadius: "3px" },
    "&::-webkit-scrollbar-thumb": {
        background: "rgba(202,162,79,0.65)",
        borderRadius: "3px",
        "&:hover": { background: "rgba(202,162,79,0.9)" },
    },
    scrollbarWidth: "thin",
    scrollbarColor: "rgba(202,162,79,0.65) rgba(0,0,0,0.35)",
} as const;

// A constant-height vertical well used by the stat grid.
const ScrollWell: React.FC<{
    height: number;
    children: React.ReactNode;
    /**
     * Open on the LAST row instead of the first. What arrives late is what changed — the buff that just
     * landed — while the head of the list is the same army-wide badges every turn. `pinKey` says when to
     * re-pin: it changes only when the contents do, so scrolling up to read something stays put until the
     * next real change rather than being yanked back on every timer tick.
     */
    pinToEnd?: boolean;
    pinKey?: string;
}> = ({ height, children, pinToEnd = false, pinKey }) => {
    const wellRef = React.useRef<HTMLDivElement | null>(null);
    React.useLayoutEffect(() => {
        if (!pinToEnd || !wellRef.current) {
            return;
        }
        wellRef.current.scrollTop = wellRef.current.scrollHeight;
    }, [pinToEnd, pinKey]);

    return (
        <Box
            ref={wellRef}
            sx={{ height: `${height}px`, overflowY: "auto", overflowX: "hidden", pr: "2px", ...hocScrollSx }}
        >
            {children}
        </Box>
    );
};

// Fixed-height icon well. Abilities remain horizontal strips; Buffs and Debuffs opt into a wrapped
// vertical well whose scrollbar sits on the right, so a normal mouse-wheel gesture reaches additional rows.
//
// `rowStepPx` makes that well page by whole rows: one wheel notch advances exactly one row, and a drag of
// the thumb settles on a row boundary the moment it stops. A well this short (barely one row tall) can
// otherwise come to rest showing the bottom of one row and the top of the next, which reads as clipped art
// rather than as a row of effects.
const IconScrollWell: React.FC<{
    height: number;
    children: React.ReactNode;
    offsetY?: number;
    vertical?: boolean;
    rowStepPx?: number;
}> = ({ height, children, offsetY = 0, vertical = false, rowStepPx = 0 }) => {
    const wellRef = React.useRef<HTMLDivElement | null>(null);
    const settleRef = React.useRef<number | undefined>(undefined);

    const snapToRow = React.useCallback(() => {
        const well = wellRef.current;
        if (!well || rowStepPx <= 0) return;
        const limit = well.scrollHeight - well.clientHeight;
        if (limit <= 0) return;
        const settled = Math.max(0, Math.min(limit, Math.round(well.scrollTop / rowStepPx) * rowStepPx));
        if (Math.abs(settled - well.scrollTop) < 0.5) return;
        well.scrollTo({ top: settled, behavior: "smooth" });
    }, [rowStepPx]);

    // The thumb is dragged continuously; only where it is LEFT matters, so the snap waits for the stream
    // of scroll events to stop instead of fighting the drag.
    const onScroll = React.useCallback(() => {
        if (rowStepPx <= 0) return;
        window.clearTimeout(settleRef.current);
        settleRef.current = window.setTimeout(snapToRow, 120);
    }, [rowStepPx, snapToRow]);

    React.useEffect(() => () => window.clearTimeout(settleRef.current), []);

    return (
        <Box
            ref={wellRef}
            onScroll={vertical && rowStepPx > 0 ? onScroll : undefined}
            onWheel={
                vertical
                    ? (event) => {
                          const well = event.currentTarget;
                          const limit = well.scrollHeight - well.clientHeight;
                          if (limit <= 0) return;
                          if (rowStepPx > 0) {
                              const row = Math.round(well.scrollTop / rowStepPx) + (event.deltaY > 0 ? 1 : -1);
                              well.scrollTo({
                                  top: Math.max(0, Math.min(limit, row * rowStepPx)),
                                  behavior: "smooth",
                              });
                          } else {
                              well.scrollTop += event.deltaY;
                          }
                          event.stopPropagation();
                      }
                    : undefined
            }
            sx={{
                position: "relative",
                // Keep the vertical rail inside the sidebar's decorative right frame instead of painting
                // underneath it, where the thumb looked absent even while the well was scrollable.
                width: vertical ? "calc(100% - 8px)" : "100%",
                mr: vertical ? "8px" : 0,
                height: `${height}px`,
                boxSizing: "border-box",
                overflowX: vertical ? "hidden" : "auto",
                // Only when rows actually overflow: a forced "scroll" painted a full-height thumb beside a
                // single row of buffs. The stable gutter keeps the icons from shifting when a rail appears.
                overflowY: vertical ? "auto" : "hidden",
                whiteSpace: vertical ? "normal" : "nowrap",
                // Reserve the extra pixels needed by a magnified tile along the scroll well's edges.
                paddingTop: `${INSPECTION_TILE_HOVER_INSET_PX}px`,
                paddingLeft: `${INSPECTION_TILE_HOVER_INSET_PX}px`,
                paddingRight: vertical ? "5px" : `${INSPECTION_TILE_HOVER_INSET_PX}px`,
                scrollbarGutter: vertical ? "stable" : "auto",
                overscrollBehaviorY: vertical ? "contain" : "auto",
                touchAction: vertical ? "pan-y" : "auto",
                // Nudge with a margin, not a transform: a translated box still counts as overflow of the
                // scrolling Buffs/Debuffs column, which painted a scrollbar beside two empty sections.
                mt: offsetY ? `${offsetY}px` : 0,
                ...hocScrollSx,
                "&::-webkit-scrollbar": vertical ? { width: "7px" } : { height: "5px" },
            }}
        >
            {children}
        </Box>
    );
};

// Section caption + the 2px rule under it. Used for Abilities / Buffs / Debuffs here and for Up next in
// the sidebar itself, so all four headings read as one family.
const UNIT_SECTION_PLAQUE_HEIGHT_SCALE = 0.75;

export const SectionTitle: React.FC<{
    title: string;
    metrics: ISidebarMetrics;
    displayFont?: boolean;
    preserveCase?: boolean;
    namePlaque?: boolean;
    namePlaqueTeam?: TeamType;
    heightScale?: number;
    leftRuleLiftPx?: number;
    rightRuleLiftPx?: number;
}> = ({
    title,
    metrics,
    displayFont = false,
    preserveCase = false,
    namePlaque = false,
    namePlaqueTeam = TeamVals.NO_TEAM,
    heightScale = 1,
    leftRuleLiftPx = 0,
    rightRuleLiftPx = 0,
}) => {
    const fontSizeRem = metrics.sectionTitleRem * (namePlaque ? 1.45 : displayFont ? 1.1 : 1);
    const naturalHeightPx = fontSizeRem * 16 + (namePlaque ? 6 : 12);
    const scaledHeightPx = naturalHeightPx * heightScale;

    return (
        <Box
            sx={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                // Keep a compact plaque centred on the original divider axis so neighbouring sections and
                // the selected-unit frame retain their approved positions.
                position: heightScale === 1 ? "static" : "relative",
                top: heightScale === 1 ? 0 : `${(naturalHeightPx - scaledHeightPx) / 2}px`,
            }}
        >
            <Box
                sx={{
                    height: "1px",
                    flex: 1,
                    position: "relative",
                    background: "linear-gradient(90deg, transparent, rgba(132,91,52,.58))",
                    transform: leftRuleLiftPx ? `translateY(-${leftRuleLiftPx}px)` : "none",
                    ...(leftRuleLiftPx
                        ? {
                              "&::after": {
                                  content: '""',
                                  position: "absolute",
                                  left: "100%",
                                  top: 0,
                                  // Bridge the flex gap and the plaque's clipped corner.
                                  width: "13px",
                                  height: "1px",
                                  background: "rgba(132,91,52,.58)",
                              },
                          }
                        : {}),
                }}
            />
            <Typography
                level="title-sm"
                sx={{
                    // Keep the plaque on the same axis as its two lifted divider rules.
                    transform:
                        leftRuleLiftPx === rightRuleLiftPx && leftRuleLiftPx
                            ? `translateY(-${leftRuleLiftPx}px)`
                            : "none",
                    // The three unit-card plaques are deliberately 10% larger than the shared Up next title.
                    // This is local to displayFont; the common font metrics remain unchanged everywhere else.
                    fontSize: `${fontSizeRem}rem`,
                    ...(displayFont
                        ? {
                              fontFamily: hocDisplayFontFamily,
                              fontSynthesis: "weight",
                              // 10% more than the chosen global HoC Forge spacing (0.121em).
                              letterSpacing: "0.1331em",
                          }
                        : {}),
                    fontWeight: 800,
                    lineHeight: 1,
                    ...(!displayFont ? { letterSpacing: "0.16em" } : {}),
                    textTransform: preserveCase ? "none" : "uppercase",
                    color: "#d7b77b",
                    textShadow: "0 1px 0 rgba(0,0,0,.9)",
                    px: namePlaque ? "14px" : "10px",
                    py: heightScale === 1 ? (namePlaque ? "2px" : "5px") : 0,
                    ...(heightScale === 1
                        ? {}
                        : {
                              height: `${scaledHeightPx}px`,
                              boxSizing: "border-box",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                          }),
                    position: "relative",
                    zIndex: 1,
                    minWidth: namePlaque ? "58.8%" : "42%",
                    textAlign: "center",
                    clipPath: "polygon(7px 0, calc(100% - 7px) 0, 100% 50%, calc(100% - 7px) 100%, 7px 100%, 0 50%)",
                    background: namePlaque
                        ? selectedUnitNamePlaqueBackground(namePlaqueTeam)
                        : "linear-gradient(180deg, rgba(44,37,30,.96), rgba(14,13,12,.98)) padding-box, linear-gradient(90deg, #241a12, #8b6238, #241a12) border-box",
                    border: "1px solid transparent",
                    ...(namePlaque
                        ? {
                              borderImage: "linear-gradient(90deg, #241a12, #8b6238, #241a12) 1",
                          }
                        : {}),
                    boxShadow: "inset 0 1px 0 rgba(237,190,121,.12), 0 2px 4px rgba(0,0,0,.55)",
                }}
            >
                {title}
            </Typography>
            <Box
                sx={{
                    height: "1px",
                    flex: 1,
                    position: "relative",
                    background: "linear-gradient(90deg, rgba(132,91,52,.58), transparent)",
                    transform: rightRuleLiftPx ? `translateY(-${rightRuleLiftPx}px)` : "none",
                    ...(rightRuleLiftPx
                        ? {
                              "&::before": {
                                  content: '""',
                                  position: "absolute",
                                  right: "100%",
                                  top: 0,
                                  // Bridge the flex gap and the plaque's clipped corner.
                                  width: "13px",
                                  height: "1px",
                                  background: "rgba(132,91,52,.58)",
                              },
                          }
                        : {}),
                }}
            />
        </Box>
    );
};

const PanelSection: React.FC<{
    title: string;
    metrics: ISidebarMetrics;
    children: React.ReactNode;
    overlayTitle?: boolean;
    offsetY?: number;
    titleOffsetY?: number;
    titleHeightScale?: number;
    leftRuleLiftPx?: number;
    rightRuleLiftPx?: number;
}> = ({
    title,
    metrics,
    children,
    overlayTitle = false,
    offsetY = 0,
    titleOffsetY = 0,
    titleHeightScale = 1,
    leftRuleLiftPx = 0,
    rightRuleLiftPx = 0,
}) => (
    <Box
        sx={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            transform: offsetY ? `translateY(${offsetY}px)` : "none",
            // Buff/debuff wells need only a compact inset below their plaques; Abilities gets its larger
            // dedicated offset from the lifted overlay-title wrapper below.
            gap: `${Math.max(2, Math.round(metrics.gapPx * (overlayTitle ? 0.4 : 0.65)))}px`,
        }}
    >
        <Box
            sx={
                overlayTitle
                    ? {
                          position: "relative",
                          // The selected portrait/stat layer deliberately reaches the divider's centre.
                          // Keep the plaque and both rule segments above that artwork.
                          zIndex: 6,
                          // Reserve one compact gap below the lifted plaque so the enlarged ability art
                          // starts after its lower rim instead of sliding underneath it.
                          height: `${Math.round(metrics.gapPx)}px`,
                          transform: `translateY(calc(-50% - ${Math.round(metrics.gapPx * 0.5)}px))`,
                      }
                    : // The wells below are lifted into their plaque and carry transforms of their own, so
                      // they open a later stacking context and used to paint over the caption. The plaque
                      // owns that overlap: it stays legible and the tile that reaches it slides beneath.
                      { position: "relative", zIndex: 7, top: titleOffsetY }
            }
        >
            <SectionTitle
                title={title}
                metrics={metrics}
                displayFont
                heightScale={titleHeightScale}
                leftRuleLiftPx={leftRuleLiftPx}
                rightRuleLiftPx={rightRuleLiftPx}
            />
        </Box>
        {children}
    </Box>
);

/** The unit readout now lives inside the sidebar's single outer frame. This wrapper only reserves room
 * for the section plaque; it deliberately has no second full-height frame competing with the sidebar. */
const unitDetailsShellSx = (metrics: ISidebarMetrics) =>
    ({
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 0,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        padding: `0 ${Math.max(2, Math.round(metrics.padPx * 0.16))}px`,
        // The fit-scaled card is narrower than the sidebar. Portrait and stats counter that horizontal
        // scale and must be allowed to reach the outer viewport, whose frame supplies the final clip.
        overflow: "visible",
    }) as const;

// Just the tiles. Split out of EffectRow so the Buffs section can put buff tiles and synergy badges under
// a single caption.
const EffectTiles: React.FC<{
    effects: IVisibleImpact[];
    title: string;
    metrics: ISidebarMetrics;
    /** See SynergiesRow's `inline`: hand the tiles to the parent's horizontal strip. */
    inline?: boolean;
}> = ({ effects, title, metrics, inline = false }) => {
    if (!effects.length) return null;

    return (
        <>
            <Box
                sx={{
                    display: inline ? "contents" : "flex",
                    flexDirection: "row",
                    flexWrap: "nowrap",
                    width: inline ? undefined : "max-content",
                    minWidth: inline ? undefined : "100%",
                    gap: `${metrics.gapPx * 0.6}px`,
                }}
            >
                {effects.map((effect, index) => (
                    <Tooltip
                        key={`${title}-${effect.name}-${effect.smallTextureName}-${index}`}
                        title={`${t(effect.name)}: ${withoutFinalPeriod(t(effect.description))}${effect.laps > 0 && effect.laps !== Number.MAX_SAFE_INTEGER && effect.laps !== HoCConstants.NUMBER_OF_LAPS_TOTAL ? tf(effect.laps === 1 ? " (remaining {count} lap)" : " (remaining {count} laps)", { count: effect.laps }) : ""}`}
                        describeChild
                    >
                        <Box
                            tabIndex={0}
                            aria-label={t(effect.name)}
                            data-help-cursor
                            sx={{
                                position: "relative",
                                display: "inline-flex",
                                width: `${effectTileSize(metrics)}px`,
                                height: `${effectTileSize(metrics)}px`,
                                flex: "none",
                                // Same tile frame as the ability cells — see the handoff.
                                borderRadius: effect.isAura ? "50%" : "15%",
                                border: `${EFFECT_TILE_BORDER_PX}px solid #0d0906`,
                                boxShadow: "inset 0 0 0 1px rgba(150,130,98,.22), 0 2px 6px rgba(0,0,0,.7)",
                                ...inspectionTileHoverSx,
                            }}
                        >
                            <Box
                                component="img"
                                // @ts-ignore: images index signature
                                src={images[effect.smallTextureName]}
                                // The buffs/debuffs rows remount on every active-unit swap (each replayed
                                // action); sync decoding paints cached tiles on the same frame instead of
                                // flashing one blank frame per swap.
                                decoding="sync"
                                sx={{
                                    width: "100%",
                                    maxWidth: "100%",
                                    height: "auto",
                                    aspectRatio: "1",
                                    objectFit: "contain",
                                    zIndex: 3,
                                    borderRadius: effect.isAura ? "50%" : undefined,
                                    imageRendering: "auto",
                                    transform: "translateZ(0)",
                                    transition: "opacity 160ms ease-out, transform 160ms ease-out",
                                    willChange: "opacity, transform",
                                }}
                            />
                            {effect.baseAttackReduction === undefined ? (
                                <StackCountBadge
                                    stacks={effect.stacks}
                                    minimum={effect.name === HoCConstants.TRIUMPHANT_ROAR ? 1 : undefined}
                                    tileSize={effectTileSize(metrics)}
                                />
                            ) : (
                                <BaseAttackLossBadge
                                    amount={effect.baseAttackReduction}
                                    tileSize={effectTileSize(metrics)}
                                />
                            )}
                        </Box>
                    </Tooltip>
                ))}
            </Box>
        </>
    );
};

const BaseAttackLossBadge: React.FC<{ amount: number; tileSize: number }> = ({ amount, tileSize }) => {
    const text = amount.toLocaleString(intlLocale(), { useGrouping: false, maximumFractionDigits: 1 });
    return (
        <StatusCornerBadge
            value={`−${text}`}
            label={tf("{amount} base attack lost", { amount: text })}
            tileSize={tileSize}
        />
    );
};

/**
 * One cell of the stat plate. Optionally carries a second stat beside the first — morale and luck share a
 * cell so a creature with extra (ranged) stats still fits the fixed three-row grid.
 */
/**
 * One icon + number.
 *
 * forwardRef, and it spreads whatever else it is given onto the Box, because every one of these is wrapped
 * in a <Tooltip>. MUI hands its child the hover/focus handlers and a ref by cloning it; a plain function
 * component silently drops both, and the stat explanations stop appearing on hover with nothing in the
 * console to say why. If this stops forwarding, the tooltips go quiet again.
 */
// Every figure on this plate is the final effective value. Buff/debuff deltas are intentionally omitted:
// the compact card should answer "what is the stat now?" without showing the arithmetic that produced it.

const StatValue = React.forwardRef<
    HTMLDivElement,
    {
        icon: React.ReactElement<Record<string, unknown>> | string;
        value: string | number;
        color: string;
        metrics: ISidebarMetrics;
    } & React.HTMLAttributes<HTMLDivElement>
>(({ icon, value, color, metrics, ...tooltipProps }, ref) => (
    <Box
        ref={ref}
        {...tooltipProps}
        data-help-cursor
        sx={{ display: "inline-flex", alignItems: "center", width: "fit-content", minWidth: 0 }}
    >
        {typeof icon === "string" ? (
            <Box
                component="img"
                src={icon}
                alt=""
                aria-hidden
                sx={{
                    width: `${metrics.statIconPx}px`,
                    height: `${metrics.statIconPx}px`,
                    mr: "3px",
                    flex: "none",
                    objectFit: "contain",
                }}
            />
        ) : (
            React.cloneElement(icon, {
                sx: { color, fontSize: `${metrics.statIconPx}px`, pr: "3px", flex: "none" },
            })
        )}
        <Typography
            fontSize={`${metrics.statFontRem * 1.15}rem`}
            component="span"
            sx={{ whiteSpace: "nowrap", fontWeight: 600, fontSynthesis: "weight" }}
        >
            {value}
        </Typography>
    </Box>
));
StatValue.displayName = "StatValue";

/** Where the portrait's top edge lands on the banner, as a share of the art's height — just under the
 *  crossbar's valance, which is the last thing on the cloth now that the crenellated line has been cut out
 *  of it. This is the anchor: how tall the banner draws, how far it reaches above the card and where the
 *  name sits all follow from it.
 *
 *  It has to be an anchor rather than a consequence. Solving the height off the name instead left the lift
 *  tending to a fixed share of the height while this stayed at its own, so the two crossed and the art's
 *  head cut further into the portrait the larger the card got. */
const BANNER_PORTRAIT_TOP = 0.1229;

/** How far the name clears the very top of the banner. Zero: the row starts on the banner's own top edge,
 *  and its line-height already carries half-leading above the letters, so nothing actually touches the
 *  crossbar. */
const NAME_TOP_PAD_PX = 6;
/** The stat plate's own 2px rim. The banner's hem runs down behind it, so no strip of bare card shows between
 *  bright cloth and the plate — that gap plus the near-black rim read as a black rule under the banner. */
const STAT_PLATE_RIM_PX = 2;

/** The complete pink-boundary card uses the exact 190:256 pick-stage silhouette at full content width. */
const portraitBoxPx = (metrics: ISidebarMetrics): number => Math.round(metrics.contentWidth);

/** The name plaque keeps the shared section geometry, but its type fills the height: 2px vertical padding
 *  and the same 1px transparent border on both sides. */
const nameTextHeightPx = (metrics: ISidebarMetrics): number => Math.round(metrics.sectionTitleRem * 1.45 * 16) + 4 + 2;

/**
 * Everything the banner and the name row are laid out from, solved in one place so the pieces cannot drift.
 *
 * The crest lands on the top of the portrait; the hem runs down behind the stat plate's rim; and the name is
 * centred on the strip of plain cloth between the crossbar and the crest. The banner's top edge is already at
 * the panel's top — which is the screen's top, where nothing clips, it simply is not there — so the name's
 * room has to come out of the card, not out of a further lift.
 */
const bannerLayout = (metrics: ISidebarMetrics) => {
    const portrait = portraitBoxPx(metrics);
    const columnGap = Math.round(metrics.gapPx * 0.5);
    const overhang = columnGap + STAT_PLATE_RIM_PX;
    const height = Math.round(portrait / CREATURE_PORTRAIT_ASPECT);
    const crest = Math.round(BANNER_PORTRAIT_TOP * height);
    const text = nameTextHeightPx(metrics);
    // Hard to the top of the banner rather than centred in the cloth below the crossbar: the crest is thick,
    // and splitting the run left the name sitting on it. Everything the name does not take goes to the
    // portrait, which is what closes the gap of bare cloth that opened between the two.
    //
    // These margins are the entire distance from the banner's top to the portrait — the card's column gap
    // sits lower down, between the portrait and the plate, not under this line. Counting it here pushed the
    // banner's top up past the panel's own edge.
    const above = NAME_TOP_PAD_PX;
    const below = Math.max(0, crest - above - text);
    const lift = above + text + below;
    const portraitHeight = Math.max(60, height - lift - overhang);
    return { portrait, portraitHeight, above, below, lift, overhang, height };
};

const StatItem: React.FC<{
    icon: React.ReactElement<Record<string, unknown>> | string;
    value: string | number;
    tooltip: string;
    color: string;
    metrics: ISidebarMetrics;
    secondIcon?: React.ReactElement<Record<string, unknown>> | string;
    secondValue?: string | number;
    secondColor?: string;
    secondTooltip?: string;
}> = ({ icon, value, tooltip, color, metrics, secondIcon, secondValue, secondColor, secondTooltip }) => {
    const first = <StatValue icon={icon} value={value} color={color} metrics={metrics} />;

    return (
        <Box
            sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                minWidth: 0,
                // Per the handoff each stat sits in its own shallow recess inside the stone plate. Every
                // cell is one grid track wide, so the block is the same three-up shape for every creature.
                padding: "3px 6px",
                borderRadius: "5px",
                background: "rgba(0,0,0,.32)",
                boxShadow: "inset 0 0 0 1px rgba(150,130,98,.14)",
            }}
        >
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexWrap: "nowrap",
                    minWidth: 0,
                    gap: "4px",
                    // The portrait/stat shell cancels the card's horizontal fit scale so its containers
                    // still meet the sidebar rails. Reapply that scale only to the icon/value group: its
                    // X and Y factors are equal again, preserving the original glyph and icon proportions.
                    transform: "scaleX(var(--sidebar-card-fit-scale, 1))",
                    transformOrigin: "center",
                }}
            >
                <Tooltip title={t(tooltip)}>{first}</Tooltip>
                {secondIcon && secondValue !== undefined && (
                    <Tooltip title={t(secondTooltip ?? "")}>
                        <StatValue
                            icon={secondIcon}
                            value={secondValue}
                            color={secondColor ?? color}
                            metrics={metrics}
                        />
                    </Tooltip>
                )}
            </Box>
        </Box>
    );
};

// Keep portrait decoding, tuning and the held-image handoff out of the stat/effect render tree.
const SelectedUnitPortrait = React.memo(function SelectedUnitPortrait({
    unitId,
    unitTeam,
    creatureId,
    animatePortrait,
    onImageLoaded,
    portraitHeight,
}: {
    creatureId: number;
    unitId?: string;
    unitTeam?: number;
    animatePortrait: boolean;
    onImageLoaded: () => void;
    portraitHeight: number;
}) {
    // The cutout and the faction background are different files, and the cutout is large enough that a
    // synchronous decode lets the background paint first. Keep the previous pair on screen until both
    // new files have decoded, then swap them on the same frame. The name and the stats still follow the
    // live unit.
    const portraitReady = isLeftSidebarPortraitReady(creatureId, animatePortrait);
    const [heldPortraitId, setHeldPortraitId] = useState<number | undefined>(undefined);
    useEffect(() => {
        let cancelled = false;
        // A cached selection must become the held picture immediately too; otherwise the next cold
        // selection falls back to an older creature while an optional atlas is still loading.
        if (isLeftSidebarPortraitReady(creatureId, animatePortrait)) setHeldPortraitId(creatureId);
        const portraitWarm = warmLeftSidebarPortrait(creatureId, animatePortrait);
        void portraitWarm.then((ready) => {
            if (ready && !cancelled) setHeldPortraitId(creatureId);
        });
        return () => {
            cancelled = true;
            clearLeftSidebarPortraitSelection(creatureId, portraitWarm);
        };
    }, [creatureId, animatePortrait]);
    const displayedCreatureId = displayedSidebarCreatureId(creatureId, heldPortraitId, portraitReady);
    useEffect(() => {
        if (displayedCreatureId !== undefined) pinLeftSidebarPortrait(displayedCreatureId, animatePortrait);
    }, [displayedCreatureId, animatePortrait]);
    const sidebarPortraitArt =
        displayedCreatureId === undefined ? {} : resolveLeftSidebarPortraitArt(displayedCreatureId);
    // A still inspection shows the same frame-zero poster a selection starts from, so selecting the unit only
    // starts playback instead of swapping a separate cutout for the animation.
    const resolvedAnimation =
        displayedCreatureId === undefined
            ? null
            : resolveIntegratedArbalesterPortrait(
                  displayedCreatureId,
                  resolveLeftSidebarPortraitAnimation(displayedCreatureId),
              );
    const portraitAnimationConfig = showsSidebarAnimationFrame(resolvedAnimation, animatePortrait)
        ? resolvedAnimation
        : null;
    const [sidebarPortraitTuning, setSidebarPortraitTuning] = useState<LeftSidebarPortraitTuning>(() =>
        displayedCreatureId === undefined
            ? { ...DEFAULT_LEFT_SIDEBAR_PORTRAIT_TUNING }
            : resolveLeftSidebarPortraitTuning(displayedCreatureId),
    );
    useEffect(() => {
        const syncTuning = () =>
            setSidebarPortraitTuning(
                displayedCreatureId === undefined
                    ? { ...DEFAULT_LEFT_SIDEBAR_PORTRAIT_TUNING }
                    : resolveLeftSidebarPortraitTuning(displayedCreatureId),
            );
        const syncStoredTuning = (event: StorageEvent) => {
            if (event.key === LEFT_SIDEBAR_PORTRAIT_TUNING_STORAGE_KEY) syncTuning();
        };

        syncTuning();
        window.addEventListener(LEFT_SIDEBAR_PORTRAIT_TUNING_EVENT, syncTuning);
        window.addEventListener("storage", syncStoredTuning);
        return () => {
            window.removeEventListener(LEFT_SIDEBAR_PORTRAIT_TUNING_EVENT, syncTuning);
            window.removeEventListener("storage", syncStoredTuning);
        };
    }, [displayedCreatureId]);
    const portraitAlt =
        displayedCreatureId === undefined
            ? (UNIT_ID_TO_NAME[creatureId] ?? "Creature")
            : (UNIT_ID_TO_NAME[displayedCreatureId] ?? "Creature");
    const {
        artScale: portraitArtScale,
        artOffsetX: portraitOffsetX,
        artOffsetY: portraitOffsetY,
    } = sidebarPortraitTuning;
    const portraitArtScaleX = LEFT_SIDEBAR_ART_SCALE_X * (sidebarPortraitArt.artScaleX ?? 1);
    const portraitSource = portraitAnimationConfig
        ? sidebarPortraitFirstFrame(portraitAnimationConfig).src
        : sidebarPortraitArt.source;
    const portraitUsesFraming = !portraitAnimationConfig && sidebarPortraitArt.usesFraming !== false;
    const portraitFit = portraitAnimationConfig ? "contain" : sidebarPortraitArt.fit;
    const portraitBaseScale = portraitAnimationConfig ? 1 : sidebarPortraitArt.baseScale;
    const portraitAtlasSource = portraitAnimationConfig?.src;
    const portraitAtlasMeta = portraitAnimationConfig?.meta;
    const portraitPages = portraitAnimationConfig?.pages;
    const portraitPlayback = leftSidebarPortraitPlayback(portraitAlt);
    // Live stat/impact changes keep the complete mounted portrait intact. Only its actual source,
    // authored framing, animation, or responsive size needs to reconcile this image-heavy subtree.
    const sidebarPortrait = React.useMemo(
        () =>
            displayedCreatureId === undefined ? null : (
                <CreaturePortraitImage
                    creatureId={displayedCreatureId}
                    unitId={unitId}
                    unitTeam={unitTeam}
                    alt={t(portraitAlt)}
                    artScale={portraitArtScale * LEFT_SIDEBAR_ART_SCALE}
                    artScaleX={portraitArtScaleX}
                    backgroundFit="fill"
                    artOffsetX={portraitOffsetX}
                    artOffsetY={portraitOffsetY}
                    artSource={portraitSource}
                    artSourceUsesFraming={portraitUsesFraming}
                    artFit={portraitFit}
                    artBaseScale={portraitBaseScale}
                    highQualityArt
                    sx={{ width: "100%", height: "100%", bgcolor: "transparent" }}
                    imageStyle={{ transition: "none", imageRendering: "auto" }}
                    animatedArtSource={portraitAtlasSource}
                    renderArt={
                        portraitAtlasMeta
                            ? (art) => (
                                  <SidebarPortraitAnimation
                                      key={portraitAtlasSource}
                                      art={art}
                                      config={{
                                          src: portraitAtlasSource!,
                                          meta: portraitAtlasMeta,
                                          pages: portraitPages,
                                      }}
                                      onLoaded={onImageLoaded}
                                      maxHeight={portraitHeight}
                                      playback={portraitPlayback}
                                      play={animatePortrait}
                                  />
                              )
                            : undefined
                    }
                />
            ),
        [
            displayedCreatureId,
            unitId,
            unitTeam,
            portraitAlt,
            portraitArtScale,
            portraitArtScaleX,
            portraitOffsetX,
            portraitOffsetY,
            portraitSource,
            portraitUsesFraming,
            portraitFit,
            portraitBaseScale,
            portraitAtlasSource,
            portraitAtlasMeta,
            portraitPages,
            portraitHeight,
            portraitPlayback,
            onImageLoaded,
            animatePortrait,
        ],
    );
    return sidebarPortrait ?? <Box sx={{ position: "absolute", inset: 0, bgcolor: "#090806" }} />;
});

/** Whether the effects box, `available` px tall down to the footer, has room for a second row of buffs. */
export const fitsTwoBuffRows = (available: number, effectRowStep: number, buffRowStep: number, gapPx: number) =>
    available >= buffRowStep * 2 + effectRowStep + gapPx * 8;

const UnitStatsLayout: React.FC<{
    unitProperties: UnitProperties;
    damageRange: string;
    attackTypeSelected: AttackType;
    attackDamage: number;
    meleeArmor: number;
    rangeArmor: number;
    stepsMod: number;
    hasDifferentRangeArmor: boolean;
    isDarkMode: boolean;
    metrics: ISidebarMetrics;
    largeTextureName: string;
    images: { [key: string]: string };
    onImageLoaded: () => void;
    abilities: IVisibleImpact[];
    buffs: IVisibleImpact[];
    debuffs: IVisibleImpact[];
    hasBreakApplied: boolean;
    team: TeamType;
    animatePortrait: boolean;
}> = ({
    unitProperties,
    damageRange,
    attackTypeSelected,
    attackDamage,
    meleeArmor,
    rangeArmor,
    stepsMod,
    hasDifferentRangeArmor,
    isDarkMode,
    metrics,
    largeTextureName,
    images,
    onImageLoaded,
    abilities,
    buffs,
    debuffs,
    hasBreakApplied,
    team,
    animatePortrait,
}) => {
    const creatureId = UNIT_NAME_TO_ID[unitProperties.name.trim()];
    const animationConfig = creatureId === undefined ? getDefaultAnimationConfig(unitProperties.name) : null;
    const rangedStats = getSidebarRangedStats(unitProperties);
    // Gravebound or Hamstrung grounds a flyer: it walks, so the movement cell shows a walker. Read from the
    // debuff names, which a ranked snapshot carries as well as the sandbox.
    const grounded =
        unitProperties.movement_type === MovementVals.FLY && isGroundedByDebuffNames(unitProperties.applied_debuffs);
    const fliesNow = unitProperties.movement_type === MovementVals.FLY && !grounded;

    // Order matters: the seven stats every creature has come first, in a fixed sequence, and the handful
    // that only some carry are appended after them. Otherwise a conditional cell in the middle re-seats
    // everything behind it, and the same stat lands in a different grid slot from one creature to the next.
    const statsContent = (
        <>
            <StatItem
                icon={images.stat_health_gold_v2}
                value={`${formatSidebarStat(unitProperties.hp)}/${formatSidebarStat(unitProperties.max_hp)}`}
                tooltip="Current/max Health Points"
                color="#ff4d4d"
                metrics={metrics}
            />
            <StatItem
                icon={images.stat_damage_gold_v2}
                value={damageRange}
                tooltip="Attack spread"
                color="#c0c0c0"
                metrics={metrics}
            />
            <StatItem
                icon={
                    attackTypeSelected === AttackVals.RANGE
                        ? images.stat_ranged_attack_gold_v2
                        : images.stat_melee_attack_gold_v2
                }
                value={formatSidebarStat(attackDamage)}
                tooltip="Attack type and multiplier"
                color={attackTypeSelected === AttackVals.RANGE ? "#ffd700" : "#a52a2a"}
                metrics={metrics}
            />
            <StatItem
                icon={images.stat_armor_gold_v2}
                value={formatSidebarStat(meleeArmor)}
                tooltip={hasDifferentRangeArmor ? "Armor against melee attacks" : "Armor"}
                color="#4682b4"
                metrics={metrics}
                // A creature that armours differently against arrows shows both figures in ONE cell, the
                // way morale and luck share theirs. They are the same stat read against two attack types,
                // so splitting them across the grid made the pair read as unrelated -- and the second cell
                // only existed for some creatures, which shifted every stat after it.
                secondIcon={hasDifferentRangeArmor ? images.stat_ranged_armor_gold_v2 : undefined}
                secondValue={hasDifferentRangeArmor ? formatSidebarStat(rangeArmor) : undefined}
                secondColor="#f4a460"
                secondTooltip="Armor against ranged attacks"
            />
            <StatItem
                icon={images.stat_magic_resist_gold_v2}
                value={`${formatSidebarStat(unitProperties.magic_resist_mod || unitProperties.magic_resist)}%`}
                tooltip="Magic resist in %"
                color="#8a2be2"
                metrics={metrics}
            />
            {/* Movement range and initiative share a cell: both answer "how does this stack move through
                the turn", and pairing them keeps the plate at seven fixed slots. */}
            <StatItem
                icon={fliesNow ? images.stat_fly_gold_v2 : images.stat_walk_gold_v2}
                // OWNER call: show the exact fractional stat (Elf's 2.93), with insignificant trailing
                // zeroes dropped — and since 2026-08-06 the ENGINE moves on the same pure fraction (no rounding:
                // a straight cell costs 1, a diagonal ~1.41, Trent's own vines 0), so the display and
                // the board can no longer disagree.
                value={formatSidebarStat(unitProperties.steps + stepsMod)}
                tooltip={
                    grounded
                        ? "Grounded: walks until Gravebound or Hamstrung wears off. Movement budget in cells: straight costs 1, diagonal ~1.41"
                        : "Movement budget in cells: straight costs 1, diagonal ~1.41 — spent exactly, no rounding"
                }
                color={fliesNow ? "#00ff7f" : "#8b4513"}
                metrics={metrics}
                secondIcon={images.stat_initiative_gold_v2}
                secondValue={formatSidebarStat(unitProperties.initiative)}
                secondColor={isDarkMode ? "#f5fefd" : "#000000"}
                secondTooltip="Units with higher initiative turn first"
            />
            {/* Morale and luck share one cell. They are the two smallest, most closely related numbers, and
                pairing them buys back a slot — a ranged creature carries enough extra stats to spill onto a
                fourth row otherwise, which moved everything below the plate. */}
            <StatItem
                icon={images.stat_morale_gold_v2}
                value={formatSidebarStat(Math.round(unitProperties.morale))}
                tooltip="Morale grants extra actions, and adds movement steps once the map starts narrowing"
                color={isDarkMode ? "#ffff00" : "#DC4D01"}
                metrics={metrics}
                secondIcon={images.stat_luck_gold_v2}
                secondValue={formatSidebarStat(Math.round(unitProperties.luck + unitProperties.luck_mod))}
                secondColor="#ff4040"
                secondTooltip="Luck raises damage rolls and the power of abilities"
            />
            {/* Spellbook scroll count: the only readout of how many casts a spellcaster has left —
                without it, answering that question means opening the spellbook. */}
            {unitProperties.can_cast_spells && (
                <StatItem
                    icon={images.stat_scroll_gold_v2}
                    value={formatSidebarStat(unitProperties.spells.length)}
                    tooltip="Magic scrolls left to cast"
                    color="#add8e6"
                    metrics={metrics}
                />
            )}
            {/* Range and ammunition share the final cell so shooters with scrolls still fit three rows.
                Keep the count visible at zero, when the player needs to know the quiver is exhausted. */}
            {rangedStats && (
                <StatItem
                    icon={images.stat_shot_range_gold_v2_arc}
                    value={formatSidebarStat(rangedStats.shotDistance)}
                    tooltip="Ranged shot distance in cells"
                    color="#ffff00"
                    metrics={metrics}
                    secondIcon={images.stat_ammo_gold_v2}
                    secondValue={formatSidebarStat(rangedStats.remainingShots)}
                    secondColor="#cd5c5c"
                    secondTooltip="Number of ranged shots"
                />
            )}
        </>
    );
    // The Buffs well is the ONLY place synergies appear — the sidebar's old strip and ranked's top-left
    // panel are both gone — so every synergy the army carries shows here, after the status icons. Two are asked
    // about per creature rather than per army, because for most creatures they are simply untrue: Might's
    // aura range only pays off for a stack that emits an aura itself, and Nature's armour bonus is handed
    // to flyers only.
    const unitSynergies = ((unitProperties as UnitProperties).synergies as string[]) ?? [];
    const emitsAura = abilities.some((ability) => ability.isAura);
    const isFlyingUnit = unitProperties.movement_type === MovementVals.FLY;
    const shownSynergies = unitSynergies.filter(
        (synergyKey) =>
            (emitsAura || !isAuraRangeSynergy(synergyKey)) && (isFlyingUnit || !isFlyArmorSynergy(synergyKey)),
    );

    // Temporary effects lead both wells, newest application first. Permanent bonuses follow.
    const orderedBuffs = orderSidebarBuffs(buffs);
    const orderedDebuffs = orderSidebarDebuffs(debuffs);
    // Three stat rows, always — the well below scrolls if a creature carries more than nine.
    const statRowHeight = Math.round(metrics.statIconPx + 12);
    const statWellHeight = statRowHeight * 3 + STAT_ROW_GAP * 2;
    // Abilities keep one row and scroll horizontally when more tiles are present.
    const abilityWellHeight = abilityTileSize(metrics) + INSPECTION_TILE_HOVER_INSET_PX * 2;
    // A viewport shows exactly one complete row, including its gap. Keep the fractional CSS pitch
    // so long lists never drift between wheel steps; the final padding lets the last row align too.
    const effectRowStep = effectTileSize(metrics) + metrics.gapPx * 0.6;
    const buffRowStep = effectRowStep + (shownSynergies.length ? SYNERGY_LEVEL_INDICATOR_HEIGHT_PX : 0);
    const effectWellHeight = effectRowStep + INSPECTION_TILE_HOVER_INSET_PX;
    // The Debuffs well sits below its lowered plaque; the offset matches the visible gap under Buffs.
    const debuffWellOffsetY = Math.round(metrics.gapPx * 0.5) + 2;
    const effectsRef = React.useRef<HTMLDivElement>(null);
    // The room left down to the footer bounds the effects box (it scrolls past that). It is written straight
    // onto the element: a new unit almost always changes it, and as React state it re-rendered every stat row
    // a frame after each turn switch (2026-11-26). Only the two-row decision below is state.
    const [roomForTwoBuffRows, setRoomForTwoBuffRows] = React.useState<boolean>();
    const [effectsWidth, setEffectsWidth] = React.useState<number>();
    React.useLayoutEffect(() => {
        const effects = effectsRef.current;
        const sidebar = effects?.closest(".Sidebar");
        const footer = sidebar?.querySelector<HTMLElement>("[data-sidebar-footer]");
        const card = effects?.closest(".SidebarCard");
        if (!effects || !footer || !sidebar) return;

        const measure = () => {
            const rect = effects.getBoundingClientRect();
            const scale = rect.width / effects.offsetWidth;
            if (!(scale > 0)) return;
            const next = Math.max(0, Math.floor((footer.getBoundingClientRect().top - rect.top) / scale) - 2);
            effects.style.maxHeight = `${next}px`;
            const twoRows = fitsTwoBuffRows(
                next - INSPECTION_TILE_HOVER_INSET_PX * 2,
                effectRowStep,
                buffRowStep,
                metrics.gapPx,
            );
            setRoomForTwoBuffRows((current) => (current === twoRows ? current : twoRows));
            setEffectsWidth((current) => (current === effects.offsetWidth ? current : effects.offsetWidth));
        };
        const observer = new ResizeObserver(measure);
        observer.observe(sidebar);
        observer.observe(footer);
        if (card) observer.observe(card);
        card?.addEventListener("transitionend", measure);
        measure();
        return () => {
            observer.disconnect();
            card?.removeEventListener("transitionend", measure);
        };
    }, [unitProperties.name, metrics.gapPx, effectRowStep, buffRowStep]);

    const buffCount = orderedBuffs.length + shownSynergies.length;
    // The empty Buffs heading stays visible, but it must not reserve two rows above Debuffs.
    // Each icon advances one tile plus the row gap. The well's frame margin, padding and scrollbar
    // gutter come off the available width. A second row opens only when the first cannot hold them all.
    const buffsPerRow =
        effectsWidth === undefined
            ? 4
            : Math.max(
                  1,
                  Math.floor(
                      (effectsWidth - 20 - INSPECTION_TILE_HOVER_INSET_PX + metrics.gapPx * 0.6) / effectRowStep,
                  ),
              );
    const visibleBuffRows = buffCount > buffsPerRow && (roomForTwoBuffRows ?? true) ? 2 : 1;
    const buffWellHeight = visibleBuffRows * buffRowStep + INSPECTION_TILE_HOVER_INSET_PX;
    React.useLayoutEffect(() => {
        // Start at the Buffs plaque instead of scrolling it underneath the ability row.
        if (effectsRef.current) effectsRef.current.scrollTop = 0;
    }, [unitProperties.name]);
    const layout = bannerLayout(metrics);
    const portraitHeight = layout.portraitHeight;
    // The frame itself closes on the centre of the Abilities divider. PanelSection first advances by the
    // card gap, then lifts its title wrapper by one full section gap; half of the plaque's rendered height
    // lands the border exactly on the horizontal rules running through the plaque centre.
    const abilityTitleHeightPx = metrics.sectionTitleRem * 1.1 * 16 + 12;
    // The right-hand divider follows the actual lower edge of the creature artwork: only a shallow step
    // above the regular Abilities axis. The portrait uses the same boundary, so no fragment hangs below it.
    const abilityRightStepPx = Math.round(abilityTitleHeightPx * UNIT_SECTION_PLAQUE_HEIGHT_SCALE * 0.32);
    const abilityDividerCenterExtensionPx = Math.round(
        Math.round(metrics.gapPx * 0.5) - Math.round(metrics.gapPx) + abilityTitleHeightPx * 0.5,
    );

    return (
        <Box
            sx={{
                position: "relative",
                width: "100%",
                height: "100%",
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                gap: `${Math.round(metrics.gapPx * 0.5)}px`,
            }}
        >
            {/* The creature fills the complete pick-card silhouette. Stats are an overlay on its lower
                portion, so they no longer add a second block below the image or change the card height. */}
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "stretch",
                    gap: `${Math.round(metrics.gapPx * 0.5)}px`,
                    // Expand portrait, stats and their frame through both authored padding layers to the
                    // physical left-panel edges. The rail overlays that larger silhouette without thickening.
                    width: "calc(100% + var(--sidebar-card-left-bleed, 0px) + var(--sidebar-card-right-bleed, 0px))",
                    ml: "calc(-1 * var(--sidebar-card-left-bleed, 0px))",
                    flex: "0 1 auto",
                    minHeight: 0,
                    // useFitScale may shrink the complete card to fit a short sidebar. Restore only this
                    // block's horizontal size so portrait and stats still touch the two inner frame rails.
                    transform: "scaleX(var(--sidebar-card-inverse-fit-scale, 1))",
                    transformOrigin: "top center",
                    position: "relative",
                    zIndex: 4,
                    // Keep only the selected frame's inner bronze/dark line. The broad carved outer rail is
                    // intentionally removed so the portrait and stats remain visible all the way to the
                    // panel edges. Name and Abilities plaques stay above this contour; the sidebar's own
                    // authored metal rails now run uninterrupted above the complete card as a HUD overlay.
                    "&::after": {
                        content: '""',
                        position: "absolute",
                        // The artwork may overscan above the viewport; the frame itself begins on the visible
                        // panel edge so its upper mitres are never clipped off-screen.
                        top: `calc(${-layout.lift - layout.overhang}px - var(--sidebar-card-frame-top-gap, 0px))`,
                        right: 0,
                        // Close exactly on the Abilities divider; the ability tiles sit outside the frame.
                        bottom: `${-abilityDividerCenterExtensionPx}px`,
                        left: 0,
                        zIndex: 5,
                        boxSizing: "border-box",
                        border: "1px solid rgba(9, 7, 5, 0.98)",
                        borderBottom: 0,
                        borderTop: 0,
                        boxShadow: "inset 0 0 0 1px rgba(151, 104, 54, 0.82), inset 0 0 0 2px rgba(4, 4, 3, 0.78)",
                        // Keep the selected-card side rails only; the painted flag owns its upper edge.
                        // Side framing ends cleanly at the Abilities divider.
                        clipPath:
                            "polygon(0 0, 3px 0, 3px 100%, calc(100% - 3px) 100%, calc(100% - 3px) 0, 100% 0, 100% 100%, 0 100%)",
                        pointerEvents: "none",
                    },
                }}
            >
                <Box
                    sx={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        position: "relative",
                        // The block is taller than the art so the glow has somewhere to go. Every layer is
                        // sized off the portrait and stays inside the bar's width — when they were fixed
                        // 470px discs the sidebar's `overflowX: hidden` sliced them into a visible black
                        // rectangle around the icon.
                        // Hugs the art. The flame layers are absolutely positioned, so they spill past this
                        // box without reserving any layout height — reserving it left a wide empty band
                        // between the name and the portrait, and again under it.
                        height: `${portraitHeight}px`,
                        minHeight: `${portraitHeight}px`,
                        flex: "0 0 auto",
                        overflow: "visible",
                        ...teamAuraKeyframes,
                    }}
                >
                    <Box
                        sx={{
                            // The portrait spans the complete card and remains visible through the
                            // translucent stat plate, matching the editor's full 190:256 canvas.
                            position: "absolute",
                            top: `calc(${-layout.lift - layout.overhang}px - var(--sidebar-card-top-extension, 0px))`,
                            left: 0,
                            right: 0,
                            zIndex: 1,
                            // Keep the authored top and width unchanged, extending the artwork until the
                            // card reaches the Abilities divider.
                            height: `calc(${layout.height + abilityDividerCenterExtensionPx}px + var(--sidebar-card-top-extension, 0px))`,
                            flex: "0 0 auto",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        {creatureId !== undefined ? (
                            <Box
                                sx={{
                                    position: "relative",
                                    width: "100%",
                                    height: "100%",
                                    clipPath: `inset(0 0 ${abilityRightStepPx}px 0)`,
                                }}
                            >
                                <SelectedUnitPortrait
                                    creatureId={creatureId}
                                    unitId={unitProperties.id}
                                    unitTeam={unitProperties.team}
                                    animatePortrait={animatePortrait}
                                    onImageLoaded={onImageLoaded}
                                    portraitHeight={portraitHeight}
                                />
                            </Box>
                        ) : animationConfig ? (
                            <AtlasAnimation
                                meta={animationConfig.meta}
                                src={animationConfig.imageSrc}
                                onLoaded={onImageLoaded}
                                maxHeight={portraitHeight}
                                uniformScale={LEFT_SIDEBAR_ART_SCALE}
                            />
                        ) : (
                            <Box
                                component="img"
                                // @ts-ignore: images index signature
                                src={images[largeTextureName]}
                                sx={{
                                    display: "block",
                                    width: "100%",
                                    maxHeight: "100%",
                                    height: "auto",
                                    objectFit: "contain",
                                    mx: "auto",
                                    transition: "opacity 120ms ease-out",
                                    imageRendering: "auto",
                                    transform: `translateZ(0) scale(${LEFT_SIDEBAR_ART_SCALE})`,
                                    transformOrigin: "center center",
                                }}
                                onLoad={onImageLoaded}
                                onError={onImageLoaded}
                            />
                        )}
                    </Box>
                    <Box
                        sx={{
                            minWidth: 0,
                            position: "absolute",
                            left: 0,
                            right: 0,
                            // Extend the translucent stats surface only through the remaining few pixels
                            // to the frame on the Abilities divider. Its top and stat positions stay fixed.
                            bottom: `${-abilityDividerCenterExtensionPx}px`,
                            zIndex: 2,
                            // Clip both surfaces at the divider, including beneath the plaque corners.
                            clipPath: `inset(0 0 ${abilityRightStepPx}px 0)`,
                            ...stonePlateSx,
                            paddingBottom: `calc(10px + ${abilityDividerCenterExtensionPx}px)`,
                            // Twenty-five percent transparent: the creature continues visibly behind the plate,
                            // while the stat cells and their labels retain full opacity and contrast.
                            background:
                                "repeating-linear-gradient(135deg, rgba(255,255,255,.012) 0 1px, transparent 1px 7px), linear-gradient(180deg, rgba(28,27,24,.75), rgba(9,9,8,.75))",
                            // The individual stat cells keep their frames; only the common brown frame
                            // around the complete plate is removed.
                            border: "none",
                            outline: "none",
                            outlineOffset: 0,
                            boxShadow: "inset 0 2px 12px rgba(0,0,0,.55)",
                        }}
                    >
                        {/* Exactly three columns by three rows. Armor, movement, morale and ranged stats
                            are paired so scroll count and remaining shots both fit without scrolling. */}
                        <ScrollWell height={statWellHeight}>
                            <Box
                                role="group"
                                aria-label={t("Unit stats")}
                                sx={{
                                    display: "grid",
                                    gridTemplateColumns: `repeat(${metrics.statColumns}, minmax(0, 1fr))`,
                                    gridAutoRows: `${statRowHeight}px`,
                                    // Full width, matching the turn card below it.
                                    width: "100%",
                                    columnGap: "8px",
                                    rowGap: `${STAT_ROW_GAP}px`,
                                    alignContent: "start",
                                }}
                            >
                                {statsContent}
                            </Box>
                        </ScrollWell>
                    </Box>
                </Box>
            </Box>

            {/* Abilities keep one row; effect wells below use the spare card height for visible rows. */}
            <PanelSection
                title={t("Abilities")}
                metrics={metrics}
                overlayTitle
                titleHeightScale={UNIT_SECTION_PLAQUE_HEIGHT_SCALE}
                leftRuleLiftPx={abilityRightStepPx}
                rightRuleLiftPx={abilityRightStepPx}
            >
                <IconScrollWell height={abilityWellHeight}>
                    <AbilityStack
                        abilities={abilities}
                        teamType={team}
                        metrics={metrics}
                        hasBreakApplied={hasBreakApplied}
                    />
                </IconScrollWell>
            </PanelSection>

            {/* Every spellcaster's scrolls, not only the Blacksmith's. */}
            {unitSpellEntries(unitProperties.name, unitProperties.spells).length > 0 && (
                <PanelSection title={t("Magic")} metrics={metrics} titleHeightScale={UNIT_SECTION_PLAQUE_HEIGHT_SCALE}>
                    <UnitSpells
                        unitName={unitProperties.name}
                        spells={unitProperties.spells}
                        size={abilityTileSize(metrics)}
                    />
                </PanelSection>
            )}

            {/* Keep effects in normal flow so the Buffs plaque cannot overlap the ability tiles. */}
            <Box
                ref={effectsRef}
                aria-label={t("Creature effects")}
                sx={{
                    width: "100%",
                    display: "flex",
                    flexDirection: "column",
                    flexShrink: 0,
                    "& > *": { flexShrink: 0 },
                    overflowY: "auto",
                    ...hocScrollSx,
                    gap: `${Math.round(metrics.gapPx * 0.5)}px`,
                }}
            >
                <PanelSection title={t("Buffs")} metrics={metrics} titleHeightScale={UNIT_SECTION_PLAQUE_HEIGHT_SCALE}>
                    {buffCount > 0 && (
                        <IconScrollWell height={buffWellHeight} offsetY={2} vertical rowStepPx={buffRowStep}>
                            {/* Additional buffs wrap into rows inside this fixed-height vertically scrolling well. */}
                            <Box
                                sx={{
                                    display: "flex",
                                    flexDirection: "row",
                                    flexWrap: "wrap",
                                    alignItems: "flex-start",
                                    alignContent: "flex-start",
                                    width: "100%",
                                    height: "max-content",
                                    minWidth: 0,
                                    gap: `${metrics.gapPx * 0.6}px`,
                                    pb: `${metrics.gapPx * 0.6}px`,
                                }}
                            >
                                {orderedBuffs.length > 0 && (
                                    <EffectTiles effects={orderedBuffs} title={t("Buffs")} metrics={metrics} inline />
                                )}
                                {/* Whole-fight synergy badges follow the status icons so newly applied
                                temporary buffs stay visible at the start of the well. */}
                                {shownSynergies.length > 0 && (
                                    <SynergiesRow
                                        synergies={shownSynergies}
                                        // Use the same authored width/height as the neighbouring buff image.
                                        // The synergy asset has no extra frame, so adding the buff border again
                                        // made its visible footprint larger than every ordinary tile.
                                        size={effectTileSize(metrics)}
                                        inline
                                    />
                                )}
                            </Box>
                        </IconScrollWell>
                    )}
                </PanelSection>

                <PanelSection
                    title={t("Debuffs")}
                    metrics={metrics}
                    titleHeightScale={UNIT_SECTION_PLAQUE_HEIGHT_SCALE}
                    titleOffsetY={Math.round(metrics.gapPx * 0.5)}
                >
                    <Box
                        sx={{
                            position: "relative",
                            width: "100%",
                            // Reserve the well's downward nudge too, or it spills past this box and the
                            // Buffs/Debuffs column reports overflow (a scrollbar beside empty sections).
                            height: `${effectWellHeight + debuffWellOffsetY}px`,
                            overflow: "visible",
                        }}
                    >
                        {/* The same wrapped, row-paged well the Buffs section uses. Debuffs used to be a
                            horizontal strip with a thin bottom rail of its own, so the two sections read as
                            two different controls and the overflowing tiles were reachable only sideways.
                            Include the lowered plaque in the offset so the visible gap matches Buffs. */}
                        <IconScrollWell
                            height={effectWellHeight}
                            offsetY={debuffWellOffsetY}
                            vertical
                            rowStepPx={effectRowStep}
                        >
                            <Box
                                sx={{
                                    display: "flex",
                                    flexDirection: "row",
                                    flexWrap: "wrap",
                                    alignItems: "flex-start",
                                    alignContent: "flex-start",
                                    width: "100%",
                                    height: "max-content",
                                    minWidth: 0,
                                    gap: `${metrics.gapPx * 0.6}px`,
                                    pb: `${metrics.gapPx * 0.6}px`,
                                }}
                            >
                                <EffectTiles effects={orderedDebuffs} title={t("Debuffs")} metrics={metrics} inline />
                            </Box>
                        </IconScrollWell>
                    </Box>
                </PanelSection>
            </Box>
        </Box>
    );
};

const AbilityStatusOverlay: React.FC<{ isAura?: boolean; label: string; color: string }> = ({
    isAura,
    label,
    color,
}) => (
    <Box
        sx={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            backgroundColor: "rgba(255, 255, 255, 0.6)",
            zIndex: 4,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: isAura ? "50%" : "15%",
            overflow: "hidden",
        }}
    >
        <Box
            sx={{
                color,
                fontWeight: "bold",
                transform: "rotate(-45deg)",
                fontSize: label === "STOLEN" ? "1em" : "1.2em",
                textShadow: "1px 1px 2px rgba(0, 0, 0, 0.5)",
                whiteSpace: "nowrap",
                userSelect: "none",
            }}
        >
            {label === "BREAK" ? t("Break").toLocaleUpperCase() : t(label)}
        </Box>
    </Box>
);

const UnitStatsListItemInner: React.FC<UnitStatsListItemProps> = ({
    unitProperties,
    overallImpact,
    factionType,
    animatePortrait = true,
}) => {
    const metrics = useSidebarMetrics();
    // The game renders dark-only; the light palette is gone, so this is a constant.
    const isDarkMode = true;
    const abilities: IVisibleImpact[] = overallImpact.abilities || [];
    const rawBuffs: IVisibleImpact[] = overallImpact.buffs || [];
    const rawDebuffs: IVisibleImpact[] = overallImpact.debuffs || [];
    // Hidden/Visible are the engine's Disguise state markers. The active Disguise aura already explains
    // concealment, so omit its duplicate Hidden tile and the default Visible marker from this sidebar.
    // Keep reading Hidden to decide whether the aura currently belongs in Buffs; never mutate game state.
    const isHidden = rawBuffs.some((buff) => buff.name === "Hidden");
    const buffs: IVisibleImpact[] = rawBuffs.filter(
        (buff) => buff.name !== "Hidden" && (isHidden || !isDisguise(buff.name)),
    );
    const debuffs: IVisibleImpact[] = rawDebuffs.filter((debuff) => debuff.name !== "Visible");
    const hasHandymanAbility = abilities.some((ability) => ability.name === "Handyman");
    const hasBreakApplied = debuffs.some((d) => d.name === "Break" && d.laps > 0);
    const onImageLoaded = useCallback(() => {}, []);

    const factionName = factionType ? ToFactionName[factionType] : "";
    const factionImageKey = factionName ? (`${factionName.toLowerCase()}_512` as ImageKey) : undefined;
    const factionSynergyGroups = factionName ? getFactionSynergyGroups(factionName) : [];

    if (factionName) {
        return (
            // @ts-ignore: MUI type mismatch
            <ListItem style={{ "--List-nestedInsetStart": "0px" }} nested>
                <Toggler
                    renderToggle={({ open, setOpen }) => (
                        <ListItemButton onClick={() => setOpen(!open)}>
                            <ListItemContent>
                                <Typography level="title-sm">{factionName}</Typography>
                            </ListItemContent>
                            <KeyboardArrowDownIcon />
                        </ListItemButton>
                    )}
                >
                    <List sx={{ gap: 0, p: 0 }}>
                        <Avatar
                            src={factionImageKey ? images[factionImageKey] : undefined}
                            variant="plain"
                            sx={{
                                zIndex: "modal",
                                width: "auto",
                                // The faction crest is decorative — it yields height first so the synergy
                                // ladder underneath stays whole on a short screen.
                                height: "auto",
                                maxHeight: `${metrics.portraitMax}px`,
                                overflow: "visible",
                                imageRendering: "auto",
                                transform: "translateZ(0)",
                                transition: "opacity 180ms ease-out",
                                mb: `${metrics.gapPx}px`,
                                "& img": { objectFit: "contain" },
                            }}
                        />
                        {factionSynergyGroups.length > 0 && (
                            <Box
                                sx={{
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: `${Math.round(metrics.gapPx * 0.6)}px`,
                                    pb: `${metrics.gapPx}px`,
                                }}
                            >
                                <Typography
                                    sx={{
                                        fontSize: `${0.78 * metrics.fontScale}rem`,
                                        fontWeight: 800,
                                        letterSpacing: 0,
                                        lineHeight: 1,
                                        textTransform: "uppercase",
                                    }}
                                >
                                    {t("Synergies")}
                                </Typography>
                                <Box
                                    sx={{
                                        display: "grid",
                                        // Two ladders side by side need ~110px each; below that they stack
                                        // instead of squeezing the labels into single letters per line.
                                        gridTemplateColumns: `repeat(${
                                            metrics.contentWidth >= 224 ? factionSynergyGroups.length : 1
                                        }, minmax(0, 1fr))`,
                                        gap: `${metrics.gapPx}px`,
                                    }}
                                >
                                    {factionSynergyGroups.map((group) => (
                                        <Box
                                            key={group[0]?.key ?? "synergy-group"}
                                            sx={{
                                                display: "flex",
                                                flexDirection: "column",
                                                gap: `${Math.round(metrics.gapPx * 0.6)}px`,
                                                minWidth: 0,
                                            }}
                                        >
                                            {group.map((synergy) => {
                                                const imageSize = Math.round(
                                                    (26 + synergy.level * 5) * metrics.fontScale,
                                                );
                                                return (
                                                    <Tooltip
                                                        key={synergy.key}
                                                        title={getSynergyTooltip(synergy.key, synergy.level)}
                                                        placement="bottom"
                                                    >
                                                        <Box
                                                            data-help-cursor
                                                            sx={{
                                                                display: "flex",
                                                                alignItems: "center",
                                                                gap: 0.75,
                                                                minWidth: 0,
                                                            }}
                                                        >
                                                            <Box
                                                                component="img"
                                                                src={
                                                                    SYNERGY_KEY_TO_IMAGE[
                                                                        synergy.key as keyof typeof SYNERGY_KEY_TO_IMAGE
                                                                    ]
                                                                }
                                                                sx={{
                                                                    width: `${imageSize}px`,
                                                                    height: `${imageSize}px`,
                                                                    flexShrink: 0,
                                                                    imageRendering: "auto",
                                                                    transform: "translateZ(0)",
                                                                }}
                                                            />
                                                            <Box sx={{ minWidth: 0 }}>
                                                                <Typography
                                                                    sx={{
                                                                        fontSize: `${0.72 * metrics.fontScale}rem`,
                                                                        fontWeight: 700,
                                                                        lineHeight: 1.05,
                                                                        overflowWrap: "anywhere",
                                                                    }}
                                                                >
                                                                    {t(synergy.label)}
                                                                </Typography>
                                                                <Typography
                                                                    sx={{
                                                                        color: "text.tertiary",
                                                                        fontSize: `${0.64 * metrics.fontScale}rem`,
                                                                        lineHeight: 1.1,
                                                                    }}
                                                                >
                                                                    {tf("{count} units", {
                                                                        count: FACTION_SYNERGY_LEVEL_TO_UNITS[
                                                                            synergy.level
                                                                        ],
                                                                    })}
                                                                </Typography>
                                                            </Box>
                                                        </Box>
                                                    </Tooltip>
                                                );
                                            })}
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        )}
                    </List>
                </Toggler>
            </ListItem>
        );
    }

    if (unitProperties && Object.keys(unitProperties).length) {
        const damageRange = `${formatSidebarStat(unitProperties.attack_damage_min)} - ${formatSidebarStat(unitProperties.attack_damage_max)}`;
        const stepsMod = unitProperties.steps_mod;
        const attackTypeSelected = unitProperties.attack_type_selected;

        let attackDamage = (unitProperties.base_attack + unitProperties.attack_mod) * unitProperties.attack_multiplier;
        if (
            attackTypeSelected === AttackVals.MELEE &&
            unitProperties.attack_type === AttackVals.RANGE &&
            !hasHandymanAbility
        )
            attackDamage /= 2;

        const meleeArmor = Math.max(1, unitProperties.base_armor + unitProperties.armor_mod);
        const rangeArmor = Math.max(1, unitProperties.range_armor + unitProperties.armor_mod);
        // Compared FORMATTED, not raw: two armors that differ only past the displayed hundredths render
        // as the same "X.YY" twice, and a duplicated figure reads as a bug, not information.
        const hasDifferentRangeArmor = formatSidebarStat(meleeArmor) !== formatSidebarStat(rangeArmor);

        const largeTextureName = unitProperties.large_texture_name;

        return (
            // @ts-ignore: MUI type mismatch
            <ListItem
                style={{ "--List-nestedInsetStart": "0px" }}
                sx={{ display: "block", width: "100%", height: "100%", minHeight: 0, p: 0 }}
                nested
            >
                <Box sx={unitDetailsShellSx(metrics)}>
                    {/* The cloth shows the surviving share of this stack; its name stays stationary. */}
                    <Box
                        sx={{
                            // Centred in the cloth between the crossbar and the crest — the run down from the
                            // pole and the run on to the portrait match. The banner is already flush with the top
                            // of the screen, so this room comes out of the card, not out of a further lift.
                            mt: `${bannerLayout(metrics).above}px`,
                            mb: `${bannerLayout(metrics).below}px`,
                            position: "relative",
                            // Like the Abilities divider, the creature-name plaque remains readable above
                            // the full-viewport portrait layer.
                            zIndex: 6,
                            width: "100%",
                            // Cancel the authored pad and the sidebar's measured top inset. The upper rail
                            // then shares the exact screen-space edge of the roster collapse control at
                            // every responsive density, without relying on a guessed pixel offset.
                            transform: `translateY(calc(${-bannerLayout(metrics).above}px - var(--sidebar-card-top-inset, 0px)))`,
                        }}
                    >
                        <CreatureNameFlag
                            team={unitProperties.team}
                            title={t(unitProperties.name).toLocaleUpperCase()}
                            metrics={metrics}
                            unitId={unitProperties.id}
                            alive={unitProperties.amount_alive}
                            died={unitProperties.amount_died}
                        />
                        <Box
                            sx={{
                                position: "absolute",
                                right: 0,
                                top: "50%",
                                transform: "translateY(-50%)",
                                zIndex: 2,
                            }}
                        >
                            <PremiumUnitQuestionButton iconOnly />
                        </Box>
                    </Box>
                    <List sx={{ p: 0, gap: 0, flex: 1, minHeight: 0 }}>
                        <UnitStatsLayout
                            unitProperties={unitProperties}
                            damageRange={damageRange}
                            attackTypeSelected={attackTypeSelected}
                            attackDamage={attackDamage}
                            meleeArmor={meleeArmor}
                            rangeArmor={rangeArmor}
                            stepsMod={stepsMod}
                            hasDifferentRangeArmor={hasDifferentRangeArmor}
                            isDarkMode={isDarkMode}
                            metrics={metrics}
                            largeTextureName={largeTextureName}
                            images={images}
                            onImageLoaded={onImageLoaded}
                            abilities={abilities}
                            buffs={buffs}
                            debuffs={debuffs}
                            hasBreakApplied={hasBreakApplied}
                            team={unitProperties.team}
                            animatePortrait={animatePortrait}
                        />
                    </List>
                </Box>
            </ListItem>
        );
    }
    return <ListItem nested />;
};

const UnitStatsListItemWithInspection: React.FC<UnitStatsListItemProps> = (props) => (
    <PremiumUnitInspectionContext.Provider
        value={
            props.unitProperties.id ? { unitId: props.unitProperties.id, name: props.unitProperties.name } : undefined
        }
    >
        <UnitStatsListItemInner {...props} />
    </PremiumUnitInspectionContext.Provider>
);

export const UnitStatsListItem = React.memo(UnitStatsListItemWithInspection, areUnitStatsPropsEqual);
