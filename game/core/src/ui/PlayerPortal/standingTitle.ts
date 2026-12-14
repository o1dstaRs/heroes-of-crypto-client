import { t } from "../../i18n/i18n";
import { standingLabel, TOP_WEALTH } from "../../i18n/standing";

/**
 * A server-rendered standing title ("Stacked Marshal", "Demigod Whale", "Unranked") in the picked language. The
 * server joins its English league and wealth names; the title is split back into them so each translates and the
 * language's own order applies (see standingLabel).
 */
export const localizedStandingTitle = (title: string | undefined): string => {
    const words = (title ?? "").trim().split(/\s+/).filter(Boolean);
    if (words.length !== 2) {
        return title ? t(title.trim()) : "";
    }
    const [first, second] = words;
    return second === "Whale" ? standingLabel(TOP_WEALTH, second, first) : standingLabel(1, first, second);
};
