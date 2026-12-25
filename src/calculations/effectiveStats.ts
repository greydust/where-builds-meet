import type { CharacterStats, WeaponId } from "@/types"

import { DIRECT_CRIT_RATE_CAP } from "./statCaps"

// Level 96 baseline. Keep this as a named setting so it can become user-configurable later.
export const JUDGEMENT_RESISTANCE = 0.65
const PRECISION_BASELINE = 0.65

export type DerivedStats = {
  effectiveMinPhys: number
  effectiveMaxPhys: number
  effectiveMinBellstrike: number
  effectiveMaxBellstrike: number
  effectiveMinSilkbind: number
  effectiveMaxSilkbind: number
  effectiveMinStonesplit: number
  effectiveMaxStonesplit: number
  effectiveMinBamboocut: number
  effectiveMaxBamboocut: number
  effectivePrecision: number
  effectiveCrit: number
  effectiveAffinity: number
  uncappedPrecision?: number
  uncappedCrit?: number
  uncappedAffinity?: number
  directAffinityInput?: number
  effectiveCritDmgBonus: number
  directCrit: number
  finalCrit: number
  finalAffinity: number
  abrasionRate: number
  normalRate: number
  critRate: number
  affinityRate: number
}

export type RateCalculation = {
  effectivePrecision: number
  effectiveCrit: number
  effectiveAffinity: number
  finalAffinity: number
  finalCrit: number
  abrasionRate: number
  normalRate: number
  critRate: number
  affinityRate: number
}

export function mainAttributeForWeapons(weapons: WeaponId[]) {
  let hasBamboocutWeapon = false
  for (const weapon of weapons) {
    switch (weapon) {
      case "snowparting":
      case "cangJiangHuMiao":
      case "jiuQuLongJian":
      case "phalanxbane":
      case "thundercry":
      case "stormbreaker":
        return "stonesplit" as const
      case "jueyuXuanfengSpear":
      case "boshanQuyueSpear":
      case "namelessSword":
      case "namelessSpear":
      case "strategicSword":
      case "heavenquakerSpear":
        return "bellstrike" as const
      case "museflowWaistDrum":
      case "willowbendFan":
      case "vernalUmbrella":
      case "inkwellFan":
      case "panaceaFan":
      case "soulshadeUmbrella":
        return "silkbind" as const
      case "everspring":
      case "unfettered":
      case "heavenwill":
      case "skygrasp":
      case "infernalTwinblades":
      case "mortalRopeDart":
      case "skystrikeGauntlets":
      case "rivenTwinblades":
        hasBamboocutWeapon = true
        break
    }
  }
  if (hasBamboocutWeapon) return "bamboocut" as const
}

export function clampEffectivePrecision(value: number) {
  return Math.min(1, Math.max(0.05, value))
}

export function calculateRates(
  input: {
    effectivePrecision: number
    effectiveCrit: number
    effectiveAffinity: number
    directCrit: number
    directAffinity: number
    finalAffinity?: number
  },
  options: { GuaranteedCrit?: boolean; GuaranteedAffinity?: boolean; SteadfastGuaranteedCrit?: boolean } = {},
): RateCalculation {
  const clampRate = (value: number) => Math.min(1, Math.max(0, value))
  const baseDirectCrit = Math.min(DIRECT_CRIT_RATE_CAP, Math.max(0, input.directCrit))
  const finalAffinity = clampRate(input.finalAffinity ?? input.effectiveAffinity + input.directAffinity)
  const baseFinalCrit =
    finalAffinity + baseDirectCrit + input.effectiveCrit <= 1
      ? (input.effectiveCrit + baseDirectCrit) * input.effectivePrecision
      : (1 - finalAffinity) * input.effectivePrecision
  if (options.GuaranteedAffinity === true) {
    return {
      effectivePrecision: input.effectivePrecision,
      effectiveCrit: input.effectiveCrit,
      effectiveAffinity: input.effectiveAffinity,
      finalAffinity: 1,
      finalCrit: 0,
      abrasionRate: 0,
      normalRate: 0,
      critRate: 0,
      affinityRate: 1,
    }
  }
  if (options.GuaranteedCrit === true) {
    return {
      effectivePrecision: input.effectivePrecision,
      effectiveCrit: input.effectiveCrit,
      effectiveAffinity: input.effectiveAffinity,
      finalAffinity,
      finalCrit: 1,
      abrasionRate: 0,
      normalRate: 0,
      critRate: 1,
      affinityRate: 0,
    }
  }
  const SteadfastGuaranteedCrit = options.SteadfastGuaranteedCrit === true
  if (SteadfastGuaranteedCrit && baseFinalCrit >= 0.75) {
    return {
      effectivePrecision: input.effectivePrecision,
      effectiveCrit: input.effectiveCrit,
      effectiveAffinity: input.effectiveAffinity,
      finalAffinity,
      finalCrit: 1,
      abrasionRate: 0,
      normalRate: 0,
      critRate: 1,
      affinityRate: 0,
    }
  }
  const directCrit = Math.min(DIRECT_CRIT_RATE_CAP, baseDirectCrit + (SteadfastGuaranteedCrit ? 0.15 : 0))
  const uncappedFinalCrit = SteadfastGuaranteedCrit
    ? finalAffinity + directCrit + input.effectiveCrit <= 1
      ? (input.effectiveCrit + directCrit) * input.effectivePrecision
      : (1 - finalAffinity) * input.effectivePrecision
    : baseFinalCrit
  const finalCrit = clampRate(uncappedFinalCrit)
  const abrasionRate = (1 - input.effectivePrecision) * (1 - finalAffinity)
  const affinityRate = finalAffinity
  const critRate = finalCrit
  return {
    effectivePrecision: input.effectivePrecision,
    effectiveCrit: input.effectiveCrit,
    effectiveAffinity: input.effectiveAffinity,
    finalAffinity,
    finalCrit,
    abrasionRate,
    affinityRate,
    critRate,
    normalRate: Math.max(0, 1 - abrasionRate - affinityRate - critRate),
  }
}

export function calculateDerivedStats(
  stats: CharacterStats,
  judgementResistance = JUDGEMENT_RESISTANCE,
  effectiveStat: Partial<CharacterStats> = {},
  weapons: WeaponId[] = [],
): DerivedStats {
  const effectiveMax = (min: number, max: number) => Math.max(min, max)
  const effectiveValue = (key: keyof CharacterStats) =>
    (stats[key] ?? 0) + (typeof effectiveStat[key] === "number" ? effectiveStat[key]! : 0)
  const minPhys = effectiveValue("minPhys")
  const maxPhys = effectiveValue("maxPhys")
  const minBellstrike = effectiveValue("minBellstrike")
  const maxBellstrike = effectiveValue("maxBellstrike")
  const minStonesplit = effectiveValue("minStonesplit")
  const maxStonesplit = effectiveValue("maxStonesplit")
  const minSilkbind = effectiveValue("minSilkbind")
  const maxSilkbind = effectiveValue("maxSilkbind")
  const minBamboocut = effectiveValue("minBamboocut")
  const maxBamboocut = effectiveValue("maxBamboocut")
  const mainAttribute = mainAttributeForWeapons(weapons)
  const voidMin = effectiveValue("minVoidAttack")
  const voidMax = effectiveValue("maxVoidAttack")
  const attributeRange = (
    attribute: "bellstrike" | "stonesplit" | "silkbind" | "bamboocut",
    minimum: number,
    maximum: number,
  ) => {
    const normalizedMaximum = effectiveMax(minimum, maximum)
    if (mainAttribute !== attribute) return [minimum, normalizedMaximum] as const
    const minimumWithVoid = minimum + voidMin
    return [minimumWithVoid, effectiveMax(minimumWithVoid, normalizedMaximum + voidMax)] as const
  }
  const [effectiveMinBellstrike, effectiveMaxBellstrike] = attributeRange("bellstrike", minBellstrike, maxBellstrike)
  const [effectiveMinStonesplit, effectiveMaxStonesplit] = attributeRange("stonesplit", minStonesplit, maxStonesplit)
  const [effectiveMinSilkbind, effectiveMaxSilkbind] = attributeRange("silkbind", minSilkbind, maxSilkbind)
  const [effectiveMinBamboocut, effectiveMaxBamboocut] = attributeRange("bamboocut", minBamboocut, maxBamboocut)
  const precision = effectiveValue("precision")
  const crit = effectiveValue("crit")
  const effectiveCritBonus = effectiveValue("effectiveCritBonus")
  const affinity = effectiveValue("affinity")
  const directCrit = Math.min(DIRECT_CRIT_RATE_CAP, Math.max(0, effectiveValue("directCrit")))
  const directAffinity = effectiveValue("directAffinity")
  const uncappedPrecision =
    (precision - PRECISION_BASELINE) / (1 + judgementResistance) +
    PRECISION_BASELINE +
    effectiveValue("effectivePrecisionBonus")
  const uncappedCrit = crit / (1 + judgementResistance) + effectiveCritBonus
  const uncappedAffinity = affinity / (1 + judgementResistance) + effectiveValue("effectiveAffinityBonus")
  const effectivePrecision = clampEffectivePrecision(uncappedPrecision)
  const effectiveCrit = Math.min(0.8, Math.max(0, uncappedCrit))
  const effectiveAffinity = Math.min(0.4, Math.max(0, uncappedAffinity))
  const rates = calculateRates({ effectivePrecision, effectiveCrit, effectiveAffinity, directCrit, directAffinity })

  return {
    effectiveMinPhys: minPhys,
    effectiveMaxPhys: effectiveMax(minPhys, maxPhys),
    effectiveMinBellstrike,
    effectiveMaxBellstrike,
    effectiveMinSilkbind,
    effectiveMaxSilkbind,
    effectiveMinStonesplit,
    effectiveMaxStonesplit,
    effectiveMinBamboocut,
    effectiveMaxBamboocut,
    effectivePrecision,
    effectiveCrit,
    effectiveAffinity,
    uncappedPrecision,
    uncappedCrit,
    uncappedAffinity,
    directAffinityInput: directAffinity,
    effectiveCritDmgBonus: effectiveValue("critDmgBonus"),
    directCrit,
    finalCrit: rates.finalCrit,
    finalAffinity: rates.finalAffinity,
    abrasionRate: rates.abrasionRate,
    normalRate: rates.normalRate,
    critRate: rates.critRate,
    affinityRate: rates.affinityRate,
  }
}
