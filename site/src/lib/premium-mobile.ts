/**
 * The section the reader is in: of the sections whose top has passed `line`, the lowest one. Order does not matter,
 * so a link listed first (Ask Premium AI) can point at the last section on the page.
 */
export function pickCurrentSection<T>(sections: readonly { key: T; top: number }[], line: number): T | undefined {
    let best: { key: T; top: number } | undefined;
    for (const section of sections) if (section.top <= line && (!best || section.top > best.top)) best = section;
    return best?.key;
}

/**
 * Marks the Premium section the reader is in. On a phone the section list is a sticky tab bar that scrolls
 * sideways, so the current tab is also kept in view; on a desktop the same mark highlights the sidebar entry.
 */
export function initPremiumSectionTracking(root: HTMLElement): void {
    const nav = root.querySelector<HTMLElement>(".premium-section-nav");
    if (!nav) return;
    const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
    let current: HTMLAnchorElement | undefined;
    let frame = 0;
    const update = () => {
        frame = 0;
        // A section counts as current once its top passes a little below the bar.
        const line = nav.getBoundingClientRect().bottom + 80;
        const sections = links.flatMap((link) => {
            const target = link.hidden ? null : document.getElementById(decodeURIComponent(link.hash.slice(1)));
            return target?.getClientRects().length ? [{ key: link, top: target.getBoundingClientRect().top }] : [];
        });
        const best = pickCurrentSection(sections, line);
        if (best === current) return;
        current?.removeAttribute("aria-current");
        current = best;
        if (!best) return;
        best.setAttribute("aria-current", "true");
        if (nav.scrollWidth > nav.clientWidth + 1) {
            nav.scrollTo({ left: best.offsetLeft - (nav.clientWidth - best.offsetWidth) / 2, behavior: "smooth" });
        }
    };
    const schedule = () => {
        frame ||= requestAnimationFrame(update);
    };
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule, { passive: true });
    // Sections appear and change height as results load; re-check when the workspace content changes.
    new MutationObserver(schedule).observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden"],
    });
    schedule();
}

/**
 * Opens and closes the phone folds of long lists (unit rankings, artifacts, upgrade plans). The lists are re-rendered
 * whenever a filter changes, so the open state lives here and is re-applied to each new list.
 */
export function initPremiumPhoneFolds(root: HTMLElement): void {
    const open = new Set<string>();
    const sync = () => {
        for (const list of root.querySelectorAll<HTMLElement>("[data-phone-fold]")) {
            list.toggleAttribute("data-phone-open", open.has(list.dataset.phoneFold ?? ""));
        }
        for (const button of root.querySelectorAll<HTMLElement>("[data-phone-fold-toggle]")) {
            const expanded = String(open.has(button.dataset.phoneFoldToggle ?? ""));
            if (button.getAttribute("aria-expanded") !== expanded) button.setAttribute("aria-expanded", expanded);
        }
    };
    root.addEventListener("click", (event) => {
        const button =
            event.target instanceof Element ? event.target.closest<HTMLElement>("[data-phone-fold-toggle]") : null;
        const key = button?.dataset.phoneFoldToggle;
        if (!button || !key) return;
        const closing = open.delete(key);
        if (!closing) open.add(key);
        sync();
        // Folding a long list would leave the reader far below it; keep the button in view instead.
        if (closing) button.scrollIntoView({ block: "nearest" });
    });
    new MutationObserver(sync).observe(root, { childList: true, subtree: true });
    sync();
}
