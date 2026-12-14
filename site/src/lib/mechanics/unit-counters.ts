import { ARTIFACT_POWER } from "@heroesofcrypto/common/src/artifacts/artifact_properties";

import { byLanguage } from "../localization";
import type { NoteLanguage } from "./format";
import { joinList, quotedName } from "./names";
import { spells as spellCatalog } from "../spells-data";
import type { Unit } from "../units-data";

/** Spells and abilities the Empower bonuses raise (common EMPOWERED_MAGIC_ABILITIES + damage spells). */
export const MAGIC_DAMAGE_SPELLS = new Set([
    ...["Fire Strike", "Fireball", "Meteorite", "Lightning Strike", "Ring of Fire", "Meteor Shower"],
    ...["Fire Wall", "Fireforged Sword"],
]);

/** Numbered buffs a unit casts on its own side — what Tome of Amplification strengthens. */
const TOME_BUFF_SPELLS = new Set([
    "Riot",
    "Mass Riot",
    "Spiritual Armor",
    "Magic Mirror",
    "Mass Magic Mirror",
    "Empower",
    "Fireforged Sword",
    "Helping Hand",
]);
const NEVER_ANSWERED_ABILITIES = ["Shadow Touch", "Lightning Spin"];
/** Stack-powered abilities that take none of Might's Abilities power (or a share too small to matter). */
const NO_ABILITY_POWER_SYNERGY = new Set([
    "Magic Reflection",
    "Guiding Winds Aura",
    "Sylvan Focus Aura",
    "Sylvan Focus Blessing",
    "Wolf Trail Blessing",
    "Battle Roar",
    "Crusade",
    "Wolf Trail Aura",
]);
/** Count abilities: they take a tenth of the synergy (+0.5/+0.8/+1.2). */
const TENTH_ABILITY_POWER_SYNERGY = new Set(["Sky Runner", "Miner", "Shatter Armor"]);
/** Stack power only unlocks their spells or caps their ammo; they get lines of their own. */
const NOT_SCALED_BY_STACK_POWER = /Book|Tome|Spellbook|Blacksmith Tools|Limited Supply/;
/** Its strength is the number of living creatures, not stack power; stack power only gates the cast. */
const COUNT_SCALED_ABILITIES = new Set(["Battle Roar"]);
/** Multi-target shots an unbroken Angel's Arrows Wingshield Blessing blunts. */
const ANGEL_BLUNTED_SHOTS = ["Large Caliber", "Area Throw", "Through Shot", "Chakram"];

/** The element table (common spell_damage elementalSpellMultiplier): immune to its own element, ×1.5 from its counter. */
const ELEMENT_LINES: Record<string, Readonly<Record<NoteLanguage, string>>> = {
    "Fire Element": {
        en: "Fire Element: fire can't hurt it — Fire Strike, Fireball, Ring of Fire, Fire Wall, Fire Breath, Fire Shield and Fireforged burns deal it nothing.",
        ru: "«Стихия огня»: огонь ему не вредит — «Огненный удар», «Огненный шар», «Огненное кольцо», «Огненная стена», «Огненное дыхание», «Огненный щит» и поджоги «Огнекованого меча» не наносят ему урона.",
        zh: "「火元素」：火焰无法伤害它——「火焰打击」、「火球术」、「火焰之环」、「火墙」、「火焰吐息」、「火焰护盾」与「火铸之剑」的灼烧对它不造成伤害。",
    },
    "Water Element": {
        en: "Water Element: fire deals it half again as much — Fire Strike, Fireball, Ring of Fire and Fire Wall hit it ×1.5.",
        ru: "«Стихия воды»: огонь наносит ему в полтора раза больше — «Огненный удар», «Огненный шар», «Огненное кольцо» и «Огненная стена» бьют его ×1,5.",
        zh: "「水元素」：火焰对它造成1.5倍伤害——「火焰打击」、「火球术」、「火焰之环」与「火墙」对它×1.5。",
    },
    "Wind Element": {
        en: "Wind Element: Lightning Strike and Chain Lightning deal it nothing, but Meteorite and Meteor Shower hit it ×1.5.",
        ru: "«Стихия ветра»: «Удар молнии» и «Цепная молния» не наносят ему урона, зато «Метеорит» и «Метеоритный дождь» бьют его ×1,5.",
        zh: "「风元素」：「雷击」与「连锁闪电」对它不造成伤害，但「陨石」与「流星雨」对它×1.5。",
    },
    "Earth Element": {
        en: "Earth Element: Meteorite and Meteor Shower deal it nothing, but Lightning Strike and Chain Lightning hit it ×1.5.",
        ru: "«Стихия земли»: «Метеорит» и «Метеоритный дождь» не наносят ему урона, зато «Удар молнии» и «Цепная молния» бьют его ×1,5.",
        zh: "「土元素」：「陨石」与「流星雨」对它不造成伤害，但「雷击」与「连锁闪电」对它×1.5。",
    },
};

const stackPowerOf = (share: number): number =>
    share <= 0.2 ? 1 : share <= 0.4 ? 2 : share <= 0.6 ? 3 : share <= 0.8 ? 4 : 5;
/** The biggest drafted stack (1,000 experience rounded up to whole creatures) — the usual top of the board. */
const LARGEST_DRAFTED_STACK = 1_136;

/** Stack power of a part of a split: against the unsplit stack, and against the largest drafted stack. */
const splitPower = (part: number, count: number, experience: number): string => {
    const high = stackPowerOf(part / count);
    const low = stackPowerOf((part * experience) / Math.max(LARGEST_DRAFTED_STACK, count * experience));
    return low === high ? `${high}` : `${low}–${high}`;
};

/**
 * What beats a unit and what makes it better, derived from its traits (shooter, flyer, caster, aura,
 * Mechanism…). Every clause restates a mechanic from its own verified entry; nothing here is new.
 */
export function unitCounterLines(unit: Unit, language: NoteLanguage): string[] {
    const t = <T>(values: Readonly<Record<NoteLanguage, T>>): T => byLanguage(language, values);
    /** Game names in running text: bare in English, «…» in Russian, 「…」 in Chinese. */
    const quoted = (items: readonly string[]): string[] => items.map((item) => quotedName(item, language));
    /** A comma list of names ("A, B"; "А, Б"; "甲、乙"). */
    const commas = (items: readonly string[]): string => items.join(t({ en: ", ", ru: ", ", zh: "、" }));
    /** Between a name and its number: "Mass Riot 4+", but 「群体暴乱」4+ with no space in Chinese. */
    const gap = t({ en: " ", ru: " ", zh: "" });
    const names = unit.abilities.map((ability) => ability.name);
    const has = (name: string): boolean => names.includes(name);
    const mindImmune = has("Mechanism") || has("Madness");
    // Enchanted Skin becomes 100% magic resistance only once the fight computes stats; the card shows the base.
    const spellImmune = has("Enchanted Skin") || unit.magicResist >= 100;
    const spells = [...new Set(unit.spells.map((entry) => entry.replace(/^[^:]+:/, "")))];
    const lines: string[] = [];
    // A draft brings six creatures and level 3 needs six different ones of the faction, so a unit from
    // another faction can only ever sit in a level-1 or level-2 army of that synergy.
    const might = unit.faction === "Might";
    const mightLevel3 = t({
        en: " (level 3 is an all-Might army)",
        ru: " (3-й уровень — армия целиком из Мощи)",
        zh: "（3级需全军均为力量生物）",
    });

    if (unit.rangeShots > 0 && unit.attackType === "RANGE") {
        const sniper = has("Sniper");
        const melee = has("No Melee")
            ? ""
            : has("Handyman")
              ? t({
                    en: " Handyman: it hits at full strength in melee (other shooters deal half).",
                    ru: " «Мастер на все руки»: в ближнем бою бьёт в полную силу (другие стрелки — вполсилы).",
                    zh: "「能工巧匠」：近战时造成全额伤害（其他射手只造成一半）。",
                })
              : t({
                    en: " In melee it deals half damage.",
                    ru: " В ближнем бою бьёт вполсилы.",
                    zh: "近战时只造成一半伤害。",
                });
        const rangebane = mindImmune
            ? ""
            : t({
                  en: ", and Rangebane (the Beholder's Spit Ball) for a lap",
                  ru: ", а «Погибель стрелков» («Плевок» Созерцателя) — на круг",
                  zh: "，「射手克星」（眼魔的「唾液弹」）则让它1轮内无法射击",
              });
        // Through Shot units never answer with a counter-shot, so there is nothing to stop.
        const shootsBack = !has("Through Shot");
        const denseFlesh = has("Endless Quiver")
            ? ""
            : t({
                  en: "; most shots at an Abomination (Dense Flesh) cost 2 arrows",
                  ru: "; большинство выстрелов по Мерзости («Плотная плоть») стоят 2 стрелы",
                  zh: "；对憎恶（「厚实血肉」）的大多数射击会消耗2支箭",
              });
        const helpers = sniper
            ? t({
                  en: " Its Sniper ability ignores range falloff, so Farsight Quiver does nothing more for its shots (Smoke still halves them); Guiding Winds and the Sniper augment's range do nothing either. The Sniper augment's attack bonus and Hunter's Longbow (attack per ranged stack in your army) still help.",
                  ru: " Способность «Снайпер» отменяет штраф за дальность, поэтому «Колчан дальнозоркости» ничего не добавляет к его выстрелам («Дым» всё равно ослабляет их вдвое); «Попутный ветер» и дальность «Усиления стрельбы» тоже ничего не дают. Помогают бонус атаки «Усиления стрельбы» и «Длинный лук охотника» (атака за каждый отряд стрелков в армии).",
                  zh: "它的「狙击手」技能无视距离衰减，因此「远视箭袋」不会再提升其射击（「烟雾」仍会使其减半）；「引导之风」与「狙击强化」的射程加成同样无效。「狙击强化」的攻击加成与「猎人长弓」（军队中每支远程部队提供攻击）仍然有用。",
              })
            : t({
                  en: " Helpers: Farsight Quiver keeps its shots at full damage (1/1) at any distance, though Smoke still halves them (1/2); the Sniper augment and Guiding Winds lengthen its range bands when the quiver is not taken; Hunter's Longbow adds attack per ranged stack in your army.",
                  ru: " Помогают: «Колчан дальнозоркости» оставляет выстрелы полными (1/1) на любой дистанции, хотя «Дым» всё равно ослабляет их до 1/2; «Усиление стрельбы» и «Попутный ветер» удлиняют полосы дальности, если колчана нет; «Длинный лук охотника» даёт атаку за каждый отряд стрелков в армии.",
                  zh: "辅助：「远视箭袋」使其射击在任何距离都保持全额伤害（1/1），但「烟雾」仍会使其减半（1/2）；未携带该箭袋时，「狙击强化」与「引导之风」会延长其射程区间；「猎人长弓」按军队中每支远程部队提高其攻击。",
              });
        lines.push(
            t({
                en: `Shooter: an enemy in any touching cell stops it shooting; Range Null Field Aura (Griffin) stops it shooting${shootsBack ? " or shooting back" : ""} within 2 cells${rangebane}; Smoke halves its shots through the cloud${sniper ? " (Sniper shots too)" : ""}; Arrows Wingshield Blessing (Angel) armors the enemy army against shots${denseFlesh}.${melee}${helpers}`,
                ru: `Стрелок: враг в любой соседней клетке не даёт ему стрелять; «Аура подавления стрельбы» (Грифон) запрещает ему стрелять${shootsBack ? " и отвечать выстрелом" : ""} в радиусе 2 клеток${rangebane}; «Дым» вдвое ослабляет его выстрелы через облако${sniper ? " (и со «Снайпером»)" : ""}; «Благословение крылатого щита от стрел» (Ангел) даёт армии соперника броню против выстрелов${denseFlesh}.${melee}${helpers}`,
                zh: `射手：任何相邻格中有敌人时都无法射击；「禁射力场光环」（狮鹫）使其在2格内无法射击${shootsBack ? "或射击反击" : ""}${rangebane}；「烟雾」会使穿过烟雾的射击减半${sniper ? "（「狙击手」的射击也不例外）" : ""}；「箭矢翼盾祝福」（天使）为敌方军队提供对射击的护甲${denseFlesh}。${melee}${helpers}`,
            }),
        );
    }
    const blunted = ANGEL_BLUNTED_SHOTS.filter(has);
    if (blunted.length) {
        const parts = blunted
            .map((name) =>
                name === "Through Shot"
                    ? t({
                          en: "a Through Shot stops at it",
                          ru: "«Сквозной выстрел» останавливается на нём",
                          zh: "「贯穿射击」会在它身上停下",
                      })
                    : name === "Chakram"
                      ? t({
                            en: "a Chakram bounce onto it lands no hit and ends the flight",
                            ru: "отскок «Чакрама» на него не наносит урона и заканчивает полёт",
                            zh: "「环刃」弹射到它身上时不会造成命中，并结束飞行",
                        })
                      : t({
                            en: `a ${name} shot that lands on it doesn't splash`,
                            ru: `выстрел ${quotedName(name, language)}, попавший в него, не задевает соседей`,
                            zh: `命中它的${quotedName(name, language)}射击不会溅射`,
                        }),
            )
            .join(t({ en: "; ", ru: "; ", zh: "；" }));
        lines.push(
            t({
                en: `An unbroken Angel (Arrows Wingshield Blessing) blunts it: ${parts} — aim at its neighbours, or Break it first.`,
                ru: `Ангел без «Разлома» («Благословение крылатого щита от стрел») гасит это: ${parts} — стреляйте по его соседям или сначала наложите «Разлом».`,
                zh: `未被破势的天使（「箭矢翼盾祝福」）会削弱这一点：${parts}——瞄准它的邻近单位，或先对它施加「破势」。`,
            }),
        );
    }
    if (has("Limited Supply")) {
        lines.push(
            t({
                en: "Limited Supply: its quiver holds at most shots × stack power ÷ 5, rounded down — losses lower that cap, and spent arrows don't come back.",
                ru: "«Ограниченный запас»: в колчане не больше «выстрелы × сила отряда ÷ 5» (с округлением вниз) — потери снижают этот предел, а потраченные стрелы не возвращаются.",
                zh: "「补给有限」：其箭袋最多容纳（射击次数 × 部队强度 ÷ 5）支箭，向下取整——伤亡会降低该上限，已用掉的箭不会回来。",
            }),
        );
    }

    if (unit.movementType === "FLY") {
        const windFlowGate = spellCatalog.find((spell) => spell.name === "Wind Flow")?.minimalCasterStackPower ?? 1;
        const nature = unit.faction === "Nature";
        const slows = spellImmune
            ? t({
                  en: "; Hamstring and Wind Flow can't touch it (100% magic resistance)",
                  ru: "; «Подрезание сухожилий» и «Поток ветра» на него не действуют (100% сопротивления магии)",
                  zh: "；「断筋」与「风之流」对它无效（100%魔法抗性）",
              })
            : t({
                  en: `; Hamstring (Dryad) can ground it for 3 laps (it walks) and take 30% of its movement; Wind Flow (Valkyrie, stack power ${windFlowGate}+) gives every flyer +4 armor and −4 movement for 3 laps`,
                  ru: `; «Подрезание сухожилий» (Дриада) может на 3 круга прижать его к земле (он ходит) и отнять 30% движения; «Поток ветра» (Валькирия, сила отряда ${windFlowGate}+) даёт всем летающим +4 к броне и −4 к движению на 3 круга`,
                  zh: `；「断筋」（树精）可使其落地3轮（只能步行）并削减30%移动力；「风之流」（女武神，部队强度${windFlowGate}+）使所有飞行单位获得+4护甲、−4移动力，持续3轮`,
              });
        lines.push(
            t({
                en: `Flyer: Web Aura (Arachna Queen) keeps it from moving on a turn it starts within 2 cells of her${slows}. Helper: Nature's Flying Armor synergy gives it ${nature ? "+15/24/35% armor" : "+15/24% armor in any army (35% needs six different Nature creatures besides it — only a Nature summon can bring the sixth)"}.`,
                ru: `Летающий: «Аура паутины» (Королева арахн) не даёт ему двигаться, если ход начинается в радиусе 2 клеток от неё${slows}. Помогает синергия Природы «Броня летающих»: ${nature ? "+15/24/35% брони" : "+15/24% брони в любой армии (35% требует шести разных существ Природы кроме него — шестое может дать только призыв Природы)"}.`,
                zh: `飞行单位：若回合开始时位于蛛魔女王2格内，「蛛网光环」会使其无法移动${slows}。辅助：自然羁绊「飞行护甲」为其提供${nature ? "+15/24/35%护甲" : "+15/24%护甲，任何军队均可（35%需要除它之外6种不同的自然生物——第6种只能来自自然的召唤）"}。`,
            }),
        );
    }

    const neverAnswered = NEVER_ANSWERED_ABILITIES.filter(has);
    if (neverAnswered.length) {
        const answered = joinList(quoted(neverAnswered), language);
        lines.push(
            t({
                en: `Its ${neverAnswered.join(" and ")} attacks are never answered, so it trades blows without taking retaliation; Break lifts that for 2 laps.`,
                ru: `На его атаки ${neverAnswered.length === 1 ? "способностью" : "способностями"} ${answered} не отвечают: он обменивается ударами без ответного урона; «Разлом» снимает это на 2 круга.`,
                zh: `它的${answered}攻击永远不会被反击，因此可以在不承受反击的情况下交换攻击；「破势」会使该效果失效2轮。`,
            }),
        );
    }
    if (has("No Melee")) {
        lines.push(
            t({
                en: "No Melee: it can't strike or answer in melee — an enemy next to it stops it shooting and hits it without retaliation (Break lifts this for 2 laps).",
                ru: "«Без ближнего боя»: не бьёт и не отвечает в ближнем бою — враг рядом не даёт ему стрелять и бьёт без ответа («Разлом» снимает это на 2 круга).",
                zh: "「无法近战」：它无法进行近战攻击或近战反击——相邻的敌人会使其无法射击，并且可以不受反击地攻击它（「破势」可使其失效2轮）。",
            }),
        );
    }

    if (spells.length) {
        const catalog = spells
            .map((name) => spellCatalog.find((spell) => spell.name === name))
            .filter((spell) => spell !== undefined);
        const damage = spells.some((spell) => MAGIC_DAMAGE_SPELLS.has(spell));
        // Fire Wall burns a share of health: neither magic resistance nor a mirror touches it.
        const resistedDamage = spells.some((spell) => MAGIC_DAMAGE_SPELLS.has(spell) && spell !== "Fire Wall");
        const debuffs = catalog.some((spell) => spell.polarity === "debuff");
        const buffs = spells.filter((spell) => TOME_BUFF_SPELLS.has(spell));
        const gated = commas(
            catalog
                .filter((spell) => spell.minimalCasterStackPower > 1)
                .map((spell) => `${quotedName(spell.name, language)}${gap}${spell.minimalCasterStackPower}+`),
        );
        const craft = spells.includes("Craft");
        const tome = ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT;
        const parts = [
            t({
                en: "Break stops it casting for 2 laps",
                ru: "«Разлом» запрещает ему колдовать на 2 круга",
                zh: "「破势」使其2轮内无法施法",
            }),
            t({
                en: `units with Enchanted Skin ignore its spells${craft ? " (Craft excepted)" : ""}`,
                ru: `отряды с «Зачарованной кожей» не подвержены его заклинаниям${craft ? " (кроме «Ковки»)" : ""}`,
                zh: `拥有「魔化皮肤」的单位不受其法术影响${craft ? "（「锻造」除外）" : ""}`,
            }),
            ...(resistedDamage
                ? [
                      t({
                          en: "magic resistance cuts its spell damage, and Magic Mirror, Mass Magic Mirror (Ogre Mage) or Magic Reflection (Magic Dragon) sends a share of it back",
                          ru: "сопротивление магии снижает урон его заклинаний, а «Магическое зеркало», «Массовое магическое зеркало» (Огр-маг) и «Отражение магии» (Волшебный дракон) возвращают ему часть этого урона",
                          zh: "魔法抗性会削减其法术伤害，「魔镜」、「群体魔镜」（食人魔法师）或「魔法反射」（魔法龙）会把一部分伤害反弹给它",
                      }),
                  ]
                : []),
            ...(debuffs
                ? [
                      t({
                          en: "magic resistance can resist its debuffs, and Magic Mirror may copy them back onto it",
                          ru: "сопротивление магии может защитить от его отрицательных эффектов, а «Магическое зеркало» — скопировать их обратно на него",
                          zh: "魔法抗性可以抵抗其减益，「魔镜」可能将减益复制回它身上",
                      }),
                  ]
                : []),
        ];
        const extras = [
            ...(gated
                ? [
                      t({
                          en: ` Some spells need stack power (${gated}): losses or a split can lock them.`,
                          ru: ` Часть заклинаний требует силы отряда (${gated}): потери или разделение могут их закрыть.`,
                          zh: `部分法术需要部队强度（${gated}）：伤亡或分兵可能使其无法施放。`,
                      }),
                  ]
                : []),
            ...(spells.includes("Fire Wall")
                ? [
                      t({
                          en: " Its Fire Wall burns 25% of a crossing stack's full health, friend or foe — armor doesn't reduce it, magic resistance does; Fire Elements (Efreet, Black Dragon) cross it unharmed, and a Water Element (Mermaid) takes half again as much.",
                          ru: " Его «Огненная стена» сжигает 25% полного здоровья отряда, который через неё проходит, своего или чужого, — броня этого не снижает, а сопротивление магии снижает; существа со «Стихией огня» (Ифрит, Чёрный дракон) проходят невредимыми, а со «Стихией воды» (Русалка) получают в полтора раза больше.",
                          zh: "它的「火墙」会烧掉穿过的部队（不分敌我）满额生命值的25%——护甲不能减免，魔法抗性可以；「火元素」单位（伊夫利特、黑龙）可毫发无伤地穿过，「水元素」单位（美人鱼）则受到1.5倍伤害。",
                      }),
                  ]
                : []),
            ...(damage
                ? [
                      t({
                          en: " The Empower augment, Mage's Ring and Archmage's Ring raise its magic damage.",
                          ru: " Магический урон повышают «Усиление магии», «Кольцо мага» и «Кольцо архимага».",
                          zh: "「赋能强化」、「法师之戒」与「大法师之戒」可提高其魔法伤害。",
                      }),
                  ]
                : []),
            ...(buffs.length
                ? [
                      t({
                          en: ` Tome of Amplification makes its ${buffs.join(", ")} ${tome}% stronger.`,
                          ru: ` «Том усиления» делает ${commas(quoted(buffs))} на ${tome}% сильнее.`,
                          zh: `「增幅典籍」使其${commas(quoted(buffs))}增强${tome}%。`,
                      }),
                  ]
                : []),
        ];
        lines.push(
            t({
                en: `Caster: ${parts.join("; ")}.${extras.join("")}`,
                ru: `Заклинатель: ${parts.join("; ")}.${extras.join("")}`,
                zh: `施法者：${parts.join("；")}。${extras.join("")}`,
            }),
        );
    }

    const abilityCasts = unit.abilities
        .map((ability) => spellCatalog.find((spell) => spell.name === ability.name))
        .filter(
            (spell): spell is NonNullable<typeof spell> => spell !== undefined && spell.minimalCasterStackPower > 1,
        );
    if (abilityCasts.length) {
        const gates = commas(
            abilityCasts.map((spell) => `${quotedName(spell.name, language)}${gap}${spell.minimalCasterStackPower}+`),
        );
        const castNames = abilityCasts.map((spell) => spell.name);
        const castExtras = [
            ...(castNames.includes("Castling")
                ? [
                      t({
                          en: " Castling swaps only with an enemy of exactly the same footprint, and the target's magic resistance can make it fail.",
                          ru: " «Рокировка» меняет местами только с врагом точно такого же размера, а сопротивление магии цели может её сорвать.",
                          zh: "「王车易位」只能与占地大小完全相同的敌人交换位置，且目标的魔法抗性可能使其失败。",
                      }),
                  ]
                : []),
            ...(castNames.includes("Battle Roar")
                ? [
                      t({
                          en: " Battle Roar gives +1 movement per living Behemoth in the stack, so it shrinks with losses.",
                          ru: " «Боевой рёв» даёт +1 к движению за каждого живого Бегемота в отряде, поэтому слабеет с потерями.",
                          zh: "「战吼」按部队中每个存活的比蒙巨兽提供+1移动力，因此会随伤亡而减弱。",
                      }),
                  ]
                : []),
        ];
        const one = abilityCasts.length === 1;
        lines.push(
            t({
                en: `Casting needs stack power (${gates}): losses or a split can lock ${one ? "it" : "them"}.${castExtras.join("")}`,
                ru: `Для применения нужна сила отряда (${gates}): потери или разделение могут закрыть ${one ? "его" : "их"}.${castExtras.join("")}`,
                zh: `施放需要部队强度（${gates}）：伤亡或分兵可能使其无法施放。${castExtras.join("")}`,
            }),
        );
    }

    const auraAbilities = unit.abilities.filter(
        (ability) => ability.name.endsWith(" Aura") && ability.name !== "Disguise Aura",
    );
    if (auraAbilities.length) {
        const auras = auraAbilities.map((ability) => ability.name);
        const flat = auraAbilities.filter((ability) => !ability.isStackPowered).map((ability) => ability.name);
        const one = flat.length === 1;
        const splitNote = flat.length
            ? t({
                  en: ` ${flat.join(", ")} ${one ? "doesn't" : "don't"} depend on stack power, so a split projects ${one ? "it" : "them"} at full strength around each part (the same aura doesn't add up on a cell).`,
                  ru: ` ${commas(quoted(flat))} не ${one ? "зависит" : "зависят"} от силы отряда: разделённый носитель даёт ${one ? "её" : "их"} в полную силу вокруг каждой части (одна аура на клетке не складывается).`,
                  zh: `${commas(quoted(flat))}不受部队强度影响，因此分兵后的每一部分都会在周围投射全额光环（同一光环在同一格上不会叠加）。`,
              })
            : "";
        lines.push(
            t({
                en: `Aura (${auras.join(", ")}): Break turns it off for 2 laps; Might's Aura Range synergy widens it by ${might ? "1/2/3 cells" : `1/2 cells${mightLevel3}`}.${splitNote}`,
                ru: `Аура (${commas(quoted(auras))}): «Разлом» отключает её на 2 круга; синергия Мощи «Радиус аур» расширяет её на ${might ? "1/2/3 клетки" : `1/2 клетки${mightLevel3}`}.${splitNote}`,
                zh: `光环（${commas(quoted(auras))}）：「破势」会使其失效2轮；力量羁绊「光环范围」使其范围扩大${might ? "1/2/3格" : `1/2格${mightLevel3}`}。${splitNote}`,
            }),
        );
    }
    if (has("Disguise Aura")) {
        lines.push(
            t({
                en: "Disguise Aura: while Hidden it can't be singled out by attacks or spells, but area and line attacks still hit it; Break turns the aura off for 2 laps. Enemies reveal it within 3 cells — 4 or 5 if its own army has Might's Aura Range synergy at level 1 or 2.",
                ru: "«Аура маскировки»: пока отряд скрыт, его нельзя выбрать целью атаки или заклинания, но удары по площади и по линии его задевают; «Разлом» отключает ауру на 2 круга. Враги раскрывают его в радиусе 3 клеток — 4 или 5, если у его армии есть синергия Мощи «Радиус аур» 1-го или 2-го уровня.",
                zh: "「伪装光环」：处于「隐藏」状态时，它无法被攻击或法术单独选为目标，但范围与直线攻击仍会命中它；「破势」会使光环失效2轮。敌人在3格内即可识破它——若其所在军队拥有1级或2级力量羁绊「光环范围」，则为4格或5格。",
            }),
        );
    }
    const blessings = names.filter((name) => name.endsWith(" Blessing"));
    if (blessings.length) {
        lines.push(
            t({
                en: `Blessing (${blessings.join(", ")}): Break turns it off for 2 laps unless another unbroken carrier lives (a split stack keeps it).`,
                ru: `Благословение (${commas(quoted(blessings))}): «Разлом» отключает его на 2 круга, если в армии нет другого носителя без «Разлома» (разделённый отряд его сохраняет).`,
                zh: `祝福（${commas(quoted(blessings))}）：除非还有另一个未被破势的携带者存活，否则「破势」会使其失效2轮（分兵后的部队仍保留它）。`,
            }),
        );
    }

    const stackPowered = unit.abilities
        .filter(
            (ability) =>
                ability.isStackPowered &&
                !NOT_SCALED_BY_STACK_POWER.test(ability.name) &&
                !COUNT_SCALED_ABILITIES.has(ability.name),
        )
        .map((ability) => ability.name);
    if (stackPowered.length) {
        const one = stackPowered.length === 1;
        const full = stackPowered.filter(
            (name) =>
                !NO_ABILITY_POWER_SYNERGY.has(name) &&
                !TENTH_ABILITY_POWER_SYNERGY.has(name) &&
                !name.endsWith(" Blessing"),
        );
        const tenth = stackPowered.filter((name) => TENTH_ABILITY_POWER_SYNERGY.has(name));
        const count = unit.draftedAmount;
        const low = Math.floor(count / 2);
        const high = Math.ceil(count / 2);
        const lowPower = splitPower(low, count, unit.experience);
        const highPower = splitPower(high, count, unit.experience);
        const split =
            count <= 0
                ? ""
                : count === 1
                  ? t({
                        en: " It is a single creature: it can't be split, and its stack power holds until it dies (unless a bigger stack appears on the board).",
                        ru: " Это одно существо: его нельзя разделить, и сила отряда держится, пока оно живо (если на поле не появится отряд крупнее).",
                        zh: "它只有一个生物：无法分兵，其部队强度会一直保持到它阵亡（除非战场上出现更大的部队）。",
                    })
                  : lowPower === highPower
                    ? t({
                          en: ` Splitting it in half drops both halves to stack power ${lowPower}.`,
                          ru: ` Разделение пополам опускает обе половины до силы ${lowPower}.`,
                          zh: `对半分兵会使两半的部队强度都降至${lowPower}。`,
                      })
                    : t({
                          en: ` Splitting it into ${low} and ${high} drops the parts to stack power ${lowPower} and ${highPower}.`,
                          ru: ` Разделение на ${low} и ${high} опускает части до силы ${lowPower} и ${highPower}.`,
                          zh: `分成${low}和${high}两部分时，部队强度分别降至${lowPower}和${highPower}。`,
                      });
        const loses =
            count === 1
                ? ""
                : t({
                      en: ` ${one ? "weakens" : "weaken"} as the stack loses creatures (stack power is a share of the strongest stack on the board).`,
                      ru: ` ${one ? "слабеет" : "слабеют"}, когда отряд теряет существ (сила отряда — доля от сильнейшего отряда на поле).`,
                      zh: "，会随部队损失生物而减弱（部队强度是相对于战场上最强部队的比例）。",
                  });
        const fullPoints = might ? "+5/+8/+12" : "+5/+8";
        const tenthPoints = t({
            en: might ? "+0.5/+0.8/+1.2" : "+0.5/+0.8",
            ru: might ? "+0,5/+0,8/+1,2" : "+0,5/+0,8",
            zh: might ? "+0.5/+0.8/+1.2" : "+0.5/+0.8",
        });
        /** Russian names stay in the nominative after «способности» / «способностям». */
        const ruAbilities = (items: readonly string[]): string =>
            `${items.length === 1 ? "способности" : "способностям"} ${commas(quoted(items))}`;
        const synergy = [
            ...(full.length
                ? [
                      t({
                          en: `${fullPoints} points to ${full.join(", ")}`,
                          ru: `${fullPoints} очков ${ruAbilities(full)}`,
                          zh: `为${commas(quoted(full))}提供${fullPoints}点`,
                      }),
                  ]
                : []),
            ...(tenth.length
                ? [
                      t({
                          en: `a tenth of that (${tenthPoints}) to ${tenth.join(", ")}`,
                          ru: `десятую часть этого (${tenthPoints}) — ${ruAbilities(tenth)}`,
                          zh: `为${commas(quoted(tenth))}提供其十分之一（${tenthPoints}）`,
                      }),
                  ]
                : []),
        ];
        const synergyText = synergy.length
            ? t({
                  en: ` Might's Abilities power synergy adds ${synergy.join(" and ")}${might ? "" : mightLevel3}.`,
                  ru: ` Синергия Мощи «Сила способностей» добавляет ${synergy.join(" и ")}${might ? "" : mightLevel3}.`,
                  zh: `力量羁绊「技能强度」${synergy.join("，并")}${might ? "" : mightLevel3}。`,
              })
            : "";
        lines.push(
            t({
                en: `Stack-powered: ${stackPowered.join(", ")}${loses || "."}${split}${synergyText}`,
                ru: `От силы отряда ${one ? "зависит" : "зависят"} ${commas(quoted(stackPowered))}${loses ? `:${loses}` : "."}${split}${synergyText}`,
                zh: `受部队强度影响的技能：${commas(quoted(stackPowered))}${loses || "。"}${split}${synergyText}`,
            }),
        );
    }

    if (unit.draftedAmount === 1) {
        lines.push(
            t({
                en: "A single creature: Armageddon's second wave (lap 13) removes it even at full health — waves 2–4 kill whole creatures, rounded up.",
                ru: "Одно существо: вторая волна Армагеддона (13-й круг) убирает его целиком даже при полном здоровье — волны 2–4 убивают существ целиком, с округлением вверх.",
                zh: "单个生物：末日审判的第二波（第13轮）即使在其满生命值时也会将其消灭——第2–4波按整个生物计算击杀，向上取整。",
            }),
        );
    }
    if (has("AI Driven")) {
        lines.push(
            t({
                en: "AI Driven: the game plays this stack — on its turn it charges the nearest enemy it can reach; while it is Broken, you control it.",
                ru: "«Под управлением ИИ»: этим отрядом играет игра — в свой ход он бросается на ближайшего достижимого врага; пока на нём «Разлом», им управляете вы.",
                zh: "「AI 操控」：该部队由游戏操控——轮到它时会冲向能够到达的最近敌人；处于破势状态时由你控制。",
            }),
        );
    }
    if (has("Mechanism")) {
        lines.push(
            t({
                en: "Mechanism: immune to Mind abilities and spells and to poison, morale always 0; can't be healed or resurrected; Stun and Freeze land 1.5× as often, Paralysis and Shatter Armor are 50% stronger, and it takes 50% more from physical area and line attacks (Amulet of Resolve offsets part of it). Break lifts all of this for 2 laps.",
                ru: "«Механизм»: иммунитет к способностям и заклинаниям Разума и к яду, мораль всегда 0; лечить и воскрешать нельзя; «Оглушение» и «Заморозка» срабатывают в 1,5 раза чаще, «Паралич» и «Сокрушение брони» на 50% сильнее, а от физических атак по площади и по линии — на 50% больше урона («Амулет решимости» частично это гасит). «Разлом» снимает всё это на 2 круга.",
                zh: "「机械」：免疫精神类技能与法术以及中毒，士气始终为0；无法被治疗或复活；「眩晕」与「冰冻」的触发几率×1.5，「麻痹」与「碎甲」效果增强50%，受到的物理范围与直线攻击伤害提高50%（「坚毅护符」可抵消一部分）。「破势」会使以上全部失效2轮。",
            }),
        );
    }
    if (has("Madness")) {
        lines.push(
            t({
                en: "Madness: immune to Mind abilities and spells; morale is always 0, so no Morale or Dismorale. Break lifts this for 2 laps.",
                ru: "«Безумие»: иммунитет к способностям и заклинаниям Разума; мораль всегда 0 — ни высокой морали, ни упадка духа. «Разлом» снимает это на 2 круга.",
                zh: "「疯狂」：免疫精神类技能与法术；士气始终为0，因此不会士气高昂或士气低落。「破势」会使其失效2轮。",
            }),
        );
    }
    if (has("Enchanted Skin")) {
        lines.push(
            t({
                en: "Enchanted Skin: immune to every spell from either side (the Blacksmith's Craft, an ability, still reaches it) to magic damage (Chain Lightning, Fire Breath, Fire Shield, Fireforged burns, Fire Wall) and to Rime Charm's slow and Gravechain's Gravebound (but still relays the chain to neighbors); its own Gravechain curse still costs 1 movement step. Physical attacks, on-hit effects (Stun, Blindness, Paralysis, Petrifying Gaze, Break), auras and blessings still reach it, and Break takes the immunity away for 2 laps.",
                ru: "«Зачарованная кожа»: иммунитет ко всем заклинаниям обеих сторон («Ковка» Кузнеца — способность — до него всё же достаёт), к магическому урону («Цепная молния», «Огненное дыхание», «Огненный щит», поджоги «Огнекованого меча», «Огненная стена») и к замедлениям «Талисмана инея» и «Могильным узам» от «Могильной цепи» (но передаёт цепь соседям); собственное проклятие «Могильной цепи» всё равно отнимает 1 шаг. Физические атаки, эффекты ударов («Оглушение», «Слепота», «Паралич», «Окаменяющий взгляд», «Разлом»), ауры и благословения на него действуют, а «Разлом» снимает иммунитет на 2 круга.",
                zh: "「魔化皮肤」：免疫双方的所有法术（铁匠的「锻造」属于技能，仍能作用于它）、魔法伤害（「连锁闪电」、「火焰吐息」、「火焰护盾」、「火铸之剑」的灼烧、「火墙」），以及「霜华护符」的减速和「墓链」的「墓缚」（但仍会把锁链传递给相邻单位）；己方「墓链」的诅咒仍会使其损失1点移动步数。物理攻击、命中效果（「眩晕」、「致盲」、「麻痹」、「石化凝视」、「破势」）、光环与祝福仍对它有效，「破势」会使其免疫失效2轮。",
            }),
        );
    }
    for (const element of Object.keys(ELEMENT_LINES)) {
        if (has(element)) {
            lines.push(ELEMENT_LINES[element][language]);
        }
    }
    if (has("Wild Regeneration")) {
        lines.push(
            t({
                en: "Wild Regeneration: at the start of each of its turns its wounded front creature heals to full, so only whole-creature kills stick — finish creatures off before its turn; Break turns it off for 2 laps.",
                ru: "«Дикая регенерация»: в начале каждого своего хода раненое переднее существо восстанавливается полностью, поэтому засчитываются только убитые целиком — добивайте существ до его хода; «Разлом» отключает её на 2 круга.",
                zh: "「野性再生」：在它每个回合开始时，受伤的最前方生物会恢复满生命值，因此只有整只击杀才算数——在它行动前把生物彻底消灭；「破势」会使其失效2轮。",
            }),
        );
    }
    if (has("Heavy Armor")) {
        lines.push(
            t({
                en: "Heavy Armor: all magic hits it up to 50% harder (by its stack power and luck) — damage spells, Fire Wall, Fireforged burns, Chain Lightning, Fire Breath and Fire Shield.",
                ru: "«Тяжёлая броня»: вся магия бьёт его до 50% сильнее (по его силе отряда и удаче) — заклинания урона, «Огненная стена», поджоги «Огнекованого меча», «Цепная молния», «Огненное дыхание» и «Огненный щит».",
                zh: "「重甲」：所有魔法对它的伤害最多提高50%（取决于其部队强度与幸运）——伤害法术、「火墙」、「火铸之剑」的灼烧、「连锁闪电」、「火焰吐息」与「火焰护盾」。",
            }),
        );
    }
    if (has("Small Specie")) {
        lines.push(
            t({
                en: "Small Specie: its dodge works only against level 4 creatures — the 2x2 giants; everyone else, 2x1 rectangles included, hits it normally.",
                ru: "«Мелкий вид»: уклонение работает только против существ 4-го уровня — гигантов 2x2; все остальные, включая прямоугольники 2x1, бьют его как обычно.",
                zh: "「小型生物」：其闪避只对4级生物——2x2的巨型生物——有效；其他所有单位，包括2x1的长方形单位，都能正常命中它。",
            }),
        );
    }
    if (has("Water Shield")) {
        lines.push(
            t({
                en: "Water Shield: the first damage it takes in the fight is reduced to 0 — pop it with a cheap hit before your main attack; fire goes through it without breaking it, including Fireball, Fire Breath, Fire Shield and a Fireforged burn.",
                ru: "«Водный щит»: первый урон в бою снижается до 0 — снимите щит дешёвым ударом перед главной атакой; огонь проходит сквозь щит, не снимая его: «Огненный шар», «Огненное дыхание», «Огненный щит» и поджог «Огнекованого меча».",
                zh: "「水之护盾」：战斗中受到的第一次伤害降为0——在主力攻击之前先用一次廉价攻击打破护盾；火焰会穿过护盾而不使其破裂，包括「火球术」、「火焰吐息」、「火焰护盾」与「火铸之剑」的灼烧。",
            }),
        );
    }
    return lines;
}
