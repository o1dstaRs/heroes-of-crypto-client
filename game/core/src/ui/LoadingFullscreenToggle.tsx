import React, { useCallback, useLayoutEffect, useRef, useState } from "react";

import { images } from "../generated/image_imports";
import { t, useTranslation } from "../i18n/i18n";
import { registerVolumeSlot, VOLUME_SLOT_PRIORITY } from "./audio/volumeSlot";
import { toggleFullscreen } from "./fullscreen";
import { GameCornerExitButton, GameCornerFullscreenButton, GameCornerSlot } from "./GameCornerExit";
import { GameSystemControls } from "./GameSystemControls";
import { useGameLayout } from "./mobile/GameViewport";
import { registerBattleSystemControls } from "./social/systemControlsMode";
import { useFullscreenActive } from "./useFullscreenActive";

/** The touch HUD's fullscreen plate. Where the browser has no fullscreen (iPhone Safari) a tap explains why. */
export const TouchFullscreenPlate: React.FC = () => {
    useTranslation();
    const fullscreen = useFullscreenActive(true);
    const [unavailable, setUnavailable] = useState(false);
    return (
        <>
            <GameCornerFullscreenButton
                fullscreen={fullscreen}
                onClick={() => {
                    void toggleFullscreen({ landscape: true }).then((result) =>
                        setUnavailable(result === "unavailable" || result === "denied"),
                    );
                }}
            />
            {unavailable && (
                <div className="hoc-touch-notice" role="status">
                    <span>{t("Fullscreen is unavailable here. Use Add to Home Screen for an app view.")}</span>
                    <button
                        className="hoc-touch-medallion"
                        aria-label={t("Close")}
                        onClick={() => setUnavailable(false)}
                    >
                        <img src={images.ui_control_close_oxblood_bronze_v2} alt="" draggable={false} />
                    </button>
                </div>
            )}
        </>
    );
};

/** Registers `element` as the speaker's home while it is mounted; `null` releases it. */
export const useVolumeSlotRef = (priority: number) => {
    const release = useRef<() => void>(() => {});
    return useCallback(
        (element: HTMLDivElement | null) => {
            release.current();
            release.current = element ? registerVolumeSlot(element, priority) : () => {};
        },
        [priority],
    );
};

/**
 * A phone's loading screen wears the touch HUD's corner, not the desktop footer: the fullscreen plate where the
 * battle's corner plates stand, and the system medallion beneath it (owner, 2026-12-14). There is no way back
 * from here, and sound waits in More as it does in the battle: its control renders into a hidden slot instead of
 * falling back to a loose corner button.
 */
export const TouchLoadingControls: React.FC = () => {
    const volumeSlotRef = useVolumeSlotRef(VOLUME_SLOT_PRIORITY.gameControls);
    // The medallion takes its compact battle form from this registration, as it does under the game footer.
    useLayoutEffect(() => registerBattleSystemControls(), []);

    return (
        <>
            <div ref={volumeSlotRef} data-touch-loading-controls hidden />
            <GameCornerSlot>
                <TouchFullscreenPlate />
            </GameCornerSlot>
        </>
    );
};

/**
 * Loading-screen system controls. The Pixi loading artwork sits below the HTML input canvas, so this small
 * React overlay carries the same corner HUD every in-game screen wears — sound beside fullscreen in
 * the bottom-right corner, and, when the host has somewhere to go back to, the shared close button. A phone
 * wears the touch HUD's corner instead (TouchLoadingControls).
 *
 * The corner medallion is not mounted here: SocialDock lives at the app root and the shared GameSystemControls footer
 * owns its compact-mode registration, loading screen included.
 */
export const LoadingFullscreenToggle: React.FC<{ onExit?: () => void; exitLabel?: string }> = ({
    onExit,
    exitLabel = "Back",
}) => {
    const { touch } = useGameLayout();
    if (touch) return <TouchLoadingControls />;
    return (
        <>
            <GameSystemControls rightStack zIndex={60} />
            {onExit && (
                <GameCornerSlot>
                    <GameCornerExitButton onClick={onExit} label={exitLabel} />
                </GameCornerSlot>
            )}
        </>
    );
};
