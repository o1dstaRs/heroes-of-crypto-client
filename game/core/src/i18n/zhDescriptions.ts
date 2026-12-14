/** Simplified Chinese game descriptions keyed by their English template ({} = a live number, in order). */
export const ZH_DESCRIPTIONS: Readonly<Record<string, string>> = {
    "+{} Attack from enemy stacks destroyed.": "因消灭敌方部队获得+{}攻击。",
    "+{} armor": "+{}护甲",
    "+{} attack": "+{}攻击",
    "50% chance per cast to add +1 armor (stacks); otherwise +0. Existing bonuses are kept. Requires stack power 1.":
        "每次施放有50%几率使护甲+1（可叠加），否则+0。已有加成保留。需要部队强度1。",
    "50% chance per cast to add +1 attack (stacks); otherwise +0. Existing bonuses are kept. Requires stack power 1.":
        "每次施放有50%几率使攻击+1（可叠加），否则+0。已有加成保留。需要部队强度1。",
    "50% of the initial units supply will be restored after full stack death.\nCan be cast to resurrect fallen ally units on the battlefield (never a Mechanism unit)":
        "部队全灭后，恢复初始生物数量的50%。\n可施放以复活战场上阵亡的友方单位（机械单位除外）",
    "A creature stepping onto a smoked cell disperses the smoke from that cell.":
        "生物踏入烟雾格时，会驱散该格的烟雾。",
    "A field primer of offensive magic — the first two pages every war college teaches.\nGrants the caster the following spells:\nFire Strike and Meteorite":
        "一本进攻魔法的野战入门书——每所军事学院最先教授的两页。\n施法者获得以下法术：\n火焰打击和陨石",
    "A flying unit cannot fly and walks, its movement range reduced by 30%.":
        "飞行单位无法飞行，只能步行，移动范围降低30%。",
    "A flying unit cannot fly and walks.": "飞行单位无法飞行，只能步行。",
    "A flying unit standing in this web when its turn starts cannot move that turn.":
        "回合开始时位于此蛛网中的飞行单位，该回合无法移动。",
    "A landed melee attack or retaliation permanently reduces the struck unit's base attack by {}":
        "命中的近战攻击或反击会使被击中单位的基础攻击永久降低{}",
    "A non-flying creature pays 1 extra step to cross a vined cell.": "非飞行生物穿过藤蔓格需额外消耗1步。",
    "A unit's second attack deals {}% extra damage.": "单位的第二次攻击额外造成{}%伤害。",
    "Absorbs {}% of the physical damage dealt to allies within range.\nAbsorption cannot exceed the protected stack's remaining HP.\nThe absorbed damage is recalculated against the owner's armor\nand dealt to the owner instead. Magical damage is not absorbed.":
        "吸收范围内友军所受物理伤害的{}%。\n吸收量不超过受保护部队的剩余生命值。\n被吸收的伤害会按持有者的护甲重新计算，\n改由持有者承受。魔法伤害不会被吸收。",
    "Active while an allied source is alive and not Broken; only the strongest source applies.":
        "友方来源存活且未处于破势状态时生效；多个来源仅取最强者。",
    "Active while an allied source is alive; only the strongest source applies.":
        "友方来源存活时生效；多个来源仅取最强者。",
    "Active while an allied unit with Angelic Host Blessing is alive.": "拥有天使军团祝福的友方单位存活时生效。",
    "Active while an allied unit with Arcane Ward Blessing is alive.": "拥有奥术结界祝福的友方单位存活时生效。",
    "Active while an allied unit with Arrows Wingshield Blessing is alive.": "拥有箭矢翼盾祝福的友方单位存活时生效。",
    "Active while an allied unit with Sharpened Weapons Blessing is alive.": "拥有利刃祝福的友方单位存活时生效。",
    "Active while an allied unit with Warding Mane Blessing is alive.": "拥有护佑鬃毛祝福的友方单位存活时生效。",
    "Adds 25% of additional damage to all allies.": "所有友军额外造成25%伤害。",
    "Adds 30% of additional damage to an ally.": "使一个友方单位额外造成30%伤害。",
    "Adds {}% to all magic damage the target deals.": "目标造成的所有魔法伤害提高{}%。",
    "Affected allies apply {}% of their attack damage to the target as Poison. Poisoning an already poisoned enemy stacks: +50% poison damage per stack.":
        "受影响的友军会将其攻击伤害的{}%以中毒形式施加于目标。对已中毒的敌人再次施毒可叠加：每层+50%中毒伤害。",
    "Affected enemy units are unable to use range attacks": "受影响的敌方单位无法进行远程攻击",
    "Affected enemy units are unable to use range attacks.": "受影响的敌方单位无法进行远程攻击。",
    "Air magic: it passes straight through a Wind Element.": "风系魔法：对风元素无效，会直接穿过。",
    "All allied ranged units, including this unit, gain +{} shots once, anywhere on the battlefield.\nDoes not stack with other Rallying Volley Blessings.":
        "所有友方远程单位（包括此单位）无论位于战场何处，均一次性获得+{}射击次数。\n不与其他齐射号令祝福叠加。",
    "All allies receive {} additional movement steps": "所有友军获得{}点额外移动步数，",
    "All army units can cross and stand in lava. Moving through or flying over lava grants Made of Fire (+10% to stats and ability power) for 2 laps, even when landing on dry ground.":
        "全军单位均可穿越熔岩并停留其中。穿过或飞越熔岩会获得火焰之躯（属性和技能强度+10%），持续2轮，即使落在干燥地面上也同样生效。",
    "All flying units gain 4 of base armor points while losing 4 movement points, including enemies.":
        "所有飞行单位（包括敌方）获得4点基础护甲，同时失去4点移动力。",
    "Allied archers ignore the range penalty and always deal full damage (1/1). A shot through Smoke is still halved (1/2).":
        "友方弓手无视距离惩罚，始终造成全额伤害（1/1）。穿过烟雾的射击仍减半（1/2）。",
    "Allied non flying units within the aura's range gain +{} movement distance.":
        "光环范围内的友方非飞行单位获得+{}移动距离。",
    "Allies the arrow passes through are absolved of one negative effect with a {}% chance;\neach further effect on the same ally is half as likely to be lifted as the one before":
        "箭矢穿过的友军有{}%几率被解除一个负面效果；\n同一友军身上每个后续效果被解除的几率均为前一个的一半",
    "Allies within 2 cells apply {}% of their attack damage to the target as Poison\nPoisoning an already poisoned enemy stacks: +50% poison damage per stack":
        "2格内的友军会将其攻击伤害的{}%以中毒形式施加于目标\n对已中毒的敌人再次施毒可叠加：每层+50%中毒伤害",
    "Allies within 2 cells have a separate {}% chance to stun the enemy they hit for 1 turn":
        "2格内的友军另有{}%几率使被其击中的敌人眩晕1回合",
    "Allies within range deal +{}% magic damage.": "范围内的友军魔法伤害+{}%。",
    "Allies within range gain +{} base attack and armor": "范围内的友军获得+{}基础攻击和护甲",
    "Allies within range gain +{} base attack and armor.": "范围内的友军获得+{}基础攻击和护甲。",
    "Allies within range gain maximum luck.": "范围内的友军获得最大幸运。",
    "Allies within range gain {} additional moving distance.": "范围内的友军额外获得{}移动距离。",
    "Allows the caster to access the following spells:\nFire Wall, Empower": "施法者可使用以下法术：\n火墙、赋能",
    "Allows the caster to access the following spells:\nHeal, Spiritual Armor, Blessing, Mass Heal":
        "施法者可使用以下法术：\n治疗、灵魂护甲、祝福、群体治疗",
    "Allows the caster to access the following spells:\nSmoke, Misfortune, Fireforged Sword, Fireball":
        "施法者可使用以下法术：\n烟雾、厄运、火铸之剑、火球术",
    "Angelic Host Blessing grants +{} attack, +{} defense and +{} movement distance.":
        "天使军团祝福提供+{}攻击、+{}防御和+{}移动距离。",
    "Any ranged attack (either side) whose arrow path crosses a smoked cell deals HALF damage (its range divisor doubles: full -> 1/2, 1/2 -> 1/4).":
        "任何远程攻击（无论敌我）的弹道穿过烟雾格时，伤害减半（距离除数翻倍：全额 -> 1/2，1/2 -> 1/4）。",
    "Applies Deep Wounds effect on attack or response\nto deal {}% more damage next time. Only for the ability owner. The effect stacks":
        "攻击或反击时施加深度创伤效果，\n下次对其造成的伤害提高{}%。仅对技能持有者生效。效果可叠加",
    "Applying Boar Saliva (Mind) to an enemy gives them a {}% chance to miss their physical attack":
        "对敌人施加野猪唾液（精神），使其物理攻击有{}%几率落空",
    "Applying Pegasus Light to an enemy. Each unit attacking it will receive +{} morale":
        "对敌人施加天马之光。每个攻击它的单位获得+{}士气",
    "Arcane Ward Blessing grants {}% magic defence.": "奥术结界祝福提供{}%魔法防御。",
    "Area attacks count too: a pierce, a splash, a spin or a bounce burns each creature for its own share.":
        "范围攻击同样适用：穿透、溅射、回旋或弹射命中的每个生物，均按各自承受的伤害被灼烧。",
    "Arrows Wingshield Blessing grants a +{}% defense bonus against ranged attacks.":
        "箭矢翼盾祝福使对远程攻击的防御+{}%。",
    "Artifact. +{}% healing and resurrection; the Troll's ability is not consumed.":
        "神器。治疗和复活效果+{}%；巨魔的技能不会被消耗。",
    "Artifact. A unit's second attack deals +{}% damage.": "神器。单位的第二次攻击伤害+{}%。",
    "Artifact. All army units can cross and stand in lava. Moving through or flying over lava grants Made of Fire (+10% to stats and ability power) for 2 laps, even when landing on dry ground.":
        "神器。全军单位均可穿越熔岩并停留其中。穿过或飞越熔岩会获得火焰之躯（属性和技能强度+10%），持续2轮，即使落在干燥地面上也同样生效。",
    "Artifact. Allied archers ignore the range penalty and always deal full damage (1/1). A shot through Smoke is still halved (1/2).":
        "神器。友方弓手无视距离惩罚，始终造成全额伤害（1/1）。穿过烟雾的射击仍减半（1/2）。",
    "Artifact. Attacks have a {}% chance per enemy to inflict Gravebound, chaining through connected enemies up to 3 links away: −25% movement for [] laps, and a flying unit cannot fly and walks. Failed rolls do not stop the chain.":
        "神器。攻击时对每个敌人有{}%几率施加墓缚，并沿相连的敌人传递，最多3环：移动力−25%，持续[]轮，且飞行单位无法飞行，只能步行。判定失败不会中断传递。",
    "Artifact. Boosts the army's defense by {}%.": "神器。军队防御提高{}%。",
    "Artifact. Cursed: +{} attack but -[] defense.": "神器。诅咒：+{}攻击，但-[]防御。",
    "Artifact. Cursed: +{} luck but -[] morale.": "神器。诅咒：+{}幸运，但-[]士气。",
    "Artifact. Cursed: +{}% HP but -[]% attack.": "神器。诅咒：+{}%生命值，但-[]%攻击。",
    "Artifact. Enemy stacks this unit destroys explode, damaging other enemies next to them for {}% of the killing blow's actual damage, with a minimum of [] damage per attacker stack power. Your allies are not damaged.":
        "神器。被此单位消灭的敌方部队会爆炸，对其相邻的其他敌人造成致命一击实际伤害的{}%，最低伤害按攻击方部队强度计算，每级[]点。不会伤及友军。",
    "Artifact. Grants +{} movement, +[] morale, and +<> armor.": "神器。提供+{}移动力、+[]士气和+<>护甲。",
    "Artifact. Grants Deep Wounds Level 1: each attack or response stacks +{}% damage on the target.":
        "神器。获得深度创伤（1级）：每次攻击或反击都会在目标身上叠加+{}%伤害。",
    "Artifact. Grants flying units +{} movement and +[] armor.": "神器。飞行单位获得+{}移动力和+[]护甲。",
    "Artifact. Grants melee units +{} movement.": "神器。近战单位获得+{}移动力。",
    "Artifact. Grants the whole army an additional {}% defense (melee and ranged).":
        "神器。全军额外获得{}%防御（近战和远程）。",
    "Artifact. Grants the whole army an extra {}% magic defense roll, combined with each unit's own defense instead of added to it.":
        "神器。全军额外获得一次{}%的魔法防御判定，与各单位自身的防御组合计算，而非直接相加。",
    "Artifact. Grants your army +{}% ranged attack and +[]% melee attack.":
        "神器。你的军队获得+{}%远程攻击和+[]%近战攻击。",
    "Artifact. Grants your army +{}% status and mind resistance.": "神器。你的军队获得+{}%状态抗性和精神抗性。",
    "Artifact. Increases all magic damage dealt by the entire army by {}%.": "神器。全军造成的所有魔法伤害提高{}%。",
    "Artifact. Increases non-magical (physical) AOE damage by {}% at impact, then reduced by status resistance.":
        "神器。非魔法（物理）范围伤害在命中时提高{}%，之后再受状态抗性削减。",
    "Artifact. Increases the army's defense by {}.": "神器。军队防御提高{}。",
    "Artifact. Increases the army's luck by {}.": "神器。军队幸运提高{}。",
    "Artifact. Increases the power of non-healing castable buffs allied units apply to allies by {}%. Increases Blacksmith's Craft chances for a double attack or a frozen weapon by the same percentage. Does not affect healing, resurrection, augments, artifacts, auras, or passive effects.":
        "神器。友方单位对友军施放的非治疗类增益效果强度提高{}%。铁匠的锻造获得双重攻击或冰霜武器的几率也提高相同百分比。不影响治疗、复活、强化、神器、光环或被动效果。",
    "Artifact. Increases this unit's base attack by {}.": "神器。此单位的基础攻击提高{}。",
    "Artifact. Ranged attacks have a {}% chance to make one extra attack.": "神器。远程攻击有{}%几率额外攻击一次。",
    "Artifact. Ranged units gain +{} attack.": "神器。远程单位获得+{}攻击。",
    "Artifact. {}% chance for any attack to slow the target for [] laps.":
        "神器。任何攻击都有{}%几率使目标减速，持续[]轮。",
    "At battle start, surrounds every allied stack with a shared ring of fire.\nBlocks fire damage without breaking. Absorbs the first other hit, then every allied ring dissolves.\nWater Element attacks and water magic bypass absorption, deal damage and dissolve every ring. Once per battle; does not stack.":
        "战斗开始时，为每支友方部队环绕一圈共享的火环。\n可阻挡火焰伤害且不会破裂。吸收第一次非火焰攻击后，所有友方火环随即消散。\n水元素的攻击和水系魔法无视吸收，照常造成伤害并使所有火环消散。每场战斗一次；不可叠加。",
    "Attacks all enemies around with {}% damage. The unit's attacks are not responded":
        "以{}%的伤害攻击周围所有敌人。此单位的攻击不会遭到反击",
    "Automatically restores health up to its maximum HP at the start of its turn. Can be gifted":
        "在其回合开始时自动将生命值恢复至上限。可赠予友军",
    "Base armor permanently reduced by {}.": "基础护甲永久降低{}。",
    "Base attack permanently reduced by {} by Dulling Defense.": "受钝化防御影响，基础攻击永久降低{}。",
    "Bless an ally to ensure it always inflicts the maximum possible damage.":
        "祝福一个友方单位，使其始终造成最大伤害。",
    "Boosts the entire army's defense by an additional {}%.": "全军防御额外提高{}%。",
    "Burns through the enemy with Fire for {}% damage,\nwhere distance equals to the size of the unit":
        "以火焰贯穿敌人，造成{}%伤害，\n贯穿距离等于单位的体型",
    "Bursts into flame around an enemy in line of sight, dealing {} damage.":
        "在视线内的一个敌人周围燃起烈焰，造成{}点伤害。",
    "Calls a meteor shower down on the battlefield, dealing {} damage.": "召唤流星雨降临战场，造成{}点伤害。",
    "Calls a meteorite down on any 2x2 block of the battlefield.": "召唤一颗陨石砸向战场上任意2×2区域。",
    "Calls lightning down on an enemy anywhere on the battlefield, dealing {} damage.":
        "召唤闪电劈向战场上任意位置的一个敌人，造成{}点伤害。",
    "Craft (2x2 allies, needs stack power 4). Each ally:\nDouble Attack {}%, Frozen weapon {}%, Stun {}%, nothing {}%.":
        "锻造（2×2范围内的友军，需要部队强度4）。每个友军：\n双重攻击{}%，冰霜武器{}%，眩晕{}%，无效果{}%。",
    "Craft allies in a 2x2 area: each may gain a second attack, a frozen weapon, be stunned, or nothing.":
        "锻造2×2区域内的友军：每个友军可能获得第二次攻击、冰霜武器、陷入眩晕，或无事发生。",
    "Crafted: lands a second attack with {}% of the calculated damage": "锻造：追加第二次攻击，造成计算伤害的{}%",
    "Crafted: lands a second shot with {}% of the calculated damage": "锻造：追加第二次射击，造成计算伤害的{}%",
    "Crafted: on attack, {}% chance to freeze an enemy (Status) for 2 turns":
        "锻造：攻击时有{}%几率冰冻敌人（状态）2回合",
    "Curse an enemy so it always inflicts the minimum possible damage.": "诅咒一个敌人，使其始终造成最小伤害。",
    "Cursed: +{} attack but -[] defense for the whole army.": "诅咒：全军+{}攻击，但-[]防御。",
    "Cursed: +{} luck but -[] morale for the whole army.": "诅咒：全军+{}幸运，但-[]士气。",
    "Cursed: +{}% HP but -[]% attack for the whole army.": "诅咒：全军+{}%生命值，但-[]%攻击。",
    "Cursed: attacks have a {}% chance per enemy to inflict Gravebound on the target and connected enemies up to <> links away, reducing movement by 25% for [] laps; a flying unit cannot fly and walks. Failed rolls do not stop the chain. Every unit in your army loses {} movement step.":
        "诅咒：攻击时对每个敌人有{}%几率施加墓缚，作用于目标及最多相隔<>环的相连敌人，使其移动力降低25%，持续[]轮；飞行单位无法飞行，只能步行。判定失败不会中断传递。你军队中的每个单位移动步数-{}。",
    "Deals 50% more to water creatures. Fire creatures are immune.": "对水系生物的伤害提高50%。火系生物免疫。",
    "Disables all the unit's abilities for two laps.": "使该单位的所有技能失效，持续两轮。",
    "Does not stack or refill spent shots.": "不可叠加，也不会补充已消耗的射击次数。",
    "Each cell travelled increases the attack power by {}%": "每移动一格，攻击力提高{}%",
    "Each enemy stack this unit destroys grants +1 Attack to every surviving allied stack for the rest of the fight.":
        "此单位每消灭一支敌方部队，所有存活的友方部队在本场战斗剩余时间内获得+1攻击。",
    "Each landed direct attack has a {}% chance to permanently disable and steal one random active ability from the target.\nThe same hit poisons the target for 25% of the damage dealt, plus the attacker's luck. It is not an aura and stacks with Venom Cloud":
        "每次命中的直接攻击有{}%几率永久禁用并夺取目标的一个随机主动技能。\n该次攻击还会使目标中毒，毒伤为所造成伤害的25%再加上攻击者的幸运值（百分点）。此效果不属于光环，可与毒云叠加",
    "Each landed shot or counter-shot has a {}% chance to copy one random active buff from the target\nand wear that copy for the rest of its duration. The target keeps the buff. Auras, army blessings, Water Shield, artifacts and augments cannot be copied":
        "每次命中的射击或反击射击有{}%几率复制目标身上一个随机的生效中增益，\n并在该增益剩余的持续时间内持有此副本。目标保留原增益。光环、全军祝福、水之护盾、神器和强化无法被复制",
    "Each unit attacking the target will receive +{} morale.": "每个攻击目标的单位获得+{}士气。",
    "Each unit gets {}% more health": "每个单位的生命值提高{}%",
    "Earth magic: a Wind Element is struck half again as hard.": "土系魔法：对风元素的伤害提高50%。",
    "Enables the caster to use the following spells:\nRiot, Magic Mirror, Mass Riot and Mass Magic Mirror":
        "施法者可使用以下法术：\n暴乱、魔镜、群体暴乱和群体魔镜",
    "Enchant an ally's Armor or Weapon (stack 1).\nEach cast: 50% chance to add +1 (stacks); otherwise +0. Existing bonuses are kept.":
        "附魔一个友军的护甲或武器（部队强度1）。\n每次施放：50%几率+1（可叠加），否则+0。已有加成保留。",
    "Endless supply of arrows": "箭矢无限供应",
    "Enemy flying units that start their turn within {} cells of this unit cannot move that turn":
        "在此单位{}格范围内开始回合的敌方飞行单位，该回合无法移动",
    "Enemy ranged attacks aimed at this unit consume {} shots instead of one":
        "敌方对此单位的远程攻击每次消耗{}次射击，而非1次",
    "Enemy stacks your army destroys explode, damaging other enemies next to them for {}% of the killing blow's actual damage, with a minimum of [] damage per attacker stack power. Your allies are not damaged.":
        "被你的军队消灭的敌方部队会爆炸，对其相邻的其他敌人造成致命一击实际伤害的{}%，最低伤害按攻击方部队强度计算，每级[]点。不会伤及友军。",
    "Entering a burning cell costs any creature 1 extra step (double the usual cost)":
        "任何生物进入燃烧的格子都需额外消耗1步（即通常消耗的两倍），",
    "Every enemy caught under it takes {} damage.": "被砸中的每个敌人受到{}点伤害。",
    "Every spell still lands on the dragon in full, but its caster takes {}%\nof the magic damage that landed straight back — always, like magic resistance.\nAny debuff has the same {}% chance to be copied onto the caster as well":
        "每个法术仍会对龙完全生效，但施法者会直接承受{}%的已生效魔法伤害，\n必定触发，如同魔法抗性一般。\n任何减益也有同样{}%的几率被复制到施法者身上",
    "Every time the unit loses creatures to a hit and survives, it gains +1 armor and step for the rest of the battle":
        "此单位每次因受击损失生物且存活时，在本场战斗剩余时间内获得+1护甲和+1步数",
    "Every unit on a cell touching the target — friend or foe — burns for the same amount.":
        "与目标相邻格子上的每个单位（无论敌我）都会受到等量的灼烧伤害。",
    "Fire attacks are blocked without consuming the blessing.": "火焰攻击会被阻挡，且不消耗祝福。",
    "Fire magic: a Fire Element is untouched, a Water Element burns half again as hard.":
        "火系魔法：对火元素无效，对水元素的伤害提高50%。",
    "Flying units get +{}% of additional armor": "飞行单位额外获得+{}%护甲",
    "Forces the target to retaliate only against the attacker, ignoring all other enemies.":
        "迫使目标只能回击攻击者，无视其他所有敌人。",
    "Four pages, one for each element the wyrm was hatched from.\nGrants the caster the following spells:\nWhirlpool, Lightning Strike, Ring of Fire and Meteor Shower":
        "四页书页，每页对应孕育这条龙的一种元素。\n施法者获得以下法术：\n漩涡、雷击、火焰之环和流星雨",
    "Fully absorbs the first incoming attack this battle (0 damage taken), then breaks.":
        "完全吸收本场战斗中受到的第一次攻击（受到0点伤害），随后破碎。",
    "Gains 1 step, 2 base attack and 5 health points each lap": "每轮获得1步数、2点基础攻击和5点生命值",
    "Gives Earth immunity. Wind attacks deal {}% more damage": "免疫土系攻击。风系攻击对其造成的伤害提高{}%",
    "Gives Fire immunity. Water attacks deal {}% more damage": "免疫火系攻击。水系攻击对其造成的伤害提高{}%",
    "Gives Water immunity. Fire attacks deal {}% more damage": "免疫水系攻击。火系攻击对其造成的伤害提高{}%",
    "Gives Wind immunity. Earth attacks deal {}% more damage": "免疫风系攻击。土系攻击对其造成的伤害提高{}%",
    "Gives {} additinal steps to the owner": "持有者额外获得{}步",
    "Gives {}% chance to reflect any debuff.": "有{}%几率反射任何减益。",
    "Grant ability to restore health up to its maximum HP at the start of its turn.":
        "获得在其回合开始时将生命值恢复至上限的能力。",
    "Grants +{} base movement distance and +[] armor to all flying units.":
        "所有飞行单位获得+{}基础移动距离和+[]护甲。",
    "Grants +{} movement, +[] morale, and +<> armor to the whole army.": "全军获得+{}移动力、+[]士气和+<>护甲。",
    "Grants 100% protection against any magic, including buffs and debuffs": "对任何魔法提供100%防护，包括增益和减益",
    "Grants 100% resistance to all Mind attacks and spells. The owner always has 0 morale":
        "对所有精神类攻击和法术拥有100%抗性。持有者士气始终为0",
    "Grants an ally an additional 30% armor.": "使一个友方单位额外获得30%护甲。",
    "Grants the caster the following spells:\nCourage, Helping Hand and Summon Wolves":
        "施法者获得以下法术：\n勇气、援手和召唤狼群",
    "Grants the whole army Deep Wounds Level 1: each attack or response stacks +{}% damage amplification on the target.":
        "全军获得深度创伤（1级）：每次攻击或反击都会在目标身上叠加+{}%伤害增幅。",
    "Grants the whole army an additional {}% defense (melee and ranged).": "全军额外获得{}%防御（近战和远程）。",
    "Grants the whole army an extra {}% magic defense roll, combined with each unit's own defense instead of added to it.":
        "全军额外获得一次{}%的魔法防御判定，与各单位自身的防御组合计算，而非直接相加。",
    "Grants your army +{}% ranged attack and +[]% melee attack.": "你的军队获得+{}%远程攻击和+[]%近战攻击。",
    "Grants your army +{}% status and mind resistance.": "你的军队获得+{}%状态抗性和精神抗性。",
    "Grants {} barrels to place anywhere in your deployment zone. Each blocks movement and shots until destroyed by one hit.":
        "获得{}个木桶，可放置在己方部署区内的任意位置。每个木桶会阻挡移动和射击，直到被一次攻击摧毁。",
    "Has {}% additional base armor, while taking {}% more damage from magic":
        "基础护甲额外提高{}%，但受到的魔法伤害提高{}%",
    "Heal all allies for {} health points.": "为所有友军恢复{}点生命值。",
    "Heal an ally for {} health points.": "为一个友方单位恢复{}点生命值。",
    "Hold Shift while aiming to rotate it. Only free cells catch fire: a creature, the mountain or a":
        "瞄准时按住Shift键可旋转方向。只有空闲格子会起火：线上被生物、山体占据或",
    "Hurls a fireball at an enemy in line of sight, dealing {} damage.": "向视线内的一个敌人投掷火球，造成{}点伤害。",
    "Hurls a second boulder for {}% of the calculated damage": "再投掷一块巨石，造成计算伤害的{}%",
    "Hurls a vine over the battlefield at any enemy no creature is screening,":
        "向战场上任意一个未被生物遮挡的敌人投出藤蔓，",
    "Ignores penalties for hitting targets at long distances": "攻击远距离目标时无视距离惩罚",
    "Ignores {}% of the enemy armor on any attacks": "任何攻击均无视敌人{}%的护甲",
    "Improves movement steps by {} cells": "移动步数提高{}格",
    "Increase auras range by {} cells": "光环范围扩大{}格",
    "Increase stack abilities power by {}%": "部队技能强度提高{}%",
    "Increases all magic damage the army deals by {}%.": "军队造成的所有魔法伤害提高{}%。",
    "Increases each unit's supply by {}% at the start of the battle": "战斗开始时，每个单位的生物数量增加{}%",
    "Increases melee units' movement by {}% of their base steps.": "近战单位的移动力提高其基础步数的{}%。",
    "Increases non-magical (physical) AOE damage by {}% at impact, then reduced by the target's status resistance.":
        "非魔法（物理）范围伤害在命中时提高{}%，之后再受目标的状态抗性削减。",
    "Increases ranged units' base attack by {} and melee units' base attack by [].":
        "远程单位基础攻击提高{}，近战单位基础攻击提高[]。",
    "Increases the army's base armor by {}.": "军队基础护甲提高{}。",
    "Increases the army's luck by {}.": "军队幸运提高{}。",
    "Increases the power of non-healing castable buffs allied units apply to allies by {}%. Increases Blacksmith's Craft chances for a double attack or a frozen weapon by the same percentage. Does not affect healing, resurrection, augments, artifacts, auras, or passive effects.":
        "友方单位对友军施放的非治疗类增益效果强度提高{}%。铁匠的锻造获得双重攻击或冰霜武器的几率也提高相同百分比。不影响治疗、复活、强化、神器、光环或被动效果。",
    "Invulnerable to Mind attacks and spells, and to poison.\nWhile 50% more vulnerable to Status attacks. Cannot be healed or resurrected and always has 0 morale":
        "免疫精神类攻击和法术，并免疫中毒。\n但受状态类攻击的影响提高50%。无法被治疗或复活，士气始终为0",
    "Invulnerable to mental attacks, poison and vampirism. Vulnerable to holy attacks":
        "免疫精神类攻击、中毒和吸血。易受神圣攻击伤害",
    "It is fire damage: armor does not stop it, magic resistance does.": "此为火焰伤害：护甲无法抵挡，但魔法抗性可以。",
    "Lands second attack with {}% of the calculated damage": "追加第二次攻击，造成计算伤害的{}%",
    "Lands second shot with {}% of the calculated damage": "追加第二次射击，造成计算伤害的{}%",
    "Lasts 1 lap.": "持续1轮。",
    "Lasts 1 lap; when the vortex ends the creature acts normally again.": "持续1轮；漩涡消失后，该生物恢复正常行动。",
    "Lasts 1 laps.": "持续1轮。",
    "Lasts 2 laps.": "持续2轮。",
    "Lasts 3 laps.": "持续3轮。",
    "Lasts for the rest of the fight.": "持续至战斗结束。",
    "Lasts till broken.": "持续至被打破。",
    "Lasts till the end of the fight.": "持续至战斗结束。",
    "Lasts until broken.": "持续至被打破。",
    "Lays a burning wall across 4 cells in a straight line, anywhere on the field, in any of the four orientations.":
        "在战场任意位置沿直线铺设一道横跨4格的火墙，可朝四个方向中的任意一个。",
    "Level []. Augment boosts the entire team's base armor by {}% and adds +{} magic armor.":
        "等级[]。强化使全队基础护甲提高{}%，并增加+{}魔法护甲。",
    "Level []. Augment boosts the entire team's movement steps by {}.": "等级[]。强化使全队移动步数提高{}。",
    "Level []. Augment increases all magic damage dealt by the entire team by {}%.":
        "等级[]。强化使全队造成的所有魔法伤害提高{}%。",
    "Level []. Augment increases the base attack of the entire team by {}%.": "等级[]。强化使全队基础攻击提高{}%。",
    "Level []. Augment increases the team's ranged units' base attack by {}% and extends their shot range by {}%.":
        "等级[]。强化使全队远程单位的基础攻击提高{}%，射程延长{}%。",
    "Loses {} hp at the start of each of its turns.": "在其每个回合开始时失去{}点生命值。",
    "Luck Blessing: all allies gain +{} luck (total luck is capped at 10).":
        "幸运祝福：所有友军获得+{}幸运（幸运总值上限为10）。",
    "Magical: it ignores armor, but magic resistance cuts it down.": "魔法伤害：无视护甲，但会被魔法抗性削减。",
    "Maximum targets: {}. Ranged attacks deal {damage}% of normal ranged damage to the chosen enemy, then bounce clockwise to eligible enemies.\nA 1-cell gap keeps full damage; a 2-cell gap deals {halfDamage}% of normal ranged damage and ends the flight there.\nA dodged target also ends it. Each enemy is hit once, and allies are never hit.":
        "最多目标数：{}。远程攻击对选定的敌人造成正常远程伤害的{damage}%，随后按顺时针方向弹向符合条件的敌人。\n间隔1格时保持全额伤害；间隔2格时造成正常远程伤害的{halfDamage}%，并在此结束飞行。\n目标闪避也会结束飞行。每个敌人只会被命中一次，且绝不会命中友军。",
    "Melee and ranged attacks, retaliations included, set every unit they damage alight for {}% of the damage that landed.":
        "近战和远程攻击（包括反击）会点燃所有受到其伤害的单位，灼烧伤害为实际造成伤害的{}%。",
    "Melee attacks also affect enemies standing next to smaller targets with a {}% of attack power":
        "近战攻击还会以{}%的攻击力波及较小目标旁边的敌人",
    "Melee attacks deal additional damage equal to {}% of the target's max hp":
        "近战攻击额外造成相当于目标最大生命值{}%的伤害",
    "Melee attacks strip {} armor (Status) from the target. The effect stacks":
        "近战攻击使目标失去{}点护甲（状态）。效果可叠加",
    "Melee damage is not reduced": "近战伤害不受削减",
    "Next attack with Deep Wounds ability will deal {}% more damage.":
        "拥有深度创伤技能的单位下次对其攻击时，伤害提高{}%。",
    "On a ranged attack, there is a {}% chance to apply any of the following debuffs to the target:\nCurse, Sadness, Quagmire, Weakening Beam, Weakness, Rangebane, or Cowardice. Multiple debuffs can be applied in a single shot":
        "远程攻击时，有{}%几率对目标施加以下任意减益：\n诅咒、悲伤、泥沼、衰弱射线、虚弱、射手克星或怯懦。一次射击可施加多个减益",
    "On attack or response, deals {}/{}/{}/{}% of the damage\nto the connected enemy (Wind). Depending on how far the enemy is from the target.\nEarth Elements take 50% more. A Wind Element earths the bolt: it takes nothing\nand the chain stops there":
        "攻击或反击时，对相连的敌人造成{}/{}/{}/{}%的伤害\n（风系），比例取决于该敌人与目标的距离。\n土元素受到的伤害提高50%。风元素会使闪电接地：自身不受伤害，\n连锁也就此中止",
    "On attack there is {}% chance to deal {}% more damage": "攻击时有{}%几率使伤害提高{}%",
    "On attack, a chance to petrify (instantly kill) one of the target's\ncreatures. Higher-level units are easier to petrify; ranged shots\npetrify less the farther away the target is.":
        "攻击时有几率石化（立即杀死）目标部队中的一个生物。\n等级越高的单位越容易被石化；\n远程射击时目标距离越远，石化几率越低。",
    "On attack, a {}% chance to frighten the target. A frightened enemy\ncan neither attack nor retaliate against the gazer for 1 turn,\nbut is free to strike anyone else":
        "攻击时有{}%几率使目标陷入恐惧。\n陷入恐惧的敌人在1回合内无法攻击或反击凝视者，\n但可以自由攻击其他任何单位",
    "On attack, has a {}% chance to blind (Mind) an enemy for 2 turns": "攻击时有{}%几率致盲（精神）敌人2回合",
    "On attack, has a {}% chance to stun (Status) an enemy for 1 turn": "攻击时有{}%几率眩晕（状态）敌人1回合",
    "On attack, {}% chance to Hamstring a flying enemy for 3 laps: it cannot fly and walks, its movement range reduced by 30%":
        "攻击时有{}%几率使飞行敌人断筋，持续3轮：其无法飞行，只能步行，且移动范围降低30%",
    "On hit, permanently transfers {} base armor from the target to this unit.\nA target cannot be reduced below 1 base armor.":
        "命中时，永久从目标身上转移{}点基础护甲给此单位。\n目标的基础护甲不会低于1。",
    "Once per battle, fully absorbs the first incoming attack (0 damage taken), then breaks.\nFire attacks pass through without breaking it, including Fireball, Fire Breath, Fire Shield and Fireforged burns.":
        "每场战斗一次，完全吸收受到的第一次攻击（受到0点伤害），随后破碎。\n火焰攻击会直接穿透且不会使其破碎，包括火球术、火焰吐息、火焰护盾和火铸之剑的灼烧。",
    "Only {}% of the arrows are available": "仅有{}%的箭矢可用",
    "Opens a churning vortex under an enemy and chains it to the spot.": "在一个敌人脚下打开翻涌的漩涡，将其困在原地。",
    "Provides {}% resistance to all magical attacks and debuffs": "对所有魔法攻击和减益提供{}%抗性",
    "Rallying Volley Blessing grants +{} ranged shots once, anywhere on the battlefield.":
        "齐射号令祝福一次性提供+{}远程射击次数，在战场任意位置均生效。",
    "Ranged allies within 2 cells shoot {}% further": "2格内的远程友军射程提高{}%",
    "Ranged allies within range gain +{}% shot distance.": "范围内的远程友军射击距离+{}%。",
    "Ranged attacks deal {}% of the damage to all units adjacent to the target unit's cell.\nRanged attacks ignore structures. The enemy responds after all damage has been dealt.":
        "远程攻击对目标单位所在格相邻的所有单位造成{}%的伤害。\n远程攻击无视建筑物。敌人在所有伤害结算后才进行反击。",
    "Ranged attacks go through the targets and deal {}%\nof the damage to affected units. Disables responses on both ends":
        "远程攻击会贯穿目标，受影响的单位承受{}%的伤害。\n双方均无法反击",
    "Ranged attacks inflict {}% of the damage on all units adjacent to the target cell.\nRanged attacks ignore structures. The enemy responds after all damage has been dealt.":
        "远程攻击对目标格相邻的所有单位造成{}%的伤害。\n远程攻击无视建筑物。敌人在所有伤害结算后才进行反击。",
    "Ranged units gain +{} attack for each ranged unit in the army.": "军队中每有一个远程单位，远程单位获得+{}攻击。",
    "Ranged units have a {}% chance to make one extra attack.": "远程单位有{}%几率额外攻击一次。",
    "Reflects back {}% in Fire damage to anyone who decides to attack them by melee":
        "对近战攻击它的任何单位反弹{}%的火焰伤害",
    "Reflects {}% of consumed magical damage back to attacker.": "将所承受魔法伤害的{}%反弹给攻击者。",
    "Requires stack power 4.": "需要部队强度4。",
    "Responds on each attack": "每次受到攻击都会反击",
    "Resurrect fallen ally units on the battlefield (never a Mechanism unit). Up to {} total hit points.":
        "复活战场上阵亡的友方单位（机械单位除外）。总计最多恢复{}点生命值。",
    "Sends a small fireball at an enemy in line of sight, dealing {} damage.":
        "向视线内的一个敌人发射一枚小火球，造成{}点伤害。",
    "Sets the target's luck to -10, even with Cursed Ward alone. Luck Blessing or Clover of Fortune sets the target's luck to 0.":
        "将目标的幸运设为-10，即使目标仅有诅咒结界也是如此。若目标拥有幸运祝福或幸运四叶草，则其幸运设为0。",
    "Sharpened Weapons Blessing grants +{}% base attack power anywhere on the battlefield.":
        "利刃祝福提供+{}%基础攻击力，在战场任意位置均生效。",
    "Spectral chains reduce the unit's movement range by 25%.": "幽灵锁链使该单位的移动范围降低25%。",
    "Spells, Fire Wall, Chain Lightning, Fire Breath and Fire Shield.":
        "适用于法术、火墙、连锁闪电、火焰吐息和火焰护盾。",
    "Standing within range on hit grants {}% of additional attack damage to the enemy owner.":
        "受到攻击时若处于范围内，会使敌方光环持有者获得{}%额外攻击伤害。",
    "Summon {} wolves to fight for your team.": "召唤{}只狼为你的队伍作战。",
    "Swaps with an opponent of the same size up to one cell beyond its movement range when casted":
        "施放时，可与移动范围及其外1格以内的同体型对手交换位置",
    "Swaps with an opponent of the same size within caster's movement range.":
        "与施法者移动范围内的同体型对手交换位置。",
    "Sylvan Focus Blessing: all allies deal +{}% magic damage.": "森林专注祝福：所有友军魔法伤害+{}%。",
    "Team can place {} more units on the board": "队伍可在战场上多部署{}个单位",
    "The affected enemy is unable to move and has {}% damage reduction for 1 lap.":
        "受影响的敌人无法移动，且造成的伤害降低{}%，持续1轮。",
    "The affected unit cannot physically attack enemies with higher cumulative HP.":
        "受影响的单位无法物理攻击总生命值更高的敌人。",
    "The affected unit is unable to perform ranged attacks.": "受影响的单位无法进行远程攻击。",
    "The affected unit's morale is at its lowest level.": "受影响单位的士气降至最低。",
    "The allied unit's morale has reached its peak.": "该友方单位的士气达到顶峰。",
    "The bonus and penalty end immediately if either linked stack dies.":
        "任意一支被链接的部队阵亡时，加成与惩罚立即结束。",
    "The creature receives a 10% boost to all stats, including its abilities.": "该生物的所有属性（包括技能）提升10%。",
    "The creature skips its next turn — exactly one activation, no more.":
        "该生物跳过下一回合——恰好一次行动，不多不少。",
    "The entire army gets +{} morale and +{} luck": "全军获得+{}士气和+{}幸运",
    "The first other hit is fully absorbed, then every allied ring dissolves. Water Element attacks and water magic bypass absorption and dissolve every ring.":
        "第一次非火焰攻击会被完全吸收，随后所有友方火环消散。水元素的攻击和水系魔法无视吸收，并使所有火环消散。",
    "The owner becomes untargetable, unless there is an enemy unit within the aura range":
        "除非光环范围内有敌方单位，否则持有者无法被选为目标",
    "The owner becomes untargetable, unless there is an enemy unit within the aura range.":
        "除非光环范围内有敌方单位，否则持有者无法被选为目标。",
    "The owner gains {}% of additional damage for each enemy standing within range during attack":
        "攻击时，范围内每有一个敌人，持有者获得{}%额外伤害",
    "The struck cell and its eight neighboring cells form a 3x3 blast, hitting friend and foe for the same damage.":
        "被击中的格子及其周围八格构成3×3爆炸范围，敌我均受到相同伤害。",
    "The struck creature also loses 1.5 steps, unless its magic armor shrugs the snare off.":
        "被击中的生物还会失去1.5步，除非其魔法护甲抵消了束缚。",
    "The unit cannot be targeted by the enemy team.": "该单位无法被敌方选为目标。",
    "The unit forfeits its turn and cannot take any actions.": "该单位放弃回合，无法采取任何行动。",
    "The unit gains +{} attack and armor points for each cell travelled\nDoesn't increase above 50 base points":
        "每移动一格，此单位获得+{}点攻击和护甲\n基础值不会超过50点",
    "The unit has a {}% chance to absorb any debuff\napplied to an ally within range and apply it to themselves instead":
        "此单位有{}%几率吸收施加于范围内友军的任何减益，\n并转而作用于自身",
    "The unit has a {}% probability of missing their physical attacks.": "该单位的物理攻击有{}%几率落空。",
    "The unit is completely visible to the enemy team.": "该单位对敌方完全可见。",
    "The unit is frozen solid, skipping its turns and unable to respond.": "该单位被冻结，跳过回合且无法反击。",
    "The unit rejuvenates back to {}% of the maximum health upon killing an enemy":
        "消灭敌人时，此单位的生命值恢复至最大生命值的{}%",
    "The unit skips turn and unable to respond.": "该单位跳过回合，且无法反击。",
    "The unit temporarily lost {} armor.": "该单位暂时失去{}点护甲。",
    "The unit's attack power increases in proportion to the number of lost units. Current power: {}%":
        "此单位的攻击力随已损失的生物数量成比例提高。当前强度：{}%",
    "The unit's attacks are not responded": "此单位的攻击不会遭到反击",
    "The unit's base armor is reduced by 24%.": "该单位的基础护甲降低24%。",
    "The unit's base attack is reduced by 30%.": "该单位的基础攻击降低30%。",
    "The unit's movement range is reduced by 25%.": "该单位的移动范围降低25%。",
    "The vine lands on the cells either way.": "无论如何，藤蔓都会落在格子上。",
    "This unit gains a separate {}% chance to stun the enemy it hits for a turn (scaled by the Abomination's power and luck).":
        "此单位另有{}%几率使被其击中的敌人眩晕1回合（受憎恶的强度和幸运影响）。",
    "Throws a 3x3 smoke cloud onto free cells anywhere on the battlefield.": "向战场任意位置的空格投放一片3×3的烟雾。",
    "Tie up the Horses Blessing: allied non-flying units gain +{} movement distance anywhere on the battlefield.":
        "备马祝福：友方非飞行单位获得+{}移动距离，在战场任意位置均生效。",
    "Too frightened to face the beast that gazed at it. Can neither attack nor retaliate against that enemy, but may still strike anyone else.":
        "被凝视它的怪物吓破了胆，不敢与之正面交锋。无法攻击或反击该敌人，但仍可攻击其他任何单位。",
    "Transfers 30% of the caster's max HP and base armor to an ally through a golden spiritual link.":
        "通过金色灵魂链接，将施法者30%的最大生命值和基础护甲转移给一个友方单位。",
    "Unit acts on its own, with all its moves decided by the AI, not the player":
        "此单位自行行动，所有动作均由AI而非玩家决定",
    "Unit has no melee attack": "此单位无法进行近战攻击",
    "Unit has {}% chance to dodge a level 4 (2x2) unit's physical attack":
        "此单位有{}%几率闪避4级（2×2）单位的物理攻击",
    "Unit has {}% chance to dodge physical attack": "此单位有{}%几率闪避物理攻击",
    "Unit reaches maximum morale, increasing its attack multiplier to 1.25.": "单位士气达到最高，攻击倍率提高至1.25。",
    "Unit's morale falls to its lowest level, reducing its attack multiplier to 0.8.":
        "单位士气降至最低，攻击倍率降低至0.8。",
    "Upon coming into contact with lava at the center of the map,\nthe creature receives a 10% boost to all stats, including its abilities.\nThe creature can move through the lava or remain standing in it":
        "接触地图中央的熔岩时，\n该生物的所有属性（包括技能）提升10%。\n该生物可以穿过熔岩或停留在其中",
    "Walks its own vines for free: a vined cell costs no steps at all, straight or diagonal,\nso it can follow a connected vine to its far end. Plain ground stays within its normal movement range.":
        "在自己的藤蔓上行走免费：藤蔓格无论直走还是斜走都不消耗步数，\n因此可沿相连的藤蔓一直走到尽头。普通地面仍受其正常移动范围限制。",
    "Warding Mane Blessing grants {}% magic defence.": "护佑鬃毛祝福提供{}%魔法防御。",
    "Water magic: a Water Element cannot be chained by it.": "水系魔法：无法困住水元素。",
    "When applied with a {}% chance,\nParalysis (Status) prevents the affected enemy from moving and reduces their damage by {}%\nfor 1 lap.":
        "以{}%几率施加时，\n麻痹（状态）使受影响的敌人无法移动，并使其伤害降低{}%，\n持续1轮。",
    "When applied with a {}% chance, Aggr (Mind) causes the enemy to attack only back for 1 turn":
        "以{}%几率施加时，激进（精神）使敌人在1回合内只能回击攻击者",
    "When cast, all allies gain +1 movement step for each caster\nand are ensured to deal maximum damage with each attack":
        "施放时，每有一个施法者，所有友军获得+1移动步数，\n并且每次攻击必定造成最大伤害",
    "When cast, all flying units gain 4 base armor points while losing 4 movement points, including enemies":
        "施放时，所有飞行单位（包括敌方）获得4点基础护甲，同时失去4点移动力",
    "When cast, hurls a vine at an enemy in line of sight, leaving it across every cell on the way.\nA non-flying creature pays 1 extra step to cross a vined cell.\nAny enemy that ends its move standing in the vine loses {} steps, as does the creature struck\nMagic armor can shrug the snare off the struck creature, but never stops the vine landing":
        "施放时，向视线内的一个敌人投出藤蔓，藤蔓会铺在沿途的每个格子上。\n非飞行生物穿过藤蔓格需额外消耗1步。\n任何在藤蔓上结束移动的敌人失去{}步，被击中的生物同样如此\n魔法护甲可使被击中的生物摆脱束缚，但无法阻止藤蔓落下",
    "When this unit destroys a level 1-3 creature, one Arachna Spider emerges from it.\nDestroying a level 4 creature instead creates one Arachna Queen":
        "此单位消灭1-3级生物时，会从中诞生一只蛛魔。\n若消灭的是4级生物，则改为诞生一只蛛魔女王",
    "While this ability is active, no unit can use Hourglass to wait.":
        "此技能生效期间，任何单位都无法使用沙漏进行等待。",
    "While this unit is alive and not Broken, all allies gain +{} luck anywhere on the battlefield (total luck is capped at 10).\nEach stack-power tier grants 20% of base power (20/40/60/80/100%). Only the strongest allied source applies.":
        "此单位存活且未处于破势状态时，所有友军无论位于战场何处均获得+{}幸运（幸运总值上限为10）。\n每级部队强度提供基础强度的20%（20/40/60/80/100%）。仅最强的友方来源生效。",
    "While this unit is alive, all allied flying units gain +{} attack, +{} defense and +{} movement distance":
        "此单位存活时，所有友方飞行单位获得+{}攻击、+{}防御和+{}移动距离",
    "While this unit is alive, all allied melee and magic units on the battlefield gain +{}% base attack power.\nDoes not stack with other Sharpened Weapons Blessings.":
        "此单位存活时，战场上所有友方近战和魔法单位获得+{}%基础攻击力。\n不与其他利刃祝福叠加。",
    "While this unit is alive, all allied non-flying units gain +{} movement distance anywhere on the battlefield.\nBase movement is 0.42/0.84/1.26/1.68/2.1 at stack power 1–5, multiplied by (1 + this unit's luck / 100). Only the strongest allied source applies.":
        "此单位存活时，所有友方非飞行单位无论位于战场何处均获得+{}移动距离。\n部队强度1–5时基础移动加成为0.42/0.84/1.26/1.68/2.1，再乘以（1 + 此单位的幸运 / 100）。仅最强的友方来源生效。",
    "While this unit is alive, all allies deal +{}% magic damage anywhere on the battlefield.\nEach stack-power tier grants 20% of base power (20/40/60/80/100%). Only the strongest allied source applies.":
        "此单位存活时，所有友军无论位于战场何处，魔法伤害均+{}%。\n每级部队强度提供基础强度的20%（20/40/60/80/100%）。仅最强的友方来源生效。",
    "While this unit is alive, all allies gain +{} movement distance anywhere on the battlefield.\nEach stack-power tier grants 20% of base power (20/40/60/80/100%). Only the strongest allied source applies.":
        "此单位存活时，所有友军无论位于战场何处均获得+{}移动距离。\n每级部队强度提供基础强度的20%（20/40/60/80/100%）。仅最强的友方来源生效。",
    "While this unit is alive, all allies on the board gain a +{}% defense bonus against ranged attacks.\nPower scales 5/10/15/20/25 with stack size, then scales by this unit's Luck percentage.\nThe owner is immune to being shot through and does not propagate AOE range damage":
        "此单位存活时，战场上所有友军对远程攻击的防御+{}%。\n强度随部队规模按5/10/15/20/25递增，再按此单位的幸运百分比缩放。\n持有者不会被远程攻击贯穿，也不会传导远程范围伤害",
    "While this unit is alive, all allies on the board gain {}% magic defence.\nPower is always 10 + this unit's Luck and does not scale with stack size.":
        "此单位存活时，战场上所有友军获得{}%魔法防御。\n强度始终为10+此单位的幸运，不随部队规模变化。",
    "While this unit is alive, all allies on the board gain {}% magic defence.\nPower scales 5/10/15/20/25 with stack size, then scales by this unit's Luck percentage.":
        "此单位存活时，战场上所有友军获得{}%魔法防御。\n强度随部队规模按5/10/15/20/25递增，再按此单位的幸运百分比缩放。",
    "Wolf Trail Blessing: all allies gain +{} movement distance.": "狼迹祝福：所有友军获得+{}移动距离。",
    "Your attacks have a 20% chance to Break the enemy hit (muting its abilities), at the cost of a 4% chance to miss.":
        "你的攻击有20%几率使被击中的敌人陷入破势（技能失效），代价是有4%几率落空。",
    "and are ensured to deal maximum damage with each attack.": "并且每次攻击必定造成最大伤害。",
    "and sears it for {}% of its maximum health, friend or foe alike. A flying creature":
        "并受到相当于其最大生命值{}%的灼烧，敌我不分。飞行生物",
    "clears the flames in flight and is only seared for the burning cells it lands on.":
        "会从火焰上方飞过，只会因落脚的燃烧格子受到灼烧。",
    "leaving it across every cell on the way that can hold it.": "藤蔓会铺在沿途所有能容纳它的格子上。",
    "narrowed-away cell under the line is skipped and the rest of the line still burns.":
        "因战场收缩而消失的格子会被跳过，其余部分仍会燃烧。",
    "{}% chance to absorb any debuff applied to an ally within range and apply it to themselves instead.":
        "有{}%几率吸收施加于范围内友军的任何减益，并转而作用于自身。",
    "{}% chance to apply Break on attack which disables enemy abilities for 2 turns":
        "攻击时有{}%几率施加破势，使敌人的技能失效2回合",
    "{}% chance, plus the attacking unit's current luck, for any attack to slow the target for [] laps.":
        "任何攻击都有{}%几率（再加上攻击单位当前的幸运值）使目标减速，持续[]轮。",
    "{}% higher damage when hit from the enemy respawn side": "从敌方出生侧攻击目标时，伤害提高{}%",
    "{}% of the physical damage dealt to this unit is absorbed by the aura's owner, capped at this stack's remaining HP and recalculated against the owner's armor. Magical damage is not absorbed.":
        "此单位所受物理伤害的{}%由光环持有者吸收，吸收量不超过此部队的剩余生命值，并按持有者的护甲重新计算。魔法伤害不会被吸收。",
};
