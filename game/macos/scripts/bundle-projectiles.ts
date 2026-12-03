import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { animationAtlases } from "../../core/src/generated/animation_atlases";
import { usesAuthoredRangedRelease } from "../../core/src/pixi/creatureAnimationSettings";
import {
    GARGANTUAN_IMPACT_AREA_CELLS,
    GARGANTUAN_IMPACT_DURATIONS,
    GARGANTUAN_IMPACT_FRAME_SIZE,
    GARGANTUAN_IMPACT_PAINTED_EXTENT,
} from "../../core/src/scenes/GargantuanStoneImpact";
import { MONK_ORB_RELEASE_FRAME } from "../../core/src/scenes/MonkRangedAnimationFrames";
import {
    ARBALESTER_BOLT_SPEED_MULTIPLIER,
    BEHOLDER_SHOT_RELEASE_FRAME,
    CANNON_PIERCING_FLIGHT_MULTIPLIER,
    CENTAUR_SPEAR_LENGTH_CELLS,
    CENTAUR_SPEAR_RELEASE_FRAME,
    CENTAUR_SPEAR_TIP_OFFSET_CELLS,
    CHAKRAM_DIAMETER_CELLS,
    CHAKRAM_FLIGHT_SPEED,
    CHAKRAM_RICOCHET_MS,
    CHAKRAM_SPARKS_FPS,
    CHAKRAM_SPIN_PER_SECOND,
    CHAKRAM_SPRITE_PADDING,
    GARGANTUAN_ROCK,
    MEDUSA_SERPENT_ANCHOR,
    ORC_AXE_FLIGHT_SPEED,
    ORC_AXE_RELEASE_FRAME,
    RANGED_FLIGHT_SPEED,
    RANGED_PROJECTILE_TEXTURE_KEYS as ART,
} from "../../core/src/scenes/sandbox/rangedProjectileAssets";
import {
    CANNON_BALL_FLIGHT_SPEED,
    CANNON_BALL_SIZE_MULTIPLIER,
    CANNON_EXPLOSION_DURATIONS,
    CANNON_EXPLOSION_SPEED_MULTIPLIER,
    CANNON_EXPLOSION_WIDTH_CELLS,
    CANNON_FALLBACK_DIAMETER_CELLS,
    CANNON_FLIGHT_BALL_ANCHOR,
    CANNON_FLIGHT_CANVAS_SCALE,
} from "../../core/src/scenes/TsarCannonImpact";
import { CANNON_SHOT_RELEASE_FRAME } from "../../core/src/scenes/TsarCannonReactions";

interface Projectile {
    resource: string;
    widthCells: number;
    directional?: boolean;
    spin?: number;
    arcCells?: number;
    releaseFrame?: number;
    authoredRelease?: boolean;
    cellsPerSecond?: number;
    piercingSpeedMultiplier?: number;
    tipOffsetCells?: number;
    atlas?: { columns: number; rows: number; frames: number; secondsPerFrame: number };
    anchor?: { x: number; y: number };
    atlasCanvasScale?: number;
    animationSource?: string;
    impact?: {
        resource: string;
        columns: number;
        rows: number;
        durations: number[];
        paintedFraction: number;
        footprint: number;
    };
}

const dart = (key: string, widthCells: number, releaseFrame?: number): Projectile => ({
    resource: `${key}.webp`,
    widthCells,
    directional: true,
    releaseFrame,
});

const medusa = animationAtlases["Medusa Lab"].projectile;
const rockImpact = {
    resource: "vfx_gargantuan_stone_impact_v1_atlas.webp",
    columns: 4,
    rows: 6,
    durations: GARGANTUAN_IMPACT_DURATIONS.map((milliseconds) => milliseconds / 1000),
    paintedFraction: GARGANTUAN_IMPACT_PAINTED_EXTENT / GARGANTUAN_IMPACT_FRAME_SIZE,
    footprint: GARGANTUAN_IMPACT_AREA_CELLS,
};
const chakramBounce = {
    resource: "zena_chakram_burst_v17.webp",
    columns: 4,
    rows: 2,
    durations: Array<number>(8).fill(CHAKRAM_RICOCHET_MS / 8_000),
    paintedFraction: 1,
    footprint: 0,
};
const cannonImpact = {
    resource: "vfx_tsar_cannon_impact_v19_atlas.webp",
    columns: 4,
    rows: 4,
    durations: CANNON_EXPLOSION_DURATIONS.map(
        (milliseconds) => milliseconds / (1000 * CANNON_EXPLOSION_SPEED_MULTIPLIER),
    ),
    paintedFraction: 1,
    footprint: CANNON_EXPLOSION_WIDTH_CELLS,
};
const fallback: Projectile = {
    ...dart(ART.bolt, 0.82),
    authoredRelease: false,
    cellsPerSecond: RANGED_FLIGHT_SPEED / 4,
};
const shooters: Record<string, Projectile> = {
    Arbalester: {
        ...dart(ART.arbalester, 0.84),
        cellsPerSecond: (RANGED_FLIGHT_SPEED * ARBALESTER_BOLT_SPEED_MULTIPLIER) / 4,
    },
    Beholder: dart(ART.beholder, 0.944, BEHOLDER_SHOT_RELEASE_FRAME),
    Centaur: {
        ...dart(ART.centaur, CENTAUR_SPEAR_LENGTH_CELLS, CENTAUR_SPEAR_RELEASE_FRAME),
        tipOffsetCells: CENTAUR_SPEAR_TIP_OFFSET_CELLS,
    },
    Cyclops: { resource: `${ART.cyclops}.webp`, widthCells: 0.72, spin: 4, arcCells: 0.4 },
    Dryad: dart(ART.dryadArrow, 0.75),
    Elf: dart(ART.dryadArrow, 0.75),
    Gargantuan: {
        resource: `${ART.gargantuan}.webp`,
        widthCells: GARGANTUAN_ROCK.fallbackDiameterCells,
        spin: -CHAKRAM_SPIN_PER_SECOND * GARGANTUAN_ROCK.rollMultiplier,
        atlasCanvasScale: GARGANTUAN_ROCK.textureSize / GARGANTUAN_ROCK.paintedDiameter,
        arcCells: 0.4,
        impact: rockImpact,
    },
    Medusa: {
        ...dart(`${ART.medusa}_quarter`, 1.08),
        anchor: MEDUSA_SERPENT_ANCHOR,
        atlas: {
            columns: medusa.layout.cols,
            rows: medusa.layout.rows,
            frames: medusa.frameCount,
            secondsPerFrame: medusa.frameDurationSec,
        },
        animationSource: "medusa_lab_projectile",
    },
    Monk: { resource: `${ART.monk}.webp`, widthCells: 0.496, releaseFrame: MONK_ORB_RELEASE_FRAME },
    Orc: { ...dart(ART.orc, 1.1, ORC_AXE_RELEASE_FRAME), spin: 12, cellsPerSecond: ORC_AXE_FLIGHT_SPEED / 4 },
    "Tsar Cannon": {
        ...dart(
            ART.tsarCannon,
            CANNON_FALLBACK_DIAMETER_CELLS * CANNON_BALL_SIZE_MULTIPLIER * CANNON_FLIGHT_CANVAS_SCALE,
            CANNON_SHOT_RELEASE_FRAME,
        ),
        atlas: { columns: 4, rows: 4, frames: 16, secondsPerFrame: 0.04 },
        anchor: CANNON_FLIGHT_BALL_ANCHOR,
        animationSource: "vfx_tsar_cannon_flight_v21",
        cellsPerSecond: CANNON_BALL_FLIGHT_SPEED / 4,
        piercingSpeedMultiplier: CANNON_PIERCING_FLIGHT_MULTIPLIER,
        impact: cannonImpact,
    },
    Zena: {
        resource: `${ART.zena}.webp`,
        widthCells: CHAKRAM_DIAMETER_CELLS,
        spin: CHAKRAM_SPIN_PER_SECOND,
        atlas: { columns: 4, rows: 2, frames: 8, secondsPerFrame: 1 / CHAKRAM_SPARKS_FPS },
        atlasCanvasScale: CHAKRAM_SPRITE_PADDING,
        impact: chakramBounce,
        cellsPerSecond: CHAKRAM_FLIGHT_SPEED / 4,
    },
};

export function bundleProjectiles(output: string): void {
    const images = process.env.HOC_IMAGES_LOC;
    const animations = process.env.HOC_ANIMATIONS_LOC;
    if (images && animations) {
        const atlases = join(output, "Atlases");
        mkdirSync(atlases, { recursive: true });
        const assets = new Map(
            [fallback, ...Object.values(shooters)].map((projectile) => [projectile.resource, projectile]),
        );
        for (const { resource, animationSource } of assets.values()) {
            const source = animationSource
                ? join(animations, "output", animationSource, "atlas", resource)
                : join(images, resource);
            copyFileSync(source, join(atlases, resource));
        }
        copyFileSync(join(images, rockImpact.resource), join(atlases, rockImpact.resource));
        copyFileSync(join(images, chakramBounce.resource), join(atlases, chakramBounce.resource));
        copyFileSync(
            join(animations, "output", "vfx_tsar_cannon_impact_v19", "atlas", cannonImpact.resource),
            join(atlases, cannonImpact.resource),
        );
    }
    const withTiming = Object.fromEntries(
        Object.entries(shooters).map(([name, projectile]) => [
            name,
            {
                ...projectile,
                cellsPerSecond: projectile.cellsPerSecond ?? RANGED_FLIGHT_SPEED / 4,
                authoredRelease: name === "Tsar Cannon" || usesAuthoredRangedRelease(name),
            },
        ]),
    );
    writeFileSync(join(output, "projectiles.json"), JSON.stringify({ fallback, shooters: withTiming }));
}
