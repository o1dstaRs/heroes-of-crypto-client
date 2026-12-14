import { ARTIFACT_POWER as A } from "@heroesofcrypto/common/src/artifacts/artifact_properties";

import { byLanguage } from "../localization";
import { formatNumber, type NoteLanguage } from "./format";
import { gameName, joinList } from "./names";
import { MAGIC_DAMAGE_SPELLS } from "./unit-counters";
import { allUnits, type Unit } from "../units-data";

const MAGIC_DAMAGE_ABILITIES = ["Chain Lightning", "Fire Breath", "Fire Shield"];
const SPLASH_ABILITIES = ["Area Throw", "Large Caliber", "Chakram", "Lightning Spin", "Skewer Strike", "Through Shot"];
const TOME_BUFF_SPELLS = [
    "Riot",
    "Mass Riot",
    "Spiritual Armor",
    "Magic Mirror",
    "Mass Magic Mirror",
    "Empower",
    "Fireforged Sword",
    "Helping Hand",
];

const draftable = (): Unit[] => allUnits.filter((unit) => !unit.summonedOnly);
const hasAbility = (unit: Unit, names: readonly string[]): boolean =>
    unit.abilities.some((ability) => names.includes(ability.name));
const spellsOf = (unit: Unit): string[] => unit.spells.map((entry) => entry.replace(/^[^:]+:/, ""));
const carriers = (names: readonly string[]): string[] =>
    draftable()
        .filter((unit) => hasAbility(unit, names))
        .map((unit) => unit.name);

/** Unit names in the language's own spelling, de-duplicated and joined as "A, B and C". */
const list = (items: readonly string[], language: NoteLanguage): string =>
    joinList(
        [...new Set(items)].map((item) => gameName(item, language)),
        language,
    );

/** "Blindness (Unicorn), Aggr (Pikeman)…": an ability and the draftable units that carry it. */
const abilityCarriers = (names: readonly string[], language: NoteLanguage): string =>
    list(
        names
            .map((name) => ({ name, units: carriers([name]) }))
            .filter((entry) => entry.units.length)
            .map((entry) => {
                const units = entry.units.map((unit) => gameName(unit, language));
                return byLanguage(language, {
                    en: `${entry.name} (${units.join(", ")})`,
                    ru: `«${gameName(entry.name, language)}» (${units.join(", ")})`,
                    zh: `「${gameName(entry.name, language)}」（${units.join("、")}）`,
                });
            }),
        language,
    );

/** Skewer Strike reaches only the unit behind a one-cell target, so the Pikeman is a splash unit only there. */
const skewerNote = (language: NoteLanguage): string => {
    const skewers = carriers(["Skewer Strike"]);
    if (!skewers.length) {
        return "";
    }
    const who = list(skewers, language);
    return byLanguage(language, {
        en: ` (${who}: only the unit skewered behind a one-cell target)`,
        ru: ` (${who}: только отряд, пронзённый позади одноклеточной цели)`,
        zh: `（${who}：仅限被贯穿的单格目标身后的单位）`,
    });
};

/** An enemy Giant's Maul against Amulet of Resolve: its impact bonus first, then the status resistance. */
const maulAgainstAmulet = (language: NoteLanguage): string =>
    formatNumber(
        Math.round((1 + A.GIANTS_MAUL_AOE_PERCENT / 100) * (1 - A.AMULET_OF_RESOLVE_RESIST_PERCENT / 100) * 100) / 100,
        language,
    );

type Fit = (language: NoteLanguage, n: (value: number) => string) => string;

const FITS: Record<string, Fit> = {
    "Veteran Helm": (language, n) =>
        byLanguage(language, {
            en: `Every unit takes about ${n(100 - 10000 / (100 + A.VETERAN_HELM_PERCENT))}% less physical damage (damage is divided by armor), whatever its armor — a small, even defense. It also softens Fire Breath, which is priced like an attack, but does nothing against cast spells or Fire Shield.`,
            ru: `Каждый отряд получает примерно на ${n(100 - 10000 / (100 + A.VETERAN_HELM_PERCENT))}% меньше физического урона (урон делится на броню), какой бы ни была его броня, — небольшая ровная защита. Смягчает и «Огненное дыхание», которое считается как атака, но не помогает против заклинаний и «Огненного щита».`,
            zh: `每个单位所受物理伤害约降低${n(100 - 10000 / (100 + A.VETERAN_HELM_PERCENT))}%（伤害按护甲相除），与其护甲高低无关——一种小幅而均衡的防御。它也能削弱按攻击计算的「火焰吐息」，但对施放的法术和「火焰护盾」无效。`,
        }),
    "Amulet of Resolve": (language) =>
        byLanguage(language, {
            en: "Useful against control effects and physical area or line attacks, especially for Mechanism units.",
            ru: "Полезен против контроля и физических атак по площади и по линии, особенно для отрядов с «Механизмом».",
            zh: "适合应对控制效果以及物理范围或直线攻击，对「机械」单位尤其有用。",
        }),
    "Swift Boots": (language, n) => {
        const walkers = list(
            draftable()
                .filter(
                    (unit) =>
                        unit.movementType !== "FLY" &&
                        (unit.attackType === "MELEE" || unit.attackType === "MELEE_MAGIC"),
                )
                .map((unit) => unit.name),
            language,
        );
        const chargers = list(carriers(["Rapid Charge"]), language);
        return byLanguage(language, {
            en: `+${n(A.SWIFT_BOOTS_STEPS)}% steps for non-flying melee units only, melee/magic ones included: ${walkers}. Best with Rapid Charge (${chargers}), where every extra cell is extra damage.`,
            ru: `Даёт +${n(A.SWIFT_BOOTS_STEPS)}% шагов только нелетающим отрядам ближнего боя, включая ближний бой с магией: ${walkers}. Лучше всего со «Стремительным натиском» (${chargers}), где каждая лишняя клетка — это лишний урон.`,
            zh: `仅为非飞行的近战单位（包括近战兼魔法单位）提供+${n(A.SWIFT_BOOTS_STEPS)}%步数：${walkers}。与「迅猛冲锋」（${chargers}）搭配最佳，每多走一格就多一分伤害。`,
        });
    },
    "Winged Boots": (language, n) => {
        const flyers = list(
            draftable()
                .filter((unit) => unit.movementType === "FLY")
                .map((unit) => unit.name),
            language,
        );
        return byLanguage(language, {
            en: `Flyers only (+${n(A.WINGED_BOOTS_STEPS)} movement, +${n(A.WINGED_BOOTS_ARMOR)} armor): ${flyers} — the more of them you field, the more it gives.`,
            ru: `Только летающим (+${n(A.WINGED_BOOTS_STEPS)} к движению и +${n(A.WINGED_BOOTS_ARMOR)} к броне): ${flyers} — чем больше их в армии, тем больше пользы.`,
            zh: `仅限飞行单位（+${n(A.WINGED_BOOTS_STEPS)}移动力，+${n(A.WINGED_BOOTS_ARMOR)}护甲）：${flyers}——上场的飞行单位越多，收益越大。`,
        });
    },
    "Dual Strike Charm": (language) => {
        const doubles = list(carriers(["Double Punch", "Double Shot", "Double Throw"]), language);
        return byLanguage(language, {
            en: `Only does something with a second attack — Double Punch, Double Shot or Double Throw: ${doubles} (and whatever Craft forges). Nothing without them.`,
            ru: `Работает только со вторыми атаками — «Двойной удар», «Двойной выстрел» и «Двойной бросок»: ${doubles} (и с тем, что выкует «Ковка»). Без них ничего не даёт.`,
            zh: `只对第二次攻击生效——「双重重拳」、「双重射击」或「双重投掷」：${doubles}（以及「锻造」打造出的武器）。没有这些技能则毫无作用。`,
        });
    },
    "Wounding Charm": (language, n) => {
        const owners = list(carriers(["Deep Wounds Level 1"]), language);
        const higher = list(carriers(["Deep Wounds Level 2", "Deep Wounds Level 3"]), language);
        return byLanguage(language, {
            en: `Best with melee armies: every melee hit adds wounds, while shooters (and Fire Breath) only cash them in — spells ignore wounds; luck counts in full in every wound. ${owners} gains nothing (it already owns this card); ${higher} add its ${n(A.WOUNDING_CHARM_DEEP_WOUNDS_PERCENT)} on top of their own.`,
            ru: `Для армий ближнего боя: раны добавляет каждый удар в ближнем бою, а стрелки (и «Огненное дыхание») лишь пользуются уже нанесёнными — заклинания раны не учитывают; удача входит в каждую рану целиком. ${owners} ничего не получает (эта карта у него уже есть); ${higher} добавляют её ${n(A.WOUNDING_CHARM_DEEP_WOUNDS_PERCENT)} к своей.`,
            zh: `最适合近战军队：每次近战命中都会叠加创伤，而射手（以及「火焰吐息」）只能利用已有的创伤——法术不计创伤；幸运会完整计入每层创伤。${owners}不会获得任何收益（它已拥有这张卡牌）；${higher}会在自身数值上再加${n(A.WOUNDING_CHARM_DEEP_WOUNDS_PERCENT)}。`,
        });
    },
    "Cursed Ward": (language, n) =>
        byLanguage(language, {
            en: `Costs little next to Life's Morale and Luck synergy at level 3 (morale is capped at +20, so an all-Life stack drops only to +18 — though it keeps no margin against morale losses) and hurts most where morale is already low: each lap a unit with negative morale rolls Dismorale at that many percent, so a Chaos unit (−1) goes from 1% to ${n(1 + A.CURSED_WARD_MORALE_PENALTY)}%. Its +${n(A.CURSED_WARD_LUCK)} luck is mostly lost where luck is already near +10 (Clover of Fortune, Luck Blessing).`,
            ru: `Почти бесплатен рядом с синергией Жизни «Мораль и удача» 3-го уровня (мораль ограничена +20, так что отряд армии из одной Жизни опускается лишь до +18 — но без запаса на потери морали) и больнее всего там, где мораль и так низкая: каждый круг отряд с отрицательной моралью получает упадок духа с шансом, равным ей в процентах, — у отряда Хаоса (−1) шанс растёт с 1% до ${n(1 + A.CURSED_WARD_MORALE_PENALTY)}%. Его +${n(A.CURSED_WARD_LUCK)} к удаче почти теряются, если удача уже около +10 («Клевер удачи», «Благословение удачи»).`,
            zh: `与3级生命羁绊「士气与幸运」搭配时几乎没有代价（士气上限为+20，因此纯生命军队的部队只会降到+18——但也就没有了应对士气损失的余量）；在士气本就偏低的军队中代价最大：每轮士气为负的单位会以等同其数值的百分比几率士气低落，因此混沌单位（−1）的几率会从1%升至${n(1 + A.CURSED_WARD_MORALE_PENALTY)}%。若幸运已接近+10（「幸运四叶草」、「幸运祝福」），它的+${n(A.CURSED_WARD_LUCK)}幸运大多会被浪费。`,
        }),
    "Hunter's Longbow": (language) => {
        const shooters = list(
            draftable()
                .filter((unit) => unit.attackType === "RANGE" && unit.rangeShots > 0)
                .map((unit) => unit.name),
            language,
        );
        return byLanguage(language, {
            en: `Swarms of cheap shooters: +1 attack per ranged stack is a big share of a low attack (with 5 ranged stacks an Arbalester goes 7 → 12, +71%) and little on a Tsar Cannon (46 → 51); split shooter stacks count too. Shooters: ${shooters}.`,
            ru: `Для стай дешёвых стрелков: +1 к атаке за отряд стрелков — большая доля низкой атаки (при 5 отрядах стрелков у Арбалетчика 7 → 12, +71%) и мелочь для Царь-пушки (46 → 51); разделённые отряды стрелков тоже считаются. Стрелки: ${shooters}.`,
            zh: `适合大量廉价射手：每支远程部队+1攻击，对低攻击单位而言占比很大（有5支远程部队时，弩手攻击从7 → 12，+71%），对沙皇炮则微不足道（46 → 51）；分兵后的射手部队同样计入。射手：${shooters}。`,
        });
    },
    "Barrel Barricade": (language) =>
        byLanguage(language, {
            en: "Shield shooters and obstruct approaches with two barrels inside your deployment zone. Each falls to one hit; leave routes for your own stacks.",
            ru: "Прикрывайте стрелков и перекрывайте подходы двумя бочками в своей зоне расстановки. Каждая разрушается одним ударом; не запирайте свои отряды.",
            zh: "在你的布阵区域内用两个木桶掩护射手、封堵敌人的接近路线。每个木桶一击即毁；记得给己方部队留出通路。",
        }),
    "Warlord's Edge": (language, n) =>
        byLanguage(language, {
            en: `Useful for armies that fight with attacks, especially shooters: +${n(A.WARLORDS_EDGE_RANGED_PERCENT)}% of base attack when shooting and +${n(A.WARLORDS_EDGE_PERCENT)}% in melee. Spells don't use attack.`,
            ru: `Для армий, которые бьют атаками, особенно стрелков: +${n(A.WARLORDS_EDGE_RANGED_PERCENT)}% базовой атаки при стрельбе и +${n(A.WARLORDS_EDGE_PERCENT)}% в ближнем бою. Заклинания атаку не используют.`,
            zh: `适合依靠攻击作战的军队，尤其是射手：射击时+${n(A.WARLORDS_EDGE_RANGED_PERCENT)}%基础攻击，近战时+${n(A.WARLORDS_EDGE_PERCENT)}%。法术不使用攻击属性。`,
        }),
    "Clover of Fortune": (language, n) => {
        const wounders = list(
            carriers(["Deep Wounds Level 1", "Deep Wounds Level 2", "Deep Wounds Level 3"]),
            language,
        );
        const chargers = list(carriers(["Rapid Charge"]), language);
        return byLanguage(language, {
            en: `+${n(A.CLOVER_LUCK)} luck, but luck is capped at +10: Nature units start at +4 and gain about +6, the others about +9. Every attack on your units deals about 1% less per point of luck, and luck counts in full in Deep Wounds (${wounders}), Piercing Spear and Boost Health (Centaur), Rapid Charge (${chargers} — +10 luck doubles its per-cell bonus) and percentage auras. It cancels an enemy Misfortune (luck 0 instead of −10). Less useful alongside a strong Luck Blessing: its army-wide +2/4/6/8/10 bonus may already bring luck to the cap.`,
            ru: `+${n(A.CLOVER_LUCK)} к удаче, но удача ограничена +10: отряды Природы начинают с +4 и получают около +6, остальные — около +9. Каждая атака по вашим отрядам наносит примерно на 1% меньше за очко удачи, а удача целиком входит в «Глубокие раны» (${wounders}), «Пробивающее копьё» и «Усиленное здоровье» (Кентавр), «Стремительный натиск» (${chargers} — при +10 удачи бонус за клетку удваивается) и процентные ауры. Отменяет вражеское «Невезение» (удача 0 вместо −10). Менее полезен рядом с сильным «Благословением удачи»: его бонус +2/4/6/8/10 на всю армию может уже довести удачу до предела.`,
            zh: `幸运+${n(A.CLOVER_LUCK)}，但幸运上限为+10：自然单位初始为+4，因此约获得+6，其他单位约获得+9。每点幸运使你的单位所受的每次攻击伤害约降低1%，且幸运会完整计入「深度创伤」（${wounders}）、「穿刺长矛」与「强健体魄」（半人马）、「迅猛冲锋」（${chargers}——+10幸运使其每格加成翻倍）以及百分比光环。它能抵消敌方的「厄运」（幸运为0而非−10）。与强力的「幸运祝福」同时使用时价值较低：其全军+2/4/6/8/10的加成可能已经让幸运达到上限。`,
        });
    },
    "Crown of Command": (language, n) =>
        byLanguage(language, {
            en: `+${n(A.CROWN_STEPS)} movement and +${n(A.CROWN_ARMOR)} armor for everyone; its +${n(A.CROWN_MORALE)} morale means more Morale rolls, but morale caps at +20: next to Life's Morale and Luck synergy it adds only 3/5/6/8 to fresh Life/Might/Nature/Chaos creatures at level 2 (+13) and nothing at level 3 — there the +8 instead keeps a stack at +20 through 8 more points of morale loss — and Madness and Mechanism units get none.`,
            ru: `+${n(A.CROWN_STEPS)} к движению и +${n(A.CROWN_ARMOR)} к броне всем; +${n(A.CROWN_MORALE)} к морали — это чаще высокая мораль, но мораль ограничена +20: рядом с синергией Жизни «Мораль и удача» 2-го уровня (+13) корона добавляет свежим существам Жизни, Мощи, Природы и Хаоса лишь 3/5/6/8, а на 3-м уровне — ничего, зато там +8 держат отряд на +20 при потере ещё 8 очков морали; отряды с «Безумием» и «Механизмом» морали не получают.`,
            zh: `全员+${n(A.CROWN_STEPS)}移动力、+${n(A.CROWN_ARMOR)}护甲；+${n(A.CROWN_MORALE)}士气意味着更常士气高昂，但士气上限为+20：搭配2级生命羁绊「士气与幸运」（+13）时，它只为满状态的生命/力量/自然/混沌生物分别增加3/5/6/8，3级时则毫无增益——此时这+8转而让部队在再损失8点士气后仍保持+20；「疯狂」与「机械」单位不获得士气。`,
        }),
    "Giant's Maul": (language) => {
        const splashers = `${list(carriers(SPLASH_ABILITIES), language)}${skewerNote(language)}`;
        const maul = maulAgainstAmulet(language);
        return byLanguage(language, {
            en: `Armies with physical area and line attacks: ${splashers}. An enemy Amulet of Resolve all but cancels it (×${maul}). Keep your own stacks — a Tsar Cannon above all — out of the 3×3 around your own area targets.`,
            ru: `Для армий с физическими ударами по площади и по линии: ${splashers}. «Амулет решимости» у соперника почти обнуляет его (×${maul}). Держите свои отряды — особенно Царь-пушку — вне 3×3 вокруг целей ваших ударов по площади.`,
            zh: `适合拥有物理范围与直线攻击的军队：${splashers}。敌方的「坚毅护符」几乎会将其完全抵消（×${maul}）。让己方部队——尤其是沙皇炮——远离己方范围攻击目标周围的3×3区域。`,
        });
    },
    "Pendant of Vitality": (language, n) =>
        byLanguage(language, {
            en: `+${n(A.PENDANT_HP_PERCENT)}% health for every creature at −${n(A.PENDANT_ATTACK_PENALTY_PERCENT)}% base attack: for armies that win by lasting — fewer losses also keep stack power up; every unit's attack damage drops, but spells don't use attack, so it costs a caster army little.`,
            ru: `+${n(A.PENDANT_HP_PERCENT)}% здоровья каждому существу ценой −${n(A.PENDANT_ATTACK_PENALTY_PERCENT)}% базовой атаки: для армий, которые побеждают, выживая, — меньше потерь держит и силу отряда; урон атак всех отрядов при этом ниже, но заклинания атаку не используют, так что армиям заклинателей он почти ничего не стоит.`,
            zh: `每个生物生命值+${n(A.PENDANT_HP_PERCENT)}%，代价是基础攻击−${n(A.PENDANT_ATTACK_PENALTY_PERCENT)}%：适合靠持久作战取胜的军队——伤亡更少也能维持部队强度；所有单位的攻击伤害都会下降，但法术不使用攻击属性，因此对施法者军队几乎没有代价。`,
        }),
    "Farsight Quiver": (language) => {
        const shooters = list(
            draftable()
                .filter((unit) => unit.attackType === "RANGE" && unit.rangeShots > 0 && !hasAbility(unit, ["Sniper"]))
                .map((unit) => unit.name),
            language,
        );
        return byLanguage(language, {
            en: `Shooters without Sniper keep 1/1 at any distance and 1/2 through Smoke: ${shooters}. Nothing extra for the Arbalester — its Sniper already ignores the distance penalty, and Smoke already halves its shots.`,
            ru: `Для стрелков без «Снайпера»: их выстрелы остаются 1/1 на любой дистанции и 1/2 сквозь «Дым» — ${shooters}. Арбалетчик ничего не получает: его «Снайпер» и так отменяет штраф за дальность, а «Дым» и так ослабляет его выстрелы до 1/2.`,
            zh: `没有「狙击手」技能的射手在任何距离都保持1/1，穿过「烟雾」时为1/2：${shooters}。对弩手没有额外收益——它的「狙击手」本就无视距离惩罚，而「烟雾」本就会使其射击减半。`,
        });
    },
    "Berserker's Bond": (language, n) =>
        byLanguage(language, {
            en: `+${n(A.BERSERKERS_BOND_ATTACK)} base attack and −${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)} armor for everyone: a big share of a low attack (a Peasant's 9 → 12, +33%), little on a level-4 unit; the −${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)} armor costs low-armor stacks the most.`,
            ru: `+${n(A.BERSERKERS_BOND_ATTACK)} к базовой атаке и −${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)} к броне всем: большая доля низкой атаки (у Крестьянина 9 → 12, +33%) и мелочь на 4-м уровне; −${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)} брони сильнее бьёт по отрядам с низкой бронёй.`,
            zh: `全员基础攻击+${n(A.BERSERKERS_BOND_ATTACK)}、护甲−${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)}：对低攻击单位提升明显（农民9 → 12，+33%），对4级单位则微乎其微；−${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)}护甲对低护甲部队的影响最大。`,
        }),
    "Tome of Amplification": (language, n) => {
        const casters = list(
            draftable()
                .filter(
                    (unit) =>
                        spellsOf(unit).some((spell) => TOME_BUFF_SPELLS.includes(spell)) ||
                        hasAbility(unit, ["Battle Roar"]),
                )
                .map((unit) => unit.name),
            language,
        );
        const armor = n(4 * (1 + A.TOME_BUFF_POWER_PERCENT / 100));
        return byLanguage(language, {
            en: `Buff casters: ${casters}. With it Wind Flow gives your own flyers +${armor} armor for the same −4 movement.`,
            ru: `Для заклинателей положительных эффектов: ${casters}. С ним «Поток ветра» даёт вашим летающим +${armor} к броне при прежних −4 к движению.`,
            zh: `适合增益施法者：${casters}。有了它，「风之流」会为你的飞行单位提供+${armor}护甲，移动力惩罚仍为−4。`,
        });
    },
    "Rime Charm": (language) => {
        const splashers = `${list(carriers(SPLASH_ABILITIES), language)}${skewerNote(language)}`;
        return byLanguage(language, {
            en: `Armies that hit many different stacks: a stack that is already slowed can't be chilled again or refreshed, and every unit struck by splash or a piercing shot rolls separately (${splashers}); −25% movement matters most against melee rushes.`,
            ru: `Для армий, которые бьют много разных отрядов: уже замедленный отряд нельзя заморозить снова или продлить эффект, а каждый задетый ударом по площади или пробивающим выстрелом отряд бросает отдельно (${splashers}); −25% движения важнее всего против рывков ближнего боя.`,
            zh: `适合会命中许多不同部队的军队：已被减速的部队无法再次被冰冻或刷新，而每个被溅射或穿透射击命中的单位都会单独判定（${splashers}）；−25%移动力对抗近战突袭时最为关键。`,
        });
    },
    Gravechain: (language) =>
        byLanguage(language, {
            en: "For armies controlling clustered enemy stacks: the chain can slow the target's neighbors even when the target avoids the effect, and it grounds the flyers it catches. Particularly useful against tightly grouped melee units. Your shooters pay with less movement, while your melee units have a harder approach: every allied unit loses 1 step. Spreading out reduces the number of connected targets.",
            ru: "Для армий, которые сдерживают сближенные вражеские отряды: цепь замедляет и соседей цели, даже если сама цель избежала эффекта, и прижимает к земле пойманных летающих. Особенно полезна против плотных групп бойцов ближнего боя. Ваши стрелки платят за неё меньшим перемещением, а бойцам ближнего боя сложнее сближаться: каждый ваш отряд теряет 1 шаг. Рассредоточенная расстановка уменьшает число связанных целей.",
            zh: "适合压制密集敌方部队的军队：即使目标本身避开了效果，锁链也能减速其相邻单位，并让被锁住的飞行单位落地。对紧密集结的近战单位尤其有效。你的射手要以更少的移动力为代价，近战单位也更难接近敌人：你的每个单位都会损失1步。分散布阵会减少相连目标的数量。",
        }),
    "Lava Striders": (language) =>
        byLanguage(language, {
            en: "Only on FIRE PIT and only until the lava dries (lap 10, earlier after stalled laps): for armies that want the centre early — a move through lava also gives Made of Fire (+10% to stats and abilities for 2 laps).",
            ru: "Только на карте «ОГНЕННАЯ ЯМА» и только пока лава не высохнет (10-й круг, раньше после затянутых кругов): для армий, которые хотят рано занять центр, — перемещение через лаву ещё и даёт «Сотканный из огня» (+10% к характеристикам и способностям на 2 круга).",
            zh: "仅在「火坑」地图上、且只在熔岩干涸之前有效（第10轮，僵持的轮次会使其提前）：适合想尽早占领中央的军队——穿过熔岩的移动还会获得「火焰之躯」（属性与技能+10%，持续2轮）。",
        }),
    "Keen Blade": (language, n) => {
        const arbalester = `${n(7)} → ${n(7 + A.KEEN_BLADE_RANGED_FLAT)}, +${n((A.KEEN_BLADE_RANGED_FLAT / 7) * 100)}%`;
        const dragon = `${n(48)}, +${n((A.KEEN_BLADE_FLAT / 48) * 100)}%`;
        return byLanguage(language, {
            en: `Ranged units get +${n(A.KEEN_BLADE_RANGED_FLAT)} base attack and melee units get +${n(A.KEEN_BLADE_FLAT)}: worth most on low-attack stacks (an Arbalester's ${arbalester}), little on a level-4 unit (a Black Dragon's ${dragon}).`,
            ru: `Фиксированные +${n(A.KEEN_BLADE_RANGED_FLAT)} к базовой атаке стрелков и +${n(A.KEEN_BLADE_FLAT)} у отрядов ближнего боя: заметны на отрядах с низкой атакой (Арбалетчик ${arbalester}) и мало дают отрядам 4-го уровня (Чёрный дракон ${dragon}).`,
            zh: `远程单位基础攻击+${n(A.KEEN_BLADE_RANGED_FLAT)}，近战单位+${n(A.KEEN_BLADE_FLAT)}：对低攻击部队最有价值（弩手${arbalester}），对4级单位则收效甚微（黑龙${dragon}）。`,
        });
    },
    "Iron Plate": (language, n) =>
        byLanguage(language, {
            en: `A flat +${n(A.IRON_PLATE_FLAT)} base armor: worth most on low-armor stacks (a Peasant's 7 → 8, about 12% less physical damage), little on armored ones (a Black Dragon's 40 → 41, about 2%).`,
            ru: `Фиксированные +${n(A.IRON_PLATE_FLAT)} к базовой броне: заметны на отрядах с низкой бронёй (Крестьянин 7 → 8 — примерно на 12% меньше физического урона) и мало что дают бронированным (Чёрный дракон 40 → 41 — около 2%).`,
            zh: `固定+${n(A.IRON_PLATE_FLAT)}基础护甲：对低护甲部队最有价值（农民7 → 8，所受物理伤害约降低12%），对高护甲部队则收效甚微（黑龙40 → 41，约2%）。`,
        }),
    "Titan Plate": (language, n) =>
        byLanguage(language, {
            en: `+${n(A.TITAN_PLATE_PERCENT)}% of base armor for every unit — counted after the Armor augment, Pegasus Might and Wind Flow, and added as its own bonus, so percentage armor buffs don't multiply it: about ${n(100 - 10000 / (100 + A.TITAN_PLATE_PERCENT))}% less physical damage for everyone, whatever their armor. It also softens Fire Breath, but does nothing against cast spells or Fire Shield.`,
            ru: `+${n(A.TITAN_PLATE_PERCENT)}% базовой брони каждому отряду — считается после «Усиления брони», «Мощи пегаса» и «Потока ветра» и добавляется отдельным бонусом, поэтому процентные усиления брони его не умножают: примерно на ${n(100 - 10000 / (100 + A.TITAN_PLATE_PERCENT))}% меньше физического урона всем, какой бы ни была броня. Смягчает и «Огненное дыхание», но не помогает против заклинаний и «Огненного щита».`,
            zh: `每个单位+${n(A.TITAN_PLATE_PERCENT)}%基础护甲——在「护甲强化」、「天马之力」与「风之流」之后计算，并作为独立加成叠加，因此百分比护甲增益不会将其放大：所有单位所受物理伤害约降低${n(100 - 10000 / (100 + A.TITAN_PLATE_PERCENT))}%，与护甲高低无关。它也能削弱「火焰吐息」，但对施放的法术和「火焰护盾」无效。`,
        }),
    "Mage's Ring": (language) => magicDealersFit(language),
    "Archmage's Ring": (language) => magicDealersFit(language),
    "Quiver of Echoes": (language) =>
        byLanguage(language, {
            en: "For ranged armies: a chance for an extra volley. Particularly useful with Area Throw, Large Caliber, Through Shot and Chakram, and stacks with Double Shot and Double Throw. Keep ammunition available: an empty quiver cannot fire the echo. Melee units receive no bonus.",
            ru: "Для армий со стрелками: шанс на дополнительный залп. Особенно полезен с «Броском по площади», «Крупным калибром», «Сквозным выстрелом» и «Чакрамом»; сочетается с «Двойным выстрелом» и «Двойным броском». Следите за запасом боеприпасов: после его исчерпания эхо не вылетит. Отряды ближнего боя бонус не получают.",
            zh: "适合远程军队：有几率额外进行一次齐射。与「范围投掷」、「大口径」、「贯穿射击」和「环刃」搭配尤其有效，并可与「双重射击」和「双重投掷」叠加。注意保留弹药：箭袋空了就无法发出回响。近战单位不获得加成。",
        }),
    "Last Fuse": (language, n) =>
        byLanguage(language, {
            en: `For armies that can finish enemy stacks near other enemies. Powerful attackers have a larger blast floor: ${n(A.LAST_FUSE_MIN_DAMAGE_PER_POWER)} per attacker stack power, or ${n(A.LAST_FUSE_PERCENT)}% of actual killing damage when higher. A wounded target can still explode for that minimum; its own power does not set the floor. Resurrection prevents a burst and Water Shield absorbs one blast. Your allies are safe.`,
            ru: `Для армий, которые добивают врагов рядом с другими вражескими отрядами. Сильные атакующие получают больший минимум взрыва: ${n(A.LAST_FUSE_MIN_DAMAGE_PER_POWER)} за единицу силы атакующего отряда, или ${n(A.LAST_FUSE_PERCENT)}% фактического урона добивания, если это больше. Раненая цель всё ещё может взорваться на этот минимум; её собственная сила на него не влияет. «Воскрешение» отменяет взрыв, «Водный щит» поглощает одно попадание. Ваши союзники в безопасности.`,
            zh: `适合能在其他敌人附近终结敌方部队的军队。强力的攻击者拥有更高的爆炸下限：攻击部队每点部队强度${n(A.LAST_FUSE_MIN_DAMAGE_PER_POWER)}点，若实际致命伤害的${n(A.LAST_FUSE_PERCENT)}%更高则取后者。受伤的目标仍可能以该最低值爆炸；其自身强度不决定下限。「复活」会阻止爆炸，「水之护盾」可吸收一次爆炸。你的友军是安全的。`,
        }),
    "Aegis of the Arcane": (language, n) => {
        const points = A.AEGIS_OF_THE_ARCANE_MAGIC_DEFENSE;
        const own = 15;
        const combined = (1 - (1 - own / 100) * (1 - points / 100)) * 100;
        return byLanguage(language, {
            en: `Armies that will take spells and magic damage. Every unit gets a separate ${n(points)}% magic-defense roll, combined with its own defense by the usual formula: ${n(own)} and this roll is ${n(combined)}, not ${n(own + points)}. At 0 it is the whole ${n(points)}. Magic Shield, Wardguard, Warding Mane Blessing and Arcane Ward Blessing are further separate rolls. Nothing for a Black Dragon while Enchanted Skin holds; after Break the dragon keeps the roll. It does nothing against Stun, Freeze, Paralysis, Blindness or the gazes.`,
            ru: `Для армий, по которым бьют заклинаниями и магическим уроном. Каждый отряд получает отдельный бросок магической защиты на ${n(points)}%, который сочетается с его собственной защитой по обычной формуле: ${n(own)} и этот бросок дают ${n(combined)}, а не ${n(own + points)}. При собственной защите 0 бросок и есть все ${n(points)}. «Магический щит», «Страж-оберег», «Благословение оберегающей гривы» и «Благословение тайного оберега» — ещё отдельные броски. Бесполезен для Чёрного дракона, пока держится «Зачарованная кожа»; после «Разлома» дракон сохраняет бросок. Против «Оглушения», «Заморозки», «Паралича», «Слепоты» и взглядов не помогает.`,
            zh: `适合会承受法术与魔法伤害的军队。每个单位获得一次独立的${n(points)}%魔法防御判定，按常规公式与自身防御组合：${n(own)}加上这次判定为${n(combined)}，而不是${n(own + points)}。自身防御为0时，就是完整的${n(points)}。「魔法护盾」、「结界守卫」、「护佑鬃毛祝福」与「奥术结界祝福」是各自独立的额外判定。只要「魔化皮肤」仍在，对黑龙毫无作用；被「破势」后，黑龙保留这次判定。对「眩晕」、「冰冻」、「麻痹」、「致盲」或各类凝视无效。`,
        });
    },
};

function magicDealersFit(language: NoteLanguage): string {
    const dealers = list(
        draftable()
            .filter(
                (unit) =>
                    spellsOf(unit).some((spell) => MAGIC_DAMAGE_SPELLS.has(spell)) ||
                    hasAbility(unit, MAGIC_DAMAGE_ABILITIES),
            )
            .map((unit) => unit.name),
        language,
    );
    return byLanguage(language, {
        en: `Armies with magic damage: ${dealers}. It adds into one sum with the Empower augment and Sylvan Focus.`,
        ru: `Для армий с магическим уроном: ${dealers}. Складывается в одну сумму с «Усилением магии» и «Лесной сосредоточенностью».`,
        zh: `适合拥有魔法伤害的军队：${dealers}。与「赋能强化」和「森林专注」合并为一个总和。`,
    });
}

/** Which armies an artifact suits, and where it is wasted — from the units that actually carry what it boosts. */
export const artifactFit = (name: string, language: NoteLanguage): string | undefined =>
    FITS[name]?.(language, (value) => formatNumber(Math.round(value * 10) / 10, language));
