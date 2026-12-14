import * as React from "react";
import { createPortal } from "react-dom";

import { layoutTooltip, type TooltipPlacement, type TooltipSide } from "./tooltipPosition";
import "./Tooltip.scss";

export type { TooltipPlacement } from "./tooltipPosition";

export interface TooltipProps {
    title: React.ReactNode;
    /** One element that accepts a ref and pointer/focus handlers (a DOM element or a forwardRef component). */
    children: React.ReactElement;
    placement?: TooltipPlacement;
    size?: "sm" | "md" | "lg";
    /** Only `outlined` differs: its hover bridge and arrow account for a 1px variant border, as Joy's did. */
    variant?: "solid" | "soft" | "outlined" | "plain";
    arrow?: boolean;
    /** The title describes the child (aria-describedby) instead of naming it (aria-label). */
    describeChild?: boolean;
    enterDelay?: number;
    enterNextDelay?: number;
    leaveDelay?: number;
    enterTouchDelay?: number;
    leaveTouchDelay?: number;
    disableFocusListener?: boolean;
    disableHoverListener?: boolean;
    disableInteractive?: boolean;
    disableTouchListener?: boolean;
    open?: boolean;
    onOpen?: (event: Event | React.SyntheticEvent) => void;
    onClose?: (event: Event | React.SyntheticEvent) => void;
    id?: string;
    /** Extra class and inline style for the tooltip itself (what `sx` did on Joy's tooltip). */
    className?: string;
    style?: React.CSSProperties;
}

type ChildProps = Record<string, unknown> & {
    ref?: React.Ref<HTMLElement>;
    className?: string;
    onMouseOver?: (event: React.MouseEvent<HTMLElement>) => void;
    onMouseLeave?: (event: React.MouseEvent<HTMLElement>) => void;
    onFocus?: (event: React.FocusEvent<HTMLElement>) => void;
    onBlur?: (event: React.FocusEvent<HTMLElement>) => void;
    onTouchStart?: (event: React.TouchEvent<HTMLElement>) => void;
    onTouchEnd?: (event: React.TouchEvent<HTMLElement>) => void;
};

/**
 * Moving from one tooltip to the next opens the next at once: for 800 ms after a tooltip closes (and while one is
 * open) the next uses `enterNextDelay`, not `enterDelay`.
 */
const HYSTERESIS_MS = 800;
let hysteresisOpen = false;
let hysteresisTimer: ReturnType<typeof setTimeout> | undefined;

const ARROW_SIZE = { sm: 8, md: 10, lg: 12 } as const;

const setRef = <T,>(ref: React.Ref<T> | undefined, value: T | null): void => {
    if (typeof ref === "function") ref(value);
    else if (ref) (ref as React.MutableRefObject<T | null>).current = value;
};

const useTimer = (): { start: (ms: number, run: () => void) => void; clear: () => void } => {
    const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const clear = React.useCallback(() => {
        if (timer.current !== undefined) clearTimeout(timer.current);
        timer.current = undefined;
    }, []);
    const start = React.useCallback(
        (ms: number, run: () => void) => {
            clear();
            timer.current = setTimeout(run, ms);
        },
        [clear],
    );
    React.useEffect(() => clear, [clear]);
    return React.useMemo(() => ({ start, clear }), [start, clear]);
};

/**
 * The game's tooltip: Joy's behaviour and look (hover, keyboard focus and long press; the dark wood slab with the
 * gold rim) without its runtime styling. While closed it only adds handlers to its child, so the many tooltips on the
 * fight sidebars cost nothing when they re-render; the slab is built on open, in a portal, positioned once per
 * layout. See tooltipPosition.ts for the placement rules.
 */
export function Tooltip({
    title,
    children,
    placement = "bottom",
    size = "md",
    variant = "solid",
    arrow = false,
    describeChild = false,
    enterDelay = 100,
    enterNextDelay = 0,
    leaveDelay = 0,
    enterTouchDelay = 700,
    leaveTouchDelay = 1500,
    disableFocusListener = false,
    disableHoverListener = false,
    disableInteractive = false,
    disableTouchListener = false,
    open: openProp,
    onOpen,
    onClose,
    id: idProp,
    className,
    style,
}: TooltipProps): React.ReactElement {
    const generatedId = React.useId();
    const id = idProp ?? generatedId;
    const [openState, setOpenState] = React.useState(false);
    const hasTitle = typeof title === "number" || !!title;
    const open = (openProp ?? openState) && hasTitle;
    const anchor = React.useRef<HTMLElement | null>(null);
    const popup = React.useRef<HTMLDivElement | null>(null);
    const arrowElement = React.useRef<HTMLSpanElement | null>(null);
    const ignoreMouse = React.useRef(false);
    const previousUserSelect = React.useRef<string | undefined>(undefined);
    const enterTimer = useTimer();
    const leaveTimer = useTimer();
    const closeTimer = useTimer();
    const touchTimer = useTimer();
    const openRef = React.useRef(open);
    openRef.current = open;

    const stopTouch = React.useCallback(() => {
        if (previousUserSelect.current !== undefined) {
            document.body.style.webkitUserSelect = previousUserSelect.current;
            previousUserSelect.current = undefined;
        }
        touchTimer.clear();
    }, [touchTimer]);
    React.useEffect(() => stopTouch, [stopTouch]);

    const show = (event: Event | React.SyntheticEvent): void => {
        if (hysteresisTimer !== undefined) clearTimeout(hysteresisTimer);
        hysteresisOpen = true;
        setOpenState(true);
        if (onOpen && !openRef.current) onOpen(event);
    };
    const hide = React.useCallback(
        (event: Event | React.SyntheticEvent): void => {
            if (hysteresisTimer !== undefined) clearTimeout(hysteresisTimer);
            hysteresisTimer = setTimeout(() => (hysteresisOpen = false), HYSTERESIS_MS + leaveDelay);
            setOpenState(false);
            if (onClose && openRef.current) onClose(event);
            closeTimer.start(150, () => (ignoreMouse.current = false));
        },
        [closeTimer, leaveDelay, onClose],
    );

    const enter = (event: React.SyntheticEvent<HTMLElement>): void => {
        if (ignoreMouse.current && event.type !== "touchstart") return;
        anchor.current?.removeAttribute("title");
        enterTimer.clear();
        leaveTimer.clear();
        const delay = hysteresisOpen ? enterNextDelay : enterDelay;
        if (delay) enterTimer.start(delay, () => show(event));
        else show(event);
    };
    const leave = (event: React.SyntheticEvent<HTMLElement>): void => {
        enterTimer.clear();
        leaveTimer.start(leaveDelay, () => hide(event));
    };
    const focus = (event: React.FocusEvent<HTMLElement>): void => {
        // Keyboard focus only; a click that focuses the child is not a request for help. React's focus events
        // bubble, so the element that took focus may sit inside the child (a wrapper around a button): ask it.
        if (event.target instanceof Element && event.target.matches(":focus-visible")) enter(event);
    };
    const blur = (event: React.FocusEvent<HTMLElement>): void => leave(event);

    React.useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === "Escape" || event.key === "Esc") hide(event);
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [hide, open]);

    // Place the tooltip before the browser paints it, and again whenever the page moves under it.
    React.useLayoutEffect(() => {
        if (!open) return undefined;
        const place = (): void => {
            const target = anchor.current;
            const element = popup.current;
            if (!target || !element) return;
            const rect = target.getBoundingClientRect();
            // Fractional sizes, as Popper measured: offsetWidth rounds and moved centred tooltips by a pixel.
            const own = element.getBoundingClientRect();
            const arrowSize = arrow ? ARROW_SIZE[size] : 0;
            const viewport = {
                width: document.documentElement.clientWidth,
                height: document.documentElement.clientHeight,
            };
            const layout = layoutTooltip(
                rect,
                {
                    width: own.width,
                    height: own.height,
                    clientWidth: element.clientWidth,
                    clientHeight: element.clientHeight,
                    border: element.clientLeft,
                },
                viewport,
                placement,
                arrowSize,
            );
            const ratio = window.devicePixelRatio || 1;
            const round = (value: number): number => Math.round(value * ratio) / ratio;
            // Hold the edge facing the anchor, as Popper did: a tooltip above (or one aligned to the end) is
            // pinned by its bottom (right) edge. The translation stays on whole device pixels, so the text
            // is not resampled, and the far edge keeps the slab's fractional size.
            const vertical = layout.side === "top" || layout.side === "bottom";
            const end = layout.placement.endsWith("-end");
            const fromRight = layout.side === "left" || (vertical && end);
            const fromBottom = layout.side === "top" || (!vertical && end);
            const x = round(fromRight ? layout.x + own.width - viewport.width : layout.x);
            const y = round(fromBottom ? layout.y + own.height - viewport.height : layout.y);
            element.style.left = fromRight ? "auto" : "0";
            element.style.right = fromRight ? "0" : "auto";
            element.style.top = fromBottom ? "auto" : "0";
            element.style.bottom = fromBottom ? "0" : "auto";
            element.style.transform = `translate(${x}px, ${y}px)`;
            element.dataset.placement = layout.side;
            const pointer = arrowElement.current;
            if (pointer) {
                pointer.style.left = vertical ? `${round(layout.arrow)}px` : "";
                pointer.style.top = vertical ? "" : `${round(layout.arrow)}px`;
            }
        };
        place();
        window.addEventListener("resize", place);
        window.addEventListener("scroll", place, true);
        return () => {
            window.removeEventListener("resize", place);
            window.removeEventListener("scroll", place, true);
        };
    });

    const child = children as React.ReactElement<ChildProps>;
    const childProps = child.props;
    const titleIsString = typeof title === "string";
    const props: ChildProps = {
        ref: (node: HTMLElement | null) => {
            anchor.current = node;
            setRef(childProps.ref, node);
        },
    };
    // As with Joy, the child's own naming wins over what the tooltip would add.
    const name = (key: string, value: unknown): void => {
        if (!(key in childProps)) props[key] = value;
    };
    if (describeChild) {
        name("title", !open && titleIsString && !disableHoverListener ? title : undefined);
        name("aria-describedby", open ? id : undefined);
    } else {
        name("aria-label", titleIsString ? title : undefined);
        name("aria-labelledby", open && !titleIsString ? id : undefined);
    }
    props.onTouchStart = (event) => {
        ignoreMouse.current = true;
        childProps.onTouchStart?.(event);
        if (disableTouchListener) return;
        leaveTimer.clear();
        closeTimer.clear();
        stopTouch();
        previousUserSelect.current = document.body.style.webkitUserSelect;
        document.body.style.webkitUserSelect = "none";
        touchTimer.start(enterTouchDelay, () => {
            document.body.style.webkitUserSelect = previousUserSelect.current ?? "";
            enter(event);
        });
    };
    if (!disableTouchListener) {
        props.onTouchEnd = (event) => {
            childProps.onTouchEnd?.(event);
            stopTouch();
            leaveTimer.start(leaveTouchDelay, () => hide(event));
        };
    }
    if (!disableHoverListener) {
        props.onMouseOver = (event) => {
            childProps.onMouseOver?.(event);
            enter(event);
        };
        props.onMouseLeave = (event) => {
            childProps.onMouseLeave?.(event);
            leave(event);
        };
    }
    if (!disableFocusListener) {
        props.onFocus = (event) => {
            childProps.onFocus?.(event);
            focus(event);
        };
        props.onBlur = (event) => {
            childProps.onBlur?.(event);
            blur(event);
        };
    }

    const interactive = !disableInteractive;
    // Like Joy's portal, nothing is drawn where there is no document (server rendering).
    const slab =
        open && typeof document !== "undefined"
            ? createPortal(
                  <div
                      ref={popup}
                      role="tooltip"
                      id={id}
                      className={[
                          "hoc-tooltip",
                          `hoc-tooltip--${size}`,
                          variant === "outlined" ? "hoc-tooltip--outlined" : "",
                          interactive ? "" : "hoc-tooltip--passive",
                          className ?? "",
                      ]
                          .filter(Boolean)
                          .join(" ")}
                      data-placement={placement.split("-")[0] as TooltipSide}
                      style={style}
                      onMouseOver={interactive && !disableHoverListener ? enter : undefined}
                      onMouseLeave={interactive && !disableHoverListener ? leave : undefined}
                      onFocus={interactive && !disableFocusListener ? focus : undefined}
                      onBlur={interactive && !disableFocusListener ? blur : undefined}
                  >
                      {title}
                      {arrow ? <span ref={arrowElement} className="hoc-tooltip__arrow" /> : null}
                  </div>,
                  document.body,
              )
            : null;

    return (
        <>
            {React.cloneElement(child, props)}
            {slab}
        </>
    );
}
