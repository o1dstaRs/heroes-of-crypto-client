import spellsJson from "@heroesofcrypto/common/src/configuration/spells.json";
import { ARTIFACT_POWER } from "@heroesofcrypto/common/src/artifacts/artifact_properties";

import { abilityNote } from "./abilities";
import { renderNote, type NoteLanguage, type NoteSpec } from "./format";

const tome = ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT;
/** A buff's number under Tome of Amplification, as the engine scales it. */
const amplified = (power: number): number => (power * (100 + tome)) / 100;

const damageTail: Readonly<Record<NoteLanguage, string>> = {
    en: "ignoring armor and cut by magic resistance",
    ru: "без учёта брони, с учётом сопротивления магии",
    zh: "无视护甲，受魔法抗性削减",
};

/** Meteorite and Meteor Shower share the full-stack gate and its Life's Supply caveat. */
const fullStackGate: Readonly<Record<NoteLanguage, string>> = {
    en: "It needs the caster at full stack (stack power 5), measured against the strongest stack on the board: losses or a split lock it, and so can an enemy stack grown by Life's Supply synergy at level 3 (9 Monks, 1,278 experience), which drops untouched stacks of up to 1,022 experience to stack power 4.",
    ru: "Нужна полная сила отряда заклинателя (5), а она считается от сильнейшего отряда на поле: потери или разделение закрывают заклинание, как и вражеский отряд, выросший от синергии Жизни «Запас» 3-го уровня (9 Монахов, 1278 опыта), — он опускает нетронутые отряды до 1022 опыта до силы 4.",
    zh: "施法者必须满编（部队强度5），而部队强度以战场上最强的部队为基准计算：伤亡或分兵会使其无法施放；敌方部队若因3级生命羁绊「兵力」而壮大（9名修道士，1278经验），也会把经验不超过1022的未受损部队降至部队强度4。",
};

const SPELL_NOTES: Readonly<Record<string, NoteSpec>> = {
    Heal: {
        en: ({ p, n }) =>
            `Heals the target's wounded front creature by ${n(p)} per Healer alive in the casting stack (×1.25 on Morale, ×0.8 on Dismorale), rounded down — never past its max health and never raising the dead. Only wounded allies can be targeted; Mechanism units can't be healed and 100%-magic-resistance units can't be targeted.`,
        ru: ({ p, n }) =>
            `Лечит раненое переднее существо цели на ${n(p)} за каждого живого Целителя в отряде заклинателя (×1,25 при высокой морали, ×0,8 при упадке духа), с округлением вниз — не выше его максимального здоровья и без воскрешения погибших. Целью может быть только раненый союзник; отряды с «Механизмом» вылечить нельзя, а отряды со 100% сопротивления магии нельзя выбрать целью.`,
        zh: ({ p, n }) =>
            `为目标部队中受伤的最前方生物恢复生命值：施法部队中每个存活的治疗师恢复${n(p)}点（士气高昂时×1.25，士气低落时×0.8），向下取整——不会超过其最大生命值，也不会复活阵亡者。只能以受伤的友军为目标；「机械」单位无法被治疗，100%魔法抗性的单位无法被选为目标。`,
    },
    "Spiritual Armor": {
        en: ({ p, n }) =>
            `+${n(p)}% armor for 3 laps (one lap more when cast on itself) — about ${n(100 - 10000 / (100 + p))}% less physical damage taken, nothing against spells. Tome of Amplification makes it +${n(amplified(p))}%. On a flyer with Nature's Flying Armor synergy it doesn't add to that bonus: the flyer gets ${n(p)}% × (1 + the flying bonus) instead — +40.5% in place of +35% at synergy level 3.`,
        ru: ({ p, n }) =>
            `+${n(p)}% брони на 3 круга (на круг дольше, если применено на себя) — примерно на ${n(100 - 10000 / (100 + p))}% меньше физического урона, против заклинаний не помогает. С «Томом усиления» — +${n(amplified(p))}%. На летающем с синергией Природы «Броня летающих» бонусы не складываются: летающий получает ${n(p)}% × (1 + бонус синергии) — +40,5% вместо +35% на 3-м уровне синергии.`,
        zh: ({ p, n }) =>
            `护甲+${n(p)}%，持续3轮（对自身施放时多1轮）——所受物理伤害约降低${n(100 - 10000 / (100 + p))}%，对法术无效。「增幅典籍」使其变为+${n(amplified(p))}%。对拥有自然羁绊「飞行护甲」的飞行单位，它不会与该加成相加：飞行单位改为获得${n(p)}% ×（1 + 飞行加成）——羁绊3级时为+40.5%，而非+35%。`,
    },
    Blessing: {
        en: () =>
            "For 3 laps the ally always rolls maximum damage on every attack and retaliation. It beats Curse: a stack that is both Blessed and Cursed still rolls maximum damage. It can't be recast on a stack that still carries it — a new cast never refreshes the 3 laps.",
        ru: () =>
            "3 круга союзник всегда наносит максимальный урон каждой атакой и каждым ответом. Сильнее «Проклятия»: отряд под «Благословением» и «Проклятием» одновременно всё равно наносит максимальный урон. Нельзя наложить повторно, пока оно ещё действует на отряде, — новое применение не обновляет 3 круга.",
        zh: () =>
            "持续3轮，友军每次攻击和反击都造成最大伤害。它压制「诅咒」：同时受到「祝福」与「诅咒」的部队仍造成最大伤害。部队身上仍有该效果时无法再次施放——新的施放不会刷新3轮持续时间。",
    },
    Courage: {
        en: () =>
            "Fixes the ally's morale at +20 for 3 laps: a 20% Morale roll every lap (acting first with ×1.25 damage) and no morale loss meanwhile. With Sadness also on the stack, morale is fixed at 0 instead — no Morale or Dismorale — until one of them ends; Madness and Mechanism units are immune (Mind). In a stalled fight the +20 also becomes extra movement.",
        ru: () =>
            "Фиксирует мораль союзника на +20 на 3 круга: каждый круг 20% шанс высокой морали (ход первым с ×1,25 урона) и никаких потерь морали. Если на отряде ещё и «Печаль», мораль вместо этого фиксируется на 0 — ни высокой морали, ни упадка духа, — пока один из эффектов не закончится; у отрядов с «Безумием» и «Механизмом» иммунитет (Разум). В затянувшемся бою +20 ещё и превращается в дополнительное движение.",
        zh: () =>
            "将友军士气锁定为+20，持续3轮：每轮有20%几率士气高昂（率先行动，伤害×1.25），期间士气不会降低。若部队同时受到「悲伤」，士气改为锁定为0——既不会士气高昂也不会士气低落——直到其中一个效果结束；「疯狂」与「机械」单位免疫（精神）。在陷入僵持的战斗中，这+20还会转化为额外移动力。",
    },
    "Helping Hand": {
        en: ({ p, n }) =>
            `For 3 laps the ally's creatures gain ${n(p)}% of one caster creature's max health and ${n(p)}% of its base armor, and the caster loses the same. A visible golden spiritual link joins the two stacks. If either stack dies, the link, bonus and penalty end immediately. It can't target the caster itself or another stack of the same creature; Tome of Amplification makes the gift ${n(amplified(p))}% while the caster still pays ${n(p)}%.`,
        ru: ({ p, n }) =>
            `3 круга существа союзника получают ${n(p)}% максимального здоровья одного существа заклинателя и ${n(p)}% его базовой брони, а заклинатель теряет столько же. Отряды соединяет видимая золотая духовная связь. Если любой из них погибает, связь, бонус и штраф немедленно исчезают. Нельзя применить на себя или на другой отряд того же существа; с «Томом усиления» подарок — ${n(amplified(p))}%, а заклинатель по-прежнему теряет ${n(p)}%.`,
        zh: ({ p, n }) =>
            `持续3轮，友军的每个生物获得施法者单个生物最大生命值的${n(p)}%及其基础护甲的${n(p)}%，施法者则失去同等数值。两支部队之间会出现一道可见的金色灵魂链接。任一部队阵亡时，链接、加成与惩罚立即结束。不能以施法者自身或同种生物的另一支部队为目标；「增幅典籍」使赠予量变为${n(amplified(p))}%，而施法者仍只付出${n(p)}%。`,
    },
    "Mass Heal": {
        en: ({ p, n }) =>
            `Every ally, the caster included, heals its wounded front creature by ${n(p)} per Healer alive in the casting stack, rounded down; morale doesn't change it. It skips 100%-magic-resistance and Mechanism units and can be cast only while some ally is wounded.`,
        ru: ({ p, n }) =>
            `Каждый союзник, включая заклинателя, лечит раненое переднее существо на ${n(p)} за каждого живого Целителя в отряде заклинателя, с округлением вниз; мораль на это не влияет. Пропускает отряды со 100% сопротивления магии и с «Механизмом»; применить можно, только пока кто-то из союзников ранен.`,
        zh: ({ p, n }) =>
            `包括施法者在内的每个友军，其受伤的最前方生物恢复生命值：施法部队中每个存活的治疗师恢复${n(p)}点，向下取整；士气不影响治疗量。跳过100%魔法抗性与「机械」单位，且只有在有友军受伤时才能施放。`,
    },
    "Lightning Strike": {
        en: ({ p, n }) =>
            `Hits one enemy anywhere on the board — nothing blocks it — for ${n(p)} per creature alive in the casting stack, ${damageTail.en}. Air magic: a Wind Element (Thunderbird) can't be targeted, and Earth Elements (Trent, Gargantuan) take ×1.5.`,
        ru: ({ p, n }) =>
            `Бьёт одного врага в любой точке поля — ничто не блокирует — на ${n(p)} за каждое живое существо в отряде заклинателя, ${damageTail.ru}. Магия воздуха: отряд со «Стихией ветра» (Птица грома) нельзя выбрать целью, а отряды со «Стихией земли» (Трент, Исполин) получают ×1,5.`,
        zh: ({ p, n }) =>
            `攻击战场上任意位置的一个敌人——不会被任何东西阻挡——施法部队中每个存活的生物造成${n(p)}点伤害，${damageTail.zh}。风系魔法：无法以「风元素」单位（雷鸟）为目标，「土元素」单位（树人、庞然巨兽）受到×1.5伤害。`,
    },
    "Summon Wolves": {
        en: ({ p, n }) =>
            `Summons ${n(p)} Wolves per Satyr alive in the casting stack (rounded down) next to the caster for the rest of the fight — ordinary Wolves with Double Punch and Deep Wounds Level 1; a later cast adds to the existing summoned stack. Refused if there is no room. Summoned Wolves new to your army can raise the Nature synergy count.`,
        ru: ({ p, n }) =>
            `Призывает рядом с заклинателем ${n(p)} Волка за каждого живого Сатира в отряде (с округлением вниз) до конца боя — обычных Волков с «Двойным ударом» и «Глубокими ранами» 1-го уровня; повторный призыв пополняет уже призванный отряд. Если места нет, заклинание не срабатывает. Призванные Волки, новые для вашей армии, могут поднять счётчик синергии Природы.`,
        zh: ({ p, n }) =>
            `在施法者旁召唤狼并持续到战斗结束：施法部队中每个存活的半羊人召唤${n(p)}只（向下取整）——即拥有「双重重拳」与「深度创伤（1级）」的普通狼；之后再次施放会补充到已召唤的部队中。没有空位时施放会被拒绝。对你的军队来说是新生物的召唤狼可以提高自然羁绊的计数。`,
    },
    Whirlpool: {
        en: () =>
            "Chains an enemy for exactly 1 lap — it can't move and skips its next turn, one activation and no more, then acts normally again (it still retaliates while chained). Magic resistance can resist it; it is water magic, so a Water Element (Mermaid) can't be targeted. The skipped turn costs the victim 1 morale.",
        ru: () =>
            "Приковывает врага ровно на 1 круг — он не может двигаться и пропускает следующий ход, одну активацию и только, затем действует как обычно (ответы на атаки сохраняются). Сопротивление магии может защитить; это магия воды, поэтому отряд со «Стихией воды» (Русалка) нельзя выбрать целью. Пропущенный ход стоит жертве 1 морали.",
        zh: () =>
            "将一个敌人束缚恰好1轮——它无法移动并跳过下一回合，仅此一次行动，之后恢复正常（被束缚期间仍会反击）。魔法抗性可以抵抗；这是水系魔法，因此无法以「水元素」单位（美人鱼）为目标。被跳过的回合使目标损失1点士气。",
    },
    "Meteor Shower": {
        en: ({ p, n }) =>
            `Hits every enemy in a 3×3 block centred on any cell — no line of sight needed, your own units are safe — for ${n(p)} per creature alive in the casting stack, ${damageTail.en}. The block must be on the board and cover at least one enemy, or the cast is refused without spending the charge. Earth magic: Earth Elements take nothing, Wind Elements ×1.5. ${fullStackGate.en}`,
        ru: ({ p, n }) =>
            `Бьёт каждого врага в блоке 3×3 с центром в любой клетке — прямая видимость не нужна, ваши отряды в безопасности — на ${n(p)} за каждое живое существо в отряде заклинателя, ${damageTail.ru}. Блок должен быть на поле и накрывать хотя бы одного врага, иначе применение отклоняется без траты заряда. Магия земли: отряды со «Стихией земли» не получают урона, со «Стихией ветра» — ×1,5. ${fullStackGate.ru}`,
        zh: ({ p, n }) =>
            `攻击以任意格为中心的3×3区域内的每个敌人——无需视线，己方单位不受伤害——施法部队中每个存活的生物造成${n(p)}点伤害，${damageTail.zh}。该区域必须位于战场内且至少覆盖一个敌人，否则施放会被拒绝，且不消耗次数。土系魔法：「土元素」单位不受伤害，「风元素」单位×1.5。${fullStackGate.zh}`,
    },
    "Ring of Fire": {
        en: ({ p, n }) =>
            `Aimed at an enemy in line of sight, it burns every other unit on a cell touching that enemy — friend or foe, 8 cells around a 1×1 target, 12 around a 2×2 — for ${n(p)} per creature alive in the casting stack, ${damageTail.en}. The aimed enemy itself is not hurt and the caster never burns; if nobody stands next to the target, the scroll is wasted. Fire magic: Fire Elements are untouched, Water Elements take ×1.5.`,
        ru: ({ p, n }) =>
            `Нацеливается на врага в прямой видимости и обжигает все остальные отряды на клетках вплотную к нему — свои и чужие, 8 клеток вокруг цели 1×1 и 12 вокруг 2×2 — на ${n(p)} за каждое живое существо в отряде заклинателя, ${damageTail.ru}. Сам выбранный враг не получает урона, а заклинатель никогда не горит; если рядом с целью никого нет, свиток потрачен впустую. Магия огня: отряды со «Стихией огня» не задевает, со «Стихией воды» — ×1,5.`,
        zh: ({ p, n }) =>
            `以视线内的一个敌人为目标，灼烧与该敌人相邻格上的所有其他单位——不分敌我，1×1目标周围8格，2×2目标周围12格——施法部队中每个存活的生物造成${n(p)}点伤害，${damageTail.zh}。被选中的敌人本身不受伤害，施法者也永远不会被灼烧；若目标旁边没有任何单位，卷轴就白白浪费了。火系魔法：「火元素」单位不受影响，「水元素」单位受到×1.5伤害。`,
    },
    Empower: {
        en: ({ p, n }) =>
            `For 3 laps the ally deals +${n(p)}% magic damage — spells, Fire Wall burns (fixed when the wall is cast), Chain Lightning, Fire Breath and Fire Shield — added to other magic-damage bonuses (the augment, the Mage's rings, Sylvan Focus) as one sum. Tome of Amplification makes it +${n(amplified(p))}%. Fireforged Sword is not raised.`,
        ru: ({ p, n }) =>
            `3 круга союзник наносит на ${n(p)}% больше магического урона — заклинания, горение «Огненной стены» (фиксируется при создании стены), «Цепная молния», «Огненное дыхание» и «Огненный щит», — в одной сумме с другими бонусами к магическому урону («Усиление магии», «Кольцо мага» и «Кольцо архимага», «Лесная сосредоточенность»). С «Томом усиления» — +${n(amplified(p))}%. «Огнекованый меч» не усиливается.`,
        zh: ({ p, n }) =>
            `持续3轮，友军造成的魔法伤害+${n(p)}%——法术、「火墙」的灼烧（在施放火墙时确定）、「连锁闪电」、「火焰吐息」与「火焰护盾」——与其他魔法伤害加成（「赋能强化」、「法师之戒」与「大法师之戒」、「森林专注」）合并为一个总和。「增幅典籍」使其变为+${n(amplified(p))}%。「火铸之剑」不受提升。`,
    },
    "Fire Strike": {
        en: ({ p, n }) =>
            `A fireball at an enemy in line of sight: it flies over your own units, hits the first enemy in its path and deals ${n(p)} per creature alive in the casting stack, ${damageTail.en}. The mountain blocks it. Fire magic: Fire Elements can't be targeted, Water Elements take ×1.5.`,
        ru: ({ p, n }) =>
            `Огненный снаряд во врага в прямой видимости: пролетает над вашими отрядами, попадает в первого врага на пути и наносит ${n(p)} за каждое живое существо в отряде заклинателя, ${damageTail.ru}. Гора его останавливает. Магия огня: отряды со «Стихией огня» нельзя выбрать целью, со «Стихией воды» получают ×1,5.`,
        zh: ({ p, n }) =>
            `向视线内的敌人射出一团火焰：它会飞越己方单位，命中路径上的第一个敌人，施法部队中每个存活的生物造成${n(p)}点伤害，${damageTail.zh}。山体会挡住它。火系魔法：无法以「火元素」单位为目标，「水元素」单位受到×1.5伤害。`,
    },
    Fireball: {
        en: ({ p, n }) =>
            `Deals ${n(p)} per creature alive in the casting stack to the enemy it strikes and to every unit touching it, friend or foe (never the caster), ${damageTail.en}. It flies like Fire Strike: the first enemy in its path takes it. Fire magic: Fire Elements take nothing, Water Elements ×1.5.`,
        ru: ({ p, n }) =>
            `Наносит ${n(p)} за каждое живое существо в отряде заклинателя врагу, в которого попал, и каждому отряду вплотную к нему, своему или чужому (но не заклинателю), ${damageTail.ru}. Летит как «Огненный удар»: удар принимает первый враг на пути. Магия огня: отряды со «Стихией огня» не получают урона, со «Стихией воды» — ×1,5.`,
        zh: ({ p, n }) =>
            `对命中的敌人及与其相邻的每个单位（不分敌我，施法者除外）造成伤害：施法部队中每个存活的生物${n(p)}点，${damageTail.zh}。飞行方式与「火焰打击」相同：由路径上的第一个敌人承受。火系魔法：「火元素」单位不受伤害，「水元素」单位×1.5。`,
    },
    "Fireforged Sword": {
        en: ({ p, n }) =>
            `For 3 laps the ally's melee and ranged attacks — retaliations included — set every unit they hit alight for ${n(p)}% of that hit. Area attacks count: a pierce, a splash, a spin or a bounce burns each creature for its own share. Fire: armor doesn't reduce it, magic resistance does; Water Elements take ×1.5, Fire Elements nothing, and a Water Shield does not absorb the burn or break on it (the weapon hit underneath still can). Magic-damage bonuses do not raise the percentage. Tome of Amplification makes it ${n(amplified(p))}%.`,
        ru: ({ p, n }) =>
            `3 круга атаки союзника в ближнем и дальнем бою — включая ответы — поджигают каждого, по кому пришёлся удар, на ${n(p)}% этого удара. Удары по площади тоже: пробивание, удар по площади, вращение и отскок поджигают каждое задетое существо на его собственную долю. Это огонь: броня его не снижает, сопротивление магии снижает; отряды со «Стихией воды» получают ×1,5, со «Стихией огня» — ничего, а «Водный щит» не поглощает поджог и не разрушается от него (удар оружием под ним — может). Бонусы к магическому урону процент не повышают. С «Томом усиления» — ${n(amplified(p))}%.`,
        zh: ({ p, n }) =>
            `持续3轮，友军的近战与远程攻击——包括反击——会点燃每个被命中的单位，灼烧伤害为该次命中的${n(p)}%。范围攻击同样计算：穿透、溅射、回旋或弹射会按各自承受的份额点燃每个生物。这是火焰伤害：护甲不能减免，魔法抗性可以；「水元素」单位受到×1.5，「火元素」单位不受伤害；「水之护盾」不会吸收灼烧，也不会因灼烧破裂（其下的武器命中仍可使其破裂）。魔法伤害加成不会提高该百分比。「增幅典籍」使其变为${n(amplified(p))}%。`,
    },
    Riot: {
        en: ({ p, n }) =>
            `+${n(p)}% damage for 3 laps. It doesn't stack with Mass Riot: whichever is on the unit first stays (Riot can't be cast on a unit under Mass Riot, and Mass Riot skips a unit that has Riot); Tome of Amplification makes it +${n(amplified(p))}%.`,
        ru: ({ p, n }) =>
            `+${n(p)}% урона на 3 круга. Не складывается с «Массовым буйством»: остаётся тот эффект, что наложен первым («Буйство» нельзя применить к отряду под «Массовым буйством», а «Массовое буйство» пропускает отряд с «Буйством»); с «Томом усиления» — +${n(amplified(p))}%.`,
        zh: ({ p, n }) =>
            `伤害+${n(p)}%，持续3轮。不与「群体暴乱」叠加：以先施加在单位身上的为准（无法对处于「群体暴乱」下的单位施放「暴乱」，「群体暴乱」也会跳过已有「暴乱」的单位）；「增幅典籍」使其变为+${n(amplified(p))}%。`,
    },
    "Mass Riot": {
        en: ({ p, n }) =>
            `+${n(p)}% damage for every ally for 3 laps. It doesn't stack with Riot: allies that already have Riot keep it and are skipped; Tome of Amplification makes it +${n(amplified(p))}%.`,
        ru: ({ p, n }) =>
            `+${n(p)}% урона каждому союзнику на 3 круга. Не складывается с «Буйством»: союзники, на которых уже есть «Буйство», сохраняют его и пропускаются; с «Томом усиления» — +${n(amplified(p))}%.`,
        zh: ({ p, n }) =>
            `所有友军伤害+${n(p)}%，持续3轮。不与「暴乱」叠加：已有「暴乱」的友军保留原效果并被跳过；「增幅典籍」使其变为+${n(amplified(p))}%。`,
    },
    "Fire Wall": {
        en: ({ p, n }) =>
            `Lights up to 4 free cells in a straight line anywhere on the board until the third lap change after the cast. Every creature entering a burning cell — friend or foe — pays 1 extra step and loses ${n(p)}% of its stack's total max health (all living creatures, at least 1), raised by the caster's magic-damage bonuses at cast time. Armor doesn't reduce it; magic resistance does (100% blocks it), and Heavy Armor raises it. Fire Elements are immune, Water Elements take ×1.5, and a Water Shield absorbs one burn. Standing still in the fire is safe, but being pushed in by narrowing burns.`,
        ru: ({ p, n }) =>
            `Поджигает до 4 свободных клеток по прямой в любом месте поля до третьей смены круга после применения. Каждое существо, входящее в горящую клетку, — своё или чужое — тратит 1 лишний шаг и теряет ${n(p)}% суммарного максимального здоровья своего отряда (всех живых существ, минимум 1), с повышением от бонусов заклинателя к магическому урону на момент применения. Броня этот урон не снижает, а сопротивление магии снижает (100% блокирует), «Тяжёлая броня» повышает. Отряды со «Стихией огня» неуязвимы, со «Стихией воды» получают ×1,5, а «Водный щит» поглощает одно горение. Стоять в огне безопасно, но выталкивание в него сужением поля обжигает.`,
        zh: ({ p, n }) =>
            `在战场任意位置沿直线点燃最多4个空格，持续到施放后第三次换轮为止。每个进入燃烧格的生物——不分敌我——额外消耗1步，并损失其部队最大生命值总和（所有存活生物，至少1点）的${n(p)}%，该数值会按施法者施放时的魔法伤害加成提高。护甲不能减免；魔法抗性可以减免（100%则完全阻挡），「重甲」会使其提高。「火元素」单位免疫，「水元素」单位受到×1.5，「水之护盾」可吸收一次灼烧。站在火中不动是安全的，但被战场收缩推入火中会被灼烧。`,
    },
    "Magic Mirror": {
        en: ({ p, n }) =>
            `For 3 laps the holder still takes every hit in full, but the attacker also takes ${n(p)}% of the magic damage that landed — reduced by its own element and magic resistance. A Water Shield absorbs a non-fire rebound such as Chain Lightning; fire rebounds (Fire Breath, Fire Shield, Fireforged burns) pass through without breaking it. A debuff spell (or a Spit Ball or Hamstring debuff) has ${n(p)}% to be copied onto its caster as well; the holder keeps it. Status effects, Castling and the Vine snare aren't mirrored. It doesn't stack with Mass Magic Mirror: whichever is on the unit first stays; Tome of Amplification makes it ${n(Math.floor(amplified(p)))}%. On a Magic Dragon it doesn't add to Magic Reflection: a damage spell returns whichever share is stronger — Reflection's or the Mirror's — every time, never a chance.`,
        ru: ({ p, n }) =>
            `3 круга владелец по-прежнему получает каждый удар целиком, но атакующий тоже получает ${n(p)}% прошедшего магического урона — с учётом своей стихии и сопротивления магии. «Водный щит» поглощает неогненный возврат, например от «Цепной молнии»; огненный возврат («Огненное дыхание», «Огненный щит», поджоги «Огнекованого меча») проходит сквозь щит, не разрушая его. Отрицательный эффект заклинания (или «Плевка» и «Подрезания сухожилий») с шансом ${n(p)}% копируется и на заклинателя; у владельца он остаётся. Эффекты Статуса, «Рокировка» и путы «Броска лозы» не отражаются. Не складывается с «Массовым магическим зеркалом»: остаётся то, что наложено первым; с «Томом усиления» — ${n(Math.floor(amplified(p)))}%. На Волшебном драконе не складывается с «Отражением магии»: заклинание урона каждый раз возвращается по большей из двух долей — «Отражения магии» или «Зеркала», — без всякого шанса.`,
        zh: ({ p, n }) =>
            `持续3轮，持有者仍会承受每次命中的全额伤害，但攻击者也会受到实际造成的魔法伤害的${n(p)}%——按其自身元素与魔法抗性减免。「水之护盾」会吸收非火焰的反弹，例如「连锁闪电」；火焰反弹（「火焰吐息」、「火焰护盾」、「火铸之剑」的灼烧）会穿过护盾而不使其破裂。减益法术（或「唾液弹」、「断筋」的减益）有${n(p)}%几率同时复制到其施放者身上；持有者身上的减益依然保留。状态效果、「王车易位」与藤蔓束缚不会被反射。不与「群体魔镜」叠加：以先施加在单位身上的为准；「增幅典籍」使其变为${n(Math.floor(amplified(p)))}%。在魔法龙身上不会与「魔法反射」相加：伤害法术每次都按两者中较高的份额返还——「魔法反射」或「魔镜」——而不是几率触发。`,
    },
    "Mass Magic Mirror": {
        en: ({ p, n }) =>
            `Magic Mirror at ${n(p)}% on every ally for 3 laps: attackers also take ${n(p)}% of the magic damage that lands, and debuffs have ${n(p)}% to be copied onto their caster. It doesn't stack with Magic Mirror: allies that already have it keep it and are skipped; Tome of Amplification makes it ${n(Math.floor(amplified(p)))}%.`,
        ru: ({ p, n }) =>
            `«Магическое зеркало» в ${n(p)}% на каждом союзнике на 3 круга: атакующие тоже получают ${n(p)}% прошедшего магического урона, а отрицательные эффекты с шансом ${n(p)}% копируются на заклинателя. Не складывается с «Магическим зеркалом»: союзники, на которых оно уже есть, сохраняют его и пропускаются; с «Томом усиления» — ${n(Math.floor(amplified(p)))}%.`,
        zh: ({ p, n }) =>
            `为每个友军施加${n(p)}%的「魔镜」，持续3轮：攻击者也会受到实际造成的魔法伤害的${n(p)}%，减益有${n(p)}%几率复制到其施放者身上。不与「魔镜」叠加：已有该效果的友军保留原效果并被跳过；「增幅典籍」使其变为${n(Math.floor(amplified(p)))}%。`,
    },
    Meteorite: {
        en: ({ p, n }) =>
            `Hits every enemy under a 2×2 block anywhere on the board for ${n(p)} per creature alive in the casting stack, ${damageTail.en}; the block must be on the board and cover an enemy, or the cast is refused. Earth magic: Earth Elements take nothing, Wind Elements ×1.5. ${fullStackGate.en}`,
        ru: ({ p, n }) =>
            `Бьёт каждого врага под блоком 2×2 в любом месте поля на ${n(p)} за каждое живое существо в отряде заклинателя, ${damageTail.ru}; блок должен быть на поле и накрывать врага, иначе применение отклоняется. Магия земли: отряды со «Стихией земли» не получают урона, со «Стихией ветра» — ×1,5. ${fullStackGate.ru}`,
        zh: ({ p, n }) =>
            `攻击战场任意位置2×2区域下的每个敌人，施法部队中每个存活的生物造成${n(p)}点伤害，${damageTail.zh}；该区域必须位于战场内且覆盖敌人，否则施放会被拒绝。土系魔法：「土元素」单位不受伤害，「风元素」单位×1.5。${fullStackGate.zh}`,
    },
    Misfortune: {
        en: () =>
            "Sets the target's luck to −10 for 3 laps (to 0 if it has Luck Blessing or Clover of Fortune); nothing raises it meanwhile, not even Luck Shield. Mind: Madness and Mechanism units are immune, and magic resistance can resist it. −10 luck means about 10% more attack damage taken and −10 points on the target's ability chances.",
        ru: () =>
            "Устанавливает удачу цели в −10 на 3 круга (в 0, если у неё есть «Благословение удачи» или «Клевер удачи»); ничто не поднимает её в это время, даже «Щит удачи». Разум: у отрядов с «Безумием» и «Механизмом» иммунитет, а сопротивление магии может защитить. −10 удачи — это примерно на 10% больше урона от атак и −10 пунктов к шансам способностей цели.",
        zh: () =>
            "将目标的幸运设为−10，持续3轮（若其拥有「幸运祝福」或「幸运四叶草」则设为0）；期间任何效果都无法提高它，「幸运护盾」也不行。精神：「疯狂」与「机械」单位免疫，魔法抗性可以抵抗。−10幸运意味着所受攻击伤害约增加10%，目标的技能几率降低10个百分点。",
    },
    Smoke: {
        en: () =>
            "Fills a 3×3 block of empty cells anywhere with smoke for 3 laps. Any shot whose path crosses a smoked cell — from either side — has its range divisor doubled (full → ½, ½ → ¼, at most ⅛), Sniper shots included. A creature that ends its move on a smoked cell clears that cell.",
        ru: () =>
            "Заполняет дымом блок 3×3 из пустых клеток в любом месте поля на 3 круга. У любого выстрела — любой стороны, — путь которого пересекает задымлённую клетку, делитель дальности удваивается (полный → ½, ½ → ¼, не больше ⅛), в том числе у выстрелов со способностью «Снайпер». Существо, закончившее перемещение на задымлённой клетке, развеивает дым в ней.",
        zh: () =>
            "在任意位置用烟雾填满一个3×3的空格区域，持续3轮。任何路径穿过烟雾格的射击——不论哪一方——其距离除数加倍（全额 → ½，½ → ¼，最多⅛），「狙击手」的射击也不例外。在烟雾格上结束移动的生物会驱散该格的烟雾。",
    },
    Hamstrung: {
        en: ({ p, n }) =>
            `For 3 laps a flyer cannot fly: it walks around units and obstacles instead of flying over them, with −${n(p)}% movement. The Dryad's Hamstring gives it only to flyers, a flyer Gravebound already grounded included, though Magic Mirror can copy it back onto the Dryad itself, where it only slows; magic resistance can resist it, and it multiplies with Quagmire (×${n(1 - p / 100)} × 0.75).`,
        ru: ({ p, n }) =>
            `На 3 круга летающий отряд не может летать: он ходит, обходя отряды и препятствия вместо полёта над ними, с −${n(p)}% движения. «Подрезание сухожилий» Дриады накладывает этот эффект только на летающих, в том числе уже прижатых к земле «Могильными узами», но «Магическое зеркало» может скопировать его обратно на саму Дриаду, где он лишь замедляет; сопротивление магии может защитить, а с «Трясиной» замедления перемножаются (×${n(1 - p / 100)} × 0,75).`,
        zh: ({ p, n }) =>
            `持续3轮，飞行单位无法飞行：它只能绕开单位与障碍步行，而不能飞越，且移动力−${n(p)}%。树精的「断筋」只对飞行单位施加此效果，包括已被「墓缚」压到地面的飞行单位；但「魔镜」可以将其复制回树精自身，此时只起减速作用；魔法抗性可以抵抗，且与「泥沼」相乘（×${n(1 - p / 100)} × 0.75）。`,
    },
    Quagmire: {
        en: ({ p, n }) =>
            `−${n(p)}% movement for 3 laps, which also shrinks movement bonuses such as Chaos's Movement synergy. Applied by the Beholder's Spit Ball (magic resistance can resist it) and by the Rime Charm artifact (no resist roll, though 100% magic resistance blocks it). It multiplies with Hamstrung: ×0.75 × 0.7 = ×0.525 movement (−47.5%).`,
        ru: ({ p, n }) =>
            `−${n(p)}% движения на 3 круга; процент урезает и бонусы к движению, например синергию Хаоса «Передвижение». Накладывается «Плевком» Созерцателя (сопротивление магии может защитить) и артефактом «Талисман инея» (без броска сопротивления, но 100% сопротивления магии его блокирует). С «Подрезанными сухожилиями» замедления перемножаются: ×0,75 × 0,7 = ×0,525 движения (−47,5%).`,
        zh: ({ p, n }) =>
            `移动力−${n(p)}%，持续3轮，同时也会削减移动加成，例如混沌羁绊「移动」。来源：眼魔的「唾液弹」（魔法抗性可以抵抗）以及神器「霜华护符」（无抗性判定，但100%魔法抗性可以阻挡）。与「断筋」相乘：×0.75 × 0.7 = ×0.525移动力（−47.5%）。`,
    },
    Gravebound: {
        en: ({ p, n }) =>
            `−${n(p)}% movement for 3 laps, and a flyer cannot fly: it walks around units and obstacles until the debuff ends. Applied by the cursed Tier 2 artifact Gravechain, not a castable scroll. Each connected enemy gets an independent roll; failed rolls and immune enemies still relay the chain. 100% magic resistance blocks the debuff; partial magic and status resistance do not reduce its chance. It does not stack with or refresh itself; it multiplies with Quagmire and Hamstrung. With Quagmire, movement is ${n((1 - p / 100) * 75)}% of normal. Gravechain's separate army-wide curse costs its owner 1 movement step even when Gravebound is resisted.`,
        ru: ({ p, n }) =>
            `−${n(p)}% перемещения на 3 круга, а летающий отряд не может летать: он ходит, обходя отряды и препятствия, пока отрицательный эффект не спадёт. Его даёт проклятый артефакт 2-го уровня «Могильная цепь», а не свиток. Каждый связанный враг бросает отдельно; неудачные броски и невосприимчивые враги продолжают цепь. 100% сопротивления магии блокирует эффект, а частичное сопротивление магии и статусам не снижает его шанс. Он не складывается и не обновляет сам себя, но перемножается с «Трясиной» и «Подрезанными сухожилиями». Вместе с «Трясиной» остаётся ${n((1 - p / 100) * 75)}% обычного перемещения. Отдельное проклятие «Могильной цепи» отнимает у всей армии владельца 1 шаг даже при невосприимчивости цели к «Могильным узам».`,
        zh: ({ p, n }) =>
            `移动力−${n(p)}%，持续3轮，且飞行单位无法飞行：在减益结束前只能绕开单位与障碍步行。来源是受诅咒的二阶神器「墓链」，而非可施放的卷轴。每个相连的敌人独立判定；判定失败与免疫的敌人仍会传递锁链。100%魔法抗性可以阻挡该减益；部分魔法抗性与状态抗性不会降低其几率。它不会自我叠加或刷新；与「泥沼」和「断筋」相乘。与「泥沼」同时生效时，移动力为正常的${n((1 - p / 100) * 75)}%。「墓链」另有的全军诅咒会使其持有者损失1点移动步数，即使「墓缚」被抵抗也是如此。`,
    },
    "Weakening Beam": {
        en: ({ p, n }) => `−${n(p)}% base armor for 3 laps; applied by the Beholder's Spit Ball.`,
        ru: ({ p, n }) => `−${n(p)}% базовой брони на 3 круга; накладывается «Плевком» Созерцателя.`,
        zh: ({ p, n }) => `基础护甲−${n(p)}%，持续3轮；由眼魔的「唾液弹」施加。`,
    },
    Weakness: {
        en: ({ p, n }) => `−${n(p)}% base attack for 3 laps; applied by the Beholder's Spit Ball.`,
        ru: ({ p, n }) => `−${n(p)}% базовой атаки на 3 круга; накладывается «Плевком» Созерцателя.`,
        zh: ({ p, n }) => `基础攻击−${n(p)}%，持续3轮；由眼魔的「唾液弹」施加。`,
    },
    Curse: {
        en: () =>
            "For 3 laps the target always rolls its minimum damage. Applied by the Beholder's Spit Ball. It loses to Blessing and Battle Roar: a stack under either of them still rolls maximum damage, Cursed or not.",
        ru: () =>
            "3 круга цель всегда наносит минимальный урон. Накладывается «Плевком» Созерцателя. Проигрывает «Благословению» и «Боевому рёву»: отряд под любым из них всё равно наносит максимальный урон, даже под «Проклятием».",
        zh: () =>
            "持续3轮，目标始终造成最小伤害。由眼魔的「唾液弹」施加。它会被「祝福」与「战吼」压制：处于其中任一效果下的部队无论是否被诅咒，仍造成最大伤害。",
    },
    Sadness: {
        en: () =>
            "Fixes morale at −20 for 3 laps: a 20% Dismorale roll each lap (acting last with ×0.8 damage). With Courage also on the stack, morale is fixed at 0 instead — no Morale or Dismorale — until one of them ends; Mind — Madness and Mechanism units are immune.",
        ru: () =>
            "Фиксирует мораль на −20 на 3 круга: каждый круг 20% шанс упадка духа (ход последним с ×0,8 урона). Если на отряде ещё и «Храбрость», мораль вместо этого фиксируется на 0 — ни высокой морали, ни упадка духа, — пока один из эффектов не закончится; Разум — у отрядов с «Безумием» и «Механизмом» иммунитет.",
        zh: () =>
            "将士气锁定为−20，持续3轮：每轮有20%几率士气低落（最后行动，伤害×0.8）。若部队同时受到「勇气」，士气改为锁定为0——既不会士气高昂也不会士气低落——直到其中一个效果结束；精神——「疯狂」与「机械」单位免疫。",
    },
    Cowardice: {
        en: () =>
            "For 1 lap the unit can't attack or retaliate against a stack with more total remaining health than its own; area shots aren't blocked. Mind.",
        ru: () =>
            "1 круг отряд не может атаковать отряд с бо́льшим суммарным оставшимся здоровьем, чем у него, и отвечать ему; выстрелы по площади не запрещены. Разум.",
        zh: () => "持续1轮，该单位无法攻击或反击剩余生命值总和高于自身的部队；范围射击不受限制。精神。",
    },
    Rangebane: {
        en: () => "For 1 lap the unit can neither shoot nor return fire. Mind.",
        ru: () => "1 круг отряд не может ни стрелять, ни отвечать выстрелом. Разум.",
        zh: () => "持续1轮，该单位既不能射击，也不能射击反击。精神。",
    },
    Morale: {
        en: () =>
            "A positive morale roll at lap start (chance = morale %): for that lap the stack acts before the regular turn order with ×1.25 damage — retaliations, damage spells, Heal and Resurrection included — its buffs don't count down and its morale can't change. It doesn't grant an extra turn.",
        ru: () =>
            "Положительный бросок морали в начале круга (шанс = мораль в %): в этом круге отряд ходит раньше обычной очереди с ×1,25 урона — включая ответы, заклинания урона, «Лечение» и «Воскрешение», — его положительные эффекты не убывают, а мораль не меняется. Дополнительного хода не даёт.",
        zh: () =>
            "每轮开始时的正面士气判定（几率 = 士气值%）：该轮部队在常规行动顺序之前行动，伤害×1.25——包括反击、伤害法术、「治疗」与「复活」——其增益不会递减，士气也不会改变。它不会带来额外回合。",
    },
    Dismorale: {
        en: () =>
            "A negative morale roll at lap start (chance = |morale| %): for that lap the stack acts after every regular stack with ×0.8 damage — retaliations, damage spells, Heal and Resurrection included — its debuffs and effects don't count down, and its morale can't change. It still takes its turn.",
        ru: () =>
            "Отрицательный бросок морали в начале круга (шанс = |мораль| в %): в этом круге отряд ходит после всех обычных отрядов с ×0,8 урона — включая ответы, заклинания урона, «Лечение» и «Воскрешение», — его отрицательные и прочие эффекты не убывают, а мораль не меняется. Ход он всё равно делает.",
        zh: () =>
            "每轮开始时的负面士气判定（几率 = |士气值|%）：该轮部队在所有常规部队之后行动，伤害×0.8——包括反击、伤害法术、「治疗」与「复活」——其减益与效果不会递减，士气也不会改变。它仍会进行自己的回合。",
    },
    "Dulling Defense": {
        en: () =>
            "The total base attack this unit has permanently lost to Goblin Knights' Dulling Defense; it never falls below 1.",
        ru: () =>
            "Сколько базовой атаки отряд навсегда потерял от «Притупляющей защиты» Гоблинов-рыцарей; ниже 1 она не опускается.",
        zh: () => "该单位因地精骑士的「钝化防御」而永久损失的基础攻击总量；基础攻击不会低于1。",
    },
    Miner: {
        en: () => "The total base armor this unit has permanently lost to Troglodytes' Miner; it keeps at least 1.",
        ru: () =>
            "Сколько базовой брони отряд навсегда потерял от «Рудокопа» Троглодитов; не меньше 1 у него остаётся.",
        zh: () => "该单位因穴居人的「矿工」而永久损失的基础护甲总量；至少保留1点。",
    },
    Hidden: {
        en: () =>
            "Granted by the White Tiger's Disguise Aura while no enemy stack stands within 3 cells (more with Might's Aura Range synergy): the unit can't be chosen as the target of attacks, shots or single-target spells, though splash, area spells, chain arcs and passing shots still hit it.",
        ru: () =>
            "Даётся «Аурой маскировки» Белого тигра, пока в радиусе 3 клеток (больше с синергией Мощи «Радиус аур») нет вражеского отряда: отряд нельзя выбрать целью атаки, выстрела или заклинания на одну цель, но удары по площади, заклинания по области, цепные разряды и пролетающие выстрелы его задевают.",
        zh: () =>
            "由白虎的「伪装光环」提供，前提是3格内（有力量羁绊「光环范围」时更远）没有敌方部队：该单位无法被选为攻击、射击或单体法术的目标，但溅射、范围法术、连锁电弧与穿过的射击仍会命中它。",
    },
    Visible: {
        en: () =>
            "The White Tiger is Visible while an enemy stack stands within 3 cells of it (more with Might's Aura Range synergy): its Disguise stops protecting it.",
        ru: () =>
            "Белый тигр под эффектом «Видимость», пока в радиусе 3 клеток от него (больше с синергией Мощи «Радиус аур») есть вражеский отряд: «Маскировка» его не защищает.",
        zh: () => "当3格内（有力量羁绊「光环范围」时更远）有敌方部队时，白虎处于「可见」状态：其「伪装」不再提供保护。",
    },
    "Armor Rune": {
        en: () =>
            "Each cast has a 50% chance to add a permanent +1 armor to the target (the Blacksmith's Enchants carry 5 casts); a failed roll adds +0 and keeps the existing bonus, but still uses the scroll and turn. An enemy Monk's Borrowed Grace can copy the whole rune bonus. The original stays.",
        ru: () =>
            "Каждое применение с шансом 50% навсегда добавляет цели +1 к броне (в «Зачарованиях» Кузнеца 5 применений); неудачный бросок даёт +0 и сохраняет накопленный бонус, но всё равно тратит свиток и ход. «Заёмная благодать» вражеского Монаха может скопировать весь бонус рун. Оригинал остаётся.",
        zh: () =>
            "每次施放有50%几率使目标永久获得+1护甲（铁匠的「附魔」可施放5次）；判定失败则+0，已有加成保留，但仍会消耗卷轴与回合。敌方修道士的「借来的恩典」可以复制全部符文加成，原加成保留。",
    },
    "Weapon Rune": {
        en: () =>
            "Each cast has a 50% chance to add a permanent +1 attack to the target (the Blacksmith's Enchants carry 5 casts); a failed roll adds +0 and keeps the existing bonus, but still uses the scroll and turn. An enemy Monk's Borrowed Grace can copy the whole rune bonus. The original stays.",
        ru: () =>
            "Каждое применение с шансом 50% навсегда добавляет цели +1 к атаке (в «Зачарованиях» Кузнеца 5 применений); неудачный бросок даёт +0 и сохраняет накопленный бонус, но всё равно тратит свиток и ход. «Заёмная благодать» вражеского Монаха может скопировать весь бонус рун. Оригинал остаётся.",
        zh: () =>
            "每次施放有50%几率使目标永久获得+1攻击（铁匠的「附魔」可施放5次）；判定失败则+0，已有加成保留，但仍会消耗卷轴与回合。敌方修道士的「借来的恩典」可以复制全部符文加成，原加成保留。",
    },
};

/** Spells that are the ability of the same (or a related) name — the ability's note is the right one. */
const SPELL_TO_ABILITY: Readonly<Record<string, string>> = {
    "Luck Blessing": "Luck Blessing",
    "Sylvan Focus Blessing": "Sylvan Focus Blessing",
    "Wolf Trail Blessing": "Wolf Trail Blessing",
    "Tie up the Horses Blessing": "Tie up the Horses Blessing",
    "Ember Covenant Blessing": "Ember Covenant Blessing",
    "Angelic Host Blessing": "Angelic Host Blessing",
    "Arcane Ward Blessing": "Arcane Ward Blessing",
    "Arrows Wingshield Blessing": "Arrows Wingshield Blessing",
    "Rallying Volley Blessing": "Rallying Volley Blessing",
    "Sharpened Weapons Blessing": "Sharpened Weapons Blessing",
    "Warding Mane Blessing": "Warding Mane Blessing",
    "Battle Roar": "Battle Roar",
    Castling: "Castling",
    Resurrection: "Resurrection",
    "Vine Throw": "Vine Throw",
    "Wild Regeneration": "Wild Regeneration",
    "Wind Flow": "Wind Flow",
    "Made of Fire": "Made of Fire",
    "Triumphant Roar": "Triumphant Roar",
    "Water Shield": "Water Shield",
    Craft: "Blacksmith Tools",
};

const spellPower = (name: string): number => {
    const books = spellsJson as unknown as Record<string, Record<string, { power?: number }> | number>;
    for (const book of Object.values(books)) {
        if (typeof book === "object" && book[name]) {
            return book[name].power ?? 0;
        }
    }
    return 0;
};

export const spellNote = (name: string, language: NoteLanguage): string | undefined => {
    const own = SPELL_NOTES[name];
    if (own) {
        return renderNote(own, spellPower(name), language);
    }
    const abilityName = SPELL_TO_ABILITY[name];
    return abilityName ? abilityNote(abilityName, language) : undefined;
};
