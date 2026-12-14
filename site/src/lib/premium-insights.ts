import { intlLocale } from "./localization";
import { portraitMarkup } from "./portrait";
import {
    escapePremiumHtml as e,
    premiumCount,
    premiumKnowledgeHref,
    premiumLevelShort,
    premiumText,
    premiumPercent as pct,
    rankPremiumRows,
    type PremiumCatalog,
    type PremiumLibrary,
    type PremiumRow,
} from "./premium-library";
import type { PremiumView } from "./premium-render";

const text = (view: PremiumView) => premiumText(view.lang);
const support = (row: PremiumRow, view: PremiumView) => {
    const n = premiumCount(view.lang, row.families);
    return `${text(view)(`${n} battle pairs`, `${n} {пара боёв|пары боёв|пар боёв}`, `${n}组对战`)} · 95% ${pct(row.interval[0])}–${pct(row.interval[1])}`;
};
const kb = (anchor: string, view: PremiumView) => premiumKnowledgeHref(view.lang, anchor);
const signal = (row: PremiumRow, view: PremiumView) =>
    row.interval[0] > 0.5
        ? text(view)("Above 50% in this population", "Выше 50% в этой выборке", "在此样本中高于50%")
        : row.interval[1] < 0.5
          ? text(view)("Below 50% in this population", "Ниже 50% в этой выборке", "在此样本中低于50%")
          : text(view)("Advantage unresolved", "Преимущество не установлено", "优势尚无定论");
const reading = (name: string, row: PremiumRow, view: PremiumView, portrait = "") =>
    `<li>${portrait}<div><strong>${name}</strong><small>${e(support(row, view))}</small><small>${e(signal(row, view))}</small></div><b>${pct(row.score)}</b></li>`;

export { premiumInsightRows, renderPremiumMeta as renderPremiumInsights } from "./premium-meta";

export function premiumUnitMatchups(library: PremiumLibrary, ownUnit: number, minimum: number) {
    const rows = (library.matchups ?? []).filter((row) => row.ids[0] === ownUnit && row.families >= minimum);
    return {
        favorable: rows
            .filter((row) => row.interval[0] > 0.5)
            .sort((a, b) => b.interval[0] - a.interval[0])
            .slice(0, 4),
        difficult: rows
            .filter((row) => row.interval[1] < 0.5)
            .sort((a, b) => a.interval[1] - b.interval[1])
            .slice(0, 4),
        unresolved: rows
            .filter((row) => row.interval[0] <= 0.5 && row.interval[1] >= 0.5)
            .sort((a, b) => b.families - a.families)
            .slice(0, 6),
    };
}

export function renderPremiumMatchups(library: PremiumLibrary, catalog: PremiumCatalog, view: PremiumView): string {
    const t = text(view);
    const units = rankPremiumRows(library.units, 1).filter((row) => catalog.units[row.ids[0]]);
    const selected = units.find((row) => row.ids[0] === view.matchupUnit) ?? units[0];
    const own = selected && catalog.units[selected.ids[0]];
    const header = `<header class="premium-section-heading"><span>04</span><div><h2>${t("Unit matchups", "Противостояния отрядов", "单位对阵")}</h2><p>${t("These results compare full armies that contained the two units on opposite sides. Other units and upgrades also affect the result.", "Здесь сравниваются результаты армий, в которых эти отряды были по разные стороны. На результат также влияют другие отряды и усиления.", "这些结果比较的是双方各含其中一个单位的完整军队。其他单位和强化同样会影响结果。")}</p></div></header>`;
    if (!own || !selected)
        return (
            header +
            `<p class="premium-empty">${t("No matching unit observations.", "Нет подходящих наблюдений по отрядам.", "没有匹配的单位观测数据。")}</p>`
        );
    const controls = `<label class="premium-matchup-select">${t("Choose a unit", "Выберите отряд", "选择单位")}<select data-matchup-unit>${[
        ...units,
    ]
        .sort(
            (a, b) =>
                catalog.units[a.ids[0]].level - catalog.units[b.ids[0]].level ||
                catalog.units[a.ids[0]].name.localeCompare(catalog.units[b.ids[0]].name, intlLocale(view.lang)),
        )
        .map(
            (row) =>
                `<option value="${row.ids[0]}" ${row.ids[0] === selected.ids[0] ? "selected" : ""}>${premiumLevelShort(view.lang, catalog.units[row.ids[0]].level)} · ${e(catalog.units[row.ids[0]].name)}</option>`,
        )
        .join("")}</select></label>`;
    if (!library.matchups)
        return (
            header +
            controls +
            `<p class="premium-empty">${t("Matchup breakdowns are not available from this server yet. General unit outcomes remain available below.", "Этот сервер пока не предоставляет разбор противостояний. Общие результаты отрядов доступны ниже.", "此服务器暂不提供对阵细分数据。下方仍可查看单位的总体战绩。")}</p>`
        );
    const groups = premiumUnitMatchups(library, selected.ids[0], view.minimum);
    const group = (heading: string, rows: PremiumRow[], noResult: string) =>
        `<article class="premium-insight-card"><h3>${heading}</h3>${
            rows.length
                ? `<ul>${rows
                      .map((row) => {
                          const enemy = catalog.units[row.ids[1]];
                          return reading(
                              enemy ? `<a href="${kb(e(enemy.anchor), view)}">${e(enemy.name)}</a>` : `#${row.ids[1]}`,
                              row,
                              view,
                              enemy ? portraitMarkup(enemy.slug, enemy.name, { className: "premium-portrait" }) : "",
                          );
                      })
                      .join("")}</ul>`
                : `<p>${noResult}</p>`
        }</article>`;
    return (
        header +
        controls +
        `<div class="premium-matchup-context">${portraitMarkup(own.slug, own.name, { className: "premium-portrait" })}<div><strong>${e(own.name)} · ${pct(selected.score)}</strong><p>${t("Overall observed score in this population", "Общий наблюдаемый результат в этой выборке", "在此样本中的总体观测得分")} · ${e(support(selected, view))}</p></div></div><div class="premium-insight-grid premium-matchup-grid">${group(t("Favorable observations", "Благоприятные результаты", "有利对阵"), groups.favorable, t("No matchup has a full 95% interval above 50% at this threshold.", "Ни у одного противостояния весь 95% интервал не выше 50% при этом пороге.", "在此门槛下，没有对阵的95%置信区间完全高于50%。"))}${group(t("Difficult observations", "Сложные противостояния", "不利对阵"), groups.difficult, t("No matchup has a full 95% interval below 50% at this threshold.", "Ни у одного противостояния весь 95% интервал не ниже 50% при этом пороге.", "在此门槛下，没有对阵的95%置信区间完全低于50%。"))}${group(t("Still uncertain", "Пока не определено", "尚无定论"), groups.unresolved, t("No additional matchups meet the sample threshold.", "Нет других противостояний с достаточной выборкой.", "没有其他对阵达到样本门槛。"))}</div><p class="premium-fine">${t("Score = win + half a draw. Support counts independent seat-paired families. Intervals are pointwise, not corrected for inspecting many opponents. Missing evidence does not mean a unit is weak.", "Результат = победа + половина ничьей. Выборка считается по независимым семействам со сменой сторон. Интервалы относятся к отдельным сравнениям, без поправки на множество противников. Отсутствие данных не означает слабость отряда.", "得分 = 胜场 + 平局的一半。样本量按相互独立、交换座位的对战组计算。区间为逐点估计，未针对多个对手的比较进行校正。缺少数据并不代表单位较弱。")}</p>`
    );
}
