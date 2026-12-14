import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Tooltip } from "./Tooltip";

const markup = (element: React.ReactElement): string => renderToStaticMarkup(element);

describe("Tooltip while closed", () => {
    test("names its child with the title and draws no slab", () => {
        const html = markup(
            <Tooltip title="Skip turn">
                <button type="button">x</button>
            </Tooltip>,
        );
        expect(html).toBe('<button type="button" aria-label="Skip turn">x</button>');
    });

    test("leaves the child's own name alone", () => {
        const html = markup(
            <Tooltip title="Accept (A)">
                <button type="button" aria-label="Accept">
                    x
                </button>
            </Tooltip>,
        );
        expect(html).toContain('aria-label="Accept"');
        expect(html).not.toContain("Accept (A)");
    });

    test("describes rather than names the child when asked, through a native title", () => {
        const html = markup(
            <Tooltip title="Explain this unit" describeChild>
                <button type="button" aria-label="Premium">
                    x
                </button>
            </Tooltip>,
        );
        expect(html).toContain('title="Explain this unit"');
        expect(html).toContain('aria-label="Premium"');
        expect(html).not.toContain("aria-describedby");
    });

    test("a rich title neither names nor describes the child until it opens", () => {
        const html = markup(
            <Tooltip title={<b>Veteran Helm</b>}>
                <span>x</span>
            </Tooltip>,
        );
        expect(html).toBe("<span>x</span>");
    });

    test("an open tooltip is not drawn without a document, but its child points at it", () => {
        const html = markup(
            <Tooltip title={<b>Veteran Helm</b>} open id="helm">
                <span>x</span>
            </Tooltip>,
        );
        expect(html).toBe('<span aria-labelledby="helm">x</span>');
    });

    test("an empty title never opens (and, as with Joy, still names the child with it)", () => {
        const html = markup(
            <Tooltip title="" open id="none">
                <span>x</span>
            </Tooltip>,
        );
        expect(html).toBe('<span aria-label="">x</span>');
    });
});
