import { expect, mock, test } from "bun:test";
import type { GameEvent } from "@heroesofcrypto/common";
import { Sandbox } from "./Sandbox";
import { RenderableUnit } from "./RenderableUnit";

// Owner report 2026-11-25: magic damage (Lightning Strike, Chain Lightning, reflections, burns) drew the number
// but the struck creature never played its hit reaction in replays (ranked, vs AI) or for spells.

const gs = {
    getCellSize: () => 64,
    getStep: () => 64,
    getHalfStep: () => 32,
    getGridSize: () => 16,
    getMinX: () => 0,
    getMaxX: () => 1024,
    getMinY: () => 0,
    getMaxY: () => 1024,
};

function creature(id: string, center: { x: number; y: number }, busy = false) {
    const applyHitReaction = mock((_dx: number, _dy: number, _preserveAction?: boolean) => undefined);
    const unit = Object.assign(Object.create(RenderableUnit.prototype), {
        getId: () => id,
        getTeam: () => 2,
        getVisualCenter: () => center,
        getDamagePredictionAnchor: () => undefined,
        hasAbilityActive: () => false,
        getSpells: () => [],
        getMagicResist: () => 0,
        captureDamageCasualties: () => undefined,
        isDead: () => false,
        getBodyPoint: (_gs: unknown, fraction: number) => ({ x: center.x, y: center.y + 96 * fraction }),
        hasUnfinishedCombatAnimation: () => busy,
        applyHitReaction,
    }) as RenderableUnit;
    return { unit, applyHitReaction };
}

function scene(units: Map<string, RenderableUnit>) {
    const visuals = {
        spawnLightningStrike: mock(() => undefined),
        spawnFireBurn: mock(() => undefined),
        spawnFireSweep: mock(() => undefined),
        spawnMagicMirrorRebound: mock(
            (_from: unknown, _to: unknown, _cellSize: number, _arrive: () => void) => undefined,
        ),
        spawnCommonFlagPop: mock(() => undefined),
        showFloatingDamage: mock(() => undefined),
    };
    return Object.assign(Object.create(Sandbox.prototype), {
        unitsHolder: { getAllUnits: () => units },
        sc_sceneSettings: { getGridSettings: () => gs },
        combatVisuals: visuals,
        showFleshShieldAbsorbedDamage: () => undefined,
        showShieldAbsorbs: () => undefined,
        showDevourEssenceHeals: () => undefined,
        reboundMirrorPosition: () => ({ x: 350, y: 440 }),
        offsetReplayDamagePosition: (center: { x: number; y: number }) => center,
        scheduleSceneTimeout: (callback: () => void) => callback(),
        isSceneDestroyed: () => false,
    });
}

const lightningStrike = (): GameEvent => ({
    type: "spell_cast",
    casterId: "caster",
    targetId: "target",
    spellName: "Lightning Strike",
    unitIdsDied: [],
    animations: [],
    damaged: [
        { unitId: "target", position: { x: 300, y: 400 }, amount: 90, unitsDied: 0 },
        {
            unitId: "caster",
            position: { x: 100, y: 200 },
            amount: 20,
            unitsDied: 0,
            rebounded: true,
            reboundedFromUnitId: "target",
        },
    ],
});

test("a reflected Lightning Strike hits the caster at the shard's arrival, even during the cast", () => {
    const target = creature("target", { x: 350, y: 440 });
    const caster = creature("caster", { x: 100, y: 200 }, true);
    const s = scene(
        new Map<string, RenderableUnit>([
            ["target", target.unit],
            ["caster", caster.unit],
        ]),
    );
    s.renderSpellDamageVfx([lightningStrike()], { x: 100, y: 200 });
    expect(target.applyHitReaction).toHaveBeenCalledTimes(1);
    // A strike from the sky has no caster point: the victim recoils straight down.
    const [dx, dy] = target.applyHitReaction.mock.calls[0];
    expect(dx).toBe(0);
    expect(dy).toBeLessThan(0);
    expect(caster.applyHitReaction).not.toHaveBeenCalled();
    expect(s.combatVisuals.showFloatingDamage).toHaveBeenCalledTimes(1);
    s.combatVisuals.spawnMagicMirrorRebound.mock.calls[0][3]();
    expect(caster.applyHitReaction).toHaveBeenCalledTimes(1);
    expect(caster.applyHitReaction.mock.calls[0][0]).toBeLessThan(0);
    expect(caster.applyHitReaction.mock.calls[0][2]).toBe(true);
    expect(s.combatVisuals.showFloatingDamage).toHaveBeenCalledTimes(2);
});

test("a Magic Mirror return from a creature's attack also recoils during its action", () => {
    const attacker = creature("attacker", { x: 100, y: 200 }, true);
    const s = scene(new Map([["attacker", attacker.unit]]));
    s.showSecondaryDamageNumbers(
        [{ source: "magic_mirror", unitId: "attacker", position: { x: 100, y: 200 }, amount: 12, unitsDied: 0 }],
        { x: 100, y: 200 },
    );
    expect(attacker.applyHitReaction.mock.calls).toEqual([[0, -12.8, true]]);
});

test("reflected recoil leaves the cast and its completion callback in place", () => {
    const onComplete = mock(() => undefined);
    const cast = { stateName: "cast", onComplete };
    const caster = Object.assign(Object.create(RenderableUnit.prototype), { oneShotAnim: cast });
    caster.applyHitReaction(-20, 0, true);
    expect(caster.recoilDx).toBe(-10);
    expect(caster.oneShotAnim).toBe(cast);
    expect(cast.onComplete).toBe(onComplete);
    expect(onComplete).not.toHaveBeenCalled();
});

test("a unit still playing a clip keeps it instead of flinching", () => {
    const target = creature("target", { x: 350, y: 440 }, true);
    const s = scene(new Map<string, RenderableUnit>([["target", target.unit]]));
    s.renderSpellDamageVfx([lightningStrike()], { x: 100, y: 200 });
    expect(target.applyHitReaction).not.toHaveBeenCalled();
});

test("Chain Lightning arcs flinch in a replay; sweep victims are left to the exchange's contact reaction", () => {
    const arc = creature("arc", { x: 500, y: 500 });
    const spun = creature("spun", { x: 600, y: 600 });
    const s = scene(
        new Map<string, RenderableUnit>([
            ["arc", arc.unit],
            ["spun", spun.unit],
        ]),
    );
    s.showSecondaryDamageNumbers(
        [
            { source: "chain_lightning", unitId: "arc", position: { x: 500, y: 500 }, amount: 40, unitsDied: 0 },
            { source: "lightning_spin", unitId: "spun", position: { x: 600, y: 600 }, amount: 30, unitsDied: 0 },
        ],
        { x: 300, y: 300 },
        1,
    );
    expect(arc.applyHitReaction).toHaveBeenCalledTimes(1);
    expect(spun.applyHitReaction).not.toHaveBeenCalled();
});

test("a poison tick sprays venom from the body and plays the poisoned creature's hit reaction", () => {
    const poisoned = creature("poisoned", { x: 400, y: 400 });
    const s = scene(new Map<string, RenderableUnit>([["poisoned", poisoned.unit]]));
    s.isStrikeInFlight = () => false;
    const splash = mock((_origin: unknown, _cell: number) => undefined);
    s.combatVisuals.spawnPoisonSplash = splash;
    s.renderPoisonTickVfx(poisoned.unit, 12, 0);
    expect(poisoned.applyHitReaction).toHaveBeenCalledTimes(1);
    expect(splash).toHaveBeenCalledTimes(1);
    // Out of the body, 48% up its 96 px figure, not from its feet.
    expect(splash.mock.calls[0]).toEqual([{ x: 400, y: 400 + 96 * 0.48 }, 64]);
});

// Owner 2026-12-06: poison ticks as the lap begins, while the lap's last strike still plays. The tick waits
// for it, so the creature's hit reaction is not swallowed by the one the strike started.
test("a poison tick waits for the creature's current animation, then splashes and reacts once", () => {
    const poisoned = creature("poisoned", { x: 400, y: 400 }, true);
    const s = scene(new Map<string, RenderableUnit>([["poisoned", poisoned.unit]]));
    s.isStrikeInFlight = () => false;
    s.hasPendingCombatPresentation = () => false;
    s.combatVisuals.spawnPoisonSplash = mock(() => undefined);
    s.renderPoisonTickVfx(poisoned.unit, 12, 0);
    s.releasePoisonTicks();
    expect(s.combatVisuals.showFloatingDamage).not.toHaveBeenCalled();
    expect(s.combatVisuals.spawnPoisonSplash).not.toHaveBeenCalled();
    expect(s.isAiActionPresentationBusy()).toBe(true);

    poisoned.unit.hasUnfinishedCombatAnimation = () => false;
    s.releasePoisonTicks();
    s.releasePoisonTicks();
    expect(s.combatVisuals.showFloatingDamage).toHaveBeenCalledTimes(1);
    expect(s.combatVisuals.spawnPoisonSplash).toHaveBeenCalledTimes(1);
    expect(poisoned.applyHitReaction).toHaveBeenCalledTimes(1);
});

test("a poison tick held behind a strike in flight plays when the strike ends, or after its hold limit", () => {
    const poisoned = creature("poisoned", { x: 400, y: 400 });
    const s = scene(new Map<string, RenderableUnit>([["poisoned", poisoned.unit]]));
    let inFlight = true;
    s.isStrikeInFlight = () => inFlight;
    s.combatVisuals.spawnPoisonSplash = mock(() => undefined);
    s.renderPoisonTickVfx(poisoned.unit, 12, 0);
    s.releasePoisonTicks();
    expect(poisoned.applyHitReaction).not.toHaveBeenCalled();
    inFlight = false;
    s.releasePoisonTicks();
    expect(poisoned.applyHitReaction).toHaveBeenCalledTimes(1);

    inFlight = true;
    s.renderPoisonTickVfx(poisoned.unit, 7, 0);
    s.pendingPoisonTicks[0].heldAt -= 1_600;
    s.releasePoisonTicks();
    expect(poisoned.applyHitReaction).toHaveBeenCalledTimes(2);
    expect(s.pendingPoisonTicks).toHaveLength(0);
});

test("a Fire Shield burn makes the burned striker react", () => {
    const striker = creature("striker", { x: 420, y: 300 });
    const s = scene(new Map<string, RenderableUnit>([["striker", striker.unit]]));
    s.combatVisuals.spawnFireBurn = mock(() => undefined);
    s.showFireShieldDamageAtImpact(
        [{ source: "fire_shield", unitId: "striker", position: { x: 420, y: 300 }, amount: 31, unitsDied: 0 }],
        { x: 300, y: 300 },
        new Map([["striker", striker.unit]]),
    );
    expect(striker.applyHitReaction).toHaveBeenCalledTimes(1);
    // Pushed away from the shield owner, along +x.
    expect(striker.applyHitReaction.mock.calls[0][0]).toBeGreaterThan(0);
});

test("Last Fuse victims react when their delayed number lands", () => {
    const victim = creature("victim", { x: 500, y: 500 });
    const s = scene(new Map<string, RenderableUnit>([["victim", victim.unit]]));
    const scheduled: number[] = [];
    s.scheduleSceneTimeout = (callback: () => void, ms: number) => {
        scheduled.push(ms);
        callback();
    };
    s.triggerScreenShake = () => undefined;
    Object.assign(s.combatVisuals, {
        spawnPyreExplosion: mock(() => undefined),
        spawnPyreHit: mock(() => undefined),
        showFloatingDamageDelayed: mock(() => undefined),
    });
    s.renderPyreExplosion(
        {
            type: "pyre_exploded",
            unitId: "dead",
            position: { x: 450, y: 450 },
            hits: [{ unitId: "victim", position: { x: 500, y: 500 }, amount: 25, unitsDied: 0 }],
        },
        0.36,
    );
    expect(scheduled).toEqual([360]);
    expect(victim.applyHitReaction).toHaveBeenCalledTimes(1);
});

test("ranked Armageddon waves make every struck creature react", async () => {
    const { RankedPlayScene } = await import("./RankedPlayScene");
    const burned = creature("burned", { x: 600, y: 600 });
    const units = new Map<string, RenderableUnit>([["burned", burned.unit]]);
    const visuals = { showFloatingDamage: mock(() => undefined) };
    const ranked = Object.assign(Object.create(RankedPlayScene.prototype), {
        unitsHolder: { getAllUnits: () => units },
        sc_sceneSettings: { getGridSettings: () => gs },
        combatVisuals: visuals,
        armageddonVfxGameId: "game",
        armageddonVfxSequence: 1,
        parseJournalEvents: () => [{ type: "armageddon_applied", unitId: "burned", damage: 40, unitsDied: 0, wave: 1 }],
        triggerScreenShake: () => undefined,
        isSceneDestroyed: () => false,
    });
    ranked.renderNewlyAppliedArmageddon({ gameId: "game", journalTail: [{ sequence: 2 }] });
    expect(visuals.showFloatingDamage).toHaveBeenCalledTimes(1);
    expect(burned.applyHitReaction).toHaveBeenCalledTimes(1);
});
