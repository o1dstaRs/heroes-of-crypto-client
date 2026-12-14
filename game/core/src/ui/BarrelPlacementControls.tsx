import type { TeamType } from "@heroesofcrypto/common";
import { Box, Button, Stack, Typography } from "@mui/joy";
import React, { useEffect, useState } from "react";

import { images } from "../generated/image_imports";
import { usePixiManager } from "../pixi/PixiGameManager";
import { t, tf } from "../i18n/i18n";

interface BarrelPlacementControlsProps {
    team: TeamType;
    barrels?: { index: number; cell: { x: number; y: number } }[];
    disabled?: boolean;
}

export default function BarrelPlacementControls({ team, barrels, disabled = false }: BarrelPlacementControlsProps) {
    const manager = usePixiManager();
    const [localBarrels, setLocalBarrels] = useState(() => manager.GetBarrelPlacementState(team));
    const [placing, setPlacing] = useState<number>();
    useEffect(() => {
        const update = () => {
            setLocalBarrels(manager.GetBarrelPlacementState(team));
            setPlacing(manager.GetBarrelPlacementIndex(team));
        };
        const changed = update;
        update();
        const stateBinding = manager.onVisibleStateUpdated.connect(update);
        const artifactBinding = manager.onArtifactChanged.connect(changed);
        return () => {
            stateBinding.disconnect();
            artifactBinding.disconnect();
            manager.CancelBarrelPlacement();
        };
    }, [manager, team]);
    const positions = barrels ?? localBarrels;
    const positionKey = positions.map((barrel) => `${barrel.index}:${barrel.cell.x}:${barrel.cell.y}`).join(";");
    useEffect(() => {
        setPlacing(manager.GetBarrelPlacementIndex(team));
    }, [positionKey, manager, team]);
    useEffect(() => {
        if (disabled) {
            manager.CancelBarrelPlacement();
            setPlacing(undefined);
        }
    }, [disabled, manager]);

    return (
        <Stack spacing={0.5} sx={{ px: 0.5, py: 0.5, "& .MuiButton-root": { minHeight: 36, flexShrink: 0 } }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                <Box
                    component="img"
                    src={
                        (images as Readonly<Record<string, string | undefined>>).artifact_t1_barrel_barricade_256 ??
                        images.map_badge_barrels_frameless_v2
                    }
                    alt=""
                    sx={{ width: 32, height: 32 }}
                />
                <Typography level="title-sm">
                    {tf("Barrel Barricade · {count}/2 placed", { count: positions.length })}
                </Typography>
            </Box>
            {[0, 1].map((index) => {
                const barrel = positions.find((entry) => entry.index === index);
                return (
                    <Stack key={index} direction="row" spacing={0.5} useFlexGap flexWrap="wrap" alignItems="center">
                        <Typography level="body-xs" sx={{ flex: 1 }}>
                            {tf("Barrel {number} · {position}", {
                                number: index + 1,
                                position: barrel ? `${barrel.cell.x + 1}, ${barrel.cell.y + 1}` : t("unplaced"),
                            })}
                        </Typography>
                        <Button
                            size="sm"
                            variant={placing === index ? "solid" : "soft"}
                            disabled={disabled}
                            onClick={() => {
                                if (manager.BeginBarrelPlacement(team, index)) setPlacing(index);
                            }}
                        >
                            {barrel ? t("Move barrel") : t("Place barrel")}
                        </Button>
                        {barrel && (
                            <Button
                                size="sm"
                                variant="plain"
                                disabled={disabled}
                                onClick={() => manager.RemovePlacedBarrel(team, index)}
                            >
                                {t("Remove")}
                            </Button>
                        )}
                    </Stack>
                );
            })}
            {placing !== undefined ? (
                <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" alignItems="center">
                    <Typography level="body-xs" sx={{ flex: 1 }}>
                        {t("Click an empty cell in your deployment zone. Esc cancels.")}
                    </Typography>
                    <Button
                        size="sm"
                        variant="plain"
                        onClick={() => {
                            manager.CancelBarrelPlacement();
                            setPlacing(undefined);
                        }}
                    >
                        {t("Cancel")}
                    </Button>
                </Stack>
            ) : (
                !disabled && (
                    <Typography level="body-xs">
                        {t("Drag a white-outlined barrel, or click it and choose an empty cell. One hit destroys it.")}
                    </Typography>
                )
            )}
        </Stack>
    );
}
