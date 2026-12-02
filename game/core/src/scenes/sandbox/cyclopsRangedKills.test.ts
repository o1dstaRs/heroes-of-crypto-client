import { expect, test } from "bun:test";
import { TeamVals } from "@heroesofcrypto/common";
import { cyclopsRangedKillTargets } from "./cyclopsRangedKills";

const units = new Map([
    ["a", { getTeam: () => TeamVals.RIGHT }],
    ["b", { getTeam: () => TeamVals.RIGHT }],
    ["ally", { getTeam: () => TeamVals.LEFT }],
]);
const attacker = { getName: () => "Cyclops", getTeam: () => TeamVals.LEFT };
const hit = (unitId: string, unitsDied: number, extra = {}) => ({ unitId, unitsDied, amount: 100, ...extra });
const amounts = new Map([
    ["a", 10],
    ["b", 2],
    ["ally", 1],
]);
const dead = new Set(units.keys());

test("one destroyed enemy stack qualifies, including a one-creature stack", () => {
    expect(cyclopsRangedKillTargets(attacker, [[hit("a", 10)]], amounts, dead, units)).toEqual(new Set(["a"]));
    expect(cyclopsRangedKillTargets(attacker, [[hit("b", 1)]], new Map([["b", 1]]), dead, units)).toEqual(
        new Set(["b"]),
    );
});
test("both destroyed stacks qualify, while wounded stacks and allies do not", () => {
    expect(
        cyclopsRangedKillTargets(attacker, [[hit("a", 10), hit("b", 2), hit("ally", 1)]], amounts, dead, units),
    ).toEqual(new Set(["a", "b"]));
    expect(cyclopsRangedKillTargets(attacker, [[hit("a", 10), hit("b", 1)]], amounts, dead, units)).toEqual(
        new Set(["a"]),
    );
    expect(cyclopsRangedKillTargets(attacker, [[hit("a", 10), hit("ally", 1)]], amounts, dead, units)).toEqual(
        new Set(["a"]),
    );
});
test("multiple throws count separate stacks once and preserve each killing impact", () => {
    expect(
        cyclopsRangedKillTargets(attacker, [[hit("a", 4)], [hit("a", 6), hit("b", 2)]], amounts, dead, units),
    ).toEqual(new Set(["a", "b"]));
    expect(cyclopsRangedKillTargets(attacker, [[hit("a", 10)], [hit("a", 10)]], amounts, dead, units)).toEqual(
        new Set(["a"]),
    );
});
test.each([
    { label: "resurrection", hits: [hit("a", 10), hit("b", 2)], dead: new Set(["a"]) },
    { label: "later artifact explosion", hits: [hit("a", 10), hit("b", 1)], dead },
    { label: "miss", hits: [hit("a", 10), hit("b", 2, { missed: true })], dead },
    { label: "absorbed damage", hits: [hit("a", 10), hit("b", 2, { amount: 0 })], dead },
])("$label leaves only the direct kill", ({ hits, dead: deadIds }) => {
    expect(cyclopsRangedKillTargets(attacker, [hits], amounts, deadIds, units)).toEqual(new Set(["a"]));
});
test("other ranged creatures and missing pre-hit amounts cannot claim the effect", () => {
    const waves = [[hit("a", 10), hit("b", 2)]];
    expect(
        cyclopsRangedKillTargets({ ...attacker, getName: () => "Gargantuan" }, waves, amounts, dead, units).size,
    ).toBe(0);
    expect(cyclopsRangedKillTargets(attacker, waves, new Map(), dead, units).size).toBe(0);
});
