import React, { useState } from "react";

import { t } from "../../i18n/i18n";
import { isFullscreenActive, toggleFullscreen } from "../fullscreen";
import "./TurnDevicePrompt.scss";

/** Which way out of portrait this device offers: a tap that locks landscape, or a setting to change. */
export type TurnDeviceRoute = "lock" | "ios" | "auto-rotate";

type LockableOrientation = ScreenOrientation & { lock?: (mode: string) => Promise<void> };

/**
 * iPhone and iPad (which reports itself as a Mac with touch) have no orientation lock for pages, so the player
 * is pointed at Portrait Orientation Lock. Android browsers can lock landscape from a tap once fullscreen.
 */
export const turnDeviceRoute = (
    userAgent: string,
    maxTouchPoints: number,
    canLockOrientation: boolean,
): TurnDeviceRoute => {
    const ios = /iP(hone|ad|od)/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
    if (ios) return "ios";
    return canLockOrientation ? "lock" : "auto-rotate";
};

const readRoute = (): TurnDeviceRoute => {
    if (typeof navigator === "undefined" || typeof document === "undefined") return "auto-rotate";
    const orientation = (typeof screen !== "undefined" ? screen.orientation : undefined) as
        LockableOrientation | undefined;
    const fullscreen =
        document.fullscreenEnabled ||
        Boolean((document as Document & { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled);
    return turnDeviceRoute(
        navigator.userAgent,
        navigator.maxTouchPoints ?? 0,
        typeof orientation?.lock === "function" && fullscreen,
    );
};

/** Fullscreen first (browsers only lock orientation there), then landscape. */
const playInLandscape = async (): Promise<boolean> => {
    if (!isFullscreenActive()) return (await toggleFullscreen({ landscape: true })) === "entered";
    try {
        await (screen.orientation as LockableOrientation).lock?.("landscape");
        return true;
    } catch {
        return false;
    }
};

/**
 * Covers the game while a touch device is held upright. The game is drawn only in landscape; rotating the page
 * for the player put the browser's address and tab bars along the battlefield and turned every control on its
 * side, so the player turns the device instead.
 */
export const TurnDevicePrompt: React.FC = () => {
    const [route, setRoute] = useState(readRoute);
    return (
        <div className="hoc-turn-device" role="dialog" aria-modal="true" aria-labelledby="hoc-turn-device-title">
            <svg className="hoc-turn-device__phone" viewBox="0 0 64 64" aria-hidden="true">
                <path className="hoc-turn-device__arrow" d="M14 15a24 24 0 0 1 33-3" />
                <path className="hoc-turn-device__arrow" d="M42 7l6 5-7 3" />
                <g className="hoc-turn-device__device">
                    <rect x="22" y="14" width="20" height="36" rx="4" />
                    <line x1="29" y1="45" x2="35" y2="45" />
                </g>
            </svg>
            <h2 id="hoc-turn-device-title">{t("Turn your device sideways")}</h2>
            <p>{t("The battlefield is played in landscape.")}</p>
            {route === "lock" && (
                <button
                    type="button"
                    onClick={() => {
                        void playInLandscape().then((locked) => {
                            // A refused lock leaves the device's own rotation as the only way.
                            if (!locked) setRoute("auto-rotate");
                        });
                    }}
                >
                    {t("Play in landscape")}
                </button>
            )}
            <p className="hoc-turn-device__hint">
                {route === "ios"
                    ? t("Screen not turning? Open Control Centre and switch off Portrait Orientation Lock.")
                    : t("Screen not turning? Switch on Auto-rotate in your quick settings.")}
            </p>
        </div>
    );
};
