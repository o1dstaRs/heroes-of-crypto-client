import {
    ArrowForwardRounded as ArrowForwardRoundedIcon,
    ChatBubbleRounded as ChatBubbleRoundedIcon,
    GroupsRounded as GroupsRoundedIcon,
    MoreHorizRounded as MoreHorizRoundedIcon,
    NotificationsRounded as NotificationsRoundedIcon,
    PersonAddAlt1Rounded as PersonAddAlt1RoundedIcon,
} from "../icons";
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dropdown,
    IconButton,
    Input,
    Menu,
    MenuButton,
    MenuItem,
    Modal,
    ModalDialog,
    Stack,
    Typography,
} from "@mui/joy";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";

import { displayedGold } from "../../api/goldDisplay";
import { images } from "../../generated/image_imports";
import { ARENA_CHAT_OPEN_KEY } from "../ArenaChatPanel";
import { registerVolumeSlot, VOLUME_SLOT_PRIORITY } from "../audio/volumeSlot";
import {
    ARENA_TOUCH_CONTROL_SIZE_PX,
    GAME_SYSTEM_CONTROLS_BOTTOM_INSET,
    GAME_SYSTEM_CONTROLS_SIDE_INSET,
    GAME_SYSTEM_CONTROLS_STACK_WIDTH_PX,
} from "../GameSystemControls";
import { CurrencyIcon } from "../GoldCurrencyIcon";
import { isMockPortalEnabled } from "../PlayerPortal/mockPortal";
import { PremiumSearchDockSlot } from "../premium/PremiumSearch";
import { useRankedSeason } from "../useRankedSeason";
import { startVisibleInterval } from "../visibleInterval";
import { ConversationPanel } from "./ConversationPanel";
import { useCurrentLobby } from "./CurrentLobbyContext";
import { DockPanelHeader, DockPanelShell } from "./DockPanelShell";
import { storeCoopCarryOver } from "./coopCarryOver";
import { OPEN_FRIENDS_EVENT } from "./openFriendsEvent";
import { PredictionsPanel } from "./PredictionsPanel";
import { getSocialDockSlot, getSocialDockSlotServerSnapshot, subscribeSocialDockSlot } from "./socialDockSlot";
import { useSocial } from "./SocialProvider";
import { useSmoothedDockImages } from "./useSmoothedDockImages";
import {
    getBattleSystemControlsActive,
    getBattleSystemControlsServerSnapshot,
    isHoverPointer,
    isKeyboardFocus,
    shouldShowSystemMenuLabel,
    subscribeBattleSystemControls,
    SYSTEM_DOCK_ARTWORK_BACKGROUND_SIZE,
    SYSTEM_DOCK_BUTTON_SIZE_PX,
    SYSTEM_DOCK_HOVER_SCALE,
    SYSTEM_DOCK_PRESSED_SCALE,
    SYSTEM_DOCK_GAP_PX,
    SYSTEM_DOCK_STEP_PX,
    SYSTEM_MENU_ITEM_OFFSETS,
} from "./systemControlsMode";
import {
    blockPlayer,
    canSpectateFriend,
    fetchFriends,
    fetchNotifications,
    formatLastSeen,
    friendActivityLabel,
    inviteStateLabel,
    inviteTarget,
    joinableFriendLobbyId,
    searchHitPresenceLabel,
    markNotificationsSeen,
    removeFriend,
    searchPlayers,
    sendFriendRequest,
    sendLobbyInvite,
    setFriendMuted,
    socialErrorMessage,
    unblockPlayer,
    type FriendsOverview,
    type FriendEntry,
    type PlayerSearchHit,
    type SocialNotification,
} from "../../api/social_client";
import { useAuthContext } from "../auth/context/auth_context";
import { usePixiManager } from "../../pixi/PixiGameManager";
import { createSandboxCoop, sandboxCoopErrorMessage, sandboxCoopPath } from "../../api/sandbox_coop_client";
import {
    hocColors,
    hocDangerAlertSx,
    hocPanelSx,
    hocInputSx,
    hocPrimaryButtonSx,
    hocSoftButtonSx,
    hocSpinnerSx,
} from "../hocTheme";
import { systemNoticeText } from "../exitRules/lockModel";
import { translateServerMessage } from "../../api/serverMessage";
import { intlLocale, t, tf } from "../../i18n/i18n";

/**
 * Floating social dock: notification bell, friends list, and direct messages mounted once above
 * the router. During a fight it collapses to smaller controls and suppresses unsolicited request
 * popups, while leaving conversations available on demand.
 */

const dockButtonImageSources = {
    systemMenu: images.ui_social_system_menu_redrawn_complete_frame_v3,
    predictions: images.ui_social_predictions_redrawn_complete_frame_v2,
    friends: images.ui_social_friends_redrawn_complete_frame_v2,
    notifications: images.ui_social_notifications_redrawn_complete_frame_v2,
} as const;

const dockButtonSx = (image: string, active: boolean) => ({
    width: 32,
    height: 32,
    minWidth: 32,
    minHeight: 32,
    p: 0,
    borderRadius: "50%",
    bgcolor: "transparent",
    border: 0,
    boxShadow: "none",
    backgroundImage: `url(${image})`,
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "contain",
    filter: active
        ? "brightness(1.12) drop-shadow(0 0 6px rgba(211, 173, 103, 0.38))"
        : "drop-shadow(0 5px 7px rgba(0, 0, 0, 0.42))",
    transition: "transform 140ms ease, filter 140ms ease",
    "&:hover": {
        bgcolor: "transparent",
        filter: "brightness(1.12) drop-shadow(0 6px 8px rgba(0, 0, 0, 0.5))",
        transform: "scale(1.04)",
    },
    "&:active": {
        transform: "translateY(1px) scale(1.02)",
    },
});

/** A separate, zero-animation label layer that never inherits the fan button's opening transition. */
const instantDockLabelSx = {
    position: "fixed",
    zIndex: 1600,
    px: 1,
    py: 0.45,
    color: "#f4f4f4",
    bgcolor: "#292929",
    border: "1px solid #616161",
    borderRadius: "2px",
    boxShadow: "0 3px 8px rgba(0, 0, 0, 0.45)",
    fontFamily: "Arial, sans-serif",
    fontSize: 14,
    fontWeight: 500,
    lineHeight: 1.2,
    whiteSpace: "nowrap",
    pointerEvents: "none",
    transition: "none",
} as const;

/** " · accepted" / " · closed" after an invite line, so the state reads without a second glance. */
const inviteSuffix = (notification: SocialNotification): string => {
    const state = inviteStateLabel(notification);
    return state ? ` · ${t(state)}` : "";
};

const notificationText = (notification: SocialNotification): string => {
    const name = notification.fromUsername ?? t("Someone");
    switch (notification.type) {
        case "friend_request":
            return tf("{name} sent you a friend request", { name });
        case "friend_accepted":
            return tf("{name} accepted your friend request", { name });
        case "friend_message":
            return `${name}: ${notification.body ?? t("New message")}`;
        case "lobby_invite":
            return `${tf("{name} invited you to a lobby", { name })}${inviteSuffix(notification)}`;
        case "sandbox_invite":
            return `${tf("{name} invited you into their sandbox", { name })}${inviteSuffix(notification)}`;
        case "chat_mention":
            return tf("{name} mentioned you in the Arena chat: {message}", { name, message: notification.body ?? "" });
        case "chat_reply":
            return tf("{name} replied to you in the Arena chat: {message}", { name, message: notification.body ?? "" });
        case "system":
            return (
                systemNoticeText(notification.systemKind, notification.params) ??
                (notification.body ? translateServerMessage(notification.body) : t("Notification"))
            );
        default:
            return notification.body ? translateServerMessage(notification.body) : t("Notification");
    }
};

/**
 * Season gold on a friend row or a search hit, so you can tell how rich someone is before you send the
 * request and afterwards without leaving the panel.
 *
 * `undefined` is NOT zero: an older matchmaking server does not send the field, and a player who has
 * never entered ranked has no season profile to read it from. Both draw a dash — claiming someone has 0
 * gold when we simply do not know would be a lie about their account.
 */
const GoldBadge: React.FC<{ amount?: number }> = ({ amount }) => {
    const { currency } = useRankedSeason();
    if (amount === undefined) {
        return (
            <Stack
                component="span"
                direction="row"
                spacing={0.35}
                alignItems="center"
                title={t("No season profile yet")}
                sx={{
                    px: 0.7,
                    py: 0.3,
                    color: hocColors.muted,
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    borderRadius: 999,
                    border: "1px solid rgba(220,177,88,0.16)",
                    bgcolor: "rgba(220,177,88,0.035)",
                }}
            >
                <CurrencyIcon iconSvg={currency.iconSvg} size={13} />
                <Typography level="body-xs" sx={{ color: "inherit", fontWeight: 700 }}>
                    — {currency.symbol}
                </Typography>
            </Stack>
        );
    }
    const whole = Number.isFinite(amount) ? Math.max(0, Math.trunc(amount)) : 0;
    return (
        <Stack
            component="span"
            direction="row"
            spacing={0.3}
            alignItems="center"
            aria-label={`${t(currency.name)}: ${whole}`}
            title={`${t(currency.name)} (${currency.symbol})`}
            sx={{
                px: 0.7,
                py: 0.3,
                flexShrink: 0,
                color: hocColors.gold,
                borderRadius: 999,
                border: "1px solid rgba(220,177,88,0.26)",
                bgcolor: "rgba(220,177,88,0.07)",
                boxShadow: "inset 0 1px rgba(255,235,191,0.05)",
            }}
        >
            <CurrencyIcon iconSvg={currency.iconSvg} size={13} />
            <Typography level="body-xs" sx={{ color: "inherit", fontWeight: 800 }}>
                {whole.toLocaleString(intlLocale())} {currency.symbol}
            </Typography>
        </Stack>
    );
};

const OnlineDot: React.FC<{ online: boolean }> = ({ online }) => (
    <Box
        component="span"
        sx={{
            width: 9,
            height: 9,
            borderRadius: "50%",
            flex: "0 0 9px",
            bgcolor: online ? hocColors.green : "rgba(239, 228, 204, 0.25)",
            boxShadow: online ? `0 0 6px ${hocColors.green}` : "none",
        }}
    />
);

const FriendAvatar: React.FC<{ friend: Pick<FriendEntry, "online" | "username"> }> = ({ friend }) => (
    <Box
        sx={{
            position: "relative",
            width: 38,
            height: 38,
            flex: "0 0 38px",
            display: "grid",
            placeItems: "center",
            borderRadius: "50%",
            color: hocColors.gold,
            fontSize: 16,
            fontWeight: 800,
            background: "radial-gradient(circle at 35% 28%, rgba(220,177,88,0.2), rgba(6,5,4,0.96) 68%)",
            border: "1px solid rgba(220,177,88,0.35)",
            boxShadow: "inset 0 0 0 2px rgba(0,0,0,0.3)",
        }}
    >
        {friend.username.trim().charAt(0).toUpperCase() || "?"}
        <Box
            aria-label={t(friend.online ? "Online" : "Offline")}
            sx={{
                position: "absolute",
                right: -1,
                bottom: 1,
                width: 10,
                height: 10,
                borderRadius: "50%",
                bgcolor: friend.online ? hocColors.green : "rgba(239,228,204,0.3)",
                border: "2px solid #0b0805",
                boxShadow: friend.online ? `0 0 7px ${hocColors.green}` : "none",
            }}
        />
    </Box>
);

/** Server-side minimum for a username prefix search; below it the endpoint returns nothing anyway. */
const MIN_SEARCH_CHARS = 2;

const MOCK_FRIEND: FriendEntry = {
    playerId: "mock-friend-ember",
    username: "EmberWarden",
    online: true,
    lastOnlineAt: Date.now(),
    muted: false,
    unreadCount: 2,
    gold: 384,
    activity: { kind: "lobby", lobbyId: "mock-friends-table", lobbyOpen: true },
};

const MOCK_FRIENDS_OVERVIEW: FriendsOverview = {
    friends: [
        MOCK_FRIEND,
        {
            playerId: "mock-friend-sable",
            username: "SableFox",
            online: false,
            lastOnlineAt: Date.now() - 42 * 60_000,
            muted: false,
            unreadCount: 0,
            gold: 127,
        },
    ],
    incoming: [],
    outgoing: [],
    blocked: [],
};

const MOCK_NOTIFICATIONS: SocialNotification[] = [
    {
        id: "mock-notification-message",
        type: "friend_message",
        fromPlayerId: MOCK_FRIEND.playerId,
        fromUsername: MOCK_FRIEND.username,
        body: "Our lobby is open — want the last seat?",
        createdAt: Date.now() - 2 * 60_000,
        seenAt: 0,
    },
    {
        id: "mock-notification-lobby",
        type: "lobby_invite",
        fromPlayerId: "mock-friend-sable",
        fromUsername: "SableFox",
        lobbyId: "mock-sable-lobby",
        roomOpen: true,
        createdAt: Date.now() - 18 * 60_000,
        seenAt: Date.now() - 17 * 60_000,
    },
];

/**
 * A search result row. Previously these were Joy `Chip`s carrying hocSoftButtonSx, but Joy resolves a
 * Chip's fill and label colour from its own variant variables rather than from the root `sx`, so the
 * outlined neutral chip rendered as near-white text on a near-white pill — unreadable on this panel.
 * Drawn as a plain framed row instead, matching the friend rows underneath.
 */
const searchRowSx = {
    p: 0.75,
    borderRadius: 8,
    border: `1px solid ${hocColors.orangeBorder}`,
    bgcolor: hocColors.orangeSoft,
} as const;

interface NotificationsTrayProps {
    open: boolean;
    onClose: () => void;
    onMessage: (friend: FriendEntry) => void;
    preview?: boolean;
}

const NotificationsTray: React.FC<NotificationsTrayProps> = ({ open, onClose, onMessage, preview = false }) => {
    const social = useSocial();
    // Stable (useCallback with no deps in SocialProvider), so it does not re-run the tray's load effect.
    const { clearUnseen } = social;
    const navigate = useNavigate();
    const [items, setItems] = useState<SocialNotification[]>([]);
    const [loading, setLoading] = useState(false);
    // The tray opens on what is NEW. `history` flips only when the player asks for the older notices by
    // clicking "Earlier", and resets on close so the next open is the short list again.
    const [history, setHistory] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(false);

    // Which tray entries do something when clicked, and what that is. Messages open the conversation;
    // lobby invites route straight into the lobby room; chat replies and mentions land in the arena
    // with its chat forced open.
    // A room invite is clickable only while its room is still open (the server annotates roomOpen).
    const isClickable = (notification: SocialNotification): boolean =>
        (notification.type === "friend_message" && !!notification.fromPlayerId) ||
        !!inviteTarget(notification) ||
        notification.type === "chat_reply" ||
        notification.type === "chat_mention";

    const activate = (notification: SocialNotification): void => {
        if (notification.type === "friend_message" && notification.fromPlayerId) {
            onMessage({
                playerId: notification.fromPlayerId,
                username: notification.fromUsername ?? t("Friend"),
                online: false,
                lastOnlineAt: 0,
                muted: false,
                unreadCount: 0,
            });
        } else if (inviteTarget(notification)) {
            // The direct link into the friend's room: the route resolves this player's seat.
            onClose();
            navigate(inviteTarget(notification) ?? "/play");
        } else if (notification.type === "chat_reply" || notification.type === "chat_mention") {
            // The room reads this key on mount, so a collapsed chat opens itself for the arrival.
            window.localStorage.setItem(ARENA_CHAT_OPEN_KEY, "1");
            onClose();
            navigate("/play");
        }
    };

    // Pull the older, already-read notices in — only on a click. They are still on the server (nothing is
    // deleted); they simply stop loading on open, which is the whole point of the default view.
    const loadHistory = (): void => {
        if (preview) {
            setHistory(true);
            return;
        }
        setHistoryLoading(true);
        void (async () => {
            try {
                const result = await fetchNotifications("all");
                setItems(result.notifications);
                setHistory(true);
            } catch {
                /* leave the short list up; the button stays offered */
            } finally {
                setHistoryLoading(false);
            }
        })();
    };

    useEffect(() => {
        if (!open) {
            // Next open starts on what is new again, not on the history this one may have pulled in.
            setHistory(false);
            return;
        }
        let cancelled = false;
        setLoading(true);
        void (async () => {
            try {
                if (preview) {
                    setItems(MOCK_NOTIFICATIONS);
                    return;
                }
                // What is NEW, plus any friend request still waiting for an answer. Everything already read
                // sits behind the "Earlier" button: opening the tray marks it all seen, so loading it here
                // meant every later open re-served a week of notices the player had already read.
                const result = await fetchNotifications();
                if (!cancelled) {
                    setItems(result.notifications);
                }
                // Seen = the badge goes to 0; the entries stay on the server, readable under "Earlier".
                await markNotificationsSeen();
                clearUnseen();
            } catch {
                /* tray shows the empty state; the next poll refreshes the badge */
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [clearUnseen, open, preview]);

    const pendingIds = new Set(social.pendingIncoming.map((request) => request.requestId));

    return (
        <DockPanelShell open={open} onClose={onClose} width={420} maxWidth="94vw" anchorOffset={66}>
            <DockPanelHeader
                title={t("Notifications")}
                subtitle={
                    history
                        ? tf(items.length === 1 ? "{count} earlier update" : "{count} earlier updates", {
                              count: items.length,
                          })
                        : items.length
                          ? tf(items.length === 1 ? "{count} new update" : "{count} new updates", {
                                count: items.length,
                            })
                          : t("Invites, messages, and mentions")
                }
                leading={<NotificationsRoundedIcon sx={{ color: hocColors.gold, fontSize: 21 }} />}
                onClose={onClose}
            />
            {loading ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                    <CircularProgress size="sm" sx={hocSpinnerSx} />
                </Box>
            ) : items.length === 0 ? (
                <Typography level="body-sm" sx={{ color: hocColors.muted, py: 2 }}>
                    {history
                        ? t("Nothing here yet. Friend requests and updates will appear in this tray.")
                        : t("You're all caught up. New invites, messages and mentions land here.")}
                </Typography>
            ) : (
                <Stack spacing={0.65} sx={{ maxHeight: "55vh", overflowY: "auto", pr: 0.35 }}>
                    {items.map((notification) => {
                        const actionable =
                            notification.type === "friend_request" &&
                            !!notification.requestId &&
                            pendingIds.has(notification.requestId);
                        const clickable = isClickable(notification);
                        return (
                            <Box
                                key={notification.id}
                                role={clickable ? "button" : undefined}
                                tabIndex={clickable ? 0 : undefined}
                                onClick={() => {
                                    if (clickable) {
                                        activate(notification);
                                    }
                                }}
                                onKeyDown={(event) => {
                                    if ((event.key === "Enter" || event.key === " ") && clickable) {
                                        event.preventDefault();
                                        activate(notification);
                                    }
                                }}
                                sx={{
                                    p: 1.05,
                                    borderRadius: 11,
                                    border: `1px solid ${notification.seenAt === 0 ? hocColors.orangeBorder : "rgba(255,143,0,0.14)"}`,
                                    background:
                                        notification.seenAt === 0
                                            ? "linear-gradient(105deg, rgba(255,143,0,0.14), rgba(255,143,0,0.035))"
                                            : "rgba(255,255,255,0.018)",
                                    cursor: clickable ? "pointer" : "default",
                                    // A closed room's invite stays listed for the record, visibly dead.
                                    opacity: inviteStateLabel(notification) === "closed" ? 0.55 : 1,
                                    "&:hover": clickable ? { borderColor: hocColors.orangeBorder } : undefined,
                                }}
                            >
                                <Stack direction="row" spacing={0.8} alignItems="flex-start">
                                    <Box
                                        aria-hidden="true"
                                        sx={{
                                            width: 7,
                                            height: 7,
                                            mt: 0.65,
                                            flex: "0 0 7px",
                                            borderRadius: "50%",
                                            bgcolor:
                                                notification.seenAt === 0 ? hocColors.orange : "rgba(239,228,204,0.22)",
                                            boxShadow:
                                                notification.seenAt === 0 ? "0 0 8px rgba(255,143,0,0.45)" : "none",
                                        }}
                                    />
                                    <Typography level="body-sm" sx={{ color: hocColors.parchment, flex: 1 }}>
                                        {notificationText(notification)}
                                    </Typography>
                                    <Typography level="body-xs" sx={{ color: hocColors.muted, whiteSpace: "nowrap" }}>
                                        {formatLastSeen(notification.createdAt)}
                                    </Typography>
                                </Stack>
                                {actionable && notification.requestId ? (
                                    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                                        <Button
                                            size="sm"
                                            sx={hocPrimaryButtonSx}
                                            onClick={() => void social.respond(notification.requestId ?? "", true)}
                                        >
                                            {t("Accept")}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outlined"
                                            sx={hocSoftButtonSx}
                                            onClick={() => void social.respond(notification.requestId ?? "", false)}
                                        >
                                            {t("Decline")}
                                        </Button>
                                    </Stack>
                                ) : null}
                            </Box>
                        );
                    })}
                </Stack>
            )}
            {/* The read history, one click away. Offered whether or not anything is new, because "all
                caught up" is exactly when a player goes looking for what they read earlier. */}
            {!loading && !history ? (
                <Box sx={{ display: "flex", justifyContent: "center", pt: items.length ? 1 : 0.25 }}>
                    <Button
                        size="sm"
                        variant="plain"
                        loading={historyLoading}
                        onClick={loadHistory}
                        sx={{ ...hocSoftButtonSx, minHeight: 30, px: 1.4 }}
                    >
                        {t("Earlier notifications")}
                    </Button>
                </Box>
            ) : null}
        </DockPanelShell>
    );
};

interface FriendsPanelProps {
    open: boolean;
    onClose: () => void;
    onMessage: (friend: FriendEntry) => void;
    preview?: boolean;
}

const FriendsPanel: React.FC<FriendsPanelProps> = ({ open, onClose, onMessage, preview = false }) => {
    const social = useSocial();
    const navigate = useNavigate();
    const manager = usePixiManager();
    const { lobbyId: currentLobbyId, sandboxInviteAvailable } = useCurrentLobby();
    const [overview, setOverview] = useState<FriendsOverview | null>(preview ? MOCK_FRIENDS_OVERVIEW : null);
    const [loading, setLoading] = useState(false);
    const [query, setQuery] = useState("");
    const [suggestions, setSuggestions] = useState<PlayerSearchHit[]>([]);
    const [searching, setSearching] = useState(false);
    const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const searchTimer = useRef<number | undefined>(undefined);

    const reload = useCallback(async (): Promise<void> => {
        if (preview) {
            setOverview(MOCK_FRIENDS_OVERVIEW);
            return;
        }
        try {
            setOverview(await fetchFriends());
        } catch {
            /* keep the last known list; the panel is not critical path */
        }
    }, [preview]);

    useEffect(() => {
        if (!open) {
            return;
        }
        setMessage(null);
        setLoading(true);
        let firstLoad = true;
        const stopPolling = startVisibleInterval(() => {
            void reload().finally(() => {
                if (firstLoad) {
                    firstLoad = false;
                    setLoading(false);
                }
            });
        }, 30_000);
        // Refresh online dots while the panel stays open.
        return stopPolling;
    }, [open, reload]);

    // The pending-request list can change from the popup/tray while we're open.
    useEffect(() => {
        if (open) {
            void reload();
        }
    }, [open, social.pendingIncoming.length, reload]);

    useEffect(() => {
        window.clearTimeout(searchTimer.current);
        if (query.trim().length < MIN_SEARCH_CHARS) {
            setSuggestions([]);
            setSearching(false);
            return;
        }
        // Announce the search the moment the player passes the threshold, not 300ms later: the heading
        // appears immediately so typing never looks like it did nothing, and only the rows arrive late.
        setSearching(true);
        searchTimer.current = window.setTimeout(() => {
            void searchPlayers(query)
                .then(setSuggestions)
                .catch(() => setSuggestions([]))
                .finally(() => setSearching(false));
        }, 300);
        return () => window.clearTimeout(searchTimer.current);
    }, [query]);

    const submitRequest = async (username: string): Promise<void> => {
        if (!username.trim() || busy) {
            return;
        }
        setBusy(true);
        setMessage(null);
        try {
            const result = await sendFriendRequest(username);
            setMessage(
                result.status === "accepted"
                    ? { kind: "ok", text: tf("You and {name} are now friends", { name: result.username }) }
                    : { kind: "ok", text: tf("Friend request sent to {name}", { name: result.username }) },
            );
            setQuery("");
            setSuggestions([]);
            await reload();
        } catch (err) {
            setMessage({ kind: "error", text: socialErrorMessage(err, "Could not send the friend request") });
        } finally {
            setBusy(false);
        }
    };

    // Only offered while the player is actually in a lobby room (currentLobbyId set by LobbyView).
    const invite = async (friend: FriendEntry): Promise<void> => {
        if (!currentLobbyId || busy) {
            return;
        }
        setBusy(true);
        setMessage(null);
        try {
            await sendLobbyInvite(friend.playerId, currentLobbyId);
            setMessage({ kind: "ok", text: tf("Lobby invite sent to {name}", { name: friend.username }) });
        } catch (err) {
            setMessage({ kind: "error", text: socialErrorMessage(err, "Could not send the lobby invite") });
        } finally {
            setBusy(false);
        }
    };

    // Offered from the offline sandbox (a signed-in player standing in it): opens a co-op sandbox with this
    // friend in the red seat, drops the invite into their tray and moves the host straight into it.
    const inviteToSandbox = async (friend: FriendEntry): Promise<void> => {
        if (!sandboxInviteAvailable || busy) {
            return;
        }
        setBusy(true);
        setMessage(null);
        try {
            // The host's map and placed green army travel with them into the co-op board.
            const carry = manager.GetSandboxCarryOver();
            const session = await createSandboxCoop(friend.playerId, carry ? { gridType: carry.gridType } : {});
            storeCoopCarryOver(session.gameId, carry?.army ?? []);
            onClose();
            navigate(sandboxCoopPath(session.gameId));
        } catch (err) {
            setMessage({
                kind: "error",
                text: sandboxCoopErrorMessage(err, t("Could not open a sandbox with this friend")),
            });
        } finally {
            setBusy(false);
        }
    };

    const act = async (action: () => Promise<unknown>): Promise<void> => {
        if (busy) {
            return;
        }
        setBusy(true);
        setMessage(null);
        try {
            await action();
            await reload();
            social.refreshNow();
        } catch (err) {
            setMessage({ kind: "error", text: socialErrorMessage(err, "Action failed") });
        } finally {
            setBusy(false);
        }
    };

    const sectionTitle = (text: string): React.ReactElement => (
        <Typography
            level="body-xs"
            sx={{
                color: hocColors.sidebarTitle,
                mt: 1,
                fontWeight: 800,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
            }}
        >
            {text}
        </Typography>
    );

    /** Whether a search hit is already a friend or already has a request in flight, so the row can say so. */
    const relationTo = (playerId: string): "friend" | "requested" | "none" => {
        if (overview?.friends.some((friend) => friend.playerId === playerId)) {
            return "friend";
        }
        if (overview?.outgoing.some((request) => request.toPlayerId === playerId)) {
            return "requested";
        }
        return "none";
    };

    return (
        <DockPanelShell open={open} onClose={onClose} width={480} anchorOffset={106}>
            <DockPanelHeader
                title={t("Friends")}
                subtitle={
                    overview
                        ? tf("{online} online · {total} total", {
                              online: overview.friends.filter((friend) => friend.online).length,
                              total: overview.friends.length,
                          })
                        : t("Find friends and jump into a game")
                }
                leading={<GroupsRoundedIcon sx={{ color: hocColors.gold, fontSize: 22 }} />}
                onClose={onClose}
            />

            <Stack direction="row" spacing={1}>
                <Input
                    size="sm"
                    placeholder={t("Add a friend by username…")}
                    startDecorator={<PersonAddAlt1RoundedIcon sx={{ color: hocColors.muted, fontSize: 18 }} />}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === "Enter") {
                            void submitRequest(query);
                        }
                    }}
                    sx={{ ...hocInputSx, flex: 1 }}
                />
                <Button
                    size="sm"
                    disabled={busy || query.trim().length < MIN_SEARCH_CHARS}
                    sx={hocPrimaryButtonSx}
                    onClick={() => void submitRequest(query)}
                >
                    {t("Add friend")}
                </Button>
            </Stack>
            {query.trim().length >= MIN_SEARCH_CHARS ? (
                <Stack spacing={0.5}>
                    {sectionTitle(
                        searching
                            ? tf("Searching for “{query}”…", { query: query.trim() })
                            : tf("Players matching “{query}” ({count})", {
                                  query: query.trim(),
                                  count: suggestions.length,
                              }),
                    )}
                    {suggestions.length === 0 ? (
                        searching ? null : (
                            <Typography level="body-sm" sx={{ color: hocColors.muted }}>
                                {t("No players found — check the spelling, or invite them to the game.")}
                            </Typography>
                        )
                    ) : (
                        suggestions.map((hit) => {
                            const relation = relationTo(hit.id);
                            const status = searchHitPresenceLabel(hit);
                            return (
                                <Box key={hit.id} sx={searchRowSx}>
                                    <Stack direction="row" alignItems="center" spacing={1}>
                                        {hit.online === undefined ? null : <OnlineDot online={hit.online} />}
                                        <Typography
                                            level="body-sm"
                                            sx={{ color: hocColors.parchment, flex: 1, minWidth: 0 }}
                                            noWrap
                                        >
                                            {hit.username}
                                        </Typography>
                                        <GoldBadge amount={displayedGold(hit)} />
                                        {status ? (
                                            <Typography
                                                level="body-xs"
                                                sx={{
                                                    color: hit.online ? hocColors.green : hocColors.muted,
                                                    whiteSpace: "nowrap",
                                                }}
                                            >
                                                {status}
                                            </Typography>
                                        ) : null}
                                        {relation === "none" ? (
                                            <Button
                                                size="sm"
                                                sx={hocPrimaryButtonSx}
                                                disabled={busy}
                                                onClick={() => void submitRequest(hit.username)}
                                            >
                                                {t("Add")}
                                            </Button>
                                        ) : (
                                            // Already connected: say so instead of offering an Add that the
                                            // server would only reject.
                                            <Typography
                                                level="body-xs"
                                                sx={{ color: hocColors.mutedStrong, whiteSpace: "nowrap" }}
                                            >
                                                {t(relation === "friend" ? "Friend" : "Requested")}
                                            </Typography>
                                        )}
                                    </Stack>
                                </Box>
                            );
                        })
                    )}
                </Stack>
            ) : null}
            {message ? (
                <Alert
                    size="sm"
                    sx={
                        message.kind === "error"
                            ? hocDangerAlertSx
                            : {
                                  bgcolor: "rgba(70,209,96,0.12)",
                                  color: hocColors.parchment,
                                  border: `1px solid ${hocColors.greenDeep}`,
                              }
                    }
                >
                    {message.text}
                </Alert>
            ) : null}

            {loading || !overview ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                    <CircularProgress size="sm" sx={hocSpinnerSx} />
                </Box>
            ) : (
                <Stack spacing={0.75} sx={{ maxHeight: "52vh", overflowY: "auto", pr: 0.5 }}>
                    {overview.incoming.length > 0 ? (
                        <>
                            {sectionTitle(tf("Requests ({count})", { count: overview.incoming.length }))}
                            {overview.incoming.map((request) => (
                                <Stack key={request.requestId} direction="row" alignItems="center" spacing={1}>
                                    <Typography level="body-sm" sx={{ color: hocColors.parchment, flex: 1 }}>
                                        {request.fromUsername}
                                    </Typography>
                                    <Button
                                        size="sm"
                                        sx={hocPrimaryButtonSx}
                                        disabled={busy}
                                        onClick={() => void act(() => social.respond(request.requestId, true))}
                                    >
                                        {t("Accept")}
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outlined"
                                        sx={hocSoftButtonSx}
                                        disabled={busy}
                                        onClick={() => void act(() => social.respond(request.requestId, false))}
                                    >
                                        {t("Decline")}
                                    </Button>
                                </Stack>
                            ))}
                        </>
                    ) : null}

                    {sectionTitle(tf("Friends ({count})", { count: overview.friends.length }))}
                    {overview.friends.length === 0 ? (
                        <Typography level="body-sm" sx={{ color: hocColors.muted }}>
                            {t("No friends yet — send a request by username above.")}
                        </Typography>
                    ) : (
                        overview.friends.map((friend) => (
                            <Box
                                key={friend.playerId}
                                sx={{
                                    p: 1.1,
                                    borderRadius: 12,
                                    border: `1px solid ${friend.unreadCount > 0 ? hocColors.orangeBorder : "rgba(255,143,0,0.12)"}`,
                                    background:
                                        friend.unreadCount > 0
                                            ? "linear-gradient(110deg, rgba(255,143,0,0.13), rgba(255,143,0,0.025))"
                                            : "rgba(255,255,255,0.018)",
                                }}
                            >
                                <Stack direction="row" alignItems="center" spacing={1.05}>
                                    <FriendAvatar friend={friend} />
                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                        <Typography level="title-sm" noWrap sx={{ color: hocColors.parchment }}>
                                            {friend.username}
                                        </Typography>
                                        <Typography
                                            level="body-xs"
                                            noWrap
                                            sx={{
                                                color: friend.inGameId
                                                    ? hocColors.gold
                                                    : friend.online
                                                      ? hocColors.green
                                                      : hocColors.muted,
                                            }}
                                        >
                                            {friendActivityLabel(friend) ??
                                                (friend.online ? t("Online") : formatLastSeen(friend.lastOnlineAt))}
                                        </Typography>
                                    </Box>
                                    {friend.unreadCount > 0 ? (
                                        <Chip
                                            size="sm"
                                            sx={{
                                                bgcolor: hocColors.danger,
                                                color: "#fff",
                                                minWidth: 24,
                                                fontWeight: 800,
                                            }}
                                        >
                                            {friend.unreadCount > 99 ? "99+" : friend.unreadCount}
                                        </Chip>
                                    ) : null}
                                    <GoldBadge amount={displayedGold(friend)} />
                                </Stack>
                                <Stack direction="row" spacing={0.65} alignItems="center" sx={{ mt: 0.9 }}>
                                    <Button
                                        size="sm"
                                        variant={
                                            joinableFriendLobbyId(friend, overview.viewerInGameId)
                                                ? "outlined"
                                                : "solid"
                                        }
                                        startDecorator={<ChatBubbleRoundedIcon sx={{ fontSize: 16 }} />}
                                        sx={{
                                            ...(joinableFriendLobbyId(friend, overview.viewerInGameId)
                                                ? hocSoftButtonSx
                                                : hocPrimaryButtonSx),
                                            minHeight: 36,
                                            px: 1.25,
                                            borderRadius: 9,
                                            ...(joinableFriendLobbyId(friend, overview.viewerInGameId)
                                                ? {
                                                      bgcolor: "rgba(220,177,88,0.08)",
                                                      borderColor: "rgba(220,177,88,0.38)",
                                                      color: hocColors.parchment,
                                                      "& .MuiButton-startDecorator": { color: hocColors.gold },
                                                      "&:hover": {
                                                          bgcolor: "rgba(220,177,88,0.15)",
                                                          borderColor: "rgba(220,177,88,0.58)",
                                                      },
                                                  }
                                                : {}),
                                        }}
                                        onClick={() => onMessage(friend)}
                                    >
                                        {t("Message")}
                                    </Button>
                                    {joinableFriendLobbyId(friend, overview.viewerInGameId) ? (
                                        <Button
                                            size="sm"
                                            variant="solid"
                                            endDecorator={<ArrowForwardRoundedIcon sx={{ fontSize: 17 }} />}
                                            sx={{
                                                ...hocPrimaryButtonSx,
                                                minHeight: 36,
                                                minWidth: 132,
                                                borderRadius: 9,
                                                justifyContent: "space-between",
                                                color: "#edf7e8",
                                                borderColor: "rgba(98,224,122,0.6)",
                                                background:
                                                    "linear-gradient(180deg, rgba(43,126,60,0.98), rgba(20,75,34,0.98))",
                                                boxShadow:
                                                    "0 7px 18px rgba(70,209,96,0.16), inset 0 1px rgba(205,255,213,0.22)",
                                                transition: "transform 140ms ease, box-shadow 140ms ease",
                                                "&:hover": {
                                                    color: "#f8fff5",
                                                    borderColor: "rgba(119,239,140,0.82)",
                                                    background:
                                                        "linear-gradient(180deg, rgba(55,153,74,0.99), rgba(27,94,43,0.99))",
                                                    boxShadow:
                                                        "0 9px 22px rgba(70,209,96,0.24), inset 0 1px rgba(224,255,229,0.28)",
                                                    transform: "translateY(-1px)",
                                                },
                                                "&:active": { transform: "translateY(0)" },
                                                "&.Mui-disabled": {
                                                    color: "rgba(237,247,232,0.42)",
                                                    borderColor: "rgba(70,209,96,0.2)",
                                                    background: "rgba(31,100,45,0.3)",
                                                },
                                            }}
                                            disabled={busy}
                                            title={t("Join the lobby they are sitting in")}
                                            onClick={() => {
                                                const lobbyId = joinableFriendLobbyId(friend, overview.viewerInGameId);
                                                if (lobbyId) {
                                                    onClose();
                                                    navigate(`/lobby/${encodeURIComponent(lobbyId)}`);
                                                }
                                            }}
                                        >
                                            {t("Join lobby")}
                                        </Button>
                                    ) : null}
                                    {canSpectateFriend(friend, overview.viewerInGameId) && friend.inGameId ? (
                                        <Button
                                            size="sm"
                                            variant="outlined"
                                            sx={{ ...hocSoftButtonSx, minHeight: 32 }}
                                            disabled={busy}
                                            title={t(
                                                friend.gameStage === "pick"
                                                    ? "Watch their draft live"
                                                    : "Watch their fight live",
                                            )}
                                            onClick={() => {
                                                onClose();
                                                navigate(`/game/${friend.inGameId}`, { state: { from: "friends" } });
                                            }}
                                        >
                                            {t("Spectate")}
                                        </Button>
                                    ) : null}
                                    {currentLobbyId ? (
                                        <Button
                                            size="sm"
                                            variant="outlined"
                                            sx={{ ...hocSoftButtonSx, minHeight: 32 }}
                                            disabled={busy}
                                            onClick={() => void invite(friend)}
                                        >
                                            {t("Invite")}
                                        </Button>
                                    ) : null}
                                    {sandboxInviteAvailable && !friend.inGameId ? (
                                        <Button
                                            size="sm"
                                            variant="outlined"
                                            sx={{ ...hocSoftButtonSx, minHeight: 32 }}
                                            disabled={busy}
                                            title={t("Open a co-op sandbox: you play green, they play red")}
                                            onClick={() => void inviteToSandbox(friend)}
                                        >
                                            {t("Invite to sandbox")}
                                        </Button>
                                    ) : null}
                                    <Box sx={{ flex: 1 }} />
                                    <Dropdown>
                                        <MenuButton
                                            slots={{ root: IconButton }}
                                            slotProps={{
                                                root: {
                                                    size: "sm",
                                                    variant: "plain",
                                                    color: "neutral",
                                                    disabled: busy,
                                                    "aria-label": tf("More actions for {name}", {
                                                        name: friend.username,
                                                    }),
                                                    sx: {
                                                        color: hocColors.muted,
                                                        borderRadius: "50%",
                                                        "&:hover": {
                                                            color: hocColors.parchment,
                                                            bgcolor: "rgba(220,177,88,0.1)",
                                                        },
                                                    },
                                                },
                                            }}
                                        >
                                            <MoreHorizRoundedIcon />
                                        </MenuButton>
                                        <Menu
                                            placement="bottom-end"
                                            size="sm"
                                            sx={{
                                                bgcolor: "rgba(12,8,5,0.985)",
                                                border: "1px solid rgba(220,177,88,0.3)",
                                                boxShadow: "0 14px 32px rgba(0,0,0,0.65)",
                                                zIndex: 1600,
                                            }}
                                        >
                                            <MenuItem
                                                disabled={busy}
                                                onClick={() =>
                                                    void act(() => setFriendMuted(friend.playerId, !friend.muted))
                                                }
                                            >
                                                {t(friend.muted ? "Unmute alerts" : "Mute alerts")}
                                            </MenuItem>
                                            <MenuItem
                                                disabled={busy}
                                                onClick={() => void act(() => removeFriend(friend.playerId))}
                                            >
                                                {t("Remove friend")}
                                            </MenuItem>
                                            <MenuItem
                                                disabled={busy}
                                                sx={{ color: hocColors.danger }}
                                                onClick={() => void act(() => blockPlayer(friend.playerId))}
                                            >
                                                {t("Block player")}
                                            </MenuItem>
                                        </Menu>
                                    </Dropdown>
                                </Stack>
                            </Box>
                        ))
                    )}

                    {overview.outgoing.length > 0 ? (
                        <>
                            {sectionTitle(tf("Sent ({count})", { count: overview.outgoing.length }))}
                            {overview.outgoing.map((request) => (
                                <Stack key={request.requestId} direction="row" alignItems="center" spacing={1}>
                                    <Typography level="body-sm" sx={{ color: hocColors.muted, flex: 1 }}>
                                        {request.toUsername}
                                    </Typography>
                                    <Typography level="body-xs" sx={{ color: hocColors.muted }}>
                                        {t("pending")}
                                    </Typography>
                                </Stack>
                            ))}
                        </>
                    ) : null}

                    {overview.blocked.length > 0 ? (
                        <>
                            {sectionTitle(tf("Blocked ({count})", { count: overview.blocked.length }))}
                            {overview.blocked.map((blocked) => (
                                <Stack key={blocked.playerId} direction="row" alignItems="center" spacing={1}>
                                    <Typography level="body-sm" sx={{ color: hocColors.muted, flex: 1 }}>
                                        {blocked.username}
                                    </Typography>
                                    <Button
                                        size="sm"
                                        variant="outlined"
                                        sx={hocSoftButtonSx}
                                        disabled={busy}
                                        onClick={() => void act(() => unblockPlayer(blocked.playerId))}
                                    >
                                        {t("Unblock")}
                                    </Button>
                                </Stack>
                            ))}
                        </>
                    ) : null}
                </Stack>
            )}
        </DockPanelShell>
    );
};

export const SocialDock: React.FC = () => {
    const dockButtonImages = useSmoothedDockImages(dockButtonImageSources);
    const { authenticated, user } = useAuthContext();
    const social = useSocial();
    const location = useLocation();
    const navigate = useNavigate();
    const mockPreview = isMockPortalEnabled();
    const mockPanel = mockPreview ? new URL(window.location.href).searchParams.get("mockSocial") : null;
    const [trayOpen, setTrayOpen] = useState(mockPanel === "notifications");
    const [friendsOpen, setFriendsOpen] = useState(mockPanel === "friends");
    const [conversationFriend, setConversationFriend] = useState<FriendEntry | null>(
        mockPanel === "chat" ? MOCK_FRIEND : null,
    );
    const [predictionsOpen, setPredictionsOpen] = useState(mockPanel === "predictions");
    const [systemMenuOpen, setSystemMenuOpen] = useState(false);
    const [systemMenuLabel, setSystemMenuLabel] = useState<{ text: string; top: number; left: number } | null>(null);
    const systemMenuMode = React.useSyncExternalStore(
        subscribeBattleSystemControls,
        getBattleSystemControlsActive,
        getBattleSystemControlsServerSnapshot,
    );
    const fightDockSlot = React.useSyncExternalStore(
        subscribeSocialDockSlot,
        getSocialDockSlot,
        getSocialDockSlotServerSnapshot,
    );
    const floatingVolumeSlotRef = useRef<HTMLDivElement | null>(null);
    const systemMenuCloseTimerRef = useRef<number | null>(null);

    // Screens outside the dock (the sandbox's "Invite a friend" badge) open the friends panel through
    // this window event rather than reaching into the dock's state.
    useEffect(() => {
        const onOpenFriends = (): void => {
            social.requestNotificationPermission();
            setTrayOpen(false);
            setPredictionsOpen(false);
            setConversationFriend(null);
            setFriendsOpen(true);
        };
        window.addEventListener(OPEN_FRIENDS_EVENT, onOpenFriends);
        return () => window.removeEventListener(OPEN_FRIENDS_EVENT, onOpenFriends);
    }, [social]);

    const cancelSystemMenuClose = useCallback(() => {
        if (systemMenuCloseTimerRef.current !== null) {
            window.clearTimeout(systemMenuCloseTimerRef.current);
            systemMenuCloseTimerRef.current = null;
        }
    }, []);

    const showSystemMenu = useCallback(() => {
        cancelSystemMenuClose();
        setSystemMenuOpen(true);
    }, [cancelSystemMenuClose]);

    const scheduleSystemMenuClose = useCallback(() => {
        cancelSystemMenuClose();
        systemMenuCloseTimerRef.current = window.setTimeout(() => {
            setSystemMenuOpen(false);
            setSystemMenuLabel(null);
            systemMenuCloseTimerRef.current = null;
        }, 240);
    }, [cancelSystemMenuClose]);

    useEffect(() => cancelSystemMenuClose, [cancelSystemMenuClose]);

    const closeSystemMenu = useCallback(() => {
        cancelSystemMenuClose();
        setSystemMenuOpen(false);
        setSystemMenuLabel(null);
    }, [cancelSystemMenuClose]);

    const showSystemMenuLabel = useCallback((text: string, element: Element) => {
        const bounds = element.getBoundingClientRect();
        setSystemMenuLabel({ text, top: bounds.top + bounds.height / 2, left: bounds.left - 6 });
    }, []);

    // With no hover to end it, a fan opened by a tap closes on a tap anywhere else.
    useEffect(() => {
        if (!systemMenuOpen) return undefined;
        const onPointerDown = (event: PointerEvent): void => {
            if (isHoverPointer(event.pointerType)) return;
            const target = event.target instanceof Element ? event.target : null;
            if (target?.closest('[data-battle-system-dock="menu"]')) return;
            closeSystemMenu();
        };
        document.addEventListener("pointerdown", onPointerDown, true);
        return () => document.removeEventListener("pointerdown", onPointerDown, true);
    }, [systemMenuOpen, closeSystemMenu]);

    const inGame = location.pathname.startsWith("/game/");

    /** Keep music beside the three social controls both while floating and in the fight sidebar. */
    const active = (authenticated && user?.is_active !== false) || mockPreview;
    // Depends on `active` too: a logged-out dock renders nothing, so the slot element only appears once the
    // player is active. Without it in the deps the effect would never see that element and the speaker
    // would stay in the corner it collides in.
    React.useLayoutEffect(() => {
        if (!active && !systemMenuMode) {
            return undefined;
        }
        // Only the dock's OWN fixed row claims the speaker outright: it is the one that reserves a place
        // for it in line with the buttons beside it. In the fight the dock either rides inside the game
        // row (fightDockSlot) or hands the corner to the medallion, and there the game row is the right
        // host — so those keep the low priority they always had.
        const priority =
            systemMenuMode || fightDockSlot ? VOLUME_SLOT_PRIORITY.socialDock : VOLUME_SLOT_PRIORITY.socialDockRow;
        return registerVolumeSlot(floatingVolumeSlotRef.current, priority);
    }, [fightDockSlot, active, systemMenuMode]);

    if (!active && !systemMenuMode) {
        return null;
    }

    const openConversation = (friend: FriendEntry): void => {
        setTrayOpen(false);
        setFriendsOpen(false);
        setPredictionsOpen(false);
        setConversationFriend(friend);
    };

    const togglePredictions = (): void => {
        const opening = !predictionsOpen;
        setFriendsOpen(false);
        setTrayOpen(false);
        setConversationFriend(null);
        setPredictionsOpen(opening);
        setSystemMenuOpen(false);
        setSystemMenuLabel(null);
    };

    const toggleFriends = (): void => {
        const opening = !friendsOpen;
        social.requestNotificationPermission();
        setPredictionsOpen(false);
        setTrayOpen(false);
        setConversationFriend(null);
        setFriendsOpen(opening);
        setSystemMenuOpen(false);
        setSystemMenuLabel(null);
    };

    const toggleNotifications = (): void => {
        const opening = !trayOpen;
        social.requestNotificationPermission();
        setPredictionsOpen(false);
        setFriendsOpen(false);
        setConversationFriend(null);
        setTrayOpen(opening);
        setSystemMenuOpen(false);
        setSystemMenuLabel(null);
    };

    const popup = social.popupRequest;
    const popupVisible = !!popup && !trayOpen && !friendsOpen && !conversationFriend && !predictionsOpen && !inGame;
    const [requestPrefix, requestSuffix] = t("{player} wants to add you as a friend.").split("{player}");
    // A room invite gets its own non-blocking toast: the tray badge alone made invites easy to miss.
    const inviteToast = social.inviteToast;
    const inviteToastTarget = inviteToast ? (inviteTarget(inviteToast) ?? null) : null;
    const inviteToastText = inviteToast
        ? tf(
              inviteToast.type === "sandbox_invite"
                  ? "{name} invited you into their sandbox"
                  : "{name} invited you to a lobby",
              { name: inviteToast.fromUsername ?? t("A friend") },
          )
        : "";
    const dockControls = (
        <Stack
            direction="row"
            alignItems="center"
            spacing={inGame ? 0.6 : 1}
            useFlexGap
            // DockPanelShell's click-outside dismissal skips anything inside this row: these buttons
            // toggle their own panel, and letting the outside-click fire as well would close it on the
            // way down and reopen it on the way up.
            data-social-dock-button="true"
            sx={{
                position: fightDockSlot ? "relative" : "fixed",
                top: "auto",
                bottom: fightDockSlot ? "auto" : inGame ? 12 : 18,
                right: fightDockSlot ? "auto" : inGame ? 10 : 18,
                width: fightDockSlot ? "100%" : "auto",
                justifyContent: fightDockSlot ? "center" : "flex-start",
                zIndex: 1400,
                opacity: inGame ? 0.82 : 1,
                transition: "opacity 150ms ease",
                "&:hover": { opacity: 1 },
                ...(!fightDockSlot && {
                    'body:has(> [data-fullscreen-corner="right"]) &': {
                        bottom: `calc(${GAME_SYSTEM_CONTROLS_BOTTOM_INSET} + env(safe-area-inset-bottom, 0px))`,
                        right: `calc(${GAME_SYSTEM_CONTROLS_SIDE_INSET} + ${SYSTEM_DOCK_STEP_PX}px + env(safe-area-inset-right, 0px))`,
                        "@media (max-width: 480px)": {
                            "& [data-premium-search-dock-slot]": { width: SYSTEM_DOCK_BUTTON_SIZE_PX },
                            "& .premium-guide-label": { display: "none" },
                        },
                        "@media (any-pointer: coarse)": {
                            right: `calc(${GAME_SYSTEM_CONTROLS_SIDE_INSET} + ${ARENA_TOUCH_CONTROL_SIZE_PX + 6}px + env(safe-area-inset-right, 0px))`,
                            "& > div:has(> .MuiIconButton-root), & > [data-volume-control]": {
                                width: ARENA_TOUCH_CONTROL_SIZE_PX,
                                height: ARENA_TOUCH_CONTROL_SIZE_PX,
                                flex: `0 0 ${ARENA_TOUCH_CONTROL_SIZE_PX}px`,
                            },
                            "& .MuiIconButton-root": {
                                width: ARENA_TOUCH_CONTROL_SIZE_PX,
                                height: ARENA_TOUCH_CONTROL_SIZE_PX,
                                minWidth: ARENA_TOUCH_CONTROL_SIZE_PX,
                                minHeight: ARENA_TOUCH_CONTROL_SIZE_PX,
                                backgroundSize: "32px",
                            },
                            "& .hoc-audio-control, & .hoc-audio-control > button": {
                                width: `${ARENA_TOUCH_CONTROL_SIZE_PX}px !important`,
                                height: `${ARENA_TOUCH_CONTROL_SIZE_PX}px !important`,
                            },
                            "& .hoc-audio-control > button": { backgroundSize: "32px !important" },
                        },
                    },
                }),
            }}
        >
            {!fightDockSlot && <PremiumSearchDockSlot compact={inGame} />}
            <IconButton
                aria-label={t("Bets and predictions")}
                aria-pressed={predictionsOpen}
                title={t("Bets and predictions")}
                sx={dockButtonSx(dockButtonImages.predictions, predictionsOpen)}
                onClick={togglePredictions}
            />
            <Box
                sx={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 32,
                    height: 32,
                    flex: "0 0 32px",
                }}
            >
                <IconButton
                    aria-label={t("Friends")}
                    aria-pressed={friendsOpen}
                    title={
                        social.friendsOnline > 0
                            ? tf("Friends · {count} online", { count: social.friendsOnline })
                            : t("Friends")
                    }
                    sx={dockButtonSx(dockButtonImages.friends, friendsOpen)}
                    onClick={toggleFriends}
                />
                {social.friendsOnline > 0 ? (
                    <Box
                        aria-label={tf("{count} friends online", { count: social.friendsOnline })}
                        sx={{
                            position: "absolute",
                            top: -4,
                            right: -4,
                            minWidth: 18,
                            height: 18,
                            px: 0.4,
                            borderRadius: 9,
                            bgcolor: hocColors.green,
                            color: "#06210c",
                            border: "2px solid #160b07",
                            boxShadow: "0 3px 10px rgba(0,0,0,0.55)",
                            fontSize: 10,
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            pointerEvents: "none",
                        }}
                    >
                        {social.friendsOnline > 99 ? "99+" : social.friendsOnline}
                    </Box>
                ) : null}
            </Box>
            <Box
                sx={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 32,
                    height: 32,
                    flex: "0 0 32px",
                }}
            >
                <IconButton
                    aria-label={t("Notifications")}
                    aria-pressed={trayOpen}
                    title={t("Notifications")}
                    sx={dockButtonSx(dockButtonImages.notifications, trayOpen)}
                    onClick={toggleNotifications}
                />
                {social.unseenCount > 0 ? (
                    <Box
                        sx={{
                            position: "absolute",
                            top: -4,
                            right: -4,
                            minWidth: 20,
                            height: 20,
                            px: 0.5,
                            borderRadius: 10,
                            bgcolor: hocColors.danger,
                            color: "#fff",
                            border: "2px solid #160b07",
                            boxShadow: "0 3px 10px rgba(0,0,0,0.55)",
                            fontSize: 11,
                            fontWeight: 700,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            pointerEvents: "none",
                        }}
                    >
                        {social.unseenCount > 99 ? "99+" : social.unseenCount}
                    </Box>
                ) : null}
            </Box>
            {/* The right-anchored row grows leftward as controls are added. */}
            <Box
                ref={floatingVolumeSlotRef}
                data-volume-control="social-dock"
                data-volume-size={inGame ? "compact" : "default"}
                sx={{
                    display: "flex",
                    alignItems: "center",
                    width: 32,
                    height: 32,
                    flex: "0 0 32px",
                }}
            />
        </Stack>
    );

    const systemMenuItems = [
        {
            key: "predictions",
            label: "Bets and predictions",
            image: dockButtonImages.predictions,
            active: predictionsOpen,
            ...SYSTEM_MENU_ITEM_OFFSETS.predictions,
            delay: 0,
            onClick: togglePredictions,
        },
        {
            key: "friends",
            label: "Friends",
            image: dockButtonImages.friends,
            active: friendsOpen,
            ...SYSTEM_MENU_ITEM_OFFSETS.friends,
            delay: 35,
            onClick: toggleFriends,
        },
        {
            key: "notifications",
            label: "Notifications",
            image: dockButtonImages.notifications,
            active: trayOpen,
            ...SYSTEM_MENU_ITEM_OFFSETS.notifications,
            delay: 70,
            onClick: toggleNotifications,
        },
    ] as const;

    const systemDockControls = (
        <>
            <Box
                data-battle-system-dock="guide"
                sx={{
                    position: "fixed",
                    bottom: `calc(${GAME_SYSTEM_CONTROLS_BOTTOM_INSET} + ${SYSTEM_DOCK_BUTTON_SIZE_PX / 2}px)`,
                    right: `calc(${GAME_SYSTEM_CONTROLS_SIDE_INSET} + ${
                        GAME_SYSTEM_CONTROLS_STACK_WIDTH_PX + SYSTEM_DOCK_GAP_PX + SYSTEM_DOCK_BUTTON_SIZE_PX + 10
                    }px)`,
                    transform: `translate(${systemMenuOpen ? -3 * SYSTEM_DOCK_STEP_PX : 0}px, 50%)`,
                    transition: "transform 210ms ease",
                    zIndex: 1500,
                    pointerEvents: "none",
                    "@media (max-width: 400px)": {
                        visibility: systemMenuOpen ? "hidden" : "visible",
                    },
                }}
            >
                <PremiumSearchDockSlot compact inline />
            </Box>
            <Box
                ref={floatingVolumeSlotRef}
                data-volume-control="social-dock"
                data-volume-size="compact"
                sx={{
                    position: "fixed",
                    right: 10,
                    bottom: 12,
                    zIndex: 1400,
                    display: "flex",
                    alignItems: "center",
                }}
            />
            <Box
                data-social-dock-button="true"
                data-battle-system-dock="menu"
                onPointerEnter={(event) => {
                    if (isHoverPointer(event.pointerType)) showSystemMenu();
                }}
                onPointerLeave={(event) => {
                    if (isHoverPointer(event.pointerType)) scheduleSystemMenuClose();
                }}
                onFocus={(event) => {
                    if (isKeyboardFocus(event.target)) showSystemMenu();
                }}
                onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleSystemMenuClose();
                }}
                sx={{
                    // Anchored to the viewport as one more corner control: the same square as sound and
                    // fullscreen, sitting on the fullscreen button's own line one gap to its left. The fan
                    // overflows leftwards out of this box, continuing that line.
                    position: "fixed",
                    bottom: GAME_SYSTEM_CONTROLS_BOTTOM_INSET,
                    right: `calc(${GAME_SYSTEM_CONTROLS_SIDE_INSET} + ${
                        GAME_SYSTEM_CONTROLS_STACK_WIDTH_PX + SYSTEM_DOCK_GAP_PX
                    }px)`,
                    width: SYSTEM_DOCK_BUTTON_SIZE_PX,
                    height: SYSTEM_DOCK_BUTTON_SIZE_PX,
                    zIndex: 1500,
                    pointerEvents: "none",
                }}
            >
                <Box
                    aria-hidden="true"
                    data-system-menu-backplate="true"
                    sx={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        // Four controls on the shared step: the three children plus the medallion itself.
                        width: SYSTEM_DOCK_BUTTON_SIZE_PX + 3 * SYSTEM_DOCK_STEP_PX,
                        height: SYSTEM_DOCK_BUTTON_SIZE_PX,
                        borderRadius: `${SYSTEM_DOCK_BUTTON_SIZE_PX / 2}px`,
                        bgcolor: "rgba(8, 7, 5, 0.82)",
                        opacity: systemMenuOpen ? 1 : 0,
                        transform: systemMenuOpen ? "scaleX(1)" : "scaleX(0.28)",
                        transformOrigin: "right center",
                        transition: "opacity 160ms ease, transform 210ms ease",
                        pointerEvents: systemMenuOpen ? "auto" : "none",
                    }}
                />
                {systemMenuItems.map((item) => (
                    <Box
                        key={item.key}
                        onPointerEnter={(event) => {
                            if (isHoverPointer(event.pointerType)) showSystemMenuLabel(item.label, event.currentTarget);
                        }}
                        onPointerLeave={() => setSystemMenuLabel(null)}
                        onFocus={(event) => {
                            if (isKeyboardFocus(event.target)) showSystemMenuLabel(item.label, event.currentTarget);
                        }}
                        onBlur={() => setSystemMenuLabel(null)}
                        sx={{
                            position: "absolute",
                            top: 0,
                            right: 0,
                            width: SYSTEM_DOCK_BUTTON_SIZE_PX,
                            height: SYSTEM_DOCK_BUTTON_SIZE_PX,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            pointerEvents: systemMenuOpen ? "auto" : "none",
                            // The hit target is placed at its final location immediately. Only the artwork
                            // inside it travels out from the master button, so a first hover never waits for
                            // the fan animation to move the interactive area underneath the cursor.
                            transform: `translate(${item.x}px, ${item.y}px)`,
                            transformOrigin: "center",
                        }}
                    >
                        <Box
                            sx={{
                                position: "relative",
                                width: SYSTEM_DOCK_BUTTON_SIZE_PX,
                                height: SYSTEM_DOCK_BUTTON_SIZE_PX,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                opacity: systemMenuOpen ? 1 : 0,
                                transform: systemMenuOpen
                                    ? "translate(0, 0) scale(1)"
                                    : `translate(${-item.x}px, ${-item.y}px) scale(0.68)`,
                                transformOrigin: "center",
                                transition: `transform 210ms cubic-bezier(0.2, 0.85, 0.24, 1.15) ${
                                    systemMenuOpen ? item.delay : 0
                                }ms, opacity 120ms ease ${systemMenuOpen ? item.delay : 0}ms`,
                            }}
                        >
                            <IconButton
                                aria-label={t(item.label)}
                                disabled={!active}
                                title={!active ? t("Sign in to use social controls") : undefined}
                                aria-pressed={item.active}
                                sx={{
                                    ...dockButtonSx(item.image, item.active),
                                    width: SYSTEM_DOCK_BUTTON_SIZE_PX,
                                    height: SYSTEM_DOCK_BUTTON_SIZE_PX,
                                    minWidth: SYSTEM_DOCK_BUTTON_SIZE_PX,
                                    minHeight: SYSTEM_DOCK_BUTTON_SIZE_PX,
                                    backgroundSize: SYSTEM_DOCK_ARTWORK_BACKGROUND_SIZE,
                                }}
                                onClick={item.onClick}
                            />
                            {item.key === "notifications" && social.unseenCount > 0 ? (
                                <Box
                                    sx={{
                                        position: "absolute",
                                        top: -4,
                                        right: -4,
                                        minWidth: 18,
                                        height: 18,
                                        px: 0.45,
                                        borderRadius: 9,
                                        bgcolor: hocColors.danger,
                                        color: "#fff",
                                        border: "2px solid #160b07",
                                        boxShadow: "0 3px 9px rgba(0,0,0,0.55)",
                                        fontSize: 10,
                                        fontWeight: 700,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        pointerEvents: "none",
                                    }}
                                >
                                    {social.unseenCount > 99 ? "99+" : social.unseenCount}
                                </Box>
                            ) : null}
                        </Box>
                    </Box>
                ))}

                <Box
                    onPointerEnter={(event) => {
                        if (isHoverPointer(event.pointerType))
                            showSystemMenuLabel("System controls", event.currentTarget);
                    }}
                    onPointerLeave={() => setSystemMenuLabel(null)}
                    onFocus={(event) => {
                        if (isKeyboardFocus(event.target)) showSystemMenuLabel("System controls", event.currentTarget);
                    }}
                    onBlur={() => setSystemMenuLabel(null)}
                    sx={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        width: SYSTEM_DOCK_BUTTON_SIZE_PX,
                        height: SYSTEM_DOCK_BUTTON_SIZE_PX,
                        pointerEvents: "auto",
                        overflow: "visible",
                    }}
                >
                    <IconButton
                        aria-label={t("System controls")}
                        aria-expanded={systemMenuOpen}
                        onClick={() => {
                            cancelSystemMenuClose();
                            setSystemMenuOpen((wasOpen) => !wasOpen);
                        }}
                        sx={{
                            // Exactly the sound and fullscreen square. The artwork is painted slightly
                            // over that square so its forged ring MATCHES theirs instead of shrinking
                            // inside its own transparent margin — see the background-size constant.
                            width: SYSTEM_DOCK_BUTTON_SIZE_PX,
                            height: SYSTEM_DOCK_BUTTON_SIZE_PX,
                            minWidth: SYSTEM_DOCK_BUTTON_SIZE_PX,
                            minHeight: SYSTEM_DOCK_BUTTON_SIZE_PX,
                            p: 0,
                            borderRadius: "50%",
                            overflow: "visible",
                            bgcolor: "transparent",
                            border: 0,
                            boxShadow: "none",
                            backgroundImage: `url(${dockButtonImages.systemMenu})`,
                            backgroundPosition: "center",
                            backgroundRepeat: "no-repeat",
                            backgroundSize: SYSTEM_DOCK_ARTWORK_BACKGROUND_SIZE,
                            filter: systemMenuOpen
                                ? "brightness(1.16) saturate(1.06) drop-shadow(0 0 8px rgba(226, 178, 86, 0.68))"
                                : predictionsOpen || friendsOpen || trayOpen
                                  ? "brightness(1.1) drop-shadow(0 0 8px rgba(211, 173, 103, 0.34))"
                                  : "drop-shadow(0 6px 9px rgba(0, 0, 0, 0.55))",
                            transform: systemMenuOpen ? `scale(${SYSTEM_DOCK_HOVER_SCALE})` : "scale(1)",
                            transition: "transform 160ms ease, filter 160ms ease",
                            "&:hover": {
                                bgcolor: "transparent",
                                transform: `scale(${SYSTEM_DOCK_HOVER_SCALE})`,
                                // Identical to the open-state highlight. Moving from the master button to
                                // a child can no longer cause a dim flash between :hover and menu state.
                                filter: "brightness(1.16) saturate(1.06) drop-shadow(0 0 8px rgba(226, 178, 86, 0.68))",
                            },
                            "&:active": { transform: `translateY(1px) scale(${SYSTEM_DOCK_PRESSED_SCALE})` },
                        }}
                    />
                    {!systemMenuOpen && social.unseenCount > 0 ? (
                        <Box
                            sx={{
                                position: "absolute",
                                top: -2,
                                right: -2,
                                minWidth: 19,
                                height: 19,
                                px: 0.45,
                                borderRadius: 10,
                                bgcolor: hocColors.danger,
                                color: "#fff",
                                border: "2px solid #160b07",
                                boxShadow: "0 3px 10px rgba(0,0,0,0.58)",
                                fontSize: 10,
                                fontWeight: 700,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                pointerEvents: "none",
                            }}
                        >
                            {social.unseenCount > 99 ? "99+" : social.unseenCount}
                        </Box>
                    ) : null}
                </Box>
                {systemMenuLabel && shouldShowSystemMenuLabel(systemMenuOpen, systemMenuLabel.text) ? (
                    <Box
                        aria-hidden="true"
                        sx={{
                            ...instantDockLabelSx,
                            top: systemMenuLabel.top,
                            left: systemMenuLabel.left,
                            // The dock now hugs the right edge, so the hint grows away from it.
                            transform: "translate(-100%, -50%)",
                        }}
                    >
                        {t(systemMenuLabel.text)}
                    </Box>
                ) : null}
            </Box>
        </>
    );

    return (
        <>
            {systemMenuMode
                ? createPortal(systemDockControls, document.body)
                : fightDockSlot
                  ? createPortal(dockControls, fightDockSlot)
                  : dockControls}

            <PredictionsPanel open={predictionsOpen} onClose={() => setPredictionsOpen(false)} />
            <NotificationsTray
                open={trayOpen}
                onClose={() => setTrayOpen(false)}
                onMessage={openConversation}
                preview={mockPreview}
            />
            <FriendsPanel
                open={friendsOpen}
                onClose={() => setFriendsOpen(false)}
                onMessage={openConversation}
                preview={mockPreview}
            />
            <ConversationPanel
                friend={conversationFriend}
                preview={mockPreview}
                onClose={() => setConversationFriend(null)}
                onActivity={social.refreshNow}
                onMutedChange={(playerId, muted) =>
                    setConversationFriend((current) =>
                        current?.playerId === playerId ? { ...current, muted } : current,
                    )
                }
            />

            {inviteToast && inviteToastTarget ? (
                <Box
                    role="status"
                    data-social-dock-button="true"
                    sx={{
                        position: "fixed",
                        top: 14,
                        left: "50%",
                        transform: "translateX(-50%)",
                        zIndex: 1450,
                        ...hocPanelSx,
                        px: 1.5,
                        py: 1,
                        maxWidth: "min(92vw, 520px)",
                        boxShadow: "0 8px 24px rgba(0,0,0,0.6)",
                    }}
                >
                    <Stack direction="row" spacing={1.25} alignItems="center">
                        <Typography level="body-md" sx={{ color: hocColors.parchment, minWidth: 0 }}>
                            {inviteToastText}
                        </Typography>
                        <Button
                            size="sm"
                            sx={hocPrimaryButtonSx}
                            onClick={() => {
                                social.dismissInviteToast();
                                setTrayOpen(false);
                                setFriendsOpen(false);
                                setPredictionsOpen(false);
                                setConversationFriend(null);
                                navigate(inviteToastTarget);
                            }}
                        >
                            {t("Join")}
                        </Button>
                        <Button
                            size="sm"
                            variant="plain"
                            sx={{ color: hocColors.muted }}
                            onClick={social.dismissInviteToast}
                        >
                            {t("Later")}
                        </Button>
                    </Stack>
                </Box>
            ) : null}
            <Modal open={popupVisible} onClose={() => popup && social.dismissPopup(popup.requestId)}>
                <ModalDialog variant="outlined" sx={{ ...hocPanelSx, width: 380, maxWidth: "92vw" }}>
                    <Typography level="title-lg" sx={{ color: hocColors.gold }}>
                        {t("Friend request")}
                    </Typography>
                    <Typography level="body-md" sx={{ color: hocColors.parchment }}>
                        {requestPrefix}
                        <b>{popup?.fromUsername}</b>
                        {requestSuffix}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                        <Button
                            sx={hocPrimaryButtonSx}
                            onClick={() => popup && void social.respond(popup.requestId, true)}
                        >
                            {t("Accept")}
                        </Button>
                        <Button
                            variant="outlined"
                            sx={hocSoftButtonSx}
                            onClick={() => popup && void social.respond(popup.requestId, false)}
                        >
                            {t("Decline")}
                        </Button>
                        <Button
                            variant="plain"
                            sx={{ color: hocColors.muted, ml: "auto" }}
                            onClick={() => popup && social.dismissPopup(popup.requestId)}
                        >
                            {t("Later")}
                        </Button>
                    </Stack>
                </ModalDialog>
            </Modal>
        </>
    );
};
