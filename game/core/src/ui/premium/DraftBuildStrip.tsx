import { Artifact, Augment } from "@heroesofcrypto/common";
import { Box } from "@mui/joy";
import React from "react";

import { images } from "../../generated/image_imports";
import { DoctrineIcon } from "../DoctrineIcon";
import { SYNERGY_KEY_TO_IMAGE } from "../LeftSideBar/SynergiesConstants";
import type { DraftUpgradeSource, projectPremiumDraft } from "./premiumDraftProjection";
import { t, tf, useTranslation } from "../../i18n/i18n";
import { joinSentences } from "./premiumText";

type Projection = ReturnType<typeof projectPremiumDraft>;

const UPGRADE_IMAGE_KEYS: Record<string, string> = {
    Placement: "board_augment_256",
    Armor: "armor_augment_256",
    Might: "might_augment_256",
    Empower: "empower_augment_256",
    Sniper: "sniper_augment_256",
    Movement: "movement_augment_256",
};
/** English keys, translated where shown. */
const UPGRADE_EFFECTS: Record<string, string> = {
    Placement: "deeper deployment zone and more stack slots",
    Armor: "physical armor and magic defense for the army",
    Might: "melee damage",
    Empower: "magic damage",
    Sniper: "ranged damage and reach",
    Movement: "movement steps for the army",
};
const image = (key: string): string | undefined => (images as Record<string, string>)[key];

const Chip: React.FC<{
    src?: string;
    label: React.ReactNode;
    title: string;
    /** Planned, not yet chosen: drawn with a dashed frame and dimmed art. */
    projected?: boolean;
    testId?: string;
}> = ({ src, label, title, projected, testId }) => (
    <Box
        title={title}
        aria-label={title}
        role="img"
        data-build-chip={testId}
        data-projected={projected ? "true" : undefined}
        sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.3,
            minWidth: 0,
            py: "2px",
            pl: "2px",
            pr: 0.5,
            borderRadius: "4px",
            border: `1px ${projected ? "dashed" : "solid"} ${projected ? "#c9a46a99" : "#6b553a"}`,
            bgcolor: projected ? "transparent" : "#2a2116",
            fontSize: 11,
            fontWeight: 600,
            lineHeight: 1.1,
            whiteSpace: "nowrap",
        }}
    >
        {src && (
            <Box
                component="img"
                src={src}
                alt=""
                sx={{ width: 22, height: 22, flexShrink: 0, borderRadius: "3px", opacity: projected ? 0.72 : 1 }}
            />
        )}
        <span>{label}</span>
    </Box>
);

const Group: React.FC<{ name: string; children: React.ReactNode }> = ({ name, children }) => (
    <Box
        role="group"
        aria-label={name}
        sx={{ display: "flex", alignItems: "center", gap: 0.4, flexWrap: "wrap", minWidth: 0 }}
    >
        {children}
    </Box>
);

const sourceLabel = (source: DraftUpgradeSource | undefined) =>
    t(source === "selected" ? "Your upgrades" : "Premium's upgrade plan");

/** "Planned: Movement 2, movement steps for the army." in the player's language. */
const upgradeTitle = (planned: boolean, augment: string, level: number, effect: string | undefined): string => {
    const values = { augment: t(augment), level, effect: effect ?? "" };
    const line = planned
        ? tf(effect ? "Planned: {augment} {level}, {effect}." : "Planned: {augment} {level}.", values)
        : tf(effect ? "Selected: {augment} {level}, {effect}." : "Selected: {augment} {level}.", values);
    return planned ? joinSentences(line, t("The board is drawn as this plan would leave it.")) : line;
};

/**
 * The army's build at a glance, directly above the board: doctrine, artifacts (a Tier-2 Premium recommends
 * while you choose is shown dashed), the upgrade plan the board is drawn with, and the unlocked synergies.
 */
export const DraftBuildStrip: React.FC<{
    plan: Projection;
    doctrine?: number;
    /** Premium's top Tier-2 artifact while this player is choosing one. */
    projectedTier2?: number;
    /** An artifact included in the current unconfirmed pick. */
    pendingArtifactTier?: 1 | 2;
    forecast?: boolean;
}> = ({ plan, doctrine, projectedTier2, pendingArtifactTier, forecast = false }) => {
    useTranslation();
    const pickedTier2 = plan.artifacts.some((artifact) => artifact.tier === 2);
    const projectedArtifact =
        !pickedTier2 && projectedTier2 ? Artifact.getTier2ArtifactProperties(projectedTier2) : undefined;
    const synergies = plan.synergies.filter((item) => item.level > 0);
    const projectedUpgrades = plan.upgradeSource === "planned";
    const showForecast = forecast && projectedUpgrades;
    if (!doctrine && !plan.artifacts.length && !projectedArtifact && !plan.upgrades.length && !synergies.length)
        return null;
    return (
        <Box
            data-draft-build-strip
            sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 1,
                rowGap: 0.5,
                mb: 0.8,
                color: "#e9d3b5",
            }}
        >
            {(!!doctrine || plan.artifacts.length > 0 || projectedArtifact) && (
                <Group name={t("Artifacts")}>
                    {!!doctrine && (
                        <Box title={t("Doctrine")} sx={{ display: "inline-flex" }}>
                            <DoctrineIcon doctrineId={doctrine} size={26} />
                        </Box>
                    )}
                    {plan.artifacts.map((artifact) => (
                        <Chip
                            key={artifact.tier}
                            testId={`artifact-t${artifact.tier}`}
                            src={image(artifact.imageKey)}
                            projected={artifact.tier === pendingArtifactTier}
                            label={
                                <span style={{ color: "#bfa78f" }}>
                                    {tf("T{tier}", { tier: artifact.tier })}
                                    {artifact.tier === pendingArtifactTier && "?"}
                                </span>
                            }
                            title={tf("Tier {tier}: {name}. {description}", {
                                tier: artifact.tier,
                                name: t(artifact.name),
                                description: t(Artifact.formatArtifactDescription(artifact)),
                            })}
                        />
                    ))}
                    {projectedArtifact && (
                        <Chip
                            testId="artifact-t2"
                            projected
                            src={image(projectedArtifact.imageKey)}
                            label={<span style={{ color: "#bfa78f" }}>{tf("T{tier}", { tier: 2 })}?</span>}
                            title={tf("Premium's Tier-2 pick: {name}. {description}", {
                                name: t(projectedArtifact.name),
                                description: t(Artifact.formatArtifactDescription(projectedArtifact)),
                            })}
                        />
                    )}
                </Group>
            )}
            {plan.upgrades.length > 0 && (
                <Group name={showForecast ? t("Projected augments") : sourceLabel(plan.upgradeSource)}>
                    {showForecast && (
                        <Box sx={{ flexBasis: "100%", color: "#d7b084", fontSize: 11 }}>{t("Projected augments")}</Box>
                    )}
                    {plan.upgrades.map((upgrade) => {
                        const sniperLevel = upgrade.kind === "Sniper" && Augment.ToSniperAugment[upgrade.value];
                        const [attack, range] = sniperLevel ? Augment.getSniperPower(sniperLevel) : [0, 0];
                        const depth = upgrade.kind === "Placement" ? plan.placementDepth : 0;
                        const effect = range
                            ? tf("+{attack}% ranged attack and +{range}% range", { attack, range })
                            : UPGRADE_EFFECTS[upgrade.kind] && t(UPGRADE_EFFECTS[upgrade.kind]);
                        return (
                            <Chip
                                key={upgrade.kind}
                                testId={`upgrade-${upgrade.kind}`}
                                projected={projectedUpgrades}
                                src={image(UPGRADE_IMAGE_KEYS[upgrade.kind] ?? "")}
                                label={
                                    showForecast && range
                                        ? tf("+{range}% range", { range })
                                        : showForecast && depth
                                          ? tf("{count} columns", { count: depth })
                                          : upgrade.value
                                }
                                title={upgradeTitle(projectedUpgrades, upgrade.kind, upgrade.value, effect)}
                            />
                        );
                    })}
                </Group>
            )}
            {synergies.length > 0 && (
                <Group name={t("Synergies")}>
                    {synergies.map((item) => {
                        const src = item.variant
                            ? (SYNERGY_KEY_TO_IMAGE as Record<string, string>)[
                                  `${item.faction}:${item.variant}:${item.level}`
                              ]
                            : undefined;
                        const toNext = item.next && item.count < 6 ? item.next.unitsAway : 0;
                        return (
                            <Chip
                                key={item.faction}
                                testId={`synergy-${item.faction}`}
                                src={src}
                                label={tf("L{level}", { level: item.level })}
                                title={joinSentences(
                                    tf("{faction} {synergy}: level {level}, {effect}.", {
                                        faction: t(item.faction),
                                        synergy: t(item.label),
                                        level: item.level,
                                        effect: t(item.effect),
                                    }),
                                    !!toNext &&
                                        tf("{count} more for level {level}.", {
                                            count: toNext,
                                            level: item.next!.level,
                                        }),
                                )}
                            />
                        );
                    })}
                </Group>
            )}
        </Box>
    );
};
