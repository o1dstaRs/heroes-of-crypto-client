import type { GameEvent, IVisibleDamage } from "@heroesofcrypto/common";
import { blacksmithRuneFlagKind } from "../blacksmithFlagEffects";
import { lifeBuffFlagKind } from "../effect_pops";
import { ogreSpellFlagKind } from "../ogreSpellFlagEffects";
import { satyrSpellFlagKind } from "../satyrSpellFlagEffects";

/** Radii and stroke widths are fractions of a cell. Duration is a fraction of the receipt cue. */
export const BORROWED_GRACE_HALO = {
    gold: 0xffe1a0,
    green: 0x87e5b1,
    startRadius: 0.29,
    endRadius: 0.53,
    spread: 0.045,
    stroke: 0.018,
    duration: 0.68,
    fadeIn: 0.12,
};

/** Reuse the buff's authored flag animation for the second phase of the transfer. */
export function borrowedGraceFlagKind(buffName: string) {
    if (buffName === "Battle Roar") return "battle_roar" as const;
    if (buffName === "Empower") return "empower" as const;
    if (buffName === "Made of Fire") return "made_of_fire" as const;
    if (buffName === "Fireforged Sword") return "mage_fireforged" as const;
    if (buffName === "Wind Flow") return "wind_flow" as const;
    return (
        lifeBuffFlagKind(buffName) ??
        satyrSpellFlagKind(buffName) ??
        ogreSpellFlagKind(buffName) ??
        blacksmithRuneFlagKind(buffName)
    );
}

export function borrowedGraceTransfers(damage?: IVisibleDamage, thiefId?: string, hitIndex?: number) {
    const seen = new Set<string>();
    return (damage?.buffsStolen ?? []).filter((entry) => {
        if (!entry.buffName || entry.thiefId === entry.targetId || (thiefId && entry.thiefId !== thiefId)) return false;
        const volley = entry.hitIndex ?? 0;
        if (hitIndex !== undefined && volley !== hitIndex) return false;
        const key = JSON.stringify([entry.thiefId, entry.targetId, entry.buffName, volley]);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/** Snapshot diffs must not reveal a stolen buff before the painted theft sequence does. */
export function borrowedGraceBuffsByThief(events: readonly GameEvent[]): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    for (const event of events) {
        if (event.type !== "unit_attacked") continue;
        for (const transfer of borrowedGraceTransfers(event.damage)) {
            const names = result.get(transfer.thiefId) ?? new Set<string>();
            names.add(transfer.buffName);
            result.set(transfer.thiefId, names);
        }
    }
    return result;
}
