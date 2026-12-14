import { ResponseMe, type ResponseMeObject } from "@heroesofcrypto/common/src/generated/protobuf/v1/messages_reexports";

import { byLanguage, documentLanguage } from "./localization";

export type GoogleAuthFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

interface GoogleLoginRequest {
    authBaseUrl: string;
    credential: string;
    isProd: boolean;
    requestId: string;
    fetchImpl?: GoogleAuthFetch;
}

export interface GoogleLoginSession {
    token: string;
    user: ResponseMeObject;
}

export const googleLoginPath = (isProd: boolean): string => (isProd ? "/v1/google-login" : "/v1/auth/google-login");

/** Errors shown on the sign-in form, in the page's language (English outside a browser). */
const errorText = () =>
    byLanguage(documentLanguage(), {
        en: {
            noCredential: "Google did not return a credential",
            failedStatus: (status: number) => `Google sign-in failed with status ${status}`,
            noToken: "Google sign-in response did not include a session token",
        },
        ru: {
            noCredential: "Google не вернул данные для входа",
            failedStatus: (status: number) => `Не удалось войти через Google, статус ${status}`,
            noToken: "Ответ на вход через Google не содержит токена сессии",
        },
        zh: {
            noCredential: "Google 未返回登录凭据",
            failedStatus: (status: number) => `Google 登录失败，状态码${status}`,
            noToken: "Google 登录响应中缺少会话令牌",
        },
    });

export async function exchangeGoogleCredential({
    authBaseUrl,
    credential,
    isProd,
    requestId,
    fetchImpl = fetch,
}: GoogleLoginRequest): Promise<GoogleLoginSession> {
    const normalizedCredential = credential.trim();
    if (!normalizedCredential) {
        throw new Error(errorText().noCredential);
    }

    const response = await fetchImpl(`${authBaseUrl.replace(/\/$/, "")}${googleLoginPath(isProd)}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-request-id": requestId,
        },
        body: JSON.stringify({ credential: normalizedCredential }),
    });

    if (!response.ok) {
        const body = (await response.text()).trim();
        throw new Error(body && body !== "Bad Request" ? body : errorText().failedStatus(response.status));
    }

    const token = response.headers.get("authorization") || response.headers.get("x-new-token") || "";
    if (!token) {
        throw new Error(errorText().noToken);
    }

    const responseBytes = new Uint8Array(await response.arrayBuffer());
    const user = ResponseMe.deserializeBinary(responseBytes).toObject();
    return { token, user };
}
