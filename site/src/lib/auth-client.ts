import {
    ConfirmCode,
    NewPlayer,
    RequestCode,
    ResetPassword,
    ResponseMe,
} from "@heroesofcrypto/common/src/generated/protobuf/v1/messages_reexports";

import {
    AUTH_GOOGLE_BUTTON_WIDTH,
    loadGoogleIdentityServices,
    renderGoogleIdentityButton,
} from "../../../game/core/src/ui/auth/googleIdentityServices";
import { writeAuthStorage } from "./auth-storage";
import { exchangeGoogleCredential } from "./google-auth";
import { byLanguage, documentLanguage } from "./localization";

type AuthAction = "login" | "register" | "verify" | "forgot-password" | "reset-password";

const sameOrigin = globalThis.location?.origin ?? "";
const host = globalThis.location?.hostname ?? "";

// Resolve prod from the runtime hostname first. Astro doesn't reliably inline the build-time env
// flags (import.meta.env.PROD / VITE_IS_PROD) into this client-side script the way it does in page
// frontmatter, so relying on them pointed account creation at the static site origin (heroesofcrypto.io)
// — which nginx serves as static files and rejects POST with 405 — instead of the auth API. The
// hostname is authoritative: any *.heroesofcrypto.io (or the bare apex) is production.
const isProd =
    host === "heroesofcrypto.io" ||
    host.endsWith(".heroesofcrypto.io") ||
    (import.meta.env.VITE_IS_PROD !== "false" && import.meta.env.PROD === true) ||
    import.meta.env.VITE_IS_PROD === "true";

const authBaseUrl =
    import.meta.env.VITE_HOST_AUTH_API ||
    import.meta.env.VITE_AUTH_API ||
    (isProd ? "https://auth.heroesofcrypto.io" : sameOrigin || "http://localhost:3001");

const endpoints = {
    login: isProd ? "/v1/login" : "/v1/auth/login",
    register: isProd ? "/v1/register" : "/v1/auth/register",
    confirmCode: isProd ? "/v1/confirm-verification-code" : "/v1/auth/confirm-verification-code",
    requestCode: isProd ? "/v1/request-verification-code" : "/v1/auth/request-verification-code",
    requestPasswordReset: isProd ? "/v1/request-password-reset" : "/v1/auth/request-password-reset",
    resetPassword: isProd ? "/v1/reset-password" : "/v1/auth/reset-password",
};

const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,50}$/;
const usernamePattern = /^[a-zA-Z0-9]{3,42}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hexPattern = /^[0-9a-fA-F]+$/;
const language = documentLanguage();
const messages = byLanguage(language, {
    en: {
        requestFailed: (text: string) => `Request failed: ${text}`,
        invalidInputs: "Request failed: Invalid inputs",
        failedStatus: (status: number) => `Request failed with status ${status}`,
        emailInvalid: "Email must be a valid email address",
        usernameInvalid: "Username must be 3-42 letters or numbers",
        passwordInvalid:
            "Password must be 8-50 characters and include uppercase, lowercase, number, and special character",
        passwordsMustMatch: "Passwords must match",
        codeShort: "Code must be at least 6 characters",
        tokenInvalid: "Token must be a 64-character hexadecimal string",
        success: "Success",
        show: "Show",
        hide: "Hide",
        verificationRequested: "Verification code requested.",
    },
    ru: {
        requestFailed: (text: string) => `Запрос не выполнен: ${text}`,
        invalidInputs: "Запрос не выполнен: проверьте введённые данные",
        failedStatus: (status: number) => `Запрос не выполнен, статус ${status}`,
        emailInvalid: "Введите корректный адрес электронной почты.",
        usernameInvalid: "Имя пользователя должно содержать 3–42 латинские буквы или цифры.",
        passwordInvalid:
            "Пароль должен быть длиной 8–50 символов и включать заглавную букву, строчную букву, цифру и спецсимвол.",
        passwordsMustMatch: "Пароли должны совпадать.",
        codeShort: "Код должен содержать минимум 6 символов.",
        tokenInvalid: "Токен должен быть 64-символьной шестнадцатеричной строкой.",
        success: "Готово.",
        show: "Показать",
        hide: "Скрыть",
        verificationRequested: "Код подтверждения запрошен.",
    },
    zh: {
        requestFailed: (text: string) => `请求失败：${text}`,
        invalidInputs: "请求失败：请检查输入的信息",
        failedStatus: (status: number) => `请求失败，状态码${status}`,
        emailInvalid: "请输入有效的邮箱地址。",
        usernameInvalid: "用户名需为3–42个英文字母或数字。",
        passwordInvalid: "密码需为8–50个字符，并包含大写字母、小写字母、数字和特殊符号。",
        passwordsMustMatch: "两次输入的密码不一致。",
        codeShort: "验证码至少需要6个字符。",
        tokenInvalid: "令牌必须是64位十六进制字符串。",
        success: "操作成功。",
        show: "显示",
        hide: "隐藏",
        verificationRequested: "已重新发送验证码。",
    },
});
// Google's button speaks the page's language.
const googleLocale = byLanguage(language, { en: "en", ru: "ru", zh: "zh-CN" });

function requestId() {
    return typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function absoluteEndpoint(path: string) {
    return `${authBaseUrl.replace(/\/$/, "")}${path}`;
}

function hexToBytes(hex: string) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
        bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
    }
    return bytes;
}

async function responseMessage(response: Response) {
    const text = await response.text();
    if (text && text !== "Bad Request") {
        return messages.requestFailed(text);
    }

    if (response.status === 400) {
        return messages.invalidInputs;
    }

    return messages.failedStatus(response.status);
}

async function postProto(path: string, body: Uint8Array, parseResponse = false) {
    const response = await fetch(absoluteEndpoint(path), {
        method: "POST",
        headers: {
            "Content-Type": "application/octet-stream",
            "x-request-id": requestId(),
        },
        body,
    });

    if (!response.ok) {
        throw new Error(await responseMessage(response));
    }

    const authorization = response.headers.get("authorization");
    const newToken = response.headers.get("x-new-token");
    const token = authorization || newToken;

    if (token) {
        writeAuthStorage("accessToken", token);
    }

    if (!parseResponse) {
        return null;
    }

    const responseBytes = new Uint8Array(await response.arrayBuffer());
    const user = ResponseMe.deserializeBinary(responseBytes).toObject();
    writeAuthStorage("hocAuthUser", JSON.stringify(user));
    return user;
}

function setStatus(form: HTMLFormElement, message: string, kind: "error" | "success" | "info") {
    const status = form.querySelector<HTMLElement>("[data-auth-status]");
    if (!status) return;

    status.textContent = message;
    status.dataset.kind = kind;
    status.setAttribute("role", kind === "error" ? "alert" : "status");
    status.hidden = false;
}

function setSubmitting(form: HTMLFormElement, submitting: boolean) {
    for (const control of form.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")) {
        control.disabled = submitting;
    }
    const google = form.querySelector<HTMLElement>("[data-google-auth]");
    if (google) google.inert = submitting;
    if (submitting) {
        form.setAttribute("aria-busy", "true");
        const status = form.querySelector<HTMLElement>("[data-auth-status]");
        if (status) status.hidden = true;
    } else {
        form.removeAttribute("aria-busy");
    }
}

function value(form: HTMLFormElement, name: string) {
    const input = form.elements.namedItem(name);
    if (!(input instanceof HTMLInputElement)) return "";
    return name === "password" || name === "confirmPassword" ? input.value : input.value.trim();
}

function validate(action: AuthAction, form: HTMLFormElement) {
    const email = value(form, "email");
    const password = value(form, "password");

    if (
        ["login", "register", "verify", "forgot-password", "reset-password"].includes(action) &&
        !emailPattern.test(email)
    ) {
        return messages.emailInvalid;
    }

    if (action === "register" && !usernamePattern.test(value(form, "username"))) {
        return messages.usernameInvalid;
    }

    if ((action === "register" || action === "reset-password") && !passwordPattern.test(password)) {
        return messages.passwordInvalid;
    }

    if (action === "reset-password" && value(form, "confirmPassword") !== password) {
        return messages.passwordsMustMatch;
    }

    if (action === "verify" && value(form, "code").length < 6) {
        return messages.codeShort;
    }

    if (action === "reset-password") {
        const token = value(form, "token");
        if (token.length !== 64 || !hexPattern.test(token)) {
            return messages.tokenInvalid;
        }
    }

    return "";
}

function localizedAuthPath(path: string): string {
    return language === "en" ? path : `/${language}${path}`;
}

// Honour a ?redirect= return URL only when it's a same-site absolute path — guards against
// open-redirects (external URLs, protocol-relative //host).
function safeRedirectTarget(): string {
    const raw = new URLSearchParams(window.location.search).get("redirect");
    if (!raw?.startsWith("/") || raw.startsWith("//")) return "";
    try {
        return new URL(raw, window.location.origin).origin === window.location.origin ? raw : "";
    } catch {
        return "";
    }
}

// Auth succeeds but nothing was navigating the user onward — the token is stored and the form just
// sat on "success". Route each action to where it should go next (login/verify -> the game).
function redirectAfterAuth(action: AuthAction, email: string, requiresVerification = false): void {
    let target = "";
    const redirect = safeRedirectTarget();
    if (action === "register" || (action === "login" && requiresVerification)) {
        const query = new URLSearchParams();
        if (email) query.set("email", email);
        if (redirect) query.set("redirect", redirect);
        target = localizedAuthPath(`/auth/verify/${query.size ? `?${query}` : ""}`);
    } else if (action === "login" || action === "verify") {
        target = redirect || localizedAuthPath("/play");
    } else if (action === "reset-password") {
        target = localizedAuthPath(`/auth/login/${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ""}`);
    }
    if (target) {
        // Brief pause so the success status is visible before we navigate.
        globalThis.setTimeout(() => globalThis.location.assign(target), 700);
    }
}

async function submitAuthForm(form: HTMLFormElement) {
    if (form.hasAttribute("aria-busy")) return;
    const action = form.dataset.authAction as AuthAction;
    const successMessage = form.dataset.successMessage || messages.success;
    const validationError = validate(action, form);

    if (validationError) {
        setStatus(form, validationError, "error");
        return;
    }

    setSubmitting(form, true);

    try {
        let requiresVerification = false;
        if (action === "login") {
            const request = new NewPlayer({ email: value(form, "email"), password: value(form, "password") });
            const user = await postProto(endpoints.login, request.serializeBinary(), true);
            requiresVerification = user?.is_active === false;
        }

        if (action === "register") {
            const request = new NewPlayer({
                username: value(form, "username"),
                email: value(form, "email"),
                password: value(form, "password"),
            });
            await postProto(endpoints.register, request.serializeBinary(), true);
        }

        if (action === "verify") {
            const request = new ConfirmCode({ email: value(form, "email"), code: value(form, "code").toUpperCase() });
            await postProto(endpoints.confirmCode, request.serializeBinary());
        }

        if (action === "forgot-password") {
            const request = new RequestCode({ email: value(form, "email") });
            await postProto(endpoints.requestPasswordReset, request.serializeBinary());
        }

        if (action === "reset-password") {
            const request = new ResetPassword({
                email: value(form, "email"),
                password: value(form, "password"),
                token: hexToBytes(value(form, "token")),
            });
            await postProto(endpoints.resetPassword, request.serializeBinary());
        }

        setStatus(form, successMessage, "success");
        form.dispatchEvent(new CustomEvent("hoc-auth-success", { bubbles: true, detail: { action } }));
        redirectAfterAuth(action, value(form, "email"), requiresVerification);
    } catch (error) {
        setStatus(form, error instanceof Error ? error.message : String(error), "error");
    } finally {
        setSubmitting(form, false);
    }
}

function fillQueryDefaults(form: HTMLFormElement) {
    const params = new URLSearchParams(window.location.search);
    for (const name of ["email", "token", "code"]) {
        const queryValue = params.get(name);
        const input = form.elements.namedItem(name);
        if (queryValue && input instanceof HTMLInputElement) {
            input.value = queryValue;
        }
    }
    const token = form.elements.namedItem("token");
    if (token instanceof HTMLInputElement && token.value.length === 64 && hexPattern.test(token.value)) {
        token.type = "hidden";
        form.querySelector("[data-reset-token]")?.setAttribute("hidden", "");
        form.querySelector("[data-reset-instructions]")?.setAttribute("hidden", "");
    }
}

function bindAuthForm(form: HTMLFormElement) {
    fillQueryDefaults(form);
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        void submitAuthForm(form);
    });
}

function bindAuthLinks() {
    const query = new URLSearchParams(window.location.search);
    const redirect = safeRedirectTarget();
    for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-auth-route], [data-auth-language]")) {
        const target = new URL(link.href);
        if (target.origin !== window.location.origin) continue;
        if (redirect) target.searchParams.set("redirect", redirect);
        if (link.hasAttribute("data-auth-language")) {
            for (const name of ["email", "token", "code"]) {
                const value = query.get(name);
                if (value) target.searchParams.set(name, value);
            }
        }
        link.href = target.toString();
    }
}

function bindPasswordToggles() {
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-password-toggle]")) {
        button.addEventListener("click", () => {
            const target = button.dataset.passwordToggle;
            const input = target ? document.getElementById(target) : null;
            if (!(input instanceof HTMLInputElement)) return;

            input.type = input.type === "password" ? "text" : "password";
            const show = button.dataset.showLabel || messages.show;
            const hide = button.dataset.hideLabel || messages.hide;
            const masked = input.type === "password";
            button.textContent = masked ? show : hide;
            button.setAttribute(
                "aria-label",
                (masked ? button.dataset.showAccessibleLabel : button.dataset.hideAccessibleLabel) ||
                    button.textContent,
            );
        });
    }
}

function bindResendCode() {
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-auth-request-code]")) {
        button.addEventListener("click", async () => {
            const form = button.closest("form");
            if (!(form instanceof HTMLFormElement) || form.hasAttribute("aria-busy")) return;

            const email = value(form, "email");
            if (!emailPattern.test(email)) {
                setStatus(form, messages.emailInvalid, "error");
                return;
            }

            setSubmitting(form, true);
            try {
                const request = new RequestCode({ email });
                await postProto(endpoints.requestCode, request.serializeBinary());
                setStatus(form, button.dataset.successMessage || messages.verificationRequested, "info");
            } catch (error) {
                setStatus(form, error instanceof Error ? error.message : String(error), "error");
            } finally {
                setSubmitting(form, false);
            }
        });
    }
}

async function submitGoogleCredential(form: HTMLFormElement, credential: string) {
    if (form.hasAttribute("aria-busy")) return;
    const successMessage = form.dataset.googleSuccessMessage || messages.success;
    setSubmitting(form, true);

    try {
        const session = await exchangeGoogleCredential({
            authBaseUrl,
            credential,
            isProd,
            requestId: requestId(),
        });
        writeAuthStorage("accessToken", session.token);
        writeAuthStorage("hocAuthUser", JSON.stringify(session.user));
        setStatus(form, successMessage, "success");
        form.dispatchEvent(new CustomEvent("hoc-auth-success", { bubbles: true, detail: { action: "google" } }));
        redirectAfterAuth("login", session.user.email || "", session.user.is_active === false);
    } catch (error) {
        setStatus(form, error instanceof Error ? error.message : String(error), "error");
    } finally {
        setSubmitting(form, false);
    }
}

async function bindGoogleAuth(container: HTMLElement) {
    const form = container.closest("form");
    if (!(form instanceof HTMLFormElement)) return;

    const clientId = container.dataset.googleClientId?.trim() ?? "";
    if (!clientId) {
        container.textContent = container.dataset.googleUnavailableMessage || "Google sign-in is not configured";
        container.dataset.kind = "error";
        return;
    }

    try {
        const api = await loadGoogleIdentityServices();
        renderGoogleIdentityButton(api, container, {
            clientId,
            state: `hoc-site-google-${form.dataset.authAction || "login"}`,
            action: form.dataset.authAction === "register" ? "signup" : "login",
            width: Math.min(container.clientWidth || AUTH_GOOGLE_BUTTON_WIDTH, AUTH_GOOGLE_BUTTON_WIDTH),
            locale: googleLocale,
            onCredential: (credential) => void submitGoogleCredential(form, credential),
        });
    } catch {
        container.setAttribute("role", "status");
        container.textContent = container.dataset.googleUnavailableMessage || "Could not load Google sign-in";
        container.dataset.kind = "error";
    }
}

for (const form of document.querySelectorAll<HTMLFormElement>("form[data-auth-action]")) {
    bindAuthForm(form);
}

bindAuthLinks();
bindPasswordToggles();
bindResendCode();

for (const container of document.querySelectorAll<HTMLElement>("[data-google-auth]")) {
    void bindGoogleAuth(container);
}
