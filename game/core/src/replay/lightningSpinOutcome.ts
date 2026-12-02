import type { GameEvent } from "@heroesofcrypto/common";

type UnitAttack = Extract<GameEvent, { type: "unit_attacked" }>;

export const lightningSpinImpactOn = (event: UnitAttack, unitId: string) =>
    event.attackType === "melee"
        ? event.damage.secondary?.find((hit) => hit.source === "lightning_spin" && hit.unitId === unitId)
        : undefined;

/** Older journals can report a miss from the ordinary blow that Lightning Spin replaced. */
export function withRecordedLightningSpinOutcome(event: GameEvent): GameEvent {
    if (event.type !== "unit_attacked" || event.attackType !== "melee") return event;

    const damage = event.damage;
    const attackHit = damage.missed && !damage.hits?.length && lightningSpinImpactOn(event, event.targetId);
    const responseHit = damage.missedResponse && lightningSpinImpactOn(event, damage.missedResponse.unitId);
    if (!attackHit && !responseHit) return event;

    const corrected = { ...damage };
    if (attackHit) delete corrected.missed;
    if (responseHit) delete corrected.missedResponse;
    return { ...event, damage: corrected };
}
