import { afterEach, beforeEach, expect, test } from "bun:test";
import {
    AbilityFactory,
    AttackHandler,
    AttackVals,
    EffectFactory,
    FightStateManager,
    Grid,
    GridConstants,
    GridMath,
    GridSettings,
    GridVals,
    HoCConfig,
    TeamVals,
    Unit,
    UnitsHolder,
    UnitVals,
    type AttackType,
    type FightProperties,
    type HoCMath,
    type TeamType,
} from "@heroesofcrypto/common";
import { Graphics } from "pixi.js";
import { Sandbox } from "./Sandbox";
import { ATTACK_TARGET_COLOR, SandboxDrawer, type IGameplayDrawContext } from "./SandboxDrawer";

const gs = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
let previousFight: FightProperties;
beforeEach(() => {
    previousFight = FightStateManager.getInstance().getFightProperties();
    FightStateManager.getInstance().reset();
});
afterEach(() => FightStateManager.getInstance().setFightProperties(previousFight));

function fixture(name: string, mode: AttackType) {
    const fight = FightStateManager.getInstance().getFightProperties();
    const grid = new Grid(gs, GridVals.NORMAL);
    const unitsHolder = new UnitsHolder(grid);
    const effects = new EffectFactory();
    const abilities = new AbilityFactory(effects);
    const add = (creature: string, team: TeamType, cell: HoCMath.XY) => {
        const faction = creature === "Elf" ? "Nature" : "Life";
        const props = HoCConfig.getCreatureConfig(team, faction, creature, `${creature.toLowerCase()}_512`, 10);
        const unit = Unit.createUnit(props, gs, team, UnitVals.CREATURE, abilities, effects, false);
        const position = GridMath.getPositionForFootprintAnchor(
            gs,
            cell,
            unit.getFootprintWidth(),
            unit.getFootprintHeight(),
        );
        unit.setPosition(position.x, position.y);
        expect(grid.occupyCells(unit.getCells(), unit.getId(), team, unit.getAttackRange(), false, false)).toBe(true);
        unitsHolder.addUnit(unit);
        return unit;
    };
    const actor = add(name, TeamVals.LEFT, { x: 3, y: 8 });
    actor.refreshPossibleAttackTypes(true);
    actor.selectAttackType(mode);
    const screen = add("Champion", TeamVals.RIGHT, { x: 8, y: 8 });
    const rear = add("Peasant", TeamVals.RIGHT, { x: 12, y: 8 });
    const attackHandler = new AttackHandler(
        gs,
        grid,
        { getLog: () => "", updateLog: () => {}, hasBeenUpdated: () => false },
        { add: () => {}, get: () => [], has: () => false, clear: () => {} },
    );
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        currentActiveUnit: actor,
        attackTargetingUnit: actor,
        canAttackByRangeTargets: new Set([screen.getId(), rear.getId()]),
        canAttackByMeleeTargets: { unitIds: new Set([screen.getId()]) },
        sc_sceneSettings: { getGridSettings: () => gs },
        isPlayingActionAnimation: () => false,
        isBoardInputLockedByAI: () => false,
        grid,
        unitsHolder,
        attackHandler,
    }) as {
        possibleAttackTargetIds(fight: FightProperties): ReadonlySet<string> | undefined;
        canShowHoverForActiveUnit(): boolean;
        isBoardInputLockedByAI(): boolean;
        sc_moveBlocked?: boolean;
        currentActiveSpell?: unknown;
        cleanActivePaths(): void;
    };
    const targets = () => scene.possibleAttackTargetIds(fight);
    return { actor, scene, screen, rear, fight, targets, grid };
}

test("melee targets show without hover and clear when the player cannot act", () => {
    const { scene, fight, screen, targets } = fixture("Pikeman", AttackVals.MELEE);
    expect(targets()).toBeUndefined();
    fight.startFight();
    expect(targets()).toEqual(new Set([screen.getId()]));

    scene.currentActiveSpell = {};
    expect(targets()).toBeUndefined();
    scene.currentActiveSpell = undefined;
    scene.sc_moveBlocked = true;
    expect(targets()).toBeUndefined();
    scene.sc_moveBlocked = false;
    scene.canShowHoverForActiveUnit = () => false;
    expect(targets()).toBeUndefined();
    scene.canShowHoverForActiveUnit = () => true;
    scene.isBoardInputLockedByAI = () => true;
    expect(targets()).toBeUndefined();
    scene.isBoardInputLockedByAI = () => false;
    scene.cleanActivePaths();
    expect(targets()).toBeUndefined();
});

test("the regular ranged overlay marks the screen, including for Double Shot", () => {
    const { fight, screen, targets } = fixture("Elf", AttackVals.RANGE);
    fight.startFight();
    const result = targets();
    expect(result).toEqual(new Set([screen.getId()]));
    expect(targets()).toBe(result);
});

test("Through Shot highlights both stacks along a legal line", () => {
    const { fight, screen, rear, targets } = fixture("Tsar Cannon", AttackVals.RANGE);
    fight.startFight();
    expect(targets()).toEqual(new Set([screen.getId(), rear.getId()]));
});

test("Through Shot finds the exposed side of a stack whose center is screened by terrain", () => {
    const { fight, grid, screen, targets } = fixture("Tsar Cannon", AttackVals.RANGE);
    grid.setScatteredMountains([{ x: 6, y: 8 }]);
    fight.startFight();
    expect(targets()).toEqual(new Set([screen.getId()]));
});

test("a Double Shot can mark the unit behind one destructible stone", () => {
    const { fight, grid, screen, rear, targets } = fixture("Elf", AttackVals.RANGE);
    grid.cleanupAll(screen.getId(), screen.getAttackRange(), screen.isSmallSize());
    grid.setScatteredMountains([{ x: 5, y: 8 }]);
    fight.startFight();
    expect(targets()).toEqual(new Set([rear.getId()]));
});

test("the board draws one red square per target tile without a hover", () => {
    const { fight, screen, grid } = fixture("Pikeman", AttackVals.MELEE);
    fight.startFight();
    const cells = grid.getRegisteredCells(screen.getId());
    expect(cells).toHaveLength(4);
    const graphics = new Graphics();
    SandboxDrawer.drawGameplayVisuals(graphics, {
        fightProps: fight,
        isActiveUnitMoving: false,
        gridSettings: gs,
        hoverGlowPhase: 0,
        sc_isAnimating: false,
        hoverManager: { drawHoverBattlefieldFootprint: () => {} },
        attackTargetFootprint: { cells, strokeWidth: 1 },
    } as unknown as IGameplayDrawContext);
    const fill = graphics.context.instructions.find((instruction) => instruction.action === "fill");
    const stroke = graphics.context.instructions.find((instruction) => instruction.action === "stroke");
    if (!fill || !("path" in fill.data)) throw new Error("Missing red target fill");
    expect(fill.data.style).toMatchObject({ color: ATTACK_TARGET_COLOR, alpha: 0.13 });
    expect(fill.data.path.instructions.filter(({ action }) => action === "poly")).toHaveLength(4);
    expect(stroke?.data.style).toMatchObject({ color: ATTACK_TARGET_COLOR, alpha: 0.3, width: 1 });
    graphics.destroy();
});
