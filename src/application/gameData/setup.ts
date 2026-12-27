import arsenalDefinitions from "@gamedata/arsenal.json"
import breakthroughProfiles from "@gamedata/breakthrough.json"
import cnScripts from "@gamedata/cn/script.json"
import divinecraftDefinitions from "@gamedata/divinecraft.json"
import foodDefinitions from "@gamedata/food.json"
import scriptDefinitions from "@gamedata/script.json"
import systemStats from "@gamedata/system.json"

import type { CalculatorSettings, PathId } from "@/application/contracts"
import { isCN } from "@/application/server"
import { DEFAULT_PING_MS } from "@/calculations/combatDefaults"
import type { ResourceRegenerationBonus } from "@/calculations/resourceRegeneration"
import type { EditableObject, ResourceEventRule } from "@/calculations/rotationTimeline"
import type { EffectiveStatEffectContainer, StatEffectContainer } from "@/calculations/statEffects"
import type { BaseAttributeData } from "@/data/baseAttributeEffects"
import { createBaseAttributeEffects } from "@/data/baseAttributeEffects"
import { effectForSoloLevel, type AuthoredSoloLevelEffect } from "@/data/soloLevelEffects"
import {
  bowRingSetDefinitions,
  armorSetDefinitions,
  weaponSetDefinitions,
  type SetDefinition,
  type GearLevel,
} from "@/gear"
import type { EnemyProfile } from "@/types"

export type SetupEffect = StatEffectContainer &
  EffectiveStatEffectContainer & {
    condition?: string
    requirement?: unknown
    /** One reactive rule, or several that each react to their own event. */
    trigger?: EditableObject | EditableObject[]
    buffDurationBonus?: number
    resourceRegenerationBonus?: ResourceRegenerationBonus
    target?: string
    modify?: EditableObject
  }
export type BreakthroughProfile = EnemyProfile & {
  /** New CN progression profiles retain the simulator's fixed Dummy target. */
  enemyProfileSource?: "fixedDummy"
  gearTier: GearLevel
  soloLevel: number
  martialArtTalentRank: number
  levelBonusStats: SetupEffect & {
    rawStat: { precision: number; agility: number; power: number; momentum: number; body: number; defense: number }
  }
}
export const typedBreakthroughProfiles = breakthroughProfiles as Record<string, BreakthroughProfile>
export const selectableBreakthroughs = isCN
  ? (["26", "27"] as const)
  : (["19", "20", "21", "22", "23", "24", "25", "26", "27"] as const)
export const defaultBreakthrough = selectableBreakthroughs[0]
export const defaultSettings: CalculatorSettings = {
  weapons: ["snowparting", "phalanxbane"],
  breakthrough: defaultBreakthrough,
  ping: DEFAULT_PING_MS,
}

export function breakthroughProfile(settings: CalculatorSettings) {
  return typedBreakthroughProfiles[settings.breakthrough] ?? typedBreakthroughProfiles[defaultSettings.breakthrough]
}

export type SystemStatsDefinition = {
  initialResources: Record<string, number>
  resourceMaximums: Record<string, number>
  resourceRegeneration?: Record<string, number>
  resourceRegenerationOutOfCombat?: Record<string, number>
  resourceSpendRegenDelay?: Record<string, number>
  resourceEvents: ResourceEventRule[]
  baseStats: SetupEffect
  enhancementStats: Array<AuthoredSoloLevelEffect<SetupEffect> & { id: string }>
  talentStatsBySoloLevel: Record<string, SetupEffect>
  oddityStats: Record<string, SetupEffect & { minBreakthrough?: number }>
  baseAttributes: BaseAttributeData
}
export const typedSystemStats = systemStats as SystemStatsDefinition
export const baseAttributeEffects = createBaseAttributeEffects(typedSystemStats.baseAttributes)
export function systemStatEffectsForProgression(soloLevel: number, breakthrough: number): SetupEffect[] {
  const talents = typedSystemStats.talentStatsBySoloLevel[String(soloLevel)]
  if (!talents) throw new RangeError(`Missing character talent totals for Solo Level ${soloLevel}`)
  return [
    typedSystemStats.baseStats,
    ...typedSystemStats.enhancementStats.map(effect => effectForSoloLevel(effect, soloLevel, "Enhancement")),
    talents,
    ...Object.values(typedSystemStats.oddityStats).filter(
      effect => effect.minBreakthrough === undefined || breakthrough >= effect.minBreakthrough,
    ),
    ...baseAttributeEffects,
  ]
}
export type ArsenalDefinition = { name: string; effect?: SetupEffect }
export const typedArsenalDefinitions = arsenalDefinitions as Record<
  string,
  { name: string; effect?: AuthoredSoloLevelEffect<SetupEffect> }
>
export const typedBowRingSetDefinitions = bowRingSetDefinitions as Record<
  string,
  { name: string; effect?: AuthoredSoloLevelEffect<SetupEffect> }
>
type SetEffect = AuthoredSoloLevelEffect<SetupEffect> & { requiresSameWeapon?: boolean }
export type GearSetOption = { name: string; effect?: SetEffect | SetEffect[] }
export type GearSetDefinition = Omit<SetDefinition, "options"> & { options: Record<string, GearSetOption> }
export const typedWeaponSetDefinitions = weaponSetDefinitions as Record<string, GearSetDefinition>
export const typedArmorSetDefinitions = armorSetDefinitions as Record<string, GearSetDefinition>
export const foodCategories = [
  { key: "food", title: "Physical Attack" },
  { key: "enduranceFood", title: "Endurance" },
] as const
export type FoodCategory = (typeof foodCategories)[number]["key"]
export type FoodDefinition = Omit<ArsenalDefinition, "effect"> & {
  dishes?: { minSoloLevel: number; name: string }[]
  effect?: AuthoredSoloLevelEffect<SetupEffect>
  title?: string
  category?: FoodCategory
  paths?: PathId[]
  altersTimeline?: boolean
}
export const typedFoodDefinitions = foodDefinitions as Record<string, FoodDefinition>

export function foodAvailableForPath(value: string, pathId: PathId, category?: FoodCategory) {
  const definition = typedFoodDefinitions[value]
  return Boolean(
    definition &&
    (!category || value === "None" || definition.category === category) &&
    (!definition.paths || definition.paths.includes(pathId)),
  )
}

export function foodSelectionForPath(value: string = "None", pathId: PathId, category?: FoodCategory) {
  return foodAvailableForPath(value, pathId, category) ? value : "None"
}
export type DivinecraftDefinition = ArsenalDefinition & {
  description: string
  image?: string
  available?: boolean
  altersTimeline?: boolean
}
export const typedDivinecraftDefinitions = divinecraftDefinitions as Record<string, DivinecraftDefinition>
export type ScriptDefinition = {
  name: string
  effect?: SetupEffect | SetupEffect[]
  description: string
  image?: string
  altersTimeline?: boolean
}
export const typedScriptDefinitions = (isCN ? { ...scriptDefinitions, ...cnScripts } : scriptDefinitions) as Record<
  string,
  ScriptDefinition
>
export const scriptDisplayOrder = [
  "Waveborn",
  "Clearfall",
  "Clarity",
  "HonedBlade",
  "Dusting",
  "Voidsky",
  "Soullink",
  "Purewrath",
  "Wraithstrike",
  "Voidrot",
  "Convergence",
  "Opportunity",
  "Detachment",
  "Insight",
  "Revelry",
  ...Object.keys(isCN ? cnScripts : {}).filter(key => !Object.hasOwn(scriptDefinitions, key)),
  "None",
] as const
export const divinecraftDisplayOrder = [
  "Fire",
  "FireWater",
  "FirePoison",
  "None",
  "WaterFire",
  "WaterPoison",
  null,
  "PoisonFire",
  "PoisonWater",
] as const

export function arsenalEffectFor(value: string, settings: CalculatorSettings) {
  return effectForSoloLevel(
    typedArsenalDefinitions[value]?.effect ?? {},
    breakthroughProfile(settings).soloLevel,
    value,
  )
}

export function bowRingSetEffectFor(value: string, settings: CalculatorSettings) {
  return effectForSoloLevel(
    typedBowRingSetDefinitions[value]?.effect ?? {},
    breakthroughProfile(settings).soloLevel,
    value,
  )
}

type DivinecraftEffect = SetupEffect & { trigger?: EditableObject | EditableObject[] }

/**
 * The burn, poison, and Solid Foundation are the only Divinecraft rules that add
 * damage over time; they all react to a direct hit. Stripping just those lets the
 * Settings toggle exclude Divinecraft damage while the HP DMG bonus and the
 * healing trigger keep working.
 */
function withoutDivinecraftDamage(effect: DivinecraftEffect): DivinecraftEffect {
  const rules = effect.trigger
  const wasArray = Array.isArray(rules)
  const declared: EditableObject[] = wasArray ? (rules as EditableObject[]) : rules ? [rules] : []
  const isDamageRule = (rule: EditableObject) => rule.event === "damage"
  if (!declared.some(isDamageRule)) return effect
  const kept = declared.filter(rule => !isDamageRule(rule))
  if (!kept.length) {
    const { trigger: _removed, ...rest } = effect
    return rest
  }
  return { ...effect, trigger: wasArray ? kept : kept[0] }
}

export function divinecraftEffectFor(value: string, damage = true) {
  const effect = typedDivinecraftDefinitions[value]?.effect
  if (!effect) return {}
  return damage ? effect : withoutDivinecraftDamage(effect as DivinecraftEffect)
}

export function scriptEffectsFor(value: string) {
  const effect = typedScriptDefinitions[value]?.effect ?? {}
  return Array.isArray(effect) ? effect : [effect]
}
