import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { ruBlogPosts, type LocalizedBlogPost } from "./blog-ru";
import { zhBlogPosts } from "./blog-zh";

/** Published in English only; the Russian and Chinese news pages link to the English article. */
const ENGLISH_ONLY = new Set(["2026-08-06-inside-the-a19-ai"]);

const blogDirectory = new URL("../content/blog/", import.meta.url);

interface EnglishPost {
    id: string;
    date: string;
    tags: number;
    /** Block types in order: p, h2, or table with its row count. */
    shape: string[];
}

const englishPosts: EnglishPost[] = readdirSync(blogDirectory)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
        const source = readFileSync(new URL(file, blogDirectory), "utf8");
        const [, frontmatter = "", body = ""] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source) ?? [];
        const shape = body
            .split(/\n\s*\n/)
            .map((block) => block.trim())
            .filter(Boolean)
            .map((block) => {
                if (block.startsWith("## ")) return "h2";
                if (block.startsWith("|")) return `table:${block.split("\n").length - 2}`;
                return "p";
            });
        return {
            id: file.replace(/\.md$/, ""),
            date: /^date: "([^"]+)"/m.exec(frontmatter)?.[1] ?? "",
            tags: (frontmatter.match(/^\s+- /gm) ?? []).length,
            shape,
        };
    });

const translatedShape = (post: LocalizedBlogPost) =>
    post.blocks.map((block) => (block.type === "table" ? `table:${block.rows.length}` : block.type));

const allText = (post: LocalizedBlogPost) =>
    [
        post.title,
        post.excerpt,
        ...post.tags,
        ...post.blocks.flatMap((block) =>
            block.type === "table" ? [...block.headers, ...block.rows.flat()] : [block.text],
        ),
    ].join("\n");

describe.each([
    ["ru", ruBlogPosts],
    ["zh", zhBlogPosts],
] as const)("%s news posts", (language, posts) => {
    test("translate every English post except the English-only research article, block for block", () => {
        const translatable = englishPosts.filter((post) => !ENGLISH_ONLY.has(post.id));
        expect(posts.map((post) => post.id).sort()).toEqual(translatable.map((post) => post.id).sort());
        for (const english of translatable) {
            const post = posts.find((candidate) => candidate.id === english.id)!;
            expect(post.date, english.id).toBe(english.date);
            expect(post.tags.length, english.id).toBe(english.tags);
            expect(translatedShape(post), english.id).toEqual(english.shape);
            for (const block of post.blocks) {
                if (block.type === "table") {
                    for (const row of block.rows) expect(row.length, english.id).toBe(block.headers.length);
                }
            }
        }
    });

    test("leave no text in another script", () => {
        for (const post of posts) {
            const text = allText(post).replaceAll("Heroes of Crypto", "");
            if (language === "zh") expect(text, post.id).not.toMatch(/[Ѐ-ӿ]/);
            expect(text, post.id).not.toMatch(/[A-Za-z]/);
        }
    });
});
