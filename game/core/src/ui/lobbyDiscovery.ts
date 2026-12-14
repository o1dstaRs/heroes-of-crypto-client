import type { LobbyObject } from "@heroesofcrypto/common";

import { tf } from "../i18n/i18n";

export interface PrioritizedLobby {
    isFriendLobby: boolean;
    lobby: LobbyObject;
}

export const prioritizeLobbies = (
    lobbies: readonly LobbyObject[],
    friendPlayerIds: ReadonlySet<string>,
): PrioritizedLobby[] =>
    lobbies
        .map((lobby) => ({
            lobby,
            isFriendLobby: !!lobby.host?.player_id && friendPlayerIds.has(lobby.host.player_id),
        }))
        .sort((left, right) => {
            if (left.isFriendLobby !== right.isFriendLobby) {
                return left.isFriendLobby ? -1 : 1;
            }
            return Number(right.lobby.created_time || 0) - Number(left.lobby.created_time || 0);
        });

const lobbyAge = (createdTime: number | undefined, now: number): { minutes: number; hours: number } => {
    const ageMs = Math.max(0, now - Number(createdTime || 0));
    const minutes = Math.max(1, Math.floor(ageMs / 60_000));
    return { minutes, hours: Math.floor(minutes / 60) };
};

export const lobbyAgeLabel = (createdTime: number | undefined, now: number = Date.now()): string => {
    const { minutes, hours } = lobbyAge(createdTime, now);
    return minutes < 60 ? `${minutes}m` : `${hours}h`;
};

/** "8m ago" in the player's language. */
export const lobbyAgeAgoLabel = (createdTime: number | undefined, now: number = Date.now()): string => {
    const { minutes, hours } = lobbyAge(createdTime, now);
    return minutes < 60 ? tf("{count}m ago", { count: minutes }) : tf("{count}h ago", { count: hours });
};
