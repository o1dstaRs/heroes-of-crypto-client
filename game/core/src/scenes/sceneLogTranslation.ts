import { getLanguage, t, tf } from "../i18n/i18n";
import { SPELL_REFUSAL_TEMPLATES } from "./spellRefusalTemplates";

/**
 * The fight log travels as an English journal: replays group it, the clipboard exports it and the scenes compare
 * it. It is translated only where a player reads it. Each template below is the English wording a scene or the
 * engine writes, with its live parts as slots, and doubles as the dictionary key, so a translation can reorder
 * the slots. Name slots (units, spells, effects) are translated on their own; `{laps}` stands for the engine's
 * "N laps" and is filled with the bare number; `{icon}` keeps the attack emoji.
 */
const LINE_TEMPLATES: readonly string[] = [
    "{actor} — Lap {lap}",
    "Fight started!",
    "{actor} moved to ({x}, {y})",
    "{actor} moved to",
    "{actor} moved by narrowing to ({x}, {y})",
    "{actor} spawned at ({x}, {y})",
    "{actor} skips turn",
    "{actor} turn timed out",
    "{actor} waits (hourglass)",
    "{actor} uses Luck Shield",
    "{actor} uses Luck Shield (luck +{luck}, morale -{morale})",
    "{actor} uses Luck Shield (luck held by Misfortune, morale -{morale})",
    "{actor} is paralyzed and cannot move this turn",
    "{actor} is on Morale this lap!",
    "{actor} is on Dismorale this lap!",
    "{actor} requested additional time",
    "Team requested additional turn time (+{ms}ms)",
    "{actor} selected melee attack",
    "{actor} selected range attack",
    "{actor} selected magic attack",
    "{actor} selected new attack",
    "{actor} {icon} {target} ({amount})",
    "{actor} {icon} ({amount})",
    "{actor} resp {target} ({amount})",
    "{actor} attk {target} ({amount})",
    "{actor} misses {icon} on {target}",
    "{actor} misses {icon} resp on {target}",
    "{actor} misses {ability} {icon} on {target}",
    "{actor} misses {ability} {icon} resp on {target}",
    "{actor} miss aoe",
    "{actor} attacked obstacle ({hits})",
    "{actor} hit mountain",
    "{actor} died",
    "{actor} destroyed",
    "{actor} destroyed by Armageddon",
    "{actor} succumbed to poison",
    "{actor} destroyed by narrowing",
    "{actor} got hit by armageddon for {damage} damage",
    "{actor} takes {damage} poison damage",
    "{actor} takes {damage} damage from the explosion",
    "{actor} explodes",
    "{actor} explodes: {hits}",
    "{actor} received ({amount}) from {source}",
    "{actor} received ({amount}) from Magic Mirror rebound",
    "{actor} absorbed ({amount}) with {ability}",
    "{actor}'s {ability} absorbed ({amount})",
    "{actor}'s {ability} absorbs {striker}'s hit and breaks",
    "{actor}'s {ability} absorbs the hit and breaks",
    "{actor}'s {ability} blocks the fire attack",
    "{actor}'s {ability} blocks the hit",
    "{actor}'s {ability} dissolves across the army",
    "{actor} rejuvinated for {amount} hp",
    "{actor} hit {amount} by {source}",
    "{actor} got hit {amount} by {source}",
    "{actor} hit ({amount}) by {source}",
    "{actor} hit for ({amount}) by {source}",
    "{actor} burned for ({amount}) by {source}",
    "{count} {actor} killed by {source}",
    "{actor} absorbs ({amount}) dmg dealt to {target}",
    "{actor} absorbs the penalty aimed at {target}",
    "{actor} reflected {percent}% magic damage back to {target} ({amount})",
    "{actor} rebounded {percent}% of {spell} back at {caster} ({amount})",
    "{actor} intercepted {spell} aimed at {target}",
    "{actor} called a Meteorite onto {count} target(s) ({amount})",
    "{actor} ringed {target} in fire, catching {count} target(s) ({amount})",
    "{actor} burst a {spell} on {target}",
    "{actor} was seared by the Fire Wall for {damage} damage crossing {count} of it",
    "{actor} fires an extra attack with Quiver of Echoes ({chance}% chance)",
    "{actor} chakram bounces to {list}",
    "{actor} auto regenerated to its maximum hp (+{amount})",
    "{actor} activates {ability}",
    "{actor} mined {amount} armor from {target}",
    "{actor} stole {ability} from {target}",
    "{actor} copied {ability} from {target}",
    "{actor} absolved {target} of {list}",
    "{actor} bound {target} with {ability} for {laps}",
    "{actor} chilled {target} for {laps}",
    "{actor} terrified {target} away from itself for {laps}",
    "{actor} applied {effect} on {target} for {laps}",
    "{actor} mirrored {effect} to {target} for {laps}",
    "{actor} is blind for {laps}",
    "{actor} got frozen for {laps}",
    "{actor} got stunned for {laps}",
    "{actor} got {effect} for {laps}",
    "{actor} got {effect}",
    "{actor} gains {effect} for {laps}",
    "{actor} gains {effect}",
    "{actor} suffers {effect} for {laps}",
    "{actor} suffers {effect}",
    "{actor} resisted from blindness effect",
    "{actor} resisted from Vine Throw snare",
    "{actor} resisted from {effect}",
    "{actor} resisted {effect} ({source})",
    "{actor} resisted {effect}",
    "{actor} permanently lost {amount} base attack due to {ability} (total {total})",
    "{actor} poison stacks up to {count} ({from} -> {to} hp per turn)",
    "{actor} is poisoned ({amount} hp per turn)",
    "{actor} is snared by the vine",
    "{actor} snared {target} with {ability} for {laps}",
    "{actor} raised a Fire Wall for {laps}",
    "{actor} enchanted: +{amount} armor",
    "{actor} enchanted: +{amount} attack",
    "{actor}'s armor enchant failed",
    "{actor}'s weapon enchant failed",
    "{actor}'s craft backfired — stunned",
    "{actor}'s craft failed",
    "{actor}'s craft found nothing to improve",
    "{actor} was crafted with {ability}",
    "{actor} summoned {count} x {unit}",
    "{actor} summoned {count} x {unit} at ({x}, {y})",
    "{actor} mass healed {target} for {amount} hp",
    "{actor} resurrected ({amount})",
    "{actor} is resurrecting!",
    "{actor} split {amount}",
    "{actor} removed",
    "{actor}'s {ability} found no room for {unit}",
    "{actor} infested the fallen stack with {unit}",
    "{actor} cannot cast spells right now",
    "{actor} has no spells to cast",
    "AI enabled by player",
    "AI disabled by player",
    "Spellbook opened",
    "Spellbook closed",
    "Spell cancelled",
    "Hold Shift to rotate the wall",
    "Cannot cast {spell} here",
    "Cannot cast {spell}",
    "Cannot cast {spell} on {target}",
    "{spell} is blocked by an obstacle",
    "{spell} is blocked by {blocker}",
    // Why an armed spell cannot land on the creature chosen (spellRefusal.ts), as the board shows it.
    ...SPELL_REFUSAL_TEMPLATES,
    "{spell} needs stack power {power} — {caster} has {own}",
    "{spell} has no casts left",
    "{caster} prepares {spell} - pick a target",
    "{spell}: this spell type is not supported yet",
    "{spell} summons nothing from this stack",
    "No space next to {caster}. {unit} needs {width}×{height} free cells.",
    "Unable to open the spellbook. Please try again.",
    "Cannot summon {unit}",
    "Cannot restore {unit} from server snapshot",
    "Cannot start fight",
    "Action rejected",
    "Cannot finish turn: {reason}",
    "Cannot finish move turn: {reason}",
    "Animations fully loaded.",
    "Loading Animations... {percent}%",
];

/** Name slots: a unit, spell, effect or ability name, translated through the names dictionary. */
const NAME_SLOTS = new Set([
    "actor",
    "target",
    "source",
    "spell",
    "effect",
    "ability",
    "caster",
    "unit",
    "striker",
    "blocker",
]);
const ICON = "(⚔️|⚔|🏹💥|🏹|🔥|⚡|💥)";
const NUMBER = "([+-]?\\d+(?:[.,]\\d+)?)";
const KILLS = /(\s*💀\s*\d+)$/u;

interface ICompiledLine {
    template: string;
    pattern: RegExp;
    slots: string[];
    literal: number;
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const slotPattern = (slot: string): string => {
    if (slot === "laps") return "(\\d+) laps?";
    if (slot === "icon") return ICON;
    if (NAME_SLOTS.has(slot)) return "(.+?)";
    if (slot === "list" || slot === "hits" || slot === "reason") return "(.+)";
    return NUMBER;
};

let compiled: ICompiledLine[] | undefined;
const compiledLines = (): ICompiledLine[] =>
    (compiled ??= LINE_TEMPLATES.map((template) => {
        const slots: string[] = [];
        let source = "";
        let literal = 0;
        for (const part of template.split(/(\{\w+\})/)) {
            const slot = /^\{(\w+)\}$/.exec(part)?.[1];
            if (slot) {
                slots.push(slot);
                source += slotPattern(slot);
            } else {
                source += escapeRegExp(part);
                literal += part.length;
            }
        }
        return { template, pattern: new RegExp(`^${source}$`, "u"), slots, literal };
    }).sort((a, b) => b.literal - a.literal));

/** "Pikeman (12), Fairy (half)": each name translated, its numbers and markers kept. */
const translateNameList = (list: string): string =>
    list
        .split(", ")
        .map((item) => {
            const match = /^(.+?)( \(half\)| \([\d.,]+\))?$/u.exec(item);
            if (!match) return item;
            const name = t(match[1]);
            return match[2] === " (half)" ? tf("{name} (half)", { name }) : `${name}${match[2] ?? ""}`;
        })
        .join(", ");

const slotValue = (slot: string, value: string): string => {
    if (NAME_SLOTS.has(slot) || slot === "reason") return t(value);
    if (slot === "list" || slot === "hits") return translateNameList(value);
    return value;
};

export interface ITranslatedSceneLogLine {
    text: string;
    /** The acting unit's name as shown in `text`, so the log can paint it in its army's colour. */
    actor?: string;
}

const CAST =
    /^(.+?) cast (.+?)(?: on (.+?))?(?: for (\d+(?:[.,]\d+)?) (hp|damage|units?|laps?))?(?: 💀 (\d+))?(?: across (\d+) units?)?(?: => (gifted|copied))?$/u;

/** "X cast Riot on Pikeman for 35 hp" (or "for 3 laps"), with every optional tail the engine and the ranked journal may add. */
const translateCast = (line: string): ITranslatedSceneLogLine | undefined => {
    const match = CAST.exec(line);
    if (!match) return undefined;
    const [, actorName, spellName, targetName, amount, unit, kills, across, transfer] = match;
    const actor = t(actorName);
    const spell = t(spellName);
    let text =
        targetName === undefined
            ? tf("{actor} cast {spell}", { actor, spell })
            : targetName === "themselves"
              ? tf("{actor} cast {spell} on themselves", { actor, spell })
              : targetName === "allies"
                ? tf("{actor} cast {spell} on allies", { actor, spell })
                : targetName === "enemies"
                  ? tf("{actor} cast {spell} on enemies", { actor, spell })
                  : tf("{actor} cast {spell} on {target}", { actor, spell, target: t(targetName) });
    if (amount !== undefined) {
        text =
            unit === "hp"
                ? tf("{line} for {amount} hp", { line: text, amount })
                : unit === "damage"
                  ? tf("{line} for {amount} damage", { line: text, amount })
                  : unit.startsWith("lap")
                    ? tf("{line} for {count} laps", { line: text, count: amount })
                    : tf("{line} for {count} units", { line: text, count: amount });
    }
    if (kills !== undefined) text += ` 💀 ${kills}`;
    if (across !== undefined) text = tf("{line} across {count} units", { line: text, count: across });
    if (transfer !== undefined) {
        text = transfer === "gifted" ? tf("{line} => gifted", { line: text }) : tf("{line} => copied", { line: text });
    }
    return { text, actor };
};

/**
 * A fight-log line (team marks already removed) in the picked language, or undefined when no template knows it.
 * English, and any line the templates do not cover, keep the original wording.
 */
export const translateSceneLogLine = (english: string): ITranslatedSceneLogLine | undefined => {
    if (getLanguage() === "en") return undefined;
    const line = english
        .trim()
        .replace(/\bTO \(/g, "to (")
        .replace(/\bto\(/g, "to (");
    if (!line) return undefined;
    const exact = t(line);
    if (exact !== line) return { text: exact };

    const kills = KILLS.exec(line)?.[1] ?? "";
    const body = kills ? line.slice(0, -kills.length) : line;
    for (const { template, pattern, slots } of compiledLines()) {
        const match = pattern.exec(body);
        if (!match) continue;
        const values: Record<string, string> = {};
        slots.forEach((slot, index) => {
            values[slot] = slotValue(slot, match[index + 1]);
        });
        return { text: tf(template, values) + kills, actor: values.actor };
    }
    return translateCast(line);
};

/** The same line as plain text: a notice, a toast, or the fallback when no template knows it. */
export const translateSceneLogText = (english: string): string => translateSceneLogLine(english)?.text ?? t(english);
