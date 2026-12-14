import { byLanguage, localizedFactionName } from "./localization";
import { portraitMarkup } from "./portrait";
import { premiumGuides } from "./premium-copy";
import { premiumCrewShell } from "./premium-crew";
import { CREW_UPGRADE_KINDS, crewUpgradeName } from "./premium-crew-upgrades";
import { renderPremiumInsights, renderPremiumMatchups } from "./premium-insights";
import {
    escapePremiumHtml as e,
    premiumCount,
    premiumEnglishName,
    premiumKnowledgeHref,
    premiumLevelShort,
    premiumPercent as pct,
    premiumPlanLevels,
    premiumText,
    premiumTierShort,
    rankPremiumRows,
    type PremiumCatalog,
    type PremiumLibraryResponse,
    type PremiumRow,
} from "./premium-library";
import type { Language } from "./site-data";

export interface PremiumView {
    lang: Language;
    minimum: number;
    search: string;
    level: string;
    sort: string;
    combo: "pairs" | "triples";
    tier: 1 | 2;
    matchupUnit?: number;
}
const translate = (view: PremiumView) => premiumText(view.lang);
const title = (number: string, heading: string, subtitle: string) =>
    `<header class="premium-section-heading"><span>${number}</span><div><h2>${heading}</h2><p>${subtitle}</p></div></header>`;
const empty = (text: string) => `<p class="premium-empty">${text}</p>`;

const unit = (catalog: PremiumCatalog, id: number) =>
    catalog.units[id] ?? {
        name: `#${id}`,
        slug: "unknown_creature",
        faction: "",
        level: 0,
        anchor: "unit-unknown-creature",
    };
const unitName = (catalog: PremiumCatalog, row: PremiumRow) => row.ids.map((id) => unit(catalog, id).name).join(" + ");
const portraits = (catalog: PremiumCatalog, row: PremiumRow) =>
    `<span class="premium-portraits">${row.ids
        .map((id) => {
            const item = unit(catalog, id);
            return portraitMarkup(item.slug, item.name, { className: "premium-portrait", title: item.name });
        })
        .join("")}</span>`;
const interval = (row: PremiumRow, view: PremiumView) => {
    const [score, low, high] = [pct(row.score), pct(row.interval[0]), pct(row.interval[1])];
    const label = translate(view)(
        `${score}; 95% interval ${low}–${high}`,
        `${score}; 95% интервал ${low}–${high}`,
        `${score}；95%置信区间 ${low}–${high}`,
    );
    return `<svg class="premium-interval" viewBox="0 0 200 24" role="img" aria-label="${e(label)}"><title>${e(label)}</title><path class="interval-track" d="M6 12H194"/><path class="interval-reference" d="M100 3V21"/><path class="interval-range" d="M${6 + row.interval[0] * 188} 12H${6 + row.interval[1] * 188}"/><circle cx="${6 + row.score * 188}" cy="12" r="4"/></svg>`;
};
/** "250 battle pairs": independent seat-paired families. */
const battlePairs = (families: number, view: PremiumView) => {
    const n = premiumCount(view.lang, families);
    return translate(view)(`${n} battle pairs`, `${n} {пара боёв|пары боёв|пар боёв}`, `${n}组对战`);
};
const support = (row: PremiumRow, view: PremiumView) =>
    `${battlePairs(row.families, view)}${row.families < 50 ? ` · ${translate(view)("limited", "мало данных", "数据有限")}` : ""}`;
/** "40.0% army share": how often sampled armies included it. */
const armyShare = (share: number, view: PremiumView) =>
    translate(view)(`${pct(share)} army share`, `доля армий ${pct(share)}`, `出场率${pct(share)}`);
const kb = (view: PremiumView, hash: string) => premiumKnowledgeHref(view.lang, hash);
const mapNames = (view: PremiumView): Record<number, string> => {
    const t = translate(view);
    return {
        1: t("Normal", "Обычная", "普通"),
        3: t("Lava Center", "Огненная яма", "火坑"),
        4: t("Block Center", "Бочки", "木桶"),
    };
};

/**
 * Phones show the first rows of a long list; this button, shown only there, opens the rest. premium-mobile.ts keeps
 * the open state across re-renders and the stylesheet does the hiding, so desktop layouts are unchanged.
 */
function phoneMore(key: string, view: PremiumView): string {
    const t = translate(view);
    return `<button type="button" class="premium-text-button premium-phone-more" data-phone-fold-toggle="${key}" aria-expanded="false"><span class="premium-phone-more-closed">${t("Show all", "Показать все", "显示全部")}</span><span class="premium-phone-more-open">${t("Show fewer", "Свернуть", "收起")}</span></button>`;
}
export function renderPremiumUnits(rows: PremiumRow[], catalog: PremiumCatalog, view: PremiumView): string {
    const t = translate(view);
    const visible = rankPremiumRows(rows, view.minimum, view.sort).filter((row) => {
        const item = unit(catalog, row.ids[0]);
        return (
            (!view.level || String(item.level) === view.level) &&
            `${item.name} ${premiumEnglishName(item)} ${item.faction} ${localizedFactionName(view.lang, item.faction)}`
                .toLowerCase()
                .includes(view.search.trim().toLowerCase())
        );
    });
    if (!visible.length)
        return empty(
            t(
                "No units match these filters. Try another level, search or minimum sample size.",
                "Нет отрядов, подходящих под эти фильтры. Измените уровень, поиск или минимальную выборку.",
                "没有符合筛选条件的单位。请尝试其他等级、搜索词或最小样本量。",
            ),
        );
    const units = visible.map((row, index) => {
        const item = unit(catalog, row.ids[0]);
        const href = kb(view, e(item.anchor));
        const identity = `${portraits(catalog, row)}<span><strong>${e(item.name)}</strong><small>${e(localizedFactionName(view.lang, item.faction))} · ${premiumLevelShort(view.lang, item.level)}</small></span>`;
        const score = pct(row.score);
        const bounds = `${pct(row.interval[0])}–${pct(row.interval[1])}`;
        const frequency = pct(row.frequency);
        const families = premiumCount(view.lang, row.families);
        const limited =
            row.families < 50
                ? `<small class="premium-limited">${t("Limited", "Мало данных", "数据有限")}</small>`
                : "";
        return {
            table: `<tr><td class="premium-rank">${String(index + 1).padStart(2, "0")}</td><td><a class="premium-unit-cell" href="${href}">${identity}</a></td><td class="premium-score">${score}</td><td>${interval(row, view)}<small>${bounds}</small></td><td>${frequency}</td><td>${families}${limited}</td></tr>`,
            compact: `<li><details class="premium-unit-details"><summary>
                <span class="premium-unit-cell">${identity}</span>
                <span class="premium-unit-result"><span class="sr-only">${t("Battle score", "Результат боёв", "战斗得分")} </span><strong class="premium-score">${score}</strong><small>${battlePairs(row.families, view)}</small>${limited}</span>
            </summary><dl>
                <div><dt>${t("95% interval", "95% интервал", "95%置信区间")}</dt><dd>${bounds}</dd></div>
                <div><dt>${t("Army share", "Доля армий", "出场率")}</dt><dd>${frequency}</dd></div>
            </dl><a class="premium-unit-guide" href="${href}">${t("Unit guide", "Описание отряда", "单位详情")} ↗</a></details></li>`,
        };
    });
    return `<div class="premium-table-scroll premium-unit-table"><table class="premium-table"><caption class="sr-only">${t("Unit outcomes in the selected snapshot and environment", "Результаты отрядов в выбранном снимке и типе армии", "所选快照与环境下的单位战绩")}</caption><thead><tr><th>#</th><th>${t("Unit / faction", "Отряд / фракция", "单位 / 阵营")}</th><th>${t("Battle score", "Результат боёв", "战斗得分")}</th><th>${t("95% interval", "95% интервал", "95%置信区间")}</th><th>${t("Army share", "Доля армий", "出场率")}</th><th>${t("Battle pairs", "Пары боёв", "对战组数")}</th></tr></thead><tbody>${units.map(({ table }) => table).join("")}</tbody></table></div><ul class="premium-unit-list" data-phone-fold="units" aria-label="${t("Unit rankings", "Рейтинг отрядов", "单位排行")}">${units.map(({ compact }) => compact).join("")}</ul>${phoneMore("units", view)}`;
}
function scatter(rows: PremiumRow[], catalog: PremiumCatalog, view: PremiumView): string {
    const t = translate(view);
    const visible = rankPremiumRows(rows, view.minimum);
    if (!visible.length)
        return empty(
            t(
                "No units meet the selected sample threshold.",
                "Нет отрядов с достаточной выборкой.",
                "没有单位达到所选的样本门槛。",
            ),
        );
    const max = Math.max(0.1, ...visible.map((row) => row.frequency)) * 1.12;
    return `<svg class="premium-scatter" viewBox="0 0 680 330" role="img" aria-label="${t("Army share versus observed score. Exact values are in the unit table below.", "Доля армий и наблюдаемый результат. Точные значения — в таблице отрядов ниже.", "出场率与观测得分的对比。确切数值见下方的单位表。")}"><title>${t("Army share versus observed score", "Доля армий и наблюдаемый результат", "出场率与观测得分")}</title>${[0, 0.25, 0.5, 0.75, 1].map((value) => `<path class="chart-grid" d="M58 ${278 - value * 232}H646"/><text x="46" y="${282 - value * 232}" text-anchor="end">${value * 100}%</text>`).join("")}${[0, 1, 2, 3, 4].map((step) => `<text x="${58 + step * 147}" y="300" text-anchor="middle">${pct((step / 4) * max)}</text>`).join("")}<text x="58" y="19" class="chart-label">${t("OBSERVED SCORE", "НАБЛЮДАЕМЫЙ РЕЗУЛЬТАТ", "观测得分")}</text><text x="646" y="324" text-anchor="end" class="chart-label">${t("SHARE OF SAMPLED ARMIES →", "ДОЛЯ АРМИЙ В ВЫБОРКЕ →", "样本军队中的占比 →")}</text>${visible.map((row, index) => `<a href="${kb(view, e(unit(catalog, row.ids[0]).anchor))}" aria-label="${e(unitName(catalog, row))}: ${pct(row.score)}; ${support(row, view)}; ${armyShare(row.frequency, view)}"><circle class="scatter-dot ${index < 3 ? "scatter-leader" : ""}" cx="${58 + (row.frequency / max) * 588}" cy="${278 - row.score * 232}" r="${index < 3 ? 6 : 4}"><title>${e(unitName(catalog, row))}: ${pct(row.score)} · ${support(row, view)} · ${armyShare(row.frequency, view)}</title></circle></a>`).join("")}</svg><div class="premium-chart-legend">${visible
        .slice(0, 3)
        .map((row) => `<span>● ${e(unitName(catalog, row))} <b>${pct(row.score)}</b></span>`)
        .join("")}</div>`;
}
function network(rows: PremiumRow[], catalog: PremiumCatalog, view: PremiumView): string {
    const t = translate(view);
    const pairs = rankPremiumRows(rows, view.minimum).slice(0, 12);
    const ids = [...new Set(pairs.flatMap((row) => row.ids))].slice(0, 8);
    if (ids.length < 2)
        return empty(
            t(
                "No supported connections at this sample threshold.",
                "При этом пороге выборки связей нет.",
                "在此样本门槛下没有可靠的关联。",
            ),
        );
    const positions = new Map(
        ids.map((id, index) => {
            const angle = (index / ids.length) * Math.PI * 2 - Math.PI / 2;
            return [id, { x: 280 + Math.cos(angle) * 175, y: 205 + Math.sin(angle) * 145 }];
        }),
    );
    return `<svg class="premium-network" viewBox="0 0 560 410" role="img" aria-label="${t("Observed unit pair network; detailed scores are listed beside the graph.", "Граф пар отрядов; точные значения приведены рядом.", "已观测的单位组合关系图；详细得分列在图旁。")}"><title>${t("Connections among leading observed pairs", "Связи среди ведущих наблюдаемых пар", "领先的已观测组合之间的关联")}</title>${pairs
        .filter((row) => row.ids.every((id) => positions.has(id)))
        .map((row) => {
            const a = positions.get(row.ids[0])!;
            const b = positions.get(row.ids[1])!;
            return `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke-width="${1 + row.frequency * 12}"><title>${e(unitName(catalog, row))}: ${pct(row.score)}, ${support(row, view)}</title></path>`;
        })
        .join("")}${ids
        .map((id) => {
            const pos = positions.get(id)!;
            const item = unit(catalog, id);
            return `<a href="${kb(view, e(item.anchor))}"><circle cx="${pos.x}" cy="${pos.y}" r="9"/><text x="${pos.x}" y="${pos.y + 25}" text-anchor="middle">${e(item.name)}</text></a>`;
        })
        .join("")}</svg>`;
}
export function renderPremiumCombos(data: PremiumLibraryResponse, catalog: PremiumCatalog, view: PremiumView): string {
    const t = translate(view);
    const rows = rankPremiumRows(data.library![view.combo], view.minimum).slice(0, 8);
    return rows.length
        ? rows
              .map(
                  (row) =>
                      `<article class="premium-combo-card">${portraits(catalog, row)}<div><h3>${e(unitName(catalog, row))}</h3><p>${support(row, view)}</p></div><div class="premium-combo-score"><strong>${pct(row.score)}</strong>${interval(row, view)}</div></article>`,
              )
              .join("")
        : empty(
              t(
                  "No combinations meet this threshold. Lower the minimum to inspect limited evidence, or choose another environment.",
                  "Нет комбинаций с достаточной выборкой. Снизьте порог, чтобы изучить ограниченные данные, или выберите другой тип армий.",
                  "没有组合达到此门槛。可降低最小值以查看有限的数据，或选择其他环境。",
              ),
          );
}
export function renderPremiumArtifacts(
    data: PremiumLibraryResponse,
    catalog: PremiumCatalog,
    view: PremiumView,
): string {
    const t = translate(view);
    const rows = rankPremiumRows(
        view.tier === 1 ? data.library!.artifactsTier1 : data.library!.artifactsTier2,
        view.minimum,
    );
    return rows.length
        ? rows
              .map((row) => {
                  const item = catalog.artifacts[`${view.tier}:${row.key}`];
                  return `<article class="premium-artifact-card"><div class="premium-artifact-title">${item ? `<img src="${e(item.icon)}" alt="" width="64" height="64" loading="lazy"/>` : ""}<div><small>${premiumTierShort(view.lang, view.tier)} · ${armyShare(row.frequency, view)}</small><h3>${item ? `<a href="${kb(view, e(item.anchor))}">${e(item.name)}</a>` : e(row.key)}</h3></div></div><p>${e(item?.description ?? "")}</p><div class="premium-artifact-evidence"><strong>${pct(row.score)}</strong><span>${support(row, view)}</span></div>${interval(row, view)}</article>`;
              })
              .join("")
        : empty(
              t(
                  "No artifacts meet this sample threshold.",
                  "Нет артефактов с достаточной выборкой.",
                  "没有神器达到此样本门槛。",
              ),
          );
}
/** Faction and bonus, with the bonus as the game names it. */
const synergyNames: Record<string, [faction: string, en: string, ru: string, zh: string]> = {
    "1:1": ["Chaos", "Movement", "Передвижение", "移动"],
    "1:2": ["Chaos", "Break on Attack", "Разлом при атаке", "攻击附带破势"],
    "2:1": ["Might", "Aura Range", "Радиус аур", "光环范围"],
    "2:2": ["Might", "Ability Power", "Сила способностей", "技能强度"],
    "3:1": ["Nature", "Board Units", "Отряды на поле", "上场单位"],
    "3:2": ["Nature", "Flying Armor", "Броня летающих", "飞行护甲"],
    "4:1": ["Life", "Supply", "Запас", "兵力"],
    "4:2": ["Life", "Morale & Luck", "Мораль и удача", "士气与幸运"],
};
export function renderPremiumDashboard(
    data: PremiumLibraryResponse,
    catalog: PremiumCatalog,
    view: PremiumView,
): string {
    const t = translate(view);
    const lib = data.library;
    if (!lib || !data.snapshot)
        return `<div class="premium-empty"><h2>${t("Battle statistics have not been published yet", "Статистика боёв пока не опубликована", "战斗统计尚未发布")}</h2><p>${t("Build your crew below, explore its artifacts and faction bonuses, or ask about game rules and strategy.", "Соберите армию ниже, изучите её артефакты и бонусы фракций или задайте вопросы о правилах и стратегии.", "你可以在下方组建阵容，查看它的神器与阵营加成，或就游戏规则和策略提问。")} <a href="#premium-search">${t("Ask Premium AI", "Спросить ИИ Премиума", "询问高级版 AI")} ↓</a></p></div>${premiumCrewShell(view.lang)}`;
    const snapshot = data.snapshots.find((item) => item.snapshotId === data.snapshot!.snapshotId) ?? data.snapshot;
    const plans = rankPremiumRows(lib.plans, view.minimum).slice(0, 8);
    return `${renderPremiumInsights(lib, catalog, view, snapshot)}
    ${premiumCrewShell(view.lang)}
    <section id="premium-insights" class="premium-section">${title("03", t("Pick rates & results", "Частота выбора и результаты", "出场率与战绩"), t("How often each unit appears, and how its armies perform.", "Как часто встречается отряд и как выступают армии с ним.", "每个单位的出场频率，以及包含它的军队表现如何。"))}<div class="premium-chart-panel">${scatter(lib.units, catalog, view)}</div></section>
    <section id="premium-matchups" class="premium-section"><div data-premium-matchups>${renderPremiumMatchups(lib, catalog, view)}</div></section>
    <section id="premium-units" class="premium-section">${title("05", t("Unit rankings", "Рейтинг отрядов", "单位排行"), t("Compare units within the same draft level. Scores are based on battles involving the entire army.", "Сравнивайте отряды одного уровня драфта. Результат отражает итог всей армии.", "在同一征召等级内比较单位。得分基于整支军队参与的战斗。"))}<div class="premium-unit-filters"><label class="premium-search"><span class="sr-only">${t("Search units", "Поиск отрядов", "搜索单位")}</span><input type="search" data-unit-search placeholder="${t("Search a unit or faction…", "Отряд или фракция…", "搜索单位或阵营…")}" value="${e(view.search)}" /></label><label><span class="sr-only">${t("Unit level", "Уровень отряда", "单位等级")}</span><select data-unit-level><option value="">${t("All levels", "Все уровни", "全部等级")}</option>${[1, 2, 3, 4].map((level) => `<option value="${level}" ${view.level === String(level) ? "selected" : ""}>${t(`Level ${level}`, `Уровень ${level}`, `${level}级`)}</option>`).join("")}</select></label><label><span class="sr-only">${t("Sort units", "Сортировка", "单位排序")}</span><select data-unit-sort>${[
        ["confidence", t("Conservative score", "Нижняя граница", "保守得分")],
        ["score", t("Battle score", "Результат боёв", "战斗得分")],
        ["frequency", t("Army share", "Доля армий", "出场率")],
    ]
        .map(([value, label]) => `<option value="${value}" ${view.sort === value ? "selected" : ""}>${label}</option>`)
        .join(
            "",
        )}</select></label></div><div data-premium-units>${renderPremiumUnits(lib.units, catalog, view)}</div><p class="premium-fine">${t("Whiskers show 95% family-level bounds. Dashed marker = 50%. Score counts a win as 1, a draw as ½, and a loss as 0.", "Усы — 95% границы по семействам. Пунктир — 50%. Победа = 1, ничья = ½, поражение = 0.", "误差线表示按对战组计算的95%区间，虚线为50%。得分按胜利计1、平局计½、失败计0。")}</p></section>

    <section id="premium-combos" class="premium-section">${title("06", t("Unit combinations", "Комбинации отрядов", "单位组合"), t("Results for armies that included a given pair or trio. Each score includes the rest of the army’s contribution.", "Результаты армий, в которых была определённая пара или тройка отрядов. На результат влиял весь состав армии.", "包含特定两单位或三单位组合的军队战绩。每项得分都包含军队其余成员的贡献。"))}<div class="premium-segmented" role="group" aria-label="${t("Combination size", "Размер комбинации", "组合规模")}">${["pairs", "triples"].map((value) => `<button type="button" data-combo="${value}" aria-pressed="${view.combo === value}">${value === "pairs" ? t("Duos", "Пары", "两单位") : t("Trios", "Тройки", "三单位")}</button>`).join("")}</div><div class="premium-combos-layout"><div class="premium-chart-panel"><h3>${t("Unit pair graph", "Граф пар отрядов", "两单位组合关系图")}</h3>${network(lib.pairs, catalog, view)}<p class="premium-fine">${t("Leading observed pairs; line width reflects their frequency in sampled armies. This graph always shows pairs.", "Ведущие наблюдаемые пары; толщина линий отражает частоту в выборке. Граф всегда показывает пары.", "领先的已观测组合；连线粗细表示其在样本军队中的出现频率。此图始终显示两单位组合。")}</p></div><div data-premium-combos class="premium-combo-list">${renderPremiumCombos(data, catalog, view)}</div></div><p class="premium-fine">${t("Up to 60 pairs and 60 trios are shortlisted per context by their lower confidence bound; the eight qualifying leaders are shown here.", "В каждом контексте отобрано до 60 пар и 60 троек по нижней границе интервала; здесь показаны восемь лидеров, прошедших порог.", "每种情境按置信下限最多入选60个两单位组合和60个三单位组合；此处显示达到门槛的前八名。")}</p></section>

    <section id="premium-artifacts" class="premium-section">${title("07", t("Artifacts", "Артефакты", "神器"), t("Compare results by artifact tier for the selected army type and battlefield. Scores reflect the whole army build.", "Сравнивайте результаты по уровню артефакта для выбранного типа армии и поля боя. Результат отражает всю сборку армии.", "按神器阶级比较所选军队类型与战场下的战绩。得分反映整支军队的配置。"))}<div class="premium-segmented" role="group" aria-label="${t("Artifact tier", "Уровень артефакта", "神器阶级")}">${[1, 2].map((value) => `<button type="button" data-tier="${value}" aria-pressed="${view.tier === value}">${t(`Tier ${value}`, `Уровень ${value}`, `${value}阶`)}</button>`).join("")}</div><div data-premium-artifacts class="premium-artifact-grid" data-phone-fold="artifacts">${renderPremiumArtifacts(data, catalog, view)}</div>${phoneMore("artifacts", view)}</section>

    <section id="premium-synergies" class="premium-section">${title("08", t("Faction synergies", "Синергии фракций", "阵营羁绊"), t("Results by faction, synergy variant, and activation level. A dash means the sample is below the selected minimum.", "Результаты по фракции, варианту синергии и уровню активации. Прочерк означает, что выборка меньше выбранного минимума.", "按阵营、羁绊类型和激活等级划分的战绩。短横线表示样本低于所选最小值。"))}<div class="premium-table-scroll"><table class="premium-synergy-table"><caption class="sr-only">${t("Exact active synergy outcomes", "Результаты точных активных синергий", "确切已激活羁绊的战绩")}</caption><thead><tr><th>${t("Faction / bonus", "Фракция / бонус", "阵营 / 加成")}</th><th>${premiumLevelShort(view.lang, 1)} <small>${t("2–3 stacks", "2–3 отряда", "2–3支部队")}</small></th><th>${premiumLevelShort(view.lang, 2)} <small>${t("4–5 stacks", "4–5 отрядов", "4–5支部队")}</small></th><th>${premiumLevelShort(view.lang, 3)} <small>${t("6 stacks", "6 отрядов", "6支部队")}</small></th></tr></thead><tbody>${Object.entries(
        synergyNames,
    )
        .map(
            ([key, [faction, ...bonus]]) =>
                `<tr><th scope="row">${e(`${localizedFactionName(view.lang, faction)} · ${t(...bonus)}`)}</th>${[
                    1, 2, 3,
                ]
                    .map((level) => {
                        const row = lib.synergies.find(
                            (row) => row.key === `${key}:${level}` && row.families >= view.minimum,
                        );
                        return row
                            ? `<td class="premium-heat-cell" style="--heat:${Math.min(0.28, Math.max(0.04, row.score * 0.3))}"><strong>${pct(row.score)}</strong><small>${support(row, view)}</small><small>95% ${pct(row.interval[0])}–${pct(row.interval[1])}</small></td>`
                            : `<td><span aria-label="${t("Insufficient evidence", "Недостаточно данных", "数据不足")}">—</span></td>`;
                    })
                    .join("")}</tr>`,
        )
        .join(
            "",
        )}</tbody></table></div><p class="premium-fine">${t("Physical stacks determine activation. Faction composition and variant selection are linked to the result; the two variants are not a controlled head-to-head test.", "Активация зависит от числа отрядов на поле. Состав армии и вариант синергии связаны с результатом; это не контролируемое сравнение вариантов.", "激活取决于实际上场的部队数。阵营构成和羁绊类型的选择都与结果相关；两种类型之间并非受控的正面对比。")}</p><a class="premium-text-link" href="${kb(view, "rule-synergies")}">${t("Read the synergy rules", "Правила синергий", "查看羁绊规则")} ↗</a></section>

    <section id="premium-builds" class="premium-section">${title("09", t("Doctrines and upgrade plans", "Перки и планы усилений", "战略与强化方案"), t("Scores cover the full set of upgrades used together.", "Результат относится ко всему набору усилений, использованных вместе.", "得分针对共同使用的整套强化。"))}<div class="premium-doctrines">${
        rankPremiumRows(lib.doctrines, view.minimum)
            .map((row) => {
                const doctrine = catalog.doctrines[row.key];
                const points = doctrine
                    ? t(
                          `${doctrine.points} upgrade points`,
                          `${doctrine.points} {очко усиления|очка усиления|очков усиления}`,
                          `${doctrine.points}个升级点`,
                      )
                    : `— ${t("upgrade points", "очков усиления", "升级点")}`;
                return `<article><small>${t("DOCTRINE", "ПЕРК", "战略")}</small><h3>${e(doctrine?.name ?? row.key)}</h3><p>${points}</p><strong>${pct(row.score)}</strong>${interval(row, view)}<small>${support(row, view)}</small></article>`;
            })
            .join("") ||
        empty(t("No doctrine meets this threshold.", "Нет перков с достаточной выборкой.", "没有战略达到此门槛。"))
    }</div><div class="premium-plan-grid" data-phone-fold="plans" data-phone-fold-size="4">${
        plans
            .map((row) => {
                const levels = premiumPlanLevels(row.key);
                const labels = CREW_UPGRADE_KINDS.map((kind) => crewUpgradeName(kind, view.lang));
                return `<article class="premium-plan"><header><code>${e(row.key)}</code><strong>${pct(row.score)}</strong></header>${levels ? levels.map((value, index) => `<div class="premium-plan-axis"><span>${labels[index]}</span><div>${Array.from({ length: index === 0 || index === 4 ? 2 : 3 }, (_, tick) => `<i class="${tick < value ? "filled" : ""}"></i>`).join("")}</div><b>${value}</b></div>`).join("") : ""}${interval(row, view)}<small>${support(row, view)}</small></article>`;
            })
            .join("") ||
        empty(
            t(
                "No complete plans meet this threshold. Exact builds often have limited support.",
                "Нет полных планов с достаточной выборкой. Точные сборки встречаются редко.",
                "没有完整方案达到此门槛。精确的配置往往样本有限。",
            ),
        )
    }</div>${phoneMore("plans", view)}<a class="premium-text-link" href="${kb(view, "rule-augments")}">${t("Upgrade costs and doctrine budgets", "Стоимость усилений и бюджеты перков", "强化花费与战略点数")} ↗</a></section>

    <section id="premium-playbook" class="premium-section">${title("10", t("Strategy guides", "Руководства по стратегии", "策略指南"), t("Tactics for four army types. Each guide links to the corresponding battle results.", "Тактика для четырёх типов армий. В каждом руководстве есть ссылка на результаты боёв для этого типа.", "四种军队类型的战术。每篇指南都链接到对应的战斗结果。"))}<div class="premium-guides">${premiumGuides
        .map((guide, index) => {
            const copy = byLanguage<readonly string[]>(view.lang, guide);
            return `<article class="premium-guide"><div class="premium-guide-top"><span>0${index + 1} / ${e(copy[1])}</span><span aria-hidden="true">↗</span></div><h3>${e(copy[0])}</h3><p>${e(copy[2])}</p><h4>${e(copy[3])}</h4><p>${e(copy[4])}</p><h4>${e(copy[5])}</h4><p>${e(copy[6])}</p><button type="button" class="premium-text-button" data-environment="${guide.slug}">${t("View battle results", "Смотреть результаты боёв", "查看战斗结果")} →</button></article>`;
        })
        .join(
            "",
        )}</div><div class="premium-draft-checklist"><h3>${t("Before you lock the draft", "Перед подтверждением драфта", "锁定征召之前")}</h3><ol><li>${t("Compare candidates at the same level, in the same snapshot and environment.", "Сравните кандидатов одного уровня в одном снимке и типе армий.", "在同一快照和环境下，比较同一等级的候选单位。")}</li><li>${t("Check whether the army can reach its targets and protect its useful damage or support.", "Проверьте, достигает ли армия целей и защищает ли основные источники урона и поддержку.", "确认军队能否接触到目标，并保护好主要输出或辅助。")}</li><li>${t("Read the exact active synergy and the complete augment budget.", "Проверьте точную активную синергию и полный бюджет усилений.", "查看确切的已激活羁绊和完整的强化点数预算。")}</li><li>${t("Treat overlapping intervals as uncertainty; use current mechanics to resolve close decisions.", "Пересечение интервалов означает неопределённость; в близких решениях опирайтесь на текущие механики.", "区间重叠意味着不确定；难以取舍时，以当前机制为准。")}</li></ol></div></section>

    <section id="premium-evidence" class="premium-section">${title("11", t("Data and methods", "Данные и методика", "数据与方法"), t("Where the data came from and how scores and confidence intervals are calculated.", "Источник данных и расчёт результатов и доверительных интервалов.", "数据来源，以及得分与置信区间的计算方式。"))}<div class="premium-evidence-layout"><div><h3>${t("Terrain coverage", "Покрытие карт", "地图覆盖")}</h3><p>${t("Training families by battlefield for the selected dataset and army type.", "Семейства боёв в обучающей части выборки по полям боя для выбранного типа армии.", "所选数据集与军队类型下，各战场的训练对战组数。")}</p>${lib.maps.map((row) => `<div class="premium-coverage"><span>${e(mapNames(view)[row.map])}</span><div><i style="width:${(row.families / Math.max(1, ...lib.maps.map((row) => row.families))) * 100}%"></i></div><b>${premiumCount(view.lang, row.families)}</b></div>`).join("")}</div><dl><dt>${t("Recorded battles", "Записанные бои", "记录的战斗")}</dt><dd>${premiumCount(view.lang, snapshot.fights)}</dd><dt>${t("Snapshot", "Снимок", "快照")}</dt><dd><code>${e(snapshot.snapshotId)}</code></dd><dt>${t("Study profile", "Профиль исследования", "研究配置")}</dt><dd>${e(snapshot.studyProfile)}</dd><dt>${t("Release status", "Статус", "发布状态")}</dt><dd>${e(snapshot.status)}</dd><dt>${t("Source fingerprint", "Отпечаток исходников", "源数据指纹")}</dt><dd><code>${e(snapshot.sourceSha256)}</code></dd></dl></div>${(snapshot.caveats ?? []).map((note) => `<p class="premium-caveat">${e(note)}</p>`).join("")}<div class="premium-methodology"><details><summary>${t("What is an observed score?", "Что такое наблюдаемый результат?", "什么是观测得分？")}</summary><p>${t("Win = 1, draw = 0.5, loss = 0. Army outcomes are averaged within each seat-paired family, then across independent families. Only training families enter these charts. This is frozen self-play, not recent human ranked traffic or your chance of winning the next match.", "Победа = 1, ничья = 0,5, поражение = 0. Результаты сначала усредняются внутри семейства со сменой сторон, затем между независимыми семействами. Графики строятся только по обучающим семействам. Это зафиксированные бои ИИ, а не свежие рейтинговые игры людей и не ваши шансы в следующем матче.", "胜利计1，平局计0.5，失败计0。每支军队的结果先在交换座位的对战组内取平均，再在相互独立的对战组之间取平均。图表只计入训练对战组。这些是固定版本的 AI 自我对战，既不代表近期玩家的排位对局，也不代表你下一场的胜率。")}</p></details><details><summary>${t("How should I read the rankings?", "Как читать рейтинги?", "如何解读排行？")}</summary><p>${t("The default order uses the lower 95% Hoeffding bound, which favors better-supported outcomes. Fewer than 50 families is limited evidence. Overlapping intervals do not establish a winner. Many combinations are inspected, so even a leading estimate may not replicate. Army share measures presence in sampled armies, not player popularity.", "По умолчанию используется нижняя 95% граница Хёффдинга, учитывающая объём данных. Менее 50 семейств — ограниченная выборка. Пересекающиеся интервалы не доказывают превосходства. Среди множества комбинаций даже лидер может не повторить результат. Доля армий — частота в выборке, а не популярность у игроков.", "默认排序采用95%霍夫丁下界，更看重样本充足的结果。少于50个对战组属于有限证据。区间重叠并不能说明谁更强。由于检验的组合众多，即使是领先的估计也未必能够复现。出场率衡量的是在样本军队中的出现频率，而非玩家的受欢迎程度。")}</p></details><details><summary>${t("Why keep snapshots and environments separate?", "Зачем разделять снимки и типы армий?", "为什么要区分快照与环境？")}</summary><p>${t("Different batches can use different engine versions and sampling profiles. Synthetic ranged, flying or support armies answer different questions from ranked draft. Filters change the population; they do not simulate a counterfactual. Artifacts, synergies and augment plans are shown as observational associations, with no isolated causal-strength claim.", "Пакеты могут различаться версией движка и профилем выборки. Стрелковые, летающие и магические армии отвечают на иные вопросы, чем рейтинговый драфт. Фильтры меняют выборку, но не моделируют альтернативный исход. Артефакты, синергии и планы показаны как наблюдаемые связи, без заявления об изолированной причинной силе.", "不同批次可能使用不同的引擎版本和抽样配置。人为构造的远程、飞行或辅助军队所回答的问题与排位征召不同。筛选只改变样本总体，并不模拟假设情形。神器、羁绊和强化方案均以观察到的关联呈现，不代表其独立的因果效力。")}</p></details><details><summary>${t("What does missing evidence mean?", "Что значит отсутствие данных?", "缺少数据意味着什么？")}</summary><p>${t("An empty cell means no result clears the selected sample threshold. It does not mean a unit or build is weak. Historical v1/v2 snapshots did not sample Empower allocations. Current mechanics and legal in-game choices remain authoritative when a snapshot is older than the live game.", "Пустая клетка означает, что ни один результат не прошёл порог. Это не означает слабость отряда или сборки. Исторические снимки v1/v2 не включали вложения в «Усиление чар». Если снимок старше игры, ориентируйтесь на текущие механики и доступные в игре действия.", "空白单元格表示没有结果达到所选的样本门槛，并不代表该单位或配置较弱。历史快照 v1/v2 未对赋能强化的分配进行抽样。当快照早于当前游戏版本时，应以当前机制和游戏内的合法选择为准。")}</p></details></div></section>`;
}
