// The spell codex is derived straight from the game's spells.json (the same file the client and the
// simulator read), so the catalogue can never drift from the live rules. Only one thing is curated here:
// the handful of English descriptions whose "{}" is a caster-scaled runtime value rather than a constant
// (see resolvedDescriptions below), with their Russian and Chinese. Every other card reads in Russian and
// Chinese exactly as the game's own translation has it.
//
// Army-wide artifacts are modelled as System spells in spells.json too. They are filtered out here
// because they already have their own Knowledge Base section — keeping them would list every artifact
// twice under a misleading "spell" label. Pre-game augments are excluded for the same reason: they are
// drafted, not cast, so a codex of castable spells is the wrong place for them.

import spellsJson from "@heroesofcrypto/common/src/configuration/spells.json";
import { TIER1_ARTIFACTS, TIER2_ARTIFACTS } from "@heroesofcrypto/common/src/artifacts/artifact_properties";
import { getSniperPower, SniperAugment } from "@heroesofcrypto/common/src/augments/augment_properties";

import { applyPlurals, russianDecimal } from "../../../game/core/src/i18n/translate";
import { allUnits, factionColors, localizedCardText, type FactionName } from "./units-data";
import { catalogIconUrl } from "./catalog-icon";
import type { Language } from "./site-data";

const sniperAugmentPowers = [SniperAugment.LEVEL_1, SniperAugment.LEVEL_2, SniperAugment.LEVEL_3].map(getSniperPower);

export type SpellBook = "System" | "Life" | "Nature" | "Chaos" | "Death" | "Order";

/**
 * How a spell reaches the battlefield:
 * - `spellbook` — a scroll a unit casts from its spell book during the fight
 * - `ability`   — cast by a unit ability rather than from the spell book
 * - `effect`    — a buff/debuff applied automatically by attacks, abilities, terrain or game state
 */
export type SpellKind = "spellbook" | "ability" | "effect";

/**
 * How long a spell sticks, taken from the description's own "Lasts ..." line rather than from `laps`.
 * The lap counter is not a duration on its own: instant spells (Heal, Castling, Resurrection) and
 * permanent ones (Armor Rune, Craft) all park at the 15-lap ceiling, so reading `laps` alone would
 * print "whole fight" on a heal. `null` means the game states no duration.
 */
export type SpellDuration = { kind: "laps"; laps: number } | { kind: "fight" } | { kind: "broken" } | null;

/**
 * The spell's player-facing combat category. The raw configuration stores only `is_buff`, so direct
 * damage spells need an explicit category instead of falling through to the misleading "Debuff" label.
 * `null` is reserved for spells such as summons and position changes that fit none of these categories.
 */
export type SpellPolarity = "buff" | "debuff" | "damage" | null;

interface RawSpell {
    name: string;
    level: number;
    desc: string[];
    target: string;
    power: number;
    power_type: string;
    multiplier_type: string;
    laps: number;
    is_buff: boolean;
    self_cast_allowed: boolean;
    self_debuff_applies: boolean;
    minimal_caster_stack_power: number;
    conflicts_with: string[];
    is_giftable: boolean;
    maximum_gift_level: number;
}

export interface SpellCaster {
    name: string;
    faction: FactionName;
    /** Identifies the creature to the composed portrait; see lib/portrait. */
    slug: string;
    icon: string;
    /** How many scrolls of this spell the unit carries into a fight. */
    scrolls: number;
}

export interface Spell {
    name: string;
    book: SpellBook;
    kind: SpellKind;
    level: number;
    icon: string;
    description: string;
    descriptionRu: string;
    descriptionZh: string;
    target: string;
    duration: SpellDuration;
    polarity: SpellPolarity;
    selfCastAllowed: boolean;
    minimalCasterStackPower: number;
    conflictsWith: string[];
    isGiftable: boolean;
    /** Units that carry this spell in their spell book. */
    casters: SpellCaster[];
    /** Abilities or artifacts that apply this spell outside a spell book. */
    appliedBy: string[];
}

const slug = (name: string) =>
    name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "");

const bookOrder: SpellBook[] = ["Life", "Nature", "Chaos", "Death", "Order", "System"];

const spellBookOverrides: Readonly<Record<string, SpellBook>> = {
    "Chaos:Empower": "Order",
};

const spellIconOverrides: Readonly<Record<string, string>> = {
    "Chaos:Fire Strike": "/assets/images/spells/fire_strike_chaos_256_v1.webp",
    "Chaos:Meteorite": "/assets/images/spells/meteorite_chaos_256_v1.webp",
    "System:Luck Blessing": "/assets/images/units/abilities/luck_aura_256.webp",
    "System:Sylvan Focus Blessing": "/assets/images/units/abilities/sylvan_focus_aura_256.webp",
    "System:Tie up the Horses Blessing": "/assets/images/units/abilities/tie_up_the_horses_aura_256.webp",
    "System:Wolf Trail Blessing": "/assets/images/units/abilities/wolf_trail_aura_256.webp",
    "System:Ember Covenant Blessing": "/assets/images/units/abilities/ember_covenant_blessing_256.webp",
    "System:Arcane Ward Blessing": "/assets/images/units/abilities/arcane_ward_blessing_256.webp",
    "System:Warding Mane Blessing": "/assets/images/units/abilities/warding_mane_aura_256.webp",
    "System:Angelic Host Blessing": "/assets/images/spells/angelic_host_256.webp",
    "System:Arrows Wingshield Blessing": "/assets/images/units/abilities/arrows_wingshield_aura_256.webp",
    "System:Rallying Volley Blessing": "/assets/images/units/abilities/rallying_volley_blessing_256.webp",
    "System:Sharpened Weapons Blessing": "/assets/images/units/abilities/sharpened_weapons_aura_256.webp",
    "System:Triumphant Roar": "/assets/images/units/abilities/triumphant_roar_256.webp",
};

const damageSpells = new Set([
    "Fireball",
    "Fire Strike",
    "Fire Wall",
    "Lightning Strike",
    "Meteorite",
    "Meteor Shower",
    "Ring of Fire",
]);

export const bookColors: Record<SpellBook, string> = {
    Life: "#4ea36e",
    Nature: "#6f9bd6",
    Chaos: "#c63d33",
    Death: "#8a76bf",
    Order: "#e0b04a",
    System: "#9aa3ab",
};

/**
 * Pre-game army augments, which spells.json also models as System spells so the engine can apply them
 * through the same machinery. Nobody ever casts one — they are drafted and apply to the whole army — so
 * they are excluded from this codex entirely and documented in the Knowledge Base rules, which cover all
 * six with their point costs. Listing them here duplicated that under a misleading "spell" label.
 */
const augmentSpells = new Set([
    "Armor Augment",
    "Might Augment",
    "Empower Augment",
    "Sniper Augment",
    "Movement Augment",
]);

// Spells cast by a unit ability instead of from a spell book — these are exactly the abilities.json
// entries with `can_be_cast: true`.
const abilityCastSpells = new Set([
    "Wild Regeneration",
    "Resurrection",
    "Wind Flow",
    "Vine Throw",
    "Battle Roar",
    "Castling",
]);

// Sources of non-castable buffs/debuffs. These links live in ability and artifact code rather than data.
const appliedBySources: Record<string, string[]> = {
    "Luck Blessing": ["Luck Blessing"],
    "Sylvan Focus Blessing": ["Sylvan Focus Blessing"],
    "Tie up the Horses Blessing": ["Tie up the Horses Blessing"],
    "Wolf Trail Blessing": ["Wolf Trail Blessing"],
    "Ember Covenant Blessing": ["Ember Covenant Blessing"],
    "Dulling Defense": ["Dulling Defense"],
    Miner: ["Miner"],
    "Angelic Host Blessing": ["Angelic Host Blessing"],
    "Arcane Ward Blessing": ["Arcane Ward Blessing"],
    "Arrows Wingshield Blessing": ["Arrows Wingshield Blessing"],
    "Rallying Volley Blessing": ["Rallying Volley Blessing"],
    "Sharpened Weapons Blessing": ["Sharpened Weapons Blessing"],
    "Warding Mane Blessing": ["Warding Mane Blessing"],
    "Made of Fire": ["Made of Fire"],
    "Water Shield": ["Water Shield"],
    "Wild Regeneration": ["Wild Regeneration"],
    "Triumphant Roar": ["Triumphant Roar"],
    Hidden: ["Disguise Aura"],
    Visible: ["Disguise Aura"],
    Curse: ["Spit Ball"],
    Sadness: ["Spit Ball"],
    Quagmire: ["Spit Ball", "Rime Charm"],
    Gravebound: ["Gravechain"],
    Hamstrung: ["Hamstring"],
    "Weakening Beam": ["Spit Ball"],
    Weakness: ["Spit Ball"],
    Rangebane: ["Spit Ball"],
    Cowardice: ["Spit Ball"],
    Resurrection: ["Resurrection"],
    "Wind Flow": ["Wind Flow"],
    // Both cast by Trent's ability AND applied on arrival to anyone who ends a move standing in the vine,
    // so the ability is the right link either way.
    "Vine Throw": ["Vine Throw"],
    "Battle Roar": ["Battle Roar"],
    Castling: ["Castling"],
};

// The client fills a spell description's "{}" at cast time with a caster-scaled number (hit points
// healed, wolves summoned, ...), which a static codex cannot show. These rewrites state the scaling
// rule instead; a "{}" in them still takes the spell's configured power, so a rebalance reaches the card.
// Augment descriptions get the per-level values from augments/augment_properties.ts.
const resolvedDescriptions: Record<string, string> = {
    "Life:Heal":
        "Heals an ally's wounded front creature by {} health points per creature alive in the caster's stack — never above its maximum health, and never raising the dead.",
    "Life:Mass Heal": "Heals every ally for 2.5 health points per creature alive in the caster's stack.",
    "Nature:Summon Wolves": "Summons 1.5 wolves per creature alive in the caster's stack to fight for your team.",
    "System:Battle Roar":
        "All allies gain one additional movement step per creature alive in the caster's stack, and are ensured to deal maximum damage with each attack.",
    "System:Resurrection":
        "Restores an allied stack with losses — the Angel's own included, never a Mechanism unit such as the Tsar Cannon — by up to 1.5× the Angel stack's total maximum health: the wounded creature first, then fallen ones, never more than died. One use per fight, shared with the Angel's own self-resurrection.",
    "System:Rallying Volley Blessing":
        "All allied ranged units gain +{} shots once per fight at any distance. This bonus does not stack across carriers, is unaffected by stack power or Aura Range, and does not refill spent shots.",
    "System:Triumphant Roar": "All surviving allied stacks gain +1 Attack for each enemy stack the Cyclops destroys.",
    "Chaos:Fire Strike":
        "Sends a small fireball at an enemy in line of sight. Deals {} damage for every creature alive in the caster's stack, ignores armor, and is cut by magic resistance. Stack power does not change the damage — it only gates the cast.",
    "Chaos:Fireball":
        "Hurls a fireball at an enemy in line of sight. It and every unit on a cell touching it — friend or foe, never the caster — take {} damage for every creature alive in the caster's stack; it ignores armor and is cut by magic resistance. Fire magic: a Fire Element is untouched, a Water Element burns half again as hard.",
    "Chaos:Meteorite":
        "Calls a meteorite down on any 2x2 block of the battlefield, burning every enemy caught under it. Deals {} damage for every creature alive in the caster's stack — less than Fire Strike, because it strikes them all at once.",
    "Nature:Lightning Strike":
        "Calls lightning down on an enemy anywhere on the battlefield — no wall, body or mountain can block it. Deals {} damage for every creature alive in the caster's stack, ignores armor, and is cut by magic resistance.",
    "Nature:Ring of Fire":
        "Bursts into flame around an enemy in line of sight. Every other unit on a cell touching the target — friend or foe — burns for {} damage for every creature alive in the caster's stack; the aimed enemy itself is not hurt.",
    "Nature:Meteor Shower":
        "Calls a meteor shower down on a 3x3 block anywhere on the battlefield, striking every enemy in it. Deals {} damage for every creature alive in the caster's stack, ignores armor, and is cut by magic resistance.",
    "System:Dulling Defense":
        "The enemy permanently loses 2 base attack points each time it attacks the carrier in melee.",
    "System:Miner": "Base armor permanently reduced: every hit from a unit with Miner takes some of it, never below 1.",
    "System:Armor Rune":
        "50% chance per cast to add +1 armor to the target. Otherwise +0: existing bonuses are kept. The bonus stacks.",
    "System:Weapon Rune":
        "50% chance per cast to add +1 attack to the target. Otherwise +0: existing bonuses are kept. The bonus stacks.",
    "System:Armor Augment":
        "Boosts the entire team's base armor by a percentage and adds the same number of points straight onto its magic armor. Level 1: +6% armor, +6 magic armor. Level 2: +13% and +13. Level 3: +21% and +21.",
    "System:Might Augment": "Increases the entire team's base attack. Level 1: +8%. Level 2: +17%. Level 3: +27%.",
    "System:Empower Augment":
        "Increases all magic damage the entire team deals — offensive spells, Fire Wall, Chain Lightning, Fire Breath and Fire Shield. Fireforged Sword is not raised. Level 1: +7%. Level 2: +15%. Level 3: +24%.",
    "System:Sniper Augment": `Increases the team's ranged base attack and shot range. Level 1: +${sniperAugmentPowers[0][0]}% attack, +${sniperAugmentPowers[0][1]}% range. Level 2: +${sniperAugmentPowers[1][0]}% attack, +${sniperAugmentPowers[1][1]}% range. Level 3: +${sniperAugmentPowers[2][0]}% attack, +${sniperAugmentPowers[2][1]}% range.`,
    "System:Movement Augment": "Boosts the entire team's movement steps. Level 1: +1 step. Level 2: +2 steps.",
};

// Russian and Chinese for the English rewrites above, which the game's dictionaries do not know. A "{}" takes the
// spell's power exactly like the English, and Russian nouns after it agree through "{one|few|many}".
const curatedTranslations: Record<Exclude<Language, "en">, Record<string, string>> = {
    ru: {
        "Life:Heal":
            "Лечит раненое существо в союзном отряде на {} {единицу|единицы|единиц} здоровья за каждое живое существо в отряде заклинателя — не выше максимального здоровья и без воскрешения погибших.",
        "Life:Mass Heal":
            "Лечит всех союзников на {} {единицу|единицы|единиц} здоровья за каждое живое существо в отряде заклинателя.",
        "Nature:Summon Wolves":
            "Призывает {} {волка|волка|волков} за каждое живое существо в отряде заклинателя, чтобы они сражались за вашу команду.",
        "System:Battle Roar":
            "Все союзники получают по одному дополнительному шагу за каждое живое существо в отряде заклинателя и гарантированно наносят максимальный урон каждой атакой.",
        "System:Resurrection":
            "Восстанавливает союзный отряд, понёсший потери, — в том числе отряд самих ангелов, но никогда не отряд с «Механизмом», например «Царь-пушку», — на величину до 1,5× суммарного максимального здоровья отряда ангелов: сначала раненое существо, затем павшие, но не больше, чем погибло. Один раз за бой; заряд общий с самовоскрешением ангелов.",
        "System:Rallying Volley Blessing":
            "Все стрелки вашей армии один раз за бой получают +{} {выстрел|выстрела|выстрелов} на любом расстоянии.\nБонус не складывается от нескольких носителей, не зависит от силы отряда и синергии «Радиус аур» и не восполняет потраченные выстрелы.",
        "System:Triumphant Roar":
            "Все выжившие союзные отряды получают +1 к атаке за каждый вражеский отряд, который уничтожил циклоп.",
        "Chaos:Fire Strike":
            "Запускает небольшой огненный шар во врага в зоне прямой видимости.\nУрон = {} за каждое живое существо в отряде заклинателя.\nСила отряда не меняет урон — она лишь определяет, можно ли вообще применить заклинание.\nМагический: игнорирует броню, но снижается сопротивлением магии.",
        "Chaos:Fireball":
            "Бросает огненный шар во врага в зоне прямой видимости.\nОн и все на соседних с ним клетках — свои и чужие, но не заклинатель — получают {} урона за каждое живое существо в отряде заклинателя.\nМагический: игнорирует броню, но снижается сопротивлением магии.\nМагия огня: существо со «Стихией огня» не получает урона, а существо со «Стихией воды» горит в полтора раза сильнее.",
        "Chaos:Meteorite":
            "Обрушивает метеорит на любой участок поля боя 2×2 клетки, поражая всех врагов под ним.\nУрон = {} за каждое живое существо в отряде заклинателя — меньше, чем у «Огненного удара», потому что метеорит бьёт по всем сразу.",
        "Nature:Lightning Strike":
            "Обрушивает молнию на любого врага на поле боя — ни стена, ни тела, ни гора её не остановят.\nУрон = {} за каждое живое существо в отряде заклинателя.\nМагический: игнорирует броню, но снижается сопротивлением магии.",
        "Nature:Ring of Fire":
            "Вспыхивает пламенем вокруг врага в зоне прямой видимости. Горит каждый другой отряд на соседней с ним клетке — свой или чужой; сам выбранный враг урона не получает.\nУрон = {} за каждое живое существо в отряде заклинателя.",
        "Nature:Meteor Shower":
            "Обрушивает метеоритный дождь на участок 3×3 в любом месте поля боя, поражая каждого врага в нём.\nУрон = {} за каждое живое существо в отряде заклинателя.\nМагический: игнорирует броню, но снижается сопротивлением магии.",
        "System:Dulling Defense":
            "Враг навсегда теряет 2 очка базовой атаки каждый раз, когда атакует носителя в ближнем бою.",
        // The data says "reduced by {}" with a power of 0, which printed "by 0"; the amount is whatever Miner's
        // hits took, so every language names the source instead of a wrong number.
        "System:Miner":
            "Базовая броня навсегда снижена: её отнимает каждый удар отряда со способностью «Рудокоп», но не ниже 1.",
        "System:Armor Rune":
            "Каждое применение с вероятностью 50% даёт цели +1 к броне. Иначе +0: накопленные бонусы сохраняются. Бонус складывается.",
        "System:Weapon Rune":
            "Каждое применение с вероятностью 50% даёт цели +1 к атаке. Иначе +0: накопленные бонусы сохраняются. Бонус складывается.",
    },
    zh: {
        "Life:Heal":
            "为一个友方部队中受伤的生物恢复生命值：施法部队每有一个存活的生物，恢复{}点——不会超过其生命值上限，也不会复活阵亡的生物。",
        "Life:Mass Heal": "施法部队每有一个存活的生物，为所有友军恢复{}点生命值。",
        "Nature:Summon Wolves": "施法部队每有一个存活的生物，召唤{}只狼为你的队伍作战。",
        "System:Battle Roar": "施法部队每有一个存活的生物，所有友军获得1点额外移动步数，并且每次攻击必定造成最大伤害。",
        "System:Resurrection":
            "为有损失的友方部队恢复兵力——包括天使自身的部队，但绝不包括沙皇炮等机械单位——最多恢复天使部队最大生命值总和的1.5倍：先治疗受伤的生物，再复活阵亡的生物，复活数量不超过阵亡数量。每场战斗限用一次，与天使的自我复活共用次数。",
        "System:Rallying Volley Blessing":
            "每场战斗中，所有友方远程单位一次性获得+{}射击次数，在任意距离均生效。\n多个携带者的加成不会叠加，不受部队强度或光环范围影响，也不会补充已消耗的射击次数。",
        "System:Triumphant Roar": "独眼巨人每消灭一支敌方部队，所有存活的友方部队获得+1攻击。",
        "Chaos:Fire Strike":
            "向视线内的一个敌人发射一枚小火球。\n施法部队每有一个存活的生物，造成{}点伤害。\n部队强度不影响伤害，只决定能否施放。\n魔法伤害：无视护甲，但会被魔法抗性削减。",
        "Chaos:Fireball":
            "向视线内的一个敌人投掷火球。\n它及其相邻格子上的每个单位（无论敌我，施法者除外）都会受到伤害：施法部队每有一个存活的生物，造成{}点。\n魔法伤害：无视护甲，但会被魔法抗性削减。\n火系魔法：对火元素无效，对水元素的伤害提高50%。",
        "Chaos:Meteorite":
            "召唤一颗陨石砸向战场上任意2×2区域，打击被砸中的每个敌人。\n施法部队每有一个存活的生物，造成{}点伤害——低于火焰打击，因为它会同时命中所有目标。",
        "Nature:Lightning Strike":
            "召唤闪电劈向战场上任意位置的一个敌人——墙壁、单位和山体都无法阻挡。\n施法部队每有一个存活的生物，造成{}点伤害。\n魔法伤害：无视护甲，但会被魔法抗性削减。",
        "Nature:Ring of Fire":
            "在视线内的一个敌人周围燃起烈焰。与目标相邻格子上的其他每个单位（无论敌我）都会被灼烧；被瞄准的敌人本身不受伤害。\n施法部队每有一个存活的生物，造成{}点伤害。",
        "Nature:Meteor Shower":
            "召唤流星雨降临战场上任意位置的3×3区域，打击其中的每个敌人。\n施法部队每有一个存活的生物，造成{}点伤害。\n魔法伤害：无视护甲，但会被魔法抗性削减。",
        "System:Dulling Defense": "敌人每次近战攻击携带者时，基础攻击永久降低2点。",
        "System:Miner": "基础护甲永久降低：拥有矿工技能的单位每次命中都会削去一部分，但不会低于1。",
        "System:Armor Rune": "每次施放有50%几率使目标护甲+1，否则+0：已有加成保留。加成可叠加。",
        "System:Weapon Rune": "每次施放有50%几率使目标攻击+1，否则+0：已有加成保留。加成可叠加。",
    },
};

// The trailing "Lasts N laps." line is dropped from the body: duration is shown as its own chip, so
// keeping it would print the same fact twice on every card.
const isDurationLine = (line: string) => /^Lasts\b/i.test(line.trim());

// "Requires stack power N" is shown as its own meta row too, so drop it from the body as well.
const stripDurationLine = (lines: string[]) =>
    lines.filter((line) => !isDurationLine(line) && !/^Requires stack power\b/i.test(line.trim()));

function parseDuration(desc: string[]): SpellDuration {
    const line = desc.find(isDurationLine)?.trim();
    if (!line) {
        return null;
    }
    // "Lasts 1 laps." appears verbatim in the data alongside "Lasts 1 lap." — match both spellings.
    const laps = line.match(/^Lasts\s+(\d+)\s+laps?\b/i);
    if (laps) {
        return { kind: "laps", laps: Number(laps[1]) };
    }
    if (/(?:until|till)\s+broken/i.test(line)) {
        return { kind: "broken" };
    }
    return { kind: "fight" };
}

function englishDescription(book: SpellBook, raw: RawSpell): string {
    const override = resolvedDescriptions[`${book}:${raw.name}`];
    if (override) {
        return override.replace(/\{\}/g, String(raw.power));
    }
    return stripDurationLine(raw.desc).join("\n").replace(/\{\}/g, String(raw.power));
}

/**
 * The card in Russian or Chinese. A card that shows the game's own text reads as the game translates it; one of the
 * English rewrites above, which the game never shows, takes its curated translation.
 */
function localizedDescription(
    language: Exclude<Language, "en">,
    book: SpellBook,
    raw: RawSpell,
    english: string,
): string {
    const key = `${book}:${raw.name}`;
    const curated = curatedTranslations[language][key];
    if (curated && resolvedDescriptions[key]) {
        // Like the English, a "{}" takes the spell's power, so a rebalance reaches every language.
        const power = language === "ru" ? russianDecimal(String(raw.power)) : String(raw.power);
        return applyPlurals(curated.replace(/\{\}/g, power));
    }
    return localizedCardText(language, english);
}

function spellPolarity(raw: RawSpell): SpellPolarity {
    if (damageSpells.has(raw.name)) {
        return "damage";
    }
    if (raw.power_type === "POSITION_CHANGE" || raw.target === "RANDOM_CLOSE_TO_CASTER") {
        return null;
    }
    return raw.is_buff ? "buff" : "debuff";
}

function spellKind(book: SpellBook, raw: RawSpell, casterCount: number): SpellKind {
    if (casterCount > 0) {
        return "spellbook";
    }
    if (abilityCastSpells.has(raw.name)) {
        return "ability";
    }
    return "effect";
}

// Unit spell books store one entry per scroll ("Life:Heal" four times = four casts), so counting the
// occurrences gives both the carriers and how many charges each brings.
const castersBySpell = (() => {
    const byKey = new Map<string, SpellCaster[]>();
    for (const unit of allUnits) {
        const counts = new Map<string, number>();
        for (const entry of unit.spells) {
            counts.set(entry, (counts.get(entry) ?? 0) + 1);
        }
        for (const [key, scrolls] of counts) {
            const list = byKey.get(key) ?? [];
            list.push({ name: unit.name, faction: unit.faction, slug: unit.slug, icon: unit.icon, scrolls });
            byKey.set(key, list);
        }
    }
    return byKey;
})();

const rawBooks = spellsJson as unknown as { version: number } & Record<SpellBook, Record<string, RawSpell>>;

// Every artifact buff, offered or retired: Broken Aegis's text lacks the "Artifact." marker, and a disabled
// artifact must not reappear here as a spell a player could look for in the game.
const artifactBuffNames = new Set(
    [...Object.values(TIER1_ARTIFACTS), ...Object.values(TIER2_ARTIFACTS)].map((artifact) => artifact.buffName),
);

const artifactSourceNames = new Set(
    [...Object.values(TIER1_ARTIFACTS), ...Object.values(TIER2_ARTIFACTS)].map((artifact) => artifact.name),
);

export const spellSourceType = (name: string): "artifact" | "ability" =>
    artifactSourceNames.has(name) ? "artifact" : "ability";

const isArtifactSpell = (raw: RawSpell): boolean =>
    artifactBuffNames.has(raw.name) || raw.desc.some((line) => /^Artifact\./i.test(line.trim()));

export const spells: Spell[] = bookOrder
    .filter((book) => rawBooks[book])
    .flatMap((book) =>
        Object.values(rawBooks[book])
            .filter((raw) => !isArtifactSpell(raw) && !augmentSpells.has(raw.name))
            .map((raw) => {
                const casters = (castersBySpell.get(`${book}:${raw.name}`) ?? []).sort((a, b) =>
                    a.name.localeCompare(b.name),
                );
                const description = englishDescription(book, raw);
                const displayBook = spellBookOverrides[`${book}:${raw.name}`] ?? book;

                return {
                    name: raw.name,
                    book: displayBook,
                    kind: spellKind(book, raw, casters.length),
                    level: raw.level,
                    icon: catalogIconUrl(
                        spellIconOverrides[`${book}:${raw.name}`] ?? `/assets/images/spells/${slug(raw.name)}_256.webp`,
                    ),
                    description,
                    descriptionRu: localizedDescription("ru", book, raw, description),
                    descriptionZh: localizedDescription("zh", book, raw, description),
                    target: raw.target,
                    duration: parseDuration(raw.desc),
                    polarity: spellPolarity(raw),
                    selfCastAllowed: raw.self_cast_allowed,
                    minimalCasterStackPower: raw.minimal_caster_stack_power,
                    conflictsWith: raw.conflicts_with,
                    isGiftable: raw.is_giftable,
                    casters,
                    appliedBy: casters.length ? [] : (appliedBySources[raw.name] ?? []),
                } satisfies Spell;
            })
            .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)),
    );

export const spellsCount = spells.length;
export const spellbookCount = spells.filter((spell) => spell.kind === "spellbook").length;
export const buffCount = spells.filter((spell) => spell.polarity === "buff").length;
export const debuffCount = spells.filter((spell) => spell.polarity === "debuff").length;

export const spellBooks: SpellBook[] = bookOrder.filter((book) => spells.some((spell) => spell.book === book));

export { factionColors };
