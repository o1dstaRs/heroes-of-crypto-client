import { portraitMarkup } from "./portrait";
import { CREW_LEVELS, premiumCrewSlots } from "./premium-crew";
import { rankPremiumCrewRoster } from "./premium-crew-picks";
import { CREW_HISTORY_MINIMUM, type PremiumCrewHistory } from "./premium-crew-history";
import { localizedFactionName } from "./localization";
import {
    escapePremiumHtml as e,
    premiumLevelShort,
    premiumPercent,
    premiumText,
    type PremiumCatalog,
    type PremiumLibrary,
} from "./premium-library";
import type { Language } from "./site-data";

export function renderPremiumCrewRoster(
    ids: readonly number[],
    slot: number,
    catalog: PremiumCatalog,
    library?: PremiumLibrary | null,
    lang: Language = "en",
    faction?: string,
    history?: PremiumCrewHistory,
    allLevels = false,
): string {
    const t = premiumText(lang);
    const list = (ids: readonly number[]) => ids.map((id) => catalog.units[id].name).join(lang === "zh" ? "、" : ", ");
    const activeLevel = CREW_LEVELS[slot];
    const slots = premiumCrewSlots(ids, catalog);
    const current = slots[slot] === undefined ? undefined : catalog.units[slots[slot]!];
    const picks = rankPremiumCrewRoster(ids, slot, catalog, library, lang, faction, history);
    const heading = current
        ? t(`Replacing ${current.name}`, `Заменить «${current.name}»`, `替换${current.name}`)
        : t(
              `Choose level ${CREW_LEVELS[slot]}`,
              `Выберите отряд ${CREW_LEVELS[slot]}-го уровня`,
              `选择${CREW_LEVELS[slot]}级单位`,
          );
    const scoreHelp = t(
        "Observed SQLite battle score: win = 1, draw = ½, loss = 0. n counts independent battle pairs, with mirrored seats averaged together. Suggestions need at least 50 pairs and are ranked by the lower 95% bound. Scores describe whole armies, not a predicted chance for this swap.",
        "Результат боёв из SQLite: победа = 1, ничья = ½, поражение = 0. n — число независимых пар боёв с усреднением зеркальных сторон. Для совета нужно минимум 50 пар; порядок — по нижней границе 95% интервала. Это результаты целых армий, не прогноз замены.",
        "SQLite 中记录的观测战斗得分：胜利计1，平局计½，失败计0。n 为相互独立的对战组数，镜像座位的结果已取平均。推荐至少需要50组对战，并按95%置信区间下限排序。得分描述的是整支军队，而非这次替换的预测胜率。",
    );
    const context = history?.slots[slot]?.contextUnits ?? [];
    const population = context.length
        ? t(`With ${list(context)}`, `В армии: ${list(context)}`, `搭配${list(context)}`)
        : t("All armies · selected filters", "Все армии · выбранные фильтры", "全部军队 · 所选筛选条件");
    const enough = picks.some((pick) => pick.suggestion);
    const factionName = faction ? localizedFactionName(lang, faction) : faction;
    // Phones show the chosen slot's level first; the toggle (hidden on wider screens) brings back every level.
    const otherLevels = picks.filter((pick) => catalog.units[pick.id].level !== activeLevel).length;
    const levelToggle = otherLevels
        ? `<button type="button" class="premium-text-button premium-crew-roster-levels" data-crew-roster-levels aria-pressed="${allLevels}">${
              allLevels
                  ? t(`Level ${activeLevel} only`, `Только ${activeLevel}-й уровень`, `仅显示${activeLevel}级`)
                  : t(`All levels (+${otherLevels})`, `Все уровни (+${otherLevels})`, `全部等级（+${otherLevels}）`)
          }</button>`
        : "";
    return `<div class="premium-crew-roster-heading" data-crew-history-snapshot="${e(history?.snapshotId ?? "")}"><h3>${e(heading)} <small>· ${premiumLevelShort(lang, CREW_LEVELS[slot])}</small></h3><span>${t(`${picks.length} units`, `${picks.length} {отряд|отряда|отрядов}`, `${picks.length}个单位`)} · <button type="button" class="premium-crew-score-help" data-premium-help-title="${t("Battle score", "Результат боёв", "战斗得分")}" data-premium-help="${e(scoreHelp)}">${t("Battle score %", "Результат %", "战斗得分 %")} ⓘ</button></span>${faction ? `<button type="button" class="premium-text-button" data-crew-roster-all>${e(factionName)} · ${t("Show all", "Все фракции", "显示全部")} ×</button>` : ""}${levelToggle}</div><p class="premium-crew-roster-population">${e(population)}${enough ? "" : ` · ${t("Not enough games to recommend picks yet", "Пока мало боёв для рекомендаций", "对局数量尚不足以给出推荐")}`}</p><div class="premium-crew-roster-grid"${allLevels ? "" : " data-level-only"} role="group" aria-label="${t("All crew units, sorted by recorded results", "Все отряды по результатам боёв", "全部可选单位，按记录战绩排序")}">${picks
        .map((pick) => {
            const item = catalog.units[pick.id];
            const replaced = slots[pick.slot] === undefined ? undefined : catalog.units[slots[pick.slot]!];
            const action = pick.selected
                ? t(`Remove ${item.name} from crew`, `Убрать «${item.name}» из армии`, `将${item.name}移出阵容`)
                : replaced
                  ? t(
                        `Pick ${item.name}, replacing ${replaced.name}`,
                        `Выбрать «${item.name}» вместо «${replaced.name}»`,
                        `选择${item.name}，替换${replaced.name}`,
                    )
                  : t(`Pick ${item.name}`, `Выбрать «${item.name}»`, `选择${item.name}`);
            const row = pick.evidence;
            const percent = row ? premiumPercent(row.score) : "—";
            const historyNote = row
                ? t(
                      `Recorded score: ${percent} across ${row.families} independent battle pairs. 95% interval ${premiumPercent(row.interval[0])}–${premiumPercent(row.interval[1])}${row.families < CREW_HISTORY_MINIMUM ? "; small sample" : ""}.`,
                      `Результат: ${percent}, независимых пар боёв: ${row.families}. 95% интервал ${premiumPercent(row.interval[0])}–${premiumPercent(row.interval[1])}${row.families < CREW_HISTORY_MINIMUM ? "; малая выборка" : ""}.`,
                      `记录得分：${percent}，来自${row.families}组独立对战。95%置信区间 ${premiumPercent(row.interval[0])}–${premiumPercent(row.interval[1])}${row.families < CREW_HISTORY_MINIMUM ? "；样本较少" : ""}。`,
                  )
                : t(
                      "No recorded battles for this unit in the selected population.",
                      "В выбранной выборке нет боёв с этим отрядом.",
                      "所选样本中没有该单位的战斗记录。",
                  );
            const scope = pick.contextUnits.length
                ? t(
                      `Armies with ${list(pick.contextUnits)}`,
                      `Армии с ${list(pick.contextUnits)}`,
                      `包含${list(pick.contextUnits)}的军队`,
                  )
                : t(
                      "All armies in the selected dataset, army type and battlefield.",
                      "Все армии в выбранном наборе, типе армии и на поле боя.",
                      "所选数据集、军队类型和战场下的全部军队。",
                  );
            const detail = [action, historyNote, scope, ...pick.signals.map((signal) => signal.text)].join(" · ");
            const badge = pick.selected
                ? `<span class="premium-crew-roster-picked" aria-hidden="true">✓</span>`
                : pick.suggestion
                  ? `<span class="premium-crew-roster-rank" aria-hidden="true">#${pick.suggestion}</span>`
                  : "";
            const label = `${action} · ${t(`level ${item.level}`, `уровень ${item.level}`, `${item.level}级`)} · ${row ? `${t(`${percent} recorded score`, `${percent} в боях`, `记录得分${percent}`)} · n=${row.families}` : t("no recorded games", "нет записанных боёв", "暂无记录的对局")}${pick.suggestion ? ` · ${t(`#${pick.suggestion} suggestion`, `совет #${pick.suggestion}`, `推荐第${pick.suggestion}位`)}` : ""}`;
            return `<button type="button" class="premium-crew-roster-unit premium-crew-roster-${item.level === activeLevel ? "level-match" : "other-level"}${pick.suggestion ? ` premium-crew-suggestion-${pick.suggestion}` : ""}${pick.selected ? " premium-crew-roster-selected" : ""}" data-crew-roster-pick="${pick.id}" data-crew-level="${item.level}" data-crew-target-slot="${pick.slot}" data-knowledge-reference="${e(item.anchor)}" data-premium-reference-note="${e(detail)}" aria-pressed="${pick.selected}" aria-label="${e(label)}"><span class="premium-crew-roster-portrait"><span class="premium-crew-icon-crop">${portraitMarkup(item.slug, item.name, { className: "premium-portrait", eager: true })}</span>${badge}<small class="premium-crew-roster-level" aria-hidden="true">${item.level}</small></span><strong>${e(item.name)}</strong><span class="premium-crew-roster-percent">${percent}</span><small class="premium-crew-roster-sample${row && row.families < CREW_HISTORY_MINIMUM ? " premium-crew-small-sample" : ""}">${row ? `n=${row.families}` : t("No games", "Нет боёв", "暂无对局")}</small></button>`;
        })
        .join("")}</div>`;
}
