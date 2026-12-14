import { ARTIFACT_POWER } from "@heroesofcrypto/common/src/artifacts/artifact_properties";
import effectsJson from "@heroesofcrypto/common/src/configuration/effects.json";

import type { NoteSpec } from "./format";

const effectPower = (name: string): number =>
    (effectsJson as unknown as Record<string, { power?: number }>)[name]?.power ?? 0;

export const ABILITY_NOTES_M_Z: Readonly<Record<string, NoteSpec>> = {
    "Sylvan Focus Blessing": {
        en: ({ p }) =>
            `All allies across the battlefield receive +${p}% magic damage. Stack power 1–5 grants 20/40/60/80/100% of this base value. Only the strongest living source without Break applies.`,
        ru: ({ p }) =>
            `Все союзники на поле получают +${p}% к магическому урону. При силе отряда 1–5 действует 20/40/60/80/100% этого базового значения. Действует только сильнейший живой источник без «Разлома».`,
        zh: ({ p }) =>
            `战场上的所有友军魔法伤害+${p}%。部队强度1–5时分别获得该基础值的20/40/60/80/100%。只有最强的、未处于破势状态的存活来源生效。`,
    },
    "Wolf Trail Blessing": {
        en: ({ p }) =>
            `All allies across the battlefield receive +${p} movement. Stack power 1–5 grants 20/40/60/80/100% of this base value. Only the strongest living source without Break applies.`,
        ru: ({ p }) =>
            `Все союзники на поле получают +${p} к движению. При силе отряда 1–5 действует 20/40/60/80/100% этого базового значения. Действует только сильнейший живой источник без «Разлома».`,
        zh: ({ p }) =>
            `战场上的所有友军移动力+${p}。部队强度1–5时分别获得该基础值的20/40/60/80/100%。只有最强的、未处于破势状态的存活来源生效。`,
    },
    "Made of Fire": {
        en: () =>
            "On the FIRE PIT map this creature may cross and stand in the central lava (other walkers can't enter it; other flyers can fly over it but can't end a move there, and gain nothing from it). Any move whose path touches lava — starting in it, crossing it or ending in it — gives Made of Fire for 2 laps: +10% max health, attack, armor, movement, initiative, shot range and magic resistance, and its abilities work at 110% of their power. It isn't refreshed while active, standing still in lava does nothing, and the pool dries into normal ground at the start of lap 10 (earlier when stalled laps add extra rings).",
        ru: () =>
            "На карте «ОГНЕННАЯ ЯМА» это существо может проходить по центральной лаве и стоять в ней (остальные наземные отряды войти в неё не могут; остальные летающие могут пролететь над ней, но не могут закончить в ней перемещение и ничего от неё не получают). Любое перемещение, путь которого касается лавы, — начинается в ней, пересекает её или заканчивается в ней — даёт «Сотканный из огня» на 2 круга: +10% к максимальному здоровью, атаке, броне, движению, инициативе, дальности выстрела и сопротивлению магии, а способности работают на 110% силы. Пока эффект действует, он не обновляется, стояние в лаве ничего не даёт, а лавовое озеро застывает в обычную землю в начале 10-го круга (раньше, если затянувшиеся круги добавили кольца сужения).",
        zh: () =>
            "在火坑地图上，此生物可以穿越并停留在中央熔岩中（其他地面单位无法进入；其他飞行单位可以飞越，但不能在其中结束移动，也得不到任何加成）。任何路径接触熔岩的移动——从熔岩出发、穿过熔岩或停在熔岩中——都会获得持续2轮的火焰之躯：最大生命值、攻击、护甲、移动力、先攻、射程和魔法抗性+10%，技能以110%的强度生效。生效期间不会刷新，停在熔岩中不动也没有效果；熔岩池会在第10轮开始时干涸为普通地面（若僵持的轮次触发了额外的缩圈，则会更早）。",
    },
    Madness: {
        en: () =>
            "Immune to Mind abilities and spells — Blindness, Aggr, Boar Saliva, Terrifying and Petrifying Gaze, Courage, Sadness, Misfortune, Rangebane, Cowardice. Its morale is always 0, so it never gets Morale or Dismorale.",
        ru: () =>
            "Невосприимчив к способностям и заклинаниям Разума — «Слепота», «Агр», «Слюна вепря», «Устрашающий» и «Окаменяющий взгляд», «Храбрость», «Печаль», «Невезение», «Погибель стрелков», «Трусость». Его мораль всегда 0, поэтому «Мораль» и «Упадок духа» у него не срабатывают.",
        zh: () =>
            "免疫精神类技能和法术——致盲、激进、野猪唾液、恐惧凝视和石化凝视、勇气、悲伤、厄运、射手克星、怯懦。其士气始终为0，因此永远不会触发「士气」或「士气低落」。",
    },
    "Magic Reflection": {
        en: ({ p, n }) =>
            `Each hostile spell that lands on the dragon has ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck to rebound. The dragon still takes the whole spell. A rebounded damage spell hits the caster for that same percentage of the damage the dragon took, reduced by the caster's own element and magic resistance; a rebounded debuff (a spell, Spit Ball or Hamstring) lands on the caster as well. Magic damage from abilities — Fire Breath, Chain Lightning, Fire Shield, Fireforged Sword — isn't reflected. A Magic Mirror on the dragon doesn't add to it: a damage spell returns Reflection's share when it procs and the Mirror's otherwise, a debuff is copied at the higher of the two chances, and only the Mirror returns ability magic damage.`,
        ru: ({ p, n }) =>
            `Каждое враждебное заклинание, попавшее в дракона, с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи отражается. Дракон всё равно получает заклинание целиком. Отражённое заклинание урона бьёт заклинателя на тот же процент от урона, полученного драконом, с поправкой на стихию и сопротивление магии самого заклинателя; отражённый отрицательный эффект (заклинание, «Плевок» или «Подрезание сухожилий») ложится и на заклинателя. Магический урон способностей — «Огненное дыхание», «Цепная молния», «Огненный щит», «Огнекованый меч» — не отражается. «Магическое зеркало» на драконе с этим не складывается: заклинание урона возвращается в доле «Отражения магии», если оно сработало, а иначе — в доле «Зеркала», отрицательный эффект копируется с большим из двух шансов, а магический урон способностей возвращает только «Зеркало».`,
        zh: ({ p, n }) =>
            `每个落在龙身上的敌方法术，都有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率被反射，每点幸运再加1%。龙仍会承受完整的法术效果。被反射的伤害法术会按龙所受伤害的同一百分比打击施法者，并受施法者自身的元素和魔法抗性削减；被反射的减益（法术、唾液弹或断筋）同样会落到施法者身上。技能造成的魔法伤害——火焰吐息、连锁闪电、火焰护盾、火铸之剑——不会被反射。龙身上的魔镜不会与之叠加：伤害法术在魔法反射触发时按其比例返还，否则按魔镜的比例返还；减益按两者中较高的几率复制；只有魔镜会返还技能造成的魔法伤害。`,
    },
    "Magic Shield": {
        en: ({ p, n }) =>
            `Adds ${n(p / 5)}% magic resistance per stack power (${n(p)}% at full stack, shifted by luck), combined with the unit's own as a separate roll: 15% own + 50% → 57.5%. It lowers magic damage and the chance that debuff spells land — Hamstring and the Vine Throw snare included, which roll against magic resistance too — but does nothing against Stun, Freeze, Paralysis, Blindness or the gazes. Off while Broken.`,
        ru: ({ p, n }) =>
            `Добавляет ${n(p / 5)}% сопротивления магии за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу), которое сочетается с собственным сопротивлением отряда как отдельный бросок: свои 15% + 50% → 57,5%. Снижает магический урон и шанс, что подействуют отрицательные эффекты заклинаний, — включая «Подрезание сухожилий» и путы «Броска лозы», которые тоже проверяются против сопротивления магии, — но не защищает от «Оглушения», «Заморозки», «Паралича», «Слепоты» и взглядов. Под «Разломом» не работает.`,
        zh: ({ p, n }) =>
            `每级部队强度增加${n(p / 5)}%魔法抗性（满编时${n(p)}%，受幸运修正），与单位自身的抗性作为独立判定组合计算：自身15%+50% → 57.5%。它会降低魔法伤害以及减益法术生效的几率——包括同样以魔法抗性判定的断筋和藤蔓投掷的束缚——但对眩晕、冰冻、麻痹、致盲和各类凝视无效。处于破势状态时失效。`,
    },
    Mechanism: {
        en: () =>
            "Immune to Mind abilities and spells and to poison; morale is always 0, so it never gets Morale or Dismorale. It can't be healed or resurrected. Status effects hit it harder: Stun and Freeze chances ×1.5, Paralysis and Shatter Armor 50% stronger. It takes 50% more damage from physical area and line attacks — Area Throw, Large Caliber, Chakram, Lightning Spin, Skewer Strike, Through Shot — which status resistance offsets point for point. With Amulet of Resolve both apply: an Orc's 35% Stun on a Tsar Cannon becomes 35 × 1.5 × 0.75 ≈ 39% (52.5% without the Amulet).",
        ru: () =>
            "Невосприимчив к способностям и заклинаниям Разума и к яду; мораль всегда 0, поэтому «Мораль» и «Упадок духа» у него не срабатывают. Его нельзя лечить и воскрешать. Эффекты Статуса действуют на него сильнее: шанс «Оглушения» и «Заморозки» ×1,5, «Паралич» и «Сокрушение брони» на 50% сильнее. Получает на 50% больше урона от физических атак по площади и по линии — «Бросок по площади», «Крупный калибр», «Чакрам», «Молниеносный вихрь», «Удар насквозь», «Сквозной выстрел», — а сопротивление эффектам Статуса компенсирует это пункт в пункт. С «Амулетом решимости» действуют оба множителя: 35% шанс «Оглушения» у Орка против Царь-пушки становится 35 × 1,5 × 0,75 ≈ 39% (52,5% без амулета).",
        zh: () =>
            "免疫精神类技能和法术，并免疫中毒；士气始终为0，因此永远不会触发「士气」或「士气低落」。无法被治疗或复活。状态效果对其更强：眩晕和冰冻几率×1.5，麻痹和碎甲效果增强50%。受到的物理范围攻击和直线攻击伤害提高50%——范围投掷、大口径、环刃、闪电回旋、贯穿打击、贯穿射击——状态抗性会逐点抵消这部分加成。带有坚毅护符时两者同时生效：兽人对沙皇炮35%的眩晕几率变为35 × 1.5 × 0.75 ≈ 39%（没有护符时为52.5%）。",
    },
    Miner: {
        en: ({ p, n }) =>
            `Each landed melee hit — retaliations included — permanently moves ${n(p / 5)} base armor per stack power (${n(p)} at full stack, ±0.1 per point of luck) from the target to the Troglodyte. The target never drops below 1 base armor, and the Troglodyte gains only what was actually removed.`,
        ru: ({ p, n }) =>
            `Каждое попадание в ближнем бою — включая ответные удары — навсегда переносит ${n(p / 5)} базовой брони за единицу силы отряда (${n(p)} при полной силе, ±0,1 за очко удачи) с цели на Троглодита. Базовая броня цели не опускается ниже 1, а Троглодит получает только то, что реально снято.`,
        zh: ({ p, n }) =>
            `每次命中的近战攻击（包括反击）都会永久从目标身上转移每级部队强度${n(p / 5)}点基础护甲（满编时${n(p)}点，每点幸运±0.1）给穴居人。目标的基础护甲不会低于1，穴居人只获得实际被移除的部分。`,
    },
    "No Melee": {
        en: () =>
            "Has no melee attack and never retaliates against melee attacks. While an enemy stands next to it — so it cannot shoot — it cannot attack at all.",
        ru: () =>
            "Не атакует в ближнем бою и никогда не отвечает на атаки ближнего боя. Пока рядом стоит враг — а значит, стрелять нельзя, — атаковать он не может вообще.",
        zh: () => "没有近战攻击，也永远不会反击近战攻击。当有敌人紧邻它时——因而无法射击——它完全无法攻击。",
    },
    "One in the Field": {
        en: () =>
            "Retaliates against every melee attack it receives, with no once-per-lap limit. The usual blockers (Stun, Blindness, Freeze, Shadow Touch, Terrifying Gaze) still stop a retaliation, and it never answers shots. Every answer rolls the Unicorn's Blindness, so against a Double Punch it answers both strikes unless its first answer blinds the attacker, which cancels the second.",
        ru: () =>
            "Отвечает на каждую полученную атаку в ближнем бою, без ограничения «раз за круг». Обычные запреты («Оглушение», «Слепота», «Заморозка», «Касание тени», «Устрашающий взгляд») по-прежнему мешают ответу, а на выстрелы он никогда не отвечает. Каждый ответ проверяет «Слепоту» Единорога, поэтому против «Двойного удара» он отвечает на оба удара, если только первый ответ не ослепит атакующего — тогда второго удара не будет.",
        zh: () =>
            "对受到的每次近战攻击都会反击，没有每轮一次的限制。常规的反击限制（眩晕、致盲、冰冻、暗影之触、恐惧凝视）依然会阻止反击，且永远不会反击射击。每次反击都会判定独角兽的致盲，因此面对双重重拳时它会对两击都进行反击，除非第一次反击就致盲了攻击者，从而取消第二击。",
    },
    Paralysis: {
        en: ({ p, n }) =>
            `Each landed melee hit, retaliations included, has ${n((p * 2) / 5)}% per stack power (${n(p * 2)}% at full stack), plus 2% per point of luck and lowered by status resistance, to paralyse the target for 1 lap: it can't move, and its weapon hits — attacks, retaliations, shots, second strikes and splash — are cut by ${n(effectPower("Paralysis") / 5)}% per Mantis stack power (${n(effectPower("Paralysis"))}% at full stack, shifted by luck; ×1.5 against Mechanism). Spells and Fire Breath keep full damage. It can still strike adjacent enemies, shoot, cast and retaliate. It doesn't stack or refresh. Might's Abilities power synergy adds its points to the cut: a full Mantis stack cuts 45% at level 1 and 48% at level 2 (level 3 is an all-Might army, with no room for a Nature Mantis) — its chance is already 100%.`,
        ru: ({ p, n }) =>
            `Каждое попадание в ближнем бою, включая ответные удары, с шансом ${n((p * 2) / 5)}% за единицу силы отряда (${n(p * 2)}% при полной силе), плюс 2% за очко удачи и с поправкой на сопротивление эффектам Статуса, парализует цель на 1 круг: она не может двигаться, а её удары оружием — атаки, ответные удары, выстрелы, вторые удары и удары по площади — ослаблены на ${n(effectPower("Paralysis") / 5)}% за единицу силы отряда Богомола (${n(effectPower("Paralysis"))}% при полной силе, с поправкой на удачу; ×1,5 против «Механизма»). Заклинания и «Огненное дыхание» бьют в полную силу. Цель всё ещё может бить соседних врагов, стрелять, применять заклинания и отвечать. Эффект не складывается и не обновляется. Синергия Мощи «Сила способностей» добавляет свои пункты к ослаблению: полный отряд Богомолов ослабляет на 45% при 1 уровне синергии и на 48% при 2 уровне (3 уровень — это армия целиком из Мощи, где Богомолу из Природы нет места), а шанс и так 100%.`,
        zh: ({ p, n }) =>
            `每次命中的近战攻击（包括反击）有每级部队强度${n((p * 2) / 5)}%（满编时${n(p * 2)}%）的几率麻痹目标1轮，每点幸运再加2%，并受状态抗性削减：目标无法移动，其武器攻击——攻击、反击、射击、第二击和溅射——的伤害按螳螂每级部队强度降低${n(effectPower("Paralysis") / 5)}%（满编时${n(effectPower("Paralysis"))}%，受幸运修正；对机械单位×1.5）。法术和火焰吐息保持全额伤害。目标仍可攻击相邻敌人、射击、施法和反击。效果不叠加也不刷新。力量·技能强度羁绊会把其加成点数计入减伤：满编螳螂在羁绊1级时降低45%，2级时降低48%（3级需要全力量阵营的军队，容不下自然阵营的螳螂）——其几率本已是100%。`,
    },
    "Pegasus Light": {
        en: () =>
            `Each landed melee hit, retaliations included, marks the enemy with Pegasus Light for 1 lap (not refreshed while marked). Every unit that lands a hit on a marked enemy gains +${effectPower("Pegasus Light")} morale, plus 1 per point of the Pegasus's luck; units whose morale is locked (Madness, Mechanism, Courage, Sadness, Morale, Dismorale) gain nothing. Stack power doesn't change it.`,
        ru: () =>
            `Каждое попадание в ближнем бою, включая ответные удары, помечает врага «Светом пегаса» на 1 круг (пока метка есть, она не обновляется). Каждый отряд, попавший по помеченному врагу, получает +${effectPower("Pegasus Light")} к морали плюс 1 за каждое очко удачи Пегаса; отряды с зафиксированной моралью («Безумие», «Механизм», «Храбрость», «Печаль», «Мораль», «Упадок духа») ничего не получают. Сила отряда на это не влияет.`,
        zh: () =>
            `每次命中的近战攻击（包括反击）都会为敌人标记天马之光，持续1轮（标记期间不会刷新）。每个命中被标记敌人的单位获得+${effectPower("Pegasus Light")}士气，天马每点幸运再加1；士气被锁定的单位（疯狂、机械、勇气、悲伤、士气、士气低落）不获得任何加成。部队强度不影响此效果。`,
    },
    "Pegasus Might Aura": {
        en: ({ p }) => `Allies within 2 cells, the Pegasus included, get +${p} base attack and +${p} base armor.`,
        ru: ({ p }) =>
            `Союзники в радиусе 2 клеток, включая Пегаса, получают +${p} к базовой атаке и +${p} к базовой броне.`,
        zh: ({ p }) => `2格内的友军（包括天马自身）获得+${p}基础攻击和+${p}基础护甲。`,
    },
    "Penetrating Bite": {
        en: ({ p, n }) =>
            `Each melee hit and retaliation adds flat damage equal to ${n(p / 5)}% per stack power (${n(p)}% at full stack; ±1% per point of luck) of ONE target creature's max health, after armor. It doesn't grow with either stack's size: +${n((200 * p) / 100)} per bite against a 200-health Arachna Queen, only a couple of points against a Fairy.`,
        ru: ({ p, n }) =>
            `Каждый удар и ответный удар в ближнем бою добавляет фиксированный урон, равный ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе; ±1% за очко удачи) от максимального здоровья ОДНОГО существа цели, уже после брони. От размера отрядов он не растёт: +${n((200 * p) / 100)} за укус по Королеве арахн с 200 здоровья и лишь пара очков по Фее.`,
        zh: ({ p, n }) =>
            `每次近战攻击和反击都会额外造成固定伤害，数值为目标「单个」生物最大生命值的每级部队强度${n(p / 5)}%（满编时${n(p)}%；每点幸运±1%），在护甲计算之后结算。它不随双方部队规模增长：对生命值200的蛛魔女王每口+${n((200 * p) / 100)}，对仙子只有寥寥几点。`,
    },
    "Petrifying Gaze": {
        en: ({ p, n }) =>
            `Every landed hit — shots, counter-shots and melee — does two things. First, extra kills: a random ⅔ to all of ${n(p / 5)}% per stack power (${n(p)}% at full stack, ±luck) of that hit's damage becomes whole creatures killed, never the last one. Then a petrify roll kills the front creature: at full stack ${Math.min(35, Math.round(p / 4))}% against level-1 targets, +4% per target level (${Math.min(35, Math.round(p / 4) + 12)}% against level 4); ${Math.round(p / 20)}–${Math.round(p / 20) + 12}% at stack power 1; ranged falloff multiplies the roll by 0.75 per step, and mind resistance lowers it. Madness and Mechanism units are immune to both. Against big lone creatures the petrify roll does the work; against large stacks of small ones the extra kills do. A Flesh Shield Aura doesn't soften it: the gaze is priced from the full hit before the aura takes its share.`,
        ru: ({ p, n }) =>
            `Каждое попадание — выстрелы, ответные выстрелы и ближний бой — делает две вещи. Сначала дополнительные убийства: от случайных ⅔ до всех ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, ±удача) урона этого удара превращаются в целиком убитых существ — кроме последнего существа. Затем бросок окаменения убивает переднее существо: при полной силе ${Math.min(35, Math.round(p / 4))}% против целей 1 уровня, +4% за каждый уровень цели (${Math.min(35, Math.round(p / 4) + 12)}% против 4 уровня); ${Math.round(p / 20)}–${Math.round(p / 20) + 12}% при силе отряда 1; штраф дальности умножает шанс на 0,75 за ступень, а сопротивление эффектам Разума его снижает. Отряды с «Безумием» и «Механизмом» невосприимчивы к обоим. Против крупных одиночек работает окаменение, против больших отрядов мелких существ — дополнительные убийства. «Аура щита из плоти» его не смягчает: взгляд считается от полного удара до того, как аура заберёт свою долю.`,
        zh: ({ p, n }) =>
            `每次命中——射击、反击射击和近战——都会产生两种效果。首先是额外击杀：该次攻击伤害的每级部队强度${n(p / 5)}%（满编时${n(p)}%，随幸运增减）中，随机⅔至全部会转化为整只被击杀的生物，但绝不会杀死最后一只。随后进行石化判定，杀死最前方的生物：满编时对1级目标为${Math.min(35, Math.round(p / 4))}%，目标每高一级+4%（对4级目标为${Math.min(35, Math.round(p / 4) + 12)}%）；部队强度1时为${Math.round(p / 20)}–${Math.round(p / 20) + 12}%；远程距离衰减每一档使几率×0.75，精神抗性也会降低几率。拥有疯狂或机械的单位对两种效果均免疫。对付体型庞大的单个生物主要靠石化判定；对付由大量小型生物组成的部队主要靠额外击杀。血肉之盾光环无法削弱它：凝视按光环分走份额之前的完整攻击计算。`,
    },
    "Piercing Spear": {
        en: ({ p, n }) =>
            `Ignores ${n(p / 5)}% of the target's armor per stack power (${n(p)}% at full stack, shifted by luck) on every attack, shot and retaliation. Damage is divided by armor, so at full stack this roughly doubles damage against any target.`,
        ru: ({ p, n }) =>
            `Игнорирует ${n(p / 5)}% брони цели за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу) в каждой атаке, выстреле и ответном ударе. Урон делится на броню, поэтому при полной силе это примерно удваивает урон по любой цели.`,
        zh: ({ p, n }) =>
            `每次攻击、射击和反击都会按每级部队强度无视目标${n(p / 5)}%的护甲（满编时${n(p)}%，受幸运修正）。伤害要除以护甲，因此满编时对任何目标的伤害大约翻倍。`,
    },
    "Predatory Assimilation": {
        en: ({ p, n }) =>
            `Each landed direct hit — a melee attack, retaliation, shot or counter-shot, not a second blow and not a unit the hit only splashes, pierces or skewers — has ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck to take one random ability from the target that the Queen doesn't already have. The target loses it for the rest of the fight and the Queen uses it — with its aura and any remaining spell charges. The same hit poisons the target for 25% of the damage dealt (±1% per point of the attacker's luck), dealt again at the start of each of the victim's turns for the rest of the fight. The poison is not an aura, so allies nearby do not poison with it, and it stacks with Venom Cloud either way. Broken units can neither steal nor poison, and a stolen copy does both for whoever holds it.`,
        ru: ({ p, n }) =>
            `Каждое прямое попадание — атака или ответный удар в ближнем бою, выстрел или ответный выстрел, но не второй удар и не отряд, который удар лишь задел по площади, пробил насквозь или нанизал, — с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи забирает у цели одну случайную способность, которой у Королевы ещё нет. Цель теряет её до конца боя, а Королева пользуется ею — вместе с аурой и оставшимися зарядами заклинаний. Тот же удар отравляет цель на 25% нанесённого урона (±1% за очко удачи атакующего), и этот урон повторяется в начале каждого хода жертвы до конца боя. Яд — не аура, поэтому стоящие рядом союзники им не отравляют, и он складывается с «Ядовитым облаком» в любом сочетании. Отряды под «Разломом» не могут ни красть, ни отравлять, а украденная копия делает и то и другое для того, кто ею владеет.`,
        zh: ({ p, n }) =>
            `每次命中的直接攻击——近战攻击、反击、射击或反击射击，不包括第二击，也不包括仅被溅射、穿透或贯穿波及的单位——都有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率从目标身上夺取一个女王尚未拥有的随机技能，每点幸运再加1%。目标在本场战斗剩余时间内失去该技能，而女王可以使用它——连同其光环和剩余的法术次数。同一次攻击还会使目标中毒，毒伤为所造成伤害的25%（攻击者每点幸运±1%），在战斗剩余时间内于受害者每个回合开始时再次造成。此毒不属于光环，因此附近的友军不会借此施毒，且无论先后都可与毒云叠加。处于破势状态的单位既不能夺取也不能施毒，而被夺走的副本对持有者同样具备这两种效果。`,
    },
    "Rallying Volley Blessing": {
        en: ({ p }) =>
            `Once per fight, every allied ranged unit gets +${p} shots at any distance. This flat bonus is unaffected by stack power or Might's Aura Range synergy. Multiple carriers do not stack it, and spent shots aren't refilled.`,
        ru: ({ p }) =>
            `Раз за бой каждый союзный стрелок получает +${p} к выстрелам на любом расстоянии. Этот фиксированный бонус не зависит от силы отряда и синергии Мощи «Радиус аур». Несколько носителей его не складывают, а потраченные выстрелы не восполняются.`,
        zh: ({ p }) =>
            `每场战斗一次，所有友方远程单位无论距离远近都获得+${p}射击次数。这一固定加成不受部队强度或力量·光环范围羁绊影响。多个持有者不会叠加，已消耗的射击次数也不会补充。`,
    },
    "Range Null Field Aura": {
        en: () =>
            "Enemy shooters within 2 cells of the Griffin (more with Might's Aura Range synergy) can neither shoot nor return fire.",
        ru: () =>
            "Вражеские стрелки в радиусе 2 клеток от Грифона (больше с синергией Мощи «Радиус аур») не могут ни стрелять, ни отвечать выстрелом.",
        zh: () => "狮鹫2格内（有力量·光环范围羁绊时范围更大）的敌方射手既无法射击，也无法还击。",
    },
    "Rapid Charge": {
        en: ({ p, n }) =>
            `The melee attack deals +${n(p / 5)}% damage per stack power (+${n(p)}% at full stack; ±1% per point of luck) for every cell of the charge, counting the cell it started from: at full stack a 2-cell move and strike is +${n(p * 3)}%, and a strike without moving +${n(p)}%. It never goes below ×1 and doesn't apply to retaliation.`,
        ru: ({ p, n }) =>
            `Атака в ближнем бою наносит +${n(p / 5)}% урона за единицу силы отряда (+${n(p)}% при полной силе; ±1% за очко удачи) за каждую клетку разбега, считая стартовую: при полной силе ход на 2 клетки и удар — это +${n(p * 3)}%, удар без перемещения — +${n(p)}%. Множитель не бывает меньше ×1 и не действует на ответные удары.`,
        zh: ({ p, n }) =>
            `近战攻击时，冲锋经过的每一格（包括出发格）都使伤害按每级部队强度+${n(p / 5)}%（满编时+${n(p)}%；每点幸运±1%）：满编时移动2格后攻击为+${n(p * 3)}%，原地攻击为+${n(p)}%。倍率永远不低于×1，且不适用于反击。`,
    },
    Resurrection: {
        en: () =>
            "One use per fight, whichever comes first. (1) When the Angel stack is wiped out in combat, by Fire Wall or by the first Armageddon wave, half the fallen Angels (rounded down, at least 1) return at full health with all effects removed — not while Broken, and not after a death to poison, narrowing or a later Armageddon wave. (2) Cast on any allied stack with losses, itself included — never a Mechanism unit such as the Tsar Cannon — it restores health worth 1.5× the Angel stack's total max health (×1.25 on Morale, ×0.8 on Dismorale): the wounded creature first, then the dead, never more than died. Casting it gives up the self-resurrection. A stack that comes back isn't wiped out, so an enemy Infest gets nothing from it.",
        ru: () =>
            "Одно использование за бой — что случится раньше. (1) Когда отряд Ангелов уничтожен в бою, «Огненной стеной» или первой волной Армагеддона, половина павших Ангелов (с округлением вниз, минимум 1) возвращается с полным здоровьем и без эффектов — но не под «Разломом» и не после гибели от яда, сужения поля или более поздних волн Армагеддона. (2) Применённое к любому союзному отряду с потерями, включая сам отряд Ангелов, — но никогда к отряду с «Механизмом» вроде Царь-пушки — «Воскрешение» восстанавливает здоровье в размере 1,5× суммарного максимального здоровья отряда Ангелов (×1,25 при «Морали», ×0,8 при «Упадке духа»): сначала раненое существо, затем погибших, но не больше, чем погибло. Применение отменяет самовоскрешение. Вернувшийся отряд не считается уничтоженным, поэтому вражеское «Заражение» ничего с него не получает.",
        zh: () =>
            "每场战斗只能使用一次，以先发生者为准。（1）当天使部队在战斗中、被火墙或被末日审判的第一波消灭时，阵亡天使的一半（向下取整，至少1个）会以满生命值复活，并清除所有效果——处于破势状态时不会触发，因中毒、战场收缩或之后的末日审判浪潮而阵亡时也不会触发。（2）对任意有损失的友方部队（包括自身）施放——但绝不能对沙皇炮等机械单位施放——恢复相当于天使部队最大生命值总和1.5倍的生命值（士气时×1.25，士气低落时×0.8）：先治疗受伤的生物，再复活阵亡者，复活数量不超过阵亡数量。施放后即放弃自我复活。复活归来的部队不算被消灭，因此敌方的侵染无法从中获益。",
    },
    "Shadow Touch": {
        en: () =>
            "Its attacks are never answered: the target can't retaliate — unless it is Broken, which switches this off for 2 laps.",
        ru: () =>
            "На его атаки никогда не отвечают: цель не может нанести ответный удар — если только сам он не под «Разломом», который отключает это на 2 круга.",
        zh: () => "其攻击永远不会遭到反击：目标无法反击——除非它自身处于破势状态，破势会使此技能失效2轮。",
    },
    "Sharpened Weapons Blessing": {
        en: ({ p, n }) =>
            `Allied non-ranged units — melee and magic, the Crusader included — anywhere on the battlefield get +${n(p / 5)}% base attack per stack power (+${n(p)}% at full stack; ±1% per point of the Crusader's luck). Might's Abilities power adds its full bonus; Aura Range has no effect. The strongest living, unbroken source applies, and several Crusaders don't stack.`,
        ru: ({ p, n }) =>
            `Союзные отряды без дальней атаки — ближнего боя и магические, включая Крестоносца, — на всём поле боя получают +${n(p / 5)}% к базовой атаке за единицу силы отряда (+${n(p)}% при полной силе; ±1% за очко удачи Крестоносца). Синергия Мощи «Сила способностей» прибавляется целиком; «Радиус аур» не влияет. Действует сильнейший живой источник без «Разлома»; несколько Крестоносцев не складываются.`,
        zh: ({ p, n }) =>
            `战场上任意位置的非远程友方单位——近战和魔法单位，包括十字军自身——基础攻击按每级部队强度+${n(p / 5)}%（满编时+${n(p)}%；十字军每点幸运±1%）。力量·技能强度羁绊的加成全额计入；光环范围无效。只有最强的、存活且未处于破势状态的来源生效，多个十字军不叠加。`,
    },
    "Shatter Armor": {
        en: ({ p, n }) =>
            `Each landed melee attack (not retaliation) lowers the target's armor by ${n(p / 5)} per stack power (${n(p)} at full stack; ±1 per 10 luck; ×1.5 against Mechanism), with no resist roll. Hits add up, and each new hit resets the total to last 3 laps. Armor never drops below 1, and the lower armor helps every ally that hits that target.`,
        ru: ({ p, n }) =>
            `Каждая попавшая атака в ближнем бою (не ответный удар) снижает броню цели на ${n(p / 5)} за единицу силы отряда (${n(p)} при полной силе; ±1 за 10 удачи; ×1,5 против «Механизма»), без броска сопротивления. Попадания складываются, и каждое новое заново выставляет сумме срок в 3 круга. Броня не опускается ниже 1, а сниженная броня помогает каждому союзнику, бьющему эту цель.`,
        zh: ({ p, n }) =>
            `每次命中的近战攻击（反击不算）都会使目标护甲按每级部队强度降低${n(p / 5)}（满编时${n(p)}；每10点幸运±1；对机械单位×1.5），无抗性判定。多次命中可累加，每次新的命中都会将累计效果的持续时间重置为3轮。护甲不会低于1，降低的护甲对每个攻击该目标的友军都有利。`,
    },
    "Skewer Strike": {
        en: ({ p, n }) =>
            `When it strikes a one-cell target, the thrust carries on to the cell directly behind it — even if the main blow misses — and strikes the enemy standing there (of any size) with a separate hit — its own dodge roll — for ${n(p / 5)}% per stack power (${n(p)}% at full stack), and the attacker's on-hit effects apply to it too. It never pierces past larger targets and never hits allies. It works on retaliation as well.`,
        ru: ({ p, n }) =>
            `Когда отряд бьёт цель размером в одну клетку, удар проходит дальше, в клетку прямо за ней, — даже если основной удар промахнулся — и отдельным попаданием, со своим броском уклонения, бьёт стоящего там врага (любого размера) на ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе), и эффекты удара атакующего действуют и на него. Сквозь цели крупнее одной клетки не проходит и союзников не задевает. Работает и при ответном ударе.`,
        zh: ({ p, n }) =>
            `攻击占1格的目标时，刺击会延伸到其正后方的格子——即使主攻击未命中——并以一次独立的命中（单独闪避判定）打击站在那里的敌人（任意体型），伤害为每级部队强度${n(p / 5)}%（满编时${n(p)}%），攻击者的命中附带效果也同样作用于它。不会穿透更大的目标，也绝不会伤及友军。反击时同样生效。`,
    },
    "Sky Runner": {
        en: ({ p, n }) => `+${n(p / 5)} movement per stack power (+${n(p)} at full stack; ±1 at ±10 luck).`,
        ru: ({ p, n }) =>
            `+${n(p / 5)} к движению за единицу силы отряда (+${n(p)} при полной силе; ±1 при удаче ±10).`,
        zh: ({ p, n }) => `每级部队强度+${n(p / 5)}移动力（满编时+${n(p)}；幸运±10时±1）。`,
    },
    "Small Specie": {
        en: ({ p, n }) =>
            `Physical attacks from level 4 creatures — the 2x2 giants — miss this unit ${n(p / 5)}% of the time per stack power (${n(p)}% at full stack; ±1% per point of the Fairy's luck) — melee, retaliation, shots and every splash or pierce hit. Smaller attackers, 2x1/1x2 rectangles included, are not dodged at all. It rolls separately from other dodge chances, so miss chances multiply: a Behemoth under a full Boar Saliva (30%) swinging at a full Fairy stack misses 1 − 0.7 × 0.5 = 65% of the time.`,
        ru: ({ p, n }) =>
            `Физические атаки существ 4 уровня — гигантов 2×2 — промахиваются по этому отряду в ${n(p / 5)}% случаев за единицу силы отряда (${n(p)}% при полной силе; ±1% за очко удачи Феи) — ближний бой, ответные удары, выстрелы и каждое попадание по площади или насквозь. От атакующих поменьше, включая прямоугольники 2×1/1×2, уклонения нет вовсе. Бросок отдельный от других шансов уклонения, поэтому шансы промаха перемножаются: Бегемот под полной «Слюной вепря» (30%), бьющий полный отряд Фей, промахивается в 1 − 0,7 × 0,5 = 65% случаев.`,
        zh: ({ p, n }) =>
            `4级生物（即2×2的巨型单位）的物理攻击对此单位有每级部队强度${n(p / 5)}%的几率落空（满编时${n(p)}%；仙子每点幸运±1%）——包括近战、反击、射击以及每次溅射或穿透命中。体型更小的攻击者（包括2×1/1×2的长方形单位）完全不会被闪避。此判定与其他闪避几率分开进行，因此落空几率相乘：受满额野猪唾液（30%）影响的比蒙巨兽攻击满编仙子部队时，落空率为1 − 0.7 × 0.5 = 65%。`,
    },
    Sniper: {
        en: () =>
            "Its shots ignore range falloff entirely — full damage at any distance — though a shot that passes through Smoke is still halved.",
        ru: () =>
            "Его выстрелы полностью игнорируют штраф дальности — полный урон на любом расстоянии, — но выстрел сквозь «Дым» всё равно наносит половину урона.",
        zh: () => "其射击完全无视距离衰减——任何距离都造成全额伤害——但穿过烟雾的射击仍会减半。",
    },
    "Spit Ball": {
        en: ({ p, n }) =>
            `After each landed shot, counter-shot or second shot, every listed debuff the target doesn't have rolls separately at ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck; Rangebane is tried only against shooters. Each success must still pass the target's magic resistance, and Sadness, Rangebane and Cowardice (Mind) never land on Madness or Mechanism units. Curse, Sadness, Quagmire (−25% movement), Weakening Beam (−24% base armor) and Weakness (−30% base attack) last 3 laps; Rangebane and Cowardice 1 lap. Magic Mirror or Magic Reflection can bounce a debuff back onto the Beholder, and Absorb Penalties can take it.`,
        ru: ({ p, n }) =>
            `После каждого попавшего выстрела, ответного или второго выстрела каждый отрицательный эффект из списка, которого у цели нет, проверяется отдельно с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи; «Погибель стрелков» пробуется только против стрелков. Каждый успех ещё должен пройти сопротивление магии цели, а «Печаль», «Погибель стрелков» и «Трусость» (Разум) никогда не действуют на отряды с «Безумием» и «Механизмом». «Проклятие», «Печаль», «Трясина» (−25% движения), «Ослабляющий луч» (−24% базовой брони) и «Слабость» (−30% базовой атаки) длятся 3 круга; «Погибель стрелков» и «Трусость» — 1 круг. «Магическое зеркало» или «Отражение магии» могут вернуть эффект на Созерцателя, а «Поглощение штрафов» — забрать его.`,
        zh: ({ p, n }) =>
            `每次射击、反击射击或第二次射击命中后，列表中目标尚未拥有的每个减益都会以每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率分别判定，每点幸运再加1%；射手克星只对射手判定。每次成功后仍需通过目标的魔法抗性判定，且悲伤、射手克星和怯懦（精神）永远不会作用于拥有疯狂或机械的单位。诅咒、悲伤、泥沼（移动力−25%）、衰弱射线（基础护甲−24%）和虚弱（基础攻击−30%）持续3轮；射手克星和怯懦持续1轮。魔镜或魔法反射可以把减益反弹回眼魔身上，吸收惩罚也可以将其接走。`,
    },
    Stun: {
        en: ({ p, n }) =>
            `Every landed hit — attack, retaliation, shot, counter-shot or second strike — has ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck, ×1.5 against Mechanism and lowered by status resistance, to stun: the target skips its next turn and can't retaliate until then. An active stun is never extended. In melee the target has already retaliated against the stunning blow.`,
        ru: ({ p, n }) =>
            `Каждое попадание — атака, ответный удар, выстрел, ответный выстрел или второй удар — с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи, ×1,5 против «Механизма» и с поправкой на сопротивление эффектам Статуса, оглушает: цель пропускает следующий ход и до него не может отвечать. Действующее оглушение не продлевается. В ближнем бою цель уже успела ответить на оглушающий удар.`,
        zh: ({ p, n }) =>
            `每次命中——攻击、反击、射击、反击射击或第二击——都有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率眩晕目标，每点幸运再加1%，对机械单位×1.5，并受状态抗性削减：目标跳过下一个回合，在此之前也无法反击。生效中的眩晕不会被延长。近战中，目标在被眩晕之前已对这一击完成反击。`,
    },
    "Sylvan Focus Aura": {
        en: ({ p }) =>
            `Allies within 2 cells of the Satyr, itself included, deal +${p}% magic damage, ±1% per point of the Satyr's luck (never below 0); stack size doesn't change it. It adds to Empower, the augment and the Mage's rings as one sum and raises spells, Fire Breath, Fire Shield, Chain Lightning and Fire Wall. Fireforged Sword is not raised. Several Satyrs don't stack.`,
        ru: ({ p }) =>
            `Союзники в радиусе 2 клеток от Сатира, включая его самого, наносят на ${p}% больше магического урона, ±1% за очко удачи Сатира (не ниже 0); от размера отряда не зависит. Складывается в одну сумму с «Усилением чар», «Усилением магии», «Кольцом мага» и «Кольцом архимага» и усиливает заклинания, «Огненное дыхание», «Огненный щит», «Цепную молнию» и «Огненную стену». «Огнекованый меч» не усиливается. Несколько Сатиров не складываются.`,
        zh: ({ p }) =>
            `半羊人2格内的友军（包括其自身）魔法伤害+${p}%，半羊人每点幸运±1%（不低于0）；不受部队规模影响。它与赋能、赋能强化、法师之戒和大法师之戒合并为一个总和，提高法术、火焰吐息、火焰护盾、连锁闪电和火墙的伤害。火铸之剑不受加成。多个半羊人不叠加。`,
    },
    "Terrifying Gaze": {
        en: ({ p, n }) =>
            `Each of the Manticore's own landed melee attacks (not retaliations) has ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck, lowered by mind resistance, to frighten the target for 1 lap: it can't attack, shoot at or retaliate against this Manticore — a frightened Hydra's Lightning Spin passes it over too — but may attack anyone else, and spells aren't blocked. The target still retaliates against the frightening blow. Madness and Mechanism units are immune.`,
        ru: ({ p, n }) =>
            `Каждая собственная попавшая атака Мантикоры в ближнем бою (не ответный удар) с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи, уменьшенным сопротивлением эффектам Разума, пугает цель на 1 круг: она не может атаковать эту Мантикору, стрелять в неё и отвечать ей — «Молниеносный вихрь» напуганной Гидры её тоже обходит, — но может бить любого другого, а заклинания не запрещены. На сам пугающий удар цель всё равно отвечает. Отряды с «Безумием» и «Механизмом» невосприимчивы.`,
        zh: ({ p, n }) =>
            `蝎狮自身每次命中的近战攻击（反击不算）都有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率使目标陷入恐惧，每点幸运再加1%，持续1轮，并受精神抗性削减：目标无法攻击、射击或反击这只蝎狮——陷入恐惧的九头蛇的闪电回旋也会绕过它——但可以攻击其他任何单位，施法也不受限制。目标仍会对造成恐惧的那一击进行反击。拥有疯狂或机械的单位免疫。`,
    },
    "Through Shot": {
        en: ({ p }) =>
            `The shot flies on to the edge of the board and hits every enemy on the line — allies are passed over unharmed — each for (${p} + luck)% of a normal hit, not scaled by stack power, with its own dodge roll and distance falloff; everything past a Smoke cloud is halved. The mountain stops it, and so does an Angel's Arrows Wingshield. Its shots are never answered, and the Tsar Cannon never returns fire.`,
        ru: ({ p }) =>
            `Выстрел летит до края поля и поражает каждого врага на линии — союзников пролетает, не раня, — каждого на (${p} + удача)% обычного удара, без масштабирования силой отряда, со своим броском уклонения и своим штрафом дальности; всё за облаком «Дыма» получает половину урона. Гора его останавливает, как и «Благословение крылатого щита от стрел» Ангела. На его выстрелы никогда не отвечают, и сама Царь-пушка никогда не отвечает выстрелом.`,
        zh: ({ p }) =>
            `射击会一直飞到战场边缘，命中直线上的每个敌人——友军会被安然越过——每个敌人承受普通攻击（${p}+幸运）%的伤害，不受部队强度影响，并各自进行闪避判定和距离衰减计算；烟雾之后的所有目标伤害减半。山体会挡住它，天使的箭矢翼盾祝福也会。其射击永远不会遭到反击，沙皇炮自身也永远不会还击。`,
    },
    "Tie up the Horses Blessing": {
        en: ({ p, n }) =>
            `While Champion is alive and not Broken, every allied non-flying unit anywhere on the battlefield, including Champion, gains ${[1, 2, 3, 4, 5].map((tier) => n((p * tier) / 5)).join("/")} movement at stack power 1–5, multiplied by (1 + Champion's luck / 100). At +10 luck the full-stack bonus is +${n(p * 1.1)}. Recipient luck and Aura Range do not change it. Same-name blessings use the strongest source; Wolf Trail is a separate bonus.`,
        ru: ({ p, n }) =>
            `Пока Чемпион жив и на нём нет «Разлома», все союзные нелетающие отряды на поле, включая Чемпиона, получают ${[1, 2, 3, 4, 5].map((tier) => n((p * tier) / 5)).join("/")} к движению при силе отряда 1–5, умноженные на (1 + удача Чемпиона / 100). При удаче +10 полный отряд даёт +${n(p * 1.1)}. Удача получателя и «Радиус аур» бонус не меняют. Из одноимённых благословений действует сильнейшее; «Волчья тропа» прибавляется отдельно.`,
        zh: ({ p, n }) =>
            `只要冠军存活且未处于破势状态，战场上任意位置的友方非飞行单位（包括冠军自身）在部队强度1–5时获得${[1, 2, 3, 4, 5].map((tier) => n((p * tier) / 5)).join("/")}移动力，再乘以（1+冠军的幸运/100）。幸运+10时，满编加成为+${n(p * 1.1)}。受益者的幸运和光环范围不影响此加成。同名祝福取最强来源；狼迹是另算的加成。`,
    },
    "Time Denial": {
        en: () =>
            "While a stack with Time Denial is alive and not Broken, no unit on either side can wait on the Hourglass.",
        ru: () =>
            "Пока жив отряд с «Отрицанием времени» и на нём нет «Разлома», ни один отряд обеих сторон не может отложить ход.",
        zh: () => "只要拥有时光拒止的部队存活且未处于破势状态，双方的任何单位都无法通过沙漏等待。",
    },
    "Tome of Elements": {
        en: () =>
            "Spell book: Whirlpool ×1 (stack power 3+), Lightning Strike ×4, Ring of Fire ×2 (stack power 4+) and Meteor Shower ×1 (full stack, stack power 5 — measured against the strongest stack on the board, so an enemy stack grown by Life's Supply synergy at level 3 can take it away) per fight. It can't cast while Broken; if the tome is stolen, its remaining charges go with it.",
        ru: () =>
            "Книга заклинаний: «Водоворот» ×1 (сила отряда 3+), «Удар молнии» ×4, «Огненное кольцо» ×2 (сила отряда 4+) и «Метеоритный дождь» ×1 (полная сила отряда, 5 — она считается относительно сильнейшего отряда на поле, так что вражеский отряд, выросший благодаря синергии Жизни «Запас» 3 уровня, может её отнять) на бой. Под «Разломом» колдовать нельзя; если книгу украдут, оставшиеся заряды уходят вместе с ней.",
        zh: () =>
            "法术书：每场战斗可施放漩涡×1（部队强度3+）、雷击×4、火焰之环×2（部队强度4+）和流星雨×1（需满编，即部队强度5——以战场上最强的部队为基准，因此敌方部队若借生命·兵力3级羁绊扩编，就可能让你失去这一条件）。处于破势状态时无法施法；若典籍被夺走，剩余次数也随之转移。",
    },
    "Tome of Might": {
        en: () =>
            "Spell book: Riot ×2, Magic Mirror ×2, Mass Riot ×1 and Mass Magic Mirror ×1 per fight; the Mass versions need stack power 4+.",
        ru: () =>
            "Книга заклинаний: «Буйство» ×2, «Магическое зеркало» ×2, «Массовое буйство» ×1 и «Массовое магическое зеркало» ×1 на бой; для массовых версий нужна сила отряда 4+.",
        zh: () => "法术书：每场战斗可施放暴乱×2、魔镜×2、群体暴乱×1和群体魔镜×1；群体版本需要部队强度4+。",
    },
    "Triumphant Roar": {
        en: () =>
            "For each enemy stack this unit destroys, every surviving allied stack, including the attacker, gains +1 Attack for the rest of the fight. A splash that destroys two stacks grants +2. The buff icon shows the total.",
        ru: () =>
            "За каждый вражеский отряд, уничтоженный этим отрядом, все выжившие союзные отряды, включая самого атакующего, получают +1 к атаке до конца боя. Если удар по площади уничтожил два отряда, бонус составит +2. Значок эффекта показывает суммарный бонус.",
        zh: () =>
            "此单位每消灭一支敌方部队，所有存活的友方部队（包括攻击者自身）在战斗剩余时间内获得+1攻击。一次溅射消灭两支部队时获得+2。增益图标会显示总加成。",
    },
    "Unyielding Power": {
        en: () =>
            "Every lap from the first the Behemoth gains +1 movement, +2 base attack, +5 max health and +5 current health, for the rest of the fight. A lap spent under Break gives nothing (that gain is lost), and while Broken the extra max health is gone, so current health is cut down to fit.",
        ru: () =>
            "Каждый круг, начиная с первого, Бегемот получает +1 к движению, +2 к базовой атаке, +5 к максимальному и +5 к текущему здоровью — до конца боя. Круг под «Разломом» ничего не даёт (эта прибавка теряется), а пока действует «Разлом», добавленное максимальное здоровье пропадает, и текущее урезается до нового предела.",
        zh: () =>
            "从第1轮起，比蒙巨兽每轮获得+1移动力、+2基础攻击、+5最大生命值和+5当前生命值，持续至战斗结束。处于破势状态的那一轮没有收益（该轮加成作废），且破势期间额外的最大生命值会消失，当前生命值也会被削减以适应新的上限。",
    },
    "Venom Cloud Aura": {
        en: ({ p }) =>
            `Allies within 2 cells of the Wyvern, itself included, poison whatever they damage — attacks, retaliations, shots, second hits, pierced and skewered units: ${p}% of the damage dealt (±1% per point of the hitter's luck) is dealt again at the start of each of the victim's turns for the rest of the fight, ignoring armor and magic resistance. Poisoning an already poisoned unit adds half the new poison to its tick (or lifts the tick to the new value if that is higher): a 40 tick hit by a 30 poison becomes 40 + 15 = 55, by a 100 poison 100. Mechanism units are immune, and two poison auras don't stack. Arachna Queen's Predatory Assimilation poisons its own landed hits for 25% and stacks with this cloud.`,
        ru: ({ p }) =>
            `Союзники в радиусе 2 клеток от Виверны, включая её саму, отравляют всех, кому наносят урон, — атаками, ответными ударами, выстрелами и вторыми ударами, а также пробитые насквозь и нанизанные цели: ${p}% нанесённого урона (±1% за очко удачи ударившего) повторяется в начале каждого хода жертвы до конца боя, без учёта брони и сопротивления магии. Отравление уже отравленного отряда добавляет к его урону от яда за ход половину нового яда (или поднимает его до нового значения, если оно больше): яд 40 за ход после нового яда 30 становится 40 + 15 = 55, после яда 100 — 100. Отряды с «Механизмом» невосприимчивы, а две ядовитые ауры не складываются. «Хищная ассимиляция» Королевы арахн отравляет её собственные попадания на 25% и складывается с этим облаком.`,
        zh: ({ p }) =>
            `双足飞龙2格内的友军（包括其自身）会使受到其伤害的目标中毒——攻击、反击、射击、第二击，以及被穿透和贯穿的单位：所造成伤害的${p}%（攻击者每点幸运±1%）会在战斗剩余时间内于受害者每个回合开始时再次造成，无视护甲和魔法抗性。对已中毒的单位再次施毒时，会把新毒的一半加到每回合毒伤上（若新毒更高，则把每回合毒伤提升至新值）：每回合40的毒伤遭到30的毒时变为40 + 15 = 55，遭到100的毒时变为100。机械单位免疫，两个毒性光环不叠加。蛛魔女王的掠食同化会使其自身命中的攻击附带25%的毒，并可与此毒云叠加。`,
    },
    "Vine Throw": {
        en: ({ p, n }) =>
            `Once per fight, at Trent stack power 3+: throws a vine at any enemy that no other creature screens — no range limit, terrain doesn't block — unless it has 100% magic resistance or is already snared. Every cell along the throw is vined for 3 laps (not the Trent's own cell, the mountain or holes), and any non-flying creature from either side — except the Trent itself — pays 1 extra step to enter a vined cell. The struck enemy loses ${n(p)} movement (never below 1) for 3 laps unless its magic resistance saves it; an enemy that ends a move on the vine — walking in to strike included — gets the same snare with no save. The vine never snares the Trent's own side.`,
        ru: ({ p, n }) =>
            `Раз за бой при силе отряда Трента 3+: бросает лозу в любого врага, которого не заслоняет другое существо, — без ограничения дальности, местность не мешает, — если у него нет 100% сопротивления магии и он ещё не опутан. Каждая клетка на пути броска покрывается лозой на 3 круга (кроме клетки самого Трента, горы и провалов), и любое нелетающее существо любой стороны — кроме самого Трента — тратит 1 лишний шаг на вход в клетку с лозой. Поражённый враг теряет ${n(p)} движения (не ниже 1) на 3 круга, если его не спасёт сопротивление магии; враг, закончивший перемещение на лозе, — в том числе подходя для удара, — опутывается так же, и сопротивление магии его уже не спасает. Сторону Трента лоза не опутывает никогда.`,
        zh: ({ p, n }) =>
            `每场战斗一次，树人部队强度3+时：向任意一个未被其他生物遮挡的敌人投出藤蔓——不限距离，地形也不会阻挡——除非目标拥有100%魔法抗性或已被束缚。投掷路径上的每一格都会长满藤蔓，持续3轮（树人自身所在格、山体和坑洞除外），双方的任何非飞行生物（树人自身除外）进入藤蔓格都需额外消耗1步。被击中的敌人在3轮内失去${n(p)}移动力（不低于1），除非其魔法抗性将其抵消；在藤蔓上结束移动的敌人——包括走过来发动攻击的——会受到同样的束缚，且无法抵抗。藤蔓永远不会束缚树人一方的单位。`,
    },
    "War Anger Aura": {
        en: ({ p, n }) =>
            `For each enemy stack within 2 cells of the cell the Valkyrie strikes from, she gets +${n(p / 5)}% of her base attack per stack power (+${n(p)}% at full stack; ±1% per point of luck). Her retaliations keep the count from before the attacker moved, so an enemy that walks in from farther away isn't counted for the answer. Off while Broken.`,
        ru: ({ p, n }) =>
            `За каждый вражеский отряд в радиусе 2 клеток от клетки, с которой Валькирия бьёт, она получает +${n(p / 5)}% базовой атаки за единицу силы отряда (+${n(p)}% при полной силе; ±1% за очко удачи). В ответных ударах она сохраняет подсчёт, сделанный до того, как атакующий подошёл, поэтому враг, пришедший издалека, в ответе не учитывается. Под «Разломом» не работает.`,
        zh: ({ p, n }) =>
            `女武神发动攻击时所在格的2格范围内每有一支敌方部队，她就获得基础攻击的每级部队强度+${n(p / 5)}%（满编时+${n(p)}%；每点幸运±1%）。反击时沿用攻击者移动前的计数，因此从更远处走过来的敌人不计入这次反击。处于破势状态时失效。`,
    },
    Wardguard: {
        en: ({ p, n }) =>
            `Adds ${n(p / 5)}% magic resistance per stack power (${n(p)}% at full stack, shifted by luck), combined with the unit's own as a separate roll. It lowers magic damage and the chance that debuff spells land (Hamstring and the Vine Throw snare included), with no effect on Stun, Freeze, Paralysis, Blindness or the gazes.`,
        ru: ({ p, n }) =>
            `Добавляет ${n(p / 5)}% сопротивления магии за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу), которое сочетается с собственным сопротивлением отряда как отдельный бросок. Снижает магический урон и шанс, что подействуют отрицательные эффекты заклинаний (включая «Подрезание сухожилий» и путы «Броска лозы»), но не защищает от «Оглушения», «Заморозки», «Паралича», «Слепоты» и взглядов.`,
        zh: ({ p, n }) =>
            `每级部队强度增加${n(p / 5)}%魔法抗性（满编时${n(p)}%，受幸运修正），与单位自身的抗性作为独立判定组合计算。它会降低魔法伤害以及减益法术生效的几率（包括断筋和藤蔓投掷的束缚），但对眩晕、冰冻、麻痹、致盲和各类凝视无效。`,
    },
    "Warding Mane Blessing": {
        en: ({ p, n }) =>
            `While the Manticore lives and isn't Broken, every ally — the Manticore included — gains magic resistance of ${n(p / 5)}% per Manticore stack power (${n(p)}% at full stack), multiplied by (1 + the Manticore's luck / 100). It combines with each unit's own resistance as a separate roll (15% own + 25% → 36.25%), and several Manticores don't stack.`,
        ru: ({ p, n }) =>
            `Пока Мантикора жива и на ней нет «Разлома», каждый союзник — включая её саму — получает сопротивление магии ${n(p / 5)}% за единицу силы отряда Мантикоры (${n(p)}% при полной силе), умноженное на (1 + удача Мантикоры / 100). Оно сочетается с собственным сопротивлением отряда как отдельный бросок (свои 15% + 25% → 36,25%); несколько Мантикор не складываются.`,
        zh: ({ p, n }) =>
            `只要蝎狮存活且未处于破势状态，每个友军（包括蝎狮自身）都获得魔法抗性：蝎狮每级部队强度${n(p / 5)}%（满编时${n(p)}%），再乘以（1+蝎狮的幸运/100）。它与各单位自身的抗性作为独立判定组合计算（自身15%+25% → 36.25%），多个蝎狮不叠加。`,
    },
    "Water Element": {
        en: ({ p }) =>
            `Immune to water magic: Whirlpool can't chain it. Takes ${p}% more from fire spells, Fire Element attacks, Fire Wall and Fireforged burns; its own attacks deal ${p}% more to Fire Elements.`,
        ru: ({ p }) =>
            `Невосприимчив к магии воды: «Водоворот» его не удержит. Получает на ${p}% больше урона от огненных заклинаний, атак отрядов со «Стихией огня», «Огненной стены» и ожогов «Огнекованого меча»; его собственные атаки наносят на ${p}% больше урона отрядам со «Стихией огня».`,
        zh: ({ p }) =>
            `免疫水系魔法：漩涡无法将其困住。受到火系法术、火元素单位的攻击、火墙以及火铸之剑灼烧的伤害提高${p}%；其自身攻击对火元素单位的伤害提高${p}%。`,
    },
    "Water Shield": {
        en: () =>
            "Once per battle, the first damage the Mermaid takes from any source — attack, retaliation, spell, splash, poison tick, Fire Wall, even an Armageddon wave — is reduced to 0 and the shield breaks; that hit's on-hit effects (stun, poison, petrify…) are cancelled too. Fire attacks ignore the shield without breaking it: a Fire Element creature's hit, fire spells (Fireball, Fire Strike, Ring of Fire), Fire Breath, Fire Shield and a Fireforged Sword burn. The weapon hit under that burn is not fire, so it can still break the shield; the burn itself still lands. Walking into a Fire Wall still spends the shield on one burn. While the Mermaid is Broken the shield neither absorbs nor breaks; it works again once Break wears off. Once broken it never comes back.",
        ru: () =>
            "Один раз за бой первый урон, который Русалка получает из любого источника — атака, ответный удар, заклинание, удар по площади, урон от яда, «Огненная стена», даже волна Армагеддона, — становится 0, и щит разрушается; эффекты этого удара (оглушение, яд, окаменение…) тоже отменяются. Огненные атаки проходят сквозь щит, не разрушая его: удар существа со «Стихией огня», огненные заклинания («Огненный шар», «Огненный удар», «Огненное кольцо»), «Огненное дыхание», «Огненный щит» и ожог «Огнекованого меча». Удар оружием под этим ожогом — не огонь, поэтому он может разрушить щит; сам ожог всё равно проходит. Вход в «Огненную стену» по-прежнему тратит щит на одно горение. Пока Русалка под «Разломом», щит не поглощает урон и не разрушается — он снова работает, когда «Разлом» закончится. Разрушенный щит не восстанавливается.",
        zh: () =>
            "每场战斗一次，美人鱼从任何来源受到的第一次伤害——攻击、反击、法术、溅射、中毒伤害、火墙，甚至末日审判浪潮——都会降为0，护盾随之破碎；该次攻击的命中附带效果（眩晕、中毒、石化……）也会被取消。火焰攻击会无视护盾且不使其破碎：火元素生物的攻击、火系法术（火球术、火焰打击、火焰之环）、火焰吐息、火焰护盾以及火铸之剑的灼烧。火铸之剑灼烧所附带的那次武器攻击本身不是火焰，因此仍可能击碎护盾；灼烧本身照常生效。走进火墙仍会为一次灼烧耗掉护盾。美人鱼处于破势状态时，护盾既不吸收伤害也不会破碎；破势结束后恢复作用。护盾一旦破碎便不会再恢复。",
    },
    "Web Aura": {
        en: ({ p }) =>
            `Enemy flyers that start their turn within ${p} cells of the Arachna Queen can't move that turn, though they can still strike in place, shoot or cast.`,
        ru: ({ p }) =>
            `Вражеские летающие отряды, начинающие ход в радиусе ${p} клеток от Королевы арахн, в этот ход не могут двигаться, но могут бить с места, стрелять и применять заклинания.`,
        zh: ({ p }) => `在蛛魔女王${p}格内开始回合的敌方飞行单位，该回合无法移动，但仍可原地攻击、射击或施法。`,
    },
    "Wild Regeneration": {
        en: () =>
            "At the start of each of its turns the Troll's wounded front creature heals to full, before any poison tick; dead Trolls don't come back. Once per fight it can gift the ability to an allied level 1–3 stack that isn't a Troll and lacks it: the Troll loses it and the ally regenerates for the rest of the fight. Off while Broken.",
        ru: () =>
            "В начале каждого своего хода раненое переднее существо Тролля полностью восстанавливается, ещё до урона от яда; погибшие Тролли не возвращаются. Раз за бой способность можно подарить союзному отряду 1–3 уровня, который не является Троллем и у которого её нет: Тролль её теряет, а союзник регенерирует до конца боя. Под «Разломом» не работает.",
        zh: () =>
            "在自身每个回合开始时，巨魔最前方受伤的生物会回满生命值，早于任何中毒伤害结算；阵亡的巨魔不会复活。每场战斗一次，可将此技能赠予一个不是巨魔、且尚未拥有此技能的1–3级友方部队：巨魔失去此技能，该友军在战斗剩余时间内持续再生。处于破势状态时失效。",
    },
    "Wind Element": {
        en: ({ p }) =>
            `Immune to Air magic: Lightning Strike can't target it, and a Chain Lightning that reaches it stops there. Earth spells (Meteorite, Meteor Shower) and Earth Element creatures deal it ${p}% more; its own attacks deal ${p}% more to Earth Elements.`,
        ru: ({ p }) =>
            `Невосприимчив к магии воздуха: «Удар молнии» не может выбрать его целью, а «Цепная молния», дойдя до него, обрывается. Заклинания земли («Метеорит», «Метеоритный дождь») и существа со «Стихией земли» наносят ему на ${p}% больше урона; его собственные атаки наносят на ${p}% больше урона отрядам со «Стихией земли».`,
        zh: ({ p }) =>
            `免疫风系魔法：雷击无法以其为目标，连锁闪电传到它身上即告中止。土系法术（陨石、流星雨）和土元素生物对其造成的伤害提高${p}%；其自身攻击对土元素单位的伤害提高${p}%。`,
    },
    "Wind Flow": {
        en: ({ p, n }) =>
            `Once per fight, and only at full stack (stack power 5, measured against the strongest stack on the board — an enemy stack grown by Life's Supply synergy at level 3 can take it away): every flying unit on the board — both sides, the Valkyrie included — gets +${p} base armor and −${p} movement (never below 1) for 3 laps. Flyers with 100% magic resistance or already under Wind Flow are skipped, and enemies can't resist it. With Tome of Amplification in the Valkyrie's army its own flyers get ×${n(1 + ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT / 100)} of the armor — +${n(p * (1 + ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT / 100))} — while every flyer still loses ${p} movement and enemy flyers get +${p} armor.`,
        ru: ({ p, n }) =>
            `Раз за бой и только при полной силе отряда (5; она считается относительно сильнейшего отряда на поле — вражеский отряд, выросший благодаря синергии Жизни «Запас» 3 уровня, может её отнять): каждый летающий отряд на поле — обеих сторон, включая Валькирию, — получает +${p} к базовой броне и −${p} к движению (не ниже 1) на 3 круга. Летающие отряды со 100% сопротивления магии или уже под «Потоком ветра» пропускаются, а враги не могут ему сопротивляться. С «Томом усиления» в армии Валькирии её собственные летающие отряды получают броню ×${n(1 + ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT / 100)} — +${n(p * (1 + ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT / 100))}, — при этом каждый летающий отряд по-прежнему получает −${p} к движению, а вражеские летающие — +${p} к броне.`,
        zh: ({ p, n }) =>
            `每场战斗一次，且仅在满编时可用（部队强度5，以战场上最强的部队为基准——敌方部队若借生命·兵力3级羁绊扩编，就可能让你失去这一条件）：战场上的每个飞行单位——敌我双方，包括女武神自身——获得+${p}基础护甲和−${p}移动力（不低于1），持续3轮。拥有100%魔法抗性或已处于风之流效果下的飞行单位会被跳过，敌人也无法抵抗。女武神所在军队拥有增幅典籍时，己方飞行单位获得的护甲×${n(1 + ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT / 100)}，即+${n(p * (1 + ARTIFACT_POWER.TOME_BUFF_POWER_PERCENT / 100))}；而每个飞行单位仍会失去${p}移动力，敌方飞行单位仍获得+${p}护甲。`,
    },
    "Wolf Trail Aura": {
        en: ({ p, n }) =>
            `Allies within 2 cells of the Wolf Rider, itself included, get +${n(p / 5)} movement per stack power (+${n(p)} at full stack). Movement is fractional — a diagonal step costs about 1.41 — so even a small bonus can open a cell. Several Wolf Riders don't stack.`,
        ru: ({ p, n }) =>
            `Союзники в радиусе 2 клеток от Наездника на волке, включая его самого, получают +${n(p / 5)} к движению за единицу силы отряда (+${n(p)} при полной силе). Движение дробное — шаг по диагонали стоит около 1,41, — поэтому даже маленький бонус может открыть клетку. Несколько Наездников на волке не складываются.`,
        zh: ({ p, n }) =>
            `狼骑兵2格内的友军（包括其自身）按每级部队强度获得+${n(p / 5)}移动力（满编时+${n(p)}）。移动力可以是小数——斜走一步约消耗1.41——因此即便很小的加成也可能多够到一格。多个狼骑兵不叠加。`,
    },
};
