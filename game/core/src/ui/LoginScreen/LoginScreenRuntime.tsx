import React, { useId, useRef, useState } from "react";
import { Link } from "react-router";

import { translateServerMessage } from "../../api/serverMessage";
import { intlLocale, setLanguage, SUPPORTED_LANGUAGES, tf, useTranslation } from "../../i18n/i18n";
import { AuthScreen } from "../auth/AuthScreen";
import { useAuthContext } from "../auth/context/auth_context";
import { GoogleSignInButton, googleSignInConfigured } from "../auth/GoogleSignInButton";

type Mode = "login" | "register" | "verify" | "forgot-password";

export const LoginScreen: React.FC = () => {
    const { login, register, loginWithGoogle, confirmCode, requestCode, requestPasswordReset, logout, user } =
        useAuthContext();
    const { language, t } = useTranslation();
    const passwordId = useId();
    const pending = useRef(false);
    const [mode, setMode] = useState<Mode>("login");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [username, setUsername] = useState("");
    const [code, setCode] = useState("");
    const [notice, setNotice] = useState<{ kind: "error" | "success"; message: string }>();
    const [busy, setBusy] = useState(false);

    const mustVerify = user?.is_active === false;
    const currentMode = mustVerify ? "verify" : mode;
    const verifyEmail = user?.email || email.trim();
    const registration = currentMode === "register";
    // Every other language, each under its own native name, so a player who can't read this one still finds theirs.
    const otherLanguages = SUPPORTED_LANGUAGES.filter((entry) => entry.code !== language);
    const showGoogle = googleSignInConfigured && (currentMode === "login" || registration);
    const titles = {
        login: t("Sign in"),
        register: t("Create an account"),
        verify: t("Verify your email"),
        "forgot-password": t("Reset your password"),
    };

    const changeMode = (next: Mode) => {
        setMode(next);
        setPassword("");
        setShowPassword(false);
        setCode("");
        setNotice(undefined);
    };

    const run = async (action: () => Promise<void>, fallback: string) => {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setNotice(undefined);
        try {
            await action();
        } catch (err: unknown) {
            const message = typeof err === "string" ? err : err instanceof Error ? err.message : fallback;
            setNotice({ kind: "error", message: translateServerMessage(message || fallback) });
        } finally {
            pending.current = false;
            setBusy(false);
        }
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void run(async () => {
            const address = email.trim();
            switch (currentMode) {
                case "verify":
                    await confirmCode(verifyEmail, code.trim().toUpperCase());
                    break;
                case "forgot-password":
                    await requestPasswordReset(address);
                    setNotice({ kind: "success", message: t("Check your email for a password reset link.") });
                    break;
                case "register":
                    await register(address, password, username.trim());
                    changeMode("verify");
                    break;
                case "login":
                    await login(address, password);
                    break;
            }
        }, "Something went wrong");
    };

    const backToSignIn = () => {
        void run(async () => {
            if (mustVerify) await logout();
            changeMode("login");
        }, "Something went wrong");
    };

    const primary = {
        login: t("Sign In"),
        register: t("Create Account"),
        verify: t("Verify Email"),
        "forgot-password": t("Send Reset Link"),
    };

    return (
        <AuthScreen
            title={titles[currentMode]}
            footer={
                <>
                    <Link to="/">
                        <span aria-hidden="true">←</span>
                        {t("Back to game")}
                    </Link>
                    <span className="hoc-auth-languages">
                        {otherLanguages.map((entry) => (
                            <button
                                key={entry.code}
                                type="button"
                                className="hoc-auth-link"
                                lang={intlLocale(entry.code)}
                                onClick={() => setLanguage(entry.code)}
                            >
                                {entry.label}
                            </button>
                        ))}
                    </span>
                </>
            }
        >
            {currentMode === "verify" && (
                <p className="hoc-auth-note">
                    {tf("Enter the code sent to {email}.", { email: verifyEmail || t("your email address") })}
                </p>
            )}
            {currentMode === "forgot-password" && (
                <p className="hoc-auth-note">{t("We’ll email you a link to reset your password.")}</p>
            )}
            {showGoogle && (
                <>
                    <GoogleSignInButton
                        action={registration ? "signup" : "login"}
                        disabled={busy}
                        onCredential={(credential) =>
                            void run(() => loginWithGoogle(credential), "Google sign-in failed")
                        }
                    />
                    <p className="hoc-auth-divider">{t("or use email")}</p>
                </>
            )}
            <form className="hoc-auth-form" method="post" aria-busy={busy || undefined} onSubmit={handleSubmit}>
                {registration && (
                    <label className="hoc-auth-field">
                        {t("Username")}
                        <input
                            name="username"
                            autoComplete="username"
                            autoCapitalize="none"
                            minLength={3}
                            maxLength={42}
                            value={username}
                            onChange={(event) => setUsername(event.target.value)}
                            disabled={busy}
                            required
                        />
                    </label>
                )}
                {currentMode === "verify" ? (
                    <label className="hoc-auth-field">
                        {t("Verification code")}
                        <input
                            name="code"
                            autoComplete="one-time-code"
                            autoCapitalize="characters"
                            spellCheck={false}
                            minLength={6}
                            value={code}
                            onChange={(event) => setCode(event.target.value)}
                            disabled={busy}
                            required
                        />
                    </label>
                ) : (
                    <label className="hoc-auth-field">
                        {t("Email address")}
                        <input
                            name="email"
                            type="email"
                            autoComplete={currentMode === "login" ? "username" : "email"}
                            autoCapitalize="none"
                            spellCheck={false}
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            disabled={busy}
                            required
                        />
                    </label>
                )}
                {(currentMode === "login" || registration) && (
                    <div className="hoc-auth-field">
                        <label htmlFor={passwordId}>{t("Password")}</label>
                        <div className="hoc-auth-password">
                            <input
                                id={passwordId}
                                name="password"
                                type={showPassword ? "text" : "password"}
                                autoComplete={registration ? "new-password" : "current-password"}
                                aria-describedby={registration ? passwordId + "-hint" : undefined}
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                disabled={busy}
                                required
                            />
                            <button
                                type="button"
                                className="hoc-auth-toggle"
                                aria-controls={passwordId}
                                aria-label={t(showPassword ? "Hide password" : "Show password")}
                                disabled={busy}
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {t(showPassword ? "Hide" : "Show")}
                            </button>
                        </div>
                        {registration && (
                            <p id={passwordId + "-hint"} className="hoc-auth-note">
                                {t(
                                    "Use 8–50 characters with uppercase, lowercase, a number, and one of @ $ ! % * ? &.",
                                )}
                            </p>
                        )}
                    </div>
                )}
                <button type="submit" className="hoc-auth-primary" disabled={busy}>
                    {busy ? t("Please wait…") : primary[currentMode]}
                </button>
            </form>

            <div className="hoc-auth-actions">
                {currentMode === "login" ? (
                    <>
                        <button
                            type="button"
                            className="hoc-auth-link"
                            disabled={busy}
                            onClick={() => changeMode("register")}
                        >
                            {t("Create an account")}
                        </button>
                        <button
                            type="button"
                            className="hoc-auth-link"
                            disabled={busy}
                            onClick={() => changeMode("forgot-password")}
                        >
                            {t("Forgot password?")}
                        </button>
                    </>
                ) : (
                    <>
                        {currentMode === "verify" && (
                            <button
                                type="button"
                                className="hoc-auth-link"
                                disabled={busy || !verifyEmail}
                                onClick={() =>
                                    void run(async () => {
                                        await requestCode(verifyEmail);
                                        setNotice({
                                            kind: "success",
                                            message: tf("A new code is on its way to {email}.", { email: verifyEmail }),
                                        });
                                    }, "Could not resend the code")
                                }
                            >
                                {t("Resend code")}
                            </button>
                        )}
                        <button type="button" className="hoc-auth-link" disabled={busy} onClick={backToSignIn}>
                            {t("Back to sign in")}
                        </button>
                    </>
                )}
            </div>

            {notice && (
                <p
                    className="hoc-auth-status"
                    role={notice.kind === "error" ? "alert" : "status"}
                    data-kind={notice.kind}
                >
                    {notice.message}
                </p>
            )}
        </AuthScreen>
    );
};
