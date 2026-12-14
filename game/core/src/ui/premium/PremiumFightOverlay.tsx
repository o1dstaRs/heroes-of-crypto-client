import React, { useLayoutEffect, useRef } from "react";

import type { PlaySnapshot } from "../../api/play_protocol";
import { usePixiManager } from "../../pixi/PixiGameManager";
import { usePremiumAccess } from "./PremiumAccess";
import { canSuggestPremiumTurn, premiumFightTurnKey } from "./premiumFightState";
import { loadPremiumTurnBrain, startPremiumTurnPreview } from "./premiumTurnRequest";
import { usePremiumSuggestedMoves } from "./usePremiumSuggestedMoves";

export const PremiumFightOverlay: React.FC<{
    snapshot: PlaySnapshot;
    userTeam: number;
    disabled?: boolean;
}> = ({ snapshot, userTeam, disabled = false }) => {
    const manager = usePixiManager();
    const access = usePremiumAccess();
    const suggestedMoves = usePremiumSuggestedMoves();
    const key = premiumFightTurnKey(snapshot);
    const enabled = suggestedMoves && Boolean(access?.active) && canSuggestPremiumTurn(snapshot, userTeam) && !disabled;
    const latestSnapshot = useRef(snapshot);
    latestSnapshot.current = snapshot;

    useLayoutEffect(() => {
        if (!enabled) {
            manager.SetPremiumTurnPreview(undefined);
            return;
        }
        // Premium is active here, so the page may load its own Premium brain and search the turn itself.
        return startPremiumTurnPreview(latestSnapshot.current, (turn) => manager.SetPremiumTurnPreview(turn), {
            team: userTeam,
            brain: loadPremiumTurnBrain,
        });
    }, [enabled, key, manager, userTeam]);

    return null;
};
