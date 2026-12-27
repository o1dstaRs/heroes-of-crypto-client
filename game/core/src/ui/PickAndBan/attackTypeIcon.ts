import { CreatureVals } from "@heroesofcrypto/common";

export type DraftAttackIconKind = "RANGE" | "MAGIC" | "MELEE";

/**
 * Some caster-role creatures technically use a melee basic attack. Keep their
 * draft-card role clear by showing the same book pictogram as other magic units.
 */
export const draftAttackIconKind = (creatureId: number, attackType: string): DraftAttackIconKind => {
    if (
        creatureId === CreatureVals.WANDERING_MAGE ||
        creatureId === CreatureVals.BATTLE_MAGE ||
        creatureId === CreatureVals.OGRE_MAGE ||
        creatureId === CreatureVals.MAGIC_DRAGON
    ) {
        return "MAGIC";
    }
    if (attackType === "RANGE" || attackType === "MAGIC") return attackType;
    return "MELEE";
};
