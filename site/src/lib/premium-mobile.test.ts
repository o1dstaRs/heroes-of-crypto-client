import { describe, expect, test } from "bun:test";

import { pickCurrentSection } from "./premium-mobile";

describe("pickCurrentSection", () => {
    test("is the lowest section whose top has passed the line", () => {
        const sections = [
            { key: "overview", top: -900 },
            { key: "crew", top: -40 },
            { key: "units", top: 300 },
        ];
        expect(pickCurrentSection(sections, 120)).toBe("crew");
        expect(pickCurrentSection(sections, 300)).toBe("units");
    });

    test("does not depend on the order of the links", () => {
        // The Ask Premium AI link comes first in the bar but points at the last section on the page.
        const sections = [
            { key: "ai", top: 60 },
            { key: "overview", top: -4000 },
            { key: "evidence", top: -700 },
        ];
        expect(pickCurrentSection(sections, 120)).toBe("ai");
    });

    test("is nothing before the first section reaches the line", () => {
        expect(pickCurrentSection([{ key: "overview", top: 400 }], 120)).toBeUndefined();
        expect(pickCurrentSection([], 120)).toBeUndefined();
    });
});
