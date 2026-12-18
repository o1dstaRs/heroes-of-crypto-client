/**
 * Why an armed spell cannot land on the creature the player chose: the English lines spellRefusal.ts writes to the
 * fight log and shows on the board. Each is also the dictionary key of its translation, and sceneLogTranslation
 * reads the list to translate the logged line. Kept free of imports: the Mac app bundles the web fight log, and the
 * Mac's engine bridge (game/macos/Engine/skirmish.zig) writes the same lines.
 */
export const SPELL_REFUSAL_TEMPLATES = [
    "{target} is immune to magic",
    "{target} is immune to mind spells",
    "{target} is immune to {spell}",
    "{spell} can only target enemies",
    "{spell} can only target allies",
    "{target} cannot receive its own {spell}",
    "{target} already has {effect}",
    "{target} cannot be healed",
    "{target} is at full health",
    "{target} has no fallen creatures",
    "{target} cannot be resurrected",
    "{spell} can only be gifted up to level {level}",
    "{spell} needs a creature of the same size",
    "{target} is out of reach",
] as const;
