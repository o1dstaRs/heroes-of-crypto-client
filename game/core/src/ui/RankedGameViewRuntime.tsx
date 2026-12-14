import SynergiesRow from "./LeftSideBar/SynergiesRow";
import { TouchSplitAmount } from "./mobile/TouchSplitAmount";
import { useGameLayout } from "./mobile/GameViewport";
import { readGameViewport } from "../viewport/gameViewport";
import { useBoardMirrored } from "./useBoardMirrored";
import { canSubmitRankedBoardAction } from "./rankedBoardActions";
import {
    captureRankedReadinessIntent,
    isRankedReadinessAction,
    isRecoveredRankedReadinessRejection,
    RankedReadinessSubmissions,
    sendRankedReadinessWithRetry,
} from "./rankedReadiness";
import { PremiumSetupPanel } from "./premium/PremiumAdvisor";
import { premiumSetupDraft } from "./premium/premiumSetupDraft";
import { PremiumSearchSlot } from "./premium/PremiumSearch";
import { PremiumFightOverlay } from "./premium/PremiumFightOverlay";
import { useReportPremiumSearchMatch } from "./premium/PremiumSearchMatchContext";
import { premiumSearchPlayStage, premiumSearchPlayVersion } from "./premium/premiumSearchFreshness";
import {
    Artifact,
    Augment,
    FightStateManager,
    Doctrine,
    TeamVals,
    type GameAction,
    type TeamType,
    GridVals,
    type GridType,
} from "@heroesofcrypto/common";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Modal,
    ModalDialog,
    Sheet,
    Slider,
    Stack,
    Tooltip,
    Typography,
} from "@mui/joy";
import CssBaseline from "@mui/joy/CssBaseline";
import BarrelPlacementControls from "./BarrelPlacementControls";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { v4 as uuidv4 } from "uuid";

import { LiveAimSender, OpponentAimReceiver } from "../api/live_aim";
import { createPlayActionFromGameAction } from "../api/game_action_play_codec";
import { isPreviewPlayGame } from "../api/previewPlaySession";
import { createVsAiGame } from "../api/vs_ai_client";
import { useBrowserBotBrain } from "../botBrain/useBrowserBotBrain";
import {
    fetchRankedPlayReplay,
    fetchRankedPlaySnapshot,
    parseRankedPlaySseFrame,
    playEventsUrl,
    rankedEventHeaders,
    sendRankedPlayAction,
    sendRankedPlayAim,
    toAuthoritativeGameSnapshot,
} from "../api/ranked_play_client";
import { JournalTailBook } from "../api/journalTailBook";
import { translateServerMessage } from "../api/serverMessage";
import {
    PlayActionType,
    PlayEventKind,
    PlayInputSource,
    PlayPhase,
    PLAY_MOVE_CONTINUE_TURN_REASON,
    readOpponentIntent,
} from "../api/play_protocol";
import { createInitialPlayerPlacementActions, createModelPlacementActions } from "./rankedPlacementGeometry";
import { boardViewPrefightMusic, setPrefightMusicActive } from "./audio/prefightMusic";
import type { PlayAction, PlaySnapshot, PlayUnitState } from "../api/play_protocol";
import type { SceneGameActionTransport, SceneGameActionTransportOptions } from "../game_action_transport";
import { axiosMMInstance, endpoints } from "../api/axios";
import { images } from "../generated/image_imports";
import { t, tf, useTranslation } from "../i18n/i18n";
import { usePixiManager } from "../pixi/PixiGameManager";
import { shortcutLetter } from "../utils/shortcutLetter";
import type { SceneEntry } from "../pixi/PixiScene";
import {
    collectRankedReplaySnapshots,
    getRankedReplayInitialSnapshot,
    createSandboxReplayFromRankedReplay,
    parseRankedReplayAction,
    withReplayJournalTails,
    type RankedReplay,
    type RankedReplayActionRecord,
} from "../replay/ranked_replay";
import { autoPlayedInputSource } from "../scenes/autoPlayedAction";
import { getLocalModelOpponentConfig, isLocalModelAction } from "../scenes/LocalModelOpponent";
import { authoritativeSnapshotToSandboxSceneState, RankedPlayScene } from "../scenes/RankedPlayScene";
import type { IWindowSize } from "../scenes/VisibleState";
import { FightFinishedOverlay } from "./FightFinishedOverlay";
import { AwayTimeToast } from "./exitRules/AwayTimeToast";
import { ExitMatchDialog } from "./exitRules/ExitMatchDialog";
import { exitStandingFromSnapshot, type IExitStanding } from "./exitRules/exitRulesModel";
import { useLeaveGuard } from "./exitRules/useLeaveGuard";
import { installInputTelemetry, takeInputTelemetry } from "./inputTelemetry";
import LeftSideBar from "./LeftSideBar";
import { Main } from "./Main";
import { LoadingFullscreenToggle } from "./LoadingFullscreenToggle";
import { MatchupOverlay, type MatchupPlayer } from "./MatchupOverlay";
import Popover from "./Popover";
import RightSideBar from "./RightSideBar";
import { MapBadge } from "./PickAndBan/MapReveal";
import {
    DRAFT_ARMIES_HEIGHT,
    DRAFT_HEADER_HEIGHT,
    DRAFT_ZONE_GAP,
    CreatureDetailPanel,
    DraftBottomControls,
    draftBoardSx,
    draftShellSx,
    DraftTitle,
    MyDraftBar,
    OpponentDraftBar,
    PhasePanel,
    PickCommitButton,
    useDraftScale,
} from "./PickAndBan/runtime";
import { PickLanternFire } from "./PickAndBan/PickLanternFire";
import SideToggleContainer from "./RightSideBar/SideToggleContainer";
import SandboxToggleContainer from "./RightSideBar/SandboxToggleContainer";
import { SynergySlots } from "./RightSideBar/SynergySlots";
import { UpNextOverlay } from "./UpNextOverlay";
import { SeatAiControlNotice, aiBadgeLeft } from "./AiControlBadge";
import { NextLapHazardBadge } from "./NextLapHazardBadge";
import { SandboxPlacementHint } from "./SandboxPlacementHint";
import { ExitReplayBadge } from "./ExitReplayBadge";
import { ReplayLoadingCover } from "./ReplayLoadingCover";
import { CreaturePortraitImage } from "./CreaturePortraitImage";
import { UNIT_ID_TO_NAME } from "./unit_ui_constants";
import { ButtonProvider } from "./context/ButtonContext";
import { GameCornerExitButton, GameCornerSlot } from "./GameCornerExit";
import { registerBattleSystemControls } from "./social/systemControlsMode";
import { startVisibleInterval } from "./visibleInterval";
import {
    enqueueRankedRecordPlayback,
    isOlderRankedSnapshot,
    playMissingRankedSnapshotRecords,
    waitForRankedPlayback,
    type RankedRecordPlayback,
} from "./rankedSnapshotSync";
import { eventStreamRetryDelayMs } from "./eventStreamRetry";
import { shouldPollSnapshot, STREAM_STALL_MS } from "./snapshotPollPolicy";
import { RankedActionQueue, submitRankedHeartbeat } from "./rankedActionQueue";
import { dragObserverPanelOffset, type PanelOffset } from "./observerPanelDrag";
import { SpectatorContext, ViewerTeamContext } from "./context/ViewerTeamContext";
import { SANDBOX_UNREADY_REASON, sandboxCoopSeatStatuses } from "./SandboxCoopControls";
import { useStopWatching } from "./useStopWatching";
import { takeCoopCarryOver } from "./social/coopCarryOver";
import { clearTurnAlert, isTabUnwatched, signalYourTurn, yourTurnActivationKey } from "./turnAlert";
import { OpponentConnectionBadge } from "./OpponentConnectionBadge";
import { connectionSeatName, opponentConnectionLabel, type OpponentConnectionLabel } from "./opponentConnection";
import { useOpponentConnectionNotices } from "./useOpponentConnectionNotices";
import {
    createSandboxCoop,
    sandboxCoopErrorMessage,
    sandboxCoopPath,
    type SandboxCoopSession,
} from "../api/sandbox_coop_client";
import {
    hocColors,
    hocDangerAlertSx,
    hocDisplayFontFamily,
    hocDisplayLetterSpacing,
    hocPanelSx,
    hocPrimaryButtonSx,
    hocSidebarImageButtonSx,
    hocSidebarSectionSx,
    hocSoftButtonSx,
    hocSplitterSliderSx,
    hocSpinnerSx,
} from "./hocTheme";
import {
    acceptedActionSound,
    hasOffGridSubmitCell,
    placementActionSkipsSubmitSpinner,
    playerFacingRejection,
    rejectionErrorFromPlayEvent,
    resolveEffectiveLocalModelOpponentConfig,
    shouldApplyActionResponseSnapshotToViewer,
    shouldPlayAuthoritativeAction,
    shouldRecoverRejectedMoveFollowUp,
} from "./rankedActionResponse";
import { playGameSound } from "./audio/gameSounds";
import {
    isRankedBoardPlacementStage,
    observerPlacementRosterIds,
    rankedPlacementLockActionType,
    shouldHideRankedSetupOpponentRoster,
    shouldShowRankedAugmentPicker,
    shouldShowRankedPlacementRosters,
} from "./rankedPlacementStage";
import { syncRankedSnapshotSynergies } from "./rankedSynergySync";
import {
    aiOpponentLabel,
    findAiSeatPlayerId,
    getAiSeatDifficulty,
    getMarkedVsAiDifficulty,
    hasAiSeatPlayer,
    isAiSeatPlayerId,
    isMarkedVsAiGame,
    markVsAiGame,
    vsAiDifficultyLabel,
    type VsAiDifficulty,
} from "../utils/aiOpponent";

export { fetchRankedPlaySnapshot } from "../api/ranked_play_client";

const RANKED_SCENE_ENTRY: SceneEntry = {
    group: "Heroes",
    name: "Ranked Play",
    SceneClass: RankedPlayScene,
};

// The play API returns "Game not found" (HTTP 404, message surfaced verbatim by the axios interceptor)
// when a game was cleaned up (e.g. server restart dropped an in-memory game) or a DB lookup failed. Used
// to swap the stale board for a plain "game not available" screen.
const isGameGoneError = (err: unknown): boolean => {
    const message = err instanceof Error ? err.message : String(err ?? "");
    return /game not found|not available|no completed pick|not ready for play/i.test(message);
};

const phaseLabel = (phase: number): string => {
    if (phase === PlayPhase.PLACEMENT) return "Pre-fight placement";
    if (phase === PlayPhase.PLAY) return "Fight";
    if (phase === PlayPhase.FINISHED) return "Finished";
    if (phase === PlayPhase.ABANDONED) return "Abandoned";
    return "Loading";
};

// The header no longer carries a status chip, so connection state only surfaces when something is off:
// everything NOT in this set (Connecting, Reconnecting, and every *failed*/unavailable) shows as a
// one-line warning above "You: <team>". Keep replay's normal progress steps listed here — they are not
// problems and would otherwise sit on screen for the whole playback.
const HEALTHY_STATUSES = new Set(["Connected", "Loading replay", "Preparing replay", "Replaying", "Replay complete"]);

const teamLabel = (team: number): string => {
    if (team === TeamVals.LEFT) return "Green";
    if (team === TeamVals.RIGHT) return "Red";
    return "Neutral";
};

const controlledUnitIdForAction = (action: GameAction): string | undefined => {
    switch (action.type) {
        case "select_attack_type":
        case "move_unit":
        case "wait_turn":
        case "defend_turn":
        case "end_turn":
        case "delete_unit":
        case "split_unit":
            return action.unitId;
        case "place_unit":
            return action.unitId;
        case "melee_attack":
        case "range_attack":
        case "obstacle_attack":
        case "area_throw_attack":
            return action.attackerId;
        case "cast_spell":
            return action.casterId;
        default:
            return undefined;
    }
};

const teamForAction = (snapshot: PlaySnapshot | null, action: GameAction): TeamType | undefined => {
    if (
        action.type === "place_unit" ||
        action.type === "place_barrel" ||
        action.type === "unplace_barrel" ||
        action.type === "request_additional_time"
    ) {
        return action.team as TeamType;
    }
    const controlledUnitId = controlledUnitIdForAction(action);
    if (!controlledUnitId) {
        return undefined;
    }
    return snapshot?.units.find((unit) => unit.id === controlledUnitId)?.team as TeamType | undefined;
};

const isTurnResolvingAction = (action: GameAction): boolean => {
    switch (action.type) {
        case "end_turn":
        case "wait_turn":
        case "defend_turn":
        case "move_unit":
        case "melee_attack":
        case "range_attack":
        case "obstacle_attack":
        case "area_throw_attack":
        case "cast_spell":
            return true;
        default:
            return false;
    }
};

const canPlayAuthoritativeRecord = (action: GameAction, snapshot: PlaySnapshot | null): boolean => {
    if (snapshot?.phase !== PlayPhase.PLAY && snapshot?.phase !== PlayPhase.FINISHED) {
        return false;
    }

    switch (action.type) {
        case "start_fight":
        case "place_barrel":
        case "unplace_barrel":
        case "place_unit":
        case "delete_unit":
        case "split_unit":
            return false;
        default:
            return true;
    }
};

type Props = {
    gameId: string;
    userTeam: TeamType;
    windowSize: IWindowSize;
    replayOnly?: boolean;
    /** Friend co-op sandbox (route /sandbox/:id): the two seats and which one is ours. */
    sandboxCoop?: SandboxCoopSession;
    /** Called once the view has a board (or the reason it cannot load) to show; the draft covers it until then. */
    onReadyToShow?: () => void;
};

type PendingAuthoritativePlayback = {
    record: RankedReplayActionRecord;
    stateAfterSnapshot?: PlaySnapshot;
};

export const RankedGameView: React.FC<Props> = ({
    gameId,
    userTeam,
    windowSize,
    replayOnly = false,
    sandboxCoop,
    onReadyToShow,
}) => {
    // Re-renders the ranked chrome when the profile's language changes; render sites use the module t().
    useTranslation();
    const manager = usePixiManager();
    const navigate = useNavigate();
    const localModelConfig = useMemo(() => getLocalModelOpponentConfig(), []);
    const viewerTeam = userTeam === TeamVals.NO_TEAM ? undefined : userTeam;
    const [snapshot, setSnapshot] = useState<PlaySnapshot | null>(null);
    useReportPremiumSearchMatch(
        gameId,
        "play",
        snapshot?.gameId === gameId && !replayOnly && !sandboxCoop ? premiumSearchPlayVersion(snapshot) : undefined,
        snapshot ? premiumSearchPlayStage(snapshot) : undefined,
    );
    const effectiveLocalModelConfig = useMemo(
        () => resolveEffectiveLocalModelOpponentConfig(localModelConfig, snapshot, viewerTeam),
        [localModelConfig, snapshot, viewerTeam],
    );
    const [selectedUnitId, setSelectedUnitId] = useState("");
    const [aiToggleOn, setAiToggleOn] = useState(false);
    const [replayPlaybackActive, setReplayPlaybackActive] = useState(false);
    // Playback does not advance `snapshot` (that rewound the board). This follows the scene instead,
    // and only while playback is running, so a finished replay does not pin the fight chrome on afterwards.
    const [replayFightVisible, setReplayFightVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    // Up from the moment a replay is asked for until its opening board stands with its art loaded.
    const [replayCoverVisible, setReplayCoverVisible] = useState(!!replayOnly);
    const [status, setStatus] = useState(replayOnly ? "Loading replay" : "Connecting");
    const [error, setError] = useState("");
    // The game no longer exists on the server (cleaned up on restart, or a DB lookup failed → the API
    // returns "Game not found"). We render a plain "not available" screen instead of the stale board.
    const [gameUnavailable, setGameUnavailable] = useState(false);
    const [pixiReady, setPixiReady] = useState(!manager.isLoading);
    const abortRef = useRef<AbortController | null>(null);
    const latestSequenceRef = useRef(0);
    // When the event stream last delivered anything (the server sends a heartbeat every second); 0 = not connected.
    const streamDataAtRef = useRef(0);
    const snapshotRef = useRef<PlaySnapshot | null>(null);
    // Rebuilds the journal tail the compact event stream omits from live frames (journalTailBook.ts). It outlives
    // reconnects, whose resumed frames need the entries already received, and resets itself for another game.
    const [journalBook] = useState(() => new JournalTailBook());
    const aimSenderRef = useRef<LiveAimSender | undefined>(undefined);
    const synergyGameIdRef = useRef<string | undefined>(undefined);
    const actionQueueRef = useRef(new RankedActionQueue());
    const replayTimersRef = useRef<number[]>([]);
    const storedReplayRef = useRef<RankedReplay | undefined>(undefined);
    const replayAutoplayStartedRef = useRef(false);

    // Sync the authoritative doctrine + army-wide artifacts + placement augments into the local
    // FightProperties so the client's applyArtifacts / applyAugments (run when the scene hydrates units
    // from the snapshot -> refreshUnits) reproduce the same per-unit "System" buffs and boosted stats the
    // server computed. Without this the left sidebar shows base stats and no artifact/augment buffs, since
    // the ranked client never picks these locally. Doctrine also drives the placement augment sidebar's
    // upgrade-point budget. Defined BEFORE the snapshot-apply effect below, so FightProperties is populated
    // before hydration. Opponent values are hidden (0) during placement and revealed at fight start, so we
    // sync each team verbatim (0 clears to NO_ARTIFACT / NO_AUGMENT / NO_DOCTRINE).
    useEffect(() => {
        if (!snapshot) {
            return;
        }
        const fp = FightStateManager.getInstance().getFightProperties();
        const syncTeam = (team: TeamType, side: "left" | "right"): void => {
            const s = snapshot;
            fp.setDoctrinePerTeam(
                team,
                ((side === "left" ? s.leftDoctrine : s.rightDoctrine) ||
                    Doctrine.Doctrine.NO_DOCTRINE) as Doctrine.Doctrine,
            );
            fp.setArtifactPerTeam(
                team,
                Artifact.ArtifactTier.TIER_1,
                (side === "left" ? s.leftArtifactTier1 : s.rightArtifactTier1) ?? 0,
            );
            fp.setArtifactPerTeam(
                team,
                Artifact.ArtifactTier.TIER_2,
                (side === "left" ? s.leftArtifactTier2 : s.rightArtifactTier2) ?? 0,
            );
            const aug = (kind: Augment.AugmentType["type"], v: number | undefined): void => {
                fp.setAugmentPerTeam(team, { type: kind, value: v ?? 0 } as Augment.AugmentType);
            };
            aug("Placement", side === "left" ? s.leftAugmentPlacement : s.rightAugmentPlacement);
            aug("Armor", side === "left" ? s.leftAugmentArmor : s.rightAugmentArmor);
            aug("Might", side === "left" ? s.leftAugmentMight : s.rightAugmentMight);
            aug("Empower", side === "left" ? s.leftAugmentEmpower : s.rightAugmentEmpower);
            aug("Sniper", side === "left" ? s.leftAugmentSniper : s.rightAugmentSniper);
            aug("Movement", side === "left" ? s.leftAugmentMovement : s.rightAugmentMovement);
        };
        syncTeam(TeamVals.LEFT, "left");
        syncTeam(TeamVals.RIGHT, "right");
        synergyGameIdRef.current = syncRankedSnapshotSynergies(fp, snapshot, synergyGameIdRef.current);
    }, [snapshot]);

    // Mirror the scene's local AI toggle so the "AI Toggle On" badge shows for a manual toggle too,
    // not only the server's aiControlled takeover (combined below).
    useEffect(() => {
        const connection = manager.onVisibleStateUpdated.connect((state) => {
            setAiToggleOn(!!state.aiToggleOn);
            setReplayPlaybackActive(!!state.replayPlaybackActive);
            setReplayFightVisible(!!state.replayFightVisible);
        });
        return () => {
            connection.disconnect();
        };
    }, [manager]);
    const pendingTurnResolutionRef = useRef(false);
    // Unit whose accepted move explicitly reserved one queued follow-up. A rejected follow-up is closed
    // immediately with END_TURN instead of waiting for the generic three-rejection escape hatch.
    const pendingMoveFollowUpUnitIdRef = useRef<string | undefined>(undefined);
    // Tracks consecutive server rejections at the same turn (expectedSequence). If the same turn keeps
    // getting rejected (e.g. an autobattle AI proposing an illegal move/attack the server refuses, or
    // a residual desync), we force a server-authoritative END_TURN to skip the stuck unit so the game
    // can never deadlock on a repeatedly-rejected action.
    const rejectionStreakRef = useRef<{ key: string; count: number }>({ key: "", count: 0 });
    // Timestamp (ms) when pendingTurnResolutionRef was last raised — used to auto-expire a stuck gate.
    const pendingTurnResolutionSinceRef = useRef(0);
    const pendingAuthoritativeRecords = useRef(new Map<number, PendingAuthoritativePlayback>()).current;
    const authoritativePlayback = useRef<RankedRecordPlayback>({ tail: Promise.resolve(), records: new Map() }).current;
    // True when the current snapshot's board changes were already animated by playing the
    // matching authoritative action record — tells the scene to skip the full rebuild.
    const skipBoardRebuildRef = useRef(false);
    const forceBoardRebuildRef = useRef(false);

    const applySnapshot = useCallback(
        (
            nextSnapshot: PlaySnapshot,
            options?: { skipBoardRebuild?: boolean; forceBoardRebuild?: boolean; replayRewind?: boolean },
        ) => {
            if (nextSnapshot.gameId !== gameId) return;
            if (!options?.replayRewind && isOlderRankedSnapshot(nextSnapshot, snapshotRef.current)) return;
            const continuedMoveUnitId = pendingMoveFollowUpUnitIdRef.current;
            if (continuedMoveUnitId && nextSnapshot.currentUnitId !== continuedMoveUnitId) {
                pendingMoveFollowUpUnitIdRef.current = undefined;
            }
            if (!pendingMoveFollowUpUnitIdRef.current) {
                pendingTurnResolutionRef.current = false;
            }
            latestSequenceRef.current = Math.max(latestSequenceRef.current, nextSnapshot.latestSequence);
            skipBoardRebuildRef.current = !!options?.skipBoardRebuild;
            // Sticky until consumed by the snapshot effect — a forced resync must rebuild the board
            // even if an identical snapshot object reference would otherwise no-op the effect.
            forceBoardRebuildRef.current = forceBoardRebuildRef.current || !!options?.forceBoardRebuild;
            snapshotRef.current = nextSnapshot;
            setSnapshot(nextSnapshot);
        },
        [gameId],
    );
    const toSceneSnapshot = useCallback(
        (playSnapshot: PlaySnapshot) =>
            toAuthoritativeGameSnapshot(
                playSnapshot,
                viewerTeam,
                effectiveLocalModelConfig.enabled ? effectiveLocalModelConfig.modelTeam : undefined,
                !!sandboxCoop,
            ),
        [effectiveLocalModelConfig.enabled, effectiveLocalModelConfig.modelTeam, sandboxCoop, viewerTeam],
    );

    const rememberAuthoritativeRecord = useCallback(
        (
            entry: PlaySnapshot["journalTail"][number] | undefined,
            options: { stateAfterSnapshot?: PlaySnapshot } = {},
        ) => {
            if (!entry || authoritativePlayback.records.has(entry.sequence)) {
                return;
            }
            const record = parseRankedReplayAction(entry);
            if (!record || !record.events.length) {
                return;
            }
            if (
                !canPlayAuthoritativeRecord(record.action, snapshotRef.current) &&
                !canPlayAuthoritativeRecord(record.action, options.stateAfterSnapshot ?? null)
            ) {
                return;
            }
            pendingAuthoritativeRecords.set(record.sequence, {
                record,
                stateAfterSnapshot: options.stateAfterSnapshot,
            });
        },
        [authoritativePlayback, pendingAuthoritativeRecords],
    );

    const waitForAuthoritativePlayback = useCallback(async (): Promise<void> => {
        await waitForRankedPlayback(() => authoritativePlayback.tail);
    }, [authoritativePlayback]);

    const playAuthoritativeRecordData = useCallback(
        async (record: RankedReplayActionRecord, stateAfterSnapshot?: PlaySnapshot): Promise<boolean> => {
            if (!pixiReady) {
                return false;
            }
            if (!shouldPlayAuthoritativeAction(record.action)) {
                return false;
            }
            const existingPlayback = authoritativePlayback.records.get(record.sequence);
            if (existingPlayback) return existingPlayback;
            if (
                !record.events.length ||
                (!canPlayAuthoritativeRecord(record.action, snapshotRef.current) &&
                    !canPlayAuthoritativeRecord(record.action, stateAfterSnapshot ?? null))
            ) {
                return false;
            }

            pendingAuthoritativeRecords.delete(record.sequence);
            return enqueueRankedRecordPlayback(authoritativePlayback, record.sequence, () =>
                manager.PlayAuthoritativeActionRecord(
                    record.action,
                    record.events,
                    stateAfterSnapshot ? toSceneSnapshot(stateAfterSnapshot) : undefined,
                    record.sequence,
                ),
            );
        },
        [authoritativePlayback, manager, pendingAuthoritativeRecords, pixiReady, toSceneSnapshot],
    );
    const playAuthoritativeRecord = useCallback(
        async (
            entry: PlaySnapshot["journalTail"][number] | undefined,
            stateAfterSnapshot?: PlaySnapshot,
        ): Promise<boolean> => {
            if (!entry) {
                return false;
            }
            const record = parseRankedReplayAction(entry);
            if (!record) {
                return false;
            }
            return playAuthoritativeRecordData(record, stateAfterSnapshot);
        },
        [playAuthoritativeRecordData],
    );
    const drainPendingAuthoritativeRecords = useCallback(
        async (stateAfterSnapshot: PlaySnapshot): Promise<boolean> => {
            const pending = [...pendingAuthoritativeRecords.entries()]
                .filter(([sequence]) => sequence <= stateAfterSnapshot.latestSequence)
                .sort(([a], [b]) => a - b);
            let playedAny = false;
            for (const [sequence, pendingRecord] of pending) {
                const played = await playAuthoritativeRecordData(
                    pendingRecord.record,
                    pendingRecord.stateAfterSnapshot ??
                        (sequence === stateAfterSnapshot.latestSequence ? stateAfterSnapshot : undefined),
                );
                pendingAuthoritativeRecords.delete(sequence);
                playedAny ||= played;
            }
            return playedAny;
        },
        [pendingAuthoritativeRecords, playAuthoritativeRecordData],
    );

    const reconcileLiveSnapshot = useCallback(
        async (
            nextSnapshot: PlaySnapshot,
            options?: {
                journalEntry?: PlaySnapshot["journalTail"][number];
                forceBoardRebuild?: boolean;
                /** Redacted for another seat (a local model's action response): kept out of the view's journal. */
                otherViewer?: boolean;
            },
        ) => {
            // An attached action can arrive ahead of its predecessors. Queue it with the missing
            // journal entries so a lap transition cannot run before the action that ended the lap.
            if (!options?.otherViewer) journalBook.rememberSnapshot(nextSnapshot);
            await waitForAuthoritativePlayback();
            if (nextSnapshot.gameId !== gameId || isOlderRankedSnapshot(nextSnapshot, snapshotRef.current)) return;
            const presented = await playMissingRankedSnapshotRecords(
                nextSnapshot,
                snapshotRef.current,
                playAuthoritativeRecord,
                options?.journalEntry,
            );
            if (!presented && options?.journalEntry?.sequence === nextSnapshot.latestSequence) {
                rememberAuthoritativeRecord(options.journalEntry, { stateAfterSnapshot: nextSnapshot });
            }
            await waitForAuthoritativePlayback();
            applySnapshot(nextSnapshot, { forceBoardRebuild: options?.forceBoardRebuild, skipBoardRebuild: presented });
        },
        [
            applySnapshot,
            gameId,
            journalBook,
            playAuthoritativeRecord,
            rememberAuthoritativeRecord,
            waitForAuthoritativePlayback,
        ],
    );
    const refreshSnapshot = useCallback(async () => {
        const nextSnapshot = await fetchRankedPlaySnapshot(gameId);
        // undefined = the game is still drafting (204); there is nothing to reconcile against yet.
        if (nextSnapshot) await reconcileLiveSnapshot(nextSnapshot);
    }, [gameId, reconcileLiveSnapshot]);

    const clearReplayTimers = useCallback(() => {
        replayTimersRef.current.forEach(window.clearTimeout);
        replayTimersRef.current = [];
    }, []);

    useEffect(() => {
        const connection = manager.onLoadingChanged.connect((loading) => {
            setPixiReady(!loading);
        });
        return () => {
            connection.disconnect();
        };
    }, [manager]);

    useEffect(() => {
        const connection = manager.onPlayerNotice.connect((message) => {
            if (message) {
                setError(message);
            }
        });
        return () => {
            connection.disconnect();
        };
    }, [manager]);

    useEffect(() => {
        const connection = manager.onSelectionCombined.connect(({ unit }) => {
            setSelectedUnitId(unit?.id ?? "");
        });
        return () => {
            connection.disconnect();
        };
    }, [manager]);

    useEffect(
        () => () => {
            clearReplayTimers();
        },
        [clearReplayTimers],
    );

    useEffect(() => {
        if (!snapshot || !pixiReady) {
            return;
        }
        // While the replay engine owns the scene, this snapshot may still describe the opening board.
        if (replayOnly && replayPlaybackActive) {
            return;
        }
        let cancelled = false;
        void (async () => {
            const playedPendingRecords = await drainPendingAuthoritativeRecords(snapshot);
            await waitForAuthoritativePlayback();
            if (cancelled || snapshotRef.current !== snapshot) {
                return;
            }
            const recoverPlayback =
                authoritativePlayback.recoverySequence !== undefined &&
                snapshot.latestSequence >= authoritativePlayback.recoverySequence;
            const forceBoardRebuild = forceBoardRebuildRef.current || recoverPlayback;
            forceBoardRebuildRef.current = false;
            if (recoverPlayback) authoritativePlayback.recoverySequence = undefined;
            // The scene restores placement selection, including its drag origin, if it rebuilds.
            // Re-selecting from the sidebar after every poll restarted a drag under the cursor.
            manager.ApplyAuthoritativeSnapshot(toSceneSnapshot(snapshot), {
                // A forced resync (post-rejection desync heal) must win over skipBoardRebuild.
                skipBoardRebuild: !forceBoardRebuild && (skipBoardRebuildRef.current || playedPendingRecords),
                forceBoardRebuild,
            });
        })();
        return () => {
            cancelled = true;
        };
    }, [
        authoritativePlayback,
        drainPendingAuthoritativeRecords,
        manager,
        pixiReady,
        replayOnly,
        replayPlaybackActive,
        snapshot,
        toSceneSnapshot,
        waitForAuthoritativePlayback,
    ]);

    // Once the match is over the board no longer changes, so the fallback poll stops; a co-op sandbox keeps it
    // for its rematch flow. A results screen left open used to request a snapshot every 4s indefinitely.
    const matchFinished = !!snapshot && (snapshot.fightFinished || snapshot.phase === PlayPhase.FINISHED);
    useEffect(() => {
        if (replayOnly || (matchFinished && !sandboxCoop)) {
            return undefined;
        }
        let cancelled = false;
        let firstPoll = true;
        let lastPollAt = 0;

        // Periodic snapshot refresh as a fallback — keeps the board in sync even if SSE
        // drops or lags. It is fully disarmed while the tab is hidden, then catches up immediately
        // when the player returns instead of waking every four seconds just to branch out.
        // While the event stream is live the poll only resyncs every 30s (snapshotPollPolicy.ts).
        const pollSnapshot = () => {
            if (cancelled) return;
            const now = Date.now();
            if (!shouldPollSnapshot({ now, streamDataAt: streamDataAtRef.current, lastPollAt, matchFinished })) return;
            lastPollAt = now;
            const initial = firstPoll;
            firstPoll = false;
            refreshSnapshot()
                .then(() => {
                    if (cancelled) return;
                    setGameUnavailable(false);
                    if (!initial) return;
                    setStatus("Connected");
                    setError("");
                })
                .catch((err: unknown) => {
                    if (cancelled) return;
                    if (isGameGoneError(err)) setGameUnavailable(true);
                    if (!initial) return;
                    setStatus("Snapshot failed");
                    setError((err as Error).message || "Unable to load play snapshot");
                });
        };
        const stopPolling = startVisibleInterval(pollSnapshot, 4_000);

        return () => {
            cancelled = true;
            stopPolling();
        };
    }, [matchFinished, refreshSnapshot, replayOnly, sandboxCoop]);

    useEffect(() => {
        // The preview session (/preview/placement) has no event stream to connect to — its snapshot lives
        // in memory and every action returns the next one, so the 4s poll above is the whole sync story.
        if (replayOnly || isPreviewPlayGame(gameId)) {
            return undefined;
        }
        let closed = false;
        let retryTimer: number | undefined;
        let playbackQueue = Promise.resolve();
        const aimReceiver = new OpponentAimReceiver();
        let serverClockOffset = Infinity;

        const connect = async () => {
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            let failedStatus = 0;
            // The server sends a heartbeat every second. A stream that stays silent for longer than STREAM_STALL_MS
            // stalled without closing (a proxy or network hiccup); reconnect rather than rely on the fallback poll.
            let lastDataAt = Date.now();
            let stalled = false;
            // Paused in hidden tabs; on return it checks at once, so a stream suspended with the page reconnects.
            const stopWatchdog = startVisibleInterval(() => {
                if (Date.now() - lastDataAt < STREAM_STALL_MS) return;
                stalled = true;
                controller.abort();
            }, 5_000);
            try {
                setStatus("Connecting");
                // Resume where the view's journal is complete, not at its latest sequence: a heartbeat can move that
                // past events the stream never delivered, and their entries would be missing from compact frames.
                const response = await fetch(playEventsUrl(gameId, journalBook.coveredThrough()), {
                    cache: "no-cache",
                    headers: rankedEventHeaders(),
                    mode: "cors",
                    signal: controller.signal,
                });

                if (!response.ok || !response.body) {
                    failedStatus = response.status;
                    // 429: the game already has as many spectators as the server accepts. Say so and back off
                    // instead of hammering it every second.
                    throw new Error(
                        response.status === 429
                            ? t("Too many people are watching this match. Trying again shortly.")
                            : `Event stream failed: ${response.status}`,
                    );
                }

                setStatus("Connected");
                setError("");
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";

                while (!closed) {
                    const { done, value } = await reader.read();
                    if (done) throw new Error("Event stream disconnected");
                    lastDataAt = Date.now();
                    streamDataAtRef.current = lastDataAt;

                    buffer += decoder.decode(value, { stream: true });
                    const frames = buffer.split("\n\n");
                    buffer = frames.pop() ?? "";
                    for (const frame of frames) {
                        const parsed = parseRankedPlaySseFrame(frame);
                        if (!parsed) continue;
                        // Frames arrive in sequence order, so every entry a compact frame's tail needs is known.
                        const event = journalBook.complete(parsed);
                        if (event.serverTimeMs > 0)
                            serverClockOffset = Math.min(serverClockOffset, Date.now() - event.serverTimeMs);

                        if (event.kind === PlayEventKind.MOVE_INTENT) {
                            if (document.hidden || event.sequence !== latestSequenceRef.current) continue;
                            if (event.intent?.aimKind) {
                                const snap = snapshotRef.current;
                                const age = Number.isFinite(serverClockOffset)
                                    ? Math.max(0, Date.now() - event.serverTimeMs - serverClockOffset)
                                    : 0;
                                const aim = aimReceiver.read(event, snap ?? undefined, performance.now(), age);
                                if (aim) manager.SetOpponentAim(aim);
                            } else {
                                const view = readOpponentIntent(event.intent);
                                if (view.kind === "spell") {
                                    manager.SetOpponentSpellIntent({ unitId: view.unitId, spellName: view.spellName });
                                    manager.SetOpponentMoveIntent(undefined);
                                } else if (view.kind === "clear-spell") manager.SetOpponentSpellIntent(undefined);
                                else if (view.kind === "move")
                                    manager.SetOpponentMoveIntent({ unitId: view.unitId, cell: view.cell });
                                else manager.SetOpponentMoveIntent(undefined);
                            }
                            continue;
                        }

                        latestSequenceRef.current = Math.max(latestSequenceRef.current, event.sequence);
                        manager.SetOpponentAim(undefined);
                        aimSenderRef.current?.reset();
                        playbackQueue = playbackQueue
                            .then(async () => {
                                if (closed) return;
                                if (event.snapshot) {
                                    await waitForAuthoritativePlayback();
                                    if (!closed) {
                                        await reconcileLiveSnapshot(event.snapshot, {
                                            journalEntry: event.journalEntry,
                                        });
                                    }
                                } else if (!(await playAuthoritativeRecord(event.journalEntry))) {
                                    rememberAuthoritativeRecord(event.journalEntry);
                                }
                                const sseError = rejectionErrorFromPlayEvent(event);
                                if (sseError && !closed) setError(sseError);
                            })
                            .catch((err: unknown) => {
                                if (!closed) setError(err instanceof Error ? err.message : "Playback failed");
                            });
                    }
                }
            } catch (err: unknown) {
                streamDataAtRef.current = 0;
                manager.SetOpponentAim(undefined);
                aimReceiver.reset();
                aimSenderRef.current?.reset();
                if (!closed && (stalled || (err as Error).name !== "AbortError")) {
                    setStatus("Reconnecting");
                    setError(stalled ? "Event stream stalled" : (err as Error).message || "Event stream disconnected");
                    retryTimer = window.setTimeout(connect, stalled ? 0 : eventStreamRetryDelayMs(failedStatus));
                }
            } finally {
                stopWatchdog();
            }
        };

        void connect();

        return () => {
            closed = true;
            streamDataAtRef.current = 0;
            if (retryTimer) {
                window.clearTimeout(retryTimer);
            }
            abortRef.current?.abort();
        };
    }, [
        gameId,
        journalBook,
        manager,
        playAuthoritativeRecord,
        rememberAuthoritativeRecord,
        reconcileLiveSnapshot,
        waitForAuthoritativePlayback,
        replayOnly,
    ]);

    const myPlayer = useMemo(() => snapshot?.players.find((player) => player.team === userTeam), [snapshot, userTeam]);
    const isObserver = replayOnly || userTeam === TeamVals.NO_TEAM || !myPlayer;
    // Detect a vs-AI match two ways: the local "just created this via Play vs AI" marker (works even
    // before the snapshot names an opponent) and the server-assigned bot-seat prefix in either seat
    // (works after refresh or from an observer snapshot without depending on player order). Match
    // identity is kept separate from CTA eligibility; only participants get the rematch action below.
    const isVsAiMatch = useMemo(() => {
        if (isMarkedVsAiGame(gameId)) {
            return true;
        }
        return hasAiSeatPlayer(snapshot?.players);
    }, [gameId, snapshot]);
    // The AI opponent's identity, tier first: the seat playerId in the snapshot encodes the difficulty
    // ("ai:v0.8:brutal:…" — authoritative, survives refresh/other browsers); the local marker covers the
    // pre-snapshot window. Legacy tier-less seats degrade to their version-only label, e.g. "AI (v0.8)".
    const aiSeatPlayerId = useMemo(() => findAiSeatPlayerId(snapshot?.players), [snapshot]);
    const vsAiDifficulty = useMemo<VsAiDifficulty | undefined>(
        () => getAiSeatDifficulty(aiSeatPlayerId) ?? getMarkedVsAiDifficulty(gameId),
        [aiSeatPlayerId, gameId],
    );
    const vsAiOpponentLabel = useMemo(() => {
        if (vsAiDifficulty) {
            return vsAiDifficultyLabel(vsAiDifficulty);
        }
        return aiOpponentLabel(aiSeatPlayerId) ?? (isVsAiMatch ? "AI" : undefined);
    }, [aiSeatPlayerId, isVsAiMatch, vsAiDifficulty]);
    // Where "back" leads depends on how the viewer got here (owner 2026-08-06): a watcher who came
    // through a lobby room returns to THAT lobby; any other observer (the website's Watch links do a
    // full page load, so they carry no router state) goes to the website's main page; participants
    // keep the ranked play screen (or match history for a portal replay).
    const location = useLocation();
    const observerOrigin = (location.state ?? null) as { from?: string; lobbyId?: string } | null;
    const cameFromLobby = observerOrigin?.from === "lobby";
    // A spectator who followed a friend's "Spectate" goes back to the arena with the friends panel open.
    const cameFromFriends = observerOrigin?.from === "friends";
    // Spectators leave the way they came in: their lobby, the friends panel, or THIS deployment's website
    // (it used to be production's even on the test server) — see spectatorExitFor.
    const stopWatching = useStopWatching();
    const handleBackToLobby = useCallback(() => {
        if (isObserver && !replayOnly) {
            stopWatching();
            return;
        }
        navigate(replayOnly ? "/portal" : "/play");
    }, [navigate, replayOnly, isObserver, stopWatching]);
    const handlePlayAgainVsAi = useCallback(async () => {
        // Always rematch the default AI (no difficulty tiers) — matches the tier-less "Play vs AI" entry.
        // The just-finished match's result write (game doc -> finished, both players' inGameId released)
        // is fire-and-forget on the server (play_session.ts tryWriteGameResult) so it can still be
        // in flight the instant this overlay's button becomes clickable. A same-tick click then hits a
        // 409 "Already in game" against the account's own about-to-clear membership. Retry with backoff
        // instead of surfacing a scary error for what is normally a sub-second race.
        const RETRY_ATTEMPTS = 4;
        const RETRY_DELAY_MS = 800;
        let lastError: unknown;
        for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt += 1) {
            try {
                const game = await createVsAiGame();
                const nextGameId = game.id;
                if (!nextGameId) {
                    throw new Error("AI match response was incomplete");
                }
                // Remembered the same way the initial Play-vs-AI entry (MatchmakingRoute) does, so the
                // new match's pick phase can label the opponent as the AI (version-only, tier-less seat).
                markVsAiGame(nextGameId);
                navigate(`/game/${nextGameId}`);
                return;
            } catch (err) {
                lastError = err;
                if (attempt < RETRY_ATTEMPTS) {
                    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
                }
            }
        }
        throw lastError instanceof Error ? lastError : new Error("Unable to start an AI match");
    }, [navigate]);
    const selectedUnit = useMemo(
        () => snapshot?.units.find((unit) => unit.id === selectedUnitId),
        [selectedUnitId, snapshot],
    );
    const currentUnit = useMemo(() => snapshot?.units.find((unit) => unit.id === snapshot.currentUnitId), [snapshot]);
    const ready = !isObserver && !!myPlayer && !!snapshot?.readyPlayerIds.includes(myPlayer.playerId);
    const canSubmit = !!snapshot && !isObserver && !!myPlayer && !busy;
    const hasSnapshot = !!snapshot;
    const snapshotFightStarted =
        !!snapshot &&
        (snapshot.fightStarted || snapshot.phase === PlayPhase.PLAY || snapshot.phase === PlayPhase.FINISHED);
    // A replay seeds React with the opening snapshot and leaves it there until playback ends, so the
    // battle log (mounted only once the fight chrome is up) never appeared while you were watching.
    const gameStarted = snapshotFightStarted || (replayPlaybackActive && replayFightVisible);
    // Exit rules (plan §5): what leaving counts as for this seat right now, for the dialogs, the Alt strip and the toast.
    const exitStanding = useMemo<IExitStanding | undefined>(
        () => (snapshot && myPlayer && !isObserver ? exitStandingFromSnapshot(snapshot, myPlayer.playerId) : undefined),
        [isObserver, myPlayer, snapshot],
    );
    // This player's own vs-AI fight: the bot's turns are searched in this browser while the server agrees
    // (src/botBrain); the server's workers take any turn the page cannot answer. Placement counts, so the page is
    // ready before the bot's first turn.
    useBrowserBotBrain(
        gameId,
        isVsAiMatch &&
            !isObserver &&
            !sandboxCoop &&
            !matchFinished &&
            (snapshot?.phase === PlayPhase.PLACEMENT || snapshot?.phase === PlayPhase.PLAY),
    );
    // Closing the tab mid-match is leaving too: in ranked the browser asks first. Friend sandboxes leave freely.
    useLeaveGuard(
        !!exitStanding?.ranked &&
            !sandboxCoop &&
            !replayOnly &&
            !snapshot?.fightFinished &&
            (snapshot?.phase === PlayPhase.PLACEMENT || snapshot?.phase === PlayPhase.PLAY),
    );
    // One presence clock for the whole view: the matchup strip wears it beside each name, and the floating
    // banner says the same thing in full while that strip is still off screen (ranked placement).
    const connectionNotices = useOpponentConnectionNotices(snapshot, viewerTeam, aiSeatPlayerId);
    const connectionBySeat = useMemo(() => {
        const labels = new Map<string, OpponentConnectionLabel>();
        for (const notice of connectionNotices) {
            labels.set(notice.playerId, opponentConnectionLabel(notice, connectionSeatName(notice.team, viewerTeam)));
        }
        return labels;
    }, [connectionNotices, viewerTeam]);

    const battleMatchupPlayers = useMemo<readonly MatchupPlayer[]>(
        () =>
            snapshot?.players.map((player) => ({
                playerId: player.playerId,
                team: player.team as TeamType,
                // A bot seat has no public ranked profile; preserve its difficulty/version label instead of
                // making the strip wait on a request that will correctly return 404.
                label: player.playerId === aiSeatPlayerId ? vsAiOpponentLabel : undefined,
                isAi: player.playerId === aiSeatPlayerId,
                connection: connectionBySeat.get(player.playerId),
            })) ?? [],
        [aiSeatPlayerId, connectionBySeat, snapshot, vsAiOpponentLabel],
    );

    useEffect(registerBattleSystemControls, []);

    // "Iron and Silk" runs from the match being found until the first turn. The route hands the flag over
    // once the board is up; from here it is simply "we have a board and the fight has not started", which is
    // placement. It goes quiet the moment the fight begins, and a replay never plays it — the outcome is
    // already decided, so there is no tension to score.
    useEffect(() => {
        const next = boardViewPrefightMusic({ replayOnly, hasSnapshot });
        if (next !== undefined) {
            setPrefightMusicActive(next);
        }
    }, [replayOnly, hasSnapshot]);
    useEffect(() => () => setPrefightMusicActive(false), []);

    // The draft route keeps the finished draft on screen while this view loads behind it. Tell it once there is
    // something real to show: the board (a snapshot with Pixi loaded) or the reason there cannot be one.
    const readyToShow = gameUnavailable || (hasSnapshot && pixiReady) || (!hasSnapshot && !!error);
    useEffect(() => {
        if (readyToShow) {
            onReadyToShow?.();
        }
    }, [onReadyToShow, readyToShow]);

    const sendPlayAction = useCallback(
        async (payload: PlayAction, options?: { authorization?: string; silent?: boolean }): Promise<boolean> => {
            const isModelSubmission =
                !!options?.authorization &&
                effectiveLocalModelConfig.enabled &&
                payload.team === effectiveLocalModelConfig.modelTeam;
            const isSilent = options?.silent === true;
            if (isObserver && !isModelSubmission) {
                if (!isSilent) {
                    setError("Observer mode is read-only");
                }
                return false;
            }
            if (hasOffGridSubmitCell(payload)) {
                if (!isSilent) {
                    setError("Dropped an action with an off-grid cell");
                }
                return false;
            }
            if (!canSubmitRankedBoardAction(snapshotRef.current, payload)) {
                await waitForAuthoritativePlayback();
                const current = snapshotRef.current;
                if (current && !isModelSubmission) await reconcileLiveSnapshot(current, { forceBoardRebuild: true });
                return false;
            }
            // Placement drops are already on the board. Waiting on the spinner here disabled the next
            // drag and rebuilt the HUD for every cell, which is the lag during ranked placement.
            const showsSubmitSpinner =
                !isModelSubmission && !isSilent && !placementActionSkipsSubmitSpinner(payload.type);
            if (showsSubmitSpinner) {
                setBusy(true);
            }
            if (!isSilent) {
                setError("");
            }
            try {
                // Integrity telemetry rides every real action, never the heartbeat: evidence only (inputTelemetry.ts).
                const readinessIntent = !sandboxCoop
                    ? captureRankedReadinessIntent(snapshotRef.current, payload.team ?? TeamVals.NO_TEAM, payload.type)
                    : undefined;
                const telemetry = payload.type === PlayActionType.PING ? undefined : takeInputTelemetry();
                const result = await sendRankedReadinessWithRetry(
                    telemetry
                        ? {
                              ...payload,
                              inputSource: payload.inputSource ?? telemetry.inputSource,
                              pointerEvents: telemetry.pointerEvents,
                              tabHidden: telemetry.tabHidden,
                          }
                        : payload,
                    readinessIntent,
                    {
                        send: async (action) => {
                            // The view's own actions ask only for the journal entries it lacks (journalTailBook.ts).
                            // A local model's responses are redacted for its own seat: full tails, kept out of the book.
                            if (isModelSubmission) return sendRankedPlayAction(gameId, action, options);
                            const journalAfter = journalBook.coveredThrough();
                            const response = await sendRankedPlayAction(
                                gameId,
                                journalAfter > 0 ? { ...action, journalAfter } : action,
                                options,
                            );
                            return journalBook.completeResponse(response);
                        },
                        refresh: async () => {
                            const fresh = await fetchRankedPlaySnapshot(gameId);
                            if (fresh) await reconcileLiveSnapshot(fresh);
                        },
                        getSnapshot: () => snapshotRef.current,
                        newActionId: uuidv4,
                    },
                );
                latestSequenceRef.current = Math.max(latestSequenceRef.current, result.sequence);
                if (payload.type === PlayActionType.PING && result.accepted) {
                    return true;
                }
                if (
                    result.accepted &&
                    payload.type === PlayActionType.MOVE_UNIT &&
                    payload.reason === PLAY_MOVE_CONTINUE_TURN_REASON
                ) {
                    pendingMoveFollowUpUnitIdRef.current = payload.unitId;
                } else if (
                    !result.accepted &&
                    payload.type === PlayActionType.MOVE_UNIT &&
                    payload.reason === PLAY_MOVE_CONTINUE_TURN_REASON
                ) {
                    pendingMoveFollowUpUnitIdRef.current = undefined;
                } else if (
                    result.accepted &&
                    pendingMoveFollowUpUnitIdRef.current &&
                    payload.type !== PlayActionType.SELECT_ATTACK_TYPE
                ) {
                    pendingMoveFollowUpUnitIdRef.current = undefined;
                }
                const responseSnapshot = result.event?.snapshot;
                // A rejection means the client's view disagrees with the server (e.g. it targeted a
                // unit the server already removed -> unit_not_found). Force a full board rebuild from
                // authoritative truth so the stale/ghost state is dropped instead of the snapshot
                // short-circuiting on an unchanged signature — which otherwise leaves the client (and
                // an autobattle AI) resubmitting the same illegal action forever.
                const rejected = !result.accepted;
                if (
                    responseSnapshot &&
                    shouldApplyActionResponseSnapshotToViewer(responseSnapshot, { isModelSubmission })
                ) {
                    await reconcileLiveSnapshot(responseSnapshot, {
                        journalEntry: result.event?.journalEntry,
                        forceBoardRebuild: rejected,
                        otherViewer: isModelSubmission,
                    });
                } else {
                    if (!(await playAuthoritativeRecord(result.event?.journalEntry, responseSnapshot))) {
                        rememberAuthoritativeRecord(result.event?.journalEntry, {
                            stateAfterSnapshot: responseSnapshot,
                        });
                    }
                    await waitForAuthoritativePlayback();
                    const fresh = await fetchRankedPlaySnapshot(gameId);
                    // A fight in progress always has a snapshot; undefined would mean the game left PLAY
                    // under us (finished/abandoned), in which case there is nothing to apply.
                    if (fresh) {
                        await reconcileLiveSnapshot(fresh, { forceBoardRebuild: rejected });
                    }
                }
                // After the board shows the accepted change, so the sound lands with the new stack.
                const acceptedSound = acceptedActionSound(payload.type, result.accepted);
                if (acceptedSound) playGameSound(acceptedSound);
                if (
                    rejected &&
                    isRecoveredRankedReadinessRejection(readinessIntent, result.rejectionReason, snapshotRef.current)
                ) {
                    setError("");
                    return true;
                }
                if (rejected) {
                    pendingTurnResolutionRef.current = false;
                    const reason = result.rejectionReason || result.message || "Action rejected";
                    // "fight_not_started" is a pure client/server startup race — an action (e.g. from the
                    // autobattle AI toggle) submitted in the last few ms before the server's fightStarted
                    // flag flips at the placement -> fight transition. The board resync below already
                    // recovers it on the next turn, so surfacing the raw engine reason code here just
                    // scared players with an alarming red "fight_not_started" banner for a condition that
                    // silently self-heals. Every other rejection reason is still shown as-is.
                    if (reason !== "fight_not_started") {
                        setError(playerFacingRejection(result.rejectionReason, result.message) || reason);
                    }

                    const continuedMoveUnitId = pendingMoveFollowUpUnitIdRef.current;
                    if (shouldRecoverRejectedMoveFollowUp(continuedMoveUnitId, payload)) {
                        // The move already landed, so re-deciding from the changed board can only produce
                        // another incompatible continuation. Close that exact unit's turn at the server's
                        // latest sequence; the response snapshot then releases the normal action gate.
                        pendingMoveFollowUpUnitIdRef.current = undefined;
                        rejectionStreakRef.current = { key: "", count: 0 };
                        if (snapshotRef.current?.currentUnitId === continuedMoveUnitId) {
                            const recovery = await sendRankedPlayAction(
                                gameId,
                                {
                                    ...payload,
                                    actionId: uuidv4(),
                                    type: PlayActionType.END_TURN,
                                    unitId: continuedMoveUnitId,
                                    targetUnitId: "",
                                    attackFrom: undefined,
                                    path: [],
                                    targetCells: [],
                                    reason: "manual",
                                    expectedSequence: latestSequenceRef.current,
                                    inputSource: PlayInputSource.CLIENT_RETRY,
                                },
                                options,
                            ).catch(() => undefined);
                            if (recovery?.event?.snapshot) {
                                await reconcileLiveSnapshot(recovery.event.snapshot, {
                                    journalEntry: recovery.event.journalEntry,
                                    forceBoardRebuild: true,
                                });
                            }
                        }
                        return false;
                    }

                    // Escape hatch: if the SAME turn keeps getting rejected, the submitter (usually the
                    // autobattle AI) is stuck re-proposing an action the server won't accept. Force a
                    // server-authoritative END_TURN to skip the active unit so the fight can't deadlock.
                    // Key the streak on the action's IDENTITY (active unit + action type), NOT on
                    // expectedSequence: in a sequence_mismatch storm the server-reported sequence advances
                    // on every retry, so an expectedSequence key reset the count to 1 each time and the
                    // escape never tripped. Unit+type stays constant across the doomed resubmits.
                    const streakKey = `${snapshotRef.current?.currentUnitId ?? ""}:${payload.type}`;
                    const streak = rejectionStreakRef.current;
                    if (streak.key === streakKey) {
                        streak.count += 1;
                    } else {
                        rejectionStreakRef.current = { key: streakKey, count: 1 };
                    }
                    const activeUnitId = snapshotRef.current?.currentUnitId;
                    if (
                        rejectionStreakRef.current.count >= 3 &&
                        payload.type !== PlayActionType.END_TURN &&
                        activeUnitId
                    ) {
                        rejectionStreakRef.current = { key: "", count: 0 };
                        const escape = await sendRankedPlayAction(
                            gameId,
                            {
                                ...payload,
                                actionId: uuidv4(),
                                type: PlayActionType.END_TURN,
                                unitId: activeUnitId,
                                targetUnitId: "",
                                attackFrom: undefined,
                                path: [],
                                targetCells: [],
                                expectedSequence: latestSequenceRef.current,
                                inputSource: PlayInputSource.CLIENT_RETRY,
                            },
                            options,
                        ).catch(() => undefined);
                        if (escape?.event?.snapshot) {
                            await reconcileLiveSnapshot(escape.event.snapshot, {
                                journalEntry: escape.event.journalEntry,
                                forceBoardRebuild: true,
                            });
                        }
                    }
                    return false;
                }
                rejectionStreakRef.current = { key: "", count: 0 };
                return true;
            } catch (err: unknown) {
                pendingTurnResolutionRef.current = false;
                if (payload.type === PlayActionType.MOVE_UNIT && payload.reason === PLAY_MOVE_CONTINUE_TURN_REASON) {
                    pendingMoveFollowUpUnitIdRef.current = undefined;
                }
                if (!isSilent) {
                    setError((err as Error).message || "Unable to submit action");
                }
                return false;
            } finally {
                if (showsSubmitSpinner) {
                    setBusy(false);
                }
            }
        },
        [
            gameId,
            isObserver,
            effectiveLocalModelConfig.enabled,
            effectiveLocalModelConfig.modelTeam,
            journalBook,
            playAuthoritativeRecord,
            reconcileLiveSnapshot,
            rememberAuthoritativeRecord,
            waitForAuthoritativePlayback,
            sandboxCoop,
        ],
    );

    const buildActionEnvelope = useCallback(
        (team: TeamType = userTeam) => {
            const isModelTeam = effectiveLocalModelConfig.enabled && team === effectiveLocalModelConfig.modelTeam;
            if (isObserver && !isModelTeam) {
                return undefined;
            }
            const latestSnapshot = snapshotRef.current;
            const currentPlayer = latestSnapshot?.players.find((player) => player.team === team);
            if (!latestSnapshot || !currentPlayer) {
                return undefined;
            }
            return {
                actionId: uuidv4(),
                gameId,
                playerId: currentPlayer.playerId,
                expectedSequence: latestSequenceRef.current || latestSnapshot.latestSequence,
                team,
            };
        },
        [gameId, isObserver, effectiveLocalModelConfig.enabled, effectiveLocalModelConfig.modelTeam, userTeam],
    );

    const readinessSubmissions = useRef(new RankedReadinessSubmissions());

    const queueActionSubmission = useCallback((submit: () => Promise<void>): Promise<void> => {
        return actionQueueRef.current.submit(submit);
    }, []);

    const submitProtocolActionForTeam = useCallback(
        async (action: Partial<PlayAction>, team: TeamType, authorization?: string, options?: { silent?: boolean }) => {
            const send = async () => {
                const envelope = buildActionEnvelope(team);
                if (!envelope) return false;
                const payload = { ...envelope, type: PlayActionType.UNKNOWN, ...action };
                if (payload.type === PlayActionType.PING) {
                    // Keep-alives run alongside gameplay, so their failures must not use the turn
                    // rejection handler (which can unlock/rebuild a board or request END_TURN).
                    return submitRankedHeartbeat(
                        () => sendRankedPlayAction(gameId, payload, { authorization }),
                        (sequence) => {
                            latestSequenceRef.current = Math.max(latestSequenceRef.current, sequence);
                        },
                    );
                }
                return sendPlayAction(payload, { authorization, silent: options?.silent });
            };
            if (!sandboxCoop && isRankedReadinessAction(action.type)) {
                const intent = captureRankedReadinessIntent(snapshotRef.current, team, action.type);
                if (intent) {
                    return (
                        (await readinessSubmissions.current.submit(
                            intent,
                            () => snapshotRef.current,
                            queueActionSubmission,
                            send,
                        )) ?? false
                    );
                }
                return false;
            }
            return actionQueueRef.current.submit(send, action.type);
        },
        [buildActionEnvelope, gameId, queueActionSubmission, sendPlayAction, sandboxCoop],
    );

    const submitProtocolAction = useCallback(
        async (action: Partial<PlayAction>) => {
            return submitProtocolActionForTeam(action, userTeam);
        },
        [submitProtocolActionForTeam, userTeam],
    );

    const submitGameActionForTeam = useCallback(
        async (
            action: GameAction,
            team: TeamType,
            authorization?: string,
            transportOptions?: SceneGameActionTransportOptions,
            inputSource?: number,
        ) => {
            if (action.type === "start_fight" && !sandboxCoop) {
                const current = snapshotRef.current;
                if (current?.phase === PlayPhase.PLACEMENT) {
                    await submitProtocolActionForTeam(
                        {
                            type: rankedPlacementLockActionType(current),
                            ...(inputSource !== undefined ? { inputSource } : {}),
                        },
                        team,
                        authorization,
                    );
                }
                return;
            }
            await queueActionSubmission(async () => {
                const envelope = buildActionEnvelope(team);
                if (!envelope) return;

                await sendPlayAction(
                    {
                        ...createPlayActionFromGameAction(action, envelope, transportOptions),
                        ...(inputSource !== undefined ? { inputSource } : {}),
                    },
                    authorization ? { authorization } : undefined,
                );
            });
        },
        [buildActionEnvelope, queueActionSubmission, sendPlayAction, sandboxCoop, submitProtocolActionForTeam],
    );

    const submitGameAction = useCallback(
        async (action: GameAction, transportOptions?: SceneGameActionTransportOptions, inputSource?: number) => {
            await submitGameActionForTeam(action, userTeam, undefined, transportOptions, inputSource);
        },
        [submitGameActionForTeam, userTeam],
    );

    useEffect(() => {
        if (!effectiveLocalModelConfig.enabled || !effectiveLocalModelConfig.authorization) {
            return undefined;
        }

        const pingModelPlayer = () => {
            void submitProtocolActionForTeam(
                { type: PlayActionType.PING, expectedSequence: 0 },
                effectiveLocalModelConfig.modelTeam,
                effectiveLocalModelConfig.authorization,
                { silent: true },
            );
        };
        return startVisibleInterval(pingModelPlayer, 8_000);
    }, [
        gameId,
        effectiveLocalModelConfig.authorization,
        effectiveLocalModelConfig.enabled,
        effectiveLocalModelConfig.modelTeam,
        submitProtocolActionForTeam,
    ]);

    useEffect(() => {
        if (isObserver || !hasSnapshot) {
            return undefined;
        }

        const pingHumanPlayer = () => {
            void submitProtocolActionForTeam({ type: PlayActionType.PING, expectedSequence: 0 }, userTeam, undefined, {
                silent: true,
            });
        };
        return startVisibleInterval(pingHumanPlayer, 8_000);
    }, [gameId, hasSnapshot, isObserver, submitProtocolActionForTeam, userTeam]);

    useEffect(() => {
        installInputTelemetry();
    }, []);

    const transport = useCallback<SceneGameActionTransport>(
        (action, transportOptions) => {
            // Auto-expire the turn-resolution gate: if it has been pending too long, the submit/playback
            // chain that should have cleared it is stuck. Don't block submissions forever (which would
            // silently freeze an autobattle AI) — treat a long-pending gate as stale and proceed.
            if (pendingTurnResolutionRef.current && Date.now() - pendingTurnResolutionSinceRef.current > 6000) {
                pendingTurnResolutionRef.current = false;
            }
            if (pendingTurnResolutionRef.current) {
                return {
                    handled: true,
                    completed: false,
                    message: "Waiting for server turn update",
                };
            }

            const actionTeam = teamForAction(snapshotRef.current, action);
            const isModelSubmission =
                effectiveLocalModelConfig.enabled &&
                effectiveLocalModelConfig.authorization &&
                actionTeam === effectiveLocalModelConfig.modelTeam &&
                isLocalModelAction(action);

            if (actionTeam !== undefined && actionTeam !== userTeam && !isModelSubmission) {
                return {
                    handled: true,
                    completed: false,
                    message:
                        action.type === "place_unit" ||
                        action.type === "place_barrel" ||
                        action.type === "unplace_barrel" ||
                        action.type === "delete_unit" ||
                        action.type === "split_unit"
                            ? "Opponent placement is controlled by the opponent"
                            : "Opponent turn is controlled by the opponent",
                };
            }

            // Drop a turn action whose unit is no longer the one the server has active. The active unit
            // can advance (a new snapshot lands) between the AI picking an action and submitting it, so a
            // stale-unit action would be rejected as unit_not_active. Returning not-completed lets the AI
            // re-trigger for the actually-active unit instead of burning a doomed submit.
            const controlledUnitId = controlledUnitIdForAction(action);
            const latestSnap = snapshotRef.current;
            const continuesMovedUnitTurn = action.type === "move_unit" && transportOptions?.continueTurn === true;
            if (
                isTurnResolvingAction(action) &&
                controlledUnitId &&
                latestSnap?.phase === PlayPhase.PLAY &&
                latestSnap.currentUnitId &&
                latestSnap.currentUnitId !== controlledUnitId
            ) {
                return { handled: true, completed: false, message: "Not this unit's turn" };
            }
            if (isModelSubmission) {
                if (continuesMovedUnitTurn && controlledUnitId) {
                    pendingMoveFollowUpUnitIdRef.current = controlledUnitId;
                }
                if (isTurnResolvingAction(action) && !continuesMovedUnitTurn) {
                    pendingTurnResolutionRef.current = true;
                    pendingTurnResolutionSinceRef.current = Date.now();
                }
                void submitGameActionForTeam(
                    action,
                    effectiveLocalModelConfig.modelTeam,
                    effectiveLocalModelConfig.authorization,
                    transportOptions,
                    PlayInputSource.LOCAL_MODEL,
                );
                return { handled: true, completed: true };
            }
            if (isObserver) {
                return { handled: true, completed: false, message: "Observer mode is read-only" };
            }
            if (continuesMovedUnitTurn && controlledUnitId) {
                pendingMoveFollowUpUnitIdRef.current = controlledUnitId;
            }
            if (isTurnResolvingAction(action) && !continuesMovedUnitTurn) {
                pendingTurnResolutionRef.current = true;
                pendingTurnResolutionSinceRef.current = Date.now();
            }
            // No in-flight gate on placement drags. Refusing a second drag while the first is airborne
            // dropped it silently on any real latency — the scene skips its local apply when completed is
            // false, and Sandbox then clears the selection, so a click within one round trip did nothing at
            // all and deselected the stack. Ordering was never the exposure: queueActionSubmission
            // serializes submissions and builds each envelope INSIDE the queued closure off a freshly read
            // sequence, and the server deliberately exempts place/split/delete from the placement sequence
            // gate ("your units, your zone, no cross-team ordering dependency"). Stale optimistic state is
            // repaired by reconciling from the authoritative snapshot — see shouldPlayAuthoritativeAction —
            // not by throwing the player's input away.
            const submission = submitGameAction(action, transportOptions, autoPlayedInputSource(action));
            return {
                handled: true,
                completed: true,
                ...(action.type === "place_unit" ? { submission } : {}),
            };
        },
        [
            isObserver,
            effectiveLocalModelConfig.authorization,
            effectiveLocalModelConfig.enabled,
            effectiveLocalModelConfig.modelTeam,
            submitGameAction,
            submitGameActionForTeam,
            userTeam,
        ],
    );

    const playLoadedRankedReplay = useCallback(
        async (replay: RankedReplay) => {
            clearReplayTimers();
            // No busy flag: it labelled the whole replay "Submitting". Nothing is submitted while one plays.
            setReplayCoverVisible(true);
            setStatus("Preparing replay");
            setError("");

            try {
                const opening = getRankedReplayInitialSnapshot(replay);
                const initialSnapshot = opening ? withReplayJournalTails([opening], replay.journal)[0] : undefined;
                if (initialSnapshot) {
                    applySnapshot(initialSnapshot, { forceBoardRebuild: true, replayRewind: true });
                    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
                }

                const sandboxReplay = createSandboxReplayFromRankedReplay(replay, {
                    shareSnapshots: true,
                    snapshotToState: (playSnapshot) =>
                        authoritativeSnapshotToSandboxSceneState(toSceneSnapshot(playSnapshot)),
                    // The whole snapshot rides along too: the board comes from the scene state above, but
                    // the combat log, the stats graph, the turn clock and the journal-driven VFX are fed
                    // from fields a scene state does not carry.
                    snapshotToAuthoritative: (playSnapshot) => toSceneSnapshot(playSnapshot),
                });

                setStatus("Replaying");
                if (sandboxReplay) {
                    const replayed = await manager.PlaySandboxReplay(sandboxReplay, undefined, {
                        onOpeningShown: () => setReplayCoverVisible(false),
                    });
                    if (replayed) {
                        setStatus("Replay complete");
                        return;
                    }
                }

                const replaySnapshots = withReplayJournalTails(collectRankedReplaySnapshots(replay), replay.journal);
                if (!replaySnapshots.length) {
                    throw new Error("Replay has no snapshots to play");
                }

                const stepDelayMs = 550;
                setReplayCoverVisible(false);
                for (let index = 0; index < replaySnapshots.length; index += 1) {
                    if (index > 0) {
                        await new Promise<void>((resolve) => {
                            const timer = window.setTimeout(() => {
                                replayTimersRef.current = replayTimersRef.current.filter((value) => value !== timer);
                                resolve();
                            }, stepDelayMs);
                            replayTimersRef.current.push(timer);
                        });
                    }
                    const replaySnapshot = replaySnapshots[index];
                    if (replaySnapshot) {
                        manager.ApplyAuthoritativeReplaySnapshot(toSceneSnapshot(replaySnapshot));
                    }
                }
                setStatus("Replay complete");
            } catch (err: unknown) {
                setStatus("Replay failed");
                setError((err as Error).message || "Unable to load replay");
            } finally {
                if (replay.currentSnapshot) {
                    applySnapshot(replay.currentSnapshot, { forceBoardRebuild: true });
                }
                setReplayCoverVisible(false);
            }
        },
        [applySnapshot, clearReplayTimers, manager, toSceneSnapshot],
    );

    const replayRankedFight = useCallback(async () => {
        // The results screen dismisses itself on the click: cover the finished board during the download too.
        setReplayCoverVisible(true);
        setStatus("Loading replay");
        setError("");
        try {
            await playLoadedRankedReplay(await fetchRankedPlayReplay(gameId));
        } catch (err: unknown) {
            setReplayCoverVisible(false);
            setStatus("Replay failed");
            setError((err as Error).message || "Unable to load replay");
        }
    }, [gameId, playLoadedRankedReplay]);

    useEffect(() => {
        if (!replayOnly) {
            return undefined;
        }

        let cancelled = false;
        replayAutoplayStartedRef.current = false;
        storedReplayRef.current = undefined;
        setGameUnavailable(false);
        setReplayCoverVisible(true);
        setStatus("Loading replay");
        setError("");

        fetchRankedPlayReplay(gameId)
            .then((replay) => {
                if (cancelled) {
                    return;
                }
                storedReplayRef.current = replay;
                const initialSnapshot = getRankedReplayInitialSnapshot(replay);
                if (!initialSnapshot) throw new Error("Replay has no snapshots to play");
                applySnapshot(initialSnapshot, { forceBoardRebuild: true });
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    setReplayCoverVisible(false);
                    setStatus("Replay unavailable");
                    setError((err as Error).message || "This match does not have a stored replay");
                    setGameUnavailable(true);
                }
            });

        return () => {
            cancelled = true;
            storedReplayRef.current = undefined;
        };
    }, [applySnapshot, gameId, replayOnly]);

    useEffect(() => {
        const replay = storedReplayRef.current;
        if (!replayOnly || !pixiReady || !snapshot || !replay || replayAutoplayStartedRef.current) {
            return;
        }
        replayAutoplayStartedRef.current = true;
        void playLoadedRankedReplay(replay);
    }, [pixiReady, playLoadedRankedReplay, replayOnly, snapshot]);

    useEffect(() => {
        if (replayOnly) {
            manager.SetGameActionTransport(undefined);
            return undefined;
        }
        manager.SetGameActionTransport(transport);
        return () => manager.SetGameActionTransport(undefined);
    }, [manager, replayOnly, transport]);

    // Co-op sandbox: a free artifact pick from the sidebar goes to the server as an ARTIFACT action (the
    // ranked scene applies it locally first). Re-armed once Pixi is up, since it lands on the live scene.
    useEffect(() => {
        if (!sandboxCoop || replayOnly || isObserver || !pixiReady) {
            manager.SetSandboxSetupTransport(undefined);
            return undefined;
        }
        manager.SetSandboxSetupTransport((pick) => {
            if (pick.kind === "artifact") {
                void submitProtocolAction({
                    type: PlayActionType.ARTIFACT,
                    team: pick.team,
                    attackType: pick.tier,
                    amount: pick.artifactId,
                });
                return;
            }
            void submitProtocolAction({ type: PlayActionType.GRID_TYPE, team: userTeam, amount: pick.gridType });
        });
        return () => manager.SetSandboxSetupTransport(undefined);
    }, [isObserver, manager, pixiReady, replayOnly, sandboxCoop, submitProtocolAction, userTeam]);

    useEffect(() => {
        if (isObserver || replayOnly) {
            manager.SetAimIntentSink(undefined);
            return undefined;
        }
        const sender = new LiveAimSender(
            () => {
                const snap = snapshotRef.current;
                const me = snap?.players.find((player) => player.team === userTeam);
                if (
                    document.hidden ||
                    !snap ||
                    !me ||
                    snap.phase !== PlayPhase.PLAY ||
                    snap.fightFinished ||
                    snap.currentTurnTeam !== userTeam ||
                    snap.latestSequence !== latestSequenceRef.current
                )
                    return undefined;
                return { playerId: me.playerId, unitId: snap.currentUnitId, sequence: snap.latestSequence };
            },
            (aim, context) => sendRankedPlayAim(gameId, { ...context, team: userTeam, aim }),
        );
        aimSenderRef.current = sender;
        manager.SetAimIntentSink((aim) => sender.update(aim));
        const onVisibility = () => {
            if (document.hidden) {
                sender.reset();
                manager.SetOpponentAim(undefined);
            }
        };
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            sender.dispose();
            aimSenderRef.current = undefined;
            manager.SetAimIntentSink(undefined);
            manager.SetOpponentAim(undefined);
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [manager, gameId, isObserver, replayOnly, userTeam]);

    const modelPlacementRunKeyRef = useRef("");
    const playerInitialPlacementRunKeyRef = useRef("");
    useEffect(() => {
        // A co-op sandbox opens with an empty army: there is nothing to auto-place.
        if (
            replayOnly ||
            isObserver ||
            !!sandboxCoop ||
            !snapshot ||
            snapshot.phase !== PlayPhase.PLACEMENT ||
            (snapshot.placementSplit && snapshot.placementStage !== 1)
        ) {
            return;
        }
        const player = snapshot.players.find((candidate) => candidate.team === userTeam);
        if (!player || snapshot.readyPlayerIds.includes(player.playerId)) {
            return;
        }
        const runKey = `${snapshot.gameId}:${player.playerId}:${snapshot.placementSplit ? snapshot.placementStage : "legacy"}`;
        if (playerInitialPlacementRunKeyRef.current === runKey) {
            return;
        }
        playerInitialPlacementRunKeyRef.current = runKey;

        void (async () => {
            for (const action of createInitialPlayerPlacementActions(snapshot, userTeam)) {
                await submitProtocolAction(action);
            }
        })();
    }, [isObserver, replayOnly, sandboxCoop, snapshot, submitProtocolAction, userTeam]);

    // "Your turn" for a player who tabbed away: flash the tab title (plus a silent OS toast) while the tab
    // is not being watched. No sound — the owner wants audio limited to the interface cues (notifications,
    // invites, panels), and a chime on every own-unit activation read as "weird sounds on attack". Seats
    // the AI is driving need no nudge. The first snapshot after a (re)load only seeds the key.
    const lastTurnKeyRef = useRef<string | undefined>(undefined);
    const seatIsAutomated = aiToggleOn || !!myPlayer?.aiControlled;
    useEffect(() => {
        if (!snapshot || isObserver || replayOnly) {
            return;
        }
        const key = yourTurnActivationKey(snapshot, userTeam);
        const previous = lastTurnKeyRef.current;
        lastTurnKeyRef.current = key;
        if (!key) {
            clearTurnAlert();
            return;
        }
        if (previous === undefined || key === previous || seatIsAutomated) {
            return;
        }
        if (isTabUnwatched()) {
            const unitName = snapshot.units.find((unit) => unit.id === snapshot.currentUnitId)?.name ?? "";
            signalYourTurn(unitName);
        }
    }, [isObserver, replayOnly, seatIsAutomated, snapshot, userTeam]);
    useEffect(() => {
        const onAttention = (): void => {
            if (!isTabUnwatched()) {
                clearTurnAlert();
            }
        };
        window.addEventListener("focus", onAttention);
        document.addEventListener("visibilitychange", onAttention);
        return () => {
            window.removeEventListener("focus", onAttention);
            document.removeEventListener("visibilitychange", onAttention);
            clearTurnAlert();
        };
    }, []);

    // Co-op sandbox: who sits where, live from the snapshot (connected / ready), named by the invite.
    const sandboxSeats = useMemo(
        () => (sandboxCoop ? sandboxCoopSeatStatuses(sandboxCoop, snapshot, viewerTeam) : []),
        [sandboxCoop, snapshot, viewerTeam],
    );
    const sandboxHasPlacedUnits = useMemo(
        () => !!snapshot?.units.some((unit) => unit.team === userTeam && unit.placed && !unit.dead),
        [snapshot, userTeam],
    );
    // The matchup strip's two sides for a co-op sandbox: the invite's seats, each annotated with where
    // they stand in the READY handshake until the fight starts (then the strip reads like a ranked one).
    const coopMatchupPlayers = useMemo<readonly MatchupPlayer[]>(
        () =>
            sandboxCoop
                ? [sandboxCoop.host, sandboxCoop.guest].map((seat) => {
                      const live = sandboxSeats.find((status) => status.team === seat.team);
                      const started = !!snapshot?.fightStarted;
                      return {
                          playerId: seat.playerId,
                          team: seat.team as TeamType,
                          label: seat.username,
                          note: started
                              ? undefined
                              : !live?.connected
                                ? t("Away")
                                : live.ready
                                  ? t("Ready")
                                  : t("Not ready"),
                          noteTone: started ? undefined : !live?.connected ? "warn" : live.ready ? "good" : "muted",
                          // While setting up, the seat's own Ready / Not ready / Away line already says it.
                          connection: started ? connectionBySeat.get(seat.playerId) : undefined,
                      };
                  })
                : [],
        [connectionBySeat, sandboxCoop, sandboxSeats, snapshot?.fightStarted],
    );
    const coopMatchupStatus = useMemo(() => {
        if (!sandboxCoop || !snapshot || snapshot.fightStarted) {
            return undefined;
        }
        const other = sandboxSeats.find((seat) => !seat.isViewer);
        if (other && !other.connected) {
            return t("Waiting for friend");
        }
        return sandboxSeats.length && sandboxSeats.every((seat) => seat.ready)
            ? t("Both ready — press START")
            : t("Placement");
    }, [sandboxCoop, sandboxSeats, snapshot]);
    // A sandbox that ended before its fight started was closed by a seat leaving (or by a newer invite).
    const sandboxClosedEarly =
        !!sandboxCoop &&
        !!snapshot &&
        !snapshot.fightStarted &&
        (snapshot.phase === PlayPhase.FINISHED || snapshot.phase === PlayPhase.ABANDONED);
    // The army the host placed in the offline sandbox lands on the co-op board the first time it shows
    // them an empty one (the invite stored it in this tab). Replayed once, as ordinary placements the
    // server validates like any other; anything it refuses (a cell outside the zone) is simply skipped.
    const carryOverRunKeyRef = useRef("");
    useEffect(() => {
        if (
            !sandboxCoop ||
            isObserver ||
            replayOnly ||
            !snapshot ||
            snapshot.phase !== PlayPhase.PLACEMENT ||
            ready ||
            snapshot.units.some((unit) => unit.team === userTeam)
        ) {
            return;
        }
        if (carryOverRunKeyRef.current === snapshot.gameId) {
            return;
        }
        carryOverRunKeyRef.current = snapshot.gameId;
        const army = takeCoopCarryOver(snapshot.gameId);
        if (!army.length) {
            return;
        }
        void (async () => {
            for (const unit of army) {
                await submitGameAction({
                    type: "place_unit",
                    unitId: uuidv4(),
                    team: userTeam,
                    unitName: unit.unitName,
                    cells: unit.cells,
                });
            }
        })();
    }, [isObserver, ready, replayOnly, sandboxCoop, snapshot, submitGameAction, userTeam]);

    // Rematch: whoever presses it hosts a fresh sandbox with the same friend in the other seat; the
    // friend gets the usual invite toast and follows when ready.
    const rematchSandboxCoop = useCallback(async () => {
        if (!sandboxCoop || !myPlayer) {
            return;
        }
        const other = sandboxCoop.host.playerId === myPlayer.playerId ? sandboxCoop.guest : sandboxCoop.host;
        try {
            // Same map as the board they just played on.
            const session = await createSandboxCoop(other.playerId, { gridType: snapshotRef.current?.gridType });
            navigate(sandboxCoopPath(session.gameId));
        } catch (err) {
            throw new Error(sandboxCoopErrorMessage(err, "Unable to open a rematch"));
        }
    }, [myPlayer, navigate, sandboxCoop]);
    // Leaving concedes if the fight is live (the friend keeps the board) and returns to the offline sandbox.
    const leaveSandboxCoop = useCallback(async () => {
        if (!isObserver && snapshotRef.current && !snapshotRef.current.fightFinished) {
            await submitProtocolAction({ type: PlayActionType.ABANDON }).catch(() => undefined);
        }
        navigate("/");
    }, [isObserver, navigate, submitProtocolAction]);
    // The scene mirrors the board when this player wants their army on the other side; the strip follows it.
    const boardMirrored = useBoardMirrored();

    useEffect(() => {
        if (
            !effectiveLocalModelConfig.enabled ||
            !effectiveLocalModelConfig.authorization ||
            !snapshot ||
            snapshot.phase !== PlayPhase.PLACEMENT
        ) {
            return;
        }
        const modelPlayer = snapshot.players.find((player) => player.team === effectiveLocalModelConfig.modelTeam);
        if (!modelPlayer || snapshot.readyPlayerIds.includes(modelPlayer.playerId)) {
            return;
        }

        // A split placement needs one model pass per sub-stage: setup choices + setup-ready first, then
        // board placement + board-ready after the server opens the board. Legacy placement keeps one pass.
        const placementStageKey = snapshot.placementSplit ? snapshot.placementStage : "legacy";
        const runKey = `${snapshot.gameId}:${modelPlayer.playerId}:${placementStageKey}`;
        if (modelPlacementRunKeyRef.current === runKey) {
            return;
        }
        modelPlacementRunKeyRef.current = runKey;
        window.setTimeout(() => {
            void (async () => {
                let latestSnapshot = snapshotRef.current;
                try {
                    // Keep the last known snapshot if the game is still drafting (204) — same fallback
                    // this already uses for a failed fetch.
                    latestSnapshot =
                        (await fetchRankedPlaySnapshot(gameId, {
                            authorization: effectiveLocalModelConfig.authorization,
                        })) ?? snapshotRef.current;
                } catch {
                    latestSnapshot = snapshotRef.current;
                }
                if (!latestSnapshot || latestSnapshot.phase !== PlayPhase.PLACEMENT) {
                    return;
                }
                const latestModelPlayer = latestSnapshot.players.find(
                    (player) => player.team === effectiveLocalModelConfig.modelTeam,
                );
                if (!latestModelPlayer || latestSnapshot.readyPlayerIds.includes(latestModelPlayer.playerId)) {
                    return;
                }

                const runSetup = !latestSnapshot.placementSplit || latestSnapshot.placementStage === 0;
                const runBoard = isRankedBoardPlacementStage(latestSnapshot);
                if (!runSetup && !runBoard) {
                    return;
                }

                // The AI opponent spends its upgrade budget on a solid combat-augment loadout (Might/Armor/
                // Movement = 3+2+1 = 6 pts, within the default budget) so it "uses upgrades" like a real
                // player. Applied to the model team's FightProperties before placement so its units get
                // buffed once the fight starts.
                if (runSetup) {
                    try {
                        const modelTeam = effectiveLocalModelConfig.modelTeam;
                        manager.PropagateAugmentation(modelTeam, {
                            type: "Might",
                            value: Augment.MightAugment.LEVEL_3,
                        });
                        manager.PropagateAugmentation(modelTeam, {
                            type: "Armor",
                            value: Augment.ArmorAugment.LEVEL_2,
                        });
                        manager.PropagateAugmentation(modelTeam, {
                            type: "Movement",
                            value: Augment.MovementAugment.LEVEL_1,
                        });
                        // Apply the AI's picked Tier-2 artifact (the draft opponent takes Warlord's Edge).
                        manager.PropagateArtifact(
                            modelTeam,
                            Artifact.ArtifactTier.TIER_2,
                            Artifact.Tier2Artifact.WARLORDS_EDGE,
                        );
                    } catch (augErr) {
                        console.warn("[model] augment setup failed", (augErr as Error)?.message ?? augErr);
                    }
                }

                if (runBoard) {
                    for (const action of createModelPlacementActions(
                        latestSnapshot,
                        effectiveLocalModelConfig.modelTeam,
                    )) {
                        await submitProtocolActionForTeam(
                            action,
                            effectiveLocalModelConfig.modelTeam,
                            effectiveLocalModelConfig.authorization,
                        );
                    }
                }
                await submitProtocolActionForTeam(
                    { type: rankedPlacementLockActionType(latestSnapshot) },
                    effectiveLocalModelConfig.modelTeam,
                    effectiveLocalModelConfig.authorization,
                );
            })();
        }, 650);
    }, [
        effectiveLocalModelConfig.authorization,
        effectiveLocalModelConfig.enabled,
        effectiveLocalModelConfig.modelTeam,
        gameId,
        manager,
        snapshot,
        submitProtocolActionForTeam,
    ]);

    // The game no longer exists on the server (cleaned up / DB error). Show a plain message instead of
    // the stale board — never keep rendering the last-known scene as if the fight were still live.
    if (gameUnavailable) {
        return (
            <Box
                sx={{
                    minHeight: "100vh",
                    display: "grid",
                    placeItems: "center",
                    bgcolor: "#07090d",
                    color: "#fff",
                    p: 3,
                }}
            >
                <Stack spacing={1.5} alignItems="center" sx={{ textAlign: "center", maxWidth: 460 }}>
                    <Typography sx={{ color: "#f6d87c", fontWeight: 800, fontSize: "1.5rem" }}>
                        {replayOnly ? t("Replay unavailable") : t("Game is not available")}
                    </Typography>
                    <Typography sx={{ opacity: 0.75 }}>
                        {replayOnly
                            ? t("This older match does not have a complete stored replay.")
                            : t(
                                  "This match has ended or is no longer on the server. It may have been cleaned up or the server was restarted.",
                              )}
                    </Typography>
                    {replayOnly && (
                        <Button variant="soft" sx={hocSoftButtonSx} onClick={() => navigate("/portal")}>
                            {t("Back to match history")}
                        </Button>
                    )}
                </Stack>
            </Box>
        );
    }

    if (!snapshot) {
        return (
            <Box
                sx={{
                    position: "fixed",
                    inset: 0,
                    zIndex: 9999,
                    width: "100vw",
                    height: "100dvh",
                    display: "grid",
                    placeItems: "center",
                    bgcolor: "#07090d",
                    color: "#fff",
                }}
            >
                <Stack spacing={2} alignItems="center">
                    <CircularProgress sx={hocSpinnerSx} />
                    <Typography sx={{ color: hocColors.parchment }}>{t("Loading ranked fight")}</Typography>
                    {error && (
                        <Alert variant="soft" sx={hocDangerAlertSx}>
                            {translateServerMessage(error)}
                        </Alert>
                    )}
                </Stack>
            </Box>
        );
    }

    const rankedPanel = (
        <RankedOverlay
            busy={busy}
            canSubmit={canSubmit}
            currentUnit={currentUnit}
            embedded
            error={error}
            gameId={gameId}
            gameStarted={gameStarted}
            ready={ready}
            selectedUnit={selectedUnit}
            snapshot={snapshot}
            status={status}
            submitGameAction={submitGameAction}
            submitProtocolAction={submitProtocolAction}
            userTeam={userTeam}
            isObserver={isObserver}
            exitStanding={exitStanding}
            vsAi={isVsAiMatch}
            allowPlacementExit={!sandboxCoop}
            skipAugmentStep={!!sandboxCoop}
            replayOnly={replayOnly}
            onStopWatching={isObserver && !replayOnly ? handleBackToLobby : undefined}
        />
    );
    const rankedFooter =
        snapshot.phase === PlayPhase.PLACEMENT && !isObserver && isRankedBoardPlacementStage(snapshot) ? (
            <RankedReadyPlacementButton
                canSubmit={canSubmit}
                ready={ready}
                snapshot={snapshot}
                submitProtocolAction={submitProtocolAction}
                coop={sandboxCoop ? { hasPlacedUnits: sandboxHasPlacedUnits } : undefined}
            />
        ) : undefined;

    // Where the seats' names live. Once it is up, presence notices ride beside the name they belong to.
    const matchupStripVisible =
        pixiReady && (snapshot.phase === PlayPhase.PLAY || (!!sandboxCoop && snapshot.phase === PlayPhase.PLACEMENT));

    // A spectator's toolbar mirrors the fight but must not drive it: every button disabled, clicks dropped.
    return (
        <ButtonProvider readOnly={isObserver}>
            <div
                className="container"
                style={{
                    display: "flex",
                    position: "relative",
                    width: "var(--hoc-game-width, 100vw)",
                    height: "var(--hoc-game-height, 100vh)",
                    overflow: "hidden",
                    backgroundColor: "#07090d",
                }}
            >
                {/* The Joy theme is provided by RankedGameView, outside this frequently re-rendering view. */}
                <>
                    <CssBaseline />
                    {!pixiReady && <LoadingFullscreenToggle />}
                    <ReplayLoadingCover visible={replayCoverVisible} />
                    {/* The gold rule closing the gap between the board and each bar. It was mounted only in
                        the sandbox and on the pick screen, so a ranked fight — which builds its own layout
                        around the same two sidebars — never drew it and the board simply ran into the
                        leather. It is anchored to the BOARD's edges, so it belongs beside the bars wherever
                        they are used. */}
                    {pixiReady && (
                        <ViewerTeamContext.Provider value={viewerTeam}>
                            <SpectatorContext.Provider value={isObserver}>
                                <LeftSideBar gameStarted={gameStarted} windowSize={windowSize} />
                            </SpectatorContext.Provider>
                        </ViewerTeamContext.Provider>
                    )}
                    {pixiReady && (
                        <RightSideBar
                            gameStarted={gameStarted}
                            windowSize={windowSize}
                            rankedPanel={rankedPanel}
                            rankedFooter={rankedFooter}
                            showPremiumFightControls={
                                snapshot.phase === PlayPhase.PLAY && !isObserver && !replayOnly && !replayPlaybackActive
                            }
                            onClose={
                                sandboxCoop && !gameStarted && !isObserver ? () => void leaveSandboxCoop() : undefined
                            }
                        />
                    )}
                    {pixiReady && !isObserver && !replayOnly && !replayPlaybackActive && (
                        <PremiumFightOverlay snapshot={snapshot} userTeam={userTeam} disabled={busy || !canSubmit} />
                    )}
                    {sandboxClosedEarly && (
                        <Box
                            sx={{
                                position: "fixed",
                                inset: 0,
                                zIndex: 1300,
                                display: "grid",
                                placeItems: "center",
                                bgcolor: "rgba(0,0,0,0.72)",
                            }}
                        >
                            <Stack spacing={2} alignItems="center" sx={{ textAlign: "center", px: 2 }}>
                                <Typography level="title-lg" sx={{ color: hocColors.gold }}>
                                    {t("This sandbox was closed")}
                                </Typography>
                                <Typography sx={{ color: hocColors.parchment }}>
                                    {t("Your friend left, or a newer sandbox replaced this one.")}
                                </Typography>
                                <Button sx={hocPrimaryButtonSx} onClick={() => navigate("/")}>
                                    {t("Back to sandbox")}
                                </Button>
                            </Stack>
                        </Box>
                    )}
                    {pixiReady && gameStarted && <UpNextOverlay exitStanding={exitStanding} />}
                    {matchupStripVisible && (
                        // The co-op sandbox shows the same matchup strip from placement on: who sits on green
                        // and red, whether they are here and ready, and a Leave button while setting up.
                        <MatchupOverlay
                            players={sandboxCoop ? coopMatchupPlayers : battleMatchupPlayers}
                            placement="fight"
                            fightStarted={snapshot.fightStarted}
                            status={sandboxCoop ? coopMatchupStatus : undefined}
                            windowSize={windowSize}
                            viewerTeam={viewerTeam}
                            mirrored={boardMirrored}
                            action={
                                sandboxCoop && !gameStarted && !isObserver && !sandboxClosedEarly ? (
                                    <Button
                                        size="sm"
                                        variant="outlined"
                                        sx={hocSoftButtonSx}
                                        onClick={() => void leaveSandboxCoop()}
                                    >
                                        {t("Leave")}
                                    </Button>
                                ) : undefined
                            }
                        />
                    )}
                    {pixiReady && gameStarted && <NextLapHazardBadge />}
                    {pixiReady && sandboxCoop && !gameStarted && !isObserver && !sandboxClosedEarly && (
                        <SandboxPlacementHint />
                    )}
                    {/* While the matchup strip is up it carries these notices beside the player's own name;
                        this banner covers the stretch before it appears (ranked placement). */}
                    {pixiReady && !replayOnly && !matchupStripVisible && (
                        <OpponentConnectionBadge notices={connectionNotices} viewerTeam={viewerTeam} top={14} />
                    )}
                    {pixiReady && gameStarted && (
                        <SeatAiControlNotice
                            aiControlled={!!myPlayer?.aiControlled}
                            toggleOn={aiToggleOn}
                            left={aiBadgeLeft(windowSize)}
                        />
                    )}
                    {!replayOnly && exitStanding && <AwayTimeToast standing={exitStanding} />}
                    {pixiReady && (replayOnly || replayPlaybackActive) && (
                        // Ranked: leaving the replay returns to the account / game-selection screen.
                        <ExitReplayBadge
                            left={aiBadgeLeft(windowSize)}
                            onExit={() => window.location.assign("/portal")}
                        />
                    )}
                    {pixiReady && gameStarted && (
                        <FightFinishedOverlay
                            backLabel={
                                replayOnly
                                    ? t("Match History")
                                    : sandboxCoop
                                      ? t("Back to sandbox")
                                      : isObserver
                                        ? cameFromLobby
                                            ? t("Back to lobby")
                                            : cameFromFriends
                                              ? t("Back to friends")
                                              : t("Back to website")
                                        : undefined
                            }
                            canReplay={snapshot.phase === PlayPhase.FINISHED || snapshot.fightFinished}
                            gameId={gameId}
                            exit={snapshot.exit}
                            mode={sandboxCoop ? "sandbox" : isVsAiMatch ? "vs-ai" : "ranked"}
                            players={snapshot.players.map((player) => ({
                                playerId: player.playerId,
                                team: player.team as TeamType,
                                label: player.playerId === aiSeatPlayerId ? vsAiOpponentLabel : undefined,
                                isAi: player.playerId === aiSeatPlayerId,
                            }))}
                            viewerPlayerId={myPlayer?.playerId}
                            onReplay={replayRankedFight}
                            onPlayAgainVsAi={isVsAiMatch && !isObserver ? handlePlayAgainVsAi : undefined}
                            onRematch={sandboxCoop && !isObserver ? rematchSandboxCoop : undefined}
                            onBackToLobby={sandboxCoop ? () => navigate("/") : handleBackToLobby}
                        />
                    )}
                </>
                <Main entry={RANKED_SCENE_ENTRY} />
                <Popover />
            </div>
        </ButtonProvider>
    );
};

interface RankedOverlayProps {
    /** How leaving counts for this seat right now (exit rules); undefined for observers. */
    exitStanding?: IExitStanding;
    vsAi?: boolean;
    /** Placement gets an exit control too (a friend sandbox has its own Leave button instead). */
    allowPlacementExit?: boolean;
    busy: boolean;
    canSubmit: boolean;
    currentUnit?: PlayUnitState;
    embedded?: boolean;
    error: string;
    gameId: string;
    gameStarted: boolean;
    ready: boolean;
    selectedUnit?: PlayUnitState;
    snapshot: PlaySnapshot;
    status: string;
    submitGameAction: (action: GameAction) => Promise<void>;
    submitProtocolAction: (action: Partial<PlayAction>) => Promise<boolean | void>;
    userTeam: TeamType;
    isObserver: boolean;
    /** Co-op sandbox: no draft, so the full-screen augment step never opens (the sidebar picker stays). */
    skipAugmentStep?: boolean;
    /** A portal replay: the observer copy speaks of the replay, not of a live match. */
    replayOnly?: boolean;
    /** A live spectator's way out (see spectatorExitFor). Absent for players and replays. */
    onStopWatching?: () => void;
}

interface RankedPlacementStackActionsProps {
    canSubmit: boolean;
    selectedUnit?: PlayUnitState;
    snapshot: PlaySnapshot;
    submitGameAction: (action: GameAction) => Promise<void>;
    userTeam: TeamType;
    /** Co-op sandbox: the D key deletes at once, as in the offline sandbox; ranked keeps the two-step. */
    immediateDelete?: boolean;
}

/**
 * Co-op sandbox: the shared board, picked by either seat while setting up (the same three maps the offline
 * sandbox offers). Routes through the pixi manager like the sandbox's picker; the other seat's switch
 * arrives with the snapshot and lands here through onGridTypeChanged.
 */
const CoopMapPicker: React.FC<{ disabled: boolean }> = ({ disabled }) => {
    const manager = usePixiManager();
    const [gridType, setGridType] = useState<number>(() => manager.GetGridType());
    useEffect(() => {
        const connection = manager.onGridTypeChanged.connect((next: number) => setGridType(next));
        return () => {
            connection.disconnect();
        };
    }, [manager]);
    const options: { value: number; label: string }[] = [
        { value: GridVals.NORMAL, label: "NORMAL" },
        { value: GridVals.LAVA_CENTER, label: "FIRE PIT" },
        { value: GridVals.BLOCK_CENTER, label: "BARRELS" },
    ];
    return (
        <Box sx={{ width: "100%", px: 1, pt: 0.75, pb: 0.5, borderBottom: "1px solid rgba(112, 75, 42, .42)" }}>
            <Typography level="body-xs" sx={{ color: hocColors.sidebarTitle, mb: 0.25 }}>
                {t("Map")}
            </Typography>
            <Stack direction="row" spacing={0.5}>
                {options.map((option) => (
                    <Button
                        key={option.value}
                        size="sm"
                        variant={option.value === gridType ? "solid" : "outlined"}
                        disabled={disabled}
                        onClick={() => manager.SetGridType(option.value as GridType)}
                        sx={{
                            ...(option.value === gridType ? hocPrimaryButtonSx : hocSoftButtonSx),
                            flex: 1,
                            minWidth: 0,
                            px: 0.5,
                            fontSize: "0.68rem",
                        }}
                    >
                        {t(option.label)}
                    </Button>
                ))}
            </Stack>
        </Box>
    );
};

export const RankedPlacementStackActions: React.FC<RankedPlacementStackActionsProps> = ({
    canSubmit: submissionEnabled,
    selectedUnit,
    snapshot,
    submitGameAction,
    userTeam,
    immediateDelete = false,
}) => {
    const canSubmit = submissionEnabled && !!selectedUnit;
    const selectedUnitId = selectedUnit?.id ?? "";
    const requestStackAction = useCallback(
        (action: GameAction) => {
            // Placement edits need no touch confirmation: a split can be dropped back on its stack, and Delete
            // already asks "Sure?" on its own button.
            if (canSubmit) void submitGameAction(action);
        },
        [canSubmit, submitGameAction],
    );
    const amountAlive = Math.max(0, Math.floor(selectedUnit?.amountAlive ?? 0));
    const maxSplitAmount = Math.max(0, amountAlive - 1);
    // Delete permanently destroys the stack — no bench, no undo — so one stray click must not be
    // enough. The first press arms the button; only a second press on the SAME unit commits, and
    // the armed state falls back to normal after a few seconds or when the selection changes.
    const [deleteArmed, setDeleteArmed] = useState(false);
    useEffect(() => {
        setDeleteArmed(false);
    }, [selectedUnitId]);
    useEffect(() => {
        if (!deleteArmed) {
            return undefined;
        }
        const disarm = window.setTimeout(() => setDeleteArmed(false), 4000);
        return () => window.clearTimeout(disarm);
    }, [deleteArmed]);
    // Default to peeling a single off (1 / N-1), not a 50/50 split — the common ranked use is splitting a
    // lone unit to screen/body-block or bait a spell, so 1 is the far more frequent starting point.
    const [splitAmount, setSplitAmount] = useState(1);
    const maxUnits = userTeam === TeamVals.LEFT ? snapshot.maxLeftUnits : snapshot.maxRightUnits;
    const effectiveMaxUnits = maxUnits > 0 ? maxUnits : Number.POSITIVE_INFINITY;
    const teamUnitCount = snapshot.units.filter((unit) => unit.team === userTeam && !unit.dead).length;
    const hasStackCapacity = teamUnitCount < effectiveMaxUnits;
    const canSplit = canSubmit && maxSplitAmount >= 1 && hasStackCapacity;
    const sliderValue = selectedUnit ? Math.min(Math.max(1, splitAmount), Math.max(1, maxSplitAmount)) : 0;

    useEffect(() => {
        // Reset to a single-unit split (1 / N-1) whenever a different stack is selected — see above.
        setSplitAmount(1);
    }, [amountAlive, selectedUnitId]);

    // A 1-unit stack cannot split, but it can still be DELETED — with auto-deploy there is no
    // bench, so hiding the whole panel here removed the only way to act on single-unit screens.
    const canShowSplit = !selectedUnit || maxSplitAmount >= 1;
    // The sandbox's keyboard shortcuts here too: S splits the selected stack by the slider's amount, D
    // deletes it — at once in the co-op sandbox, arm-then-confirm (like the button) in ranked.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
                return;
            }
            const target = event.target as HTMLElement | null;
            if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
                return;
            }
            const key = shortcutLetter(event);
            if ((key !== "s" && key !== "d") || (key === "s" && !canSplit) || (key === "d" && !canSubmit)) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            if (key === "s") {
                void requestStackAction({ type: "split_unit", unitId: selectedUnitId, amount: sliderValue });
                return;
            }
            if (!immediateDelete && !deleteArmed) {
                setDeleteArmed(true);
                return;
            }
            setDeleteArmed(false);
            void requestStackAction({ type: "delete_unit", unitId: selectedUnitId });
        };
        window.addEventListener("keydown", onKeyDown, { capture: true });
        return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
    }, [canSplit, canSubmit, deleteArmed, immediateDelete, selectedUnitId, sliderValue, requestStackAction]);

    return (
        <Box
            sx={{
                width: "100%",
                mx: "auto",
                mt: "auto !important",
                mb: 0.25,
                px: 0.75,
                pt: 1,
                pb: 0.75,
                border: "1px solid rgba(222,176,91,.58)",
                borderRadius: "8px",
                background: "linear-gradient(180deg, rgba(52,37,19,.13), rgba(5,5,5,.12))",
                boxShadow:
                    "inset 0 0 0 1px rgba(13,9,6,.96), inset 0 0 0 3px rgba(134,91,49,.34), inset 0 0 14px rgba(221,166,75,.05), 0 2px 7px rgba(0,0,0,.5)",
            }}
        >
            <Stack
                spacing={1.25}
                alignItems="center"
                sx={{
                    px: "16px",
                    "& .MuiTypography-root": {
                        color: "rgba(216,194,156,.7)",
                        fontFamily: hocDisplayFontFamily,
                        fontSynthesis: "none",
                        transition: "color .2s ease",
                    },
                    "&:hover .MuiTypography-root": { color: hocColors.orange },
                }}
            >
                {canShowSplit && (
                    <Box sx={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                        <Typography level="body-sm">{sliderValue}</Typography>
                        <Typography level="body-sm">{amountAlive - sliderValue}</Typography>
                    </Box>
                )}
                {canShowSplit &&
                    (readGameViewport().touch ? (
                        <TouchSplitAmount
                            value={sliderValue}
                            max={Math.max(1, maxSplitAmount)}
                            disabled={!canSplit}
                            onChange={setSplitAmount}
                        />
                    ) : (
                        <Slider
                            sx={hocSplitterSliderSx}
                            min={selectedUnit ? 1 : 0}
                            max={Math.max(1, maxSplitAmount)}
                            value={sliderValue}
                            disabled={!canSplit}
                            step={1}
                            aria-label={t("Ranked unit split slider")}
                            onChange={(_, value) => setSplitAmount(Array.isArray(value) ? value[0] : value)}
                        />
                    ))}
            </Stack>
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ width: "100%", mx: "auto", mt: 1.5 }}>
                {canShowSplit && (
                    <Button
                        variant="plain"
                        size="sm"
                        disabled={!canSplit}
                        onClick={() =>
                            void requestStackAction({
                                type: "split_unit",
                                unitId: selectedUnitId,
                                amount: sliderValue,
                            })
                        }
                        sx={{
                            ...hocSidebarImageButtonSx("neutral"),
                            flex: "1 1 5.5em",
                            minWidth: "min(100%, 5.5em)",
                            height: "36px",
                            minHeight: "36px",
                            maxHeight: "36px",
                            fontSize: "0.875rem",
                            py: 0,
                        }}
                    >
                        {t("Split")}
                    </Button>
                )}
                <Button
                    variant="plain"
                    size="sm"
                    disabled={!canSubmit}
                    onClick={() => {
                        if (readGameViewport().touch) {
                            requestStackAction({ type: "delete_unit", unitId: selectedUnitId });
                            return;
                        }
                        if (!deleteArmed) {
                            setDeleteArmed(true);
                            return;
                        }
                        setDeleteArmed(false);
                        void requestStackAction({
                            type: "delete_unit",
                            unitId: selectedUnitId,
                        });
                    }}
                    sx={{
                        ...hocSidebarImageButtonSx("danger"),
                        flex: "1 1 5.5em",
                        minWidth: "min(100%, 5.5em)",
                        height: "36px",
                        minHeight: "36px",
                        maxHeight: "36px",
                        fontSize: "0.875rem",
                        py: 0,
                        ...(deleteArmed ? { fontWeight: "lg", textDecoration: "underline" } : {}),
                    }}
                >
                    {t(deleteArmed ? "Sure?" : "Delete")}
                </Button>
            </Stack>
            {selectedUnit && !hasStackCapacity && maxUnits > 0 && (
                <Typography level="body-xs" sx={{ mt: 0.75, px: 1.5, textAlign: "center", color: hocColors.muted }}>
                    {tf("Board stack limit reached ({count}/{limit})", { count: teamUnitCount, limit: maxUnits })}
                </Typography>
            )}
        </Box>
    );
};

const artifactImageFor = (imageKey: string): string | undefined => (images as Record<string, string>)[imageKey];

// One team's picked artifacts (Tier 1 + Tier 2 icons). Reads the ids straight off the snapshot, which the
// server seeds from the pick doc (ranked) or randomly (dev/e2e). NO_ARTIFACT (0) slots render as an empty
// placeholder so the row width stays stable while a pick is still pending.
const ArtifactTierIcons: React.FC<{ tier1Id: number; tier2Id: number }> = ({ tier1Id, tier2Id }) => {
    const entries: Array<{ key: string; art?: Artifact.ArtifactProperties }> = [
        { key: "t1", art: tier1Id ? Artifact.TIER1_ARTIFACTS[tier1Id as Artifact.Tier1Artifact] : undefined },
        { key: "t2", art: tier2Id ? Artifact.TIER2_ARTIFACTS[tier2Id as Artifact.Tier2Artifact] : undefined },
    ];
    return (
        <Box sx={{ display: "flex", gap: 0.6 }}>
            {entries.map(({ key, art }) => {
                const src = art ? artifactImageFor(art.imageKey) : undefined;
                const tier = key === "t1" ? 1 : 2;
                // Rich hover: name + tier + the effect text with its real numbers substituted in
                // (art.description keeps {}/[]/<> placeholders — formatArtifactDescription fills them).
                const tip = art ? (
                    <Box sx={{ maxWidth: 260, py: 0.5 }}>
                        <Typography level="title-sm" textColor={hocColors.gold}>
                            {t(art.name)}
                        </Typography>
                        <Typography level="body-xs" textColor={hocColors.muted} sx={{ mb: 0.5 }}>
                            {tf("Tier-{tier} artifact", { tier })}
                        </Typography>
                        <Typography level="body-xs" textColor={hocColors.parchment}>
                            {t(Artifact.formatArtifactDescription(art))}
                        </Typography>
                    </Box>
                ) : (
                    tf("Tier-{tier} artifact — not drafted yet", { tier })
                );
                return (
                    <Tooltip
                        key={key}
                        title={tip}
                        variant="soft"
                        placement="top"
                        arrow
                        sx={{ bgcolor: "rgba(15,23,42,0.97)", border: "1px solid rgba(245,158,11,0.35)" }}
                    >
                        <Box
                            sx={{
                                position: "relative",
                                flex: "0 0 auto",
                                width: 42,
                                height: 42,
                                borderRadius: 6,
                                border: `1px solid ${art ? "rgba(245,158,11,0.4)" : "rgba(148,163,184,0.18)"}`,
                                bgcolor: art ? "rgba(245,158,11,0.08)" : "rgba(15,23,42,0.45)",
                                display: "grid",
                                placeItems: "center",
                                overflow: "hidden",
                                cursor: art ? "help" : "default",
                            }}
                        >
                            {src ? (
                                <Box
                                    component="img"
                                    src={src}
                                    alt={art ? t(art.name) : ""}
                                    sx={{ width: 36, height: 36, objectFit: "contain" }}
                                />
                            ) : (
                                <Typography level="body-xs" textColor={hocColors.muted}>
                                    —
                                </Typography>
                            )}
                        </Box>
                    </Tooltip>
                );
            })}
        </Box>
    );
};

// Shows both armies' picked artifacts during the placement stage so each player can see what they (and the
// opponent) drafted. Renders nothing if neither side picked anything (e.g. an older server / no artifacts).
const RankedArtifactsPanel: React.FC<{ snapshot: PlaySnapshot; userTeam: TeamType }> = ({ snapshot, userTeam }) => {
    const left = { tier1: snapshot.leftArtifactTier1 ?? 0, tier2: snapshot.leftArtifactTier2 ?? 0 };
    const right = { tier1: snapshot.rightArtifactTier1 ?? 0, tier2: snapshot.rightArtifactTier2 ?? 0 };
    const yours = userTeam === TeamVals.RIGHT ? right : left;
    const theirs = userTeam === TeamVals.RIGHT ? left : right;
    const hasYours = !!(yours.tier1 || yours.tier2);
    // The snapshot reveals opponent artifacts alongside the roster during setup.
    // Older servers can still omit them, so show the column only when IDs are available.
    const hasTheirs = !!(theirs.tier1 || theirs.tier2);
    if (!hasYours && !hasTheirs) {
        return null;
    }
    return (
        <Stack spacing={0.5}>
            <Typography level="body-sm" textColor={hocColors.parchment}>
                {t("Artifacts")}
            </Typography>
            <Stack direction="row" spacing={1.5} flexWrap="wrap">
                {hasYours && (
                    <Stack spacing={0.25}>
                        <Typography level="body-xs" textColor={hocColors.muted}>
                            {t("Yours")}
                        </Typography>
                        <ArtifactTierIcons tier1Id={yours.tier1} tier2Id={yours.tier2} />
                    </Stack>
                )}
                {hasTheirs && (
                    <Stack spacing={0.25}>
                        <Typography level="body-xs" textColor={hocColors.muted}>
                            {t("Opponent")}
                        </Typography>
                        <ArtifactTierIcons tier1Id={theirs.tier1} tier2Id={theirs.tier2} />
                    </Stack>
                )}
            </Stack>
        </Stack>
    );
};

// Observer HUD: both teams' pre-fight setup (doctrine, artifacts, augments, synergies) read
// straight off the authoritative snapshot. Participants have richer interactive panels for their
// own side; spectators get this compact two-column recap instead — values appear exactly when the
// server reveals them (opponent artifacts at fight start, synergies once the fight begins).
const observerDoctrineName = (doctrineId?: number): string => {
    if (!doctrineId) {
        return t("None");
    }
    const name = Doctrine.getDoctrineProperties(doctrineId as Doctrine.Doctrine)?.name;
    if (name) {
        return t(name);
    }
    const raw = (Doctrine.Doctrine as unknown as Record<number, string>)[doctrineId] ?? `#${doctrineId}`;
    const pretty = raw.replaceAll("_", " ").toLowerCase();
    return pretty.charAt(0).toUpperCase() + pretty.slice(1);
};

const observerSynergyLabel = (key: string): string => {
    const [faction, ...rest] = key.split(":");
    return [t(faction), ...rest].join(" · ");
};

const ObserverTeamSetup: React.FC<{
    label: string;
    identityLine?: string;
    snapshot: PlaySnapshot;
    side: "left" | "right";
}> = ({ label, identityLine, snapshot, side }) => {
    const doctrineId = side === "left" ? snapshot.leftDoctrine : snapshot.rightDoctrine;
    const tier1 = (side === "left" ? snapshot.leftArtifactTier1 : snapshot.rightArtifactTier1) ?? 0;
    const tier2 = (side === "left" ? snapshot.leftArtifactTier2 : snapshot.rightArtifactTier2) ?? 0;
    const synergies = (side === "left" ? snapshot.leftSynergies : snapshot.rightSynergies) ?? [];
    const augments: Array<{ category: string; level: number }> = [
        {
            category: "Placement",
            level: (side === "left" ? snapshot.leftAugmentPlacement : snapshot.rightAugmentPlacement) ?? 0,
        },
        { category: "Armor", level: (side === "left" ? snapshot.leftAugmentArmor : snapshot.rightAugmentArmor) ?? 0 },
        { category: "Might", level: (side === "left" ? snapshot.leftAugmentMight : snapshot.rightAugmentMight) ?? 0 },
        {
            category: "Empower",
            level: (side === "left" ? snapshot.leftAugmentEmpower : snapshot.rightAugmentEmpower) ?? 0,
        },
        {
            category: "Sniper",
            level: (side === "left" ? snapshot.leftAugmentSniper : snapshot.rightAugmentSniper) ?? 0,
        },
        {
            category: "Movement",
            level: (side === "left" ? snapshot.leftAugmentMovement : snapshot.rightAugmentMovement) ?? 0,
        },
    ].filter((entry) => entry.level > 0);

    // Before the fight a spectator is shown only what BOTH players can already see. The server blanks every
    // side's doctrine, artifacts and augments until the fight starts, so those blanks must not read as "None";
    // the army itself appears once board placement has exposed it to both seats.
    const beforeFight = snapshot.phase === PlayPhase.PLACEMENT && !snapshot.fightStarted;
    const exposedRoster = observerPlacementRosterIds(snapshot, side === "left" ? TeamVals.LEFT : TeamVals.RIGHT);

    return (
        <Stack spacing={0.5} sx={{ minWidth: 130 }}>
            <Typography level="body-xs" textColor={hocColors.gold}>
                {label}
            </Typography>
            {identityLine && (
                <Typography level="body-xs" textColor={hocColors.parchment}>
                    {identityLine}
                </Typography>
            )}
            {beforeFight ? (
                <>
                    {exposedRoster.length > 0 ? (
                        <RankedRosterRow
                            title={t("Army")}
                            accent={hocColors.parchment}
                            borderColor="rgba(255,255,255,0.12)"
                            bgcolor="#171a23"
                            creatureIds={exposedRoster}
                        />
                    ) : (
                        <Typography level="body-xs" textColor={hocColors.muted}>
                            {t("Revealed during board placement")}
                        </Typography>
                    )}
                    <Typography level="body-xs" textColor={hocColors.muted}>
                        {t("Doctrine, artifacts and augments are revealed when the fight starts")}
                    </Typography>
                </>
            ) : (
                <>
                    <Typography level="body-xs" textColor={hocColors.mutedStrong}>
                        {tf("Doctrine: {name}", { name: observerDoctrineName(doctrineId) })}
                    </Typography>
                    {(tier1 > 0 || tier2 > 0) && <ArtifactTierIcons tier1Id={tier1} tier2Id={tier2} />}
                    {augments.length > 0 && (
                        <Stack direction="row" spacing={0.75} flexWrap="wrap" alignItems="center">
                            {augments.map(({ category, level }) => {
                                const imageKey = AUGMENT_SIDEBAR_IMAGES[category];
                                const src = imageKey ? images[imageKey] : undefined;
                                return (
                                    <Stack key={category} direction="row" spacing={0.25} alignItems="center">
                                        {src && (
                                            <Box
                                                component="img"
                                                src={src}
                                                alt={t(category)}
                                                sx={{ width: 18, height: 18, borderRadius: "4px" }}
                                            />
                                        )}
                                        <Typography level="body-xs" textColor={hocColors.mutedStrong}>
                                            {`${t(category)} ${level}`}
                                        </Typography>
                                    </Stack>
                                );
                            })}
                        </Stack>
                    )}
                    {synergies.length > 0 && (
                        <Typography level="body-xs" textColor={hocColors.muted}>
                            {tf("Synergies: {list}", { list: synergies.map(observerSynergyLabel).join(", ") })}
                        </Typography>
                    )}
                </>
            )}
        </Stack>
    );
};

// Spectators had no idea WHO was fighting at what rating: the play snapshot carries only player
// ids, so name + MMR come from the public ranked-profile endpoint (placed MMR only — calibrating
// players read as "Calibrating", exactly like the public ladder). AI seats without a ranked profile
// simply show no identity line.
interface IObserverIdentity {
    username: string;
    mmr: number;
    leagueName: string;
    placed: boolean;
}

const useObserverIdentities = (snapshot: PlaySnapshot): Record<string, IObserverIdentity> => {
    const [identities, setIdentities] = useState<Record<string, IObserverIdentity>>({});
    const playerIds = snapshot.players
        .map((player) => player.playerId)
        .sort()
        .join(",");
    useEffect(() => {
        let cancelled = false;
        // AI seats have no ranked profile (the lookup only 404s); their panel line comes from the seat id.
        for (const playerId of playerIds.split(",").filter((id) => id && !isAiSeatPlayerId(id))) {
            axiosMMInstance
                .get(`${endpoints.mm.rankedProfile}/${encodeURIComponent(playerId)}`)
                .then((response) => {
                    if (cancelled || !response.data) {
                        return;
                    }
                    const data = response.data as {
                        username?: string;
                        mmr?: number;
                        leagueName?: string;
                        state?: string;
                    };
                    setIdentities((current) => ({
                        ...current,
                        [playerId]: {
                            username: data.username ?? "",
                            mmr: data.mmr ?? 0,
                            leagueName: data.leagueName ?? "",
                            placed: data.state === "placed",
                        },
                    }));
                })
                .catch(() => {});
        }
        return () => {
            cancelled = true;
        };
    }, [playerIds]);
    return identities;
};

const observerIdentityLine = (identity: IObserverIdentity | undefined): string => {
    if (!identity || !identity.username) {
        return "";
    }
    return identity.placed
        ? tf("{name} · {mmr} MMR ({league})", {
              name: identity.username,
              mmr: identity.mmr,
              league: t(identity.leagueName),
          })
        : `${identity.username} · ${t("Calibrating")}`;
};

const ObserverSetupPanel: React.FC<{ snapshot: PlaySnapshot }> = ({ snapshot }) => {
    const identities = useObserverIdentities(snapshot);
    const identityLineFor = (team: number): string => {
        const player = snapshot.players.find((candidate) => candidate.team === team);
        if (!player) {
            return "";
        }
        if (isAiSeatPlayerId(player.playerId)) {
            return aiOpponentLabel(player.playerId) ?? t("AI");
        }
        return observerIdentityLine(identities[player.playerId]);
    };
    return (
        <Stack spacing={0.5}>
            <Typography level="body-sm" textColor={hocColors.parchment}>
                {t("Army setups")}
            </Typography>
            {/* useFlexGap: plain spacing is a left margin, so a wrapped second team kept it and sat indented. */}
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                <ObserverTeamSetup
                    label={t(teamLabel(TeamVals.LEFT))}
                    identityLine={identityLineFor(TeamVals.LEFT)}
                    snapshot={snapshot}
                    side="left"
                />
                <ObserverTeamSetup
                    label={t(teamLabel(TeamVals.RIGHT))}
                    identityLine={identityLineFor(TeamVals.RIGHT)}
                    snapshot={snapshot}
                    side="right"
                />
            </Stack>
        </Stack>
    );
};

// Sidebar art per augment category — the same images the picker overlay and the player portal's
// match history use, so the recap reads visually instead of as text chips.
const AUGMENT_SIDEBAR_IMAGES: Record<string, keyof typeof images> = {
    Placement: "board_augment_256",
    Armor: "armor_augment_256",
    Might: "might_augment_256",
    Empower: "empower_augment_256",
    Sniper: "sniper_augment_256",
    Movement: "movement_augment_256",
};

// Tooltip effect text per category/level, worded exactly like the picker overlay's radio labels
// (SideToggleContainer) so the recap and the picker describe the same choice the same way.
const augmentEffectText = (label: string, level: number): string => {
    switch (label) {
        case "Placement":
            return t(["Height 3 partial", "Height 4 full", "Height 6 full + edge line"][level] ?? "Height 3 partial");
        case "Armor":
            return tf("+{amount}% Armor, +{amount} Magic Armor", {
                amount: Augment.getArmorPower(level as Augment.ArmorAugment),
            });
        case "Might":
            return tf("+{amount}% Melee attack", { amount: Augment.getMightPower(level as Augment.MightAugment) });
        case "Empower":
            return tf("+{amount}% Magic damage", { amount: Augment.getEmpowerPower(level as Augment.EmpowerAugment) });
        case "Sniper": {
            const [attack, distance] = Augment.getSniperPower(level as Augment.SniperAugment);
            return tf("+{attack}% attack/+{distance}% distance", { attack, distance });
        }
        case "Movement":
            return tf("+{amount} Movement steps", {
                amount: Augment.getMovementPower(level as Augment.MovementAugment),
            });
        default:
            return "";
    }
};

// Recap the authoritative build, including while the placement editor is available.
// Augment levels come from the authoritative snapshot; faction synergies come from FightProperties.
const RankedAugmentSummary: React.FC<{
    snapshot: PlaySnapshot;
    userTeam: TeamType;
    budget: number;
}> = ({ snapshot, userTeam, budget }) => {
    const isRight = userTeam === TeamVals.RIGHT;
    const pick = (leftVal?: number, rightVal?: number): number => (isRight ? rightVal : leftVal) ?? 0;
    const rows = [
        { label: "Placement", level: pick(snapshot.leftAugmentPlacement, snapshot.rightAugmentPlacement) },
        { label: "Armor", level: pick(snapshot.leftAugmentArmor, snapshot.rightAugmentArmor) },
        { label: "Might", level: pick(snapshot.leftAugmentMight, snapshot.rightAugmentMight) },
        { label: "Empower", level: pick(snapshot.leftAugmentEmpower, snapshot.rightAugmentEmpower) },
        { label: "Sniper", level: pick(snapshot.leftAugmentSniper, snapshot.rightAugmentSniper) },
        { label: "Movement", level: pick(snapshot.leftAugmentMovement, snapshot.rightAugmentMovement) },
    ];
    // Point cost equals the augment level value (Placement LEVEL_1 == 0 == free); the server enforces
    // the same sum against the doctrine budget (getUpgradePoints / canAugment).
    const spent = rows.reduce((total, r) => total + r.level, 0);
    const synergies = FightStateManager.getInstance().getFightProperties().getSynergiesPerTeam(userTeam);
    // Placement always resolves to at least LEVEL_1 (value 0); other categories start at NO_AUGMENT (0).
    const chosen = rows.filter((r) => r.label === "Placement" || r.level > 0);
    return (
        <Stack spacing={0.5}>
            <Typography level="body-sm" textColor={hocColors.parchment}>
                {tf("Your augments ({spent}/{budget} pts)", { spent, budget })}
            </Typography>
            <Stack direction="row" spacing={0.6} flexWrap="wrap" useFlexGap>
                {chosen.length === 0 ? (
                    <Typography level="body-xs" textColor={hocColors.muted}>
                        {t("No augments chosen yet")}
                    </Typography>
                ) : (
                    chosen.map((r) => {
                        // Placement levels are 0-based (LEVEL_1 == 0), the rest are already 1-based.
                        const displayLevel = r.label === "Placement" ? r.level + 1 : r.level;
                        return (
                            <Tooltip
                                key={r.label}
                                title={
                                    <Box sx={{ maxWidth: 240, py: 0.5 }}>
                                        <Typography level="title-sm" textColor={hocColors.gold}>
                                            {tf("{augment} augment — level {level}", {
                                                augment: t(r.label),
                                                level: displayLevel,
                                            })}
                                        </Typography>
                                        <Typography level="body-xs" textColor={hocColors.parchment}>
                                            {augmentEffectText(r.label, r.level)}
                                        </Typography>
                                    </Box>
                                }
                                variant="soft"
                                placement="top"
                                arrow
                                sx={{ bgcolor: "rgba(15,23,42,0.97)", border: "1px solid rgba(245,158,11,0.35)" }}
                            >
                                <Box
                                    sx={{
                                        position: "relative",
                                        flex: "0 0 auto",
                                        width: 42,
                                        height: 42,
                                        borderRadius: 6,
                                        border: "1px solid rgba(245,158,11,0.4)",
                                        bgcolor: "rgba(245,158,11,0.08)",
                                        display: "grid",
                                        placeItems: "center",
                                        overflow: "visible",
                                        cursor: "help",
                                    }}
                                >
                                    <Box
                                        component="img"
                                        src={images[AUGMENT_SIDEBAR_IMAGES[r.label]]}
                                        alt={t(`Augment ${r.label}`)}
                                        sx={{ width: 36, height: 36, objectFit: "contain", borderRadius: 4 }}
                                    />
                                    <Box
                                        component="span"
                                        sx={{
                                            position: "absolute",
                                            right: -4,
                                            bottom: -4,
                                            minWidth: 16,
                                            height: 13,
                                            px: 0.25,
                                            display: "grid",
                                            placeItems: "center",
                                            borderRadius: "3px",
                                            bgcolor: "#3a2204",
                                            border: `1px solid ${hocColors.orangeBorder}`,
                                            color: hocColors.gold,
                                            fontSize: "0.52rem",
                                            fontWeight: 800,
                                            lineHeight: 1,
                                        }}
                                    >
                                        L{displayLevel}
                                    </Box>
                                </Box>
                            </Tooltip>
                        );
                    })
                )}
            </Stack>
            {/* Selected synergies read as their own block under augments, at the same tile size as augments
                and artifacts. */}
            <Typography level="body-sm" textColor={hocColors.parchment} sx={{ mt: 0.75 }}>
                {t("Synergies")}
            </Typography>
            {synergies.length ? (
                <SynergiesRow synergies={synergies} size={36} />
            ) : (
                <Typography level="body-xs" textColor={hocColors.muted}>
                    {t("None yet — field two units of a faction, then choose one bonus")}
                </Typography>
            )}
        </Stack>
    );
};

// Fixed six level slots, in the order the draft fills them.
const ROSTER_LEVEL_SLOTS: number[] = [1, 1, 2, 2, 3, 4];

// Sidebar roster row. The own-army draft rail is laid out for the 1340px draft column and gets clipped at
// the ~340px sidebar width, so board placement renders this compact variant instead.
const RankedRosterRow: React.FC<{
    title: string;
    accent: string;
    borderColor: string;
    bgcolor: string;
    creatureIds: number[];
}> = ({ title, accent, borderColor, bgcolor, creatureIds }) => (
    <Box sx={{ p: 0.75, borderRadius: "10px", bgcolor, border: `1px solid ${borderColor}` }}>
        <Typography
            level="body-xs"
            sx={{ color: accent, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, mb: 0.5 }}
        >
            {title}
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box
                sx={{
                    display: "flex",
                    flexWrap: "nowrap",
                    gap: 0.375,
                    flex: "1 1 auto",
                    minWidth: 0,
                }}
            >
                {ROSTER_LEVEL_SLOTS.map((level, index) => {
                    const creatureId = creatureIds[index] ?? 0;
                    const name = creatureId
                        ? UNIT_ID_TO_NAME[creatureId]
                            ? t(UNIT_ID_TO_NAME[creatureId])
                            : tf("Creature {id}", { id: creatureId })
                        : t("Not revealed");
                    return (
                        <Tooltip
                            key={`${title}-slot-${index}`}
                            title={`${name} · ${tf("Lvl {level}", { level })}`}
                            variant="soft"
                        >
                            <Box
                                sx={{
                                    width: 38,
                                    height: "auto",
                                    aspectRatio: "190 / 256",
                                    borderRadius: "9px",
                                    overflow: "hidden",
                                    border: `1px solid ${borderColor}`,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    bgcolor: "rgba(0,0,0,0.35)",
                                    color: accent,
                                    fontSize: 15,
                                    fontWeight: 700,
                                }}
                            >
                                {creatureId ? (
                                    <CreaturePortraitImage
                                        creatureId={creatureId}
                                        alt={name}
                                        sx={{ width: "100%", height: "100%" }}
                                    />
                                ) : (
                                    "?"
                                )}
                            </Box>
                        </Tooltip>
                    );
                })}
            </Box>
        </Box>
    </Box>
);

const RankedRosterDivider: React.FC = () => (
    <Box
        aria-hidden="true"
        sx={{
            position: "relative",
            width: "100%",
            height: "9.6px",
            flex: "0 0 9.6px",
            "&::before": {
                content: '\"\"',
                position: "absolute",
                top: "50%",
                left: 0,
                right: 0,
                height: "1.6px",
                transform: "translateY(-50%)",
                background:
                    "linear-gradient(90deg, transparent, rgba(118,56,29,.72) 6%, #bd6537 50%, rgba(118,56,29,.72) 94%, transparent)",
                boxShadow: "0 2px 8px rgba(211,70,26,.2), 0 -1px 0 rgba(0,0,0,.9)",
            },
            "&::after": {
                content: '\"\"',
                position: "absolute",
                top: "50%",
                left: "50%",
                width: "6.4px",
                height: "6.4px",
                transform: "translate(-50%, -50%) rotate(45deg)",
                background: "#d06d36",
                border: "1.6px solid #1a0e09",
                boxShadow: "0 0 7px rgba(231,83,32,.46)",
            },
        }}
    />
);

// Preserve the draft header's own-army / map / opponent balance when the server opts this Setup into roster
// privacy. Its footprint matches OpponentDraftBar, but it contains no slots or unit data.
const RankedOpponentArmyPrivacyCard: React.FC = () => (
    <Box sx={{ flex: "0 0 auto", width: 496, display: "flex", justifyContent: "center" }}>
        <Sheet
            variant="soft"
            sx={{
                width: "100%",
                minHeight: 62,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 0.25,
                borderRadius: "14px",
                bgcolor: "#241416",
                border: "1px solid rgba(138,43,43,0.6)",
                color: "#f0e7e9",
            }}
        >
            <Typography level="title-sm" sx={{ color: "#ffb0b0", fontWeight: 700 }}>
                {t("Opponent army")}
            </Typography>
            <Typography level="body-xs" sx={{ color: "rgba(240,231,233,0.64)" }}>
                {t("Revealed during board placement")}
            </Typography>
        </Sheet>
    </Box>
);

// Both rosters during BOARD placement: your six slots, and the opponent's full army. Any slot not present in
// a legacy/sanitized snapshot renders as "?" rather than vanishing, so each army still reads as six slots.
const RankedPlacementRosters: React.FC<{ snapshot: PlaySnapshot; userTeam: TeamType }> = ({ snapshot, userTeam }) => {
    const myIds = snapshot.units.filter((unit) => unit.team === userTeam && !unit.dead).map((unit) => unit.creatureId);
    const opponentIds = snapshot.units
        .filter((unit) => unit.team !== userTeam && !unit.dead)
        .map((unit) => unit.creatureId);
    if (!myIds.length && !opponentIds.length) {
        return null;
    }

    return (
        <Stack spacing={1.1}>
            <RankedRosterRow
                title={t("Opponent")}
                accent="#ff9d9d"
                borderColor="rgba(138,43,43,0.6)"
                bgcolor="#241416"
                creatureIds={opponentIds}
            />
            <RankedRosterDivider />
            <RankedRosterRow
                title={t("Your army")}
                accent="#dcb158"
                borderColor="rgba(255,255,255,0.12)"
                bgcolor="#171a23"
                creatureIds={myIds}
            />
        </Stack>
    );
};

// INTENDED main parity: Ready fills the centred footer slot and stays at least 44px tall,
// growing with text scaling. Do not shrink it to the smaller corner-medallion plate height.
const rankedReadyPlacementButtonSx = {
    ...hocSidebarImageButtonSx("neutral"),
    width: "100%",
    minWidth: 0,
    maxWidth: "360px",
    height: "max(44px, calc(2.2em + 8px))",
    minHeight: "max(44px, calc(2.2em + 8px))",
    flexShrink: 0,
    justifySelf: "center",
    py: 0,
    px: 0,
    fontSize: "clamp(.875rem, 5cqw, 1.08rem)",
    fontWeight: 880,
    whiteSpace: "nowrap",
    display: "flex",
    alignItems: "stretch",
    gap: 0,
    backgroundImage: `linear-gradient(rgba(24,92,39,.46),rgba(24,92,39,.46)), url(${images.ui_start_button_plate_trimmed})`,
    backgroundBlendMode: "color, normal",
    boxShadow: "inset 0 0 0 1px rgba(0,0,0,.52), 0 3px 8px rgba(0,0,0,.42)",
    filter: "brightness(.96) saturate(.94)",
    transition: "filter 140ms ease, transform 80ms ease, box-shadow 160ms ease",
    "&:hover:not(:disabled)": {
        backgroundColor: "transparent",
        color: "#d8ab80",
        filter: "brightness(1.1) contrast(1.04) drop-shadow(0 0 8px rgba(70,209,96,.58))",
        boxShadow: "0 0 0 1px rgba(70,209,96,.72), 0 0 17px rgba(70,209,96,.62), 0 0 32px rgba(70,209,96,.24)",
        transform: "translateY(-1px)",
    },
    "&:active": { transform: "translateY(1px)" },
    "&.Mui-disabled": {
        opacity: 0.68,
        color: "rgba(232,211,173,.72)",
        filter: "grayscale(.3) brightness(.82)",
        boxShadow: "inset 0 0 0 1px rgba(0,0,0,.48), 0 2px 6px rgba(0,0,0,.38)",
    },
    "@keyframes hocRankedPlacementTimerBlink": {
        "0%, 100%": { opacity: 1 },
        "50%": { opacity: 0.25 },
    },
} as const;

export const RankedReadyPlacementButton: React.FC<{
    canSubmit: boolean;
    ready: boolean;
    snapshot: PlaySnapshot;
    submitProtocolAction: (action: Partial<PlayAction>) => Promise<boolean | void>;
    /**
     * Co-op sandbox: the same button, but READY is a lobby-style toggle (press again to cancel) that needs
     * at least one unit on the board, and there is no clock. START is the sidebar's usual button.
     */
    coop?: { hasPlacedUnits: boolean };
}> = ({ canSubmit, ready, snapshot, submitProtocolAction, coop }) => {
    const manager = usePixiManager();
    const [nowMs, setNowMs] = useState(Date.now());
    const [submitting, setSubmitting] = useState(false);
    useEffect(() => {
        return startVisibleInterval(() => setNowMs(Date.now()), 1000);
    }, []);
    const secondsLeft =
        snapshot.placementDeadlineMs > 0 ? Math.max(0, Math.ceil((snapshot.placementDeadlineMs - nowMs) / 1000)) : -1;
    const disabled = !canSubmit || submitting || (coop ? !ready && !coop.hasPlacedUnits : ready);
    const readyLabel = ready ? (coop ? t("Cancel ready") : t("READY")) : t("READY PLACEMENT");
    const label = submitting && (!ready || coop) ? t(coop ? "Submitting" : "Locking in…") : readyLabel;
    const submit = async () => {
        setSubmitting(true);
        try {
            await submitProtocolAction({
                type: PlayActionType.READY_PLACEMENT,
                ...(coop && ready ? { reason: SANDBOX_UNREADY_REASON } : {}),
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Button
            className="hoc-ready-placement"
            variant="plain"
            disabled={disabled}
            aria-busy={submitting}
            title={coop && !ready && !coop.hasPlacedUnits ? t("Place at least one unit first") : undefined}
            onClick={() => {
                const run = () => void submit();
                if (readGameViewport().touch && !ready) manager.RequestTouchConfirmation("Ready placement?", run);
                else run();
            }}
            sx={rankedReadyPlacementButtonSx}
        >
            <Box
                component="span"
                sx={{
                    flex: "1 1 auto",
                    display: "grid",
                    alignItems: "center",
                    justifyItems: "center",
                    textAlign: "center",
                    minWidth: 0,
                    overflow: "hidden",
                    fontSize: "inherit",
                    whiteSpace: "normal",
                    lineHeight: 1.1,
                    px: "2px",
                    py: "4px",
                    textTransform: "uppercase",
                }}
            >
                {label}
            </Box>
            {secondsLeft >= 0 && (
                <Box
                    className="hoc-ready-placement-timer"
                    component="span"
                    sx={{
                        position: "relative",
                        width: "3.2em",
                        minWidth: 0,
                        flex: "0 0 3.2em",
                        display: "grid",
                        alignItems: "center",
                        justifyItems: "center",
                        fontVariantNumeric: "tabular-nums",
                        color: secondsLeft <= 15 ? "#ff3b2f" : "#c0b7a6",
                        textShadow: secondsLeft <= 15 ? "0 0 12px rgba(255,59,47,.75)" : "none",
                        animation: secondsLeft <= 15 ? "hocRankedPlacementTimerBlink 1s ease-in-out infinite" : "none",
                        "&::before": {
                            content: '\"\"',
                            position: "absolute",
                            left: 0,
                            top: "10%",
                            bottom: "10%",
                            width: "1px",
                            background: "rgba(121, 91, 65, .82)",
                        },
                    }}
                >
                    {`${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`}
                </Box>
            )}
        </Button>
    );
};

const RankedOverlay: React.FC<RankedOverlayProps> = ({
    busy,
    canSubmit,
    currentUnit,
    embedded = false,
    error,
    gameId,
    gameStarted,
    ready,
    selectedUnit,
    snapshot,
    status,
    submitGameAction,
    submitProtocolAction,
    userTeam,
    isObserver,
    skipAugmentStep = false,
    replayOnly = false,
    onStopWatching,
    exitStanding,
    vsAi = false,
    allowPlacementExit = false,
}) => {
    const navigate = useNavigate();
    const { touch } = useGameLayout();
    const [confirmExitOpen, setConfirmExitOpen] = useState(false);
    // A spectator's FIGHT panel floats bottom-centre over the board (GameSystemControls' centre slot), where it
    // hides the units it describes — so its header drags it anywhere, and a double-click puts it back.
    const panelDraggable = isObserver && gameStarted;
    const panelRef = useRef<HTMLDivElement | null>(null);
    const [panelOffset, setPanelOffset] = useState<PanelOffset>({ x: 0, y: 0 });
    const panelDragRef = useRef<{ pointerX: number; pointerY: number; offset: PanelOffset; rect: DOMRect } | null>(
        null,
    );
    const endPanelDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        panelDragRef.current = null;
    };
    const panelDragHandleProps = panelDraggable
        ? {
              title: t("Drag to move · double-click to reset"),
              onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
                  if (event.button !== 0 || !panelRef.current) {
                      return;
                  }
                  event.currentTarget.setPointerCapture(event.pointerId);
                  panelDragRef.current = {
                      pointerX: event.clientX,
                      pointerY: event.clientY,
                      offset: panelOffset,
                      rect: panelRef.current.getBoundingClientRect(),
                  };
              },
              onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
                  const start = panelDragRef.current;
                  if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) {
                      return;
                  }
                  setPanelOffset(
                      dragObserverPanelOffset(
                          start.offset,
                          start.rect,
                          { x: event.clientX - start.pointerX, y: event.clientY - start.pointerY },
                          { width: window.innerWidth, height: window.innerHeight },
                      ),
                  );
              },
              onPointerUp: endPanelDrag,
              onPointerCancel: endPanelDrag,
              onDoubleClick: () => setPanelOffset({ x: 0, y: 0 }),
          }
        : {};
    const [augmentInspectedCreatureId, setAugmentInspectedCreatureId] = useState(0);
    // The doctrine sets the upgrade-point budget (5/6/7 via getUpgradePoints).
    const userDoctrineId = ((userTeam === TeamVals.LEFT ? snapshot?.leftDoctrine : snapshot?.rightDoctrine) ||
        Doctrine.Doctrine.NO_DOCTRINE) as Doctrine.Doctrine;
    const augmentBudget = Doctrine.getUpgradePoints(userDoctrineId);
    // Ranked placement opens the augment step as its own screen; the player picks there, locks in, and
    // board placement then shows the committed build without editing. null = not yet interacted -> open by
    // default at placement start.
    const [touchRosterOpen, setTouchRosterOpen] = useState(false);
    const [augmentOverlayOpenState, setAugmentOverlayOpen] = useState<boolean | null>(null);
    // Split placement runs Setup (augments/synergies, stage 0) then Board (positioning, stage 1). A legacy
    // combined placement reports placementSplit=false and behaves as before (augments + board share one
    // window). During the split Setup stage the picker is forced open and the board is locked; during the
    // split Board stage the picker is locked shut (augments committed) and the board opens.
    const inSetupStage = snapshot.placementSplit && snapshot.placementStage === 0;
    const inBoardStage = isRankedBoardPlacementStage(snapshot);
    // The augment step is its own screen again (owner request): forced open through the whole split Setup
    // stage, and in the legacy combined window it opens once and closes on lock-in.
    const augmentOverlayOpen = inSetupStage
        ? true
        : snapshot.placementSplit || skipAugmentStep
          ? false
          : (augmentOverlayOpenState ?? true);
    // Same fit-to-window scale the pick/ban board uses, so the augment step never re-flows either.
    const draftScale = useDraftScale();
    const [augmentPlannerHost, setAugmentPlannerHost] = useState<HTMLDivElement | null>(null);
    // Placement countdown for the header chip.
    const [augmentNowMs, setAugmentNowMs] = useState(Date.now());
    useEffect(() => {
        if (snapshot.phase !== PlayPhase.PLACEMENT || snapshot.placementDeadlineMs <= 0) {
            return undefined;
        }
        return startVisibleInterval(() => setAugmentNowMs(Date.now()), 1000);
    }, [snapshot.phase, snapshot.placementDeadlineMs]);
    const augmentSecondsLeft =
        snapshot.placementDeadlineMs > 0
            ? Math.max(0, Math.ceil((snapshot.placementDeadlineMs - augmentNowMs) / 1000))
            : -1;
    // Remaining-points / synergy-completion state, reported up by SideToggleContainer via onReadyChange
    // (setAugmentReady is stable, no render loop). Gates the "Lock in augments" button: it stays disabled
    // until every upgrade point is spent, so nobody advances with an unfinished build by accident.
    // Each eligible faction needs one of its two synergy choices before setup can be locked. The Setup timer
    // still advances and autofill chooses any missing entries for a player who runs out of time.
    const [augmentReady, setAugmentReady] = useState<{ pointsRemaining: number; allSynergiesSelected: boolean }>({
        pointsRemaining: 1,
        allSynergiesSelected: false,
    });
    // The committed augment build, straight from the authoritative snapshot. Shared by the Setup step's
    // full-screen picker, where all upgrade choices are made before board placement.
    const augmentAuthoritativeSelections = useMemo(
        () => ({
            placement:
                (userTeam === TeamVals.LEFT ? snapshot.leftAugmentPlacement : snapshot.rightAugmentPlacement) ?? 0,
            armor: (userTeam === TeamVals.LEFT ? snapshot.leftAugmentArmor : snapshot.rightAugmentArmor) ?? 0,
            might: (userTeam === TeamVals.LEFT ? snapshot.leftAugmentMight : snapshot.rightAugmentMight) ?? 0,
            empower: (userTeam === TeamVals.LEFT ? snapshot.leftAugmentEmpower : snapshot.rightAugmentEmpower) ?? 0,
            sniper: (userTeam === TeamVals.LEFT ? snapshot.leftAugmentSniper : snapshot.rightAugmentSniper) ?? 0,
            movement: (userTeam === TeamVals.LEFT ? snapshot.leftAugmentMovement : snapshot.rightAugmentMovement) ?? 0,
        }),
        [
            userTeam,
            snapshot.leftAugmentPlacement,
            snapshot.rightAugmentPlacement,
            snapshot.leftAugmentArmor,
            snapshot.rightAugmentArmor,
            snapshot.leftAugmentMight,
            snapshot.rightAugmentMight,
            snapshot.leftAugmentEmpower,
            snapshot.rightAugmentEmpower,
            snapshot.leftAugmentSniper,
            snapshot.rightAugmentSniper,
            snapshot.leftAugmentMovement,
            snapshot.rightAugmentMovement,
        ],
    );
    // The server permits build changes until this player's board-ready; Setup retains its own picker.
    const augmentsEditableInSidebar = shouldShowRankedAugmentPicker(snapshot, augmentOverlayOpen, isObserver, ready);
    const setupComplete = augmentReady.pointsRemaining <= 0 && augmentReady.allSynergiesSelected;
    const augmentInspectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cancelAugmentInspectEnd = useCallback(() => {
        if (augmentInspectTimer.current) {
            clearTimeout(augmentInspectTimer.current);
            augmentInspectTimer.current = null;
        }
    }, []);
    const beginAugmentInspect = useCallback(
        (creatureId: number) => {
            cancelAugmentInspectEnd();
            setAugmentInspectedCreatureId(creatureId);
        },
        [cancelAugmentInspectEnd],
    );
    const endAugmentInspect = useCallback(() => {
        cancelAugmentInspectEnd();
        augmentInspectTimer.current = setTimeout(() => setAugmentInspectedCreatureId(0), 90);
    }, [cancelAugmentInspectEnd]);
    useEffect(() => cancelAugmentInspectEnd, [cancelAugmentInspectEnd]);
    useEffect(() => {
        if (!augmentOverlayOpen) {
            cancelAugmentInspectEnd();
            setAugmentInspectedCreatureId(0);
        }
    }, [augmentOverlayOpen, cancelAugmentInspectEnd]);

    if (replayOnly) {
        if (error) return <Alert sx={hocDangerAlertSx}>{translateServerMessage(error)}</Alert>;
        if (gameStarted) return null;
        return (
            <Stack direction="row" spacing={1} alignItems="center" role="status" sx={{ p: 1.25 }}>
                <CircularProgress size="sm" sx={hocSpinnerSx} />
                <Typography level="body-sm" textColor={hocColors.mutedStrong}>
                    {t("Preparing replay")}
                </Typography>
            </Stack>
        );
    }

    const confirmExitModal = (
        <ExitMatchDialog
            open={confirmExitOpen}
            phase={gameStarted ? "fight" : "placement"}
            outcome={exitStanding?.leaveOutcome ?? "casual"}
            standing={exitStanding}
            rules={exitStanding ?? { ranked: false, enforced: false, enforceAtMs: 0 }}
            vsAi={vsAi}
            busy={busy}
            onCancel={() => setConfirmExitOpen(false)}
            onConfirm={async () => {
                // The server resolves how it counts (Concede, Abandon, unscored), then the player goes back to
                // game-mode selection instead of staying on the finished board.
                await submitProtocolAction({ type: PlayActionType.ABANDON });
                setConfirmExitOpen(false);
                navigate("/play");
            }}
        />
    );

    // Fight phase: the sheet has nothing left to say, so it does not render one. Returning the button bare
    // — no Sheet, no outline, no panel background — is the point; wrapping it kept the gold frame and the
    // header band around a single control.
    if (gameStarted && !isObserver) {
        return (
            <>
                <GameCornerSlot>
                    <GameCornerExitButton
                        disabled={busy}
                        label={t("Exit fight")}
                        onClick={() => setConfirmExitOpen(true)}
                    />
                </GameCornerSlot>
                {confirmExitModal}
            </>
        );
    }

    return (
        <Sheet
            ref={panelRef}
            variant="plain"
            sx={{
                position: embedded ? "static" : "fixed",
                transform: panelDraggable ? `translate(${panelOffset.x}px, ${panelOffset.y}px)` : undefined,
                top: embedded ? undefined : 12,
                right: embedded ? undefined : 12,
                zIndex: embedded ? "auto" : 20,
                width: embedded ? "100%" : { xs: "calc(100vw - 24px)", sm: 340 },
                height: embedded ? "100%" : undefined,
                minHeight: embedded ? 0 : undefined,
                maxHeight: embedded ? "none" : "calc(100vh - 24px)",
                overflowX: "hidden",
                overflowY: "auto",
                scrollbarWidth: "thin",
                scrollbarGutter: "stable",
                mx: embedded ? "auto" : undefined,
                p: 1.25,
                ...(snapshot.phase === PlayPhase.PLACEMENT ? hocSidebarSectionSx("army") : hocPanelSx),
                // The base section surface is alpha .66. Ten additional percentage points of
                // transparency therefore means .56 (not .8/.9, which made it more opaque).
                ...(snapshot.phase === PlayPhase.PLACEMENT
                    ? {
                          background: "rgba(18, 12, 9, .56) !important",
                          boxShadow: "0 7px 16px rgba(0,0,0,.35)",
                      }
                    : {}),
                backdropFilter: snapshot.phase === PlayPhase.PLACEMENT ? "none" : "blur(10px)",
                fontFamily: hocDisplayFontFamily,
                containerType: "inline-size",
                // Joy components carry their own theme font, so inheriting on the Sheet alone is not
                // sufficient. Keep every textual element in this ranked command panel on HoC Forge.
                "& .MuiTypography-root, & .MuiButton-root, & .MuiInput-root, & input": {
                    fontFamily: hocDisplayFontFamily,
                    fontSynthesis: "none",
                },
            }}
        >
            <Stack spacing={1} sx={{ height: embedded ? "auto" : "100%", minHeight: embedded ? "100%" : 0 }}>
                <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    justifyContent="center"
                    {...panelDragHandleProps}
                    sx={
                        panelDraggable
                            ? {
                                  cursor: "grab",
                                  touchAction: "none",
                                  userSelect: "none",
                                  "&:active": { cursor: "grabbing" },
                              }
                            : undefined
                    }
                >
                    <Typography
                        level="title-md"
                        textColor={hocColors.parchment}
                        sx={{
                            width: "100%",
                            textAlign: "center",
                            textTransform: "uppercase",
                            letterSpacing: hocDisplayLetterSpacing,
                        }}
                    >
                        {t(phaseLabel(snapshot.phase))}
                    </Typography>
                </Stack>

                {!HEALTHY_STATUSES.has(status) && (
                    <Typography
                        level="body-xs"
                        textColor={hocColors.gold}
                        sx={{
                            px: 0.75,
                            py: 0.25,
                            borderRadius: "6px",
                            bgcolor: hocColors.orangeSoft,
                            border: `1px solid ${hocColors.orangeBorder}`,
                        }}
                    >
                        {t(status)}
                    </Typography>
                )}

                {/* Two lines, not one: rendered back to back they read "Watching as observerActive: …". */}
                {isObserver && (
                    <Typography level="body-sm" textColor={hocColors.mutedStrong}>
                        {t("Watching as observer")}
                    </Typography>
                )}
                {currentUnit && (
                    <Typography level="body-sm" textColor={hocColors.mutedStrong}>
                        {tf("Active: {name} ({team})", {
                            name: t(currentUnit.name),
                            team: t(teamLabel(currentUnit.team)),
                        })}
                    </Typography>
                )}

                {snapshot.phase === PlayPhase.PLACEMENT && !isObserver && (
                    <Stack spacing={0.75} sx={{ flex: "1 1 0", minHeight: 0 }}>
                        {shouldShowRankedPlacementRosters(snapshot, augmentOverlayOpen) && (
                            <RankedPlacementRosters snapshot={snapshot} userTeam={userTeam} />
                        )}
                        <RankedArtifactsPanel snapshot={snapshot} userTeam={userTeam} />
                        {!augmentOverlayOpen && (
                            <>
                                <PremiumSetupPanel
                                    gameId={snapshot.gameId}
                                    stageKey={`${snapshot.phase}:${snapshot.placementStage}`}
                                    auto
                                />
                                {inBoardStage && <PremiumSearchSlot inline />}
                            </>
                        )}
                        {(userTeam === TeamVals.LEFT ? snapshot.leftArtifactTier1 : snapshot.rightArtifactTier1) ===
                            Artifact.Tier1Artifact.BARREL_BARRICADE && (
                            <BarrelPlacementControls
                                team={userTeam}
                                barrels={snapshot.artifactBarrels?.filter((barrel) => barrel.team === userTeam)}
                                disabled={ready || (snapshot.placementSplit === true && snapshot.placementStage === 0)}
                            />
                        )}
                        {augmentsEditableInSidebar ? (
                            // The SIDEBAR uses the compact sandbox shape: one row of augment icons with only
                            // the chosen augment's options underneath. SideToggleContainer expands every
                            // augment card at once, which is right on the full-screen Setup step but in this
                            // narrow column stacks three tall radio groups and pushes the artifacts and the
                            // rest of the panel off the bottom. Same picker underneath — both route their
                            // choice through the pixi manager — so this is layout only.
                            <>
                                <RankedAugmentSummary snapshot={snapshot} userTeam={userTeam} budget={augmentBudget} />
                                {/* Co-op sandbox: the offline sandbox's synergy slots, for the viewer's own
                                    army — click an unlocked one to field it instead of the game's default. */}
                                {skipAugmentStep && (
                                    <Box
                                        sx={{
                                            width: "100%",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            px: 1.25,
                                            pt: 0.75,
                                            pb: 0.9,
                                            borderBottom: "1px solid rgba(112, 75, 42, .42)",
                                        }}
                                    >
                                        <SynergySlots teamType={userTeam} size="clamp(22px, 1.75vw, 34px)" />
                                    </Box>
                                )}
                                {skipAugmentStep && <CoopMapPicker disabled={ready} />}
                                <SandboxToggleContainer
                                    side={userTeam === TeamVals.LEFT ? "green" : "red"}
                                    teamType={userTeam}
                                    showArtifactPicker={skipAugmentStep}
                                    budgetPoints={augmentBudget}
                                    authoritativeSelections={augmentAuthoritativeSelections}
                                    onReadyChange={setAugmentReady}
                                />
                            </>
                        ) : (
                            <RankedAugmentSummary snapshot={snapshot} userTeam={userTeam} budget={augmentBudget} />
                        )}
                        {/* The augment step is its own full screen, built like every draft phase before it:
                            same gradient, same 1340px column, army rails on top and the progress rail at the
                            bottom — not a dialog floating over the placement board. */}
                        <Modal
                            open={augmentOverlayOpen}
                            onClose={() => {
                                if (!inSetupStage) {
                                    setAugmentOverlayOpen(false);
                                }
                            }}
                        >
                            <ModalDialog
                                ref={setAugmentPlannerHost}
                                layout="fullscreen"
                                variant="plain"
                                sx={{ ...draftShellSx, height: "100%", border: "none" }}
                            >
                                {!touch && <PickLanternFire slot={0} active={augmentOverlayOpen} />}
                                {!touch && <PickLanternFire slot={1} active={augmentOverlayOpen} />}
                                {/* The same fixed 1340x800 board every draft phase uses, so this step is
                                    pixel-identical to the ones before it and only scales with the window. */}
                                <Box
                                    sx={draftBoardSx(draftScale)}
                                    onMouseLeave={endAugmentInspect}
                                    data-touch-draft-board={touch || undefined}
                                    data-touch-draft-roster-open={touchRosterOpen}
                                >
                                    {touch && (
                                        <button
                                            className="hoc-touch-draft-army-toggle"
                                            aria-expanded={touchRosterOpen}
                                            onClick={() => setTouchRosterOpen(!touchRosterOpen)}
                                        >
                                            {t("Armies")}
                                        </button>
                                    )}
                                    {/* Show the shared placement countdown INSIDE the pop-up — the header chip is
                                    hidden behind this modal while the player picks augments/synergies. */}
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
                                        onMouseEnter={cancelAugmentInspectEnd}
                                        onMouseLeave={endAugmentInspect}
                                    >
                                        {augmentInspectedCreatureId ? (
                                            <CreatureDetailPanel creatureId={augmentInspectedCreatureId} />
                                        ) : (
                                            <DraftTitle>{t("Choose your augments")}</DraftTitle>
                                        )}
                                    </Box>
                                    {/* Setup always recaps the player's draft. Opponent visibility follows the
                                    snapshot's explicit policy: normal rail by default, privacy card when set. */}
                                    <Stack
                                        data-testid="draft-armies-zone"
                                        direction="row"
                                        spacing={1.5}
                                        sx={{
                                            width: "100%",
                                            height: DRAFT_ARMIES_HEIGHT,
                                            minHeight: DRAFT_ARMIES_HEIGHT,
                                            maxHeight: DRAFT_ARMIES_HEIGHT,
                                            flex: "0 0 auto",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            flexWrap: "nowrap",
                                        }}
                                    >
                                        <MyDraftBar
                                            doctrine={
                                                (userTeam === TeamVals.LEFT
                                                    ? snapshot.leftDoctrine
                                                    : snapshot.rightDoctrine) ?? 0
                                            }
                                            picked={snapshot.units
                                                .filter((unit) => unit.team === userTeam && !unit.dead)
                                                .map((unit) => unit.creatureId)}
                                            artifactTier1={
                                                (userTeam === TeamVals.LEFT
                                                    ? snapshot.leftArtifactTier1
                                                    : snapshot.rightArtifactTier1) ?? 0
                                            }
                                            artifactTier2={
                                                (userTeam === TeamVals.LEFT
                                                    ? snapshot.leftArtifactTier2
                                                    : snapshot.rightArtifactTier2) ?? 0
                                            }
                                            onInspect={beginAugmentInspect}
                                            onInspectEnd={endAugmentInspect}
                                            gameId={gameId}
                                        />
                                        {/* Same centred map sign the pick phases show between the armies. */}
                                        <Box sx={{ flex: "0 0 auto", display: "flex", alignItems: "center" }}>
                                            <MapBadge mapType={snapshot.gridType ?? 0} />
                                        </Box>
                                        {shouldHideRankedSetupOpponentRoster(snapshot) ? (
                                            <RankedOpponentArmyPrivacyCard />
                                        ) : (
                                            <OpponentDraftBar
                                                opponentPicked={snapshot.units
                                                    .filter(
                                                        (unit) =>
                                                            unit.team !== userTeam && !unit.dead && unit.creatureId > 0,
                                                    )
                                                    .map((unit) => unit.creatureId)}
                                                artifactTier1={
                                                    (userTeam === TeamVals.LEFT
                                                        ? snapshot.rightArtifactTier1
                                                        : snapshot.leftArtifactTier1) ?? 0
                                                }
                                                artifactTier2={
                                                    (userTeam === TeamVals.LEFT
                                                        ? snapshot.rightArtifactTier2
                                                        : snapshot.leftArtifactTier2) ?? 0
                                                }
                                                opponentLabel={t("Opponent")}
                                                watchedSlots={[0, 1, 2, 3, 4, 5]}
                                                onInspect={beginAugmentInspect}
                                                onInspectEnd={endAugmentInspect}
                                                gameId={gameId}
                                            />
                                        )}
                                    </Stack>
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
                                            <PhasePanel>
                                                <Box
                                                    component="fieldset"
                                                    disabled={ready}
                                                    aria-disabled={ready}
                                                    sx={{
                                                        minWidth: 0,
                                                        m: 0,
                                                        p: 0,
                                                        border: 0,
                                                        height: "100%",
                                                        pointerEvents: ready ? "none" : "auto",
                                                        opacity: ready ? 0.64 : 1,
                                                    }}
                                                >
                                                    <PremiumSetupPanel
                                                        setupView
                                                        draft={premiumSetupDraft(snapshot, userTeam)}
                                                        plannerContainer={augmentPlannerHost}
                                                        gameId={snapshot.gameId}
                                                        stageKey={`${snapshot.phase}:${snapshot.placementStage}`}
                                                    >
                                                        <SideToggleContainer
                                                            draftLayout
                                                            side={userTeam === TeamVals.LEFT ? "green" : "red"}
                                                            teamType={userTeam}
                                                            showArtifactPicker={false}
                                                            budgetPoints={augmentBudget}
                                                            authoritativeSelections={augmentAuthoritativeSelections}
                                                            onReadyChange={setAugmentReady}
                                                        />
                                                    </PremiumSetupPanel>
                                                </Box>
                                            </PhasePanel>
                                        </Box>
                                        {/* Split Setup: this is the setup-ready that advances to the board (both-ready
                                    or the setup deadline advances; the AI auto-spends for anyone not locked in).
                                    Legacy: choices commit as clicked, so this just closes the pop-up.
                                    Disabled until the build is complete (all points spent + all synergies
                                    picked) — see the setupComplete comment; the ready-locked state stays
                                    disabled regardless. */}
                                        {/* One bar carries the action, the budget and the clock: gold while points are
                                    still unspent, green once the build is complete. */}
                                        <Box data-touch-draft-commit sx={{ display: "contents" }}>
                                            <PickCommitButton
                                                label={
                                                    inSetupStage && ready
                                                        ? t("Waiting for opponent…")
                                                        : t("Lock in augments")
                                                }
                                                armed={
                                                    !(
                                                        (!ready && !setupComplete) ||
                                                        (inSetupStage && (!canSubmit || ready))
                                                    )
                                                }
                                                isYourTurn
                                                tone={setupComplete ? "green" : "gold"}
                                                blockedHint={
                                                    augmentReady.pointsRemaining > 0
                                                        ? augmentReady.pointsRemaining === 1
                                                            ? tf(
                                                                  "You still have {count} upgrade point to spend — pick augments until the budget is empty.",
                                                                  { count: augmentReady.pointsRemaining },
                                                              )
                                                            : tf(
                                                                  "You still have {count} upgrade points to spend — pick augments until the budget is empty.",
                                                                  { count: augmentReady.pointsRemaining },
                                                              )
                                                        : undefined
                                                }
                                                seconds={augmentSecondsLeft}
                                                extra={`${augmentBudget - augmentReady.pointsRemaining} / ${augmentBudget}`}
                                                onCommit={() => {
                                                    if (inSetupStage) {
                                                        return submitProtocolAction({
                                                            type: rankedPlacementLockActionType(snapshot),
                                                        });
                                                    } else {
                                                        setAugmentOverlayOpen(false);
                                                        return true;
                                                    }
                                                }}
                                                submissionKey={`${snapshot.gameId}:${snapshot.placementStage}`}
                                            />
                                        </Box>
                                    </Box>
                                </Box>
                                {augmentOverlayOpen && (
                                    <DraftBottomControls step={7} userTeam={userTeam} draftScale={draftScale} />
                                )}
                            </ModalDialog>
                        </Modal>
                        {/* Split Setup: lock-in advances the stage once every point is spent (both-ready or
                            the deadline advances; the AI auto-spends for anyone not locked in). The header
                            chip carries the countdown — no modal hides it anymore. */}

                        {/* The board-stage Ready (start the fight) + per-stack split/unplace controls are hidden
                            during the split Setup stage, when the board is locked. */}
                        {inBoardStage && (
                            <RankedPlacementStackActions
                                immediateDelete={skipAugmentStep}
                                canSubmit={canSubmit && !ready}
                                selectedUnit={
                                    selectedUnit?.placed && selectedUnit.team === userTeam ? selectedUnit : undefined
                                }
                                snapshot={snapshot}
                                submitGameAction={submitGameAction}
                                userTeam={userTeam}
                            />
                        )}
                    </Stack>
                )}

                {isObserver && (
                    <Typography level="body-xs" textColor={hocColors.muted}>
                        {replayOnly
                            ? t("Watching a replay. Controls are disabled.")
                            : snapshot.fightFinished || snapshot.phase === PlayPhase.FINISHED
                              ? t("This match has ended. Controls are disabled.")
                              : t(
                                    "Live observer mode. Controls are disabled; replay is available after the fight ends.",
                                )}
                    </Typography>
                )}
                {isObserver && <ObserverSetupPanel snapshot={snapshot} />}
                {/* The corner button below is the placement exit. It follows allowPlacementExit, so a
                    co-op sandbox does not grow a second way out. */}
                {onStopWatching && (
                    <Button
                        variant="soft"
                        size="sm"
                        onClick={onStopWatching}
                        sx={{ ...hocSoftButtonSx, alignSelf: "flex-start" }}
                    >
                        {t("Stop watching")}
                    </Button>
                )}

                {busy && (
                    <Stack direction="row" spacing={1} alignItems="center">
                        <CircularProgress size="sm" sx={hocSpinnerSx} />
                        <Typography level="body-sm" textColor={hocColors.mutedStrong}>
                            {t("Submitting")}
                        </Typography>
                    </Stack>
                )}
                {error && (
                    <Alert variant="soft" sx={hocDangerAlertSx}>
                        {translateServerMessage(error)}
                    </Alert>
                )}

                {allowPlacementExit && !isObserver && !replayOnly && snapshot.phase === PlayPhase.PLACEMENT && (
                    <GameCornerSlot>
                        <GameCornerExitButton
                            disabled={busy}
                            label={t("Leave match")}
                            onClick={() => setConfirmExitOpen(true)}
                        />
                    </GameCornerSlot>
                )}
                {confirmExitModal}
            </Stack>
        </Sheet>
    );
};
