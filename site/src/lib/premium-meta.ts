import { intlLocale, localizedFactionName } from "./localization";
import { portraitMarkup } from "./portrait";
import {
    escapePremiumHtml as e,
    premiumKnowledgeHref,
    premiumText,
    premiumPercent as pct,
    rankPremiumRows,
    type PremiumCatalog,
    type PremiumLibrary,
    type PremiumRow,
    type PremiumSnapshot,
} from "./premium-library";
import type { PremiumView } from "./premium-render";

export function premiumInsightRows(library: PremiumLibrary, catalog: PremiumCatalog, minimum: number) {
    const threshold = Math.max(50, minimum);
    const ranked = (rows: PremiumRow[]) => rankPremiumRows(rows, threshold);
    const units = ranked(library.units).filter((row) => catalog.units[row.ids[0]]);
    return {
        threshold,
        unitLeaders: [1, 2, 3, 4].flatMap(
            (level) => units.find((row) => catalog.units[row.ids[0]].level === level) ?? [],
        ),
        unitLaggards: units
            .filter((row) => row.interval[1] < 0.5)
            .sort((a, b) => a.interval[1] - b.interval[1])
            .slice(0, 4),
        pairs: ranked(library.pairs).slice(0, 3),
        artifacts: ([1, 2] as const).flatMap((tier) =>
            ranked(tier === 1 ? library.artifactsTier1 : library.artifactsTier2)
                .filter((row) => catalog.artifacts[`${tier}:${row.key}`])
                .slice(0, 2)
                .map((row) => ({ tier, row })),
        ),
        synergies: [1, 2, 3].flatMap((level) => ranked(library.synergies).find((row) => row.ids[2] === level) ?? []),
        plans: ranked(library.plans).slice(0, 3),
    };
}

export function renderPremiumMeta(
    library: PremiumLibrary,
    catalog: PremiumCatalog,
    view: PremiumView,
    snapshot?: PremiumSnapshot,
): string {
    const t = premiumText(view.lang);
    const kb = (anchor: string) => premiumKnowledgeHref(view.lang, e(anchor));
    const rows = premiumInsightRows(library, catalog, view.minimum);
    const date =
        snapshot?.createdAt && Number.isFinite(Date.parse(snapshot.createdAt))
            ? new Date(snapshot.createdAt)
            : undefined;
    const leaders = rows.unitLeaders;
    const clear = leaders.filter((row) => row.interval[0] > 0.5);
    const names = clear.map((row) => catalog.units[row.ids[0]].name);
    const summary = clear.length
        ? t(
              `${names.join(" and ")} ${clear.length === 1 ? "shows a stronger result at its draft level" : "show stronger results at their draft levels"}.`,
              `${names.join(" и ")} ${clear.length === 1 ? "показывает хороший результат на своём уровне" : "показывают хорошие результаты на своих уровнях"}.`,
              `${names.join("、")}${clear.length === 1 ? "在其征召等级中表现更强。" : "在各自的征召等级中表现更强。"}`,
          )
        : t(
              "Results are close. These are the leading options at each draft level.",
              "Результаты близки. Ниже — ведущие варианты на каждом уровне драфта.",
              "各项结果相近。以下是各征召等级中的领先选择。",
          );
    const units = leaders
        .map((row) => {
            const id = row.ids[0],
                item = catalog.units[id];
            return `<article class="premium-meta-unit"><a href="${kb(item.anchor)}" class="premium-meta-unit-link">${portraitMarkup(item.slug, item.name, { className: "premium-portrait", eager: true })}<span><small>${t(`LEVEL ${item.level}`, `УРОВЕНЬ ${item.level}`, `${item.level}级`)}</small><strong>${e(item.name)}</strong><span>${e(localizedFactionName(view.lang, item.faction))}</span></span><b>${pct(row.score)}<small>${t("battle score", "результат боёв", "战斗得分")}</small></b></a>${item.kit && !item.kit.amount ? "" : `<button type="button" data-add-crew="${id}" class="premium-meta-add" aria-label="${e(t(`Add ${item.name} to crew`, `Добавить «${item.name}» в армию`, `将${item.name}加入阵容`))}">+ ${t("Add to crew", "В армию", "加入阵容")}</button>`}</article>`;
        })
        .join("");
    const artifacts = ([1, 2] as const)
        .flatMap((tier) => rows.artifacts.find((item) => item.tier === tier) ?? [])
        .map(({ tier, row }) => {
            const item = catalog.artifacts[`${tier}:${row.key}`];
            return `<a class="premium-meta-artifact" href="${kb(item.anchor)}"><img src="${e(item.icon)}" alt="" width="46" height="46"/><span><small>${t(`Tier ${tier}`, `Уровень ${tier}`, `${tier}阶`)}</small><strong>${e(item.name)}</strong></span><b>${pct(row.score)}</b></a>`;
        })
        .join("");
    return `<section id="premium-overview" class="premium-section premium-meta"><header class="premium-section-heading"><span>01</span><div><h2>${t("Simulated meta", "Мета по симуляциям", "模拟环境")}</h2><p>${summary}</p></div></header><div class="premium-meta-units">${units || `<p class="premium-empty">${t("Not enough battles for this selection. Try all battlefields.", "Недостаточно боёв. Выберите все поля боя.", "此选择下的战斗不足。请尝试选择全部战场。")}</p>`}</div>
        ${artifacts ? `<div class="premium-meta-artifacts"><span>${t("Leading artifacts", "Ведущие артефакты", "领先神器")}</span>${artifacts}</div>` : ""}
        <p class="premium-meta-source">${date ? `${t("Simulated battles", "Симуляции боёв", "模拟战斗")} · <time datetime="${date.toISOString()}">${new Intl.DateTimeFormat(intlLocale(view.lang), { dateStyle: "medium", timeZone: "UTC" }).format(date)}</time>` : t("Based on the selected simulated battles", "По выбранным симуляциям боёв", "基于所选的模拟战斗")}${snapshot?.status === "development" ? t(" · Earlier balance version", " · Предыдущая версия баланса", " · 早期平衡版本") : ""} · <a href="#premium-evidence">${t("About the data", "О данных", "关于数据")}</a></p>
        <details class="premium-crew-notes"><summary>${t("How these picks were ranked", "Как составлен рейтинг", "这些选择如何排名")}</summary><p>${t(`Compared within draft level using at least ${rows.threshold} battle pairs. Each pair swaps sides. A cautious ranking accounts for uncertainty. Overlapping intervals do not establish a winner. Scores belong to the whole army.`, `Сравнение внутри уровня по ${rows.threshold} и более парам боёв со сменой сторон. Рейтинг учитывает неопределённость; близкие результаты не доказывают превосходства. Результат отражает итог всей армии.`, `在同一征召等级内比较，每项至少${rows.threshold}组对战，每组对战双方交换座位。排序采取保守原则，计入了不确定性；区间重叠并不能说明谁更强。得分属于整支军队。`)}</p>${snapshot?.status === "development" ? `<p>${t("These battles predate later balance changes and do not measure today’s human ranked games.", "Эти бои не учитывают поздние изменения баланса и не описывают сегодняшние рейтинговые игры людей.", "这些战斗早于后续的平衡调整，不代表当前玩家的排位对局。")}</p>` : ""}</details></section>`;
}
