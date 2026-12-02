import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { PlacementPositionType, type GridSettings } from "@heroesofcrypto/common";
import {
    BATTLEFIELD_ARTWORK,
    BATTLEFIELD_HORIZONTAL_BIAS,
    BATTLEFIELD_HORIZONTAL_OVERSCAN,
} from "../../core/src/pixi/battlefieldArtwork";
import {
    DrawableRectanglePlacement,
    GREEN_PLACEMENT_GOLD_BORDER_OPACITY,
    PLACEMENT_GOLD_BORDER_EDGE_TEXTURE_DEPTH,
    RED_PLACEMENT_GOLD_BORDER_BOTTOM_OPACITY,
    RED_PLACEMENT_GOLD_BORDER_LEFT_OPACITY,
    RED_PLACEMENT_GOLD_BORDER_RIGHT_OPACITY,
    RED_PLACEMENT_GOLD_BORDER_TOP_OPACITY,
    placementGoldBorderTextureKey,
    placementGoldBorderZonePolygon,
} from "../../core/src/pixi/PixiDrawablePlacement";

/** Store the web quad in artwork pixels, before either client's camera fits it to the window. */
export function bundlePlacementFrames(output: string, settings: GridSettings): void {
    const { topLeft, bottomLeft, bottomRight } = BATTLEFIELD_ARTWORK.field;
    const width = settings.getMaxX() - settings.getMinX();
    const height = settings.getMaxY() - settings.getMinY();
    const worldCenter = settings.getMinX() + width * (0.5 + BATTLEFIELD_HORIZONTAL_BIAS);
    const artCenter = (bottomLeft.x + bottomRight.x) / 2;
    const artScale = (bottomRight.x - bottomLeft.x) / (width * BATTLEFIELD_HORIZONTAL_OVERSCAN);
    const frames = [];
    const assets = new Set<string>();
    for (const columns of [3, 4, 5, 6]) {
        for (const right of [false, true]) {
            const position = right ? PlacementPositionType.RIGHT_BOTTOM : PlacementPositionType.LEFT_BOTTOM;
            const cells = new DrawableRectanglePlacement(settings, position, columns).possibleCellPositions();
            const minX = Math.min(...cells.map((cell) => cell.x));
            const maxX = Math.max(...cells.map((cell) => cell.x));
            const minY = Math.min(...cells.map((cell) => cell.y));
            const maxY = Math.max(...cells.map((cell) => cell.y));
            const polygon = placementGoldBorderZonePolygon(cells, settings);
            const corners = [6, 4, 2, 0].map((index) => ({
                x: artCenter + (polygon[index] - worldCenter) * artScale,
                y: topLeft.y + ((settings.getMaxY() - polygon[index + 1]) / height) * (bottomLeft.y - topLeft.y),
            }));
            const texture = placementGoldBorderTextureKey(columns, maxY - minY + 1, right);
            assets.add(texture);
            frames.push([
                `${minX}:${maxX}:${minY}:${maxY}`,
                {
                    texture,
                    corners,
                    opacities: right
                        ? [
                              RED_PLACEMENT_GOLD_BORDER_TOP_OPACITY,
                              RED_PLACEMENT_GOLD_BORDER_RIGHT_OPACITY,
                              RED_PLACEMENT_GOLD_BORDER_BOTTOM_OPACITY,
                              RED_PLACEMENT_GOLD_BORDER_LEFT_OPACITY,
                          ]
                        : [GREEN_PLACEMENT_GOLD_BORDER_OPACITY],
                },
            ]);
        }
    }
    const images = process.env.HOC_IMAGES_LOC;
    if (images) {
        for (const key of assets) copyFileSync(join(images, `${key}.webp`), join(output, `${key}.webp`));
    }
    writeFileSync(
        join(output, "placement-frames.json"),
        JSON.stringify({
            depth: PLACEMENT_GOLD_BORDER_EDGE_TEXTURE_DEPTH,
            frames: Object.fromEntries(frames),
        }),
    );
}
