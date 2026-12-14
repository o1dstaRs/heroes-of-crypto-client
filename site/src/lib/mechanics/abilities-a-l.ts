import effectsJson from "@heroesofcrypto/common/src/configuration/effects.json";
import { ARTIFACT_POWER } from "@heroesofcrypto/common/src/artifacts/artifact_properties";

import type { NoteSpec } from "./format";

const effectPower = (name: string): number =>
    (effectsJson as unknown as Record<string, { power?: number }>)[name]?.power ?? 0;

const dualStrike = ARTIFACT_POWER.DUAL_STRIKE_SECOND_ATTACK_PERCENT;

/** Deep Wounds reads the same for every level; only the per-stack-power amount differs. */
const deepWounds: NoteSpec = {
    en: ({ p, n }) =>
        `Every landed melee hit — attack, retaliation, second strike or spin — adds ${n(p / 5)} per stack power (${n(p)} at full stack) plus 1 per point of luck to the target's wounds, with no roll and no resistance. Wounds from every source add up without a cap and last the target's next 3 turns, refreshed by each new wound. Any attacker holding a Deep Wounds card deals that many percent more damage to the wounded target (Lightning Spin hits excepted), so a Deep Wounds army that focuses one stack snowballs; shots benefit but never add wounds. Wounding Charm's Level 1 adds to a higher native level (Griffin, Manticore, White Tiger, Behemoth); a Wolf, already Level 1, gains nothing from it.`,
    ru: ({ p, n }) =>
        `Каждое попадание в ближнем бою — атака, ответный удар, второй удар или удар вихрем — добавляет к ранам цели ${n(p / 5)} за единицу силы отряда (${n(p)} при полной силе) плюс 1 за каждое очко удачи, без броска и без сопротивления. Раны из всех источников складываются без предела и держатся следующие 3 хода цели, обновляясь с каждой новой раной. Любой атакующий с картой «Глубоких ран» наносит раненой цели на столько же процентов больше урона (кроме ударов «Молниеносного вихря»), поэтому армия с «Глубокими ранами», которая бьёт один отряд, набирает урон лавиной; выстрелы получают этот бонус, но ран не добавляют. «Глубокие раны» 1 уровня от «Ранящего талисмана» прибавляются к более высокому собственному уровню (Грифон, Мантикора, Белый тигр, Бегемот); Волку, у которого уже 1 уровень, талисман ничего не даёт.`,
    zh: ({ p, n }) =>
        `每次命中的近战攻击——攻击、反击、第二击或回旋——都会为目标叠加创伤：每级部队强度${n(p / 5)}（满编时${n(p)}），每点幸运再加1，无需判定，也无视抗性。各来源的创伤无上限叠加，持续目标接下来的3个回合，每受一次新创伤都会刷新持续时间。任何持有深度创伤技能的攻击者，对受创目标造成的伤害都会提高相应的百分比（闪电回旋的攻击除外），因此集火同一支部队的深度创伤军队伤害会像滚雪球一样增长；射击也能享受这一加成，但不会叠加创伤。创伤护符提供的深度创伤（1级）会叠加到更高的原生等级上（狮鹫、蝎狮、白虎、比蒙巨兽）；狼本身已是1级，因此毫无收益。`,
};

const craftedFrozen: NoteSpec = {
    en: ({ p, n }) =>
        `Permanent (forged by Craft). Every hit this unit lands — attacks and retaliations, melee or ranged, second strikes and splash or spin sub-hits — has ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck, ×1.5 against Mechanism and lowered by status resistance, to Freeze the target: it skips its next 2 turns and cannot retaliate. Magic resistance does not block it.`,
    ru: ({ p, n }) =>
        `Навсегда (выковано «Ковкой»). Каждое попадание этого отряда — атаки и ответные удары, в ближнем бою и выстрелом, вторые удары, а также удары по площади и вихрем — с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи, ×1,5 против «Механизма» и с поправкой на сопротивление эффектам Статуса, накладывает на цель «Заморозку»: она пропускает 2 следующих хода и не может отвечать. Сопротивление магии от неё не защищает.`,
    zh: ({ p, n }) =>
        `永久生效（由锻造获得）。此单位的每次命中——攻击与反击、近战或远程、第二击，以及溅射或回旋的附带命中——都有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率冰冻目标，每点幸运再加1%，对机械单位×1.5，并受状态抗性削减：目标跳过接下来的2个回合，且无法反击。魔法抗性无法抵挡此效果。`,
};

export const ABILITY_NOTES_A_L: Readonly<Record<string, NoteSpec>> = {
    "Ember Covenant Blessing": {
        en: () =>
            "Once at battle start, Hydra gives every living, placed ally a shared fire halo. Fire spells and fire abilities are blocked without consuming it. A normal direct hit, including Black Dragon's primary melee attack, is fully absorbed and dissolves every allied halo; Fire Element immunity does not turn that hit into fire magic. Water Element attacks and water magic bypass absorption: they deal damage and also dissolve every halo. Later hits, including a double attack's second hit, land normally. Zero damage leaves the covenant intact; its absorption preserves Water Shield for a later hit. Damage to an unprotected ally summoned later also ends the covenant. Multiple Hydras do not stack or restore it, and the blessing cannot be copied. Open with a cheap non-fire hit to remove the whole army's protection.",
        ru: () =>
            "Один раз в начале боя Гидра окружает каждого живого союзника на поле общим огненным кольцом. Огненные заклинания и способности блокируются, не расходуя защиту. Обычное прямое попадание, включая основной удар Чёрного дракона в ближнем бою, полностью поглощается и снимает все союзные кольца; невосприимчивость «Стихии огня» не превращает этот удар в огненную магию. Атаки «Стихии воды» и магия воды обходят поглощение: они наносят урон и тоже снимают все кольца. Последующие попадания, включая второй удар двойной атаки, проходят как обычно. Нулевой урон сохраняет обет; поглощение обетом сберегает «Водный щит» для следующего удара. Урон незащищённому союзнику, призванному позже, тоже снимает обет. Несколько Гидр не усиливают и не восстанавливают защиту, а благословение нельзя скопировать. Начните с дешёвого неогненного удара, чтобы снять защиту со всей армии.",
        zh: () =>
            "战斗开始时，九头蛇会为每个存活且已上场的友军施加一次共享的火环。火系法术和火系技能会被阻挡，且不消耗火环。普通的直接命中（包括黑龙的主要近战攻击）会被完全吸收，并使所有友方火环消散；火元素的免疫不会把这次攻击变成火系魔法。水元素的攻击和水系魔法会绕过吸收：照常造成伤害，同时使所有火环消散。之后的攻击（包括双重攻击的第二击）照常结算。0点伤害不会破坏盟约；盟约的吸收会把水之护盾留给之后的攻击。对之后召唤、未受保护的友军造成伤害，同样会终结盟约。多个九头蛇既不能叠加也不能恢复盟约，且此祝福无法被复制。先用一次廉价的非火焰攻击开局，即可破除对方全军的防护。",
    },
    "Absolving Arrow": {
        en: ({ p, n }) =>
            `Every ally the Monk's arrow flies past — on its shots and counter-shots, hit or miss — rolls to shed a negative effect: the first at ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck, each further one on the same ally at half the previous chance, rolled separately. Every status effect (Stun, Freeze, Blindness, Paralysis, Break, Aggr, Boar Saliva, Shatter Armor, Terrifying Gaze, Pegasus Light, Deep Wounds, Poison) goes before spell debuffs; aura penalties and cursed-artifact downsides can't be lifted.`,
        ru: ({ p, n }) =>
            `Каждый союзник, мимо которого пролетает стрела Монаха, — при выстрелах и ответных выстрелах, попала она или нет, — пытается избавиться от отрицательного эффекта: от первого с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи, от каждого следующего у того же союзника — с вдвое меньшим шансом, чем от предыдущего, отдельными бросками. Сначала снимаются эффекты-состояния («Оглушение», «Заморозка», «Слепота», «Паралич», «Разлом», «Агр», «Слюна вепря», «Сокрушение брони», «Устрашающий взгляд», «Свет пегаса», «Глубокие раны», «Яд»), затем отрицательные эффекты заклинаний; штрафы аур и недостатки проклятых артефактов не снимаются.`,
        zh: ({ p, n }) =>
            `修道士的箭矢飞过的每个友军——无论是射击还是反击射击，命中与否——都会判定解除一个负面效果：第一个的几率为每级部队强度${n(p / 5)}%（满编时${n(p)}%），每点幸运再加1%；同一友军身上的后续效果，几率依次减半，分别判定。所有状态效果（眩晕、冰冻、致盲、麻痹、破势、激进、野猪唾液、碎甲、恐惧凝视、天马之光、深度创伤、中毒）都优先于法术减益被解除；光环惩罚和诅咒神器的负面效果无法解除。`,
    },
    "Absorb Penalties Aura": {
        en: ({ p, n }) =>
            `Covers allies within 2 cells, the Peasant included. When an enemy spell debuff, a Spit Ball debuff or Hamstring lands on one of them, the Peasant has ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck) to take it instead. On-hit effects — Stun, Blindness, Freeze, Paralysis, Aggr, Poison — and the Vine Throw snare are never absorbed, and an absorbed Hamstring does nothing (the Peasant doesn't fly). An absorbed Castling swaps the Harpy with the Peasant.`,
        ru: ({ p, n }) =>
            `Действует на союзников в радиусе 2 клеток, включая самого Крестьянина. Когда на одного из них ложится вражеский отрицательный эффект заклинания, эффект «Плевка» или «Подрезание сухожилий», Крестьянин с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу) забирает его себе. Эффекты от ударов — «Оглушение», «Слепота», «Заморозка», «Паралич», «Агр», «Яд» — и путы «Броска лозы» не поглощаются никогда, а поглощённое «Подрезание сухожилий» ничего не делает (Крестьянин не летает). Поглощённая «Рокировка» меняет местами Гарпию и Крестьянина.`,
        zh: ({ p, n }) =>
            `覆盖2格内的友军，包括农民自身。当敌方的法术减益、唾液弹减益或断筋落在其中某个单位身上时，农民有每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正）的几率代为承受。命中附带的效果——眩晕、致盲、冰冻、麻痹、激进、中毒——以及藤蔓投掷的束缚永远不会被吸收；被吸收的断筋不起作用（农民不会飞行）。被吸收的王车易位会让鹰身女妖与农民交换位置。`,
    },
    Aggr: {
        en: ({ p, n }) =>
            `Every landed melee hit — attack or retaliation — has ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck, lowered by the target's mind resistance, to Aggr it until the end of its next turn: it may attack, shoot or cast spells at enemies only at this Pikeman (buffs and heals on its allies stay free), and retaliate only against it. It ends early if the Pikeman dies, isn't reapplied while active, and Madness and Mechanism units are immune.`,
        ru: ({ p, n }) =>
            `Каждое попадание в ближнем бою — атака или ответный удар — с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи, уменьшенным сопротивлением цели эффектам Разума, накладывает на неё «Агр» до конца её следующего хода: атаковать врагов, стрелять в них и применять к ним заклинания она может только против этого Копейщика (положительные эффекты и лечение для своих союзников не ограничены), а отвечать — только ему. Эффект заканчивается раньше, если Копейщик погиб, не накладывается повторно, пока действует, а отряды с «Безумием» и «Механизмом» к нему невосприимчивы.`,
        zh: ({ p, n }) =>
            `每次命中的近战攻击（攻击或反击）有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率使目标陷入激进，每点幸运再加1%，并受目标的精神抗性削减；效果持续到目标的下个回合结束：它对敌人的攻击、射击和法术只能指向这名枪兵（对己方友军的增益和治疗不受限制），反击也只能针对它。枪兵阵亡时效果提前结束；生效期间不会重复施加；拥有疯狂或机械的单位免疫。`,
    },
    "AI Driven": {
        en: () =>
            "The owner never controls this stack: on its turn it charges the nearest enemy it can reach and never attacks the mountain; boxed in, it waits once, then defends. While it is Broken, its owner controls it.",
        ru: () =>
            "Владелец не управляет этим отрядом: в свой ход он бросается на ближайшего достижимого врага и никогда не атакует гору; если его заперли, он один раз ждёт, а затем защищается. Пока на нём «Разлом», им управляет владелец.",
        zh: () =>
            "玩家无法操控这支部队：轮到它行动时，它会冲向能够到达的最近敌人，且绝不攻击山体；若被困住，则先等待一次，然后防御。处于破势状态时，由玩家操控。",
    },
    "Angelic Host Blessing": {
        en: ({ p }) =>
            `While this Angel is alive and not Broken, every allied flying unit — the Angel included — gets +${p} attack, +${p} armor and +${p} movement. Walking units get nothing.`,
        ru: ({ p }) =>
            `Пока этот Ангел жив и на нём нет «Разлома», каждый союзный летающий отряд — включая самого Ангела — получает +${p} к атаке, +${p} к броне и +${p} к движению. Наземные отряды ничего не получают.`,
        zh: ({ p }) =>
            `只要这名天使存活且未处于破势状态，所有友方飞行单位（包括天使自身）获得+${p}攻击、+${p}护甲和+${p}移动力。地面单位不受影响。`,
    },
    "Arcane Ward Blessing": {
        en: ({ p }) =>
            `While a Squire lives and isn't Broken, every ally gets an extra magic-resistance roll of (${p} + the Squire's luck)%, combined with its own resistance as independent chances (15% own + 10% → 23.5%). Stack size doesn't change it, and several Squires don't stack — the strongest counts.`,
        ru: ({ p }) =>
            `Пока Оруженосец жив и на нём нет «Разлома», каждый союзник получает дополнительный бросок сопротивления магии в (${p} + удача Оруженосца)%, который сочетается с его собственным сопротивлением как независимые шансы (свои 15% + 10% → 23,5%). От размера отряда не зависит; несколько Оруженосцев не складываются — действует сильнейший.`,
        zh: ({ p }) =>
            `只要侍从存活且未处于破势状态，每个友军额外获得一次（${p}+侍从的幸运）%的魔法抗性判定，与其自身抗性按独立几率组合计算（自身15%+10% → 23.5%）。不受部队规模影响；多个侍从不叠加，仅取最强者。`,
    },
    "Area Throw": {
        en: ({ p }) =>
            `The boulder flies over your own units and structures, lands on the first enemy in its flight path (or on the empty cell you aim at) and hits every unit in the 3×3 block around it — the target, other enemies and your own units — each for (${p} + luck)% of a normal hit with its own dodge roll; stack power does not scale it. It smashes barrels in the block. Only a throw aimed at a unit can be answered: the target shoots back once the boulder's damage has landed (on the Gargantuan, before its second boulder). An Angel with Arrows Wingshield Blessing that the boulder lands on takes it alone — and so does one standing anywhere in the block of a throw aimed at an empty cell or a barrel, even your own.`,
        ru: ({ p }) =>
            `Валун летит поверх ваших отрядов и построек, падает на первого врага на линии полёта (или на пустую клетку, в которую вы целитесь) и бьёт каждый отряд в блоке 3×3 вокруг — цель, других врагов и ваши отряды — на (${p} + удача)% обычного удара, каждый со своим броском уклонения; сила отряда на это не влияет. Валун разбивает бочки в блоке. Ответить можно только на бросок в отряд: цель стреляет в ответ, когда урон валуна уже нанесён (у Исполина — до второго валуна). Ангел с «Благословением крылатого щита от стрел», на которого упал валун, принимает его один — как и такой Ангел в любой клетке блока при броске в пустую клетку или бочку, даже ваш собственный.`,
        zh: ({ p }) =>
            `巨石会飞越己方单位和建筑物，落在飞行路线上的第一个敌人身上（或落在你瞄准的空格上），并击中其周围3×3区域内的每个单位——目标、其他敌人以及你自己的单位——每个单位承受普通攻击（${p}+幸运）%的伤害，并各自进行闪避判定；部队强度不影响此数值。巨石会砸碎区域内的木桶。只有瞄准单位的投掷才会遭到反击：目标会在巨石伤害结算后进行反击射击（对庞然巨兽而言，发生在第二块巨石之前）。拥有箭矢翼盾祝福的天使若被巨石砸中，会独自承受这一击；若投掷瞄准的是空格或木桶，区域内任意位置的这类天使同样会独自承受，即使它是你自己的天使。`,
    },
    "Arrows Wingshield Blessing": {
        en: ({ p, n }) =>
            `While the Angel lives and isn't Broken, every ally gets extra armor against shots: ${n(p / 5)}% per Angel stack power (${n(p)}% at full stack), multiplied by (1 + the Angel's luck / 100); +25% armor means about 20% less damage from shots. The Angel also stops piercing shots: a Through Shot that reaches it hits it and stops, Large Caliber and Area Throw landing on it don't splash, and a Chakram can't bounce onto it — the flight ends there (a throw aimed at the Angel hits it and bounces on). Several Angels don't stack.`,
        ru: ({ p, n }) =>
            `Пока Ангел жив и на нём нет «Разлома», каждый союзник получает дополнительную броню против выстрелов: ${n(p / 5)}% за единицу силы отряда Ангела (${n(p)}% при полной силе), умноженные на (1 + удача Ангела / 100); +25% брони — это примерно на 20% меньше урона от выстрелов. Кроме того, Ангел останавливает пробивающие выстрелы: «Сквозной выстрел», дойдя до него, попадает в него и останавливается, «Крупный калибр» и «Бросок по площади», попавшие в него, не бьют по площади, а «Чакрам» не может отскочить на него — полёт на этом заканчивается (бросок прямо в Ангела попадает в него и отскакивает дальше). Несколько Ангелов не складываются.`,
        zh: ({ p, n }) =>
            `只要天使存活且未处于破势状态，每个友军获得额外的远程护甲：天使每级部队强度${n(p / 5)}%（满编时${n(p)}%），再乘以（1+天使的幸运/100）；+25%护甲约等于受到的射击伤害减少20%。天使还会拦下穿透类射击：贯穿射击飞到它身上即命中并停下；落在它身上的大口径和范围投掷不会产生溅射；环刃也无法弹射到它身上——飞行就此结束（直接瞄准天使的投掷会命中它并继续弹射）。多个天使不叠加。`,
    },
    Backstab: {
        en: ({ p, n }) =>
            `+${n(p / 5)}% damage per stack power (+${n(p)}% at full stack) plus 1% per point of luck on melee attacks and retaliations when the Scavenger stands beyond its target along the line of advance — on the side nearer the target army's starting edge, diagonals included. Second strikes don't get it.`,
        ru: ({ p, n }) =>
            `+${n(p / 5)}% урона за единицу силы отряда (+${n(p)}% при полной силе) плюс 1% за очко удачи к атакам и ответным ударам в ближнем бою, когда Падальщик стоит за целью по линии наступления — со стороны, ближней к стартовому краю армии цели, диагонали тоже считаются. Вторые удары этот бонус не получают.`,
        zh: ({ p, n }) =>
            `当食腐者沿推进方向站在目标身后——即靠近目标军队出发边缘的一侧，斜向也算——其近战攻击和反击的伤害按每级部队强度+${n(p / 5)}%（满编时+${n(p)}%），每点幸运再加1%。第二击不享受此加成。`,
    },
    "Basic Tome of Battle Magic": {
        en: () =>
            "Spell book: Fire Strike ×3 and Meteorite ×1 per fight; Meteorite needs a full stack (stack power 5, measured against the strongest stack on the board — an enemy stack grown by Life's Supply synergy at level 3 can take it away). A damage spell deals its power per creature alive in the casting stack — stack power only decides whether it can be cast.",
        ru: () =>
            "Книга заклинаний: «Огненный удар» ×3 и «Метеорит» ×1 на бой; для «Метеорита» нужна полная сила отряда (5; она считается относительно сильнейшего отряда на поле — вражеский отряд, выросший благодаря синергии Жизни «Запас» 3 уровня, может её отнять). Заклинание урона наносит свою силу за каждое живое существо в отряде заклинателя; сила отряда лишь решает, можно ли его применить.",
        zh: () =>
            "法术书：每场战斗可施放火焰打击×3和陨石×1；陨石需要满编（部队强度5，以战场上最强的部队为基准——敌方部队若借生命·兵力3级羁绊扩编，就可能让你失去这一条件）。伤害法术的伤害等于其威力乘以施法部队中存活的生物数量——部队强度只决定能否施放。",
    },
    "Battle Roar": {
        en: () =>
            "Once per fight, at stack power 3 or more: for 2 laps (the casting Behemoth included) every ally — except units with 100% magic resistance or already roaring — gets +1 movement per Behemoth alive in the casting stack and always rolls maximum damage — even when Cursed; Quagmire and Hamstrung cut the extra steps like any movement.",
        ru: () =>
            "Раз за бой при силе отряда 3 и выше: на 2 круга каждый союзник (включая самого Бегемота) — кроме отрядов со 100% сопротивления магии и тех, кто уже под рёвом, — получает +1 к движению за каждого живого Бегемота в отряде заклинателя и всегда наносит максимальный урон — даже под «Проклятием»; «Трясина» и «Подрезанные сухожилия» урезают добавочные шаги, как и любое движение.",
        zh: () =>
            "每场战斗一次，部队强度3及以上时可施放：持续2轮，每个友军（包括施放的比蒙巨兽）——拥有100%魔法抗性或已处于战吼效果下的单位除外——按施法部队中每个存活的比蒙巨兽获得+1移动力，且伤害总是取最大值——即使处于诅咒之下；泥沼和断筋会像削减其他移动力一样削减这些额外步数。",
    },
    "Bitter Experience": {
        en: () =>
            "Whenever a single hit kills at least one Peasant and the stack survives, the stack permanently gains +1 base armor and +1 movement — once per hit, however many Peasants it killed. A hit that kills nobody gives nothing.",
        ru: () =>
            "Каждый раз, когда одно попадание убивает хотя бы одного Крестьянина, а отряд выживает, отряд навсегда получает +1 к базовой броне и +1 к движению — один раз за попадание, сколько бы Крестьян ни погибло. Попадание, никого не убившее, ничего не даёт.",
        zh: () =>
            "每当单次攻击至少杀死一个农民而部队仍存活时，该部队永久获得+1基础护甲和+1移动力——每次攻击只计一次，无论杀死多少农民。未造成死亡的攻击没有效果。",
    },
    "Blacksmith Tools": {
        en: () =>
            "Craft, once per fight at stack power 4+: every ally in the chosen 2×2 block, the Blacksmith included, gets one outcome — a second attack 40%, a frozen weapon (10 + luck)%, stunned (10 − luck)%, nothing 40% (stun and frozen stay within 0–20%, using the Blacksmith's luck). A unit with arrows left gets the Shot/Bow versions. A second attack or a frozen weapon lasts the whole fight, a stun one turn; a unit that already strikes twice gains nothing from a second attack, and the Craft stun ignores status and magic resistance. Stack power only gates the cast. Tome of Amplification multiplies the chances of a second attack and a frozen weapon by 1.35 and reduces the chance of no effect.",
        ru: () =>
            "«Ковка» — раз за бой при силе отряда 4+: каждый союзник в выбранном блоке 2×2, включая самого Кузнеца, получает один исход — вторая атака 40%, замороженное оружие (10 + удача)%, оглушение (10 − удача)%, ничего 40% (оглушение и замороженное оружие держатся в пределах 0–20% по удаче Кузнеца). Отряд, у которого остались стрелы, получает варианты для выстрела и лука. Вторая атака или замороженное оружие действуют весь бой, оглушение — один ход; отряд, который уже бьёт дважды, от второй атаки ничего не получает, а оглушение от «Ковки» игнорирует сопротивление эффектам Статуса и сопротивление магии. Сила отряда лишь открывает применение. «Том усиления» умножает шансы второй атаки и замороженного оружия на 1,35 за счёт шанса остаться без результата.",
        zh: () =>
            "锻造，每场战斗一次，需要部队强度4+：所选2×2区域内的每个友军（包括铁匠自身）获得一种结果——第二次攻击40%、冰霜武器（10+幸运）%、陷入眩晕（10−幸运）%、无效果40%（眩晕与冰霜武器的几率按铁匠的幸运计算，限制在0–20%之间）。仍有箭矢的单位获得射击和弓的版本。第二次攻击或冰霜武器持续整场战斗，眩晕持续一回合；已能攻击两次的单位从第二次攻击中得不到任何收益；锻造造成的眩晕无视状态抗性和魔法抗性。部队强度只决定能否施放。增幅典籍会将第二次攻击和冰霜武器的几率乘以1.35，并相应降低无效果的几率。",
    },
    "Blind Fury": {
        en: () =>
            "Attack grows with the stack's losses: + (dead ÷ (alive + dead)) × base attack, so a stack that has lost half its creatures attacks at +50%. Revived creatures lower it again. Stack power and luck don't change it.",
        ru: () =>
            "Атака растёт с потерями отряда: + (погибшие ÷ (живые + погибшие)) × базовая атака, так что отряд, потерявший половину существ, атакует с +50%. Воскрешённые существа снова её снижают. Сила отряда и удача на неё не влияют.",
        zh: () =>
            "攻击随部队损失而提高：+（阵亡数÷（存活数+阵亡数））×基础攻击，因此损失一半生物的部队攻击+50%。被复活的生物会使加成重新降低。部队强度和幸运不影响此效果。",
    },
    Blindness: {
        en: ({ p, n }) =>
            `Every landed melee hit — attack or retaliation — has ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck, lowered by mind resistance, to blind the target: it skips its next 2 turns and cannot retaliate, and taking damage doesn't wake it. Madness and Mechanism units are immune.`,
        ru: ({ p, n }) =>
            `Каждое попадание в ближнем бою — атака или ответный удар — с шансом ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи, уменьшенным сопротивлением эффектам Разума, ослепляет цель: она пропускает 2 следующих хода и не может отвечать, а полученный урон не приводит её в чувство. Отряды с «Безумием» и «Механизмом» невосприимчивы.`,
        zh: ({ p, n }) =>
            `每次命中的近战攻击（攻击或反击）有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率致盲目标，每点幸运再加1%，并受精神抗性削减：目标跳过接下来的2个回合且无法反击，受到伤害也不会使其恢复。拥有疯狂或机械的单位免疫。`,
    },
    "Boar Saliva": {
        en: ({ n }) =>
            `Every landed melee hit applies Boar Saliva without a roll unless the target already has it (mind resistance can shrug it off; Madness and Mechanism are immune). For 3 laps the target misses ${n(effectPower("Boar Saliva") / 5)}% of its melee attacks, shots and retaliations per Boar stack power (${n(effectPower("Boar Saliva"))}% at full stack, shifted by luck), rolled separately from other miss chances — against a full Fairy stack (Small Specie, 50% against level 4 creatures, the 2x2 giants) a slobbered Behemoth misses 1 − 0.7 × 0.5 = 65% of the time.`,
        ru: ({ n }) =>
            `Каждое попадание в ближнем бою накладывает «Слюну вепря» без броска, если её ещё нет на цели (сопротивление эффектам Разума может её сбросить; отряды с «Безумием» и «Механизмом» невосприимчивы). 3 круга цель промахивается в ${n(effectPower("Boar Saliva") / 5)}% своих атак ближнего боя, выстрелов и ответных ударов за единицу силы отряда Бешеного вепря (${n(effectPower("Boar Saliva"))}% при полной силе, с поправкой на удачу) — отдельным броском от других шансов промаха: по полному отряду Фей («Мелкий вид», 50% против существ 4 уровня — гигантов 2×2) обслюнявленный Бегемот промахивается в 1 − 0,7 × 0,5 = 65% случаев.`,
        zh: ({ n }) =>
            `每次命中的近战攻击都会无需判定地施加野猪唾液，除非目标已带有此效果（精神抗性可将其抵消；拥有疯狂或机械的单位免疫）。持续3轮，目标的近战攻击、射击和反击按狂暴野猪每级部队强度${n(effectPower("Boar Saliva") / 5)}%的几率落空（满编时${n(effectPower("Boar Saliva"))}%，受幸运修正），且与其他落空几率分开判定——对上满编的仙子部队（小型生物：对4级生物，即2×2的巨型单位，有50%落空），沾上唾液的比蒙巨兽落空率为1 − 0.7 × 0.5 = 65%。`,
    },
    "Book of Chaos": {
        en: () =>
            "Spell book: Smoke ×1 (stack power 4+), Misfortune ×1, Fireforged Sword ×2 and Fireball ×1 (stack power 3+).",
        ru: () =>
            "Книга заклинаний: «Дым» ×1 (сила отряда 4+), «Невезение» ×1, «Огнекованый меч» ×2 и «Огненный шар» ×1 (сила отряда 3+).",
        zh: () => "法术书：烟雾×1（部队强度4+）、厄运×1、火铸之剑×2和火球术×1（部队强度3+）。",
    },
    "Book of Healing": {
        en: () =>
            "Spell book: Heal ×4, Spiritual Armor ×2, Blessing ×2 (stack power 3+) and Mass Heal ×3 (stack power 3+). Healing grows with Healers alive, not with stack power.",
        ru: () =>
            "Книга заклинаний: «Лечение» ×4, «Духовная броня» ×2, «Благословение» ×2 (сила отряда 3+) и «Массовое лечение» ×3 (сила отряда 3+). Лечение растёт с числом живых Целителей, а не с силой отряда.",
        zh: () =>
            "法术书：治疗×4、灵魂护甲×2、祝福×2（部队强度3+）和群体治疗×3（部队强度3+）。治疗量随存活治疗师的数量增长，而非随部队强度增长。",
    },
    "Book of Nightmares": {
        en: () => "Spell book: Fire Wall ×1 (stack power 4+) and Empower ×1.",
        ru: () => "Книга заклинаний: «Огненная стена» ×1 (сила отряда 4+) и «Усиление чар» ×1.",
        zh: () => "法术书：火墙×1（部队强度4+）和赋能×1。",
    },
    "Boost Health": {
        en: ({ p, n }) =>
            `Each creature's max health is multiplied by 1 + ${n(p / 5)}% per stack power (+${n(p)}% at full stack, shifted by luck). It follows the current stack power, so losses shrink it.`,
        ru: ({ p, n }) =>
            `Максимальное здоровье каждого существа умножается на 1 + ${n(p / 5)}% за единицу силы отряда (+${n(p)}% при полной силе, с поправкой на удачу). Бонус следует за текущей силой отряда, поэтому потери его уменьшают.`,
        zh: ({ p, n }) =>
            `每个生物的最大生命值乘以1+每级部队强度${n(p / 5)}%（满编时+${n(p)}%，受幸运修正）。加成随当前部队强度变化，因此部队损失会使其缩小。`,
    },
    "Borrowed Grace": {
        en: ({ p, n }) =>
            `Each landed shot or counter-shot against a surviving target can copy one random buff — any spell buff (permanent runes included), Made of Fire and the like; never an aura, an army blessing, Water Shield, an artifact or an augment — and wear that copy for its remaining duration. The target keeps the original. Dodged or fully shielded shots copy nothing. The base chance is 20% at stack power 1, +12.5% per further stack power (${n(p)}% at full stack). Made of Fire boosts this base chance by 10%; luck and Might's ability-power bonus are added afterwards, capped at 100%. Every landed extra arrow or pierced, splash or bouncing hit gets its own roll.`,
        ru: ({ p, n }) =>
            `Каждый попавший выстрел или ответный выстрел по выжившей цели может скопировать один случайный положительный эффект — любой эффект заклинания (включая постоянные руны), «Сотканный из огня» и подобные; никогда — ауру, благословение армии, «Водный щит», артефакт или усиление — и носить копию оставшийся срок. Цель сохраняет оригинал. Выстрелы, от которых цель уклонилась или которые целиком поглотил щит, ничего не копируют. Базовый шанс — 20% при силе отряда 1 и +12,5% за каждую следующую единицу (${n(p)}% при полной силе). «Сотканный из огня» повышает этот базовый шанс на 10%; затем прибавляются удача и бонус синергии Мощи «Сила способностей», с пределом 100%. Каждая попавшая дополнительная стрела, сквозное попадание, удар по площади или отскок получает свой бросок.`,
        zh: ({ p, n }) =>
            `每次命中存活目标的射击或反击射击，都可能复制一个随机增益——任何法术增益（包括永久符文）、火焰之躯之类；但绝不会复制光环、全军祝福、水之护盾、神器或强化——并在该增益剩余的持续时间内持有此副本。目标保留原增益。被闪避或被护盾完全吸收的射击不会复制任何东西。基础几率在部队强度1时为20%，此后每级部队强度+12.5%（满编时${n(p)}%）。火焰之躯使这一基础几率提高10%；之后再加上幸运和力量·技能强度羁绊的加成，上限100%。每支命中的额外箭矢，以及每次穿透、溅射或弹射命中，都各自判定。`,
    },
    Castling: {
        en: () =>
            "Once per fight, at stack power 4+, while the Harpy can move: swaps places with an enemy of exactly the same footprint standing on a cell the Harpy could reach. The target's magic resistance can make it fail (the charge and the turn are still spent), and a Peasant's Absorb Penalties can redirect it.",
        ru: () =>
            "Раз за бой при силе отряда 4+, пока Гарпия может двигаться: меняется местами с врагом точно такого же размера, стоящим на клетке, до которой Гарпия могла бы дойти. Сопротивление магии цели может сорвать обмен (заряд и ход всё равно тратятся), а «Поглощение штрафов» Крестьянина может перенаправить его на себя.",
        zh: () =>
            "每场战斗一次，需要部队强度4+，且鹰身女妖能够移动：与一个占地大小完全相同、站在鹰身女妖可到达格子上的敌人交换位置。目标的魔法抗性可能使其失败（次数和回合照样消耗），农民的吸收惩罚也可能将其转移到自己身上。",
    },
    "Chain Lightning": {
        en: ({ p, n }) =>
            `After each landed melee hit — attack or retaliation — the struck enemy takes an extra Air hit of ${n(p)}% of that hit at full stack (shifted by luck), then the bolt jumps to touching enemies for ${n((p / 8) * 7)}%, ${n((p / 8) * 6)}% and ${n((p / 8) * 5)}%, each enemy once (${n(p / 5)}/${n((p / 40) * 7)}/${n((p / 40) * 6)}/${n((p / 40) * 5)}% at stack power 1). Each jump is cut by magic resistance and element — Earth Elements take ×1.5, a Wind Element takes nothing and stops the chain — Heavy Armor takes extra, and 100%-magic-resistance units are skipped and don't relay it. It can't be dodged and Flesh Shield never absorbs the arcs, though they are priced from the hit after Flesh Shield took its share (a fully absorbed hit fires none); magic-damage bonuses such as Empower raise it, and a Double Punch second strike doesn't fire it.`,
        ru: ({ p, n }) =>
            `После каждого попадания в ближнем бою — атаки или ответного удара — поражённый враг получает дополнительный удар воздуха в ${n(p)}% от этого удара при полной силе отряда (с поправкой на удачу), затем молния перескакивает на соседних врагов с ${n((p / 8) * 7)}%, ${n((p / 8) * 6)}% и ${n((p / 8) * 5)}%, на каждого по разу (${n(p / 5)}/${n((p / 40) * 7)}/${n((p / 40) * 6)}/${n((p / 40) * 5)}% при силе отряда 1). Каждый скачок ослабляется сопротивлением магии и стихией — отряды со «Стихией земли» получают ×1,5, отряд со «Стихией ветра» не получает ничего и обрывает цепь, — «Тяжёлая броня» получает больше, а отряды со 100% сопротивления магии пропускаются и молнию дальше не передают. Уклониться от неё нельзя, и «Щит из плоти» никогда не поглощает сами разряды, но они считаются от удара уже после доли, забранной «Щитом из плоти» (полностью поглощённый удар молнию не вызывает); бонусы к магическому урону вроде «Усиления чар» её усиливают, а второй удар «Двойного удара» её не вызывает.`,
        zh: ({ p, n }) =>
            `每次近战攻击或反击命中后，被击中的敌人额外受到一次风系伤害，满编时为该次攻击伤害的${n(p)}%（受幸运修正），随后闪电跳向相邻的敌人，依次造成${n((p / 8) * 7)}%、${n((p / 8) * 6)}%和${n((p / 8) * 5)}%，每个敌人只跳一次（部队强度1时为${n(p / 5)}/${n((p / 40) * 7)}/${n((p / 40) * 6)}/${n((p / 40) * 5)}%）。每次跳跃都受魔法抗性和元素削减——土元素承受×1.5，风元素不受伤害并使连锁中止——重甲单位承受额外伤害，拥有100%魔法抗性的单位会被跳过，也不会传导闪电。闪电无法闪避，血肉之盾也永远不会吸收电弧，但电弧按血肉之盾分走份额后的攻击伤害计算（被完全吸收的攻击不会触发闪电）；赋能等魔法伤害加成会提高闪电伤害，而双重重拳的第二击不会触发它。`,
    },
    Chakram: {
        en: ({ p, n }) =>
            `The disc can hit one enemy per point of stack power (5 at full stack), the chosen target included, each for (${n(p)}% + luck) × stack power / 5 of a normal hit. From each enemy it hits it turns clockwise from its direction of flight to the first enemy one or two empty cells away — touching units and blocked gaps don't count: across a one-cell gap it keeps full damage, across a two-cell gap it deals half and the flight ends. A dodge ends it too; every enemy is hit at most once, allies never, and an Angel with Arrows Wingshield Blessing stops it. Counter-throws bounce as well.`,
        ru: ({ p, n }) =>
            `Диск может поразить по одному врагу за каждую единицу силы отряда (5 при полной силе), включая выбранную цель, каждого на (${n(p)}% + удача) × сила отряда / 5 от обычного удара. От каждого поражённого врага он поворачивает по часовой стрелке от направления полёта к первому врагу через одну или две пустые клетки — вплотную стоящие отряды и перекрытые промежутки не считаются: через одну клетку урон остаётся полным, через две — половинным, и полёт заканчивается. Уклонение тоже заканчивает полёт; каждого врага диск задевает не больше одного раза, союзников — никогда, а Ангел с «Благословением крылатого щита от стрел» его останавливает. Ответные броски тоже отскакивают.`,
        zh: ({ p, n }) =>
            `环刃每级部队强度可命中一个敌人（满编时5个），包括选定的目标，每个敌人承受普通攻击的（${n(p)}%+幸运）×部队强度/5的伤害。每命中一个敌人后，环刃会从飞行方向顺时针转向，飞向相隔一到两个空格的第一个敌人——紧贴的单位和被阻挡的空隙不算：间隔一格时保持全额伤害，间隔两格时伤害减半并结束飞行。目标闪避也会结束飞行；每个敌人最多被命中一次，绝不会命中友军，拥有箭矢翼盾祝福的天使会将其拦下。反击投掷同样会弹射。`,
    },
    Crusade: {
        en: () =>
            "Every cell the Champion walks — the approach of an attack included — permanently adds 0.1 per stack power (0.5 at full stack) to both its base attack and base armor, each capped at 50; the per-cell gain is rounded to 0.1, so luck only adds 0.1 at +10.",
        ru: () =>
            "Каждая клетка, пройденная Чемпионом, — включая подход к атаке — навсегда добавляет 0,1 за единицу силы отряда (0,5 при полной силе) и к базовой атаке, и к базовой броне, каждая не выше 50; прибавка за клетку округляется до 0,1, поэтому удача добавляет 0,1 лишь при +10.",
        zh: () =>
            "冠军每走过一格（包括发动攻击前的接近）都会使其基础攻击和基础护甲各永久增加：每级部队强度0.1（满编时0.5），两者上限均为50；每格的增量四舍五入到0.1，因此幸运只有在+10时才会额外增加0.1。",
    },
    "Crafted Double Punch": {
        en: ({ p, n }) =>
            `Permanent (forged by Craft). After the target's retaliation the unit strikes again for ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck), with its own dodge roll and on-hit effects. Dual Strike Charm makes the second strike +${dualStrike}%.`,
        ru: ({ p, n }) =>
            `Навсегда (выковано «Ковкой»). После ответного удара цели отряд бьёт ещё раз на ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу), со своим броском уклонения и эффектами удара. «Талисман двойного удара» усиливает второй удар на ${dualStrike}%.`,
        zh: ({ p, n }) =>
            `永久生效（由锻造获得）。目标反击后，此单位再攻击一次，伤害为每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正），并单独进行闪避判定和命中效果判定。双击护符使第二击伤害+${dualStrike}%。`,
    },
    "Crafted Double Shot": {
        en: ({ p, n }) =>
            `Permanent (forged by Craft). On its own shots (not its counter-shots), after the target's counter-shot if there is one, the unit fires a second arrow for ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck), spending another arrow, with its own dodge roll; if the first arrow killed the stack it hit, the second flies on to the next enemy before the stack you aimed at — none if that was the aimed stack. On a Cyclops or Zena the second shot is a whole second blast or disc throw. Dual Strike Charm makes the second shot +${dualStrike}%.`,
        ru: ({ p, n }) =>
            `Навсегда (выковано «Ковкой»). В собственных выстрелах (не в ответных), после ответного выстрела цели, если он был, отряд стреляет второй раз на ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу), тратя ещё одну стрелу, со своим броском уклонения; если первая стрела убила отряд, в который попала, вторая летит в следующего врага перед выбранной целью — или никуда, если убита сама цель. У Циклопа или Зены второй выстрел — это целый второй залп или бросок диска. «Талисман двойного удара» усиливает второй выстрел на ${dualStrike}%.`,
        zh: ({ p, n }) =>
            `永久生效（由锻造获得）。在自身射击时（反击射击除外），若目标进行了反击射击则在其之后，此单位射出第二支箭，伤害为每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正），额外消耗一支箭矢，并单独进行闪避判定；若第一支箭消灭了所命中的部队，第二支箭会飞向你所瞄准部队之前的下一个敌人——若被消灭的正是所瞄准的部队，则不再射出。独眼巨人或泽娜的第二次射击是完整的第二次爆炸或掷盘。双击护符使第二次射击伤害+${dualStrike}%。`,
    },
    "Crafted Frozen Bow": craftedFrozen,
    "Crafted Frozen Sword": craftedFrozen,
    "Deep Wounds Level 1": deepWounds,
    "Deep Wounds Level 2": deepWounds,
    "Deep Wounds Level 3": deepWounds,
    "Dense Flesh": {
        en: ({ p }) =>
            `Every enemy shot aimed at this unit spends ${p} arrows instead of one — except a Tsar Cannon's Through Shot, which always costs one.`,
        ru: ({ p }) =>
            `Каждый вражеский выстрел в этот отряд тратит ${p} стрелы вместо одной — кроме «Сквозного выстрела» Царь-пушки, который всегда стоит одну.`,
        zh: ({ p }) => `敌方每次瞄准此单位的射击都会消耗${p}支箭矢，而非1支——沙皇炮的贯穿射击除外，它始终只消耗1支。`,
    },
    "Devour Essence": {
        en: ({ p, n }) =>
            `When the Hydra's attack or retaliation (Lightning Spin included) destroys a whole enemy stack — one that will raise itself (an Angel with its Resurrection charge) doesn't count, as with Infest — its front Hydra is topped up to ${n(p / 5)}% of one Hydra's max health per stack power (full health at stack power 5, shifted by luck) — nothing if it is already above that. Dead Hydras stay dead.`,
        ru: ({ p, n }) =>
            `Когда атака или ответный удар Гидры (включая «Молниеносный вихрь») уничтожает вражеский отряд целиком — отряд, который поднимется сам (Ангел с неизрасходованным «Воскрешением»), не считается, как и для «Заражения», — её передняя Гидра восстанавливается до ${n(p / 5)}% максимального здоровья одной Гидры за единицу силы отряда (до полного здоровья при силе 5, с поправкой на удачу) — или не восстанавливается, если здоровья уже больше. Погибшие Гидры не возвращаются.`,
        zh: ({ p, n }) =>
            `当九头蛇的攻击或反击（包括闪电回旋）消灭整支敌方部队时——会自行复活的部队（仍有复活次数的天使）不算，与侵染相同——其最前方的九头蛇会将生命值补至单个九头蛇最大生命值的每级部队强度${n(p / 5)}%（部队强度5时回满，受幸运修正）；若当前生命值已高于此值则无效果。已阵亡的九头蛇不会复活。`,
    },
    "Disguise Aura": {
        en: () =>
            "While no enemy stack stands within 3 cells, the White Tiger is Hidden: it can't be chosen as the target of attacks, shots or single-target spells. Splash, area spells, chain arcs, bounces and shots passing through still hit it. An enemy within range makes it Visible again; Might's Aura Range synergy widens that radius too.",
        ru: () =>
            "Пока в радиусе 3 клеток нет вражеского отряда, Белый тигр находится в «Скрытности»: его нельзя выбрать целью атаки, выстрела или заклинания на одну цель. Удары по площади, заклинания по области, цепные разряды, отскоки и сквозные выстрелы всё равно его задевают. Враг в радиусе снова делает его видимым («Видимость»); синергия Мощи «Радиус аур» увеличивает и этот радиус.",
        zh: () =>
            "只要3格内没有敌方部队，白虎就处于隐藏状态：无法被选为攻击、射击或单体法术的目标。溅射、范围法术、连锁电弧、弹射和穿过的射击仍会命中它。范围内出现敌人会使其重新变为可见；力量·光环范围羁绊同样会扩大这一半径。",
    },
    Dodge: {
        en: ({ p, n }) =>
            `${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck to dodge every physical hit — melee, shots, retaliations, second strikes and splash. Magic can't be dodged.`,
        ru: ({ p, n }) =>
            `${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи на уклонение от любого физического удара — ближнего, выстрела, ответного удара, второго удара и удара по площади. От магии уклониться нельзя.`,
        zh: ({ p, n }) =>
            `有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率闪避任何物理攻击——近战、射击、反击、第二击和溅射，每点幸运再加1%。魔法无法闪避。`,
    },
    "Double Punch": {
        en: ({ p, n }) =>
            `Only when attacking: after the target's retaliation the unit strikes a second time for ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck), with its own dodge roll and on-hit effects. It is skipped if the retaliation stunned, blinded or froze the attacker, or the target died. A One in the Field target retaliates against the second strike too. Dual Strike Charm makes the second strike +${dualStrike}%.`,
        ru: ({ p, n }) =>
            `Только в атаке: после ответного удара цели отряд бьёт второй раз на ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу), со своим броском уклонения и эффектами удара. Второго удара нет, если ответ оглушил, ослепил или заморозил атакующего либо цель погибла. Цель с «И один в поле воин» отвечает и на второй удар. «Талисман двойного удара» усиливает второй удар на ${dualStrike}%.`,
        zh: ({ p, n }) =>
            `仅在主动攻击时：目标反击后，此单位进行第二次攻击，伤害为每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正），并单独进行闪避判定和命中效果判定。若反击使攻击者陷入眩晕、致盲或冰冻，或目标已阵亡，则不会发动。拥有一人成军的目标也会对第二击进行反击。双击护符使第二击伤害+${dualStrike}%。`,
    },
    "Double Shot": {
        en: ({ p, n }) =>
            `On its own shots (not its counter-shots), after the target's counter-shot if there is one, the Elf fires a second arrow for ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck), spending another arrow, with its own dodge roll; a stun, freeze or blindness from that counter-shot cancels it. If the first arrow killed the stack it hit, the second flies on to the next enemy before the stack you aimed at — none if that was the aimed stack. Barrels in the way: the two projectiles clear up to two of them for one arrow, and with one barrel the second still reaches the target. Dual Strike Charm makes the second shot +${dualStrike}%.`,
        ru: ({ p, n }) =>
            `В собственных выстрелах (не в ответных), после ответного выстрела цели, если он был, Эльф стреляет второй раз на ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу), тратя ещё одну стрелу, со своим броском уклонения; оглушение, заморозка или слепота от этого ответного выстрела его отменяют. Если первая стрела убила отряд, в который попала, вторая летит в следующего врага перед выбранной целью — или никуда, если убита сама цель. Бочки на пути: два снаряда сносят до двух бочек за одну стрелу, а при одной бочке второй всё равно долетает до цели. «Талисман двойного удара» усиливает второй выстрел на ${dualStrike}%.`,
        zh: ({ p, n }) =>
            `在自身射击时（反击射击除外），若目标进行了反击射击则在其之后，精灵射出第二支箭，伤害为每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正），额外消耗一支箭矢，并单独进行闪避判定；若该反击射击使精灵陷入眩晕、冰冻或致盲，第二支箭就会取消。若第一支箭消灭了所命中的部队，第二支箭会飞向你所瞄准部队之前的下一个敌人——若被消灭的正是所瞄准的部队，则不再射出。路径上有木桶时：两发箭矢只消耗一支箭就能清除最多两个木桶；若只有一个木桶，第二支箭仍会射中目标。双击护符使第二次射击伤害+${dualStrike}%。`,
    },
    "Double Throw": {
        en: ({ p }) =>
            `After the first boulder (and the target's counter-shot, if any) a second full Area Throw lands on the same stack: (${p} + luck)% of a normal hit, not scaled by stack power, with fresh dodge rolls. It isn't thrown if the first boulder killed the stack it was aimed at, and if that stack dodges it, the whole second boulder is lost. Each boulder costs a shot. Dual Strike Charm makes the second boulder +${dualStrike}%, splash included.`,
        ru: ({ p }) =>
            `После первого валуна (и ответного выстрела цели, если он был) на тот же отряд падает второй полноценный «Бросок по площади»: (${p} + удача)% обычного удара, без масштабирования силой отряда, с новыми бросками уклонения. Его нет, если первый валун убил выбранный отряд, а если этот отряд уклонился, пропадает весь второй валун. Каждый валун тратит выстрел. «Талисман двойного удара» усиливает второй валун на ${dualStrike}%, включая удар по площади.`,
        zh: ({ p }) =>
            `第一块巨石（以及目标的反击射击，如有）之后，第二次完整的范围投掷会落在同一支部队上：造成普通攻击（${p}+幸运）%的伤害，不受部队强度影响，并重新进行闪避判定。若第一块巨石已消灭所瞄准的部队，则不会投出第二块；若该部队闪避了第二块，整块巨石都会落空。每块巨石消耗一次射击次数。双击护符使第二块巨石伤害+${dualStrike}%，溅射伤害也包括在内。`,
    },
    "Dulling Defense": {
        en: ({ p }) =>
            `The Goblin Knight's own melee attack and its retaliation each permanently lower the struck unit's base attack by ${p} (never below 1). A hit on the knight that he does not answer does nothing. A second strike, Skewer Strike or Lightning Spin counts only when he is the one swinging. Stack power doesn't change the amount.`,
        ru: ({ p }) =>
            `Собственная атака Гоблина-рыцаря в ближнем бою и его ответный удар навсегда снижают базовую атаку поражённого отряда на ${p} (не ниже 1). Удар по рыцарю, на который он не отвечает, ничего не делает. Второй удар, «Удар насквозь» и «Молниеносный вихрь» считаются, только если бьёт он сам. Сила отряда на величину не влияет.`,
        zh: ({ p }) =>
            `地精骑士自身的近战攻击及其反击，都会使被击中单位的基础攻击永久降低${p}（不低于1）。骑士受到攻击但未反击时，不会触发。第二击、贯穿打击或闪电回旋，只有在由他本人挥出时才计算。部队强度不影响降低的数值。`,
    },
    "Earth Element": {
        en: ({ p }) =>
            `Immune to Earth magic: Meteorite and Meteor Shower deal it nothing. Takes ${p}% more from Air: Thunderbird's attacks, Chain Lightning and Lightning Strike. Its own attacks deal ${p}% more to Wind Elements.`,
        ru: ({ p }) =>
            `Невосприимчив к магии земли: «Метеорит» и «Метеоритный дождь» не наносят ему урона. Получает на ${p}% больше урона от воздуха: атак Птицы грома, «Цепной молнии» и «Удара молнии». Его собственные атаки наносят на ${p}% больше урона отрядам со «Стихией ветра».`,
        zh: ({ p }) =>
            `免疫土系魔法：陨石和流星雨对其无效。受到的风系伤害提高${p}%：雷鸟的攻击、连锁闪电和雷击。其自身攻击对风元素单位的伤害提高${p}%。`,
    },
    "Enchanted Skin": {
        en: () =>
            "100% magic resistance: immune to every spell from either side — buffs, heals and mass spells skip it too, though a Blacksmith's Craft still reaches it — to magic damage (Chain Lightning, Fire Breath, Fire Shield, Fireforged burns, Fire Wall) and to Rime Charm's slow. It does not stop on-hit effects (Stun, Blindness, Paralysis, Petrifying Gaze, Break), auras or blessings, and the stack can still be resurrected. Break takes it away for 2 laps, leaving only the unit's own magic resistance.",
        ru: () =>
            "100% сопротивления магии: невосприимчивость ко всем заклинаниям обеих сторон — положительные эффекты, лечение и массовые заклинания его тоже обходят, хотя «Ковка» Кузнеца до него дотягивается, — к магическому урону («Цепная молния», «Огненное дыхание», «Огненный щит», ожоги «Огнекованого меча», «Огненная стена») и к замедлению «Талисмана инея». Не защищает от эффектов ударов («Оглушение», «Слепота», «Паралич», «Окаменяющий взгляд», «Разлом»), аур и благословений, а отряд по-прежнему можно воскресить. «Разлом» отключает «Зачарованную кожу» на 2 круга — остаётся лишь собственное сопротивление магии отряда.",
        zh: () =>
            "100%魔法抗性：免疫双方的所有法术——增益、治疗和群体法术同样会跳过它，但铁匠的锻造仍能作用于它——也免疫魔法伤害（连锁闪电、火焰吐息、火焰护盾、火铸之剑的灼烧、火墙）以及霜华护符的减速。它无法阻挡命中附带的效果（眩晕、致盲、麻痹、石化凝视、破势）、光环或祝福，部队也仍可被复活。破势会使其失效2轮，只剩单位自身的魔法抗性。",
    },
    Enchants: {
        en: () =>
            "Spell book: 5 Armor Rune and 5 Weapon Rune casts per fight, on any ally or on itself. Each cast has a 50% chance to add a permanent +1 armor or +1 attack; a failed cast adds +0 and keeps all existing bonuses, but still uses the scroll and turn.",
        ru: () =>
            "Книга заклинаний: 5 применений «Руны брони» и 5 — «Руны оружия» на бой, на любого союзника или на себя. Каждое применение с шансом 50% навсегда добавляет +1 к броне или +1 к атаке; неудачная попытка даёт +0 и сохраняет все накопленные бонусы, но всё равно тратит свиток и ход.",
        zh: () =>
            "法术书：每场战斗可施放护甲符文5次、武器符文5次，可对任意友军或自身施放。每次施放有50%几率永久+1护甲或+1攻击；施放失败则+0，已有加成全部保留，但仍会消耗卷轴和回合。",
    },
    "Endless Quiver": {
        en: () => "Never runs out of arrows.",
        ru: () => "Стрелы никогда не кончаются.",
        zh: () => "箭矢永不耗尽。",
    },
    "Fire Breath": {
        en: ({ p, n }) =>
            `Each melee attack or retaliation also burns whoever stands directly behind the target on the line of the strike, friend or foe (1 cell behind a 1×1 target, 2 behind a 2×2), for ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck) of the Dragon's melee damage against them — their armor applies — cut by their magic resistance. Fire Elements and 100%-magic-resistance units take nothing and block it. It passes through a Water Shield without breaking it. It fires even if the main blow is dodged, and magic-damage bonuses raise it. Because it is priced from the Dragon's melee damage, attack bonuses raise it too — the Might augment, attack auras and attack artifacts.`,
        ru: ({ p, n }) =>
            `Каждая атака или ответный удар в ближнем бою также обжигает того, кто стоит прямо за целью на линии удара, своего или чужого (на 1 клетку за целью 1×1, на 2 — за целью 2×2), на ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу) от урона, который дракон нанёс бы ему в ближнем бою, — его броня учитывается — с поправкой на его сопротивление магии. Отряды со «Стихией огня» и со 100% сопротивления магии урона не получают и загораживают пламя. Оно проходит сквозь «Водный щит», не разрушая его. Дыхание срабатывает даже при уклонении от основного удара, а бонусы к магическому урону его усиливают. Поскольку оно считается от урона дракона в ближнем бою, его повышают и бонусы к атаке — «Усиление мощи», ауры атаки и артефакты атаки.`,
        zh: ({ p, n }) =>
            `每次近战攻击或反击，还会灼烧位于目标正后方、处在攻击直线上的单位，无论敌我（1×1目标后方1格，2×2目标后方2格），伤害为龙对其近战伤害的每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正）——计算其护甲——并受其魔法抗性削减。火元素单位和拥有100%魔法抗性的单位不受伤害，并会挡住火焰。火焰会穿过水之护盾而不使其破碎。即使主攻击被闪避也会触发，魔法伤害加成会提高其伤害。由于它按龙的近战伤害计算，攻击加成同样会提高它——力量强化、攻击光环和攻击类神器。`,
    },
    "Fire Element": {
        en: ({ p }) =>
            `Immune to fire: Fire Strike, Fireball, Ring of Fire, Fire Wall, Fireforged burns, Fire Breath and Fire Shield deal it nothing, and enemy fire spells can't target it. Takes ${p}% more from Water Element attacks. Its own attacks deal ${p}% more to Water Elements and pass through a Water Shield without breaking it.`,
        ru: ({ p }) =>
            `Невосприимчив к огню: «Огненный удар», «Огненный шар», «Огненное кольцо», «Огненная стена», ожоги «Огнекованого меча», «Огненное дыхание» и «Огненный щит» не наносят ему урона, а вражеские огненные заклинания не могут выбрать его целью. Получает на ${p}% больше урона от атак отрядов со «Стихией воды». Его собственные атаки наносят на ${p}% больше урона отрядам со «Стихией воды» и проходят сквозь «Водный щит», не разрушая его.`,
        zh: ({ p }) =>
            `免疫火焰：火焰打击、火球术、火焰之环、火墙、火铸之剑的灼烧、火焰吐息和火焰护盾对其无效，敌方火系法术也无法以其为目标。受到水元素单位攻击的伤害提高${p}%。其自身攻击对水元素单位的伤害提高${p}%，且会穿过水之护盾而不使其破碎。`,
    },
    "Fire Shield": {
        en: ({ p, n }) =>
            `Every landed melee hit on the Efreet — second strikes, spin hits and retaliations against its own attacks included, but not a Skewer Strike's pierce — burns the striker for ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck) of the damage dealt, rounded up, as fire magic cut by the striker's magic resistance; Fire Elements take nothing. It passes through a Water Shield without breaking it. Shots and dodged hits don't trigger it, and magic-damage bonuses raise it.`,
        ru: ({ p, n }) =>
            `Каждое попадание по Ифриту в ближнем бою — включая вторые удары, удары вихрем и ответные удары на его собственные атаки, но не сквозное попадание «Удара насквозь» — обжигает ударившего на ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу) от нанесённого урона с округлением вверх, как магия огня с поправкой на сопротивление магии ударившего; отряды со «Стихией огня» урона не получают. Пламя проходит сквозь «Водный щит», не разрушая его. Выстрелы и удары, от которых Ифрит уклонился, щит не вызывают, а бонусы к магическому урону его усиливают.`,
        zh: ({ p, n }) =>
            `伊夫利特每次被近战攻击命中——包括第二击、回旋攻击，以及针对其自身攻击的反击，但不包括贯穿打击的穿透——都会灼烧攻击者，伤害为所受伤害的每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正），向上取整，视为火系魔法并受攻击者的魔法抗性削减；火元素单位不受伤害。火焰会穿过水之护盾而不使其破碎。射击和被闪避的攻击不会触发，魔法伤害加成会提高其伤害。`,
    },
    "Flesh Shield Aura": {
        en: ({ p, n }) =>
            `Allies within 2 cells (not the Abomination itself) have ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck) of each physical hit moved onto the Abomination, re-priced against its armor and capped at the Abomination's remaining health — the rest stays on the ally, and absorbing can finish the Abomination off. Spells and magic damage are never absorbed, and only weapon hits are moved — attacks, retaliations, shots, splash, Lightning Spin and Skewer Strike hits; Armageddon, poison and Fire Wall burns land on the ally itself. Petrifying Gaze is priced from the full hit before the aura takes its share, so its extra kills and petrify roll still land on the ally. A hit the ally's own Water Shield will absorb isn't shared at all, and the share the Abomination takes never rolls Break on it.`,
        ru: ({ p, n }) =>
            `У союзников в радиусе 2 клеток (кроме самой Мерзости) ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу) каждого физического удара переносится на Мерзость, пересчитывается под её броню и ограничивается её оставшимся здоровьем — остаток остаётся на союзнике, а поглощение может добить саму Мерзость. Заклинания и магический урон не поглощаются никогда, а переносятся только удары оружием — атаки, ответные удары, выстрелы, удары по площади, удары «Молниеносного вихря» и «Удара насквозь»; Армагеддон, яд и ожоги «Огненной стены» союзник получает сам. «Окаменяющий взгляд» считается от полного удара до того, как аура заберёт свою долю, поэтому его добивания и бросок окаменения по-прежнему достаются союзнику. Удар, который поглотит собственный «Водный щит» союзника, не делится вовсе, а доля, принятая Мерзостью, никогда не накладывает на неё «Разлом».`,
        zh: ({ p, n }) =>
            `2格内的友军（不包括憎恶自身）所受的每次物理攻击，都有每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正）的比例转移给憎恶，按憎恶的护甲重新计算，且不超过憎恶的剩余生命值——其余部分仍由友军承受，吸收伤害也可能直接击杀憎恶。法术和魔法伤害永远不会被吸收，只有武器攻击会被转移——攻击、反击、射击、溅射、闪电回旋和贯穿打击的命中；末日审判、中毒和火墙的灼烧由友军自己承受。石化凝视按光环分走份额之前的完整攻击计算，因此其额外击杀和石化判定仍作用于友军。会被友军自身水之护盾吸收的攻击完全不分摊，而憎恶承受的那部分也永远不会对其判定破势。`,
    },
    "Forest Spellbook": {
        en: () => "Spell book: Courage ×3, Helping Hand ×1 (stack power 4+) and Summon Wolves ×2.",
        ru: () => "Книга заклинаний: «Храбрость» ×3, «Рука помощи» ×1 (сила отряда 4+) и «Призыв волков» ×2.",
        zh: () => "法术书：勇气×3、援手×1（部队强度4+）和召唤狼群×2。",
    },
    "Guiding Winds Aura": {
        en: ({ p, n }) =>
            `Ranged allies within 2 cells, the Dryad included, shoot ${n(p / 5)}% farther per stack power (${n(p)}% at full stack, shifted by luck; never more than 35%). Falloff bands are counted in whole cells, so the bonus only helps once it adds a whole cell (a stack-power-1 Dryad's 6.5 → 6.8 gains nothing); then it widens every band.`,
        ru: ({ p, n }) =>
            `Союзные стрелки в радиусе 2 клеток, включая Дриаду, стреляют на ${n(p / 5)}% дальше за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу; не больше 35%). Зоны штрафа дальности считаются в целых клетках, поэтому бонус помогает, только когда добавляет целую клетку (у Дриады с силой отряда 1 дальность 6,5 → 6,8 ничего не меняет); тогда он расширяет каждую зону.`,
        zh: ({ p, n }) =>
            `2格内的远程友军（包括树精自身）射程按每级部队强度提高${n(p / 5)}%（满编时${n(p)}%，受幸运修正；最多35%）。距离衰减区间按整格计算，因此只有加成凑满一整格时才有用（部队强度1的树精射程6.5 → 6.8，毫无收益）；凑满后会扩大每个区间。`,
    },
    Hamstring: {
        en: ({ p, n }) =>
            `Only on the Dryad's own attacks: ${n(p / 5)}% per stack power (${n(p)}% at full stack) plus 1% per point of luck to Hamstring a flying target: for its next 3 turns it cannot fly, walks around units and obstacles, and has −30% movement. A flyer Gravebound already grounded can still be Hamstrung. Magic resistance can resist it, a Peasant's Absorb Penalties can take it (where it does nothing — the Peasant doesn't fly), Magic Mirror can reflect it, and it isn't reapplied while active. With Quagmire (Rime Charm, Spit Ball) the slows multiply: ×0.7 × 0.75 = ×0.525 movement.`,
        ru: ({ p, n }) =>
            `Только в собственных атаках Дриады: ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе) плюс 1% за очко удачи на то, чтобы подрезать сухожилия летающей цели: её следующие 3 хода она не может летать, обходит отряды и препятствия пешком и теряет 30% движения. Летающий отряд, уже прижатый к земле «Могильными узами», всё равно можно подрезать. Сопротивление магии может защитить от эффекта, «Поглощение штрафов» Крестьянина — забрать его (где он ничего не делает: Крестьянин не летает), «Магическое зеркало» — отразить его; пока эффект действует, повторно он не накладывается. С «Трясиной» («Талисман инея», «Плевок») замедления перемножаются: ×0,7 × 0,75 = ×0,525 движения.`,
        zh: ({ p, n }) =>
            `仅限树精自身的攻击：有每级部队强度${n(p / 5)}%（满编时${n(p)}%）的几率使飞行目标断筋，每点幸运再加1%：在其接下来的3个回合内无法飞行，只能绕开单位和障碍步行，且移动力−30%。已被墓缚压制在地面的飞行单位仍可被断筋。魔法抗性可以抵抗它，农民的吸收惩罚可以将其接走（但对农民无效——农民不会飞行），魔镜可以将其反射，生效期间也不会重复施加。与泥沼（霜华护符、唾液弹）同时生效时，减速效果相乘：移动力×0.7 × 0.75 = ×0.525。`,
    },
    Handyman: {
        en: () => "This shooter's melee hits — attacks and retaliations — deal full damage instead of half.",
        ru: () => "Удары этого стрелка в ближнем бою — атаки и ответные удары — наносят полный урон, а не половину.",
        zh: () => "这名射手的近战攻击（主动攻击和反击）造成全额伤害，而非一半。",
    },
    "Heavy Armor": {
        en: ({ p, n }) =>
            `+${n(p / 5)}% base armor per stack power (+${n(p)}% at full stack, shifted by luck). The same percentage is added to all magic damage it takes — damage spells, Fire Wall, Fireforged burns, Chain Lightning, Fire Breath and Fire Shield.`,
        ru: ({ p, n }) =>
            `+${n(p / 5)}% к базовой броне за единицу силы отряда (+${n(p)}% при полной силе, с поправкой на удачу). Тот же процент добавляется ко всему получаемому магическому урону — от заклинаний урона, «Огненной стены», ожогов «Огнекованого меча», «Цепной молнии», «Огненного дыхания» и «Огненного щита».`,
        zh: ({ p, n }) =>
            `每级部队强度+${n(p / 5)}%基础护甲（满编时+${n(p)}%，受幸运修正）。所受的全部魔法伤害也会提高相同的百分比——伤害法术、火墙、火铸之剑的灼烧、连锁闪电、火焰吐息和火焰护盾。`,
    },
    "In Its Own World": {
        en: () =>
            "Any vined cell — from either side's Vine Throw — costs the Trent no steps, straight or diagonal. An enemy vine it stops on can still snare it.",
        ru: () =>
            "Любая клетка с лозой — от «Броска лозы» любой стороны — не стоит Тренту ни одного шага, ни по прямой, ни по диагонали. Вражеская лоза, на которой он остановился, всё равно может его опутать.",
        zh: () =>
            "任何藤蔓格——无论来自哪一方的藤蔓投掷——树人进入时都不消耗步数，无论直走还是斜走。若停在敌方藤蔓上，仍可能被其束缚。",
    },
    Infest: {
        en: () =>
            "When this unit's attack or retaliation wipes out the stack it fought, a one-creature Arachna Spider (from a level 1–3 victim) or Arachna Queen (from a level 4 victim) appears on your side, if there is room. A stack that resurrects (Angel) isn't wiped out, so it gives nothing — killing it again after its Resurrection is spent does.",
        ru: () =>
            "Когда атака или ответный удар этого отряда уничтожает противника целиком, на вашей стороне появляется Паук-арахна из одного существа (если жертва 1–3 уровня) или Королева арахн (если жертва 4 уровня), если есть место. Воскресающий отряд (Ангел) не считается уничтоженным, поэтому ничего не даёт — а повторное убийство после траты «Воскрешения» даёт.",
        zh: () =>
            "当此单位的攻击或反击消灭了与之交战的整支部队时，若有空位，你方会出现一个只有1个生物的蛛魔（受害者为1–3级时）或蛛魔女王（受害者为4级时）。会复活的部队（天使）不算被消灭，因此不会产生任何东西——在其复活用尽后再次将其消灭才会生效。",
    },
    "Large Caliber": {
        en: ({ p, n }) =>
            `Every unit in the 3×3 block around the landing cell — the target, other enemies and your own units — takes ${n(p / 5)}% per stack power (${n(p)}% at full stack, shifted by luck) of a normal shot, each with its own dodge roll. The shell flies over structures and smashes barrels in the block; a target that can shoot answers after all the damage lands.`,
        ru: ({ p, n }) =>
            `Каждый отряд в блоке 3×3 вокруг клетки попадания — цель, другие враги и ваши отряды — получает ${n(p / 5)}% за единицу силы отряда (${n(p)}% при полной силе, с поправкой на удачу) от обычного выстрела, каждый со своим броском уклонения. Снаряд летит поверх построек и разбивает бочки в блоке; цель, способная стрелять, отвечает после того, как нанесён весь урон.`,
        zh: ({ p, n }) =>
            `落点周围3×3区域内的每个单位——目标、其他敌人以及你自己的单位——都承受普通射击的每级部队强度${n(p / 5)}%（满编时${n(p)}%，受幸运修正）的伤害，并各自进行闪避判定。炮弹会飞越建筑物，并砸碎区域内的木桶；能够射击的目标会在所有伤害结算后进行反击。`,
    },
    "Lightning Spin": {
        en: () =>
            "Every attack and retaliation strikes all enemies touching the Hydra — except a Manticore whose Terrifying Gaze has frightened it — each with its own dodge roll, and the Hydra's attacks can't be answered while it isn't Broken.",
        ru: () =>
            "Каждая атака и каждый ответный удар бьют всех врагов, стоящих вплотную к Гидре, — кроме Мантикоры, чей «Устрашающий взгляд» её напугал, — каждого со своим броском уклонения, а на атаки Гидры нельзя ответить, пока на ней нет «Разлома».",
        zh: () =>
            "每次攻击和反击都会打击所有紧贴九头蛇的敌人——用恐惧凝视吓住它的蝎狮除外——每个敌人各自进行闪避判定；只要九头蛇未处于破势状态，其攻击就不会遭到反击。",
    },
    "Limited Supply": {
        en: () =>
            "The quiver holds only its full size × stack power / 5 arrows, rounded down — 2/4/6/8/10 of the Arbalester's 10 at stack power 1–5 — plus any Rallying Volley Blessing arrows; arrows above a lowered cap are lost for good.",
        ru: () =>
            "Колчан вмещает лишь полный запас × сила отряда / 5 стрел с округлением вниз — 2/4/6/8/10 из 10 у Арбалетчика при силе отряда 1–5, — плюс стрелы от «Благословения слаженного залпа»; стрелы сверх сниженного предела пропадают навсегда.",
        zh: () =>
            "箭袋只能容纳满额×部队强度/5支箭矢，向下取整——弩手的10支箭在部队强度1–5时分别为2/4/6/8/10支——再加上齐射号令祝福提供的箭矢；上限降低后，超出的箭矢会永久失去。",
    },
    "Luck Blessing": {
        en: () =>
            "While a Leprechaun is alive and not Broken, every ally on the battlefield, including the Leprechaun, gains +2/4/6/8/10 luck at stack power 1–5. The bonus adds to existing luck, capped at +10 total. Only the strongest living source applies; splitting does not add the bonuses together. Misfortune sets a blessed unit's luck to 0. Each point of luck means about 1% less attack damage taken and +1 point on ability chances.",
        ru: () =>
            "Пока Лепрекон жив и на нём нет «Разлома», каждый союзник на поле, включая самого Лепрекона, получает +2/4/6/8/10 к удаче при силе отряда 1–5. Бонус прибавляется к текущей удаче с общим пределом +10. Действует только сильнейший живой источник; разделение отряда не складывает бонусы. «Невезение» обнуляет удачу благословлённого отряда. Каждое очко удачи — это примерно на 1% меньше получаемого урона от атак и +1 пункт к шансам способностей.",
        zh: () =>
            "只要矮妖精存活且未处于破势状态，战场上的每个友军（包括矮妖精自身）在部队强度1–5时获得+2/4/6/8/10幸运。此加成与现有幸运相加，总值上限为+10。只有最强的存活来源生效；拆分部队不会使加成叠加。厄运会将受祝福单位的幸运设为0。每点幸运约使受到的攻击伤害减少1%，并使技能几率+1个百分点。",
    },
    "Lucky Strike": {
        en: ({ p, n }) =>
            `Every hit — shots, retaliations, second strikes, splash and spin hits — has ${n(p / 5)}% per stack power plus 1% per point of luck to deal ${n(p / 5)}% per stack power plus 1% per point of luck more damage: ${n(p)}% for +${n(p)}% at full stack.`,
        ru: ({ p, n }) =>
            `Каждое попадание — выстрелы, ответные удары, вторые удары, удары по площади и вихрем — с шансом ${n(p / 5)}% за единицу силы отряда плюс 1% за очко удачи наносит на ${n(p / 5)}% за единицу силы отряда плюс 1% за очко удачи больше урона: при полной силе — шанс ${n(p)}% на +${n(p)}%.`,
        zh: ({ p, n }) =>
            `每次命中——射击、反击、第二击、溅射和回旋命中——都有每级部队强度${n(p / 5)}%、每点幸运再加1%的几率，使伤害提高每级部队强度${n(p / 5)}%、每点幸运再加1%：满编时为${n(p)}%几率使伤害+${n(p)}%。`,
    },
};
