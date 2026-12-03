import { expect, mock, test } from "bun:test";
import { Container, Text } from "pixi.js";
import type { RenderableUnit } from "./RenderableUnit";
import { CombatVisuals } from "./sandbox/CombatVisuals";
import type { FlagPopKind } from "./sandbox/CommonFlagPops";
import { Sandbox } from "./Sandbox";

function fixture() {
    const calls: string[] = [];
    const unit = {
        getId: () => "recipient",
        hasAbilityActive: () => false,
        getFlagEffectAnchor: () => ({ x: 100, y: 200 }),
        isDead: () => false,
        flashBuffApplied: () => undefined,
        flashDebuffDarken: () => undefined,
    };
    const visuals = Object.assign(Object.create(CombatVisuals.prototype), {
        context: {
            getGridSettings: () => ({ getCellSize: () => 64 }),
            getUnitsHolder: () => ({ getAllUnits: () => new Map([[unit.getId(), unit]]) }),
        },
        getCommonFlagPopLayer: (kind: string) => ({
            preload: () => calls.push(`preload:${kind}`),
            spawn: () => calls.push(`spawn:${kind}`),
        }),
    });
    return { visuals, unit, calls };
}

test.each([
    "shadow_touch",
    "small_specie",
    "backstab",
    "piercing_spear",
    "penetrating_bite",
    "leather_armor",
    "blind_fury",
    "bitter_experience",
    "multi_attack",
    "lucky_strike",
    "unicorn_retaliation",
    "enchanted_skin",
    "madness",
    "lucky",
    "resist",
    "heal",
    "absorb",
    "wild_regeneration",
    "absolving_arrow",
] as const)("combat does not load or draw the %s badge; an explicit lab preview can still show it", (kind) => {
    const f = fixture();
    f.visuals.prepareCommonFlagPop(kind);
    f.visuals.spawnCommonFlagPop(f.unit, kind);
    expect(f.calls).toEqual([]);
    f.visuals.prepareCommonFlagPop(kind, "preview");
    f.visuals.spawnCommonFlagPop(f.unit, kind, "preview");
    expect(f.calls).toEqual([`preload:${kind}`, `spawn:${kind}`]);
});

test("a recorded miss shows one caption above the target and starts its body fade", async () => {
    const f = fixture();
    const world = new Container();
    const playMissStealth = mock(() => undefined);
    const playDodgeAnimation = mock(() => undefined);
    const unit = Object.assign(f.unit, { playMissStealth, playDodgeAnimation, hasAnimationState: () => true });
    const visuals = new CombatVisuals({
        ...f.visuals.context,
        legacyEffectsEnabled: true,
        attachToWorldRoot: (cue: Container) => world.addChild(cue),
    });
    try {
        visuals.showMissLabel({ x: 100, y: 100 }, undefined, unit as unknown as RenderableUnit);
        await Promise.resolve();
        expect(playMissStealth).toHaveBeenCalledTimes(1);
        expect(playDodgeAnimation).not.toHaveBeenCalled();
        expect(world.children).toHaveLength(1);
        const [cue] = world.children;
        expect(cue.children.map((child) => child.label)).toEqual(["effect-caption"]);
        expect((cue.getChildByLabel("effect-name:Miss", true) as Text).text).toBe("Miss");
        expect(cue.x).toBeCloseTo(100);
        expect(cue.y).toBeGreaterThan(200);
    } finally {
        world.destroy({ children: true });
    }
});

test("the explicit Craft cast cue is retained in combat", () => {
    const f = fixture();
    f.visuals.prepareCommonFlagPop("blacksmith_craft");
    f.visuals.spawnCommonFlagPop(f.unit, "blacksmith_craft");
    expect(f.calls).toEqual(["preload:blacksmith_craft", "spawn:blacksmith_craft"]);
});

test("Triumphant Roar shows the Attack gained per living recipient and refreshes on a later kill", () => {
    const unit = (dead = false) => ({ isDead: () => dead, flashBuffApplied: mock(() => undefined) });
    const cyclops = unit(),
        ally = unit(),
        fallen = unit(true);
    const units = new Map([
        ["cyclops", cyclops],
        ["ally", ally],
        ["fallen", fallen],
    ]);
    const spawnCommonFlagPop = mock(() => undefined);
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        unitsHolder: { getAllUnits: () => units },
        combatVisuals: { spawnCommonFlagPop },
        preparePyreDeaths: () => undefined,
        clearSandboxPremiumGuidance: () => undefined,
        refreshVisibleStateIfNeeded: () => undefined,
        updateLiveFightStats: () => undefined,
        reconcileEffectVisuals: () => undefined,
        flushPendingReplayRecords: () => undefined,
    });
    const rally = (unitId: string) => ({ unitId, name: "Triumphant Roar", kind: "buff" });

    scene.applyTurnEngineEvents(
        [
            {
                type: "effects_applied",
                applications: [rally("cyclops"), rally("ally"), rally("ally"), rally("ally"), rally("fallen")],
            },
        ],
        units,
    );
    expect(spawnCommonFlagPop).toHaveBeenCalledTimes(2);
    expect(spawnCommonFlagPop).toHaveBeenCalledWith(
        cyclops,
        "triumphant_roar",
        "combat",
        undefined,
        undefined,
        false,
        1,
    );
    expect(spawnCommonFlagPop).toHaveBeenCalledWith(ally, "triumphant_roar", "combat", undefined, undefined, false, 3);
    expect(fallen.flashBuffApplied).not.toHaveBeenCalled();

    scene.applyTurnEngineEvents([{ type: "effects_applied", applications: [rally("ally"), rally("ally")] }], units);
    expect(ally.flashBuffApplied).toHaveBeenCalledTimes(2);
    expect(spawnCommonFlagPop).toHaveBeenCalledTimes(3);
    expect(spawnCommonFlagPop).toHaveBeenLastCalledWith(
        ally,
        "triumphant_roar",
        "combat",
        undefined,
        undefined,
        false,
        2,
    );
});

test.each([
    ["Empower", "buff", "empower"],
    ["Riot", "buff", "ogre_riot"],
    ["Misfortune", "debuff", "mage_misfortune"],
    ["Wind Flow", "buff", "wind_flow"],
    ["Stun", "debuff", "stun"],
] as const)("only a confirmed %s application reaches its combat popup", (name, kind, expected) => {
    const f = fixture();
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        unitsHolder: { getAllUnits: () => new Map([[f.unit.getId(), f.unit]]) },
        combatVisuals: f.visuals,
    });
    const event = (resisted: boolean) => [
        { type: "effects_applied", applications: [{ unitId: f.unit.getId(), name, kind, resisted }] },
    ];
    scene.renderCastOutcomes(undefined);
    scene.renderCastOutcomes(event(true));
    expect(f.calls).toEqual([]);
    scene.renderCastOutcomes(event(false));
    expect(f.calls).toEqual([`spawn:${expected}`]);
});

test.each([
    "hamstring",
    "shatter_armor",
    "dulling_defense",
    "miner",
    "unicorn_blindness",
    "made_of_fire",
    "triumphant_roar",
    "blacksmith_armor",
    "blacksmith_weapon",
    "blacksmith_double_punch",
] satisfies FlagPopKind[])("recorded status presentation keeps the %s recipient cue", (kind) => {
    const f = fixture();
    f.visuals.prepareCommonFlagPop(kind);
    f.visuals.spawnCommonFlagPop(f.unit, kind);
    expect(f.calls).toEqual([`preload:${kind}`, `spawn:${kind}`]);
});

test("other dedicated passive, healing, and damage badges stay out of combat", () => {
    const grid = mock(() => {
        throw new Error("A suppressed badge must not allocate a layer or read the board");
    });
    const visuals = Object.assign(Object.create(CombatVisuals.prototype), {
        context: { getGridSettings: grid },
    });
    const unit = {};
    visuals.spawnHealCross(unit);
    visuals.spawnCrusadePop(unit);
    visuals.spawnUnyieldingPowerPop(unit);
    visuals.spawnDevourEssencePop(unit);
    expect(grid).not.toHaveBeenCalled();
});

test("Angel's cast and automatic resurrection both reach the combat atlas", () => {
    const { unit, visuals } = fixture();
    Object.assign(unit, { getName: () => "Angel" });
    const spawn = mock();
    visuals.angelResurrectionPops = { spawn };
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        combatVisuals: visuals,
        unitsHolder: { getAllUnits: () => new Map([[unit.getId(), unit]]) },
    });
    const cast = { type: "spell_cast", casterId: unit.getId(), spellName: "Resurrection" };
    const revived = { type: "unit_resurrected", unitId: unit.getId() };
    scene.renderAngelResurrectionEvent(cast);
    scene.renderAngelResurrectionEvent(cast);
    scene.renderAngelResurrectionEvent(revived);
    expect(spawn).toHaveBeenCalledTimes(2);
    for (const [id, anchor, cell] of spawn.mock.calls) {
        expect([id, anchor, cell]).toEqual([unit.getId(), unit.getFlagEffectAnchor(), 64]);
    }
});
