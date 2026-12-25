import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import {
    AbilityFactory,
    EffectFactory,
    GridConstants,
    GridMath,
    GridSettings,
    HoCConfig,
    Spell,
    TeamVals,
    Unit,
    UnitVals,
    type GameEvent,
    type UnitsHolder,
} from "@heroesofcrypto/common";
import { Container, DOMAdapter } from "pixi.js";
import { isProductionOmittedUnreferencedAssetKey } from "../pixi/productionImageAssetPolicy";
import { RenderableUnit } from "./RenderableUnit";
import { Sandbox } from "./Sandbox";
import { CombatVisuals } from "./sandbox/CombatVisuals";
import { WHIRLPOOL_CAST_MS, WHIRLPOOL_DRAIN_MS } from "./sandbox/WhirlpoolVfx";

const gs = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
const cell = { x: 6, y: 5 };
const cellCenter = GridMath.getPositionForCell(cell, gs.getMinX(), gs.getStep(), gs.getHalfStep());

let adapter: ReturnType<typeof DOMAdapter.get>;
let realNow: typeof performance.now;
let now = 0;
beforeEach(() => {
    adapter = DOMAdapter.get();
    DOMAdapter.set({ ...adapter, createCanvas: () => ({ getContext: () => null }) as unknown as HTMLCanvasElement });
    realNow = performance.now;
    now = 5000;
    performance.now = () => now;
});
afterEach(() => {
    performance.now = realNow;
    DOMAdapter.set(adapter);
});

function creature(id = "held"): RenderableUnit {
    const effects = new EffectFactory();
    const base = Unit.createUnit(
        { ...HoCConfig.getCreatureConfig(TeamVals.LEFT, "Life", "Squire", "squire_512", 10), id },
        gs,
        TeamVals.LEFT,
        UnitVals.CREATURE,
        new AbilityFactory(effects),
        effects,
        false,
    );
    const unit = RenderableUnit.fromBase(base, () => undefined);
    unit.setPosition(cellCenter.x, cellCenter.y);
    return unit;
}
const whirlpool = () => new Spell({ spellProperties: HoCConfig.getSpellConfig("Nature", "Whirlpool"), amount: 1 });

function board(...units: RenderableUnit[]) {
    const holder = new Map(units.map((unit) => [unit.getId(), unit]));
    const floor = new Container();
    const creatures = new Container();
    const attach =
        (parent: Container) =>
        (container: Container, zIndex = 0) => {
            if (container.parent !== parent) parent.addChild(container);
            container.zIndex = zIndex;
        };
    const visuals = new CombatVisuals({
        getGridSettings: () => gs,
        attachToWorldRoot: attach(floor),
        attachToUnitDepthRoot: attach(creatures),
        getUnitsHolder: () => ({ getAllUnits: () => holder }) as unknown as UnitsHolder,
        getSelectedUnitProperties: () => undefined,
        updateSelectedUnitProperties: () => undefined,
        setUnitPropertiesUpdateNeeded: () => undefined,
    });
    return {
        holder,
        visuals,
        pools: () => floor.children.filter((child) => child.label === "whirlpool").length,
        fronts: () => creatures.children.filter((child) => child.label === "whirlpool-front").length,
        run(ms: number) {
            for (const end = now + ms; now < end;) {
                now = Math.min(end, now + 16);
                // Fight effects step a quarter of real time; the water does not.
                visuals.update(0.004);
            }
        },
    };
}

describe("Whirlpool on the board", () => {
    test("shows for the engine's own debuff and for a ranked list alike, with no cast needed", () => {
        const local = creature("local");
        local.applyDebuff(whirlpool());
        const ranked = creature("ranked");
        ranked.getUnitProperties().applied_debuffs.push("Whirlpool");
        const free = creature("free");
        const f = board(local, ranked, free);
        f.run(16);
        expect([f.pools(), f.fronts()]).toEqual([2, 2]);
        expect([local, ranked, free].map((unit) => unit.isHeldByWhirlpool(gs))).toEqual([true, true, false]);
    });

    const endings: Record<string, (unit: RenderableUnit, holder: Map<string, RenderableUnit>) => void> = {
        // One lap, spent when the held creature's own turn is skipped.
        "its lap runs out": (unit) => unit.minusLap(),
        "it is cleansed": (unit) => unit.deleteDebuff("Whirlpool"),
        "every debuff is taken away": (unit) => unit.deleteAllDebuffs(),
        "the creature dies": (unit) => unit.setRemainingStats(0, 0, 10),
        "the creature leaves the board": (unit, holder) => holder.delete(unit.getId()),
        "Castling lifts the creature": (unit) => unit.setTransportVisual(1),
    };
    for (const [ending, end] of Object.entries(endings)) {
        test(`drains away when ${ending}`, () => {
            const unit = creature();
            unit.applyDebuff(whirlpool());
            const f = board(unit);
            f.run(10_000);
            expect([f.pools(), f.fronts()]).toEqual([1, 1]);
            end(unit, f.holder);
            f.run(WHIRLPOOL_DRAIN_MS + 32);
            expect([f.pools(), f.fronts()]).toEqual([0, 0]);
        });
    }

    test("a ranked creature loses it with the server's list", () => {
        const unit = creature();
        unit.getUnitProperties().applied_debuffs.push("Whirlpool");
        const f = board(unit);
        f.run(1000);
        expect(f.pools()).toBe(1);
        unit.getUnitProperties().applied_debuffs.length = 0;
        f.run(WHIRLPOOL_DRAIN_MS + 32);
        expect([f.pools(), f.fronts()]).toEqual([0, 0]);
    });

    test("a cast opens one pool, which the status it left keeps past the cast's own time", () => {
        const unit = creature();
        const f = board(unit);
        f.visuals.spawnWhirlpool("held", [cell]);
        unit.applyDebuff(whirlpool());
        f.run(WHIRLPOOL_CAST_MS + WHIRLPOOL_DRAIN_MS + 500);
        expect([f.pools(), f.fronts()]).toEqual([1, 1]);
    });

    test("a cast that was turned away drains by itself", () => {
        const f = board(creature());
        f.visuals.spawnWhirlpool("held", [cell]);
        f.run(WHIRLPOOL_CAST_MS);
        expect(f.pools()).toBe(1);
        f.run(WHIRLPOOL_DRAIN_MS + 32);
        expect([f.pools(), f.fronts()]).toEqual([0, 0]);
    });

    test("a ranked rebuild keeps the same water under the rebuilt creature; a new fight removes it at once", () => {
        const unit = creature();
        unit.getUnitProperties().applied_debuffs.push("Whirlpool");
        const f = board(unit);
        f.run(1000);
        f.visuals.clear({ keepDetachedOverlays: true });
        const rebuilt = creature();
        rebuilt.getUnitProperties().applied_debuffs.push("Whirlpool");
        f.holder.set("held", rebuilt);
        f.run(16);
        expect([f.pools(), f.fronts()]).toEqual([1, 1]);
        f.visuals.clear();
        expect([f.pools(), f.fronts()]).toEqual([0, 0]);
    });
});

// Exercise the shared live/replay renderer using the actual non-damaging event shape.
test("a Whirlpool cast opens under its target without damaged entries or a surviving unit", () => {
    const spawn = mock<CombatVisuals["spawnWhirlpool"]>(() => undefined);
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        sc_sceneSettings: { getGridSettings: () => gs },
        combatVisuals: { spawnWhirlpool: spawn },
        unitsHolder: { getAllUnits: () => new Map() },
    });
    const event: GameEvent = {
        type: "spell_cast",
        casterId: "dragon",
        targetId: "target",
        spellName: "Whirlpool",
        targetCell: { x: 3, y: 5 },
        unitIdsDied: [],
        animations: [],
    };
    scene.renderSpellDamageVfx([event]);
    scene.renderSpellDamageVfx([{ ...event, targetId: undefined }]);
    expect(spawn.mock.calls).toEqual([
        ["target", [{ x: 3, y: 5 }]],
        ["3:5", [{ x: 3, y: 5 }]],
    ]);
    scene.renderSpellDamageVfx([{ ...event, spellName: "Slow" }]);
    scene.renderSpellDamageVfx([{ ...event, targetCell: undefined }]);
    expect(spawn).toHaveBeenCalledTimes(2);
});

test("the painted vortex the water replaced no longer ships", () => {
    expect(isProductionOmittedUnreferencedAssetKey("vfx_whirlpool_swirl_atlas")).toBe(true);
});
