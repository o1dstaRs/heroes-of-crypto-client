import { getAuthToken } from "./auth-state";
import {
    CREW_SYNERGY_FACTIONS,
    resolveCrewSynergies,
    type CrewSynergyFaction,
    type CrewSynergyVariants,
} from "./premium-crew-synergies";
import { renderMarkdown } from "./markdown-lite";
import { renderPremiumAiEvidence } from "./premium-ai-panel";
import { createCrewStrategy, premiumCrewStrategyRequest, type CrewStrategyState } from "./premium-crew-strategy";
import {
    CREW_RECOMMENDATION_CATEGORIES,
    premiumCrewComboDraft,
    renderPremiumCrewRecommendations,
    type CrewRecommendationCategory,
} from "./premium-crew-recommendations";
import { premiumCrewFactionSlot } from "./premium-crew-picks";
import { renderPremiumCrewRoster } from "./premium-crew-roster";
import { validCrewHistory, type PremiumCrewHistory } from "./premium-crew-history";
import {
    CREW_UPGRADE_BUDGET,
    CREW_UPGRADE_DOCTRINE,
    CREW_UPGRADE_KINDS,
    DEFAULT_CREW_UPGRADES,
    normalizeCrewUpgrades,
    renderCrewUpgrades,
    setCrewUpgradeLevel,
    type CrewUpgrade,
    type CrewUpgradeKind,
    type CrewUpgradeStatus,
} from "./premium-crew-upgrades";
import {
    premiumPercent as pct,
    premiumText,
    type PremiumCatalog,
    type PremiumLibraryResponse,
} from "./premium-library";
import type { Language } from "./site-data";
import {
    CREW_LEVELS,
    premiumCrewSlots,
    renderPremiumCrew,
    samplePremiumCrew,
    randomPremiumEnemy,
    premiumCrewBoardPlan,
    premiumCrewArtifactBenefit,
    type PremiumCrewPlanner,
} from "./premium-crew";
import {
    PREMIUM_CREW_STORAGE_KEY,
    readPremiumCrewDraft,
    normalizePremiumCrewDraft,
    premiumCrewShareUrl,
    type CrewBattlefield,
} from "./premium-crew-state";

export function initPremiumCrew(
    root: HTMLElement,
    catalog: PremiumCatalog,
    lang: Language,
    getData: () => PremiumLibraryResponse | undefined,
    evidenceUrl: () => string,
    getMinimumFamilies: () => number = () => 50,
    onAccessLost: () => void = () => {},
) {
    const t = premiumText(lang);
    let stored: string | null = null;
    try {
        stored = localStorage.getItem(PREMIUM_CREW_STORAGE_KEY);
    } catch {
        /* Storage can be disabled. */
    }
    const saved = readPremiumCrewDraft(new URL(location.href), stored, catalog);
    let ids = saved.ids,
        battlefield: CrewBattlefield = saved.battlefield,
        slot = 0;
    let faction: string | undefined;
    let rosterAllLevels = false;
    let enemyIds = saved.enemyIds ?? [];
    let artifactIds: [number, number] = saved.artifactIds ?? [0, 0];
    let synergyVariants: CrewSynergyVariants = saved.synergyVariants ?? {};
    let synergiesAutomatic = saved.synergiesAutomatic ?? !new URL(location.href).searchParams.has("synergies");
    // Upgrades follow the ranked AI's plan for this crew until the player changes a level.
    let upgradesAutomatic = saved.upgradesAutomatic ?? !saved.upgrades;
    let upgrades: CrewUpgrade[] = saved.upgrades ?? [...DEFAULT_CREW_UPGRADES];
    let aiUpgrades: CrewUpgrade[] | undefined;
    let upgradesStatus: CrewUpgradeStatus = "loading";
    let upgradesController: AbortController | undefined;
    let upgradesKey = "";
    let upgradesPending = "";
    const upgradesCache = new Map<string, CrewUpgrade[]>();
    let equipped: readonly number[] = [];
    let recommendationCategory: CrewRecommendationCategory = "units";
    let planner: PremiumCrewPlanner | undefined;
    let plannerLoading = false;
    let plannerFailed = false;
    let initialized = false;
    let strategyEnabled = false;
    let controller: AbortController | undefined;
    let historyController: AbortController | undefined;
    let history: PremiumCrewHistory | undefined;
    const historyCache = new Map<string, PremiumCrewHistory>();
    const evidenceCache = new Map<string, { families: number; score: number | null }>();
    const renderStrategy = (state: CrewStrategyState) => {
        const box = root.querySelector<HTMLElement>("[data-crew-strategy]");
        if (!box) return;
        const waiting = state.phase === "waiting" || state.phase === "loading";
        box.setAttribute("aria-busy", String(waiting));
        const label =
            state.phase === "error"
                ? t("Strategy is unavailable right now.", "План боя сейчас недоступен.", "作战计划暂不可用。")
                : waiting
                  ? t("Planning for this crew…", "Составляем план для этой армии…", "正在为此阵容制定计划…")
                  : state.phase === "idle"
                    ? ids.length !== 6
                        ? t(
                              "Choose all six units to get a plan.",
                              "Выберите шесть отрядов для плана боя.",
                              "选满六个单位即可获得作战计划。",
                          )
                        : t("Preparing the formation…", "Готовим расстановку…", "正在准备阵型…")
                    : "";
        box.innerHTML = `<header><h3>${t("Battle plan", "План боя", "作战计划")}</h3><small>${t("Updates automatically", "Обновляется автоматически", "自动更新")}</small></header><p class="premium-fine" role="status">${label}</p>${state.text ? `<div class="premium-crew-strategy-answer">${renderMarkdown(state.text)}</div>` : ""}${state.phase === "error" ? `<button type="button" class="premium-text-button" data-crew-strategy-retry>${t("Retry", "Повторить", "重试")}</button>` : ""}${state.phase === "ready" && state.evidence.length ? `<details class="premium-crew-notes"><summary>${t("Data used", "Использованные данные", "所用数据")}</summary>${state.evidence.map((packet) => renderPremiumAiEvidence(packet, lang)).join("")}</details>` : ""}`;
    };
    const strategy = createCrewStrategy({ onChange: renderStrategy, onAccessLost });
    const draft = () => ({
        version: 1 as const,
        ids: [...ids],
        layout: "auto" as const,
        battlefield,
        ...(enemyIds.length ? { enemyIds: [...enemyIds] } : {}),
        ...(artifactIds.some(Boolean) ? { artifactIds: [...artifactIds] as [number, number] } : {}),
        ...(Object.keys(synergyVariants).length ? { synergyVariants: { ...synergyVariants } } : {}),
        synergiesAutomatic,
        ...(upgradesAutomatic ? {} : { upgrades: upgrades.map((choice) => ({ ...choice })) }),
        upgradesAutomatic,
    });
    const persist = () => {
        try {
            localStorage.setItem(PREMIUM_CREW_STORAGE_KEY, JSON.stringify(draft()));
        } catch {
            /* Keep the working crew in memory. */
        }
        const current = new URL(location.href);
        if (current.searchParams.has("crew")) {
            const updated = new URL(premiumCrewShareUrl(current, draft()));
            updated.hash = current.hash;
            window.history.replaceState(null, "", updated.href);
        }
    };
    const announce = (message: string) => {
        const status = root.querySelector<HTMLElement>(".premium-crew-toolbar [role=status]");
        if (status) status.textContent = message;
    };
    const loadPlanner = async () => {
        if (planner || plannerLoading || plannerFailed) return;
        plannerLoading = true;
        try {
            planner = (await import("@heroesofcrypto/common/src/ai/placement/adapter")).finalizeA19Placement;
        } catch {
            plannerFailed = true;
        } finally {
            plannerLoading = false;
        }
        refresh(false);
        if (plannerFailed)
            announce(
                t(
                    "Game AI could not load. Click Randomize enemy to retry.",
                    "Не удалось загрузить игровой ИИ. Нажмите «Случайный враг» для повтора.",
                    "游戏 AI 加载失败。请点击「随机敌方」重试。",
                ),
            );
    };
    const refreshRecommendations = () => {
        const target = root.querySelector<HTMLElement>("[data-crew-recommendations]");
        if (target)
            target.innerHTML = renderPremiumCrewRecommendations(
                ids,
                slot,
                recommendationCategory,
                catalog,
                getData()?.library,
                lang,
                getMinimumFamilies(),
                history,
                equipped,
                synergyVariants,
            );
    };
    const refreshRoster = () => {
        const roster = root.querySelector<HTMLElement>("[data-crew-roster]");
        if (!roster) return;
        roster.innerHTML = renderPremiumCrewRoster(
            ids,
            slot,
            catalog,
            getData()?.library,
            lang,
            faction,
            history,
            rosterAllLevels,
        );
        root.querySelectorAll<HTMLButtonElement>("[data-crew-slot]").forEach((button) => {
            const active = Number(button.dataset.crewSlot) === slot;
            button.setAttribute("aria-pressed", String(active));
            button.closest(".premium-crew-slot")?.classList.toggle("premium-crew-slot-active", active);
        });
        refreshRecommendations();
    };
    const selectSlot = (index: number, scroll = false) => {
        if (!Number.isInteger(index) || index < 0 || index >= CREW_LEVELS.length) return;
        slot = index;
        refreshRoster();
        if (scroll)
            root.querySelector(".premium-crew-roster-heading")?.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    const renderEvidence = (box: HTMLElement, packet: { families: number; score: number | null }) => {
        const score = packet.score === null ? "" : pct(packet.score);
        box.innerHTML = `<details class="premium-crew-notes"><summary>${packet.families ? t(`${packet.families} recorded battle ${packet.families === 1 ? "pair" : "pairs"}`, `Записанных пар боёв: ${packet.families}`, `已记录${packet.families}组对战`) : t("This crew has no recorded battles yet", "Этот состав ещё не встречался в записях", "此阵容尚无战斗记录")}</summary><p>${packet.families >= 50 && packet.score !== null ? t(`${score} historical battle score for this exact crew.`, `${score} — исторический результат именно этого состава.`, `此确切阵容的历史战斗得分：${score}。`) : t("More battles are needed to compare this exact crew’s performance. Each unit’s hover shows the population used for its recorded score.", "Для сравнения результатов точного состава нужно больше боёв. При наведении на отряд указана выборка для его результата.", "需要更多战斗才能比较此确切阵容的表现。将鼠标悬停在单位上，可查看其记录得分所用的样本。")}</p></details>`;
    };
    const checkEvidence = async () => {
        controller?.abort();
        const box = root.querySelector<HTMLElement>("[data-crew-evidence]"),
            data = getData();
        const token = getAuthToken();
        if (!box || ids.length !== 6 || !data?.snapshot || !data.library || !token) return;
        const current = new AbortController();
        controller = current;
        const query = new URLSearchParams({
            snapshot: data.snapshot.snapshotId,
            cohort: data.library.scope.cohort,
            units: [...ids].sort((a, b) => a - b).join(","),
            map: String(data.library.scope.map ?? "all"),
        });
        const cacheKey = token + ":" + query;
        const cached = evidenceCache.get(cacheKey);
        if (cached) return renderEvidence(box, cached);
        box.textContent = t("Checking recorded games…", "Проверяем записанные бои…", "正在检查记录的对局…");
        try {
            const response = await fetch(`${evidenceUrl()}?${query}`, {
                headers: { Authorization: token, Accept: "application/json" },
                cache: "no-store",
                signal: AbortSignal.any([current.signal, AbortSignal.timeout(8000)]),
            });
            if (!response.ok) throw new Error("Crew history unavailable");
            const packet = (await response.json()) as {
                snapshotId: string;
                ownUnits: number[];
                families: number;
                score: number | null;
                cohort: string;
                map: string;
            };
            if (current.signal.aborted || !box.isConnected) return;
            if (
                packet.snapshotId !== data.snapshot.snapshotId ||
                packet.cohort !== data.library.scope.cohort ||
                packet.map !== String(data.library.scope.map ?? "all") ||
                JSON.stringify(packet.ownUnits) !== JSON.stringify([...ids].sort((a, b) => a - b)) ||
                !Number.isSafeInteger(packet.families) ||
                packet.families < 0 ||
                (packet.score !== null && (!Number.isFinite(packet.score) || packet.score < 0 || packet.score > 1)) ||
                (packet.families === 0 && packet.score !== null)
            )
                throw new Error("Crew history does not match this selection");
            if (evidenceCache.size >= 32) evidenceCache.delete(evidenceCache.keys().next().value!);
            evidenceCache.set(cacheKey, packet);
            renderEvidence(box, packet);
        } catch {
            if (!current.signal.aborted && box.isConnected)
                box.textContent = t(
                    "Crew-specific battle history isn’t available.",
                    "История боёв этого состава недоступна.",
                    "此阵容的专属战斗历史暂不可用。",
                );
        }
    };
    const expectedHistory = () => {
        const data = getData();
        return data?.snapshot && data.library
            ? {
                  snapshotId: data.snapshot.snapshotId,
                  sourceSha256: data.snapshot.sourceSha256,
                  cohort: data.library.scope.cohort,
                  map: String(data.library.scope.map ?? "all"),
                  ownUnits: [...ids],
                  enemyUnits: [...enemyIds],
              }
            : undefined;
    };
    const checkHistory = async () => {
        historyController?.abort();
        const expected = expectedHistory(),
            token = getAuthToken();
        if (!expected || !token) return;
        const key = token + JSON.stringify(expected);
        const cached = historyCache.get(key);
        if (cached) {
            if (history !== cached) {
                history = cached;
                refresh(false);
            }
            return;
        }
        const current = new AbortController();
        historyController = current;
        const params = new URLSearchParams({
            snapshot: expected.snapshotId,
            cohort: expected.cohort,
            map: expected.map,
            units: expected.ownUnits.join(","),
            enemy: expected.enemyUnits.join(","),
        });
        try {
            const response = await fetch(`${evidenceUrl()}/picks?${params}`, {
                headers: { Authorization: token, Accept: "application/json" },
                cache: "no-store",
                signal: AbortSignal.any([current.signal, AbortSignal.timeout(8000)]),
            });
            if (!response.ok) return;
            const value: unknown = await response.json();
            if (
                current.signal.aborted ||
                JSON.stringify(expectedHistory()) !== JSON.stringify(expected) ||
                getAuthToken() !== token ||
                !validCrewHistory(value, expected, catalog)
            )
                return;
            if (historyCache.size >= 32) historyCache.delete(historyCache.keys().next().value!);
            historyCache.set(key, value);
            history = value;
            refresh(false);
        } catch {
            /* Unit-level SQLite library results remain visible when co-play history is unavailable. */
        }
    };
    /** Ask the server for the ranked AI's plan for this crew (the same plan in-game Premium shows). */
    const checkUpgrades = async (map: number, artifacts: readonly number[]) => {
        const token = getAuthToken();
        if (!ids.length || !token) {
            upgradesController?.abort();
            upgradesKey = "";
            aiUpgrades = undefined;
            upgradesStatus = "unavailable";
            return;
        }
        const params = new URLSearchParams({
            units: ids.join(","),
            enemy: enemyIds.join(","),
            map: String(map),
            doctrine: String(CREW_UPGRADE_DOCTRINE),
            artifacts: artifacts.join(","),
            synergies: CREW_SYNERGY_FACTIONS.map((item) => synergyVariants[item] ?? 1).join(","),
        });
        const key = token + ":" + params;
        if (key === upgradesKey || key === upgradesPending) return;
        const apply = (plan: CrewUpgrade[]) => {
            upgradesKey = key;
            aiUpgrades = plan;
            upgradesStatus = "ready";
            if (upgradesAutomatic) upgrades = plan.map((choice) => ({ ...choice }));
            refresh(false);
        };
        const cached = upgradesCache.get(key);
        if (cached) return apply(cached);
        upgradesController?.abort();
        const current = new AbortController();
        upgradesController = current;
        upgradesPending = key;
        try {
            const response = await fetch(`${evidenceUrl()}/upgrades?${params}`, {
                headers: { Authorization: token, Accept: "application/json" },
                cache: "no-store",
                signal: AbortSignal.any([current.signal, AbortSignal.timeout(8000)]),
            });
            if (!response.ok) throw new Error("Crew upgrades unavailable");
            const body = (await response.json()) as { ownUnits?: unknown; augments?: unknown };
            const plan = normalizeCrewUpgrades(body.augments);
            if (current.signal.aborted) return;
            if (!plan || JSON.stringify(body.ownUnits) !== JSON.stringify(ids))
                throw new Error("Invalid crew upgrades");
            if (upgradesCache.size >= 32) upgradesCache.delete(upgradesCache.keys().next().value!);
            upgradesCache.set(key, plan);
            apply(plan);
        } catch {
            if (current.signal.aborted) return;
            upgradesKey = key;
            aiUpgrades = undefined;
            upgradesStatus = "unavailable";
            refresh(false);
        } finally {
            if (upgradesPending === key) upgradesPending = "";
        }
    };
    const refresh = (loadHistory = true) => {
        const target = root.querySelector<HTMLElement>("[data-crew-content]");
        if (!target) return;
        const focusKeys = [
            "data-crew-roster-pick",
            "data-crew-randomize",
            "data-crew-recommendation",
            "data-crew-combo",
            "data-crew-artifact",
            "data-crew-artifact-tier",
            "data-crew-artifacts-auto",
            "data-crew-synergy",
            "data-crew-synergy-variant",
            "data-crew-synergies-recommended",
            "data-crew-upgrade",
            "data-crew-upgrade-level",
            "data-crew-upgrades-ai",
        ];
        const focused = target.querySelector<HTMLButtonElement>(
            [
                ...focusKeys.map((key) => `[${key}]:focus-visible`),
                ".premium-crew-slots [data-crew-slot]:focus-visible",
            ].join(","),
        );
        const scrollToCrew = !initialized && location.hash === "#premium-crew";
        if (!initialized) {
            ids = samplePremiumCrew(getData()?.library, catalog, ids);
            initialized = true;
        }
        if (getData()?.library) battlefield = String(getData()!.library!.scope.map ?? "all") as CrewBattlefield;
        if (enemyIds.length) enemyIds = randomPremiumEnemy(ids, catalog, Math.random, enemyIds);
        const expected = expectedHistory();
        if (!expected || !validCrewHistory(history, expected, catalog)) history = undefined;
        const data = getData();
        synergyVariants = Object.fromEntries(
            resolveCrewSynergies(ids, catalog, synergiesAutomatic ? {} : synergyVariants, data?.library, history).map(
                (item) => [item.faction, item.variant],
            ),
        );
        artifactIds = artifactIds.map((id, index) => {
            const item = catalog.artifacts[`${index + 1}:${id}`];
            return item && premiumCrewArtifactBenefit(item.slug, ids, lang).names.length ? id : 0;
        }) as [number, number];
        const plan = premiumCrewBoardPlan(
            ids,
            enemyIds,
            catalog,
            "auto",
            battlefield === "all" ? 1 : Number(battlefield),
            planner,
            data?.library,
            history,
            artifactIds,
            synergyVariants,
            upgrades,
        );
        equipped = plan.own.input.artifacts;
        target.innerHTML = renderPremiumCrew(
            ids,
            catalog,
            lang,
            "auto",
            battlefield === "all" ? 1 : Number(battlefield),
            !!getData()?.library,
            getData()?.library,
            history,
            enemyIds,
            planner,
            plan,
            ids.length ? renderCrewUpgrades(upgrades, aiUpgrades, upgradesAutomatic, upgradesStatus, lang) : "",
        );
        const automaticSynergies = target.querySelector<HTMLButtonElement>("[data-crew-synergies-recommended]");
        if (automaticSynergies) {
            automaticSynergies.setAttribute("aria-pressed", String(synergiesAutomatic));
            automaticSynergies.textContent = synergiesAutomatic
                ? t("Recommended ✓", "Рекомендации ✓", "推荐 ✓")
                : t("Use recommendations", "По рекомендациям", "使用推荐");
        }
        if (enemyIds.length && !planner && !plannerFailed) void loadPlanner();
        const randomize = target.querySelector<HTMLButtonElement>("[data-crew-randomize]");
        if (randomize && plannerLoading) {
            randomize.setAttribute("aria-disabled", "true");
            randomize.setAttribute("aria-busy", "true");
            randomize.textContent = t("Loading game AI…", "Загрузка игрового ИИ…", "正在加载游戏 AI…");
        }
        refreshRoster();
        if (focused) {
            const keys = focusKeys.filter((key) => focused.hasAttribute(key));
            const selector = keys.length
                ? keys.map((key) => `[${key}="${focused.getAttribute(key)}"]`).join("")
                : `.premium-crew-slots [data-crew-slot="${focused.dataset.crewSlot}"]`;
            target.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
        }
        persist();
        strategy.update(
            strategyEnabled && data?.entitlement.active
                ? premiumCrewStrategyRequest(
                      plan,
                      catalog,
                      lang,
                      data.snapshot && data.library
                          ? {
                                snapshotId: data.snapshot.snapshotId,
                                ...data.library.scope,
                                minimumFamilies: getMinimumFamilies(),
                            }
                          : undefined,
                      data.snapshot?.sourceSha256,
                  )
                : undefined,
        );
        void checkEvidence();
        void checkUpgrades(battlefield === "all" ? 1 : Number(battlefield), equipped);
        if (loadHistory) void checkHistory();
        if (scrollToCrew) target.closest("#premium-crew")?.scrollIntoView({ block: "start" });
    };
    const setCrew = (next: number[]) => {
        ids = normalizePremiumCrewDraft({ ...draft(), ids: next }, catalog).ids;
        refresh();
    };
    root.addEventListener("click", (event) => {
        const button = (event.target as Element).closest<HTMLButtonElement>("button");
        if (!button) return;
        if (button.hasAttribute("data-crew-synergy")) {
            const faction = button.dataset.crewSynergy as CrewSynergyFaction;
            const variant = Number(button.dataset.crewSynergyVariant);
            if (!CREW_SYNERGY_FACTIONS.includes(faction) || (variant !== 1 && variant !== 2)) return;
            synergyVariants = { ...synergyVariants, [faction]: variant };
            synergiesAutomatic = false;
            refresh(false);
            announce(
                t(
                    "Synergy selected · formation recalculated",
                    "Синергия выбрана · расстановка пересчитана",
                    "已选择羁绊 · 阵型已重新计算",
                ),
            );
            root.querySelector<HTMLButtonElement>(
                `[data-crew-synergy="${faction}"][data-crew-synergy-variant="${variant}"]`,
            )?.focus({ preventScroll: true });
        }
        if (button.hasAttribute("data-crew-upgrade")) {
            const kind = button.dataset.crewUpgrade as CrewUpgradeKind;
            const level = Number(button.dataset.crewUpgradeLevel);
            if (!CREW_UPGRADE_KINDS.includes(kind) || !Number.isInteger(level)) return;
            const next = setCrewUpgradeLevel(upgrades, kind, level);
            if (!next)
                return announce(
                    t(
                        `Not enough points: Battle Trance has ${CREW_UPGRADE_BUDGET}. Lower another upgrade first.`,
                        `Не хватает очков: у перка «Боевой транс» их ${CREW_UPGRADE_BUDGET}. Сначала уменьшите другое усиление.`,
                        `点数不足：「战斗恍惚」只有${CREW_UPGRADE_BUDGET}点。请先降低其他强化。`,
                    ),
                );
            upgrades = next;
            upgradesAutomatic = false;
            refresh(false);
            announce(
                t(
                    "Upgrades changed · formation recalculated",
                    "Усиления изменены · расстановка пересчитана",
                    "强化已更改 · 阵型已重新计算",
                ),
            );
        }
        if (button.hasAttribute("data-crew-upgrades-ai")) {
            upgradesAutomatic = true;
            if (aiUpgrades) upgrades = aiUpgrades.map((choice) => ({ ...choice }));
            refresh(false);
        }
        if (button.hasAttribute("data-crew-synergies-recommended")) {
            synergiesAutomatic = true;
            refresh(false);
            root.querySelector<HTMLButtonElement>("[data-crew-synergies-recommended]")?.focus({ preventScroll: true });
        }
        if (button.hasAttribute("data-crew-recommendation-minimum")) {
            const minimum = Number(button.dataset.crewRecommendationMinimum);
            const filter = root.querySelector<HTMLSelectElement>('[data-premium-filters] select[name="minimum"]');
            if (![1, 20].includes(minimum) || !filter) return;
            filter.value = String(minimum);
            filter.dispatchEvent(new Event("change", { bubbles: true }));
            root.querySelector<HTMLButtonElement>(`[data-crew-recommendation="${recommendationCategory}"]`)?.focus({
                preventScroll: true,
            });
        }
        if (button.hasAttribute("data-crew-recommendation")) {
            const category = button.dataset.crewRecommendation as CrewRecommendationCategory;
            if (!CREW_RECOMMENDATION_CATEGORIES.includes(category)) return;
            recommendationCategory = category;
            refreshRecommendations();
            root.querySelector<HTMLButtonElement>(`[data-crew-recommendation="${category}"]`)?.focus({
                preventScroll: true,
            });
        }
        if (button.hasAttribute("data-crew-combo")) {
            const picks = (button.dataset.crewCombo ?? "").split(",").map(Number);
            const draft = premiumCrewComboDraft(ids, picks, catalog, slot);
            if (!draft) return;
            faction = undefined;
            setCrew(draft.ids);
            const picked = picks.map((id) => catalog.units[id].name).join(" + ");
            announce(t(`Picked ${picked}`, `Выбраны ${picked}`, `已选择${picked}`));
            root.querySelector<HTMLButtonElement>(`[data-crew-recommendation="${recommendationCategory}"]`)?.focus({
                preventScroll: true,
            });
        }
        if (button.hasAttribute("data-crew-artifact")) {
            const tier = Number(button.dataset.crewArtifactTier),
                id = Number(button.dataset.crewArtifact);
            const item = catalog.artifacts[`${tier}:${id}`];
            if (![1, 2].includes(tier) || !item || !premiumCrewArtifactBenefit(item.slug, ids, lang).names.length)
                return;
            artifactIds[tier - 1] = id;
            refresh(false);
            announce(t(`Equipped ${item.name}`, `Выбран «${item.name}»`, `已装备${item.name}`));
            root.querySelector<HTMLButtonElement>(
                `[data-crew-artifact-tier="${tier}"][data-crew-artifact="${id}"]`,
            )?.focus({ preventScroll: true });
        }
        if (button.hasAttribute("data-crew-artifacts-auto")) {
            artifactIds = [0, 0];
            refresh(false);
            root.querySelector<HTMLButtonElement>("[data-crew-artifacts-auto]")?.focus({ preventScroll: true });
        }
        if (button.hasAttribute("data-crew-strategy-retry")) strategy.retry();
        if (button.hasAttribute("data-crew-randomize")) {
            if (plannerLoading) return;
            enemyIds = randomPremiumEnemy(ids, catalog);
            artifactIds = [0, 0];
            synergiesAutomatic = true;
            historyController?.abort();
            history = undefined;
            plannerFailed = false;
            refresh();
            root.querySelector<HTMLButtonElement>("[data-crew-randomize]")?.focus({ preventScroll: true });
            announce(
                enemyIds.length
                    ? ids.length !== 6
                        ? t(
                              "Enemy crew ready · complete your six picks",
                              "Армия врага готова · выберите шесть отрядов",
                              "敌方阵容已就绪 · 请选满六个单位",
                          )
                        : planner
                          ? t(
                                "New enemy · artifacts, synergies and formation refreshed",
                                "Новый враг · артефакты, синергии и расстановка обновлены",
                                "新的敌方 · 神器、羁绊与阵型已刷新",
                            )
                          : t(
                                "Enemy crew randomized · loading game AI…",
                                "Случайный враг выбран · загрузка игрового ИИ…",
                                "已随机生成敌方阵容 · 正在加载游戏 AI…",
                            )
                    : t(
                          "Not enough unpicked units for an enemy crew",
                          "Недостаточно свободных отрядов для армии врага",
                          "未被选择的单位不足以组成敌方阵容",
                      ),
            );
        }
        if (button.hasAttribute("data-crew-slot")) {
            faction = undefined;
            selectSlot(Number(button.dataset.crewSlot), button.classList.contains("premium-crew-token"));
        }
        if (button.hasAttribute("data-crew-remove") || button.hasAttribute("data-crew-roster-pick")) {
            const id = button.hasAttribute("data-crew-remove")
                ? premiumCrewSlots(ids, catalog)[Number(button.dataset.crewRemove)]
                : Number(button.dataset.crewRosterPick);
            const item = id === undefined ? undefined : catalog.units[id];
            if (!item?.kit?.amount || id === undefined) return;
            faction = undefined;
            if (ids.includes(id)) {
                const remaining = ids.filter((value) => value !== id);
                slot = premiumCrewSlots(remaining, catalog).findIndex(
                    (value, index) => value === undefined && CREW_LEVELS[index] === item.level,
                );
                setCrew(remaining);
                announce(
                    t(
                        `${item.name} removed · ${ids.length} / 6 units`,
                        `«${item.name}» убран · ${ids.length} / 6 отрядов`,
                        `已移除${item.name} · ${ids.length} / 6 个单位`,
                    ),
                );
            } else {
                const target = Number(button.dataset.crewTargetSlot);
                if (
                    !Number.isInteger(target) ||
                    target < 0 ||
                    target >= CREW_LEVELS.length ||
                    CREW_LEVELS[target] !== item.level
                )
                    return;
                const slots = premiumCrewSlots(ids, catalog);
                const fillingEmpty = slots[target] === undefined;
                slots[target] = id;
                const next = slots.findIndex((value) => value === undefined);
                slot = fillingEmpty && next >= 0 ? next : (target + 1) % CREW_LEVELS.length;
                setCrew(slots.filter((value): value is number => value !== undefined));
                announce(
                    t(
                        `${item.name} picked · ${ids.length} / 6 units`,
                        `«${item.name}» выбран · ${ids.length} / 6 отрядов`,
                        `已选择${item.name} · ${ids.length} / 6 个单位`,
                    ),
                );
            }
            if (event.detail === 0)
                root.querySelector<HTMLButtonElement>(".premium-crew-suggestion-1")?.focus({ preventScroll: true });
        }
        if (button.hasAttribute("data-crew-sample") && getData()?.library) {
            faction = undefined;
            slot = 0;
            setCrew(samplePremiumCrew(getData()!.library!, catalog));
        }
        if (button.hasAttribute("data-crew-faction")) {
            faction = button.dataset.crewFaction!;
            const next = premiumCrewFactionSlot(ids, faction, catalog, getData()?.library, history);
            if (next === undefined)
                return announce(
                    t("No legal pick for this bonus", "Нет доступного выбора для бонуса", "没有可满足此加成的合法选择"),
                );
            selectSlot(next, true);
        }
        if (button.hasAttribute("data-crew-roster-all")) {
            faction = undefined;
            refreshRoster();
        }
        if (button.hasAttribute("data-crew-roster-levels")) {
            rosterAllLevels = !rosterAllLevels;
            refreshRoster();
            root.querySelector<HTMLButtonElement>("[data-crew-roster-levels]")?.focus();
        }
        if (button.hasAttribute("data-crew-clear")) {
            faction = undefined;
            slot = 0;
            setCrew([]);
            root.querySelector<HTMLButtonElement>("[data-crew-slot]")?.focus();
        }
        if (button.hasAttribute("data-crew-share")) {
            const link = premiumCrewShareUrl(new URL(location.href), draft());
            void (async () => {
                try {
                    await navigator.clipboard.writeText(link);
                    announce(t("Crew link copied", "Ссылка на состав скопирована", "阵容链接已复制"));
                } catch {
                    const fallback = root.querySelector<HTMLElement>("[data-crew-share-fallback]")!;
                    fallback.hidden = false;
                    const input = fallback.querySelector<HTMLInputElement>("input")!;
                    input.value = link;
                    input.focus();
                    input.select();
                    announce(t("Copy the link below", "Скопируйте ссылку ниже", "请复制下方链接"));
                }
            })();
        }
        if (button.hasAttribute("data-add-crew")) {
            const id = Number(button.dataset.addCrew),
                item = catalog.units[id],
                slots = premiumCrewSlots(ids, catalog);
            if (!item || ids.includes(id))
                return announce(t("Already in your crew", "Уже в вашей армии", "已在你的阵容中"));
            const index = CREW_LEVELS.findIndex((level, i) => level === item.level && slots[i] === undefined);
            if (index < 0)
                return announce(
                    t(
                        `Level ${item.level} slots are full. Choose a slot to replace.`,
                        `Все слоты ${item.level}-го уровня заняты. Выберите слот для замены.`,
                        `${item.level}级栏位已满。请选择要替换的栏位。`,
                    ),
                );
            slots[index] = id;
            setCrew(slots.filter((value): value is number => value !== undefined));
            root.querySelector("#premium-crew")?.scrollIntoView({ block: "start", behavior: "smooth" });
        }
    });
    return {
        battlefield: saved.battlefield,
        refresh() {
            strategyEnabled = true;
            refresh();
        },
        suspend() {
            strategyEnabled = false;
            strategy.suspend();
            controller?.abort();
            historyController?.abort();
            history = undefined;
            upgradesController?.abort();
            upgradesKey = "";
            upgradesPending = "";
        },
    };
}
