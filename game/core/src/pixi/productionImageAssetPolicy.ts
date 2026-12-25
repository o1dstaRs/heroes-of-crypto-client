import { isRetiredCreatureThumbnail } from "./retiredCreatureThumbnails";
import shotTrajectoryAssets from "./shotTrajectoryAssets.json";
import battlefieldEnvironmentAssets from "../animations/battlefieldEnvironmentAssets.json";
import { CREATURE_PORTRAIT_ASSET_KEYS } from "./creaturePortraitAssetKeys";
import { isDeferredEnvironmentAssetKey } from "./imageAssetTiers";
import { CREATURE_SPRITE_ANIMATION_SETTINGS, shouldPreloadUnitAnimationAtlas } from "./creatureAnimationSettings";
import { isUnitAnimationAtlasKey } from "./unitAtlasKeys";

/**
 * Environment atlases that production requests lazily. Other deferred environment files are editor
 * experiments or superseded variants: keeping URL entries for them makes Vite copy every multi-megabyte
 * source into a release even though no production path can request one.
 */
const LIVE_PRODUCTION_ENVIRONMENT_ASSETS = new Set([
    ...battlefieldEnvironmentAssets.map((asset) => asset.key),
    "ambient_fire_left_furnace_atlas",
    "cemetery_obstacles_9x_256",
    "cemetery_obstacles_9x_256_hp",
    "lava_center_anim_atlas",
    "fire_pit_center_clean_fire_v2_512",
    "fire_pit_grate_foreground_static_v7_512",
    "fire_pit_variant_1_low_front_fire_overlay_seamless_v2_64_atlas_half",
    "ambient_fire_video_torch_left_natural_v4_64_atlas",
    "ambient_fire_video_torch_right_natural_v4_64_atlas",
    "lava_256",
    "lava_frozen_256",
    "mountain_432_412",
    "water_256",
    "water_dry_256",
]);

const UNUSED_PRODUCTION_LEGACY_UI_ASSETS = new Set([
    "combat_toolbar_button",
    "combat_toolbar_hourglass",
    "combat_toolbar_panel",
    "deployment_perimeter_spectral_fire",
    "deployment_perimeter_spectral_fire_red",
    "book_1024",
    "book_1024_pre",
    "book_1024_previous",
    "ui_banner_green_soft_wide",
    "ui_banner_red_soft_wide",
    "ui_more_time_button_forged_exact",
    "ui_selected_creature_frame_1_9slice_v1",
    "ui_sidebar_bg_left_emberstone",
    "ui_sidebar_bg_left_emberstone_mirrored",
    "ui_sidebar_bg_right_runic",
    "ui_start_button_plate_gray_50",
    "stat_shot_range_gold_v2",
]);

/** Exact orphaned/source exports with no selector or direct runtime consumer. */
const UNUSED_PRODUCTION_ASSETS = new Set([
    // Superseded versions left in the core bundle, so every page (the app front page included) fetched
    // them: 7.9 MB with no reader (2026-11-21 audit of the core bundle).
    "abomination_idle_open_hand_v1",
    "active_turn_ancient_runes_ring_oval_v1",
    "active_turn_ancient_runes_ring_v1",
    "active_turn_ancient_runes_ring_v2",
    "active_turn_ancient_runes_ring_v3",
    "arcane_ward_aura_256",
    "cyclops_lab_idle_fullbody_v2_atlas",
    "cyclops_lab_idle_fullbody_v3_atlas",
    "cyclops_lab_idle_layers_atlas",
    "deep_wounds_level_1_cuts_v1_1024",
    "deep_wounds_level_1_cuts_v1_256",
    "deep_wounds_level_1_cuts_v2_1024",
    "deep_wounds_level_1_cuts_v2_256",
    "deep_wounds_level_2_cuts_v1_1024",
    "deep_wounds_level_2_cuts_v1_256",
    "deep_wounds_level_2_cuts_v2_1024",
    "deep_wounds_level_2_cuts_v2_256",
    "deep_wounds_level_3_cuts_v1_1024",
    "deep_wounds_level_3_cuts_v1_256",
    "deep_wounds_level_3_cuts_v2_1024",
    "deep_wounds_level_3_cuts_v2_256",
    "immobilized_boot_forged",
    "tombstone_tiles_64_atlas",
    "trent_vine_growth_512",
    "tsar_cannon_lab_chassis_v9",
    "tsar_cannon_lab_idle_base_v5",
    "tsar_cannon_lab_iron_ball_v18",
    "tsar_cannon_lab_round_base_v12",
    "tsar_cannon_lab_wheel_v9",
    "vfx_griffin_question_bow_aura_v1",
    "vfx_griffin_question_bow_aura_v2",
    "vfx_griffin_question_bow_aura_v3",
    "zena_chakram_sparks_v15",
    // Effect sizes nothing loads, also in the core bundle: 3.2 MB. The Abomination hand aura lost its
    // renderer in 85980917; Battle Roar and Unyielding Power play only their short full-size atlas, and
    // the other pops load only their full-size (Angel Resurrection: full) atlas.
    "vfx_abomination_hand_aura_atlas",
    "vfx_abomination_hand_aura_atlas_half",
    "vfx_abomination_hand_aura_atlas_quarter",
    "vfx_angel_resurrection_pop_atlas_half",
    "vfx_angel_resurrection_pop_atlas_quarter",
    "vfx_backstab_pop_atlas_quarter",
    "vfx_battle_roar_long_atlas",
    "vfx_battle_roar_long_atlas_quarter",
    "vfx_battle_roar_short_atlas_quarter",
    "vfx_magic_reflection_pop_atlas_quarter",
    "vfx_petrifying_gaze_pop_atlas_quarter",
    // The painted vortex; Whirlpool is a water shader now (sandbox/WhirlpoolShaders.ts).
    "vfx_whirlpool_swirl_atlas",
    "vfx_unyielding_power_curl_long_atlas",
    "vfx_unyielding_power_curl_long_atlas_quarter",
    "accept_text",
    "ambient_fire_right_brazier_atlas",
    "banner_green",
    "banner_border_round_c",
    "banner_red",
    "banner_riveted_ornaments",
    "deployment_frame_reference_green",
    "deployment_frame_reference_red",
    "deployment_grid_glow_master_16x6",
    "combat_damage_magic_icon_v1",
    "combat_damage_melee_icon_v1",
    "combat_damage_ranged_icon_v1",
    "combat_heart_arrow_icon_v1",
    "combat_heart_icon_v1",
    "chaos_128",
    "cursor_interactive",
    "damage",
    "damage_icon",
    "death_128",
    "death_locked_128",
    "fight_log_scrollbar_rail_gothic_v1",
    "healer_512_head_turn_v2",
    "label_level_1",
    "label_level_1 (1)",
    "label_level_2",
    "label_level_3",
    "label_level_4",
    "life_128",
    "might_128",
    "nature_128",
    "nature_mage_male_1_128",
    "nature_mage_male_1_512",
    "nature_mage_male_2_128",
    "nature_mage_male_2_512",
    "nature_mage_male_3_128",
    "nature_mage_male_3_512",
    "orc_model_full",
    "order_128",
    "panel_toggle_medallion",
    "perk_blind_fury",
    "perk_scout",
    "perk_spymaster",
    "spell_cast_scroll_plain_v1",
    "spell_cast_scroll_variant2",
    "spell_corner_chaos_a",
    "spell_corner_life_b",
    "spell_corner_nature_b",
    "skull",
    "skull_white",
    "split_text",
    "stack_green",
    "stack_red",
    // Spell names are live Pixi text now. These source strips and unused frame/badge alternatives have
    // no selector or dynamic key path, so production should not copy or decode them.
    "dismorale_font",
    "heal_font",
    "riot_font",
    "sadness_font",
    "visible_font",
    "weapon_rune_font",
    "wild_regeneration_font",
    "wind_flow_font",
    "spell_inner_frame_option4",
    "spell_scroll_badge",
    // Retired effect art with no matching current spell, ability, effect, or aura configuration.
    "fire_vulnerability_256",
    "made_of_bones_256",
    "poison_cloud_aura_256",
    "serene_mind_256",
    "taxpayer_256",
    "vfx_unyielding_power_long_atlas",
    "vfx_unyielding_power_long_atlas_half",
    "vfx_unyielding_power_long_atlas_quarter",
    "vfx_unyielding_power_short_atlas",
    "vfx_unyielding_power_short_atlas_half",
    "vfx_unyielding_power_short_atlas_quarter",
    "spider_512",
    "stun_status_gold",
    "tombstone_tiles_256_atlas",
    "x_mark_1_512",
]);

const LIVE_PRODUCTION_VERSIONED_UI_ASSETS = new Set([
    // Ranked/sandbox battle results.
    "fight_results_burnished_bronze_panel_background_v1",
    "fight_results_moonlit_castle_background",
    "fight_results_moonlit_fire_overlay_v9",
    "fight_results_trophy_v1",
    // Current draft room plus the two portrait-editor backdrops.
    "pick_phase_ember_background_v2",
    "pick_phase_heroic_hearth_tavern_background_v10",
    "pick_phase_obsidian_background",
    "pick_phase_watched_eye",
    // Current battlefield range/trajectory treatment.
    "range_target_arrow_v7_gold_wide_crisp",
    "shot_range_corner_aaa_v1",
    "shot_range_corner_aaa_v4_green",
    "shot_range_corner_aaa_v4_red",
    ...shotTrajectoryAssets.map((asset) => asset.key),
    // Current social dock and both responsive Up Next surfaces.
    "ui_social_friends_redrawn_complete_frame_v2",
    "ui_social_notifications_redrawn_complete_frame_v2",
    "ui_social_predictions_redrawn_complete_frame_v2",
    "ui_social_system_menu_redrawn_complete_frame_v3",
    "ui_up_next_smoky_chains_bg_85pct_v5",
    "ui_up_next_smoky_chains_bg_wide_73pct_v4",
    // Current creature-card environments.
    "chaos_portrait_bg_obsidian_fissure_corner_fire_v1",
    "life_portrait_bg_golden_dawn_four_corner_haze_v1",
    "might_portrait_bg_blood_claw_strong_red_corners_v1",
    "nature_portrait_bg_xray_leaf_corner_glow_v2_soft",
    // The live faction portrait motion pulses these masks over the matching environment plates.
    "chaos_portrait_bg_emissive_glow_v1",
    "life_portrait_bg_emissive_glow_v1",
    "might_portrait_bg_emissive_glow_v1",
    "nature_portrait_bg_emissive_glow_v1",
    // Current map-selection thumbnails.
    "map_badge_barrels_frameless_v2",
    "map_badge_lava_frameless_v2",
    "map_badge_normal_4x4_actual_style_v4",
]);

const RETIRED_VERSIONED_UI_PREFIXES = [
    "fight_results_",
    "pick_phase_",
    "range_target_",
    "shot_range_",
    "shot_trajectory_",
    "ui_social_",
    "ui_up_next_",
    "chaos_portrait_bg_",
    "life_portrait_bg_",
    "might_portrait_bg_",
    "nature_portrait_bg_",
    "map_badge_",
];

// Creature animation is an explicit compile-time art-direction switch. While it is off, the battlefield
// resolves approved static cutouts and the loader permits only Peasant's separately approved walk. Orc's
// idle quarter-sheet remains live in the React sidebar (Orc is the one legacy portrait that still uses it).
const LIVE_UNIT_ATLASES_WHILE_ANIMATION_IS_DISABLED = new Set(["orc_idle_atlas_quarter", "peasant_walk_atlas_quarter"]);

/** Animation sheets that no compiled production path can request under the current art-direction switch. */
export function isProductionOmittedDisabledUnitAnimationAssetKey(key: string): boolean {
    if (/^(?:arbalester_idle|abomination_lab_idle)_page_\d{2}_atlas$/.test(key)) return false;
    if (CREATURE_PORTRAIT_ASSET_KEYS.has(key)) return false;
    if (CREATURE_SPRITE_ANIMATION_SETTINGS.enabled || !isUnitAnimationAtlasKey(key)) return false;
    return !shouldPreloadUnitAnimationAtlas(key, false) && !LIVE_UNIT_ATLASES_WHILE_ANIMATION_IS_DISABLED.has(key);
}

export function isProductionOmittedEnvironmentAssetKey(key: string): boolean {
    if (key.startsWith("fire_pit_")) return !LIVE_PRODUCTION_ENVIRONMENT_ASSETS.has(key);
    return isDeferredEnvironmentAssetKey(key) && !LIVE_PRODUCTION_ENVIRONMENT_ASSETS.has(key);
}

export function isProductionOmittedUnreferencedAssetKey(key: string): boolean {
    if (CREATURE_PORTRAIT_ASSET_KEYS.has(key)) return false;
    // Front-facing portrait previews lost their only selector when the main portraits were restored
    // (b96e927d). Left in the map they fell into the core bundle: every fight fetched all 112 (33 MB,
    // 1140x1536 each) for no consumer. They stay on Drive with the rest of the authoring history.
    if (key.startsWith("portrait_aaa_front_")) return true;
    return isRetiredCreatureThumbnail(key) || UNUSED_PRODUCTION_ASSETS.has(key);
}

/** Retired UI exports with no runtime consumer; their current replacements use distinct keys. */
export function isProductionOmittedLegacyUiAssetKey(key: string): boolean {
    if (CREATURE_PORTRAIT_ASSET_KEYS.has(key)) return false;
    if (UNUSED_PRODUCTION_LEGACY_UI_ASSETS.has(key)) return true;
    // Approved full-body portrait sources are protected above: their close-up crop cannot be reused
    // on a _512 fallback. Omit only the remaining, unused authoring exports from this family.
    if (key.endsWith("_portrait_full")) return true;
    // These named UI families were superseded by the generated `*_left_screen_x2` portraits or other
    // current replacements. They remain in Drive for comparison/editing but have no production selector.
    if (
        key.startsWith("left_sidebar_") ||
        key.startsWith("pick_l2_legacy_") ||
        key.startsWith("pick_bundle_") ||
        key.startsWith("sidebar_") ||
        /^stat_.*_(?:gold_v1|silver_v1)$/.test(key)
    ) {
        return true;
    }
    return (
        RETIRED_VERSIONED_UI_PREFIXES.some((prefix) => key.startsWith(prefix)) &&
        !LIVE_PRODUCTION_VERSIONED_UI_ASSETS.has(key)
    );
}
