import { expect, mock, test } from "bun:test";
import { Texture } from "pixi.js";
import { Sandbox } from "../Sandbox";
import { CombatVisuals } from "./CombatVisuals";

const cases = [
    ["Riot", "ogre_riot"],
    ["Mass Riot", "ogre_riot"],
    ["Magic Mirror", "ogre_magic_mirror"],
    ["Mass Magic Mirror", "ogre_magic_mirror"],
    ["Empower", "empower"],
    ["Made of Fire", "made_of_fire"],
    ["Battle Roar", "battle_roar"],
    ["Blessing", "life_blessing"],
    ["Spiritual Armor", "life_spiritual_armor"],
    ["Courage", "satyr_courage"],
    ["Helping Hand", "satyr_helping_hand"],
    ["Fireforged Sword", "mage_fireforged"],
    ["Wind Flow", "wind_flow"],
    ["Armor Rune", "blacksmith_armor"],
    ["Weapon Rune", "blacksmith_weapon"],
    ["Wild Regeneration", undefined],
] as const;

test.each(cases)("%s reveals its own effect on the current monk after the hand", (name, kind) => {
    const makeUnit = (id: string) => ({
        getId: () => id,
        isDead: () => false,
        getFlagEffectAnchor: () => ({ x: 100, y: 200 }),
        flashBuffApplied: mock(() => undefined),
    });
    const victim = makeUnit("enemy"),
        thief = makeUnit("monk"),
        rebuilt = makeUnit("monk");
    const units = new Map([
        ["enemy", victim],
        ["monk", thief],
    ]);
    let reveal!: () => void;
    let texture: Texture | undefined;
    const common = mock(() => undefined),
        roar = mock(() => undefined);
    const visuals = Object.assign(Object.create(CombatVisuals.prototype), {
        context: {
            getGridSettings: () => ({ getCellSize: () => 64 }),
            getUnitsHolder: () => ({ getAllUnits: () => units }),
        },
        borrowedGracePops: {
            spawn: (
                _from: unknown,
                _cell: number,
                icon: Texture | undefined,
                _source: unknown,
                _recipient: unknown,
                onReveal: () => void,
            ) => {
                texture = icon;
                reveal = onReveal;
                return Promise.resolve();
            },
        },
        getCommonFlagPopLayer: () => ({ preload: () => undefined }),
        spawnCommonFlagPop: common,
        spawnBattleRoarPop: roar,
    });
    visuals.spawnBorrowedGrace(victim, thief, name, Texture.WHITE);
    expect(texture).toBe(kind ? undefined : Texture.WHITE);
    expect(common).not.toHaveBeenCalled();
    expect(roar).not.toHaveBeenCalled();
    expect(thief.flashBuffApplied).not.toHaveBeenCalled();
    units.set("monk", rebuilt);
    reveal();
    expect(rebuilt.flashBuffApplied).toHaveBeenCalledTimes(1);
    if (kind === "battle_roar") expect(roar).toHaveBeenCalledWith(rebuilt);
    else if (kind) {
        const caption = kind === "ogre_riot" || kind === "ogre_magic_mirror" ? name : undefined;
        expect(common).toHaveBeenCalledWith(rebuilt, kind, "combat", undefined, caption, true);
    } else {
        expect(common).not.toHaveBeenCalled();
        expect(roar).not.toHaveBeenCalled();
    }
});

test.each(cases)("%s loads an icon only when no authored buff animation exists", async (name, kind) => {
    const victim = { getId: () => "enemy" },
        thief = { getId: () => "monk", isDead: () => false };
    const spawn = mock((_victim: unknown, _thief: unknown, _buff: string, _icon?: Promise<Texture | undefined>) => {});
    const texture = mock(async () => Texture.WHITE);
    const scene = Object.assign(Object.create(Sandbox.prototype), {
        combatVisuals: { spawnBorrowedGrace: spawn },
        isSceneDestroyed: () => false,
        unitsHolder: { getAllUnits: () => new Map([["monk", thief]]) },
        waitForTexture: texture,
    });
    scene.showBorrowedGraceTransfer(victim, thief, name);
    const [transfer] = spawn.mock.calls;
    expect(transfer?.slice(0, 3)).toEqual([victim, thief, name]);
    if (kind) {
        expect(texture).not.toHaveBeenCalled();
        expect(transfer?.[3]).toBeUndefined();
    } else {
        expect(texture).toHaveBeenCalledTimes(1);
        expect(await transfer?.[3]).toBe(Texture.WHITE);
    }
});
