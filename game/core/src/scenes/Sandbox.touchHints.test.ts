import { afterEach, beforeEach, describe, expect, test } from "bun:test";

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
 * Owner, 2026-12-17: "Make sure hints that we have like paralysis etc are working on mobile too". A phone has no
 * hover: a tap moves the pointer, asks for confirmation when the tap would act, and runs the click. A tap the click
 * only answers with a hint must not ask "Confirm action" first, and the click itself must put the hint up.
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
const createUnit = (faction: string, creature: string, team: TeamType, amount = 10): Unit => {
    const effectFactory = new EffectFactory();
    const unit = Unit.createUnit(
        { ...HoCConfig.getCreatureConfig(team, faction, creature, "", amount), id: `${creature}-${nextId++}` },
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

/**
 * An Arbalester (LEFT, 1 creature) on (2, 2) facing a Pikeman on (12, 12) and a 50-strong Squire on (12, 4), both in
 * its sights. The attack surfaces this file does not exercise are switched off.
 */
function shooterScene() {
    const shooter = createUnit("Life", "Arbalester", TeamVals.LEFT, 1);
    const pikeman = createUnit("Life", "Pikeman", TeamVals.RIGHT);
    const squire = createUnit("Life", "Squire", TeamVals.RIGHT, 50);
    const board = new Map([
        ["2,2", shooter],
        ["12,12", pikeman],
        ["12,4", squire],
    ]);
    for (const [key, unit] of board) {
        const [x, y] = key.split(",").map(Number);
        unit.setPosition(at(x, y).x, at(x, y).y);
    }
    const unitAt = (point: HoCMath.XY): Unit | undefined => {
        const cell = GridMath.getCellForPosition(gs, point);
        return cell ? board.get(`${cell.x},${cell.y}`) : undefined;
    };
    const units = new Map([shooter, pikeman, squire].map((unit) => [unit.getId(), unit]));
    const log: string[] = [];
    let throughPrimary: Unit | undefined;
    const scene = Object.create(Sandbox.prototype) as Sandbox;
    Object.assign(scene, {
        currentActiveUnit: shooter,
        currentActiveSpell: undefined,
        canAttackByMeleeTargets: undefined,
        canAttackByRangeTargets: new Set([pikeman.getId(), squire.getId()]),
        currentActiveKnownPaths: undefined,
        hoverRangeAttackObstacle: undefined,
        sc_moveBlocked: false,
        sc_renderSpellBookOverlay: false,
        sc_sceneSettings: { getGridSettings: () => gs },
        grid: {
            getSettings: () => gs,
            getOccupantUnitId: (cell: HoCMath.XY) => board.get(`${cell.x},${cell.y}`)?.getId(),
            getEnemyAggrMatrixByUnitId: () => [],
        },
        unitsHolder: { getAllUnits: () => units },
        attackHandler: {
            canLandRangeAttack: () => true,
            evaluateRangeAttack: () => ({ affectedUnits: throughPrimary ? [[throughPrimary]] : [] }),
        },
        hoverManager: {
            hoverAttackFromCell: undefined,
            clearAttackVisuals: () => undefined,
            clearAOEArea: () => undefined,
            clearSpellPreview: () => undefined,
            clearHoverSilhouette: () => undefined,
            isCellReachableForActiveUnit: () => false,
        },
        sc_sceneLog: { updateLog: (line: string) => log.push(line) },
        sc_hoverInfoArr: [],
        emitLocalMoveIntent: () => undefined,
        getViewerTeam: () => undefined,
        isBoardInputLockedByAI: () => false,
        getLogicalBattlefieldPoint: (point: HoCMath.XY) => point,
        getUnitAtPosition: unitAt,
        resolveObstacleAttack: () => undefined,
        isFreeThroughShotAiming: () => false,
        getAreaThrowCells: () => undefined,
    });
    const aimThrough = (primary: Unit | undefined) => {
        throughPrimary = primary;
        Object.assign(scene, { isFreeThroughShotAiming: () => true });
    };
    return { scene, shooter, pikeman, squire, log, aimThrough };
}

describe("a shot the click refuses asks nothing and says why", () => {
    test("Aggr: another enemy gets the Aggr hint, the provoker still asks", () => {
        const { scene, shooter, pikeman } = shooterScene();
        shooter.setTarget(pikeman.getId());

        expect(scene.getTouchConfirmationLabel(at(12, 4))).toBeNull();
        scene.MouseDown(at(12, 4));
        expect(scene.sc_hoverInfoArr).toEqual(["Aggr — must attack Pikeman"]);
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBe("Confirm action");
    });

    test("Terrifying Gaze: the gazer gets its hint", () => {
        const { scene, shooter, squire, pikeman } = shooterScene();
        Object.assign(shooter, { cannotAttackUnitId: (id: string) => id === squire.getId() });

        expect(scene.getTouchConfirmationLabel(at(12, 4))).toBeNull();
        scene.MouseDown(at(12, 4));
        expect(scene.sc_hoverInfoArr).toEqual(["Terrifying Gaze — can't attack Squire"]);
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBe("Confirm action");
        expect(pikeman.isDead()).toBe(false);
    });

    test("Cowardice: a bigger stack gets a hint in the player's language", () => {
        const { scene, shooter } = shooterScene();
        const owns = shooter.hasStatusApplied.bind(shooter);
        Object.assign(shooter, { hasStatusApplied: (name: string) => name === "Cowardice" || owns(name) });
        setLanguage("ru", { persist: false });

        // One Arbalester against fifty Squires: the engine refuses it, and the board used to say nothing at all.
        expect(scene.getTouchConfirmationLabel(at(12, 4))).toBeNull();
        scene.MouseDown(at(12, 4));
        expect(scene.sc_hoverInfoArr).toEqual(["Трусость — нельзя атаковать «Оруженосец»"]);
    });

    test("Hidden: a concealed enemy says Hidden", () => {
        const { scene, squire } = shooterScene();
        const buffed = squire.hasBuffActive.bind(squire);
        Object.assign(squire, { hasBuffActive: (name: string) => name === "Hidden" || buffed(name) });

        expect(scene.getTouchConfirmationLabel(at(12, 4))).toBeNull();
        scene.MouseDown(at(12, 4));
        expect(scene.sc_hoverInfoArr).toEqual(["Hidden"]);
    });

    test("Through Shot: a ray whose first creature is barred asks nothing", () => {
        const { scene, shooter, pikeman, squire, aimThrough } = shooterScene();
        shooter.setTarget(pikeman.getId());
        aimThrough(squire);
        expect(scene.getTouchConfirmationLabel(at(12, 4))).toBeNull();
        aimThrough(pikeman);
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBe("Confirm action");
    });

    test("a mountain strike under Aggr asks nothing and shows the Aggr hint", () => {
        const { scene, shooter, pikeman } = shooterScene();
        Object.assign(scene, {
            resolveObstacleAttack: () => ({ unit: shooter, targetPosition: at(7, 7), attackFrom: { x: 6, y: 6 } }),
        });
        expect(scene.getTouchConfirmationLabel(at(7, 7))).toBe("Confirm action");

        shooter.setTarget(pikeman.getId());
        expect(scene.getTouchConfirmationLabel(at(7, 7))).toBeNull();
        scene.MouseDown(at(7, 7));
        expect(scene.sc_hoverInfoArr).toEqual(["Aggr — must attack Pikeman"]);
    });

    test("an Area Throw whose blast misses the provoker asks nothing", () => {
        const { scene, shooter, pikeman } = shooterScene();
        shooter.setTarget(pikeman.getId());
        Object.assign(scene, { getAreaThrowCells: () => [{ x: 12, y: 4 }] });
        expect(scene.getTouchConfirmationLabel(at(12, 4))).toBeNull();
        Object.assign(scene, { getAreaThrowCells: () => [{ x: 12, y: 12 }] });
        expect(scene.getTouchConfirmationLabel(at(12, 12))).toBe("Confirm action");
    });
});

describe("a cell spell on a block it cannot land on", () => {
    function meteoriteScene() {
        const { scene, log, squire } = shooterScene();
        const mage = createUnit("Life", "Battle Mage", TeamVals.LEFT);
        const meteorite = mage.getSpells().find((spell) => spell.getName() === "Meteorite") as Spell;
        let applied = 0;
        Object.assign(scene, {
            currentActiveUnit: mage,
            currentActiveSpell: meteorite,
            fireWallAimOrientation: 0,
            shouldDeferActionToAuthoritativeReplay: () => false,
            snapshotRenderableUnits: () => [],
            // The engine refuses the drop; the board explains it.
            createActionEngine: () => ({
                apply: () => {
                    applied++;
                    return { completed: false };
                },
            }),
        });
        return { scene, log, squire, meteorite, applied: () => applied };
    }

    test("no confirmation, the reason on the board, and the spell stays armed", () => {
        const { scene, log, meteorite } = meteoriteScene();
        setLanguage("zh", { persist: false });

        // Empty ground: no enemy under the 2x2 block.
        expect(scene.getTouchConfirmationLabel(at(5, 9))).toBeNull();
        scene.MouseDown(at(5, 9));
        expect(scene.sc_hoverInfoArr).toEqual(["无法在此处施放「陨石」"]);
        expect(log).toEqual(["Cannot cast Meteorite here"]);
        expect((scene as unknown as { currentActiveSpell?: Spell }).currentActiveSpell).toBe(meteorite);
    });

    test("a block over an enemy still asks to confirm", () => {
        const { scene } = meteoriteScene();
        expect(scene.getTouchConfirmationLabel(at(12, 4))).toBe("Cast spell");
    });
});

test("a mass spell the engine refuses from the spellbook says so on the board", () => {
    const { scene, log } = shooterScene();
    const healer = createUnit("Life", "Healer", TeamVals.LEFT);
    const massHeal = healer.getSpells().find((spell) => spell.getName() === "Mass Heal") as Spell;
    Object.assign(scene, {
        currentActiveUnit: healer,
        gridMatrix: [],
        shouldDeferActionToAuthoritativeReplay: () => false,
        snapshotRenderableUnits: () => [],
        createActionEngine: () => ({ apply: () => ({ completed: false }) }),
    });
    setLanguage("ru", { persist: false });

    (scene as unknown as { castMassOrSummonSpell: (spell: Spell, caster: Unit) => void }).castMassOrSummonSpell(
        massHeal,
        healer,
    );
    expect(log).toEqual(["Cannot cast Mass Heal"]);
    expect(scene.sc_hoverInfoArr).toEqual(["Нельзя применить «Массовое лечение»"]);
});
