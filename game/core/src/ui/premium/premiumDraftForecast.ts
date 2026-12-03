import {
    Augment,
    CreaturePoolByLevel,
    Doctrine,
    creatureInfo,
    draftContextAfterCreature,
} from "@heroesofcrypto/common";
import { a19ShooterlessAugments } from "../../../../heroes-of-crypto-common/src/ai/setup/a19_shooterless_setup";
import { conditionalAugments } from "../../../../heroes-of-crypto-common/src/ai/setup/setup_conditional";

import type { PremiumAdvice } from "../../api/premium_client";
import type { PremiumDraftState } from "./premiumDraftAssessment";

export interface PremiumDraftPickPreview {
    creatureIds: readonly number[];
    artifact?: { tier: 1 | 2; id: number };
    label: string;
}

export type DraftAugmentAdvice = Pick<
    PremiumAdvice,
    "stage" | "ownUnits" | "opponentUnits" | "artifactT1" | "artifactT2" | "doctrine" | "scouting" | "augments"
>;

export function previewDraftPick(draft: PremiumDraftState, pick?: PremiumDraftPickPreview): PremiumDraftState {
    if (!pick) return draft;
    let scouting = draft.scouting;
    for (const id of pick.creatureIds) {
        if (scouting) scouting = draftContextAfterCreature(scouting, id);
    }
    return {
        ...draft,
        scouting,
        picked: [...draft.picked, ...pick.creatureIds],
        artifactTier1: pick.artifact?.tier === 1 ? pick.artifact.id : draft.artifactTier1,
        artifactTier2: pick.artifact?.tier === 2 ? pick.artifact.id : draft.artifactTier2,
    };
}

const armySize = CreaturePoolByLevel.reduce((total, count) => total + count, 0);
const sniperRule = new Set(["sniper"] as const);
const knownRoster = (ids: readonly number[]) => [...new Set(ids)].filter((id) => !!creatureInfo(id));
const matchesRoster = (known: readonly number[], reported: readonly number[] | undefined) => {
    if (!reported) return false;
    const roster = knownRoster(reported);
    return roster.length === known.length && known.every((id) => roster.includes(id));
};
const countMeleeStrikers = (ids: readonly number[]) =>
    ids.filter((id) => {
        const unit = creatureInfo(id);
        return unit?.melee && !unit.ranged && !unit.rangedSpellDamage && !unit.castsCraft && !unit.castsAmplifiableBuff;
    }).length;

/** Forecast the spend on the draft board from this seat's revealed information. Setup owns the actual upgrades. */
export function forecastDraftAugments(draft: PremiumDraftState, advice?: DraftAugmentAdvice) {
    const own = knownRoster(draft.picked);
    const enemy = knownRoster(draft.opponentPicked);
    if (!own.length || !draft.doctrine) return [];
    const budget = Doctrine.getUpgradePoints(draft.doctrine);
    const matchingAdvice =
        advice?.stage === "draft" &&
        advice.doctrine === draft.doctrine &&
        (advice.artifactT1 ?? 0) === draft.artifactTier1 &&
        (advice.artifactT2 ?? 0) === draft.artifactTier2 &&
        (advice.scouting?.map ?? 0) === (draft.revealedMap || draft.scouting?.map || 0) &&
        matchesRoster(own, advice.ownUnits) &&
        matchesRoster(enemy, advice.opponentUnits)
            ? advice.augments
            : undefined;
    if (
        matchingAdvice &&
        ((enemy.length === armySize && own.length === armySize) ||
            matchingAdvice.some(({ kind }) => kind === "Placement"))
    )
        return matchingAdvice;

    const base = conditionalAugments(budget, own, sniperRule);
    // Unknown enemy slots could all be strikers. Preview the rush once the revealed units alone
    // meet its matchup rule and this army already has enough strikers to carry it out.
    const mostEnemyStrikers = armySize - (enemy.length - countMeleeStrikers(enemy));
    if (
        countMeleeStrikers(own) >= 4 &&
        (mostEnemyStrikers <= 3 || (mostEnemyStrikers === 4 && enemy.some((id) => creatureInfo(id)?.ranged)))
    ) {
        const placement = Augment.PlacementAugment.LEVEL_3;
        const movement = Augment.MovementAugment.LEVEL_2;
        // Keep one Sniper point when the ordinary plan prioritizes a back line of multiple shooters.
        const sniper = base.some(({ kind, value }) => kind === "Sniper" && value > 1) ? 1 : 0;
        return [
            { kind: "Placement", value: placement },
            { kind: "Movement", value: movement },
            { kind: "Armor", value: budget - placement - movement - sniper },
            { kind: "Sniper", value: sniper },
        ].filter(({ value }) => value > 0);
    }

    return matchingAdvice ?? a19ShooterlessAugments(base, own);
}
