import { describe, expect, test } from "bun:test";

import { RU_NAMES } from "../../../game/core/src/i18n/ruGameNames";
import { ZH_NAMES } from "../../../game/core/src/i18n/zhGameNames";
import { localizedGameName } from "./localized-game-name";
import { creatureById } from "./portal-data";

describe("game names in the page language", () => {
    test("a creature, artifact or doctrine reads as the game names it", () => {
        const creature = creatureById(1).name;
        expect(localizedGameName("en", creature)).toBe(creature);
        expect(localizedGameName("ru", creature)).toBe(RU_NAMES[creature]);
        expect(localizedGameName("zh", creature)).toBe(ZH_NAMES[creature]);
        expect(localizedGameName("ru", "Spymaster")).toBe("Мастер шпионажа");
        expect(localizedGameName("zh", "Spymaster")).toBe(ZH_NAMES.Spymaster);
    });

    test("a name the game tables do not know passes through", () => {
        expect(localizedGameName("zh", "Not a game name")).toBe("Not a game name");
    });
});
