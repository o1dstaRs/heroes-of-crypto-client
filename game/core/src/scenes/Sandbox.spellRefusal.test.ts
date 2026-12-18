import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
    AbilityFactory,
    EffectFactory,
    FightStateManager,
    GridMath,
    GridSettings,
    HoCConfig,
    TeamVals,
    Unit,
    UnitVals,
    type HoCMath,
    type Spell,
    type TeamType,
} from "@heroesofcrypto/common";

import { DEFAULT_LANGUAGE, setLanguage } from "../i18n/i18n";
import { Sandbox } from "./Sandbox";

/**
 * The owner armed Whirlpool on a phone and tapped a Black Dragon (2026-12-17). The phone asked "Cast spell / Confirm",
 * then nothing happened: Enchanted Skin refuses every spell, and the only word of it went to a fight log a phone does
 * not show. A tap on a creature the spell cannot land on now runs at once and says why on the board; the click does
 * the same on a desktop, and the log keeps the line.
 */

beforeEach(() => {
    FightStateManager.getInstance().reset();
    FightStateManager.getInstance().getFightProperties().startFight();
});
afterEach(() => {
    FightStateManager.getInstance().reset();
    setLanguage(DEFAULT_LANGUAGE, { persist: false });
});

const gs = new GridSettings(16, 2048, 0, 1024, -1024, 5, 0.06);
const at = (x: number, y: number): HoCMath.XY =>
    GridMath.getPositionForCell({ x, y }, gs.getMinX(), gs.getStep(), gs.getHalfStep());

let nextId = 0;
const createUnit = (faction: string, creature: string, team: TeamType): Unit => {
    const effectFactory = new EffectFactory();
    const unit = Unit.createUnit(
        { ...HoCConfig.getCreatureConfig(team, faction, creature, "", 10), id: `${creature}-${nextId++}` },
        gs,
        team,
        UnitVals.CREATURE,
        new AbilityFactory(effectFactory),
        effectFactory,
        false,
    );
    unit.setStackPower(5);
    unit.adjustBaseStats(true, 1, 0, 0, 0, 0, 0);
    return unit;
};

/** A Magic Dragon with Whirlpool armed; a Black Dragon on (9, 9), a Berserker on (10, 10), an ally Pikeman on (4, 4). */
function whirlpoolScene() {
    const caster = createUnit("Nature", "Magic Dragon", TeamVals.LEFT);
    const blackDragon = createUnit("Chaos", "Black Dragon", TeamVals.RIGHT);
    const berserker = createUnit("Might", "Berserker", TeamVals.RIGHT);
    const pikeman = createUnit("Life", "Pikeman", TeamVals.LEFT);
    const board = new Map([
        ["9,9", blackDragon],
        ["10,10", berserker],
        ["4,4", pikeman],
    ]);
    const unitAt = (point: HoCMath.XY): Unit | undefined => {
        const cell = GridMath.getCellForPosition(gs, point);
        return cell ? board.get(`${cell.x},${cell.y}`) : undefined;
    };
    const whirlpool = caster.getSpells().find((spell) => spell.getName() === "Whirlpool") as Spell;
    const units = new Map([caster, blackDragon, berserker, pikeman].map((unit) => [unit.getId(), unit]));
    const log: string[] = [];
    const scene = Object.create(Sandbox.prototype) as Sandbox;
    Object.assign(scene, {
        currentActiveUnit: caster,
        currentActiveSpell: whirlpool,
        currentEnemiesCellsWithinMovementRange: undefined,
        gridMatrix: [],
        sc_sceneSettings: { getGridSettings: () => gs },
        grid: {
            getSettings: () => gs,
            getOccupantUnitId: (cell: HoCMath.XY) => board.get(`${cell.x},${cell.y}`)?.getId(),
        },
        unitsHolder: { getAllUnits: () => units },
        sc_sceneLog: { updateLog: (line: string) => log.push(line) },
        sc_hoverInfoArr: [],
        // What the Aggr hint clears before it speaks.
        hoverManager: {
            clearAttackVisuals: () => undefined,
            clearAOEArea: () => undefined,
            clearSpellPreview: () => undefined,
            clearHoverSilhouette: () => undefined,
        },
        emitLocalMoveIntent: () => undefined,
        getViewerTeam: () => undefined,
        isBoardInputLockedByAI: () => false,
        getLogicalBattlefieldPoint: (point: HoCMath.XY) => point,
        getUnitAtPosition: unitAt,
        // A cast that reaches the engine is not what these tests are about; record it instead.
        castSpellOnTarget: (target: Unit) => {
            log.push(`cast on ${target.getName()}`);
            return true;
        },
    });
    return { scene, caster, blackDragon, berserker, pikeman, log };
}

describe("a spell the tapped creature refuses", () => {
    test("an immune target gets no confirmation, and the tap shows why on the board", () => {
        const { scene, log } = whirlpoolScene();

        expect(scene.getTouchConfirmationLabel(at(9, 9))).toBeNull();
        // With no confirmation the tap runs at once: the same MouseDown a click makes.
        scene.MouseDown(at(9, 9));

        expect(scene.sc_hoverInfoArr).toEqual(["Black Dragon is immune to magic"]);
        expect(log).toEqual(["Black Dragon is immune to magic"]);
    });

    test("a castable target still asks to confirm the cast", () => {
        const { scene } = whirlpoolScene();
        expect(scene.getTouchConfirmationLabel(at(10, 10))).toBe("Cast spell");
    });

    test("a click on a refused creature shows the reason in the player's language and logs it in English", () => {
        const { scene, log } = whirlpoolScene();
        setLanguage("ru", { persist: false });

        scene.MouseDown(at(9, 9));
        expect(scene.sc_hoverInfoArr).toEqual(["Отряд «Чёрный дракон» невосприимчив к магии"]);

        scene.MouseDown(at(4, 4));
        expect(scene.sc_hoverInfoArr).toEqual(["«Водоворот» применяется только к врагам"]);
        expect(log).toEqual(["Black Dragon is immune to magic", "Whirlpool can only target enemies"]);
        // The spell stays armed for another pick, and the castable creature still takes it.
        scene.MouseDown(at(10, 10));
        expect(log.at(-1)).toBe("cast on Berserker");
    });

    test("an ally tapped with an enemy spell runs at once too", () => {
        const { scene } = whirlpoolScene();
        expect(scene.getTouchConfirmationLabel(at(4, 4))).toBeNull();
    });

    test("under Aggr a tap on another enemy shows the Aggr hint without asking", () => {
        const { scene, caster, blackDragon, log } = whirlpoolScene();
        caster.setTarget(blackDragon.getId());

        expect(scene.getTouchConfirmationLabel(at(10, 10))).toBeNull();
        scene.MouseDown(at(10, 10));
        expect(scene.sc_hoverInfoArr).toEqual(["Aggr — must attack Black Dragon"]);
        expect(log).toEqual([]);
    });
});

describe("hover, touch and click ask one question", () => {
    // The hover draws the preview and the board hint; the touch decides whether to confirm; the click casts. Each
    // re-deciding castability on its own is how the phone came to confirm a cast the click then refused.
    const sandbox = readFileSync(join(import.meta.dir, "Sandbox.ts"), "utf8");
    const body = (signature: string): string => {
        const start = sandbox.indexOf(signature);
        expect(start).toBeGreaterThan(-1);
        const next = sandbox.slice(start + 1).search(/\n {4}(?:private|public|protected) /);
        return sandbox.slice(start, next > -1 ? start + 1 + next : undefined);
    };

    test("each surface asks armedSpellRefusal", () => {
        expect(body("private touchTapWouldAct(")).toContain("this.armedSpellRefusal(target)");
        expect(body("public override MouseDown(")).toContain("this.armedSpellRefusal(spellTarget)");
        const hover = body("protected override hover(");
        expect(hover).toContain("this.armedSpellRefusal(hoveredTarget)");
        // The hover no longer asks canCastSpell for the hovered creature on its own.
        expect(hover).not.toContain("SpellHelper.canCastSpell(");
    });
});
