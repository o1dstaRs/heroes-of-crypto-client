import { styled } from "@mui/joy/styles";
import type { SxProps } from "@mui/joy/styles/types";
import React, { forwardRef, memo, type ReactNode, type SVGProps } from "react";

// The game's icon element. It renders exactly the CSS the @mui/material SvgIcon it replaced produced inside our Joy
// theme: Material's base rule, then Joy's compatibility rule for Material icons (margin, font size and colour from
// Joy's --Icon-* variables, which Joy buttons and decorators set), then the caller's sx. Material's fill transition
// never applied here (its theme was absent under Joy), so there is none.

export type IconFontSize = "inherit" | "small" | "medium" | "large";

const BASE_FONT_SIZE: Record<IconFontSize, string> = {
    inherit: "inherit",
    small: "1.25rem",
    medium: "1.5rem",
    large: "2.1875rem",
};

type OwnerState = { fontSize: IconFontSize };

const SvgIconRoot = styled("svg")<{ ownerState: OwnerState }>(
    ({ ownerState }) => ({
        userSelect: "none",
        width: "1em",
        height: "1em",
        display: "inline-block",
        flexShrink: 0,
        fill: "currentColor",
        fontSize: BASE_FONT_SIZE[ownerState.fontSize],
    }),
    ({ ownerState }) => ({
        margin: "var(--Icon-margin)",
        // Joy has no "small"/"medium" size token, so this falls back to the inherited size wherever no Joy
        // component sets --Icon-fontSize: that is how these icons have always sized.
        ...(ownerState.fontSize !== "inherit" && { fontSize: "var(--Icon-fontSize, undefined)" }),
        color: "var(--Icon-color, var(--joy-palette-text-icon, var(--joy-palette-neutral-500, #636B74)))",
    }),
);

export type SvgIconProps = Omit<SVGProps<SVGSVGElement>, "fontSize" | "ref"> & {
    fontSize?: IconFontSize;
    sx?: SxProps;
    children?: ReactNode;
};

export const SvgIcon = forwardRef<SVGSVGElement, SvgIconProps>(function SvgIcon(
    { fontSize = "medium", viewBox = "0 0 24 24", children, ...other },
    ref,
) {
    return (
        <SvgIconRoot ref={ref} ownerState={{ fontSize }} focusable="false" aria-hidden viewBox={viewBox} {...other}>
            {children}
        </SvgIconRoot>
    );
});

/** An icon component for one drawing, with `data-testid="<name>Icon"` like the Material icons it replaced. */
export const createIcon = (drawing: ReactNode, name: string) => {
    const Icon = memo(
        forwardRef<SVGSVGElement, SvgIconProps>(function Icon(props, ref) {
            return (
                <SvgIcon data-testid={`${name}Icon`} ref={ref} {...props}>
                    {drawing}
                </SvgIcon>
            );
        }),
    );
    Icon.displayName = `${name}Icon`;
    return Icon;
};
