import { CreatureVals } from "@heroesofcrypto/common";
import { creatureInfo } from "@heroesofcrypto/common/src/ai/setup/creature_score";
import { TIER1_ARTIFACT_LIST, TIER2_ARTIFACT_LIST } from "@heroesofcrypto/common/src/artifacts/artifact_properties";
import { DOCTRINE_LIST } from "@heroesofcrypto/common/src/doctrines/doctrine_properties";
import { RU_NAMES } from "../../../game/core/src/i18n/ruGameNames";
import { translateTo } from "../../../game/core/src/i18n/translate";
import { ZH_NAMES } from "../../../game/core/src/i18n/zhGameNames";
import { knowledgeEntryId } from "./knowledge-base";
import { byLanguage } from "./localization";
import { allUnits } from "./units-data";
import { artifacts } from "./artifacts-data";
import type { PremiumCatalog } from "./premium-library";
import type { Language } from "./site-data";

/** A unit, ability, artifact or doctrine name as the game shows it in the page's language. */
const gameName = (lang: Language, english: string): string =>
    byLanguage(lang, { en: english, ru: RU_NAMES[english] ?? english, zh: ZH_NAMES[english] ?? english });

/** Chinese card text reads as one paragraph, without the English line breaks. */
const oneParagraph = (text: string): string => text.replace(/\s*\n\s*/g, "");

/** Game card text in the page's language. */
const gameCard = (lang: Exclude<Language, "en">, english: string): string => {
    const text = translateTo(lang, english);
    return lang === "zh" ? oneParagraph(text) : text;
};

export function premiumCatalog(lang: Language): PremiumCatalog {
    const units: PremiumCatalog["units"] = {};
    for (const id of Object.values(CreatureVals)) {
        if (typeof id !== "number" || id <= 0) continue;
        const info = creatureInfo(id);
        const unit = allUnits.find((unit) => unit.name === info?.name);
        if (unit)
            units[id] = {
                name: gameName(lang, unit.name),
                englishName: unit.name,
                slug: unit.slug,
                anchor: knowledgeEntryId("units", unit.name),
                level: unit.level,
                faction: unit.faction,
                kit: {
                    role: info!.ranged ? "ranged" : info!.mage ? "support" : info!.canFly ? "flyer" : "melee",
                    width: info!.footprintWidth,
                    height: info!.footprintHeight,
                    amount: unit.draftedAmount,
                    hp: unit.hp,
                    armor: unit.armor,
                    damage: `${unit.damageMin}–${unit.damageMax}`,
                    steps: unit.steps,
                    initiative: unit.initiative,
                    abilities: unit.abilities.map((ability) => ({
                        name: gameName(lang, ability.name),
                        description: byLanguage(lang, {
                            en: ability.description,
                            ru: ability.descriptionRu,
                            zh: oneParagraph(ability.descriptionZh),
                        }),
                        icon: ability.icon,
                    })),
                },
            };
    }
    return {
        units,
        artifacts: Object.fromEntries(
            [TIER1_ARTIFACT_LIST, TIER2_ARTIFACT_LIST].flatMap((list, index) =>
                list.map((props) => {
                    const artifact = artifacts.find((item) => item.tier === index + 1 && item.slug === props.slug)!;
                    return [
                        `${index + 1}:${props.id}`,
                        {
                            name: gameName(lang, artifact.name),
                            englishName: artifact.name,
                            icon: artifact.icon,
                            slug: artifact.slug,
                            anchor: knowledgeEntryId("artifacts", artifact.name),
                            description: byLanguage(lang, {
                                en: artifact.description,
                                ru: artifact.descriptionRu,
                                zh: oneParagraph(artifact.descriptionZh),
                            }),
                            ...(artifact.cursed ? { cursed: true } : {}),
                        },
                    ];
                }),
            ),
        ),
        doctrines: Object.fromEntries(
            DOCTRINE_LIST.map((item) => [
                item.id,
                {
                    name: gameName(lang, item.name),
                    points: item.upgradePoints,
                    description: lang === "en" ? item.description : gameCard(lang, item.description),
                },
            ]),
        ),
    };
}
