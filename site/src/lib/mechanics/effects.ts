import effectsJson from "@heroesofcrypto/common/src/configuration/effects.json";

import { renderNote, type NoteLanguage, type NoteSpec } from "./format";

const EFFECT_NOTES: Readonly<Record<string, NoteSpec>> = {
    Stun: {
        en: () =>
            "The unit skips its next turn and can't retaliate until then — the skipped turn costs it 1 morale, like any skip; an active stun is never extended. Applied by Stun (Orc, Squire) — ×1.5 against Mechanism, lowered by status resistance — and by the stun outcome of a Blacksmith's Craft, which status resistance doesn't lower.",
        ru: () =>
            "Отряд пропускает следующий ход и до него не может отвечать — пропущенный ход стоит ему 1 морали, как любой пропуск; действующее оглушение не продлевается. Накладывается способностью «Оглушение» (Орк, Оруженосец) — ×1,5 против отрядов с «Механизмом», с учётом сопротивления статусам — и исходом «оглушение» у «Ковки» Кузнеца, который сопротивление статусам не снижает.",
        zh: () =>
            "该单位跳过下一回合，在此之前无法反击——与任何跳过一样，跳过的回合使其损失1点士气；生效中的眩晕不会被延长。来源：「眩晕」（兽人、侍从）——对「机械」单位×1.5，受状态抗性削弱；以及铁匠「锻造」的眩晕结果，后者不受状态抗性削弱。",
    },
    Freeze: {
        en: () =>
            "The unit skips its next 2 turns and can't retaliate; each skipped turn costs it 1 morale. Applied by Craft-forged Frozen Bow and Frozen Sword — ×1.5 against Mechanism, lowered by status resistance; magic resistance doesn't help.",
        ru: () =>
            "Отряд пропускает 2 следующих хода и не может отвечать; каждый пропущенный ход стоит ему 1 морали. Накладывается «Кованым ледяным луком» и «Кованым ледяным мечом», которые выковывает «Ковка», — ×1,5 против отрядов с «Механизмом», с учётом сопротивления статусам; сопротивление магии не помогает.",
        zh: () =>
            "该单位跳过接下来的2个回合且无法反击；每跳过一个回合损失1点士气。来源：「锻造」打造的「锻造·冰霜之弓」与「锻造·冰霜之剑」——对「机械」单位×1.5，受状态抗性削弱；魔法抗性无效。",
    },
    Blindness: {
        en: () =>
            "The unit skips its next 2 turns and can't retaliate — each skipped turn costs it 1 morale; taking damage doesn't wake it. Applied by the Unicorn's Blindness; mind resistance lowers the chance, and Madness and Mechanism units are immune.",
        ru: () =>
            "Отряд пропускает 2 следующих хода и не может отвечать — каждый пропущенный ход стоит ему 1 морали; полученный урон его не будит. Накладывается «Слепотой» Единорога; сопротивление эффектам Разума снижает шанс, у отрядов с «Безумием» и «Механизмом» иммунитет.",
        zh: () =>
            "该单位跳过接下来的2个回合且无法反击——每跳过一个回合损失1点士气；受到伤害也不会使其清醒。来源：独角兽的「致盲」；精神抗性会降低几率，「疯狂」与「机械」单位免疫。",
    },
    "Boar Saliva": {
        en: ({ p, n }) =>
            `For 3 laps the unit misses (${n(p)} + the Boar's luck + Might's Abilities power synergy) × Boar stack power / 5 % of its melee attacks, shots and retaliations (${n(p)}% at full stack before luck and synergy), rolled separately from other misses. Every landed melee hit of the Frenzied Boar applies it unless it is already active; it is a Mind effect, so mind resistance can shrug it off and Madness and Mechanism are immune.`,
        ru: ({ p, n }) =>
            `3 круга отряд промахивается в (${n(p)} + удача Вепря + синергия Мощи «Сила способностей») × сила отряда Вепря / 5 % своих атак в ближнем бою, выстрелов и ответов (${n(p)}% при полной силе без учёта удачи и синергии), отдельным броском от других промахов. Каждое попадание Бешеного вепря в ближнем бою накладывает эффект, если он ещё не действует; это эффект Разума, поэтому сопротивление эффектам Разума может его сбросить, а у отрядов с «Безумием» и «Механизмом» иммунитет.`,
        zh: ({ p, n }) =>
            `持续3轮，该单位的近战攻击、射击和反击有（${n(p)} + 野猪的幸运 + 力量羁绊「技能强度」）× 野猪部队强度 / 5 %落空（满编时未计幸运与羁绊为${n(p)}%），与其他落空判定分开掷骰。狂暴野猪每次命中近战攻击都会施加此效果，除非其已生效；这是精神效果，精神抗性可以将其抵消，「疯狂」与「机械」单位免疫。`,
    },
    "Shatter Armor": {
        en: () =>
            "Each melee attack by a Nomad strips stack power + luck / 10 armor (×1.5 against Mechanism) with no resist roll; the amounts stack, each hit resets the total to 3 laps, and armor never drops below 1.",
        ru: () =>
            "Каждая атака Кочевника в ближнем бою снимает сила отряда + удача / 10 брони (×1,5 против отрядов с «Механизмом») без броска сопротивления; величины складываются, каждое попадание заново выставляет сумме срок в 3 круга, а броня не опускается ниже 1.",
        zh: () =>
            "游牧民每次近战攻击都会削减（部队强度 + 幸运 / 10）点护甲（对「机械」单位×1.5），没有抗性判定；削减量可叠加，每次命中都会将总量的持续时间重置为3轮，护甲最低降至1。",
    },
    Poison: {
        en: () =>
            "Lasts the whole fight unless an allied Monk's Absolving Arrow lifts it. At the start of each of its turns — including the second one after an Hourglass wait — the unit loses the poison amount, ignoring armor and magic resistance. A hit from a unit inside a Wyvern's Venom Cloud poisons for 20% of the damage dealt (±1% per point of the hitter's luck). Arachna Queen's Predatory Assimilation poisons its own landed direct hits for 25% (±1% per point of its luck), and the two stack with each other. Each later poisoning adds half its amount to the tick, or lifts the tick to the new amount if that is higher — a 40 tick hit by a 30 poison becomes 40 + 15 = 55, by a 100 poison 100. Mechanism units are immune.",
        ru: () =>
            "Действует до конца боя, если его не снимет «Очищающая стрела» союзного Монаха. В начале каждого своего хода — включая повторный ход после ожидания — отряд теряет величину яда без учёта брони и сопротивления магии. Удар отряда, стоящего в «Ядовитом облаке» Виверны, отравляет на 20% нанесённого урона (±1% за очко удачи ударившего). «Хищная ассимиляция» Королевы арахн отравляет её собственные прямые попадания на 25% (±1% за очко её удачи), и эти два яда складываются. Каждое следующее отравление добавляет к урону яда за ход половину своей величины или поднимает его до новой величины, если она больше, — яд 40 после отравления на 30 становится 40 + 15 = 55, а после отравления на 100 — 100. У отрядов с «Механизмом» иммунитет.",
        zh: () =>
            "持续整场战斗，除非友方修道士的「赦罪之箭」将其解除。在其每个回合开始时——包括用沙漏等待后的第二次行动——该单位都会损失等同毒量的生命值，无视护甲与魔法抗性。位于双足飞龙「毒云」中的单位命中目标时，会按所造成伤害的20%施毒（攻击者每点幸运±1%）。蛛魔女王的「掠食同化」会使其自身命中的直接攻击按25%施毒（其每点幸运±1%），两者可以叠加。之后每次施毒会将其毒量的一半加到每回合毒伤上，若新毒量更高则直接提升至新毒量——每回合毒伤40的单位再中30点毒会变为40 + 15 = 55，再中100点毒则变为100。「机械」单位免疫。",
    },
    "Pegasus Light": {
        en: ({ p }) =>
            `For 1 lap every unit that lands a hit on the marked enemy gains ${p} + the Pegasus's luck morale (units with locked morale gain nothing). Every landed melee hit or retaliation of a Pegasus applies it unless it is already on the target.`,
        ru: ({ p }) =>
            `1 круг каждый отряд, попавший по помеченному врагу, получает (${p} + удача Пегаса) к морали (отряды с зафиксированной моралью — ничего). Накладывается каждым попаданием Пегаса в ближнем бою или ответом, если метки на цели ещё нет.`,
        zh: ({ p }) =>
            `持续1轮，每个命中被标记敌人的单位获得（${p} + 天马的幸运）点士气（士气被锁定的单位不获得）。天马每次命中的近战攻击或反击都会施加此效果，除非目标身上已有。`,
    },
    Paralysis: {
        en: ({ p, n }) =>
            `For 1 lap the unit can't move, and its weapon hits — attacks, retaliations, shots, second strikes and splash — deal (${n(p)} + the Mantis's luck + Might's Abilities power synergy) × Mantis stack power / 5 % less (${n(p)}% at full stack before luck and synergy; ×1.5 against Mechanism). Spells and Fire Breath keep full damage. It can still strike adjacent enemies, shoot and cast.`,
        ru: ({ p, n }) =>
            `1 круг отряд не может двигаться, а его удары оружием — атаки, ответы, выстрелы, вторые удары и удары по площади — наносят на (${n(p)} + удача Богомола + синергия Мощи «Сила способностей») × сила отряда Богомола / 5 % меньше урона (${n(p)}% при полной силе без учёта удачи и синергии; ×1,5 против отрядов с «Механизмом»). Заклинания и «Огненное дыхание» бьют в полную силу. Бить соседних врагов, стрелять и применять заклинания он по-прежнему может.`,
        zh: ({ p, n }) =>
            `持续1轮，该单位无法移动，其武器命中——攻击、反击、射击、第二次攻击与溅射——造成的伤害降低（${n(p)} + 螳螂的幸运 + 力量羁绊「技能强度」）× 螳螂部队强度 / 5 %（满编时未计幸运与羁绊为${n(p)}%；对「机械」单位×1.5）。法术与「火焰吐息」仍造成全额伤害。它仍可攻击相邻敌人、射击和施法。`,
    },
    "Deep Wounds": {
        en: () =>
            "Not used up by the next attack: every melee hit or retaliation from a Deep Wounds unit adds its amount to the wounds and resets them to 3 laps, and every attacker holding a Deep Wounds card deals the wound total as extra percent damage to this target. Wounding Charm gives Level 1 to a whole army.",
        ru: () =>
            "Не тратится следующей атакой: каждый удар или ответ в ближнем бою отряда с «Глубокими ранами» добавляет свою величину к ранам и заново выставляет им срок в 3 круга, а каждый атакующий с картой «Глубоких ран» наносит этой цели дополнительный урон в процентах, равный сумме ран. «Ранящий талисман» даёт всей армии «Глубокие раны» 1-го уровня.",
        zh: () =>
            "不会被下一次攻击消耗：拥有「深度创伤」的单位每次近战命中或反击都会把自身数值叠加到创伤上，并将其持续时间重置为3轮；每个持有「深度创伤」卡牌的攻击者对该目标额外造成等同创伤总值的百分比伤害。「创伤护符」使全军获得「深度创伤（1级）」。",
    },
    Aggr: {
        en: () =>
            "For 1 lap the unit may attack — melee, shots, targeted spells — and retaliate only against the Pikeman that provoked it, and can't attack the mountain; it ends early if that Pikeman dies. Mind: Madness and Mechanism units are immune.",
        ru: () =>
            "1 круг отряд может атаковать — в ближнем бою, выстрелом, заклинанием на цель — и отвечать только тому Копейщику, который его спровоцировал, и не может атаковать гору; эффект кончается раньше, если этот Копейщик погиб. Разум: у отрядов с «Безумием» и «Механизмом» иммунитет.",
        zh: () =>
            "持续1轮，该单位只能攻击（近战、射击、指向性法术）和反击挑衅它的枪兵，且不能攻击山体；若该枪兵阵亡，效果提前结束。精神：「疯狂」与「机械」单位免疫。",
    },
    Break: {
        en: () =>
            "For 2 laps all of the unit's abilities are off — including the auras and blessings it projects and its elemental and mind immunities — and it can't cast spells. Only attacks apply it, never spells: Chaos's Break on Attack synergy gives every weapon hit a chance. While it is active another Break can't land, except from a retaliation or a counter-shot on the attacker, which can renew it; a Broken Efreet or Black Dragon loses Fire Element.",
        ru: () =>
            "2 круга все способности отряда отключены — включая ауры и благословения, которые он даёт, и его стихийные иммунитеты и иммунитет к Разуму, — и он не может применять заклинания. Накладывается только атаками, не заклинаниями: синергия Хаоса «Разлом при атаке» даёт шанс каждому удару оружием. Пока «Разлом» действует, повторно он не накладывается — кроме как ответом или ответным выстрелом по атакующему, которые могут его обновить; Ифрит или Чёрный дракон под «Разломом» теряют «Стихию огня».",
        zh: () =>
            "持续2轮，该单位的所有技能失效——包括其提供的光环与祝福，以及元素免疫和精神免疫——且无法施放法术。只有攻击能施加破势，法术不能：混沌羁绊「攻击附带破势」使每次武器命中都有几率触发。生效期间无法再次施加破势，但对攻击者的反击或反击射击可以将其刷新；处于破势状态的伊夫利特或黑龙会失去「火元素」。",
    },
    "Terrifying Gaze": {
        en: () =>
            "For 1 lap the unit can't attack, shoot at or retaliate against the Manticore that frightened it, but may attack anyone else; spells aren't blocked. Mind: Madness and Mechanism units are immune.",
        ru: () =>
            "1 круг отряд не может атаковать напугавшую его Мантикору, стрелять в неё и отвечать ей, но может бить любого другого; заклинания не запрещены. Разум: у отрядов с «Безумием» и «Механизмом» иммунитет.",
        zh: () =>
            "持续1轮，该单位无法攻击、射击或反击恐吓它的蝎狮，但可以攻击其他任何目标；法术不受限制。精神：「疯狂」与「机械」单位免疫。",
    },
};

export const effectNote = (name: string, language: NoteLanguage): string | undefined => {
    const raw = (effectsJson as unknown as Record<string, { power?: number }>)[name];
    return renderNote(EFFECT_NOTES[name], raw?.power ?? 0, language);
};

/**
 * How effect durations count, shared by every effect and timed spell. A lap on an effect is a turn of the
 * unit carrying it, which is why "3 laps" can outlast three rounds when the unit waits or is skipped.
 */
export const DURATION_NOTE: Readonly<Record<NoteLanguage, string>> = {
    en: "An N-lap effect covers the holder's next N turns: it counts down when the holder ends a turn (a skipped turn counts, an Hourglass wait does not), and usually gets one lap more when applied to the unit whose turn it is. While a stack is on Morale its buffs don't count down; on Dismorale its debuffs and effects don't. 15 laps means the whole fight.",
    ru: "Эффект на N кругов покрывает следующие N ходов владельца: он убывает, когда владелец заканчивает ход (пропущенный ход считается, ожидание — нет), и обычно длится на круг дольше, если наложен на отряд, чей сейчас ход. При высокой морали положительные эффекты отряда не убывают, при упадке духа не убывают его отрицательные и прочие эффекты. 15 кругов — это весь бой.",
    zh: "持续N轮的效果覆盖持有者接下来的N个回合：持有者每结束一个回合就减少1轮（跳过的回合计入，沙漏等待不计入），施加给当前正在行动的单位时通常多持续1轮。部队士气高昂时其增益不会递减；士气低落时其减益与效果不会递减。15轮即为整场战斗。",
};
