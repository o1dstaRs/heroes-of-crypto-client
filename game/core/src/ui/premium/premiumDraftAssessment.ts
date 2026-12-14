import {
    Artifact,
    CreaturePoolByLevel,
    GridVals,
    creatureInfo,
    draftCreatureContinuation,
    draftFactionCompletion,
    draftFactionContinuations,
    synergyVariantsForSeed,
    ToFactionName,
    type IDraftScoutingContext,
} from "@heroesofcrypto/common";

import { t, tf } from "../../i18n/i18n";
import { synergyNextLevel } from "../LeftSideBar/synergyLadder";
import { clauseList, countText, endSentence, joinSentences, listOf, nameList } from "./premiumText";

export interface PremiumDraftState {
    gameId?: string;
    doctrine?: number;
    revealedMap?: number;
    picked: readonly number[];
    /** Only the roster revealed to this player by the pick stream; zeroes are hidden slots. */
    opponentPicked: readonly number[];
    artifactTier1: number;
    artifactTier2: number;
    isYourTurn: boolean | null;
    scouting?: IDraftScoutingContext;
    /** Authoritative setup selections; absent while the army is still being drafted. */
    setup?: { placement: number; augments: { kind: string; value: number }[]; amounts: Record<number, number> };
}

export interface PremiumDraftAssessment {
    headline: string;
    focus: string;
    roster: string;
    scouting?: string;
    remaining?: string;
    routes: PremiumDraftRoute[];
    routeWarning?: string;
    notes: { label: string; text: string }[];
}

export interface PremiumDraftRoute {
    faction: string;
    label: string;
    count: number;
    target: number;
    reachable: boolean;
    uncertain: boolean;
    targets: { id: number; name: string; level: number }[];
}

const synergyNames: Record<string, readonly string[]> = {
    Life: ["Supply", "Morale & luck"],
    Chaos: ["Movement", "Break on attack"],
    Might: ["Aura range", "Abilities power"],
    Nature: ["Board units", "Flying armor"],
};

/** The scouted map as the draft reads it; each line is one dictionary key. */
const MAP_LINES: Record<number, string> = {
    [GridVals.NORMAL]: "Map: Normal",
    [GridVals.LAVA_CENTER]: "Map: Lava",
    [GridVals.BLOCK_CENTER]: "Map: Block",
};

/** "Nature Flying armor level 2", or "Nature synergy level 2" while the match's variant is unknown. */
const synergyLevelLabel = (faction: string, synergy: string | undefined, level: number): string =>
    synergy
        ? tf("{faction} {synergy} level {level}", { faction: t(faction), synergy: t(synergy), level })
        : tf("{faction} synergy level {level}", { faction: t(faction), level });

const rosterInfo = (ids: readonly number[]) => [...new Set(ids)].flatMap((id) => creatureInfo(id) ?? []);
const totalPicks = CreaturePoolByLevel.reduce((total, count) => total + count, 0);

/** Describe the visible draft and the player's projected roster using game rules. */
export const premiumDraftAssessment = (draft: PremiumDraftState): PremiumDraftAssessment => {
    const own = rosterInfo(draft.picked);
    const enemy = rosterInfo(draft.opponentPicked);
    const shooters = own.filter((unit) => unit.ranged);
    const rangedSpells = own.filter((unit) => unit.rangedSpellDamage);
    const melee = own.filter((unit) => unit.melee);
    const flyers = own.filter((unit) => unit.canFly);
    const auras = own.filter((unit) => unit.auraCount > 0);
    const hasRangedDamage = shooters.length > 0 || rangedSpells.length > 0;
    const picksLeft = Math.max(0, totalPicks - own.length);
    const notes: PremiumDraftAssessment["notes"] = [];
    const scouting = draft.scouting;
    const paths = scouting ? draftFactionContinuations(draft.picked, draft.opponentPicked, scouting) : [];
    const pressurePath = scouting
        ? draftCreatureContinuation(
              draft.picked,
              draft.opponentPicked,
              scouting,
              (unit) => unit.ranged || unit.rangedSpellDamage,
          )
        : undefined;
    const remaining = scouting?.remainingPickLevels.length
        ? [...new Set(scouting.remainingPickLevels)]
              .map((level) =>
                  tf("L{level} × {count}", {
                      level,
                      count: scouting.remainingPickLevels.filter((entry) => entry === level).length,
                  }),
              )
              .join(" · ")
        : undefined;
    const mapLine = scouting?.map !== undefined ? MAP_LINES[scouting.map] : undefined;
    const bansComplete = scouting?.knownBanLevels.length === 4;
    const scoutingLine = scouting
        ? `${t(mapLine ?? "Map hidden")} · ${
              bansComplete
                  ? t("all bans known")
                  : scouting.knownBanLevels.length
                    ? tf("bans known for levels {levels}", { levels: listOf(scouting.knownBanLevels.map(String)) })
                    : t("bans hidden")
          }`
        : undefined;
    if (scouting) {
        const banned = rosterInfo(scouting.bannedCreatureIds).map((unit) => unit.name);
        notes.push({
            label: t("Scouting"),
            text: tf("{scouting}. Information follows your doctrine.", { scouting: scoutingLine ?? "" }),
        });
        notes.push({
            label: t("Bans"),
            text: joinSentences(
                banned.length ? endSentence(nameList(banned)) : t("No bans revealed yet."),
                !bansComplete && t("Future-level bans are still hidden."),
            ),
        });
    }
    let headline: string;
    let focus: string;
    if (!own.length) {
        headline = t("Your army is still taking shape");
        focus = t("Start with a bundle whose creatures and artifact work together.");
    } else if (!hasRangedDamage) {
        headline = t("No ranged damage drafted yet");
        focus = t(
            picksLeft && pressurePath?.maximumCount === 0
                ? "No ranged damage remains in your draft levels under the revealed bans and picks. Plan how to close the gap."
                : picksLeft
                  ? "Look for a shooter or ranged damage spell to add pressure before contact."
                  : "Plan how to close the gap; your army needs contact to deal damage.",
        );
    } else if (!melee.length) {
        headline = t("Ranged pressure, little melee cover");
        focus = t(
            picksLeft
                ? "Consider a melee creature to help keep enemies off your damage dealers."
                : "Keep your damage dealers protected when arranging the army.",
        );
    } else {
        headline = t("Melee and ranged options covered");
        focus = t("Build on your synergies while keeping your ranged damage protected.");
    }

    const roles = [
        countText(shooters.length, "{count} shooter", "{count} shooters"),
        tf("{count} melee", { count: melee.length }),
        tf("{count} with spells", { count: own.filter((unit) => unit.caster).length }),
        countText(flyers.length, "{count} flyer", "{count} flyers"),
    ];
    if (own.length)
        notes.push({ label: t("Army"), text: tf("{roles}. Roles can overlap.", { roles: roles.join(" · ") }) });
    if (!shooters.length && rangedSpells.length) {
        notes.push({
            label: t("Spell pressure"),
            text: tf("{units} can deal damage at range with spells. Plan around their limited charges.", {
                units: nameList(rangedSpells.map((unit) => unit.name)),
            }),
        });
    }

    const variants = draft.gameId ? synergyVariantsForSeed(draft.gameId) : undefined;
    const routes: PremiumDraftRoute[] = paths
        .filter((path) => path.count < 6 && picksLeft > 0)
        .map((path) => {
            const faction = ToFactionName[path.faction];
            const variant = variants?.[faction as keyof typeof variants];
            return {
                faction,
                label: synergyLevelLabel(
                    faction,
                    variant ? synergyNames[faction]?.[variant - 1] : undefined,
                    path.nextThreshold / 2,
                ),
                count: path.count,
                target: path.nextThreshold,
                reachable: path.reachable,
                uncertain: path.uncertain,
                targets: path.creatureIds.flatMap((id) => {
                    const unit = creatureInfo(id);
                    return unit ? [{ id, name: t(unit.name), level: unit.level }] : [];
                }),
            };
        });
    const pending = paths.filter((path) => path.reachable && path.nextThreshold > path.count);
    const routeWarning =
        scouting &&
        pending.length > 1 &&
        !draftFactionCompletion(
            draft.picked,
            draft.opponentPicked,
            scouting,
            pending.map((path) => ({ faction: path.faction, count: path.nextThreshold })),
        ).reachable
            ? tf("{factions} routes compete for the same remaining picks. They cannot all be completed.", {
                  factions: nameList(pending.map((path) => ToFactionName[path.faction])),
              })
            : undefined;
    const factionCounts = new Map<string, number>();
    for (const unit of own) {
        const faction = ToFactionName[unit.faction];
        if (faction && synergyNames[faction]) factionCounts.set(faction, (factionCounts.get(faction) ?? 0) + 1);
    }
    const synergyNotes: string[] = [];
    const gaps: string[] = [];
    for (const [faction, count] of factionCounts) {
        const variant = variants?.[faction as keyof typeof variants];
        const synergy = variant ? synergyNames[faction][variant - 1] : undefined;
        const level = Math.min(Math.floor(count / 2), 3);
        if (level) {
            synergyNotes.push(synergyLevelLabel(faction, synergy, level));
            if (faction === "Nature" && variant === 2 && !flyers.length)
                gaps.push(t("Flying armor has no flying creature to benefit yet."));
            if (faction === "Might" && variant === 1 && !auras.length)
                gaps.push(t("Aura range has no aura carrier to benefit yet."));
        }
        const next = synergyNextLevel(count);
        if (next?.unitsAway === 1 && picksLeft > 0) {
            const path = paths.find((entry) => ToFactionName[entry.faction] === faction);
            if (path && !path.reachable) {
                gaps.push(
                    tf("{synergy} cannot be reached in your remaining picks.", {
                        synergy: synergyLevelLabel(faction, synergy, next.level),
                    }),
                );
            } else if (!scouting) {
                const reach = synergy
                    ? tf("one more distinct {faction} creature reaches {synergy} level {level}", {
                          faction: t(faction),
                          synergy: t(synergy),
                          level: next.level,
                      })
                    : tf("one more distinct {faction} creature reaches synergy level {level}", {
                          faction: t(faction),
                          level: next.level,
                      });
                const condition = path?.uncertain
                    ? " if it survives the hidden bans and opposing picks"
                    : path
                      ? " if the opponent leaves a matching creature available"
                      : "";
                synergyNotes.push(`${reach}${condition ? t(condition) : ""}`);
            }
        }
    }
    if (synergyNotes.length) notes.push({ label: t("Synergies"), text: endSentence(clauseList(synergyNotes)) });
    if (gaps.length) {
        notes.push({ label: t("Synergy gap"), text: joinSentences(...gaps) });
        if (hasRangedDamage && melee.length) focus = gaps[0];
    }
    if (routeWarning && hasRangedDamage && melee.length && !gaps.length) focus = routeWarning;

    const enemyRanged = enemy.filter((unit) => unit.ranged || unit.rangedSpellDamage);
    const enemyFlyers = enemy.filter((unit) => unit.canFly);
    const threats: string[] = [];
    if (enemyRanged.length)
        threats.push(
            tf("{units} can threaten from range; plan cover or a way to reach them.", {
                units: nameList(enemyRanged.map((unit) => unit.name)),
            }),
        );
    if (enemyFlyers.length)
        threats.push(
            tf("{units} can fly; ground obstacles alone will not protect your back line.", {
                units: nameList(enemyFlyers.map((unit) => unit.name)),
            }),
        );
    notes.push({
        label: t("Opponent"),
        text: enemy.length
            ? joinSentences(
                  countText(enemy.length, "{count} revealed creature.", "{count} revealed creatures."),
                  threats.length
                      ? joinSentences(...threats)
                      : t("No ranged damage or flyers among the revealed picks."),
                  t(enemy.length < totalPicks ? "Other picks may still be hidden." : "Full enemy roster revealed."),
              )
            : t("No enemy creatures revealed yet. Focus on your own composition until there is a matchup to assess."),
    });

    const artifacts = [
        draft.artifactTier1 ? Artifact.getTier1ArtifactProperties(draft.artifactTier1) : undefined,
        draft.artifactTier2 ? Artifact.getTier2ArtifactProperties(draft.artifactTier2) : undefined,
    ].filter((artifact) => artifact !== undefined);
    for (const artifact of artifacts)
        notes.push({ label: t(artifact.name), text: t(Artifact.formatArtifactDescription(artifact)) });

    return {
        headline,
        focus,
        roster: tf("{count} of {total} creatures locked in", { count: own.length, total: totalPicks }),
        scouting: scoutingLine,
        remaining,
        routes,
        routeWarning,
        notes,
    };
};
