/** Browser stand-in for the audit path join. Production search does not build that path. */
export function join(...parts: string[]): string {
    return parts.join("/");
}

/** The path of a research weights file (common's ai/setup/draft_ship.ts), which the browser never reads. */
export function resolve(...parts: string[]): string {
    return join(...parts);
}
