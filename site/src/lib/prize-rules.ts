import type { Language } from "./site-data";

/** How long a prize list stays provisional, in days. Mirrors the server's config.integrity.prizeReviewMs. */
export const PRIZE_REVIEW_DAYS = 3;

export const prizeRulesPath = (language: Language): string =>
    `${language === "en" ? "" : `/${language}`}/rules/prizes/`;
