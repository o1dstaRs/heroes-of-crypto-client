import { describe, expect, test } from "bun:test";
import { factionUnits } from "./units-data";

import {
    englishNameInSource,
    factionImagePath,
    isDownsideQualifier,
    isVisualKnowledgeSource,
    knowledgeSourceTarget,
    localizedKnowledgeHref,
} from "./knowledge-ai-figures";

describe("knowledge ai figures", () => {
    test("only catalog pictures get a card", () => {
        expect(isVisualKnowledgeSource("unit")).toBe(true);
        expect(isVisualKnowledgeSource("faction")).toBe(true);
        expect(isVisualKnowledgeSource("ability")).toBe(true);
        expect(isVisualKnowledgeSource("artifact")).toBe(true);
        expect(isVisualKnowledgeSource("spell")).toBe(true);
        expect(isVisualKnowledgeSource("rule")).toBe(false);
        expect(isVisualKnowledgeSource("faq")).toBe(false);
    });

    test("finds the catalog card from the link, then from the id", () => {
        expect(
            knowledgeSourceTarget({
                id: "unit:hydra",
                href: "/ru/knowledge-base/?entry=Hydra#unit-hydra",
            }),
        ).toBe("unit-hydra");
        expect(knowledgeSourceTarget({ id: "ability:lightning-spin", href: "/knowledge-base/" })).toBe(
            "ability-lightning-spin",
        );
    });

    test("an artifact downside is not the Curse spell", () => {
        expect(isDownsideQualifier(" (downside): all your units lose 1 movement step")).toBe(true);
        expect(isDownsideQualifier("(недостаток): вся армия теряет шаг")).toBe(true);
        expect(isDownsideQualifier("（代价）：全军移动力减1")).toBe(true);
        expect(isDownsideQualifier(" (代价): 全军移动力减1")).toBe(true);
        expect(isDownsideQualifier(" forces the lowest damage roll")).toBe(false);
        expect(isDownsideQualifier("d Ward reduces morale")).toBe(false);
    });

    test("reads the English game name out of a Russian or Chinese label", () => {
        expect(englishNameInSource("Медуза (Medusa)")).toBe("Medusa");
        expect(englishNameInSource("美杜莎（Medusa）")).toBe("Medusa");
        expect(englishNameInSource("Hydra")).toBe("Hydra");
    });

    test("a Chinese answer links to the Chinese pages", () => {
        expect(localizedKnowledgeHref("/knowledge-base/?entry=Hydra#unit-hydra", "zh")).toBe(
            "/zh/knowledge-base/?entry=Hydra#unit-hydra",
        );
        expect(localizedKnowledgeHref("/ru/knowledge-base/#units", "zh")).toBe("/zh/knowledge-base/#units");
        expect(localizedKnowledgeHref("/rules/", "zh")).toBe("/zh/rules/");
        expect(localizedKnowledgeHref("/zh/rules/", "zh")).toBe("/zh/rules/");
        expect(localizedKnowledgeHref("/rules/", "en")).toBe("/rules/");
        expect(localizedKnowledgeHref("/ru/rules/", "ru")).toBe("/ru/rules/");
        // Other sites, files and the API keep their address.
        expect(localizedKnowledgeHref("https://example.com/knowledge-base/", "zh")).toBe(
            "https://example.com/knowledge-base/",
        );
        expect(localizedKnowledgeHref("//cdn.example.com/x", "zh")).toBe("//cdn.example.com/x");
        expect(localizedKnowledgeHref("/assets/hydra.webp", "zh")).toBe("/assets/hydra.webp");
        expect(localizedKnowledgeHref("/rules-of-war/", "zh")).toBe("/zh/rules-of-war/");
        expect(localizedKnowledgeHref("/russia/", "zh")).toBe("/zh/russia/");
    });

    test("faction crests come from the id, including when the label is Russian", () => {
        expect(factionImagePath({ id: "faction:life", name: "Жизнь" })).toBe(
            factionUnits.find((faction) => faction.faction === "Life")!.icon,
        );
        expect(factionImagePath({ id: "spell:heal", name: "Heal" })).toBeUndefined();
    });
});
