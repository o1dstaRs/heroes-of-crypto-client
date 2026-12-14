// Fails the site build when a Russian or Chinese page still shows text in another language.
//
// usage: bun scripts/check_page_language.ts [distDir]
//
// Reads every built HTML page under /ru/ and /zh/ and checks the text a visitor reads (element text plus
// title/alt/aria-label/placeholder and the description meta tags), with scripts, styles, code and typeset
// formulas removed:
// - Chinese pages: no Cyrillic, and no Latin words except brand and proper names (ALLOWED).
// - Russian pages: no Latin words except those names, and an English game name only in the deliberate
//   "Русское имя (English)" form.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const dist = process.argv[2] ?? join(import.meta.dirname, "..", "dist");

/** Names and abbreviations that are written in Latin in every language. Compared case-sensitively. */
const ALLOWED = new Set(
    (
        "AI HOC HOCAI Google Telegram Discord Twitter GitHub Base Uniswap " +
        "DexScreener CoinMarketCap ETH USDC MMR Elo ID HP PvP FAQ OK RU EN X Mac macOS Windows Linux iPhone iPad " +
        "Android Safari Chrome Firefox Edge WebGL JavaScript HTML CSS URL API JSON PDF Bun Zig KaTeX LaTeX Astro " +
        // Currencies, standards, file formats and units that Russian and Chinese text also writes in Latin.
        "USDT ERC IP GDPR Cookie cookie Wi-Fi Web PixiJS PNG WebP MB GB " +
        // Keyboard keys, named as printed on the key.
        "Shift Enter Alt Ctrl Esc Tab Space " +
        // The company's short name in the legal pages.
        "OSG"
    ).split(/\s+/),
);

const files: string[] = [];
const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith(".html")) files.push(path);
    }
};

/** Removes every element with this tag, nested ones included. */
const dropElements = (html: string, tag: string): string => {
    const pattern = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
    let previous;
    do {
        previous = html;
        html = html.replace(pattern, " ");
    } while (html !== previous);
    return html;
};

/** Removes a KaTeX formula (a span tree with class "katex"), counting nested spans to find its end. */
const dropFormulas = (html: string): string => {
    let out = "";
    let index = 0;
    for (;;) {
        const start = html.indexOf('<span class="katex', index);
        if (start < 0) return out + html.slice(index);
        out += html.slice(index, start);
        let depth = 0;
        const tags = /<\/?span\b[^>]*>/gi;
        tags.lastIndex = start;
        let match;
        while ((match = tags.exec(html))) {
            depth += match[0].startsWith("</") ? -1 : 1;
            if (depth === 0) break;
        }
        index = match ? tags.lastIndex : html.length;
    }
};

const decode = (text: string): string =>
    text
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
        .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
        .replace(/&(copy|mdash|ndash|laquo|raquo|hellip|times|middot);/g, (_, name: string) => ENTITIES[name]);

const ENTITIES: Record<string, string> = {
    copy: "©",
    mdash: "—",
    ndash: "–",
    laquo: "«",
    raquo: "»",
    hellip: "…",
    times: "×",
    middot: "·",
};

/** A tag, read past quoted attribute values ("1/2 -> 1/4" in a data attribute does not end it). */
const TAG = /<(?:[^>"']|"[^"]*"|'[^']*')*>/g;

const readableText = (html: string): string[] => {
    const attributes = [...html.matchAll(/\s(?:title|alt|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]);
    const meta = [
        ...html.matchAll(
            /<meta\s+(?:name|property)="(?:description|og:title|og:description|twitter:title|twitter:description)"\s+content="([^"]*)"/g,
        ),
    ].map((m) => m[1]);
    let body = html;
    for (const tag of ["script", "style", "svg", "code", "pre", "template", "noscript"]) body = dropElements(body, tag);
    body = dropFormulas(body);
    // An element that declares its own language ("English" in the language switcher) is meant to be in it.
    body = body.replace(/<(a|span|option|li)\b[^>]*\slang="[^"]*"[^>]*>[\s\S]*?<\/\1>/gi, " ");
    const text = body
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(
            /<\/(p|div|li|h[1-6]|td|th|tr|section|article|header|footer|nav|button|a|span|label|option|dt|dd)>/gi,
            "\n",
        )
        .replace(TAG, " ");
    return [...text.split("\n"), ...attributes, ...meta]
        .map((line) => decode(line).replace(/\s+/g, " ").trim())
        .filter(Boolean);
};

const latinWords = (line: string, language: "ru" | "zh"): string[] => {
    // The deliberate Russian label form keeps the English game name in brackets: «Медуза (Medusa)».
    const scrubbed = language === "ru" ? line.replace(/([А-Яа-яЁё»"]\s*)\(([A-Z][A-Za-z' -]+)\)/g, "$1") : line;
    const prose = scrubbed
        // Links, file names and addresses are not prose.
        .replace(/\b(?:https?:\/\/|www\.)\S+|\S+\.(?:io|com|org|json|webp|png)\b|0x[0-9a-fA-F]+/g, " ")
        .replace(/Heroes of Crypto(?: AI)?|Old Stars Gaming/gi, " ")
        // Release commits in the patch notes ("клиент ee86f183", "common b60b2ab6").
        .replace(/\b(?:common\s+)?(?=[0-9a-f]*[0-9])[0-9a-f]{7,10}\b/g, " ")
        // The Last Fuse entry names the artifact's former English name on purpose.
        .replace(/Pyre Oath/g, " ");
    return (prose.match(/[A-Za-z][A-Za-z'’-]*[A-Za-z]/g) ?? []).filter((word) => !ALLOWED.has(word));
};

walk(dist);
const problems: string[] = [];
for (const file of files) {
    const path = relative(dist, file);
    const language = path.startsWith("zh/") ? "zh" : path.startsWith("ru/") ? "ru" : undefined;
    if (!language) continue;
    const html = readFileSync(file, "utf8");
    // Astro's redirect stubs ("Redirecting to: /ru/news") are never shown; the browser leaves at once.
    if (/<meta\s+http-equiv="refresh"/i.test(html)) continue;
    const seen = new Set<string>();
    for (const line of readableText(html)) {
        const issues = [
            ...(language === "zh" && /[А-Яа-яЁё]/.test(line) ? ["Cyrillic"] : []),
            ...latinWords(line, language).map((word) => `"${word}"`),
        ];
        if (!issues.length || seen.has(line)) continue;
        seen.add(line);
        problems.push(`${path}: ${issues.slice(0, 6).join(", ")} in: ${line.slice(0, 180)}`);
    }
}

if (problems.length) {
    console.error(`${problems.length} line(s) on Russian/Chinese pages are not in the page's language:`);
    for (const problem of problems.slice(0, 400)) console.error(`  ${problem}`);
    process.exit(1);
}
console.log(`Page language check passed: ${files.length} pages scanned.`);
