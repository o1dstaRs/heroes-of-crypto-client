import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { RU_TRANSLATIONS } from "../../core/src/i18n/ru";
import { RU_DESCRIPTIONS } from "../../core/src/i18n/ruDescriptions";
import { RU_NAMES } from "../../core/src/i18n/ruGameNames";
import { ZH_TRANSLATIONS } from "../../core/src/i18n/zh";
import { ZH_DESCRIPTIONS } from "../../core/src/i18n/zhDescriptions";
import { ZH_NAMES } from "../../core/src/i18n/zhGameNames";
import { inspectionStatusTemplates } from "./bundle-inspection";
import { NATIVE_RU, NATIVE_ZH } from "./native-strings";

/** Each app language's strings table: its .lproj folder and the dictionaries merged into it (later wins). */
const LANGUAGES = [
    { code: "ru", folder: "ru", tables: [RU_NAMES, RU_DESCRIPTIONS, RU_TRANSLATIONS, NATIVE_RU] },
    { code: "zh", folder: "zh-Hans", tables: [ZH_NAMES, ZH_DESCRIPTIONS, ZH_TRANSLATIONS, NATIVE_ZH] },
] as const;

const missing = Object.keys(NATIVE_RU).filter((key) => !Object.hasOwn(NATIVE_ZH, key));
if (missing.length) {
    throw new Error(`Mac strings without Chinese (${missing.length}): ${missing.slice(0, 5).join(" | ")}`);
}

for (const { code, folder, tables } of LANGUAGES) {
    const labels: Record<string, string> = Object.assign({}, ...tables);
    // Status hovers look up whole templates whose lines the description dictionaries key one by one.
    for (const [template, translated] of inspectionStatusTemplates(code)) labels[template] ??= translated;
    for (const [key, translation] of Object.entries(labels)) {
        if (!key.includes("%") && !key.includes("{")) {
            const upper = key.toUpperCase();
            labels[upper] ??= translation.toUpperCase();
        }
    }
    const output = join(process.argv[2], `${folder}.lproj`);
    mkdirSync(output, { recursive: true });
    writeFileSync(
        join(output, "Localizable.strings"),
        Object.entries(labels)
            .map(([key, value]) => `${JSON.stringify(key)} = ${JSON.stringify(value)};`)
            .join("\n") + "\n",
    );
}
