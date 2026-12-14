/**
 * Builds the Knowledge Graph (see graph-types.ts) from the SAME sources the Knowledge Base renders:
 * common's creature/ability/spell/artifact configs and augment/doctrine/synergy/constant tables, plus the
 * site's own copy for ranked rules, FAQ, patch notes and the token page. The rules prose is passed in as
 * the rendered Knowledge Base HTML (English and Russian) and extracted with rules-extractor.ts.
 *
 * Pure: no I/O, so it is unit-tested directly and driven by scripts/build_knowledge_graph.ts at build time.
 */

import { ARTIFACT_POWER as A } from "@heroesofcrypto/common/src/artifacts/artifact_properties";
import abilitiesJson from "@heroesofcrypto/common/src/configuration/abilities.json";
import effectsJson from "@heroesofcrypto/common/src/configuration/effects.json";
import {
    ArmorAugment,
    DefaultPlacementLevel1,
    EmpowerAugment,
    getArmorPower,
    getEmpowerPower,
    getMightPower,
    getMovementPower,
    getPlacementSizes,
    getSniperPower,
    MightAugment,
    MovementAugment,
    PlacementAugment,
    SniperAugment,
} from "@heroesofcrypto/common/src/augments/augment_properties";
import {
    LUCK_CHANGE_FOR_SHIELD,
    LUCK_MAX_CHANGE_FOR_TURN,
    LUCK_MAX_VALUE_TOTAL,
    MAX_AUGMENT_POINTS,
    MAX_HOLE_LAYERS,
    MAX_TIME_TO_MAKE_TURN_MILLIS,
    MAX_UNIT_STACK_POWER,
    MAX_UNITS_PER_TEAM,
    MIN_ARMAGEDDON_DAMAGE_FIRST_WAVE,
    MIN_TIME_TO_MAKE_TURN_MILLIS,
    MIN_UNIT_STACK_POWER,
    MORALE_CHANGE_FOR_CLOCK,
    MORALE_CHANGE_FOR_DISTANCE,
    MORALE_CHANGE_FOR_KILL,
    MORALE_CHANGE_FOR_SHIELD,
    MORALE_CHANGE_FOR_SKIP,
    MORALE_MAX_VALUE_TOTAL,
    NUMBER_OF_ARMAGEDDON_WAVES,
    NUMBER_OF_LAPS_FIRST_ARMAGEDDON,
    NUMBER_OF_LAPS_TILL_NARROWING_BLOCK,
    NUMBER_OF_LAPS_TILL_NARROWING_NORMAL,
    NUMBER_OF_LAPS_TILL_STOP_NARROWING,
    TOTAL_TIME_TO_MAKE_TURN_MILLIS,
} from "@heroesofcrypto/common/src/constants";
import { DOCTRINE_LIST } from "@heroesofcrypto/common/src/doctrines/doctrine_properties";
import { tomeAmplifiedBuffPower } from "@heroesofcrypto/common/src/spells/castable_buff";
import { PlacementType } from "@heroesofcrypto/common/src/grid/placement_properties";
import {
    ChaosSynergy,
    LifeSynergy,
    MightSynergy,
    NatureSynergy,
    SynergyKeysToPower,
    UNITS_TO_SYNERGY_LEVEL,
} from "@heroesofcrypto/common/src/synergies/synergy_properties";

import { ruLabel, ruName } from "./names-ru";
import { extractRuleSections } from "./rules-extractor";
import { artifacts } from "../artifacts-data";
import { knowledgePath, type KnowledgeCatalogSection } from "../knowledge-base";
import { localizedFactionName } from "../localization";
import {
    abilityNote,
    artifactFit,
    artifactNote,
    DURATION_NOTE,
    effectNote,
    MAGIC_DAMAGE_SPELLS,
    spellNote,
    unitCounterLines,
} from "../mechanics";
import { patchNotes } from "../patch-notes";
import { DEFAULT_RANKED_EXIT_RULES, ruleTokenValue, splitRuleTokens } from "../ranked-exit";
import { rankedArenaCopy } from "../ranked-arena-copy";
import { content, links, localPath, type Language } from "../site-data";
import { spellSourceType, spells, type Spell } from "../spells-data";
import {
    abilities,
    allUnits,
    attackLabel,
    movementLabel,
    type Ability,
    type FactionName,
    type Unit,
} from "../units-data";
import type { KnowledgeEdge, KnowledgeEdgeRelation, KnowledgeGraph, KnowledgeNode } from "./graph-types";

export interface BuildKnowledgeGraphOptions {
    /** Rendered Knowledge Base pages, keyed by language; rules prose is extracted from them. */
    rulesHtml?: Partial<Record<Language, string>>;
    builtAt?: string;
    clientCommit?: string;
    commonCommit?: string;
    site?: string;
}

interface RawAbilityEntry {
    name: string;
    type: string;
    desc: string[];
    power: number | null;
    power_type: string;
    effect: string | null;
    aura_effect: string | null;
}

/**
 * English effect text where common's effects.json says something the engine does not do: Deep Wounds is not
 * spent by "the next attack" — every Deep Wounds attacker reads the whole wound total, hit after hit.
 */
const EFFECT_DESCRIPTION_OVERRIDES: Record<string, string> = {
    "Deep Wounds":
        "Every attack by a unit with a Deep Wounds ability deals extra damage to this target: the wound total, as a percentage.",
};

/** Abilities that apply an effect through their power type rather than an `effect` field. */
const effectByPowerType: Record<string, string> = { POISON_ON_HIT: "Poison" };

interface RawEffectEntry {
    name: string;
    laps: number;
    power: number;
    desc: string;
}

const RU_FACTIONS: FactionName[] = ["Life", "Nature", "Chaos", "Might"];

const pluralRu = (count: number, [one, few, many]: [string, string, string]): string => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
};

/** "1 круг", "2 круга", "15 кругов". */
const lapsRu = (laps: number): string => `${laps} ${pluralRu(laps, ["круг", "круга", "кругов"])}`;

/**
 * Status effects in Russian (common's effects.json is English only). "{}" takes the effect's power as in
 * English; the zero-power ones get their own wording, since their amount is set by whatever applied them.
 */
const effectDescriptionsRu: Record<string, { text: string; zeroPower?: string }> = {
    Stun: { text: "Отряд пропускает ход и не может отвечать." },
    Freeze: { text: "Отряд скован льдом: пропускает ходы и не может отвечать." },
    Blindness: { text: "Отряд теряет ход и не может совершать никаких действий." },
    "Boar Saliva": { text: "Отряд с вероятностью {}% промахивается физическими атаками." },
    "Shatter Armor": { text: "Отряд временно теряет {} брони." },
    Poison: {
        text: "Теряет {} здоровья в начале каждого своего хода.",
        zeroPower: "Теряет здоровье в начале каждого своего хода; сколько — задаёт наложившая яд способность.",
    },
    "Pegasus Light": { text: "Каждый отряд, атакующий цель, получает +{} морали." },
    Paralysis: { text: "Поражённый враг не может двигаться, а его урон снижен на {}%." },
    "Deep Wounds": {
        text: "Каждая атака отряда со способностью «Глубокие раны» наносит на {}% больше урона.",
        zeroPower:
            "Каждая атака отряда со способностью «Глубокие раны» наносит этой цели больше урона — на сумму её ран в процентах.",
    },
    Aggr: { text: "Заставляет цель отвечать только атакующему, не обращая внимания на других врагов." },
    Break: { text: "Отключает все способности отряда на два круга." },
    "Terrifying Gaze": {
        text: "Слишком напуган, чтобы противостоять чудовищу, которое на него взглянуло: не может ни атаковать, ни отвечать этому врагу, но может бить любого другого.",
    },
};

export const slugify = (value: string): string =>
    value
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/giu, "-")
        .replace(/^-+|-+$/g, "");

const nodeId = (type: string, name: string): string => `${type}:${slugify(name)}`;

const hrefFor = (section: KnowledgeCatalogSection, entry: string): { href: string; hrefRu: string } => ({
    href: knowledgePath("en", { section, entry }),
    hrefRu: knowledgePath("ru", { section, entry }),
});

const bullet = (lines: readonly string[]): string => lines.map((line) => `- ${line}`).join("\n");
/** A multi-line card text as one line. */
const tomePower = (power: number): number => tomeAmplifiedBuffPower(power, A.TOME_BUFF_POWER_PERCENT);

const oneLine = (text: string): string => text.replace(/\s*\n\s*/g, " ").trim();

/** A number as Russian text writes it: a decimal comma ("5,3"). */
const ruNumber = (value: number): string => String(value).replace(".", ",");

const joinNames = (names: string[]): string => (names.length ? names.join(", ") : "—");

/** English game names as Russian text says them ("Крестьянин, Кентавр"), for lists inside Russian prose. */
const ruNames = (names: readonly string[]): string => joinNames(names.map((name) => ruName(name) ?? name));

/** "Медуза (Medusa, Хаос)": a Russian name with the in-game English and a detail in one bracket. */
const ruWithDetail = (name: string, detail: string): string => {
    const russian = ruName(name);
    return russian ? `${russian} (${name}, ${detail})` : `${name} (${detail})`;
};

const attackLabelRu: Record<string, string> = {
    MELEE: "ближняя атака",
    RANGE: "дальняя атака",
    MAGIC: "магическая атака",
    MELEE_MAGIC: "ближняя / магическая атака",
};
const movementLabelRu: Record<string, string> = { WALK: "пешком", FLY: "полёт", TELEPORT: "телепорт" };

/** common's ability and spell codes as Russian text says them ("MIND" read as English in a Russian answer). */
const abilityTypeRu: Record<string, string> = {
    HEAL: "лечение",
    BUFF_AURA: "положительная аура",
    DEBUFF_AURA: "отрицательная аура",
    MIND: "Разум",
    STATUS: "Статус",
    CONTROL: "контроль",
    MASS_BUFF: "массовый положительный эффект",
    TEMP_BUFF: "временный положительный эффект",
    ATTACK: "атака",
    ADDITIONAL_ATTACK: "дополнительная атака",
    DEFENCE: "защита",
    INFO: "свойство",
    EFFECT: "эффект",
    SUPPLIES: "запас",
    REFLECT: "отражение",
    MOVEMENT: "движение",
    UNIT_TYPE: "тип существа",
    RESPOND: "ответный удар",
};
const spellTargetRu: Record<string, string> = {
    ANY_ALLY: "любой союзник",
    ALL_ALLIES: "все союзники",
    ANY_ENEMY: "любой враг",
    RANDOM_CLOSE_TO_CASTER: "случайная клетка рядом с заклинателем",
    FREE_CELL: "свободная клетка",
    ENEMY_WITHIN_MOVEMENT_RANGE: "враг в пределах дистанции движения",
    AUTO: "автоматически",
    ALL_FLYING: "все летающие отряды",
    ALLIES_AREA: "союзники в области",
};
const spellBookRu: Record<string, string> = {
    Life: "Жизнь",
    Nature: "Природа",
    Order: "Порядок",
    Chaos: "Хаос",
    Death: "Смерть",
    System: "системная (эффекты игры)",
};

class GraphAssembler {
    readonly nodes = new Map<string, KnowledgeNode>();
    readonly edges: KnowledgeEdge[] = [];
    private readonly edgeKeys = new Set<string>();

    add(node: KnowledgeNode): KnowledgeNode {
        const existing = this.nodes.get(node.id);
        if (existing) return existing;
        this.nodes.set(node.id, node);
        return node;
    }

    link(from: string, to: string, rel: KnowledgeEdgeRelation, note?: string): void {
        if (from === to || !this.nodes.has(from) || !this.nodes.has(to)) return;
        const key = `${from}|${to}|${rel}`;
        if (this.edgeKeys.has(key)) return;
        this.edgeKeys.add(key);
        this.edges.push(note ? { from, to, rel, note } : { from, to, rel });
    }
}

const startingAmount = (unit: Unit): number => unit.draftedAmount;

/**
 * Where a shooter still hits for full damage. Falloff bands are squares of whole cells around the shooter's
 * body (king moves: a diagonal counts 1), one band = the shot distance rounded down, and the band's last
 * cell is still full strength (common attack_handler.getRangeAttackDivisor).
 */
const rangeBands = (unit: Unit, language: Language): string => {
    const isRu = language === "ru";
    if (unit.abilities.some((ability) => ability.name === "Sniper")) {
        return isRu
            ? "Дальность: полный урон на любом расстоянии («Снайпер»), но выстрел сквозь «Дым» — вполовину"
            : "Range: full damage at any distance (Sniper), though a shot through Smoke is halved";
    }
    const band = Math.floor(unit.shotDistance);
    // A 16×16 board: nothing is farther than 15 cells, so bands past the edge go unlisted.
    const farthest = 15;
    const words = isRu
        ? ["полный урон", "половина", "четверть", "восьмая часть"]
        : ["full damage", "half", "a quarter", "an eighth"];
    const parts: string[] = [];
    for (let step = 0; step < words.length; step += 1) {
        const upTo = (step + 1) * band;
        if (step === words.length - 1 || upTo >= farthest) {
            parts.push(
                step === 0
                    ? isRu
                        ? `${words[0]} по всему полю`
                        : `${words[0]} anywhere on the board`
                    : isRu
                      ? `${words[step]} дальше ${step * band}`
                      : `${words[step]} beyond ${step * band}`,
            );
            break;
        }
        parts.push(isRu ? `${words[step]} до ${upTo} клеток` : `${words[step]} up to ${upTo} cells away`);
    }
    return isRu
        ? `Дальность (клетки считаются квадратом, диагональ = 1): ${parts.join(", ")}; «Усиление стрельбы» и «Попутный ветер» расширяют полосы, а «Колчан дальнозоркости» снимает штраф (1/1, сквозь «Дым» — 1/2)`
        : `Range (cells counted as a square, diagonals count 1): ${parts.join(", ")}; the Sniper augment and Guiding Winds widen the bands, and Farsight Quiver removes the penalty (1/1, through Smoke still 1/2)`;
};

/** Starting morale and luck by faction (common configuration/config_provider.ts). */
const FACTION_MORALE: Record<string, number> = { Life: 4, Might: 2, Nature: 1, Chaos: -1 };
const FACTION_LUCK: Record<string, number> = { Nature: 4, Life: 1, Might: 1, Chaos: -1 };
const signed = (value: number): string => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

function countersAndHelpers(unit: Unit, language: Language): string | undefined {
    const lines = unitCounterLines(unit, language);
    return lines.length
        ? `#### ${language === "ru" ? "Контрмеры и помощники" : "Counters and helpers"}\n${bullet(lines)}`
        : undefined;
}

function unitText(unit: Unit, language: Language): string {
    const isRu = language === "ru";
    const faction = localizedFactionName(language, unit.faction);
    const attack = isRu ? (attackLabelRu[unit.attackType] ?? unit.attackType) : attackLabel(unit.attackType);
    const movement = isRu
        ? (movementLabelRu[unit.movementType] ?? unit.movementType)
        : movementLabel(unit.movementType);
    const footprint = `${unit.footprintWidth}x${unit.footprintHeight}`;
    const abilityLines = unit.abilities.map(
        (ability) =>
            `${isRu ? ruLabel(ability.name) : ability.name}: ${(isRu ? ability.descriptionRu : ability.description).replace(/\s+/g, " ")}`,
    );
    const spellCounts = new Map<string, number>();
    for (const entry of unit.spells) {
        const name = entry.replace(/^[^:]+:/, "");
        spellCounts.set(name, (spellCounts.get(name) ?? 0) + 1);
    }
    const spellLines = [...spellCounts].map(([name, count]) => `${isRu ? ruLabel(name) : name} ×${count}`);
    if (isRu) {
        return [
            `**${ruLabel(unit.name)}** — ${faction}, уровень ${unit.level}${unit.summonedOnly ? " (только призывается, при выборе армии недоступно)" : ""}.`,
            bullet([
                `Здоровье: ${ruNumber(unit.hp)}`,
                `Атака: ${ruNumber(unit.attack)} (${attack}), урон ${ruNumber(unit.damageMin)}–${ruNumber(unit.damageMax)}`,
                `Броня: ${ruNumber(unit.armor)}, сопротивление магии: ${ruNumber(unit.magicResist)}%`,
                `Инициатива: ${ruNumber(unit.initiative)}, шаги: ${ruNumber(unit.steps)} (${movement})`,
                `Размер: ${footprint}, опыт (ценность отряда): ${ruNumber(unit.experience)}`,
                ...(unit.rangeShots > 0
                    ? [
                          `Выстрелы: ${unit.rangeShots}, дальность выстрела: ${ruNumber(unit.shotDistance)}`,
                          rangeBands(unit, "ru"),
                      ]
                    : []),
                ...(unit.summonedOnly
                    ? []
                    : [
                          `Стартовый отряд: ${startingAmount(unit)} ${pluralRu(startingAmount(unit), ["существо", "существа", "существ"])} (1000 опыта ÷ ${ruNumber(unit.experience)}, с округлением вверх), всего ${ruNumber(startingAmount(unit) * unit.hp)} здоровья`,
                      ]),
                `Начальная мораль ${signed(FACTION_MORALE[unit.faction] ?? 0)}, базовая удача ${signed(FACTION_LUCK[unit.faction] ?? 0)} (по фракции)`,
            ]),
            `Способности:\n${abilityLines.length ? bullet(abilityLines) : "- нет"}`,
            spellLines.length ? `Книга заклинаний: ${spellLines.join(", ")}` : "Заклинаний нет.",
            countersAndHelpers(unit, "ru"),
        ]
            .filter(Boolean)
            .join("\n\n");
    }
    return [
        `**${unit.name}** — ${faction}, level ${unit.level}${unit.summonedOnly ? " (summon-only, not draftable)" : ""}.`,
        bullet([
            `Health: ${unit.hp}`,
            `Attack: ${unit.attack} (${attack}), damage ${unit.damageMin}–${unit.damageMax}`,
            `Armor: ${unit.armor}, magic resist: ${unit.magicResist}%`,
            `Initiative: ${unit.initiative}, steps: ${unit.steps} (${movement})`,
            `Size: ${footprint}, experience (stack value): ${unit.experience}`,
            ...(unit.rangeShots > 0
                ? [`Shots: ${unit.rangeShots}, shot distance: ${unit.shotDistance}`, rangeBands(unit, "en")]
                : []),
            ...(unit.summonedOnly
                ? []
                : [
                      `Starting stack: ${startingAmount(unit)} creature${startingAmount(unit) === 1 ? "" : "s"} (1,000 experience ÷ ${unit.experience}, rounded up), ${startingAmount(unit) * unit.hp} health in total`,
                  ]),
            `Starting morale ${signed(FACTION_MORALE[unit.faction] ?? 0)}, base luck ${signed(FACTION_LUCK[unit.faction] ?? 0)} (from its faction)`,
        ]),
        `Abilities:\n${abilityLines.length ? bullet(abilityLines) : "- none"}`,
        spellLines.length ? `Spell book: ${spellLines.join(", ")}` : "No spells.",
        countersAndHelpers(unit, "en"),
    ]
        .filter(Boolean)
        .join("\n\n");
}

function unitSummary(unit: Unit, language: Language): string {
    const isRu = language === "ru";
    const faction = localizedFactionName(language, unit.faction);
    const attack = isRu ? (attackLabelRu[unit.attackType] ?? unit.attackType) : attackLabel(unit.attackType);
    const movement = isRu
        ? (movementLabelRu[unit.movementType] ?? unit.movementType)
        : movementLabel(unit.movementType);
    return isRu
        ? `${faction}, уровень ${unit.level}. ${attack[0].toUpperCase()}${attack.slice(1)}, ${movement}. Здоровье ${ruNumber(unit.hp)}, атака ${ruNumber(unit.attack)}, урон ${ruNumber(unit.damageMin)}–${ruNumber(unit.damageMax)}.`
        : `${faction}, level ${unit.level}. ${attack}, ${movement}. ${unit.hp} health, ${unit.attack} attack, ${unit.damageMin}–${unit.damageMax} damage.`;
}

const abilityKindLabel = (ability: Ability, language: Language): string => {
    if (language === "ru")
        return ability.kind === "aura" ? "Аура" : ability.kind === "active" ? "Активная" : "Пассивная";
    return ability.kind === "aura" ? "Aura" : ability.kind === "active" ? "Active" : "Passive";
};

/** "How it works: …" — the engine-checked mechanics under a card, when one is written for it. */
const howItWorks = (note: string | undefined, language: Language): string[] =>
    note ? [`${language === "ru" ? "Как это работает" : "How it works"}: ${note}`] : [];

function abilityText(ability: Ability, language: Language): string {
    const isRu = language === "ru";
    const carriers = ability.units.map((unit) =>
        isRu
            ? ruWithDetail(unit.name, localizedFactionName(language, unit.faction))
            : `${unit.name} (${localizedFactionName(language, unit.faction)})`,
    );
    const lines = [
        `**${isRu ? ruLabel(ability.name) : ability.name}** — ${abilityKindLabel(ability, language)}${
            ability.type ? ` · ${isRu ? (abilityTypeRu[ability.type] ?? ability.type) : ability.type}` : ""
        }${ability.isStackPowered ? (isRu ? " · зависит от силы отряда" : " · scales with stack power") : ""}`,
        isRu ? ability.descriptionRu : ability.description,
        ...howItWorks(abilityNote(ability.name, language), language),
        carriers.length
            ? `${isRu ? "Носители" : "Carried by"}: ${carriers.join(", ")}`
            : ability.grantedBy
              ? isRu
                  ? `Ни один отряд не получает эту способность изначально: её даёт ${ruLabel(ability.grantedBy)}.`
                  : `No unit is born with this ability: it is granted by ${ability.grantedBy}.`
              : isRu
                ? "Носителей нет."
                : "No carriers.",
    ];
    return lines.join("\n\n");
}

const spellKindLabel = (spell: Spell, language: Language): string => {
    const labels =
        language === "ru"
            ? { spellbook: "заклинание из книги", ability: "применяется способностью", effect: "эффект" }
            : { spellbook: "spell book scroll", ability: "cast by an ability", effect: "applied effect" };
    return labels[spell.kind];
};

const spellPolarityLabel = (spell: Spell, language: Language): string => {
    if (!spell.polarity) return "";
    const labels =
        language === "ru"
            ? { buff: "положительный эффект", debuff: "отрицательный эффект", damage: "урон" }
            : { buff: "buff", debuff: "debuff", damage: "damage" };
    return labels[spell.polarity];
};

function spellDurationLabel(spell: Spell, language: Language): string {
    const isRu = language === "ru";
    if (!spell.duration) return isRu ? "длительность не указана" : "no stated duration";
    if (spell.duration.kind === "laps") return isRu ? lapsRu(spell.duration.laps) : `${spell.duration.laps} lap(s)`;
    if (spell.duration.kind === "broken") return isRu ? "пока не разрушится" : "until broken";
    return isRu ? "до конца боя" : "whole fight";
}

function spellText(spell: Spell, language: Language): string {
    const isRu = language === "ru";
    const casters = spell.casters.map((caster) =>
        isRu
            ? ruWithDetail(caster.name, `${localizedFactionName(language, caster.faction)}, ×${caster.scrolls}`)
            : `${caster.name} (${localizedFactionName(language, caster.faction)}, ×${caster.scrolls})`,
    );
    const facts = [
        `${isRu ? "Школа" : "Book"}: ${isRu ? (spellBookRu[spell.book] ?? spell.book) : spell.book}`,
        `${isRu ? "Тип" : "Kind"}: ${spellKindLabel(spell, language)}${spell.polarity ? ` · ${spellPolarityLabel(spell, language)}` : ""}`,
        `${isRu ? "Уровень" : "Level"}: ${spell.level}`,
        `${isRu ? "Цель" : "Target"}: ${isRu ? (spellTargetRu[spell.target] ?? spell.target) : spell.target}`,
        `${isRu ? "Длительность" : "Duration"}: ${spellDurationLabel(spell, language)}`,
        `${isRu ? "Минимальная сила отряда заклинателя" : "Minimum caster stack power"}: ${spell.minimalCasterStackPower}`,
        ...(spell.selfCastAllowed ? [isRu ? "Можно применить на себя" : "Can be cast on self"] : []),
        ...(spell.isGiftable ? [isRu ? "Можно подарить" : "Giftable"] : []),
        ...(spell.conflictsWith.length
            ? [
                  `${isRu ? "Конфликтует с" : "Conflicts with"}: ${(isRu ? spell.conflictsWith.map(ruLabel) : spell.conflictsWith).join(", ")}`,
              ]
            : []),
    ];
    const source = casters.length
        ? `${isRu ? "Заклинатели" : "Casters"}: ${casters.join(", ")}`
        : spell.appliedBy.length
          ? `${isRu ? "Источник" : "Applied by"}: ${(isRu ? spell.appliedBy.map(ruLabel) : spell.appliedBy).join(", ")}`
          : isRu
            ? "Применяется игрой автоматически (состояние, местность или предмет)."
            : "Applied automatically by the game (state, terrain or item).";
    return [
        `**${isRu ? ruLabel(spell.name) : spell.name}**`,
        isRu ? spell.descriptionRu : spell.description,
        ...howItWorks(spellNote(spell.name, language), language),
        bullet(facts),
        source,
    ].join("\n\n");
}

const artifactText = (artifact: (typeof artifacts)[number], language: Language): string => {
    const isRu = language === "ru";
    return [
        `**${isRu ? ruLabel(artifact.name) : artifact.name}** — ${isRu ? "артефакт уровня" : "Tier"} ${artifact.tier}${artifact.cursed ? (isRu ? " · проклятый (есть недостаток)" : " · cursed (has a downside)") : ""}`,
        isRu
            ? `Место артефакта: уровень ${artifact.tier}, один на армию. Нельзя экипировать два артефакта одного уровня вместе.`
            : `Draft slot: Tier ${artifact.tier}, one per army. Two artifacts of the same tier cannot be equipped together.`,
        isRu ? artifact.descriptionRu : artifact.description,
        ...howItWorks(artifactNote(artifact.name, language), language),
        ...(artifactFit(artifact.name, language)
            ? [`#### ${isRu ? "С чем брать" : "Best with"}\n${artifactFit(artifact.name, language)}`]
            : []),
        isRu
            ? "Артефакты достаются при выборе армии: артефакт 1-го уровня приходит с набором, который вы берёте, а артефакт 2-го уровня — один из трёх, предложенных после выбора 3-го уровня. Оба действуют с первого круга до конца боя — для отрядов, названных в их описании (у большинства это вся армия)."
            : "Artifacts come from the draft: your Tier 1 artifact arrives with the bundle you take, and your Tier 2 artifact is one of three offered after the Level-3 pick. Both are active from the first lap to the end of the fight, for the units their text names (most name the whole army).",
    ].join("\n\n");
};

interface AugmentSpec {
    name: string;
    nameRu: string;
    /** What the game's Russian interface calls it, when the site's name differs (i18n/ru.ts). */
    gameNameRu?: string;
    /** Which draftable units the bonus actually reaches, when that is not simply everyone. */
    beneficiaries?: { en: string; ru: string };
    summary: string;
    summaryRu: string;
    levels: { level: number; cost: number; effect: string; effectRu: string }[];
    note: string;
    noteRu: string;
    keywords: string[];
}

const MAGIC_DAMAGE_ABILITIES = new Set(["Chain Lightning", "Fire Breath", "Fire Shield"]);

function augmentSpecs(): AugmentSpec[] {
    const draftable = allUnits.filter((unit) => !unit.summonedOnly);
    const shooters = draftable.filter((unit) => unit.attackType === "RANGE").map((unit) => unit.name);
    const magicDealers = draftable
        .filter(
            (unit) =>
                unit.spells.some((entry) => MAGIC_DAMAGE_SPELLS.has(entry.replace(/^[^:]+:/, ""))) ||
                unit.abilities.some((ability) => MAGIC_DAMAGE_ABILITIES.has(ability.name)),
        )
        .map((unit) => unit.name);
    const armor = [ArmorAugment.LEVEL_1, ArmorAugment.LEVEL_2, ArmorAugment.LEVEL_3].map(getArmorPower);
    const might = [MightAugment.LEVEL_1, MightAugment.LEVEL_2, MightAugment.LEVEL_3].map(getMightPower);
    const empower = [EmpowerAugment.LEVEL_1, EmpowerAugment.LEVEL_2, EmpowerAugment.LEVEL_3].map(getEmpowerPower);
    const sniper = [SniperAugment.LEVEL_1, SniperAugment.LEVEL_2, SniperAugment.LEVEL_3].map(getSniperPower);
    const movement = [MovementAugment.LEVEL_1, MovementAugment.LEVEL_2].map(getMovementPower);
    const placement = [PlacementAugment.LEVEL_1, PlacementAugment.LEVEL_2, PlacementAugment.LEVEL_3].map(
        (level) => getPlacementSizes(PlacementType.RECTANGLE, level, DefaultPlacementLevel1.THREE_BY_THREE)[0],
    );
    const stackCaps = [6, 7, 8];
    return [
        {
            name: "Armor Augment",
            nameRu: "Усиление брони",
            gameNameRu: "Броня",
            summary:
                "Every unit gets a percentage of its base armor plus the same number of flat magic-resistance points.",
            summaryRu: "Каждый отряд получает процент к базовой броне и столько же очков сопротивления магии.",
            levels: armor.map((power, index) => ({
                level: index + 1,
                cost: index + 1,
                effect: `+${power}% base armor and +${power} magic resistance`,
                effectRu: `+${power}% базовой брони и +${power} сопротивления магии`,
            })),
            note: "Armor grows by a percentage of the unit's own base armor (before flat artifact armor); magic resistance gains the points outright, because creatures start with 0 / 5 / 8–12 / 15 by level — the flat bonus matters most to low-level creatures.",
            noteRu: "Броня растёт на процент от собственной базовой брони отряда (до плоской брони от артефактов); сопротивление магии получает очки напрямую, потому что у существ оно изначально 0 / 5 / 8–12 / 15 по уровням, — плоский бонус важнее всего для существ низкого уровня.",
            keywords: ["defense", "защита", "armour"],
        },
        {
            name: "Might Augment",
            nameRu: "Усиление мощи",
            gameNameRu: "Мощь",
            summary:
                "Base-attack bonus while a unit's selected attack is not a shot: every melee unit, and a shooter switched to melee on its turn.",
            summaryRu:
                "Бонус к базовой атаке, пока выбранная атака отряда — не выстрел: каждому отряду ближнего боя и стрелку, переключённому в ближний бой в свой ход.",
            levels: might.map((power, index) => ({
                level: index + 1,
                cost: index + 1,
                effect: `+${power}% base attack while the selected attack is not a shot`,
                effectRu: `+${power}% к базовой атаке, пока выбранная атака — не выстрел`,
            })),
            note: "For armies that intend to fight up close. The bonus follows the attack a unit has selected (set on its own turn), not the blow: a shooter on its ranged selection retaliates in melee with the Sniper augment's bonus rather than this one. It also raises what is priced from the attack, such as the Black Dragon's Fire Breath.",
            noteRu: "Для армий, которые собираются драться вплотную. Бонус следует за выбранной атакой отряда (она выбирается в его ход), а не за ударом: стрелок с выбранной дальней атакой отвечает в ближнем бою с бонусом «Усиления стрельбы», а не этим. Он повышает и то, что считается от атаки, например «Огненное дыхание» Чёрного дракона.",
            keywords: ["melee", "attack", "ближний бой", "атака"],
        },
        {
            name: "Empower Augment",
            nameRu: "Усиление магии",
            gameNameRu: "Усиление чар",
            beneficiaries: {
                en: `Only magic damage gains, so it is worth points only to an army with a source of it: ${magicDealers.join(", ")}.`,
                ru: `Растёт только магический урон, поэтому очки стоит тратить только армии с его источником: ${ruNames(magicDealers)}.`,
            },
            summary:
                "Team-wide magic damage bonus: offensive spells, Fire Wall, Chain Lightning, Fire Breath and Fire Shield. Fireforged Sword is not raised.",
            summaryRu:
                "Командный бонус к магическому урону: атакующие заклинания, «Огненная стена», «Цепная молния», «Огненное дыхание» и «Огненный щит». «Огнекованый меч» не усиливается.",
            levels: empower.map((power, index) => ({
                level: index + 1,
                cost: index + 1,
                effect: `+${power}% magic damage`,
                effectRu: `+${power}% магического урона`,
            })),
            note: "Does not touch healing, buffs or control spells (Heal, Whirlpool, Magic Mirror). Stacks additively with Mage's Ring, Archmage's Ring, the Empower scroll and Sylvan Focus: all of them form one sum.",
            noteRu: "Не влияет на лечение, положительные эффекты и контроль («Лечение», «Водоворот», «Магическое зеркало»). Складывается аддитивно с «Кольцом мага», «Кольцом архимага», свитком «Усиление чар» и «Благословением лесной силы»: все они дают одну сумму.",
            keywords: ["magic", "spell damage", "магия", "магический урон"],
        },
        {
            name: "Sniper Augment",
            nameRu: "Усиление стрельбы",
            gameNameRu: "Снайпер",
            beneficiaries: {
                en: `It reaches only the shooters: ${shooters.join(", ")}.`,
                ru: `Действует только на стрелков: ${ruNames(shooters)}.`,
            },
            summary:
                "Base-attack and shot-distance bonus for ranged units while their selected attack is the shot (the default).",
            summaryRu:
                "Бонус к базовой атаке и дальности выстрела для стрелков, пока их выбранная атака — выстрел (по умолчанию).",
            levels: sniper.map(([attack, range], index) => ({
                level: index + 1,
                cost: index + 1,
                effect: `+${attack}% base attack and +${range}% shot distance`,
                effectRu: `+${attack}% к базовой атаке и +${range}% к дальности выстрела`,
            })),
            note: "The longer shot distance widens the falloff bands, counted from the base distance, but never removes falloff. Bands count whole cells, so a bonus only helps once it adds a full cell: a Centaur's 4 cells stay 4 at level 1 (4.8) and become 5 at level 2. Units with the Sniper ability already ignore falloff, so for them only the attack bonus counts. Farsight Quiver removes the penalty instead (shots stay 1/1, Smoke still 1/2), so this range bonus does not change the damage fraction while that artifact is active.",
            noteRu: "Большая дальность расширяет полосы штрафа — бонус считается от базовой дальности, — но сам штраф не отменяет. Полосы считаются целыми клетками, поэтому бонус помогает, только когда добавляет полную клетку: 4 клетки Кентавра на 1-м уровне остаются 4 (4,8), а на 2-м становятся 5. Отряды со способностью «Снайпер» и так игнорируют штраф, поэтому им важен только бонус к атаке. «Колчан дальнозоркости» сам снимает штраф (выстрелы остаются 1/1, сквозь «Дым» — 1/2), поэтому, пока артефакт действует, этот бонус дальности не меняет долю урона.",
            keywords: ["ranged", "archer", "range", "стрелок", "дальность"],
        },
        {
            name: "Movement Augment",
            nameRu: "Усиление передвижения",
            gameNameRu: "Передвижение",
            summary: "Team-wide extra movement steps.",
            summaryRu: "Дополнительные шаги передвижения для всей армии.",
            levels: movement.map((power, index) => ({
                level: index + 1,
                cost: index + 1,
                effect: `+${power} movement step${power === 1 ? "" : "s"}`,
                effectRu: `+${power} ${pluralRu(power, ["шаг", "шага", "шагов"])} передвижения`,
            })),
            note: "Only two levels exist.",
            noteRu: "Есть только два уровня.",
            keywords: ["steps", "speed", "шаги", "скорость"],
        },
        {
            name: "Placement Augment",
            nameRu: "Усиление расстановки",
            gameNameRu: "Расстановка",
            summary: "Deeper deployment zone and a higher stack cap on the ranked board.",
            summaryRu: "Более глубокая зона расстановки и больший лимит отрядов на рейтинговом поле.",
            levels: placement.map((depth, index) => ({
                level: index + 1,
                cost: index,
                effect:
                    index === 0
                        ? `free: ${depth} cells deep, partial zone (outer side column and both ends closed), up to ${stackCaps[index]} stacks`
                        : index === 1
                          ? `${depth} cells deep, full height (side-edge column still closed), up to ${stackCaps[index]} stacks`
                          : `${depth} cells deep including the side edge, up to ${stackCaps[index]} stacks before Nature's Board Units synergy`,
                effectRu:
                    index === 0
                        ? `бесплатно: ${depth} ${pluralRu(depth, ["клетка", "клетки", "клеток"])} вглубь, частичная зона (крайняя боковая колонка и торцы закрыты), до ${stackCaps[index]} отрядов`
                        : index === 1
                          ? `${depth} ${pluralRu(depth, ["клетка", "клетки", "клеток"])} вглубь, полная высота (боковая кромка ещё закрыта), до ${stackCaps[index]} отрядов`
                          : `${depth} ${pluralRu(depth, ["клетка", "клетки", "клеток"])} вглубь вместе с боковым краем, до ${stackCaps[index]} отрядов (без синергии Природы «Отряды на поле»)`,
            })),
            note: "Level 1 is free; level 2 costs 1 point and level 3 costs 2 points.",
            noteRu: "Уровень 1 бесплатный; уровень 2 стоит 1 очко, уровень 3 — 2 очка.",
            keywords: ["deployment", "zone", "board", "stacks", "расстановка", "зона", "отряды", "стеки"],
        },
    ];
}

interface SynergySpec {
    faction: FactionName;
    variant: number;
    name: string;
    nameRu: string;
    effect: (powers: number[]) => string;
    effectRu: (powers: number[]) => string;
    /** How the engine applies it, checked against common; the levels' numbers come from SynergyKeysToPower. */
    detail: string;
    detailRu: string;
    keywords: string[];
}

/**
 * "200 Peasant → 238, …" at Life Supply level 3, grown the way the engine does at fight start. Russian text
 * names each creature by its Russian game name ("Крестьянин: 200 → 238").
 */
const supplyExamples = (language: Language): string => {
    const percent = SynergyKeysToPower[`Life:${LifeSynergy.PLUS_SUPPLY_PERCENTAGE}:3`]?.[0] ?? 0;
    // Level 3 is an all-Life army, so the examples are Life creatures only.
    return ["Peasant", "Arbalester", "Healer", "Monk", "Angel"]
        .map((name) => allUnits.find((unit) => unit.name === name))
        .filter((unit): unit is Unit => Boolean(unit))
        .map((unit) => {
            const amount = Math.max(1, Math.ceil(1000 / unit.experience));
            const grown = Math.floor(amount * (1 + percent / 100));
            return language === "ru"
                ? `${ruName(unit.name) ?? unit.name}: ${amount} → ${grown}`
                : `${amount} ${unit.name} → ${grown}`;
        })
        .join(language === "ru" ? "; " : ", ");
};

const synergySpecs: SynergySpec[] = [
    {
        faction: "Life",
        variant: LifeSynergy.PLUS_SUPPLY_PERCENTAGE,
        name: "Life Supply Synergy",
        nameRu: "Синергия Жизни «Запас»",
        effect: ([power]) => `every stack grows ${power}% when the fight starts`,
        effectRu: ([power]) => `каждый отряд вырастает на ${power}% в начале боя`,
        detail: `Applied once, when the fight starts: every stack's size is multiplied and rounded down, so small stacks gain nothing — at level 1 the first extra creature needs 17 in the stack, at level 2 nine, at level 3 six — and level-4 stacks of 1–3 creatures never grow. Creatures summoned later get nothing. At level 3: ${supplyExamples("en")}. It is worth most to armies of big low-level stacks. Level 3 takes six different Life creatures — an all-Life army — and, when its level-3 pick is the Monk, moves stack power for everyone: its Monk stack grows past 1,250 experience (8 → 9, 1,278) and becomes the board's strongest, so while all nine live, every enemy stack worth 1,022 experience or less and your own level-4 stacks of 1–3 creatures (they don't grow) sit at stack power 4 — a fifth off their stack-powered abilities, and no Meteorite, Meteor Shower or Wind Flow, which need 5. One Monk's death (1,136) ends it. Without the Monk the biggest grown stack is a Pikeman stack at about 1,220 experience, which leaves every stack of 1,000 or more at stack power 5.`,
        detailRu: `Применяется один раз, в начале боя: численность каждого отряда умножается и округляется вниз, поэтому маленькие отряды ничего не получают — на уровне 1 первое лишнее существо появляется при 17 в отряде, на уровне 2 — при 9, на уровне 3 — при 6, — а отряды 4-го уровня из 1–3 существ не растут никогда. Призванные позже существа ничего не получают. На уровне 3: ${supplyExamples("ru")}. Больше всего она даёт армиям из больших отрядов низкого уровня. 3-й уровень требует шести разных существ Жизни — армии целиком из Жизни — и, если её выбор 3-го уровня — Монах, меняет силу отряда для всех: её отряд Монахов вырастает больше 1250 опыта (8 → 9, 1278) и становится сильнейшим на поле, поэтому, пока живы все девять, каждый вражеский отряд на 1022 опыта и меньше и ваши отряды 4-го уровня из 1–3 существ (они не растут) держатся на силе 4 — способности, зависящие от силы отряда, слабее на пятую часть, а «Метеорит», «Метеоритный дождь» и «Поток ветра», требующие 5, недоступны. Гибель одного Монаха (1136) это прекращает. Без Монахов самый большой выросший отряд — Копейщики, около 1220 опыта, и все отряды от 1000 опыта остаются на силе 5.`,
        keywords: ["supply", "stack size", "снабжение", "запас"],
    },
    {
        faction: "Life",
        variant: LifeSynergy.PLUS_MORALE_AND_LUCK,
        name: "Life Morale and Luck Synergy",
        nameRu: "Синергия Жизни «Мораль и удача»",
        effect: ([morale, luck]) => `+${morale} morale and +${luck} luck for every unit`,
        effectRu: ([morale, luck]) => `+${morale} морали и +${luck} удачи каждому отряду`,
        detail: "Every unit of the army, whatever its faction, gets the bonus. Morale is capped at +20 and luck at +10, so part of it is wasted on stacks already near the caps (Luck Blessing, Clover of Fortune); Madness and Mechanism units stay at 0 morale.",
        detailRu:
            "Бонус получает каждый отряд армии любой фракции. Мораль ограничена +20, удача +10, поэтому часть бонуса пропадает у отрядов, уже близких к пределам («Благословение удачи», «Клевер удачи»); у отрядов с «Безумием» и «Механизмом» мораль остаётся 0.",
        keywords: ["morale", "luck", "мораль", "удача"],
    },
    {
        faction: "Chaos",
        variant: ChaosSynergy.MOVEMENT,
        name: "Chaos Movement Synergy",
        nameRu: "Синергия Хаоса «Передвижение»",
        effect: ([power]) => `+${power} movement step${power === 1 ? "" : "s"} for every unit`,
        effectRu: ([power]) => `+${power} к передвижению каждому отряду`,
        detail: "Every unit of the army, whatever its faction, moves farther. Percentage slows (Quagmire, Gravebound, Hamstrung) shrink the bonus too.",
        detailRu:
            "Каждый отряд армии любой фракции ходит дальше. Процентные замедления («Трясина», «Могильные узы», «Подрезанные сухожилия») урезают и этот бонус.",
        keywords: ["movement", "steps", "движение", "передвижение"],
    },
    {
        faction: "Chaos",
        variant: ChaosSynergy.BREAK_ON_ATTACK,
        name: "Chaos Break on Attack Synergy",
        nameRu: "Синергия Хаоса «Разлом при атаке»",
        effect: ([power]) => `${power}% chance per weapon hit to Break the target for 2 laps`,
        effectRu: ([power]) => `${power}% шанс при каждом ударе оружием наложить на цель «Разлом» на 2 круга`,
        detail: "Every damaging hit of every unit rolls — attacks, retaliations, second strikes, and each unit struck by splash or a piercing shot; magic follow-ups (Chain Lightning arcs, Fire Breath, Fire Shield, Fireforged burns) and the extra damage one hit spreads (Petrifying Gaze's extra kills, the share Flesh Shield Aura moves onto the Abomination) never roll. A unit already Broken is rolled on again only by a retaliation or a counter-shot that hits the attacker, which can renew its Break; there is no roll when a Water Shield absorbs the hit, and resistances don't lower it. Break shuts off all of the target's abilities, auras, blessings and spellcasting for 2 laps. Spells never Break.",
        detailRu:
            "Бросок делает каждое попадание с уроном каждого отряда — атаки, ответы, вторые удары и каждый, кого задел удар по площади или пробивающий выстрел; магические добавки (разряды «Цепной молнии», «Огненное дыхание», «Огненный щит», поджоги «Огнекованого меча») и дополнительный урон от того же удара (добивания «Окаменяющего взгляда», доля, которую «Аура щита из плоти» переносит на Мерзость) не бросают никогда. Против отряда, уже находящегося под «Разломом», бросают только ответ и ответный выстрел по атакующему — и могут обновить «Разлом»; при поглощении удара «Водным щитом» броска нет, а сопротивления его не снижают. «Разлом» отключает все способности, ауры, благословения и заклинания цели на 2 круга. Заклинания «Разлом» не накладывают.",
        keywords: ["break", "disable abilities", "разлом"],
    },
    {
        faction: "Might",
        variant: MightSynergy.PLUS_AURAS_RANGE,
        name: "Might Aura Range Synergy",
        nameRu: "Синергия Мощи «Радиус аур»",
        effect: ([power]) => `+${power} cell${power === 1 ? "" : "s"} to every aura's range`,
        effectRu: ([power]) => `+${power} к радиусу каждой ауры`,
        detail: "Every aura of your army reaches farther — including enemy-facing ones such as Range Null Field and Web, War Anger's counting radius and Disguise's detection radius (auras reach 2 cells by default, Disguise 3). Blessings are not auras and already cover the whole board.",
        detailRu:
            "Каждая аура вашей армии бьёт дальше — включая направленные на врага, такие как «Аура подавления стрельбы» и «Аура паутины», радиус подсчёта «Ауры боевого гнева» и радиус обнаружения «Ауры маскировки» (ауры по умолчанию достают на 2 клетки, «Маскировка» — на 3). Благословения — не ауры, они и так покрывают всё поле.",
        keywords: ["aura", "range", "аура", "мощь", "мощи"],
    },
    {
        faction: "Might",
        variant: MightSynergy.PLUS_STACK_ABILITIES_POWER,
        name: "Might Stack Abilities Power Synergy",
        nameRu: "Синергия Мощи «Сила способностей»",
        effect: ([power]) => `+${power} points to ability chances and strength`,
        effectRu: ([power]) => `+${power} очков к шансам и силе способностей`,
        detail: "Added like extra luck to nearly every ability of every unit in the army: the points go onto trigger chances (Stun, Dodge, Blindness…), onto percentage effects and most auras, onto Deep Wounds, and a tenth of them onto count abilities (steps, armor taken). Magic Reflection, Guiding Winds, Sylvan Focus and the creature blessings don't use it. Unlike luck it isn't capped, and it works whether or not the ability is stack-powered.",
        detailRu:
            "Прибавляется как дополнительная удача почти к каждой способности каждого отряда армии: очки идут к шансам срабатывания («Оглушение», «Уклонение», «Слепота»…), к процентным эффектам и большинству аур, к «Глубоким ранам», а десятая часть — к способностям-счётчикам (шаги, отнятая броня). «Отражение магии», «Попутный ветер», «Благословение лесной силы» и благословения существ её не используют. В отличие от удачи, не ограничена пределом и действует независимо от того, зависит ли способность от силы отряда.",
        keywords: ["abilities power", "ability power", "stack power", "сила способностей", "мощь", "мощи"],
    },
    {
        faction: "Nature",
        variant: NatureSynergy.INCREASE_BOARD_UNITS,
        name: "Nature Board Units Synergy",
        nameRu: "Синергия Природы «Отряды на поле»",
        effect: ([power]) => `+${power} fielded stacks (raises the stack cap)`,
        effectRu: ([power]) =>
            `+${power} ${pluralRu(power, ["отряд", "отряда", "отрядов"])} на поле (повышает лимит отрядов)`,
        detail: "Raises the number of stacks you may field — 6, 7 or 8 by Placement tier — for an absolute cap of 12; more stacks means splitting a roster unit without losing a slot.",
        detailRu:
            "Повышает число отрядов, которые можно выставить, — 6, 7 или 8 по уровню «Усиления расстановки», — до абсолютного максимума 12; больше отрядов — значит, можно разделить существо из состава, не теряя места.",
        keywords: ["stack cap", "more units", "лимит стеков", "юниты на поле", "отряды на поле"],
    },
    {
        faction: "Nature",
        variant: NatureSynergy.PLUS_FLY_ARMOR,
        name: "Nature Flying Armor Synergy",
        nameRu: "Синергия Природы «Броня летающих»",
        effect: ([power]) => `+${power}% base armor for every flyer`,
        effectRu: ([power]) => `+${power}% базовой брони каждому летающему отряду`,
        detail: "Every flying unit of the army, whatever its faction, gets the armor. Spiritual Armor on such a flyer doesn't add to it: the flyer gets Spiritual Armor's 30% × (1 + this bonus) instead — +40.5% in place of +35% at level 3.",
        detailRu:
            "Броню получает каждый летающий отряд армии любой фракции. «Духовная броня» на таком летающем к ней не добавляется: он получает 30% «Духовной брони» × (1 + этот бонус) — +40,5% вместо +35% на 3-м уровне.",
        keywords: ["flying", "fly", "armor", "летающие", "броня"],
    },
];

const synergyLevels = [1, 2, 3] as const;
const unitsForLevel = (level: number): number =>
    Number(Object.entries(UNITS_TO_SYNERGY_LEVEL).find(([, value]) => value === level)?.[0] ?? level * 2);

interface FormulaSpec {
    name: string;
    nameRu: string;
    /** The way players ask for it, when that shares no words with the name. */
    aliases?: string[];
    summary: string;
    summaryRu: string;
    text: string;
    textRu: string;
    keywords: string[];
    rule: string;
}

function formulaSpecs(): FormulaSpec[] {
    const minutes = TOTAL_TIME_TO_MAKE_TURN_MILLIS / 60_000;
    const minTurn = MIN_TIME_TO_MAKE_TURN_MILLIS / 1000;
    const maxTurn = MAX_TIME_TO_MAKE_TURN_MILLIS / 1000;
    const lastWave = NUMBER_OF_LAPS_FIRST_ARMAGEDDON + NUMBER_OF_ARMAGEDDON_WAVES - 1;
    const scheduledRings = (every: number): number[] =>
        Array.from({ length: NUMBER_OF_LAPS_TILL_STOP_NARROWING }, (_, index) => index + 1).filter(
            (lap) => lap > every && lap % every === 1,
        );
    const normalRings = scheduledRings(NUMBER_OF_LAPS_TILL_NARROWING_NORMAL);
    const barrelRings = scheduledRings(NUMBER_OF_LAPS_TILL_NARROWING_BLOCK);
    return [
        {
            name: "Attack damage formula",
            nameRu: "Формула урона от атаки",
            summary:
                "How the engine turns a unit's damage range, attack, stack size, enemy armor, luck, range and morale into one number.",
            summaryRu:
                "Как движок превращает диапазон урона, атаку, численность отряда, броню врага, удачу, дальность и мораль в одно число.",
            text: [
                "Every attack rolls one integer inside a band. Each end of the band is computed as:",
                "`ceil( damage_roll × attack × alive_bodies / enemy_armor × (1 − enemy_luck / 100) / range_divisor × morale_multiplier )`, minimum 1.",
                bullet([
                    "`damage_roll` is the unit's min or max damage. The roll is a whole number from the band's lower end up to one less than its upper end, so the very top is never rolled unless both ends are equal (Blessing and Battle Roar force the top, Curse the bottom).",
                    "`attack` is the attacker's current attack rating; `alive_bodies` is the number of living creatures in the stack.",
                    "`enemy_armor` is the target's armor (its ranged armor against a shot). Piercing Spear ignores 10% of it per stack power (50% at full stack).",
                    "`enemy_luck` runs from −10 to +10, so a lucky target takes about 1% less damage per point and an unlucky one about 1% more. Only attacks read the target's luck; spells, poison, Fire Wall and Armageddon ignore it.",
                    "`range_divisor` is 1 in melee and inside the first band of shot distance, then 2, 4 and at most 8; Smoke doubles it once more (still capped at 8). Units with the Sniper ability ignore distance, but not Smoke.",
                    "`morale_multiplier` is 1.25 while the attacker is on Morale, 0.8 on Dismorale, otherwise 1 — retaliations included.",
                ]),
                "The roll is then multiplied, in this order, and floored once: ×0.5 when a shooter without Handyman hits in melee (attacks and retaliations), × the ability multiplier (Through Shot, Area Throw, Double Shot's second arrow, Rapid Charge…), ×(100 − power)% when the attacker is Paralysed, × (1 + wound total %) when the attacker holds any Deep Wounds card and the target carries wounds, × the elemental multiplier (Fire and Water against each other, Earth and Wind against each other: ×1.5). After that single floor only a few things still change the hit: Lucky Strike, Penetrating Bite's flat bonus, Flesh Shield redirecting part of it, a Water Shield absorbing it — and on splash and bounce hits their own rounded multipliers (Chakram's half-damage bounce, Giant's Maul, status resistance or the Mechanism penalty). The band ends are at least 1, but the floored hit can reach 0.",
                "A ranged attack with an empty quiver deals 0. Stack losses are the damage divided through the target's per-creature health, the wounded front creature first. Spells use their own formula (see Spell damage).",
            ].join("\n\n"),
            textRu: [
                "Каждая атака бросает одно целое число внутри диапазона. Каждая граница диапазона считается так:",
                "`ceil( урон × атака × живые_существа / броня_врага × (1 − удача_врага / 100) / делитель_дальности × множитель_морали )`, минимум 1.",
                bullet([
                    "`урон` — минимальный или максимальный урон отряда. Бросок — целое число от нижней границы до верхней минус один, поэтому самый верх выпадает, только если границы равны («Благословение» и «Боевой рёв» дают верхнюю границу, «Проклятие» — нижнюю).",
                    "`атака` — текущая атака атакующего; `живые_существа` — число живых существ в отряде.",
                    "`броня_врага` — броня цели (против выстрела — её броня от дальних атак). «Пробивающее копьё» игнорирует 10% брони за единицу силы отряда (50% при полной силе).",
                    "`удача_врага` от −10 до +10: удачливая цель получает примерно на 1% меньше урона за очко, неудачливая — больше. Удачу цели учитывают только атаки; заклинания, яд, «Огненная стена» и Армагеддон её игнорируют.",
                    "`делитель_дальности` равен 1 в ближнем бою и в первой полосе дальности выстрела, затем 2, 4 и максимум 8; «Дым» удваивает его ещё раз (предел тот же — 8). Отряды со способностью «Снайпер» игнорируют расстояние, но не «Дым».",
                    "`множитель_морали` равен 1,25 при высокой морали атакующего, 0,8 при упадке духа, иначе 1 — и для ответных ударов тоже.",
                ]),
                "Затем бросок умножается в таком порядке и один раз округляется вниз: ×0,5, если стрелок без «Мастера на все руки» бьёт в ближнем бою (атаки и ответы); × множитель способности («Сквозной выстрел», «Бросок по площади», вторая стрела «Двойного выстрела», «Стремительный натиск»…); ×(100 − сила)%, если атакующий под «Параличом»; × (1 + сумма ран %), если у атакующего есть любая карта «Глубоких ран», а на цели есть раны; × стихийный множитель (Огонь и Вода друг против друга, Земля и Ветер друг против друга: ×1,5). После этого округления удар меняют лишь «Удачный удар», плоский бонус «Пронзающего укуса», «Щит из плоти», забирающий часть удара, «Водный щит», поглощающий его, — а удары по площади и отскоки получают ещё свои округлённые множители (половина урона у отскока «Чакрама», «Молот великана», сопротивление статусам или штраф «Механизма»). Границы диапазона не меньше 1, но итоговый удар после округления может стать 0.",
                "Дальняя атака с пустым колчаном наносит 0. Потери отряда — это урон, поделённый на здоровье одного существа цели, начиная с раненого переднего. У заклинаний своя формула (см. «Урон заклинаний»).",
            ].join("\n\n"),
            keywords: [
                "damage",
                "formula",
                "calculation",
                "armor",
                "attack",
                "урон",
                "формула",
                "расчёт",
                "броня",
                "атака",
            ],
            rule: "rule-mechanics",
        },
        {
            name: "Morale",
            nameRu: "Мораль",
            summary:
                "Morale runs from −20 to +20 and rolls at lap start: Morale acts first with ×1.25 damage, Dismorale acts late with ×0.8 — neither adds or removes a turn.",
            summaryRu:
                "Мораль от −20 до +20 и бросается в начале круга: при высокой морали отряд ходит первым с ×1,25 урона, при упадке духа — поздно с ×0,8; лишний ход не появляется, и ход не пропадает.",
            text: [
                `Morale is capped at ±${MORALE_MAX_VALUE_TOTAL}. Every creature starts with its faction's morale: Life +4, Might +2, Nature +1, Chaos −1. At the start of each lap the engine rolls a chance equal to the stack's absolute morale. A positive roll (Morale) puts it ahead of the regular turn order with ×1.25 damage for the lap; a negative roll (Dismorale) puts it after every regular stack — only Hourglass waiters come later — with ×0.8 damage. Either way the stack still takes exactly one turn. The multiplier also covers its retaliations and the damage spells, Heal and Resurrection it casts that lap.`,
                "While a stack is on Morale or Dismorale — or under Courage (+20), Sadness (−20) or both at once (0) — its morale cannot change; on Morale its buffs don't count down that lap, on Dismorale its debuffs and effects don't. Madness and Mechanism units sit at 0 and never roll (unless Broken, when those abilities are off).",
                "Exact changes:",
                bullet([
                    `+${MORALE_CHANGE_FOR_DISTANCE} for a move that ends closer to the centre of the enemy army (all enemy stacks, unweighted), −${MORALE_CHANGE_FOR_DISTANCE} for one that ends farther away; only a move ending at exactly the same distance is neutral. A melee attack's walk-in counts as a move.`,
                    `+${MORALE_CHANGE_FOR_KILL} to whichever stack destroys an enemy stack — the attacker, a retaliating defender or a caster; −${MORALE_CHANGE_FOR_KILL} to each of your other surviving stacks of a unit whose stack was wiped out. Deaths to Armageddon, narrowing, poison or Fire Wall change nobody's morale.`,
                    `−${MORALE_CHANGE_FOR_CLOCK} for waiting on the Hourglass, −${MORALE_CHANGE_FOR_SHIELD} for Defend (Luck Shield), −${MORALE_CHANGE_FOR_SKIP} for an actual skipped turn (including a timeout passed to the engine as a skip, or a turn lost to Stun, Blindness, Freeze or Whirlpool)`,
                    "Ending the turn after moving or another action costs nothing.",
                    "Other sources: the Life Morale and Luck synergy (+6/+13/+20), Crown of Command (+8), Cursed Ward (−6), and hitting an enemy marked by Pegasus Light (+10 plus the Pegasus's luck).",
                ]),
                `In a stalled fight morale also moves units: every lap in which the map narrows, or no stack ends closer to its nearest enemy, adds 0.05 steps per point of morale for the rest of the fight (+1 step at +20 after one such lap), and negative morale takes steps away.`,
            ].join("\n\n"),
            textRu: [
                `Мораль ограничена ±${MORALE_MAX_VALUE_TOTAL}. Каждое существо начинает с моралью своей фракции: Жизнь +4, Мощь +2, Природа +1, Хаос −1. В начале каждого круга движок бросает шанс, равный модулю морали отряда. Положительный результат (высокая мораль) ставит его раньше обычной очереди с ×1,25 урона на круг; отрицательный (упадок духа) — после всех обычных отрядов (позже ходят только отложившие ход ожиданием) с ×0,8 урона. В обоих случаях у отряда ровно один ход. Множитель действует и на его ответы, и на заклинания урона, «Лечение» и «Воскрешение», применённые в этом круге.`,
                "Пока отряд под высокой моралью или упадком духа — или под «Храбростью» (+20), «Печалью» (−20) или обеими сразу (0), — его мораль не меняется; при высокой морали его положительные эффекты в этом круге не убывают, при упадке духа не убывают отрицательные и прочие эффекты. Отряды с «Безумием» и «Механизмом» имеют 0 морали и не бросают её (кроме как под «Разломом», когда эти способности отключены).",
                "Точные изменения:",
                bullet([
                    `+${MORALE_CHANGE_FOR_DISTANCE} за перемещение, закончившееся ближе к центру вражеской армии (всех вражеских отрядов, без весов), −${MORALE_CHANGE_FOR_DISTANCE} за закончившееся дальше; нейтрально только перемещение ровно на то же расстояние. Подход к ближней атаке считается перемещением.`,
                    `+${MORALE_CHANGE_FOR_KILL} тому отряду, который уничтожил вражеский отряд, — атакующему, отвечающему защитнику или заклинателю; −${MORALE_CHANGE_FOR_KILL} каждому другому вашему уцелевшему отряду тех же существ, чей отряд был уничтожен. Гибель от Армагеддона, сужения, яда или «Огненной стены» ничью мораль не меняет.`,
                    `−${MORALE_CHANGE_FOR_CLOCK} за ожидание, −${MORALE_CHANGE_FOR_SHIELD} за защиту («Щит удачи»), −${MORALE_CHANGE_FOR_SKIP} за фактический пропуск хода (включая тайм-аут, переданный движку как пропуск, и ход, потерянный из-за «Оглушения», «Слепоты», «Заморозки» или «Водоворота»)`,
                    "Завершение хода после движения или другого действия ничего не стоит.",
                    "Другие источники: синергия Жизни «Мораль и удача» (+6/+13/+20), «Корона командования» (+8), «Проклятый оберег» (−6) и удар по врагу с меткой «Свет пегаса» (+10 плюс удача Пегаса).",
                ]),
                "В затянувшемся бою мораль ещё и двигает отряды: каждый круг, когда карта сужается или ни один отряд не стал ближе к ближайшему врагу, добавляет 0,05 шага за очко морали до конца боя (+1 шаг при +20 после одного такого круга), а отрицательная мораль шаги отнимает.",
            ].join("\n\n"),
            keywords: ["morale", "tempo", "priority", "queue", "dismorale", "мораль", "темп", "очередь"],
            rule: "rule-morale",
        },
        {
            name: "Luck",
            nameRu: "Удача",
            summary:
                "Luck runs from −10 to +10, is re-rolled every lap around the faction base, cuts attack damage taken by ~1% per point and adds to the stack's ability chances.",
            summaryRu:
                "Удача от −10 до +10, перебрасывается каждый круг вокруг базы фракции, снижает урон от атак примерно на 1% за очко и добавляется к шансам способностей отряда.",
            text: [
                `Luck is capped at ±${LUCK_MAX_VALUE_TOTAL}. Each lap it is re-rolled: the faction base (Nature +4, Life +1, Might +1, Chaos −1), plus a fresh −${LUCK_MAX_CHANGE_FOR_TURN}…+${LUCK_MAX_CHANGE_FOR_TURN}, plus synergy and artifact bonuses — it never accumulates from lap to lap. Defend (Luck Shield) replaces the roll with +${LUCK_CHANGE_FOR_SHIELD} for the rest of the lap at the cost of the turn and ${MORALE_CHANGE_FOR_SHIELD} morale.`,
                "What it does: incoming attack damage changes by about 1% per point (positive luck reduces it); spells, poison, Fire Wall and Armageddon ignore it. Each point also adds 1 percentage point to the stack's own ability chances (Stun, Dodge, Blindness…) and shifts the strength of many abilities and auras.",
                "Luck Blessing adds +2/4/6/8/10 luck at source stack power 1–5 to every ally, including its source, anywhere on the battlefield. Only the strongest living, unbroken source applies; splitting does not stack the bonus and neither range nor adjacency is required; Clover of Fortune adds +10 army-wide (so most units sit at the +10 cap); Cursed Ward gives +3 luck for −6 morale; the Life Morale and Luck synergy gives +2/+5/+9. Misfortune sets luck to −10 for 3 laps — to 0 on a unit with Luck Blessing or Clover — and blocks both the lap roll and Luck Shield's bonus.",
            ].join("\n\n"),
            textRu: [
                `Удача ограничена ±${LUCK_MAX_VALUE_TOTAL}. Каждый круг она перебрасывается: база фракции (Природа +4, Жизнь +1, Мощь +1, Хаос −1) плюс свежие −${LUCK_MAX_CHANGE_FOR_TURN}…+${LUCK_MAX_CHANGE_FOR_TURN} плюс бонусы синергий и артефактов — от круга к кругу она не накапливается. Защита («Щит удачи») заменяет бросок на +${LUCK_CHANGE_FOR_SHIELD} до конца круга ценой хода и ${MORALE_CHANGE_FOR_SHIELD} морали.`,
                "Что она делает: входящий урон от атак меняется примерно на 1% за очко (положительная удача его снижает); заклинания, яд, «Огненная стена» и Армагеддон её игнорируют. Каждое очко также добавляет 1 процентный пункт к шансам способностей самого отряда («Оглушение», «Уклонение», «Слепота»…) и сдвигает силу многих способностей и аур.",
                "«Благословение удачи» добавляет +2/4/6/8/10 удачи при силе источника 1–5 каждому союзнику, включая сам источник, на всём поле. Действует только сильнейший живой источник без «Разлома»; разделение не складывает бонусы, дальность и соседство не нужны; «Клевер удачи» добавляет +10 всей армии (поэтому большинство отрядов стоит на пределе +10); «Проклятый оберег» даёт +3 удачи за −6 морали; синергия Жизни «Мораль и удача» — +2/+5/+9. «Невезение» ставит удачу в −10 на 3 круга — в 0 у отряда с «Благословением удачи» или «Клевером удачи» — и блокирует и бросок круга, и бонус «Щита удачи».",
            ].join("\n\n"),
            keywords: ["luck", "critical", "удача"],
            rule: "rule-morale",
        },
        {
            name: "Stack power",
            nameRu: "Сила отряда",
            summary: `A ${MIN_UNIT_STACK_POWER}–${MAX_UNIT_STACK_POWER} rating of a stack's share of the strongest stack on the board; it scales stack-powered abilities and auras and gates some spells.`,
            summaryRu: `Оценка ${MIN_UNIT_STACK_POWER}–${MAX_UNIT_STACK_POWER}: доля отряда от сильнейшего отряда на поле; масштабирует способности и ауры, зависящие от силы отряда, и открывает часть заклинаний.`,
            text: [
                `Stack power compares a stack's experience × living creatures with the largest such value on the board, either army: up to 20% gives 1, up to 40% gives 2, up to 60% gives 3, up to 80% gives 4, above that ${MAX_UNIT_STACK_POWER}. It is recalculated after every action, so losses — or a much bigger stack appearing — lower it.`,
                "It scales the stack-powered parts of abilities (trigger chances and strengths — see Ability scaling), aura strength, Limited Supply ammo, Heavy Armor and Chakram's target count, and gates spells and cast abilities that need a minimum caster stack power (3, 4 or 5; Craft needs 4, Meteorite and Meteor Shower need 5). Damage spells themselves scale with creatures alive, not with stack power.",
                "Every drafted creature arrives as a stack worth 1,000–1,136 experience (its creature count is rounded up), so an unsplit stack normally starts the fight at stack power 5. Life's Supply synergy at level 3 (an all-Life army) grows a Monk stack past 1,250 (8 → 9, 1,278), and while all nine live, the opponent's stacks worth 1,022 or less — every exactly-1,000 stack among them — and your own level-4 stacks of 1–3 creatures (which don't grow) start at 4. Split a stack in half and both halves drop to 3 — 2 next to such a Supply stack — so a Stun that procs 35% at full stack procs 21%; a stack that has lost 60% of its creatures is down to 2. A split trades ability strength for board presence.",
            ].join("\n\n"),
            textRu: [
                `Сила отряда сравнивает опыт × живые существа отряда с наибольшим таким значением на поле среди обеих армий: до 20% — 1, до 40% — 2, до 60% — 3, до 80% — 4, выше — ${MAX_UNIT_STACK_POWER}. Она пересчитывается после каждого действия, поэтому потери — или появление гораздо большего отряда — её снижают.`,
                "Она масштабирует зависящие от силы отряда части способностей (шансы и силу — см. «Масштаб способностей»), силу аур, боезапас «Ограниченного запаса», «Тяжёлую броню» и число целей «Чакрама», а также открывает заклинания и активные способности с минимальной силой отряда заклинателя (3, 4 или 5; «Ковка» требует 4, «Метеорит» и «Метеоритный дождь» — 5). Сам урон заклинаний растёт с числом живых существ, а не с силой отряда.",
                "Каждое существо, взятое при выборе армии, приходит отрядом на 1000–1136 опыта (число существ округляется вверх), поэтому неразделённый отряд обычно начинает бой с силой 5. Синергия Жизни «Запас» 3-го уровня (армия целиком из Жизни) растит отряд Монахов больше 1250 (8 → 9, 1278), и, пока живы все девять, отряды соперника на 1022 опыта и меньше — включая каждый отряд ровно на 1000 — и ваши отряды 4-го уровня из 1–3 существ (они не растут) начинают с 4. Разделите отряд пополам — и обе половины опустятся до силы 3 (до 2 рядом с таким отрядом «Запаса»), так что «Оглушение», срабатывающее на 35% при полной силе, сработает на 21%; отряд, потерявший 60% существ, опускается до 2. Разделение меняет силу способностей на присутствие на поле.",
            ].join("\n\n"),
            keywords: ["stack power", "stack", "сила отряда", "сила стека"],
            rule: "rule-morale",
        },
        {
            name: "Ability scaling",
            nameRu: "Масштаб способностей",
            aliases: ["how abilities scale", "ability chance", "как считаются способности", "шанс способности"],
            summary:
                "How stack power, luck and the Might ability synergy turn an ability's card value into the chance or strength a stack actually gets.",
            summaryRu:
                "Как сила отряда, удача и синергия Мощи превращают число на карточке способности в реальный шанс или силу отряда.",
            text: [
                "The Knowledge Base's ability cards print the full-stack value (stack power 5, luck 0); in the game many cards (Double Shot, Area Throw, Large Caliber, Chakram, Paralysis, Chain Lightning, the blessings…) already show the live value for the stack in front of you, so don't scale those again. A stack at stack power SP gets:",
                bullet([
                    "Trigger chances (Stun, Blindness, Dodge, Aggr, Hamstring, Terrifying Gaze, Spit Ball, Predatory Assimilation, Magic Reflection…): card value ÷ 5 × SP, plus 1 percentage point per point of luck, plus the Might ability synergy (+5/+8/+12; not for Magic Reflection). Paralysis rolls twice that; Petrifying Gaze turns a random ⅔ to all of that number into extra kills; its petrify roll is a quarter of it plus 4 per target level above 1 (at most 35%), ×0.75 per range band beyond the first — 15% against level 1 and 27% against level 4 at full stack.",
                    "Stack-powered percentages (Double Punch and Double Shot's second hits, Piercing Spear, Magic Shield, Fire Breath, Heavy Armor…): (card value + luck + synergy) ÷ 100 × SP ÷ 5 — the luck and synergy points shrink with the stack too.",
                    "\"+X% more\" bonuses (Backstab, Rapid Charge, Lucky Strike's bonus, Sharpened Weapons, War Anger; Penetrating Bite takes that percentage of one target creature's health): card value ÷ 5 × SP percent, plus luck and synergy at full value.",
                    "Count abilities (Sky Runner steps, Miner armor, Shatter Armor): card value ÷ 5 × SP, plus a tenth of luck and synergy. Deep Wounds adds luck and synergy at full value.",
                    "Abilities that aren't stack-powered (Area Throw, Through Shot, Double Throw, auras with flat numbers) deliver their full value from any stack size, shifted by luck where the card says so.",
                ]),
                "Sylvan Focus and Wolf Trail blessings grant 20/40/60/80/100% of base power to the whole army at stack power 1–5. Only the strongest living source without Break applies; luck, Made of Fire and Abilities power do not increase them.",
                "Made of Fire adds 10% of an ability's own power on top (1% for count abilities). Break turns every ability of the unit off for 2 laps.",
            ].join("\n\n"),
            textRu: [
                "Карточки способностей в Базе знаний показывают значение при полной силе отряда (5) и нулевой удаче; в игре многие карточки («Двойной выстрел», «Бросок по площади», «Крупный калибр», «Чакрам», «Паралич», «Цепная молния», благословения…) уже показывают текущее значение для этого отряда — не пересчитывайте их повторно. Отряд с силой SP получает:",
                bullet([
                    "Шансы срабатывания («Оглушение», «Слепота», «Уклонение», «Агр», «Подрезание сухожилий», «Устрашающий взгляд», «Плевок», «Хищная ассимиляция», «Отражение магии»…): значение ÷ 5 × SP плюс 1 процентный пункт за очко удачи плюс синергия Мощи «Сила способностей» (+5/+8/+12; кроме «Отражения магии»). «Паралич» бросает удвоенный шанс; «Окаменяющий взгляд» превращает в дополнительные убийства случайную долю этого числа — от ⅔ до целого; бросок окаменения — четверть его плюс 4 за каждый уровень цели выше первого (не больше 35%), ×0,75 за каждую полосу дальности после первой — 15% против 1-го уровня и 27% против 4-го при полной силе.",
                    "Проценты, зависящие от силы отряда (второй удар «Двойного удара» и «Двойного выстрела», «Пробивающее копьё», «Магический щит», «Огненное дыхание», «Тяжёлая броня»…): (значение + удача + синергия) ÷ 100 × SP ÷ 5 — очки удачи и синергии уменьшаются вместе с отрядом.",
                    "Бонусы «+X% урона» («Удар в спину», «Стремительный натиск», бонус «Удачного удара», «Благословение заточенного оружия», «Боевой гнев»; «Пронзающий укус» берёт этот процент от здоровья одного существа цели): значение ÷ 5 × SP процентов плюс удача и синергия целиком.",
                    "Способности-счётчики (шаги «Небесного бегуна», броня «Рудокопа», «Сокрушение брони»): значение ÷ 5 × SP плюс десятая часть удачи и синергии. «Глубокие раны» добавляют удачу и синергию целиком.",
                    "Способности, не зависящие от силы отряда («Бросок по площади», «Сквозной выстрел», «Двойной бросок», ауры с фиксированными числами), дают полное значение при любой численности отряда, со сдвигом от удачи, где это указано.",
                ]),
                "«Благословение лесной силы» и «Благословение волчьей тропы» дают всей армии 20/40/60/80/100% базовой силы при силе отряда 1–5. Действует сильнейший живой носитель без «Разлома»; удача, «Сотканный из огня» и «Сила способностей» их не усиливают.",
                "«Сотканный из огня» добавляет сверху 10% собственной силы способности (1% у способностей-счётчиков). «Разлом» отключает все способности отряда на 2 круга.",
            ].join("\n\n"),
            keywords: ["ability", "scaling", "chance", "stack power", "luck", "способность", "шанс", "масштаб"],
            rule: "rule-morale",
        },
        {
            name: "Turn order",
            nameRu: "Порядок ходов",
            aliases: ["who moves first", "initiative", "кто ходит первым", "инициатива"],
            summary:
                "Fixed at lap start: Morale stacks first, then the armies alternate one stack at a time by initiative, then Dismorale stacks, then Hourglass waiters.",
            summaryRu:
                "Фиксируется в начале круга: сначала отряды с высокой моралью, затем армии по очереди по одному отряду по инициативе, затем отряды с упадком духа, затем отложившие ход ожиданием.",
            text: [
                "At the start of each lap — after Armageddon, narrowing and the morale rolls — the whole order is fixed:",
                bullet([
                    "Stacks that rolled Morale act first, highest initiative first.",
                    "Then the two armies alternate one stack at a time; each sends its highest-initiative stack that hasn't acted yet, and equal initiative is ordered at random. When one army has no stacks left to act, the other army's remaining stacks go back to back.",
                    "Then the stacks that rolled Dismorale.",
                    "Last, stacks that waited on the Hourglass, in the order they waited.",
                ]),
                "In the first lap the army with the higher average morale starts (then the one with the higher top initiative, then a coin flip) . In every lap, stacks that rolled Morale act first and the alternation then starts with the army opposite the last of them; with no Morale roll, a lap starts with the army opposite the stack that acted last in the previous lap (a Dismorale stack or an Hourglass waiter included). Initiative therefore orders stacks only within their own army — a Morale roll is the only way to act ahead of the alternation. Each turn is one action: move (arriving ends the turn), melee attack (walking in first if needed), shoot, cast, Hourglass, Luck Shield or skip.",
            ].join("\n\n"),
            textRu: [
                "В начале каждого круга — после Армагеддона, сужения и бросков морали — весь порядок фиксируется:",
                bullet([
                    "Сначала ходят отряды, которым выпала высокая мораль, от большей инициативы к меньшей.",
                    "Затем армии ходят по очереди по одному отряду; каждая отправляет свой отряд с наибольшей инициативой из ещё не ходивших, а при равной инициативе порядок случаен. Когда у одной армии не остаётся отрядов, отряды другой ходят подряд.",
                    "Затем отряды, которым выпал упадок духа.",
                    "Последними — отложившие ход ожиданием, в том порядке, в каком они ждали.",
                ]),
                "В первом круге начинает армия с более высокой средней моралью (затем — с большей максимальной инициативой, затем — жребий). В каждом круге отряды с высокой моралью ходят первыми, а очерёдность затем начинается с армии, противоположной последнему из них; без высокой морали круг начинается с армии, противоположной отряду, который ходил последним в прошлом круге (включая отряд с упадком духа или отложивший ход). Поэтому инициатива упорядочивает отряды только внутри своей армии — высокая мораль единственный способ походить раньше очереди. Каждый ход — одно действие: перемещение (прибытие завершает ход), ближняя атака (с подходом, если нужно), выстрел, заклинание, ожидание, «Щит удачи» или пропуск.",
            ].join("\n\n"),
            keywords: ["turn order", "initiative", "queue", "first", "порядок ходов", "инициатива", "очередь"],
            rule: "rule-mechanics",
        },
        {
            name: "Retaliation",
            nameRu: "Ответный удар",
            aliases: [
                "response",
                "counterattack",
                "counter-shot",
                "hit back",
                "hits back",
                "strike back",
                "strikes back",
                "ответ",
                "контратака",
                "бьёт в ответ",
                "ответка",
            ],
            summary:
                "A stack answers one attack per lap; the answer is computed before your blow lands, so even a stack you are about to destroy strikes back at full strength.",
            summaryRu:
                "Отряд отвечает на одну атаку за круг; ответ считается до вашего удара, поэтому даже отряд, который вы вот-вот уничтожите, отвечает в полную силу.",
            text: [
                "A stack answers an attack once per lap (One in the Field: every melee attack). The answer is spent even if it misses, and it resets every lap.",
                bullet([
                    "Timing: both hits are computed from the stacks as they stand, and the retaliation is applied first — you can't weaken a counterattack by hitting harder. The exception is an Area Throw, Large Caliber or Chakram shot: its whole volley, the target included, lands first, and only the survivors shoot back.",
                    "A melee blow goes unanswered when the defender is Stunned, Blinded or Frozen, has No Melee, is Aggr-locked onto another stack, is barred from this attacker by Terrifying Gaze, or is under Cowardice facing a stack with more total health. Shadow Touch and Lightning Spin attacks are never answered while the attacker isn't Broken. Size doesn't matter.",
                    "A shooter retaliating in melee deals half damage unless it has Handyman.",
                    "A shot is answered only by a shooter that could shoot right now: arrows left, no enemy touching it, no Range Null Field or Rangebane. Through Shot units never answer. The counter-shot flies back along its line, hits the first enemy stack on it, has its own falloff and Smoke, and costs an arrow; splash from Area Throw, Large Caliber and Chakram lands before it, and a shooter the splash wipes out doesn't answer.",
                    "Never answered: spells, Through Shot volleys, an Area Throw aimed at an empty cell.",
                ]),
                "What avoids a counterattack: no-response attackers, spells, splash, or hitting a defender that already answered this lap — which is why a cheap first hit can soak the answer before your main attacker goes in.",
            ].join("\n\n"),
            textRu: [
                "Отряд отвечает на атаку один раз за круг (с «И один в поле воин» — на каждую атаку в ближнем бою). Ответ тратится даже при промахе и восстанавливается каждый круг.",
                bullet([
                    "Время: оба удара считаются по отрядам в текущем состоянии, и ответ наносится первым — ослабить контратаку более сильным ударом нельзя. Исключение — «Бросок по площади», «Крупный калибр» и «Чакрам»: весь залп, включая цель, приходится первым, и отвечают выстрелом только выжившие.",
                    "Удар в ближнем бою остаётся без ответа, если защитник оглушён, ослеплён или заморожен, у него способность «Без ближнего боя», он под «Агром» привязан к другому отряду, «Устрашающий взгляд» запрещает ему бить этого атакующего или он под «Трусостью» против отряда с большим суммарным здоровьем. На атаки с «Касанием тени» и «Молниеносным вихрем» не отвечают, пока атакующий не под «Разломом». Размер значения не имеет.",
                    "Стрелок, отвечающий в ближнем бою, наносит половину урона, если у него нет «Мастера на все руки».",
                    "На выстрел отвечает только стрелок, который мог бы выстрелить прямо сейчас: есть стрелы, рядом нет врага, нет «Подавления стрельбы» и «Погибели стрелков». Отряды со «Сквозным выстрелом» не отвечают никогда. Ответный выстрел летит обратно по линии, попадает в первый вражеский отряд на ней, имеет свой штраф дальности и «Дым» и тратит стрелу; урон по площади от «Броска по площади», «Крупного калибра» и «Чакрама» наносится раньше него, и стрелок, уничтоженный этим уроном, не отвечает.",
                    "Без ответа всегда: заклинания, залпы «Сквозного выстрела», «Бросок по площади» по пустой клетке.",
                ]),
                "Избежать контратаки помогают атакующие без ответа, заклинания, удары по площади или удар по защитнику, который уже ответил в этом круге, — поэтому дешёвый первый удар может забрать ответ до того, как пойдёт главный атакующий.",
            ].join("\n\n"),
            keywords: ["retaliation", "response", "counter", "answer", "ответ", "ответный удар", "контратака"],
            rule: "rule-mechanics",
        },
        {
            name: "Ranged attacks and range falloff",
            nameRu: "Дальние атаки и штраф дальности",
            aliases: ["range penalty", "shooting", "штраф за дальность", "стрельба"],
            summary:
                "Shooting needs arrows and no enemy touching the shooter; damage halves per band of shot distance (÷2, ÷4, at most ÷8), and Smoke doubles the divisor.",
            summaryRu:
                "Для выстрела нужны стрелы и ни одного врага вплотную; урон делится на 2 за каждую полосу дальности (÷2, ÷4, максимум ÷8), а «Дым» удваивает делитель.",
            text: bullet([
                "To shoot, a stack needs arrows, no enemy stack in any cell touching it (diagonals count), and no Range Null Field or Rangebane. Shots never move the shooter: moving ends the turn, so a shooter acts from where it stands.",
                "The arrow flies to a visible edge of the target. Your own stacks never block it, the first enemy stack on the line takes it, and structures (barrels, the mountain) stop it. Large Caliber and Area Throw fly over structures; Double Shot's two projectiles clear up to two barrels for one arrow.",
                "Falloff counts whole cells in king moves (diagonals count 1) from the shooter's body; one band is the unit's shot distance rounded down. Within 1 band: full damage; 2 bands: ÷2; 3 bands: ÷4; farther: ÷8.",
                "A shot that has crossed a Smoke cell has its divisor doubled (at most ÷8) for every target after it, Sniper shots included. The Sniper ability otherwise ignores distance entirely.",
                "Area Throw, Large Caliber and Chakram apply the target's distance divisor to every unit they catch; a Through Shot gives each pierced unit its own distance and Smoke divisor. Large Caliber and Chakram damage also scales with stack power on every unit hit, the target included (a split stack at stack power 3 deals 60%), while Area Throw and Through Shot keep full power at any stack size.",
                "The Sniper augment (+20/40/70% shot distance) and Guiding Winds (up to +35%) widen the bands, which count whole cells (a bonus helps once it adds a full cell); neither removes falloff. Farsight Quiver removes it: allied shots stay 1/1 at any distance, and a shot through Smoke is still 1/2. A shooter hitting in melee deals half damage unless it has Handyman.",
            ]),
            textRu: bullet([
                "Для выстрела отряду нужны стрелы, ни одного вражеского отряда в соседних клетках (диагонали считаются) и отсутствие «Подавления стрельбы» и «Погибели стрелков». Выстрел не двигает стрелка: перемещение завершает ход, поэтому стрелок действует с того места, где стоит.",
                "Стрела летит к видимому краю цели. Ваши отряды её не блокируют, первый вражеский отряд на линии принимает её на себя, а постройки (бочки, гора) останавливают. «Крупный калибр» и «Бросок по площади» летят поверх построек; два снаряда «Двойного выстрела» сносят до двух бочек за одну стрелу.",
                "Штраф считается в целых клетках ходом короля (диагональ = 1) от тела стрелка; одна полоса — дальность выстрела отряда, округлённая вниз. В пределах 1 полосы — полный урон; 2 полосы — ÷2; 3 полосы — ÷4; дальше — ÷8.",
                "У выстрела, прошедшего через клетку с «Дымом», делитель удваивается (максимум ÷8) для всех целей после неё, и у «Снайпера» тоже. В остальном способность «Снайпер» полностью игнорирует расстояние.",
                "«Бросок по площади», «Крупный калибр» и «Чакрам» применяют делитель дальности цели ко всем задетым отрядам; «Сквозной выстрел» считает для каждого пробитого отряда свою дальность и свой «Дым». Урон «Крупного калибра» и «Чакрама» к тому же зависит от силы отряда по каждому задетому, включая цель (разделённый отряд с силой 3 наносит 60%), а «Бросок по площади» и «Сквозной выстрел» бьют в полную силу при любой численности отряда.",
                "«Усиление стрельбы» (+20/40/70% дальности) и «Попутный ветер» (до +35%) расширяют полосы, которые считаются целыми клетками (бонус помогает, когда добавляет полную клетку); штраф не отменяет ни один из них. «Колчан дальнозоркости» снимает его: союзные выстрелы остаются 1/1 на любой дальности, а выстрел сквозь «Дым» — 1/2. Стрелок в ближнем бою наносит половину урона, если у него нет «Мастера на все руки».",
            ]),
            keywords: [
                "ranged",
                "range",
                "falloff",
                "shot distance",
                "divisor",
                "smoke",
                "стрельба",
                "дальность",
                "штраф",
                "дым",
            ],
            rule: "rule-mechanics",
        },
        {
            name: "Resistances",
            nameRu: "Сопротивления",
            aliases: ["magic resistance", "status resistance", "mind resistance", "сопротивление магии"],
            summary:
                "Magic resistance cuts magic damage and resists debuff spells; status resistance lowers Stun/Freeze/Paralysis and physical splash; mind resistance lowers Mind effects.",
            summaryRu:
                "Сопротивление магии снижает магический урон и отражает отрицательные эффекты заклинаний; сопротивление статусам снижает «Оглушение», «Заморозку», «Паралич» и физический урон по площади; ментальное — эффекты Разума.",
            text: bullet([
                "Magic resistance: magic damage is multiplied by (1 − resistance); a debuff spell — and the Spit Ball, Hamstring and Vine Throw debuffs — is resisted when a d100 roll lands under it (the scroll is spent either way). Creatures start with 0 / 5 / 8–12 / 15 by level; Armor augment points add to that base directly (15 + 21 = 36), and Aegis of the Arcane, Magic Shield, Wardguard and the Warding Mane and Arcane Ward blessings then add as separate rolls: 1 − (1 − own)(1 − bonus). Armor never reduces spell damage; Fire Breath, though, is rolled like a melee hit on each unit it reaches (its armor and luck count) before magic resistance, and Chain Lightning, Fire Shield and Fireforged burns are shares of hits that armor already reduced.",
                "100% magic resistance (Enchanted Skin): immune to every spell from either side — buffs, heals and mass spells skip it — and to ability magic damage (Chain Lightning, Fire Breath, Fire Shield, Fireforged burns, Fire Wall); Spit Ball, Hamstring, Vine Throw, Rime Charm and Gravechain's Gravebound always fail on it. Rime Charm and Gravechain skip partial resistance rolls; their slows only check full immunity, and an immune target still relays Gravechain to its neighbors. Not immune to on-hit status effects (Stun, Blindness, Paralysis, Petrifying Gaze…), auras, blessings, Craft or Resurrection. Break lifts it for 2 laps.",
                `Status resistance (Amulet of Resolve, ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%): Stun, Freeze and Paralysis chances are multiplied by (1 − resistance), and so is physical area damage taken. Mechanism units count −50 here, so they take +50% from physical area attacks; Stun and Freeze are also 1.5× as likely to land on them, and Paralysis and Shatter Armor hit them 1.5× harder.`,
                `Mind resistance (Amulet of Resolve, ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%): Blindness, Aggr, Boar Saliva, Terrifying Gaze and the petrify roll of Petrifying Gaze are multiplied by (1 − resistance). Madness and Mechanism units are fully immune to Mind abilities and spells.`,
                "Elements: a unit is immune to its own element (Fire, Water, Earth, Wind) and can't be targeted by that element's spells; the opposed element (Fire↔Water, Earth↔Wind) deals it ×1.5.",
            ]),
            textRu: bullet([
                "Сопротивление магии: магический урон умножается на (1 − сопротивление); отрицательный эффект заклинания — а также отрицательные эффекты «Плевка», «Подрезания сухожилий» и «Броска лозы» — отражается, если бросок d100 меньше него (свиток тратится в любом случае). У существ оно изначально 0 / 5 / 8–12 / 15 по уровням; очки «Усиления брони» прибавляются к этой базе напрямую (15 + 21 = 36), а «Эгида тайной магии», «Магический щит», «Страж-оберег» и благословения оберегающей гривы и тайного оберега затем добавляются как отдельные броски: 1 − (1 − своё)(1 − бонус). Броня урон заклинаний не снижает; но «Огненное дыхание» считается как удар в ближнем бою по каждому задетому отряду (его броня и удача учитываются) до сопротивления магии, а «Цепная молния», «Огненный щит» и поджоги «Огнекованого меча» — доли ударов, уже сниженных бронёй.",
                "100% сопротивления магии («Зачарованная кожа»): иммунитет ко всем заклинаниям обеих сторон — положительные эффекты, лечение и массовые заклинания его пропускают — и к магическому урону способностей («Цепная молния», «Огненное дыхание», «Огненный щит», поджоги «Огнекованого меча», «Огненная стена»); «Плевок», «Подрезание сухожилий», «Бросок лозы», «Талисман инея» и «Могильные узы» от «Могильной цепи» на него никогда не действуют. «Талисман инея» и «Могильная цепь» не делают бросков частичного сопротивления: их замедления проверяют только полный иммунитет, а невосприимчивая цель всё равно передаёт «Могильную цепь» соседям. Нет иммунитета к эффектам ударов («Оглушение», «Слепота», «Паралич», «Окаменяющий взгляд»…), аурам, благословениям, «Ковке» и «Воскрешению». «Разлом» снимает этот иммунитет на 2 круга.",
                `Сопротивление статусам («Амулет решимости», ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%): шансы «Оглушения», «Заморозки» и «Паралича» умножаются на (1 − сопротивление), как и получаемый физический урон по площади. У «Механизма» здесь −50, поэтому такие отряды получают +50% от физических атак по площади; кроме того, «Оглушение» и «Заморозка» срабатывают на них в 1,5 раза чаще, а «Паралич» и «Сокрушение брони» действуют в 1,5 раза сильнее.`,
                `Сопротивление ментальным эффектам («Амулет решимости», ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%): «Слепота», «Агр», «Слюна вепря», «Устрашающий взгляд» и бросок окаменения «Окаменяющего взгляда» умножаются на (1 − сопротивление). Отряды с «Безумием» и «Механизмом» полностью неуязвимы к ментальным способностям и заклинаниям.`,
                "Стихии: отряд неуязвим к своей стихии (Огонь, Вода, Земля, Ветер) и не может быть целью её заклинаний; противоположная стихия (Огонь↔Вода, Земля↔Ветер) наносит ему ×1,5.",
            ]),
            keywords: [
                "magic resist",
                "resistance",
                "status resist",
                "mind resist",
                "element",
                "сопротивление",
                "стихия",
                "иммунитет",
            ],
            rule: "rule-unit-stats",
        },
        {
            name: "Spell damage",
            nameRu: "Урон заклинаний",
            aliases: ["how spells scale", "spell formula", "формула заклинаний"],
            summary:
                "A damage spell deals its power per creature alive in the casting stack, raised by magic-damage bonuses and morale, then cut by element and magic resistance; armor never counts.",
            summaryRu:
                "Заклинание урона наносит свою силу за каждое живое существо в отряде заклинателя, с бонусами к магическому урону и моралью, затем урон режется стихией и сопротивлением магии; броня не учитывается.",
            text: [
                "Lightning Strike, Ring of Fire, Meteor Shower, Fire Strike, Fireball and Meteorite: raw damage = floor(creatures alive in the casting stack × spell power × (1 + magic-damage bonus / 100) × morale factor). The bonus is one plain sum of the Empower augment (7/15/24), the Empower scroll (25), Sylvan Focus Blessing (3/6/9/12/15% from stack power), Mage's Ring (10) and Archmage's Ring (20); the morale factor is 1.25 on Morale and 0.8 on Dismorale.",
                "Per victim: Heavy Armor's magic multiplier first (up to ×1.5), then the element (its own element deals 0 and can't be targeted; the opposed element ×1.5), then × (1 − magic resistance). Armor and luck never count. A Water Shield absorbs a non-fire hit; fire spells pass through it without breaking it, as do Fire Breath, Fire Shield and a Fireforged burn. Spells never cause Break. Stack power only decides whether the spell can be cast.",
                "Heal (5 per Healer), Mass Heal (2.5 per Healer) and Resurrection (1.5 × the Angel stack's total health) follow the same per-creature rule; Heal and Resurrection also get the morale factor.",
            ].join("\n\n"),
            textRu: [
                "«Удар молнии», «Огненное кольцо», «Метеоритный дождь», «Огненный удар», «Огненный шар» и «Метеорит»: исходный урон = floor(живые существа в отряде заклинателя × сила заклинания × (1 + бонус к магическому урону / 100) × множитель морали). Бонус — одна простая сумма «Усиления магии» (7/15/24), свитка «Усиление чар» (25), «Благословения лесной силы» (3/6/9/12/15% от силы отряда), «Кольца мага» (10) и «Кольца архимага» (20); множитель морали — 1,25 при высокой морали и 0,8 при упадке духа.",
                "Для каждой жертвы: сначала магический множитель «Тяжёлой брони» (до ×1,5), затем стихия (своя стихия — 0 урона и нельзя выбрать целью; противоположная — ×1,5), затем × (1 − сопротивление магии). Броня и удача не учитываются никогда. «Водный щит» поглощает не огненный удар; огненные заклинания проходят сквозь него, не разрушая, как и «Огненное дыхание», «Огненный щит» и поджог «Огнекованого меча». Заклинания никогда не накладывают «Разлом». Сила отряда лишь решает, можно ли применить заклинание.",
                "«Лечение» (5 за каждого Целителя), «Массовое лечение» (2,5 за Целителя) и «Воскрешение» (1,5 × суммарного здоровья отряда Ангелов) следуют тому же правилу «за существо»; «Лечение» и «Воскрешение» получают и множитель морали.",
            ].join("\n\n"),
            keywords: [
                "spell damage",
                "spell",
                "magic damage",
                "empower",
                "урон заклинаний",
                "магический урон",
                "заклинание",
            ],
            rule: "rule-mechanics",
        },
        {
            name: "Effect durations",
            nameRu: "Длительность эффектов",
            aliases: ["how long effects last", "laps", "сколько длится эффект"],
            summary:
                "An N-lap effect covers the holder's next N turns; it counts down when the holder ends a turn, and 15 laps means the whole fight.",
            summaryRu:
                "Эффект на N кругов покрывает следующие N ходов владельца; он убывает, когда владелец заканчивает ход, а 15 кругов — это весь бой.",
            text: [
                DURATION_NOTE.en,
                "Board effects count lap changes instead: Smoke lasts up to 3 full laps (a creature that ends its move on smoked cells clears the smoke there), and Fire Wall and vines disappear at the third lap change after they were cast. Permanent changes (runes, Craft's second attack and frozen weapons, Crusade, Miner, Dulling Defense, Bitter Experience) never expire.",
                "A spell can't be cast on a stack that still carries it (the same buff or the same debuff), so recasting never refreshes or stacks a duration — only the Blacksmith's Armor and Weapon Runes stack. An active Stun, Blindness or Freeze isn't extended either.",
            ].join("\n\n"),
            textRu: [
                DURATION_NOTE.ru,
                "Эффекты на поле считают смены кругов: «Дым» держится до 3 полных кругов (существо, закончившее перемещение на клетках с дымом, рассеивает его там), а «Огненная стена» и лоза исчезают на третьей смене круга после применения. Постоянные изменения (руны, вторая атака и замороженное оружие от «Ковки», «Крестовый поход», «Рудокоп», «Притупляющая защита», «Горький опыт») не истекают никогда.",
                "Заклинание нельзя наложить на отряд, на котором оно ещё действует (тот же положительный или тот же отрицательный эффект), поэтому повторное применение никогда не обновляет и не складывает длительность — складываются только руны Кузнеца («Руна брони» и «Руна оружия»). Действующие «Оглушение», «Слепота» и «Заморозка» тоже не продлеваются.",
            ].join("\n\n"),
            keywords: ["duration", "laps", "effect", "buff", "debuff", "длительность", "круги", "эффект"],
            rule: "rule-mechanics",
        },
        {
            name: "Glossary",
            nameRu: "Словарь терминов",
            aliases: [
                "what is a stack",
                "what is a lap",
                "terms",
                "термины",
                "что такое отряд",
                "что такое стек",
                "что такое круг",
            ],
            summary:
                "Stack, creature, lap, turn, stack power, footprint, retaliation — what the game's basic words mean.",
            summaryRu:
                "Отряд, существо, круг, ход, сила отряда, размер на поле, ответ — что значат основные слова игры.",
            text: [
                "The words the rules and cards use, in the engine's sense.",
                "#### Stack\nA group of identical creatures that acts as one unit: one turn, one attack, one retaliation per lap. Damage first takes the front creature's remaining health, then kills whole creatures; attack damage grows with the creatures alive. When none are left, the stack is destroyed. Every drafted creature arrives as one stack worth 1,000 experience (200 Peasants, 2 Angels…); during placement a stack can be split into several without creating creatures.",
                "#### Creature\nOne member of a stack. A unit card's health, damage and armor are one creature's; the whole stack's health is creatures × health.",
                "#### Lap and turn\nA lap is one round in which every stack gets exactly one turn, in the order fixed at its start (Morale stacks, then the armies alternating, then Dismorale stacks, then Hourglass waiters). A turn is one stack's single action: move, melee attack, shoot, cast, wait, defend or skip. Effect durations count laps as the holder's own turns.",
                "#### Stack power\nA 1–5 rating of a stack's experience × creatures alive against the strongest stack on the board; it scales abilities and auras and gates some spells. An unsplit drafted stack usually starts at 5.",
                "#### Footprint\nThe cells a stack occupies: 1×1, 2×1 or 2×2. Bigger bodies need more room to move, to be placed and to escape narrowing.",
                "#### Retaliation\nThe answer a stack gives to an attack — once per lap, computed before the attacker's blow lands.",
            ].join("\n\n"),
            textRu: [
                "Слова, которыми пользуются правила и карточки, в том смысле, в каком их понимает движок.",
                "#### Отряд\nГруппа одинаковых существ, действующая как одно целое: один ход, одна атака, один ответ за круг. Урон сначала снимает оставшееся здоровье переднего существа, затем убивает существ целиком; урон атаки растёт с числом живых существ. Когда существ не осталось, отряд уничтожен. Каждое существо, взятое при выборе армии, приходит одним отрядом на 1000 опыта (200 Крестьян, 2 Ангела…); при расстановке отряд можно разделить на несколько, новых существ при этом не появляется.",
                "#### Существо\nОдин член отряда. Здоровье, урон и броня на карточке отряда — это значения одного существа; здоровье всего отряда — существа × здоровье.",
                "#### Круг и ход\nКруг — это раунд, в котором каждый отряд получает ровно один ход в порядке, зафиксированном в его начале (отряды с высокой моралью, затем армии по очереди, затем отряды с упадком духа, затем отложившие ход). Ход — одно действие одного отряда: перемещение, ближняя атака, выстрел, заклинание, ожидание, защита или пропуск. Длительность эффектов считается кругами в ходах самого владельца.",
                "#### Сила отряда\nОценка 1–5: опыт × живые существа отряда относительно сильнейшего отряда на поле; масштабирует способности и ауры и открывает часть заклинаний. Неразделённый отряд, взятый при выборе армии, обычно начинает с 5.",
                "#### Размер на поле\nКлетки, которые занимает отряд: 1×1, 2×1 или 2×2. Крупным телам нужно больше места, чтобы двигаться, встать при расстановке и уйти от сужения.",
                "#### Ответ\nОтветный удар отряда на атаку — один раз за круг, рассчитывается до того, как удар атакующего нанесён.",
            ].join("\n\n"),
            keywords: [
                "glossary",
                "terms",
                "stack",
                "creature",
                "lap",
                "turn",
                "footprint",
                "словарь",
                "термины",
                "стек",
                "отряд",
                "существо",
                "круг",
                "ход",
            ],
            rule: "rule-victory",
        },
        {
            name: "Counters and interactions",
            nameRu: "Контрмеры и взаимодействия",
            aliases: ["how to counter", "what beats", "counter", "как контрить", "чем контрить", "против чего"],
            summary:
                "What the engine gives you against shooters, spells, splash, crowd control, flyers, rushes and ability-heavy stacks — each answer is a mechanic described in its own entry.",
            summaryRu:
                "Что движок даёт против стрелков, заклинаний, ударов по площади, контроля, летающих, рывков и отрядов, живущих способностями, — каждый ответ описан в своей записи.",
            text: [
                "Every answer below is a mechanic described in its own entry, checked against the engine.",
                "#### Shooters\nPut any unit next to them — an enemy in a touching cell stops them shooting. Range Null Field Aura (Griffin) stops enemy shooters within 2 cells from shooting or returning fire; Smoke halves every shot that crosses it, Sniper shots included; Arrows Wingshield Blessing (Angel) gives your army +25% armor against shots at full stack (a little more with luck); Dense Flesh (Abomination) makes most shots at it cost 2 arrows; Rangebane from Spit Ball silences a shooter for a lap.",
                "#### Spells and magic damage\nMagic resistance multiplies magic damage by (1 − resistance) and resists debuff spells — Armor augment points, Magic Shield, Wardguard, Warding Mane and Arcane Ward blessings all add to it. Enchanted Skin (Black Dragon) is immune to every spell; elements are immune to their own element; Magic Mirror and Magic Reflection send a share back; a Water Shield soaks one hit; Break (Chaos's Break on Attack) stops a Broken unit casting.",
                `#### Physical splash and piercing\nArea Throw and Large Caliber punish 3×3 clumps, Through Shot and Skewer Strike lines, Lightning Spin whatever touches the Hydra; a Chakram only bounces across one or two empty cells, so a tight formation starves it. Amulet of Resolve takes ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}% off all of them; Area Throw or Large Caliber landing on an Angel with Arrows Wingshield Blessing hits the Angel alone, a Through Shot stops at it, and a Chakram can't bounce onto it; Mechanism units take +50%, so keep a Tsar Cannon out of the splash.`,
                `#### Status and Mind effects\nStun, Freeze and Paralysis: Amulet of Resolve lowers their chance by ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%; Absolving Arrow (Monk) can lift them from allies its arrows fly past. Mind abilities (Blindness, Aggr, Boar Saliva, the gazes): Amulet of Resolve lowers them by ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%. Madness and Mechanism units are immune to them and to the Mind spells (Courage, Sadness, Misfortune, Rangebane, Cowardice), which otherwise only magic resistance resists.`,
                "#### Debuff spells\nMagic resistance resists them, a Peasant's Absorb Penalties Aura can take them onto itself, Absolving Arrow lifts them, Magic Mirror may copy them back onto the caster (40%, Mass Magic Mirror 32%).",
                "#### Retaliation\nA stack answers once per lap, so a cheap first hit soaks the answer before your main attacker goes in (not against One in the Field); Shadow Touch and Lightning Spin attackers are never answered; a Stunned, Blinded or Frozen defender can't answer; spells are never answered.",
                "#### Flyers\nWeb Aura (Arachna Queen) stops enemy flyers that start their turn within 2 cells from moving; Hamstring (Dryad) grounds a flyer for 3 laps, so it walks, and takes 30% of its movement; Wind Flow (Valkyrie) takes 4 movement from every flyer on the board, both sides, while giving each of them +4 armor (flyers with 100% magic resistance are skipped).",
                "#### Fast melee rushes\nVine Throw (Trent) snares and makes vined cells cost an extra step; Quagmire from Rime Charm or Spit Ball takes 25% of movement; Gravechain spreads the separate Death debuff Gravebound (−25% movement for 3 laps; flyers it catches walk) through connected enemies, at the cost of 1 movement step to its owner's whole army; Whirlpool chains one stack for a turn; Paralysis stops movement.",
                "#### Ability-heavy stacks\nLosses lower their stack power — a share of the strongest stack on the board — and their abilities with it; Break turns all of a unit's abilities off for 2 laps; Predatory Assimilation (Arachna Queen) steals one for good.",
                "#### Waiting and stalling\nTime Denial (Nightmare) stops both armies waiting on the Hourglass; a fight where nobody closes in narrows early, and Armageddon ends every fight by lap 15.",
            ].join("\n\n"),
            textRu: [
                "Каждый ответ ниже — механика, описанная в своей записи и сверенная с движком.",
                "#### Стрелки\nПоставьте рядом с ними любой отряд — враг в соседней клетке не даёт стрелять. «Аура подавления стрельбы» (Грифон) не даёт вражеским стрелкам в радиусе 2 клеток ни стрелять, ни отвечать выстрелом; «Дым» вдвое ослабляет каждый выстрел сквозь него, даже у «Снайпера»; «Благословение крылатого щита от стрел» (Ангел) даёт вашей армии +25% брони от выстрелов при полной силе отряда (с удачей чуть больше); «Плотная плоть» (Мерзость) заставляет тратить на большинство выстрелов по ней 2 стрелы; «Погибель стрелков» от «Плевка» лишает стрелка выстрелов на круг.",
                "#### Заклинания и магический урон\nСопротивление магии умножает магический урон на (1 − сопротивление) и отражает отрицательные эффекты заклинаний — его повышают очки «Усиления брони», «Магический щит», «Страж-оберег», благословения оберегающей гривы и тайного оберега. «Зачарованная кожа» (Чёрный дракон) даёт неуязвимость ко всем заклинаниям; стихии неуязвимы к своей стихии; «Магическое зеркало» и «Отражение магии» возвращают часть урона; «Водный щит» поглощает один удар; «Разлом» (синергия Хаоса «Разлом при атаке») не даёт отряду колдовать.",
                `#### Физические удары по площади и насквозь\n«Бросок по площади» и «Крупный калибр» наказывают скопление 3×3, «Сквозной выстрел» и «Удар насквозь» — линию, «Молниеносный вихрь» — всех, кто стоит вплотную к Гидре; «Чакрам» отскакивает только через одну-две пустые клетки, поэтому плотный строй лишает его целей. «Амулет решимости» снимает ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}% со всех них; «Бросок по площади» или «Крупный калибр», попавшие в Ангела с «Благословением крылатого щита от стрел», бьют только его, «Сквозной выстрел» на нём останавливается, а «Чакрам» не может на него отскочить; «Механизм» получает +50%, поэтому держите Царь-пушку подальше от таких ударов.`,
                `#### Эффекты Статуса и Разума\n«Оглушение», «Заморозка» и «Паралич»: «Амулет решимости» снижает их шанс на ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%; «Очищающая стрела» (Монах) может снять их с союзников, мимо которых летят его стрелы. Ментальные способности («Слепота», «Агр», «Слюна вепря», взгляды): «Амулет решимости» снижает их на ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}%. У отрядов с «Безумием» и «Механизмом» иммунитет к ним и к ментальным заклинаниям («Храбрость», «Печаль», «Невезение», «Погибель стрелков», «Трусость»), которым иначе противостоит только сопротивление магии.`,
                "#### Отрицательные эффекты заклинаний\nСопротивление магии их отражает, «Аура поглощения штрафов» Крестьянина может забрать их себе, «Очищающая стрела» снимает, «Магическое зеркало» может скопировать их обратно на заклинателя (40%, «Массовое магическое зеркало» — 32%).",
                "#### Ответные удары\nОтряд отвечает раз за круг, поэтому дешёвый первый удар забирает ответ до того, как пойдёт главный атакующий, — но не против «И один в поле воин»; на атаки с «Касанием тени» и «Молниеносным вихрем» не отвечают; оглушённый, ослеплённый или замороженный защитник ответить не может; на заклинания не отвечают никогда.",
                "#### Летающие\n«Аура паутины» (Королева арахн) не даёт вражеским летающим, начавшим ход в радиусе 2 клеток, двигаться; «Подрезание сухожилий» (Дриада) на 3 круга прижимает летающего к земле, так что он ходит пешком, и отнимает 30% его передвижения; «Поток ветра» (Валькирия) отнимает 4 шага у всех летающих на поле, у обеих сторон, но даёт каждому из них +4 к броне (летающие со 100% сопротивления магии пропускаются).",
                "#### Быстрые рывки ближнего боя\n«Бросок лозы» (Трент) опутывает и делает клетки с лозой дороже на шаг; «Трясина» от «Талисмана инея» или «Плевка» отнимает 25% передвижения; «Могильная цепь» распространяет отдельный отрицательный эффект Смерти «Могильные узы» (−25% передвижения на 3 круга; пойманные летающие ходят пешком) по связанным врагам ценой 1 шага для всей армии владельца; «Водоворот» приковывает один отряд на ход; «Паралич» останавливает движение.",
                "#### Отряды, живущие способностями\nПотери снижают их силу отряда — долю от сильнейшего отряда на поле, — а с ней и способности; «Разлом» отключает все способности отряда на 2 круга; «Хищная ассимиляция» (Королева арахн) крадёт одну навсегда.",
                "#### Ожидание и затягивание\n«Отрицание времени» (Кошмар) запрещает обеим армиям откладывать ход ожиданием; бой, где никто не сближается, сужается раньше, а Армагеддон заканчивает любой бой к 15-му кругу.",
            ].join("\n\n"),
            keywords: [
                ...["counter", "counters", "beat", "against", "weakness", "protect", "protection", "stop", "slow"],
                ...["shooters", "archers", "spells", "splash", "flyers", "rush"],
                ...["контра", "контрить", "против", "слабость", "защита", "защитить", "защититься", "остановить"],
                ...["стрелки", "заклинания", "летающие", "по площади"],
            ],
            rule: "rule-mechanics",
        },
        {
            name: "Draft bans",
            nameRu: "Запреты при выборе армии",
            aliases: [
                "ban",
                "bans",
                "auto-ban",
                "autoban",
                "ban preference",
                "запрет",
                "запреты",
                "бан",
                "баны",
                "автобан",
                "забанить",
            ],
            summary: "Which creatures are banned before the draft, and how your one ranked ban preference works.",
            summaryRu:
                "Какие существа запрещаются перед выбором армии и как работает ваш единственный предпочтительный запрет в рейтинге.",
            text: bullet([
                "Before every draft the game automatically bans 6 level-1, 6 level-2, 3 level-3 and 5 level-4 creatures; bundle creatures are never auto-banned.",
                "Only Scout and Spymaster see the complete draft-ban summary above the choices as soon as their doctrine is chosen. Battle Trance has no ban strip; banned choices become unavailable only when their creature level opens. Public observers always receive only bans for levels already opened, regardless of either player's doctrine; hidden bans are omitted by the server.",
                "In the ranked lobby you can save one ban preference beforehand. It adds at most one shared extra ban per match (the same unit from both players is one ban; two different ones are settled by the match) and never replaces an auto-ban. You can't ban during the draft itself.",
                "The extra ban applies only to a draftable unit and only when at least two non-bundle choices remain at its level. If that unit lands in a generated bundle, the server regenerates the whole draft; after 25 tries the ban is skipped for that match. If the auto-bans already removed it, nothing further is banned.",
            ]),
            textRu: bullet([
                "Перед каждым выбором армии игра автоматически запрещает 6 существ 1-го уровня, 6 — 2-го, 3 — 3-го и 5 — 4-го; существ из наборов автоматические запреты не трогают.",
                "Только «Разведчик» и «Мастер шпионажа» видят полную сводку запретов над вариантами выбора сразу после выбора перка. У «Боевого транса» нет полосы запретов; запрещённые варианты недоступны лишь при открытии соответствующего уровня. Публичные наблюдатели всегда получают только запреты уже открытых уровней независимо от перков игроков; скрытые запреты сервер не отправляет.",
                "В рейтинговом лобби можно заранее сохранить один предпочтительный запрет. Он добавляет не больше одного общего дополнительного запрета на матч (одно и то же существо у обоих игроков — один запрет; из двух разных выбирает матч) и не заменяет автоматический запрет. Во время самого выбора армии запрещать нельзя.",
                "Дополнительный запрет применяется только к существу, доступному для выбора, и только если на его уровне остаются минимум два варианта вне наборов. Если это существо попало в сгенерированный набор, сервер заново генерирует весь выбор армии; после 25 попыток запрет в этом матче пропускается. Если автоматические запреты уже убрали это существо, больше никого не запрещают.",
            ]),
            keywords: ["ban", "draft", "запрет", "выбор армии", "бан", "драфт"],
            rule: "rule-draft",
        },
        {
            name: "Barrels map",
            nameRu: "Карта «Бочки»",
            aliases: ["barrel", "barrels", "бочка", "бочки", "карта с бочками"],
            summary:
                "The Barrels map: where the barrels stand, what they block, how to break them, and when the map narrows.",
            summaryRu: "Карта «Бочки»: где стоят бочки, что они блокируют, как их разбить и когда сужается поле.",
            text: bullet([
                "The ranked map — Normal, Barrels or FIRE PIT, equally likely — is fixed when the draft is created. Spymaster sees it with the starting bundle choices; Scout and Battle Trance learn it before the level-3 picks. Public observers never receive Spymaster's early map reveal. On Barrels: exactly 12 destructible barrels, placed from the match ID across the four central columns; there is no single central block.",
                "A barrel is a structure: an ordinary shot is stopped by the first barrel in its lane.",
                "Any unit can attack a barrel directly, in melee or with a shot, and a single hit destroys it. Double Shot spends up to two of its projectiles clearing barrels instead of hitting the target; Cyclops (Large Caliber) and Gargantuan (Area Throw) fly over structures and smash every barrel caught in the 3×3.",
                "The Barrels map narrows at laps 5 and 9 (Normal and FIRE PIT at 4, 7 and 10).",
            ]),
            textRu: bullet([
                "Рейтинговая карта — «Обычная», «Бочки» или «ОГНЕННАЯ ЯМА», с равными шансами — определяется при создании выбора армии. «Мастер шпионажа» видит её при выборе стартового набора, «Разведчик» и «Боевой транс» — перед выборами 3-го уровня. Публичные наблюдатели не получают раннее раскрытие карты от «Мастера шпионажа». На «Бочках» ровно 12 разрушаемых бочек, расставленных по четырём центральным колонкам по ID матча; единого блока в центре нет.",
                "Бочка — постройка: обычный выстрел останавливает первая бочка на линии.",
                "Любой отряд может атаковать бочку напрямую, в ближнем бою или выстрелом, и один удар её уничтожает. «Двойной выстрел» тратит до двух своих снарядов на расчистку бочек вместо попадания по цели; Циклоп («Крупный калибр») и Исполин («Бросок по площади») стреляют поверх построек и разбивают все бочки в зоне 3×3.",
                "Карта «Бочки» сужается на 5-м и 9-м кругах («Обычная» и «ОГНЕННАЯ ЯМА» — на 4-м, 7-м и 10-м).",
            ]),
            keywords: ["barrels", "map", "obstacle", "бочки", "карта", "препятствие"],
            rule: "rule-map",
        },
        {
            name: "Draft and placement timers",
            nameRu: "Таймеры выбора армии и расстановки",
            aliases: [
                "pick timer",
                "draft timer",
                "placement timer",
                "time to pick",
                "how long to pick",
                "таймер драфта",
                "время на пик",
                "сколько времени на пик",
                "время на расстановку",
                "таймер расстановки",
            ],
            summary:
                "How long each draft stage, Setup and Board placement last, and what happens when a clock runs out.",
            summaryRu:
                "Сколько длятся этапы выбора армии, этап усилений и расстановка на поле и что происходит, когда время вышло.",
            text: bullet([
                "Draft stages: Doctrine 30 s, Bundle 30 s, each creature pick 60 s, Tier-2 artifact 60 s. A simultaneous stage ends as soon as both players have chosen; finishing early banks nothing.",
                "When a draft clock runs out the server chooses for you and says so: Scout for the doctrine, the ranked AI's choice for a bundle, creature or artifact.",
                "After the draft, Setup (augments) lasts 60 s and Board placement 80 s. Points left unspent are spent for you; stacks still on the bench when the 80 s run out are placed automatically, and the fight starts.",
                "In the fight each army has its own lap budget and turn clock — see the Turn timer entry.",
            ]),
            textRu: bullet([
                "Этапы выбора армии: перк — 30 с, набор — 30 с, каждый выбор существа — 60 с, артефакт 2-го уровня — 60 с. Одновременный этап заканчивается, как только выбрали оба игрока; сэкономленное время не переносится.",
                "Когда время этапа выбора армии вышло, сервер выбирает за вас и сообщает об этом: перк «Разведчик», а набор, существо или артефакт — так, как выбрал бы рейтинговый ИИ.",
                "После выбора армии этап усилений длится 60 с, а расстановка на поле — 80 с. Неизрасходованные очки тратятся за вас; отряды, оставшиеся в запасе, когда 80 с истекут, расставляются автоматически, и начинается бой.",
                "В бою у каждой армии свой бюджет круга и таймер хода — см. запись «Таймер хода».",
            ]),
            keywords: ["timer", "timeout", "seconds", "таймер", "время", "секунд", "тайм-аут"],
            rule: "rule-draft",
        },
        {
            name: "Combos and anti-synergies",
            nameRu: "Комбинации и антисинергии",
            aliases: [
                "combo",
                "combos",
                "synergy between",
                "works well with",
                "goes well with",
                "best with",
                "комбо",
                "комбинации",
                "что хорошо сочетается",
                "с чем брать",
            ],
            summary:
                "Which abilities, auras, artifacts, augments, spells and synergies strengthen each other, which ones cancel out, and the numbers behind each — checked in the engine's code.",
            summaryRu:
                "Какие способности, ауры, артефакты, усиления, заклинания и синергии усиливают друг друга, какие мешают — и числа за каждым сочетанием, проверенные в коде движка.",
            text: [
                "What works together and what works against itself — mechanical interactions; current detailed ability entries take precedence over these worked examples. Numbers are at full stack power unless stated.",
                "#### Deep Wounds, luck and many attackers\nEvery melee hit by a Deep Wounds holder adds (card value ÷ 5 × stack power) + luck + Might's Abilities power synergy to the target's wounds, and every attacker holding a Deep Wounds card deals the wound total as extra percent damage. Luck counts in full, so on the smaller cards it adds more than the card: a Wolf's 6 per hit becomes 16 at +10 luck (a full-power Leprechaun's Luck Blessing adds +10 army-wide, capped at +10 total; a weakened source grants less and Misfortune sets a blessed unit to 0) and 24 with Abilities power level 2 as well (level 3 is an all-Might army, with no room for a Wolf); level-2 cards (Griffin, White Tiger, Manticore) go 13 → 23, the Behemoth's 21 → 31. A Wolf's Double Punch lays two wounds in one attack — the second punch is already priced with the wound the first one made. Wounding Charm gives every unit a level-1 card, so every melee hit adds wounds and every attacker — shooters too — cashes them in.",
                "#### Luck and auras\nSharpened Weapons Blessing and percentage auras add their carrier's luck and Might's Abilities power in full: at +10 luck and Abilities power level 2 — the most a Life carrier can have, since level 3 is an all-Might army — Sharpened Weapons Blessing (Crusader) goes 18 → 36% base attack for melee and magic allies across the whole army, War Anger (Valkyrie) 10 → 28% per enemy stack nearby, Absorb Penalties (Peasant) 50 → 68% (Guiding Winds takes luck but not the synergy; Sylvan Focus and Wolf Trail blessings use stack power only; Venom Cloud is a flat 20% plus the luck of the ally that lands the hit, so the Wyvern's own luck doesn't matter). A living, unbroken Leprechaun therefore strengthens luck-dependent effects across the army without standing next to their carriers; its bonus scales with the strongest source's stack power. It also blesses itself: its Lucky Strike goes from a 50% chance of +50% (about ×1.25 on average) to 58% for +58% with Abilities power level 2 (a Nature Leprechaun can't be in the all-Might army level 3 needs). Luck also makes the Blacksmith's Craft safe: its self-stun chance is 10% minus luck, so at +10 it never backfires and the Frozen outcome rises to 20%.",
                "#### Aura rules\nAuras of the same name never stack: every cell keeps the strongest source. Flat auras don't depend on stack power — Range Null Field, Web, Pegasus Might (+2), Venom Cloud (20%), and the Angelic Host and Arcane Ward blessings — so a split carrier projects them at full strength in two places (its other stack-powered abilities still drop with the split). Stack-powered ones (War Anger, Absorb Penalties, Guiding Winds, Flesh Shield; the Sylvan Focus, Wolf Trail, Tie up the Horses, Sharpened Weapons, Warding Mane and Arrows Wingshield blessings) weaken when split, so keep those carriers whole. Blessings reach the whole army without a radius; Aura Range does not change them. Might's Aura Range synergy adds 1/2/3 cells to every aura, enemy-facing ones included: a 2×2 carrier's 6×6 area grows to 10×10 — 100 of the board's 256 cells — at level 2, the most a Griffin (Life) or an Arachna Queen (Nature) can get, which turns its Range Null Field or Web into a much bigger threat (level 3's 12×12 needs an all-Might army); it also widens the White Tiger's Disguise detection area (8×8 → 12×12 at level 2), so the Tiger is visible far more often. Flesh Shield pays most on fragile allies: the share it takes is re-priced against the Abomination's 45 armor, so it saves a low-armor shooter far more than a tank.",
                `#### Locks and retaliation\nUnicorn: One in the Field answers every melee attack, not just the first each lap, and every answer rolls Blindness — 25% at full stack, 33% with Abilities power level 2 (the most a Nature Unicorn can get), 43% with +10 luck as well; a blinded attacker skips 2 turns and loses its Double Punch follow-up. Attack it with shooters, spells or Mind-immune units (Madness, Mechanism); Amulet of Resolve cuts the roll to ×${1 - A.AMULET_OF_RESOLVE_RESIST_PERCENT / 100}. Pikeman: Aggr (50% at full stack) makes the target answer only the Pikeman for a lap, so every other ally hits it unanswered, and Skewer Strike rolls the whole on-hit package on the unit behind a single-cell target too — one attack can lock two stacks; act with the Pikeman first. Stun, Blindness and Freeze don't refresh while active and different ones count down together, so a Stun on a stack that is already Blinded is wasted — spread disables across targets. A retaliation lands before a Double Punch's second punch, so a Stun rolled by the answering Squire or Orc cancels that punch and a Mantis's Paralysis cuts it by 40%. Misfortune (Wandering Mage) drops a stack's luck to −10, but a stack under a Leprechaun's Luck Blessing or Clover of Fortune ends at 0 instead.`,
                "#### Breaking armor\nDamage divides by armor, so armor cuts multiply. Piercing Spear ignores (50 + luck + Abilities power)% of whatever armor is left after Shatter Armor (Nomad, −5 per attack, stacking) and other cuts: a full-stack Centaur deals ×2 damage against armor, ×2.5 at +10 luck, ×3.57 with Abilities power level 3 as well, and its Boost Health uses the same formula (+50% → +72% health). Armor never drops below 1. Centaur armies gain more from luck and Abilities power than any other; send the Nomad in first against high-armor targets.",
                "#### Champion movement blessing\nTie up the Horses Blessing reaches every allied non-flying unit anywhere on the board, including Champion. Its base is 0.42/0.84/1.26/1.68/2.1 movement at stack power 1–5, multiplied by (1 + the Champion source's luck / 100): +10 source luck gives +2.31 at full stack. Only the strongest living, unbroken source applies; Wolf Trail is a separate movement bonus. Aura Range and Abilities power do not increase it.",
                "#### Movement is damage\nRapid Charge adds its per-cell percentage for every cell of the charge, the starting cell included: 10% per cell at full stack, 20% at +10 luck, 32% with Abilities power level 3 too (an all-Might army: Wolf Rider or Nomad; a Life Champion tops out at level 2, 28%) — walking 6 cells counts 7, so ×1.7, ×2.4 or ×3.24. Attacks only, not retaliations. Everything that lengthens the route — the Movement augment, Swift Boots (+25%, applied after the augment), Chaos Movement, Crown of Command, Wolf Trail, Tie up the Horses, Battle Roar — is a damage bonus for the Wolf Rider, Nomad and Champion, and the Champion's Crusade adds a permanent +0.5 attack and armor per cell walked (up to 50).",
                `#### Artifacts that reward a build\n- Hunter's Longbow: +1 base attack per ranged stack, added after the Sniper augment's percentage — with 5 ranged stacks an Arbalester goes 7 → 12 (+71%), a Tsar Cannon only 46 → 51 (+11%). It is an artifact for swarms of cheap shooters.\n- Farsight Quiver keeps every allied shot at full damage (1/1) at any distance; a shot through Smoke is still halved (1/2). The Arbalester already ignores falloff through Sniper, so the quiver is for the other shooters. Guiding Winds and the Sniper augment's range still widen bands only without the quiver; the augment's attack bonus always counts.\n- Tome of Amplification strengthens every numbered buff your units cast on your own side: Riot 30 → ${tomePower(30)}%, Mass Riot 25 → ${tomePower(25)}%, Magic Mirror 40 → ${tomePower(40)}%, Mass Magic Mirror 32 → ${Math.floor(tomePower(32))}%, Battle Roar +1 → +${tomePower(1)} movement per Behemoth — and Wind Flow, which then gives your own flyers +${tomePower(4)} armor but still −4 movement (enemy flyers keep ±4): cast it only once your flyers are in position.\n- Fireforged Sword adds 20% of the damage that landed as fire on melee and ranged attacks alike (${tomePower(20)}% with Tome). Area attacks burn every creature that took damage, each for its own share: a Pikeman's Skewer Strike, a Gargantuan's Area Throw, a Tsar Cannon's Through Shot, a Hydra's Lightning Spin and a Zena's Chakram. Magic-damage bonuses do not raise that share.\n- Rallying Volley Blessing (Zena) gives every allied ranged unit +2 shots once, at any distance: Tsar Cannon and Centaur 4 → 6, Orc 6 → 8. Multiple carriers do not stack it, and stack power and Aura Range do not change the bonus.\n- Pegasus Might's flat +2 attack and armor comes before the percentage bonuses, so it matters most on level-1 stacks: a Peasant's 9/7 becomes 11/9 (+22%/+29%), a Black Dragon's 48/40 barely moves.\n- Giant's Maul multiplies physical area damage on every unit hit — your own stacks in the ring of your Area Throw or Large Caliber included (a Tsar Cannon there takes ×1.4 × 1.5 = ×2.1), so keep them out of the 3×3 around your own targets.\n- Amulet of Resolve's ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}% status resistance also cuts physical area and line damage, so an enemy Giant's Maul (×1.4) nets only ×1.05 against it.`,
                "#### Augments\nThe Armor augment's magic resistance points are added to the base, and Magic Shield, Wardguard, Warding Mane and Arcane Ward then combine as separate rolls: a Frenzied Boar's 15% plus the augment's 21 points is 36%, then 68% with Magic Shield, 76% with Warding Mane and 78.4% with Arcane Ward. Might (+8/17/27% base attack) works on every unit whose selected attack isn't a shot — melee units, casters and shooters switched to melee — while Sniper helps shooters only while they shoot; an engaged shooter loses both Sniper and Hunter's Longbow, but Centaur and Zena (Handyman) keep hitting at full strength in melee and profit from Might.",
                "#### Spells\nBlessing and Battle Roar force the top damage roll, so they are worth most on units with a wide damage range — about +60% for a Scavenger, +43% for Wolf, Orc and Battle Mage, +33% for the Troll, but only +5–6% for Pikeman and Griffin; Curse hurts the wide-range units most. No spell from either side reaches a Black Dragon (Enchanted Skin) — not even your own Blessing, buffs or Wind Flow — while auras, blessings, artifacts and augments do. Its Fire Breath is built from its own attack, so it grows with attack bonuses (the Might augment, attack auras and artifacts), with luck and Abilities power, and with the magic-damage bonuses (the Empower augment, Mage's or Archmage's Ring, Sylvan Focus). Life's Supply synergy grows casters whose spells scale with creature count: at level 3 (an all-Life army) a Healer stack 40 → 47 heals 200 → 235 and Battle Mages 50 → 59 cast Fire Strike for 300 → 354; at level 2 (+12%) two other creatures can come along — Wandering Mages gain Fireball damage from additional living casters, Satyrs 40 → 44 summon 66 Wolves instead of 60; two-creature level-4 casters don't grow.",
                "#### Anti-synergies and traps\n- Life's Supply at level 3 needs six different Life creatures — an all-Life army — and then only a Monk stack passes 1,250 experience (8 → 9 Monks, 1,278). While all nine live, every enemy stack worth 1,022 experience or less — many unsplit level-1 and level-2 stacks, the Nightmare and Mantis, every exact-1,000 stack — drops to stack power 4: its stack-powered abilities lose a fifth, and whatever needs stack power 5 (Meteorite, Meteor Shower, Wind Flow) is locked. Your own stacks grow with the synergy and stay at 5, except level-4 stacks of 1–3 creatures, which don't grow. It ends when one Monk falls (1,136).\n- Morale is capped at ±20 and luck at +10. Life's Morale and Luck synergy at level 3 (+20 morale, +9 luck) means an all-Life army, whose creatures start at +4 morale and +1 luck, so a fresh stack sits at the +20 cap: Crown of Command's +8 adds nothing at first, but synergy and artifacts are re-added to the stack's own morale after every gain or loss, so the Crown keeps it at +20 through 12 points of morale loss instead of 4 (take it for that and for its movement and armor). Cursed Ward's −6 costs only 2 at first but leaves no margin, and the luck of Cursed Ward (+3) and Clover of Fortune (+10) is mostly lost to the cap. At level 2 (+13 morale) the cap already bites: Crown adds only 3/5/6/8 morale to Life/Might/Nature/Chaos creatures.\n- Madness and Mechanism units (Troglodyte, Tsar Cannon) sit at 0 morale, so morale sources do nothing for them; the Tsar Cannon also can't be healed. Break lifts both rules for 2 laps.\n- Chaos's Break on Attack is best aimed at blessing and aura carriers: a Broken carrier stops counting, so its Sharpened Weapons, Warding Mane, Arcane Ward, Arrows Wingshield or Angelic Host vanishes from the whole army unless another unbroken carrier lives, and a Broken unit projects no auras. A second Squire stack keeps Arcane Ward alive through a Break.\n- An Angel soaks area shots: a Large Caliber or Area Throw shot that lands on an unbroken Angel doesn't splash, and a Through Shot or a Chakram stops at it — shoot the Angel's neighbours instead, or Break it first.",
                "#### Summons and synergy level\nThe synergy level is set at fight start; a summon that brings a creature the army didn't have — an Arachna Spider from an Infest kill, Wolves from Summon Wolves without a drafted Wolf — can lift Nature from 5 to 6 different creatures (level 2 → 3) mid-fight, and the level falls back once those summons are gone. It matters when the match drew Nature's Flying Armor variant (24% → 35% armor for every flyer).",
            ].join("\n\n"),
            textRu: [
                "Что работает вместе и что само себе мешает — механические взаимодействия; действующие подробные описания способностей имеют приоритет над этими примерами. Числа даны для полной силы отряда, если не сказано иное.",
                "#### «Глубокие раны», удача и много атакующих\nКаждый удар в ближнем бою отряда с «Глубокими ранами» добавляет к ранам цели (значение карты ÷ 5 × сила отряда) + удача + синергия Мощи «Сила способностей», а каждый атакующий с картой «Глубоких ран» наносит сумму ран как дополнительный урон в процентах. Удача входит целиком, поэтому на маленьких картах она даёт больше самой карты: 6 за удар у Волка становятся 16 при удаче +10 («Благословение удачи» Лепрекона при полной силе добавляет +10 всей армии с общим пределом +10; ослабленный источник даёт меньше, а «Невезение» опускает удачу благословлённого отряда до 0) и 24 вместе с «Силой способностей» 2-го уровня (3-й уровень — это армия целиком из Мощи, где Волку нет места); карты 2-го уровня (Грифон, Белый тигр, Мантикора) — 13 → 23, у Бегемота — 21 → 31. «Двойной удар» Волка кладёт две раны за одну атаку: второй удар уже считается с раной, которую нанёс первый. «Ранящий талисман» даёт каждому отряду карту 1-го уровня: каждый удар в ближнем бою добавляет раны, а пользуется ими каждый атакующий — и стрелки тоже.",
                "#### Удача и ауры\n«Благословение заточенного оружия» и процентные ауры прибавляют удачу своего носителя и синергию «Сила способностей» целиком: при удаче +10 и «Силе способностей» 2-го уровня — больше носителю из Жизни не получить, ведь 3-й уровень — это армия целиком из Мощи, — «Благословение заточенного оружия» (Крестоносец) растёт с 18 до 36% базовой атаки союзников ближнего боя и магии во всей армии, «Боевой гнев» (Валькирия) — с 10 до 28% за каждый вражеский отряд рядом, «Поглощение штрафов» (Крестьянин) — с 50 до 68% («Попутный ветер» берёт удачу, но не синергию; благословения лесной силы и волчьей тропы зависят только от силы отряда; «Ядовитое облако» — это ровно 20% плюс удача союзника, наносящего удар, так что удача самой Виверны не важна). Поэтому живой Лепрекон без «Разлома» усиливает эффекты от удачи всей армии без соседства с их носителями; бонус зависит от силы сильнейшего источника. Благословение действует и на самого Лепрекона: его «Удачный удар» идёт от 50% шанса на +50% (в среднем около ×1,25) до 58% на +58% с «Силой способностей» 2-го уровня (Лепрекон из Природы не попадёт в армию целиком из Мощи, которой требует 3-й уровень). Удача делает безопасной и «Ковку» Кузнеца: шанс оглушить себя — 10% минус удача, так что при +10 она не срабатывает против вас, а шанс замороженного оружия растёт до 20%.",
                "#### Правила аур\nАуры с одинаковым названием не складываются: каждая клетка берёт сильнейший источник. Плоские ауры не зависят от силы отряда — «Подавление стрельбы», «Паутина», «Мощь пегаса» (+2), «Ядовитое облако» (20%), благословения ангельского воинства и тайного оберега, — поэтому разделённый носитель даёт их в полную силу в двух местах (остальные его способности, зависящие от силы отряда, после разделения слабеют). Ауры, зависящие от силы отряда («Боевой гнев», «Поглощение штрафов», «Попутный ветер», «Щит из плоти»; благословения лесной силы, волчьей тропы, «Запрягай коней», заточенного оружия, оберегающей гривы и крылатого щита от стрел), при разделении слабеют — таких носителей держите целыми. Благословения действуют на всю армию без радиуса; «Радиус аур» на них не влияет. Синергия Мощи «Радиус аур» добавляет 1/2/3 клетки каждой ауре, в том числе направленной на врага: зона носителя 2×2 растёт с 6×6 до 10×10 — 100 из 256 клеток поля — на 2-м уровне, а больше Грифону (Жизнь) или Королеве арахн (Природа) не получить, и их «Подавление стрельбы» или «Паутина» становятся куда опаснее (12×12 на 3-м уровне требует армии целиком из Мощи); заодно растёт зона обнаружения «Маскировки» Белого тигра (8×8 → 12×12 на 2-м уровне), и тигр куда чаще виден. «Щит из плоти» выгоднее всего на хрупких союзниках: забранная доля пересчитывается против брони Мерзости (45), поэтому стрелка с низкой бронёй он спасает куда сильнее, чем танка.",
                `#### Контроль и ответы\nЕдинорог: «И один в поле воин» отвечает на каждую атаку в ближнем бою, а не только на первую за круг, и каждый ответ бросает «Слепоту» — 25% при полной силе, 33% с «Силой способностей» 2-го уровня (больше Единорогу из Природы не получить), 43% ещё и с удачей +10; ослеплённый атакующий пропускает 2 хода и теряет второй удар «Двойного удара». Бейте его стрелками, заклинаниями или отрядами с иммунитетом к Разуму («Безумие», «Механизм»); «Амулет решимости» умножает шанс на ${(1 - A.AMULET_OF_RESOLVE_RESIST_PERCENT / 100).toLocaleString("ru-RU")}. Копейщик: «Агр» (50% при полной силе) заставляет цель отвечать на круг только ему, поэтому все остальные союзники бьют её без ответа, а «Удар насквозь» бросает весь набор эффектов удара и по отряду позади цели размером в одну клетку — одна атака может связать два отряда; ходите Копейщиком первым. «Оглушение», «Слепота» и «Заморозка» не обновляются, пока действуют, а разные эффекты убывают одновременно, поэтому «Оглушение» на уже ослеплённом отряде пропадает зря — распределяйте контроль по разным целям. Ответ наносится до второго удара «Двойного удара», поэтому «Оглушение» от отвечающего Оруженосца или Орка отменяет этот удар, а «Паралич» от Богомола ослабляет его на 40%. «Невезение» (Странствующий маг) опускает удачу отряда до −10, но отряд под «Благословением удачи» Лепрекона или с «Клевером удачи» получает 0.`,
                "#### Пробитие брони\nУрон делится на броню, поэтому снижения брони перемножаются. «Пробивающее копьё» игнорирует (50 + удача + «Сила способностей»)% брони, оставшейся после «Сокрушения брони» (Кочевник, −5 за атаку, складывается) и других снижений: Кентавр при полной силе наносит ×2 урона, при удаче +10 — ×2,5, а вместе с «Силой способностей» 3-го уровня — ×3,57; его «Усиленное здоровье» считается так же (+50% → +72% здоровья). Броня не опускается ниже 1. Армии с Кентаврами получают от удачи и «Силы способностей» больше всех; против бронированных целей пускайте Кочевника первым.",
                "#### Благословение передвижения Чемпиона\nБлагословение «Запрягай коней» действует на все союзные нелетающие отряды на поле, включая Чемпиона. Бонус при силе отряда 1–5: 0,42/0,84/1,26/1,68/2,1, умноженный на (1 + удача Чемпиона-источника / 100): при удаче +10 полный отряд даёт +2,31. Действует сильнейший живой носитель без «Разлома»; «Волчья тропа» прибавляется отдельно. «Радиус аур» и «Сила способностей» этот бонус не усиливают.",
                "#### Передвижение — это урон\n«Стремительный натиск» добавляет свой процент за каждую клетку разбега, считая клетку старта: 10% за клетку при полной силе, 20% при удаче +10, 32% ещё и с «Силой способностей» 3-го уровня (армия целиком из Мощи: Наездник на волке или Кочевник; Чемпион из Жизни получает максимум 2-й уровень — 28%) — 6 пройденных клеток считаются как 7, то есть ×1,7, ×2,4 или ×3,24. Только в атаке, не в ответах. Всё, что удлиняет путь, — «Усиление передвижения», «Быстрые сапоги» (+25%, после усиления), синергия Хаоса «Передвижение», «Корона командования», «Волчья тропа», «Запрягай коней», «Боевой рёв» — это бонус к урону для Наездника на волке, Кочевника и Чемпиона, а «Крестовый поход» Чемпиона навсегда добавляет +0,5 к атаке и броне за каждую пройденную клетку (до 50).",
                `#### Артефакты под сборку\n- «Длинный лук охотника»: +1 к базовой атаке за каждый отряд стрелков, прибавляется после процента «Усиления стрельбы» — при 5 отрядах стрелков Арбалетчик растёт с 7 до 12 (+71%), а Царь-пушка — лишь с 46 до 51 (+11%). Это артефакт для стай дешёвых стрелков.\n- «Колчан дальнозоркости» оставляет каждый союзный выстрел полным (1/1) на любой дальности; выстрел сквозь «Дым» по-прежнему вполовину (1/2). Арбалетчик и так не знает штрафа благодаря «Снайперу», поэтому колчан нужен остальным стрелкам. «Попутный ветер» и дальность «Усиления стрельбы» расширяют полосы только без колчана; бонус к атаке от этого усиления действует всегда.\n- «Том усиления» усиливает каждый числовой положительный эффект, который ваши отряды накладывают на свою сторону: «Буйство» 30 → ${tomePower(30).toLocaleString("ru-RU")}%, «Массовое буйство» 25 → ${tomePower(25).toLocaleString("ru-RU")}%, «Магическое зеркало» 40 → ${tomePower(40)}%, «Массовое магическое зеркало» 32 → ${Math.floor(tomePower(32))}%, «Боевой рёв» +1 → +${tomePower(1).toLocaleString("ru-RU")} к передвижению за каждого Бегемота — и «Поток ветра», который тогда даёт вашим летающим +${tomePower(4).toLocaleString("ru-RU")} к броне, но по-прежнему −4 к передвижению (вражеские остаются при ±4): применяйте его, только когда ваши летающие уже на месте.\n- «Огнекованый меч» добавляет 20% нанесённого урона огнём и в ближнем, и в дальнем бою (${tomePower(20)}% с «Томом усиления»). Удар по площади поджигает каждое задетое существо на его собственную долю: «Удар насквозь» Копейщика, «Бросок по площади» Исполина, «Сквозной выстрел» Царь-пушки, «Молниеносный вихрь» Гидры и «Чакрам» Зены. Бонусы к магическому урону эту долю не повышают.\n- «Благословение слаженного залпа» (Зена) один раз даёт всем стрелкам своей армии +2 выстрела на любом расстоянии: Царь-пушка и Кентавр 4 → 6, Орк 6 → 8. Несколько носителей не складывают бонус; сила отряда и синергия «Радиус аур» его не меняют.\n- Плоские +2 к атаке и броне от «Мощи пегаса» прибавляются до процентных бонусов, поэтому важнее всего на отрядах 1-го уровня: 9/7 у Крестьянина становятся 11/9 (+22%/+29%), а 48/40 у Чёрного дракона почти не меняются.\n- «Молот великана» умножает физический урон по площади по каждому поражённому — включая ваши отряды в кольце вашего «Броска по площади» или «Крупного калибра» (Царь-пушка там получает ×1,4 × 1,5 = ×2,1), поэтому держите их вне 3×3 вокруг своих целей.\n- ${A.AMULET_OF_RESOLVE_RESIST_PERCENT}% сопротивления статусам от «Амулета решимости» режут и физический урон по площади и по линии, поэтому вражеский «Молот великана» (×1,4) даёт против него лишь ×1,05.`,
                "#### Усиления\nОчки сопротивления магии от «Усиления брони» прибавляются к базе, а «Магический щит», «Страж-оберег» и благословения оберегающей гривы и тайного оберега затем складываются как отдельные броски: 15% у Бешеного вепря плюс 21 очко усиления — это 36%, затем 68% с «Магическим щитом», 76% с «Благословением оберегающей гривы» и 78,4% с «Благословением тайного оберега». «Усиление мощи» (+8/17/27% к базовой атаке) действует на каждый отряд, чья выбранная атака — не выстрел: отряды ближнего боя, заклинателей и стрелков, переключённых в ближний бой, — а «Усиление стрельбы» помогает стрелкам, только пока они стреляют; связанный боем стрелок теряет и «Усиление стрельбы», и «Длинный лук охотника», но Кентавр и Зена («Мастер на все руки») бьют в ближнем бою в полную силу и получают пользу от «Усиления мощи».",
                "#### Заклинания\n«Благословение» и «Боевой рёв» заставляют выпасть максимальный урон, поэтому они ценнее всего на отрядах с широким разбросом урона — около +60% у Падальщика, +43% у Волка, Орка и Боевого мага, +33% у Тролля и всего +5–6% у Копейщика и Грифона; «Проклятие» сильнее всего бьёт по отрядам с широким разбросом. Ни одно заклинание обеих сторон не действует на Чёрного дракона («Зачарованная кожа») — даже ваши «Благословение», положительные эффекты и «Поток ветра», — а ауры, благословения, артефакты и усиления действуют. Его «Огненное дыхание» строится из его собственной атаки, поэтому растёт от бонусов к атаке («Усиление мощи», ауры и артефакты атаки), от удачи и «Силы способностей», а также от бонусов к магическому урону («Усиление магии», «Кольцо мага» или «Кольцо архимага», «Благословение лесной силы»). Синергия Жизни «Запас» растит заклинателей, чьи заклинания зависят от числа существ: на 3-м уровне (армия целиком из Жизни) отряд Целителей 40 → 47 лечит на 200 → 235, а Боевые маги 50 → 59 бьют «Огненным ударом» на 300 → 354; на 2-м уровне (+12%) в армии есть место двум другим существам — дополнительные живые Странствующие маги увеличивают урон «Огненного шара», Сатиры 40 → 44 призывают 66 Волков вместо 60; заклинатели 4-го уровня из двух существ не растут.",
                "#### Антисинергии и ловушки\n- Синергии Жизни «Запас» 3-го уровня нужны шесть разных существ Жизни — армия целиком из Жизни, — и тогда 1250 опыта превышает только отряд Монахов (8 → 9 Монахов, 1278). Пока живы все девять, каждый вражеский отряд на 1022 опыта и меньше — многие неразделённые отряды 1-го и 2-го уровней, Кошмар и Богомол, каждый отряд ровно на 1000 — опускается до силы 4: способности, зависящие от силы отряда, теряют пятую часть, а то, что требует силы 5 («Метеорит», «Метеоритный дождь», «Поток ветра»), недоступно. Ваши отряды растут вместе с синергией и остаются при 5, кроме отрядов 4-го уровня из 1–3 существ, которые не растут. Всё кончается, когда погибает один Монах (1136).\n- Мораль ограничена ±20, а удача — +10. Синергия Жизни «Мораль и удача» 3-го уровня (+20 морали, +9 удачи) означает армию целиком из Жизни, чьи существа начинают с +4 морали и +1 удачи, так что свежий отряд сразу упирается в предел +20: +8 морали от «Короны командования» поначалу ничего не добавляют, но синергия и артефакты заново прибавляются к собственной морали отряда после каждого изменения, поэтому корона держит его на +20 при потере до 12 очков морали вместо 4 (берите её ради этого, а также ради передвижения и брони). −6 от «Проклятого оберега» поначалу стоят лишь 2 морали, но не оставляют запаса, а удача оберега (+3) и «Клевера удачи» (+10) в основном срезается пределом. На 2-м уровне (+13 морали) предел уже мешает: корона добавляет существам Жизни, Мощи, Природы и Хаоса лишь 3/5/6/8 морали.\n- Отряды с «Безумием» и «Механизмом» (Троглодит, Царь-пушка) всегда при морали 0, так что источники морали им ничего не дают; Царь-пушку к тому же нельзя лечить. «Разлом» снимает оба правила на 2 круга.\n- «Разлом при атаке» Хаоса лучше всего направлять на носителей благословений и аур: носитель под «Разломом» перестаёт учитываться, и его благословение заточенного оружия, оберегающей гривы, тайного оберега, крылатого щита от стрел или ангельского воинства пропадает у всей армии, если нет другого живого носителя без «Разлома», а отряд под «Разломом» не даёт аур. Второй отряд Оруженосцев сохраняет «Благословение тайного оберега» при «Разломе».\n- Ангел гасит выстрелы по площади: выстрел «Крупного калибра» или «Броска по площади», попавший в Ангела без «Разлома», не задевает соседей, а «Сквозной выстрел» и «Чакрам» на нём останавливаются — стреляйте по соседям Ангела или сначала наложите на него «Разлом».",
                "#### Призывы и уровень синергии\nУровень синергии задаётся в начале боя; призыв существа, которого в армии не было, — Паука-арахны после убийства через «Заражение», Волков от «Призыва волков» без своих Волков из выбора армии, — может поднять Природу с 5 до 6 разных существ (с уровня 2 до 3) прямо в бою, а когда призванных не станет, уровень вернётся. Это важно, если в матче выпал вариант синергии Природы «Броня летающих» (24% → 35% брони каждому летающему).",
            ].join("\n\n"),
            keywords: [
                "combo",
                "combination",
                "synergy",
                "anti-synergy",
                "trap",
                "комбо",
                "сочетание",
                "синергия",
                "антисинергия",
                "ловушка",
            ],
            rule: "rule-mechanics",
        },
        {
            name: "Waiting and defending",
            nameRu: "Ожидание и защита",
            aliases: ["Hourglass", "Luck Shield", "wait", "defend", "ждать", "ожидание", "щит удачи", "защита"],
            summary:
                "Hourglass: act again at the very end of the lap for −3 morale, once per lap. Luck Shield: luck +3 for the lap, −2 morale, ends the turn.",
            summaryRu:
                "Ожидание: походить снова в самом конце круга за −3 морали, раз за круг. «Щит удачи»: удача +3 на круг, −2 морали, ход заканчивается.",
            text: bullet([
                `Hourglass (wait): the stack gives up its place and acts again at the very end of the lap, after the Dismorale stacks; several waiters keep their order. It costs ${MORALE_CHANGE_FOR_CLOCK} morale, works once per lap, isn't available to your last stack still to act, and nobody on either side can wait while a stack with Time Denial is alive. Time spent before waiting isn't charged to your turn clock.`,
                `Luck Shield (defend): replaces this lap's luck roll with +${LUCK_CHANGE_FOR_SHIELD} (never above +10), costs ${MORALE_CHANGE_FOR_SHIELD} morale and ends the turn. Misfortune blocks the bonus.`,
                `Skip: ending the turn without acting — or losing it to a timeout passed as a skip — costs ${MORALE_CHANGE_FOR_SKIP} morale; ending after a move or another action costs nothing.`,
            ]),
            textRu: bullet([
                `Ожидание (песочные часы): отряд уступает своё место и ходит снова в самом конце круга, после отрядов с упадком духа; несколько ожидающих сохраняют порядок. Стоит ${MORALE_CHANGE_FOR_CLOCK} морали, доступно раз за круг, недоступно вашему последнему ещё не ходившему отряду, и никто из обеих армий не может ждать, пока жив отряд с «Отрицанием времени». Время, потраченное до ожидания, не списывается с вашего таймера.`,
                `«Щит удачи» (защита): заменяет бросок удачи этого круга на +${LUCK_CHANGE_FOR_SHIELD} (не выше +10), стоит ${MORALE_CHANGE_FOR_SHIELD} морали и завершает ход. «Невезение» блокирует бонус.`,
                `Пропуск: завершить ход без действия — или потерять его из-за тайм-аута, переданного как пропуск, — стоит ${MORALE_CHANGE_FOR_SKIP} морали; завершение после перемещения или другого действия ничего не стоит.`,
            ]),
            keywords: ["hourglass", "wait", "luck shield", "defend", "skip", "ожидание", "защита", "пропуск"],
            rule: "rule-mechanics",
        },
        {
            name: "Map narrowing and Armageddon",
            nameRu: "Сужение карты и Армагеддон",
            summary: `Rings of holes close in at laps ${normalRings.join(", ")} (${barrelRings.join(" and ")} on Barrels), sooner if nobody engages; Armageddon waves at laps ${NUMBER_OF_LAPS_FIRST_ARMAGEDDON}–${lastWave} end every fight by lap ${lastWave}.`,
            summaryRu: `Кольца провалов сжимают поле на ${normalRings.join(", ")}-м кругах (на «Бочках» — на ${barrelRings.join(" и ")}-м), раньше, если никто не сближается; волны Армагеддона на ${NUMBER_OF_LAPS_FIRST_ARMAGEDDON}–${lastWave}-м кругах заканчивают любой бой к ${lastWave}-му кругу.`,
            text: bullet([
                `On schedule, the outer ring of cells turns into holes at the start of laps ${normalRings.join(", ")} on Normal and FIRE PIT, and ${barrelRings.join(" and ")} on Barrels; nothing narrows after lap ${NUMBER_OF_LAPS_TILL_STOP_NARROWING}, and there are never more than ${MAX_HOLE_LAYERS} rings.`,
                "If no stack of either army ends a lap closer to its nearest enemy, the next ring comes one lap early; if no damage was dealt that lap either, one extra ring is added for the rest of the fight (not on a scheduled narrowing lap). Every scheduled narrowing lap and every lap in which no stack got closer also turns morale into movement: +0.05 steps per point of morale for the rest of the fight.",
                "A stack on a vanishing cell is pushed inward, sliding to the nearest free spot; with no room it is destroyed (no self-resurrection). FIRE PIT's lava dries into normal ground at the start of lap 10 (earlier after extra rings).",
                `Armageddon hits every stack of both armies at the start of laps ${NUMBER_OF_LAPS_FIRST_ARMAGEDDON}–${lastWave}, ignoring armor, luck and magic resistance (a Water Shield absorbs one wave). Counting every creature the stack started with, alive or dead: wave 1 deals 25% of their health (at least ${MIN_ARMAGEDDON_DAMAGE_FIRST_WAVE}), waves 2, 3 and 4 kill 50%, 75% and 100% of those creatures, rounded up to whole creatures — so a one-creature stack loses its only creature to wave 2.`,
                `The first three waves add up to 150%, so a stack that faces them all dies to wave 3 unless Resurrection returned creatures (a Water Shield alone can't save it: it only ever takes wave 1, and waves 2 and 3 together are 125%); wave 4 destroys everything left, so a fight still running at lap ${lastWave} is a draw. Armies that lose their last stacks to the same wave draw. Waves 2–4 remove whole creatures (that share of the starting count, rounded up — a lone Black Dragon loses its one creature, all 300 health, to wave 2), so one-creature stacks (Black Dragon, Abomination, any one-creature split) and any stack at three-quarters of its starting health or less already die to wave 2.`,
            ]),
            textRu: bullet([
                `По расписанию внешнее кольцо клеток превращается в провалы в начале ${normalRings.join(", ")}-го кругов на «Обычной» и «ОГНЕННОЙ ЯМЕ» и ${barrelRings.join(" и ")}-го на «Бочках»; после ${NUMBER_OF_LAPS_TILL_STOP_NARROWING}-го круга сужения нет, и колец не бывает больше ${MAX_HOLE_LAYERS}.`,
                "Если ни один отряд обеих армий не закончил круг ближе к ближайшему врагу, следующее кольцо приходит на круг раньше; если за этот круг не было и урона, добавляется ещё одно кольцо до конца боя (не на круге планового сужения). Каждый круг планового сужения и каждый круг, когда ни один отряд не стал ближе, ещё и превращает мораль в передвижение: +0,05 шага за очко морали до конца боя.",
                "Отряд на исчезающей клетке выталкивается внутрь, сдвигаясь к ближайшему свободному месту; без места он уничтожается (без самовоскрешения). Лава «ОГНЕННОЙ ЯМЫ» высыхает в обычную землю в начале 10-го круга (раньше при лишних кольцах).",
                `Армагеддон бьёт по каждому отряду обеих армий в начале ${NUMBER_OF_LAPS_FIRST_ARMAGEDDON}–${lastWave}-го кругов без учёта брони, удачи и сопротивления магии («Водный щит» поглощает одну волну). Если считать всех существ, с которыми отряд начинал, живых и погибших: первая волна наносит 25% их здоровья (не меньше ${MIN_ARMAGEDDON_DAMAGE_FIRST_WAVE}), вторая, третья и четвёртая убивают 50%, 75% и 100% этих существ, с округлением вверх до целых — поэтому отряд из одного существа теряет его во второй волне.`,
                `Первые три волны вместе — это 150%, поэтому отряд, встретивший их все, гибнет от третьей, если «Воскрешение» не вернуло существ (один «Водный щит» его не спасёт: он принимает только первую волну, а вторая и третья вместе — уже 125%); четвёртая уничтожает всех оставшихся, так что бой, доживший до ${lastWave}-го круга, — ничья. Армии, потерявшие последние отряды от одной волны, играют вничью. Волны 2–4 убирают существ целиком (эту долю начального числа, с округлением вверх — одиночный Чёрный дракон теряет своё единственное существо, все 300 здоровья, во второй волне), поэтому отряды из одного существа (Чёрный дракон, Мерзость, любая одиночная часть разделения) и любой отряд с тремя четвертями начального здоровья или меньше гибнут уже от второй волны.`,
            ]),
            // "How long does a match last?" — narrowing and Armageddon are what end a match that nobody ends,
            // and nobody asks for it by its name.
            aliases: ["match length", "how long a match lasts", "длительность матча", "сколько длится матч"],
            keywords: [
                "map",
                "narrowing",
                "armageddon",
                "laps",
                "holes",
                "match length",
                "duration",
                "long",
                "draw",
                "карта",
                "сужение",
                "армагеддон",
                "круги",
                "длительность",
                "длится",
                "конец матча",
                "ничья",
            ],
            rule: "rule-map",
        },
        {
            name: "Turn timer",
            nameRu: "Таймер хода",
            summary: `Up to ${maxTurn} seconds per turn from each army's ${minutes}-minute budget per lap, always leaving ${minTurn} seconds for every stack still to act.`,
            summaryRu: `До ${maxTurn} секунд на ход из ${minutes}-минутного бюджета армии на круг; каждому ещё не ходившему отряду всегда остаётся ${minTurn} секунд.`,
            text: bullet([
                `Each army has ${minutes} minutes per lap. A turn lasts min(${maxTurn} s, remaining budget ÷ its living stacks still to act), always leaving ${minTurn} s for each of them — an army with 8 stacks alive gets about 30 s per turn at the start of a lap, one with 4 or fewer ${maxTurn} s. Losses lengthen the turns of the stacks left, and summoned stacks share the budget too. Time spent before an Hourglass wait isn't charged.`,
                `Once per lap you may ask for additional time on your own turn: + min(${maxTurn} s, remaining budget ÷ stacks still to act).`,
                "In ranked, letting your own turn run out while additional time is still available requests that time for you. That extension is once per lap and is not a missed turn. The next deadline, or a deadline when additional time is already used, plays Hourglass (or Luck Shield, or End Turn); later misses are played by the AI, and two misses in a row put your seat under AI control until you act again (once the ranked exit rules are enforced, an absent player's turns are only waited, defended or skipped — see Leaving a ranked match). If the AI can't act, the turn is skipped for 1 morale.",
            ]),
            textRu: bullet([
                `У каждой армии ${minutes} минуты на круг. Ход длится min(${maxTurn} с, остаток бюджета ÷ её живые отряды, которые ещё не ходили), и каждому из них всегда остаётся ${minTurn} с — армия с 8 живыми отрядами в начале круга получает около 30 с на ход, с 4 и меньше — ${maxTurn} с. Потери удлиняют ходы оставшихся отрядов, а призванные отряды тоже делят бюджет. Время до ожидания не списывается.`,
                `Раз за круг в свой ход можно попросить дополнительное время: + min(${maxTurn} с, остаток бюджета ÷ отряды, которые ещё не ходили).`,
                "В рейтинге, если ваш ход истекает, пока дополнительное время ещё доступно, сервер запрашивает его за вас. Это продление раз за круг, и оно не считается пропуском хода. Следующий тайм-аут, или тайм-аут, когда дополнительное время уже потрачено, играет ожидание (или «Щит удачи», или «Конец хода»); следующие пропуски играет ИИ, а два пропуска подряд передают ваши отряды ИИ, пока вы снова не сделаете ход (когда правила выхода из рейтинговых матчей вступят в силу, отряды отсутствующего игрока только ждут, защищаются или пропускают ход — см. «Выход из рейтингового матча»). Если ИИ не может действовать, ход пропускается за 1 мораль.",
            ]),
            keywords: ["timer", "time", "seconds", "timeout", "additional time", "таймер", "время", "таймаут"],
            rule: "rule-mechanics",
        },
        {
            name: "Army limits",
            nameRu: "Лимиты армии",
            summary: `Draft 2/2/1/1 units by level, each a 1,000-experience stack; 6–${MAX_UNITS_PER_TEAM} stacks by Placement tier (up to 12 with Nature), 5–${MAX_AUGMENT_POINTS} augment points, synergies at 2/4/6 units.`,
            summaryRu: `Выбор армии: 2/2/1/1 существа по уровням, каждое — отряд на 1000 опыта; 6–${MAX_UNITS_PER_TEAM} отрядов по уровню «Усиления расстановки» (до 12 с Природой), 5–${MAX_AUGMENT_POINTS} очков усилений, синергии при 2/4/6 существах.`,
            text: bullet([
                "Each match you draft two level-1 units, two level-2, one level-3 and one level-4 unit from a pool of 56 (14 per faction: 4/4/3/3 by level).",
                "Every drafted creature arrives as one stack worth 1,000 experience: its creature count is 1,000 ÷ its experience value, rounded up (Peasant 200, Centaur 73, Beholder 22, Monk 8, Champion 3, Angel 2, Black Dragon 1). Life's Supply synergy adds its percentage when the fight starts.",
                `The stack cap is 6, raised to 7 or ${MAX_UNITS_PER_TEAM} by the Placement augment; Nature's Board Units synergy adds another 2/3/4, for an absolute cap of 12. Splitting does not create creatures. Every resulting caster stack keeps a full, independent copy of the spellbook, including single-charge spells such as Resurrection; the original keeps all its casts too. This applies even to a one-creature Healer or mage. Lower stack power can still lock spells that require more power. Merging keeps the larger remaining count of each spell instead of adding the books together. Arrows are not split — the new stack copies the quiver and the original keeps every arrow it still has; merging does not add the two quivers together.`,
                `Doctrines pay 5, 6 or ${MAX_AUGMENT_POINTS} augment points. Armor, Might, Empower and Sniper cost 1/2/3 points for levels 1/2/3, Movement 1/2, and Placement tiers 2 and 3 cost 1 and 2 (tier 1 is free).`,
                `Faction synergies reach level 1/2/3 at ${unitsForLevel(1)}/${unitsForLevel(2)}/${unitsForLevel(3)} distinct roster units of that faction (3 still give level 1); splitting a unit into several stacks does not raise the count. Once the fight starts the level never drops as stacks die, and a summoned creature the army didn't field (the Wolf from Summon Wolves) counts as one more.`,
            ]),
            textRu: bullet([
                "За матч вы берёте два существа 1-го уровня, два — 2-го, одно — 3-го и одно — 4-го из пула в 56 существ (по 14 на фракцию: 4/4/3/3 по уровням).",
                "Каждое существо, взятое при выборе армии, приходит одним отрядом на 1000 опыта: число существ — 1000 ÷ опыт одного существа с округлением вверх (Крестьянин 200, Кентавр 73, Созерцатель 22, Монах 8, Чемпион 3, Ангел 2, Чёрный дракон 1). Синергия Жизни «Запас» добавляет свой процент в начале боя.",
                `Лимит отрядов — 6; «Усиление расстановки» поднимает его до 7 или ${MAX_UNITS_PER_TEAM}; синергия Природы «Отряды на поле» добавляет ещё 2/3/4, абсолютный максимум — 12. Разделение не создаёт существ. Каждый получившийся отряд заклинателя сохраняет полную независимую копию книги, включая заклинания с единственным зарядом, например «Воскрешение»; у исходного отряда тоже остаются все его заряды. Это относится и к отряду из одного целителя или мага. Снижение силы отряда всё ещё может заблокировать заклинания с требованием к силе. При объединении сохраняется большее оставшееся число зарядов каждого заклинания, а книги не складываются. Стрелы не делятся: новый отряд получает копию колчана, у исходного остаются все его стрелы, а объединение колчаны не складывает.`,
                `Перки дают 5, 6 или ${MAX_AUGMENT_POINTS} очков усилений. «Усиление брони», «Усиление мощи», «Усиление магии» и «Усиление стрельбы» стоят 1/2/3 очка за уровни 1/2/3, «Усиление передвижения» — 1/2, а уровни 2 и 3 «Усиления расстановки» — 1 и 2 (уровень 1 бесплатный).`,
                `Синергии фракций достигают уровня 1/2/3 при ${unitsForLevel(1)}/${unitsForLevel(2)}/${unitsForLevel(3)} разных существах фракции в составе (3 — всё ещё уровень 1); разделение существа на несколько отрядов счёт не увеличивает. После начала боя уровень не падает, когда гибнут отряды, а призванное существо, которого армия не выставляла (Волк от «Призыва волков»), считается ещё одним.`,
            ]),
            keywords: [
                "draft",
                "limits",
                "roster",
                "cap",
                "points",
                "stack size",
                "драфт",
                "лимит",
                "состав",
                "размер стека",
                "отряд",
            ],
            rule: "rule-draft",
        },
    ];
}

interface RuleSectionCopy {
    title: string;
    body?: readonly string[];
    items?: readonly string[];
}

const fillRuleTokens = (text: string, language: Language): string =>
    splitRuleTokens(text)
        .map((segment) =>
            "token" in segment ? ruleTokenValue(segment.token, DEFAULT_RANKED_EXIT_RULES, language) : segment.text,
        )
        .join("");

function sectionMarkdown(section: RuleSectionCopy, language: Language): string {
    const body = (section.body ?? []).map((paragraph) => fillRuleTokens(paragraph, language));
    const items = (section.items ?? []).map((item) => fillRuleTokens(item, language));
    return [...body, ...(items.length ? [bullet(items)] : [])].join("\n\n");
}

const ruleKeywords: Record<string, string[]> = {
    "rule-loop": ["phases", "start", "match flow", "how to play", "фазы", "начало", "как играть"],
    "rule-victory": ["win", "victory", "objective", "draw", "победа", "цель", "ничья"],
    "rule-draft": ["pick", "ban", "picks", "tiers", "bundles", "выбор", "пики", "бан", "уровни"],
    "rule-unit-stats": ["stats", "card", "health", "initiative", "параметры", "карточка", "здоровье", "инициатива"],
    "rule-augments": ["upgrades", "points", "усиления", "улучшения", "очки"],
    "rule-doctrines": ["scout", "spymaster", "battle trance", "reveal", "разведка"],
    "rule-synergies": ["factions", "bonuses", "percentages", "фракции", "бонусы"],
    "rule-placement": ["positioning", "board", "deployment", "footprint", "позиционирование", "поле"],
    "rule-mechanics": [
        "actions",
        "attack",
        "response",
        "resistance",
        "hourglass",
        "spells",
        "действия",
        "ответ",
        "сопротивление",
    ],
    "rule-morale": ["tempo", "luck", "morale", "stack power", "темп", "удача", "мораль"],
    "rule-map": ["lap", "shrinking", "narrowing", "armageddon", "lava", "obstacles", "круг", "сужение", "лава"],
};

/** Every entity name that can be linked from prose, longest first so multi-word names win. */
function buildNameIndex(nodes: Iterable<KnowledgeNode>): { pattern: RegExp; byName: Map<string, string> } {
    const byName = new Map<string, string>();
    for (const node of nodes) {
        if (
            !["unit", "ability", "spell", "artifact", "effect", "augment", "doctrine", "synergy", "faction"].includes(
                node.type,
            )
        )
            continue;
        const names = [node.name, ...(node.aliases ?? [])].filter((name) => name.length >= 4 && /^[A-Z]/.test(name));
        for (const name of names) if (!byName.has(name)) byName.set(name, node.id);
    }
    const escaped = [...byName.keys()]
        .sort((a, b) => b.length - a.length)
        .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped.join("|")})(?![\\p{L}\\p{N}])`, "gu");
    return { pattern, byName };
}

export function buildKnowledgeGraph(options: BuildKnowledgeGraphOptions = {}): KnowledgeGraph {
    const graph = new GraphAssembler();
    const factions: FactionName[] = RU_FACTIONS;

    for (const faction of factions) {
        const units = allUnits.filter((unit) => unit.faction === faction && !unit.summonedOnly);
        const summoned = allUnits.filter((unit) => unit.faction === faction && unit.summonedOnly);
        const pair = synergySpecs.filter((spec) => spec.faction === faction);
        const factionRu = localizedFactionName("ru", faction);
        graph.add({
            id: nodeId("faction", faction),
            type: "faction",
            section: "units",
            name: faction,
            nameRu: factionRu,
            href: knowledgePath("en", { section: "units", faction }),
            hrefRu: knowledgePath("ru", { section: "units", faction }),
            summary: `${faction} faction: ${units.length} draftable units, starting morale ${signed(FACTION_MORALE[faction] ?? 0)} and luck ${signed(FACTION_LUCK[faction] ?? 0)}. Synergy pair: ${pair.map((spec) => spec.name).join(" or ")}.`,
            summaryRu: `Фракция ${factionRu}: ${units.length} существ для выбора армии, начальная мораль ${signed(FACTION_MORALE[faction] ?? 0)} и удача ${signed(FACTION_LUCK[faction] ?? 0)}. Пара синергий: ${pair.map((spec) => spec.nameRu).join(" или ")}.`,
            text: [
                `**${faction}** fields ${units.length} draftable units (levels 1–4)${summoned.length ? `, plus the summon-only ${joinNames(summoned.map((unit) => unit.name))}` : ""}. Drafting 2/4/6 distinct ${faction} units unlocks the faction synergy at level 1/2/3; which of the two synergies applies is fixed per match by the match id.`,
                `Every ${faction} creature starts the fight with ${signed(FACTION_MORALE[faction] ?? 0)} morale and ${signed(FACTION_LUCK[faction] ?? 0)} base luck; luck is re-rolled around that base every lap.`,
                `Units by level:\n${bullet(
                    [1, 2, 3, 4].map(
                        (level) =>
                            `Level ${level}: ${joinNames(units.filter((unit) => unit.level === level).map((unit) => unit.name))}`,
                    ),
                )}`,
                `Synergies: ${pair.map((spec) => spec.name).join(" / ")}.`,
            ].join("\n\n"),
            textRu: [
                `**${factionRu}** предлагает ${units.length} существ для выбора армии (уровни 1–4)${summoned.length ? `, а также только призываемых: ${joinNames(summoned.map((unit) => ruLabel(unit.name)))}` : ""}. 2/4/6 разных существ фракции открывают синергию уровня 1/2/3; какая из двух синергий действует, определяется идентификатором матча.`,
                `Каждое существо фракции начинает бой с моралью ${signed(FACTION_MORALE[faction] ?? 0)} и базовой удачей ${signed(FACTION_LUCK[faction] ?? 0)}; удача каждый круг перебрасывается вокруг этой базы.`,
                `Существа по уровням:\n${bullet(
                    [1, 2, 3, 4].map(
                        (level) =>
                            `Уровень ${level}: ${ruNames(units.filter((unit) => unit.level === level).map((unit) => unit.name))}`,
                    ),
                )}`,
                `Синергии: ${pair.map((spec) => spec.nameRu).join(" / ")}.`,
            ].join("\n\n"),
            tags: ["faction", faction],
            keywords: [factionRu, "faction", "фракция"],
            props: { units: units.map((unit) => unit.name) },
        });
    }

    // Irregular plurals the search's stemmer can't reach ("how do I beat Elves") and the slang players type
    // ("хилер" for the Healer, whose Russian name is «Целитель»).
    const unitPluralAliases: Record<string, string[]> = {
        Elf: ["Elves"],
        Wolf: ["Wolves"],
        Pegasus: ["Pegasi"],
        Fairy: ["Fairies"],
        Harpy: ["Harpies"],
        Cyclops: ["Cyclopes"],
        Healer: ["хилер", "хиллер"],
    };
    for (const unit of allUnits) {
        const { href, hrefRu } = hrefFor("units", unit.name);
        graph.add({
            id: nodeId("unit", unit.name),
            type: "unit",
            section: "units",
            name: unit.name,
            nameRu: ruName(unit.name),
            ...(unitPluralAliases[unit.name] ? { aliases: unitPluralAliases[unit.name] } : {}),
            href,
            hrefRu,
            summary: unitSummary(unit, "en"),
            summaryRu: unitSummary(unit, "ru"),
            text: unitText(unit, "en"),
            textRu: unitText(unit, "ru"),
            tags: [
                "unit",
                unit.faction,
                `level ${unit.level}`,
                unit.attackType.toLowerCase(),
                unit.movementType.toLowerCase(),
                ...(unit.rangeShots > 0 ? ["ranged", "archer"] : []),
                ...(unit.movementType === "FLY" ? ["flying"] : []),
                ...(unit.spells.length ? ["caster"] : []),
                ...(unit.summonedOnly ? ["summon-only"] : []),
            ],
            keywords: [
                localizedFactionName("ru", unit.faction),
                "юнит",
                "creature",
                "существо",
                ...unit.abilities.map((ability) => ability.name),
                ...unit.spells.map((spell) => spell.replace(/^[^:]+:/, "")),
            ],
            props: {
                faction: unit.faction,
                level: unit.level,
                hp: unit.hp,
                attack: unit.attack,
                damageMin: unit.damageMin,
                damageMax: unit.damageMax,
                armor: unit.armor,
                initiative: unit.initiative,
                steps: unit.steps,
                size: unit.size,
                footprintWidth: unit.footprintWidth,
                footprintHeight: unit.footprintHeight,
                experience: unit.experience,
                attackType: unit.attackType,
                movementType: unit.movementType,
                rangeShots: unit.rangeShots,
                shotDistance: unit.shotDistance,
                magicResist: unit.magicResist,
                summonedOnly: unit.summonedOnly,
                // What a drafted stack of this creature starts with: its creatures and their pooled health.
                ...(unit.summonedOnly
                    ? {}
                    : { startingAmount: startingAmount(unit), stackHp: startingAmount(unit) * unit.hp }),
            },
        });
    }

    const rawAbilities = abilitiesJson as unknown as Record<string, RawAbilityEntry>;
    for (const ability of abilities) {
        const { href, hrefRu } = hrefFor("abilities", ability.name);
        graph.add({
            id: nodeId("ability", ability.name),
            type: "ability",
            section: "abilities",
            name: ability.name,
            nameRu: ruName(ability.name),
            href,
            hrefRu,
            // The whole card: its lines are soft wraps ("…the following spells:" / "Smoke, Misfortune…"), so
            // the first line alone can stop mid-sentence. Listings clip it to length.
            summary: oneLine(ability.description),
            summaryRu: oneLine(ability.descriptionRu),
            text: abilityText(ability, "en"),
            textRu: abilityText(ability, "ru"),
            tags: [
                "ability",
                ability.kind,
                ...(ability.type ? [ability.type.toLowerCase()] : []),
                ...(ability.isStackPowered ? ["stack-powered"] : []),
            ],
            keywords: ["способность", ...ability.units.map((unit) => unit.name)],
            props: {
                kind: ability.kind,
                type: ability.type,
                stackPowered: ability.isStackPowered,
                carriers: ability.units.map((unit) => unit.name),
                ...(ability.grantedBy ? { grantedBy: ability.grantedBy } : {}),
            },
        });
    }

    const rawEffects = effectsJson as unknown as Record<string, RawEffectEntry | number>;
    for (const [name, raw] of Object.entries(rawEffects)) {
        if (typeof raw !== "object") continue;
        // A zero power means the amount is set by whatever applies the effect (Poison ticks for a share of
        // the poisoner's damage), so "{}" must not print as 0.
        const description = (EFFECT_DESCRIPTION_OVERRIDES[name] ?? raw.desc).replace(
            /\{\}/g,
            raw.power > 0 ? String(raw.power) : "an amount set by whatever applied it",
        );
        const wholeFight = raw.laps >= 15;
        const russian = effectDescriptionsRu[name];
        const descriptionRu = russian
            ? raw.power > 0 || !russian.zeroPower
                ? russian.text.replace(/\{\}/g, String(raw.power))
                : russian.zeroPower
            : description;
        // Only abilities a player can actually meet (the codex roster) count as appliers: abilities.json
        // also defines retired or unassigned ones, and naming those would send players hunting for a
        // carrier that does not exist.
        const abilityNames = new Set(abilities.map((ability) => ability.name));
        const appliers = Object.values(rawAbilities)
            .filter(
                (entry): entry is RawAbilityEntry =>
                    typeof entry === "object" &&
                    (entry.effect === name || effectByPowerType[entry.power_type] === name) &&
                    abilityNames.has(entry.name),
            )
            .map((entry) => entry.name);
        // "Applied by: Stun (Orc, Squire)" — the carrier is the thing a player can actually draft, so it
        // travels with the ability instead of needing a second lookup.
        const carriersOf = (abilityName: string): string =>
            abilities
                .find((ability) => ability.name === abilityName)
                ?.units.map((unit) => unit.name)
                .join(", ") ?? "";
        const applierLines = appliers.map((abilityName) => {
            const carriers = carriersOf(abilityName);
            return carriers ? `${abilityName} (${carriers})` : abilityName;
        });
        // Russian: "Оглушение (Stun): Орк (Orc), Оруженосец (Squire)".
        const applierLinesRu = appliers.map((abilityName) => {
            const carriers = abilities.find((ability) => ability.name === abilityName)?.units ?? [];
            return carriers.length
                ? `${ruLabel(abilityName)}: ${carriers.map((unit) => ruLabel(unit.name)).join(", ")}`
                : ruLabel(abilityName);
        });
        // The card a player should land on: the ability of the same name, else the one ability that
        // applies the effect, else a search for it in the abilities tab.
        const linkedAbility = abilityNames.has(name)
            ? name
            : appliers.length === 1 && abilityNames.has(appliers[0])
              ? appliers[0]
              : undefined;
        graph.add({
            id: nodeId("effect", name),
            type: "effect",
            section: "abilities",
            name,
            nameRu: ruName(name),
            aliases: [`${name} effect`],
            href: linkedAbility
                ? knowledgePath("en", { section: "abilities", entry: linkedAbility })
                : knowledgePath("en", { section: "abilities", query: name }),
            hrefRu: linkedAbility
                ? knowledgePath("ru", { section: "abilities", entry: linkedAbility })
                : knowledgePath("ru", { section: "abilities", query: name }),
            summary: `Status effect: ${description} Lasts ${wholeFight ? "the whole fight" : `${raw.laps} lap(s)`}.`,
            summaryRu: `Эффект-состояние: ${descriptionRu} Длится ${wholeFight ? "до конца боя" : lapsRu(raw.laps)}.`,
            text: [
                `**${name}** is a status effect applied by abilities.`,
                description,
                ...howItWorks(effectNote(name, "en"), "en"),
                `Duration: ${wholeFight ? "the whole fight" : `${raw.laps} lap(s)`}. ${DURATION_NOTE.en}`,
                applierLines.length
                    ? `Applied by: ${applierLines.join(", ")}.`
                    : "Applied by the game (artifacts, synergies or terrain).",
            ].join("\n\n"),
            textRu: [
                `**${ruLabel(name)}** — эффект-состояние, который накладывают способности.`,
                descriptionRu,
                ...howItWorks(effectNote(name, "ru"), "ru"),
                `Длительность: ${wholeFight ? "до конца боя" : lapsRu(raw.laps)}. ${DURATION_NOTE.ru}`,
                applierLines.length
                    ? `Накладывается: ${applierLinesRu.join("; ")}.`
                    : "Накладывается игрой (артефакты, синергии или местность).",
            ].join("\n\n"),
            tags: ["effect", "status"],
            keywords: ["эффект", "состояние", "debuff", "дебафф"],
            props: { laps: raw.laps, power: raw.power, appliedBy: appliers },
        });
    }

    for (const spell of spells) {
        const { href, hrefRu } = hrefFor("spells", spell.name);
        graph.add({
            id: nodeId("spell", spell.name),
            type: "spell",
            section: "spells",
            name: spell.name,
            nameRu: ruName(spell.name),
            href,
            hrefRu,
            summary: oneLine(spell.description),
            summaryRu: oneLine(spell.descriptionRu),
            text: spellText(spell, "en"),
            textRu: spellText(spell, "ru"),
            tags: [
                "spell",
                spell.book,
                spell.kind,
                ...(spell.polarity ? [spell.polarity] : []),
                `level ${spell.level}`,
            ],
            keywords: [
                "заклинание",
                "магия",
                "magic",
                ...spell.casters.map((caster) => caster.name),
                ...spell.appliedBy,
            ],
            props: {
                book: spell.book,
                kind: spell.kind,
                level: spell.level,
                target: spell.target,
                polarity: spell.polarity ?? "",
                minimalCasterStackPower: spell.minimalCasterStackPower,
                casters: spell.casters.map((caster) => caster.name),
                appliedBy: spell.appliedBy,
            },
        });
    }

    for (const artifact of artifacts) {
        const { href, hrefRu } = hrefFor("artifacts", artifact.name);
        graph.add({
            id: nodeId("artifact", artifact.name),
            type: "artifact",
            section: "artifacts",
            name: artifact.name,
            nameRu: ruName(artifact.name),
            aliases: [artifact.slug.replace(/_/g, " "), ...(artifact.aliases ?? [])],
            href,
            hrefRu,
            summary: `Tier ${artifact.tier} artifact: ${artifact.description}`,
            summaryRu: `Артефакт ${artifact.tier}-го уровня: ${artifact.descriptionRu}`,
            text: artifactText(artifact, "en"),
            textRu: artifactText(artifact, "ru"),
            tags: ["artifact", `tier ${artifact.tier}`, ...(artifact.cursed ? ["cursed"] : [])],
            keywords: ["артефакт", "item", "предмет", ...(artifact.cursed ? ["проклятый"] : [])],
            props: { tier: artifact.tier, cursed: Boolean(artifact.cursed) },
        });
    }

    for (const spec of augmentSpecs()) {
        graph.add({
            id: nodeId("augment", spec.name),
            type: "augment",
            section: "rules",
            name: spec.name,
            nameRu: spec.nameRu,
            aliases: [spec.name.replace(/ Augment$/, "")],
            href: knowledgePath("en", { section: "rules", entry: "rules-augments" }),
            hrefRu: knowledgePath("ru", { section: "rules", entry: "rules-augments" }),
            summary: spec.summary,
            summaryRu: spec.summaryRu,
            text: [
                `**${spec.name}** — ${spec.summary}`,
                bullet(
                    spec.levels.map(
                        (level) =>
                            `Level ${level.level} (${level.cost === 0 ? "free" : `${level.cost} point${level.cost === 1 ? "" : "s"}`}): ${level.effect}`,
                    ),
                ),
                spec.note,
                ...(spec.beneficiaries ? [spec.beneficiaries.en] : []),
                `Augment points come from the doctrine (5 for Spymaster, 6 for Scout, ${MAX_AUGMENT_POINTS} for Battle Trance) and are spent during Setup; they stay editable while you place your army, until you press Ready. The bonus is in place from the first lap, and points left unspent are spent for you automatically.`,
            ].join("\n\n"),
            textRu: [
                `**${spec.nameRu}** — ${spec.summaryRu}${spec.gameNameRu ? ` В интерфейсе игры это усиление подписано «${spec.gameNameRu}».` : ""}`,
                bullet(
                    spec.levels.map(
                        (level) =>
                            `Уровень ${level.level} (${level.cost === 0 ? "бесплатно" : `${level.cost} ${pluralRu(level.cost, ["очко", "очка", "очков"])}`}): ${level.effectRu}`,
                    ),
                ),
                spec.noteRu,
                ...(spec.beneficiaries ? [spec.beneficiaries.ru] : []),
                `Очки усилений даёт перк: ${ruLabel("Spymaster")} — 5, ${ruLabel("Scout")} — 6, ${ruLabel("Battle Trance")} — ${MAX_AUGMENT_POINTS}; они тратятся на этапе усилений, и менять их можно и во время расстановки — пока вы не нажмёте «Готово». Бонус действует с первого круга, а неизрасходованные очки тратятся за вас автоматически.`,
            ].join("\n\n"),
            tags: ["augment", "upgrade"],
            keywords: [
                "augment",
                "upgrade",
                "апгрейд",
                "усиление",
                ...(spec.gameNameRu ? [spec.gameNameRu.toLowerCase()] : []),
                ...spec.keywords,
            ],
            props: { levels: spec.levels.map((level) => `${level.level}:${level.cost}:${level.effect}`) },
        });
    }

    for (const doctrine of DOCTRINE_LIST) {
        // common's doctrine descriptions are English only; the Russian is built from the same data.
        const points = `${doctrine.upgradePoints} ${pluralRu(doctrine.upgradePoints, ["очко", "очка", "очков"])} усилений`;
        const description =
            doctrine.revealMode === "none"
                ? `See none of the opponent's picks in advance and no draft-ban summary. Banned choices become unavailable only when their level opens. Grants ${doctrine.upgradePoints} upgrade points.`
                : doctrine.description;
        const descriptionRu =
            doctrine.revealMode === "all"
                ? `Показывает все выборы соперника во время выбора армии и заранее все запреты. Карта известна уже при выборе стартового набора. Даёт ${points}.`
                : doctrine.revealMode === "random3"
                  ? `Открывает выборы соперника в 3 случайных слотах его армии и заранее показывает все запреты. Даёт ${points}.`
                  : `Не показывает выборы соперника заранее, сводки запретов нет. Запрещённые варианты недоступны лишь при открытии соответствующего уровня. Даёт ${points}.`;
        const revealDetail =
            doctrine.revealMode === "all"
                ? {
                      en: "Every one of the opponent's six creature picks is shown as it happens, the bundle's two creatures included; artifacts (the bundle's too), the bundle offers and the augment budget stay hidden.",
                      ru: "Все шесть выборов существ соперника видны по мере того, как он их делает, включая два существа из набора; артефакты (и артефакт набора), предложенные наборы и бюджет усилений остаются скрытыми.",
                  }
                : doctrine.revealMode === "random3"
                  ? {
                        en: "Watches three of the opponent's creature slots, drawn at random: one of the two level-1 slots, one of the two level-2 slots, and either the level-3 or the level-4 slot. If the opponent's level-4 pick ends the draft, the senior reveal always watches level 3 instead. Artifacts stay hidden.",
                        ru: "Следит за тремя случайными слотами существ соперника: одним из двух слотов 1-го уровня, одним из двух слотов 2-го уровня и слотом 3-го или 4-го уровня. Если выбор соперника 4-го уровня завершает выбор армии, старший раскрываемый слот всегда относится к 3-му уровню. Артефакты скрыты.",
                    }
                  : {
                        en: "Nothing is watched in advance. Like every doctrine, a pick that collides with a creature the opponent already took is refused and reveals that slot.",
                        ru: "Заранее ничего не видно. Как и при любом перке, выбор существа, уже взятого соперником, отклоняется и раскрывает этот слот.",
                    };
        graph.add({
            id: nodeId("doctrine", doctrine.name),
            type: "doctrine",
            section: "rules",
            name: doctrine.name,
            nameRu: ruName(doctrine.name),
            aliases: [`${doctrine.name} doctrine`],
            href: knowledgePath("en", { section: "rules", entry: "rules-doctrines" }),
            hrefRu: knowledgePath("ru", { section: "rules", entry: "rules-doctrines" }),
            summary: description,
            summaryRu: descriptionRu,
            text: [
                `**${doctrine.name}** is a draft doctrine chosen in the lobby before starting a match. It locks when the draft begins.`,
                description,
                `Reveal mode: ${doctrine.revealMode === "all" ? "see all of the opponent's picks" : doctrine.revealMode === "random3" ? "3 random opponent slots are revealed" : "no opponent slots are watched in advance"}. Augment points: ${doctrine.upgradePoints}.`,
                revealDetail.en,
                "A creature you see in a watched slot is unavailable to you — no creature is drafted twice — and under any doctrine, trying an opponent's hidden pick is refused, reveals that slot and sends you back to pick again.",
                "More vision costs points: the less you see of the opponent's draft, the larger your augment budget.",
            ].join("\n\n"),
            textRu: [
                `**${ruLabel(doctrine.name)}** — перк для выбора армии. Выберите его в лобби до начала матча; когда начинается выбор армии, перк фиксируется.`,
                descriptionRu,
                `Режим раскрытия: ${doctrine.revealMode === "all" ? "видны все выборы соперника" : doctrine.revealMode === "random3" ? "раскрываются 3 случайных слота соперника" : "заранее не отслеживается ни один слот"}. Очки усилений: ${doctrine.upgradePoints}.`,
                revealDetail.ru,
                "Существо, которое вы видите в отслеживаемом слоте, для вас недоступно — одно существо дважды не выбирают, — а при любом перке попытка взять скрытый выбор соперника отклоняется, раскрывает этот слот и возвращает вас к выбору.",
                "Обзор стоит очков: чем меньше вы видите из выбора армии соперника, тем больше бюджет усилений.",
            ].join("\n\n"),
            tags: ["doctrine", "draft"],
            keywords: ["doctrine", "перк", "доктрина", "reveal", "scouting", "разведка", "points", "очки"],
            props: { upgradePoints: doctrine.upgradePoints, revealMode: doctrine.revealMode },
        });
    }

    for (const spec of synergySpecs) {
        const levels = synergyLevels.map((level) => ({
            level,
            units: unitsForLevel(level),
            powers: SynergyKeysToPower[`${spec.faction}:${spec.variant}:${level}`] ?? [],
        }));
        const factionRu = localizedFactionName("ru", spec.faction);
        graph.add({
            id: nodeId("synergy", spec.name),
            type: "synergy",
            section: "rules",
            name: spec.name,
            nameRu: spec.nameRu,
            href: knowledgePath("en", { section: "rules", entry: "rules-synergies" }),
            hrefRu: knowledgePath("ru", { section: "rules", entry: "rules-synergies" }),
            summary: `${spec.faction} synergy: ${levels.map((entry) => spec.effect(entry.powers)).join(" / ")} at ${levels.map((entry) => entry.units).join("/")} units.`,
            summaryRu: `Синергия фракции ${factionRu}: ${levels.map((entry) => spec.effectRu(entry.powers)).join(" / ")} при ${levels.map((entry) => entry.units).join("/")} разных существах.`,
            text: [
                `**${spec.name}** is one of the two ${spec.faction} faction synergies. Which of the pair applies in a match is fixed by the match id; both players see the same variant from the first draft screen. Only the sandbox lets you pick either variant by hand (in a co-op sandbox each side picks its own).`,
                bullet(
                    levels.map(
                        (entry) =>
                            `Level ${entry.level} (${entry.units} distinct ${spec.faction} units${entry.level === 3 ? ` — the whole draft, so only ${spec.faction} units are in the army` : ""}): ${spec.effect(entry.powers)}`,
                    ),
                ),
                "Splitting one unit into several stacks does not raise the unit count.",
                `The bonus applies to every unit in your army, whatever its faction. The level is the number of different creatures of the faction ÷ 2, rounded down (3 creatures still give level 1), locked when the fight starts — losses never lower it. Only Nature has summons (Wolves, Arachna Spider or Queen): one new to your army can raise Nature's level mid-fight. A draft brings exactly six creatures (2/2/1/1), so level 3 means every drafted creature belongs to this faction.`,
                `How it works: ${spec.detail}`,
            ].join("\n\n"),
            textRu: [
                `**${spec.nameRu}** — одна из двух синергий фракции ${factionRu}. Какая из пары действует в матче, определяется идентификатором матча; оба игрока видят один и тот же вариант с первого экрана выбора армии. Только в песочнице вариант можно выбрать вручную (в совместной песочнице каждая сторона выбирает свой).`,
                bullet(
                    levels.map(
                        (entry) =>
                            `Уровень ${entry.level} (${entry.units} ${pluralRu(entry.units, ["разное существо", "разных существа", "разных существ"])} фракции${entry.level === 3 ? " — весь выбор армии, так что в армии только существа этой фракции" : ""}): ${spec.effectRu(entry.powers)}`,
                    ),
                ),
                "Разделение одного существа на несколько отрядов счёт существ не увеличивает.",
                "Бонус действует на каждый отряд вашей армии, какой бы фракции он ни был. Уровень — число разных существ фракции ÷ 2 с округлением вниз (3 существа — всё ещё уровень 1); он фиксируется в начале боя, потери его не снижают. Призывы есть только у Природы (Волки, Паук-арахна или Королева арахн): новое для армии призванное существо может поднять уровень Природы посреди боя. Выбор армии даёт ровно шесть существ (2/2/1/1), поэтому 3-й уровень означает, что все выбранные существа — этой фракции.",
                `Как это работает: ${spec.detailRu}`,
            ].join("\n\n"),
            tags: ["synergy", spec.faction],
            keywords: ["synergy", "синергия", factionRu, ...spec.keywords],
            props: {
                faction: spec.faction,
                levels: levels.map((entry) => `${entry.level}:${entry.units}:${entry.powers.join("/")}`),
            },
        });
    }

    for (const spec of formulaSpecs()) {
        graph.add({
            id: nodeId("formula", spec.name),
            type: "formula",
            section: "rules",
            name: spec.name,
            nameRu: spec.nameRu,
            aliases: spec.aliases,
            href: knowledgePath("en", { section: "rules", entry: spec.rule.replace(/^rule-/, "rules-") }),
            hrefRu: knowledgePath("ru", { section: "rules", entry: spec.rule.replace(/^rule-/, "rules-") }),
            summary: spec.summary,
            summaryRu: spec.summaryRu,
            text: spec.text,
            textRu: spec.textRu,
            tags: ["formula", "mechanics"],
            keywords: ["formula", "mechanics", "формула", "механика", ...spec.keywords],
        });
    }

    const rulesEn = options.rulesHtml?.en ? extractRuleSections(options.rulesHtml.en) : [];
    const rulesRu = options.rulesHtml?.ru ? extractRuleSections(options.rulesHtml.ru) : [];
    for (const rule of rulesEn) {
        const ru = rulesRu.find((candidate) => candidate.id === rule.id);
        const entry = rule.id.replace(/^rule-/, "rules-");
        graph.add({
            id: `rule:${rule.id}`,
            type: "rule",
            section: "rules",
            name: rule.title,
            nameRu: ru?.title,
            aliases: [rule.eyebrow ?? "", ru?.eyebrow ?? ""].filter(Boolean),
            href: knowledgePath("en", { section: "rules", entry }),
            hrefRu: knowledgePath("ru", { section: "rules", entry }),
            summary:
                rule.markdown
                    .split("\n\n")
                    .find((paragraph) => !paragraph.startsWith("#"))
                    ?.slice(0, 240) ?? rule.title,
            summaryRu: ru?.markdown
                .split("\n\n")
                .find((paragraph) => !paragraph.startsWith("#"))
                ?.slice(0, 240),
            text: rule.markdown,
            textRu: ru?.markdown,
            tags: ["rule", "guide"],
            keywords: ["rules", "правила", ...(ruleKeywords[rule.id] ?? [])],
        });
    }

    const rankedPages: { key: "leavingRules" | "prizeRules" | "reputationRules"; path: string; slug: string }[] = [
        { key: "leavingRules", path: "/rules/leaving/", slug: "leaving" },
        { key: "prizeRules", path: "/rules/prizes/", slug: "prizes" },
        { key: "reputationRules", path: "/rules/reputation/", slug: "reputation" },
    ];
    for (const page of rankedPages) {
        const en = content.en[page.key];
        const ru = content.ru[page.key];
        const sections: readonly RuleSectionCopy[] = en.sections;
        const sectionsRu: readonly RuleSectionCopy[] = ru.sections;
        sections.forEach((section, index) => {
            const sectionRu = sectionsRu[index];
            graph.add({
                id: `ranked:${page.slug}-${slugify(section.title)}`,
                type: "ranked",
                section: "ranked",
                name: `${en.title}: ${section.title}`,
                nameRu: sectionRu ? `${ru.title}: ${sectionRu.title}` : undefined,
                href: page.path,
                hrefRu: `/ru${page.path}`,
                summary: `${en.title} — ${section.title}. ${en.description}`,
                summaryRu: sectionRu ? `${ru.title} — ${sectionRu.title}. ${ru.description}` : undefined,
                text: [`### ${section.title}`, index === 0 ? en.intro : "", sectionMarkdown(section, "en")]
                    .filter(Boolean)
                    .join("\n\n"),
                textRu: sectionRu
                    ? [`### ${sectionRu.title}`, index === 0 ? ru.intro : "", sectionMarkdown(sectionRu, "ru")]
                          .filter(Boolean)
                          .join("\n\n")
                    : undefined,
                tags: ["ranked", page.slug],
                keywords: ["ranked", "рейтинг", "рейтинговый", "mmr", "rating", page.slug, en.title, ru.title],
            });
        });
    }

    const copyEn = rankedArenaCopy.en;
    const copyRu = rankedArenaCopy.ru;
    graph.add({
        id: "ranked:leagues",
        type: "ranked",
        section: "ranked",
        name: "Ranked leagues and wealth tiers",
        nameRu: "Рейтинговые лиги и уровни богатства",
        aliases: [...copyEn.leagueNames, ...copyEn.wealthNames],
        href: "/play/ranked/",
        hrefRu: "/ru/play/ranked/",
        summary: `Five percentile leagues, worst to best: ${copyEn.leagueNames.join(", ")}; three wealth tiers inside each league: ${copyEn.wealthNames.join(", ")}.`,
        summaryRu: `Пять процентильных лиг, от худшей к лучшей: ${copyRu.leagueNames.join(", ")}; три уровня богатства внутри лиги: ${copyRu.wealthNames.join(", ")}.`,
        text: [
            `Placed ranked players are split into five leagues by MMR percentile, worst to best: ${copyEn.leagueNames.map((name, index) => `${index + 1}. ${name}`).join(", ")}. With all five leagues open the top league is the top 5% of active placed players, and its members carry a sequential leaderboard number.`,
            `Inside each league, players are also cut into three wealth tiers by season gold, poorest to richest: ${copyEn.wealthNames.join(", ")} (for example "Ragged Aspirant" or "Demigod Whale"). Wealth is derived from live gold balances and never stored.`,
            "Players in calibration have no league yet and show as Unranked. Leagues open one by one as the ladder fills — the population gate is in the ranked leagues entry — and while only the first is open, every placed player sits in it.",
        ].join("\n\n"),
        textRu: [
            `Размещённые рейтинговые игроки делятся на пять лиг по процентилю MMR, от худшей к лучшей: ${copyRu.leagueNames.map((name, index) => `${index + 1}. ${name}`).join(", ")}. Когда открыты все пять лиг, высшая — это верхние 5% активных размещённых игроков; её участники получают порядковый номер в таблице лидеров.`,
            `Внутри каждой лиги игроки также делятся на три уровня богатства по золоту сезона, от беднейших к богатейшим: ${copyRu.wealthNames.join(", ")}. Уровень богатства считается по живому балансу золота и никогда не сохраняется.`,
            "Игроки на калибровке лиги ещё не имеют и показываются как «Без рейтинга». Лиги открываются по очереди по мере заполнения таблицы — порог популяции указан в записи о рейтинговых лигах, — и пока открыта только первая, все размещённые игроки находятся в ней.",
        ].join("\n\n"),
        tags: ["ranked", "leagues"],
        keywords: [
            "league",
            "leagues",
            "rank",
            "tier",
            "wealth",
            "gold",
            "лига",
            "лиги",
            "ранг",
            "золото",
            "богатство",
            "mmr",
        ],
    });

    graph.add({
        id: "ranked:seasons",
        type: "ranked",
        section: "ranked",
        name: "Ranked seasons",
        nameRu: "Рейтинговые сезоны",
        href: "/seasons/",
        hrefRu: "/ru/seasons/",
        summary: content.en.seasons.subtitle,
        summaryRu: content.ru.seasons.subtitle,
        text: [
            content.en.seasons.subtitle,
            "Each season has its own in-game currency (gold) and prize places follow the gold table, the season's main result. Placed players keep their placement across seasons; seasonal MMR resets to the shared baseline and per-season records start from zero.",
        ].join("\n\n"),
        textRu: [
            content.ru.seasons.subtitle,
            "У каждого сезона своя внутриигровая валюта (золото), а призовые места определяются по таблице золота — главному результату сезона. Размещённые игроки сохраняют размещение между сезонами; сезонный MMR сбрасывается к общей базе, а сезонные записи начинаются с нуля.",
        ].join("\n\n"),
        tags: ["ranked", "seasons"],
        keywords: ["season", "seasons", "сезон", "сезоны", "gold", "золото", "prize", "приз"],
    });

    // The Contact page as knowledge: "who made the game", "is there a Discord", "how do I reach support".
    const contactEn = content.en.contact;
    const contactRu = content.ru.contact;
    // "Who made the game?" — the Terms of Service name the studio ("... made by Old Stars Gaming ('OSG', ...").
    const studio = /made by ([^('"]+?)\s*\(/.exec(content.en.legal.terms.intro)?.[1];
    const channels = [
        `Discord: ${links.discord}`,
        `Telegram: ${links.telegram}`,
        `X (Twitter): ${links.twitter}`,
        `Email: ${contactEn.email}`,
        `GitHub (public code): ${links.github}`,
    ];
    graph.add({
        id: "faq:contact",
        type: "faq",
        section: "faq",
        name: "Community and contact",
        nameRu: "Сообщество и связь с командой",
        aliases: [
            ...[
                "contact",
                "support",
                "discord",
                "telegram",
                "community",
                "who made the game",
                "who made this game",
                "developer",
                "studio",
            ],
            ...["связаться", "поддержка", "сообщество", "кто сделал игру", "разработчик", "студия"],
        ],
        href: localPath("en", "contact-us"),
        hrefRu: localPath("ru", "contact-us"),
        summary: `${contactEn.headline} Discord, Telegram, X and ${contactEn.email}; the code is public on GitHub.`,
        summaryRu: `${contactRu.headline} Discord, Telegram, X и ${contactRu.email}; код открыт на GitHub.`,
        text: [
            `**Community and contact** — ${studio ? `Heroes of Crypto is made by ${studio}, as the Terms of Service state. ` : ""}${contactEn.headline}`,
            bullet(channels),
            "The site does not list individual developers; the team answers through these channels.",
        ].join("\n\n"),
        textRu: [
            `**Сообщество и связь с командой** — ${studio ? `Heroes of Crypto делает студия ${studio} — так сказано в Условиях использования. ` : ""}${contactRu.headline}`,
            bullet(channels.map((line) => line.replace("Email", "Почта").replace("(public code)", "(открытый код)"))),
            "Отдельных разработчиков сайт не перечисляет; команда отвечает через эти каналы.",
        ].join("\n\n"),
        tags: ["faq", "contact", "community"],
        keywords: [
            "team",
            "developer",
            "developers",
            "who made",
            "studio",
            "company",
            "команда",
            "разработчик",
            "разработчики",
            "кто сделал",
            "студия",
            "компания",
            "email",
            "почта",
            ...(studio ? [studio] : []),
        ],
    });

    content.en.faq.forEach((entry, index) => {
        const ru = content.ru.faq[index];
        graph.add({
            id: `faq:${index + 1}-${slugify(entry.question).slice(0, 48)}`,
            type: "faq",
            section: "faq",
            name: entry.question,
            nameRu: ru?.question,
            href: "/faq/",
            hrefRu: "/ru/faq/",
            summary: entry.answer,
            summaryRu: ru?.answer,
            text: `**${entry.question}**\n\n${entry.answer}`,
            textRu: ru ? `**${ru.question}**\n\n${ru.answer}` : undefined,
            tags: ["faq"],
            keywords: ["faq", "question", "вопрос"],
        });
    });

    const playEn = content.en.play;
    const playRu = content.ru.play;
    graph.add({
        id: "faq:game-modes",
        type: "faq",
        section: "faq",
        name: "Game modes: ranked, lobbies with friends, sandbox",
        nameRu: "Режимы игры: рейтинг, лобби с друзьями, песочница",
        aliases: ["play with friends", "lobbies", "custom game", "private match", "game modes"],
        href: "/play/",
        hrefRu: "/ru/play/",
        summary: `${playEn.modeBody} ${playEn.lobbiesHint}`,
        summaryRu: `${playRu.modeBody} ${playRu.lobbiesHint}`,
        text: bullet([
            `Ranked: ${playEn.rankedHint.toLowerCase()} — rating, leagues, seasons and prizes apply. Open it from the Play page (/play/ranked/).`,
            `Lobbies (play with friends): ${playEn.lobbiesHint} Lobby matches are casual: they never move rating and leaving one costs no penalties or queue time, though a gold wager made in a lobby still pays out. Opening a lobby costs the host a gold fee — the season's circulating gold ÷ (calibrated players × 10), rounded up with a minimum of 1 gold. The host must have enough gold to pay it. A lobby that has not started after 24 hours expires automatically and returns its recorded opening fee exactly once. Cancelling it manually does not return the fee. Open lobbies are listed on the Play page (/play/lobbies/).`,
            `Sandbox beta: ${playEn.sandboxHint} Sandbox fights never touch the ladder. Play it alone, or open a co-op sandbox and invite one friend: you take green, they take red (not while either of you is in a live ranked or lobby game).`,
            "Games against the AI are casual too: they are excluded from the ranked ladder and from prizes.",
            "Everything runs in a desktop browser with no download; sign in to play ranked or lobby matches.",
        ]),
        textRu: bullet([
            `Рейтинг: ${playRu.rankedHint.toLowerCase()} — действуют рейтинг, лиги, сезоны и призы. Открывается со страницы «Играть» (/ru/play/ranked/).`,
            `Лобби (игра с друзьями): ${playRu.lobbiesHint} Матчи в лобби — обычные: они не меняют рейтинг, а выход из них не влечёт штрафов и ожидания очереди, хотя ставка золотом, сделанная в лобби, всё равно выплачивается. Открытие лобби стоит хозяину золота — золото сезона в обороте ÷ (откалиброванные игроки × 10), с округлением вверх и минимумом 1 золото. У хозяина должно хватать золота для оплаты. Если через 24 часа игра не началась, лобби автоматически закрывается, а уплаченная сумма возвращается ровно один раз. При самостоятельной отмене плата не возвращается. Открытые лобби перечислены на странице «Играть» (/ru/play/lobbies/).`,
            `Песочница (бета): ${playRu.sandboxHint} Бои в песочнице никак не касаются рейтинговой таблицы. Играйте одни или откройте совместную песочницу и пригласите одного друга: вы играете за зелёных, он — за красных (но не пока кто-то из вас в живой рейтинговой игре или лобби).`,
            "Игры против ИИ тоже обычные: они исключены из рейтинговой таблицы и призов.",
            "Всё работает в браузере на компьютере без установки; для рейтинга и лобби нужно войти в аккаунт.",
        ]),
        tags: ["faq", "modes"],
        keywords: [
            "friend",
            "friends",
            "invite",
            "private",
            "custom",
            "lobby",
            "lobbies",
            "multiplayer",
            "modes",
            "sandbox",
            "vs ai",
            "друг",
            "друзья",
            "лобби",
            "приватный",
            "режим",
            "песочница",
        ],
    });

    const token = content.en.token;
    const tokenRu = content.ru.token;
    graph.add({
        id: "faq:hocai-token",
        type: "faq",
        section: "faq",
        name: "$HOCAI token",
        nameRu: "Токен $HOCAI",
        aliases: ["HOCAI", "token"],
        href: "/seasons/#token",
        hrefRu: "/ru/seasons/#token",
        summary: token.body,
        summaryRu: tokenRu.body,
        text: [
            token.body,
            `Allocation:\n${bullet(token.allocation.map((item) => `${item.label}: ${item.value}% — ${item.description}`))}`,
            `Utility:\n${bullet(token.utility)}`,
        ].join("\n\n"),
        textRu: [
            tokenRu.body,
            `Распределение:\n${bullet(tokenRu.allocation.map((item) => `${item.label}: ${item.value}% — ${item.description}`))}`,
            `Применение:\n${bullet(tokenRu.utility)}`,
        ].join("\n\n"),
        tags: ["token", "faq"],
        keywords: ["token", "crypto", "erc-20", "base", "токен", "крипто", "governance"],
    });

    patchNotes.en.forEach((note, index) => {
        const ru = patchNotes.ru[index];
        const render = (entry: typeof note, current: string): string =>
            [
                `**${entry.version}** (${entry.date}): ${entry.title}`,
                entry.impact,
                ...entry.sections.map((section) => `${section.title}:\n${bullet(section.items)}`),
                entry.closing,
                current,
            ]
                .filter(Boolean)
                .join("\n\n");
        graph.add({
            id: `patch:${slugify(note.version)}`,
            type: "patch",
            section: "patches",
            name: `Patch ${note.version}: ${note.title}`,
            nameRu: ru ? `Патч ${ru.version}: ${ru.title}` : undefined,
            aliases: [note.version],
            href: "/patches/",
            hrefRu: "/ru/patches/",
            summary: `${note.version} (${note.date}): ${note.impact}`,
            summaryRu: ru ? `${ru.version} (${ru.date}): ${ru.impact}` : undefined,
            text: render(
                note,
                "_Patch notes record the game as it was at this release. Where a number here differs from the rules or a unit, ability, spell or augment entry, that entry is the current one._",
            ),
            textRu: ru
                ? render(
                      ru,
                      "_Описание патча фиксирует игру на момент выхода. Если число здесь расходится с правилами или записью отряда, способности, заклинания или усиления, актуальна запись._",
                  )
                : undefined,
            tags: ["patch", note.version],
            keywords: ["patch", "update", "changelog", "release", "патч", "обновление", "версия", note.version],
            props: { version: note.version, date: note.date },
        });
    });

    // ---- Edges -------------------------------------------------------------------------------------------
    for (const unit of allUnits) {
        const unitId = nodeId("unit", unit.name);
        graph.link(unitId, nodeId("faction", unit.faction), "IN_FACTION");
        for (const ability of unit.abilities) graph.link(unitId, nodeId("ability", ability.name), "HAS_ABILITY");
        const scrolls = new Map<string, number>();
        for (const entry of unit.spells) {
            const name = entry.replace(/^[^:]+:/, "");
            scrolls.set(name, (scrolls.get(name) ?? 0) + 1);
        }
        for (const [name, count] of scrolls)
            graph.link(unitId, nodeId("spell", name), "CASTS", `${count} scroll${count === 1 ? "" : "s"}`);
    }
    for (const [name, raw] of Object.entries(rawAbilities)) {
        if (typeof raw !== "object") continue;
        if (raw.effect) graph.link(nodeId("ability", name), nodeId("effect", raw.effect), "APPLIES");
    }
    for (const spell of spells) {
        const spellId = nodeId("spell", spell.name);
        for (const sourceName of spell.appliedBy)
            graph.link(nodeId(spellSourceType(sourceName), sourceName), spellId, "APPLIES");
        for (const other of spell.conflictsWith) graph.link(spellId, nodeId("spell", other), "CONFLICTS_WITH");
    }
    for (const spec of synergySpecs)
        graph.link(nodeId("synergy", spec.name), nodeId("faction", spec.faction), "SYNERGY_OF");
    for (const spec of augmentSpecs()) graph.link(nodeId("augment", spec.name), "rule:rule-augments", "RELATED");
    for (const doctrine of DOCTRINE_LIST)
        graph.link(nodeId("doctrine", doctrine.name), "rule:rule-doctrines", "RELATED");
    for (const spec of synergySpecs) graph.link(nodeId("synergy", spec.name), "rule:rule-synergies", "RELATED");
    for (const spec of formulaSpecs()) graph.link(nodeId("formula", spec.name), `rule:${spec.rule}`, "RELATED");

    const { pattern, byName } = buildNameIndex(graph.nodes.values());
    for (const node of graph.nodes.values()) {
        if (
            ![
                "rule",
                "formula",
                "ranked",
                "faq",
                "patch",
                "artifact",
                "ability",
                "spell",
                "effect",
                "augment",
                "synergy",
                "doctrine",
            ].includes(node.type)
        )
            continue;
        const mentioned = new Set<string>();
        for (const match of node.text.matchAll(pattern)) {
            const target = byName.get(match[0]);
            if (target && target !== node.id) mentioned.add(target);
            if (mentioned.size >= 40) break;
        }
        for (const target of mentioned) graph.link(node.id, target, "MENTIONS");
    }

    const nodes = [...graph.nodes.values()];
    const counts: Record<string, number> = {};
    for (const node of nodes) counts[node.type] = (counts[node.type] ?? 0) + 1;
    counts.nodes = nodes.length;
    counts.edges = graph.edges.length;

    return {
        schema: 1,
        builtAt: options.builtAt ?? new Date().toISOString(),
        source: {
            site: options.site ?? "https://heroesofcrypto.io",
            ...(options.clientCommit ? { clientCommit: options.clientCommit } : {}),
            ...(options.commonCommit ? { commonCommit: options.commonCommit } : {}),
        },
        languages: ["en", "ru"],
        counts,
        nodes,
        edges: graph.edges,
    };
}
