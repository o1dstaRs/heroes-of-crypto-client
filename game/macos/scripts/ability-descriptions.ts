import { russianAbilityDescription } from "../../core/src/i18n/russianAbilityDescription";
import { refreshLiveAbilityDescriptions } from "../../core/src/scenes/abilityDescriptions";
import { getCreatureConfig } from "../../heroes-of-crypto-common/src/configuration/config_provider";
import { PBTypes } from "../../heroes-of-crypto-common/src/generated/protobuf/v1/types";
import type { TeamType } from "../../heroes-of-crypto-common/src/generated/protobuf/v1/types_gen";
import * as board from "../../heroes-of-crypto-common/src/grid/grid_constants";
import { GridSettings } from "../../heroes-of-crypto-common/src/grid/grid_settings";
import { createCombatFactories, makeRng } from "../../heroes-of-crypto-common/src/simulation/army";
import { AppliedSpell } from "../../heroes-of-crypto-common/src/spells/applied_spell";
import { Unit } from "../../heroes-of-crypto-common/src/units/unit";
import { setDeterministicRandomSource } from "../../heroes-of-crypto-common/src/utils/lib";

/**
 * The web's live ability cards for the Mac app's sidebar (hover text with the stack's real numbers). The Zig battle
 * keeps abilities as ids, so the Mac sends what changes a card (stack power, luck, the team's synergy ability power,
 * buffs and debuffs) and this rebuilds the same text the browser's RenderableUnit writes, from the same module.
 */
interface NativeStatus {
    name: string;
    power: number;
    laps: number;
    first?: number | null;
    second?: number | null;
}

interface NativeStack {
    name: string;
    faction: string;
    team: number;
    amount: number;
    stackPower: number;
    luck: number;
    abilityPower: number;
    abilities: string[];
    buffs: NativeStatus[];
    debuffs: NativeStatus[];
    /** "ru" turns each card into the web's Russian card with the same numbers. */
    language: string;
}

// JavaScriptCore has no structuredClone; Unit clones plain configuration objects.
function cloneConfiguration(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(cloneConfiguration);
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, cloneConfiguration(entry)]));
    }
    return value;
}
globalThis.structuredClone ??= cloneConfiguration as typeof structuredClone;
// JavaScriptCore has no crypto either. A card never reads a unit's id, so this context makes the engine's
// deterministic simulation ids, as the Sandbox setup script does; nothing here rolls combat dice.
setDeterministicRandomSource(makeRng(1));

const grid = new GridSettings(
    board.GRID_SIZE,
    board.MAX_Y,
    board.MIN_Y,
    board.MAX_X,
    board.MIN_X,
    board.MOVEMENT_DELTA,
    board.UNIT_SIZE_DELTA,
);

const applied = (status: NativeStatus) =>
    new AppliedSpell(status.name, status.power, status.laps, status.first ?? undefined, status.second ?? undefined);

class DescribedUnit extends Unit {
    public static describe(stack: NativeStack): Record<string, string> {
        const { abilityFactory, effectFactory } = createCombatFactories();
        const team = stack.team as TeamType;
        const properties = getCreatureConfig(team, stack.faction, stack.name, "", Math.max(1, stack.amount));
        const unit = new DescribedUnit(
            properties,
            grid,
            team,
            PBTypes.UnitVals.CREATURE,
            abilityFactory,
            effectFactory,
            false,
        );
        unit.parseSpells();
        for (const name of stack.abilities) {
            if (unit.getAbility(name)) continue;
            try {
                unit.grantAbility(name);
            } catch {
                // An ability the engine grants some other way keeps its catalogue card.
            }
        }
        unit.buffs = stack.buffs.map(applied);
        unit.debuffs = stack.debuffs.map(applied);
        const props = unit.unitProperties;
        props.applied_buffs = stack.buffs.map((status) => status.name);
        props.applied_buffs_laps = stack.buffs.map((status) => status.laps);
        props.applied_buffs_powers = stack.buffs.map((status) => status.power);
        // The engine's luck already includes buffs, auras and synergy; getLuck() adds luck_mod to luck.
        props.luck = stack.luck;
        props.luck_mod = 0;
        unit.setStackPower(stack.stackPower);
        unit.refreshAbilitiesDescriptions(stack.abilityPower);
        const cards: Record<string, string> = {};
        props.abilities.forEach((name, index) => {
            const description = props.abilities_descriptions[index];
            if (!description) return;
            cards[name] = stack.language === "ru" ? russianAbilityDescription(name, description) : description;
        });
        return cards;
    }

    protected override refreshAbilitiesDescriptions(synergyAbilityPowerIncrease: number): void {
        refreshLiveAbilityDescriptions(this, synergyAbilityPowerIncrease, this.effectFactory, () =>
            super.refreshAbilitiesDescriptions(synergyAbilityPowerIncrease),
        );
    }
}

/** JSON in (one NativeStack), JSON out ({ ability name: card text }); undefined if the creature is unknown. */
function abilityDescriptions(json: string): string | undefined {
    try {
        return JSON.stringify(DescribedUnit.describe(JSON.parse(json) as NativeStack));
    } catch (error) {
        // Kept for diagnosis from Swift (JSContext); the sidebar falls back to the catalogue's card.
        Object.assign(globalThis, { hocAbilityDescriptionsError: String(error) });
        return undefined;
    }
}

Object.assign(globalThis, { hocAbilityDescriptions: abilityDescriptions });
