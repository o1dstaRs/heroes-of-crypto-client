/**
 * Simplified Chinese faces, in the order the platforms ship them (macOS/iOS, Windows, Android/Linux). The game face
 * covers Latin and Cyrillic only, so each Chinese character falls through to the first of these that is installed.
 */
export const HOC_CJK_FONT_FAMILIES =
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", "Source Han Sans SC"';

/** One game-wide face for both letters and digits in React and Pixi text. */
export const HOC_GAME_FONT_FAMILY = `"HoC Forge", Georgia, "Times New Roman", ${HOC_CJK_FONT_FAMILIES}, serif`;

// Compatibility aliases keep existing call sites stable while ensuring that every former numeric-only
// stack now resolves to the same complete face instead of mixing old letters with new digits.
export const HOC_NUMERIC_FONT_FAMILY = HOC_GAME_FONT_FAMILY;
export const HOC_NUMERIC_ARIAL_FONT_FAMILY = HOC_GAME_FONT_FAMILY;
export const HOC_NUMERIC_GEORGIA_FONT_FAMILY = HOC_GAME_FONT_FAMILY;
