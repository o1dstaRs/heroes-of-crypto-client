import { expect, test } from "bun:test";

import { armiesRowZoom } from "./touchArmiesFit";

// An upright 393 × 660 phone at a level-1 pick: a 542px row, the 75px bans chip and three 6px gaps beside
// bars and map whose natural widths are 579, 65 and 429px (the player's bar carries both artifact slots).
const PHONE = { base: 0.48, length: 542, fixed: 75 + 3 * 6, natural: 579 + 65 + 429 };

test("a phone's armies row shrinks just enough to show both armies whole", () => {
    const zoom = armiesRowZoom({ ...PHONE, current: PHONE.base, scaled: PHONE.natural * PHONE.base });
    expect(zoom).toBe(0.418);
    expect(PHONE.natural * zoom + PHONE.fixed).toBeLessThanOrEqual(PHONE.length);
    // Measured again at the fitted zoom, the row keeps it.
    expect(armiesRowZoom({ ...PHONE, current: zoom, scaled: PHONE.natural * zoom })).toBe(zoom);
});

test("the row grows back to its own zoom, never past it, once the bars fit", () => {
    const current = 0.418;
    const roomy = { ...PHONE, fixed: 2 * 6, natural: 579 + 65 + 429 };
    expect(armiesRowZoom({ ...roomy, current, scaled: roomy.natural * current })).toBe(0.48);
});

test("an unmeasured or crowded row keeps its own zoom", () => {
    expect(armiesRowZoom({ base: 0.48, current: 0.48, length: 0, fixed: 0, scaled: 0 })).toBe(0.48);
    expect(armiesRowZoom({ base: 0.48, current: 0.48, length: 80, fixed: 93, scaled: 515 })).toBe(0.48);
});
