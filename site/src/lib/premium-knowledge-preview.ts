import type { KnowledgeNode } from "./knowledge/graph-types";
import { byLanguage, localizedFactionName } from "./localization";
import { renderMarkdown } from "./markdown-lite";
import { escapePremiumHtml as e, premiumEnglishName, premiumText, type PremiumCatalog } from "./premium-library";
import { portraitMarkup } from "./portrait";
import type { Language } from "./site-data";

/** A Knowledge Base entry; the Chinese fields are read when the preview catalogue carries them. */
type PreviewEntry = Pick<KnowledgeNode, "id" | "name" | "nameRu" | "type" | "href" | "hrefRu" | "text" | "textRu"> & {
    nameZh?: string;
    hrefZh?: string;
    textZh?: string;
};

/** What kind of entry a preview shows, in Russian and Chinese (English keeps the graph's own word). */
const entryKinds: Record<string, { ru: string; zh: string }> = {
    faction: { ru: "Фракция", zh: "阵营" },
    unit: { ru: "Отряд", zh: "单位" },
    ability: { ru: "Способность", zh: "技能" },
    spell: { ru: "Заклинание", zh: "法术" },
    effect: { ru: "Эффект", zh: "效果" },
    artifact: { ru: "Артефакт", zh: "神器" },
    augment: { ru: "Усиление", zh: "强化" },
    doctrine: { ru: "Перк", zh: "战略" },
    synergy: { ru: "Синергия", zh: "羁绊" },
    rule: { ru: "Правило", zh: "规则" },
    formula: { ru: "Формула", zh: "公式" },
    ranked: { ru: "Рейтинг", zh: "排位" },
    faq: { ru: "Вопросы и ответы", zh: "常见问题" },
    patch: { ru: "Обновление", zh: "更新" },
};
const entryKind = (type: string, lang: Language) => (lang === "en" ? type : (entryKinds[type]?.[lang] ?? type));
const unavailable = (lang: Language) =>
    premiumText(lang)(
        "Preview unavailable. Click to open the knowledge base.",
        "Описание недоступно. Нажмите, чтобы открыть базу знаний.",
        "预览不可用。点击打开知识库。",
    );

export function knowledgeReference(href: string): string | undefined {
    try {
        const url = new URL(href, "https://heroesofcrypto.io");
        if (
            url.protocol !== "https:" ||
            (url.hostname !== "heroesofcrypto.io" && !url.hostname.endsWith(".heroesofcrypto.io")) ||
            !/^\/(?:ru\/|zh\/)?knowledge-base\/?$/.test(url.pathname)
        )
            return undefined;
        return url.searchParams.get("entry") || decodeURIComponent(url.hash.slice(1)) || undefined;
    } catch {
        return undefined;
    }
}

export function findKnowledgePreview(entries: PreviewEntry[], reference: string): PreviewEntry | undefined {
    return entries.find(
        (entry) =>
            entry.id.replace(":", "-") === reference ||
            knowledgeReference(entry.href) === reference ||
            (entry.hrefRu && knowledgeReference(entry.hrefRu) === reference) ||
            (entry.hrefZh && knowledgeReference(entry.hrefZh) === reference) ||
            entry.name.toLocaleLowerCase() === reference.toLocaleLowerCase(),
    );
}

export function renderKnowledgePreview(entry: PreviewEntry, lang: Language): string {
    // A Chinese page never falls back to the English mechanics text.
    if (lang === "zh" && !entry.textZh) return e(unavailable(lang));
    return (
        '<p class="premium-reference-kind">' +
        e(entryKind(entry.type, lang)) +
        "</p><h3>" +
        e(byLanguage(lang, { en: entry.name, ru: entry.nameRu ?? entry.name, zh: entry.nameZh ?? entry.name })) +
        '</h3><div class="premium-reference-content">' +
        renderMarkdown(
            byLanguage(lang, { en: entry.text, ru: entry.textRu ?? entry.text, zh: entry.textZh ?? entry.text }),
        ) +
        "</div>"
    );
}

let catalog: Promise<PreviewEntry[]> | undefined;
const loadCatalog = (): Promise<PreviewEntry[]> => {
    catalog ??= fetch("/knowledge-preview.json", { cache: "no-cache" })
        .then(async (response) => {
            if (!response.ok) throw new Error("Knowledge preview unavailable");
            const data = (await response.json()) as { entries: PreviewEntry[] };
            if (!Array.isArray(data.entries)) throw new Error("Knowledge preview unavailable");
            return data.entries;
        })
        .catch((error: unknown) => {
            catalog = undefined;
            throw error;
        });
    return catalog;
};

export function renderPremiumCatalogPreview(
    reference: string,
    catalog: PremiumCatalog,
    lang: Language,
): string | undefined {
    const t = premiumText(lang);
    const named = (item: { name: string; englishName?: string; anchor: string }) =>
        item.anchor === reference || item.name === reference || premiumEnglishName(item) === reference;
    const item = Object.values(catalog.units).find(named);
    if (item?.kit) {
        const kit = item.kit;
        return `<div class="premium-reference-unit">${portraitMarkup(item.slug, item.name, { className: "premium-portrait", eager: true })}<div><p class="premium-reference-kind">${e(localizedFactionName(lang, item.faction))} · ${t(`Level ${item.level}`, `Уровень ${item.level}`, `${item.level}级`)}</p><h3>${e(item.name)}</h3></div></div><dl class="premium-reference-stats"><div><dt>${t("Health", "Здоровье", "生命值")}</dt><dd>${kit.hp}</dd></div><div><dt>${t("Damage", "Урон", "伤害")}</dt><dd>${e(kit.damage)}</dd></div><div><dt>${t("Armor", "Броня", "护甲")}</dt><dd>${kit.armor}</dd></div><div><dt>${t("Movement", "Передвижение", "移动")}</dt><dd>${kit.steps}</dd></div><div><dt>${t("Initiative", "Инициатива", "先攻")}</dt><dd>${kit.initiative}</dd></div><div><dt>${t("Draft stack", "В отряде", "征召数量")}</dt><dd>${kit.amount}</dd></div></dl><div class="premium-reference-abilities">${kit.abilities
            .slice(0, 3)
            .map(
                (ability) =>
                    `<div><img src="${e(ability.icon)}" alt="" width="30" height="30"/><span><strong>${e(ability.name)}</strong><p>${e(ability.description)}</p></span></div>`,
            )
            .join("")}</div>`;
    }
    const artifact = Object.values(catalog.artifacts).find(named);
    return artifact
        ? `<div class="premium-reference-unit"><img src="${e(artifact.icon)}" alt="" width="60" height="60"/><h3>${e(artifact.name)}</h3></div><p>${e(artifact.description)}</p>`
        : undefined;
}

/** Keep readable content on screen; only content taller than the viewport needs to scroll. */
export function premiumPreviewPlacement(
    anchor: { left: number; right: number; top: number; bottom: number },
    viewport: { width: number; height: number },
    content: { width: number; height: number },
) {
    const margin = 12,
        gap = 10;
    const maxHeight = Math.max(0, viewport.height - margin * 2);
    const width = Math.min(content.width, Math.max(0, viewport.width - margin * 2));
    const height = Math.min(content.height, maxHeight);
    const clampX = (x: number) => Math.max(margin, Math.min(x, viewport.width - width - margin));
    const clampY = (y: number) => Math.max(margin, Math.min(y, viewport.height - height - margin));
    const below = viewport.height - anchor.bottom - gap - margin;
    const above = anchor.top - gap - margin;
    const right = viewport.width - anchor.right - gap - margin;
    const left = anchor.left - gap - margin;
    let x = clampX(anchor.left),
        y: number;
    if (content.height <= below) y = anchor.bottom + gap;
    else if (content.height <= above) y = anchor.top - height - gap;
    else if (right >= width || left >= width) {
        x = right >= left ? anchor.right + gap : anchor.left - gap - width;
        y = anchor.top;
    } else {
        // On narrower screens the card may overlap the trigger rather than unnecessarily crop its content.
        y = below >= above ? anchor.bottom + gap : anchor.top - height - gap;
    }
    return { left: clampX(x), top: clampY(y), maxHeight };
}

export function initPremiumKnowledgePreview(root: HTMLElement, lang: Language, localCatalog?: PremiumCatalog) {
    const t = premiumText(lang);
    let card: HTMLElement | undefined;
    let anchor: HTMLElement | undefined;
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    let version = 0;
    const cancelClose = () => clearTimeout(closeTimer);
    const hide = () => {
        cancelClose();
        version++;
        anchor?.removeAttribute("aria-describedby");
        anchor = undefined;
        if (card) card.hidden = true;
    };
    const position = () => {
        if (!anchor || !card || card.hidden) return;
        if (!anchor.isConnected) return hide();
        const viewport = {
            width: document.documentElement.clientWidth || window.innerWidth,
            height: window.innerHeight,
        };
        const width = Math.min(440, Math.max(0, viewport.width - 24));
        const maxHeight = Math.max(0, viewport.height - 24);
        card.style.width = `${width}px`;
        card.style.maxHeight = `${maxHeight}px`;
        const naturalHeight = () => card!.scrollHeight + card!.offsetHeight - card!.clientHeight;
        if (naturalHeight() > maxHeight && viewport.width - 24 > width) {
            // More line length can eliminate a scrollbar on shorter desktop windows without shrinking type.
            card.style.width = `${Math.min(640, viewport.width - 24)}px`;
        }
        const placement = premiumPreviewPlacement(anchor.getBoundingClientRect(), viewport, {
            width: card.offsetWidth,
            height: naturalHeight(),
        });
        card.style.left = `${placement.left}px`;
        card.style.top = `${placement.top}px`;
    };
    const scheduleClose = () => {
        cancelClose();
        closeTimer = setTimeout(hide, 160);
    };
    const show = async (link: HTMLElement) => {
        const reference =
            link.getAttribute("data-knowledge-reference") ||
            knowledgeReference(link.getAttribute("href") ?? "") ||
            (link.hasAttribute("data-premium-help") ? "help" : undefined);
        if (!reference) return;
        cancelClose();
        if (anchor === link && card && !card.hidden) return;
        hide();
        const requestVersion = version;
        anchor = link;
        if (!card) {
            card = document.createElement("aside");
            card.className = "premium-reference-preview";
            card.id = "premium-reference-preview";
            card.setAttribute("role", "tooltip");
            card.addEventListener("pointerenter", cancelClose);
            card.addEventListener("pointerleave", scheduleClose);
        }
        const parent = link.closest("dialog") ?? document.body;
        if (card.parentElement !== parent) parent.append(card);
        link.setAttribute("aria-describedby", card.id);
        const local = link.hasAttribute("data-premium-help")
            ? `<h3>${e(link.getAttribute("data-premium-help-title"))}</h3><p>${e(link.getAttribute("data-premium-help"))}</p>`
            : localCatalog && renderPremiumCatalogPreview(reference, localCatalog, lang);
        if (local) {
            const appliesTo = link.getAttribute("data-premium-applies-to");
            const note = link.getAttribute("data-premium-reference-note");
            card.innerHTML =
                local +
                (note ? `<p class="premium-reference-applies">${e(note)}</p>` : "") +
                (appliesTo
                    ? `<p class="premium-reference-applies"><strong>${t("In your crew", "В вашей армии", "你的阵容中")}</strong><br>${e(appliesTo)}</p>`
                    : "");
            card.hidden = false;
            card.scrollTop = 0;
            position();
            return;
        }
        card.textContent = t("Loading entry…", "Загружаем описание…", "正在加载条目…");
        card.hidden = false;
        card.scrollTop = 0;
        position();
        try {
            const entry = findKnowledgePreview(await loadCatalog(), reference);
            if (version !== requestVersion || anchor !== link) return;
            card.innerHTML = entry ? renderKnowledgePreview(entry, lang) : e(unavailable(lang));
            position();
        } catch {
            if (version !== requestVersion || anchor !== link) return;
            card.textContent = t(
                "Could not load this entry. Click to open the knowledge base.",
                "Не удалось загрузить описание. Нажмите, чтобы открыть базу знаний.",
                "无法加载此条目。点击打开知识库。",
            );
            position();
        }
    };
    const linkAt = (target: EventTarget | null) =>
        target instanceof Element
            ? target.closest<HTMLElement>("a[href], [data-knowledge-reference], [data-premium-help]")
            : null;
    root.addEventListener("pointerover", (event) => {
        if (event.pointerType === "touch" || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        const link = linkAt(event.target);
        if (link) void show(link);
    });
    root.addEventListener("pointerout", (event) => {
        const link = linkAt(event.target);
        if (link === anchor && !link?.contains(event.relatedTarget as Node | null)) scheduleClose();
    });
    root.addEventListener("focusin", (event) => {
        const link = linkAt(event.target);
        if (link) void show(link);
    });
    root.addEventListener("focusout", scheduleClose);
    root.addEventListener("click", (event) => {
        const editingCrew =
            event.target instanceof Element && event.target.closest("[data-crew-slot], [data-crew-roster-pick]");
        if (anchor && (!anchor.isConnected || editingCrew)) hide();
        // Touch screens cannot hover, and Safari does not focus a tapped badge, so a tap opens help that is only
        // help. Help on a control that also does something (a synergy choice) still opens on focus alone.
        const help = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-premium-help]") : null;
        const helpOnly = help && !Object.keys(help.dataset).some((key) => key.startsWith("crew"));
        if (helpOnly && !window.matchMedia("(hover: hover) and (pointer: fine)").matches) void show(help);
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") hide();
    });
    window.addEventListener("resize", hide);
    window.addEventListener(
        "scroll",
        (event) => {
            if (card && event.target instanceof Node && card.contains(event.target)) return;
            hide();
        },
        true,
    );
    window.addEventListener("pagehide", hide);
    root.addEventListener("close", hide, true);
    return { hide };
}
