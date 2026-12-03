import { useEffect, type RefObject } from "react";

import { images } from "../../generated/image_imports";
import { usePixiManager } from "../../pixi/PixiGameManager";
import type { BattlefieldCursor, MeleeCursor } from "../../scenes/VisibleState";

type MeleeArtwork = ReadonlyMap<MeleeCursor, string>;

export function cursorCss(mode: BattlefieldCursor, swords?: MeleeArtwork): string {
    switch (mode) {
        case "default":
            return `url("${images.cursor_default}") 0 0, auto`;
        case "interactive":
            return `url("${images.cursor_interactive_point_x}") 0 0, pointer`;
        case "ranged":
            return `url("${images.cursor_ranged}") 0 0, crosshair`;
        case "magic":
            return `url("${images.cursor_magic}") 0 0, crosshair`;
        default:
            return swords?.get(mode) ?? "crosshair";
    }
}

/** The tip is the source's top-left corner. Rotate about it and keep it inside the cursor image. */
export function meleeCursorGeometry(width: number, height: number, direction: number) {
    // Cursor images are y-down, while the battlefield and the Mac's direction enum are y-up.
    const rotation = (-direction * Math.PI) / 4 - Math.atan2(-23, -18);
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const xs = [0, width * cos, -height * sin, width * cos - height * sin];
    const ys = [0, width * sin, height * cos, width * sin + height * cos];
    const left = Math.floor(Math.min(...xs));
    const top = Math.floor(Math.min(...ys));
    const rotatedWidth = Math.ceil(Math.max(...xs)) - left;
    const rotatedHeight = Math.ceil(Math.max(...ys)) - top;
    return {
        rotation,
        width: rotatedWidth,
        height: rotatedHeight,
        offsetX: -left,
        offsetY: -top,
        hotX: Math.min(rotatedWidth - 1, -left),
        hotY: Math.min(rotatedHeight - 1, -top),
    };
}

let meleeArtwork: Promise<MeleeArtwork> | undefined;

function loadMeleeArtwork(): Promise<MeleeArtwork> {
    return (meleeArtwork ??= (async () => {
        const image = new Image();
        image.src = images.cursor_melee;
        await image.decode();
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        const cursors = new Map<MeleeCursor, string>();
        if (!context) return cursors;
        for (const direction of [0, 1, 2, 3, 4, 5, 6, 7] as const) {
            const geometry = meleeCursorGeometry(image.naturalWidth, image.naturalHeight, direction);
            canvas.width = geometry.width;
            canvas.height = geometry.height;
            context.translate(geometry.offsetX, geometry.offsetY);
            context.rotate(geometry.rotation);
            context.drawImage(image, 0, 0);
            cursors.set(
                `melee-${direction}`,
                `url("${canvas.toDataURL()}") ${geometry.hotX} ${geometry.hotY}, crosshair`,
            );
        }
        return cursors;
    })().catch(() => new Map<MeleeCursor, string>()));
}

/** Only the input canvas owns an aiming cursor. Menus and browser controls use their own CSS. */
export function useGameCursor(canvasRef: RefObject<HTMLCanvasElement | null>, enabled: boolean): void {
    const manager = usePixiManager();

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!enabled || !canvas) return;
        const previousCursor = canvas.style.cursor;
        let mode: BattlefieldCursor = "default";
        let swords: MeleeArtwork | undefined;
        let mounted = true;
        canvas.style.cursor = cursorCss(mode);
        const connection = manager.onHoverInfoUpdated.connect(({ battlefieldCursor = "default" }) => {
            if (battlefieldCursor === mode) return;
            mode = battlefieldCursor;
            canvas.style.cursor = cursorCss(mode, swords);
        });
        void loadMeleeArtwork().then((art) => {
            if (!mounted) return;
            swords = art;
            canvas.style.cursor = cursorCss(mode, swords);
        });
        return () => {
            mounted = false;
            connection.disconnect();
            canvas.style.cursor = previousCursor;
        };
    }, [canvasRef, enabled, manager]);
}
