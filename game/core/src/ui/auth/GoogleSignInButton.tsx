import { Box, Typography } from "@mui/joy";
import React, { useEffect, useId, useRef, useState } from "react";

import { useTranslation } from "../../i18n/i18n";
import { hocColors } from "../hocTheme";
import {
    AUTH_GOOGLE_BUTTON_WIDTH,
    loadGoogleIdentityServices,
    renderGoogleIdentityButton,
} from "./googleIdentityServices";

type GoogleSignInButtonProps = {
    action: "login" | "signup" | "link";
    disabled?: boolean;
    onCredential: (credential: string) => void;
};

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";
export const googleSignInConfigured = Boolean(GOOGLE_CLIENT_ID);

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({ action, disabled, onCredential }) => {
    const { language, t } = useTranslation();
    const containerRef = useRef<HTMLDivElement | null>(null);
    const callbackRef = useRef(onCredential);
    const state = `hoc-google-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const [unavailable, setUnavailable] = useState(!googleSignInConfigured);

    callbackRef.current = onCredential;

    useEffect(() => {
        const parent = containerRef.current;
        if (!parent || !GOOGLE_CLIENT_ID) {
            return;
        }

        let dispose: (() => void) | undefined;
        let cancelled = false;
        void loadGoogleIdentityServices()
            .then((api) => {
                if (cancelled) {
                    return;
                }
                dispose = renderGoogleIdentityButton(api, parent, {
                    clientId: GOOGLE_CLIENT_ID,
                    state,
                    action,
                    locale: language,
                    width:
                        action === "link"
                            ? parent.clientWidth || 320
                            : Math.min(parent.clientWidth || AUTH_GOOGLE_BUTTON_WIDTH, AUTH_GOOGLE_BUTTON_WIDTH),
                    onCredential: (credential) => callbackRef.current(credential),
                });
            })
            .catch(() => {
                if (!cancelled) {
                    setUnavailable(true);
                }
            });

        return () => {
            cancelled = true;
            dispose?.();
        };
    }, [action, language, state]);

    if (unavailable) {
        if (action !== "link") {
            return (
                <div className="hoc-auth-google" data-kind="error" role="status">
                    {t("Google sign-in is unavailable right now.")}
                </div>
            );
        }
        return (
            <Typography level="body-xs" textColor={hocColors.muted} textAlign="center">
                {t("Google sign-in is unavailable right now.")}
            </Typography>
        );
    }

    return (
        <Box
            ref={containerRef}
            className={action === "link" ? undefined : "hoc-auth-google"}
            aria-disabled={disabled || undefined}
            inert={disabled || undefined}
            sx={{
                width: "100%",
                minHeight: 40,
                display: "flex",
                justifyContent: "center",
                opacity: disabled ? 0.55 : 1,
                pointerEvents: disabled ? "none" : "auto",
            }}
        />
    );
};
