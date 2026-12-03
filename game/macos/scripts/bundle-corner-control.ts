import { join } from "node:path";
import sharp from "sharp";

import { gameCornerStartOverArt as art } from "../../core/src/ui/gameCornerStartOverArt";

export async function bundleStartOverControl(output: string) {
    const plate = join(output, "ui_control_close_oxblood_bronze_v2.webp");
    const size = 32;
    const canvas = (size * art.slice) / art.border;
    const inset = size - 2 * art.border;
    const offset = (size - art.glyphSize) / 2;
    // In the web button the 32px source border becomes 4pt. Replace just the inset at that ratio.
    const center = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}" viewBox="0 0 ${size} ${size}">
      <defs><linearGradient id="plate" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0" stop-color="${art.gradient[0]}"/><stop offset="1" stop-color="${art.gradient[1]}"/>
      </linearGradient></defs>
      <rect x="${art.border}" y="${art.border}" width="${inset}" height="${inset}" fill="url(#plate)"/>
      <path d="${art.glyphPath}" fill="${art.glyphColor}" transform="translate(${offset} ${offset}) scale(${art.glyphSize / 24})"/>
    </svg>`;
    await sharp(plate)
        .composite([{ input: Buffer.from(center) }])
        .webp({ lossless: true })
        .toFile(join(output, "ui_control_start_over_oxblood_bronze_v2.webp"));
}
