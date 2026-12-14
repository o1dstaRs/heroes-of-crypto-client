import type { PlayAim, OpponentAim } from "../api/play_protocol";
import type { CyclopsImpactMode } from "../scenes/sandbox/CyclopsFracturePhysics";
import type { FireSpellRenderMode } from "../settings/fireSpellTiming";
// game/core/src/pixi/PixiScene.ts
import { Assets, Texture } from "pixi.js";
import { Signal } from "typed-signals";
import {
    HoCConfig,
    HoCLib,
    HoCMath,
    Augment,
    IAuraOnMap,
    UnitProperties,
    IDamageStatistic,
    IVisibleDamage,
    AttackVals,
    MovementVals,
    TeamType,
    FactionType,
    FactionVals,
    AttackType,
    GridType,
    SynergyWithLevel,
    AbilityHelper,
    HoCConstants,
    Artifact,
    GridSettings,
    type GameAction,
    type GameEvent,
    SpellElement,
} from "@heroesofcrypto/common";
import type {
    AuthoritativeGameSnapshot,
    SceneGameActionTransport,
    SceneGameActionTransportResult,
} from "../game_action_transport";
import { getAbilityDisplayMetadata } from "../abilityDisplay";
import type { SandboxReplay, SandboxReplayPlaybackOptions } from "../replay/sandbox_replay";

import {
    ISpellEffectSummary,
    IVisibleButton,
    IVisibleImpact,
    IVisibleOverallImpact,
    IVisibleState,
    VisibleButtonState,
    type TargetingCursor,
    type BattlefieldCursor,
} from "../scenes/VisibleState";
import { EDGES_SIZE, MAX_FPS } from "../statics";
import { HotKey } from "../utils/hotkeys";
import { SceneLog } from "../scenes/SceneLog";
import { SceneSettings } from "../scenes/SceneSettings";
import { PixiApp } from "./PixiApp";
import { PixiDrawer } from "./PixiDrawer";
import { SimplePhysicsManager } from "./SimplePhysicsManager";
import { PreloadedPixiTextures } from "./PixiTextureLoader";
import { boardFitHeight, boardFitWidth } from "./boardFit";
import { releaseBoardMirror } from "./boardMirror";
import {
    isLazyBattlefieldCreatureAssetKey,
    isLazyAbilityAssetKey,
    isLazyCombatEffectAssetKey,
    isLazyMapTextureAssetKey,
    isDeferredEnvironmentAssetKey,
    isLazySpellAssetKey,
    isLazyRosterAssetKey,
    isDeferredUnitCardAssetKey,
} from "./imageAssetTiers";
import { isUnitAnimationAtlasKey } from "./unitAtlasKeys";
import { isNamedUnitStateSheetKey } from "./unitStateSheetKeys";
import {
    boardFirstTextureLoads,
    boardImageRetryDelayMs,
    isBoardImageTextureKey,
    type TextureLoadOptions,
} from "./boardFirstTextureLoads";
import { images as rawImageUrls } from "../imageAssets";
import { UnitsOverlay } from "../scenes/UnitsOverlay";
import type { PremiumTurnPreview } from "../api/premium_client";
import { destroyContainerChildren, destroyContainerFilters } from "./filterLifecycle";
import { StatusApplicationOrder } from "./statusApplicationOrder";

export { registerScene } from "./sceneRegistry";

/** Co-op sandbox setup picks that are not GameActions: a free artifact, or the shared board. */
export type SandboxSetupPick =
    { kind: "artifact"; team: TeamType; tier: number; artifactId: number } | { kind: "grid_type"; gridType: GridType };

export interface AuthoritativeSnapshotOptions {
    /**
     * Set when the caller already animated+applied this snapshot's board changes
     * (e.g. by playing the matching authoritative action record). The scene should
     * then skip its destructive full rebuild (which would restart unit animations)
     * and only reconcile lightweight state (turn queue, visible state).
     */
    skipBoardRebuild?: boolean;
    /**
     * Force a full destructive board rebuild from this snapshot even if the board signature is
     * unchanged or an action animation is mid-flight. Used to self-heal a client/server desync after
     * an action is rejected (e.g. unit_not_found from targeting a unit the server already removed):
     * the client view disagrees with the server, so trust the server snapshot unconditionally.
     */
    forceBoardRebuild?: boolean;
}

const STEPS_BETWEEN_MOUSE_ACTIONS_MIN = 2;
const lazyTextureLoads = new Map<string, Promise<Texture>>();
const lazyTextureLeaseCounts = new Map<string, number>();
// Board images whose last download failed: how many times in a row, and when to ask again.
const boardImageRetries = new Map<string, { failures: number; retryAt: number }>();

/** Minimal shape of objects your scene selects / manipulates. */
export interface BodyLike {
    GetUserData: <T = unknown>() => T | undefined;
}

/** If you later model a drag/constraint, replace this with a real type. */
export type MouseJointLike = object | null;

export interface PixiSceneContext {
    pixiApp: PixiApp;
    textures: PreloadedPixiTextures;
    gridSettings: GridSettings;
    onHasStarted: Signal<(started: boolean) => void>;
    gameActionTransport?: SceneGameActionTransport;
}

export interface SceneConstructor {
    new (context: PixiSceneContext): PixiScene;
}

export interface SceneEntry {
    group: string;
    name: string;
    SceneClass: SceneConstructor;
}

export type CreatureAnimationLabSpell =
    "Lightning Strike" | "Whirlpool" | "Ring of Fire" | "Fireball" | "Smoke" | "Meteor Shower" | "Fire Wall";

export type CreatureAnimationLabState =
    | "water_shield_break"
    | "dodge"
    | "small_specie"
    | "backstab"
    | `beholder_debuff_${"all" | "curse" | "sadness" | "quagmire" | "weakening_beam" | "weakness" | "rangebane" | "cowardice"}${"" | "_no_damage" | "_losses"}`
    | "idle"
    | "attack_up"
    | "attack_down"
    | "attack"
    | "melee_attack"
    | "melee_attack_up"
    | "melee_attack_down"
    | "cast"
    | "predatory_assimilation"
    | "infest_hatch"
    | "infest_hatch_queen"
    | "battle_roar_short"
    | "battle_roar_long"
    | "stun"
    | "flag_stun"
    | "paralysis"
    | "boar_saliva"
    | "penetrating_bite"
    | "piercing_spear"
    | "petrifying_gaze"
    | "aggr"
    | "terrifying_gaze"
    | "wild_regeneration_engine"
    | "wild_regeneration"
    | "shadow_touch"
    | "devour_essence"
    | "ai_brain"
    | "unyielding_power"
    | "crusade"
    | "magic_reflection"
    | "enchanted_skin"
    | "made_of_fire"
    | "unicorn_retaliation"
    | "unicorn_blindness"
    | "borrowed_grace"
    | "absolving_arrow"
    | "empower"
    | "dulling_defense"
    | "hamstring"
    | "bitter_experience"
    | "lucky_strike"
    | "shatter_armor"
    | "leather_armor"
    | "blind_fury"
    | "miner"
    | "madness"
    | "ogre_riot"
    | "blacksmith_double_punch"
    | "blacksmith_double_shot"
    | "blacksmith_frozen_sword"
    | "blacksmith_frozen_bow"
    | "blacksmith_craft"
    | "blacksmith_armor"
    | "blacksmith_weapon"
    | "mage_misfortune"
    | "mage_fireforged"
    | "life_blessing"
    | "life_spiritual_armor"
    | "satyr_courage"
    | "wind_flow"
    | "satyr_helping_hand"
    | "ogre_magic_mirror"
    | "common_lucky"
    | "multi_attack"
    | "common_miss"
    | "common_resist"
    | "common_heal"
    | "single_heal"
    | "common_absorb"
    | "angel_resurrection"
    | "deep_wounds_1"
    | "deep_wounds_2"
    | "deep_wounds_3"
    | "hit"
    | "death";

export interface CreatureAnimationLabResult {
    ok: boolean;
    message: string;
}

export type SceneGroup = "Heroes";

// Artifact buffs are applied as named "System" spells (e.g. "Veteran Helm"), but their icon lives under the
// artifact image key (artifact_t{tier}_<slug>_256), not the generic "<name>_256" that abilityToTextureName
// produces — so without this map the left-sidebar buff/debuff icons for artifacts render blank.
const ARTIFACT_BUFF_TEXTURE: Record<string, string> = (() => {
    const map: Record<string, string> = {};
    for (const artifact of [...Artifact.TIER1_ARTIFACT_LIST, ...Artifact.TIER2_ARTIFACT_LIST]) {
        if (artifact.buffName) {
            map[artifact.buffName] = artifact.imageKey;
        }
    }
    // This buff grants Deep Wounds Level 1; show its one-cut icon on affected creatures.
    map["Wounding Charm"] = AbilityHelper.abilityToTextureName("Deep Wounds Level 1");
    return map;
})();

/**
 * The icon of an applied buff or debuff, wherever it is drawn (left sidebar tiles and the pop over the unit),
 * so both find the same art: artifacts by their artifact key, renamed blessings by their original aura art.
 */
export const buffDebuffTextureName = (name: string): string =>
    ARTIFACT_BUFF_TEXTURE[name] ?? AbilityHelper.abilityToTextureName(name);

/**
 * The Angel's own passives already show as ability cards, so the beneficiary marker it also receives from them
 * is pure duplication on that one unit — hide it there and nowhere else.
 */
const SELF_REDUNDANT_BENEFICIARY_BUFFS: ReadonlySet<string> = new Set([
    "Angelic Host Blessing",
    "Arrows Wingshield Blessing",
]);

export const shouldDisplayAppliedBuff = (buffName: string, activeAbilityNames: readonly string[]): boolean =>
    !SELF_REDUNDANT_BENEFICIARY_BUFFS.has(buffName) || !activeAbilityNames.includes(buffName);

export abstract class PixiScene {
    private sc_sceneStarted = false;
    private sc_destroyed = false;
    private readonly sc_sceneTimeouts = new Map<ReturnType<typeof globalThis.setTimeout>, (() => void) | undefined>();
    private readonly sc_viewportSize = { width: 0, height: 0 };
    private readonly sc_lazyTextureUrls = new Map<string, string>();
    private readonly sc_pendingLazyTextureKeys = new Set<string>();
    public readonly sc_debugLines: Array<[string, string]> = [];
    public readonly sc_statisticLines: Array<[string, string]> = [];
    public readonly sc_sceneLog = new SceneLog();
    /** A sentence the player must see for a click that did nothing. The view copies it into the error banner. */
    /** Pending hits for the seated victim's wipeable screen overlay; consumed once by the manager. */
    public sc_screenBloodImpacts = 0;
    public readonly sc_maxProfile = { step: 0, collide: 0, solve: 0 }; // parity with old UI
    public readonly sc_totalProfile = { step: 0, collide: 0, solve: 0 }; // parity with old UI
    public readonly sc_sceneSettings: SceneSettings;
    public sc_currentActiveShotRange?: { xy: HoCMath.XY; distance: number; verticalDistance?: number };
    public sc_currentActiveAuraRanges: IAuraOnMap[] = [];
    public sc_unitInfoLines: Array<[string, string]> = [];
    public sc_attackDamageSpreadStr = "";
    public sc_attackRangeDamageDivisorStr = "";
    public sc_attackKillSpreadStr = "";
    public sc_hoverInfoArr: string[] = [];
    public sc_hoverUnitNameStr = "";
    public sc_hoveredUnitProperties: UnitProperties | undefined;
    public sc_hoverUnitLevel = 0;
    public sc_hoverUnitMovementType = MovementVals.NO_MOVEMENT;
    public sc_pointCount = 0;
    public sc_mouseTracing = false;
    public sc_calculatingPlacement = true;
    public sc_stepCount: HoCLib.RefNumber = new HoCLib.RefNumber(0);
    public sc_fps = MAX_FPS;
    public sc_selectedBody: BodyLike | undefined;
    public sc_selectedUnitProperties?: Readonly<UnitProperties>;
    public sc_selectedFactionType?: FactionType;
    public sc_selectedAttackType: AttackType = AttackVals.NO_ATTACK;
    public sc_visibleState?: IVisibleState;
    public sc_visibleOverallImpact?: IVisibleOverallImpact;
    private statusApplicationOrder?: StatusApplicationOrder;
    public sc_groundBody: BodyLike | undefined;
    public sc_possibleSynergiesPerTeam: Map<TeamType, SynergyWithLevel[]> = new Map();
    public sc_isSelection = false;
    public sc_hoverAttackIsTargetingObstacle = false;
    public sc_mouseDropStep = 0;
    public sc_mouseDownStep = 0;
    public sc_hoverTextUpdateNeeded = false;
    public sc_visibleStateUpdateNeeded = false;
    public sc_visibleButtonGroup: IVisibleButton[] = [];
    public sc_unitPropertiesUpdateNeeded = false;
    public sc_factionNameUpdateNeeded = false;
    public sc_damageStatsUpdateNeeded = false;
    public sc_possibleSynergiesUpdateNeeded = false;
    public sc_damageForAnimation: IVisibleDamage = {
        amount: 0,
        render: false,
        unitPosition: { x: 0, y: 0 },
        unitIsSmall: true,
    };
    public sc_gridTypeUpdateNeeded = false;
    public sc_moveBlocked = false;
    public sc_augmentChanged = false;
    public sc_artifactChanged = false;
    public sc_buttonGroupUpdated = false;
    protected sc_mouseWorld: HoCMath.XY = { x: 0, y: 0 };
    protected sc_isAnimating = false;
    protected sc_isAIActive = false;
    protected sc_renderSpellBookOverlay = false;
    protected sc_onHasStarted!: Signal<(started: boolean) => void>;
    protected pixiApp!: PixiApp;
    protected textures!: PreloadedPixiTextures;
    protected drawer!: PixiDrawer;
    protected physicsManager!: SimplePhysicsManager;
    protected sc_gameActionTransport?: SceneGameActionTransport;
    protected animating = false;
    protected constructor(sceneSettings: SceneSettings) {
        this.sc_sceneSettings = sceneSettings;
    }
    protected initialize(context: PixiSceneContext) {
        this.pixiApp = context.pixiApp;
        this.textures = context.textures;
        this.sc_onHasStarted = context.onHasStarted;
        this.sc_gameActionTransport = context.gameActionTransport;

        // Physics - initialized here as it doesn't need Grid
        this.physicsManager = new SimplePhysicsManager();
        // Drawer must be initialized by subclass (e.g. Sandbox) after Grid creation
    }
    public setGameActionTransport(transport?: SceneGameActionTransport): void {
        this.sc_gameActionTransport = transport;
    }
    public applyAuthoritativeSnapshot(
        _snapshot: AuthoritativeGameSnapshot,
        _options?: AuthoritativeSnapshotOptions,
    ): void {}
    public applyAuthoritativeVfx(_events: GameEvent[]): void {}
    /** Recompute `sc_visibleState.resultsHeld`; the manager calls this right before publishing the state. */
    public updateResultsHold(): void {}
    public setTeamAiControlled(_team: TeamType, _enabled: boolean): void {}
    public isTeamAiControlled(_team: TeamType): boolean {
        return false;
    }
    public setCreatureAnimationLabEnabled(_enabled: boolean): void {}
    public setCreatureAnimationLabCyclopsImpactMode(_mode: CyclopsImpactMode): void {}
    public setCreatureAnimationLabFireMode(_mode: FireSpellRenderMode): void {}
    public setCreatureAnimationLabRapidCharge(_enabled: boolean): void {}
    public setCreatureAnimationLabSpell(_spell?: CreatureAnimationLabSpell): void {}
    public castCreatureAnimationLabSpell(): CreatureAnimationLabResult {
        return { ok: false, message: "Animation Lab недоступен в этой сцене" };
    }
    public playCreatureAnimationLabState(_state: CreatureAnimationLabState): CreatureAnimationLabResult {
        return { ok: false, message: "Animation Lab недоступен в этой сцене" };
    }
    public moveCreatureAnimationLabSelection(_dx: number, _dy: number): CreatureAnimationLabResult {
        return { ok: false, message: "Animation Lab недоступен в этой сцене" };
    }
    public setLegacyBoardBackground(_enabled: boolean): void {}
    public isLegacyBoardBackground(): boolean {
        return false;
    }
    public setTestBoardBackground(_enabled: boolean): void {}
    public isTestBoardBackground(): boolean {
        return false;
    }
    public setTestBoardNarrowingLevel(_level: number): void {}
    public getTestBoardNarrowingLevel(): number {
        return 1;
    }
    public applyAuthoritativeReplaySnapshot(snapshot: AuthoritativeGameSnapshot): void {
        this.applyAuthoritativeSnapshot(snapshot);
    }
    public playAuthoritativeActionRecord(
        _action: GameAction,
        _events: GameEvent[],
        _stateAfter?: unknown,
        _recordSequence?: number,
    ): Promise<boolean> {
        return Promise.resolve(false);
    }
    public selectAuthoritativeUnit(_unitId: string): void {}
    public setMoveIntentSink(_sink?: (unitId: string | undefined, cell: HoCMath.XY | undefined) => void): void {}
    public setOpponentMoveIntent(_intent?: { unitId: string; cell: HoCMath.XY }): void {}
    public setAimIntentSink(_sink?: (aim: PlayAim | undefined) => void): void {}
    public setOpponentAim(_intent?: OpponentAim): void {}
    public clearLocalAimTarget(): void {}
    public getTargetingCursor(): TargetingCursor | undefined {
        return undefined;
    }
    public getBattlefieldCursor(): BattlefieldCursor {
        return "default";
    }
    public refreshBattlefieldHover(): void {}
    public getTouchConfirmationLabel(_point: HoCMath.XY): string | null {
        return null;
    }
    /**
     * Touch: a one-finger drag that starts at `point` picks up what lies there (a placed stack before the fight). Returns
     * whether it did; otherwise the drag pans the board. The finger then moves it with MouseMove, and endTouchDrag drops it.
     */
    public beginTouchDrag(_point: HoCMath.XY): boolean {
        return false;
    }
    public endTouchDrag(_point: HoCMath.XY): void {}
    public InspectTouchUnit(_point: HoCMath.XY): void {}
    public isTouchInspectionOnly(): boolean {
        return false;
    }
    public getTouchInteractionKey(): string {
        return String(this.sc_isAnimating);
    }
    protected dispatchExternalGameAction(
        action: Parameters<SceneGameActionTransport>[0],
        options?: Parameters<SceneGameActionTransport>[1],
    ): SceneGameActionTransportResult {
        if (!this.sc_gameActionTransport) {
            return { handled: false };
        }
        return this.sc_gameActionTransport(action, options);
    }
    public setupControls() {}
    protected selectedSmallUnit(): boolean {
        const data = this.sc_selectedBody?.GetUserData?.() as { size?: number } | undefined;
        return !!data && data.size === 1;
    }
    protected selectedLargeUnit(): boolean {
        const data = this.sc_selectedBody?.GetUserData?.() as { size?: number } | undefined;
        return !!data && data.size === 2;
    }
    protected abstract verifyButtonsTrigger(): void;
    public abstract propagateAugmentation(teamType: TeamType, augmentType: Augment.AugmentType): boolean;
    public abstract propagateArtifact(teamType: TeamType, tier: number, artifactId: number): boolean;
    public abstract propagateSynergy(
        teamType: TeamType,
        faction: FactionType,
        synergyName: string,
        synergyLevel: number,
    ): boolean;
    public abstract getNumberOfUnitsAvailableForPlacement(teamType: TeamType): number;
    public abstract getNumberOfPlacedUnits(teamType: TeamType): number;
    public abstract propagateButtonClicked(buttonName: string, buttonState: VisibleButtonState): void;
    public getDamageStatisics(): IDamageStatistic[] {
        return [];
    }
    public Deselect(_onlyWhenNotStarted = false, _refreshStats = true) {
        // 🔗 Always clear UnitsOverlay chip selection when we deselect in the scene
        const overlay = this.getUnitsOverlay?.();
        if (overlay && overlay.hasSelection()) {
            // notify = false to avoid calling onUnitSelected(null) → Deselect() recursion
            overlay.clearSelection(false);
        }

        if (this.sc_sceneStarted && _onlyWhenNotStarted) {
            if (this.sc_selectedBody) {
                this.sc_unitInfoLines.length = 0;
                this.sc_selectedUnitProperties = undefined;
                this.sc_visibleOverallImpact = undefined;
            }
            this.sc_renderSpellBookOverlay = false;
            return;
        }

        if (this.sc_selectedBody) {
            this.sc_selectedBody = undefined;
        }
        this.sc_unitInfoLines.length = 0;

        if (_refreshStats) {
            this.sc_selectedUnitProperties = undefined;
            this.sc_visibleOverallImpact = undefined;
            this.sc_unitPropertiesUpdateNeeded = true;
        }

        this.sc_currentActiveShotRange = undefined;
        this.sc_currentActiveAuraRanges = [];
    }
    private retainLazyTexture(key: string, url: string): void {
        if (this.sc_lazyTextureUrls.has(key)) return;
        this.sc_lazyTextureUrls.set(key, url);
        lazyTextureLeaseCounts.set(url, (lazyTextureLeaseCounts.get(url) ?? 0) + 1);
    }
    private releaseLazyTextures(): void {
        const textureRecord = this.textures as unknown as Record<string, Texture | undefined>;
        for (const [key, url] of this.sc_lazyTextureUrls) {
            const remaining = (lazyTextureLeaseCounts.get(url) ?? 1) - 1;
            if (remaining > 0) {
                lazyTextureLeaseCounts.set(url, remaining);
                continue;
            }
            lazyTextureLeaseCounts.delete(url);
            // LoadGame constructs the replacement scene synchronously after destroying this one. Give it
            // the rest of the current task to claim the same creature before evicting the shared texture.
            queueMicrotask(() => {
                if ((lazyTextureLeaseCounts.get(url) ?? 0) > 0) return;
                delete textureRecord[key];
                void Assets.unload(url).catch(() => undefined);
            });
        }
        this.sc_lazyTextureUrls.clear();
    }
    private releaseLateUnclaimedTexture(key: string, url: string): void {
        const textureRecord = this.textures as unknown as Record<string, Texture | undefined>;
        queueMicrotask(() => {
            if (lazyTextureLoads.has(url) || (lazyTextureLeaseCounts.get(url) ?? 0) > 0) return;
            delete textureRecord[key];
            void Assets.unload(url).catch(() => undefined);
        });
    }
    protected texAny = (key: string, options?: TextureLoadOptions): Texture | undefined => {
        if (this.sc_destroyed) return undefined;
        const url = (rawImageUrls as unknown as Record<string, string>)[key];
        const isSceneLeasedTexture =
            isUnitAnimationAtlasKey(key) ||
            isNamedUnitStateSheetKey(key) ||
            isDeferredUnitCardAssetKey(key) ||
            key.startsWith("portrait_aaa_front_") ||
            isLazyRosterAssetKey(key) ||
            isLazyBattlefieldCreatureAssetKey(key) ||
            isLazyCombatEffectAssetKey(key) ||
            isLazyMapTextureAssetKey(key) ||
            isDeferredEnvironmentAssetKey(key) ||
            isLazyAbilityAssetKey(key) ||
            isLazySpellAssetKey(key);
        const preloaded = (this.textures as unknown as Record<string, Texture>)[key];
        if (preloaded && !preloaded.destroyed) {
            if (isSceneLeasedTexture && url) this.retainLazyTexture(key, url);
            return preloaded;
        }
        // Fallback: lazily build the texture straight from the raw image-URL map (the same path
        // UnitChip/Up-Next use successfully). The bundle preload can drop a key when a concurrent
        // WebP decode flakes out — notably unit `_128` board sprites in ranked, which then render
        // as bare team-colour markers. Resolving from the URL recovers them.
        if (!url) {
            return undefined;
        }
        if (Assets.cache.has(url)) {
            const cached = Assets.cache.get<Texture>(url);
            if (cached.destroyed) {
                delete (this.textures as unknown as Record<string, Texture | undefined>)[key];
                void Assets.unload(url).catch(() => undefined);
                return undefined;
            }
            (this.textures as unknown as Record<string, Texture>)[key] = cached;
            if (isSceneLeasedTexture) this.retainLazyTexture(key, url);
            return cached;
        }

        // Large optional families (notably the approved 768px battlefield figures) stay out of the
        // all-assets core bundle. Load the exact requested key once, then repaint live units when it lands.
        // Returning undefined meanwhile lets callers keep their existing static/vector fallback.
        // Visible roster art has its own lane; optional textures still wait for board images.
        let pending = lazyTextureLoads.get(url);
        if (!pending) {
            // A board image that just failed waits out its retry delay instead of being re-requested on every repaint.
            if ((boardImageRetries.get(url)?.retryAt ?? 0) > Date.now()) {
                return undefined;
            }
            pending = boardFirstTextureLoads.load(key, () => Assets.load<Texture>(url), options);
            lazyTextureLoads.set(url, pending);
            void pending.then(
                () => {
                    lazyTextureLoads.delete(url);
                    boardImageRetries.delete(url);
                },
                () => {
                    lazyTextureLoads.delete(url);
                    if (isBoardImageTextureKey(key)) {
                        const failures = (boardImageRetries.get(url)?.failures ?? 0) + 1;
                        boardImageRetries.set(url, {
                            failures,
                            retryAt: Date.now() + boardImageRetryDelayMs(failures),
                        });
                    }
                },
            );
        } else if (options?.priority === "visible") boardFirstTextureLoads.promote(pending, options);
        // Every interested scene gets its own completion observer. This matters when New Battle replaces
        // a scene while its first creature is still decoding: the retired scene drops out, while the new
        // one can claim the shared in-flight request instead of receiving a texture that is immediately
        // unloaded by its predecessor.
        if (!this.sc_pendingLazyTextureKeys.has(key)) {
            this.sc_pendingLazyTextureKeys.add(key);
            void pending.then(
                (texture) => {
                    this.sc_pendingLazyTextureKeys.delete(key);
                    if (this.sc_destroyed) {
                        if (isSceneLeasedTexture) this.releaseLateUnclaimedTexture(key, url);
                        return;
                    }
                    (this.textures as unknown as Record<string, Texture>)[key] = texture;
                    if (isSceneLeasedTexture) this.retainLazyTexture(key, url);
                    this.scheduleSupplementaryTextureRefresh();
                },
                () => {
                    this.sc_pendingLazyTextureKeys.delete(key);
                    // A unit whose board image failed would stay invisible: repaint when the retry is due, so it asks again.
                    if (!this.sc_destroyed && isBoardImageTextureKey(key)) this.scheduleBoardImageRetry(url);
                },
            );
        }
        return undefined;
    };
    protected async waitForTexture(
        key: string,
        options: TextureLoadOptions = { priority: "visible" },
    ): Promise<Texture | undefined> {
        const immediate = this.texAny(key, options);
        if (immediate || this.sc_destroyed) return immediate;

        const url = (rawImageUrls as unknown as Record<string, string>)[key];
        const pending = url ? lazyTextureLoads.get(url) : undefined;
        if (!pending) return undefined;
        try {
            await pending;
        } catch {
            return undefined;
        }
        return this.sc_destroyed ? undefined : this.texAny(key, options);
    }
    public getBaseHotkeys(): HotKey[] {
        return [];
    }
    public getHotkeys(): HotKey[] {
        return [];
    }
    protected abstract selectUnitPreStart(
        team: TeamType,
        isSmallUnit: boolean,
        position: HoCMath.XY,
        rangeShotDistance: number,
        auraRanges: number[],
        auraIsBuff: boolean[],
    ): void;
    public abstract cloneObject(newAmount?: number): boolean;
    public abstract deleteObject(): void;
    public abstract refreshScene(unitData: UnitProperties): void;
    public abstract getGridType(): GridType;
    public MouseDown(_p: HoCMath.XY): void {
        // Treat _p as world coords (caller already converted if needed).
        this.sc_mouseWorld = _p;

        this.sc_mouseTracing = true;

        // Clear previous drag analogue
        if (this.sc_mouseJoint !== null) {
            this.sc_mouseJoint = null;
        }

        if (this.sc_isAnimating) return;

        if (this.sc_renderSpellBookOverlay) {
            this.verifyButtonsTrigger();
            return;
        }

        if (this.sc_stepCount.getValue() - this.sc_mouseDownStep < STEPS_BETWEEN_MOUSE_ACTIONS_MIN) {
            return;
        }
        this.sc_mouseDownStep = this.sc_stepCount.getValue();
        this.verifyButtonsTrigger();
    }
    public CameraChanged(): void {
        // default no-op; scenes can override to reattach overlays, relayout, etc.
    }
    public ShiftKey(_down: boolean): void {
        // default no-op
    }
    public ShiftMouseDown(_p: HoCMath.XY): void {
        if (this.sc_isAnimating) return;

        if (this.sc_stepCount.getValue() - this.sc_mouseDownStep < STEPS_BETWEEN_MOUSE_ACTIONS_MIN) {
            this.sc_mouseDownStep = this.sc_stepCount.getValue();
            return;
        }
        this.sc_mouseDownStep = this.sc_stepCount.getValue();

        // e.g. const hit = this.pixiSceneManager.hitTest(_p.x, _p.y);
        // if (hit) this.setSelectedUnitProperties(hit.GetUserData?.() as UnitProperties);
    }
    protected canShowHoverForActiveUnit(): boolean {
        return true;
    }
    protected hover(): void {}
    public onBackgroundAssetLoad?(progress: number): void;
    public onSupplementaryTexturesLoaded?(): void;
    public MouseUp(): void {
        this.sc_mouseTracing = false;
        this.sc_calculatingPlacement = true;

        if (this.sc_mouseJoint) {
            this.sc_mouseJoint = null;
        }
    }
    protected sc_mouseJoint: MouseJointLike = null;
    public abstract requestTime(team: number): void;
    public rematchLastFight(): boolean {
        return false;
    }
    public getCurrentSandboxReplay(): SandboxReplay | undefined {
        return undefined;
    }
    public canPlayCurrentSandboxReplay(): boolean {
        return false;
    }
    public playSandboxReplay(
        _replay: SandboxReplay,
        _throughSequence?: number,
        _options?: SandboxReplayPlaybackOptions,
    ): boolean | Promise<boolean> {
        return false;
    }
    public startScene(): boolean {
        if (!this.sc_sceneStarted) {
            this.sc_sceneStarted = true;
            this.destroyTempFixtures();
            this.sc_hoverUnitNameStr = "";
            this.sc_hoverUnitLevel = 0;
            this.sc_hoverUnitMovementType = MovementVals.NO_MOVEMENT;
        }
        return this.sc_sceneStarted;
    }
    protected abstract destroyTempFixtures(): void;
    public MouseMove(_p: HoCMath.XY, _leftDrag: boolean): void {
        if (this.sc_isAnimating) return;

        // Remember last world position
        this.sc_mouseWorld = _p;

        // If you had drag logic, it would live here.
        this.hover();
    }
    public Resize(_width: number, _height: number) {}
    public RunStep(timeStep: number) {
        // FPS is set once per rendered frame by the loop driver; this may run multiple times per
        // frame (fixed-timestep accumulator), so only advance the sim here.
        this.sc_statisticLines.length = 0;
        this.Step(timeStep);
    }
    public addDebug(label: string, value: string | number | boolean): void {
        this.sc_debugLines.push([label, `${value}`]);
    }
    public cleanupHoverText(updateNeeded = true): void {
        this.sc_attackDamageSpreadStr = "";
        this.sc_attackRangeDamageDivisorStr = "";
        this.sc_hoverUnitNameStr = "";
        this.sc_hoverInfoArr = [];
        this.sc_hoverSpellElement = SpellElement.NO_ELEMENT;
        this.sc_hoverSpellEffectSummary = undefined;
        this.sc_selectedAttackType = AttackVals.NO_ATTACK;
        this.sc_attackKillSpreadStr = "";
        this.sc_hoverUnitLevel = 0;
        this.sc_hoverUnitMovementType = MovementVals.NO_MOVEMENT;
        this.sc_hoverTextUpdateNeeded = updateNeeded;
    }
    protected setSelectedUnitProperties(unitProperties: UnitProperties): void {
        this.sc_selectedUnitProperties = unitProperties;
        this.sc_selectedFactionType = FactionVals.NO_FACTION as FactionType;
        this.sc_factionNameUpdateNeeded = true;

        this.sc_visibleOverallImpact = this.getUnitVisibleImpact(unitProperties);
        this.sc_unitPropertiesUpdateNeeded = true;
    }
    protected rememberStatusApplications(events: readonly GameEvent[]): void {
        if ((this.statusApplicationOrder ??= new StatusApplicationOrder()).record(events))
            this.refreshVisibleStatusOrder();
    }
    protected rememberStatusSnapshot(snapshot: AuthoritativeGameSnapshot): void {
        if ((this.statusApplicationOrder ??= new StatusApplicationOrder()).recordSnapshot(snapshot))
            this.refreshVisibleStatusOrder();
    }
    protected resetStatusApplicationOrder(): void {
        this.statusApplicationOrder?.clear();
    }
    private refreshVisibleStatusOrder(): void {
        if (this.sc_selectedUnitProperties)
            this.sc_visibleOverallImpact = this.getUnitVisibleImpact(this.sc_selectedUnitProperties);
        this.sc_unitPropertiesUpdateNeeded = true;
    }
    public getUnitVisibleImpact(unitProperties: UnitProperties): IVisibleOverallImpact {
        const visibleAbilitiesImpact: IVisibleImpact[] = [];
        const visibleBuffsImpact: IVisibleImpact[] = [];
        const visibleDebuffsImpact: IVisibleImpact[] = [];

        // Applied buff/debuff descriptions are stored as "text;firstProp;secondProp" — fill the text's
        // `{}` placeholders with those properties in order (e.g. Dulling Defense's reduced amount) so the
        // hover tooltip shows the real value instead of a literal "{}". Empty props are skipped.
        const appliedDescription = (raw: string) => {
            const parts = raw.split(";");
            const values: string[] = [];
            while (parts.length > 1 && values.length < 2) {
                const value = parts[parts.length - 1];
                if (value !== "" && !Number.isFinite(Number(value))) break;
                values.unshift(parts.pop()!);
            }
            let text = parts.join(";");
            for (const value of values) {
                if (value === undefined || value === "" || !text.includes("{}")) {
                    continue;
                }
                text = text.replace("{}", value);
            }
            return { description: text, firstProperty: values[0] ? Number(values[0]) : undefined };
        };

        // Stolen abilities are no longer active and therefore are intentionally absent from `abilities`.
        // Keep them visible in the sidebar as disabled entries so the permanent loss is legible to players.
        const stolenAbilityNames =
            (
                unitProperties as UnitProperties & {
                    readonly stolen_abilities?: readonly string[];
                }
            ).stolen_abilities ?? [];
        const stolenAbilities = new Set(stolenAbilityNames);
        const hasBreakApplied =
            unitProperties.applied_effects.some(
                (name, index) => name === "Break" && (unitProperties.applied_effects_laps[index] ?? 0) > 0,
            ) ||
            unitProperties.applied_debuffs.some(
                (name, index) => name === "Break" && (unitProperties.applied_debuffs_laps[index] ?? 0) > 0,
            );
        const mechanicallyActiveAbilityNames = hasBreakApplied
            ? []
            : unitProperties.abilities.filter((name) => !stolenAbilities.has(name));
        const displayedAbilityNames = [...new Set([...unitProperties.abilities, ...stolenAbilityNames])];

        // ARTIFACT Dual Strike Charm amplifies the SECOND strike of the double-attack abilities. Its buff
        // is applied per unit at placement, so read it straight off the properties and hand the artifact's
        // identity to the tooltip — the ability's own % already folds the bonus in (RenderableUnit uses the
        // same withDualStrikeCharm helper as the damage path), and this is what says where it came from.
        const dualStrikeCharmIndex = unitProperties.applied_buffs.indexOf(AbilityHelper.DUAL_STRIKE_CHARM_BUFF);
        const dualStrikeCharm =
            dualStrikeCharmIndex >= 0
                ? {
                      name: AbilityHelper.DUAL_STRIKE_CHARM_BUFF,
                      textureName: buffDebuffTextureName(AbilityHelper.DUAL_STRIKE_CHARM_BUFF),
                      percent: unitProperties.applied_buffs_powers[dualStrikeCharmIndex] ?? 0,
                  }
                : undefined;

        for (const abilityName of displayedAbilityNames) {
            const activeIndex = unitProperties.abilities.indexOf(abilityName);
            const configured = getAbilityDisplayMetadata(abilityName, unitProperties.stack_power);
            const abilityDescription =
                (activeIndex >= 0 ? unitProperties.abilities_descriptions[activeIndex] : undefined) ??
                configured?.description;
            const isStackPowered =
                (activeIndex >= 0 ? unitProperties.abilities_stack_powered[activeIndex] : undefined) ??
                configured?.isStackPowered ??
                false;
            const isAura =
                (activeIndex >= 0 ? unitProperties.abilities_auras[activeIndex] : undefined) ??
                configured?.isAura ??
                false;

            if (!abilityName || !abilityDescription) continue;

            const stacks = abilityName === "Bitter Experience" ? unitProperties.bitter_experience_stacks : undefined;
            visibleAbilitiesImpact.push({
                name: abilityName,
                smallTextureName: AbilityHelper.abilityToTextureName(abilityName),
                description:
                    stacks === undefined
                        ? abilityDescription
                        : `${abilityDescription}\nCurrent stacks: ${stacks} (+${stacks} armor, +${stacks} movement).`,
                stacks,
                laps: Number.MAX_SAFE_INTEGER,
                stackPower: unitProperties.stack_power,
                isStackPowered,
                isAura,
                isStolen: stolenAbilities.has(abilityName),
                amplifiedBy:
                    dualStrikeCharm && AbilityHelper.DUAL_STRIKE_ABILITY_NAMES.includes(abilityName)
                        ? dualStrikeCharm
                        : undefined,
            });
        }

        if (
            unitProperties.applied_effects.length === unitProperties.applied_effects_laps.length &&
            unitProperties.applied_effects.length === unitProperties.applied_effects_descriptions.length
        ) {
            for (let i = 0; i < unitProperties.applied_effects.length; i++) {
                const lapsRemaining = unitProperties.applied_effects_laps[i];
                if (lapsRemaining < 1) {
                    continue;
                }

                const effectName = unitProperties.applied_effects[i];
                const description = unitProperties.applied_effects_descriptions[i];

                visibleDebuffsImpact.push({
                    name: effectName,
                    smallTextureName: AbilityHelper.abilityToTextureName(effectName),
                    description: description,
                    laps: lapsRemaining,
                    stackPower: 0,
                    isStackPowered: false,
                    isAura: false,
                    stacks: unitProperties.applied_effects_stacks?.[i],
                    appliedOrder: this.statusApplicationOrder?.get(unitProperties.id, effectName, false),
                });
            }
        }

        if (
            unitProperties.applied_buffs.length === unitProperties.applied_buffs_laps.length &&
            unitProperties.applied_buffs.length === unitProperties.applied_buffs_descriptions.length
        ) {
            for (let i = 0; i < unitProperties.applied_buffs.length; i++) {
                const lapsRemaining = unitProperties.applied_buffs_laps[i];
                if (lapsRemaining < 1) {
                    continue;
                }

                const buffName = unitProperties.applied_buffs[i];
                if (!shouldDisplayAppliedBuff(buffName, mechanicallyActiveAbilityNames)) {
                    continue;
                }

                const rawDescription = unitProperties.applied_buffs_descriptions[i];
                const { description, firstProperty } = appliedDescription(rawDescription);
                // Ranked snapshots carry the count in the display row's first property.
                const stacks =
                    buffName === HoCConstants.TRIUMPHANT_ROAR
                        ? unitProperties.applied_buffs_powers[i] || firstProperty
                        : undefined;

                visibleBuffsImpact.push({
                    name: buffName,
                    smallTextureName: buffDebuffTextureName(buffName),
                    description: description,
                    laps: lapsRemaining,
                    stackPower: 0,
                    isStackPowered: false,
                    isAura: HoCConfig.isAuraEffectName(buffName),
                    stacks: stacks && Number.isSafeInteger(stacks) && stacks > 0 ? stacks : undefined,
                    appliedOrder: this.statusApplicationOrder?.get(unitProperties.id, buffName, true),
                });
            }
        }

        if (
            unitProperties.applied_debuffs.length === unitProperties.applied_debuffs_laps.length &&
            unitProperties.applied_debuffs.length === unitProperties.applied_debuffs_descriptions.length
        ) {
            for (let i = 0; i < unitProperties.applied_debuffs.length; i++) {
                const lapsRemaining = unitProperties.applied_debuffs_laps[i];
                if (lapsRemaining < 1) {
                    continue;
                }

                const debuffName = unitProperties.applied_debuffs[i];
                const { description, firstProperty } = appliedDescription(
                    unitProperties.applied_debuffs_descriptions[i],
                );
                // Ranked sends the total in the description's first property for display-only debuffs.
                const totalReduced =
                    debuffName === "Dulling Defense"
                        ? unitProperties.applied_debuffs_powers?.[i] || firstProperty
                        : undefined;

                visibleDebuffsImpact.push({
                    name: debuffName,
                    smallTextureName: buffDebuffTextureName(debuffName),
                    description: description,
                    laps: lapsRemaining,
                    stackPower: 0,
                    isStackPowered: false,
                    isAura: HoCConfig.isAuraEffectName(debuffName),
                    appliedOrder: this.statusApplicationOrder?.get(unitProperties.id, debuffName, false),
                    ...(totalReduced && Number.isFinite(totalReduced) && totalReduced > 0
                        ? { baseAttackReduction: totalReduced }
                        : {}),
                });
            }
        }

        return {
            abilities: visibleAbilitiesImpact,
            buffs: visibleBuffsImpact,
            debuffs: visibleDebuffsImpact,
        };
    }
    public addStatistic(label: string, value: string | number | boolean): void {
        this.sc_statisticLines.push([label, `${value}`]);
    }
    protected scheduleSceneTimeout(
        callback: () => void,
        delayMs: number,
        onCancel?: () => void,
    ): ReturnType<typeof globalThis.setTimeout> | undefined {
        if (this.sc_destroyed) {
            onCancel?.();
            return undefined;
        }
        const handle = globalThis.setTimeout(
            () => {
                this.sc_sceneTimeouts.delete(handle);
                if (this.sc_destroyed) {
                    onCancel?.();
                    return;
                }
                callback();
            },
            Math.max(0, delayMs),
        );
        this.sc_sceneTimeouts.set(handle, onCancel);
        return handle;
    }
    protected clearSceneTimeout(handle: ReturnType<typeof globalThis.setTimeout> | undefined): void {
        if (handle === undefined) return;
        const onCancel = this.sc_sceneTimeouts.get(handle);
        if (!this.sc_sceneTimeouts.delete(handle)) return;
        globalThis.clearTimeout(handle);
        onCancel?.();
    }
    protected delayForScene(delayMs: number): Promise<void> {
        return new Promise((resolve) => {
            this.scheduleSceneTimeout(resolve, delayMs, resolve);
        });
    }
    protected isSceneDestroyed(): boolean {
        return this.sc_destroyed;
    }
    private cancelSceneTimeouts(): void {
        const pending = [...this.sc_sceneTimeouts];
        this.sc_sceneTimeouts.clear();
        for (const [handle, onCancel] of pending) {
            globalThis.clearTimeout(handle);
            onCancel?.();
        }
    }
    public Step(timeStep: number): void {
        if (timeStep > 0) this.sc_stepCount.increment();

        // Update physics
        this.physicsManager.update(timeStep * 1000); // Physics wants ms? physicsManager.update(deltaTimeMs)

        // Draw overlays / helpers
        // Check drawer exists because it's initialized by subclass
        if (this.drawer) {
            this.drawer.update(timeStep * 1000);
        }
    }
    public Destroy() {
        if (this.sc_destroyed) return;
        this.sc_destroyed = true;
        if (this.sc_supplementaryTextureFrame !== undefined) {
            globalThis.cancelAnimationFrame?.(this.sc_supplementaryTextureFrame);
            this.sc_supplementaryTextureFrame = undefined;
        }
        for (const timer of this.sc_boardImageRetryTimers) clearTimeout(timer);
        this.sc_boardImageRetryTimers.clear();
        this.cancelSceneTimeouts();
        this.releaseLazyTextures();
        this.sc_pendingLazyTextureKeys.clear();
        // The camera and world root survive scene replacement. Their filters do not: Sandbox creates
        // scene-owned cinematic/blur filters, and Container.destroy() only detaches filters without
        // releasing their shader resources.
        // Screen shake offsets this persistent root. A replacement scene has no record of the old
        // offset to undo, so an interrupted shake would displace its board for the whole next match.
        this.pixiApp.getWorldRoot().position.set(0, 0);
        destroyContainerFilters(this.pixiApp.getCamera());
        destroyContainerFilters(this.pixiApp.getWorldRoot());
        // This app-owned overlay persists across battles. Clear the scene's damage forecasts, kill icons,
        // and area-of-effect labels when tearing down the scene.
        destroyContainerChildren(this.pixiApp.getCursorOverlayRoot());
        // Scene-owned screen-space layers live here too. Sandbox installs both the spellbook and its
        // interaction blocker under this app-owned container; LoadGame reuses the app, so leaving its
        // children attached retained the complete prior spellbook after every New Battle.
        destroyContainerChildren(this.pixiApp.getUIContainer());
        // The board root survives scene replacement too. A fight that mirrored it for its seated player
        // hands it back unmirrored, so the next scene (the sandbox, say) starts with the true sides.
        releaseBoardMirror(this);
        if (this.drawer) this.drawer.destroy();
    }
    public fitWorldToViewport(minX: number, minY: number, maxX: number, maxY: number, padding = 0): void {
        const { width, height } = this.getViewportSize(); // CSS pixels
        const worldW = Math.max(1, maxX - minX);
        const worldH = Math.max(1, maxY - minY);
        const viewW = Math.max(1, boardFitWidth(width, height) - padding * 2);
        const viewH = Math.max(1, boardFitHeight(width, height) - padding * 2);

        const zoomX = viewW / worldW;
        const zoomY = viewH / worldH;
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;

        this.pixiApp.setCameraScale(zoomX, zoomY);
        this.pixiApp.setCameraPosition(cx, cy);
    }
    public getViewportSize(): { width: number; height: number } {
        const app = this.pixiApp.getApplication(); // Use pixiApp directly as restored
        const renderer = app.renderer as { width?: number; height?: number } | null | undefined;
        this.sc_viewportSize.width = renderer?.width || window.innerWidth || 2048;
        this.sc_viewportSize.height = renderer?.height || window.innerHeight || 2048;
        return this.sc_viewportSize;
    }
    public drawPath(
        color: number,
        currentActivePath?: HoCMath.XY[],
        currentActiveUnitPositions?: HoCMath.XY[],
        hoverAttackFromHashes?: Set<number>,
        drawSolid = true,
    ): void {
        this.drawer?.drawPath(color, currentActivePath, currentActiveUnitPositions, hoverAttackFromHashes, drawSolid);
    }
    public drawAttackTo(targetPosition: HoCMath.XY, size: number): void {
        this.drawer?.drawAttackTo(targetPosition, size);
    }
    public drawHoverCells(cells?: HoCMath.XY[], hoverSelectedCellsSwitchToRed = false): void {
        this.drawer?.drawHoverCells(cells, hoverSelectedCellsSwitchToRed);
    }
    public setHoleLayers(numberOfLayers: number): void {
        this.drawer?.setHoleLayers(numberOfLayers);
    }
    public setGridType(gridType: GridType): void {
        this.drawer?.setGridType(gridType);
    }
    public setAnimating(animating: boolean) {
        this.sc_isAnimating = animating;
        // Old code used this.animating = animating; but sc_isAnimating is standard prefix
    }
    public isAnimating(): boolean {
        return this.sc_isAnimating;
    }
    public canPublishBattleLog(): boolean {
        return !this.isAnimating();
    }
    public GetDefaultViewZoom(edgesPx = EDGES_SIZE): number {
        const gs = this.sc_sceneSettings.getGridSettings();
        const minX = gs.getMinX();
        const minY = gs.getMinY();
        const maxX = gs.getMaxX();
        const maxY = gs.getMaxY();

        const worldW = maxX - minX;
        const worldH = maxY - minY;

        // Read current render size from Pixi (device pixels already accounted for by renderer)
        const { width, height } = this.getViewportSize();
        const viewW = Math.max(1, width - edgesPx);
        const viewH = Math.max(1, height - edgesPx);

        // Fit whole board
        return Math.min(viewW / worldW, viewH / worldH);
    }
    public getUnitsOverlay(): UnitsOverlay | undefined {
        return undefined;
    }
    public containsBattlefieldPoint(_point: HoCMath.XY): boolean {
        return false;
    }
    public HomeCamera(): void {
        const minX = -1024,
            maxX = 1024;
        const minY = 0,
            maxY = 2048;
        this.fitWorldToViewport(minX, minY, maxX, maxY);
    }
    public getCenter(): HoCMath.XY {
        return { x: 0, y: 1024 };
    }
    private readonly sc_boardImageRetryTimers = new Set<ReturnType<typeof setTimeout>>();
    private sc_supplementaryTextureFrame?: number;
    public sc_playerNotice = "";
    public sc_hoverSpellElement: SpellElement = SpellElement.NO_ELEMENT;
    public sc_hoverSpellEffectSummary?: ISpellEffectSummary;
    protected sc_sandboxSetupTransport?: (pick: SandboxSetupPick) => void;
    public setSandboxSetupTransport(transport?: (pick: SandboxSetupPick) => void): void {
        this.sc_sandboxSetupTransport = transport;
    }
    public setSpellIntentSink(_sink?: (unitId: string | undefined, spellName: string | undefined) => void): void {}
    public setOpponentSpellIntent(_intent?: { unitId: string; spellName: string }): void {}
    public setPremiumTurnPreview(_turn?: PremiumTurnPreview): void {}
    public setPremiumSandboxGuidance(_enabled: boolean): void {}
    protected async preloadTextureKeys(keys: readonly string[], options?: TextureLoadOptions): Promise<void> {
        const urls = rawImageUrls as unknown as Record<string, string>;
        await Promise.all(
            [...new Set(keys)]
                .filter((key) => !!urls[key])
                .map(async (key) => {
                    if (this.sc_destroyed || this.texAny(key, options)) return;
                    const pending = lazyTextureLoads.get(urls[key]);
                    if (pending) await pending;
                    if (!this.sc_destroyed && !this.texAny(key, options))
                        throw new Error(`Scene texture failed to load: ${key}`);
                }),
        );
    }
    private scheduleBoardImageRetry(url: string): void {
        const delayMs = Math.max(0, (boardImageRetries.get(url)?.retryAt ?? 0) - Date.now());
        const timer = setTimeout(() => {
            this.sc_boardImageRetryTimers.delete(timer);
            if (!this.sc_destroyed) this.scheduleSupplementaryTextureRefresh();
        }, delayMs);
        this.sc_boardImageRetryTimers.add(timer);
    }
    private scheduleSupplementaryTextureRefresh(): void {
        if (this.sc_destroyed) return;
        if (typeof globalThis.requestAnimationFrame !== "function") {
            this.onSupplementaryTexturesLoaded?.();
            return;
        }
        if (this.sc_supplementaryTextureFrame !== undefined) return;
        this.sc_supplementaryTextureFrame = globalThis.requestAnimationFrame(() => {
            this.sc_supplementaryTextureFrame = undefined;
            if (!this.sc_destroyed) this.onSupplementaryTexturesLoaded?.();
        });
    }
    public async prepareMapTextures(): Promise<void> {}
    public isMapLoading(): boolean {
        return false;
    }
    public beginBarrelPlacement(_team: TeamType, _index: number): boolean {
        return false;
    }
    public cancelBarrelPlacement(): void {}
    public getBarrelPlacementIndex(_team: TeamType): number | undefined {
        return undefined;
    }
    public getBarrelPlacementState(_team: TeamType): { index: number; cell: { x: number; y: number } }[] {
        return [];
    }
    public removePlacedBarrel(_team: TeamType, _index: number): boolean {
        return false;
    }
    public getPlacedArmyExport(_team: TeamType): { unitName: string; cells: { x: number; y: number }[] }[] {
        return [];
    }
}
