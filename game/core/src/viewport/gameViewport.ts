/** A quarter turn of the whole game page, in CSS degrees (positive = clockwise). */
export type TouchRotation = 0 | 90 | -90;

export interface GameViewport {
    /** The game's own (landscape) size: the page size swapped when the game is turned. */
    width: number;
    height: number;
    /** The browser's layout viewport. */
    physicalWidth: number;
    physicalHeight: number;
    touch: boolean;
    /** A touch game on an upright page (rotation lock on, or the phone held upright) is drawn a quarter turn round, so
     *  a phone held sideways shows it level with the browser's bar along the board's left (owner, 2026-12-14). */
    rotation: TouchRotation;
}

// Overlay dimensions shared by the HUD and touch confirmation placement.
export const TOUCH_TOPBAR_HEIGHT = 52;
export const TOUCH_ACTIONBAR_HEIGHT = 52;
export const TOUCH_SIDE_DOCK_WIDTH = 72;
/** A landscape phone's right column: the two 44px corner plates and their gap, which the turn actions match. */
export const TOUCH_RIGHT_COLUMN_WIDTH = 96;
export const GAME_VIEWPORT_CHANGED = "hoc-game-viewport-changed";

/** Wide landscape views have room for the viewing tools beside the painted battlefield. */
export const hasTouchSideDock = (width: number, height: number): boolean => width >= 500 && width >= height * 1.24;

let touchGameActive = false;
let touchGameRotation: TouchRotation = 0;
let touchInsets = { top: 0, bottom: 0, left: 0, right: 0 };
export const isTouchGameActive = (): boolean => touchGameActive;
export const getTouchGameInsets = (): typeof touchInsets => touchInsets;
export const setTouchGameInsets = (insets: { top: number; bottom: number; left?: number; right?: number }): void => {
    touchInsets = { left: 0, right: 0, ...insets };
};
export const setTouchGameActive = (active: boolean): void => {
    touchGameActive = active;
};
/** The quarter turn the page is drawn with right now (GameViewport sets it with the body's transform), for input. */
export const getTouchGameRotation = (): TouchRotation => touchGameRotation;
export const setTouchGameRotation = (rotation: TouchRotation): void => {
    touchGameRotation = rotation;
};

export const isGameplayPath = (path: string): boolean =>
    path === "/" ||
    /^\/(game|sandbox)\//.test(path) ||
    /^\/preview\/(picks|augments|placement|matchup)(\/|$)/.test(path);

// Which quarter turn puts the browser's bar on the board's left: iPhone Safari keeps it at the foot of an upright
// page, so the game turns anticlockwise; iPad Safari and Android browsers keep it at the top, so clockwise.
export const defaultTouchQuarterTurn = (userAgent: string): 90 | -90 => (/iPhone|iPod/.test(userAgent) ? -90 : 90);

const QUARTER_TURN_KEY = "hoc:touch-quarter-turn";
export const TOUCH_QUARTER_TURN_CHANGED = "hoc-touch-quarter-turn-changed";

// Kept for the page when storage is blocked (private browsing can throw).
let flippedQuarterTurn: 90 | -90 | undefined;

export const readTouchQuarterTurn = (): 90 | -90 => {
    let stored: string | null = null;
    try {
        stored = typeof localStorage !== "undefined" ? localStorage.getItem(QUARTER_TURN_KEY) : null;
    } catch {
        // Storage blocked: the page's own choice below, else the default.
    }
    if (stored === "90" || stored === "-90") return Number(stored) as 90 | -90;
    return flippedQuarterTurn ?? defaultTouchQuarterTurn(typeof navigator !== "undefined" ? navigator.userAgent : "");
};

/** The player's Flip: the other quarter turn, for a phone held the other way round. */
export const flipTouchQuarterTurn = (): void => {
    flippedQuarterTurn = -readTouchQuarterTurn() as 90 | -90;
    try {
        localStorage.setItem(QUARTER_TURN_KEY, String(flippedQuarterTurn));
    } catch {
        // Not remembered between visits; this page keeps it.
    }
    window.dispatchEvent(new Event(TOUCH_QUARTER_TURN_CHANGED));
};

export const resolveGameViewport = (
    width: number,
    height: number,
    coarsePointer: boolean,
    gameplay: boolean,
    quarterTurn: 90 | -90 = 90,
): GameViewport => {
    const touch = gameplay && coarsePointer && Math.min(width, height) <= 1100;
    const turned = touch && height > width;
    return {
        width: turned ? height : width,
        height: turned ? width : height,
        physicalWidth: width,
        physicalHeight: height,
        touch,
        rotation: turned ? quarterTurn : 0,
    };
};

export const readGameViewport = (): GameViewport => {
    if (typeof window === "undefined") return resolveGameViewport(1366, 768, false, false);
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    // Mobile innerWidth can include overflow past the layout viewport, which stays stable.
    const width = coarse
        ? Math.min(window.innerWidth, document.documentElement.clientWidth || window.innerWidth)
        : window.innerWidth;
    const height = coarse
        ? Math.min(window.innerHeight, document.documentElement.clientHeight || window.innerHeight)
        : window.innerHeight;
    const gameplay = isGameplayPath(window.location?.pathname ?? "");
    return resolveGameViewport(width, height, coarse, gameplay, coarse && gameplay ? readTouchQuarterTurn() : 90);
};

/** Input coordinates in an element's own pixels, undoing the game's quarter turn and any board zoom on it. The rect is
 *  the element's on-screen box, which a quarter turn swaps. */
export const pointInGameElement = (
    clientX: number,
    clientY: number,
    rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
    width: number,
    height: number,
    rotation: TouchRotation = 0,
): { x: number; y: number } => {
    const across = (clientX - rect.left) / rect.width;
    const down = (clientY - rect.top) / rect.height;
    // Turned clockwise the element's x runs down the screen and its y leftwards; anticlockwise, up and rightwards.
    if (rotation === 90) return { x: down * width, y: (1 - across) * height };
    if (rotation === -90) return { x: (1 - down) * width, y: across * height };
    return { x: across * width, y: down * height };
};
