import { ARTIFACT_POWER as A } from "@heroesofcrypto/common/src/artifacts/artifact_properties";

import { renderNote, type NoteLanguage, type NoteSpec } from "./format";

const physicalAreaAttacks: Readonly<Record<NoteLanguage, string>> = {
    en: "Area Throw, Large Caliber, Chakram, Lightning Spin, Through Shot and the unit behind a Skewer Strike",
    ru: "«Бросок по площади», «Крупный калибр», «Чакрам», «Молниеносный вихрь», «Сквозной выстрел» и отряд за целью «Удара насквозь»",
    zh: "「范围投掷」、「大口径」、「环刃」、「闪电回旋」、「贯穿射击」以及「贯穿打击」目标身后的单位",
};

/** Tome of Amplification on a buff's base number, as the engine scales it. */
const tomed = (base: number): number => base * (1 + A.TOME_BUFF_POWER_PERCENT / 100);

/** Aegis of the Arcane's worked example: a unit with 15 of its own defense, then a 50% Magic Shield on top. */
const aegisExample = () => {
    const points = A.AEGIS_OF_THE_ARCANE_MAGIC_DEFENSE;
    const own = 15;
    const shield = 50;
    const withOwn = (1 - (1 - own / 100) * (1 - points / 100)) * 100;
    const withShield = (1 - (1 - own / 100) * (1 - points / 100) * (1 - shield / 100)) * 100;
    return { points, own, shield, withOwn, withShield };
};

/** Last Fuse's minimum blast at attacker stack powers 1–5, joined as "25/50/75/100/125". */
const lastFuseMinimums = (n: (value: number) => string): string =>
    [1, 2, 3, 4, 5].map((power) => n(power * A.LAST_FUSE_MIN_DAMAGE_PER_POWER)).join("/");
/** Last Fuse's worked example: a power-3 attacker that takes 500 actual HP with the killing hit. */
const lastFuseExample = Math.max(3 * A.LAST_FUSE_MIN_DAMAGE_PER_POWER, Math.round((500 * A.LAST_FUSE_PERCENT) / 100));

const ARTIFACT_NOTES: Readonly<Record<string, NoteSpec>> = {
    "Veteran Helm": {
        en: ({ n }) =>
            `Every unit's armor is ${n(A.VETERAN_HELM_PERCENT)}% higher for the whole fight — a defense-only artifact.`,
        ru: ({ n }) =>
            `Броня каждого отряда на ${n(A.VETERAN_HELM_PERCENT)}% выше весь бой — артефакт только на защиту.`,
        zh: ({ n }) => `整场战斗中每个单位的护甲提高${n(A.VETERAN_HELM_PERCENT)}%——纯防御型神器。`,
    },
    "Amulet of Resolve": {
        en: ({ n }) =>
            `Stun, Freeze, Paralysis and mind abilities trigger ${n(A.AMULET_OF_RESOLVE_RESIST_PERCENT)}% less often against your units. Also reduces physical area and line damage.`,
        ru: ({ n }) =>
            `«Оглушение», «Заморозка», «Паралич» и способности Разума срабатывают против ваших отрядов на ${n(A.AMULET_OF_RESOLVE_RESIST_PERCENT)}% реже. Также снижает физический урон по площади и по линии.`,
        zh: ({ n }) =>
            `「眩晕」、「冰冻」、「麻痹」与精神类技能对你的单位触发的几率降低${n(A.AMULET_OF_RESOLVE_RESIST_PERCENT)}%。同时降低物理范围伤害与直线伤害。`,
    },
    "Keen Blade": {
        en: ({ n }) =>
            `Ranged units get +${n(A.KEEN_BLADE_RANGED_FLAT)} base attack and melee units get +${n(A.KEEN_BLADE_FLAT)}. A ranged unit keeps its bonus when fighting in melee.`,
        ru: ({ n }) =>
            `Стрелки получают +${n(A.KEEN_BLADE_RANGED_FLAT)} к базовой атаке, а отряды ближнего боя — +${n(A.KEEN_BLADE_FLAT)}. Стрелок сохраняет свой бонус в ближнем бою.`,
        zh: ({ n }) =>
            `远程单位基础攻击+${n(A.KEEN_BLADE_RANGED_FLAT)}，近战单位+${n(A.KEEN_BLADE_FLAT)}。远程单位进行近战时仍保留自己的加成。`,
    },
    "Iron Plate": {
        en: ({ n }) => `+${n(A.IRON_PLATE_FLAT)} base armor for every unit.`,
        ru: ({ n }) => `+${n(A.IRON_PLATE_FLAT)} к базовой броне каждому отряду.`,
        zh: ({ n }) => `每个单位基础护甲+${n(A.IRON_PLATE_FLAT)}。`,
    },
    "Swift Boots": {
        en: ({ n }) =>
            `Only non-flying units that fight in melee get +${n(A.SWIFT_BOOTS_STEPS)}% of their steps — plain melee walkers and melee/magic walkers such as the Battle Mage, Troll, Ogre Mage or Behemoth; not flyers, shooters or casters (Healer, Satyr).`,
        ru: ({ n }) =>
            `Только нелетающие отряды, сражающиеся в ближнем бою, получают +${n(A.SWIFT_BOOTS_STEPS)}% своих шагов — обычные бойцы ближнего боя и бойцы ближнего боя с магией вроде Боевого мага, Тролля, Огра-мага или Бегемота; не летающие, не стрелки и не маги (Целитель, Сатир).`,
        zh: ({ n }) =>
            `只有进行近战的非飞行单位获得自身步数+${n(A.SWIFT_BOOTS_STEPS)}%——普通近战步行单位，以及战斗法师、巨魔、食人魔法师、比蒙巨兽等近战兼魔法的步行单位；飞行单位、射手与施法者（治疗师、半羊人）不受益。`,
    },
    "Winged Boots": {
        en: ({ n }) =>
            `Every flying unit gets +${n(A.WINGED_BOOTS_STEPS)} movement and +${n(A.WINGED_BOOTS_ARMOR)} armor.`,
        ru: ({ n }) =>
            `Каждый летающий отряд получает +${n(A.WINGED_BOOTS_STEPS)} к движению и +${n(A.WINGED_BOOTS_ARMOR)} к броне.`,
        zh: ({ n }) => `每个飞行单位获得+${n(A.WINGED_BOOTS_STEPS)}移动力和+${n(A.WINGED_BOOTS_ARMOR)}护甲。`,
    },
    "Dual Strike Charm": {
        en: ({ n }) =>
            `Every second attack deals +${n(A.DUAL_STRIKE_SECOND_ATTACK_PERCENT)}%: the second strike of Double Punch (Berserker, Crusader, Wolf) or of a Craft-forged Double Punch, the second arrow of Double Shot (Elf) or of a Craft-forged Double Shot, and the Gargantuan's second boulder (Double Throw), its splash included. It does nothing for an army without those abilities.`,
        ru: ({ n }) =>
            `Каждая вторая атака наносит на ${n(A.DUAL_STRIKE_SECOND_ATTACK_PERCENT)}% больше: второй удар «Двойного удара» (Берсерк, Крестоносец, Волк) или «Кованого двойного удара» от «Ковки», вторая стрела «Двойного выстрела» (Эльф) или «Кованого двойного выстрела» и второй валун Исполина («Двойной бросок») вместе с уроном по площади. Армии без этих способностей не даёт ничего.`,
        zh: ({ n }) =>
            `每次第二击伤害+${n(A.DUAL_STRIKE_SECOND_ATTACK_PERCENT)}%：「双重重拳」（狂战士、十字军、狼）或「锻造」打造的「锻造·双重重拳」的第二击，「双重射击」（精灵）或「锻造·双重射击」的第二支箭，以及庞然巨兽的第二块巨石（「双重投掷」），包括其溅射。对没有这些技能的军队毫无作用。`,
    },
    "Wounding Charm": {
        en: () =>
            "Every unit in the army gets Deep Wounds Level 1: each landed melee hit adds 1.2 per stack power (6 at full stack) plus 1 per point of luck to the target's wounds for 3 laps, stacking; and every unit holding a Deep Wounds card deals that many percent more to the wounded target. Shots benefit from wounds but never add them; natives with a higher level add the two cards together.",
        ru: () =>
            "Каждый отряд армии получает «Глубокие раны» 1-го уровня: каждое попадание в ближнем бою добавляет к ранам цели 1,2 за единицу силы отряда (6 при полной силе) плюс 1 за очко удачи на 3 круга, с накоплением, а каждый отряд с картой «Глубоких ран» наносит раненой цели на столько же процентов больше. Выстрелы пользуются ранами, но не добавляют их; у отрядов со своей картой более высокого уровня карты суммируются.",
        zh: () =>
            "军队中每个单位获得「深度创伤（1级）」：每次命中的近战攻击会为目标的创伤增加每点部队强度1.2（满编时为6）外加每点幸运1，持续3轮，可叠加；每个持有「深度创伤」卡牌的单位对受创目标造成的伤害提高相同的百分比。射击可以利用创伤，但不会增加创伤；自带更高等级卡牌的单位会将两张卡牌相加。",
    },
    "Cursed Ward": {
        en: ({ n }) =>
            `+${n(A.CURSED_WARD_LUCK)} luck and −${n(A.CURSED_WARD_MORALE_PENALTY)} morale for every unit: less damage taken and better ability chances, paid for with more Dismorale rolls.`,
        ru: ({ n }) =>
            `+${n(A.CURSED_WARD_LUCK)} к удаче и −${n(A.CURSED_WARD_MORALE_PENALTY)} к морали каждому отряду: меньше получаемого урона и выше шансы способностей ценой более частого упадка духа.`,
        zh: ({ n }) =>
            `每个单位幸运+${n(A.CURSED_WARD_LUCK)}、士气−${n(A.CURSED_WARD_MORALE_PENALTY)}：所受伤害更低、技能几率更高，代价是更常士气低落。`,
    },
    "Hunter's Longbow": {
        en: ({ n }) =>
            `Every ranged unit gets +${n(A.LONGBOW_ATTACK_FLAT_PER_ARCHER)} base attack per ranged stack alive in the army (recounted after every action: split stacks count, a destroyed one no longer does), while its selected attack is the shot. No downside.`,
        ru: ({ n }) =>
            `Каждый стрелок получает +${n(A.LONGBOW_ATTACK_FLAT_PER_ARCHER)} к базовой атаке за каждый живой отряд стрелков в армии (пересчитывается после каждого действия: разделённые отряды считаются, уничтоженный — уже нет), пока его выбранная атака — выстрел. Без недостатков.`,
        zh: ({ n }) =>
            `只要所选攻击方式为射击，每个远程单位按军队中每支存活的远程部队获得+${n(A.LONGBOW_ATTACK_FLAT_PER_ARCHER)}基础攻击（每次行动后重新计算：分兵后的部队计入，被消灭的部队不再计入）。没有负面效果。`,
    },
    "Barrel Barricade": {
        en: ({ n }) =>
            `${n(A.BARREL_BARRICADE_COUNT)} single-cell barrels to deploy anywhere inside your placement zone. They block movement and ordinary shots, use no creature slots, and each is destroyed by one hit. Move or remove them before Ready; empty slots auto-place.`,
        ru: ({ n }) =>
            `${n(A.BARREL_BARRICADE_COUNT)} бочки в одну клетку, которые можно поставить в любом месте своей зоны расстановки. Они блокируют движение и обычные выстрелы, не занимают слоты существ и разрушаются одним ударом. До нажатия «Готово» бочки можно перемещать и убирать; нерасставленные бочки ставятся автоматически.`,
        zh: ({ n }) =>
            `${n(A.BARREL_BARRICADE_COUNT)}个单格木桶，可部署在你的布阵区域内任意位置。它们阻挡移动和普通射击，不占用生物栏位，每个只需一击即可摧毁。点击「就绪」前可移动或移除它们；未放置的木桶会自动放置。`,
    },
    "Mage's Ring": {
        en: ({ n }) =>
            `+${n(A.MAGES_RING_MAGIC_PERCENT)}% magic damage for the army — spells, Fire Wall, Chain Lightning, Fire Breath and Fire Shield — added to the Empower augment, the Empower scroll and Sylvan Focus as one sum.`,
        ru: ({ n }) =>
            `+${n(A.MAGES_RING_MAGIC_PERCENT)}% к магическому урону армии — заклинания, «Огненная стена», «Цепная молния», «Огненное дыхание» и «Огненный щит» — в одной сумме с «Усилением магии», свитком «Усиление чар» и «Лесной сосредоточенностью».`,
        zh: ({ n }) =>
            `全军魔法伤害+${n(A.MAGES_RING_MAGIC_PERCENT)}%——法术、「火墙」、「连锁闪电」、「火焰吐息」与「火焰护盾」——与「赋能强化」、「赋能」卷轴和「森林专注」合并为一个总和。`,
    },
    "Warlord's Edge": {
        en: ({ n }) =>
            `Adds ${n(A.WARLORDS_EDGE_RANGED_PERCENT)}% of base attack when shooting and ${n(A.WARLORDS_EDGE_PERCENT)}% in melee. The bonus is added separately, so attack auras and Riot don't multiply it.`,
        ru: ({ n }) =>
            `Добавляет ${n(A.WARLORDS_EDGE_RANGED_PERCENT)}% базовой атаки при стрельбе и ${n(A.WARLORDS_EDGE_PERCENT)}% в ближнем бою. Бонус добавляется отдельно, поэтому ауры атаки и «Буйство» его не умножают.`,
        zh: ({ n }) =>
            `射击时增加基础攻击的${n(A.WARLORDS_EDGE_RANGED_PERCENT)}%，近战时增加${n(A.WARLORDS_EDGE_PERCENT)}%。该加成单独计算，因此攻击光环与「暴乱」不会将其放大。`,
    },
    "Titan Plate": {
        en: ({ n }) => `Every unit's defense is ${n(A.TITAN_PLATE_PERCENT)}% higher against melee and shots alike.`,
        ru: ({ n }) =>
            `Защита каждого отряда на ${n(A.TITAN_PLATE_PERCENT)}% выше — и от ближних атак, и от выстрелов.`,
        zh: ({ n }) => `每个单位的防御提高${n(A.TITAN_PLATE_PERCENT)}%，对近战与射击同样有效。`,
    },
    "Clover of Fortune": {
        en: ({ n }) =>
            `+${n(A.CLOVER_LUCK)} luck for every unit. Luck is capped at +10, so most units sit at or near +10 every lap and other luck sources (Luck Blessing, the Life synergy, Luck Shield) add little or nothing; Misfortune drops a Clover unit to 0 instead of −10.`,
        ru: ({ n }) =>
            `+${n(A.CLOVER_LUCK)} к удаче каждому отряду. Удача ограничена +10, поэтому большинство отрядов каждый круг держатся на +10 или рядом, а другие источники удачи («Благословение удачи», синергия Жизни, «Щит удачи») почти ничего не добавляют; «Невезение» опускает такой отряд до 0, а не до −10.`,
        zh: ({ n }) =>
            `每个单位幸运+${n(A.CLOVER_LUCK)}。幸运上限为+10，因此大多数单位每轮都处于或接近+10，其他幸运来源（「幸运祝福」、生命羁绊、「幸运护盾」）几乎不再有作用；「厄运」只会把持有四叶草的单位降到0，而不是−10。`,
    },
    "Crown of Command": {
        en: ({ n }) =>
            `Every unit gets +${n(A.CROWN_STEPS)} movement, +${n(A.CROWN_MORALE)} morale and +${n(A.CROWN_ARMOR)} armor. The morale means more frequent Morale rolls from the first lap.`,
        ru: ({ n }) =>
            `Каждый отряд получает +${n(A.CROWN_STEPS)} к движению, +${n(A.CROWN_MORALE)} к морали и +${n(A.CROWN_ARMOR)} к броне. Прибавка к морали с первого круга чаще даёт высокую мораль.`,
        zh: ({ n }) =>
            `每个单位获得+${n(A.CROWN_STEPS)}移动力、+${n(A.CROWN_MORALE)}士气和+${n(A.CROWN_ARMOR)}护甲。士气加成意味着从第一轮起就更常士气高昂。`,
    },
    "Giant's Maul": {
        en: ({ n }) =>
            `Physical area damage your units deal is ×${n(1 + A.GIANTS_MAUL_AOE_PERCENT / 100)} for every unit hit — ${physicalAreaAttacks.en} — before the target's status resistance: an opponent's Amulet of Resolve takes most of it back.`,
        ru: ({ n }) =>
            `Физический урон по площади ваших отрядов умножается на ${n(1 + A.GIANTS_MAUL_AOE_PERCENT / 100)} для каждого поражённого — ${physicalAreaAttacks.ru} — до учёта сопротивления статусам цели: «Амулет решимости» соперника забирает большую часть бонуса.`,
        zh: ({ n }) =>
            `你的单位造成的物理范围伤害对每个被命中的单位×${n(1 + A.GIANTS_MAUL_AOE_PERCENT / 100)}——${physicalAreaAttacks.zh}——在计算目标的状态抗性之前生效：对手的「坚毅护符」会抵消其中大部分。`,
    },
    "Pendant of Vitality": {
        en: ({ n }) =>
            `Every creature's max health is ${n(A.PENDANT_HP_PERCENT)}% higher and every unit's base attack ${n(A.PENDANT_ATTACK_PENALTY_PERCENT)}% lower.`,
        ru: ({ n }) =>
            `Максимальное здоровье каждого существа на ${n(A.PENDANT_HP_PERCENT)}% выше, а базовая атака каждого отряда на ${n(A.PENDANT_ATTACK_PENALTY_PERCENT)}% ниже.`,
        zh: ({ n }) =>
            `每个生物的最大生命值提高${n(A.PENDANT_HP_PERCENT)}%，每个单位的基础攻击降低${n(A.PENDANT_ATTACK_PENALTY_PERCENT)}%。`,
    },
    "Farsight Quiver": {
        en: () =>
            "Every allied archer's shot stays at full damage (1/1) at any distance. It does not extend shot distance. A shot that crosses Smoke is still halved (1/2), Sniper shots included. The Sniper augment's attack bonus and Hunter's Longbow still apply; that augment's range bonus and Guiding Winds no longer change the damage fraction while this artifact is active.",
        ru: () =>
            "Выстрел каждого союзного стрелка остаётся полным (1/1) на любой дистанции. Дальность выстрела артефакт не увеличивает. Выстрел, прошедший через «Дым», по-прежнему ослабляется до 1/2, в том числе у отрядов со способностью «Снайпер». Бонус атаки «Усиления стрельбы» и «Длинный лук охотника» по-прежнему действуют; бонус дальности этого усиления и «Попутный ветер» больше не меняют долю урона, пока действует этот артефакт.",
        zh: () =>
            "每个友方射手的射击在任何距离都保持全额伤害（1/1）。它不会增加射程。穿过「烟雾」的射击仍会减半（1/2），「狙击手」的射击也一样。「狙击强化」的攻击加成与「猎人长弓」仍然有效；在本神器生效期间，该强化的射程加成与「引导之风」不再改变伤害比例。",
    },
    "Berserker's Bond": {
        en: ({ n }) =>
            `+${n(A.BERSERKERS_BOND_ATTACK)} base attack and −${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)} defense for every unit.`,
        ru: ({ n }) =>
            `+${n(A.BERSERKERS_BOND_ATTACK)} к базовой атаке и −${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)} к защите каждому отряду.`,
        zh: ({ n }) =>
            `每个单位基础攻击+${n(A.BERSERKERS_BOND_ATTACK)}，防御−${n(A.BERSERKERS_BOND_DEFENSE_PENALTY)}。`,
    },
    "Tome of Amplification": {
        en: ({ n }) =>
            `A buff your units cast on your own army — the caster included — works at ${n(100 + A.TOME_BUFF_POWER_PERCENT)}% of its number, mass casts included: Riot 30 → ${n(tomed(30))}%, Mass Riot 25 → ${n(tomed(25))}%, Spiritual Armor 30 → ${n(tomed(30))}%, Magic Mirror 40 → ${n(tomed(40))}%, Mass Magic Mirror 32 → ${n(Math.floor(tomed(32)))}%, Empower 25 → ${n(tomed(25))}%, Fireforged Sword 20 → ${n(tomed(20))}%, Helping Hand 30 → ${n(tomed(30))}%, Battle Roar +1 → +${n(tomed(1))} movement per Behemoth. Wind Flow counts too, but only its armor: your own flyers get +${n(tomed(4))} armor (enemy flyers +4) and every flyer still loses 4 movement. Heal and Resurrection are excluded, and buffs without a number (Blessing, Courage, runes) are unchanged. The Tome also raises Blacksmith’s Craft chances for a second attack and a frozen weapon by ${n(A.TOME_BUFF_POWER_PERCENT)}%. The increase comes from the no-effect outcome.`,
        ru: ({ n }) =>
            `Положительный эффект, который ваши отряды накладывают на свою армию — включая заклинателя, — действует на ${n(100 + A.TOME_BUFF_POWER_PERCENT)}% своего числа, включая массовые: «Буйство» 30 → ${n(tomed(30))}%, «Массовое буйство» 25 → ${n(tomed(25))}%, «Духовная броня» 30 → ${n(tomed(30))}%, «Магическое зеркало» 40 → ${n(tomed(40))}%, «Массовое магическое зеркало» 32 → ${n(Math.floor(tomed(32)))}%, «Усиление чар» 25 → ${n(tomed(25))}%, «Огнекованый меч» 20 → ${n(tomed(20))}%, «Рука помощи» 30 → ${n(tomed(30))}%, «Боевой рёв» +1 → +${n(tomed(1))} к движению за каждого Бегемота. «Поток ветра» тоже усиливается, но только броня: ваши летающие получают +${n(tomed(4))} к броне (вражеские — +4), а движения каждый летающий по-прежнему теряет 4. «Лечение» и «Воскрешение» не усиливаются, а эффекты без числа («Благословение», «Храбрость», руны) не меняются. Том также увеличивает шансы «Ковки» Кузнеца на вторую атаку и замороженное оружие на ${n(A.TOME_BUFF_POWER_PERCENT)}% за счёт шанса остаться без результата.`,
        zh: ({ n }) =>
            `你的单位对己方军队施放的增益——包括施法者自身——按其数值的${n(100 + A.TOME_BUFF_POWER_PERCENT)}%生效，群体施放同样适用：「暴乱」30 → ${n(tomed(30))}%，「群体暴乱」25 → ${n(tomed(25))}%，「灵魂护甲」30 → ${n(tomed(30))}%，「魔镜」40 → ${n(tomed(40))}%，「群体魔镜」32 → ${n(Math.floor(tomed(32)))}%，「赋能」25 → ${n(tomed(25))}%，「火铸之剑」20 → ${n(tomed(20))}%，「援手」30 → ${n(tomed(30))}%，「战吼」每个比蒙巨兽+1 → +${n(tomed(1))}移动力。「风之流」同样受影响，但只影响其护甲：你的飞行单位获得+${n(tomed(4))}护甲（敌方飞行单位+4），而每个飞行单位仍会失去4点移动力。「治疗」与「复活」不受影响，没有数值的增益（「祝福」、「勇气」、符文）不变。本典籍还会使铁匠「锻造」获得第二次攻击和冰霜武器的几率提高${n(A.TOME_BUFF_POWER_PERCENT)}%，增加的部分取自「无效果」结果的几率。`,
    },
    "Rime Charm": {
        en: ({ n }) =>
            `Every hit your units land — retaliations, second punches and arrows, and each unit struck by splash or a piercing shot included — has a ${n(A.RIME_PROC_PERCENT)}% chance plus that unit's current luck to put Quagmire (−25% movement) on the target for ${n(A.RIME_SLOW_LAPS)} laps. Hovering the unit shows the chance after luck: luck ${n(7)} reads ${n(A.RIME_PROC_PERCENT + 7)}%, not the words "plus luck". It doesn't stack or refresh, and resistances don't lower the chance, but 100% magic resistance blocks it like every spell debuff, so a Black Dragon (Enchanted Skin) is never slowed. With a Dryad's Hamstrung the slows multiply to ×0.525 movement.`,
        ru: ({ n }) =>
            `Каждое попадание ваших отрядов — включая ответы, вторые удары и стрелы и каждый отряд, задетый ударом по площади или пробивающим выстрелом, — с шансом ${n(A.RIME_PROC_PERCENT)}% плюс текущая удача этого отряда накладывает на цель «Трясину» (−25% движения) на ${n(A.RIME_SLOW_LAPS)} круга. При наведении на отряд виден шанс уже с удачей: при удаче ${n(7)} это ${n(A.RIME_PROC_PERCENT + 7)}%, а не слова «плюс удача». Не складывается и не обновляется, сопротивления шанс не снижают, но 100% сопротивления магии блокирует его, как любой отрицательный эффект заклинания, поэтому Чёрный дракон («Зачарованная кожа») не замедляется никогда. С «Подрезанными сухожилиями» от Дриады замедления перемножаются до ×0,525 движения.`,
        zh: ({ n }) =>
            `你的单位每次命中——包括反击、第二次拳击与第二支箭，以及每个被溅射或穿透射击命中的单位——都有${n(A.RIME_PROC_PERCENT)}%加上该单位当前幸运值的几率为目标施加「泥沼」（移动力−25%），持续${n(A.RIME_SLOW_LAPS)}轮。悬停在单位上会显示计入幸运后的几率：幸运${n(7)}时显示${n(A.RIME_PROC_PERCENT + 7)}%，而不是「加幸运」字样。不叠加也不刷新，抗性不会降低几率，但100%魔法抗性会像阻挡所有法术减益一样阻挡它，因此黑龙（「魔化皮肤」）永远不会被减速。与树精造成的「断筋」同时生效时，减速相乘为×0.525移动力。`,
    },
    "Lava Striders": {
        en: () =>
            "Every unit may cross and stand in the FIRE PIT's central lava — without it, walkers can't enter the lava and flyers can only fly over it, never stopping there; a move that crosses or ends on lava gives Made of Fire for 2 laps (+10% health, attack, armor, movement, initiative, shot range, magic resistance and ability power), not refreshed while active. It matters only on FIRE PIT and only until the pool dries (at the start of lap 10, earlier when stalled laps add narrowing rings).",
        ru: () =>
            "Каждый отряд может проходить по центральной лаве карты «ОГНЕННАЯ ЯМА» и стоять в ней — без артефакта наземные отряды в лаву не заходят, а летающие только пролетают над ней, не останавливаясь; перемещение через лаву или с остановкой в ней даёт «Сотканный из огня» на 2 круга (+10% к здоровью, атаке, броне, движению, инициативе, дальности выстрела, сопротивлению магии и силе способностей), не обновляясь, пока действует. Полезен только на «ОГНЕННОЙ ЯМЕ» и только пока озеро лавы не высохнет (в начале 10-го круга, раньше, если затянутые круги добавили кольца сужения).",
        zh: () =>
            "每个单位都可以穿越并停留在「火坑」中央的熔岩上——没有它时，步行单位无法进入熔岩，飞行单位只能飞越而不能停留；穿过熔岩或停在熔岩上的移动会获得「火焰之躯」，持续2轮（生命值、攻击、护甲、移动力、先攻、射程、魔法抗性与技能强度+10%），生效期间不会刷新。它只在「火坑」地图上有用，且只在熔岩池干涸之前有效（第10轮开始时；若僵持的轮次增加了收缩圈则更早）。",
    },
    "Archmage's Ring": {
        en: ({ n }) =>
            `+${n(A.ARCHMAGES_RING_MAGIC_PERCENT)}% magic damage for the army — spells, Fire Wall, Chain Lightning, Fire Breath and Fire Shield — added to the Empower augment, the Empower scroll and Sylvan Focus as one sum (with Empower level 3 that is +44%).`,
        ru: ({ n }) =>
            `+${n(A.ARCHMAGES_RING_MAGIC_PERCENT)}% к магическому урону армии — заклинания, «Огненная стена», «Цепная молния», «Огненное дыхание» и «Огненный щит» — в одной сумме с «Усилением магии», свитком «Усиление чар» и «Лесной сосредоточенностью» (с «Усилением магии» 3-го уровня это +44%).`,
        zh: ({ n }) =>
            `全军魔法伤害+${n(A.ARCHMAGES_RING_MAGIC_PERCENT)}%——法术、「火墙」、「连锁闪电」、「火焰吐息」与「火焰护盾」——与「赋能强化」、「赋能」卷轴和「森林专注」合并为一个总和（搭配3级「赋能强化」时为+44%）。`,
    },
    "Quiver of Echoes": {
        en: ({ n }) =>
            `Each ranged attack action can trigger one ordinary full-strength volley, including its splash or piercing effects. Double Shot and Double Throw still work, so Gargantuan can throw three times. The echo uses normal ammunition, cannot echo again, and does not grant another counterattack. The unit's in-fight artifact card shows its actual chance: with luck +7 it reads ${n(A.QUIVER_OF_ECHOES_CHANCE + 7)}%.`,
        ru: ({ n }) =>
            `Каждое действие дальней атаки может вызвать один дополнительный залп полной силы вместе с его уроном по площади или по линии. «Двойной выстрел» и «Двойной бросок» сохраняются: Исполин может бросить трижды. Эхо расходует обычные боеприпасы, не повторяет само себя и не даёт ещё одной ответной атаки. Карточка артефакта отряда в бою показывает фактический шанс: при удаче +7 это ${n(A.QUIVER_OF_ECHOES_CHANCE + 7)}%.`,
        zh: ({ n }) =>
            `每次远程攻击行动都可能触发一次额外的全额普通齐射，包括其溅射或穿透效果。「双重射击」与「双重投掷」依然有效，因此庞然巨兽可以投掷三次。回响消耗正常弹药，不会再次回响，也不会额外触发一次反击。战斗中该单位的神器卡牌会显示实际几率：幸运+7时显示${n(A.QUIVER_OF_ECHOES_CHANCE + 7)}%。`,
    },
    Gravechain: {
        en: ({ n }) =>
            `Cursed: every unit in the owner's army loses ${n(A.GRAVECHAIN_STEPS_PENALTY)} movement step, including shooters, flyers and magic-immune units. This flat cost applies before percentage slows. Every landed melee or ranged strike, including retaliation, checks its target and enemies connected by touching cells, including diagonals, up to ${n(A.GRAVECHAIN_CONNECTIONS)} links away. All occupied cells of large units count, including 1×2 and 2×1 footprints. Each enemy rolls once per strike at the attacker's current luck-adjusted chance; splash and piercing hits cannot reroll the same enemy within one strike, but separate additional attacks can. Failed rolls, an existing Gravebound and 100% magic resistance do not stop propagation. Gravebound is a Death debuff: −25% movement for ${n(A.GRAVECHAIN_SLOW_LAPS)} laps, and for that time a flyer cannot fly and walks around units and obstacles. It cannot stack with or refresh itself, but multiplies with Quagmire and Hamstrung. Partial magic and status resistance do not change the artifact's chance. The unit's artifact card shows the actual chance: with luck +7 it reads ${n(A.GRAVECHAIN_CHANCE + 7)}%. Its separate curse marker shows the movement cost. Each army chooses only one Tier 2 artifact: Gravechain cannot be equipped together with Quiver of Echoes or Rime Charm. Separate additional attacks here mean the unit's native repeat attacks, such as Double Shot or Double Throw.`,
        ru: ({ n }) =>
            `Проклятие: каждый отряд армии владельца теряет ${n(A.GRAVECHAIN_STEPS_PENALTY)} шаг перемещения, включая стрелков, летающих и невосприимчивых к магии. Эта фиксированная цена применяется до процентных замедлений. Каждый попавший удар или выстрел, включая ответную атаку, проверяет цель и врагов, связанных касающимися клетками, в том числе по диагонали, до ${n(A.GRAVECHAIN_CONNECTIONS)} звеньев. У крупных отрядов учитываются все занятые клетки, включая размеры 1×2 и 2×1. Каждый враг бросает один раз за удар с учётом текущей удачи атакующего; попадания по площади и по линии не дают повторного броска по тому же врагу в одном ударе, а отдельные дополнительные атаки дают. Неудачный бросок, уже действующие «Могильные узы» и 100% сопротивления магии не прерывают цепь. «Могильные узы» — отрицательный эффект Смерти: −25% перемещения на ${n(A.GRAVECHAIN_SLOW_LAPS)} круга, и всё это время летающий не может летать и ходит, обходя отряды и препятствия. Он не складывается и не обновляет сам себя, но перемножается с «Трясиной» и «Подрезанными сухожилиями». Частичное сопротивление магии и статусам не снижает шанс артефакта. Карточка артефакта отряда показывает фактический шанс: при удаче +7 это ${n(A.GRAVECHAIN_CHANCE + 7)}%. Отдельный маркер проклятия показывает цену в перемещении. Каждая армия выбирает только один артефакт 2-го уровня: «Могильную цепь» нельзя экипировать вместе с «Колчаном эха» или «Талисманом инея». Под отдельными дополнительными атаками здесь имеются в виду собственные повторные атаки отряда, например «Двойной выстрел» или «Двойной бросок».`,
        zh: ({ n }) =>
            `诅咒：持有者军队中的每个单位损失${n(A.GRAVECHAIN_STEPS_PENALTY)}点移动步数，射手、飞行单位与魔法免疫单位也不例外。这项固定代价在百分比减速之前计算。每次命中的近战或远程攻击（包括反击）都会检查其目标，以及通过相邻格（包括斜向）相连、最多${n(A.GRAVECHAIN_CONNECTIONS)}环之内的敌人。大型单位所占的每一格都计算在内，包括1×2和2×1体型。每个敌人每次攻击按攻击者当前计入幸运后的几率判定一次；溅射与穿透命中不能在同一次攻击中对同一敌人重新判定，但独立的额外攻击可以。判定失败、已有的「墓缚」与100%魔法抗性都不会阻止锁链传递。「墓缚」是死亡系减益：移动力−25%，持续${n(A.GRAVECHAIN_SLOW_LAPS)}轮，期间飞行单位无法飞行，只能绕开单位与障碍步行。它不会自我叠加或刷新，但与「泥沼」和「断筋」相乘。部分魔法抗性与状态抗性不会改变本神器的几率。该单位的神器卡牌会显示实际几率：幸运+7时显示${n(A.GRAVECHAIN_CHANCE + 7)}%。其单独的诅咒标记会显示移动代价。每支军队只能选择一件二阶神器：「墓链」不能与「回响箭袋」或「霜华护符」同时装备。这里的独立额外攻击指单位自带的重复攻击，例如「双重射击」或「双重投掷」。`,
    },
    "Last Fuse": {
        en: ({ n }) =>
            `Last Fuse was previously called Pyre Oath. Enemy stacks destroyed by your army explode after removal. Each touching enemy takes the higher of ${n(A.LAST_FUSE_PERCENT)}% of the actual killing damage and ${n(A.LAST_FUSE_MIN_DAMAGE_PER_POWER)} damage per power of the attacker: minimums ${lastFuseMinimums(n)} at attacker powers 1/2/3/4/5. The killed enemy's own power does not change the minimum. Actual killing damage is capped at the target stack's remaining HP; overkill and health lost in earlier attacks do not increase the blast. For example, a power-3 attacker killing an enemy for 500 actual HP produces ${n(lastFuseExample)} damage; if only 40 HP remained, its minimum is ${n(3 * A.LAST_FUSE_MIN_DAMAGE_PER_POWER)}. Melee, ranged and spell kills, including lethal retaliation, can trigger the artifact. Diagonals and every occupied cell of 1×2, 2×1 and 2×2 bodies count, but each enemy is hit once. Your allies are safe. Armor, magic resistance and hit rolls do not reduce the blast. Water Shield absorbs one blast and breaks, even if the killer is a Fire Element. A stack that resurrects does not explode. Further enemy deaths can chain explosions, retaining the original killer's team, percentage and stack power captured at the killing hit. Each chained explosion uses its own actual fatal damage; the chain victims need not own Last Fuse. Blast deaths do not count as kills by the original strike and do not cause melee cleave or Infest. The artifact hover shows this unit's recalculated minimum damage from its current attacker stack power. Final explosion damage also depends on the actual fatal hit, which is unknown before the kill. The artifact costs no stats.`,
        ru: ({ n }) =>
            `В английской версии игры «Последний фитиль» раньше назывался Pyre Oath. Вражеские отряды, уничтоженные вашей армией, взрываются после удаления с поля. Каждый соседний враг получает большее из двух: ${n(A.LAST_FUSE_PERCENT)}% фактического урона добивающего удара или ${n(A.LAST_FUSE_MIN_DAMAGE_PER_POWER)} урона за единицу силы атакующего — минимум ${lastFuseMinimums(n)} при силе атакующего 1/2/3/4/5. Сила уничтоженного врага на этот минимум не влияет. Урон добивания ограничен оставшимся здоровьем цели; избыточный урон и потери от предыдущих атак взрыв не усиливают. Атакующий силы 3, снявший при добивании 500 здоровья, вызывает взрыв на ${n(lastFuseExample)} урона; если оставалось 40 здоровья, действует минимум ${n(3 * A.LAST_FUSE_MIN_DAMAGE_PER_POWER)}. Взрыв может вызвать добивание в ближнем бою, выстрелом, заклинанием и смертельным ответным ударом. Учитываются диагонали и все клетки тел 1×2, 2×1 и 2×2, но каждый враг получает урон один раз. Ваши союзники в безопасности. Броня, сопротивление магии и броски попадания взрыв не снижают. «Водный щит» поглощает один взрыв и разбивается, даже если добивший отряд — со «Стихией огня». Воскресший отряд не взрывается. Последующие смерти врагов могут продолжить цепь: она сохраняет команду, процент и силу первоначального атакующего на момент добивания. Каждый следующий взрыв использует собственный фактический урон добивания; жертвам цепи не нужен «Последний фитиль». Убитые взрывом не считаются жертвами исходного удара и не вызывают рассечение или «Заражение». Подсказка артефакта показывает пересчитанный минимум урона по текущей силе атакующего отряда. Итоговый урон взрыва также зависит от фактического добивающего удара, который до убийства неизвестен. Штрафа к характеристикам нет.`,
        zh: ({ n }) =>
            `「最后的引信」的英文旧名为 Pyre Oath。被你的军队消灭的敌方部队在移除后会爆炸。每个相邻的敌人受到以下两者中较高的伤害：实际致命伤害的${n(A.LAST_FUSE_PERCENT)}%，或攻击者每点部队强度${n(A.LAST_FUSE_MIN_DAMAGE_PER_POWER)}点伤害——攻击者部队强度为1/2/3/4/5时，最低伤害分别为${lastFuseMinimums(n)}。被消灭敌人自身的部队强度不影响最低值。实际致命伤害以目标部队的剩余生命值为上限；溢出伤害与之前攻击造成的生命损失不会增加爆炸伤害。例如，部队强度3的攻击者以500点实际伤害消灭敌人时，爆炸造成${n(lastFuseExample)}点伤害；若对方只剩40点生命值，则按最低值${n(3 * A.LAST_FUSE_MIN_DAMAGE_PER_POWER)}计算。近战、远程和法术击杀，包括致命的反击，都能触发本神器。斜向相邻以及1×2、2×1和2×2体型所占的每一格都计算在内，但每个敌人只会被炸一次。你的友军是安全的。护甲、魔法抗性与命中判定都不会降低爆炸伤害。「水之护盾」会吸收一次爆炸并破裂，即使击杀者是「火元素」单位也是如此。复活的部队不会爆炸。后续的敌人死亡可以引发连锁爆炸，并保留最初击杀者在致命一击时的阵营、百分比和部队强度。每次连锁爆炸使用各自的实际致命伤害；连锁中的受害者无需拥有「最后的引信」。被爆炸炸死的单位不算作原始攻击的击杀，也不会触发近战顺劈或「侵染」。神器悬停提示会根据当前攻击部队的部队强度显示该单位重新计算后的最低伤害。最终爆炸伤害还取决于实际的致命一击，在击杀之前无法得知。本神器不会降低任何属性。`,
    },
    "Aegis of the Arcane": {
        en: ({ n }) => {
            const { points, own, shield, withOwn, withShield } = aegisExample();
            return `Every unit gets a separate ${n(points)}% magic-defense roll. It is combined with the defense the unit already has, and with Magic Shield, Wardguard, Warding Mane Blessing and Arcane Ward Blessing, by the same formula those use — what remains after each roll misses. A unit with ${n(own)} becomes ${n(withOwn)}, not ${n(own + points)}. With a ${n(shield)}% Magic Shield that is ${n(withShield)}, not a sum. It cuts magic damage and the chance a debuff spell lands. It does not stop Stun, Freeze, Paralysis, Blindness or the gazes. Enchanted Skin stays at 100% and ignores the roll until Break; while Broken, that unit keeps its own defense and this roll.`;
        },
        ru: ({ n }) => {
            const { points, own, shield, withOwn, withShield } = aegisExample();
            return `Каждый отряд получает отдельный бросок магической защиты на ${n(points)}%. Он сочетается с собственной защитой отряда и с «Магическим щитом», «Стражем-оберегом», «Благословением оберегающей гривы» и «Благословением тайного оберега» по той же формуле — остаётся то, что не отбили все броски. Отряд с ${n(own)} получает ${n(withOwn)}, а не ${n(own + points)}. С «Магическим щитом» на ${n(shield)}% это ${n(withShield)}, а не сумма. Снижает магический урон и шанс, что сработает отрицательный эффект заклинания. Не защищает от «Оглушения», «Заморозки», «Паралича», «Слепоты» и взглядов. «Зачарованная кожа» остаётся на 100% и игнорирует бросок, пока её не снимет «Разлом»; под «Разломом» отряд сохраняет свою защиту и этот бросок.`;
        },
        zh: ({ n }) => {
            const { points, own, shield, withOwn, withShield } = aegisExample();
            return `每个单位获得一次独立的${n(points)}%魔法防御判定。它与单位已有的防御，以及「魔法护盾」、「结界守卫」、「护佑鬃毛祝福」和「奥术结界祝福」按同一公式组合——即所有判定都未挡下后剩余的部分。原有${n(own)}的单位变为${n(withOwn)}，而不是${n(own + points)}。再加上${n(shield)}%的「魔法护盾」则为${n(withShield)}，而非简单相加。它会降低魔法伤害以及减益法术生效的几率。它无法阻止「眩晕」、「冰冻」、「麻痹」、「致盲」或各类凝视。「魔化皮肤」保持100%并无视该判定，直到被「破势」；处于破势状态时，该单位保留自身防御和这次判定。`;
        },
    },
};

export const artifactNote = (name: string, language: NoteLanguage): string | undefined =>
    renderNote(ARTIFACT_NOTES[name], 0, language);
