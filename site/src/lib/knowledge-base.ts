import { artifacts } from "./artifacts-data";
import { gameName, gameNameVariants } from "./knowledge/names-zh";
import { byLanguage, localizedFactionName } from "./localization";
import { spells } from "./spells-data";
import { abilities, allUnits, attackLabel, cardDescription, movementLabel } from "./units-data";
import type { Language } from "./site-data";

export * from "./knowledge-search";
import type { KnowledgeEntry } from "./knowledge-search";

const rulesEntries = (language: Language): KnowledgeEntry[] => {
    const topics = byLanguage(language, {
        ru: [
            [
                "Первый матч",
                "От выбора режима и перка до выбора армии, усилений, подтверждения расстановки и первого боя.",
                "rules-loop",
                "цикл ход матча фазы начало как играть практика доктрина",
            ],
            [
                "Как победить",
                "Уничтожьте все вражеские отряды; сужение поля и Армагеддон завершают затяжной бой, а одновременная гибель обеих армий даёт ничью.",
                "rules-victory",
                "победа цель",
            ],
            [
                "Выбор армии",
                "Перк, заранее сохранённый запрет в рейтинговых матчах, наборы, порядок выбора и состав 2/2/1/1 по уровням.",
                "rules-draft",
                "драфт выбор пики уровни бан",
            ],
            [
                "Характеристики отрядов",
                "Как читать здоровье, атаку, урон, броню, инициативу, запас хода и дальность.",
                "rules-unit-stats",
                "параметры карточка юниты существа",
            ],
            [
                "Усиления",
                "От пяти до семи очков перка на расстановку, броню, ближний бой, магию, стрельбу и передвижение.",
                "rules-augments",
                "апгрейды улучшения очки",
            ],
            [
                "Перки",
                "Три перка выбора армии: сколько состава соперника вы видите и сколько очков усилений даёт каждый.",
                "rules-doctrines",
                "доктрины разведка очки Разведчик Мастер шпионажа Боевой транс Scout Spymaster Battle Trance",
            ],
            [
                "Синергии",
                "Бонусы фракций за 2, 4 и 6 разных существ Жизни, Хаоса, Силы или Природы в выбранном составе — и как определяется вариант.",
                "rules-synergies",
                "фракции бонусы проценты",
            ],
            [
                "Расстановка",
                "Зоны старта, разделение отрядов, размеры 1×1/2×1/2×2, линии огня, ауры и подготовка построения.",
                "rules-placement",
                "позиционирование поле формация",
            ],
            [
                "Ходы и бой",
                "Движение, атаки, заклинания, порядок ходов, ожидание, ответные удары и три вида сопротивления.",
                "rules-mechanics",
                "механики действия песочные часы",
            ],
            [
                "Мораль и удача",
                "Ход первым или последним в круге, модификаторы атаки, удача, защита и сила отряда.",
                "rules-morale",
                "темп",
            ],
            [
                "Карты и Армагеддон",
                "Сужение поля, препятствия в центре, лава и четыре финальные волны урона.",
                "rules-map",
                "карта круг сужение",
            ],
        ],
        zh: [
            [
                "你的第一场对局",
                "选择模式与战略，完成征召和强化，确认布阵，然后打响你的第一场战斗。",
                "rules-loop",
                "流程 对局 阶段 开始 怎么玩 新手 练习",
            ],
            [
                "如何获胜",
                "消灭敌方所有部队；战场收缩和末日审判会终结僵局，双方军队同时覆灭则为平局。",
                "rules-victory",
                "胜利 目标 平局",
            ],
            [
                "征召",
                "战略、排位赛预设的禁用、组合、选择顺序，以及按单位等级划分的2/2/1/1阵容。",
                "rules-draft",
                "选择 禁用 等级 阵容",
            ],
            ["单位属性", "如何解读生命值、攻击、伤害、护甲、先攻、移动和射程。", "rules-unit-stats", "属性 卡片 数值"],
            [
                "强化",
                "将战略提供的5到7点强化点数分配到布阵、护甲、近战、魔法、远程和移动上。",
                "rules-augments",
                "强化点数 升级",
            ],
            [
                "战略",
                "三种征召战略：你能看到对手多少阵容，以及各自提供多少强化点数。",
                "rules-doctrines",
                "侦察 谍报大师 战斗恍惚 点数 scout spymaster battle trance",
            ],
            [
                "阵营羁绊",
                "征召2、4或6个不同的生命、混沌、力量或自然单位即可解锁的加成，以及羁绊变体如何决定。",
                "rules-synergies",
                "阵营 加成 百分比",
            ],
            [
                "布阵",
                "部署区域、拆分部队、1×1/2×1/2×2占地、射击线路、光环与阵型规划。",
                "rules-placement",
                "站位 战场 阵型",
            ],
            ["回合与战斗", "移动、攻击、法术、行动顺序、等待、反击和三种抗性。", "rules-mechanics", "行动 机制"],
            ["士气与幸运", "在一轮中率先或最后行动、攻击修正、幸运、防御与部队强度。", "rules-morale", "节奏"],
            ["地图与末日审判", "战场收缩、中央障碍、熔岩和最后四波伤害。", "rules-map", "轮 收缩 地图"],
        ],
        en: [
            [
                "Your first match",
                "Choose a mode and doctrine, draft, upgrade, confirm deployment, and play your first battle.",
                "rules-loop",
                "phases match flow start how to play practice",
            ],
            [
                "How to win",
                "Remove every enemy stack; narrowing and Armageddon resolve stalls, while a simultaneous wipe is a draw.",
                "rules-victory",
                "victory objective",
            ],
            [
                "Draft",
                "Doctrine, the pre-saved ranked ban, bundles, pick order, and the 2/2/1/1 roster by unit level.",
                "rules-draft",
                "selection picks tiers",
            ],
            [
                "Unit statistics",
                "How to read health, attack, damage, armor, initiative, movement, and range.",
                "rules-unit-stats",
                "stats card",
            ],
            [
                "Augments",
                "Spend the doctrine's five-to-seven points across placement, armor, melee, magic, ranged, and movement.",
                "rules-augments",
                "upgrades points",
            ],
            [
                "Doctrines",
                "The three draft doctrines: how much of the opponent you see, and the augment points it pays.",
                "rules-doctrines",
                "doctrines scout spymaster battle trance points",
            ],
            [
                "Faction synergies",
                "Bonuses unlocked by drafting 2, 4, or 6 distinct Life, Chaos, Might, or Nature units—and how the variant is determined.",
                "rules-synergies",
                "factions bonuses percentages",
            ],
            [
                "Placement",
                "Deployment zones, stack splitting, 1x1/2x1/2x2 footprints, firing lanes, auras, and formation planning.",
                "rules-placement",
                "positioning board",
            ],
            [
                "Turns and combat",
                "Movement, attacks, spells, turn order, Hourglass, responses, and three resistance types.",
                "rules-mechanics",
                "actions mechanics",
            ],
            [
                "Morale and luck",
                "Acting first or last in a lap, attack modifiers, luck, defense, and stack power.",
                "rules-morale",
                "tempo",
            ],
            [
                "Maps and Armageddon",
                "Battlefield narrowing, center obstacles, lava, and four final damage waves.",
                "rules-map",
                "lap shrinking",
            ],
        ],
    });

    return topics.map(([name, description, target, keywords]) => ({
        key: `rules:${target}`,
        section: "rules",
        name,
        englishName: name,
        description,
        meta: byLanguage(language, { en: "Game rules", ru: "Правила игры", zh: "游戏规则" }),
        image: "/assets/images/knowledge-base/rules-live-combat.webp",
        target,
        searchText: `${name} ${description} ${keywords}`,
    }));
};

/** A catalogue text on one line: Chinese joins the game's hard-wrapped lines without the space a line break leaves. */
const oneLine = (language: Language, text: string): string =>
    language === "zh" ? text.replace(/\s*\n\s*/g, "") : text;

export function buildKnowledgeEntries(language: Language): KnowledgeEntry[] {
    const attackLabels = byLanguage<Record<string, string>>(language, {
        en: {},
        ru: {
            MELEE: "Ближняя атака",
            RANGE: "Дальняя атака",
            MAGIC: "Магическая атака",
            MELEE_MAGIC: "Ближняя / магическая атака",
        },
        zh: { MELEE: "近战攻击", RANGE: "远程攻击", MAGIC: "魔法攻击", MELEE_MAGIC: "近战 / 魔法攻击" },
    });
    const movementLabels = byLanguage<Record<string, string>>(language, {
        en: {},
        ru: { WALK: "пешком", FLY: "полёт", TELEPORT: "телепорт" },
        zh: { WALK: "步行", FLY: "飞行", TELEPORT: "传送" },
    });
    const spellBookLabels = byLanguage<Record<string, string>>(language, {
        en: {},
        ru: { System: "Система", Life: "Жизнь", Nature: "Природа", Chaos: "Хаос", Death: "Смерть", Order: "Порядок" },
        zh: { System: "系统", Life: "生命", Nature: "自然", Chaos: "混沌", Death: "死亡", Order: "秩序" },
    });
    const spellKindLabels = byLanguage<Record<string, string>>(language, {
        en: { spellbook: "Spell book", ability: "Ability", effect: "Effect" },
        ru: { spellbook: "Книга заклинаний", ability: "Способность", effect: "Эффект" },
        zh: { spellbook: "法术书", ability: "技能", effect: "效果" },
    });
    const polarityLabels = byLanguage<Record<string, string>>(language, {
        en: { buff: "Buff", debuff: "Debuff", damage: "Damage" },
        ru: { buff: "Положительный эффект", debuff: "Отрицательный эффект", damage: "Урон" },
        zh: { buff: "增益", debuff: "减益", damage: "伤害" },
    });
    const abilityKindLabels = byLanguage<Record<string, string>>(language, {
        en: { aura: "Aura", active: "Active", passive: "Passive" },
        ru: { aura: "Аура", active: "Активная", passive: "Пассивная" },
        zh: { aura: "光环", active: "主动", passive: "被动" },
    });
    // Players type a name in whichever language they know it: every entry finds by its English, Russian and Chinese
    // names, and by those of the creatures, abilities and spells it mentions.
    const namesOf = (names: readonly string[]): string => names.flatMap(gameNameVariants).join(" ");
    const unitEntries: KnowledgeEntry[] = allUnits.map((unit) => {
        const faction = localizedFactionName(language, unit.faction);
        const attack = attackLabels[unit.attackType] ?? attackLabel(unit.attackType);
        const movement = movementLabels[unit.movementType] ?? movementLabel(unit.movementType);
        const abilityNames = namesOf(unit.abilities.map((ability) => ability.name));
        const spellNames = namesOf(unit.spells.map((spell) => spell.replace(/^[^:]+:/, "")));
        const description = byLanguage(language, {
            en: `${faction}, level ${unit.level}. ${attack}, ${movement}. ${unit.hp} health, ${unit.attack} attack, ${unit.damageMin}–${unit.damageMax} damage.`,
            ru: `${faction}, уровень ${unit.level}. ${attack}, ${movement}. Здоровье ${unit.hp}, атака ${unit.attack}, урон ${unit.damageMin}–${unit.damageMax}.`,
            zh: `${faction}，${unit.level}级。${attack}，${movement}。生命值${unit.hp}，攻击${unit.attack}，伤害${unit.damageMin}–${unit.damageMax}。`,
        });
        return {
            key: `units:${unit.faction}:${unit.name}`,
            section: "units",
            name: gameName(language, unit.name),
            englishName: unit.name,
            description,
            meta: byLanguage(language, {
                en: `${faction} · Lv. ${unit.level}`,
                ru: `${faction} · Ур. ${unit.level}`,
                zh: `${faction} · ${unit.level}级`,
            }),
            image: unit.icon,
            creatureSlug: unit.slug,
            target: unit.name,
            searchText: `${namesOf([unit.name])} ${description} ${unit.faction} ${abilityNames} ${spellNames} ${unit.attackType} ${unit.movementType}`,
        };
    });

    const abilityEntries: KnowledgeEntry[] = abilities.map((ability) => {
        const description = oneLine(language, cardDescription(language, ability));
        const kind = abilityKindLabels[ability.kind];
        const carriers = namesOf(ability.units.map((unit) => unit.name));
        const sourceCount = ability.units.length || (ability.grantedBy ? 1 : 0);
        return {
            key: `abilities:${ability.name}`,
            section: "abilities",
            name: gameName(language, ability.name),
            englishName: ability.name,
            description,
            meta: byLanguage(language, {
                en: `${kind} · ${sourceCount} ${sourceCount === 1 ? "source" : "sources"}`,
                ru: `${kind} · ${sourceCount} ист.`,
                zh: `${kind} · ${sourceCount}个来源`,
            }),
            image: ability.icon,
            target: ability.name,
            searchText: `${namesOf([ability.name])} ${description} ${kind} ${carriers} ${ability.grantedBy ? namesOf([ability.grantedBy]) : ""}`,
        };
    });

    const spellEntries: KnowledgeEntry[] = spells.map((spell) => {
        const description = oneLine(language, cardDescription(language, spell));
        const casters = namesOf(spell.casters.map((caster) => caster.name));
        const book = spellBookLabels[spell.book] ?? spell.book;
        const kind = spellKindLabels[spell.kind] ?? spell.kind;
        const polarity = spell.polarity ? (polarityLabels[spell.polarity] ?? spell.polarity) : "";
        return {
            key: `spells:${spell.book}:${spell.name}`,
            section: "spells",
            name: gameName(language, spell.name),
            englishName: spell.name,
            description,
            meta: `${book} · ${kind}${polarity ? ` · ${polarity}` : ""}`,
            image: spell.icon,
            target: spell.name,
            searchText: `${namesOf([spell.name])} ${description} ${book} ${kind} ${polarity} ${spell.book} ${spell.kind} ${spell.polarity ?? ""} ${casters} ${namesOf(spell.appliedBy)}`,
        };
    });

    const artifactEntries: KnowledgeEntry[] = artifacts.map((artifact) => {
        const description = oneLine(language, cardDescription(language, artifact));
        const cursed = byLanguage(language, { en: "Cursed", ru: "Проклятый", zh: "受诅咒" });
        return {
            key: `artifacts:${artifact.tier}:${artifact.name}`,
            section: "artifacts",
            name: gameName(language, artifact.name),
            englishName: artifact.name,
            description,
            meta: `${byLanguage(language, {
                en: `Tier ${artifact.tier}`,
                ru: `Уровень ${artifact.tier}`,
                zh: artifact.tier === 1 ? "一阶" : "二阶",
            })}${artifact.cursed ? ` · ${cursed}` : ""}`,
            image: artifact.icon,
            target: artifact.name,
            searchText: `${namesOf([artifact.name])} ${description} tier ${artifact.tier} ${artifact.cursed ? "cursed проклятый 受诅咒" : ""}`,
        };
    });

    return [...rulesEntries(language), ...unitEntries, ...abilityEntries, ...spellEntries, ...artifactEntries];
}
