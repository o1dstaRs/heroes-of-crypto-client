import { SynergyKeysToPower } from "@heroesofcrypto/common/src/synergies/synergy_properties";
import {
    CREW_LEVELS,
    premiumCrewArtifactBenefit,
    premiumCrewSlots,
    premiumCrewSynergies,
    premiumCrewSynergyEffect,
} from "./premium-crew";
import { rankPremiumCrewPicks } from "./premium-crew-picks";
import type { PremiumCrewHistory } from "./premium-crew-history";
import { localizedFactionName } from "./localization";
import {
    escapePremiumHtml as e,
    premiumKnowledgeHref,
    premiumLevelShort,
    premiumPercent as pct,
    premiumText,
    rankPremiumRows,
    type PremiumCatalog,
    type PremiumLibrary,
    type PremiumRow,
} from "./premium-library";
import { portraitMarkup } from "./portrait";
import { resolveCrewSynergies, type CrewSynergyVariants } from "./premium-crew-synergies";
import { synergyIcons } from "./synergy-icons";
import type { Language } from "./site-data";

export const CREW_RECOMMENDATION_CATEGORIES = ["units", "pairs", "triples", "artifacts", "synergies"] as const;
export type CrewRecommendationCategory = (typeof CREW_RECOMMENDATION_CATEGORIES)[number];
type Lang = Language;

/** Reserve every requested unit before choosing replacements, keeping the rest of the six draft slots. */
export function premiumCrewComboDraft(
    own: readonly number[],
    picks: readonly number[],
    catalog: PremiumCatalog,
    activeSlot = 0,
) {
    if (
        !picks.length ||
        picks.length > 3 ||
        new Set(picks).size !== picks.length ||
        picks.some((id) => !Number.isSafeInteger(id) || !catalog.units[id]?.kit?.amount)
    )
        return;
    for (const level of CREW_LEVELS)
        if (
            picks.filter((id) => catalog.units[id].level === level).length >
            CREW_LEVELS.filter((value) => value === level).length
        )
            return;
    const slots = premiumCrewSlots(own, catalog);
    const replaced: number[] = [];
    for (const id of picks) {
        if (slots.includes(id)) continue;
        const legal = CREW_LEVELS.flatMap((level, index) =>
            level === catalog.units[id].level && !picks.includes(slots[index]!) ? [index] : [],
        );
        const slot =
            legal.find((index) => slots[index] === undefined) ?? (legal.includes(activeSlot) ? activeSlot : legal[0]);
        if (slot === undefined) return;
        if (slots[slot] !== undefined) replaced.push(slots[slot]!);
        slots[slot] = id;
    }
    return { ids: slots.filter((id): id is number => id !== undefined), replaced };
}

export function premiumCrewComboRecommendations(
    own: readonly number[],
    arity: 2 | 3,
    catalog: PremiumCatalog,
    library: PremiumLibrary | null | undefined,
    minimum: number,
    activeSlot = 0,
) {
    const ranked = rankPremiumRows((arity === 2 ? library?.pairs : library?.triples) ?? [], minimum).filter(
        (row) =>
            row.ids.length === arity &&
            !row.ids.every((id) => own.includes(id)) &&
            premiumCrewComboDraft(own, row.ids, catalog, activeSlot),
    );
    const connected = ranked.filter((row) => row.ids.some((id) => own.includes(id)));
    const changes = new Set<string>();
    const rows = (connected.length ? connected : ranked)
        .filter((row) => {
            const draft = premiumCrewComboDraft(own, row.ids, catalog, activeSlot)!;
            const key = [...draft.ids].sort((a, b) => a - b).join(",");
            if (changes.has(key)) return false;
            changes.add(key);
            return true;
        })
        .slice(0, 3);
    return { withCrew: connected.length > 0, rows };
}

const factions: Record<number, string> = { 1: "Chaos", 2: "Might", 3: "Nature", 4: "Life" };

export function premiumCrewSynergyRecommendations(
    own: readonly number[],
    catalog: PremiumCatalog,
    rows: PremiumRow[],
    minimum: number,
) {
    const current = premiumCrewSynergies(own, catalog);
    return rankPremiumRows(rows, minimum)
        .flatMap((row) => {
            const [code, variant, level] = row.ids;
            const faction = factions[code];
            if (!faction || ![1, 2].includes(variant) || ![1, 2, 3].includes(level)) return [];
            const count = current.find((item) => item.faction === faction)?.count ?? 0;
            const currentLevel = current.find((item) => item.faction === faction)?.level ?? 0;
            if (level < currentLevel || level > currentLevel + 1) return [];
            const capacity = [1, 2, 3, 4].reduce(
                (sum, unitLevel) =>
                    sum +
                    Math.min(
                        CREW_LEVELS.filter((value) => value === unitLevel).length,
                        Object.values(catalog.units).filter(
                            (unit) => unit.kit?.amount && unit.level === unitLevel && unit.faction === faction,
                        ).length,
                    ),
                0,
            );
            if (level * 2 > capacity) return [];
            return [
                {
                    row,
                    faction,
                    variant,
                    level,
                    count,
                    needed: Math.max(0, level * 2 - count),
                    power: SynergyKeysToPower[`${faction}:${variant}:${level}`] ?? [],
                },
            ];
        })
        .slice(0, 3);
}

export function renderPremiumCrewRecommendations(
    own: readonly number[],
    activeSlot: number,
    category: CrewRecommendationCategory,
    catalog: PremiumCatalog,
    library: PremiumLibrary | null | undefined,
    lang: Lang,
    minimum = 50,
    history?: PremiumCrewHistory,
    equipped?: readonly number[],
    synergyVariants?: CrewSynergyVariants,
) {
    const t = premiumText(lang);
    const list = (names: readonly string[]) => names.join(lang === "zh" ? "、" : ", ");
    const unitList = (ids: readonly number[]) => list(ids.map((id) => catalog.units[id].name));
    const labels = {
        units: t("Units", "Отряды", "单位"),
        pairs: t("Pairs", "Пары", "两单位"),
        triples: t("Trios", "Тройки", "三单位"),
        artifacts: t("Artifacts", "Артефакты", "神器"),
        synergies: t("Synergies", "Синергии", "羁绊"),
    };
    const reference = (item: PremiumCatalog["units"][string]) =>
        `<a class="premium-pick-portrait" href="${premiumKnowledgeHref(lang, e(item.anchor))}" aria-label="${e(item.name)}">${portraitMarkup(item.slug, item.name, { className: "premium-portrait", eager: true })}</a>`;
    const stats = (row: PremiumRow) =>
        `<span class="premium-pick-score" data-premium-help="${e(t(`Observed army score. ${row.families} independent battle pairs. 95% interval ${pct(row.interval[0])}–${pct(row.interval[1])}. This is not a win forecast against your enemy.`, `Результат армий в ${row.families} {независимой паре|независимых парах|независимых парах} боёв. 95% интервал ${pct(row.interval[0])}–${pct(row.interval[1])}. Это не прогноз против выбранного врага.`, `观测到的军队得分，来自${row.families}组独立对战。95%置信区间 ${pct(row.interval[0])}–${pct(row.interval[1])}。这并不是对阵你的敌人时的胜率预测。`))}" tabindex="0"><strong>${pct(row.score)}</strong><small>n=${row.families}</small>${row.families < 50 ? `<small class="premium-pick-small-sample">${t("Small sample", "Малая выборка", "样本较少")}</small>` : ""}</span>`;
    const population = (ids: number[]) =>
        ids.length
            ? t(`With ${unitList(ids)}`, `В армии: ${unitList(ids)}`, `搭配${unitList(ids)}`)
            : t(
                  "All armies in the selected data and filters",
                  "Все армии в выбранном наборе и фильтрах",
                  "所选数据与筛选条件下的全部军队",
              );
    const comboCard = (row: PremiumRow, arity: 1 | 2 | 3) => {
        const draft = premiumCrewComboDraft(own, row.ids, catalog, activeSlot)!;
        const selected = row.ids.every((id) => own.includes(id));
        const names = row.ids.map((id) => catalog.units[id].name).join(" + ");
        const change = draft.replaced.length
            ? t(
                  `Replaces ${unitList(draft.replaced)}`,
                  `Заменит ${unitList(draft.replaced)}`,
                  `替换${unitList(draft.replaced)}`,
              )
            : selected
              ? t("Already in your crew", "Уже в вашей армии", "已在你的阵容中")
              : t("Fills open slots", "Заполнит свободные слоты", "填补空余栏位");
        return `<article class="premium-pick"><div class="premium-pick-icons">${row.ids.map((id) => reference(catalog.units[id])).join("")}</div>${stats(row)}<strong class="premium-pick-name">${e(names)}</strong><p>${e(change)}</p><button type="button" class="premium-text-button" data-crew-combo="${row.ids.join(",")}" ${selected ? "disabled" : ""} aria-label="${e(`${names} · ${change}`)}">${selected ? t("In crew", "В армии", "已在阵容") : arity === 1 ? t("Pick unit", "Выбрать отряд", "选择单位") : arity === 2 ? t("Use pair", "Выбрать пару", "选择组合") : t("Use trio", "Выбрать тройку", "选择三单位组合")} ${selected ? "✓" : "→"}</button></article>`;
    };
    let cards = "",
        scope = "",
        seeAll = "#premium-units";
    if (category === "units") {
        const picks = rankPremiumCrewPicks(own, activeSlot, catalog, library, lang, history).filter(
            (pick) => !pick.selected && pick.evidence,
        );
        const rows = rankPremiumRows(
            picks.map((pick) => pick.evidence!),
            minimum,
        ).slice(0, 3);
        cards = rows.map((row) => comboCard(row, 1)).join("");
        const level = CREW_LEVELS[activeSlot];
        scope = `${t(`Level ${level}`, `Уровень ${level}`, `${level}级`)} · ${population(history?.slots[activeSlot]?.contextUnits ?? [])}`;
    } else if (category === "pairs" || category === "triples") {
        const arity = category === "pairs" ? 2 : 3;
        const choices = premiumCrewComboRecommendations(own, arity, catalog, library, minimum, activeSlot);
        cards = choices.rows.map((row) => comboCard(row, arity)).join("");
        scope = choices.withCrew
            ? t(
                  "Recorded combinations with at least one of your picks",
                  "Записанные сочетания хотя бы с одним вашим отрядом",
                  "至少包含一个你已选单位的记录组合",
              )
            : population([]);
        seeAll = "#premium-combos";
    } else if (category === "artifacts") {
        cards = ([1, 2] as const)
            .map((tier) => {
                const group = history?.artifacts.find((item) => item.tier === tier);
                const rows = rankPremiumRows(
                    group?.rows ?? (tier === 1 ? library?.artifactsTier1 : library?.artifactsTier2) ?? [],
                    minimum,
                )
                    .filter(
                        (row) =>
                            catalog.artifacts[`${tier}:${row.ids[0]}`] &&
                            premiumCrewArtifactBenefit(catalog.artifacts[`${tier}:${row.ids[0]}`].slug, own, lang).names
                                .length,
                    )
                    .slice(0, 3);
                return `<div class="premium-pick-tier"><h4>${t(`Tier ${tier}`, `Уровень ${tier}`, `${tier}阶`)}</h4>${
                    rows
                        .map((row) => {
                            const id = row.ids[0],
                                item = catalog.artifacts[`${tier}:${id}`],
                                selected = equipped?.[tier - 1] === id;
                            return `<article class="premium-pick premium-pick-artifact"><a class="premium-pick-artifact-icon" href="${premiumKnowledgeHref(lang, e(item.anchor))}"><img src="${e(item.icon)}" width="42" height="42" alt="${e(item.name)}"/></a>${stats(row)}<strong class="premium-pick-name">${e(item.name)}</strong><p>${e(premiumCrewArtifactBenefit(item.slug, own, lang).label)}</p><button type="button" class="premium-text-button" data-crew-artifact-tier="${tier}" data-crew-artifact="${id}" aria-pressed="${selected}">${selected ? t("Equipped ✓", "Выбран ✓", "已装备 ✓") : t("Equip", "Выбрать", "装备")} </button></article>`;
                        })
                        .join("") ||
                    `<p class="premium-fine">${t("No supported choices", "Недостаточно данных", "没有足够数据支持的选择")}</p>`
                }<p class="premium-pick-population">${e(population(group?.contextUnits ?? []) + (group?.opponentUnits?.length ? t(` · vs ${unitList(group.opponentUnits)}`, ` · против ${unitList(group.opponentUnits)}`, ` · 对阵${unitList(group.opponentUnits)}`) : ""))}</p></div>`;
            })
            .join("");
        scope = t(
            "Applicable artifacts · one per tier · click to equip",
            "Подходящие артефакты · один на уровень · нажмите для выбора",
            "适用的神器 · 每阶一件 · 点击装备",
        );
        seeAll = "#premium-artifacts";
    } else {
        const group = history?.synergies;
        const current = resolveCrewSynergies(own, catalog, synergyVariants, library, history);
        const rows = [
            ...(group?.rows ?? library?.synergies ?? []).filter(
                (row) => !current.some((item) => item.faction === factions[row.ids[0]] && item.level === row.ids[2]),
            ),
            ...current.flatMap((item) => item.rows),
        ];
        cards = premiumCrewSynergyRecommendations(own, catalog, rows, minimum)
            .map(({ row, faction, variant, level, count, needed, power }) => {
                const name = localizedFactionName(lang, faction);
                const effect = premiumCrewSynergyEffect(faction, variant, power, lang);
                const context = current.find((item) => item.faction === faction && item.level === level);
                const choiceScope =
                    population(context?.contextUnits ?? group?.contextUnits ?? []) +
                    (context?.opponentNames.length
                        ? t(
                              ` · vs ${list(context.opponentNames)}`,
                              ` · против ${list(context.opponentNames)}`,
                              ` · 对阵${list(context.opponentNames)}`,
                          )
                        : "");
                return `<article class="premium-pick"><a class="premium-pick-artifact-icon" href="${premiumKnowledgeHref(lang, "rule-synergies")}"><img src="${synergyIcons[`${faction}:${variant}`]}" width="42" height="42" alt="${e(`${name}: ${effect}`)}" loading="lazy" decoding="async"/></a>${stats(row)}<strong class="premium-pick-name">${e(name)} · ${premiumLevelShort(lang, level)} · ${t(`Variant ${variant}`, `Вариант ${variant}`, `类型${variant}`)}</strong><p>${e(effect)}</p><small>${needed ? e(t(`${count} picked · ${needed} more needed`, `Выбрано ${count} · нужно ещё ${needed}`, `已选${count}个 · 还需${needed}个`)) : t("Active faction level", "Уровень фракции активен", "阵营等级已激活")}</small><button type="button" class="premium-text-button" data-crew-synergy="${faction}" data-crew-synergy-variant="${variant}" aria-pressed="${synergyVariants?.[faction as keyof CrewSynergyVariants] === variant}">${synergyVariants?.[faction as keyof CrewSynergyVariants] === variant ? t("Selected variant ✓", "Вариант выбран ✓", "已选类型 ✓") : t("Preview variant", "Выбрать вариант", "预览此类型")}</button>${needed ? `<button type="button" class="premium-text-button" data-crew-faction="${faction}">${e(t(`Choose ${faction} units`, `Выбрать отряды: ${name}`, `选择${name}单位`))} →</button>` : `<span class="premium-pick-active">${t("Level active", "Уровень активен", "等级已激活")}</span>`}<small class="premium-pick-population">${e(choiceScope)}</small></article>`;
            })
            .join("");
        scope = t(
            "Active bonuses and next faction levels · One variant is rolled per faction",
            "Текущие бонусы и следующие уровни фракций · В матче выпадает один вариант каждой фракции",
            "当前加成与下一阵营等级 · 每个阵营随机出现一种类型",
        );
        seeAll = "#premium-synergies";
    }
    return `<header class="premium-picks-heading"><h3>${t("Best next picks", "Что выбрать дальше", "推荐的下一步选择")}</h3><a href="${seeAll}">${t("All results", "Все результаты", "全部结果")} →</a></header><div class="premium-picks-tabs" role="group" aria-label="${t("Pick suggestions", "Рекомендации для выбора", "选择建议")}">${CREW_RECOMMENDATION_CATEGORIES.map((key) => `<button type="button" data-crew-recommendation="${key}" aria-pressed="${category === key}">${labels[key]}</button>`).join("")}</div><p class="premium-picks-scope">${e(scope)}</p><div class="premium-picks-results${category === "artifacts" ? " premium-picks-artifacts" : ""}">${cards || `<p class="premium-fine">${t(`No choices meet ${minimum}+ battle pairs for these picks and filters.`, `Нет подходящих вариантов с ${minimum}+ парами боёв для этих отрядов и фильтров.`, `在当前选择和筛选条件下，没有达到${minimum}+组对战的选项。`)}</p>${library && minimum > 1 ? `<button type="button" class="premium-text-button" data-crew-recommendation-minimum="${minimum === 50 ? 20 : 1}">${t(`Compare ${minimum === 50 ? 20 : 1}+ battle pairs instead`, `Сравнить от ${minimum === 50 ? 20 : 1} {пары|пар|пар} боёв`, `改为比较${minimum === 50 ? 20 : 1}+组对战`)} →</button>` : ""}`}</div><p class="premium-picks-footnote">${t("Observed army scores · cautious ranking · hover or tap a score for its range", "Результаты записанных армий · ранжирование с учётом неопределённости · интервал — при наведении или касании", "观测的军队得分 · 保守排序 · 悬停或轻触得分查看区间")}</p>`;
}
