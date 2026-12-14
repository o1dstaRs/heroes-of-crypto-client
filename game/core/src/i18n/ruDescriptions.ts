/**
 * Russian game descriptions keyed by their English template from the game data ({} = a live number, in order).
 * Abilities are whole descriptions; spells, effects, auras, artifacts and synergies are keyed as the hovers show them.
 */
export const RU_DESCRIPTIONS: Readonly<Record<string, string>> = {
    "+{} Attack from enemy stacks destroyed.": "+{} к атаке за уничтоженные вражеские отряды.",
    "+{} armor": "+{} к броне",
    "+{} attack": "+{} к атаке",
    "50% chance per cast to add +1 armor (stacks); otherwise +0. Existing bonuses are kept. Requires stack power 1.":
        "Каждое применение с вероятностью 50% даёт +1 к броне (бонус складывается), иначе +0. Накопленные бонусы сохраняются. Требуется сила отряда 1.",
    "50% chance per cast to add +1 attack (stacks); otherwise +0. Existing bonuses are kept. Requires stack power 1.":
        "Каждое применение с вероятностью 50% даёт +1 к атаке (бонус складывается), иначе +0. Накопленные бонусы сохраняются. Требуется сила отряда 1.",
    "50% of the initial units supply will be restored after full stack death.\nCan be cast to resurrect fallen ally units on the battlefield (never a Mechanism unit)":
        "После полной гибели отряда восстанавливается 50% его начальной численности.\nМожно применить, чтобы воскресить павших союзников на поле боя (кроме отрядов с «Механизмом»).",
    "A creature stepping onto a smoked cell disperses the smoke from that cell.":
        "Существо, вставшее на задымлённую клетку, рассеивает на ней дым.",
    "A field primer of offensive magic — the first two pages every war college teaches.\nGrants the caster the following spells:\nFire Strike and Meteorite":
        "Полевой учебник боевой магии — первые две страницы, с которых начинают в любой военной академии.\nДаёт владельцу заклинания:\nОгненный удар и Метеорит",
    "A flying unit cannot fly and walks, its movement range reduced by 30%.":
        "Летающий отряд не может летать и ходит пешком, а его запас хода снижен на 30%.",
    "A flying unit cannot fly and walks.": "Летающий отряд не может летать и ходит пешком.",
    "A flying unit standing in this web when its turn starts cannot move that turn.":
        "Летающий отряд, начинающий ход в этой паутине, в этот ход не может двигаться.",
    "A landed melee attack or retaliation permanently reduces the struck unit's base attack by {}":
        "Попавшая атака или ответный удар в ближнем бою навсегда снижает базовую атаку поражённого отряда на {}.",
    "A non-flying creature pays 1 extra step to cross a vined cell.":
        "Нелетающее существо тратит 1 дополнительный шаг, чтобы пересечь клетку с лозой.",
    "A unit's second attack deals {}% extra damage.": "Вторая атака отряда наносит на {}% больше урона.",
    "Absorbs {}% of the physical damage dealt to allies within range.\nAbsorption cannot exceed the protected stack's remaining HP.\nThe absorbed damage is recalculated against the owner's armor\nand dealt to the owner instead. Magical damage is not absorbed.":
        "Поглощает {}% физического урона, нанесённого союзникам в радиусе ауры.\nПоглощение не может превышать оставшееся здоровье защищаемого отряда.\nПоглощённый урон пересчитывается с учётом брони владельца\nи наносится владельцу. Магический урон не поглощается.",
    "Active while an allied source is alive and not Broken; only the strongest source applies.":
        "Действует, пока союзный источник жив и не под «Разломом»; учитывается только сильнейший источник.",
    "Active while an allied source is alive; only the strongest source applies.":
        "Действует, пока союзный источник жив; учитывается только сильнейший источник.",
    "Active while an allied unit with Angelic Host Blessing is alive.":
        "Действует, пока жив союзный отряд с «Благословением ангельского воинства».",
    "Active while an allied unit with Arcane Ward Blessing is alive.":
        "Действует, пока жив союзный отряд с «Благословением тайного оберега».",
    "Active while an allied unit with Arrows Wingshield Blessing is alive.":
        "Действует, пока жив союзный отряд с «Благословением крылатого щита от стрел».",
    "Active while an allied unit with Sharpened Weapons Blessing is alive.":
        "Действует, пока жив союзный отряд с «Благословением заточенного оружия».",
    "Active while an allied unit with Warding Mane Blessing is alive.":
        "Действует, пока жив союзный отряд с «Благословением оберегающей гривы».",
    "Adds 25% of additional damage to all allies.": "Все союзники наносят на 25% больше урона.",
    "Adds 30% of additional damage to an ally.": "Союзник наносит на 30% больше урона.",
    "Adds {}% to all magic damage the target deals.": "Цель наносит на {}% больше магического урона.",
    "Affected allies apply {}% of their attack damage to the target as Poison. Poisoning an already poisoned enemy stacks: +50% poison damage per stack.":
        "Союзники под действием ауры накладывают на цель «Яд» силой {}% урона своей атаки. Отравления уже отравленного врага складываются: +50% урона от яда за каждое.",
    "Affected enemy units are unable to use range attacks":
        "Вражеские отряды под действием ауры не могут совершать дальние атаки.",
    "Affected enemy units are unable to use range attacks.":
        "Вражеские отряды под действием ауры не могут совершать дальние атаки.",
    "Air magic: it passes straight through a Wind Element.":
        "Магия воздуха: проходит сквозь существо со «Стихией ветра», не задевая его.",
    "All allied ranged units, including this unit, gain +{} shots once, anywhere on the battlefield.\nDoes not stack with other Rallying Volley Blessings.":
        "Все союзные стрелки, включая этот отряд, один раз получают +{} {выстрел|выстрела|выстрелов} в любой точке поля боя.\nНе складывается с другими «Благословениями слаженного залпа».",
    "All allies receive {} additional movement steps":
        "Все союзники получают {} {дополнительный шаг|дополнительных шага|дополнительных шагов}",
    "All army units can cross and stand in lava. Moving through or flying over lava grants Made of Fire (+10% to stats and ability power) for 2 laps, even when landing on dry ground.":
        "Все отряды армии могут пересекать лаву и стоять в ней. Проход через лаву или полёт над ней даёт эффект «Сотканный из огня» (+10% к характеристикам и силе способностей) на 2 круга, даже при приземлении на твёрдую землю.",
    "All flying units gain 4 of base armor points while losing 4 movement points, including enemies.":
        "Все летающие отряды, включая вражеские, получают +4 к базовой броне, но теряют 4 шага.",
    "Allied archers ignore the range penalty and always deal full damage (1/1). A shot through Smoke is still halved (1/2).":
        "Союзные стрелки игнорируют штраф за дальность и всегда наносят полный урон (1/1). Выстрел сквозь «Дым» по-прежнему ослаблен вдвое (1/2).",
    "Allied non flying units within the aura's range gain +{} movement distance.":
        "Нелетающие союзники в радиусе ауры получают +{} к запасу хода.",
    "Allies the arrow passes through are absolved of one negative effect with a {}% chance;\neach further effect on the same ally is half as likely to be lifted as the one before":
        "Союзники, сквозь которых пролетает стрела, с шансом {}% избавляются от одного отрицательного эффекта;\nкаждый следующий эффект на том же союзнике снимается вдвое реже предыдущего.",
    "Allies within 2 cells apply {}% of their attack damage to the target as Poison\nPoisoning an already poisoned enemy stacks: +50% poison damage per stack":
        "Союзники в радиусе 2 клеток накладывают на цель «Яд» силой {}% урона своей атаки.\nОтравления уже отравленного врага складываются: +50% урона от яда за каждое.",
    "Allies within 2 cells have a separate {}% chance to stun the enemy they hit for 1 turn":
        "Союзники в радиусе 2 клеток получают отдельный шанс {}% оглушить врага, по которому попали, на 1 ход.",
    "Allies within range deal +{}% magic damage.": "Союзники в радиусе ауры наносят +{}% магического урона.",
    "Allies within range gain +{} base attack and armor":
        "Союзники в радиусе ауры получают +{} к базовой атаке и броне.",
    "Allies within range gain +{} base attack and armor.":
        "Союзники в радиусе ауры получают +{} к базовой атаке и броне.",
    "Allies within range gain maximum luck.": "Союзники в радиусе ауры получают максимальную удачу.",
    "Allies within range gain {} additional moving distance.":
        "Союзники в радиусе ауры получают {} {дополнительный шаг|дополнительных шага|дополнительных шагов}.",
    "Allows the caster to access the following spells:\nFire Wall, Empower":
        "Открывает владельцу доступ к заклинаниям:\nОгненная стена, Усиление",
    "Allows the caster to access the following spells:\nHeal, Spiritual Armor, Blessing, Mass Heal":
        "Открывает владельцу доступ к заклинаниям:\nЛечение, Духовная броня, Благословение, Массовое лечение",
    "Allows the caster to access the following spells:\nSmoke, Misfortune, Fireforged Sword, Fireball":
        "Открывает владельцу доступ к заклинаниям:\nДым, Невезение, Огнекованый меч, Огненный шар",
    "Angelic Host Blessing grants +{} attack, +{} defense and +{} movement distance.":
        "Благословение ангельского воинства даёт +{} к атаке, +{} к защите и +{} к запасу хода.",
    "Any ranged attack (either side) whose arrow path crosses a smoked cell deals HALF damage (its range divisor doubles: full -> 1/2, 1/2 -> 1/4).":
        "Любая дальняя атака (с обеих сторон), траектория которой пересекает задымлённую клетку, наносит ВДВОЕ меньше урона (делитель дальности удваивается: полный -> 1/2, 1/2 -> 1/4).",
    "Applies Deep Wounds effect on attack or response\nto deal {}% more damage next time. Only for the ability owner. The effect stacks":
        "При атаке или ответном ударе накладывает эффект «Глубокие раны»,\nчтобы в следующий раз нанести на {}% больше урона. Только для владельцев способности. Эффект складывается.",
    "Applying Boar Saliva (Mind) to an enemy gives them a {}% chance to miss their physical attack":
        "«Слюна вепря» (Разум) даёт врагу шанс {}% промахнуться физической атакой.",
    "Applying Pegasus Light to an enemy. Each unit attacking it will receive +{} morale":
        "Накладывает на врага «Свет пегаса». Каждый отряд, атакующий его, получает +{} к морали.",
    "Arcane Ward Blessing grants {}% magic defence.": "Благословение тайного оберега даёт {}% защиты от магии.",
    "Area attacks count too: a pierce, a splash, a spin or a bounce burns each creature for its own share.":
        "Атаки по площади тоже считаются: при пробитии, всплеске, вихре или рикошете каждое существо горит на свою долю урона.",
    "Arrows Wingshield Blessing grants a +{}% defense bonus against ranged attacks.":
        "Благословение крылатого щита от стрел даёт +{}% к защите от дальних атак.",
    "Artifact. +{}% healing and resurrection; the Troll's ability is not consumed.":
        "Артефакт. +{}% к лечению и воскрешению; способность Тролля не расходуется.",
    "Artifact. A unit's second attack deals +{}% damage.": "Артефакт. Вторая атака отряда наносит +{}% урона.",
    "Artifact. All army units can cross and stand in lava. Moving through or flying over lava grants Made of Fire (+10% to stats and ability power) for 2 laps, even when landing on dry ground.":
        "Артефакт. Все отряды армии могут пересекать лаву и стоять в ней. Проход через лаву или полёт над ней даёт эффект «Сотканный из огня» (+10% к характеристикам и силе способностей) на 2 круга, даже при приземлении на твёрдую землю.",
    "Artifact. Allied archers ignore the range penalty and always deal full damage (1/1). A shot through Smoke is still halved (1/2).":
        "Артефакт. Союзные стрелки игнорируют штраф за дальность и всегда наносят полный урон (1/1). Выстрел сквозь «Дым» по-прежнему ослаблен вдвое (1/2).",
    "Artifact. Attacks have a {}% chance per enemy to inflict Gravebound, chaining through connected enemies up to 3 links away: −25% movement for [] laps, and a flying unit cannot fly and walks. Failed rolls do not stop the chain.":
        "Артефакт. Атаки с шансом {}% для каждого врага накладывают «Могильные узы», которые передаются по цепочке связанных врагов на расстояние до 3 звеньев: −25% к запасу хода на [] {круг|круга|кругов}, а летающий отряд не может летать и ходит пешком. Неудачный бросок не прерывает цепь.",
    "Artifact. Boosts the army's defense by {}%.": "Артефакт. Повышает защиту армии на {}%.",
    "Artifact. Cursed: +{} attack but -[] defense.": "Артефакт. Проклятие: +{} к атаке, но -[] к защите.",
    "Artifact. Cursed: +{} luck but -[] morale.": "Артефакт. Проклятие: +{} к удаче, но -[] к морали.",
    "Artifact. Cursed: +{}% HP but -[]% attack.": "Артефакт. Проклятие: +{}% к здоровью, но -[]% к атаке.",
    "Artifact. Enemy stacks this unit destroys explode, damaging other enemies next to them for {}% of the killing blow's actual damage, with a minimum of [] damage per attacker stack power. Your allies are not damaged.":
        "Артефакт. Вражеские отряды, уничтоженные этим отрядом, взрываются и наносят соседним врагам {}% фактического урона добивающего удара, но не менее [] урона за каждую единицу силы атакующего отряда. Ваши союзники урона не получают.",
    "Artifact. Grants +{} movement, +[] morale, and +<> armor.":
        "Артефакт. Даёт +{} к запасу хода, +[] к морали и +<> к броне.",
    "Artifact. Grants Deep Wounds Level 1: each attack or response stacks +{}% damage on the target.":
        "Артефакт. Даёт «Глубокие раны, уровень 1»: каждая атака или ответный удар накапливает на цели +{}% урона.",
    "Artifact. Grants flying units +{} movement and +[] armor.":
        "Артефакт. Даёт летающим отрядам +{} к запасу хода и +[] к броне.",
    "Artifact. Grants melee units +{} movement.": "Артефакт. Даёт отрядам ближнего боя +{} к запасу хода.",
    "Artifact. Grants the whole army an additional {}% defense (melee and ranged).":
        "Артефакт. Даёт всей армии дополнительно {}% к защите (от ближних и дальних атак).",
    "Artifact. Grants the whole army an extra {}% magic defense roll, combined with each unit's own defense instead of added to it.":
        "Артефакт. Даёт всей армии дополнительный бросок магической защиты {}%, который сочетается с собственной защитой каждого отряда, а не прибавляется к ней.",
    "Artifact. Grants your army +{}% ranged attack and +[]% melee attack.":
        "Артефакт. Даёт вашей армии +{}% к дальней атаке и +[]% к ближней.",
    "Artifact. Grants your army +{}% status and mind resistance.":
        "Артефакт. Даёт вашей армии +{}% к сопротивлению эффектам Статуса и Разума.",
    "Artifact. Increases all magic damage dealt by the entire army by {}%.":
        "Артефакт. Увеличивает весь магический урон армии на {}%.",
    "Artifact. Increases non-magical (physical) AOE damage by {}% at impact, then reduced by status resistance.":
        "Артефакт. Увеличивает немагический (физический) урон по площади на {}% в момент удара; затем он снижается сопротивлением эффектам Статуса.",
    "Artifact. Increases the army's defense by {}.": "Артефакт. Повышает защиту армии на {}.",
    "Artifact. Increases the army's luck by {}.": "Артефакт. Повышает удачу армии на {}.",
    "Artifact. Increases the power of non-healing castable buffs allied units apply to allies by {}%. Increases Blacksmith's Craft chances for a double attack or a frozen weapon by the same percentage. Does not affect healing, resurrection, augments, artifacts, auras, or passive effects.":
        "Артефакт. Усиливает на {}% положительные эффекты заклинаний (кроме лечения), которые союзные отряды накладывают на союзников. На столько же процентов повышает шансы «Ковки» Кузнеца на двойную атаку и замороженное оружие. Не влияет на лечение, воскрешение, усиления, артефакты, ауры и пассивные эффекты.",
    "Artifact. Increases this unit's base attack by {}.": "Артефакт. Повышает базовую атаку этого отряда на {}.",
    "Artifact. Ranged attacks have a {}% chance to make one extra attack.":
        "Артефакт. Дальние атаки с шансом {}% дают одну дополнительную атаку.",
    "Artifact. Ranged units gain +{} attack.": "Артефакт. Стрелки получают +{} к атаке.",
    "Artifact. {}% chance for any attack to slow the target for [] laps.":
        "Артефакт. Любая атака с шансом {}% замедляет цель на [] {круг|круга|кругов}.",
    "At battle start, surrounds every allied stack with a shared ring of fire.\nBlocks fire damage without breaking. Absorbs the first other hit, then every allied ring dissolves.\nWater Element attacks and water magic bypass absorption, deal damage and dissolve every ring. Once per battle; does not stack.":
        "В начале боя окружает каждый союзный отряд общим огненным кольцом.\nБлокирует огненный урон, не разрушаясь. Поглощает первое другое попадание, после чего все союзные кольца исчезают.\nАтаки отрядов со «Стихией воды» и магия воды проходят сквозь поглощение, наносят урон и снимают все кольца. Один раз за бой; не складывается.",
    "Attacks all enemies around with {}% damage. The unit's attacks are not responded":
        "Атакует всех врагов вокруг, нанося {}% урона. На атаки этого отряда не отвечают.",
    "Automatically restores health up to its maximum HP at the start of its turn. Can be gifted":
        "В начале своего хода автоматически восстанавливает здоровье до максимума. Способность можно подарить.",
    "Base armor permanently reduced by {}.": "Базовая броня навсегда снижена на {}.",
    "Base attack permanently reduced by {} by Dulling Defense.":
        "Базовая атака навсегда снижена на {} «Притупляющей защитой».",
    "Bless an ally to ensure it always inflicts the maximum possible damage.":
        "Благословляет союзника: он всегда наносит максимально возможный урон.",
    "Boosts the entire army's defense by an additional {}%.": "Повышает защиту всей армии ещё на {}%.",
    "Burns through the enemy with Fire for {}% damage,\nwhere distance equals to the size of the unit":
        "Прожигает врага огнём насквозь на {}% урона,\nна глубину, равную размеру отряда.",
    "Bursts into flame around an enemy in line of sight, dealing {} damage.":
        "Вспыхивает пламенем вокруг врага в зоне прямой видимости и наносит {} урона.",
    "Calls a meteor shower down on the battlefield, dealing {} damage.":
        "Обрушивает на поле боя метеоритный дождь и наносит {} урона.",
    "Calls a meteorite down on any 2x2 block of the battlefield.": "Обрушивает метеорит на любой участок поля боя 2×2.",
    "Calls lightning down on an enemy anywhere on the battlefield, dealing {} damage.":
        "Обрушивает молнию на врага в любой точке поля боя и наносит {} урона.",
    "Craft (2x2 allies, needs stack power 4). Each ally:\nDouble Attack {}%, Frozen weapon {}%, Stun {}%, nothing {}%.":
        "«Ковка» (союзники в области 2×2, нужна сила отряда 4). Для каждого союзника:\nдвойная атака {}%, замороженное оружие {}%, оглушение {}%, ничего {}%.",
    "Craft allies in a 2x2 area: each may gain a second attack, a frozen weapon, be stunned, or nothing.":
        "Обрабатывает союзников в области 2×2: каждый может получить вторую атаку или замороженное оружие, оказаться оглушённым или остаться без изменений.",
    "Crafted: lands a second attack with {}% of the calculated damage":
        "Работа кузнеца: наносит вторую атаку с {}% рассчитанного урона.",
    "Crafted: lands a second shot with {}% of the calculated damage":
        "Работа кузнеца: делает второй выстрел с {}% рассчитанного урона.",
    "Crafted: on attack, {}% chance to freeze an enemy (Status) for 2 turns":
        "Работа кузнеца: при атаке с шансом {}% замораживает врага (Статус) на 2 хода.",
    "Curse an enemy so it always inflicts the minimum possible damage.":
        "Проклинает врага: он всегда наносит минимально возможный урон.",
    "Cursed: +{} attack but -[] defense for the whole army.": "Проклятие: +{} к атаке, но -[] к защите для всей армии.",
    "Cursed: +{} luck but -[] morale for the whole army.": "Проклятие: +{} к удаче, но -[] к морали для всей армии.",
    "Cursed: +{}% HP but -[]% attack for the whole army.":
        "Проклятие: +{}% к здоровью, но -[]% к атаке для всей армии.",
    "Cursed: attacks have a {}% chance per enemy to inflict Gravebound on the target and connected enemies up to <> links away, reducing movement by 25% for [] laps; a flying unit cannot fly and walks. Failed rolls do not stop the chain. Every unit in your army loses {} movement step.":
        "Проклятие: атаки с шансом {}% для каждого врага накладывают «Могильные узы» на цель и связанных с ней врагов на расстоянии до <> {звена|звеньев|звеньев}: на [] {круг|круга|кругов} их запас хода снижается на 25%, а летающий отряд не может летать и ходит пешком. Неудачный бросок не прерывает цепь. Каждый отряд вашей армии теряет {} {шаг|шага|шагов}.",
    "Deals 50% more to water creatures. Fire creatures are immune.":
        "По водным существам — на 50% больше урона. Огненные существа невосприимчивы.",
    "Disables all the unit's abilities for two laps.": "Отключает все способности отряда на два круга.",
    "Does not stack or refill spent shots.": "Не складывается и не восполняет потраченные выстрелы.",
    "Each cell travelled increases the attack power by {}%": "Каждая пройденная клетка увеличивает силу атаки на {}%.",
    "Each enemy stack this unit destroys grants +1 Attack to every surviving allied stack for the rest of the fight.":
        "Каждый вражеский отряд, уничтоженный этим отрядом, даёт всем выжившим союзным отрядам +1 к атаке до конца боя.",
    "Each landed direct attack has a {}% chance to permanently disable and steal one random active ability from the target.\nThe same hit poisons the target for 25% of the damage dealt, plus the attacker's luck. It is not an aura and stacks with Venom Cloud":
        "Каждая попавшая прямая атака с шансом {}% навсегда отключает у цели одну случайную активную способность и забирает её себе.\nТот же удар отравляет цель на 25% нанесённого урона плюс удача атакующего. Это не аура, и яд складывается с «Ядовитым облаком».",
    "Each landed shot or counter-shot has a {}% chance to copy one random active buff from the target\nand wear that copy for the rest of its duration. The target keeps the buff. Auras, army blessings, Water Shield, artifacts and augments cannot be copied":
        "Каждый попавший выстрел или ответный выстрел с шансом {}% копирует с цели один случайный активный положительный эффект\nи носит копию до конца его действия. Цель сохраняет эффект. Ауры, благословения армии, «Водный щит», артефакты и усиления скопировать нельзя.",
    "Each unit attacking the target will receive +{} morale.": "Каждый отряд, атакующий цель, получает +{} к морали.",
    "Each unit gets {}% more health": "Каждое существо отряда получает на {}% больше здоровья.",
    "Earth magic: a Wind Element is struck half again as hard.":
        "Магия земли: по существу со «Стихией ветра» бьёт в полтора раза сильнее.",
    "Enables the caster to use the following spells:\nRiot, Magic Mirror, Mass Riot and Mass Magic Mirror":
        "Позволяет владельцу применять заклинания:\nБуйство, Магическое зеркало, Массовое буйство и Массовое магическое зеркало",
    "Enchant an ally's Armor or Weapon (stack 1).\nEach cast: 50% chance to add +1 (stacks); otherwise +0. Existing bonuses are kept.":
        "Зачаровывает броню или оружие союзника (сила отряда 1).\nКаждое применение: шанс 50% добавить +1 (бонус складывается), иначе +0. Накопленные бонусы сохраняются.",
    "Endless supply of arrows": "Бесконечный запас стрел.",
    "Enemy flying units that start their turn within {} cells of this unit cannot move that turn":
        "Вражеские летающие отряды, начинающие ход в пределах {} {клетки|клеток|клеток} от этого отряда, в этот ход не могут двигаться.",
    "Enemy ranged attacks aimed at this unit consume {} shots instead of one":
        "Вражеские дальние атаки по этому отряду расходуют {} {выстрел|выстрела|выстрелов} вместо одного.",
    "Enemy stacks your army destroys explode, damaging other enemies next to them for {}% of the killing blow's actual damage, with a minimum of [] damage per attacker stack power. Your allies are not damaged.":
        "Вражеские отряды, уничтоженные вашей армией, взрываются и наносят соседним врагам {}% фактического урона добивающего удара, но не менее [] урона за каждую единицу силы атакующего отряда. Ваши союзники урона не получают.",
    "Entering a burning cell costs any creature 1 extra step (double the usual cost)":
        "Вход на горящую клетку стоит любому существу 1 дополнительный шаг (вдвое больше обычного)",
    "Every enemy caught under it takes {} damage.": "Каждый враг под ним получает {} урона.",
    "Every spell still lands on the dragon in full, but its caster takes {}%\nof the magic damage that landed straight back — always, like magic resistance.\nAny debuff has the same {}% chance to be copied onto the caster as well":
        "Любое заклинание по-прежнему поражает дракона в полную силу, но заклинатель сразу получает обратно {}%\nпопавшего магического урона — всегда, как и сопротивление магии.\nЛюбой отрицательный эффект с тем же шансом {}% копируется и на заклинателя.",
    "Every time the unit loses creatures to a hit and survives, it gains +1 armor and step for the rest of the battle":
        "Каждый раз, когда отряд теряет существ от удара и выживает, он получает +1 к броне и +1 шаг до конца боя.",
    "Every unit on a cell touching the target — friend or foe — burns for the same amount.":
        "Каждый отряд на клетке рядом с целью — свой или чужой — получает столько же урона от огня.",
    "Fire attacks are blocked without consuming the blessing.":
        "Огненные атаки блокируются, не расходуя благословение.",
    "Fire magic: a Fire Element is untouched, a Water Element burns half again as hard.":
        "Магия огня: существо со «Стихией огня» не получает урона, а существо со «Стихией воды» горит в полтора раза сильнее.",
    "Flying units get +{}% of additional armor": "Летающие отряды получают +{}% к броне.",
    "Forces the target to retaliate only against the attacker, ignoring all other enemies.":
        "Заставляет цель отвечать только атакующему, игнорируя всех остальных врагов.",
    "Four pages, one for each element the wyrm was hatched from.\nGrants the caster the following spells:\nWhirlpool, Lightning Strike, Ring of Fire and Meteor Shower":
        "Четыре страницы — по одной на каждую из стихий, породивших этого змея.\nДаёт владельцу заклинания:\nВодоворот, Удар молнии, Огненное кольцо и Метеоритный дождь",
    "Fully absorbs the first incoming attack this battle (0 damage taken), then breaks.":
        "Полностью поглощает первую входящую атаку в этом бою (0 урона), после чего разрушается.",
    "Gains 1 step, 2 base attack and 5 health points each lap":
        "Каждый круг получает +1 шаг, +2 к базовой атаке и +5 к здоровью.",
    "Gives Earth immunity. Wind attacks deal {}% more damage":
        "Даёт иммунитет к земле. Атаки ветра наносят на {}% больше урона.",
    "Gives Fire immunity. Water attacks deal {}% more damage":
        "Даёт иммунитет к огню. Атаки воды наносят на {}% больше урона.",
    "Gives Water immunity. Fire attacks deal {}% more damage":
        "Даёт иммунитет к воде. Атаки огня наносят на {}% больше урона.",
    "Gives Wind immunity. Earth attacks deal {}% more damage":
        "Даёт иммунитет к ветру. Атаки земли наносят на {}% больше урона.",
    "Gives {} additinal steps to the owner":
        "Даёт владельцу {} {дополнительный шаг|дополнительных шага|дополнительных шагов}.",
    "Gives {}% chance to reflect any debuff.": "Даёт шанс {}% отразить любой отрицательный эффект.",
    "Grant ability to restore health up to its maximum HP at the start of its turn.":
        "Даёт способность в начале своего хода восстанавливать здоровье до максимума.",
    "Grants +{} base movement distance and +[] armor to all flying units.":
        "Даёт всем летающим отрядам +{} к базовому запасу хода и +[] к броне.",
    "Grants +{} movement, +[] morale, and +<> armor to the whole army.":
        "Даёт всей армии +{} к запасу хода, +[] к морали и +<> к броне.",
    "Grants 100% protection against any magic, including buffs and debuffs":
        "Даёт 100% защиту от любой магии, включая положительные и отрицательные эффекты.",
    "Grants 100% resistance to all Mind attacks and spells. The owner always has 0 morale":
        "Даёт 100% сопротивление всем атакам и заклинаниям Разума. Мораль владельца всегда равна 0.",
    "Grants an ally an additional 30% armor.": "Даёт союзнику дополнительно 30% брони.",
    "Grants the caster the following spells:\nCourage, Helping Hand and Summon Wolves":
        "Даёт владельцу заклинания:\nХрабрость, Рука помощи и Призыв волков",
    "Grants the whole army Deep Wounds Level 1: each attack or response stacks +{}% damage amplification on the target.":
        "Даёт всей армии «Глубокие раны, уровень 1»: каждая атака или ответный удар накапливает на цели +{}% к получаемому урону.",
    "Grants the whole army an additional {}% defense (melee and ranged).":
        "Даёт всей армии дополнительно {}% к защите (от ближних и дальних атак).",
    "Grants the whole army an extra {}% magic defense roll, combined with each unit's own defense instead of added to it.":
        "Даёт всей армии дополнительный бросок магической защиты {}%, который сочетается с собственной защитой каждого отряда, а не прибавляется к ней.",
    "Grants your army +{}% ranged attack and +[]% melee attack.":
        "Даёт вашей армии +{}% к дальней атаке и +[]% к ближней.",
    "Grants your army +{}% status and mind resistance.":
        "Даёт вашей армии +{}% к сопротивлению эффектам Статуса и Разума.",
    "Grants {} barrels to place anywhere in your deployment zone. Each blocks movement and shots until destroyed by one hit.":
        "Даёт {} {бочку|бочки|бочек} для размещения в любом месте вашей зоны расстановки. Каждая блокирует движение и выстрелы, пока её не разрушат одним ударом.",
    "Has {}% additional base armor, while taking {}% more damage from magic":
        "Имеет на {}% больше базовой брони, но получает на {}% больше магического урона.",
    "Heal all allies for {} health points.": "Лечит всех союзников на {} {единицу|единицы|единиц} здоровья.",
    "Heal an ally for {} health points.": "Лечит союзника на {} {единицу|единицы|единиц} здоровья.",
    "Hold Shift while aiming to rotate it. Only free cells catch fire: a creature, the mountain or a":
        "Зажмите Shift при прицеливании, чтобы повернуть стену. Загораются только свободные клетки: занятые существом, горой или",
    "Hurls a fireball at an enemy in line of sight, dealing {} damage.":
        "Бросает огненный шар во врага в зоне прямой видимости и наносит {} урона.",
    "Hurls a second boulder for {}% of the calculated damage": "Бросает второй валун с {}% рассчитанного урона.",
    "Hurls a vine over the battlefield at any enemy no creature is screening,":
        "Бросает лозу через поле боя в любого врага, которого не заслоняет другое существо,",
    "Ignores penalties for hitting targets at long distances": "Игнорирует штраф за стрельбу по дальним целям.",
    "Ignores {}% of the enemy armor on any attacks": "Игнорирует {}% брони врага при любых атаках.",
    "Improves movement steps by {} cells": "Увеличивает запас хода на {} {клетку|клетки|клеток}.",
    "Increase auras range by {} cells": "Увеличивает радиус аур на {} {клетку|клетки|клеток}.",
    "Increase stack abilities power by {}%": "Увеличивает силу способностей отрядов на {}%.",
    "Increases all magic damage the army deals by {}%.": "Увеличивает весь магический урон армии на {}%.",
    "Increases each unit's supply by {}% at the start of the battle":
        "В начале боя численность каждого отряда увеличивается на {}%.",
    "Increases melee units' movement by {}% of their base steps.":
        "Увеличивает запас хода отрядов ближнего боя на {}% от их базовых шагов.",
    "Increases non-magical (physical) AOE damage by {}% at impact, then reduced by the target's status resistance.":
        "Увеличивает немагический (физический) урон по площади на {}% в момент удара; затем он снижается сопротивлением цели эффектам Статуса.",
    "Increases ranged units' base attack by {} and melee units' base attack by [].":
        "Повышает базовую атаку стрелков на {}, а отрядов ближнего боя — на [].",
    "Increases the army's base armor by {}.": "Повышает базовую броню армии на {}.",
    "Increases the army's luck by {}.": "Повышает удачу армии на {}.",
    "Increases the power of non-healing castable buffs allied units apply to allies by {}%. Increases Blacksmith's Craft chances for a double attack or a frozen weapon by the same percentage. Does not affect healing, resurrection, augments, artifacts, auras, or passive effects.":
        "Усиливает на {}% положительные эффекты заклинаний (кроме лечения), которые союзные отряды накладывают на союзников. На столько же процентов повышает шансы «Ковки» Кузнеца на двойную атаку и замороженное оружие. Не влияет на лечение, воскрешение, усиления, артефакты, ауры и пассивные эффекты.",
    "Invulnerable to Mind attacks and spells, and to poison.\nWhile 50% more vulnerable to Status attacks. Cannot be healed or resurrected and always has 0 morale":
        "Неуязвим к атакам и заклинаниям Разума, а также к яду.\nПри этом на 50% уязвимее к атакам Статуса. Не может быть вылечен или воскрешён, мораль всегда равна 0.",
    "Invulnerable to mental attacks, poison and vampirism. Vulnerable to holy attacks":
        "Неуязвим к ментальным атакам, яду и вампиризму. Уязвим к святым атакам.",
    "It is fire damage: armor does not stop it, magic resistance does.":
        "Это огненный урон: броня от него не защищает, а сопротивление магии — защищает.",
    "Lands second attack with {}% of the calculated damage": "Наносит вторую атаку с {}% рассчитанного урона.",
    "Lands second shot with {}% of the calculated damage": "Делает второй выстрел с {}% рассчитанного урона.",
    "Lasts 1 lap.": "Действует 1 круг.",
    "Lasts 1 lap; when the vortex ends the creature acts normally again.":
        "Действует 1 круг; когда водоворот исчезает, существо снова действует как обычно.",
    "Lasts 1 laps.": "Действует 1 круг.",
    "Lasts 2 laps.": "Действует 2 круга.",
    "Lasts 3 laps.": "Действует 3 круга.",
    "Lasts for the rest of the fight.": "Действует до конца боя.",
    "Lasts till broken.": "Действует до разрушения.",
    "Lasts till the end of the fight.": "Действует до конца боя.",
    "Lasts until broken.": "Действует до разрушения.",
    "Lays a burning wall across 4 cells in a straight line, anywhere on the field, in any of the four orientations.":
        "Выкладывает огненную стену на 4 клетки по прямой — в любом месте поля и в любом из четырёх направлений.",
    "Level []. Augment boosts the entire team's base armor by {}% and adds +{} magic armor.":
        "Уровень []. Усиление повышает базовую броню всей команды на {}% и добавляет +{} к магической броне.",
    "Level []. Augment boosts the entire team's movement steps by {}.":
        "Уровень []. Усиление увеличивает запас хода всей команды на {} {шаг|шага|шагов}.",
    "Level []. Augment increases all magic damage dealt by the entire team by {}%.":
        "Уровень []. Усиление повышает весь магический урон команды на {}%.",
    "Level []. Augment increases the base attack of the entire team by {}%.":
        "Уровень []. Усиление повышает базовую атаку всей команды на {}%.",
    "Level []. Augment increases the team's ranged units' base attack by {}% and extends their shot range by {}%.":
        "Уровень []. Усиление повышает базовую атаку стрелков команды на {}% и увеличивает их дальность стрельбы на {}%.",
    "Loses {} hp at the start of each of its turns.": "Теряет {} здоровья в начале каждого своего хода.",
    "Luck Blessing: all allies gain +{} luck (total luck is capped at 10).":
        "Благословение удачи: все союзники получают +{} к удаче (общая удача не выше 10).",
    "Magical: it ignores armor, but magic resistance cuts it down.":
        "Магический урон: игнорирует броню, но снижается сопротивлением магии.",
    "Maximum targets: {}. Ranged attacks deal {damage}% of normal ranged damage to the chosen enemy, then bounce clockwise to eligible enemies.\nA 1-cell gap keeps full damage; a 2-cell gap deals {halfDamage}% of normal ranged damage and ends the flight there.\nA dodged target also ends it. Each enemy is hit once, and allies are never hit.":
        "Максимум целей: {}. Дальняя атака наносит выбранному врагу {damage}% обычного урона дальнего боя, затем отскакивает по часовой стрелке к подходящим врагам.\nЗазор в 1 клетку сохраняет полный урон; зазор в 2 клетки даёт {halfDamage}% обычного урона дальнего боя и заканчивает полёт.\nУклонение цели тоже заканчивает полёт. Каждый враг получает удар один раз, союзники не задеваются.",
    "Melee and ranged attacks, retaliations included, set every unit they damage alight for {}% of the damage that landed.":
        "Атаки ближнего и дальнего боя, включая ответные, поджигают каждый задетый отряд на {}% нанесённого урона.",
    "Melee attacks also affect enemies standing next to smaller targets with a {}% of attack power":
        "Атаки ближнего боя также задевают врагов, стоящих рядом с меньшими целями, с {}% силы атаки.",
    "Melee attacks deal additional damage equal to {}% of the target's max hp":
        "Атаки ближнего боя наносят дополнительный урон, равный {}% максимального здоровья цели.",
    "Melee attacks strip {} armor (Status) from the target. The effect stacks":
        "Атаки ближнего боя снимают с цели {} брони (Статус). Эффект складывается.",
    "Melee damage is not reduced": "Урон в ближнем бою не снижается.",
    "Next attack with Deep Wounds ability will deal {}% more damage.":
        "Следующая атака отряда со способностью «Глубокие раны» нанесёт на {}% больше урона.",
    "On a ranged attack, there is a {}% chance to apply any of the following debuffs to the target:\nCurse, Sadness, Quagmire, Weakening Beam, Weakness, Rangebane, or Cowardice. Multiple debuffs can be applied in a single shot":
        "При дальней атаке с шансом {}% накладывает на цель любой из отрицательных эффектов:\nПроклятие, Печаль, Трясина, Ослабляющий луч, Слабость, Погибель стрелков или Трусость. За один выстрел может сработать несколько эффектов.",
    "On attack or response, deals {}/{}/{}/{}% of the damage\nto the connected enemy (Wind). Depending on how far the enemy is from the target.\nEarth Elements take 50% more. A Wind Element earths the bolt: it takes nothing\nand the chain stops there":
        "При атаке или ответном ударе наносит {}/{}/{}/{}% урона\nсвязанному врагу (Ветер) — в зависимости от того, насколько враг далеко от цели.\nСущества со «Стихией земли» получают на 50% больше. Существо со «Стихией ветра» заземляет молнию: оно не получает урона,\nи цепь на нём обрывается.",
    "On attack there is {}% chance to deal {}% more damage": "При атаке с шансом {}% наносит на {}% больше урона.",
    "On attack, a chance to petrify (instantly kill) one of the target's\ncreatures. Higher-level units are easier to petrify; ranged shots\npetrify less the farther away the target is.":
        "При атаке может окаменить (мгновенно убить) одно из существ\nцели. Существ более высокого уровня окаменить легче; дальние выстрелы\nокаменяют тем реже, чем дальше цель.",
    "On attack, a {}% chance to frighten the target. A frightened enemy\ncan neither attack nor retaliate against the gazer for 1 turn,\nbut is free to strike anyone else":
        "При атаке с шансом {}% пугает цель. Напуганный враг\n1 ход не может ни атаковать, ни отвечать тому, кто на него взглянул,\nно может бить любого другого.",
    "On attack, has a {}% chance to blind (Mind) an enemy for 2 turns":
        "При атаке с шансом {}% ослепляет врага (Разум) на 2 хода.",
    "On attack, has a {}% chance to stun (Status) an enemy for 1 turn":
        "При атаке с шансом {}% оглушает врага (Статус) на 1 ход.",
    "On attack, {}% chance to Hamstring a flying enemy for 3 laps: it cannot fly and walks, its movement range reduced by 30%":
        "При атаке с шансом {}% подрезает сухожилия летающему врагу на 3 круга: он не может летать и ходит пешком, а его запас хода снижен на 30%.",
    "On hit, permanently transfers {} base armor from the target to this unit.\nA target cannot be reduced below 1 base armor.":
        "При ударе навсегда переносит {} базовой брони с цели на этот отряд.\nБазовая броня цели не опускается ниже 1.",
    "Once per battle, fully absorbs the first incoming attack (0 damage taken), then breaks.\nFire attacks pass through without breaking it, including Fireball, Fire Breath, Fire Shield and Fireforged burns.":
        "Один раз за бой полностью поглощает первую входящую атаку (0 урона), после чего разрушается.\nОгненные атаки проходят сквозь щит, не разрушая его, — в том числе «Огненный шар», «Огненное дыхание», «Огненный щит» и ожоги от «Огнекованого меча».",
    "Only {}% of the arrows are available": "Доступно только {}% стрел.",
    "Opens a churning vortex under an enemy and chains it to the spot.":
        "Открывает под врагом бурлящий водоворот и приковывает его к месту.",
    "Provides {}% resistance to all magical attacks and debuffs":
        "Даёт {}% сопротивления всем магическим атакам и отрицательным эффектам.",
    "Rallying Volley Blessing grants +{} ranged shots once, anywhere on the battlefield.":
        "Благословение слаженного залпа один раз даёт +{} {выстрел|выстрела|выстрелов} в любой точке поля боя.",
    "Ranged allies within 2 cells shoot {}% further": "Союзные стрелки в радиусе 2 клеток стреляют на {}% дальше.",
    "Ranged allies within range gain +{}% shot distance.":
        "Союзные стрелки в радиусе ауры получают +{}% к дальности стрельбы.",
    "Ranged attacks deal {}% of the damage to all units adjacent to the target unit's cell.\nRanged attacks ignore structures. The enemy responds after all damage has been dealt.":
        "Дальние атаки наносят {}% урона всем отрядам на клетках, соседних с клеткой цели.\nДальние атаки игнорируют постройки. Враг отвечает после нанесения всего урона.",
    "Ranged attacks go through the targets and deal {}%\nof the damage to affected units. Disables responses on both ends":
        "Дальние атаки проходят сквозь цели и наносят {}%\nурона задетым отрядам. Ответы отключены с обеих сторон.",
    "Ranged attacks inflict {}% of the damage on all units adjacent to the target cell.\nRanged attacks ignore structures. The enemy responds after all damage has been dealt.":
        "Дальние атаки наносят {}% урона всем отрядам на клетках, соседних с целевой клеткой.\nДальние атаки игнорируют постройки. Враг отвечает после нанесения всего урона.",
    "Ranged units gain +{} attack for each ranged unit in the army.":
        "Стрелки получают +{} к атаке за каждого стрелка в армии.",
    "Ranged units have a {}% chance to make one extra attack.":
        "Стрелки с шансом {}% совершают одну дополнительную атаку.",
    "Reflects back {}% in Fire damage to anyone who decides to attack them by melee":
        "Возвращает {}% урона в виде огня каждому, кто атакует владельца в ближнем бою.",
    "Reflects {}% of consumed magical damage back to attacker.":
        "Отражает {}% полученного магического урона обратно в атакующего.",
    "Requires stack power 4.": "Требуется сила отряда 4.",
    "Responds on each attack": "Отвечает на каждую атаку.",
    "Resurrect fallen ally units on the battlefield (never a Mechanism unit). Up to {} total hit points.":
        "Воскрешает павших союзников на поле боя (кроме отрядов с «Механизмом»). Всего до {} {единицы|единиц|единиц} здоровья.",
    "Sends a small fireball at an enemy in line of sight, dealing {} damage.":
        "Запускает небольшой огненный шар во врага в зоне прямой видимости и наносит {} урона.",
    "Sets the target's luck to -10, even with Cursed Ward alone. Luck Blessing or Clover of Fortune sets the target's luck to 0.":
        "Снижает удачу цели до -10, даже если у неё есть только «Проклятый оберег». С «Благословением удачи» или «Клевером удачи» удача цели становится 0.",
    "Sharpened Weapons Blessing grants +{}% base attack power anywhere on the battlefield.":
        "Благословение заточенного оружия даёт +{}% к базовой силе атаки в любой точке поля боя.",
    "Spectral chains reduce the unit's movement range by 25%.": "Призрачные цепи снижают запас хода отряда на 25%.",
    "Spells, Fire Wall, Chain Lightning, Fire Breath and Fire Shield.":
        "Заклинания, «Огненная стена», «Цепная молния», «Огненное дыхание» и «Огненный щит».",
    "Standing within range on hit grants {}% of additional attack damage to the enemy owner.":
        "Нахождение в радиусе ауры в момент удара даёт вражескому владельцу ауры {}% дополнительного урона.",
    "Summon {} wolves to fight for your team.": "Призывает {} {волка|волков|волков} сражаться за вашу команду.",
    "Swaps with an opponent of the same size up to one cell beyond its movement range when casted":
        "При применении меняется местами с противником того же размера в пределах своего запаса хода плюс ещё одна клетка.",
    "Swaps with an opponent of the same size within caster's movement range.":
        "Меняется местами с противником того же размера в пределах запаса хода заклинателя.",
    "Sylvan Focus Blessing: all allies deal +{}% magic damage.":
        "Благословение лесной силы: все союзники наносят +{}% магического урона.",
    "Team can place {} more units on the board": "Команда может разместить на поле ещё {} {отряд|отряда|отрядов}.",
    "The affected enemy is unable to move and has {}% damage reduction for 1 lap.":
        "Поражённый враг не может двигаться и наносит на {}% меньше урона в течение 1 круга.",
    "The affected unit cannot physically attack enemies with higher cumulative HP.":
        "Поражённый отряд не может физически атаковать врагов с большим суммарным здоровьем.",
    "The affected unit is unable to perform ranged attacks.": "Поражённый отряд не может совершать дальние атаки.",
    "The affected unit's morale is at its lowest level.": "Мораль поражённого отряда падает до минимума.",
    "The allied unit's morale has reached its peak.": "Мораль союзного отряда достигает пика.",
    "The bonus and penalty end immediately if either linked stack dies.":
        "Бонус и штраф немедленно исчезают, если любой из связанных отрядов погибает.",
    "The creature receives a 10% boost to all stats, including its abilities.":
        "Существо получает +10% ко всем характеристикам, включая способности.",
    "The creature skips its next turn — exactly one activation, no more.":
        "Существо пропускает свой следующий ход — ровно одну активацию, не больше.",
    "The entire army gets +{} morale and +{} luck": "Вся армия получает +{} к морали и +{} к удаче.",
    "The first other hit is fully absorbed, then every allied ring dissolves. Water Element attacks and water magic bypass absorption and dissolve every ring.":
        "Первое другое попадание полностью поглощается, после чего все союзные кольца исчезают. Атаки отрядов со «Стихией воды» и магия воды проходят сквозь поглощение и снимают все кольца.",
    "The owner becomes untargetable, unless there is an enemy unit within the aura range":
        "Владельца нельзя выбрать целью, если в радиусе ауры нет вражеского отряда.",
    "The owner becomes untargetable, unless there is an enemy unit within the aura range.":
        "Владельца нельзя выбрать целью, если в радиусе ауры нет вражеского отряда.",
    "The owner gains {}% of additional damage for each enemy standing within range during attack":
        "При атаке владелец получает {}% дополнительного урона за каждого врага в радиусе ауры.",
    "The struck cell and its eight neighboring cells form a 3x3 blast, hitting friend and foe for the same damage.":
        "Поражённая клетка и восемь соседних образуют взрыв 3×3, который наносит своим и чужим одинаковый урон.",
    "The struck creature also loses 1.5 steps, unless its magic armor shrugs the snare off.":
        "Поражённое существо также теряет 1,5 шага, если его магическая броня не стряхнёт путы.",
    "The unit cannot be targeted by the enemy team.": "Вражеская команда не может выбрать этот отряд целью.",
    "The unit forfeits its turn and cannot take any actions.": "Отряд пропускает ход и не может ничего делать.",
    "The unit gains +{} attack and armor points for each cell travelled\nDoesn't increase above 50 base points":
        "Отряд получает +{} к атаке и броне за каждую пройденную клетку.\nБонус не поднимает их выше 50 базовых очков.",
    "The unit has a {}% chance to absorb any debuff\napplied to an ally within range and apply it to themselves instead":
        "С шансом {}% отряд забирает на себя любой отрицательный эффект,\nналоженный на союзника в радиусе ауры.",
    "The unit has a {}% probability of missing their physical attacks.":
        "Отряд промахивается физическими атаками с вероятностью {}%.",
    "The unit is completely visible to the enemy team.": "Отряд полностью виден вражеской команде.",
    "The unit is frozen solid, skipping its turns and unable to respond.":
        "Отряд заморожен: пропускает ходы и не может отвечать на атаки.",
    "The unit rejuvenates back to {}% of the maximum health upon killing an enemy":
        "Убив врага, отряд восстанавливает здоровье до {}% от максимума.",
    "The unit skips turn and unable to respond.": "Отряд пропускает ход и не может отвечать на атаки.",
    "The unit temporarily lost {} armor.": "Отряд временно потерял {} брони.",
    "The unit's attack power increases in proportion to the number of lost units. Current power: {}%":
        "Сила атаки отряда растёт пропорционально числу потерянных существ. Текущая сила: {}%.",
    "The unit's attacks are not responded": "На атаки этого отряда не отвечают.",
    "The unit's base armor is reduced by 24%.": "Базовая броня отряда снижена на 24%.",
    "The unit's base attack is reduced by 30%.": "Базовая атака отряда снижена на 30%.",
    "The unit's movement range is reduced by 25%.": "Запас хода отряда снижен на 25%.",
    "The vine lands on the cells either way.": "Лоза ложится на клетки в любом случае.",
    "This unit gains a separate {}% chance to stun the enemy it hits for a turn (scaled by the Abomination's power and luck).":
        "Отряд получает отдельный шанс {}% оглушить врага, по которому попал, на 1 ход (зависит от силы и удачи Мерзости).",
    "Throws a 3x3 smoke cloud onto free cells anywhere on the battlefield.":
        "Бросает облако дыма 3×3 на свободные клетки в любой точке поля боя.",
    "Tie up the Horses Blessing: allied non-flying units gain +{} movement distance anywhere on the battlefield.":
        "Благословение «Запрягай коней»: нелетающие союзники получают +{} к запасу хода в любой точке поля боя.",
    "Too frightened to face the beast that gazed at it. Can neither attack nor retaliate against that enemy, but may still strike anyone else.":
        "Отряд слишком напуган, чтобы противостоять чудовищу, взглянувшему на него. Он не может ни атаковать этого врага, ни отвечать ему, но может бить любого другого.",
    "Transfers 30% of the caster's max HP and base armor to an ally through a golden spiritual link.":
        "Передаёт союзнику 30% максимального здоровья и базовой брони заклинателя через золотую духовную связь.",
    "Unit acts on its own, with all its moves decided by the AI, not the player":
        "Отряд действует сам: все его ходы решает ИИ, а не игрок.",
    "Unit has no melee attack": "У отряда нет атаки ближнего боя.",
    "Unit has {}% chance to dodge a level 4 (2x2) unit's physical attack":
        "Отряд с шансом {}% уклоняется от физической атаки отряда 4-го уровня (2×2).",
    "Unit has {}% chance to dodge physical attack": "Отряд с шансом {}% уклоняется от физической атаки.",
    "Unit reaches maximum morale, increasing its attack multiplier to 1.25.":
        "Отряд достигает максимальной морали: множитель атаки повышается до 1,25.",
    "Unit's morale falls to its lowest level, reducing its attack multiplier to 0.8.":
        "Мораль отряда падает до минимума: множитель атаки снижается до 0,8.",
    "Upon coming into contact with lava at the center of the map,\nthe creature receives a 10% boost to all stats, including its abilities.\nThe creature can move through the lava or remain standing in it":
        "При контакте с лавой в центре карты\nсущество получает +10% ко всем характеристикам, включая способности.\nСущество может проходить через лаву или стоять в ней.",
    "Walks its own vines for free: a vined cell costs no steps at all, straight or diagonal,\nso it can follow a connected vine to its far end. Plain ground stays within its normal movement range.":
        "Ходит по своей лозе бесплатно: клетка с лозой не стоит ни одного шага — ни по прямой, ни по диагонали,\nпоэтому отряд может пройти по связанной лозе до самого её конца. По обычной земле он движется в пределах своего запаса хода.",
    "Warding Mane Blessing grants {}% magic defence.": "Благословение оберегающей гривы даёт {}% защиты от магии.",
    "Water magic: a Water Element cannot be chained by it.":
        "Магия воды: существо со «Стихией воды» водоворот не удержит.",
    "When applied with a {}% chance,\nParalysis (Status) prevents the affected enemy from moving and reduces their damage by {}%\nfor 1 lap.":
        "С шансом {}%\n«Паралич» (Статус) не даёт поражённому врагу двигаться и снижает его урон на {}%\nна 1 круг.",
    "When applied with a {}% chance, Aggr (Mind) causes the enemy to attack only back for 1 turn":
        "С шансом {}% «Агр» (Разум) заставляет врага 1 ход атаковать только спровоцировавший его отряд.",
    "When cast, all allies gain +1 movement step for each caster\nand are ensured to deal maximum damage with each attack":
        "При применении все союзники получают +1 шаг за каждого заклинателя\nи гарантированно наносят максимальный урон каждой атакой.",
    "When cast, all flying units gain 4 base armor points while losing 4 movement points, including enemies":
        "При применении все летающие отряды, включая вражеские, получают +4 к базовой броне, но теряют 4 шага.",
    "When cast, hurls a vine at an enemy in line of sight, leaving it across every cell on the way.\nA non-flying creature pays 1 extra step to cross a vined cell.\nAny enemy that ends its move standing in the vine loses {} steps, as does the creature struck\nMagic armor can shrug the snare off the struck creature, but never stops the vine landing":
        "При применении бросает лозу во врага в зоне прямой видимости, оставляя её на каждой клетке по пути.\nНелетающее существо тратит 1 дополнительный шаг, чтобы пересечь клетку с лозой.\nЛюбой враг, закончивший ход в лозе, теряет {} {шаг|шага|шагов} — как и поражённое существо.\nМагическая броня может стряхнуть путы с поражённого существа, но лоза на клетки ложится всегда.",
    "When this unit destroys a level 1-3 creature, one Arachna Spider emerges from it.\nDestroying a level 4 creature instead creates one Arachna Queen":
        "Когда этот отряд уничтожает существо 1–3 уровня, из него появляется один Паук-арахна.\nУничтоженное существо 4 уровня вместо этого порождает одну Королеву арахн.",
    "While this ability is active, no unit can use Hourglass to wait.":
        "Пока способность действует, ни один отряд не может ждать с помощью песочных часов.",
    "While this unit is alive and not Broken, all allies gain +{} luck anywhere on the battlefield (total luck is capped at 10).\nEach stack-power tier grants 20% of base power (20/40/60/80/100%). Only the strongest allied source applies.":
        "Пока этот отряд жив и не под «Разломом», все союзники в любой точке поля боя получают +{} к удаче (общая удача не выше 10).\nКаждая ступень силы отряда даёт 20% базовой силы (20/40/60/80/100%). Действует только сильнейший союзный источник.",
    "While this unit is alive, all allied flying units gain +{} attack, +{} defense and +{} movement distance":
        "Пока этот отряд жив, все союзные летающие отряды получают +{} к атаке, +{} к защите и +{} к запасу хода.",
    "While this unit is alive, all allied melee and magic units on the battlefield gain +{}% base attack power.\nDoes not stack with other Sharpened Weapons Blessings.":
        "Пока этот отряд жив, все союзные отряды ближнего боя и магии на поле боя получают +{}% к базовой силе атаки.\nНе складывается с другими «Благословениями заточенного оружия».",
    "While this unit is alive, all allied non-flying units gain +{} movement distance anywhere on the battlefield.\nBase movement is 0.42/0.84/1.26/1.68/2.1 at stack power 1–5, multiplied by (1 + this unit's luck / 100). Only the strongest allied source applies.":
        "Пока этот отряд жив, все союзные нелетающие отряды в любой точке поля боя получают +{} к запасу хода.\nБазовый бонус — 0,42/0,84/1,26/1,68/2,1 при силе отряда 1–5, умноженный на (1 + удача этого отряда / 100). Действует только сильнейший союзный источник.",
    "While this unit is alive, all allies deal +{}% magic damage anywhere on the battlefield.\nEach stack-power tier grants 20% of base power (20/40/60/80/100%). Only the strongest allied source applies.":
        "Пока этот отряд жив, все союзники в любой точке поля боя наносят +{}% магического урона.\nКаждая ступень силы отряда даёт 20% базовой силы (20/40/60/80/100%). Действует только сильнейший союзный источник.",
    "While this unit is alive, all allies gain +{} movement distance anywhere on the battlefield.\nEach stack-power tier grants 20% of base power (20/40/60/80/100%). Only the strongest allied source applies.":
        "Пока этот отряд жив, все союзники в любой точке поля боя получают +{} к запасу хода.\nКаждая ступень силы отряда даёт 20% базовой силы (20/40/60/80/100%). Действует только сильнейший союзный источник.",
    "While this unit is alive, all allies on the board gain a +{}% defense bonus against ranged attacks.\nPower scales 5/10/15/20/25 with stack size, then scales by this unit's Luck percentage.\nThe owner is immune to being shot through and does not propagate AOE range damage":
        "Пока этот отряд жив, все союзники на поле получают +{}% к защите от дальних атак.\nСила растёт как 5/10/15/20/25 с размером отряда, затем умножается на процент удачи этого отряда.\nВладельца нельзя прострелить насквозь, и он не передаёт дальний урон по площади.",
    "While this unit is alive, all allies on the board gain {}% magic defence.\nPower is always 10 + this unit's Luck and does not scale with stack size.":
        "Пока этот отряд жив, все союзники на поле получают {}% защиты от магии.\nСила всегда равна 10 + удача этого отряда и не зависит от размера отряда.",
    "While this unit is alive, all allies on the board gain {}% magic defence.\nPower scales 5/10/15/20/25 with stack size, then scales by this unit's Luck percentage.":
        "Пока этот отряд жив, все союзники на поле получают {}% защиты от магии.\nСила растёт как 5/10/15/20/25 с размером отряда, затем умножается на процент удачи этого отряда.",
    "Wolf Trail Blessing: all allies gain +{} movement distance.":
        "Благословение волчьей тропы: все союзники получают +{} к запасу хода.",
    "Your attacks have a 20% chance to Break the enemy hit (muting its abilities), at the cost of a 4% chance to miss.":
        "Ваши атаки с шансом 20% накладывают на поражённого врага «Разлом» (заглушая его способности), но с шансом 4% промахиваются.",
    "and are ensured to deal maximum damage with each attack.":
        "и гарантированно наносят максимальный урон каждой атакой.",
    "and sears it for {}% of its maximum health, friend or foe alike. A flying creature":
        "и обжигает его на {}% максимального здоровья — и своих, и чужих. Летающее существо",
    "clears the flames in flight and is only seared for the burning cells it lands on.":
        "пролетает над пламенем и обжигается только на тех горящих клетках, где приземляется.",
    "leaving it across every cell on the way that can hold it.":
        "оставляя её на каждой клетке по пути, где она может лечь.",
    "narrowed-away cell under the line is skipped and the rest of the line still burns.":
        "исчезнувшие при сужении поля пропускаются, а остальная линия всё равно горит.",
    "{}% chance to absorb any debuff applied to an ally within range and apply it to themselves instead.":
        "С шансом {}% носитель ауры забирает на себя отрицательный эффект, наложенный на союзника в радиусе ауры.",
    "{}% chance to apply Break on attack which disables enemy abilities for 2 turns":
        "При атаке с шансом {}% накладывает «Разлом», отключающий способности врага на 2 хода.",
    "{}% chance, plus the attacking unit's current luck, for any attack to slow the target for [] laps.":
        "С шансом {}% (плюс текущая удача атакующего отряда) любая атака замедляет цель на [] {круг|круга|кругов}.",
    "{}% higher damage when hit from the enemy respawn side":
        "Урон на {}% выше при ударе со стороны зоны появления врага.",
    "{}% of the physical damage dealt to this unit is absorbed by the aura's owner, capped at this stack's remaining HP and recalculated against the owner's armor. Magical damage is not absorbed.":
        "{}% физического урона по этому отряду принимает на себя владелец ауры — не больше оставшегося здоровья отряда и с пересчётом по броне владельца. Магический урон не поглощается.",
};
