import { shouldPreloadUnitAnimationAtlas } from "./creatureAnimationSettings";
import shotTrajectoryAssets from "./shotTrajectoryAssets.json";
import battlefieldEnvironmentAssets from "../animations/battlefieldEnvironmentAssets.json";
import { BATTLEFIELD_TEXTURE_KEYS } from "./battlefieldTextureKeys";
import { CREATURE_PORTRAIT_ASSET_KEYS } from "./creaturePortraitAssetKeys";
import { isUnitAnimationAtlasKey, isUnitBoardImageKey, isUnitCardImageKey } from "./unitAtlasKeys";
import { isNamedUnitStateSheetKey } from "./unitStateSheetKeys";
import { isLavaPitAssetKey } from "../scenes/sandbox/lavaPitAssets";

// Keep asset routing free of Pixi imports so non-renderer surfaces (notably the ranked draft) can
// reuse the exact runtime split without pulling Pixi into their entry bundle.

export function isIdleAtlasKey(key: string): boolean {
    if (
        key === "tsar_cannon_lab_idle_atlas" ||
        key === "abomination_lab_idle_atlas" ||
        key === "efreet_lab_idle_atlas" ||
        key === "monk_lab_idle_atlas" ||
        key === "griffin_lab_idle_atlas" ||
        key === "dryad_painted_idle_atlas" ||
        key === "mantis_lab_idle_atlas" ||
        key === "gargantuan_lab_idle_atlas" ||
        key === "hydra_lab_idle_atlas" ||
        key === "frenzied_boar_lab_idle_atlas" ||
        key === "harpy_idle_atlas" ||
        key === "pegasus_idle_atlas" ||
        key === "trent_idle_atlas" ||
        key === "nomad_idle_atlas" ||
        key === "blacksmith_idle_atlas" ||
        key === "orc_idle_atlas" ||
        key === "satyr_idle_atlas"
    )
        return true;
    return (
        isUnitAnimationAtlasKey(key) &&
        (key.includes("_idle") || key.includes("_default")) &&
        (key.endsWith("_atlas_quarter") || key.endsWith("_atlas_half"))
    );
}

export function isRedundantFullResolutionUnitAtlasKey(key: string): boolean {
    if (/^pegasus_(idle|walk|flight_walk|hit|death|attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (/^vfx_thunderbird_chain_(arc|impact)_atlas$/.test(key)) return false;
    if (
        key === "tsar_cannon_bronze_v14_walk_atlas" ||
        /^tsar_cannon_lab_v(?:15|18|20|21|24|25|26)_(hit|death|(?:melee_)?attack(?:_up|_down)?)_atlas$/.test(key)
    )
        return false;
    if (/^magic_dragon_lab_(walk|idle|hit|death|cast|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (key === "tsar_cannon_lab_walk_atlas" || key === "tsar_cannon_lab_idle_atlas") return false;
    if (/^arachna_spider_lab_(walk|melee_attack(?:_up|_down)?|death)_atlas$/.test(key)) return false;
    if (/^arachna_queen_lab_(walk|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (/^black_dragon_lab_(walk|idle|hit|death|attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (key === "angel_lab_walk_atlas" || key === "angel_lab_idle_atlas") return false;
    if (
        [
            "thunderbird_flight_walk_atlas",
            "thunderbird_lab_idle_atlas",
            "thunderbird_lab_hit_atlas",
            "thunderbird_lab_death_atlas",
            "thunderbird_lab_melee_attack_atlas",
            "thunderbird_lab_melee_attack_up_atlas",
            "thunderbird_lab_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (
        [
            "champion_lab_walk_atlas",
            "champion_lab_idle_atlas",
            "champion_lab_hit_atlas",
            "champion_lab_death_atlas",
            "champion_lab_melee_attack_atlas",
            "champion_lab_melee_attack_up_atlas",
            "champion_lab_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (/^hydra_lab_(?:walk|idle|crest_fire|hit|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (key === "abomination_lab_walk_atlas" || key === "abomination_lab_idle_atlas") return false;
    if (key === "abomination_lab_hit_atlas" || key === "abomination_lab_death_atlas") return false;
    if (/^abomination_lab_melee_attack(?:_up|_down)?_atlas$/.test(key)) return false;
    if (/^abomination_lab_idle_page_\d{2}_atlas$/.test(key)) return false;
    if (/^gargantuan_lab_(idle|hit|death|(?:melee_)?attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (/^mantis_lab_(hit|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (key === "frenzied_boar_lab_walk_atlas") return false;
    if (key === "frenzied_boar_lab_idle_atlas") return false;
    if (/^frenzied_boar_lab_(hit|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (key === "behemoth_lab_idle_atlas") return false;
    if (key === "behemoth_lab_hit_atlas" || key === "behemoth_lab_death_atlas") return false;
    if (/^behemoth_lab_(cast|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (key === "gargantuan_lab_walk_atlas" || key === "behemoth_lab_walk_atlas") return false;
    if (/^efreet_lab_(idle|hit|death|cast|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (/^cyclops_lab_(walk|hit|death|melee_attack(?:_up|_down)?|attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (
        key === "nightmare_walk_atlas" ||
        /^nightmare_lab_(cast|smoke_cast|hit|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)
    )
        return false;
    if (
        key === "unicorn_mystic_horn_atlas" ||
        key === "unicorn_lab_walk_atlas" ||
        key === "unicorn_lab_idle_atlas" ||
        key === "unicorn_lab_melee_attack_atlas" ||
        key === "unicorn_lab_melee_attack_up_atlas" ||
        key === "unicorn_lab_melee_attack_down_atlas" ||
        key === "unicorn_lab_hit_atlas" ||
        key === "unicorn_lab_death_atlas"
    )
        return false;
    if (/^zena_lab_(walk|idle|hit|death|(?:melee_)?attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (key === "ogre_mage_walk_atlas") return false;
    if (key === "ogre_mage_idle_atlas") return false;
    if (/^ogre_mage_(hit|death|cast|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (/^monk_lab_(walk|idle|hit|death|attack(?:_up|_down)?|melee_attack(?:_up|_down)?)_atlas$/.test(key))
        return false;
    if (
        [
            "crusader_walk_atlas",
            "crusader_hit_atlas",
            "crusader_death_atlas",
            "crusader_melee_attack_up_atlas",
            "crusader_melee_attack_atlas",
            "crusader_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (/^harpy_(idle|flight_walk|hit|death|cast|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (/^nomad_(idle|walk|hit|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (
        /^beholder_(?:flight_walk|reactions_hit|reactions_death|combat_melee_attack(?:_up|_down)?|ranged_attack(?:_up|_down)?)_atlas$/.test(
            key,
        )
    )
        return false;
    if (key === "trent_idle_atlas") return false;
    if (key === "trent_walk_atlas" || key === "trent_cast_atlas") return false;
    if (/^trent_attack(?:_up|_down)?_atlas$/.test(key)) return false;
    if (key === "trent_hit_atlas" || key === "trent_death_atlas") return false;
    if (/^hyena_(walk|hit|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (/^white_tiger_lab_(idle|walk|hit|death|melee_attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (
        key === "griffin_flight_walk_atlas" ||
        key === "griffin_lab_idle_atlas" ||
        key === "griffin_lab_hit_atlas" ||
        key === "griffin_lab_death_atlas" ||
        /^griffin_lab_melee_attack(?:_up|_down)?_atlas$/.test(key) ||
        key === "mantis_lab_walk_atlas" ||
        key === "mantis_lab_idle_atlas" ||
        key === "manticore_lab_walk_atlas" ||
        key === "wyvern_lab_walk_atlas" ||
        key === "wyvern_lab_hit_atlas" ||
        key === "wyvern_lab_death_atlas" ||
        key === "wyvern_lab_melee_attack_atlas" ||
        key === "wyvern_lab_melee_attack_up_atlas" ||
        key === "wyvern_lab_melee_attack_down_atlas" ||
        key === "manticore_lab_death_atlas" ||
        key === "manticore_lab_hit_atlas" ||
        key === "manticore_lab_melee_attack_atlas" ||
        key === "manticore_lab_melee_attack_up_atlas" ||
        key === "manticore_lab_melee_attack_down_atlas"
    )
        return false;
    if (
        key === "valkyrie_lab_current_walk_atlas" ||
        key === "valkyrie_lab_current_hit_atlas" ||
        key === "valkyrie_lab_current_death_atlas" ||
        key === "valkyrie_lab_current_cast_atlas" ||
        key === "valkyrie_lab_current_melee_attack_atlas" ||
        key === "valkyrie_lab_current_melee_attack_up_atlas" ||
        key === "valkyrie_lab_current_melee_attack_down_atlas"
    )
        return false;
    if (/^medusa_lab_(walk|idle|hit|death|projectile|(?:melee_)?attack(?:_up|_down)?)_atlas$/.test(key)) return false;
    if (
        [
            "troll_lab_walk_atlas",
            "troll_lab_idle_atlas",
            "troll_lab_hit_atlas",
            "troll_lab_death_atlas",
            "troll_lab_cast_atlas",
            "troll_lab_melee_attack_atlas",
            "troll_lab_melee_attack_up_atlas",
            "troll_lab_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (key === "battle_mage_lab_walk_atlas") return false;
    if (key === "battle_mage_lab_hit_atlas" || key === "battle_mage_lab_death_atlas") return false;
    if (
        [
            "battle_mage_lab_melee_attack_atlas",
            "battle_mage_lab_melee_attack_up_atlas",
            "battle_mage_lab_melee_attack_down_atlas",
            "battle_mage_lab_cast_atlas",
        ].includes(key)
    )
        return false;
    if (key === "healer_lab_walk_atlas") return false;
    if (key === "healer_lab_idle_atlas") return false;
    if (key === "healer_lab_hit_atlas" || key === "healer_lab_death_atlas") return false;
    if (
        [
            "healer_lab_attack_atlas",
            "healer_lab_attack_up_atlas",
            "healer_lab_attack_down_atlas",
            "healer_lab_cast_atlas",
        ].includes(key)
    )
        return false;
    if (key === "elf_lab_walk_atlas") return false;
    if (key === "elf_lab_idle_atlas") return false;
    if (key === "elf_lab_hit_atlas" || key === "elf_lab_death_atlas") return false;
    if (["elf_lab_attack_atlas", "elf_lab_attack_up_atlas", "elf_lab_attack_down_atlas"].includes(key)) return false;
    if (
        ["elf_lab_melee_attack_atlas", "elf_lab_melee_attack_up_atlas", "elf_lab_melee_attack_down_atlas"].includes(key)
    )
        return false;
    if (key === "pikeman_walk_atlas" || /^satyr_(walk|idle|hit|death|cast|melee_attack(?:_up|_down)?)_atlas$/.test(key))
        return false;
    if (key === "pikeman_lab_idle_atlas") return false;
    if (key === "pikeman_lab_hit_atlas" || key === "pikeman_lab_death_atlas") return false;
    if (["pikeman_lab_attack_atlas", "pikeman_lab_attack_up_atlas", "pikeman_lab_attack_down_atlas"].includes(key))
        return false;
    if (
        [
            "berserker_walk_atlas",
            "berserker_sword_idle_atlas",
            "berserker_hit_atlas",
            "berserker_death_atlas",
            "berserker_melee_attack_atlas",
            "berserker_melee_attack_up_atlas",
            "berserker_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (
        [
            "dryad_painted_idle_atlas",
            "dryad_lab_walk_atlas",
            "dryad_lab_hit_atlas",
            "dryad_lab_death_atlas",
            "dryad_lab_melee_attack_atlas",
            "dryad_lab_melee_attack_up_atlas",
            "dryad_lab_melee_attack_down_atlas",
            "dryad_lab_attack_atlas",
            "dryad_lab_attack_up_atlas",
            "dryad_lab_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (key === "leprechaun_lab_walk_atlas") return false;
    if (key === "leprechaun_lab_idle_atlas") return false;
    if (key === "leprechaun_lab_hit_atlas" || key === "leprechaun_lab_death_atlas") return false;
    if (
        [
            "leprechaun_lab_melee_attack_atlas",
            "leprechaun_lab_melee_attack_up_atlas",
            "leprechaun_lab_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (key === "fairy_lab_walk_atlas" || key === "fairy_lab_idle_atlas") return false;
    if (key === "fairy_lab_hit_atlas" || key === "fairy_lab_death_atlas") return false;
    if (
        [
            "fairy_lab_melee_attack_atlas",
            "fairy_lab_melee_attack_up_atlas",
            "fairy_lab_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (/^arbalester_idle_page_\d{2}_atlas$/.test(key)) return false;
    if (
        [
            "arbalester_walk_atlas",
            "arbalester_hit_atlas",
            "arbalester_death_atlas",
            "arbalester_attack_atlas",
            "arbalester_attack_up_atlas",
            "arbalester_attack_down_atlas",
            "arbalester_melee_attack_atlas",
            "arbalester_melee_attack_up_atlas",
            "arbalester_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (
        [
            "centaur_lab_walk_atlas",
            "centaur_lab_idle_atlas",
            "centaur_lab_hit_atlas",
            "centaur_lab_death_atlas",
            "centaur_lab_melee_attack_atlas",
            "centaur_lab_melee_attack_up_atlas",
            "centaur_lab_melee_attack_down_atlas",
            "centaur_lab_attack_atlas",
            "centaur_lab_attack_up_atlas",
            "centaur_lab_attack_down_atlas",
        ].includes(key)
    )
        return false;
    if (
        [
            "orc_idle_atlas",
            "orc_walk_atlas",
            "orc_hit_atlas",
            "orc_death_atlas",
            "orc_attack_atlas",
            "orc_attack_up_atlas",
            "orc_attack_down_atlas",
            "orc_melee_attack_atlas",
            "orc_melee_attack_up_atlas",
            "orc_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    // The approved Blacksmith detail pass is rendered from its original 768px frames.
    if (
        [
            "blacksmith_walk_atlas",
            "blacksmith_idle_atlas",
            "blacksmith_hit_atlas",
            "blacksmith_death_atlas",
            "blacksmith_melee_attack_atlas",
            "blacksmith_cast_atlas",
            "blacksmith_melee_attack_up_atlas",
            "blacksmith_melee_attack_down_atlas",
        ].includes(key)
    )
        return false;
    return isUnitAnimationAtlasKey(key) && key.endsWith("_atlas");
}

const DEFERRED_REACT_OR_LEGACY_UI_ASSETS = new Set([
    "army_icon",
    "board_icon",
    "book_1024",
    "book_1024_pre",
    "book_1024_previous",
    "chaos_512",
    "cursor_default",
    "cursor_interactive_point_x",
    "cursor_magic",
    "cursor_ranged",
    "death_512",
    "damage_analytics_icon",
    "fight_log_scrollbar_thumb_gothic_v1",
    "flag_green_icon",
    "flag_red_icon",
    "life_512",
    "might_512",
    "nature_512",
    "order_512",
    "orc_model_full",
    "slider_dot",
    "stop",
    "logo_hoc",
    "tr_up",
    "ui_banner_green_soft_wide",
    "ui_banner_red_soft_wide",
    "ui_close_button_square_gothic_frame_v1",
    "ui_container_frame_1_9slice",
    "ui_container_frame_2_9slice",
    "ui_outer_frame_3_9slice",
    "x_mark_2_512",
]);

export function isDeferredReactUiAssetKey(key: string): boolean {
    if (key === "gargantuan_walk_source_comparison") return true;
    if (DEFERRED_REACT_OR_LEGACY_UI_ASSETS.has(key)) return true;
    return (
        key.startsWith("pick_ban_") ||
        key.startsWith("pick_phase_") ||
        key.startsWith("pick_bundle_") ||
        key.startsWith("pick_l2_legacy_") ||
        key.startsWith("fight_results_") ||
        key.startsWith("left_sidebar_") ||
        key.startsWith("ui_") ||
        key.startsWith("sidebar_") ||
        key.startsWith("stat_") ||
        key.startsWith("artifact_t1_") ||
        key.startsWith("artifact_t2_") ||
        key.startsWith("map_badge_") ||
        key.startsWith("combat_toolbar_") ||
        key.startsWith("league_") ||
        key.startsWith("wealth_") ||
        key.startsWith("doctrine_") ||
        key.endsWith("_augment_256") ||
        /_left_screen_x2(?:_[a-z0-9]+)*$/.test(key) ||
        // Include alternate portrait exports without an idle state, plus reduced-size sheets.
        /_left_screen_(?:[a-z0-9]+_)*atlas(?:_(?:half|quarter))?$/.test(key) ||
        /^arbalester_v8(?:_page_\d{2})?_atlas$/.test(key) ||
        /_portrait_full(?:_v\d+)?$/.test(key)
    );
}

const TRANSIENT_LOADING_SCREEN_ASSETS = new Set([
    "ambient_fire_left_brazier_atlas",
    "loading_screen_dragon_medallion",
    "loading_screen_forging_base",
    "loading_screen_forging_exact_overlay",
    "loading_screen_forging_lava_strip",
]);

/** Assets owned only by the blocking loading screen and released before the game scene starts. */
export function isTransientLoadingScreenAssetKey(key: string): boolean {
    return TRANSIENT_LOADING_SCREEN_ASSETS.has(key);
}

// Later paintings warm up after the scene opens, in combat order.
export const NARROWING_BACKGROUND_KEYS = [
    "background_stone_tiles_sinister_16x16_first_ring_destroyed_aaa_v3",
    "background_stone_tiles_sinister_16x16_two_rings_destroyed_aaa_v7",
    "background_stone_tiles_sinister_16x16_three_rings_destroyed_aaa_v3",
    "background_stone_tiles_sinister_16x16_four_rings_destroyed_aaa_v7",
    "background_stone_tiles_sinister_16x16_five_rings_destroyed_aaa_v4",
] as const;
const LIVE_ENVIRONMENT_ASSETS = new Set(["background_stone_tiles_sinister_16x16_original_restored"]);
const LAZY_MAP_TEXTURE_ASSETS = new Set([
    "ambient_fire_left_furnace_atlas",
    "cemetery_obstacles_9x_256",
    "cemetery_obstacles_9x_256_hp",
    "fire_pit_center_clean_fire_v2_512",
    "fire_pit_grate_foreground_static_v7_512",
    "lava_256",
    "lava_center_anim_atlas",
    "lava_frozen_256",
    "mountain_432_412",
    "water_256",
    "water_dry_256",
]);

/** Map-specific source sheets retained only while a scene actually uses that map. */
export function isLazyMapTextureAssetKey(key: string): boolean {
    return LAZY_MAP_TEXTURE_ASSETS.has(key) || isLavaPitAssetKey(key);
}

export function isDeferredEnvironmentAssetKey(key: string): boolean {
    if (LIVE_ENVIRONMENT_ASSETS.has(key)) return false;
    if (approvedEnvironmentKeys.has(key)) return true;
    if (isLazyMapTextureAssetKey(key)) return true;
    if (
        key === "active_turn_blue_fire_atlas" ||
        key === "cemetery_obstacles_9x_256_atlas" ||
        key === "dungeon_god_rays_v2" ||
        key === "dungeon_volumetric_fog_v2" ||
        key === "lava_center_anim_atlas"
    ) {
        return true;
    }
    if (key.startsWith("fire_pit_") && (key.endsWith("_atlas") || key.endsWith("_atlas_half"))) return true;
    if (key.startsWith("ambient_fire_video_torch_") && key.endsWith("_atlas")) return true;
    if (key.startsWith("background_test_abyss_")) return true;
    return key.startsWith("background_stone_tiles") && key !== "background_new";
}

const LIVE_PLACEMENT_CARPET = /^placement_carpet_green_uniform_gold_aaa_[345]col_v16$/;
const LIVE_PLACEMENT_BORDER = /^placement_gold_outer_border_green_continuous_[3456]col_(?:14|16)row_v23$/;

/** Carpet/border variants the runtime selectors can still request. Everything else is authoring leftover. */
export function isLivePlacementAssetKey(key: string): boolean {
    return LIVE_PLACEMENT_CARPET.test(key) || LIVE_PLACEMENT_BORDER.test(key);
}

/** Placement art is never in the blocking core bundle; live variants load for the current grid then unload. */
export function isDeferredPlacementAssetKey(key: string): boolean {
    return key.startsWith("placement_");
}

export function isDeferredLegacyCreatureAssetKey(key: string): boolean {
    if (BATTLEFIELD_TEXTURE_KEYS.has(key)) return false;
    if (key.endsWith("_final")) return true;
    if (/_portrait_full_v\d+$/.test(key)) return true;
    return key.includes("_battlefield_side_right_") && !key.endsWith("_battlefield_side_right_final_v1");
}

export function isDeferredUnitCardAssetKey(key: string): boolean {
    return isUnitCardImageKey(key);
}

export function isLazyBattlefieldCreatureAssetKey(key: string): boolean {
    if (BATTLEFIELD_TEXTURE_KEYS.has(key)) return true;
    return key === "efreet_board_128" || key.endsWith("_battlefield_side_right_final_v1") || isUnitBoardImageKey(key);
}

const LAZY_PROJECTILE_ASSETS = new Set([
    "armor_piercing_bolt",
    "orc_throwing_axe",
    "arbalester_cyan_bolt",
    "centaur_spear_variant_4",
    "dryad_thorn_dart",
    "beholder_purple_eye_orb",
    "elf_emerald_arrow",
    "medusa_spectral_serpent",
    "cyclops_heavy_boulder",
    "monk_solar_orb",
    "tsar_cannon_molten_ball",
    "vfx_tsar_cannon_flight_v21_atlas",
    "vfx_tsar_cannon_flight_v21_atlas_quarter",
    "vfx_tsar_cannon_impact_v19_atlas",
    "gargantuan_root_boulder",
    "gargantuan_held_stone_v4",
    "vfx_gargantuan_stone_impact_v1_atlas",
]);

export function isLazyProjectileAssetKey(key: string): boolean {
    return LAZY_PROJECTILE_ASSETS.has(key);
}

const LAZY_COMBAT_EFFECT_ASSETS = new Set([
    "vfx_blacksmith_double_punch_pop_atlas",
    "vfx_blacksmith_double_punch_pop_atlas_quarter",
    "vfx_blacksmith_double_shot_pop_atlas",
    "vfx_blacksmith_double_shot_pop_atlas_quarter",
    "vfx_blacksmith_frozen_sword_pop_atlas",
    "vfx_blacksmith_frozen_sword_pop_atlas_quarter",
    "vfx_blacksmith_frozen_bow_pop_atlas",
    "vfx_blacksmith_frozen_bow_pop_atlas_quarter",
    "vfx_blacksmith_craft_pop_atlas",
    "vfx_blacksmith_craft_pop_atlas_quarter",
    "vfx_blacksmith_armor_pop_atlas",
    "vfx_blacksmith_armor_pop_atlas_quarter",
    "vfx_blacksmith_weapon_pop_atlas",
    "vfx_blacksmith_weapon_pop_atlas_quarter",

    "vfx_bitter_experience_pop_atlas",
    "vfx_bitter_experience_pop_atlas_quarter",
    "vfx_small_specie_pop_atlas",
    "vfx_small_specie_pop_atlas_quarter",
    "vfx_stun_pop_atlas",
    "vfx_stun_pop_atlas_quarter",
    "vfx_mage_misfortune_pop_atlas",
    "vfx_mage_misfortune_pop_atlas_quarter",
    "vfx_mage_fireforged_pop_atlas",
    "vfx_mage_fireforged_pop_atlas_quarter",
    "vfx_life_blessing_pop_atlas",
    "vfx_life_spiritual_armor_pop_atlas",
    "vfx_ring_fire_hollow_burst_atlas",
    "vfx_ring_fire_hollow_burst_atlas_quarter",
    "vfx_single_heal_pop_atlas",
    "vfx_single_heal_pop_atlas_half",
    "vfx_beholder_curse_pop_atlas",
    "vfx_beholder_sadness_pop_atlas",
    "vfx_beholder_quagmire_pop_atlas",
    "vfx_beholder_weakening_beam_pop_atlas",
    "vfx_beholder_weakness_pop_atlas",
    "vfx_beholder_rangebane_pop_atlas",
    "vfx_beholder_cowardice_pop_atlas",
    "vfx_aggr_pop_atlas",
    "vfx_aggr_pop_atlas_quarter",
    "ember_covenant_ring",
    "vfx_common_absorb_pop_atlas",
    "vfx_common_absorb_pop_atlas_quarter",
    "vfx_wild_regeneration_pop_atlas",
    "vfx_wind_flow_pop_atlas",
    "vfx_wind_flow_pop_atlas_quarter",
    "vfx_wild_regeneration_pop_atlas_quarter",
    "vfx_common_heal_pop_atlas",
    "vfx_common_heal_pop_atlas_quarter",
    "vfx_common_lucky_pop_atlas",
    "vfx_penetrating_bite_pop_atlas",
    "vfx_piercing_spear_pop_atlas",
    "vfx_piercing_spear_pop_atlas_quarter",
    "vfx_penetrating_bite_pop_atlas_quarter",
    "vfx_multi_attack_pop_atlas",
    "vfx_common_lucky_pop_atlas_quarter",
    "vfx_common_miss_pop_atlas",
    "vfx_common_miss_pop_atlas_quarter",
    "vfx_common_resist_pop_atlas",
    "vfx_common_resist_pop_atlas_quarter",
    "vfx_ogre_magic_mirror_pop_atlas",
    "vfx_ogre_magic_mirror_pop_atlas_quarter",
    "vfx_ogre_riot_pop_atlas",
    "vfx_ogre_riot_pop_atlas_quarter",
    "vfx_satyr_courage_pop_atlas",
    "vfx_satyr_courage_pop_atlas_quarter",
    "vfx_satyr_helping_hand_pop_atlas",
    "vfx_satyr_helping_hand_pop_atlas_quarter",
    "vfx_paralysis_pop_atlas",
    "vfx_paralysis_pop_atlas_quarter",
    "vfx_unicorn_one_in_the_field_pop_atlas",
    "vfx_unicorn_one_in_the_field_pop_atlas_quarter",
    "vfx_unicorn_blindness_pop_atlas",
    "vfx_unicorn_blindness_pop_atlas_quarter",
    "vfx_borrowed_grace_pop_atlas",
    "vfx_borrowed_grace_pop_atlas_quarter",
    "vfx_absolving_arrow_pop_atlas",
    "vfx_absolving_arrow_pop_atlas_quarter",
    "vfx_blind_fury_pop_atlas",
    "vfx_blind_fury_pop_atlas_quarter",
    "vfx_miner_pop_atlas",
    "vfx_miner_pop_atlas_quarter",
    "vfx_madness_pop_atlas",
    "vfx_madness_pop_atlas_quarter",
    "vfx_lucky_strike_pop_atlas",
    "vfx_lucky_strike_pop_atlas_quarter",
    "vfx_hamstring_pop_atlas",
    "vfx_hamstring_pop_atlas_quarter",
    "vfx_shatter_armor_pop_atlas",
    "vfx_leather_armor_pop_atlas",
    "vfx_leather_armor_pop_atlas_quarter",
    "vfx_shadow_touch_pop_atlas",
    "vfx_shadow_touch_pop_atlas_quarter",
    "vfx_shatter_armor_pop_atlas_quarter",
    "vfx_dulling_defense_pop_atlas",
    "vfx_dulling_defense_pop_atlas_quarter",
    "vfx_empower_pop_atlas",
    "vfx_empower_pop_atlas_quarter",
    "vfx_made_of_fire_pop_atlas",
    "vfx_made_of_fire_pop_atlas_quarter",
    "vfx_whirlpool_swirl_atlas",
    "vfx_ring_fire_burst_atlas",
    "vfx_meteor_shower_impact_atlas",
    "vfx_magic_reflection_pop_atlas",
    "vfx_enchanted_skin_pop_atlas",
    "vfx_enchanted_skin_pop_atlas_quarter",
    // Reserved Thunderbird sprite alternative: never preload while the procedural renderer is active.
    "vfx_thunderbird_chain_arc_atlas",
    "vfx_thunderbird_chain_arc_atlas_quarter",
    "vfx_thunderbird_chain_impact_atlas",
    "vfx_thunderbird_chain_impact_atlas_quarter",
    "book_1024_clean_pages_v1",
    "craft_anvil",
    "craft_hammer",
    "cursor_melee",
    "range_target_arrow_v7_gold_wide_crisp",
    "shot_range_corner_aaa_v1",
    "shot_range_corner_aaa_v4_green",
    "shot_range_corner_aaa_v4_red",
    ...shotTrajectoryAssets.map((asset) => asset.key),
    "vfx_dust_smoky_ash_atlas",
    "vfx_arachna_web_aura_atlas",
    "vfx_predatory_assimilation_grab_atlas",
    "vfx_arachna_infest_hatch_atlas",
    "vfx_arachna_infest_spider_hatch_atlas",
    "vfx_arachna_infest_queen_hatch_atlas",
    "vfx_abomination_sand_aura_atlas",
    "vfx_champion_arrow_aura_atlas",
    "vfx_champion_arrow_aura_atlas_quarter",
    "vfx_zena_chakram_aura_v1",
    "vfx_zena_chakram_aura_v2",
    "vfx_pegasus_winged_sword_aura_v1",
    "vfx_pegasus_four_swords_aura_v2",
    "vfx_pegasus_shield_swords_aura_v3",
    "vfx_pegasus_golden_feather_aura_v4",
    "vfx_pegasus_feather_atlas_v5",
    "vfx_pegasus_feather_atlas_v7",
    "vfx_pegasus_central_winged_seal_v6",
    "vfx_crusader_six_swords_aura_v1",
    "vfx_crusader_six_swords_aura_thin_ring_v2",
    "vfx_crusader_six_swords_aura_ember_sun_v3",
    "vfx_crusader_six_swords_aura_source_halo_v4",
    "vfx_crusader_four_swords_full_v5",
    "vfx_crusader_four_swords_layers_v6",
    "vfx_crusader_passive_swords_layers_v7",
    "vfx_crusader_volume_swords_layers_v8",
    "vfx_crusader_runic_swords_layers_v9",
    "vfx_crusader_amber_swords_layers_v10",
    "vfx_crusader_shader_swords_layers_v11",
    "vfx_crusader_runic_shader_swords_layers_v12",
    "vfx_crusader_ornate_projection_layers_v13",
    "vfx_crusader_paired_runic_cutouts_v14",
    "vfx_crusader_single_runic_seal_v16",
    "vfx_crusader_source_cutout_v18",
    "vfx_crusader_source_cutout_v19",
    "vfx_griffin_tornado_debris_v1",
    "vfx_griffin_tornado_silver_v2",
    "vfx_angel_wingshield_floor_v1",
    "vfx_abomination_dust_aura_atlas",
    "vfx_abomination_sand_gust_aura_atlas",
    "vfx_champion_crusade_pop_atlas",
    "vfx_unyielding_power_curl_short_atlas",
    "vfx_devour_essence_short_atlas",
    "vfx_devour_essence_short_atlas_quarter",
    "vfx_boar_saliva_short_atlas",
    "vfx_ai_turn_brain_loop_atlas",
    "vfx_ai_turn_brain_loop_atlas_quarter",
    "vfx_boar_saliva_short_atlas_quarter",
    "vfx_deep_wounds_level_1_atlas",
    "vfx_deep_wounds_level_1_atlas_quarter",
    "vfx_deep_wounds_level_2_atlas",
    "vfx_deep_wounds_level_2_atlas_quarter",
    "vfx_deep_wounds_level_3_atlas",
    "vfx_deep_wounds_level_3_atlas_quarter",

    "vfx_unyielding_power_curl_short_atlas_quarter",
]);

/**
 * Effects only one creature plays. They used to sit in the core bundle, so every page (the app front page
 * included) fetched 8.7 MB of them. Each creature on the board now requests its own as soon as it is shown,
 * with its animation sheets, so they are decoded during placement, before any of them can play.
 */
const CREATURE_EFFECT_ASSET_KEYS: Readonly<Record<string, readonly string[]>> = {
    Angel: ["vfx_angel_resurrection_pop_atlas"],
    Behemoth: ["vfx_battle_roar_short_atlas"],
    "Black Dragon": ["black_dragon_fire_breath_v1", "black_dragon_breath_smoke_v4"],
    Champion: ["champion_lab_plume"],
    Cyclops: ["cyclops_lab_idle_fullbody_v4_atlas", "cyclops_lab_boulder"],
    Medusa: ["vfx_petrifying_gaze_pop_atlas"],
    Scavenger: ["vfx_backstab_pop_atlas"],
    Trent: ["trent_vine_continuous"],
    "Tsar Cannon": ["tsar_cannon_lab_bronze_base_v14", "tsar_cannon_lab_barrel_relief_v5"],
    Unicorn: ["unicorn_mystic_horn_atlas", "unicorn_mystic_eye", "unicorn_lab_dust_atlas"],
    Zena: ["zena_chakram_v14", "zena_chakram_sparks_v16", "zena_chakram_burst_v17"],
};
const CREATURE_EFFECT_ASSETS = new Set(Object.values(CREATURE_EFFECT_ASSET_KEYS).flat());

/** The effects only this creature plays; its board unit requests them when it is first shown. */
export function creatureEffectAssetKeys(unitName: string): readonly string[] {
    return CREATURE_EFFECT_ASSET_KEYS[unitName] ?? [];
}

/** Large optional battle art loaded and released by its owning surface only when first needed. */
export function isLazyCombatEffectAssetKey(key: string): boolean {
    return LAZY_COMBAT_EFFECT_ASSETS.has(key) || CREATURE_EFFECT_ASSETS.has(key);
}

const LAZY_ROSTER_TYPE_ASSETS = new Set([
    "pick_attack_magic_silver",
    "pick_attack_melee_silver",
    "pick_attack_ranged_silver",
    "pick_movement_fly_silver",
    "pick_movement_walk_silver",
]);

export function isLazyRosterAssetKey(key: string): boolean {
    return (
        key === "units_overlay_toggle_square_v1" ||
        key.endsWith("_pick_sandbox_x2") ||
        key.includes("_portrait_bg_") ||
        LAZY_ROSTER_TYPE_ASSETS.has(key)
    );
}

// Ability-only cards from common/configuration/abilities.json. The eleven names that also exist as
// castable spells deliberately stay out of this set because the synchronous Pixi spellbook uses them.
// A newly-added ability is safe by default: it remains in core until its icon is explicitly classified.
const LAZY_ABILITY_ASSETS = new Set([
    "ember_covenant_blessing_256",
    "double_punch_256",
    "backstab_256",
    "handyman_256",
    "double_shot_256",
    "double_throw_256",
    "crafted_double_shot_256",
    "crafted_double_punch_256",
    "crafted_frozen_bow_256",
    "crafted_frozen_sword_256",
    "blacksmith_tools_256",
    "enchants_256",
    "shadow_touch_256",
    "one_in_the_field_256",
    "endless_quiver_256",
    "sniper_256",
    "leather_armor_256",
    "limited_supply_256",
    "enchanted_skin_256",
    "undead_256",
    "lightning_spin_256",
    "fire_breath_256",
    "fire_element_256",
    "fire_shield_256",
    "water_element_256",
    "earth_element_256",
    "piercing_spear_256",
    "boost_health_256",
    "stun_256",
    "blindness_256",
    "heavy_armor_256",
    "no_melee_256",
    "sharpened_weapons_aura_256",
    "range_null_field_aura_256",
    "luck_aura_256",
    "arrows_wingshield_aura_256",
    "rallying_volley_blessing_256",
    "angelic_host_256",
    "ai_driven_256",
    "magic_shield_256",
    "boar_saliva_256",
    "dodge_256",
    "small_specie_256",
    "bitter_experience_256",
    "absorb_penalties_aura_256",
    "spit_ball_256",
    "sylvan_focus_aura_256",
    "guiding_winds_aura_256",
    "venom_cloud_aura_256",
    "hamstring_256",
    "petrifying_gaze_256",
    "wardguard_256",
    "large_caliber_256",
    "triumphant_roar_256",
    "area_throw_256",
    "chakram_256",
    "through_shot_256",
    "sky_runner_256",
    "lucky_strike_256",
    "in_its_own_world_256",
    "basic_tome_of_battle_magic_256",
    "forest_spellbook_256",
    "tome_of_might_256",
    "book_of_healing_256",
    "book_of_chaos_256",
    "book_of_nightmares_256",
    "time_denial_256",
    "tome_of_elements_256",
    "magic_reflection_256",
    "unyielding_power_256",
    "shatter_armor_256",
    "rapid_charge_256",
    "wolf_trail_aura_256",
    "penetrating_bite_256",
    "pegasus_might_aura_256",
    "pegasus_light_256",
    "paralysis_256",
    "deep_wounds_level_0_256",
    "deep_wounds_level_1_256",
    "deep_wounds_level_2_256",
    "deep_wounds_level_3_256",
    "madness_256",
    "blind_fury_256",
    "mechanism_256",
    "aggr_256",
    "skewer_strike_256",
    "war_anger_aura_256",
    "chain_lightning_256",
    "wind_element_256",
    "tie_up_the_horses_aura_256",
    "crusade_256",
    "disguise_aura_256",
    "devour_essence_256",
    "dense_flesh_256",
    "flesh_shield_aura_256",
    "stun_aura_256",
    "web_aura_256",
    "infest_256",
    "predatory_assimilation_256",
    "warding_mane_aura_256",
    "terrifying_gaze_256",
    "borrowed_grace_256",
    "absolving_arrow_256",
]);

/** Passive ability cards are URL-driven in React; Pixi needs one only for the rare matching combat VFX. */
export function isLazyAbilityAssetKey(key: string): boolean {
    return LAZY_ABILITY_ASSETS.has(key);
}

// Spell/status cards from common/configuration/spells.json. React surfaces already render these from
// their URLs; Pixi asks for only the spells owned by units in the current scene and refreshes an open
// spellbook when each requested icon arrives. Keep this explicit so new spells remain core by default.
const LAZY_SPELL_ASSETS = new Set([
    // Runtime effect pops use the same scene-leased resolver as spell cards. These four icons are not
    // present on every roster and should not stay decoded for an entire fight that never applies them.
    "break_256",
    "deep_wounds_256",
    "freeze_256",
    "poison_256",
    // Spellbook furniture is requested only when a unit's book is opened. Keeping it in this family
    // lets a closed book retain neither its cards nor its decorative cell/stack textures.
    "spell_cell_260",
    "spell_cast_wax_seal_blank_v1",
    "spell_inner_frame_linework_v2",
    "spell_stack_fill_green_variant2",
    "spell_stack_fill_red_variant2",
    "spell_stack_rail_variant2",
    "morale_256",
    "dismorale_256",
    "dulling_defense_256",
    "miner_256",
    "wild_regeneration_256",
    "wind_flow_256",
    "vine_throw_256",
    "battle_roar_256",
    "castling_256",
    "resurrection_256",
    "armor_augment_256",
    "might_augment_256",
    "empower_augment_256",
    "sniper_augment_256",
    "movement_augment_256",
    "veteran_helm_256",
    "keen_blade_256",
    "iron_plate_256",
    "swift_boots_256",
    "winged_boots_256",
    "angelic_host_blessing_256",
    "arcane_ward_blessing_256",
    "arrows_wingshield_blessing_256",
    "warding_mane_blessing_256",
    "cursed_ward_256",
    "hunters_longbow_256",
    "amulet_of_resolve_256",
    "warlords_edge_256",
    "titan_plate_256",
    "clover_of_fortune_256",
    "crown_of_command_256",
    "pendant_of_vitality_256",
    "berserkers_bond_256",
    "dual_strike_charm_256",
    "wounding_charm_256",
    "broken_aegis_256",
    "holy_cross_256",
    "giants_maul_256",
    "farsight_quiver_256",
    "tome_of_amplification_256",
    "rime_charm_256",
    "lava_striders_256",
    "craft_256",
    "armor_rune_256",
    "weapon_rune_256",
    "made_of_fire_256",
    "water_shield_256",
    "visible_256",
    "hidden_256",
    "mages_ring_256",
    "archmages_ring_256",
    "aegis_of_the_arcane_256",
    "quiver_of_echoes_256",
    "gravechain_256",
    "gravebound_256",
    "last_fuse_256",
    "heal_256",
    "spiritual_armor_256",
    "blessing_256",
    "helping_hand_256",
    "courage_256",
    "mass_heal_256",
    "summon_wolves_256",
    "whirlpool_256",
    "lightning_strike_256",
    "ring_of_fire_256",
    "meteor_shower_256",
    "riot_256",
    "empower_256",
    "mass_riot_256",
    "magic_mirror_256",
    "mass_magic_mirror_256",
    "smoke_256",
    "fireforged_sword_256",
    "misfortune_256",
    "fire_wall_256",
    "fire_strike_256",
    "fireball_256",
    "meteorite_256",
    "curse_256",
    "sadness_256",
    "quagmire_256",
    "hamstrung_256",
    "weakening_beam_256",
    "weakness_256",
    "rangebane_256",
    "cowardice_256",
    // Chaos variants selected directly instead of SpellHelper's generic key in the authored spellbook.
    "fire_strike_chaos_256_v1",
    "meteorite_chaos_256_v1",
]);

/** Spell and status cards are decoded only when a unit or combat effect requests the exact icon. */
export function isLazySpellAssetKey(key: string): boolean {
    return LAZY_SPELL_ASSETS.has(key);
}

/** True only for assets that PixiTextureLoader places in its blocking core bundle. */
export function isCoreTextureAssetKey(key: string): boolean {
    return (
        !isUnitAnimationAtlasKey(key) &&
        !isNamedUnitStateSheetKey(key) &&
        !isDeferredReactUiAssetKey(key) &&
        !isDeferredEnvironmentAssetKey(key) &&
        !isDeferredPlacementAssetKey(key) &&
        !isDeferredLegacyCreatureAssetKey(key) &&
        !isDeferredUnitCardAssetKey(key) &&
        !isTransientLoadingScreenAssetKey(key) &&
        !isLazyBattlefieldCreatureAssetKey(key) &&
        !isLazyProjectileAssetKey(key) &&
        !isLazyCombatEffectAssetKey(key) &&
        !isLazyRosterAssetKey(key) &&
        !isLazyAbilityAssetKey(key) &&
        !isLazySpellAssetKey(key)
    );
}

/** Authoring/superseded exports that no production path can request, even lazily. */
export function isProductionOmittedAssetKey(key: string): boolean {
    if (
        shouldPreloadUnitAnimationAtlas(key, false) ||
        /^(?:arbalester_idle|abomination_lab_idle)_page_\d{2}_atlas$/.test(key)
    )
        return false;
    if (/^vfx_thunderbird_chain_(arc|impact)_atlas(?:_quarter)?$/.test(key)) return true;
    if (key === "gargantuan_walk_source_comparison") return true;
    if (/^mantis_lab_(?:walk|idle|hit|death|melee_attack(?:_up|_down)?)_atlas(?:_quarter)?$/.test(key)) return true;
    if (CREATURE_PORTRAIT_ASSET_KEYS.has(key)) return false;
    return (
        isRedundantFullResolutionUnitAtlasKey(key) ||
        (isDeferredPlacementAssetKey(key) && !isLivePlacementAssetKey(key)) ||
        isDeferredLegacyCreatureAssetKey(key)
    );
}

const approvedEnvironmentKeys = new Set(battlefieldEnvironmentAssets.map((asset) => asset.key));
