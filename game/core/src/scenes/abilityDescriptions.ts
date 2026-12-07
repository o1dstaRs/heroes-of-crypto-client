import {
    AbilityHelper,
    AllAbilities,
    EffectFactory,
    HoCConfig,
    HoCConstants,
    MAGIC_REFLECTION_ABILITY_NAME,
    SpellHelper,
    Unit,
    UnitProperties,
} from "@heroesofcrypto/common";

/**
 * Fills each ability card's {} with the unit's live numbers: its luck, stack power, the team's synergy ability power
 * and the buffs that change an ability. The web's RenderableUnit runs it after every stat refresh; the Mac app runs
 * the same code through JavaScriptCore (`game/macos/scripts/ability-descriptions.ts`), so a card reads the same on
 * both. `base` is the common Unit's own refresh, which the server also runs; it is called where the web always
 * called it, so the cards it writes can still be overwritten below.
 */
export function refreshLiveAbilityDescriptions(
    unit: Unit,
    _synergyAbilityPowerIncrease: number,
    effectFactory: EffectFactory,
    base: () => void,
): void {
    // Heavy Armor
    const heavyArmorAbility = unit.getAbility("Heavy Armor");
    if (heavyArmorAbility) {
        const percentage = Number(
            (
                ((heavyArmorAbility.getPower() + unit.getLuck() + _synergyAbilityPowerIncrease) /
                    100 /
                    HoCConstants.MAX_UNIT_STACK_POWER) *
                unit.getStackPower() *
                100
            ).toFixed(2),
        );
        setAbilityDescription(
            unit,
            heavyArmorAbility.getName(),
            heavyArmorAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Lightning Spin
    const lightningSpinAbility = unit.getAbility("Lightning Spin");
    if (lightningSpinAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(lightningSpinAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            lightningSpinAbility.getName(),
            lightningSpinAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Fire Breath
    const fireBreathAbility = unit.getAbility("Fire Breath");
    if (fireBreathAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(fireBreathAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            fireBreathAbility.getName(),
            fireBreathAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Skewer Strike
    const skewerStrikeAbility = unit.getAbility("Skewer Strike");
    if (skewerStrikeAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(skewerStrikeAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            skewerStrikeAbility.getName(),
            skewerStrikeAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Fire Shield
    const fireShieldAbility = unit.getAbility("Fire Shield");
    if (fireShieldAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(fireShieldAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            fireShieldAbility.getName(),
            fireShieldAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Backstab
    const backstabAbility = unit.getAbility("Backstab");
    if (backstabAbility) {
        const percentage =
            Number((unit.calculateAbilityMultiplier(backstabAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2)) -
            100;
        setAbilityDescription(
            unit,
            backstabAbility.getName(),
            backstabAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Stun Aura (Abomination) — the field's own roll, same stack+luck shape as the Stun ability
    // below at a lower configured power, so the card shows what enemies actually face.
    const stunAuraAbility = unit.getAbility("Stun Aura");
    if (stunAuraAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(stunAuraAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            stunAuraAbility.getName(),
            stunAuraAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Stun
    const stunAbility = unit.getAbility("Stun");
    if (stunAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(stunAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            stunAbility.getName(),
            stunAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Terrifying Gaze (stack-powered fright chance, same shape as Stun): 12 per stack plus the gazer's
    // luck, so the card reads 12/24/36/48/60 (+luck) rather than the flat 60 sitting in the config.
    const terrifyingGazeAbility = unit.getAbility("Terrifying Gaze");
    if (terrifyingGazeAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(terrifyingGazeAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            terrifyingGazeAbility.getName(),
            terrifyingGazeAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Predatory Assimilation (stack-powered steal chance, same shape as Stun)
    const predatoryAssimilationAbility = unit.getAbility("Predatory Assimilation");
    if (predatoryAssimilationAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(predatoryAssimilationAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            predatoryAssimilationAbility.getName(),
            predatoryAssimilationAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Poison auras (Poison Cloud / Venom Cloud): flat base % + the unit's own luck (luck-dependent
    // though not stack-powered).
    for (const poisonAuraAbilityName of HoCConfig.POISON_ON_HIT_AURA_BUFF_NAMES) {
        const poisonCloudAbility = unit.getAbility(poisonAuraAbilityName);
        if (poisonCloudAbility) {
            const percentage = Math.max(0, poisonCloudAbility.getPower() + unit.getLuck());
            setAbilityDescription(
                unit,
                poisonCloudAbility.getName(),
                poisonCloudAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
            );
        }
    }

    // Guiding Winds Aura (Dryad): stack-scaled plus the Dryad's luck, including the same cap the aura
    // applies to ranged allies. Recompute at display time so stack/luck changes cannot leave a stale card.
    const guidingWindsAbility = unit.getAbility("Guiding Winds Aura");
    if (guidingWindsAbility) {
        const auraEffect = effectFactory.makeAuraEffect("Guiding Winds");
        if (auraEffect) {
            const percentage = Number(unit.calculateAuraPower(auraEffect, _synergyAbilityPowerIncrease).toFixed(2));
            setAbilityDescription(
                unit,
                guidingWindsAbility.getName(),
                guidingWindsAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
            );
        }
    }

    // Sylvan Focus Aura (Satyr): base % + the Satyr's own luck, matching what calculateAuraPower stores
    // on the aura the allies receive — so the card and the buff they get always read the same number.
    const sylvanFocusAbility = unit.getAbility("Sylvan Focus Aura");
    if (sylvanFocusAbility) {
        const auraEffect = effectFactory.makeAuraEffect("Sylvan Focus");
        if (auraEffect) {
            const percentage = Number(unit.calculateAuraPower(auraEffect, _synergyAbilityPowerIncrease).toFixed(2));
            setAbilityDescription(
                unit,
                sylvanFocusAbility.getName(),
                sylvanFocusAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
            );
        }
    }

    // Magic Reflection (Magic Dragon's passive): stack-scaled base % + the unit's own luck, read straight
    // out of the engine's own getMagicMirrorAbilityChance — including its clamp — so the card can never
    // advertise a chance the rebound roll does not use. The lookup name matters: while this still asked
    // for the ability's old name ("Magic Mirror") it silently found nothing, the refresh never ran, and
    // the card sat at the configured 75% no matter the stack or the luck.
    const magicMirrorAbility = unit.getAbility(MAGIC_REFLECTION_ABILITY_NAME);
    if (magicMirrorAbility) {
        const percentage = SpellHelper.getMagicMirrorAbilityChance(unit);
        setAbilityDescription(
            unit,
            magicMirrorAbility.getName(),
            magicMirrorAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Chakram's TOTAL target limit is the holder's stack power: one pip hits only the chosen target,
    // while five pips may hit it plus four bounces. Damage uses the same live multiplier as the shot.
    const chakramAbility = unit.getAbility(AllAbilities.CHAKRAM_ABILITY_NAME);
    if (chakramAbility) {
        setAbilityDescription(
            unit,
            chakramAbility.getName(),
            AllAbilities.chakramDescription(
                chakramAbility.getDesc().join("\n"),
                unit.getStackPower(),
                unit.calculateAbilityMultiplier(chakramAbility, _synergyAbilityPowerIncrease) * 100,
            ),
        );
    }

    // Double Punch
    const doublePunchAbility = unit.getAbility("Double Punch");
    if (doublePunchAbility) {
        // Fold in the Dual Strike Charm artifact — the same helper the damage path uses — so the
        // hovered total is what the second strike actually lands, not just stack power and luck.
        const percentage = Number(
            (
                AbilityHelper.withDualStrikeCharm(
                    unit.calculateAbilityMultiplier(doublePunchAbility, _synergyAbilityPowerIncrease),
                    unit,
                ) * 100
            ).toFixed(2),
        );
        setAbilityDescription(
            unit,
            doublePunchAbility.getName(),
            doublePunchAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Piercing Spear
    const piercingSpearAbility = unit.getAbility("Piercing Spear");
    if (piercingSpearAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(piercingSpearAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            piercingSpearAbility.getName(),
            piercingSpearAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Boost Health
    const boostHealthAbility = unit.getAbility("Boost Health");
    if (boostHealthAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(boostHealthAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            boostHealthAbility.getName(),
            boostHealthAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Double Shot
    const doubleShotAbility = unit.getAbility("Double Shot");
    if (doubleShotAbility) {
        // Fold in the Dual Strike Charm artifact — the same helper the damage path uses — so the
        // hovered total is what the second strike actually lands, not just stack power and luck.
        const percentage = Number(
            (
                AbilityHelper.withDualStrikeCharm(
                    unit.calculateAbilityMultiplier(doubleShotAbility, _synergyAbilityPowerIncrease),
                    unit,
                ) * 100
            ).toFixed(2),
        );
        setAbilityDescription(
            unit,
            doubleShotAbility.getName(),
            doubleShotAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Blindness
    const blindnessAbility = unit.getAbility("Blindness");
    if (blindnessAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(blindnessAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            blindnessAbility.getName(),
            blindnessAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Sharpened Weapons Blessing
    const sharpenedWeaponsBlessing = unit.getAbility("Sharpened Weapons Blessing");
    if (sharpenedWeaponsBlessing) {
        const percentage = unit.calculateSharpenedWeaponsBlessingPower(_synergyAbilityPowerIncrease);
        setAbilityDescription(
            unit,
            sharpenedWeaponsBlessing.getName(),
            sharpenedWeaponsBlessing.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // War Anger Aura
    const warAngerAuraAbility = unit.getAbility("War Anger Aura");
    if (warAngerAuraAbility) {
        const percentage =
            Number(
                (unit.calculateAbilityMultiplier(warAngerAuraAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
            ) - 100;
        setAbilityDescription(
            unit,
            warAngerAuraAbility.getName(),
            warAngerAuraAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Arrows Wingshield Blessing (Angel) — board-wide at 5/10/15/20/25 by stack, plus the Angel's Luck.
    const arrowsWingshieldBlessingAbility = unit.getAbility("Arrows Wingshield Blessing");
    if (arrowsWingshieldBlessingAbility) {
        setAbilityDescription(
            unit,
            arrowsWingshieldBlessingAbility.getName(),
            arrowsWingshieldBlessingAbility
                .getDesc()
                .join("\n")
                .replace(/\{\}/g, unit.calculateArrowsWingshieldBlessingPower().toString()),
        );
    }

    // Limited Supply
    const limitedSupplyAbility = unit.getAbility("Limited Supply");
    if (limitedSupplyAbility) {
        const percentage = Number(
            ((unit.getStackPower() / HoCConstants.MAX_UNIT_STACK_POWER) * limitedSupplyAbility.getPower()).toFixed(2),
        );
        setAbilityDescription(
            unit,
            limitedSupplyAbility.getName(),
            limitedSupplyAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Boar Saliva
    const boarSalivaAbility = unit.getAbility("Boar Saliva");
    if (boarSalivaAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(boarSalivaAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            boarSalivaAbility.getName(),
            boarSalivaAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Aggr
    const aggrAbility = unit.getAbility("Aggr");
    if (aggrAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(aggrAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            aggrAbility.getName(),
            aggrAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Wardguard
    const wardguardAbility = unit.getAbility("Wardguard");
    if (wardguardAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(wardguardAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            wardguardAbility.getName(),
            wardguardAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Magic Shield
    const magicShieldAbility = unit.getAbility("Magic Shield");
    if (magicShieldAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(magicShieldAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            magicShieldAbility.getName(),
            magicShieldAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Borrowed Grace (Monk) — its stack curve is its own (20% at one stack up to the card's power at
    // five), so the tooltip has to read borrowedGraceChance rather than the generic apply chance.
    const borrowedGraceAbility = unit.getAbility(AllAbilities.BORROWED_GRACE_NAME);
    if (borrowedGraceAbility) {
        const percentage = Number(AllAbilities.borrowedGraceChance(unit, _synergyAbilityPowerIncrease).toFixed(2));
        setAbilityDescription(
            unit,
            borrowedGraceAbility.getName(),
            borrowedGraceAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Absolving Arrow (Monk) — the FIRST lift's chance is the stack-and-luck curve (20% per stack at the
    // card's power of 100), read through absolvingArrowFirstLiftChance so the tooltip prints exactly the
    // figure the lift rolls against.
    const absolvingArrowAbility = unit.getAbility(AllAbilities.ABSOLVING_ARROW_NAME);
    if (absolvingArrowAbility) {
        const percentage = Number(
            AllAbilities.absolvingArrowFirstLiftChance(unit, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            absolvingArrowAbility.getName(),
            absolvingArrowAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Dodge
    const dodgeAbility = unit.getAbility("Dodge");
    if (dodgeAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(dodgeAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            dodgeAbility.getName(),
            dodgeAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Small Specie
    const smallSpecieAbility = unit.getAbility("Small Specie");
    if (smallSpecieAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(smallSpecieAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            smallSpecieAbility.getName(),
            smallSpecieAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Absorb Penalties Aura
    const absorbPenaltiesAuraAbility = unit.getAbility("Absorb Penalties Aura");
    if (absorbPenaltiesAuraAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(absorbPenaltiesAuraAbility, _synergyAbilityPowerIncrease) * 100).toFixed(
                2,
            ),
        );
        setAbilityDescription(
            unit,
            absorbPenaltiesAuraAbility.getName(),
            absorbPenaltiesAuraAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Petrifying Gaze
    const petrifyingGazeAbility = unit.getAbility("Petrifying Gaze");
    if (petrifyingGazeAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(petrifyingGazeAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            petrifyingGazeAbility.getName(),
            petrifyingGazeAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Spit Ball
    const spitBallAbility = unit.getAbility("Spit Ball");
    if (spitBallAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(spitBallAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            spitBallAbility.getName(),
            spitBallAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Large Caliber
    const largeCaliberAbility = unit.getAbility("Large Caliber");
    if (largeCaliberAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(largeCaliberAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            largeCaliberAbility.getName(),
            largeCaliberAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Area Throw
    const areaThrowAbility = unit.getAbility("Area Throw");
    if (areaThrowAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(areaThrowAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            areaThrowAbility.getName(),
            areaThrowAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Through Shot
    const throughShotAbility = unit.getAbility("Through Shot");
    if (throughShotAbility) {
        const percentage = Number(
            (unit.calculateAbilityMultiplier(throughShotAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
        );
        setAbilityDescription(
            unit,
            throughShotAbility.getName(),
            throughShotAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Sky Runner
    const skyRunnerAbility = unit.getAbility("Sky Runner");
    if (skyRunnerAbility) {
        setAbilityDescription(
            unit,
            skyRunnerAbility.getName(),
            skyRunnerAbility
                .getDesc()
                .join("\n")
                .replace(
                    /\{\}/g,
                    unit.calculateAbilityCount(skyRunnerAbility, _synergyAbilityPowerIncrease).toString(),
                ),
        );
    }

    // Lucky Strike
    const luckyStrikeAbility = unit.getAbility("Lucky Strike");
    if (luckyStrikeAbility) {
        const percentage =
            Number(
                (unit.calculateAbilityMultiplier(luckyStrikeAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
            ) - 100;
        setAbilityDescription(
            unit,
            luckyStrikeAbility.getName(),
            luckyStrikeAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Shatter Armor
    const shatterArmorAbility = unit.getAbility("Shatter Armor");
    if (shatterArmorAbility) {
        setAbilityDescription(
            unit,
            shatterArmorAbility.getName(),
            shatterArmorAbility
                .getDesc()
                .join("\n")
                .replace(
                    /\{\}/g,
                    unit.calculateAbilityCount(shatterArmorAbility, _synergyAbilityPowerIncrease).toString(),
                ),
        );
    }

    // Rapid Charge
    const rapidChargeAbility = unit.getAbility("Rapid Charge");
    if (rapidChargeAbility) {
        const percentage =
            Number(
                (unit.calculateAbilityMultiplier(rapidChargeAbility, _synergyAbilityPowerIncrease) * 100).toFixed(2),
            ) - 100;
        setAbilityDescription(
            unit,
            rapidChargeAbility.getName(),
            rapidChargeAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Wolf Trail Aura
    const wolfTrailAuraEffect = unit.getAuraEffect("Wolf Trail");
    if (wolfTrailAuraEffect) {
        const auraEffect = effectFactory.makeAuraEffect("Wolf Trail");
        if (auraEffect) {
            setAbilityDescription(
                unit,
                "Wolf Trail Aura",
                wolfTrailAuraEffect
                    .getDesc()
                    .replace(/\{\}/g, unit.calculateAuraPower(auraEffect, _synergyAbilityPowerIncrease).toString()),
            );
        }
    }

    // Warding Mane Blessing — board-wide at 5/10/15/20/25 by stack, plus the Manticore's Luck.
    const wardingManeBlessingAbility = unit.getAbility("Warding Mane Blessing");
    if (wardingManeBlessingAbility) {
        setAbilityDescription(
            unit,
            wardingManeBlessingAbility.getName(),
            wardingManeBlessingAbility
                .getDesc()
                .join("\n")
                .replace(/\{\}/g, unit.calculateWardingManeBlessingPower().toString()),
        );
    }

    // Arcane Ward Blessing (Squire) — board-wide and flat at 10 + the source's Luck.
    const arcaneWardBlessingAbility = unit.getAbility("Arcane Ward Blessing");
    if (arcaneWardBlessingAbility) {
        setAbilityDescription(
            unit,
            arcaneWardBlessingAbility.getName(),
            arcaneWardBlessingAbility
                .getDesc()
                .join("\n")
                .replace(/\{\}/g, unit.calculateArcaneWardBlessingPower().toString()),
        );
    }

    // Flesh Shield Aura
    const fleshShieldAuraAbility = unit.getAbility("Flesh Shield Aura");
    if (fleshShieldAuraAbility) {
        const auraEffect = effectFactory.makeAuraEffect("Flesh Shield");
        if (auraEffect) {
            setAbilityDescription(
                unit,
                fleshShieldAuraAbility.getName(),
                fleshShieldAuraAbility
                    .getDesc()
                    .join("\n")
                    .replace(/\{\}/g, unit.calculateAuraPower(auraEffect, _synergyAbilityPowerIncrease).toString()),
            );
        }
    }

    // Poison auras (Poison Cloud / Venom Cloud) — {} is the base % plus this unit's luck (combined,
    // like the other aura tooltips); the per-ally luck is what actually applies at hit time
    // (processPoisonAuraAbility).
    for (const poisonAuraEffectName of HoCConfig.POISON_ON_HIT_AURA_EFFECT_NAMES) {
        const poisonCloudAuraAbility = unit.getAbility(`${poisonAuraEffectName} Aura`);
        if (poisonCloudAuraAbility) {
            const auraEffect = effectFactory.makeAuraEffect(poisonAuraEffectName);
            if (auraEffect) {
                const poisonPercent = Math.max(
                    0,
                    unit.calculateAuraPower(auraEffect, _synergyAbilityPowerIncrease) + unit.getLuck(),
                );
                setAbilityDescription(
                    unit,
                    poisonCloudAuraAbility.getName(),
                    poisonCloudAuraAbility.getDesc().join("\n").replace(/\{\}/g, poisonPercent.toString()),
                );
            }
        }
    }

    // Hamstring — {} is the stack+luck apply chance, the exact value processHamstringAbility rolls
    // against (calculateAbilityApplyChance), same as Stun and the other on-hit chance abilities.
    const hamstringAbility = unit.getAbility("Hamstring");
    if (hamstringAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(hamstringAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            hamstringAbility.getName(),
            hamstringAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Penetrating Bite
    const penetratingBiteAbility = unit.getAbility("Penetrating Bite");
    if (penetratingBiteAbility) {
        const percentage =
            Number(
                (unit.calculateAbilityMultiplier(penetratingBiteAbility, _synergyAbilityPowerIncrease) * 100).toFixed(
                    2,
                ),
            ) - 100;
        setAbilityDescription(
            unit,
            penetratingBiteAbility.getName(),
            penetratingBiteAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Pegasus Light
    const pegasusLightAbility = unit.getAbility("Pegasus Light");
    if (pegasusLightAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(pegasusLightAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            pegasusLightAbility.getName(),
            pegasusLightAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Deep Wounds Levels 0..3 — same card shape at four strengths, and a unit can hold more than one
    // (the Wounding Charm artifact grants Level 1 on top of a higher native card). They resolve as a
    // SINGLE application whose powers stack with luck counted once, so every card shows that one total
    // rather than its own isolated number, which would not sum to what the unit actually applies.
    const deepWoundsAbilities = [
        "Deep Wounds Level 0",
        "Deep Wounds Level 1",
        "Deep Wounds Level 2",
        "Deep Wounds Level 3",
    ]
        .map((deepWoundsName) => unit.getAbility(deepWoundsName))
        .filter((ability) => ability !== undefined);
    if (deepWoundsAbilities.length) {
        const deepWoundsCount = unit
            .calculateDeepWoundsCount(deepWoundsAbilities, _synergyAbilityPowerIncrease)
            .toString();
        for (const deepWoundsAbility of deepWoundsAbilities) {
            setAbilityDescription(
                unit,
                deepWoundsAbility.getName(),
                deepWoundsAbility.getDesc().join("\n").replace(/\{\}/g, deepWoundsCount),
            );
        }
    }

    // Blind Fury is refreshed by the BASE implementation, in common, because a ranked player reads the
    // description the server wrote into the snapshot and the server has no RenderableUnit. Chaining up
    // rather than recomputing it here keeps the sandbox card and the ranked card on one expression --
    // they drifted before, and only the sandbox showed the live number.
    base();

    // Chain Lightning
    const chainLightningAbility = unit.getAbility("Chain Lightning");
    if (chainLightningAbility) {
        const percentage = unit.calculateAbilityMultiplier(chainLightningAbility, _synergyAbilityPowerIncrease) * 100;
        const description = chainLightningAbility.getDesc().join("\n");
        const updatedDescription = description
            .replace("{}", Number(percentage.toFixed()).toString())
            .replace("{}", Number(((percentage * 7) / 8).toFixed()).toString())
            .replace("{}", Number(((percentage * 6) / 8).toFixed()).toString())
            .replace("{}", Number(((percentage * 5) / 8).toFixed()).toString());
        setAbilityDescription(unit, chainLightningAbility.getName(), updatedDescription);
    }

    // Crusade
    const crusadeAbility = unit.getAbility("Crusade");
    if (crusadeAbility) {
        setAbilityDescription(
            unit,
            crusadeAbility.getName(),
            crusadeAbility
                .getDesc()
                .join("\n")
                .replace(
                    /\{\}/g,
                    Number(
                        unit.calculateAbilityCount(crusadeAbility, _synergyAbilityPowerIncrease).toFixed(2),
                    ).toString(),
                ),
        );
    }

    // Dulling Defense removes a flat amount of base attack. The blow uses the ability's own power;
    // stack power and luck do not change it.
    const dullingDefenseAbility = unit.getAbility("Dulling Defense");
    if (dullingDefenseAbility) {
        const attackLoss = Number(dullingDefenseAbility.getPower().toFixed(1));
        setAbilityDescription(
            unit,
            dullingDefenseAbility.getName(),
            dullingDefenseAbility.getDesc().join("\n").replace(/\{\}/g, attackLoss.toString()),
        );
    }

    // Devour Essence
    const devourEssenceAbility = unit.getAbility("Devour Essence");
    if (devourEssenceAbility) {
        const percentage = Number(
            unit.calculateAbilityApplyChance(devourEssenceAbility, _synergyAbilityPowerIncrease).toFixed(2),
        );
        setAbilityDescription(
            unit,
            devourEssenceAbility.getName(),
            devourEssenceAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
        );
    }

    // Crafted Frozen Sword / Crafted Frozen Bow (Blacksmith's Craft): the freeze chance is stack-scaled
    // AND luck-scaled — power/5 * stackPower + luck — so a full stack reads 20% at -10 luck up to 40% at
    // +10, not the flat 30% the config carries. Nothing filled their {} before, so the tooltip showed the
    // raw configured power and a lucky unit's real odds were invisible. Same calculateAbilityApplyChance
    // the engine rolls against, and the same treatment Stun and Hamstring already get.
    for (const frozenName of ["Crafted Frozen Sword", "Crafted Frozen Bow"]) {
        const frozenAbility = unit.getAbility(frozenName);
        if (frozenAbility) {
            const chance = Number(
                unit.calculateAbilityApplyChance(frozenAbility, _synergyAbilityPowerIncrease).toFixed(2),
            );
            setAbilityDescription(
                unit,
                frozenAbility.getName(),
                frozenAbility.getDesc().join("\n").replace(/\{\}/g, chance.toString()),
            );
        }
    }

    // Crafted Double Punch / Crafted Double Shot (from the Blacksmith's Craft) land a SECOND attack for a
    // stack-scaled fraction of the damage — power/5 * stackPower + luck, i.e. 20/40/60/80/100% + luck —
    // unlike the base Double Punch/Shot which always land a full second hit. Show the live scaled % (it
    // was reading a flat 100% because nothing refreshed the {} with the calculated multiplier).
    for (const craftedName of ["Crafted Double Punch", "Crafted Double Shot"]) {
        const craftedAbility = unit.getAbility(craftedName);
        if (craftedAbility) {
            const percentage = Number(
                (
                    AbilityHelper.withDualStrikeCharm(
                        unit.calculateAbilityMultiplier(craftedAbility, _synergyAbilityPowerIncrease),
                        unit,
                    ) * 100
                ).toFixed(0),
            );
            setAbilityDescription(
                unit,
                craftedAbility.getName(),
                craftedAbility.getDesc().join("\n").replace(/\{\}/g, percentage.toString()),
            );
        }
    }

    // Blacksmith Tools (Craft): the four per-ally outcome chances shift with the caster's live luck
    // (getCraftChances). Fill them at display time like every other ability's {} — otherwise, with no
    // per-ability block, the description falls back to the flat power-0 value and reads "0%" everywhere.
    const blacksmithToolsAbility = unit.getAbility("Blacksmith Tools");
    if (blacksmithToolsAbility) {
        const tome = unit.getBuffPower("Tome of Amplification") ?? 0;
        const { stun, nothing, double, frozen } = AllAbilities.getCraftChances(unit.getLuck(), tome);
        setAbilityDescription(
            unit,
            blacksmithToolsAbility.getName(),
            blacksmithToolsAbility
                .getDesc()
                .join("\n")
                .replace("{}", double.toString())
                .replace("{}", frozen.toString())
                .replace("{}", stun.toString())
                .replace("{}", nothing.toString()),
        );
    }
}

/** Writes a live description onto the unit's card, for the abilities whose number moves with luck or stack power. */
export function setAbilityDescription(unit: Unit, abilityName: string, abilityDescription: string): void {
    const props = unit.getUnitProperties() as UnitProperties;
    if (
        props.abilities.length === props.abilities_descriptions.length &&
        props.abilities.length === props.abilities_stack_powered.length &&
        props.abilities.length === props.abilities_auras.length
    ) {
        for (let i = 0; i < props.abilities.length; i++) {
            if (
                props.abilities[i] === abilityName &&
                // A poison aura is not stack-powered but IS luck-dependent, so its description must
                // still be refreshed with the live value like the stack-powered ones. Through Shot and
                // Area Throw are the same case now: non-stack-powered (a lone Gargantuan / Tsar Cannon
                // lands the full percentage) yet still luck-scaled, so their cards must keep refreshing.
                (props.abilities_stack_powered[i] ||
                    abilityName === "Blind Fury" ||
                    abilityName === "Guiding Winds Aura" ||
                    abilityName === "Sylvan Focus Aura" ||
                    abilityName === "Through Shot" ||
                    abilityName === "Area Throw" ||
                    abilityName === MAGIC_REFLECTION_ABILITY_NAME ||
                    HoCConfig.POISON_ON_HIT_AURA_BUFF_NAMES.has(abilityName))
            ) {
                props.abilities_descriptions[i] = abilityDescription;
            }
        }
    }
}
