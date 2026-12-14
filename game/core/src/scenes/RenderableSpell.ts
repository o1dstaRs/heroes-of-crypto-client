/*
 * -----------------------------------------------------------------------------
 * Pixi drop-in replacement for RenderableSpell (no WebGL Sprite/Shader needed).
 * -----------------------------------------------------------------------------
 */

import { Container, Graphics, Point, Sprite as PixiSprite, Text, TextStyle, Texture } from "pixi.js";
import {
    AllAbilities,
    calculateSpellDamage,
    isOffensiveSpellMultiplier,
    maximumElementalSpellDamage,
    fireforgedSwordPower,
    FireWallHelper,
    RESURRECTION_POWER_FACTOR,
    HoCConstants,
    HoCMath,
    ISpellParams,
    Spell,
    SpellElement,
    SpellMultiplierType,
    SpellPowerType,
} from "@heroesofcrypto/common";
import { HOC_NUMERIC_GEORGIA_FONT_FAMILY } from "../fontFamilies";
import { t, tf } from "../i18n/i18n";
import type { ISpellEffectSummary } from "./VisibleState";

export enum BookPosition {
    ONE = 1,
    TWO = 2,
    THREE = 3,
    FOUR = 4,
    FIVE = 5,
    SIX = 6,
}

// Coordinates are local to the centered 1536x1024 book texture (origin = book centre / spine).
// Measured off that art, each parchment page spans local x -451..-16 and +15..+453, and both pages
// run y -392..+355. Page centres are therefore ±234 (cell centre = X + CELL/2) with a shared
// vertical centre of -18. The cell column on each page and the 3-row stack are centred against
// those so the spells sit squarely on the parchment, not drifting left or hanging past the border.
// The wider book replaced the old square 1024x1024 one, which had its pages at ±206 / y -35.
// Each parchment page's usable vertical span (-392..355) is split into three equal 249px rows.
// Cards sit at those row centres and use the full available width rather than the old inset column.
const BOOK_POSITION_LEFT_X = -356;
const BOOK_POSITION_RIGHT_X = 113;
const BOOK_POSITION_TOP_Y = -370;
const BOOK_POSITION_ROW_STEP = 249;
const BOOK_CELL_SIZE = 220;
const BOOK_CELL_OFFSET_X = 8; // nudge the scroll-like spell cell (drawn under each spell) right...
const BOOK_CELL_OFFSET_Y = -9; // ...and up a little
// The artwork is 6% larger than the original 120px square. Shift it by half the growth so its
// visual centre stays in exactly the same place inside the ornate frame.
const BOOK_SPELL_SIZE = 127.2;
const BOOK_ICON_OFFSET_X = 71.4;
const BOOK_ICON_OFFSET_Y = 30.4;
const BOOK_TITLE_MARGIN_X = 11;
const BOOK_TITLE_MARGIN_BOTTOM = 18;
// Literal stack rail cropped from the approved variant-2 mock-up. Its proportions and the normalized
// fill coordinates below come directly from that source image, so dynamic pips sit inside the five
// antique slots instead of approximating them with vector rectangles.
const BOOK_STACK_RAIL_X = 44;
const BOOK_STACK_RAIL_Y = 32;
const BOOK_STACK_RAIL_HEIGHT = 124;
const BOOK_STACK_RAIL_WIDTH = (BOOK_STACK_RAIL_HEIGHT * 75) / 490;
const BOOK_STACK_SLOT_STEP = BOOK_STACK_RAIL_HEIGHT / HoCConstants.MAX_UNIT_STACK_POWER;
const BOOK_STACK_FILL_WIDTH = BOOK_STACK_RAIL_WIDTH * 0.68;
const BOOK_STACK_FILL_HEIGHT = BOOK_STACK_SLOT_STEP * 0.74;
const BOOK_STACK_FILL_X = BOOK_STACK_RAIL_X + (BOOK_STACK_RAIL_WIDTH - BOOK_STACK_FILL_WIDTH) / 2;
const BOOK_STACK_FILL_BOTTOM_Y =
    BOOK_STACK_RAIL_Y +
    BOOK_STACK_SLOT_STEP * (HoCConstants.MAX_UNIT_STACK_POWER - 1) +
    (BOOK_STACK_SLOT_STEP - BOOK_STACK_FILL_HEIGHT) / 2;
// The right side is narrowed so the icon-to-frame gap mirrors the frame-to-stack-rail gap.
const HOVER_FRAME_EXTRA_RIGHT = 23;
// The approved wax seal is 20% smaller than the previous 56px treatment.
const BOOK_AMOUNT_SEAL_SIZE = 44.8;
const BOOK_AMOUNT_SEAL_SCALE = BOOK_AMOUNT_SEAL_SIZE / 56;

// "Old book" styling: a gentle warm/sepia multiply tint so the art and name read as ink on aged
// parchment (not stark white), plus a soft brown shadow cast under each spell image so it looks like
// it rests on the page rather than floating.
const AGED_ICON_TINT = 0xf4ead6;
// Fallback line height used when text measurement is unavailable (headless runner / webfont not yet
// resolved) — close to the rendered height of the title at its designed size.
const BOOK_TITLE_NOMINAL_HEIGHT = 32;
// Spell-name text. Dark gold on the aged-parchment card, brightening on hover and dulling to a faded
// brown when the spell can't be cast. Set as the TEXT FILL (not a tint of white) so the ink colour is the
// real thing rather than a multiply that washes out on the lighter parts of the card.
const SPELL_TITLE_FILL = 0x4a3410;
const SPELL_TITLE_FILL_HOVER = 0x6d4d18;
const SPELL_TITLE_FILL_DISABLED = 0x3a3024;
const CARD_FRAME_TOP_OFFSET = 5;
const CARD_FRAME_HEIGHT = 204;
// The enlarged card plus its hover state stays inside one 249px row even after the subtle page tilt.
const BOOK_CARD_LAYOUT_SCALE = 1.148;
const HOVER_CARD_SCALE = 1.02;
const BOOK_PAGE_TILT_RADIANS = Math.PI / 720;

/** Same rounding the engine uses when it stores a Tome-amplified buff power. */
const formatShownPower = (power: number): string => String(Number(power.toFixed(4)));

/**
 * Tome of Amplification's multiply, matching the cast. 35 on a power of 30 is 40.5.
 * A missing or non-positive tome leaves the power alone.
 */
const amplifiedBuffPower = (basePower: number, tomePercent: number): number => {
    if (!Number.isFinite(basePower) || basePower === 0) {
        return basePower;
    }
    if (!Number.isFinite(tomePercent) || tomePercent <= 0) {
        return basePower;
    }
    return Number((basePower * (1 + tomePercent / 100)).toFixed(4));
};

export type DigitTextureMap = Map<number, Texture>;

export interface ISpellHoverDetails {
    information: string[];
    effectSummary?: ISpellEffectSummary;
}

export class PixiRenderableSpell extends Spell {
    /** One transform root lets hover scale the complete card as a single object. */
    private readonly cardContainer: Container;
    /** Visuals */
    private readonly bgSprite: PixiSprite;
    private readonly iconSprite: PixiSprite;
    private readonly amountScrollSprite?: PixiSprite;
    private readonly innerFrameSprite?: PixiSprite;
    private readonly stackRailSprite?: PixiSprite;
    private readonly stackFillSprites: readonly PixiSprite[];
    private readonly stackFillGreenTexture?: Texture;
    private readonly stackFillRedTexture?: Texture;
    /**
     * Spell name drawn as TEXT rather than a pre-baked "<spell>_font" strip. Those strips had to be
     * hand-authored per spell, and a missing one silently dropped the whole spell from the book (the
     * constructor could not build without its texture) — which is exactly how Wandering Mage shipped with an
     * empty spellbook. Rendering the name means a new spell needs no art beyond its icon.
     */
    private readonly titleText: Text;
    /** Column of stacks — drawn with Graphics for perf */
    private stackColumnGfx: Graphics;
    private amountBadgeGfx: Graphics;
    private disabledOverlayGfx: Graphics;
    private hoverFrameGfx: Graphics;
    /** Soft brown drop-shadow drawn behind the spell image (old-book look). */
    private iconShadowGfx: Graphics;
    private amountText: Text;
    private highlighted = false;
    private pageVisible = false;
    private lastFrameRender?: { cellX: number; cellY: number; enabled: boolean; amountRemaining: number };
    /** Cached hover rect */
    private xMin = 0;
    private xMax = 0;
    private yMin = 0;
    private yMax = 0;
    /**
     * Full card in the card container's local space, including the printed name and the wax-seal overhang.
     * The inner frame stops above the name, so a name click used to miss and close the book.
     */
    private cardHitLocal?: { left: number; top: number; right: number; bottom: number };
    private readonly hoverProbe = new Point();
    /**
     * @param spellParams ISpellParams used by the game logic
     * @param layer Container to attach all sub-sprites
     * @param textures Must include spell_cell_260. stack_green/red are optional and unused in this Pixi version.
     * @param iconTexture The spell icon texture (equivalent to old `sprite`)
     * @param digits Map<number, Texture> for 0..9 (and optionally -1 special)
     */
    public constructor(
        spellParams: ISpellParams,
        layer: Container,
        textures: {
            spell_cell_260: Texture;
            stack_green?: Texture; // optional, not used (we draw with Graphics)
            stack_red?: Texture; // optional, not used (we draw with Graphics)
            scrollBadge?: Texture;
            innerFrame?: Texture;
            stackRail?: Texture;
            stackFillGreen?: Texture;
            stackFillRed?: Texture;
        },
        iconTexture: Texture,
        _digits: DigitTextureMap,
    ) {
        super(spellParams);

        this.cardContainer = new Container();
        layer.addChild(this.cardContainer);
        this.bgSprite = new PixiSprite(textures.spell_cell_260);
        this.bgSprite.anchor.set(0, 0);

        this.iconSprite = new PixiSprite(iconTexture);
        this.iconSprite.anchor.set(0.5);

        if (textures.scrollBadge) {
            this.amountScrollSprite = new PixiSprite(textures.scrollBadge);
            this.amountScrollSprite.anchor.set(0.5);
            this.amountScrollSprite.visible = false;
        }
        if (textures.innerFrame) {
            this.innerFrameSprite = new PixiSprite(textures.innerFrame);
            this.innerFrameSprite.anchor.set(0, 0);
            this.innerFrameSprite.visible = false;
        }
        this.stackFillGreenTexture = textures.stackFillGreen;
        this.stackFillRedTexture = textures.stackFillRed;
        if (textures.stackRail) {
            this.stackRailSprite = new PixiSprite(textures.stackRail);
            this.stackRailSprite.anchor.set(0, 0);
            this.stackRailSprite.visible = false;
        }
        if (textures.stackFillGreen) {
            this.stackFillSprites = Array.from(
                { length: HoCConstants.MAX_UNIT_STACK_POWER },
                () => new PixiSprite(textures.stackFillGreen),
            );
            for (const fill of this.stackFillSprites) {
                fill.anchor.set(0, 0);
                fill.visible = false;
            }
        } else {
            this.stackFillSprites = [];
        }

        // Serif to match the aged-parchment spellbook; the previous strips were a bold serif too, so the
        // book keeps its look. Fitted to the cell width in renderOnPage rather than wrapped, so a long
        // name ("Spiritual Armor") shrinks instead of spilling out of its cell or clipping.
        this.titleText = new Text({
            text: t(spellParams.spellProperties.name),
            style: new TextStyle({
                fill: SPELL_TITLE_FILL,
                fontFamily: HOC_NUMERIC_GEORGIA_FONT_FAMILY,
                fontSize: 26,
                fontWeight: "800",
                align: "center",
            }),
        });
        this.titleText.anchor.set(0.5, 0);

        this.bgSprite.visible = false;
        this.iconSprite.visible = false;
        this.titleText.visible = false;

        this.stackColumnGfx = new Graphics();
        this.amountBadgeGfx = new Graphics();
        this.disabledOverlayGfx = new Graphics();
        this.hoverFrameGfx = new Graphics();
        this.iconShadowGfx = new Graphics();
        this.amountText = new Text({
            text: "",
            style: new TextStyle({
                fill: 0xf1dfb5,
                fontFamily: HOC_NUMERIC_GEORGIA_FONT_FAMILY,
                fontSize: 25 * BOOK_AMOUNT_SEAL_SCALE,
                fontWeight: "700",
            }),
        });
        this.amountText.anchor.set(0.5);
        this.amountText.visible = false;

        this.cardContainer.addChild(
            // Glow first so it sits behind every part of the spell card.
            this.hoverFrameGfx,
            this.iconShadowGfx,
            this.bgSprite,
            ...(this.innerFrameSprite ? [this.innerFrameSprite] : []),
            this.iconSprite,
        );
        if (this.stackRailSprite) this.cardContainer.addChild(this.stackRailSprite);
        if (this.stackFillSprites.length) this.cardContainer.addChild(...this.stackFillSprites);
        this.cardContainer.addChild(this.titleText, this.stackColumnGfx, this.disabledOverlayGfx);
        // The seal is intentionally the final visual layer: icon art, frame and hover content may never crop it.
        if (this.amountScrollSprite) this.cardContainer.addChild(this.amountScrollSprite);
        this.cardContainer.addChild(this.amountBadgeGfx, this.amountText);
    }
    /** Old API parity */
    public getSprite(): PixiSprite {
        return this.iconSprite;
    }
    public cleanupPagePosition(): void {
        if (!this.pageVisible) return;
        this.pageVisible = false;
        this.xMin = this.xMax = this.yMin = this.yMax = 0;
        this.bgSprite.visible = false;
        this.iconSprite.visible = false;
        if (this.amountScrollSprite) this.amountScrollSprite.visible = false;
        if (this.innerFrameSprite) this.innerFrameSprite.visible = false;
        if (this.stackRailSprite) this.stackRailSprite.visible = false;
        for (const fill of this.stackFillSprites) fill.visible = false;
        this.titleText.visible = false;
        this.stackColumnGfx.clear();
        this.amountBadgeGfx.clear();
        this.disabledOverlayGfx.clear();
        this.hoverFrameGfx.clear();
        this.iconShadowGfx.clear();
        this.amountText.visible = false;
        this.highlighted = false;
        this.lastFrameRender = undefined;
        this.cardHitLocal = undefined;
        this.cardContainer.pivot.set(0, 0);
        this.cardContainer.position.set(0, 0);
        this.cardContainer.scale.set(1);
        this.cardContainer.rotation = 0;
    }
    public setHighlighted(highlighted: boolean): void {
        if (this.highlighted === highlighted) return;
        this.highlighted = highlighted;
        if (this.lastFrameRender) {
            this.renderBaseCardFrame(
                this.lastFrameRender.cellX,
                this.lastFrameRender.cellY,
                this.lastFrameRender.enabled,
            );
        }
    }
    public syncAmount(amountRemaining: number): void {
        this.amountRemaining = Math.max(0, Math.floor(amountRemaining));
    }
    public canUse(ownerStackPower: number): boolean {
        return this.amountRemaining > 0 && ownerStackPower >= this.getMinimalCasterStackPower();
    }
    /**
     * Power a non-healing buff is stored at after Tome of Amplification. Healing, resurrection and
     * debuffs keep the configured number. A missing tome leaves the power alone.
     */
    private shownBuffPower(tomePercent: number): number {
        if (
            !this.isBuff() ||
            this.getPowerType() === SpellPowerType.HEAL ||
            this.getPowerType() === SpellPowerType.RESURRECT
        ) {
            return this.getPower();
        }
        return amplifiedBuffPower(this.getPower(), tomePercent);
    }
    /**
     * Rewrite a hardcoded base power ("Adds 30%") to the amplified one. The last line is the duration
     * and stays put, the same way the cast rewrites the applied buff. "{}" is filled by the caller.
     */
    private withAmplifiedPowerText(descriptions: readonly string[], tomePercent: number): string[] {
        const base = this.getPower();
        const shown = this.shownBuffPower(tomePercent);
        if (shown === base) {
            return descriptions.slice();
        }
        const source = formatShownPower(base);
        const amplified = formatShownPower(shown);
        const pattern = new RegExp(`\\b${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
        return descriptions.map((description, index) =>
            index === descriptions.length - 1 ? description : description.replace(pattern, amplified),
        );
    }
    /**
     * @param casterMagicDamageBonusPercentage the caster's total magic-damage bonus (Empower augment/spell
     *        plus Sylvan Focus). Every damage figure printed below is raised by it through the same helpers
     *        the engine uses, so the card cannot promise a different number from the cast.
     * @param casterHealingBonusPercentage artifact-driven healing and resurrection bonus (Holy Cross).
     * @param casterTomeBuffPercentage Tome of Amplification's stored percent. 0 when the army has no tome.
     *        Non-healing buffs are shown at that raise, the same multiply the cast stores. A Fireforged
     *        Sword's 20 becomes 28 at 40. Magic-damage bonuses do not enter that percentage.
     */
    public getHoverInfo(
        ownerStackPower: number,
        casterAmountAlive: number,
        casterCumulativeMaxHp: number,
        casterLuck?: number,
        casterMagicDamageBonusPercentage = 0,
        casterHealingBonusPercentage = 0,
        casterTomeBuffPercentage = 0,
    ): string[] {
        return this.getHoverDetails(
            ownerStackPower,
            casterAmountAlive,
            casterCumulativeMaxHp,
            casterLuck,
            casterMagicDamageBonusPercentage,
            casterHealingBonusPercentage,
            casterTomeBuffPercentage,
        ).information;
    }
    /**
     * Builds both the full rules text and its scan-friendly numeric headline from the same calculated values.
     * Keeping them together prevents a highlighted value from drifting away from what the description promises.
     */
    public getHoverDetails(
        ownerStackPower: number,
        casterAmountAlive: number,
        casterCumulativeMaxHp: number,
        casterLuck?: number,
        casterMagicDamageBonusPercentage = 0,
        casterHealingBonusPercentage = 0,
        casterTomeBuffPercentage = 0,
    ): ISpellHoverDetails {
        const details = this.buildHoverDetails(
            ownerStackPower,
            casterAmountAlive,
            casterCumulativeMaxHp,
            casterLuck,
            casterMagicDamageBonusPercentage,
            casterHealingBonusPercentage,
            casterTomeBuffPercentage,
        );
        // The name and the description lines are game data, filled with live numbers: the dictionary's
        // templates translate them line by line. Lines written here are already translated.
        return { ...details, information: details.information.map((line) => t(line)) };
    }
    private buildHoverDetails(
        ownerStackPower: number,
        casterAmountAlive: number,
        casterCumulativeMaxHp: number,
        casterLuck: number | undefined,
        casterMagicDamageBonusPercentage: number,
        casterHealingBonusPercentage: number,
        casterTomeBuffPercentage: number,
    ): ISpellHoverDetails {
        const lines = [this.getName(), tf("Scrolls: {count}", { count: this.amountRemaining })];
        if (this.amountRemaining <= 0) {
            lines.push(t("No scrolls left"));
        }
        const minimalStackPower = this.getMinimalCasterStackPower();
        if (minimalStackPower > 1) {
            // Always on the card (owner 2026-08-07): the gate used to surface only once the caster was
            // ALREADY failing it, so players never learned up front why a spell would refuse later. A
            // trivial requirement of 1 stays silent; an unmet one also states the caster's own power.
            lines.push(
                ownerStackPower < minimalStackPower
                    ? tf("Requires stack power {power} — yours is {own}", {
                          power: minimalStackPower,
                          own: ownerStackPower,
                      })
                    : tf("Requires stack power {power}", { power: minimalStackPower }),
            );
        } else if (ownerStackPower < minimalStackPower) {
            lines.push(tf("Requires stack power {power}", { power: minimalStackPower }));
        }
        // Use the same luck and Tome bonus for the card that the cast uses for its rolls.
        if (this.getName() === "Craft" && casterLuck !== undefined) {
            const c = AllAbilities.getCraftChances(casterLuck, casterTomeBuffPercentage);
            return {
                information: [
                    ...lines,
                    t("Craft allies in a 2x2 area. Each ally:"),
                    tf("Double Attack: {value}%", { value: c.double }),
                    tf("Frozen weapon: {value}%", { value: c.frozen }),
                    tf("Stun: {value}%", { value: c.stun }),
                    tf("Nothing: {value}%", { value: c.nothing }),
                ],
            };
        }
        // Armor Rune / Weapon: the "{}" in the desc is the applied buff's running total (filled per-unit in
        // the Buffs section), not a cast-time value — show a clean spell blurb here instead of an empty "+ armor".
        if (this.getName() === "Armor Rune" || this.getName() === "Weapon Rune") {
            const armor = this.getName() === "Armor Rune";
            return {
                information: [
                    ...lines,
                    armor ? t("50% chance per cast to add +1 armor.") : t("50% chance per cast to add +1 attack."),
                    t("The bonus stacks on the target."),
                    t("Failed casts add +0 and keep existing bonuses."),
                ],
                effectSummary: {
                    kind: "buff",
                    label: armor ? t("armor rune") : t("attack rune"),
                    value: tf("{value}% chance", { value: 50 }),
                    detail: armor ? t("Adds +1 armor") : t("Adds +1 attack"),
                },
            };
        }
        // Magic Mirror and Mass Magic Mirror reflect a flat share of the buff's power (40 / 32), not a
        // stack-scaled share — that scaling belongs to the Magic Dragon's Magic Reflection ability.
        // Tome of Amplification raises the stored power (40 → 54, 32 → 43.2). getMagicMirrorPower floors it.
        if (this.getName() === "Magic Mirror" || this.getName() === "Mass Magic Mirror") {
            const reflected = Math.max(0, Math.min(100, Math.floor(this.shownBuffPower(casterTomeBuffPercentage))));
            return {
                information: [...lines, ...this.getDesc().map((line) => line.replace(/\{\}/g, reflected.toString()))],
                effectSummary: {
                    kind: "buff",
                    label: t("Reflection"),
                    value: `${reflected}%`,
                    detail: t("Damage and debuff reflection"),
                },
            };
        }

        // Fire Wall burns a share of whatever walks into it, and the share is fixed when the wall is LIT —
        // so the card prints the Empower-raised percentage the cast will bake into the flames.
        if (this.getName() === "Fire Wall") {
            const burn = FireWallHelper.fireWallBurnPercentage(casterMagicDamageBonusPercentage);
            return {
                information: [...lines, ...this.getDesc().map((line) => line.replace(/\{\}/g, burn.toString()))],
                effectSummary: {
                    kind: "damage",
                    label: t("Damage per cell"),
                    value: tf("{value}% max HP", { value: burn }),
                    detail: t("Friend or foe"),
                },
            };
        }
        // Fireforged Sword's share is its own power. Magic-damage bonuses do not raise it. Tome of
        // Amplification does: the cast stores 30 instead of 20, and the card has to say that.
        if (this.getName() === "Fireforged Sword") {
            const bonus = fireforgedSwordPower(this.shownBuffPower(casterTomeBuffPercentage));
            return {
                information: [...lines, ...this.getDesc().map((line) => line.replace(/\{\}/g, bonus.toString()))],
                effectSummary: {
                    kind: "buff",
                    label: t("Bonus fire damage"),
                    value: tf("{value}% of hit", { value: bonus }),
                    detail: t("Melee, ranged and area"),
                },
            };
        }
        if (this.getName() === "Smoke") {
            return {
                information: [...lines, ...this.getDesc()],
                effectSummary: {
                    kind: "debuff",
                    label: t("Ranged damage"),
                    value: "−50%",
                    detail: t("When the shot crosses smoke"),
                },
            };
        }
        // Wind Flow's armor is amplified for the caster's own flyers; the movement penalty stays at the
        // spell's own power. Both numbers are the same digit, so a blanket replace would speed the slow up too.
        if (this.getName() === "Wind Flow") {
            const armor = formatShownPower(this.shownBuffPower(casterTomeBuffPercentage));
            const slow = formatShownPower(this.getPower());
            return {
                information: [
                    ...lines,
                    ...this.getDesc().map((line) =>
                        line
                            .replace(/gain \d+(?:\.\d+)?/, `gain ${armor}`)
                            .replace(/losing \d+(?:\.\d+)?/, `losing ${slow}`),
                    ),
                ],
            };
        }
        // Helping Hand's gift is amplified and the caster's own loss is not. The one number in the
        // text is the gift, so say what the caster still pays or the card reads as if both moved.
        if (this.getName() === "Helping Hand") {
            const gift = this.shownBuffPower(casterTomeBuffPercentage);
            const paid = this.getPower();
            const body = this.withAmplifiedPowerText(this.getDesc(), casterTomeBuffPercentage);
            if (gift !== paid) {
                body.splice(
                    Math.max(0, body.length - 1),
                    0,
                    tf("The caster still loses {value}%.", { value: formatShownPower(paid) }),
                );
            }
            return {
                information: [...lines, ...body],
                effectSummary: {
                    kind: "buff",
                    label: t("Buff"),
                    value: `+${formatShownPower(gift)}%`,
                },
            };
        }

        // Fill the description's "{}" placeholder with the caster-scaled value (the actual hp healed,
        // wolves summoned, etc.), matching how the legacy spell book rendered it.
        //
        // Default to the spell's OWN power so a flat NO_MULTIPLIER spell still prints its number. Without
        // this the placeholder resolved to an empty string and the card read "Adds % to all magic damage"
        // — every existing flat spell hid the gap by hardcoding the figure in its text instead of using a
        // placeholder, so Empower was the first to expose it.
        const shownPower = this.shownBuffPower(casterTomeBuffPercentage);
        let replaceBy = shownPower ? formatShownPower(shownPower) : "";
        // Appended after the description: what the printed damage is NOT. See the offensive branch below.
        let damageBand: string | undefined;
        let effectSummary: ISpellEffectSummary | undefined;
        const healingFactor = 1 + casterHealingBonusPercentage / 100;
        if (this.getMultiplierType() === SpellMultiplierType.UNIT_AMOUNT) {
            // Battle Roar stores one step per creature in the stack, then the tome scales that total.
            const heads = casterAmountAlive;
            replaceBy = formatShownPower(
                this.isBuff() &&
                    this.getPowerType() !== SpellPowerType.HEAL &&
                    this.getPowerType() !== SpellPowerType.RESURRECT
                    ? amplifiedBuffPower(heads, casterTomeBuffPercentage)
                    : heads,
            );
        } else if (this.getMultiplierType() === SpellMultiplierType.UNIT_AMOUNT_POWER) {
            const factor = this.getPowerType() === SpellPowerType.HEAL ? healingFactor : 1;
            replaceBy = Math.floor(casterAmountAlive * this.getPower() * factor).toString();
        } else if (this.getMultiplierType() === SpellMultiplierType.UNIT_CUMULATIVE_MAX_HP) {
            // Resurrection is the only spell on this multiplier, and its budget is the caster's cumulative
            // max hp scaled by RESURRECTION_POWER_FACTOR — the same figure the cast spends. Printing the
            // bare cumulative hp understated the card by a third once that factor landed. Holy Cross scales
            // the same budget again; its bonus is passed in above so the headline remains cast-accurate.
            replaceBy = Math.floor(casterCumulativeMaxHp * RESURRECTION_POWER_FACTOR * healingFactor).toString();
        } else if (isOffensiveSpellMultiplier(this.getMultiplierType())) {
            // Offensive spells: the card shows the FINISHED damage, not the formula, and it comes from the
            // engine's own helper so the page can never promise a number the cast will not deal. Head-count
            // times power, for every damage spell in the game — stack power is never a factor (owner call
            // 2026-09-19). Pre-resistance by definition: the target is not known until the player aims.
            const cardDamage = calculateSpellDamage(
                this.getMultiplierType(),
                this.getPower(),
                casterAmountAlive,
                casterMagicDamageBonusPercentage,
            );
            replaceBy = cardDamage.toString();
            effectSummary = {
                kind: "damage",
                label: t("Spell damage"),
                value: cardDamage.toString(),
                detail: t("Before resistance and element"),
            };
            // ...and then says so. The figure above is PRE-DEFENCE — the target is not known until the player
            // aims — but it was printed bare, as though it were the damage. It is not even an upper bound:
            // measured over 5,624 casts it was wrong for 4,967 of them, and against a countered element it
            // UNDERSTATES by a third (a card reading 300 dealing 450). So the card states the band it can
            // actually land in, with both ends taken from the same element table the cast resolves through:
            // nothing at all against the element that shrugs it off (or a 100%-resistant target), half again
            // as much against the element it counters. The aim hover then names the exact figure per target.
            const elemental = this.getElement() !== SpellElement.NO_ELEMENT;
            const maximum = maximumElementalSpellDamage(cardDamage, this.getElement());
            damageBand = elemental
                ? tf("A target takes 0 to {maximum} of it, by its element and magic resistance.", { maximum })
                : tf("A target takes 0 to {maximum} of it, by its magic resistance.", { maximum });
        }
        const desc = this.withAmplifiedPowerText(this.getDesc(), casterTomeBuffPercentage).map((descStr) =>
            descStr.replace(/\{\}/g, replaceBy),
        );
        if (this.getPowerType() === SpellPowerType.HEAL) {
            effectSummary = {
                kind: "healing",
                label: this.getName() === "Mass Heal" ? t("Healing per ally") : t("Healing"),
                value: tf("{value} HP", { value: replaceBy }),
            };
        } else if (this.getPowerType() === SpellPowerType.RESURRECT) {
            effectSummary = {
                kind: "healing",
                label: t("Resurrection"),
                value: tf("Up to {value} HP", { value: replaceBy }),
            };
        } else if (
            !effectSummary &&
            this.getPower() > 0 &&
            this.getDesc().some((description) => description.includes("%"))
        ) {
            effectSummary = {
                kind: this.isBuff() ? "buff" : "debuff",
                label: this.isBuff() ? t("Buff") : t("Debuff"),
                value: `${this.isBuff() ? "+" : "−"}${formatShownPower(shownPower)}%`,
            };
        }
        return { information: [...lines, ...desc, ...(damageBand ? [damageBand] : [])], effectSummary };
    }
    public isHover(globalMouse: HoCMath.XY, ownerStackPower: number, includeUnavailable = false): boolean {
        if (!this.iconSprite.visible) {
            return false;
        }
        if (!includeUnavailable && !this.canUse(ownerStackPower)) return false;

        const containsPointer = (bounds: { minX: number; maxX: number; minY: number; maxY: number }): boolean =>
            globalMouse.x >= bounds.minX &&
            globalMouse.x <= bounds.maxX &&
            globalMouse.y >= bounds.minY &&
            globalMouse.y <= bounds.maxY;

        // The caller deliberately supplies screen/global coordinates. The card rect is stored in the
        // container's local space and converted here, so the page tilt and hover scale stay in the test.
        if (this.pointerInCard(globalMouse)) return true;
        if (this.innerFrameSprite && containsPointer(this.innerFrameSprite.getBounds())) return true;
        if (containsPointer(this.iconSprite.getBounds())) return true;
        if (this.stackRailSprite && containsPointer(this.stackRailSprite.getBounds())) return true;
        return this.amountScrollSprite ? containsPointer(this.amountScrollSprite.getBounds()) : false;
    }
    /** True when the pointer is inside the whole card, name included, after the container's transform. */
    private pointerInCard(globalMouse: HoCMath.XY): boolean {
        const hit = this.cardHitLocal;
        if (!hit) return false;
        const local = this.cardContainer.toLocal(globalMouse, undefined, this.hoverProbe);
        return local.x >= hit.left && local.x <= hit.right && local.y >= hit.top && local.y <= hit.bottom;
    }
    public getOnPagePosition(): HoCMath.XY[] {
        return [
            { x: this.xMin, y: this.yMin },
            { x: this.xMax, y: this.yMax },
        ];
    }
    /**
     * Places everything visually to a “book slot” and renders:
     * - background cell
     * - icon
     * - title strip
     * - numeric counter (digits)
     * - stack column (green/red style)
     */
    public renderOnPage(bookPosition: BookPosition, ownerStackPower: number): void {
        const page = Math.ceil(bookPosition / 3);
        const mod = bookPosition % 3;
        const pagePosition = mod || 3;

        const cellX = page === 1 ? BOOK_POSITION_LEFT_X : BOOK_POSITION_RIGHT_X;
        const cellY = BOOK_POSITION_TOP_Y + (pagePosition - 1) * BOOK_POSITION_ROW_STEP;
        const hasScrolls = this.amountRemaining > 0;
        const hasStackPower = ownerStackPower >= this.getMinimalCasterStackPower();
        const enabled = hasScrolls && hasStackPower;
        this.pageVisible = true;
        // The book outlives a language change; a renamed title has to be laid out again.
        const title = t(this.getName());
        if (this.titleText.text !== title) {
            this.titleText.text = title;
            this.lastFrameRender = undefined;
        }
        const previousRender = this.lastFrameRender;
        if (
            previousRender?.cellX === cellX &&
            previousRender.cellY === cellY &&
            previousRender.enabled === enabled &&
            previousRender.amountRemaining === this.amountRemaining
        ) {
            return;
        }
        const iconX = cellX + BOOK_ICON_OFFSET_X;
        const iconY = cellY + BOOK_ICON_OFFSET_Y;

        // Reset before laying out a reused card; renderBaseCardFrame reapplies the centred hover scale.
        this.cardContainer.pivot.set(0, 0);
        this.cardContainer.position.set(0, 0);
        this.cardContainer.scale.set(1);
        // Mirror the slight perspective around the spine so cards follow each parchment page naturally.
        this.cardContainer.rotation = page === 1 ? BOOK_PAGE_TILT_RADIANS : -BOOK_PAGE_TILT_RADIANS;

        // Background cell — the scroll-like plate that sits under each spell.
        this.bgSprite.width = BOOK_CELL_SIZE;
        this.bgSprite.height = BOOK_CELL_SIZE;
        this.bgSprite.x = cellX + BOOK_CELL_OFFSET_X;
        this.bgSprite.y = cellY + BOOK_CELL_OFFSET_Y;

        // Icon (main sprite)
        this.iconSprite.width = BOOK_SPELL_SIZE;
        this.iconSprite.height = BOOK_SPELL_SIZE;
        this.iconSprite.position.set(iconX + BOOK_SPELL_SIZE / 2, iconY + BOOK_SPELL_SIZE / 2);
        // Hover rect cache (icon bounds)
        this.xMin = iconX;
        // Include the seal overhang in the interactive bounds even though the frame itself is narrower.
        this.xMax = cellX + BOOK_CELL_SIZE + HOVER_FRAME_EXTRA_RIGHT + 16;
        this.yMin = iconY;
        this.yMax = iconY + BOOK_SPELL_SIZE;

        // Keep long spell names inside the cell instead of matching the smaller icon width.
        // Fit-to-width: scale down only (never up), so short names keep the designed size and long ones
        // stay inside their cell. Height is whatever the font needs, bottom-aligned like the old strip.
        const outerFrameWidth = BOOK_CELL_SIZE + HOVER_FRAME_EXTRA_RIGHT + 10;
        const titleMaxWidth = outerFrameWidth - BOOK_TITLE_MARGIN_X * 2;
        this.titleText.scale.set(1);
        // Reading .width/.height MEASURES the text, which needs a canvas 2D context. That is missing in a
        // headless test runner and can also fail in a browser before the webfont resolves. Neither is a
        // reason to lose the spellbook: fall back to unscaled, bottom-aligned by a nominal line height, so
        // the name still renders and only the fit-to-width refinement is skipped.
        let titleHeight = BOOK_TITLE_NOMINAL_HEIGHT;
        try {
            const naturalWidth = this.titleText.width || 1;
            if (naturalWidth > titleMaxWidth) {
                this.titleText.scale.set(titleMaxWidth / naturalWidth);
            }
            titleHeight = this.titleText.height || BOOK_TITLE_NOMINAL_HEIGHT;
        } catch {
            this.titleText.scale.set(1);
        }
        this.titleText.x = cellX - 5 + outerFrameWidth / 2;
        this.titleText.y = cellY + BOOK_CELL_SIZE - BOOK_TITLE_MARGIN_BOTTOM - titleHeight;

        // Visibility + alpha rules
        this.bgSprite.alpha = enabled ? 1 : 0.62;
        this.iconSprite.alpha = enabled ? 1 : 0.42;
        this.titleText.alpha = enabled ? 1 : 0.42;
        // Warm/sepia multiply so art + name look inked on aged parchment; hover stays the brighter gold.
        this.bgSprite.tint = enabled ? (this.highlighted ? 0xfff1bf : 0xffffff) : 0x858585;
        this.iconSprite.tint = enabled ? (this.highlighted ? 0xfff7cc : AGED_ICON_TINT) : 0x7a6f55;
        // Recolour the ink itself; tinting would multiply the fill and mud the gold.
        // The scroll-like background plate under each spell is intentionally hidden — only the icon and
        // title show on the book page.
        this.bgSprite.visible = false;
        if (this.innerFrameSprite) {
            this.innerFrameSprite.position.set(cellX + 4, cellY + 14);
            this.innerFrameSprite.width = BOOK_CELL_SIZE + HOVER_FRAME_EXTRA_RIGHT + 1;
            this.innerFrameSprite.height = 160;
            // Warm book-ink tint: the transparent line ornament should belong to the parchment instead of
            // reading as a cold blue/grey overlay. There is still no card fill or shadow behind it.
            this.innerFrameSprite.alpha = enabled ? 0.67 : 0.28;
            this.innerFrameSprite.tint = enabled ? 0xa1713b : 0x74583a;
            this.innerFrameSprite.visible = true;
        }
        this.iconSprite.visible = true;
        this.titleText.visible = true;

        this.iconShadowGfx.clear();
        this.renderDisabledOverlay(iconX, iconY, !enabled);
        this.renderBaseCardFrame(cellX, cellY, enabled);

        // Number of casts remaining.
        this.renderAmount(cellX, cellY, enabled);

        // Stack column
        this.renderStackColumn(cellX, cellY, ownerStackPower, hasScrolls);
    }
    private renderAmount(cellX: number, cellY: number, enabled: boolean): void {
        const label = String(this.amountRemaining);
        // Blank wax seal extracted from the approved concept. The number stays live text so one asset can
        // represent every remaining-cast value.
        const frameRight = cellX - 5 + BOOK_CELL_SIZE + HOVER_FRAME_EXTRA_RIGHT + 10;
        // Overlap the newly narrowed upper-right corner exactly like a wax seal pressed onto the frame.
        const centerX = frameRight - 12;
        const centerY = cellY + CARD_FRAME_TOP_OFFSET + 14 + CARD_FRAME_HEIGHT * 0.05;
        const visualAlpha = enabled ? 0.83 : 0.43;

        this.amountBadgeGfx.clear();
        if (this.amountScrollSprite) {
            this.amountScrollSprite.position.set(centerX, centerY);
            this.amountScrollSprite.width = BOOK_AMOUNT_SEAL_SIZE;
            this.amountScrollSprite.height = BOOK_AMOUNT_SEAL_SIZE;
            this.amountScrollSprite.alpha = visualAlpha;
            this.amountScrollSprite.tint = enabled ? 0xffffff : 0x8c8274;
            this.amountScrollSprite.visible = true;
        }

        this.amountText.text = label;
        // This method runs every rendered frame while the book is open. Keep Pixi's existing style object
        // and update the two live values rather than allocating (and invalidating) a TextStyle per spell.
        this.amountText.style.fill = enabled ? 0xf1dfb5 : 0xb7a383;
        this.amountText.style.fontSize = (label.length > 2 ? 17 : 25) * BOOK_AMOUNT_SEAL_SCALE;
        this.amountText.position.set(centerX, centerY + 1);
        this.amountText.alpha = enabled ? 0.93 : 0.63;
        this.amountText.visible = true;
    }
    private renderStackColumn(cellX: number, cellY: number, ownerStackPower: number, canRenderStack: boolean) {
        this.stackColumnGfx.clear();

        const useGreen = ownerStackPower >= this.getMinimalCasterStackPower();
        const fillTexture = useGreen ? this.stackFillGreenTexture : this.stackFillRedTexture;
        const alpha = canRenderStack ? 1 : 0.4;

        if (this.stackRailSprite && fillTexture && this.stackFillSprites.length) {
            this.stackRailSprite.position.set(cellX + BOOK_STACK_RAIL_X, cellY + BOOK_STACK_RAIL_Y);
            this.stackRailSprite.width = BOOK_STACK_RAIL_WIDTH;
            this.stackRailSprite.height = BOOK_STACK_RAIL_HEIGHT;
            this.stackRailSprite.alpha = alpha;
            this.stackRailSprite.tint = canRenderStack ? 0xffffff : 0x8c8274;
            this.stackRailSprite.visible = true;

            this.stackFillSprites.forEach((fill, slotIndex) => {
                const isFilled = slotIndex < this.getMinimalCasterStackPower();
                fill.texture = fillTexture;
                fill.position.set(
                    cellX + BOOK_STACK_FILL_X,
                    cellY + BOOK_STACK_FILL_BOTTOM_Y - slotIndex * BOOK_STACK_SLOT_STEP,
                );
                fill.width = BOOK_STACK_FILL_WIDTH;
                fill.height = BOOK_STACK_FILL_HEIGHT;
                fill.alpha = alpha;
                fill.visible = isFilled;
            });
            return;
        }

        // Texture-free fallback for headless tests and the first HMR frame while an asset loads.
        const barX = cellX + BOOK_STACK_FILL_X;
        const barW = BOOK_STACK_FILL_WIDTH;
        const barH = BOOK_STACK_RAIL_HEIGHT / HoCConstants.MAX_UNIT_STACK_POWER;

        for (let slotIndex = 0; slotIndex < HoCConstants.MAX_UNIT_STACK_POWER; slotIndex++) {
            const targetY = cellY + BOOK_STACK_RAIL_Y + BOOK_STACK_RAIL_HEIGHT - barH - slotIndex * barH;
            this.stackColumnGfx
                .rect(barX, targetY, barW, barH - 3)
                .fill({ color: 0x2d2417, alpha: 0.12 })
                .stroke({ width: 1.5, color: 0x6b5734, alpha: 0.32 });
        }

        const fillColor = useGreen ? 0x00aa55 : 0xaa0033;

        // Draw minimal caster stack power blocks (one per required stack)
        let stackIndex = 1;
        while (stackIndex <= this.getMinimalCasterStackPower()) {
            const targetY = cellY + BOOK_STACK_RAIL_Y + BOOK_STACK_RAIL_HEIGHT - barH - (stackIndex - 1) * barH;
            this.stackColumnGfx.rect(barX, targetY, barW, barH - 3).fill({ color: fillColor, alpha });
            stackIndex++;
        }
    }
    /** No permanent card frame: retain only a temporary hover affordance around the clickable card area. */
    private renderBaseCardFrame(cellX: number, cellY: number, enabled: boolean): void {
        this.lastFrameRender = { cellX, cellY, enabled, amountRemaining: this.amountRemaining };
        this.titleText.style.fill = enabled
            ? this.highlighted
                ? SPELL_TITLE_FILL_HOVER
                : SPELL_TITLE_FILL
            : SPELL_TITLE_FILL_DISABLED;
        const cardLeft = cellX - 5;
        const cardTop = cellY + CARD_FRAME_TOP_OFFSET;
        const cardWidth = BOOK_CELL_SIZE + HOVER_FRAME_EXTRA_RIGHT + 10;
        const cardCenterX = cardLeft + cardWidth / 2;
        const cardCenterY = cardTop + CARD_FRAME_HEIGHT / 2;
        this.cardContainer.pivot.set(cardCenterX, cardCenterY);
        this.cardContainer.position.set(cardCenterX, cardCenterY);
        this.cardContainer.scale.set(BOOK_CARD_LAYOUT_SCALE * (this.highlighted && enabled ? HOVER_CARD_SCALE : 1));

        const g = this.hoverFrameGfx;
        g.clear();
        const left = cardLeft;
        const top = cardTop;
        const width = cardWidth;
        const height = CARD_FRAME_HEIGHT;
        // Hover belongs to the complete spell card but leaves no idle outline, shadow or tinted backdrop.
        if (this.highlighted && enabled) {
            g.roundRect(left, top, width, height, 7).fill({ color: 0xffdf86, alpha: 0.07 });
            g.roundRect(left - 2, top - 2, width + 4, height + 4, 9).stroke({
                width: 1.5,
                color: 0xffe6a0,
                alpha: 0.58,
            });
        }

        // Transparent title ornaments sit directly on the page and follow the measured name width.
        let renderedTitleWidth = 92;
        let renderedTitleHeight = BOOK_TITLE_NOMINAL_HEIGHT;
        try {
            renderedTitleWidth = this.titleText.width || renderedTitleWidth;
            renderedTitleHeight = this.titleText.height || renderedTitleHeight;
        } catch {
            // The nominal dimensions keep the headless/font-loading fallback deterministic.
        }
        const alphaScale = enabled ? 1 : 0.52;
        const ruleY = this.titleText.y + renderedTitleHeight * 0.53;
        const titleCenterX = this.titleText.x;
        const titleGap = 9;
        // Match the user's vertical guides exactly: both title rules stop at the visible inner-frame edges.
        const innerFrameLeft = cellX + 4;
        const innerFrameRight = innerFrameLeft + BOOK_CELL_SIZE + HOVER_FRAME_EXTRA_RIGHT + 1;
        const leftStart = innerFrameLeft;
        const leftEnd = titleCenterX - renderedTitleWidth / 2 - titleGap;
        const rightStart = titleCenterX + renderedTitleWidth / 2 + titleGap;
        const rightEnd = innerFrameRight;
        const drawRule = (startX: number, endX: number, diamondX: number): void => {
            if (endX - startX < 7) return;
            g.moveTo(startX, ruleY)
                .lineTo(endX, ruleY)
                .stroke({ width: 0.85, color: 0x755326, alpha: 0.72 * alphaScale });
            g.poly([diamondX, ruleY - 2.2, diamondX + 2.2, ruleY, diamondX, ruleY + 2.2, diamondX - 2.2, ruleY]).fill({
                color: 0x805c2d,
                alpha: 0.82 * alphaScale,
            });
        };
        drawRule(leftStart, leftEnd, Math.max(leftStart + 4, leftEnd - 10));
        drawRule(rightStart, rightEnd, Math.min(rightEnd - 4, rightStart + 10));
        // The seal is centred 12px inside the frame's right edge and hangs past it by the rest of its radius.
        const sealOverhang = Math.max(0, BOOK_AMOUNT_SEAL_SIZE / 2 - 12);
        this.cardHitLocal = {
            left: cardLeft,
            top: cardTop,
            right: cardLeft + cardWidth + sealOverhang,
            bottom: cardTop + height,
        };
    }
    private renderDisabledOverlay(xPos: number, yPos: number, disabled: boolean): void {
        this.disabledOverlayGfx.clear();
        if (!disabled) return;

        this.disabledOverlayGfx
            .rect(xPos, yPos, BOOK_SPELL_SIZE, BOOK_SPELL_SIZE)
            .fill({ color: 0x000000, alpha: 0.24 })
            .moveTo(xPos + 12, yPos + 12)
            .lineTo(xPos + BOOK_SPELL_SIZE - 12, yPos + BOOK_SPELL_SIZE - 12)
            .stroke({ width: 5, color: 0x111111, alpha: 0.48 });
    }
    public destroy(): void {
        this.stackColumnGfx.destroy();
        this.amountBadgeGfx.destroy();
        this.disabledOverlayGfx.destroy();
        this.hoverFrameGfx.destroy();
        this.iconShadowGfx.destroy();
        this.amountText.destroy();
        this.bgSprite.destroy();
        this.iconSprite.destroy();
        this.amountScrollSprite?.destroy();
        this.innerFrameSprite?.destroy();
        this.stackRailSprite?.destroy();
        for (const fill of this.stackFillSprites) fill.destroy();
        this.titleText.destroy();
        this.cardContainer.destroy();
    }
}
