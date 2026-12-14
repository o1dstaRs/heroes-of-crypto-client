import { Artifact, FightStateManager, TeamType } from "@heroesofcrypto/common";
import React, { useState } from "react";
import { Box, Divider, Typography } from "@mui/joy";
import { Tooltip } from "../primitives/Tooltip";

import BarrelPlacementControls from "../BarrelPlacementControls";
import { images } from "../../generated/image_imports";
import { usePixiManager } from "../../pixi/PixiGameManager";
import { hocColors, hocDisplayFontFamily } from "../hocTheme";
import { t } from "../../i18n/i18n";

const imageFor = (imageKey: string): string | undefined => (images as Record<string, string>)[imageKey];

interface ArtifactRowProps {
    title: string;
    tier: number;
    artifacts: Artifact.ArtifactProperties[];
    selectedId: number;
    onSelect: (artifactId: number) => void;
    isOpen: boolean;
}

const ArtifactRow: React.FC<ArtifactRowProps> = ({ title, artifacts, selectedId, onSelect, isOpen }) => (
    <Box sx={{ width: "100%" }}>
        {/* Just a label now — the whole block opens from the Artifacts header above. */}
        <Typography
            level="body-xs"
            sx={{
                height: isOpen ? "22px" : 0,
                mb: 0,
                px: 0.5,
                display: isOpen ? "flex" : "none",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                fontSize: "0.825rem",
                lineHeight: 1,
                color: hocColors.sidebarTitle,
            }}
        >
            {title}
        </Typography>
        <Box
            sx={{
                display: isOpen ? "grid" : "none",
                gridTemplateColumns: "repeat(4, 52px)",
                justifyContent: "center",
                gap: 0.5,
                "@media (max-height: 800px)": {
                    gridTemplateColumns: "repeat(4, 35px)",
                    gap: 0.25,
                },
            }}
        >
            {artifacts.map((artifact) => {
                const src = imageFor(artifact.imageKey);
                const isSelected = selectedId === artifact.id;
                return (
                    <Tooltip
                        key={artifact.id}
                        // formatArtifactDescription fills the {}/[]/<> placeholders in artifact.description with
                        // the real power values — the raw description would show literal "{}" otherwise.
                        title={
                            <Box sx={{ maxWidth: 240, py: 0.25 }}>
                                <Typography level="title-sm">{t(artifact.name)}</Typography>
                                <Typography level="body-xs">
                                    {t(Artifact.formatArtifactDescription(artifact))}
                                </Typography>
                            </Box>
                        }
                        variant="soft"
                        placement="top"
                        arrow
                    >
                        <Box
                            component="button"
                            type="button"
                            aria-pressed={isSelected}
                            // Clicking the selected artifact again clears the slot.
                            onClick={() => onSelect(isSelected ? Artifact.Tier1Artifact.NO_ARTIFACT : artifact.id)}
                            sx={{
                                appearance: "none",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                // Keep the old IconButton footprint so removing its painted frame does not
                                // pull the artifact grid inward or change the row/column spacing.
                                width: 52,
                                height: 52,
                                flex: "0 0 52px",
                                boxSizing: "border-box",
                                position: "relative",
                                isolation: "isolate",
                                p: 0.25,
                                m: 0,
                                lineHeight: 0,
                                borderRadius: 0,
                                border: "none !important",
                                backgroundColor: "transparent !important",
                                boxShadow: "none !important",
                                outline: "none !important",
                                cursor: "default !important",
                                overflow: "visible",
                                // The border itself is deliberately absent: several legacy Joy styles force
                                // plain buttons transparent. An overlay keeps the selected gold frame above
                                // the artwork and, unlike a real border, never changes the tile's grid size.
                                "&::after": {
                                    content: '""',
                                    position: "absolute",
                                    inset: 1,
                                    zIndex: 1,
                                    pointerEvents: "none",
                                    boxSizing: "border-box",
                                    borderRadius: "4px",
                                    border: isSelected ? "2px solid #dcb158" : "2px solid transparent",
                                    boxShadow: isSelected
                                        ? "inset 0 0 3px rgba(255, 235, 173, 0.7), 0 0 6px rgba(220, 177, 88, 0.7)"
                                        : "none",
                                    transition: "border-color 0.16s ease, box-shadow 0.16s ease",
                                },
                                "& img": {
                                    display: "block",
                                    transition: "transform 0.16s ease, filter 0.16s ease",
                                    transformOrigin: "center",
                                },
                                "&:hover img": {
                                    transform: "scale(1.05)",
                                    filter: "drop-shadow(0 0 5px rgba(224, 176, 83, 0.72))",
                                },
                                "&:hover, &:active, &:focus, &:focus-visible": {
                                    backgroundColor: "transparent !important",
                                    border: "none !important",
                                    boxShadow: "none !important",
                                    outline: "none !important",
                                },
                                "@media (max-height: 800px)": {
                                    width: 35,
                                    height: 35,
                                    flexBasis: "35px",
                                    p: "1px",
                                },
                            }}
                        >
                            {src ? (
                                <Box
                                    component="img"
                                    src={src}
                                    alt={t(artifact.name)}
                                    loading="lazy"
                                    decoding="async"
                                    sx={{
                                        width: 48,
                                        height: 48,
                                        objectFit: "contain",
                                        "@media (max-height: 800px)": {
                                            width: 33,
                                            height: 33,
                                        },
                                    }}
                                />
                            ) : (
                                <Typography level="body-xs">{t(artifact.name)}</Typography>
                            )}
                        </Box>
                    </Tooltip>
                );
            })}
        </Box>
    </Box>
);

export const ArtifactToggler: React.FC<{
    teamType: TeamType;
    // Collapsible pickers open both tiers together and can optionally be controlled by their parent.
    isOpen?: boolean;
    onToggle?: () => void;
    /** Sandbox keeps both tiers visible inside the team's collapsible section. */
    alwaysExpanded?: boolean;
}> = ({ teamType, isOpen: isOpenProp, onToggle, alwaysExpanded = false }) => {
    const manager = usePixiManager();
    // Start from the fight's current picks: the co-op sandbox's server keeps them, so a reload (or a late
    // mount) still highlights what the team actually carries.
    const [tier1Selected, setTier1Selected] = useState<number>(() =>
        FightStateManager.getInstance().getFightProperties().getArtifactTier1(teamType),
    );
    const [tier2Selected, setTier2Selected] = useState<number>(() =>
        FightStateManager.getInstance().getFightProperties().getArtifactTier2(teamType),
    );
    const [openLocal, setOpenLocal] = useState(false);
    const isOpen = alwaysExpanded || (isOpenProp ?? openLocal);
    const toggle = () => (onToggle ? onToggle() : setOpenLocal((current) => !current));

    const selectTier1 = (artifactId: number) => {
        if (manager.PropagateArtifact(teamType, Artifact.ArtifactTier.TIER_1, artifactId)) {
            setTier1Selected(artifactId);
        }
    };
    const selectTier2 = (artifactId: number) => {
        if (manager.PropagateArtifact(teamType, Artifact.ArtifactTier.TIER_2, artifactId)) {
            setTier2Selected(artifactId);
        }
    };

    return (
        <Box
            sx={{
                width: "100%",
                display: "flex",
                flexDirection: "column",
                gap: 0,
                mt: 0,
                fontFamily: hocDisplayFontFamily,
                color: hocColors.sidebarTitle,
                fontWeight: 460,
                fontSynthesis: "weight",
                "& .MuiTypography-root": {
                    fontFamily: hocDisplayFontFamily,
                    fontWeight: 460,
                    fontSynthesis: "weight",
                },
            }}
        >
            <Divider sx={{ borderColor: "rgba(112, 75, 42, 0.55)" }} />
            {/* Sandbox uses a plain heading; standalone pickers can still collapse both tiers together. */}
            <Box
                component={alwaysExpanded ? "div" : "button"}
                type={alwaysExpanded ? undefined : "button"}
                onClick={alwaysExpanded ? undefined : toggle}
                aria-expanded={alwaysExpanded ? undefined : isOpen}
                sx={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                    px: 0.5,
                    py: 0.25,
                    background: "transparent",
                    border: "none",
                    cursor: alwaysExpanded ? "default" : "pointer",
                    color: isOpen ? "#FF8F00" : "inherit",
                    "&:hover": { backgroundColor: alwaysExpanded ? "transparent" : "rgba(255,255,255,0.05)" },
                }}
            >
                <Typography
                    level="title-sm"
                    sx={{ color: "inherit", fontSize: "1.1rem", letterSpacing: "0.06em", lineHeight: 1.25 }}
                >
                    {t("Artifacts")}
                </Typography>
                {!alwaysExpanded && (
                    <Box
                        component="img"
                        src={images.tr_up}
                        alt=""
                        sx={{
                            width: "12px",
                            transform: isOpen ? "none" : "rotate(180deg)",
                            transition: "transform 0.2s",
                            filter: isOpen
                                ? "brightness(0) saturate(100%) invert(58%) sepia(91%) saturate(3089%) hue-rotate(2deg) brightness(103%) contrast(104%)"
                                : "none",
                        }}
                    />
                )}
            </Box>
            <ArtifactRow
                title={t("Tier 1")}
                tier={Artifact.ArtifactTier.TIER_1}
                artifacts={Artifact.TIER1_ARTIFACT_LIST}
                selectedId={tier1Selected}
                onSelect={selectTier1}
                isOpen={isOpen}
            />
            {tier1Selected === Artifact.Tier1Artifact.BARREL_BARRICADE && <BarrelPlacementControls team={teamType} />}
            <ArtifactRow
                title={t("Tier 2")}
                tier={Artifact.ArtifactTier.TIER_2}
                artifacts={Artifact.TIER2_ARTIFACT_LIST}
                selectedId={tier2Selected}
                onSelect={selectTier2}
                isOpen={isOpen}
            />
            {/* Closes the artifacts block off from whatever follows it — with the tiers collapsed, Tier 2's
                row ran straight into the next team's flag header with nothing between them. Dimmer and
                thinner than the divider that opens the section, so it reads as an end mark, not a new one. */}
            <Divider sx={{ mt: 0, opacity: 0.45 }} />
        </Box>
    );
};

export default ArtifactToggler;
