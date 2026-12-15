import { useGameLayout } from "../mobile/GameViewport";
import { readGameViewport } from "../../viewport/gameViewport";
import { registerBattleSystemControls } from "../social/systemControlsMode";
import { useReportPremiumSearchMatch } from "../premium/PremiumSearchMatchContext";
import { PremiumContext, PremiumDraftGuide, PremiumMark, usePremiumAdvisor } from "../premium/PremiumAdvisor";
import { PremiumSearchSlot, usePremiumSearchVisible } from "../premium/PremiumSearch";
import { usePremiumCapability } from "../premium/usePremiumPreference";
import type { PremiumDraftPickPreview } from "../premium/premiumDraftForecast";
import {
    AllAbilities,
    Artifact,
    CreatureVals,
    getCreatureLevel,
    getCreaturesByLevel,
    HoCConfig,
    HoCConstants,
    Doctrine,
    PickPhaseVals,
    synergyVariantsForSeed,
    TeamVals,
    type TeamType,
} from "@heroesofcrypto/common";
import {
    Box,
    Button,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    Divider,
    Sheet,
    Tooltip as JoyTooltip,
    Typography,
} from "@mui/joy";
import React, { useEffect, useState } from "react";

import { abilityImage } from "../abilityImage";
import { images as rawImages } from "../../generated/image_imports";
import { t, tf, useTranslation } from "../../i18n/i18n";
import { localizeAbilityDescription } from "../../i18n/abilityDescription";
import { translateServerMessage } from "../../api/serverMessage";
import { getPreGameDoctrine } from "../../utils/preGameDoctrine";
import { runDraftSubmission, type DraftCommit } from "./draftSubmission";
import { usePickBanEvents } from "../context/PickBanContext";
import { useAuthContext } from "../auth/context/auth_context";
import { CreaturePortraitImage } from "../CreaturePortraitImage";
import { creatureCatalogEntry, startingStackAmount } from "../creatureCatalog";
import { hocDisplayFontFamily } from "../hocTheme";
import { ownArmyAccent } from "../ownArmyAccent";
import { SYNERGY_KEY_TO_IMAGE } from "../LeftSideBar/SynergiesConstants";
import { SynergyLadderTip } from "../LeftSideBar/SynergyLadderTip";
import { DoctrineIcon } from "../DoctrineIcon";
import { UNIT_ID_TO_IMAGE, UNIT_ID_TO_NAME } from "../unit_ui_constants";
import { getDoctrineCopy } from "../doctrineCopy";
import { MapBadge, MapRevealModal, StartingMapPreview } from "./MapReveal";
import { PickMatchupOverlay } from "../MatchupOverlay";
import { PickLanternFire } from "./PickLanternFire";
import { Timer } from "./Timer";
import { draftShellSx } from "./draftShell";
import { DraftBanSummary, visibleDraftBans } from "./DraftBanSummary";
import { useTouchArmiesFit } from "./touchArmiesFit";
import { draftBanLayout } from "./draftBanLayout";
import { draftPlanDock, draftPlanScale } from "./draftPlanLayout";
import { DraftBanSlash } from "./DraftBanSlash";
import { DraftBanPlacementPreview, type DraftBanPlacement } from "./DraftBanPlacement";
import { draftAttackIconKind } from "./attackTypeIcon";
import { creatureFootprint, creatureFootprintLabel } from "./creatureFootprint";
import {
    HOVER_DWELL_DELAY_MS,
    HOVER_SWITCH_DELAY_MS,
    inspectClearDelayMs,
    isClimbingToHeader,
    shouldDeferInspectSwitch,
    type CursorSample,
} from "./draftHoverIntent";
import { isAugmentHandoffPhase, shouldShowOpponentDraftRail } from "./draftPhaseVisibility";
import { GAME_CORNER_SLOT_TOP, GameCornerSlot } from "../GameCornerExit";
import {
    GAME_SYSTEM_CONTROL_SIZE_PX,
    GAME_SYSTEM_CONTROLS_BOTTOM_INSET,
    GameSystemControls,
} from "../GameSystemControls";
import { VOLUME_SLOT_PRIORITY } from "../audio/volumeSlot";
import { TouchFullscreenPlate, useVolumeSlotRef } from "../LoadingFullscreenToggle";
import {
    applyPickPreviewOrder,
    isCreatureOrderPreview,
    selectPickPreviewSwap,
    usePickPreviewOrder,
} from "../pickPreviewOrder";

import { usePickStatOrder } from "../pickStatOrder";
import type { PickStatId } from "../pickStatOrderModel";

const images = rawImages as Record<string, string>;
const watchedEyeImage = images.pick_phase_watched_eye;
const pickCommitTextureImage = images.ui_draft_action_stone_texture_v1;
const OPPONENT_ARMY_BACKGROUND = "linear-gradient(90deg, rgba(31,5,8,.65), rgba(68,8,13,.55) 50%, rgba(31,5,8,.65))";
const OPPONENT_ARMY_TEXT_COLOR = "#f0e7e9";
/**
 * What the commit plate says once the choice is out of the player's hands. The draft title above the board
 * shows the very same words at the very same moment, so the two never disagree about who is acting.
 */
const COMMIT_WAITING_LABEL = "WAITING OPPONENT";

const DRAFT_TOOLTIP_SX = {
    bgcolor: "#171a1c",
    backgroundImage: "linear-gradient(145deg, rgba(31,34,36,.99), rgba(20,22,23,.99))",
    color: "#e9e3d8",
    fontFamily: hocDisplayFontFamily,
    fontSize: 14,
    lineHeight: 1.4,
    border: "1px solid rgba(211,166,91,.12)",
    borderRadius: "9px",
    boxShadow: "0 8px 22px rgba(0,0,0,.6)",
} as const;

// Every hint on the draft uses the same dark forged tooltip treatment. Keeping the wrapper local to
// this screen also catches plain-string hints (button/artifact/fullscreen), not only rich doctrine copy.
const Tooltip: React.FC<React.ComponentProps<typeof JoyTooltip>> = ({ sx, ...props }) => (
    <JoyTooltip
        {...props}
        color="neutral"
        sx={{ ...DRAFT_TOOLTIP_SX, ...(sx as Record<string, unknown> | undefined) }}
    />
);

const creatureName = (creatureId: number): string => {
    const name = UNIT_ID_TO_NAME[creatureId];
    return name ? t(name) : tf("Creature {id}", { id: creatureId });
};
const creatureImage = (creatureId: number): string | undefined => UNIT_ID_TO_IMAGE[creatureId];

// ---- Creature stats + abilities lookup (shared creatures.json / abilities.json) ------------------

const creatureFullConfig = creatureCatalogEntry;

// Ability description with the {} power placeholder filled in (mirrors how the game renders it).
const abilityDescription = (abilityName: string): string => {
    try {
        const cfg = HoCConfig.getAbilityConfig(abilityName);
        const template = (cfg.desc ?? []).join(" ");
        if (abilityName === AllAbilities.CHAKRAM_ABILITY_NAME) {
            return AllAbilities.chakramDescription(template, HoCConstants.MAX_UNIT_STACK_POWER, cfg.power).trim();
        }
        return localizeAbilityDescription(abilityName, template.replace(/\{\}/g, String(cfg.power ?? "")).trim());
    } catch {
        return "";
    }
};

const BoardFootprintIcon: React.FC<{ width: number; height: number }> = ({ width, height }) => {
    const cells = [
        [2, 2, 0, 0],
        [13, 2, 1, 0],
        [2, 13, 0, 1],
        [13, 13, 1, 1],
    ] as const;
    return (
        <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
            {cells.map(([x, y, column, row]) => (
                <rect
                    key={`${x}-${y}`}
                    x={x}
                    y={y}
                    width="9"
                    height="9"
                    rx="1.5"
                    fill={column < width && row < height ? "#b98532" : "rgba(185,133,50,.10)"}
                    stroke={column < width && row < height ? "#f0c777" : "rgba(240,199,119,.42)"}
                    strokeWidth="1.2"
                />
            ))}
        </svg>
    );
};

const StatChip: React.FC<{ icon: React.ReactNode; value: React.ReactNode; label: string; statId: PickStatId }> = ({
    statId,
    icon,
    value,
    label,
}) => (
    <Tooltip title={label} variant="soft" placement="top">
        <Box
            data-pick-stat={statId}
            sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                px: 1,
                py: 0.5,
                borderRadius: "12px",
                bgcolor: "rgba(255,255,255,0.05)",
                minWidth: 0,
                "& svg": { width: 26, height: 26, flex: "0 0 auto" },
            }}
        >
            {typeof icon === "string" ? (
                <Box
                    component="img"
                    src={icon}
                    alt=""
                    aria-hidden
                    sx={{ width: 28, height: 28, flex: "0 0 auto", objectFit: "contain" }}
                />
            ) : (
                icon
            )}
            <Typography sx={{ fontSize: 19, fontWeight: 700, color: "#efe4cc", whiteSpace: "nowrap" }}>
                {value}
            </Typography>
        </Box>
    </Tooltip>
);

// Top readout showing the currently inspected (hovered) creature's stats + abilities, so players can read
// what a unit does before picking it. The header always reserves its space; revealing it must not shove the
// hovered portrait away from the cursor.
export const CreatureDetailPanel: React.FC<{ creatureId: number }> = ({ creatureId }) => {
    const statOrder = usePickStatOrder();
    if (!creatureId) {
        return null;
    }
    const entry = creatureFullConfig(creatureId);
    if (!entry) {
        return null;
    }
    const c = entry.config;
    // Range-only values are omitted when the creature cannot use them. Showing an em dash made an
    // inapplicable mechanic look like a real zero-valued stat (for example on Berserker).
    const usesShotDistance = c.attack_type === "RANGE" && c.shot_distance > 0;
    const usesShots = c.attack_type === "RANGE" && c.range_shots > 0;
    const footprint = creatureFootprint(c);
    const stats: Record<PickStatId, { icon: React.ReactNode; label: string; value: React.ReactNode } | null> = {
        health: { icon: images.stat_health_gold_v2, label: t("Hit points"), value: `${c.hp}/${c.hp}` },
        damage: {
            icon: images.stat_damage_gold_v2,
            label: t("Damage"),
            value: `${c.attack_damage_min} - ${c.attack_damage_max}`,
        },
        attack: {
            icon: c.attack_type === "RANGE" ? images.stat_ranged_attack_gold_v2 : images.stat_melee_attack_gold_v2,
            label: t("Attack"),
            value: c.attack,
        },
        shotDistance: usesShotDistance
            ? { icon: images.stat_shot_range_gold_v2_arc, label: t("Shot distance"), value: c.shot_distance }
            : null,
        shots: usesShots ? { icon: images.stat_ammo_gold_v2, label: t("Shots"), value: c.range_shots } : null,
        armor: { icon: images.stat_armor_gold_v2, label: t("Armor"), value: c.armor },
        magicResist: { icon: images.stat_magic_resist_gold_v2, label: t("Magic resist"), value: `${c.magic_resist}%` },
        size: {
            icon: <BoardFootprintIcon width={footprint.width} height={footprint.height} />,
            label: t("Size on the board"),
            value: creatureFootprintLabel(footprint),
        },
        initiative: { icon: images.stat_initiative_gold_v2, label: t("Initiative"), value: c.initiative },
        movement: {
            icon: c.movement_type === "FLY" ? images.stat_fly_gold_v2 : images.stat_walk_gold_v2,
            label: t("Movement steps"),
            value: c.steps,
        },
    };
    const amount = startingStackAmount(c);
    const img = creatureImage(creatureId);
    const abilities = (c.abilities ?? []).filter(Boolean);
    // A lone passive gets the 108px hero treatment; two use 94px each. Additional passives share this
    // same fixed 260px zone and shrink uniformly instead of widening the panel.
    const abilityCount = Math.max(abilities.length, 1);
    const maxAbilitySlotSize = abilities.length === 1 ? 108 : 94;
    const abilitySlotSize = Math.min(maxAbilitySlotSize, Math.floor((260 - 7 * (abilityCount - 1)) / abilityCount));
    return (
        <Sheet
            variant="soft"
            sx={{
                width: "100%",
                height: 158,
                overflow: "hidden",
                p: "12px 20px",
                borderRadius: "10px",
                backgroundImage:
                    "linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.25)), linear-gradient(160deg, rgba(30,18,7,.64) 0%, rgba(9,6,2,.70) 100%)",
                border: "1px solid rgba(255,255,255,.18)",
                boxShadow: "0 18px 44px rgba(0,0,0,.6)",
                color: "#efe4cc",
                display: { xs: "none", md: "flex" },
                alignItems: "center",
                gap: "18px",
                flexWrap: "nowrap",
                position: "relative",
            }}
        >
            {img && (
                <Box
                    aria-label={`${t(c.name)}: ${amount}`}
                    sx={{
                        width: "92px",
                        height: "124px",
                        borderRadius: "7px",
                        border: "2px solid rgba(255,255,255,.18)",
                        flex: "0 0 auto",
                        overflow: "hidden",
                        position: "relative",
                    }}
                >
                    <CreaturePortraitImage
                        creatureId={creatureId}
                        alt={t(c.name)}
                        layoutArtAtSize
                        sx={{
                            width: "100%",
                            height: "100%",
                            zIndex: 1,
                            isolation: "isolate",
                        }}
                    />
                    <Box
                        sx={{
                            position: "absolute",
                            left: 0,
                            right: 0,
                            bottom: 0,
                            zIndex: 2,
                            height: 31,
                            display: "grid",
                            placeItems: "center",
                            color: "#efe4cc",
                            fontSize: 19,
                            fontWeight: 700,
                            fontVariantNumeric: "tabular-nums",
                            lineHeight: 1,
                            textShadow: "0 1px 2px #000, 0 0 3px #000",
                            background:
                                "linear-gradient(180deg, rgba(8,7,6,0) 0%, rgba(8,7,6,.78) 34%, rgba(8,7,6,.96) 100%)",
                            pointerEvents: "none",
                        }}
                    >
                        <Box component="span" sx={{ transform: "translateY(4.1px)" }}>
                            {amount}
                        </Box>
                    </Box>
                </Box>
            )}
            <Box sx={{ flex: "0 0 168px", width: 168, minWidth: 0 }}>
                <Typography sx={{ fontSize: 30, fontWeight: 700, color: "#efe4cc", lineHeight: 1.1 }}>
                    {t(c.name)}
                </Typography>
                <Typography sx={{ fontSize: 17, color: "#7c8290" }}>
                    {tf("Level {level}", { level: c.level })} · {t(entry.faction)}
                </Typography>
            </Box>
            <Box
                sx={{
                    flex: "1 1 0",
                    minWidth: 0,
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gridAutoRows: "minmax(38px, 1fr)",
                    gap: "8px",
                }}
            >
                {statOrder.order.map((id) => {
                    const stat = stats[id];
                    return stat ? <StatChip key={id} statId={id} {...stat} /> : null;
                })}
            </Box>
            <>
                <Divider orientation="vertical" sx={{ display: { xs: "none", lg: "block" } }} />
                <Box
                    sx={{
                        flex: "0 0 260px",
                        width: 260,
                        display: "grid",
                        gridTemplateColumns: `repeat(${abilityCount}, ${abilitySlotSize}px)`,
                        justifyContent: "space-evenly",
                        alignItems: "center",
                        gap: "7px",
                    }}
                >
                    {abilities.map((ability, i) => (
                        <Tooltip
                            key={ability ?? `empty-${i}`}
                            title={ability ? `${t(ability)}: ${abilityDescription(ability)}` : ""}
                            variant="soft"
                            placement="top"
                        >
                            <Box
                                sx={{
                                    minWidth: 0,
                                    width: `${abilitySlotSize}px`,
                                    height: `${abilitySlotSize}px`,
                                    borderRadius: "10px",
                                    bgcolor: ability ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.02)",
                                    border: `1px solid ${ability ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.04)"}`,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    p: 0,
                                    overflow: "hidden",
                                }}
                            >
                                {ability && (
                                    <>
                                        <Box
                                            component="img"
                                            src={abilityImage(ability)}
                                            alt={t(ability)}
                                            sx={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
                                        />
                                    </>
                                )}
                            </Box>
                        </Tooltip>
                    ))}
                </Box>
            </>
        </Sheet>
    );
};

// Artifact counterpart of CreatureDetailPanel. It occupies the exact same reserved header area so moving
// between creatures and artifacts never shifts the draft cards under the pointer.
export const ArtifactDetailPanel: React.FC<{ artifact: Artifact.ArtifactProperties }> = ({ artifact }) => {
    const img = images[artifact.imageKey];
    return (
        <Sheet
            variant="soft"
            data-testid="artifact-detail-panel"
            sx={{
                width: "100%",
                height: 158,
                overflow: "hidden",
                p: "12px 20px",
                borderRadius: "10px",
                backgroundImage:
                    "linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.25)), linear-gradient(160deg, rgba(30,18,7,.64) 0%, rgba(9,6,2,.70) 100%)",
                border: "1px solid rgba(220,177,88,.3)",
                boxShadow: "0 18px 44px rgba(0,0,0,.6)",
                color: "#efe4cc",
                display: { xs: "none", md: "flex" },
                alignItems: "center",
                gap: "22px",
                flexWrap: "nowrap",
            }}
        >
            {img && (
                <Box
                    component="img"
                    src={img}
                    alt={t(artifact.name)}
                    sx={{
                        width: "124px",
                        height: "124px",
                        borderRadius: "10px",
                        border: "2px solid rgba(220,177,88,.42)",
                        objectFit: "contain",
                        flex: "0 0 auto",
                        bgcolor: "rgba(0,0,0,.24)",
                    }}
                />
            )}
            <Box sx={{ flex: "0 0 280px", width: 280, minWidth: 0 }}>
                <Typography sx={{ fontSize: 30, fontWeight: 700, color: "#dcb158", lineHeight: 1.1 }}>
                    {t(artifact.name)}
                </Typography>
                <Typography sx={{ mt: 0.75, fontSize: 17, color: "#7c8290", textTransform: "uppercase" }}>
                    {tf("Tier-{tier} artifact", { tier: artifact.tier })}
                </Typography>
            </Box>
            <Divider orientation="vertical" />
            <Box sx={{ flex: "1 1 0", minWidth: 0 }}>
                <Typography
                    sx={{
                        mb: 0.75,
                        fontSize: 14,
                        fontWeight: 700,
                        color: "#dcb158",
                        letterSpacing: "0.12em",
                        textTransform: "uppercase",
                    }}
                >
                    {t("Effect")}
                </Typography>
                <Typography sx={{ fontSize: 20, lineHeight: 1.38, color: "#efe4cc" }}>
                    {t(Artifact.formatArtifactDescription(artifact))}
                </Typography>
            </Box>
        </Sheet>
    );
};

// ---- The shared phase frame -----------------------------------------------------------------------
//
// Every draft phase — bundle, the four creature picks, the tier-2 artifact and the augment step — is the
// same page: one gradient background, one 1340px column, a title band of fixed height, the phase's own
// contents, and the step rail at the bottom. Both screens import these so the geometry lives in one place
// and cannot drift apart.

// The draft is laid out once, at this exact size, and then scaled as a whole to fit the window. Nothing
// re-flows: a bigger window (or fullscreen) only paints more background around the same board, a smaller
// one shrinks the board uniformly instead of growing scrollbars.
export const DRAFT_BOARD_WIDTH = 1340;
// The draft needs enough breathing room for the choice frame, confirmation button and step rail to read as
// separate beats instead of one vertically crowded stack.
export const DRAFT_BOARD_HEIGHT = 880;
const DRAFT_BOARD_PADDING = 22;
const DRAFT_MAX_SCALE = 1.05;
export const DRAFT_ZONE_GAP = "26px";
export const DRAFT_HEADER_HEIGHT = { xs: "78px", md: "158px" } as const;
export const DRAFT_ARMIES_HEIGHT = "62px";
const DRAFT_ACTION_SCALE = 0.88;
const DRAFT_ACTION_WIDTH_SCALE = DRAFT_ACTION_SCALE * 1.06;
const DRAFT_ACTION_HEIGHT = `${72 * DRAFT_ACTION_SCALE}px`;
const DRAFT_ACTION_WIDTH = `min(${560 * DRAFT_ACTION_WIDTH_SCALE}px, ${84 * DRAFT_ACTION_WIDTH_SCALE}%)`;
const DRAFT_ACTION_FONT_SIZE = `${23.5 * DRAFT_ACTION_SCALE}px`;

export { draftShellSx } from "./draftShell";

/** The factor the fixed board is drawn at: 1.05 whenever it fits, less on windows too small to hold it. */
export const useDraftScale = (): number => {
    const [scale, setScale] = useState(DRAFT_MAX_SCALE);
    useEffect(() => {
        const fit = () => {
            const { width, height } = readGameViewport();
            setScale(Math.min(DRAFT_MAX_SCALE, (width - 48) / DRAFT_BOARD_WIDTH, (height - 40) / DRAFT_BOARD_HEIGHT));
        };
        fit();
        // resize alone is not enough: entering fullscreen resizes the viewport without always firing it, so
        // observe the document element too and re-fit on the fullscreen transition itself.
        window.addEventListener("resize", fit);
        document.addEventListener("fullscreenchange", fit);
        const observer = new ResizeObserver(fit);
        observer.observe(document.documentElement);
        return () => {
            window.removeEventListener("resize", fit);
            document.removeEventListener("fullscreenchange", fit);
            observer.disconnect();
        };
    }, []);
    return scale;
};

/** The board itself: always 1340x880 internally, only its scale reacts to the window. */
export const draftBoardSx = (scale: number) =>
    ({
        position: "relative",
        zIndex: 3,
        width: DRAFT_BOARD_WIDTH,
        height: DRAFT_BOARD_HEIGHT,
        flex: "0 0 auto",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: DRAFT_ZONE_GAP,
        // Raise the complete draft composition by 3% of the viewport while keeping its internal geometry.
        // The bottom stage rail stays viewport-anchored, giving the composition more breathing room below.
        transform: `translateY(-3vh) scale(${scale})`,
        transformOrigin: "center center",
        px: `${DRAFT_BOARD_PADDING}px`,
        pt: "12px",
        // The stage rail is fixed to the viewport bottom. Reserve its height plus the same visual breathing
        // room used above the board, so the commit plate always sits clearly above it instead of overlapping.
        pb: "84px",
        boxSizing: "border-box",
    }) as const;

// The title always occupies the same band, so the block under it starts on the same line on every phase.
export const DraftTitle: React.FC<{ children: React.ReactNode; subtitle?: React.ReactNode }> = ({
    children,
    subtitle,
}) => (
    <Box
        sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 0.5,
            minHeight: "62px",
            flex: "0 1 auto",
            py: "6px",
        }}
    >
        {/* Each new wording flies in from the foreground: it lands oversized and settles back to the band's
            own size, so a phase (or turn) change is impossible to miss. Keyed on the text so the animation
            replays on every change instead of only on the first mount. */}
        <Typography
            data-draft-title
            key={typeof children === "string" ? children : undefined}
            sx={{
                fontSize: "46px",
                fontWeight: 400,
                letterSpacing: "0.055em",
                lineHeight: 1.1,
                color: "#efe4cc",
                textAlign: "center",
                textTransform: "uppercase",
                textShadow: "0 2px 2px #000, 0 0 14px rgba(210,160,90,.16)",
                animation: "hocDraftTitleZoom 440ms cubic-bezier(.16,.84,.34,1) both",
                willChange: "transform, opacity",
                // Kept modest on purpose: the band is 158px tall and the matchup ribbon sits right above
                // it, so a bigger starting scale would push the first frames behind the ribbon.
                //
                // Transform and opacity ONLY. A phase change re-renders the whole portrait grid in the
                // same frame, and anything the compositor cannot animate on its own (a blur, a shadow)
                // stalls on that work — the title then sits invisible at its 0% frame for as long as the
                // grid takes, which reads as a missing title rather than an entrance.
                "@keyframes hocDraftTitleZoom": {
                    "0%": { transform: "scale(1.22)", opacity: 0 },
                    "55%": { opacity: 1 },
                    "100%": { transform: "scale(1)", opacity: 1 },
                },
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }}
        >
            {children}
        </Typography>
        <Box
            sx={{
                width: 520,
                height: 10,
                mt: 0.2,
                background:
                    "linear-gradient(90deg, transparent 0%, rgba(166,112,54,.8) 18%, #c59a62 49%, rgba(166,112,54,.8) 82%, transparent 100%) center/100% 1px no-repeat",
            }}
        />
        {subtitle}
    </Box>
);

// ---- Draft copy, step rail and portrait states ------------------------------------------------

const PHASE_HINT: Record<number, string> = {
    [PickPhaseVals.DOCTRINE]:
        "Choose your scouting doctrine. It lasts the whole draft and decides which of the opponent's army slots you can watch.",
    [PickPhaseVals.INITIAL_PICK]: "Each bundle gives you two creatures and a Tier-1 artifact. Pick one.",
    [PickPhaseVals.PICK]:
        "Greyed portraits are banned. Opponent picks are hidden — if you pick one they already took, you'll re-pick.",
    [PickPhaseVals.ARTIFACT_2]: "One of three. Both players choose at the same time.",
};

const RULES_URL = "https://heroesofcrypto.io/rules";

const phaseAction = (phase: number, level: number): string => {
    switch (phase) {
        case PickPhaseVals.DOCTRINE:
            return t("Pick one doctrine to continue.");
        case PickPhaseVals.INITIAL_PICK:
            return t("Pick one starting bundle.");
        case PickPhaseVals.PICK:
            return level > 0
                ? tf("Pick one Level {level} creature for your army.", { level })
                : t("Pick one creature for your army.");
        case PickPhaseVals.ARTIFACT_2:
            return t("Pick one Tier-2 artifact for your whole army.");
        default:
            return "";
    }
};

// The doctrine no longer owns a step of its own — it is answered on the Bundle screen.
const STEP_LABELS = ["Bundle", "Lvl 1", "Lvl 2", "Map reveal", "Lvl 3", "Artifact 2", "Lvl 4", "Augments", "Place"];

const currentStep = (phase: number, level: number): number => {
    switch (phase) {
        case PickPhaseVals.DOCTRINE:
        case PickPhaseVals.INITIAL_PICK:
            return 0;
        case PickPhaseVals.ARTIFACT_2:
            return 5;
        case PickPhaseVals.AUGMENTS:
        case PickPhaseVals.AUGMENTS_SCOUT:
            return 7;
        case PickPhaseVals.PICK:
            return level === 4 ? 6 : level === 3 ? 4 : level;
        default:
            return -1;
    }
};

// Who acts on each step, straight from the server's PickPhaseActors: the bundle, the tier-2 artifact and
// the augments are simultaneous; every creature level alternates, and the side that opens each level flips
// (L1 and L3 open on the lower/green side, L2 and L4 on the upper/red one).
type DraftStepOrder = "both" | "leftFirst" | "rightFirst" | "automatic";

const STEP_ORDER: DraftStepOrder[] = [
    "both", // Bundle
    "leftFirst", // Lvl 1
    "rightFirst", // Lvl 2
    "automatic", // Map reveal
    "leftFirst", // Lvl 3
    "both", // Artifact 2
    "rightFirst", // Lvl 4
    "both", // Augments
    "both", // Place
];

const STEP_ORDER_HINT: Record<DraftStepOrder, string> = {
    both: "Both players choose at the same time",
    leftFirst: "Green (lower) picks first, then red (upper)",
    rightFirst: "Red (upper) picks first, then green (lower)",
    automatic: "Revealed automatically before Level 3",
};

const STEP_BUTTON_WIDTHS = [90, 78, 78, 112, 78, 112, 78, 106, 82];

export const DraftStepper: React.FC<{ step: number; userTeam?: TeamType }> = ({ step, userTeam }) => (
    <Box
        sx={{
            display: "flex",
            alignItems: "flex-start",
            gap: 0,
            flexWrap: "nowrap",
            justifyContent: "space-between",
            width: "1040px",
            pointerEvents: "auto",
        }}
    >
        {STEP_LABELS.map((label, i) => {
            const done = i < step;
            const active = i === step;
            const order = STEP_ORDER[i];
            // "You" / "Opp" is only meaningful once the server has told us which side we are.
            const youFirst =
                userTeam === undefined || order === "both" || order === "automatic"
                    ? undefined
                    : (order === "leftFirst") === (userTeam === TeamVals.LEFT);
            const marker = order === "automatic" ? "✦" : order === "both" ? "⇄" : undefined;
            // Alternating creature-pick steps no longer need a separate You/Opp row. The label itself
            // carries that information: your own army colour when you pick first, red when the opponent
            // does — the same pair the rails below and the board itself use.
            const labelColor = done
                ? "#c0b7a6"
                : order === "leftFirst" || order === "rightFirst"
                  ? youFirst === undefined
                      ? "#d8ccb4"
                      : youFirst
                        ? ownArmyAccent().label(1)
                        : "#ff9d9d"
                  : active
                    ? "#c0b7a6"
                    : "#c0b7a6";
            return (
                <React.Fragment key={label}>
                    <Tooltip
                        title={`${t(label)} — ${t(STEP_ORDER_HINT[order])}`}
                        variant="soft"
                        placement="top"
                        sx={{ zIndex: 3000 }}
                    >
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                minWidth: 0,
                            }}
                        >
                            <Box
                                sx={{
                                    width: STEP_BUTTON_WIDTHS[i],
                                    height: 34,
                                    px: 1.1,
                                    position: "relative",
                                    borderRadius: "10px",
                                    display: "flex",
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: 0.7,
                                    fontWeight: 700,
                                    bgcolor: "transparent",
                                    border: "2px solid rgba(145,104,67,.82)",
                                    color: labelColor,
                                    // A completed stage keeps the same carved treatment, but loses every
                                    // team/gold hue so its state reads as a simple black-and-white history.
                                    filter: done ? "grayscale(1)" : "none",
                                    boxShadow: active
                                        ? "inset 0 0 0 1px rgba(12,9,7,.95), inset 0 0 0 3px rgba(79,68,58,.28), 0 0 8px rgba(255,211,100,.98), 0 0 18px rgba(237,159,39,.82), 0 2px 5px rgba(0,0,0,.55)"
                                        : "inset 0 0 0 1px rgba(12,9,7,.95), inset 0 0 0 3px rgba(79,68,58,.28), 0 2px 5px rgba(0,0,0,.5)",
                                    isolation: "isolate",
                                    "&::before": {
                                        content: '""',
                                        position: "absolute",
                                        // Keep the active fill inside the ornamental frame instead of letting
                                        // the gold plate bleed underneath its rails.
                                        inset: 2,
                                        borderRadius: "6px",
                                        zIndex: -1,
                                        background: done ? "rgba(69,72,74,.5)" : "rgba(17,16,15,.82)",
                                        boxShadow: "none",
                                    },
                                    "&::after": {
                                        content: '""',
                                        position: "absolute",
                                        inset: 0,
                                        zIndex: 0,
                                        pointerEvents: "none",
                                        borderRadius: "8px",
                                        border: "1px solid rgba(52,44,38,.92)",
                                        boxShadow: "inset 0 1px 0 rgba(224,174,99,.18)",
                                        filter: done ? "sepia(.25)" : "brightness(.8)",
                                    },
                                }}
                            >
                                <Typography
                                    component="span"
                                    sx={{
                                        fontSize: 12.2,
                                        fontWeight: 700,
                                        lineHeight: 1,
                                        color: labelColor,
                                        position: "relative",
                                        zIndex: 1,
                                        whiteSpace: "nowrap",
                                        letterSpacing: ".02em",
                                        textTransform: "uppercase",
                                    }}
                                >
                                    {t(label)}
                                </Typography>
                                {marker && (
                                    <Box
                                        component="span"
                                        aria-hidden="true"
                                        sx={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            height: "1em",
                                            fontSize: 14,
                                            lineHeight: 1,
                                            color: labelColor,
                                            position: "relative",
                                            zIndex: 1,
                                            transform: "translateY(-0.5px)",
                                        }}
                                    >
                                        {marker}
                                    </Box>
                                )}
                            </Box>
                        </Box>
                    </Tooltip>
                    {i < STEP_LABELS.length - 1 && (
                        <Box
                            sx={{
                                flex: "1 1 auto",
                                minWidth: 12,
                                height: 10,
                                mx: "3px",
                                mt: "12px",
                                position: "relative",
                                opacity: done ? 1 : 0.62,
                                filter: done ? "grayscale(1) drop-shadow(0 0 3px rgba(190,190,190,.22))" : "none",
                                "&::before": {
                                    content: '""',
                                    position: "absolute",
                                    left: 0,
                                    right: 0,
                                    top: "4px",
                                    height: "3px",
                                    background:
                                        "linear-gradient(180deg, rgba(255,225,157,.92) 0, #c58a35 34%, #704119 66%, rgba(30,17,9,.95) 100%)",
                                    borderRadius: "999px",
                                    boxShadow:
                                        "0 -1px 0 rgba(255,220,145,.18), 0 1px 0 rgba(12,7,4,.9), inset 0 0 0 1px rgba(106,61,24,.42)",
                                },
                                "&::after": {
                                    content: '""',
                                    position: "absolute",
                                    left: "50%",
                                    top: "2px",
                                    width: "5.6px",
                                    height: "5.6px",
                                    transform: "translateX(-50%) rotate(45deg)",
                                    background: done
                                        ? "linear-gradient(135deg, #f4cf77, #8b511f)"
                                        : "linear-gradient(135deg, #b8843e, #442715)",
                                    border: "1px solid rgba(39,21,10,.95)",
                                    boxShadow:
                                        "inset 0 0 0 1px rgba(255,222,145,.32), 0 0 0 1px rgba(171,111,43,.52), 0 1px 3px rgba(0,0,0,.8)",
                                },
                            }}
                        />
                    )}
                </React.Fragment>
            );
        })}
    </Box>
);

/** Authored height of the stepper rail before `draftScale` shrinks it. */
const DRAFT_STEPPER_ROW_HEIGHT_PX = 46;

/**
 * Sit the stepper on the system-control row rather than floating above it: its scaled midline matches the
 * corner medallions' midline, so the rail reads as one bottom bar at any draft scale. `max()` keeps it on
 * screen if a scale ever grows the rail past the inset.
 */
export const draftStepperBottom = (draftScale: number): string =>
    `max(0px, calc(${GAME_SYSTEM_CONTROLS_BOTTOM_INSET} + ${GAME_SYSTEM_CONTROL_SIZE_PX / 2}px - ${
        (DRAFT_STEPPER_ROW_HEIGHT_PX / 2) * draftScale
    }px))`;

/**
 * A phone's draft wears the battle's right column (owner, 2026-12-14: "Draft stage is completely unplayable
 * unoptimized for mobile"): the fullscreen plate beside the exit plate, and the speaker beside the system medallion.
 * The touch stylesheet places them, the progress plaque and the commit plate in that column.
 */
const TouchDraftCorner: React.FC = () => {
    const speakerRef = useVolumeSlotRef(VOLUME_SLOT_PRIORITY.draftControls);
    return (
        <>
            <div data-touch-draft-fullscreen>
                <TouchFullscreenPlate />
            </div>
            <div ref={speakerRef} data-touch-draft-speaker />
        </>
    );
};

/** Fixed draft footer shared by every phase, including the separate augment screen. */
export const DraftBottomControls: React.FC<{
    step: number;
    userTeam?: TeamType;
    draftScale: number;
    centerControl?: React.ReactNode;
}> = ({ step, userTeam, draftScale, centerControl }) => {
    const { touch } = useGameLayout();
    return (
        <>
            {touch ? (
                <>
                    <div
                        className="hoc-touch-draft-progress"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={STEP_LABELS.length}
                        aria-valuenow={step + 1}
                    >
                        <span>
                            {t("Draft")} {step + 1} / {STEP_LABELS.length}
                        </span>{" "}
                        <span>{t(STEP_LABELS[step] ?? "Placement")}</span>
                    </div>
                    <TouchDraftCorner />
                </>
            ) : (
                <Box
                    sx={{
                        position: "fixed",
                        left: "50%",
                        bottom: draftStepperBottom(draftScale),
                        zIndex: 55,
                        width: "1040px",
                        height: `${DRAFT_STEPPER_ROW_HEIGHT_PX}px`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                        transform: `translateX(-50%) scale(${draftScale})`,
                        transformOrigin: "center bottom",
                    }}
                >
                    <DraftStepper step={step} userTeam={userTeam} />
                </Box>
            )}
            {!touch && (
                <GameSystemControls
                    center={centerControl}
                    priority={VOLUME_SLOT_PRIORITY.draftControls}
                    zIndex={1400}
                    rightStack
                />
            )}
        </>
    );
};

type PortraitState = "available" | "picked" | "taken" | "banned";

const ATTACK_TYPE_ICON_IMAGE: Record<string, string> = {
    RANGE: images.pick_attack_ranged_silver,
    MAGIC: images.pick_attack_magic_silver,
    MELEE: images.pick_attack_melee_silver,
};
const MOVEMENT_TYPE_ICON_IMAGE: Record<string, string> = {
    WALK: images.pick_movement_walk_silver,
    FLY: images.pick_movement_fly_silver,
};
// The wing artwork's visible alpha bounds are 170px tall versus the sword's 220px. Scale it by that ratio
// so both glyphs read at the same optical height in the 15px creature caption row.
const FLY_ICON_DISPLAY_SCALE = 220 / 170;
const CREATURE_TILE_DISPLAY_SCALE = 0.99;
const CREATURE_PORTRAIT_FILL_SCALE = 1.019;

// Attack and movement use the same matching silver pictogram set. Muted cards carry the same visual
// weight as their dimmed captions, so a banned creature cannot keep a bright class icon.
const CreatureTypeIcon: React.FC<{ src: string; muted?: boolean; scale?: number }> = ({
    src,
    muted = false,
    scale = 1,
}) => (
    <Box
        component="img"
        src={src}
        alt=""
        aria-hidden
        sx={{
            width: 15,
            height: 15,
            flex: "0 0 auto",
            display: "block",
            alignSelf: "center",
            objectFit: "contain",
            // The glyph artwork carries a little more visual weight below its geometric centre. Lift it by
            // one pixel so every pictogram sits on the optical middle of the creature-name lettering.
            transform: `translateY(-1px) scale(${scale})`,
            opacity: muted ? 0.72 : 0.95,
            filter: muted
                ? "grayscale(1) brightness(.72)"
                : "grayscale(1) brightness(.82) drop-shadow(0 1px 1px rgba(0,0,0,.7))",
        }}
    />
);

const AttackTypeIcon: React.FC<{ creatureId: number; attackType: string; muted?: boolean }> = ({
    creatureId,
    attackType,
    muted = false,
}) => <CreatureTypeIcon src={ATTACK_TYPE_ICON_IMAGE[draftAttackIconKind(creatureId, attackType)]} muted={muted} />;

const MovementTypeIcon: React.FC<{ movementType: string; muted?: boolean }> = ({ movementType, muted = false }) => {
    const src = MOVEMENT_TYPE_ICON_IMAGE[movementType];
    return src ? (
        <CreatureTypeIcon src={src} muted={muted} scale={movementType === "FLY" ? FLY_ICON_DISPLAY_SCALE : 1} />
    ) : null;
};

const CreaturePortrait: React.FC<{
    creatureId: number;
    state: PortraitState;
    disabled?: boolean;
    size?: number;
    /** Optional portrait height for the tall cropped cards used by bundle and pick layouts. */
    portraitHeight?: number;
    /** Grid tiles stretch to their column instead of using a fixed px size. */
    fill?: boolean;
    /** Name + attack and movement glyphs over the portrait's bottom edge. */
    caption?: boolean;
    /** Size the whole tile from its row height so space-evenly can equalise outer and inner gutters. */
    evenlySpaced?: boolean;
    /** Pull fixed grid columns toward the row centre without resizing their cards. */
    horizontalOffset?: number;
    /** Balance the top, middle and bottom visual gutters without resizing the card. */
    verticalOffsetPercent?: number;
    /** Clicked but not yet committed — the commit button carries the confirm now. */
    pending?: boolean;
    /** Offline preview editor: cards remain swappable even when already picked or banned. */
    reordering?: boolean;
    reorderSelected?: boolean;
    onClick?: () => void;
    onInspect?: (creatureId: number) => void;
    onInspectEnd?: () => void;
}> = ({
    creatureId,
    state,
    disabled,
    size = 104,
    portraitHeight,
    fill,
    caption,
    evenlySpaced,
    horizontalOffset = 0,
    verticalOffsetPercent = 0,
    pending,
    reordering = false,
    reorderSelected = false,
    onClick,
    onInspect,
    onInspectEnd,
}) => {
    const selectable = (reordering || (state === "available" && !disabled)) && !!onClick;
    const unavailable = state === "banned" || state === "taken";
    // Taking a card is a statement about YOUR army, so its ring and both halos wear the colour the player
    // chose in settings — the same one their units are about to be painted in on the board.
    const mine = ownArmyAccent();
    const ring = reorderSelected ? "#f1c66b" : pending || state === "picked" ? mine.ring(1) : "rgba(255,255,255,0.18)";
    const config = creatureFullConfig(creatureId)?.config;
    const src = creatureImage(creatureId);
    const portrait = (
        <Box
            role={reordering ? "button" : undefined}
            tabIndex={reordering ? 0 : undefined}
            aria-label={reordering ? tf("Swap places: {name}", { name: creatureName(creatureId) }) : undefined}
            aria-pressed={reordering ? reorderSelected : undefined}
            onKeyDown={
                reordering
                    ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              onClick?.();
                          }
                      }
                    : undefined
            }
            data-touch-draft-choice
            onClick={selectable ? onClick : undefined}
            onMouseEnter={() => onInspect?.(creatureId)}
            onMouseLeave={() => onInspectEnd?.()}
            sx={{
                position: "relative",
                // Pick-stage cells consume their complete equal grid slot. The artwork itself keeps its
                // proportions through object-fit: cover while the surrounding card closes every gutter.
                // Container units let both 8×2 and 6×2 pools grow to the largest size that fits their
                // cell without ever breaking the 190:256 bundle-card ratio.
                // The caption now overlays the artwork, so every card can consume the full cell height.
                width: fill
                    ? `min(${CREATURE_PORTRAIT_FILL_SCALE * 100}cqw, calc(${CREATURE_PORTRAIT_FILL_SCALE * 100}cqh * 190 / 256))`
                    : size,
                height: fill ? "auto" : (portraitHeight ?? size),
                aspectRatio: fill ? "190 / 256" : undefined,
                flex: fill ? "0 0 auto" : undefined,
                maxWidth: fill ? `${CREATURE_PORTRAIT_FILL_SCALE * 100}%` : undefined,
                maxHeight: fill ? `${CREATURE_PORTRAIT_FILL_SCALE * 100}%` : undefined,
                alignSelf: fill ? "center" : undefined,
                borderRadius: "10px",
                // Portrait and caption clip themselves to the rounded card. The ban slash intentionally
                // remains visible beyond this frame at its two diagonal tips.
                overflow: "visible",
                border: `2px solid ${ring}`,
                outline: reorderSelected ? "3px solid #f1c66b" : undefined,
                outlineOffset: reorderSelected ? 2 : undefined,
                "&:focus-visible": reordering ? { outline: "3px solid #f1c66b", outlineOffset: 2 } : undefined,
                cursor: selectable ? "pointer" : "default",
                opacity: 1,
                // The unit you are about to confirm pulses a soft green halo.
                animation: pending
                    ? "hocPendingGlow 1.6s ease-in-out infinite"
                    : state === "picked"
                      ? "hocCommitFlash 620ms ease-out"
                      : "none",
                "@keyframes hocCommitFlash": {
                    "0%": { boxShadow: `0 0 0 0 ${mine.label(0.9)}` },
                    "100%": { boxShadow: `0 0 0 26px ${mine.label(0)}` },
                },
                "@keyframes hocPendingGlow": {
                    "0%, 100%": { boxShadow: `0 0 0 0 ${mine.ring(0.55)}, 0 0 10px ${mine.ring(0.35)}` },
                    "50%": { boxShadow: `0 0 0 6px ${mine.ring(0)}, 0 0 22px ${mine.ring(0.75)}` },
                },
                // Keep the hover hit box and portrait layers stationary, including along the edge of the card.
                transition: "box-shadow 120ms ease",
                "&:hover": selectable ? { boxShadow: `0 0 14px ${mine.accent(0.6)}` } : undefined,
            }}
        >
            <PremiumMark kind="creature" value={creatureId} />
            {src ? (
                <CreaturePortraitImage
                    creatureId={creatureId}
                    alt={creatureName(creatureId)}
                    layoutArtAtSize
                    sx={{
                        width: "100%",
                        height: "100%",
                        borderRadius: "8px",
                        zIndex: 1,
                        isolation: "isolate",
                        // The faction environment and creature are one muted middle-ground layer. Applying
                        // the treatment to only the foreground left a fully coloured race background behind
                        // banned creatures and also let the nested portrait layers compete with the slash.
                        filter: unavailable ? "grayscale(1)" : "none",
                        opacity: unavailable ? 0.5 : 1,
                    }}
                />
            ) : (
                <Typography level="body-xs" sx={{ p: 1 }}>
                    {creatureName(creatureId)}
                </Typography>
            )}
            {caption && (
                <Box
                    data-draft-caption
                    sx={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        bottom: 0,
                        zIndex: 3,
                        isolation: "isolate",
                        minWidth: 0,
                        minHeight: 24,
                        borderBottomLeftRadius: "8px",
                        borderBottomRightRadius: "8px",
                        overflow: "hidden",
                        px: 0.7,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 0.35,
                        color: state === "available" ? "#efe4cc" : "#92959d",
                        textShadow: "0 1px 2px #000, 0 0 3px #000",
                        pointerEvents: "none",
                        "&::before": {
                            content: '\"\"',
                            position: "absolute",
                            left: 0,
                            right: 0,
                            bottom: 0,
                            height: "115%",
                            zIndex: -1,
                            background:
                                "linear-gradient(180deg, rgba(8,7,6,0) 0%, rgba(8,7,6,.78) 34%, rgba(8,7,6,.96) 100%)",
                        },
                    }}
                >
                    <Typography
                        level="body-sm"
                        sx={{
                            minWidth: 0,
                            fontSize: 15,
                            lineHeight: "20px",
                            color: "inherit",
                            textTransform: "uppercase",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                        }}
                    >
                        {creatureName(creatureId)}
                    </Typography>
                    {config && (
                        <>
                            <AttackTypeIcon
                                creatureId={creatureId}
                                attackType={config.attack_type}
                                muted={state !== "available"}
                            />
                            <MovementTypeIcon movementType={config.movement_type} muted={state !== "available"} />
                        </>
                    )}
                </Box>
            )}
            {unavailable && <DraftBanSlash />}
            {(state === "picked" || pending) && (
                <Box
                    sx={{
                        position: "absolute",
                        top: 5,
                        right: 6,
                        zIndex: 4,
                        color: "#7CFC9B",
                        fontSize: 22,
                        textShadow: "0 0 4px #000",
                    }}
                >
                    ✓
                </Box>
            )}
        </Box>
    );

    if (!caption && !fill) {
        return portrait;
    }

    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 0,
                minWidth: 0,
                minHeight: 0,
                width: evenlySpaced ? "auto" : "100%",
                height: "100%",
                aspectRatio: evenlySpaced ? "190 / 256" : undefined,
                justifySelf: evenlySpaced ? "center" : undefined,
                containerType: fill ? "size" : undefined,
                maxWidth: fill ? "none" : size,
                justifyContent: fill ? "center" : undefined,
                transform: `translate(${horizontalOffset}px, ${verticalOffsetPercent}%) scale(${CREATURE_TILE_DISPLAY_SCALE})`,
                transformOrigin: "center",
            }}
        >
            {portrait}
        </Box>
    );
};

// One wide button carries both the commit and the countdown: clicking a card/creature only selects it,
// this button locks it in. On the opponent's turn it turns red and blocks input while the timer keeps
// running; under 15 seconds the digits blink red.
export const PickCommitButton: React.FC<{
    label: string;
    armed: boolean;
    isYourTurn: boolean;
    seconds: number;
    /** Extra read-out between the label and the clock (the augment step shows "spent / budget"). */
    extra?: React.ReactNode;
    /** Gold while a choice is still owed, green once it is complete. */
    tone?: "green" | "gold";
    /**
     * Why the button cannot be pressed yet. A disabled button that simply ignores the click leaves the
     * player guessing, so the press itself answers: the reason pops above the button for a few seconds
     * (and on hover).
     */
    blockedHint?: string;
    /** Exact server step. A repeated PICK phase must still release the previous step's one-shot lock. */
    submissionKey?: number | string;
    onCommit: DraftCommit;
}> = ({ label, armed, isYourTurn, seconds, extra, tone = "green", blockedHint, submissionKey, onCommit }) => {
    const urgent = seconds >= 0 && seconds <= 15;
    // Lock the plate immediately after confirmation instead of waiting for the server round-trip. This
    // also lets the static preview demonstrate the same waiting state as a live simultaneous draft.
    const [submitted, setSubmitted] = useState(false);
    const waiting = !isYourTurn || submitted;
    const effectiveArmed = armed && !waiting;
    const blocked = !waiting && !effectiveArmed && !!blockedHint;
    const [hintOpen, setHintOpen] = useState(false);
    useEffect(() => {
        if (isYourTurn) {
            setSubmitted(false);
        }
    }, [isYourTurn, submissionKey]);
    useEffect(() => {
        if (!hintOpen) {
            return undefined;
        }
        const timer = setTimeout(() => setHintOpen(false), 2600);
        return () => clearTimeout(timer);
    }, [hintOpen]);
    return (
        <Tooltip
            title={blocked ? (blockedHint ?? "") : ""}
            open={blocked && hintOpen}
            variant="soft"
            color="warning"
            placement="top"
            sx={{ fontSize: 15, fontWeight: 600 }}
        >
            <Box
                component="button"
                type="button"
                // A blocked button stays clickable ON PURPOSE: the click is what surfaces the reason.
                disabled={!effectiveArmed && !blocked}
                onClick={
                    effectiveArmed
                        ? () => {
                              setSubmitted(true);
                              void runDraftSubmission(onCommit).then((accepted) => {
                                  // A rejected/colliding request belongs to the same draft step. The player
                                  // must be able to choose again instead of timing out behind WAITING OPPONENT.
                                  if (!accepted) setSubmitted(false);
                              });
                          }
                        : blocked
                          ? () => setHintOpen(true)
                          : undefined
                }
                onMouseEnter={blocked ? () => setHintOpen(true) : undefined}
                sx={{
                    // A forged plate rather than a glossy pill: flat slate body, a hairline bevel, and the
                    // tone carried by a lit edge + a soft under-glow instead of a full-bleed gradient. Reads
                    // calmer beside the choice frame and lets the label do the talking.
                    height: DRAFT_ACTION_HEIGHT,
                    minHeight: DRAFT_ACTION_HEIGHT,
                    maxHeight: DRAFT_ACTION_HEIGHT,
                    flex: "0 0 auto",
                    width: DRAFT_ACTION_WIDTH,
                    minWidth: DRAFT_ACTION_WIDTH,
                    mt: 0,
                    position: "relative",
                    // After the board is raised, place the action plate in the visual midpoint between
                    // the bundle cards and the fixed phase rail. This keeps both vertical gaps balanced.
                    transform: "translateY(3vh)",
                    borderRadius: "10px",
                    boxSizing: "border-box",
                    border: waiting ? "1.3px solid rgba(174,58,48,.94)" : "1.3px solid rgba(202,202,202,.8)",
                    outline: 0,
                    backgroundColor: "transparent",
                    backgroundImage: "none",
                    boxShadow: waiting
                        ? "inset 0 0 22px rgba(31,5,8,.42), 0 5px 18px rgba(0,0,0,.52), 0 0 24px rgba(68,8,13,.36)"
                        : effectiveArmed
                          ? "0 5px 18px rgba(0,0,0,.58), 0 0 16px rgba(151,129,91,.2)"
                          : "inset 0 1px 0 rgba(255,255,255,.09), inset 0 -1px 0 rgba(0,0,0,.5), 0 5px 18px rgba(0,0,0,.58)",
                    color: waiting ? OPPONENT_ARMY_TEXT_COLOR : "#c0b7a6",
                    fontSize: DRAFT_ACTION_FONT_SIZE,
                    fontWeight: 700,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    display: "flex",
                    alignItems: "stretch",
                    justifyContent: "center",
                    // The three fields form one continuous plate. A flex gap exposed the underlying image
                    // between the augment counter and clock as a differently coloured vertical strip.
                    gap: 0,
                    cursor: effectiveArmed ? "pointer" : "default",
                    px: 0,
                    overflow: "visible",
                    transition: "border-color 140ms ease, box-shadow 140ms ease, transform 120ms ease",
                    // Keep the entire interior on its own layer: the stone field stays 30% darker and 15%
                    // more transparent while text, timer and divider remain unaffected.
                    "&::before": {
                        content: '\"\"',
                        position: "absolute",
                        inset: 0,
                        zIndex: 1,
                        pointerEvents: "none",
                        borderRadius: "inherit",
                        opacity: 0.9,
                        filter: "brightness(.7)",
                        // Use a deliberately stronger source brown than the sampled panel pixel: the layer
                        // is darkened and composited twice below, so the raw #080704 otherwise reads black.
                        backgroundColor: waiting ? "#1f0508" : "#120b04",
                        backgroundImage: waiting
                            ? `${OPPONENT_ARMY_BACKGROUND}, repeating-linear-gradient(14deg, rgba(255,255,255,.018) 0 1px, rgba(0,0,0,.08) 1px 3px), url(${pickCommitTextureImage})`
                            : `linear-gradient(160deg, rgba(42,24,7,.72) 0%, rgba(14,8,2,.78) 100%), repeating-linear-gradient(14deg, rgba(255,255,255,.014) 0 1px, rgba(0,0,0,.075) 1px 3px), url(${pickCommitTextureImage})`,
                        backgroundSize: "100% 100%, auto, 320px 320px",
                        backgroundPosition: "center, center, center",
                        backgroundRepeat: "no-repeat, repeat, repeat",
                        backgroundBlendMode: "normal, normal, normal",
                    },
                    // Keep a transparent interaction ring for the armed hover glow without rendering
                    // the old bitmap rails in either neutral or red waiting states.
                    "&::after": {
                        content: '\"\"',
                        position: "absolute",
                        inset: 0,
                        zIndex: 3,
                        p: "5.2px",
                        pointerEvents: "none",
                        boxSizing: "border-box",
                        borderRadius: "inherit",
                        backgroundImage: "none",
                        WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                        WebkitMaskComposite: "xor",
                        maskComposite: "exclude",
                    },
                    // Pulse the edge/glow only. Scaling or filtering the whole plate makes its thin
                    // separators shimmer as they move across fractional screen pixels.
                    animation: waiting
                        ? "hocCommitWaiting 1.35s ease-in-out infinite"
                        : effectiveArmed
                          ? `${tone === "gold" ? "hocCommitPlateGold" : "hocCommitPlate"} 1.5s ease-in-out infinite`
                          : "hocCommitAvailable 1.5s ease-in-out infinite",
                    "&:hover":
                        effectiveArmed && tone !== "gold"
                            ? {
                                  // Keep the existing green edge and double only the ambient glow. An outline
                                  // here read as a second frame around the armed button.
                                  animation: "hocCommitPlateHover 1.5s ease-in-out infinite",
                              }
                            : undefined,
                    "&:active": effectiveArmed
                        ? {
                              transform: "translateY(3vh) scale(.94)",
                              filter: "brightness(.88) contrast(1.08)",
                              boxShadow:
                                  "inset 0 4px 12px rgba(0,0,0,.72), inset 0 0 0 1.3px rgba(211,151,93,.2), 0 2px 7px rgba(0,0,0,.56)",
                              animation: "none",
                          }
                        : undefined,
                    "@keyframes hocCommitBlink": {
                        "0%, 100%": { opacity: 1 },
                        "50%": { opacity: 0.3 },
                    },
                    // Keep the interior geometry and brightness fixed throughout the idle cycle.
                    "@keyframes hocCommitAvailable": {
                        "0%, 100%": { borderColor: "rgba(202,202,202,.8)" },
                        "50%": { borderColor: "rgba(211,211,211,.86)" },
                    },
                    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                    "@keyframes hocCommitPlate": {
                        "0%, 100%": {
                            borderColor: "rgba(150,222,150,0.8)",
                            boxShadow:
                                "inset 0 1px 0 rgba(255,255,255,0.09), inset 0 -1px 0 rgba(0,0,0,0.5), 0 0 14px rgba(90,190,110,0.2)",
                        },
                        "50%": {
                            borderColor: "rgba(178,240,178,0.94)",
                            boxShadow:
                                "inset 0 1px 0 rgba(255,255,255,0.11), inset 0 -1px 0 rgba(0,0,0,0.5), 0 0 20px rgba(120,225,140,0.4)",
                        },
                    },
                    "@keyframes hocCommitPlateHover": {
                        "0%, 100%": {
                            borderColor: "rgba(150,222,150,0.8)",
                            boxShadow:
                                "inset 0 1px 0 rgba(255,255,255,0.09), inset 0 -1px 0 rgba(0,0,0,0.5), 0 0 28px rgba(90,190,110,0.4)",
                        },
                        "50%": {
                            borderColor: "rgba(178,240,178,0.94)",
                            boxShadow:
                                "inset 0 1px 0 rgba(255,255,255,0.11), inset 0 -1px 0 rgba(0,0,0,0.5), 0 0 40px rgba(120,225,140,0.8)",
                        },
                    },
                    "@keyframes hocCommitPlateGold": {
                        "0%, 100%": {
                            borderColor: "rgba(132,116,91,.84)",
                            boxShadow:
                                "inset 0 1px 0 rgba(255,255,255,.07), inset 0 -1px 0 rgba(0,0,0,.58), 0 0 16px rgba(145,121,78,.16)",
                        },
                        "50%": {
                            borderColor: "rgba(177,156,119,.94)",
                            boxShadow:
                                "inset 0 1px 0 rgba(255,255,255,.1), inset 0 -1px 0 rgba(0,0,0,.58), 0 0 22px rgba(166,139,91,.26)",
                        },
                    },
                    "@keyframes hocCommitWaiting": {
                        "0%, 100%": {
                            borderColor: "rgba(165,48,42,.84)",
                            boxShadow:
                                "inset 0 0 18px rgba(119,7,8,.26), 0 5px 18px rgba(0,0,0,.52), 0 0 18px rgba(181,31,28,.28)",
                        },
                        "50%": {
                            borderColor: "rgba(238,91,77,.98)",
                            boxShadow:
                                "inset 0 0 26px rgba(159,11,12,.42), 0 5px 18px rgba(0,0,0,.52), 0 0 32px rgba(225,49,42,.58)",
                        },
                    },
                    "@keyframes hocTimerBlink": {
                        "0%, 100%": { opacity: 1 },
                        "50%": { opacity: 0.25 },
                    },
                }}
            >
                <Box
                    aria-hidden="true"
                    sx={{
                        position: "absolute",
                        inset: 0,
                        zIndex: 1,
                        pointerEvents: "none",
                        borderRadius: "inherit",
                        bgcolor: "rgba(0,0,0,.25)",
                    }}
                />
                <Box
                    component="span"
                    data-commit-field="label"
                    sx={{
                        flex: "1 1 auto",
                        display: "grid",
                        placeItems: "center",
                        px: 2.5,
                        textAlign: "center",
                        whiteSpace: "nowrap",
                        position: "relative",
                        zIndex: 2,
                    }}
                >
                    {waiting ? t(COMMIT_WAITING_LABEL) : label}
                </Box>
                {extra !== undefined && (
                    <Box
                        component="span"
                        data-commit-field="extra"
                        sx={{
                            position: "relative",
                            width: "18.5%",
                            flex: "0 0 18.5%",
                            display: "grid",
                            placeItems: "center",
                            px: 2.5,
                            borderLeft: 0,
                            bgcolor: "rgba(255,255,255,0.03)",
                            fontVariantNumeric: "tabular-nums",
                            zIndex: 2,
                            "&::before": {
                                content: '\"\"',
                                position: "absolute",
                                left: 0,
                                top: "7%",
                                bottom: "7%",
                                width: "2px",
                                borderRadius: "2px",
                                background: waiting
                                    ? "linear-gradient(90deg, rgba(31,5,8,.95) 0 36%, rgba(151,103,52,.58) 36% 64%, rgba(31,5,8,.95) 64% 100%)"
                                    : "linear-gradient(90deg, rgba(5,5,5,.94) 0 38%, rgba(190,184,171,.3) 38% 62%, rgba(10,10,9,.94) 62% 100%)",
                                boxShadow: waiting
                                    ? "-1px 0 rgba(31,5,8,.72), 1px 0 rgba(151,103,52,.18)"
                                    : "-1px 0 rgba(0,0,0,.78), 1px 0 rgba(255,255,255,.055)",
                                // Keep the separator itself rigid while the armed plate breathes.
                                animation: "none",
                                transition: "none",
                            },
                        }}
                    >
                        {extra}
                    </Box>
                )}
                {seconds >= 0 && (
                    <Box
                        component="span"
                        data-commit-field="timer"
                        sx={{
                            position: "relative",
                            width: "21.5%",
                            flex: "0 0 21.5%",
                            display: "grid",
                            placeItems: "center",
                            px: 1.5,
                            borderLeft: 0,
                            background: waiting
                                ? "linear-gradient(90deg, rgba(68,8,13,.18), transparent 34%)"
                                : "linear-gradient(90deg, rgba(198,167,112,.035), transparent 34%)",
                            fontVariantNumeric: "tabular-nums",
                            zIndex: 2,
                            "&::before": {
                                content: '""',
                                position: "absolute",
                                left: 0,
                                top: "7%",
                                bottom: "7%",
                                width: "2px",
                                borderRadius: "2px",
                                background: waiting
                                    ? "linear-gradient(90deg, rgba(31,5,8,.95) 0 36%, rgba(151,103,52,.58) 36% 64%, rgba(31,5,8,.95) 64% 100%)"
                                    : "linear-gradient(90deg, rgba(5,5,5,.94) 0 38%, rgba(190,184,171,.3) 38% 62%, rgba(10,10,9,.94) 62% 100%)",
                                boxShadow: waiting
                                    ? "-1px 0 rgba(31,5,8,.72), 1px 0 rgba(151,103,52,.18)"
                                    : "-1px 0 rgba(0,0,0,.78), 1px 0 rgba(255,255,255,.055)",
                                animation: "none",
                                transition: "none",
                            },
                        }}
                    >
                        <Box
                            component="span"
                            sx={{
                                // Blink only the digits: parent opacity would also fade its separator.
                                color: urgent ? "#ff3b2f" : waiting ? OPPONENT_ARMY_TEXT_COLOR : "#c0b7a6",
                                textShadow: urgent ? "0 0 18px rgba(255,59,47,0.75)" : "none",
                                animation: urgent ? "hocTimerBlink 1s ease-in-out infinite" : "none",
                            }}
                        >
                            {`${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.max(0, seconds) % 60).padStart(2, "0")}`}
                        </Box>
                    </Box>
                )}
            </Box>
        </Tooltip>
    );
};

// ---- Stage panels ---------------------------------------------------------

const DoctrinePanel: React.FC<{ disabled: boolean; selected: number; onSelect: (doctrineId: number) => void }> = ({
    disabled,
    selected,
    onSelect,
}) => (
    <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", justifyContent: "center" }}>
        {[...Doctrine.DOCTRINE_LIST]
            .sort((a, b) => a.upgradePoints - b.upgradePoints)
            .map((p) => {
                const isSelected = selected === p.id;
                return (
                    <Card
                        key={p.id}
                        variant={isSelected ? "solid" : "outlined"}
                        color={isSelected ? "primary" : "neutral"}
                        sx={{ width: 250, bgcolor: isSelected ? undefined : "rgba(0,0,0,0.35)" }}
                    >
                        <CardContent sx={{ gap: 1, alignItems: "flex-start" }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                <Box
                                    sx={{
                                        width: 70,
                                        height: 70,
                                        flex: "0 0 70px",
                                        borderRadius: "50%",
                                        overflow: "hidden",
                                        boxShadow: "0 0 0 1px rgba(194,151,84,.52), 0 3px 10px rgba(0,0,0,.55)",
                                    }}
                                >
                                    <DoctrineIcon doctrineId={p.id} />
                                </Box>
                                <Typography level="title-md">{t(p.name)}</Typography>
                            </Box>
                            <Chip size="sm" color="warning" variant="soft">
                                {tf("{count} upgrade points", { count: p.upgradePoints })}
                            </Chip>
                            <Typography level="body-sm" sx={{ minHeight: 60 }}>
                                {t(p.description)}
                            </Typography>
                            <Button
                                disabled={disabled}
                                variant={isSelected ? "soft" : "solid"}
                                onClick={() => onSelect(p.id)}
                                sx={{ mt: 0.5 }}
                                fullWidth
                            >
                                {t(isSelected ? "✓ Chosen" : "Choose")}
                            </Button>
                        </CardContent>
                    </Card>
                );
            })}
    </Box>
);

const BundlePanel: React.FC<{
    bundles: [number, number, number][];
    disabled: boolean;
    locked: boolean;
    selected: number;
    onSelect: (index: number) => void;
    onInspect?: (creatureId: number) => void;
    onArtifactInspect?: (artifact: Artifact.ArtifactProperties) => void;
    onInspectEnd?: () => void;
}> = ({ bundles, disabled, locked, selected, onSelect, onInspect, onArtifactInspect, onInspectEnd }) => {
    // A phone's bundle shares the card's width among its two creatures and its artifact instead of laying out
    // fixed desktop cards (190, 190 and 160px) that ran off both edges of a 360px card.
    const { touch } = useGameLayout();
    return (
        <PhasePanel>
            <Box
                sx={{
                    width: "100%",
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: touch ? "8px" : "18px",
                    height: "100%",
                    overflow: "visible",
                    alignItems: "stretch",
                    position: "relative",
                }}
            >
                {bundles.map((bundle, index) => {
                    const [l1, l2, artifactId] = bundle;
                    const artifact = Artifact.getTier1ArtifactProperties(artifactId as Artifact.Tier1Artifact);
                    const artifactImg = images[artifact.imageKey];
                    const isSelected = selected === index;
                    const isInactive = locked && !isSelected;
                    return (
                        <Card
                            key={index}
                            data-touch-draft-choice
                            variant="outlined"
                            color="neutral"
                            onClick={disabled ? undefined : () => onSelect(index)}
                            sx={{
                                position: "relative",
                                width: "100%",
                                height: "100%",
                                overflow: "hidden",
                                cursor: disabled || locked ? "default" : "pointer",
                                bgcolor: "transparent",
                                border: isSelected
                                    ? "2px solid rgba(205,151,82,.96)"
                                    : "2px solid rgba(145,104,67,.82)",
                                borderRadius: "14px",
                                opacity: isInactive ? 0.48 : 1,
                                filter: isInactive ? "grayscale(.58) brightness(.68)" : "none",
                                boxShadow: isSelected
                                    ? "inset 0 0 0 1px rgba(17,11,6,.98), inset 0 0 0 3px rgba(134,91,49,.42), inset 0 0 24px rgba(221,166,75,.14), 0 0 0 1px rgba(222,176,91,.2), 0 0 13px rgba(222,176,91,.42), 0 3px 8px rgba(0,0,0,.58)"
                                    : "inset 0 0 0 1px rgba(12,9,7,.95), inset 0 0 0 3px rgba(79,68,58,.32), 0 3px 8px rgba(0,0,0,.58)",
                                pointerEvents: isInactive ? "none" : "auto",
                                transition:
                                    "box-shadow 160ms ease, border-color 160ms ease, opacity 160ms ease, filter 160ms ease",
                                "&:hover":
                                    disabled || locked || (selected >= 0 && !isSelected)
                                        ? undefined
                                        : {
                                              zIndex: isSelected ? 5 : 1,
                                              borderColor: "rgba(205,151,82,.96)",
                                              boxShadow:
                                                  "inset 0 0 0 1px rgba(17,11,6,.98), inset 0 0 0 3px rgba(134,91,49,.42), inset 0 0 18px rgba(221,166,75,.14), 0 0 0 1px rgba(222,176,91,.18), 0 0 12px rgba(205,151,82,.36), 0 3px 8px rgba(0,0,0,.58)",
                                          },
                                "&::before": {
                                    content: '\"\"',
                                    position: "absolute",
                                    inset: "4px",
                                    zIndex: 0,
                                    pointerEvents: "none",
                                    // Match the warm near-black well inside the fight-results frame instead of
                                    // letting the brighter draft backdrop show through the bundle.
                                    background:
                                        "linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.25)), linear-gradient(160deg, rgba(30,18,7,.64) 0%, rgba(9,6,2,.70) 100%)",
                                    borderRadius: "10px",
                                },
                                "&::after": {
                                    content: '\"\"',
                                    position: "absolute",
                                    inset: "3px",
                                    zIndex: 3,
                                    pointerEvents: "none",
                                    boxSizing: "border-box",
                                    border: "1px solid rgba(52,44,38,.92)",
                                    borderRadius: "11px",
                                },
                            }}
                        >
                            <CardContent
                                sx={{
                                    display: "grid",
                                    // One spacing token controls the two outer gutters and both inner gaps.
                                    gridTemplateColumns: touch ? "repeat(2, minmax(0, 1fr))" : "190px 190px 160px",
                                    // The two creatures share the card side by side; the artifact is a strip beneath.
                                    gridTemplateRows: touch ? "minmax(0, 1fr) auto" : undefined,
                                    alignItems: touch ? "stretch" : "center",
                                    justifyContent: "center",
                                    columnGap: touch ? "6px" : "20px",
                                    rowGap: touch ? "6px" : undefined,
                                    px: touch ? "8px" : "20px",
                                    py: "8px",
                                    flex: "1 1 auto",
                                    minHeight: 0,
                                    position: "relative",
                                    zIndex: 1,
                                }}
                            >
                                {[
                                    { id: l1, level: 1 },
                                    { id: l2, level: 2 },
                                ].map(({ id, level }) => (
                                    <Box
                                        key={level}
                                        sx={{
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            minWidth: 0,
                                            minHeight: 0,
                                            overflow: "hidden",
                                        }}
                                        onMouseEnter={() => onInspect?.(id)}
                                        onMouseLeave={() => onInspectEnd?.()}
                                    >
                                        <CreaturePortrait
                                            creatureId={id}
                                            state="available"
                                            size={190}
                                            portraitHeight={256}
                                            fill={touch}
                                            caption
                                            onInspect={onInspect}
                                            onInspectEnd={onInspectEnd}
                                        />
                                    </Box>
                                ))}
                                <Box
                                    onMouseEnter={() => onArtifactInspect?.(artifact)}
                                    onMouseLeave={() => onInspectEnd?.()}
                                    sx={{
                                        display: "flex",
                                        flexDirection: touch ? "row" : "column",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: 1,
                                        gridColumn: touch ? "1 / -1" : undefined,
                                        width: "100%",
                                        height: touch ? "auto" : "207.39px",
                                        maxHeight: "calc(100% - 4px)",
                                        alignSelf: "center",
                                        // Creature captions now overlay the portraits, so both card types share
                                        // the same natural vertical centre without a compensating translation.
                                        minWidth: 0,
                                        minHeight: 0,
                                        p: touch ? 0.5 : 1.25,
                                        borderRadius: "9px",
                                        background: "linear-gradient(180deg, rgba(30,28,24,.78), rgba(13,12,10,.9))",
                                        border: "1px solid rgba(151,103,52,.7)",
                                        boxShadow: "inset 0 0 0 1px rgba(10,8,5,.88), 0 2px 5px rgba(0,0,0,.55)",
                                        position: "relative",
                                    }}
                                >
                                    {artifactImg && (
                                        <img
                                            src={artifactImg}
                                            alt={t(artifact.name)}
                                            style={{
                                                width: touch ? "44px" : "120px",
                                                height: touch ? "44px" : "120px",
                                                objectFit: "contain",
                                                flex: "0 0 auto",
                                            }}
                                        />
                                    )}
                                    <Box sx={{ minWidth: 0, textAlign: touch ? "left" : "center" }}>
                                        <Typography
                                            sx={{
                                                fontSize: touch ? 13 : 15,
                                                lineHeight: touch ? 1.2 : undefined,
                                                fontWeight: 700,
                                                color: "#dcb158",
                                                textTransform: "uppercase",
                                                overflowWrap: "anywhere",
                                            }}
                                        >
                                            {t(artifact.name)}
                                        </Typography>
                                        <Typography
                                            sx={{
                                                fontSize: touch ? 10 : 12,
                                                letterSpacing: touch ? "0.04em" : "0.1em",
                                                textTransform: "uppercase",
                                                color: "#7c8290",
                                            }}
                                        >
                                            {t("Tier-1 artifact")}
                                        </Typography>
                                    </Box>
                                </Box>
                            </CardContent>
                            <PremiumMark kind="bundle" value={index} />
                        </Card>
                    );
                })}
            </Box>
        </PhasePanel>
    );
};
const MemoizedBundlePanel = React.memo(BundlePanel);

// The frame every phase's choices sit in: same width, padding and border, so switching phases only swaps
// the contents and nothing on screen jumps.
export const PhasePanel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <Box
        sx={{
            position: "relative",
            width: "100%",
            // Exactly the height left over inside the fixed board, so every phase's frame is the same box and
            // its contents shrink to fit instead of scrolling.
            height: "100%",
            minHeight: 0,
            overflow: "visible",
            p: 0,
            borderRadius: 0,
            bgcolor: "transparent",
            border: 0,
        }}
    >
        {children}
    </Box>
);

// Draft pools are faction-balanced (4/4/4/4 on L1-L2, 3/3/3/3 on L3-L4) and never contain Death, so the
// grid can lay the level out as two factions per row.
const FACTION_ORDER = ["Life", "Nature", "Chaos", "Might"] as const;
const PICK_GRID_FACTION_ORDER = ["Life", "Nature", "Chaos", "Might"] as const;

const FACTION_COLOR: Record<string, string> = {
    Life: "#e0d3b0",
    Nature: "#aebf92",
    Chaos: "#e0a06a",
    Might: "#9fb6d4",
};

const PickPanel = React.memo<{
    level: number;
    banned: number[];
    picked: number[];
    opponentTaken: number[];
    disabled: boolean;
    pendingId?: number;
    onSelect: (creatureId: number) => void;
    onInspect?: (creatureId: number) => void;
    onInspectEnd?: () => void;
}>(({ level, banned, picked, opponentTaken, disabled, pendingId, onSelect, onInspect, onInspectEnd }) => {
    const orderEditor = usePickPreviewOrder();
    const preview = isCreatureOrderPreview();
    const reordering = preview && orderEditor.editing;
    useEffect(() => {
        if (reordering) onInspectEnd?.();
    }, [reordering, onInspectEnd]);
    const bannedSet = new Set(banned);
    const pickedSet = new Set(picked);
    const takenSet = new Set(opponentTaken);
    const creatures = (level >= 1 ? getCreaturesByLevel(level) : []).filter(
        (creatureId) => creatureFullConfig(creatureId)?.faction !== "Death",
    );
    const defaultCreatures = PICK_GRID_FACTION_ORDER.flatMap((faction) =>
        creatures.filter((creatureId) => creatureFullConfig(creatureId)?.faction === faction),
    );
    const orderedCreatures = applyPickPreviewOrder(defaultCreatures, orderEditor.orders[level]);
    const columns = Math.max(1, Math.ceil(orderedCreatures.length / 2));
    // WebKit sizes a max-content track holding an aspect-ratio tile of percentage height at 0px, so a phone (Safari)
    // lays the three-per-faction levels on equal tracks instead and centres each tile on its own.
    const { touch } = useGameLayout();
    const evenTracks = level >= 3 && !touch;

    return (
        <PhasePanel>
            {/* One flat two-row grid keeps faction order. The horizontal inset is slightly smaller than the
                column gap so the frame border plus the cards' 99% scale produce equal visible spacing at
                the outer edges and between neighbours. Portraits retain the bundle cards' 190:256 geometry. */}
            <Box
                sx={{
                    position: "relative",
                    left: "-1%",
                    width: "102%",
                    display: "grid",
                    gridTemplateColumns: evenTracks
                        ? `repeat(${columns}, max-content)`
                        : `repeat(${columns}, minmax(0, 1fr))`,
                    gridTemplateRows: "repeat(2, minmax(0, 1fr))",
                    gridAutoFlow: "row",
                    columnGap: level >= 3 ? 0 : "0.214%",
                    rowGap: "0.3%",
                    justifyContent: level >= 3 ? "space-evenly" : undefined,
                    height: "100%",
                    minHeight: 0,
                    px: level >= 3 ? 0 : "0.126%",
                    py: "0.3%",
                    boxSizing: "border-box",
                    overflow: "visible",
                    isolation: "isolate",
                    // Preserve the original two-pixel box model so the cards do not move; the visible frame
                    // is painted beyond the grid without changing any card geometry.
                    border: "2px solid transparent",
                    borderRadius: "14px",
                    "&::before": {
                        content: '\"\"',
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: "-3%",
                        bottom: "-2.5%",
                        zIndex: 0,
                        pointerEvents: "none",
                        border: "2px solid rgba(145,104,67,.82)",
                        borderRadius: "14px",
                        background:
                            "linear-gradient(rgba(0,0,0,.24), rgba(0,0,0,.24)), linear-gradient(160deg, rgba(30,18,7,.58) 0%, rgba(9,6,2,.68) 100%)",
                        boxShadow:
                            "inset 0 0 0 1px rgba(12,9,7,.95), inset 0 0 0 3px rgba(79,68,58,.32), 0 3px 8px rgba(0,0,0,.58)",
                    },
                    "&::after": {
                        content: '\"\"',
                        position: "absolute",
                        left: "3px",
                        right: "3px",
                        top: "calc(-3% + 3px)",
                        bottom: "calc(-2.5% + 3px)",
                        zIndex: 2,
                        pointerEvents: "none",
                        border: "1px solid rgba(52,44,38,.92)",
                        borderRadius: "11px",
                    },
                    "& > *": {
                        position: "relative",
                        zIndex: 1,
                    },
                }}
            >
                {orderedCreatures.map((creatureId, index) => {
                    let state: PortraitState = "available";
                    if (pickedSet.has(creatureId)) state = "picked";
                    else if (bannedSet.has(creatureId)) state = "banned";
                    else if (takenSet.has(creatureId)) state = "taken";
                    const columnIndex = index % columns;
                    return (
                        <CreaturePortrait
                            key={creatureId}
                            creatureId={creatureId}
                            state={state}
                            disabled={disabled}
                            fill
                            caption
                            evenlySpaced={level >= 3}
                            horizontalOffset={((columns - 1) / 2 - columnIndex) * 2}
                            verticalOffsetPercent={index < columns ? -2.727 : 1.727}
                            pending={pendingId === creatureId}
                            reordering={reordering}
                            reorderSelected={
                                reordering &&
                                orderEditor.selected?.level === level &&
                                orderEditor.selected.id === creatureId
                            }
                            onClick={() =>
                                reordering
                                    ? selectPickPreviewSwap(level, creatureId, orderedCreatures)
                                    : onSelect(creatureId)
                            }
                            onInspect={reordering ? undefined : onInspect}
                            onInspectEnd={reordering ? undefined : onInspectEnd}
                        />
                    );
                })}
            </Box>
        </PhasePanel>
    );
});

export const ArtifactPanel: React.FC<{
    disabled: boolean;
    selected: number;
    offered: number[];
    onSelect: (artifactId: number) => void;
    onInspect?: (artifact: Artifact.ArtifactProperties) => void;
    onInspectEnd?: () => void;
}> = ({ disabled, selected, offered, onSelect, onInspect, onInspectEnd }) => {
    // The server offers 3 random Tier-2 artifacts. Fall back to the full list only if no offer has
    // arrived yet (e.g. a server that predates the offer field), so the picker is never empty.
    const offeredIds = offered.length ? offered : Artifact.TIER2_ARTIFACT_LIST.map((a) => a.id);
    // A phone's card is shorter than the 154px art plus its two captions, more so under the Premium row, and the
    // card clipped the art's top and the tier line (owner, 2026-12-15: "Arts look cut"). There the art takes the
    // height the captions leave, up to its own size, and the captions shrink.
    const { touch } = useGameLayout();
    return (
        <PhasePanel>
            <Box
                sx={{
                    width: "100%",
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gridTemplateRows: "minmax(0, 1fr)",
                    gap: "18px",
                    height: "100%",
                    minHeight: 0,
                    overflow: "hidden",
                    alignItems: "stretch",
                }}
            >
                {offeredIds.map((id) => {
                    const a = Artifact.getTier2ArtifactProperties(id as Artifact.Tier2Artifact);
                    const isSelected = selected === a.id;
                    return (
                        <Card
                            key={a.id}
                            data-touch-draft-choice
                            variant="outlined"
                            color="neutral"
                            onClick={disabled ? undefined : () => onSelect(id)}
                            onMouseEnter={() => onInspect?.(a)}
                            onMouseLeave={() => onInspectEnd?.()}
                            sx={{
                                position: "relative",
                                height: "100%",
                                minHeight: 0,
                                overflow: "hidden",
                                cursor: disabled ? "default" : "pointer",
                                bgcolor: "transparent",
                                boxSizing: "border-box",
                                // The selected plate uses a 30% heavier, brighter gold edge while keeping
                                // the card's outer dimensions fixed, so selection is unmistakable.
                                border: isSelected
                                    ? "2.6px solid rgba(235,181,92,1)"
                                    : "2px solid rgba(145,104,67,.82)",
                                borderRadius: "14px",
                                boxShadow: isSelected
                                    ? "inset 0 0 0 1px rgba(17,11,6,.98), inset 0 0 0 3px rgba(177,119,52,.58), inset 0 0 28px rgba(239,184,82,.22), 0 0 0 1px rgba(244,194,103,.38), 0 0 18px rgba(235,177,75,.62), 0 3px 8px rgba(0,0,0,.58)"
                                    : "inset 0 0 0 1px rgba(12,9,7,.95), inset 0 0 0 3px rgba(79,68,58,.32), 0 3px 8px rgba(0,0,0,.58)",
                                transition: "none",
                                "&:hover": {
                                    bgcolor: "transparent",
                                    borderColor: isSelected ? "rgba(235,181,92,1)" : "rgba(145,104,67,.82)",
                                    boxShadow: isSelected
                                        ? "inset 0 0 0 1px rgba(17,11,6,.98), inset 0 0 0 3px rgba(177,119,52,.58), inset 0 0 28px rgba(239,184,82,.22), 0 0 0 1px rgba(244,194,103,.38), 0 0 18px rgba(235,177,75,.62), 0 3px 8px rgba(0,0,0,.58)"
                                        : "inset 0 0 0 1px rgba(12,9,7,.95), inset 0 0 0 3px rgba(79,68,58,.32), 0 3px 8px rgba(0,0,0,.58)",
                                    transform: "none",
                                },
                                "&::before": {
                                    content: '\"\"',
                                    position: "absolute",
                                    inset: "4px",
                                    zIndex: 0,
                                    pointerEvents: "none",
                                    background:
                                        "linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.25)), linear-gradient(160deg, rgba(30,18,7,.64) 0%, rgba(9,6,2,.70) 100%)",
                                    borderRadius: "10px",
                                },
                                "&::after": {
                                    content: '\"\"',
                                    position: "absolute",
                                    inset: "3px",
                                    zIndex: 3,
                                    pointerEvents: "none",
                                    border: "1px solid rgba(52,44,38,.92)",
                                    borderRadius: "11px",
                                },
                            }}
                        >
                            <CardContent
                                sx={{
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: touch ? 0.5 : 1.5,
                                    p: touch ? "8px 6px" : 2,
                                    flex: "1 1 auto",
                                    minHeight: 0,
                                    height: "100%",
                                    position: "relative",
                                    zIndex: 1,
                                }}
                            >
                                {images[a.imageKey] && (
                                    <Box
                                        component="img"
                                        src={images[a.imageKey]}
                                        alt={t(a.name)}
                                        data-artifact-art
                                        sx={
                                            touch
                                                ? {
                                                      width: "100%",
                                                      maxWidth: "154px",
                                                      height: "auto",
                                                      maxHeight: "154px",
                                                      flex: "1 1 0",
                                                      minHeight: 0,
                                                      objectFit: "contain",
                                                  }
                                                : {
                                                      width: "154px",
                                                      height: "154px",
                                                      flex: "0 0 auto",
                                                      objectFit: "contain",
                                                      borderRadius: "14px",
                                                  }
                                        }
                                    />
                                )}
                                <Typography
                                    sx={{
                                        flexShrink: 0,
                                        fontSize: touch ? "21px" : "29px",
                                        lineHeight: touch ? 1.1 : 1.15,
                                        fontWeight: 700,
                                        color: "#dcb158",
                                        textAlign: "center",
                                    }}
                                >
                                    {t(a.name)}
                                </Typography>
                                <Typography
                                    sx={{
                                        flexShrink: 0,
                                        fontSize: touch ? "12px" : "19.5px",
                                        lineHeight: 1.15,
                                        letterSpacing: touch ? "0.08em" : "0.12em",
                                        textTransform: "uppercase",
                                        color: "#9aa0ab",
                                        textAlign: "center",
                                    }}
                                >
                                    {t("Tier-2 artifact")}
                                </Typography>
                            </CardContent>
                            <PremiumMark kind="artifact" value={id} />
                        </Card>
                    );
                })}
            </Box>
        </PhasePanel>
    );
};

// ---- t("Your army") summary bar ---------------------------------------------

const doctrineName = (doctrineId: number): string =>
    Doctrine.getDoctrineProperties(doctrineId as Doctrine.Doctrine)?.name ?? "";

// A hairline between the groups a rail carries: doctrine | synergies | the army | artifacts.
/**
 * The doctrine crest opening each army rail. It lost the gold ring that used to pad it out, so the
 * artwork's own frame carries the glyph: 30px -> +13% -> +16% again, by owner review.
 */
const DRAFT_RAIL_DOCTRINE_ICON_SIZE_PX = 39.32;
/**
 * The rail centres its complete row, so the free space ends up split evenly OUTSIDE the row instead of
 * around this first icon: it sat ~22px from the rail's edge but only ~8px from the divider beside it.
 * Half that difference, applied as an optical shift, centres the crest between the two without moving
 * the divider or anything after it.
 */
const DRAFT_RAIL_DOCTRINE_ICON_CENTERING_NUDGE_PX = 5.6;

const BarDivider: React.FC<{ strong?: boolean }> = ({ strong }) => (
    <Box
        sx={{
            width: "1px",
            alignSelf: "center",
            height: strong ? 30 : 26,
            borderRadius: "1px",
            flex: "0 0 auto",
            bgcolor: strong ? "rgba(255,255,255,0.34)" : "rgba(255,255,255,0.2)",
            mx: 0.35,
        }}
    />
);

// ---- Synergy progress -----------------------------------------------------
//
// The synergy LEVEL climbs automatically while drafting (level 1/2/3 at 2/4/6 units of a faction — the
// same UNITS_TO_SYNERGY_LEVEL ladder the engine applies), but WHICH of the faction's two synergies
// applies is picked later, at the setup stage. So these rail dots track the level under the FACTION
// crest and name both candidates — presuming neither, since the choice hasn't happened yet.
export const synergyLevelForFaction = (picked: number[], faction: string): number => {
    const units = picked.filter((id) => id && creatureFullConfig(id)?.faction === faction).length;
    return Math.min(Math.floor(units / 2), 3);
};

// Human-readable name of a synergy variant, for the badge tooltip.
const SYNERGY_VARIANT_LABEL: Record<string, string> = {
    "Life:1": "Supply",
    "Life:2": "Morale & luck",
    "Nature:1": "Board units",
    "Nature:2": "Flying armor",
    "Chaos:1": "Movement",
    "Chaos:2": "Break on attack",
    "Might:1": "Aura range",
    "Might:2": "Abilities power",
};

/**
 * The four synergies THIS match fields, one per faction.
 *
 * There is nothing to pick: the variant of each pair is drawn from the game id (the server draws the same
 * one for the fight), so the rails show the actual synergy — its own icon, its own description — from the
 * first screen of the draft, and it levels itself at 2 / 4 / 6 units of that faction.
 */
export const SynergyDots: React.FC<{
    picked: number[];
    tone: "own" | "opponent";
    gameId?: string;
    /** Creature clicked but not yet confirmed — its faction's badge previews the level it would light. */
    pendingId?: number;
}> = ({ picked, tone, gameId, pendingId }) => {
    const ownGlow = ownArmyAccent().accent(0.35);
    const variants = synergyVariantsForSeed(gameId ?? "");
    const pendingFaction = pendingId ? creatureFullConfig(pendingId)?.faction : undefined;
    return (
        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "nowrap" }}>
            {FACTION_ORDER.map((faction) => {
                const variant = variants[faction];
                const level = synergyLevelForFaction(picked, faction);
                // The staged creature is counted separately: if confirming it would raise this faction's
                // level, the badge lights up and blinks the level it is ABOUT to reach.
                const previewLevel =
                    pendingFaction === faction && pendingId
                        ? synergyLevelForFaction([...picked, pendingId], faction)
                        : level;
                const previewing = previewLevel > level;
                const shownLevel = previewing ? previewLevel : level;
                const key = `${faction}:${variant}:${shownLevel || 1}`;
                const img = SYNERGY_KEY_TO_IMAGE[key as keyof typeof SYNERGY_KEY_TO_IMAGE];
                const label = t(SYNERGY_VARIANT_LABEL[`${faction}:${variant}`] ?? faction);
                const units = picked.filter((id) => id && creatureFullConfig(id)?.faction === faction).length;
                // The whole ladder, not just the rung the army is on: what this synergy gives now, and the two
                // numbers it is drafting towards, with the level in force picked out in gold.
                const tip = (
                    <SynergyLadderTip
                        faction={faction}
                        variant={variant}
                        label={label}
                        level={level}
                        previewLevel={previewLevel}
                        units={units}
                    />
                );
                return (
                    <Tooltip key={faction} title={tip} variant="soft" placement="top">
                        <Box
                            sx={{
                                position: "relative",
                                width: 37,
                                height: 37,
                                borderRadius: "50%",
                                display: "grid",
                                placeItems: "center",
                                flex: "0 0 auto",
                                border: `1px solid ${
                                    shownLevel ? (FACTION_COLOR[faction] ?? "#e9e6df") : "rgba(255,255,255,0.16)"
                                }`,
                                bgcolor: shownLevel ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.02)",
                                opacity: shownLevel ? 1 : 0.4,
                                filter: shownLevel ? "none" : "grayscale(1)",
                                boxShadow: shownLevel
                                    ? `0 0 8px ${tone === "own" ? ownGlow : "rgba(226,120,150,0.3)"}`
                                    : "none",
                                transition: "opacity 160ms ease, box-shadow 160ms ease",
                                animation: previewing ? "hocSynergyPreview 1s ease-in-out infinite" : "none",
                                "@keyframes hocSynergyPreview": {
                                    "0%, 100%": {
                                        boxShadow: `0 0 8px ${FACTION_COLOR[faction] ?? "#e9e6df"}55`,
                                        transform: "scale(1)",
                                    },
                                    "50%": {
                                        boxShadow: `0 0 18px ${FACTION_COLOR[faction] ?? "#e9e6df"}cc`,
                                        transform: "scale(1.08)",
                                    },
                                },
                            }}
                        >
                            {img && (
                                <img
                                    src={img}
                                    alt={label}
                                    // Fills the badge right up to its ring: the frame keeps its 1px edge
                                    // and the art takes everything inside it.
                                    style={{
                                        width: "calc(100% - 2px)",
                                        height: "calc(100% - 2px)",
                                        borderRadius: "50%",
                                        objectFit: "cover",
                                    }}
                                />
                            )}
                            {shownLevel > 0 && (
                                <Typography
                                    sx={{
                                        position: "absolute",
                                        right: -3,
                                        bottom: -3,
                                        minWidth: 12,
                                        px: "2px",
                                        borderRadius: "6px",
                                        fontSize: 9,
                                        fontWeight: 700,
                                        lineHeight: "12px",
                                        textAlign: "center",
                                        color: "#0b0d12",
                                        bgcolor: FACTION_COLOR[faction] ?? "#e9e6df",
                                    }}
                                >
                                    {shownLevel}
                                </Typography>
                            )}
                        </Box>
                    </Tooltip>
                );
            })}
        </Box>
    );
};

// Fixed slot layout shown for BOTH armies: [L1, L1, L2, L2, L3, L4]. Mirrors CreaturePoolByLevel = [2,2,1,1]
// and the level-sorted creaturesPicked order the server now maintains, so a slot index maps 1:1 to a level.
const ARMY_LAYOUT: number[] = [1, 1, 2, 2, 3, 4];

// Place picked creature ids into the fixed level layout. Returns an array of length ARMY_LAYOUT.length where each cell
// is either the picked creature id of that level (filled left-to-right within each level) or 0 when empty.
// Empty picks get a level so the caller can render a labelled placeholder.
const placeIntoLevelSlots = (picked: number[]): { id: number; level: number }[] => {
    const valid = picked.filter((id) => id && id !== CreatureVals.NO_CREATURE);
    // Bucket creatures by level, preserving arrival order within a level.
    const byLevel: Record<number, number[]> = { 1: [], 2: [], 3: [], 4: [] };
    for (const id of valid) {
        const lvl = (getCreatureLevel(id) as number) || 0;
        if (lvl >= 1 && lvl <= 4) {
            byLevel[lvl].push(id);
        }
    }
    return ARMY_LAYOUT.map((level) => ({ id: byLevel[level].shift() ?? 0, level }));
};

const DraftArtifactSlots: React.FC<{
    artifactTier1: number;
    artifactTier2: number;
    onArtifactInspect?: (artifact: Artifact.ArtifactProperties) => void;
    onInspectEnd?: () => void;
}> = ({ artifactTier1, artifactTier2, onArtifactInspect, onInspectEnd }) => {
    const t1 = artifactTier1 > 0 ? Artifact.TIER1_ARTIFACTS[artifactTier1 as Artifact.Tier1Artifact] : undefined;
    const t2 = artifactTier2 > 0 ? Artifact.TIER2_ARTIFACTS[artifactTier2 as Artifact.Tier2Artifact] : undefined;
    return (
        <Box sx={{ display: "flex", gap: 0.5 }}>
            {[t1, t2].map((a, tier) => {
                const img = a ? images[a.imageKey] : undefined;
                return (
                    <Tooltip
                        key={`artifact-tier-${tier + 1}`}
                        title={
                            a ? (
                                <Box sx={{ maxWidth: 300 }}>
                                    <Typography level="title-sm" textColor="inherit">
                                        {t(a.name)}
                                    </Typography>
                                    <Typography level="body-sm" textColor="inherit">
                                        {t(Artifact.formatArtifactDescription(a))}
                                    </Typography>
                                </Box>
                            ) : (
                                tf("Tier-{tier} artifact — none picked", { tier: tier + 1 })
                            )
                        }
                        variant="soft"
                    >
                        <Box
                            aria-label={tf("Tier-{tier} artifact: {name}", {
                                tier: tier + 1,
                                name: a ? t(a.name) : t("none picked"),
                            })}
                            onMouseEnter={a ? () => onArtifactInspect?.(a) : undefined}
                            onMouseLeave={a ? () => onInspectEnd?.() : undefined}
                            sx={{
                                width: 32,
                                height: 32,
                                flex: "0 0 auto",
                                borderRadius: "7px",
                                display: "grid",
                                placeItems: "center",
                                border: a ? "1px solid rgba(245,158,11,0.45)" : "1px dashed rgba(245,158,11,0.28)",
                                bgcolor: a ? "rgba(245,158,11,0.08)" : "rgba(245,158,11,0.03)",
                                overflow: "hidden",
                            }}
                        >
                            {img && (
                                <img
                                    src={img}
                                    alt={a ? t(a.name) : ""}
                                    style={{
                                        width: "100%",
                                        height: "100%",
                                        objectFit: "cover",
                                        borderRadius: "inherit",
                                        transform: "scale(1.15)",
                                    }}
                                />
                            )}
                        </Box>
                    </Tooltip>
                );
            })}
        </Box>
    );
};

// Sticky bottom-center summary of the player's own draft so far — chosen doctrine (doctrine), picked units, and
// picked artifacts. Stays pinned as the draft advances so the player always sees the army they're building.
export const MyDraftBar: React.FC<{
    doctrine: number;
    picked: number[];
    artifactTier1: number;
    artifactTier2: number;
    onInspect?: (creatureId: number) => void;
    onArtifactInspect?: (artifact: Artifact.ArtifactProperties) => void;
    onInspectEnd?: () => void;
    /** Seeds this match's synergy draw — the rails show the four synergies actually in play. */
    gameId?: string;
    /** Creature staged for confirmation, so its synergy can be previewed. */
    pendingId?: number;
}> = ({
    doctrine,
    picked,
    artifactTier1,
    artifactTier2,
    onInspect,
    onArtifactInspect,
    onInspectEnd,
    gameId,
    pendingId,
}) => {
    // The doctrine is chosen before entering the draft. During the short gap before the server echoes it,
    // keep showing that persisted choice instead of falling back to the old no-doctrine emoji.
    const visibleDoctrine = doctrine > 0 ? doctrine : getPreGameDoctrine();
    const visibleDoctrineCopy = getDoctrineCopy(visibleDoctrine);
    // Fixed 6 slots in level order [L1,L1,L2,L2,L3,L4], filled progressively (mirrors OpponentDraftBar).
    const slots = placeIntoLevelSlots(picked);
    // This rail is the player's OWN army, so it flies their chosen colour. The opponent's rail opposite is
    // left alone: it is already red, and red is what their units will be painted on the board.
    const mine = ownArmyAccent();
    return (
        <Box
            data-draft-army-bar="mine"
            sx={{
                flex: "1 1 0",
                width: 0,
                display: "flex",
                justifyContent: "center",
            }}
        >
            <Sheet
                variant="soft"
                sx={{
                    position: "relative",
                    pointerEvents: "auto",
                    display: "flex",
                    alignItems: "center",
                    gap: 0.6,
                    px: 0.9,
                    py: 0.25,
                    minHeight: 62,
                    maxWidth: "100%",
                    flexWrap: "nowrap",
                    overflow: "hidden",
                    justifyContent: "center",
                    borderRadius: "10px",
                    bgcolor: "transparent",
                    // A clean, continuous cloth tone. Removing the cropped source banner also removes its
                    // residual edge ornaments, which showed up as unrelated debris at both ends.
                    backgroundImage: mine.cloth,
                    backgroundSize: "100% 100%",
                    backgroundPosition: "center",
                    backgroundRepeat: "no-repeat",
                    backgroundBlendMode: "normal, normal",
                    border: 0,
                    color: mine.text,
                    width: "100%",
                    "&::after": {
                        content: '\"\"',
                        position: "absolute",
                        inset: 0,
                        zIndex: 10,
                        pointerEvents: "none",
                        boxSizing: "border-box",
                        borderRadius: "10px",
                        border: "1px solid rgba(151,103,52,.66)",
                        boxShadow: "inset 0 0 0 1px rgba(10,8,5,.88), 0 1px 3px rgba(0,0,0,.65)",
                    },
                }}
            >
                <Tooltip
                    variant="soft"
                    placement="top"
                    title={
                        <Box sx={{ width: 330, maxWidth: "78vw", p: 0.45, display: "grid", gap: 0.65 }}>
                            <Typography level="title-sm" sx={{ color: "#efe4cc" }}>
                                {t(doctrineName(visibleDoctrine))}
                            </Typography>
                            <Typography level="body-xs" sx={{ color: "rgba(255,255,255,.88)", lineHeight: 1.35 }}>
                                {visibleDoctrineCopy && t(visibleDoctrineCopy.detail)}
                            </Typography>
                            {visibleDoctrineCopy && (
                                <Typography level="body-xs" sx={{ color: "#dcb158", lineHeight: 1.3 }}>
                                    {t(visibleDoctrineCopy.budget)}
                                </Typography>
                            )}
                        </Box>
                    }
                >
                    <Box
                        sx={{
                            width: DRAFT_RAIL_DOCTRINE_ICON_SIZE_PX,
                            height: DRAFT_RAIL_DOCTRINE_ICON_SIZE_PX,
                            flex: "0 0 auto",
                            display: "grid",
                            placeItems: "center",
                            fontSize: 22,
                            lineHeight: 1,
                            // The doctrine artwork carries its own forged ring, so the extra gold circle and
                            // its tinted disc only fenced it in and made it read smaller than the crests.
                            // Nudged left purely optically: the rail centres its whole row, which left this
                            // icon hugging the divider with all the slack on its outer side.
                            position: "relative",
                            left: `-${DRAFT_RAIL_DOCTRINE_ICON_CENTERING_NUDGE_PX}px`,
                        }}
                    >
                        <DoctrineIcon doctrineId={visibleDoctrine} />
                    </Box>
                </Tooltip>
                <BarDivider strong />
                <SynergyDots picked={picked} tone="own" gameId={gameId} pendingId={pendingId} />
                <BarDivider />
                <Box sx={{ display: "flex", gap: 0.55, flexWrap: "nowrap", flex: "0 0 auto" }}>
                    {slots.map((slot, i) => {
                        const id = slot.id;
                        if (id) {
                            return (
                                <Tooltip key={`${id}-${i}`} title={creatureName(id)} variant="soft">
                                    <Box
                                        onMouseEnter={() => onInspect?.(id)}
                                        onMouseLeave={() => onInspectEnd?.()}
                                        sx={{
                                            width: 38,
                                            height: 46,
                                            flex: "0 0 auto",
                                            borderRadius: "9px",
                                            overflow: "hidden",
                                            border: `1px solid ${mine.accent(0.5)}`,
                                        }}
                                    >
                                        <CreaturePortraitImage
                                            creatureId={id}
                                            alt={creatureName(id)}
                                            layoutArtAtSize
                                            sx={{ width: "100%", height: "100%" }}
                                        />
                                    </Box>
                                </Tooltip>
                            );
                        }
                        // Empty slot: show the level it will hold, so the layout reads as 6 ordered slots.
                        return (
                            <Tooltip
                                key={`empty-${i}`}
                                title={tf("Level {level} slot", { level: slot.level })}
                                variant="soft"
                            >
                                <Box
                                    sx={{
                                        width: 38,
                                        height: 46,
                                        flex: "0 0 auto",
                                        borderRadius: "9px",
                                        display: "grid",
                                        placeItems: "center",
                                        border: `1px dashed ${mine.accent(0.35)}`,
                                        bgcolor: mine.accent(0.05),
                                        color: mine.soft(0.55),
                                        fontSize: 14,
                                        fontWeight: 700,
                                    }}
                                >
                                    L{slot.level}
                                </Box>
                            </Tooltip>
                        );
                    })}
                </Box>
                <BarDivider />
                {/* BOTH artifact slots are always here — the tier-2 one as an empty frame until it is
                    drafted. Rendering it only once picked shifted everything left of it mid-draft. */}
                <DraftArtifactSlots
                    artifactTier1={artifactTier1}
                    artifactTier2={artifactTier2}
                    onArtifactInspect={onArtifactInspect}
                    onInspectEnd={onInspectEnd}
                />
            </Sheet>
        </Box>
    );
};

// ---- Root view ------------------------------------------------------------

interface StainedGlassProps {
    /** Local layout comparisons; live drafts retain their standard inline scouting summary. */
    banPlacement?: DraftBanPlacement;
    userTeam: TeamType;
    /** This match's id — seeds the per-game synergy draw shown in the rails. */
    gameId?: string;
    opponentLabel?: string;
    height?: number;
    /** Ranked/private games hide the opponent rail while the final augment event hands off to Setup. */
    showOpponentRosterDuringAugmentHandoff?: boolean;
    /** Optional pick-phase action pinned to the top-right corner (the compact exit control). */
    systemControl?: React.ReactNode;
}

// The opponent's army rendered as EXACTLY 6 fixed level-ordered slots [L1,L1,L2,L2,L3,L4]. Each slot shows one
// of three states: a portrait (the opponent has picked there AND your doctrine reveals it), an eye (your
// doctrine watches that slot but the opponent hasn't filled it yet), or a "?" (not revealed by your doctrine).
// `opponentPicked` is a slot-ALIGNED array (length = ARMY_LAYOUT.length): the creature id at each watched slot
// the opponent has filled, and 0 elsewhere — so a creature stays at its true positional slot (a bundle L2 at
// index 2 vs a separately-picked L2 at index 3) instead of being bucket-filled left-to-right. `watchedSlots`
// is the set of slot indices (0..5) your scouting doctrine watches — a watched-but-empty slot shows the eye.
export const OpponentDraftBar: React.FC<{
    opponentPicked: number[];
    artifactTier1?: number;
    artifactTier2?: number;
    opponentLabel: string;
    // Opponent slot indices (0..5) this player's scouting doctrine actually watches — server-authoritative
    // (SSE `ws` / slotsSeen), seeded at doctrine selection: all six for Spymaster, the three tier-block-random
    // slots for Scout, none for Blind Fury.
    watchedSlots: number[];
    onInspect?: (creatureId: number) => void;
    onInspectEnd?: () => void;
    /** Seeds this match's synergy draw — the rails show the four synergies actually in play. */
    gameId?: string;
}> = ({ opponentPicked, artifactTier1, artifactTier2, watchedSlots, onInspect, onInspectEnd, gameId }) => {
    // Build the 6 fixed level-ordered slots directly from the slot-aligned reveal array (no bucketing), so each
    // creature lands at its real slot index — preserving bundle-vs-picked ordering within a level.
    const slots = ARMY_LAYOUT.map((level, i) => ({ id: opponentPicked[i] ?? 0, level }));
    // The exact slot indices your doctrine watches, straight from the server (NOT the first-N slots): the Scout
    // doctrine watches three tier-block-random slots the server seeded, so the eye lands on the SAME slot the
    // reveal flips — no longer a misleading fixed 1-2-3. A watched-but-not-yet-picked slot shows the eye.
    const watched = new Set(watchedSlots);
    return (
        <Box
            data-draft-army-bar="opponent"
            sx={{
                flex: "1 1 0",
                width: 0,
                display: "flex",
                justifyContent: "center",
            }}
        >
            <Sheet
                variant="soft"
                sx={{
                    position: "relative",
                    pointerEvents: "auto",
                    display: "flex",
                    alignItems: "center",
                    gap: 0.6,
                    px: 0.9,
                    py: 0.25,
                    minHeight: 62,
                    maxWidth: "100%",
                    flexWrap: "nowrap",
                    overflow: "hidden",
                    justifyContent: "center",
                    borderRadius: "10px",
                    bgcolor: "transparent",
                    backgroundImage: OPPONENT_ARMY_BACKGROUND,
                    backgroundSize: "100% 100%",
                    backgroundPosition: "center",
                    backgroundRepeat: "no-repeat",
                    backgroundBlendMode: "normal, normal",
                    border: 0,
                    width: "100%",
                    color: OPPONENT_ARMY_TEXT_COLOR,
                    "&::after": {
                        content: '\"\"',
                        position: "absolute",
                        inset: 0,
                        zIndex: 10,
                        pointerEvents: "none",
                        boxSizing: "border-box",
                        borderRadius: "10px",
                        border: "1px solid rgba(151,103,52,.66)",
                        boxShadow: "inset 0 0 0 1px rgba(10,8,5,.88), 0 1px 3px rgba(0,0,0,.65)",
                    },
                }}
            >
                {/* Only the picks your doctrine reveals count — a hidden slot cannot light a synergy. */}
                <SynergyDots picked={opponentPicked} tone="opponent" gameId={gameId} />
                <BarDivider strong />
                <Box sx={{ display: "flex", gap: 0.55, flexWrap: "nowrap", flex: "0 0 auto" }}>
                    {slots.map((slot, i) => {
                        const id = slot.id;
                        const isWatched = watched.has(i);
                        if (id) {
                            // Watched slot the opponent has filled -> reveal the creature portrait.
                            return (
                                <Tooltip key={`opp-${id}-${i}`} title={creatureName(id)} variant="soft">
                                    <Box
                                        onMouseEnter={() => onInspect?.(id)}
                                        onMouseLeave={() => onInspectEnd?.()}
                                        sx={{
                                            width: 36,
                                            height: 44,
                                            flex: "0 0 auto",
                                            borderRadius: "9px",
                                            overflow: "hidden",
                                            border: "1px solid rgba(240,120,120,0.6)",
                                        }}
                                    >
                                        <CreaturePortraitImage
                                            creatureId={id}
                                            alt={creatureName(id)}
                                            layoutArtAtSize
                                            sx={{ width: "100%", height: "100%" }}
                                        />
                                    </Box>
                                </Tooltip>
                            );
                        }
                        if (isWatched) {
                            // Watched but not yet picked by the opponent -> eye on this slot.
                            return (
                                <Tooltip
                                    key={`opp-eye-${i}`}
                                    title={tf(
                                        "Level {level} — revealed by your doctrine (flips to the unit once your opponent picks here)",
                                        { level: slot.level },
                                    )}
                                    variant="soft"
                                >
                                    <Box
                                        sx={{
                                            width: 36,
                                            height: 44,
                                            flex: "0 0 auto",
                                            borderRadius: "9px",
                                            display: "grid",
                                            placeItems: "center",
                                            border: "1px solid rgba(240,180,90,0.55)",
                                            bgcolor: "rgba(240,180,90,0.1)",
                                        }}
                                    >
                                        <Box
                                            component="img"
                                            src={watchedEyeImage}
                                            alt={t("Watched slot")}
                                            sx={{
                                                width: 30,
                                                height: 20,
                                                objectFit: "contain",
                                                filter: "drop-shadow(0 1px 1px rgba(0,0,0,.72))",
                                            }}
                                        />
                                    </Box>
                                </Tooltip>
                            );
                        }
                        // Not revealed by your doctrine -> face-down slot.
                        return (
                            <Tooltip
                                key={`opp-hidden-${i}`}
                                title={tf("Level {level} — hidden", { level: slot.level })}
                                variant="soft"
                            >
                                <Box
                                    sx={{
                                        width: 36,
                                        height: 44,
                                        flex: "0 0 auto",
                                        borderRadius: "9px",
                                        display: "grid",
                                        placeItems: "center",
                                        border: "1px dashed rgba(255,255,255,0.22)",
                                        bgcolor: "rgba(255,255,255,0.04)",
                                        color: "rgba(255,255,255,0.5)",
                                        fontSize: 18,
                                        fontWeight: 700,
                                    }}
                                >
                                    ?
                                </Box>
                            </Tooltip>
                        );
                    })}
                </Box>
                {(artifactTier1 !== undefined || artifactTier2 !== undefined) && (
                    <>
                        <BarDivider />
                        <DraftArtifactSlots artifactTier1={artifactTier1 ?? 0} artifactTier2={artifactTier2 ?? 0} />
                    </>
                )}
            </Sheet>
        </Box>
    );
};

const StainedGlassWindow: React.FC<StainedGlassProps> = ({
    // Bans dock in a rail beside the board and fall back to the inline strip when the window has no room.
    // This used to be "right" only in "test" mode, so the staging build (built in that mode) differed from prod.
    banPlacement = "right",
    userTeam,
    gameId,
    opponentLabel = t("Opponent"),
    showOpponentRosterDuringAugmentHandoff = true,
    systemControl,
}) => {
    // Re-renders the whole draft when the profile's language changes; children use the module t().
    useTranslation();
    // The draft is part of a live match, so it carries the same compact corner medallion as placement and
    // combat instead of the full social dock.
    useEffect(registerBattleSystemControls, []);
    const {
        pickPhase,
        phaseIdentity,
        isYourTurn,
        secondsRemaining,
        initialBundles,
        tier2Offers,
        requiredLevel,
        banned,
        picked,
        doctrine,
        upgradePoints,
        artifactTier1,
        artifactTier2,
        opponentPicked,
        watchedSlots,
        mapType,
    } = usePickBanEvents();
    const { doctrine: sendDoctrine, pickPair, pick, artifact } = useAuthContext();
    const premiumDraftEnabled = usePremiumCapability("draft");
    const premiumChatEnabled = usePremiumCapability("chat");
    const premiumGuideVisible = usePremiumSearchVisible();
    const premium = usePremiumAdvisor(gameId, phaseIdentity, premiumDraftEnabled);
    useReportPremiumSearchMatch(
        gameId,
        "draft",
        JSON.stringify([phaseIdentity, picked, opponentPicked, doctrine, artifactTier1, artifactTier2, mapType]),
    );
    const [busy, setBusy] = useState(false);

    // Pre-game doctrine auto-commit: when the draft enters the DOCTRINE phase and the player hasn't committed
    // a doctrine yet (doctrine === 0), immediately commit the one they chose in the lobby (persisted in
    // localStorage). This makes the DOCTRINE phase effectively invisible — the player already chose their
    // doctrine before queuing, so the draft skips straight to BUNDLE. Fires once per DOCTRINE entry; the
    // server-echoed doctrine (doctrine > 0) then locks the panel and the phase advances.
    useEffect(() => {
        if (pickPhase !== PickPhaseVals.DOCTRINE || doctrine !== 0 || busy) {
            return;
        }
        const storedDoctrine = getPreGameDoctrine();
        if (storedDoctrine === Doctrine.Doctrine.NO_DOCTRINE) {
            return;
        }
        void sendDoctrine(storedDoctrine);
        // No setBusy here: sendDoctrine is a fire-and-forget POST; the panel re-renders locked once the
        // server echoes doctrine > 0 via the pick-events stream. A transient busy guard isn't needed
        // because doctrine !== 0 (the guard above) prevents re-entry once committed.
    }, [pickPhase, doctrine, busy, sendDoctrine]);
    // Remember what the player chose this phase so the UI can confirm it while the opponent acts.
    const [selection, setSelection] = useState<{ phaseIdentity: string; value: number } | null>(null);
    // The board is drawn at a fixed 1340x880 and only scaled to fit the window — never re-flowed.
    const baseDraftScale = useDraftScale();
    const viewport = useGameLayout();
    const { touch } = viewport;
    const [draftPlanOverride, setDraftPlanOverride] = useState<boolean>();
    // A touch draft keeps both armies' picks in view; the bans open from their chip (owner, 2026-12-15).
    const [touchBansOpen, setTouchBansOpen] = useState(false);
    const touchBansId = `draft-bans-${React.useId().replaceAll(":", "")}`;
    const touchBans = visibleDraftBans(banned, doctrine);
    const armiesRow = useTouchArmiesFit<HTMLDivElement>(touch);
    // Creature currently hovered anywhere in the draft — its stats + abilities replace the draft title in
    // the reserved header. Clearing on a short delay lets the cursor pass between nearby draft elements
    // without flashing the readout, while still closing it once the cursor is elsewhere.
    const [inspectedId, setInspectedId] = useState<number>(0);
    const [inspectedArtifact, setInspectedArtifact] = useState<Artifact.ArtifactProperties | undefined>();
    const inspectTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    // Reading a card means walking the cursor from the pool up to that header readout, and the walk crosses
    // every row above the card being read. draftHoverIntent tells those rows apart from a real hover: while
    // the cursor is climbing they wait their turn instead of stealing the panel, and the panel itself is
    // held through the gutters between them so it is still there when the cursor arrives.
    const cursorTrail = React.useRef<CursorSample | null>(null);
    const climbing = React.useRef<boolean>(false);
    // What the readout is showing right now, mirrored so the hover callbacks below can stay identity-stable
    // across every hover instead of re-rendering the whole board on each one.
    const shown = React.useRef<{ creatureId: number; artifact: boolean }>({ creatureId: 0, artifact: false });
    // A card the cursor crossed mid-climb, waiting to see whether the cursor actually stops on it.
    const deferredInspect = React.useRef<{
        timer: ReturnType<typeof setTimeout>;
        show: () => void;
        climbing: boolean;
    } | null>(null);
    const cancelInspectEnd = React.useCallback(() => {
        if (inspectTimer.current) {
            clearTimeout(inspectTimer.current);
            inspectTimer.current = null;
        }
    }, []);
    const cancelDeferredInspect = React.useCallback(() => {
        if (deferredInspect.current) {
            clearTimeout(deferredInspect.current.timer);
            deferredInspect.current = null;
        }
    }, []);
    const settleDeferredInspect = React.useCallback(() => {
        const pending = deferredInspect.current;
        if (!pending?.climbing) {
            return;
        }
        clearTimeout(pending.timer);
        deferredInspect.current = null;
        pending.show();
    }, []);
    const showCreature = React.useCallback((creatureId: number) => {
        shown.current = { creatureId, artifact: false };
        setInspectedArtifact(undefined);
        setInspectedId(creatureId);
    }, []);
    const showArtifact = React.useCallback((artifact: Artifact.ArtifactProperties) => {
        shown.current = { creatureId: 0, artifact: true };
        setInspectedId(0);
        setInspectedArtifact(artifact);
    }, []);
    const hideReadout = React.useCallback(() => {
        shown.current = { creatureId: 0, artifact: false };
        setInspectedId(0);
        setInspectedArtifact(undefined);
    }, []);
    const inspectOrDefer = React.useCallback(
        (sameTarget: boolean, show: () => void) => {
            cancelInspectEnd();
            cancelDeferredInspect();
            if (sameTarget) return;
            const climb = shouldDeferInspectSwitch({
                climbing: climbing.current,
                hasReadout: !!(shown.current.creatureId || shown.current.artifact),
                sameTarget,
            });
            const timer = setTimeout(
                () => {
                    deferredInspect.current = null;
                    show();
                },
                climb ? HOVER_SWITCH_DELAY_MS : HOVER_DWELL_DELAY_MS,
            );
            deferredInspect.current = { timer, show, climbing: climb };
        },
        [cancelDeferredInspect, cancelInspectEnd],
    );
    const beginInspect = React.useCallback(
        (creatureId: number) => {
            inspectOrDefer(shown.current.creatureId === creatureId, () => showCreature(creatureId));
        },
        [inspectOrDefer, showCreature],
    );
    const beginArtifactInspect = React.useCallback(
        (artifact: Artifact.ArtifactProperties) => {
            inspectOrDefer(false, () => showArtifact(artifact));
        },
        [inspectOrDefer, showArtifact],
    );
    const scheduleInspectEnd = React.useCallback(() => {
        cancelInspectEnd();
        inspectTimer.current = setTimeout(() => {
            inspectTimer.current = null;
            hideReadout();
        }, inspectClearDelayMs(climbing.current));
    }, [cancelInspectEnd, hideReadout]);
    const endInspect = React.useCallback(() => {
        // A card left mid-climb never gets its turn: the cursor was only passing over it.
        cancelDeferredInspect();
        scheduleInspectEnd();
    }, [cancelDeferredInspect, scheduleInspectEnd]);
    // The header is where the climb was going. Arriving there freezes the readout the player set out to
    // read, so its stat and ability tooltips can be hovered for as long as they like.
    const holdInspect = React.useCallback(() => {
        cancelInspectEnd();
        cancelDeferredInspect();
    }, [cancelDeferredInspect, cancelInspectEnd]);
    const trackCursor = React.useCallback(
        (event: React.MouseEvent) => {
            const sample: CursorSample = { x: event.clientX, y: event.clientY, t: Date.now() };
            climbing.current = isClimbingToHeader(cursorTrail.current, sample);
            cursorTrail.current = sample;
            if (climbing.current) {
                // Still climbing — push the pending clear out again so the gap between two rows cannot
                // expire the readout the cursor is carrying up to the header.
                if (inspectTimer.current) {
                    scheduleInspectEnd();
                }
                return;
            }
            // The climb ended on a card it crossed: show it now rather than sitting out the rest of the wait.
            settleDeferredInspect();
        },
        [scheduleInspectEnd, settleDeferredInspect],
    );
    useEffect(
        () => () => {
            cancelInspectEnd();
            cancelDeferredInspect();
        },
        [cancelDeferredInspect, cancelInspectEnd],
    );
    // Opponent picks are fully hidden by the server. The ONLY way we learn a unit is taken is by picking it
    // and getting a 409 collision back — we remember those locally so they grey out and we don't re-try them.
    const [collided, setCollided] = useState<number[]>([]);
    const [pickError, setPickError] = useState<string>("");
    // Creature the player clicked to pick — opens the confirm modal. The actual pick only fires on Confirm.
    const [pendingPick, setPendingPick] = useState<number>(0);
    const [pendingBundle, setPendingBundle] = useState<number>(-1);
    // Unlike the server echo, this flips on the exact confirmation click. It keeps the chosen bundle
    // visually and interactively frozen throughout WAITING OPPONENT, including backend-free previews.
    const [committedBundle, setCommittedBundle] = useState<number>(-1);
    // Artifact the player clicked to pick — opens the confirm modal. The actual pick only fires on Confirm.
    const [pendingArtifact, setPendingArtifact] = useState<number>(0);

    // Clear one-shot selection/submission state whenever the concrete draft step advances. Several
    // adjacent steps reuse PICK, and ARTIFACT_2 can hand directly to an L4 turn owned by the same seat;
    // neither broad `pickPhase` nor `isYourTurn` is therefore a sufficient reset boundary.
    useEffect(() => {
        setSelection((prev) => (prev && prev.phaseIdentity === phaseIdentity ? prev : null));
        setPickError("");
        setPendingPick(0);
        setPendingArtifact(0);
        setCommittedBundle(-1);
        // The hovered creature goes with it: the tile under the cursor is gone, so its mouseleave never
        // fires and the stat panel would otherwise hang around for the whole next phase.
        cancelDeferredInspect();
        hideReadout();
    }, [phaseIdentity, cancelDeferredInspect, hideReadout]);

    const send = async (value: number, fn: () => Promise<void>): Promise<boolean> => {
        if (busy) return false;
        setBusy(true);
        try {
            await fn();
            setSelection({ phaseIdentity, value });
            return true;
        } catch (err) {
            console.warn("[pick] action rejected", (err as Error)?.message ?? err);
            return false;
        } finally {
            setBusy(false);
        }
    };

    // Creature pick: on a collision (409 — the opponent secretly holds this unit) the server does NOT advance
    // the phase, so remember the unit (grey it out) and prompt a re-pick instead of locking in a selection.
    const pickCreature = async (id: number): Promise<boolean> => {
        if (busy) return false;
        setBusy(true);
        setPickError("");
        try {
            await pick(id);
            setSelection({ phaseIdentity, value: id });
            return true;
        } catch (err) {
            const status = (err as { response?: { status?: number } })?.response?.status;
            const msg = (err as Error)?.message ?? "";
            if (status === 409 || /already taken|already picked/i.test(msg)) {
                setCollided((prev) => (prev.includes(id) ? prev : [...prev, id]));
                setPickError(t("Already picked by your opponent — choose another."));
            } else {
                setPickError(msg ? translateServerMessage(msg) : t("Pick rejected — choose another."));
            }
            return false;
        } finally {
            setBusy(false);
        }
    };

    const commitBundle = async (index: number): Promise<boolean> => {
        setCommittedBundle(index);
        const accepted = await send(index, () => pickPair(index));
        if (!accepted) setCommittedBundle(-1);
        return accepted;
    };

    const commitArtifact = (artifactId: number): Promise<boolean> => send(artifactId, () => artifact(artifactId, 2));

    const commitCreature = async (id: number): Promise<boolean> => {
        const accepted = await pickCreature(id);
        if (!accepted) setPendingPick(0);
        return accepted;
    };

    const disabled = !isYourTurn || busy;

    // Keyboard: Enter commits whatever is selected on the current step, Escape clears the selection.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (!isYourTurn || busy) {
                return;
            }
            if (event.key === "Escape") {
                setPendingPick(0);
                setPendingBundle(-1);
                setPendingArtifact(0);
                return;
            }
            if (event.key !== "Enter") {
                return;
            }
            if (
                event.defaultPrevented ||
                (event.target instanceof Element &&
                    event.target.closest("[data-premium-draft-advice], [data-premium-draft-sides]"))
            ) {
                return;
            }
            if (pickPhase === PickPhaseVals.PICK && pendingPick > 0) {
                void commitCreature(pendingPick);
            } else if (pickPhase === PickPhaseVals.INITIAL_PICK && pendingBundle >= 0) {
                void commitBundle(pendingBundle);
            } else if (pickPhase === PickPhaseVals.ARTIFACT_2 && pendingArtifact > 0) {
                void commitArtifact(pendingArtifact);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });
    const selectedValue = selection && selection.phaseIdentity === phaseIdentity ? selection.value : -1;
    const hint = t(PHASE_HINT[pickPhase] ?? "");
    // "Taken" units are the opponent picks we legitimately know about: the ones we've collided on locally
    // (a 409 re-pick) PLUS the ones the server has already revealed to us through our scouting doctrine /
    // reveal doctrines. Those arrive in `opponentPicked` (the `op` field) — a slot-aligned array carrying the
    // creature id at each watched-and-filled slot and 0 (NO_CREATURE) elsewhere, so we drop the empties.
    // Mirrors getKnownOpponentCreatures() in the pick sim (and the LocalModelDraftOpponent path) so the grid
    // greys out units we already know are gone instead of letting us pick into a guaranteed collision.
    const knownOpponentPicked = opponentPicked.filter((id) => !!id && id !== CreatureVals.NO_CREATURE);
    const opponentTaken = Array.from(new Set([...collided, ...knownOpponentPicked]));
    const isHandoff = isAugmentHandoffPhase(pickPhase);
    // The doctrine step is a pass-through whenever a pre-game doctrine is stored (the usual case): the client
    // auto-commits it and the server advances. Until that lands there is nothing to choose, so the screen
    // says so instead of flashing the chooser's title, hint and turn chips.
    const isPreparing =
        pickPhase < 0 ||
        (pickPhase === PickPhaseVals.DOCTRINE && getPreGameDoctrine() !== Doctrine.Doctrine.NO_DOCTRINE);
    // Phases whose confirm lives in the wide button at the bottom — they drop the header chips, the
    // sub-line and the imperative hint, exactly like the redesign.
    const isCommitPhase =
        pickPhase === PickPhaseVals.PICK ||
        pickPhase === PickPhaseVals.INITIAL_PICK ||
        pickPhase === PickPhaseVals.ARTIFACT_2;
    // DOCTRINE is now a doctrine-only phase; the server echoes the player's doctrine (doctrine > 0), which survives reload
    // and locks the panel.
    const doctrineLocked = pickPhase === PickPhaseVals.DOCTRINE && doctrine > 0;
    // INITIAL_PICK is the separate starting-bundle phase; the server echoes the picked bundle (picked.length > 0).
    const bundleLocked = pickPhase === PickPhaseVals.INITIAL_PICK && picked.length > 0;
    // Which bundle was chosen — local index if just picked, else recover it from the picked creatures.
    const bundleChosenIndex = bundleLocked
        ? initialBundles.findIndex((b) => b[0] === picked[0] && b[1] === picked[1])
        : selectedValue;
    const bundleSelectionLocked =
        bundleLocked || committedBundle >= 0 || selectedValue >= 0 || (busy && pendingBundle >= 0);
    // Keep a confirmed choice visually and interactively frozen until the authoritative phase changes.
    // Otherwise the short gap before the next SSE frame lets a second creature/artifact be selected.
    const creatureSelectionLocked = selectedValue > 0;
    const artifactSelectionLocked = artifactTier2 > 0 || selectedValue > 0;
    // The single wording the bottom commit plate carries right now. The header title reuses it verbatim
    // while the opponent is choosing, so the two lines can never disagree about whose turn it is.
    const commitLabel = !isYourTurn
        ? pickPhase === PickPhaseVals.PICK && requiredLevel > 0
            ? tf("Opponent's turn — Lvl {level}", { level: requiredLevel })
            : t("Opponent's turn")
        : pickPhase === PickPhaseVals.ARTIFACT_2
          ? pendingArtifact > 0
              ? tf("Confirm {name}", {
                    name: t(Artifact.getTier2ArtifactProperties(pendingArtifact as Artifact.Tier2Artifact).name),
                })
              : t("Pick an artifact")
          : pickPhase === PickPhaseVals.INITIAL_PICK
            ? pendingBundle >= 0
                ? t("Confirm bundle")
                : t("Pick a bundle")
            : pendingPick > 0
              ? tf("Confirm {name}", { name: creatureName(pendingPick) })
              : t("Pick a creature");
    // The same rule the commit plate applies to its own caption (PickCommitButton's `waiting`): the
    // opponent is choosing, or our own choice is already on its way / locked in for this phase. The
    // per-phase "locked" flags above are exactly that condition, so reuse them instead of re-deriving it.
    const commitWaiting =
        !isYourTurn ||
        busy ||
        (pickPhase === PickPhaseVals.INITIAL_PICK
            ? bundleSelectionLocked
            : pickPhase === PickPhaseVals.ARTIFACT_2
              ? artifactSelectionLocked
              : creatureSelectionLocked);
    // The phase title ("Pick a Level N creature") belongs to the player's own turn — it asks for an action.
    // The moment the action is no longer available the band echoes the plate's own wording instead.
    const headerTitle = isPreparing
        ? t("Preparing the draft…")
        : isCommitPhase && userTeam && commitWaiting
          ? t(COMMIT_WAITING_LABEL)
          : title(pickPhase, requiredLevel);
    const adviceKind =
        pickPhase === PickPhaseVals.PICK
            ? "creature"
            : pickPhase === PickPhaseVals.INITIAL_PICK
              ? "bundle"
              : pickPhase === PickPhaseVals.ARTIFACT_2
                ? "artifact"
                : undefined;
    const draftAdvice = adviceKind && !commitWaiting && premium.advice?.entitlement.active ? premium.advice : undefined;
    const showDraftPlan = Boolean(
        userTeam &&
        adviceKind &&
        draftPlanOverride !== false &&
        (draftAdvice ?? premium.retainedAdvice)?.entitlement.active,
    );
    let pendingDraftPick: PremiumDraftPickPreview | undefined;
    if (showDraftPlan && isYourTurn) {
        if (
            adviceKind === "creature" &&
            pendingPick > 0 &&
            getCreatureLevel(pendingPick) === requiredLevel &&
            !picked.includes(pendingPick) &&
            !banned.includes(pendingPick) &&
            !opponentTaken.includes(pendingPick)
        ) {
            pendingDraftPick = { creatureIds: [pendingPick], label: creatureName(pendingPick) };
        } else if (adviceKind === "bundle" && !bundleLocked) {
            const bundle = initialBundles[pendingBundle];
            if (bundle) {
                const [first, second, id] = bundle;
                pendingDraftPick = {
                    creatureIds: [first, second],
                    artifact: { tier: 1, id },
                    label: `${creatureName(first)} + ${creatureName(second)}`,
                };
            }
        } else if (adviceKind === "artifact" && pendingArtifact > 0 && !artifactTier2) {
            const candidate = Artifact.getTier2ArtifactProperties(pendingArtifact as Artifact.Tier2Artifact);
            if (candidate)
                pendingDraftPick = {
                    creatureIds: [],
                    artifact: { tier: 2, id: pendingArtifact },
                    label: t(candidate.name),
                };
        }
    }
    const planScale = showDraftPlan ? draftPlanScale(viewport, baseDraftScale, DRAFT_BOARD_WIDTH) : undefined;
    const draftScale = planScale ?? baseDraftScale;
    const banLayout = draftBanLayout(viewport, draftScale, { width: DRAFT_BOARD_WIDTH, height: DRAFT_BOARD_HEIGHT });
    const sideBan = banPlacement === "left" || banPlacement === "right" ? banPlacement : undefined;
    const visibleBans =
        (doctrine === Doctrine.Doctrine.THREE_REVEALS || doctrine === Doctrine.Doctrine.SEE_ALL) &&
        banned.some((id) => !!UNIT_ID_TO_NAME[id]);
    const planDock =
        planScale === undefined
            ? undefined
            : draftPlanDock(
                  viewport,
                  planScale,
                  DRAFT_BOARD_WIDTH,
                  DRAFT_BOARD_PADDING,
                  visibleBans ? sideBan : undefined,
              );
    const effectiveBanPlacement =
        sideBan && !(planDock ? planDock.columns : banLayout.docked) ? "inline" : banPlacement;
    const focusedChoice =
        adviceKind === "creature"
            ? inspectedId || pendingPick
            : adviceKind === "artifact"
              ? inspectedArtifact?.tier === 2
                  ? inspectedArtifact.id
                  : pendingArtifact
              : pendingBundle;

    let panel: React.ReactNode = <CircularProgress />;
    if (pickPhase < 0) {
        // No phase from the server yet — hold the spinner instead of briefly painting the doctrine step.
        panel = <CircularProgress />;
    } else if (pickPhase === PickPhaseVals.DOCTRINE) {
        // Pre-game doctrine auto-commit: if the player already chose a doctrine in the lobby (persisted),
        // the DOCTRINE phase is a brief pass-through — show a spinner while the auto-commit lands and the
        // server advances the phase, instead of flashing the chooser. Only fall back to the manual
        // DoctrinePanel when there is no pre-game doctrine to commit (e.g. storage unavailable).
        if (getPreGameDoctrine() === Doctrine.Doctrine.NO_DOCTRINE) {
            panel = (
                <DoctrinePanel
                    disabled={disabled || doctrineLocked}
                    selected={doctrineLocked ? doctrine : selectedValue}
                    onSelect={(id) => void send(id, () => sendDoctrine(id))}
                />
            );
        }
        // Otherwise panel stays <CircularProgress />: the auto-commit useEffect fires, the server
        // echoes doctrine > 0, the daemon advances to BUNDLE, and this branch stops rendering.
    } else if (pickPhase === PickPhaseVals.INITIAL_PICK) {
        // Starting-bundle phase: choose one bundle {L1 + L2 + Tier-1 artifact}.
        panel = (
            <MemoizedBundlePanel
                bundles={initialBundles}
                disabled={disabled || bundleSelectionLocked}
                locked={bundleSelectionLocked}
                selected={
                    bundleLocked
                        ? bundleChosenIndex
                        : committedBundle >= 0
                          ? committedBundle
                          : pendingBundle >= 0
                            ? pendingBundle
                            : selectedValue
                }
                onSelect={setPendingBundle}
                onInspect={beginInspect}
                onArtifactInspect={beginArtifactInspect}
                onInspectEnd={endInspect}
            />
        );
    } else if (pickPhase === PickPhaseVals.PICK) {
        panel = (
            <Box sx={{ position: "relative", width: "100%", height: "100%", minHeight: 0 }}>
                {pickError && (
                    <Chip
                        size="sm"
                        color="danger"
                        variant="soft"
                        sx={{ position: "absolute", top: -26, left: "50%", transform: "translateX(-50%)" }}
                    >
                        {pickError}
                    </Chip>
                )}
                <PickPanel
                    level={requiredLevel}
                    banned={banned}
                    picked={picked}
                    opponentTaken={opponentTaken}
                    disabled={disabled || creatureSelectionLocked}
                    pendingId={pendingPick}
                    onSelect={setPendingPick}
                    onInspect={beginInspect}
                    onInspectEnd={endInspect}
                />
            </Box>
        );
    } else if (pickPhase === PickPhaseVals.ARTIFACT_2) {
        panel = (
            <ArtifactPanel
                disabled={disabled || artifactSelectionLocked}
                selected={artifactTier2 > 0 ? artifactTier2 : pendingArtifact > 0 ? pendingArtifact : selectedValue}
                offered={tier2Offers}
                onSelect={(id) => setPendingArtifact(id)}
                onInspect={beginArtifactInspect}
                onInspectEnd={endInspect}
            />
        );
    } else if (isHandoff) {
        panel = (
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5 }}>
                <CircularProgress />
                <Typography level="title-md">{t("Preparing placement…")}</Typography>
            </Box>
        );
    }

    return (
        <PremiumContext.Provider value={draftAdvice}>
            <Sheet variant="solid" sx={draftShellSx} data-touch-draft-shell={touch || undefined}>
                {!touch && <PickLanternFire slot={0} />}
                {!touch && <PickLanternFire slot={1} />}
                {/* While a card is being read, the stats own the header band: the strip drops behind the board
                instead of sitting on top of the readout. */}
                {!touch && (
                    <PickMatchupOverlay
                        gameId={gameId}
                        userTeam={userTeam}
                        opponentLabel={opponentLabel}
                        demoted={!!(inspectedId || inspectedArtifact)}
                    />
                )}
                {/* The choice frame scales as a unit, including when it makes room for a draft plan. */}
                <Box
                    sx={draftBoardSx(draftScale)}
                    onMouseMove={trackCursor}
                    onMouseLeave={endInspect}
                    data-touch-draft-board={touch || undefined}
                    data-touch-draft-bans-open={touch ? touchBansOpen : undefined}
                >
                    {/* The header reserves the inspector's height even when no unit is hovered. That keeps the
                cards stable under the cursor, and the readout replaces the draft title instead of covering it. */}
                    <Box
                        data-testid="draft-header-zone"
                        sx={{
                            width: "100%",
                            height: DRAFT_HEADER_HEIGHT,
                            minHeight: DRAFT_HEADER_HEIGHT,
                            maxHeight: DRAFT_HEADER_HEIGHT,
                            flex: "0 0 auto",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                        }}
                        onMouseEnter={holdInspect}
                        onMouseLeave={endInspect}
                    >
                        {/* ONE title element for both states. A second copy inside the inspected branch would
                        remount on every hover, and so would `display: none` — both restart the entrance
                        animation, making the title pop each time the cursor leaves a portrait. Taking it
                        out of flow and hiding it keeps the very same element (and its finished animation)
                        alive while the read-out owns the band on wide screens. */}
                        <Box
                            sx={{
                                display: "flex",
                                justifyContent: "center",
                                ...(inspectedId || inspectedArtifact
                                    ? {
                                          position: { xs: "static", md: "absolute" },
                                          visibility: { xs: "visible", md: "hidden" },
                                          pointerEvents: "none",
                                      }
                                    : {}),
                            }}
                        >
                            <DraftTitle
                                subtitle={
                                    hint && !isCommitPhase && !isPreparing ? (
                                        <Typography
                                            level="body-sm"
                                            sx={{ opacity: 0.7, textAlign: "center", maxWidth: 560 }}
                                        >
                                            {hint}
                                        </Typography>
                                    ) : undefined
                                }
                            >
                                {headerTitle}
                            </DraftTitle>
                        </Box>
                        {inspectedArtifact ? (
                            <ArtifactDetailPanel artifact={inspectedArtifact} />
                        ) : inspectedId ? (
                            <CreatureDetailPanel creatureId={inspectedId} />
                        ) : null}
                    </Box>

                    <Box
                        sx={{
                            display: isCommitPhase || isPreparing ? "none" : "flex",
                            alignItems: "center",
                            gap: 1.5,
                        }}
                    >
                        <Chip color={isYourTurn ? "success" : "warning"} variant="soft">
                            {isYourTurn ? t("Your turn") : tf("{opponent}'s turn", { opponent: t(opponentLabel) })}
                        </Chip>
                        {upgradePoints > 0 && (
                            <Tooltip title={t("Points you can spend on upgrades before placement")} variant="soft">
                                <Chip color="primary" variant="soft">
                                    {tf("{count} upgrade pts", { count: upgradePoints })}
                                </Chip>
                            </Tooltip>
                        )}
                        {secondsRemaining >= 0 && !isHandoff && !isCommitPhase && (
                            <Timer localSeconds={secondsRemaining} isYourTurn={!!isYourTurn} />
                        )}
                    </Box>

                    {/* Imperative "what to do now" so first-time players always know the expected action. */}
                    {isYourTurn &&
                        !isHandoff &&
                        !isCommitPhase &&
                        !isPreparing &&
                        phaseAction(pickPhase, requiredLevel) && (
                            <Typography
                                level="title-sm"
                                sx={{ color: "#7CFC9B", fontWeight: 700, textAlign: "center", mt: -0.5 }}
                            >
                                👉 {phaseAction(pickPhase, requiredLevel)}
                            </Typography>
                        )}

                    {pickPhase !== PickPhaseVals.DOCTRINE && (
                        <>
                            {/* Both armies sit above the grid by default. Ranked/private callers can suppress the
                            opponent rail during the zero-second augment handoff before private Setup opens. */}
                            <Box
                                ref={armiesRow}
                                data-testid="draft-armies-zone"
                                sx={{
                                    display: "flex",
                                    gap: 1.5,
                                    width: "100%",
                                    height: DRAFT_ARMIES_HEIGHT,
                                    minHeight: DRAFT_ARMIES_HEIGHT,
                                    maxHeight: DRAFT_ARMIES_HEIGHT,
                                    justifyContent: "center",
                                    alignItems: "center",
                                    flexWrap: "nowrap",
                                    flex: "0 0 auto",
                                }}
                            >
                                <MyDraftBar
                                    doctrine={doctrine}
                                    picked={picked}
                                    artifactTier1={artifactTier1}
                                    artifactTier2={artifactTier2}
                                    onInspect={beginInspect}
                                    onArtifactInspect={beginArtifactInspect}
                                    onInspectEnd={endInspect}
                                    gameId={gameId}
                                    pendingId={pendingPick}
                                />
                                {/* The server supplies only the map this player is allowed to know. */}
                                <Box sx={{ flex: "0 0 auto", display: "flex", justifyContent: "center" }}>
                                    {pickPhase === PickPhaseVals.INITIAL_PICK &&
                                    doctrine === Doctrine.Doctrine.SEE_ALL &&
                                    mapType ? (
                                        <StartingMapPreview mapType={mapType} />
                                    ) : (
                                        <MapBadge mapType={mapType} />
                                    )}
                                </Box>
                                {touch && touchBans.length > 0 && (
                                    <button
                                        type="button"
                                        className="hoc-touch-draft-bans-toggle"
                                        aria-expanded={touchBansOpen}
                                        aria-controls={touchBansId}
                                        onClick={() => setTouchBansOpen(!touchBansOpen)}
                                    >
                                        {tf("Bans {count}", { count: touchBans.length })}
                                    </button>
                                )}
                                {shouldShowOpponentDraftRail(pickPhase, showOpponentRosterDuringAugmentHandoff) && (
                                    <OpponentDraftBar
                                        opponentPicked={opponentPicked}
                                        opponentLabel={opponentLabel}
                                        watchedSlots={watchedSlots}
                                        onInspect={beginInspect}
                                        onInspectEnd={endInspect}
                                        gameId={gameId}
                                    />
                                )}
                            </Box>
                        </>
                    )}

                    {pickPhase !== PickPhaseVals.DOCTRINE &&
                        (effectiveBanPlacement === "inline" ? (
                            <DraftBanSummary banned={banned} doctrine={doctrine} id={touch ? touchBansId : undefined} />
                        ) : (
                            <DraftBanPlacementPreview
                                placement={effectiveBanPlacement}
                                banned={banned}
                                doctrine={doctrine}
                                columns={planDock?.columns ?? banLayout.columns}
                                maxHeight={banLayout.maxHeight}
                            />
                        ))}

                    <Box
                        data-testid="draft-choice-action-zone"
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: DRAFT_ZONE_GAP,
                            width: "100%",
                            flex: "1 1 0",
                            minHeight: 0,
                        }}
                    >
                        {/* Flexible slot for the phase's choice frame. Every phase receives this exact region;
                        only the grid rendered inside it changes. */}
                        <Box
                            data-testid="draft-choice-zone"
                            sx={{
                                position: "relative",
                                display: "flex",
                                justifyContent: "center",
                                alignItems: "stretch",
                                width: "100%",
                                flex: "1 1 0",
                                minHeight: 0,
                                overflow: "visible",
                            }}
                        >
                            {!userTeam ? null : adviceKind ? (
                                <PremiumDraftGuide
                                    advice={draftAdvice}
                                    retainedAdvice={premium.retainedAdvice}
                                    kind={adviceKind}
                                    expanded={showDraftPlan}
                                    onExpandedChange={setDraftPlanOverride}
                                    scrollToPlan={draftPlanOverride === true}
                                    pendingPick={pendingDraftPick}
                                    dock={planDock?.sides}
                                    focusedValue={focusedChoice}
                                    touch={touch}
                                    guideControl={
                                        premiumChatEnabled && premiumGuideVisible ? (
                                            <PremiumSearchSlot draft />
                                        ) : undefined
                                    }
                                    draft={{
                                        gameId,
                                        doctrine,
                                        revealedMap: mapType,
                                        picked,
                                        opponentPicked,
                                        artifactTier1,
                                        artifactTier2,
                                        isYourTurn: !commitWaiting,
                                    }}
                                >
                                    {panel}
                                </PremiumDraftGuide>
                            ) : (
                                panel
                            )}
                        </Box>

                        {userTeam && isCommitPhase && pickPhase >= 0 && (
                            <Box
                                data-touch-draft-commit
                                sx={{
                                    display: "contents",
                                    "& > button": banPlacement === "bottom" ? { top: "28px" } : undefined,
                                }}
                            >
                                <PickCommitButton
                                    key={phaseIdentity}
                                    label={commitLabel}
                                    tone="green"
                                    armed={
                                        !!isYourTurn &&
                                        !busy &&
                                        (pickPhase === PickPhaseVals.ARTIFACT_2
                                            ? pendingArtifact > 0
                                            : pickPhase === PickPhaseVals.INITIAL_PICK
                                              ? pendingBundle >= 0 && !bundleLocked
                                              : pendingPick > 0)
                                    }
                                    isYourTurn={!!isYourTurn}
                                    blockedHint={
                                        !isYourTurn
                                            ? undefined
                                            : pickPhase === PickPhaseVals.ARTIFACT_2
                                              ? t("Choose one of the three artifacts first.")
                                              : pickPhase === PickPhaseVals.INITIAL_PICK
                                                ? t("Choose one of the two bundles first.")
                                                : t("Choose a creature first — click a portrait, then confirm.")
                                    }
                                    seconds={secondsRemaining}
                                    submissionKey={phaseIdentity}
                                    onCommit={() => {
                                        if (pickPhase === PickPhaseVals.ARTIFACT_2) {
                                            return commitArtifact(pendingArtifact);
                                        }
                                        if (pickPhase === PickPhaseVals.INITIAL_PICK) {
                                            return commitBundle(pendingBundle);
                                        }
                                        return commitCreature(pendingPick);
                                    }}
                                />
                            </Box>
                        )}

                        {/* Each phase is a simultaneous both-teams choice; show "waiting" while the opponent hasn't acted. */}
                        {!isYourTurn && !isHandoff && !isCommitPhase && (
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1, opacity: 0.7 }}>
                                <CircularProgress size="sm" />
                                <Typography level="body-sm">
                                    {selectedValue >= 0
                                        ? t("Locked in — waiting for your opponent…")
                                        : t("Waiting for your opponent…")}
                                </Typography>
                            </Box>
                        )}
                    </Box>

                    {/* Fires once, right before the L3 picks, the moment the server reveals the map type. */}
                    <MapRevealModal mapType={doctrine === Doctrine.Doctrine.SEE_ALL ? 0 : mapType} />
                </Box>
                {/* Keep draft progress out of the fixed board and just above the shared system-control row, so
                the rail and fullscreen / exit / sound controls remain anchored throughout every phase. */}
                <DraftBottomControls
                    step={currentStep(pickPhase, requiredLevel)}
                    userTeam={userTeam}
                    draftScale={draftScale}
                />
                <Tooltip title={t("Open the full How-to-Play guide in a new tab")} variant="soft" placement="right">
                    <Typography
                        component="a"
                        href={RULES_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        level="body-sm"
                        aria-label={t("Rules")}
                        data-draft-rules-link
                        sx={{
                            position: "fixed",
                            top: GAME_CORNER_SLOT_TOP,
                            left: "1rem",
                            width: GAME_SYSTEM_CONTROL_SIZE_PX,
                            height: GAME_SYSTEM_CONTROL_SIZE_PX,
                            justifyContent: "center",
                            fontSize: `${GAME_SYSTEM_CONTROL_SIZE_PX}px`,
                            lineHeight: 1,
                            zIndex: 60,
                            color: "#9fd0ff",
                            textDecoration: "none",
                            display: "flex",
                            alignItems: "center",
                            gap: 0.5,
                            fontWeight: 600,
                            "&:hover": { textDecoration: "underline" },
                        }}
                    >
                        <span aria-hidden="true">📖</span>
                    </Typography>
                </Tooltip>
                {/* The corner the Rules link used to own: the draft's only destructive action, kept small and
                far away from the cards it would otherwise sit under. */}
                {systemControl && <GameCornerSlot>{systemControl}</GameCornerSlot>}
            </Sheet>
        </PremiumContext.Provider>
    );
};

// English keys; title() translates them when it runs, so a language switch reaches the header too.
const PHASE_NAME: Record<number, string> = {
    [PickPhaseVals.DOCTRINE]: "Choose your doctrine",
    [PickPhaseVals.INITIAL_PICK]: "Choose your starting bundle",
    [PickPhaseVals.PICK]: "Pick a creature",
    [PickPhaseVals.ARTIFACT_2]: "Choose a Tier-2 artifact",
    [PickPhaseVals.AUGMENTS]: "Preparing placement…",
    [PickPhaseVals.AUGMENTS_SCOUT]: "Preparing placement…",
};

function title(phase: number, level = 0): string {
    if (phase === PickPhaseVals.PICK && level >= 1) {
        return tf("Pick a Level {level} creature", { level });
    }
    return t(PHASE_NAME[phase] ?? "Pick phase");
}

export default StainedGlassWindow;
