import { t, tf } from "../i18n/i18n";

const REQUEST_FAILED = "Request failed: ";

/**
 * A server's refusal, or the request error wrapping it, in the player's language. The server answers in
 * English and its sentences are dictionary keys; the axios interceptors prefix some with "Request failed: ",
 * so the prefix and the server's own sentence translate separately. Unknown text stays as it arrived.
 */
export const translateServerMessage = (message: string): string => {
    const text = message.trim();
    if (text.startsWith(REQUEST_FAILED)) {
        return tf("Request failed: {reason}", { reason: t(text.slice(REQUEST_FAILED.length).trim()) });
    }
    return t(text);
};
