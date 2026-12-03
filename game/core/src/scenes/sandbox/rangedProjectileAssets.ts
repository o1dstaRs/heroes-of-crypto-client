import type { ImageKey } from "../../generated/image_imports";

export const RANGED_FLIGHT_SPEED = 64;
export const ORC_AXE_FLIGHT_SPEED = 52.2;
export const CHAKRAM_FLIGHT_SPEED = 42;
export const CHAKRAM_DIAMETER_CELLS = 0.68;
export const CHAKRAM_SPRITE_PADDING = 512 / 280;
export const CHAKRAM_SPIN_PER_SECOND = 22.5;
export const CHAKRAM_SPARKS_FPS = 20;
export const CHAKRAM_RICOCHET_MS = 100;
export const CENTAUR_SPEAR_LENGTH_CELLS = 1.13;
// The projectile's bright point is at x=1682 on its 1774px-wide canvas.
export const CENTAUR_SPEAR_TIP_OFFSET_CELLS = (1682 / 1774 - 0.5) * CENTAUR_SPEAR_LENGTH_CELLS;
export const GARGANTUAN_ROCK = {
    fallbackAuthoredDiameter: 112,
    fallbackDiameterCells: 0.78,
    textureSize: 512,
    paintedDiameter: 496,
    rollMultiplier: 0.055,
} as const;
export const ARBALESTER_BOLT_SPEED_MULTIPLIER = 1.2;
export const CANNON_PIERCING_FLIGHT_MULTIPLIER = 1.2;
export const MEDUSA_SERPENT_ANCHOR = { x: 0.04, y: 0.5 } as const;

export const RANGED_PROJECTILE_TEXTURE_KEYS = {
    bolt: "armor_piercing_bolt",
    arbalester: "arbalester_cyan_bolt",
    beholder: "beholder_purple_eye_orb",
    centaur: "centaur_spear_variant_4",
    cyclops: "cyclops_lab_boulder",
    dryadArrow: "dryad_lab_arrow",
    gargantuan: "gargantuan_held_stone_v4",
    medusa: "medusa_lab_projectile_atlas",
    monk: "monk_solar_orb",
    orc: "orc_throwing_axe",
    tsarCannon: "vfx_tsar_cannon_flight_v21_atlas",
    zena: "zena_chakram_sparks_v16",
} as const satisfies Record<string, ImageKey>;

export const ORC_AXE_RELEASE_FRAME = 4;
export const ORC_AXE_RELEASE_ORIGINS = {
    attack: { x: 1008, y: 415 },
    attack_up: { x: 984, y: 310 },
    attack_down: { x: 1008, y: 510 },
} as const;
export const BEHOLDER_SHOT_RELEASE_FRAME = 2;
export const CENTAUR_SPEAR_RELEASE_FRAME = 3;

export function zenaSideThrowWidth(sourceFrame: number, catching = false): number {
    if (!catching && sourceFrame === 22) return 1;
    return 1 - 0.06 * Math.min(1, sourceFrame / 4);
}
