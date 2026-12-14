import { initPremiumAi } from "./premium-ai-panel";
import { fetchMetaStats } from "./meta-stats-client";
import { verifiedParallelRead } from "./verified-parallel-read";
import { initPremiumCrew } from "./premium-crew-panel";
import { renderPremiumMatchups } from "./premium-insights";
import { getAuthToken, onAuthStateChange } from "./auth-state";
import { documentLanguage, intlLocale } from "./localization";
import type { Language } from "./site-data";
import {
    premiumApiUrl,
    premiumText,
    type PremiumCatalog,
    type PremiumEntitlement,
    type PremiumLibraryResponse,
} from "./premium-library";
import {
    renderPremiumArtifacts,
    renderPremiumCombos,
    renderPremiumDashboard,
    renderPremiumUnits,
    type PremiumView,
} from "./premium-render";

export function initPremiumPage(): void {
    const root = document.querySelector<HTMLElement>("[data-premium-page]");
    if (!root) return;
    // site-data is not imported here: its value exports pull the whole unit and spell catalogue into the bundle.
    const lang: Language =
        (["en", "ru", "zh"] as const).find((language) => language === root.dataset.language) ?? documentLanguage();
    const t = premiumText(lang);
    const locale = intlLocale(lang);
    const catalog = JSON.parse(document.getElementById("premium-catalog")!.textContent!) as PremiumCatalog;
    const status = root.querySelector<HTMLElement>("[data-premium-status]")!;
    const retry = root.querySelector<HTMLButtonElement>("[data-premium-retry]")!;
    const gate = root.querySelector<HTMLElement>("[data-premium-gate]")!;
    const login = root.querySelector<HTMLAnchorElement>("[data-premium-login]")!;
    const workspace = root.querySelector<HTMLElement>("[data-premium-workspace]")!;
    const rankedStatus = root.querySelector<HTMLElement>("[data-premium-ranked-status]");
    const rankedUnits = root.querySelector<HTMLUListElement>("[data-premium-ranked-units]");
    if (rankedStatus && rankedUnits) {
        void fetchMetaStats().then((stats) => {
            if (
                !stats ||
                !Number.isSafeInteger(stats.games) ||
                !Number.isSafeInteger(stats.windowDays) ||
                !Array.isArray(stats.creatures)
            ) {
                rankedStatus.textContent = t(
                    "Ranked results are temporarily unavailable.",
                    "Рейтинговые результаты временно недоступны.",
                    "排位结果暂时无法获取。",
                );
                return;
            }
            const count = new Intl.NumberFormat(locale).format(stats.games);
            rankedStatus.textContent = stats.games
                ? t(
                      `${count} completed ranked matches in the last ${stats.windowDays} days. Most fielded creatures by share of armies.`,
                      `${count} {завершённый рейтинговый матч|завершённых рейтинговых матча|завершённых рейтинговых матчей} за последние ${stats.windowDays} {день|дня|дней}. Самые частые существа по доле армий.`,
                      `近${stats.windowDays}天内共完成${count}场排位对局。以下是在军队中出场最多的生物。`,
                  )
                : t(
                      `No completed ranked matches in the last ${stats.windowDays} days.`,
                      `За последние ${stats.windowDays} {день|дня|дней} нет завершённых рейтинговых матчей.`,
                      `近${stats.windowDays}天内没有已完成的排位对局。`,
                  );
            const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
            const mostFielded = [...stats.creatures]
                .filter(({ games }) => games > 0)
                .sort((a, b) => b.games - a.games || a.creatureId - b.creatureId)
                .slice(0, 4);
            rankedUnits.replaceChildren(
                ...mostFielded.map(({ creatureId, name, pickRatePct }) => {
                    const item = document.createElement("li");
                    item.textContent = `${catalog.units[creatureId]?.name ?? name} · ${percent.format(pickRatePct / 100)}`;
                    return item;
                }),
            );
            rankedUnits.hidden = mostFielded.length === 0;
        });
    }
    const content = root.querySelector<HTMLElement>("[data-premium-content]")!;
    const form = root.querySelector<HTMLFormElement>("[data-premium-filters]")!;
    const refresh = root.querySelector<HTMLElement>("[data-premium-refresh]")!;
    const refreshStatus = root.querySelector<HTMLElement>("[data-premium-refresh-status]")!;
    const refreshRetry = root.querySelector<HTMLButtonElement>("[data-premium-refresh-retry]")!;
    const select = (name: string) => form.elements.namedItem(name) as HTMLSelectElement;
    const view: PremiumView = { lang, minimum: 50, search: "", level: "", sort: "confidence", combo: "pairs", tier: 1 };
    let data: PremiumLibraryResponse | undefined;
    let controller: AbortController | undefined;
    let currentToken: string | null = null;
    let busy = false;
    let scopeUnsettled = false;
    let entitlement: PremiumEntitlement | undefined;
    const url = (resource: "account" | "library" | "crew") =>
        premiumApiUrl(resource, {
            hostname: location.hostname,
            protocol: location.protocol,
            port: import.meta.env.VITE_ARENA_SAME_HOST_API_PORT,
            api: import.meta.env.VITE_HOST_GAME_API || import.meta.env.VITE_GAME_API,
            production:
                import.meta.env.VITE_IS_PROD === "true" ||
                (import.meta.env.VITE_IS_PROD !== "false" && import.meta.env.PROD === true),
        });
    const ai = initPremiumAi(root, lang, () => void load(), catalog);
    const crew = initPremiumCrew(
        root,
        catalog,
        lang,
        () => data,
        () => url("crew"),
        () => view.minimum,
        () => void load(),
    );
    select("map").value = crew.battlefield;
    const updateAi = () => {
        const snapshot = data?.snapshot;
        const library = data?.library;
        form.hidden = !library;
        refresh.hidden = !library;
        root.querySelectorAll<HTMLAnchorElement>("[data-premium-library-nav]").forEach((link) => {
            link.hidden = !library && link.hash !== "#premium-crew";
        });
        ai.setAccess(
            entitlement?.active === true,
            snapshot && library
                ? { snapshotId: snapshot.snapshotId, ...library.scope, minimumFamilies: view.minimum }
                : undefined,
            snapshot && library
                ? [
                      snapshot?.studyProfile.replace("premium-", ""),
                      select("cohort").selectedOptions[0]?.text,
                      select("map").selectedOptions[0]?.text,
                      t(`${view.minimum}+ battle pairs`, `${view.minimum}+ пар боёв`, `${view.minimum}+组对战`),
                  ]
                      .filter(Boolean)
                      .join(" · ")
                : t(
                      "Game rules and strategy · statistical library not yet available",
                      "Правила игры и стратегии · статистическая библиотека пока недоступна",
                      "游戏规则与策略 · 统计资料库暂不可用",
                  ),
        );
    };
    const clear = () => {
        crew.suspend();
        ai.setAccess(false);
        workspace.hidden = true;
        content.replaceChildren();
        scopeUnsettled = false;
        refreshStatus.textContent = "";
        refreshRetry.hidden = true;
        data = undefined;
    };
    const locked = (signedIn: boolean) => {
        clear();
        gate.hidden = false;
        retry.hidden = true;
        login.hidden = signedIn;
        status.textContent = signedIn
            ? t(
                  "Premium is not active on this account.",
                  "На этом аккаунте Премиум не активен.",
                  "此账号未开通高级版。",
              )
            : t(
                  "Sign in on this website to check Premium or calibration access. Your game login is separate.",
                  "Войдите на этом сайте, чтобы проверить Премиум или доступ на время калибровки. Вход в игру выполняется отдельно.",
                  "请在本网站登录，以查看高级版或定级赛期间的使用权限。游戏内的登录与本网站相互独立。",
              );
    };
    const activeStatus = () =>
        entitlement?.reason === "calibration"
            ? t(
                  "Premium included · calibration access",
                  "Премиум включён · доступ на время калибровки",
                  "高级版已包含 · 定级赛期间可用",
              )
            : entitlement?.reason === "test"
              ? t("Premium active · test access", "Премиум активен · тестовый доступ", "高级版已开通 · 测试权限")
              : t(
                    "Premium active · strategy guidance",
                    "Премиум активен · стратегические подсказки",
                    "高级版已开通 · 策略指导",
                );
    const request = async (endpoint: string, token: string, signal: AbortSignal) => {
        const response = await fetch(endpoint, {
            signal,
            cache: "no-store",
            headers: { Accept: "application/json", Authorization: token, "x-request-id": crypto.randomUUID() },
        });
        if (response.status === 401 || response.status === 403) throw new Error(`access:${response.status}`);
        if (!response.ok) throw new Error(`service:${response.status}`);
        return response.json();
    };
    const load = async (recheckOnly = false) => {
        const token = getAuthToken();
        if (recheckOnly && busy && token === currentToken) return;
        controller?.abort();
        controller = new AbortController();
        const signal = controller.signal;
        const controllerForRequest = controller;
        const timeout = setTimeout(() => controllerForRequest.abort(new Error("timeout")), 20000);
        const sessionChanged = token !== currentToken;
        const keepResults = !recheckOnly && !sessionChanged && Boolean(data?.library);
        const isCurrent = () => controller === controllerForRequest && getAuthToken() === token;
        currentToken = token;
        busy = true;
        retry.hidden = true;
        if (keepResults) {
            crew.suspend();
            scopeUnsettled = true;
            refreshRetry.hidden = true;
            refreshStatus.textContent = t(
                "Updating filters. Showing previous results.",
                "Обновляем фильтры. Пока показаны предыдущие результаты.",
                "正在更新筛选条件，暂时显示之前的结果。",
            );
            ai.setAccess(
                true,
                undefined,
                t("Updating battle results…", "Обновляем результаты боёв…", "正在更新战斗结果…"),
                false,
            );
        } else if (sessionChanged || !recheckOnly) {
            clear();
            gate.hidden = true;
            login.hidden = true;
        }
        if (!token) {
            locked(false);
            busy = false;
            content.setAttribute("aria-busy", "false");
            clearTimeout(timeout);
            return;
        }
        if (!keepResults && !recheckOnly) {
            status.textContent = t(
                "Loading your Premium library…",
                "Загружаем библиотеку Премиума…",
                "正在加载你的高级版资料库…",
            );
        }
        const params = new URLSearchParams({ cohort: select("cohort").value, map: select("map").value });
        if (select("snapshot").value) params.set("snapshot", select("snapshot").value);
        if (!recheckOnly || sessionChanged || !data) content.setAttribute("aria-busy", "true");
        let accountVerified = false;
        const verifyAccount = async () => {
            const account = (await request(url("account"), token, signal)) as { entitlement: PremiumEntitlement };
            if (!isCurrent()) return false;
            signal.throwIfAborted();
            if (typeof account.entitlement?.active !== "boolean") throw new Error("invalid account response");
            entitlement = account.entitlement;
            if (!entitlement.active) {
                locked(true);
                return false;
            }
            accountVerified = true;
            return true;
        };
        try {
            if (recheckOnly && !sessionChanged && data) {
                if (await verifyAccount()) status.textContent = activeStatus();
                return;
            }
            const read = await verifiedParallelRead(
                verifyAccount,
                (librarySignal) =>
                    request(`${url("library")}?${params}`, token, librarySignal) as Promise<PremiumLibraryResponse>,
                signal,
            );
            if (!read.verified) return;
            const result = read.value;
            if (!isCurrent()) return;
            signal.throwIfAborted();
            if (!result.entitlement?.active) {
                locked(true);
                return;
            }
            if (!Array.isArray(result.snapshots) || !("library" in result)) throw new Error("invalid library response");
            const markup = renderPremiumDashboard(result, catalog, view);
            select("snapshot").replaceChildren(
                ...result.snapshots.map(
                    (snapshot) =>
                        new Option(
                            `${snapshot.createdAt && Number.isFinite(Date.parse(snapshot.createdAt)) ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(snapshot.createdAt)) : snapshot.studyProfile.replace("premium-", "")} · ${t(`${snapshot.fights.toLocaleString(locale)} battles`, `${snapshot.fights.toLocaleString(locale)} {бой|боя|боёв}`, `${snapshot.fights.toLocaleString(locale)}场战斗`)}`,
                            snapshot.snapshotId,
                            false,
                            snapshot.snapshotId === result.snapshot?.snapshotId,
                        ),
                ),
            );
            data = result;
            scopeUnsettled = false;
            gate.hidden = true;
            workspace.hidden = false;
            content.innerHTML = markup;
            crew.refresh();
            updateAi();
            refreshStatus.textContent = keepResults
                ? t("Results updated.", "Результаты обновлены.", "结果已更新。")
                : "";
            status.textContent = activeStatus();
            if (!result.library) retry.hidden = false;
        } catch (error) {
            if (!isCurrent()) return;
            if (error instanceof Error && error.message.startsWith("access:")) {
                locked(error.message !== "access:401");
                if (error.message === "access:401")
                    status.textContent = t(
                        "Your session could not be verified. Sign in again.",
                        "Не удалось проверить сеанс. Войдите снова.",
                        "无法验证你的登录状态，请重新登录。",
                    );
            } else if (keepResults && accountVerified) {
                refreshStatus.textContent = t(
                    "Couldn’t update filters. Showing previous results.",
                    "Не удалось обновить фильтры. Показаны предыдущие результаты.",
                    "无法更新筛选条件，当前显示的是之前的结果。",
                );
                refreshRetry.hidden = false;
                ai.setAccess(
                    true,
                    undefined,
                    t(
                        "Refresh the results to ask about this selection.",
                        "Обновите результаты, чтобы задать вопрос по этой выборке.",
                        "请先刷新结果，再就当前选择提问。",
                    ),
                    false,
                );
            } else {
                clear();
                gate.hidden = true;
                retry.hidden = false;
                status.textContent = t(
                    "The Premium service is unavailable. Please retry; your account access has not been changed.",
                    "Сервис Премиума недоступен. Повторите попытку; доступ вашего аккаунта не изменён.",
                    "高级版服务暂不可用。请重试；你的账号权限未受影响。",
                );
            }
        } finally {
            clearTimeout(timeout);
            if (controller === controllerForRequest) {
                busy = false;
                content.setAttribute("aria-busy", "false");
            }
        }
    };
    retry.addEventListener("click", () => void load());
    refreshRetry.addEventListener("click", () => {
        select("cohort").focus({ preventScroll: true });
        void load();
    });
    form.addEventListener("submit", (event) => event.preventDefault());
    form.addEventListener("change", (event) => {
        if ((event.target as HTMLSelectElement).name === "minimum") {
            view.minimum = Number(select("minimum").value);
            if (scopeUnsettled) return;
            updateAi();
            if (data) {
                content.innerHTML = renderPremiumDashboard(data, catalog, view);
                crew.refresh();
            }
        } else void load();
    });
    const updateUnits = () => {
        if (data?.library)
            content.querySelector("[data-premium-units]")!.innerHTML = renderPremiumUnits(
                data.library.units,
                catalog,
                view,
            );
    };
    content.addEventListener("input", (event) => {
        const target = event.target as HTMLInputElement;
        if (target.matches("[data-unit-search]")) {
            view.search = target.value;
            updateUnits();
        }
    });
    content.addEventListener("change", (event) => {
        const target = event.target as HTMLSelectElement;
        if (target.matches("[data-matchup-unit]") && data?.library) {
            view.matchupUnit = Number(target.value);
            content.querySelector("[data-premium-matchups]")!.innerHTML = renderPremiumMatchups(
                data.library,
                catalog,
                view,
            );
            content.querySelector<HTMLSelectElement>("[data-matchup-unit]")?.focus();
            return;
        }
        if (target.matches("[data-unit-level]")) view.level = target.value;
        if (target.matches("[data-unit-sort]")) view.sort = target.value;
        updateUnits();
    });
    content.addEventListener("click", (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
        if (!button || !data) return;
        if (button.hasAttribute("data-snapshot-question")) {
            ai.askQuestion(
                t(
                    "Use the selected snapshot to explain what works and what struggles: units within each draft level, unit pairs, artifacts within each tier, exact active synergies and complete augment plans. Cite actual sample sizes and uncertainty. Develop two or three practical strategies from those observations, explain their tradeoffs and distinguish current mechanics from historical associations. Do not claim a unique best choice when intervals overlap.",
                    "По выбранному снимку объясни, что работает и что показывает слабые результаты: отряды внутри каждого уровня драфта, пары, артефакты внутри уровня, точные активные синергии и полные планы усилений. Укажи реальные размеры выборки и неопределённость. Предложи две-три практические стратегии, объясни компромиссы и отдели текущие механики от исторических связей. Не объявляй единственного победителя при пересекающихся интервалах.",
                    "根据所选快照，说明哪些选择表现出色、哪些表现欠佳：各征召等级内的单位、两单位组合、各阶神器、确切的已激活羁绊以及完整的强化方案。请引用实际样本量和不确定性。基于这些观察提出两到三种实用策略，说明各自的取舍，并区分当前机制与历史关联。置信区间相互重叠时，不要断言存在唯一的最佳选择。",
                ),
            );
        }
        if (button.dataset.combo) {
            view.combo = button.dataset.combo === "triples" ? "triples" : "pairs";
            content.querySelector("[data-premium-combos]")!.innerHTML = renderPremiumCombos(data, catalog, view);
            content
                .querySelectorAll<HTMLButtonElement>("[data-combo]")
                .forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.combo === view.combo)));
        }
        if (button.dataset.tier) {
            view.tier = button.dataset.tier === "2" ? 2 : 1;
            content.querySelector("[data-premium-artifacts]")!.innerHTML = renderPremiumArtifacts(data, catalog, view);
            content
                .querySelectorAll<HTMLButtonElement>("[data-tier]")
                .forEach((item) => item.setAttribute("aria-pressed", String(Number(item.dataset.tier) === view.tier)));
        }
        if (button.dataset.environment) {
            select("cohort").value = button.dataset.environment;
            select("cohort").focus({ preventScroll: true });
            form.scrollIntoView({ block: "start" });
            void load();
        }
    });
    onAuthStateChange(() => void load(true));
    globalThis.addEventListener("focus", () => void load(true));
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) {
            clear();
            void load();
        }
    });
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) void load(true);
    });
    setInterval(() => {
        if (!document.hidden) void load(true);
    }, 60000);
}
