import {
    DEFAULT_SYNERGY_VARIANTS,
    SYNERGY_FACTION_ORDER,
    SynergyKeysToPower,
} from "@heroesofcrypto/common/src/synergies/synergy_properties";
import { getCreatureConfig, getSpellConfig } from "@heroesofcrypto/common/src/configuration/config_provider";
import { creatureInfo } from "@heroesofcrypto/common/src/ai/setup/creature_score";
import { tacticalSplitUnitFromUnit } from "@heroesofcrypto/common/src/ai/tactical_split_placement";
import { planA19SupportSplits } from "@heroesofcrypto/common/src/ai/support_setup";
import type { PremiumCatalog, PremiumLibrary, PremiumRow } from "./premium-library";
import {
    rankPremiumRows,
    escapePremiumHtml as e,
    premiumEnglishName,
    premiumPercent as pct,
    premiumText,
} from "./premium-library";
import { byLanguage, localizedFactionName } from "./localization";
import type { Language } from "./site-data";
import { CREW_HISTORY_MINIMUM, type PremiumCrewHistory } from "./premium-crew-history";
import { synergyIcons } from "./synergy-icons";

export const CREW_SYNERGY_FACTIONS = SYNERGY_FACTION_ORDER;
export type CrewSynergyFaction = (typeof CREW_SYNERGY_FACTIONS)[number];
export type CrewSynergyVariants = Partial<Record<CrewSynergyFaction, 1 | 2>>;
const factionCode = { Life: 4, Nature: 3, Chaos: 1, Might: 2 };

export function normalizeCrewSynergyVariants(input: unknown): CrewSynergyVariants {
    if (!input || typeof input !== "object" || Array.isArray(input)) return {};
    const values = input as Record<string, unknown>;
    return Object.fromEntries(
        CREW_SYNERGY_FACTIONS.flatMap((faction) =>
            values[faction] === 1 || values[faction] === 2 ? [[faction, values[faction]]] : [],
        ),
    );
}

/** Recommendations compare the two variants at the same current level and in the same recorded population. */
export function resolveCrewSynergies(
    ids: readonly number[],
    catalog: PremiumCatalog,
    variants: CrewSynergyVariants = {},
    library?: PremiumLibrary | null,
    history?: PremiumCrewHistory,
) {
    return CREW_SYNERGY_FACTIONS.map((faction) => {
        const count = [...new Set(ids)].filter((id) => catalog.units[id]?.faction === faction).length;
        const level = Math.min(3, Math.floor(count / 2));
        const matches = (row: PremiumRow) =>
            row.ids.length === 3 &&
            row.ids[0] === factionCode[faction] &&
            row.ids[2] === level &&
            [1, 2].includes(row.ids[1]);
        const group =
            history?.synergiesByFaction?.find((item) => item.faction === faction && item.level === level) ??
            history?.synergies;
        const local = (group?.rows ?? library?.synergies ?? []).filter(matches);
        const broad = (library?.synergies ?? []).filter(matches);
        // Broaden only for better support coverage, never because another population has a higher score.
        const broader =
            !!history &&
            rankPremiumRows(broad, CREW_HISTORY_MINIMUM).length > rankPremiumRows(local, CREW_HISTORY_MINIMUM).length;
        const observed = broader ? broad : local;
        const contextUnits = broader ? [] : (group?.contextUnits ?? []);
        const opponentUnits = broader ? [] : (group?.opponentUnits ?? []);
        const recommended = rankPremiumRows(observed, CREW_HISTORY_MINIMUM)[0];
        const variant = variants[faction] ?? recommended?.ids[1] ?? DEFAULT_SYNERGY_VARIANTS[faction];
        return {
            faction,
            count,
            level,
            variant: variant as 1 | 2,
            power: level ? SynergyKeysToPower[`${faction}:${variant}:${level}`] : [],
            recommendedVariant: recommended?.ids[1] as 1 | 2 | undefined,
            rows: observed,
            contextUnits,
            contextNames: contextUnits.map((id) => catalog.units[id].name),
            opponentUnits,
            opponentNames: opponentUnits.map((id) => catalog.units[id].name),
        };
    });
}
export type CrewResolvedSynergies = ReturnType<typeof resolveCrewSynergies>;

export function crewSynergyEffects(synergies: CrewResolvedSynergies) {
    const power = (faction: CrewSynergyFaction, variant: 1 | 2, index = 0) =>
        synergies.find((item) => item.faction === faction && item.variant === variant)?.power[index] ?? 0;
    return {
        supply: power("Life", 1),
        morale: power("Life", 2),
        luck: power("Life", 2, 1),
        movement: power("Chaos", 1),
        breakChance: power("Chaos", 2),
        auraRange: power("Might", 1),
        abilityPower: power("Might", 2),
        extraStacks: power("Nature", 1),
        flyingArmor: power("Nature", 2),
    };
}

/** Use the production support/decoy split planner with native creature and spell descriptors. */
export function crewSynergySplitPlans(
    ids: readonly number[],
    catalog: PremiumCatalog,
    synergies: CrewResolvedSynergies,
) {
    const effects = crewSynergyEffects(synergies);
    if (!effects.extraStacks) return [];
    const units = ids.map((id) => {
        const item = catalog.units[id],
            kit = item.kit!,
            info = creatureInfo(id)!;
        const name = premiumEnglishName(item);
        const native = getCreatureConfig(2, item.faction, name, "", kit.amount);
        return tacticalSplitUnitFromUnit({
            getId: () => String(id),
            getName: () => name,
            getAmountAlive: () => kit.amount,
            getLevel: () => item.level,
            isSmallSize: () => kit.width === 1 && kit.height === 1,
            isSummoned: () => false,
            getAttackType: () => native.attack_type,
            getSteps: () => kit.steps + (info.melee ? effects.movement : 0),
            getMaxHp: () => kit.hp,
            getAbilities: () =>
                native.abilities.map((name, index) => ({
                    getName: () => name,
                    getAuraEffectName: () => (native.abilities_auras[index] ? name : undefined),
                })),
            getSpells: () =>
                native.spells.map((entry) => {
                    const [faction, name, amount] = entry.split(":");
                    const spell = getSpellConfig(faction || "System", name);
                    return {
                        isRemaining: () => amount === undefined || Number(amount) > 0,
                        isBuff: () => spell.is_buff,
                        getMinimalCasterStackPower: () => spell.minimal_caster_stack_power,
                        getPowerType: () => spell.power_type,
                        getSpellTargetType: () => spell.spell_target_type,
                    };
                }),
        });
    });
    return planA19SupportSplits(units, 6 + effects.extraStacks);
}

export const crewSynergyVariantName = (faction: CrewSynergyFaction, variant: 1 | 2, lang: Language) =>
    byLanguage(lang, {
        en: {
            Life: ["More creatures", "Morale & luck"],
            Nature: ["Extra stacks", "Flying armor"],
            Chaos: ["Movement", "Break on attack"],
            Might: ["Aura reach", "Ability power"],
        },
        ru: {
            Life: ["Численность", "Мораль и удача"],
            Nature: ["Дополнительные отряды", "Броня летающих"],
            Chaos: ["Передвижение", "Разлом при атаке"],
            Might: ["Радиус аур", "Сила способностей"],
        },
        zh: {
            Life: ["兵力", "士气与幸运"],
            Nature: ["额外部队", "飞行护甲"],
            Chaos: ["移动", "攻击附带破势"],
            Might: ["光环范围", "技能强度"],
        },
    })[faction][variant - 1];

export function crewSynergyEvidenceNote(row?: PremiumRow) {
    return row
        ? `${(row.score * 100).toFixed(1)}% · n=${row.families} · 95%: ${(row.interval[0] * 100).toFixed(1)}%–${(row.interval[1] * 100).toFixed(1)}%`
        : "";
}

/** Three dots, one per synergy level; the filled ones are the level reached. */
function crewSynergyLevelDots(level: number, label: string) {
    const dots = [1, 2, 3].map((step) => `<i${step <= level ? ' class="on"' : ""}></i>`).join("");
    return `<span class="premium-crew-synergy-dots" role="img" aria-label="${e(label)}" title="${e(label)}">${dots}</span>`;
}

export function renderCrewSynergyChoices(own: CrewResolvedSynergies, enemy: CrewResolvedSynergies, lang: Language) {
    const t = premiumText(lang);
    const names = Object.fromEntries(
        CREW_SYNERGY_FACTIONS.map((faction) => [faction, localizedFactionName(lang, faction)]),
    ) as Record<CrewSynergyFaction, string>;
    const list = (items: readonly string[]) => items.join(lang === "zh" ? "、" : ", ");
    return (
        `<div class="premium-crew-synergy-heading"><h3>${t("Match synergies", "Синергии матча", "对局羁绊")}</h3><button type="button" class="premium-text-button" data-crew-synergies-recommended>${t("Use recommendations", "По рекомендациям", "使用推荐")}</button></div><p class="premium-fine">${t("Applies to both armies. Recommendations update with the enemy; change any bonus. Ranked rolls one shared variant per faction.", "Действует для обеих армий. Советы обновляются при смене врага; любой бонус можно изменить. В рейтинге вариант общий и случайный.", "对双方军队都生效。推荐会随敌方变化而更新，你可以更改任意加成。排位赛中每个阵营会随机出一种双方共用的类型。")}</p>` +
        own
            .map((item) => {
                const opponent = enemy.find((other) => other.faction === item.faction)!;
                const next = Math.min(6, (item.level + 1) * 2);
                return `<section class="premium-crew-synergy-choice"><header><div class="premium-crew-synergy-title"><strong>${names[item.faction]}</strong>${crewSynergyLevelDots(item.level, t(`Your ${names[item.faction]} level: ${item.level} of 3`, `Ваш уровень (${names[item.faction]}): ${item.level} из 3`, `我方${names[item.faction]}等级：${item.level}/3`))}</div><div class="premium-crew-synergy-enemy"><small>${t("Enemy", "Враг", "敌方")}</small>${crewSynergyLevelDots(opponent.level, t(`Enemy ${names[item.faction]} level: ${opponent.level} of 3`, `Уровень врага (${names[item.faction]}): ${opponent.level} из 3`, `敌方${names[item.faction]}等级：${opponent.level}/3`))}</div></header><div role="group" aria-label="${e(names[item.faction])}">${(
                    [1, 2] as const
                )
                    .map((variant) => {
                        const row = item.rows.find((row) => row.ids[1] === variant);
                        const ownPower = item.level
                            ? SynergyKeysToPower[`${item.faction}:${variant}:${item.level}`]
                            : [];
                        const enemyPower = opponent.level
                            ? SynergyKeysToPower[`${item.faction}:${variant}:${opponent.level}`]
                            : [];
                        const effect = item.level
                            ? premiumCrewSynergyEffect(item.faction, variant, ownPower, lang)
                            : crewSynergyVariantName(item.faction, variant, lang);
                        const ownEffect = item.level
                            ? premiumCrewSynergyEffect(item.faction, variant, ownPower, lang)
                            : t("inactive", "не активна", "未激活");
                        const enemyEffect = opponent.level
                            ? premiumCrewSynergyEffect(item.faction, variant, enemyPower, lang)
                            : t("inactive", "не активна", "未激活");
                        const detail = [
                            item.contextNames.length
                                ? t(
                                      `Armies with ${list(item.contextNames)}`,
                                      `Армии с ${list(item.contextNames)}`,
                                      `包含${list(item.contextNames)}的军队`,
                                  )
                                : t(
                                      "All armies in the selected dataset and filters",
                                      "Все армии в выбранном наборе и фильтрах",
                                      "所选数据集与筛选条件下的全部军队",
                                  ),
                            item.opponentNames.length
                                ? t(
                                      `Facing ${list(item.opponentNames)}`,
                                      `Против ${list(item.opponentNames)}`,
                                      `对阵${list(item.opponentNames)}`,
                                  )
                                : "",
                            t(`Your crew: ${ownEffect}`, `Ваша армия: ${ownEffect}`, `我方阵容：${ownEffect}`),
                            t(`Enemy: ${enemyEffect}`, `Враг: ${enemyEffect}`, `敌方：${enemyEffect}`),
                            crewSynergyEvidenceNote(row),
                            t(
                                "Recorded whole-army association, not an isolated bonus comparison. Overlapping intervals remain uncertain.",
                                "Историческая связь с результатом всей армии, а не изолированное сравнение бонусов. Пересекающиеся интервалы не определяют победителя.",
                                "这是整支军队的记录关联，而非单独比较加成。区间重叠时结果仍不确定。",
                            ),
                        ]
                            .filter(Boolean)
                            .join(" · ");
                        return `<button type="button" data-crew-synergy="${item.faction}" data-crew-synergy-variant="${variant}" aria-pressed="${item.variant === variant}" data-premium-help="${e(detail)}" data-premium-help-title="${e(names[item.faction])}"><img class="premium-crew-synergy-icon" src="${synergyIcons[`${item.faction}:${variant}`]}" width="40" height="40" alt="" loading="lazy" decoding="async"/><span>${e(effect)}${item.recommendedVariant === variant ? `<em>${t("Recommended", "Рекомендуется", "推荐")}</em>` : ""}</span><small>${row ? `${pct(row.score)} · n=${row.families}${row.families < 50 ? ` · ${t("Small sample", "Малая выборка", "样本较少")}` : ""}` : item.level ? t("No recorded games", "Нет записанных боёв", "暂无记录的战斗") : t("Not active for your crew", "В вашей армии не активна", "你的阵容未激活")}</small></button>`;
                    })
                    .join(
                        "",
                    )}</div>${item.count && item.level < 3 ? `<button type="button" class="premium-text-button premium-crew-faction-pick" data-crew-faction="${item.faction}">${t(`${next - item.count} more for L${item.level + 1} · pick next`, `Ещё ${next - item.count} до уровня ${item.level + 1} · выбрать`, `再选${next - item.count}个可达${item.level + 1}级 · 去选择`)} →</button>` : ""}</section>`;
            })
            .join("")
    );
}

export function premiumCrewSynergyEffect(faction: string, variant: number, power: number[], lang: Language): string {
    const t = premiumText(lang);
    const effects: Record<string, string[]> = {
        Life: [
            t(`+${power[0]}% supply`, `+${power[0]}% к запасу`, `兵力+${power[0]}%`),
            t(
                `+${power[0]} morale, +${power[1]} luck`,
                `+${power[0]} к морали, +${power[1]} к удаче`,
                `士气+${power[0]}，幸运+${power[1]}`,
            ),
        ],
        Nature: [
            t(`+${power[0]} board stacks`, `+${power[0]} {отряд|отряда|отрядов} на поле`, `上场单位+${power[0]}`),
            t(`+${power[0]}% flying armor`, `+${power[0]}% к броне летающих`, `飞行护甲+${power[0]}%`),
        ],
        Chaos: [
            t(`+${power[0]} movement`, `+${power[0]} к передвижению`, `移动+${power[0]}`),
            t(`${power[0]}% Break on attack`, `Разлом при атаке: ${power[0]}%`, `攻击时${power[0]}%几率破势`),
        ],
        Might: [
            t(`+${power[0]} aura range`, `+${power[0]} к радиусу аур`, `光环范围+${power[0]}`),
            t(`+${power[0]}% ability power`, `+${power[0]}% к силе способностей`, `技能强度+${power[0]}%`),
        ],
    };
    return effects[faction]?.[variant - 1] ?? "";
}
