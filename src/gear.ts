import armorSetJson from "@gamedata/armor-set.json"
import arsenalJson from "@gamedata/arsenal.json"
import attunementJson from "@gamedata/attunement.json"
import bowRingSetJson from "@gamedata/bow-ring-set.json"
import cnArmorSets from "@gamedata/cn/armor-set.json"
import cnBowRingSets from "@gamedata/cn/bow-ring-set.json"
import defaultSetupJson from "@gamedata/default-setup.json"
import gearSetJson from "@gamedata/gear-set.json"
import gearJson from "@gamedata/gear.json"
import pvpAttunementJson from "@gamedata/official/pvp-attunements.json"
import retuningJson from "@gamedata/retuning.json"
import statJson from "@gamedata/stat.json"

import { activeBuildStorageKey, buildListStorageKey, legacyGearStorageKey } from "@/application/persistence/keys"
import { readLegacyBuildSetup, readLegacyGearInventory } from "@/application/persistence/legacy"
import { isCN } from "@/application/server"
import { canonicalAttunementKey, type AttunementTagFilter } from "@/calculations/attunementStats"
import type { AttunementStats } from "@/calculations/damage"
import { getPersistentItem, scopedStorageKey } from "@/persistentStorage"
import {
  buildExportInputSchema,
  gearInventoryInputSchema,
  gearItemInputSchema,
  storedBuildStateSchema,
} from "@/schemas/build"
import { buildSetupInputSchema, buildSetupOverridesInputSchema } from "@/schemas/buildSetup"
import { validateUnknown } from "@/schemas/json"
import { normalizeStoredWeaponIds, weaponIds, type CharacterStats, type WeaponId } from "@/types"

export { activeBuildStorageKey, buildListStorageKey, legacyGearStorageKey }
export const buildExportFormat = "where-builds-meet-builds"

export const gearSlots = [
  "leftWeapon",
  "rightWeapon",
  "helmet",
  "chestpiece",
  "disc",
  "pendant",
  "greaves",
  "bracer",
] as const
export type GearSlot = (typeof gearSlots)[number]
export const gearLevels = [91, 96, 100, 105, 110, 115, 120] as const
export type GearLevel = (typeof gearLevels)[number]
export function isGearLevel(value: unknown): value is GearLevel {
  return typeof value === "number" && gearLevels.some(level => level === value)
}
export type GearRarity = "Purple" | "Gold"
export type GearSetTier = 0 | 2 | 4
export type SetSelections = Record<string, GearSetTier>
export type InnerWaySelection = { innerWay: string; tier: string }
export type BuildSetup = {
  innerWays: InnerWaySelection[]
  weaponSets: SetSelections
  armorSets: SetSelections
  bowRingSet: string
  arsenal: string
}
export type BuildSetupOverrides = Partial<BuildSetup>

export const gearNameMaxLength = 20

export function limitGearName(name: string) {
  return name
    .trim()
    .slice(0, gearNameMaxLength)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trimEnd()
}

export type GearValue = { key: string; value: number }
export type GearItem = {
  id: string
  /** Optional user-defined label for this individual inventory item. */
  name?: string
  slot?: GearSlot
  definitionId: string
  level: GearLevel
  rarity: GearRarity
  relayed?: boolean
  /** Zero-based position of the only additional affix that can be retuned. */
  turnedAffixIndex?: number
  baseAffix: GearValue
  additionalAffixes: GearValue[]
  attunement?: GearValue
}

export function canonicalGearAffixKey(key: string) {
  switch (key) {
    case "singleTargetMysticDmgBoost":
    case "areaMysticDmgBoost":
      return "allMysticDmgBoost"
    default:
      return key
  }
}

export type GearInventory = { items: GearItem[]; equipped: Partial<Record<GearSlot, string>> }

export type GearAffixCount = { key: string; count: number }
export type GearAffixSummary = { total: number; affixes: GearAffixCount[] }

export function summarizeGearAffixes(items: readonly (GearItem | undefined)[]): GearAffixSummary {
  const counts = new Map<string, number>()
  let total = 0
  for (const item of items) {
    if (!item) continue
    for (const affix of [item.baseAffix, ...item.additionalAffixes]) {
      counts.set(affix.key, (counts.get(affix.key) ?? 0) + 1)
      total += 1
    }
  }
  const affixes = [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key))
  return { total, affixes }
}

export type BuildPresetGear = {
  definitionId: string
  level: GearLevel
  rarity: GearRarity
  relayed?: boolean
  baseAffix: GearValue
  additionalAffixes: GearValue[]
  attunement?: GearValue
}

export type BuildPreset = {
  id: string
  name: string
  order?: number
  test?: boolean
  relayed?: boolean
  martialArts: WeaponId[]
  setup?: BuildSetup
  bowRingSetByBreakthrough?: Record<string, string>
  gearByTier: Record<string, Partial<Record<GearSlot, BuildPresetGear>>>
  buildGroup?: string
}

export type BuildEntry = {
  id: string
  name: string
  isDefault?: boolean
  presetId?: string
  martialArts?: WeaponId[]
  equipped?: Partial<Record<GearSlot, string>>
  setup?: BuildSetup
}

export type BuildState = { entries: BuildEntry[]; activeBuildId: string; gearItems: GearItem[] }

export type GearValueDefinition = {
  name: string
  percentage?: boolean
  pickable?: boolean
  aggregation?: "max"
  hideZero?: boolean
}

export type AttunementDefinition = GearValueDefinition & {
  tags: string[]
  nameKey?: string
  effect: AttunementTagFilter & { stat: Record<string, number> }
}

export type GearDefinition = {
  name: string
  slots: GearSlot[]
  weapon?: WeaponId
  baseStats: Partial<Record<string, Partial<Record<GearRarity, Partial<CharacterStats>>>>>
  baseAffixes: Record<string, string[]>
  additionalAffixes: Record<string, string[]>
  attunements: string[]
}

type GearData = {
  slots: Record<GearSlot, string>
  affixes: Record<string, GearValueDefinition>
  universalAdditionalAffixes: Record<string, string[]>
  gear: Record<string, GearDefinition>
}

export const gearData = gearJson as unknown as GearData
const pvpAttunements: Record<string, { tags: string[] } & ({ description: string } | { descriptionId: string })> =
  pvpAttunementJson
export const attunementData: Record<string, AttunementDefinition> = {
  ...attunementJson,
  ...Object.fromEntries(
    Object.entries(pvpAttunements).map(([id, definition]) => {
      const descriptionId = "descriptionId" in definition ? definition.descriptionId : id
      const label = pvpAttunements[descriptionId]
      if (!label || !("description" in label)) throw new Error(`Missing PvP attunement description for ${id}.`)
      return [
        `pvpAttunement${id}`,
        {
          name: label.description,
          nameKey: `data.official.pvpAttunements.${descriptionId}.description`,
          tags: definition.tags,
          pickable: false,
          hideZero: true,
          effect: { stat: {} },
        },
      ]
    }),
  ),
}
export function attunementsForGearDefinition(definition: GearDefinition) {
  return Object.entries(attunementData).flatMap(([id, attunement]) =>
    definition.attunements.some(selector => selector === id || attunement.tags.includes(selector)) ||
    definition.slots.some(slot => attunement.tags.includes(slot))
      ? [id]
      : [],
  )
}
const attunementOptionCache = new Map<string, string[]>()
export function cachedAttunementOptions(
  definitionId: string,
  pathTag: string | undefined,
  martialArtTags: string[],
): string[] {
  const cacheKey = `${definitionId}|${pathTag ?? ""}|${martialArtTags.join(",")}`
  const cached = attunementOptionCache.get(cacheKey)
  if (cached) return cached
  const definition = gearData.gear[definitionId]
  const paths = pathTag
    ? [pathTag]
    : Object.values(attunementJson)
        .filter(({ tags }) => tags.includes("Armor") && martialArtTags.some(tag => tags.includes(tag)))
        .flatMap(({ tags }) => tags)
  const options = (definition ? attunementsForGearDefinition(definition) : []).filter(key => {
    const { tags, nameKey } = attunementData[key]
    if (nameKey) {
      // Description aliases stay valid for imports. Only the canonical entry carries picker tags.
      return tags.includes("Universal") || paths.some(tag => tags.includes(tag))
    }
    if (tags.includes("Weapon")) return true
    return (!pathTag || tags.includes(pathTag)) && martialArtTags.some(tag => tags.includes(tag))
  })
  attunementOptionCache.set(cacheKey, options)
  return options
}

/** Base affixes may repeat an additional affix; exclusivity applies within the additional rows. */
export function legalAdditionalAffixes(keys: readonly string[], mode: "inventory" | "suggestion" = "inventory") {
  if (new Set(keys).size !== keys.length) return false
  return retuningJson.exclusiveAffixGroups.every(group => {
    const matches = keys.filter(key => group.keys.includes(key))
    if (matches.length <= 1) return true
    return (
      mode === "inventory" &&
      matches.length === 2 &&
      !!group.legacyPairExcludes &&
      !matches.includes(group.legacyPairExcludes)
    )
  })
}

export function affixOptionsForGearDefinition(
  definition: GearDefinition,
  category: "baseAffixes" | "additionalAffixes",
  level: GearLevel,
  relayed = false,
  includeImportOnly = true,
) {
  const options = definition[category]
  const relayOnly = options[`${level}Relayed`] ?? []
  const standard = (options[String(level)] ?? []).filter(key => relayed || !relayOnly.includes(key))
  const universal = category === "additionalAffixes" ? (gearData.universalAdditionalAffixes[String(level)] ?? []) : []
  const importOnly = includeImportOnly ? (options[`${level}ImportOnly`] ?? []) : []
  return Array.from(new Set([...standard, ...(relayed ? relayOnly : []), ...universal, ...importOnly]))
}
export type StatRollData = { affix: Record<string, number>; attunement: Record<string, number> }
const statData = statJson as Record<string, StatRollData>
export function statRollsForLevel(level: number) {
  return statData[String(level)]
}
export const relayedAffixMultiplier = 0.94
export function maxGearRoll(key: string, category: "affix" | "attunement", relayed = false, level: number = 96) {
  const levelData = statRollsForLevel(level)
  if (!levelData) return undefined
  const attunement = category === "attunement" ? attunementData[key] : undefined
  if (attunement?.pickable === false) return undefined
  const priorityKey = attunement?.tags.includes("Armor") ? "armor" : key
  const value = levelData[category][priorityKey]
  if (typeof value !== "number") return undefined
  return value * (category === "affix" && relayed ? relayedAffixMultiplier : 1)
}
export function clampGearRoll(
  key: string,
  value: number,
  category: "affix" | "attunement",
  relayed = false,
  level: number = 96,
) {
  const maximum = maxGearRoll(key, category, relayed, level)
  return typeof maximum === "number" ? Math.min(value, maximum) : value
}
export type SetDefinition = {
  passiveOnly?: boolean
  experimentalPaths?: string[]
  name: string
  altersTimeline: boolean
  tags: string[]
  options: Record<string, { name: string; effect?: unknown }>
}
export const weaponSetDefinitions = gearSetJson as Record<string, SetDefinition>
export const armorSetDefinitions = (isCN ? { ...armorSetJson, ...cnArmorSets } : armorSetJson) as Record<
  string,
  SetDefinition
>
export const bowRingSetDefinitions = isCN ? { ...bowRingSetJson, ...cnBowRingSets } : bowRingSetJson
const arsenalDefinitions = arsenalJson as Record<string, unknown>
const configuredDefaultSetup = defaultSetupJson as BuildSetup

const cloneBuildSetup = (setup: BuildSetup): BuildSetup => ({
  innerWays: setup.innerWays.map(row => ({ ...row })),
  weaponSets: { ...setup.weaponSets },
  armorSets: { ...setup.armorSets },
  bowRingSet: setup.bowRingSet,
  arsenal: setup.arsenal,
})
const validTier = (value: unknown): value is GearSetTier => value === 0 || value === 2 || value === 4

function normalizeSetSelections(value: unknown, definitions: Record<string, SetDefinition>, fallback: SetSelections) {
  const hasCandidate = Boolean(value && typeof value === "object" && !Array.isArray(value))
  const candidate = hasCandidate ? (value as Record<string, unknown>) : {}
  let remaining = 4
  return Object.fromEntries(
    Object.keys(definitions).map(setName => {
      const raw = candidate[setName]
      const fallbackTier = hasCandidate ? 0 : (fallback[setName] ?? 0)
      const requested = validTier(raw) && String(raw) in definitions[setName].options ? raw : fallbackTier
      const tier = Math.min(requested, remaining) as GearSetTier
      remaining -= tier
      return [setName, tier]
    }),
  )
}

function validSetSelections(value: unknown, definitions: Record<string, SetDefinition>) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const candidate = value as Record<string, unknown>
  return (
    Object.entries(candidate).every(
      ([setName, tier]) => definitions[setName] && validTier(tier) && String(tier) in definitions[setName].options,
    ) && Object.values(candidate).reduce<number>((total, tier) => total + (validTier(tier) ? tier : 0), 0) <= 4
  )
}

export function setAvailableForTags(definition: SetDefinition, martialArtTags: string[], pathTag?: string) {
  return (
    (!pathTag || definition.tags.includes(pathTag)) &&
    [...new Set(martialArtTags)].every(tag => definition.tags.includes(tag))
  )
}

export function availableSetEntriesForTags<T extends SetDefinition>(
  definitions: Record<string, T>,
  martialArtTags: string[],
  pathTag?: string,
) {
  return Object.entries(definitions).filter(([, definition]) =>
    setAvailableForTags(definition, martialArtTags, pathTag),
  )
}

export function setGearPieces(
  current: SetSelections,
  id: string,
  pieces: GearSetTier,
  displayOrder: readonly string[],
): SetSelections {
  const next = { ...current, [id]: pieces }
  switch (pieces) {
    case 4:
      for (const other of displayOrder) if (other !== id) next[other] = 0
      break
    case 2: {
      // Keep the lower equipped row when the new pair displaces one of two pairs.
      const others = displayOrder.filter(other => other !== id && current[other])
      if (others.length === 2) next[others[0]] = 0
      if (others.length) next[others[others.length - 1]] = 2
      break
    }
    case 0:
      break
  }
  return next
}

export function setSelectionChangesTimeline(
  current: SetSelections,
  replacement: SetSelections,
  definitions: Record<string, SetDefinition>,
) {
  return Object.entries(definitions).some(
    ([setName, definition]) => definition.altersTimeline && (current[setName] ?? 0) !== (replacement[setName] ?? 0),
  )
}

function parseInnerWays(value: unknown, expectedLength: number) {
  if (!Array.isArray(value) || value.length !== expectedLength) return undefined
  const parsed = value.map(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return undefined
    const row = item as Record<string, unknown>
    return typeof row.innerWay === "string" && typeof row.tier === "string" && /^T[0-6]$/.test(row.tier)
      ? { innerWay: row.innerWay === "None" ? "" : row.innerWay, tier: row.tier }
      : undefined
  })
  if (!parsed.every(Boolean)) return undefined
  const rows = parsed as InnerWaySelection[]
  const selected = rows.map(row => row.innerWay).filter(Boolean)
  return new Set(selected).size === selected.length ? rows : undefined
}

function normalizeInnerWays(value: unknown, fallback: InnerWaySelection[]) {
  return parseInnerWays(value, fallback.length) ?? fallback.map(row => ({ ...row }))
}

export const defaultBuildSetup = cloneBuildSetup(configuredDefaultSetup)

export function normalizeBuildSetup(value: unknown, fallback: BuildSetup = defaultBuildSetup): BuildSetup {
  const validated = validateUnknown(buildSetupInputSchema, value)
  const candidate =
    validated.success && value && typeof value === "object" && !Array.isArray(value)
      ? (value as Partial<BuildSetup> & { gearSets?: unknown })
      : {}
  const weaponSets = candidate.weaponSets ?? candidate.gearSets
  return {
    innerWays: normalizeInnerWays(candidate.innerWays, fallback.innerWays),
    weaponSets: normalizeSetSelections(weaponSets, weaponSetDefinitions, fallback.weaponSets),
    armorSets: normalizeSetSelections(candidate.armorSets, armorSetDefinitions, fallback.armorSets),
    bowRingSet:
      typeof candidate.bowRingSet === "string" && candidate.bowRingSet in bowRingSetDefinitions
        ? candidate.bowRingSet
        : fallback.bowRingSet,
    arsenal:
      typeof candidate.arsenal === "string" && candidate.arsenal in arsenalDefinitions
        ? candidate.arsenal
        : fallback.arsenal,
  }
}

export function normalizeBuildSetupOverrides(value: unknown): BuildSetupOverrides {
  const validated = validateUnknown(buildSetupOverridesInputSchema, value)
  if (!validated.success) return {}
  const candidate = value as Partial<BuildSetup> & { gearSets?: unknown }
  const result: BuildSetupOverrides = {}
  const innerWays = parseInnerWays(candidate.innerWays, defaultBuildSetup.innerWays.length)
  if (innerWays) result.innerWays = innerWays
  const weaponSets = candidate.weaponSets ?? candidate.gearSets
  if (validSetSelections(weaponSets, weaponSetDefinitions))
    result.weaponSets = normalizeSetSelections(weaponSets, weaponSetDefinitions, defaultBuildSetup.weaponSets)
  if (validSetSelections(candidate.armorSets, armorSetDefinitions))
    result.armorSets = normalizeSetSelections(candidate.armorSets, armorSetDefinitions, defaultBuildSetup.armorSets)
  if (typeof candidate.bowRingSet === "string" && candidate.bowRingSet in bowRingSetDefinitions)
    result.bowRingSet = candidate.bowRingSet
  if (typeof candidate.arsenal === "string" && candidate.arsenal in arsenalDefinitions)
    result.arsenal = candidate.arsenal
  return result
}

const defaultPresetTier = isCN ? 120 : 96
const buildPresetModules = (
  isCN
    ? import.meta.glob("../data/cn/build/**/*.json", { eager: true, import: "default" })
    : import.meta.glob("../data/build/**/*.json", { eager: true, import: "default" })
) as Record<string, BuildPreset>
function buildGroupFromModulePath(modulePath: string) {
  return /\/build\/([^/]+)\//.exec(modulePath)?.[1]
}

export const defaultBuildPresets = Object.entries(buildPresetModules)
  .map(([modulePath, preset]) => Object.assign({}, preset, { buildGroup: buildGroupFromModulePath(modulePath) }))
  .sort(
    (left, right) =>
      (left.order ?? Number.MAX_SAFE_INTEGER) - (right.order ?? Number.MAX_SAFE_INTEGER) ||
      left.name.localeCompare(right.name),
  )

export function buildEntryIsTestPreset(entry: BuildEntry) {
  return entry.isDefault === true && defaultBuildPresets.find(preset => preset.id === entry.presetId)?.test === true
}
function normalizedMartialArts(
  value: unknown,
  equipped: Partial<Record<GearSlot, string>> = {},
  items: GearItem[] = [],
) {
  const explicit = normalizeStoredWeaponIds(value)
  if (explicit.length) return explicit
  const inferred = ["leftWeapon", "rightWeapon"].flatMap(slot => {
    const itemId = equipped[slot as GearSlot]
    const item = itemId ? items.find(candidate => candidate.id === itemId) : undefined
    const weapon = item ? gearData.gear[item.definitionId]?.weapon : undefined
    return weapon ? [weapon] : []
  })
  return inferred.length === 2 ? inferred : [...weaponIds]
}

export function buildEntryMartialArts(entry: BuildEntry) {
  return entry.isDefault
    ? (defaultBuildPresets.find(preset => preset.id === entry.presetId)?.martialArts ?? entry.martialArts ?? [])
    : (entry.martialArts ?? [])
}

export function sameWeaponPair(left: readonly WeaponId[], right: readonly WeaponId[]) {
  if (left.length !== 2 || right.length !== 2) return false
  return [...left].sort().every((weapon, index) => weapon === [...right].sort()[index])
}

export function buildEntryAvailableForMartialArts(entry: BuildEntry, selectedMartialArts: [WeaponId, WeaponId]) {
  const tags = buildEntryMartialArts(entry)
  if (weaponIds.every(weapon => tags.includes(weapon))) return true
  return sameWeaponPair(tags, selectedMartialArts)
}

export function buildEntryAvailableForPath(
  entry: BuildEntry,
  buildGroup: string,
  selectedMartialArts: [WeaponId, WeaponId],
) {
  if (!entry.isDefault) return buildEntryAvailableForMartialArts(entry, selectedMartialArts)
  const preset = defaultBuildPresets.find(candidate => candidate.id === entry.presetId)
  return preset?.buildGroup === undefined || preset.buildGroup === buildGroup
}

const weaponDefinitionIds: Record<WeaponId, string> = {
  boshanQuyueSpear: "spear",
  cangJiangHuMiao: "hengBlade",
  jiuQuLongJian: "panlongStaff",
  jueyuXuanfengSpear: "spear",
  museflowWaistDrum: "ribbonAndDrum",
  willowbendFan: "fan",
  snowparting: "hengBlade",
  phalanxbane: "moBlade",
  thundercry: "moBlade",
  stormbreaker: "spear",
  everspring: "umbrella",
  unfettered: "unfetteredRopeDart",
  heavenwill: "gauntlet",
  skygrasp: "skygraspRopeDart",
  namelessSword: "sword",
  namelessSpear: "spear",
  strategicSword: "sword",
  heavenquakerSpear: "spear",
  vernalUmbrella: "umbrella",
  inkwellFan: "fan",
  panaceaFan: "fan",
  soulshadeUmbrella: "umbrella",
  infernalTwinblades: "dualBlades",
  mortalRopeDart: "unfetteredRopeDart",
  skystrikeGauntlets: "gauntlet",
  rivenTwinblades: "dualBlades",
}

export function gearDefinitionForSlot(slot: GearSlot, weapons: [WeaponId, WeaponId]) {
  const definitionId =
    slot === "leftWeapon"
      ? weaponDefinitionIds[weapons[0]]
      : slot === "rightWeapon"
        ? weaponDefinitionIds[weapons[1]]
        : slot
  return { definitionId, definition: gearData.gear[definitionId] }
}

export function gearItemSupportsSlot(item: GearItem, slot: GearSlot) {
  const definition = gearData.gear[item.definitionId]
  if (!definition?.slots.includes(slot)) return false
  return definition.weapon ? slot === "leftWeapon" || slot === "rightWeapon" : item.slot === slot
}

export function isGearItemCompatible(item: GearItem, slot: GearSlot, weapons: [WeaponId, WeaponId]) {
  const expected = gearDefinitionForSlot(slot, weapons)
  return gearItemSupportsSlot(item, slot) && expected.definitionId === item.definitionId
}

export function gearBaseStats(item: GearItem) {
  return gearData.gear[item.definitionId]?.baseStats[String(item.level)]?.[item.rarity] ?? {}
}

function validGearValue(
  value: unknown,
  allowedKeys: string[],
  definitions: Record<string, unknown>,
): value is GearValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const candidate = value as Partial<GearValue>
  return (
    typeof candidate.key === "string" &&
    allowedKeys.includes(candidate.key) &&
    candidate.key in definitions &&
    typeof candidate.value === "number" &&
    Number.isFinite(candidate.value) &&
    candidate.value >= 0
  )
}

function parseGearItem(value: unknown): GearItem | undefined {
  const validated = validateUnknown(gearItemInputSchema, value)
  if (!validated.success) return undefined
  const candidate = validated.output as Partial<GearItem>
  if (candidate.attunement) {
    const key = canonicalAttunementKey(candidate.attunement.key)
    if (/^pvpAttunement\d+$/.test(key) && !attunementData[key]) delete candidate.attunement
    else candidate.attunement = { ...candidate.attunement, key }
  }
  const level = isGearLevel(candidate.level) ? candidate.level : undefined
  if (level !== undefined && candidate.additionalAffixes) {
    const affixes = candidate.additionalAffixes
    const savedKeys = new Set(affixes.map(affix => affix.key))
    const lowerArmor = candidate.definitionId === "greaves" || candidate.definitionId === "bracer"
    for (let index = affixes.length - 1; index >= 0; index--) {
      const affix = affixes[index]
      const key =
        level === 115 && lowerArmor && affix.key === "singleTargetMysticDmgBoost"
          ? "vsBossDmg"
          : canonicalGearAffixKey(affix.key)
      if (key === affix.key) continue
      const retainedIndex = affixes.findIndex(other => other.key === key)
      if (retainedIndex === -1) {
        affixes[index] = { key, value: affix.value }
        continue
      }
      if (!savedKeys.has(key) && affix.value > affixes[retainedIndex].value) {
        affixes[retainedIndex] = { key, value: affix.value }
      }
      affixes.splice(index, 1)
      const turnedIndex = candidate.turnedAffixIndex
      if (turnedIndex !== undefined) {
        const nextIndex = turnedIndex === index ? retainedIndex : turnedIndex
        candidate.turnedAffixIndex = nextIndex > index ? nextIndex - 1 : nextIndex
      }
    }
  }
  if (typeof candidate.id !== "string" || !candidate.id) return undefined
  if (typeof candidate.definitionId !== "string") return undefined
  const definition = gearData.gear[candidate.definitionId]
  const rarity = candidate.rarity === "Purple" || candidate.rarity === "Gold" ? candidate.rarity : undefined
  const slot = gearSlots.includes(candidate.slot as GearSlot) ? (candidate.slot as GearSlot) : undefined
  if (!definition || !level || !rarity || (!definition.weapon && (!slot || !definition.slots.includes(slot))))
    return undefined
  const relayed = candidate.relayed === true
  const baseAffixOptions = affixOptionsForGearDefinition(definition, "baseAffixes", level, relayed)
  if (relayed && candidate.baseAffix && !baseAffixOptions.includes(candidate.baseAffix.key)) {
    // A relayed copy can carry a base affix from a tier where it was offered.
    for (const earlierLevel of gearLevels) {
      if (earlierLevel >= level) break
      if (affixOptionsForGearDefinition(definition, "baseAffixes", earlierLevel).includes(candidate.baseAffix.key)) {
        baseAffixOptions.push(candidate.baseAffix.key)
        break
      }
    }
  }
  if (!validGearValue(candidate.baseAffix, baseAffixOptions, gearData.affixes)) return undefined
  const additionalAffixes = candidate.additionalAffixes === undefined ? [] : candidate.additionalAffixes
  if (!Array.isArray(additionalAffixes) || additionalAffixes.length > 4) return undefined
  if (
    !additionalAffixes.every(affix =>
      validGearValue(
        affix,
        affixOptionsForGearDefinition(definition, "additionalAffixes", level, relayed),
        gearData.affixes,
      ),
    )
  )
    return undefined
  if (new Set(additionalAffixes.map(affix => affix.key)).size !== additionalAffixes.length) return undefined
  const turnedAffixIndex = candidate.turnedAffixIndex
  if (
    turnedAffixIndex !== undefined &&
    (!Number.isInteger(turnedAffixIndex) || turnedAffixIndex < 0 || turnedAffixIndex >= additionalAffixes.length)
  )
    return undefined
  const attunement =
    candidate.attunement === undefined
      ? undefined
      : validGearValue(candidate.attunement, attunementsForGearDefinition(definition), attunementData)
        ? candidate.attunement
        : undefined
  if (candidate.attunement !== undefined && !attunement) return undefined
  const name = typeof candidate.name === "string" ? candidate.name.trim() : ""
  return {
    id: candidate.id,
    ...(name ? { name } : {}),
    ...(definition.weapon ? {} : { slot }),
    definitionId: candidate.definitionId,
    level,
    rarity,
    ...(relayed ? { relayed: true } : {}),
    baseAffix: candidate.baseAffix,
    additionalAffixes,
    ...(turnedAffixIndex !== undefined ? { turnedAffixIndex } : {}),
    ...(attunement ? { attunement } : {}),
  }
}

function parseGearItems(value: unknown): GearItem[] {
  if (!Array.isArray(value)) return []
  const seenIds = new Set<string>()
  return value.flatMap((candidate): GearItem[] => {
    const item = parseGearItem(candidate)
    if (!item || seenIds.has(item.id)) return []
    seenIds.add(item.id)
    return [item]
  })
}

function parseEquipped(value: unknown, items: GearItem[]) {
  const equippedValues =
    value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const usedIds = new Set<string>()
  return Object.fromEntries(
    gearSlots.flatMap(slot => {
      const id = equippedValues[slot]
      const item = typeof id === "string" && !usedIds.has(id) ? items.find(candidate => candidate.id === id) : undefined
      if (!item || !gearItemSupportsSlot(item, slot)) return []
      usedIds.add(item.id)
      return [[slot, item.id]]
    }),
  ) as Partial<Record<GearSlot, string>>
}

export function parseGearInventory(value: unknown): GearInventory {
  const validated = validateUnknown(gearInventoryInputSchema, value)
  if (!validated.success) return { items: [], equipped: {} }
  const saved = value as { items?: unknown; equipped?: unknown }
  const items = parseGearItems(saved.items)
  return { items, equipped: parseEquipped(saved.equipped, items) }
}

export function loadGearInventory(): GearInventory {
  try {
    const legacy = readLegacyGearInventory({ getItem: key => localStorage.getItem(scopedStorageKey(key)) })
    return legacy === undefined ? { items: [], equipped: {} } : parseGearInventory(legacy)
  } catch {
    return { items: [], equipped: {} }
  }
}

export function buildPresetInventory(preset: BuildPreset, gearTier: GearLevel = defaultPresetTier): GearInventory {
  const gear = preset.gearByTier[String(gearTier)]
  if (!gear) throw new RangeError(`Missing gear tier ${gearTier} in preset ${preset.id}`)
  const entries = gearSlots.flatMap((slot): Array<{ slot: GearSlot; item: GearItem }> => {
    const presetGear = gear[slot]
    if (!presetGear) return []
    const definition = gearData.gear[presetGear.definitionId]
    if (!definition?.slots.includes(slot)) throw new Error(`Invalid ${slot} definition in build preset ${preset.id}.`)
    const relayed = presetGear.relayed === true || preset.relayed === true
    if (
      !validGearValue(
        presetGear.baseAffix,
        affixOptionsForGearDefinition(definition, "baseAffixes", presetGear.level, relayed),
        gearData.affixes,
      )
    )
      throw new Error(`Invalid base affix in build preset ${preset.id}.`)
    if (
      presetGear.additionalAffixes.length !== 4 ||
      !presetGear.additionalAffixes.every(affix =>
        validGearValue(
          affix,
          affixOptionsForGearDefinition(definition, "additionalAffixes", presetGear.level, relayed),
          gearData.affixes,
        ),
      ) ||
      new Set(presetGear.additionalAffixes.map(affix => affix.key)).size !== 4
    )
      throw new Error(`Invalid additional affixes in build preset ${preset.id}.`)
    if (
      presetGear.attunement !== undefined &&
      !validGearValue(presetGear.attunement, attunementsForGearDefinition(definition), attunementData)
    )
      throw new Error(`Invalid attunement in build preset ${preset.id}.`)
    return [
      {
        slot,
        item: {
          id: `preset:${preset.id}:${slot}`,
          ...(definition.weapon ? {} : { slot }),
          definitionId: presetGear.definitionId,
          level: presetGear.level,
          rarity: presetGear.rarity,
          ...(relayed ? { relayed: true } : {}),
          baseAffix: { ...presetGear.baseAffix },
          additionalAffixes: presetGear.additionalAffixes.map(affix => ({ ...affix })),
          ...(presetGear.attunement ? { attunement: { ...presetGear.attunement } } : {}),
        },
      },
    ]
  })
  return {
    items: entries.map(({ item }) => item),
    equipped: Object.fromEntries(entries.map(({ slot, item }) => [slot, item.id])),
  }
}

function alignEquippedWeapons(inventory: GearInventory, weapons: [WeaponId, WeaponId]): GearInventory {
  const weaponSlots: GearSlot[] = ["leftWeapon", "rightWeapon"]
  const candidates = weaponSlots.flatMap(slot => {
    const itemId = inventory.equipped[slot]
    const item = itemId ? inventory.items.find(candidate => candidate.id === itemId) : undefined
    return item ? [item] : []
  })
  const usedIds = new Set<string>()
  const equipped = { ...inventory.equipped }
  for (const slot of weaponSlots) {
    const expectedDefinitionId = gearDefinitionForSlot(slot, weapons).definitionId
    const item = candidates.find(
      candidate => !usedIds.has(candidate.id) && candidate.definitionId === expectedDefinitionId,
    )
    if (item) {
      equipped[slot] = item.id
      usedIds.add(item.id)
    } else {
      delete equipped[slot]
    }
  }
  return { ...inventory, equipped }
}

export function resolveBuildInventory(
  entry: BuildEntry,
  sharedItems: GearItem[] = [],
  weapons?: [WeaponId, WeaponId],
  gearTier: GearLevel = defaultPresetTier,
): GearInventory {
  let inventory: GearInventory
  if (entry.isDefault) {
    const preset = defaultBuildPresets.find(candidate => candidate.id === entry.presetId)
    inventory = preset ? buildPresetInventory(preset, gearTier) : { items: [], equipped: {} }
  } else {
    inventory = { items: sharedItems, equipped: entry.equipped ?? {} }
  }
  return weapons ? alignEquippedWeapons(inventory, weapons) : inventory
}

export function resolvePresetSetup(preset: BuildPreset | undefined, breakthrough?: string): BuildSetup {
  const bowRingSet = breakthrough && preset?.bowRingSetByBreakthrough?.[breakthrough]
  return normalizeBuildSetup(bowRingSet ? { ...preset?.setup, bowRingSet } : preset?.setup)
}

export function resolveBuildSetup(entry?: BuildEntry, breakthrough?: string): BuildSetup {
  if (entry?.isDefault) {
    const preset = defaultBuildPresets.find(candidate => candidate.id === entry.presetId)
    return resolvePresetSetup(preset, breakthrough)
  }
  return normalizeBuildSetup(entry?.setup)
}

function duplicateGearId(buildId: string, slot: GearSlot, usedIds: Set<string>) {
  const baseId = `${buildId}:gear:${slot}`
  let id = baseId
  let suffix = 2
  while (usedIds.has(id)) id = `${baseId}:${suffix++}`
  usedIds.add(id)
  return id
}

export function duplicateGearItem(item: GearItem, id: string): GearItem {
  return {
    ...item,
    id,
    baseAffix: { ...item.baseAffix },
    additionalAffixes: item.additionalAffixes.map(affix => ({ ...affix })),
    ...(item.attunement ? { attunement: { ...item.attunement } } : {}),
  }
}

export function duplicateBuildState(
  current: BuildState,
  sourceId: string,
  duplicate: { id: string; name: string },
  gearTier: GearLevel = defaultPresetTier,
  breakthrough?: string,
): BuildState {
  const source = current.entries.find(entry => entry.id === sourceId)
  if (!source) throw new Error(`Cannot duplicate missing build ${sourceId}.`)
  if (current.entries.some(entry => entry.id === duplicate.id))
    throw new Error(`Cannot duplicate a build using existing ID ${duplicate.id}.`)

  const baseEntry: BuildEntry = {
    id: duplicate.id,
    name: duplicate.name,
    martialArts: [...buildEntryMartialArts(source)],
    setup: resolveBuildSetup(source, breakthrough),
  }
  if (!source.isDefault) {
    return { ...current, entries: [...current.entries, { ...baseEntry, equipped: { ...source.equipped } }] }
  }

  const presetInventory = resolveBuildInventory(source, [], undefined, gearTier)
  const usedGearIds = new Set(current.gearItems.map(item => item.id))
  const equippedGearIds = new Set<string>()
  const addedItems: GearItem[] = []
  const equipped = Object.fromEntries(
    gearSlots.flatMap(slot => {
      const presetItemId = presetInventory.equipped[slot]
      const presetItem = presetItemId ? presetInventory.items.find(item => item.id === presetItemId) : undefined
      if (!presetItem) return []
      const existing = [...current.gearItems, ...addedItems].find(
        candidate => !equippedGearIds.has(candidate.id) && gearValuesMatch(candidate, presetItem),
      )
      const item = existing ?? duplicateGearItem(presetItem, duplicateGearId(duplicate.id, slot, usedGearIds))
      if (!existing) addedItems.push(item)
      equippedGearIds.add(item.id)
      return [[slot, item.id]]
    }),
  ) as Partial<Record<GearSlot, string>>

  return {
    ...current,
    gearItems: [...current.gearItems, ...addedItems],
    entries: [...current.entries, { ...baseEntry, equipped }],
  }
}

function migrateInventoryToShared(inventory: GearInventory, ownerId: string, sharedItems: GearItem[]) {
  const usedIds = new Set(sharedItems.map(item => item.id))
  const migratedIds = new Map<string, string>()
  for (const item of inventory.items) {
    let id = item.id
    if (usedIds.has(id)) {
      const baseId = `${id}:migrated:${ownerId}`
      id = baseId
      let suffix = 2
      while (usedIds.has(id)) id = `${baseId}:${suffix++}`
    }
    usedIds.add(id)
    migratedIds.set(item.id, id)
    sharedItems.push(id === item.id ? item : { ...item, id })
  }
  return Object.fromEntries(
    gearSlots.flatMap(slot => {
      const legacyId = inventory.equipped[slot]
      const migratedId = legacyId ? migratedIds.get(legacyId) : undefined
      return migratedId ? [[slot, migratedId]] : []
    }),
  ) as Partial<Record<GearSlot, string>>
}

export function serializeBuildState(state: BuildState) {
  return JSON.stringify({
    version: 8,
    entries: state.entries
      .filter(entry => !entry.isDefault)
      .map(entry => ({
        id: entry.id,
        name: entry.name,
        martialArts: normalizedMartialArts(entry.martialArts, entry.equipped, state.gearItems),
        equipped: entry.equipped ?? {},
        setup: normalizeBuildSetup(entry.setup),
      })),
    gearItems: state.gearItems.map(withoutWeaponSlot),
  })
}

/** The payload a file export and a share link both carry, so one import reads either. */
function exportedBuildPayload(
  gearItems: GearItem[],
  builds: Array<{
    id: string
    name: string
    martialArts: WeaponId[]
    equipped: Partial<Record<GearSlot, string>>
    setup: BuildSetup
  }>,
  pretty = true,
) {
  return JSON.stringify(
    {
      format: buildExportFormat,
      version: 7,
      exportedAt: new Date().toISOString(),
      gearItems: gearItems.map(withoutWeaponSlot),
      builds,
    },
    null,
    pretty ? 2 : undefined,
  )
}

export function exportBuildState(state: BuildState) {
  return exportedBuildPayload(
    state.gearItems,
    state.entries
      .filter(entry => !entry.isDefault)
      .map(entry => ({
        id: entry.id,
        name: entry.name,
        martialArts: normalizedMartialArts(entry.martialArts, entry.equipped, state.gearItems),
        equipped: entry.equipped ?? {},
        setup: normalizeBuildSetup(entry.setup),
      })),
  )
}

/**
 * One build with only the gear it equips, which is what a share link carries. The rest of the
 * inventory stays with the sender, and a preset is resolved first because its gear lives in game
 * data rather than in the shared items.
 *
 * The name is passed in because a preset's display name is localized by the editor.
 */
export function exportSharedBuild(entry: BuildEntry, inventory: GearInventory, name: string, breakthrough?: string) {
  const equippedIds = new Set(Object.values(inventory.equipped))
  return exportedBuildPayload(
    inventory.items.filter(item => equippedIds.has(item.id)),
    [
      {
        id: entry.id,
        name,
        martialArts: normalizedMartialArts(buildEntryMartialArts(entry), inventory.equipped, inventory.items),
        equipped: inventory.equipped,
        setup: resolveBuildSetup(entry, breakthrough),
      },
    ],
    false,
  )
}

function importedId(originalId: string, usedIds: Set<string>) {
  if (!usedIds.has(originalId)) {
    usedIds.add(originalId)
    return originalId
  }
  const baseId = `${originalId}:imported`
  let id = baseId
  let suffix = 2
  while (usedIds.has(id)) id = `${baseId}:${suffix++}`
  usedIds.add(id)
  return id
}

function withoutWeaponSlot(item: GearItem): GearItem {
  if (!gearData.gear[item.definitionId]?.weapon || item.slot === undefined) return item
  const { slot: _legacySlot, ...slotlessItem } = item
  return slotlessItem
}

function comparableGearValue(value: GearValue) {
  return `${value.key}\u0000${value.value}`
}

function gearValuesMatch(left: GearItem, right: GearItem) {
  if (
    left.definitionId !== right.definitionId ||
    left.level !== right.level ||
    left.rarity !== right.rarity ||
    Boolean(left.relayed) !== Boolean(right.relayed) ||
    (left.turnedAffixIndex === undefined ? undefined : left.additionalAffixes[left.turnedAffixIndex]?.key) !==
      (right.turnedAffixIndex === undefined ? undefined : right.additionalAffixes[right.turnedAffixIndex]?.key) ||
    comparableGearValue(left.baseAffix) !== comparableGearValue(right.baseAffix) ||
    (left.attunement ? comparableGearValue(left.attunement) : "") !==
      (right.attunement ? comparableGearValue(right.attunement) : "")
  )
    return false
  const leftAdditional = left.additionalAffixes.map(comparableGearValue).sort()
  const rightAdditional = right.additionalAffixes.map(comparableGearValue).sort()
  return (
    leftAdditional.length === rightAdditional.length &&
    leftAdditional.every((value, index) => value === rightAdditional[index])
  )
}

export function mergeImportedBuildState(
  current: BuildState,
  value: unknown,
  options: { reuseIdenticalGear?: boolean } = {},
) {
  const validated = validateUnknown(buildExportInputSchema, value)
  if (!validated.success) throw new Error("This is not a Where Builds Meet export file.")
  const source = value as { format?: unknown; version?: unknown; gearItems?: unknown; builds?: unknown }
  if (
    source.format !== buildExportFormat ||
    (source.version !== 1 &&
      source.version !== 2 &&
      source.version !== 3 &&
      source.version !== 4 &&
      source.version !== 5 &&
      source.version !== 6 &&
      source.version !== 7) ||
    !Array.isArray(source.gearItems) ||
    !Array.isArray(source.builds)
  ) {
    throw new Error("This file uses an unsupported build export format.")
  }

  const importedItems = parseGearItems(source.gearItems)
  if (importedItems.some(item => !legalAdditionalAffixes(item.additionalAffixes.map(affix => affix.key)))) {
    throw new Error("The build contains mutually exclusive additional affixes on the same item.")
  }
  const usedGearIds = new Set(current.gearItems.map(item => item.id))
  const gearIdMap = new Map<string, string>()
  let reusedGearCount = 0
  const addedItems: GearItem[] = []
  for (const item of importedItems) {
    const existing = options.reuseIdenticalGear
      ? [...current.gearItems, ...addedItems].find(
          candidate => (candidate.name ?? "") === (item.name ?? "") && gearValuesMatch(candidate, item),
        )
      : undefined
    if (existing) {
      gearIdMap.set(item.id, existing.id)
      reusedGearCount += 1
      continue
    }
    const id = importedId(item.id, usedGearIds)
    gearIdMap.set(item.id, id)
    addedItems.push(id === item.id ? item : { ...item, id })
  }

  const usedBuildIds = new Set(current.entries.map(entry => entry.id))
  const addedBuilds = source.builds.flatMap((value): BuildEntry[] => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return []
    const candidate = value as {
      id?: unknown
      name?: unknown
      isDefault?: unknown
      martialArts?: unknown
      weapons?: unknown
      equipped?: unknown
      setup?: unknown
    }
    if (
      candidate.isDefault === true ||
      typeof candidate.id !== "string" ||
      !candidate.id ||
      typeof candidate.name !== "string" ||
      !candidate.name.trim()
    )
      return []
    const sourceEquipped = parseEquipped(candidate.equipped, importedItems)
    const equipped = Object.fromEntries(
      gearSlots.flatMap(slot => {
        const originalId = sourceEquipped[slot]
        const id = originalId ? gearIdMap.get(originalId) : undefined
        return id ? [[slot, id]] : []
      }),
    ) as Partial<Record<GearSlot, string>>
    return [
      {
        id: importedId(candidate.id, usedBuildIds),
        name: candidate.name,
        martialArts: normalizedMartialArts(candidate.martialArts ?? candidate.weapons, equipped, [
          ...current.gearItems,
          ...addedItems,
        ]),
        equipped,
        setup: normalizeBuildSetup(candidate.setup),
      },
    ]
  })

  return {
    state: {
      ...current,
      gearItems: [...current.gearItems, ...addedItems],
      entries: [...current.entries, ...addedBuilds],
    },
    importedGearCount: addedItems.length,
    reusedGearCount,
    importedBuildCount: addedBuilds.length,
    importedBuildIds: addedBuilds.map(entry => entry.id),
  }
}

function currentPresetId(id: string) {
  switch (id) {
    case "pure-fully-relayed-min-ew":
      return isCN ? "pure-fully-relayed-min" : id
    case "deluge-fully-relayed-max-hw":
      return "deluge-fully-relayed-max-cs"
    case "deluge-full-min-ew":
      return "deluge-full-max-ib"
    case "deluge-fully-relayed-min-rw":
    case "deluge-fully-relayed-min-ib":
    case "deluge-fully-relayed-max-rw":
      return "deluge-fully-relayed-max-ib"
    default:
      return id
  }
}

function migratePresetBuildName(preset: BuildPreset, savedName: unknown) {
  if (typeof savedName !== "string" || !savedName.trim()) return preset.name
  if (isCN && preset.id === "pure-fully-relayed-min" && savedName === "Pure Fully Relayed Min EW Build")
    return preset.name
  if (preset.id === "wings-graduate" && savedName === "Graduate Build") return preset.name
  if (preset.id === "deluge-fully-relayed-max-cs" && savedName === "Fully Relayed Max Hawkwing Build")
    return preset.name
  if (preset.id === "deluge-fully-relayed-max-ib" && savedName === "Fully Relayed Min Ivorybloom Build")
    return preset.name
  const alignedName = savedName.includes(" Build ")
    ? savedName.replace(" Build ", " ") + " Build"
    : savedName + " Build"
  return alignedName === preset.name ? preset.name : savedName
}

export function loadBuildState(): BuildState {
  try {
    const savedValue = getPersistentItem(buildListStorageKey)
    const saved = JSON.parse(savedValue ?? "null") as unknown
    const validatedRecord =
      saved && typeof saved === "object" && !Array.isArray(saved)
        ? validateUnknown(storedBuildStateSchema, saved)
        : undefined
    const savedRecord = validatedRecord?.success ? (saved as { entries?: unknown; gearItems?: unknown }) : undefined
    const savedEntries = Array.isArray(saved) ? saved : Array.isArray(savedRecord?.entries) ? savedRecord.entries : []
    const sharedItems = savedRecord ? parseGearItems(savedRecord.gearItems) : []
    const legacySetup = normalizeBuildSetup(readLegacyBuildSetup())
    const defaultIds = new Set(defaultBuildPresets.map(preset => preset.id))
    const defaults: BuildEntry[] = defaultBuildPresets.map(preset => {
      // An existing preset's label takes precedence when a retired preset maps to it.
      const savedDefault =
        savedEntries.find(entry => entry?.id === preset.id) ??
        savedEntries.find(entry => typeof entry?.id === "string" && currentPresetId(entry.id) === preset.id)
      return {
        id: preset.id,
        name: migratePresetBuildName(preset, savedDefault?.name),
        isDefault: true,
        presetId: preset.id,
        martialArts: [...preset.martialArts],
      }
    })
    const customEntries = savedEntries.flatMap((value): BuildEntry[] => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return []
      const candidate = value as {
        id?: unknown
        name?: unknown
        martialArts?: unknown
        weapons?: unknown
        inventory?: unknown
        equipped?: unknown
        setup?: unknown
      }
      if (
        typeof candidate.id !== "string" ||
        !candidate.id ||
        defaultIds.has(currentPresetId(candidate.id)) ||
        typeof candidate.name !== "string" ||
        !candidate.name.trim()
      )
        return []
      const equipped = candidate.inventory
        ? migrateInventoryToShared(parseGearInventory(candidate.inventory), candidate.id, sharedItems)
        : parseEquipped(candidate.equipped, sharedItems)
      return [
        {
          id: candidate.id,
          name: candidate.name,
          martialArts: normalizedMartialArts(candidate.martialArts ?? candidate.weapons, equipped, sharedItems),
          equipped,
          setup: normalizeBuildSetup(candidate.setup, legacySetup),
        },
      ]
    })
    const entries = [...defaults, ...customEntries]
    if (savedValue === null) {
      const legacyInventory = loadGearInventory()
      if (legacyInventory.items.length > 0) {
        const equipped = migrateInventoryToShared(legacyInventory, "migrated-build", sharedItems)
        entries.push({
          id: "migrated-build",
          name: "My Build",
          martialArts: normalizedMartialArts(undefined, equipped, sharedItems),
          equipped,
          setup: legacySetup,
        })
      }
    }
    const savedActiveId = getPersistentItem(activeBuildStorageKey)
    const requestedActiveId = savedActiveId ? currentPresetId(savedActiveId) : savedActiveId
    const fallbackActiveId =
      savedValue === null && entries.some(entry => entry.id === "migrated-build") ? "migrated-build" : defaults[0]?.id
    const activeBuildId =
      requestedActiveId && entries.some(entry => entry.id === requestedActiveId)
        ? requestedActiveId
        : (fallbackActiveId ?? entries[0]?.id ?? "")
    return { entries, activeBuildId, gearItems: sharedItems }
  } catch {
    const entries = defaultBuildPresets.map((preset): BuildEntry => ({
      id: preset.id,
      name: preset.name,
      isDefault: true,
      presetId: preset.id,
      martialArts: [...preset.martialArts],
    }))
    return { entries, activeBuildId: entries[0]?.id ?? "", gearItems: [] }
  }
}

export function calculateEquippedGearEffects(
  inventory: GearInventory,
  weapons: [WeaponId, WeaponId],
  enforceWeaponCompatibility = true,
) {
  const stats: Partial<CharacterStats> = {}
  const attunement: Partial<AttunementStats> = {}
  const addStat = (key: keyof CharacterStats, value: number) => {
    switch (gearData.affixes[key]?.aggregation) {
      case "max":
        stats[key] = Math.max(stats[key] ?? value, value)
        break
      default:
        stats[key] = (stats[key] ?? 0) + value
    }
  }
  const addAttunement = (key: keyof AttunementStats, value: number) => {
    attunement[key] = (attunement[key] ?? 0) + value
  }

  for (const slot of gearSlots) {
    const equippedId = inventory.equipped[slot]
    const item = inventory.items.find(candidate => candidate.id === equippedId && gearItemSupportsSlot(candidate, slot))
    if (!item || (enforceWeaponCompatibility && !isGearItemCompatible(item, slot, weapons))) continue
    for (const [key, value] of Object.entries(gearBaseStats(item))) {
      if (typeof value === "number" && Number.isFinite(value)) addStat(key as keyof CharacterStats, value)
    }
    for (const affix of [item.baseAffix, ...item.additionalAffixes]) {
      if (gearData.affixes[affix.key]) addStat(affix.key as keyof CharacterStats, affix.value)
    }
    if (item.attunement) {
      const definition = attunementData[item.attunement.key]
      if (definition && definition.pickable !== false)
        addAttunement(item.attunement.key as keyof AttunementStats, item.attunement.value)
    }
  }

  return { stats, attunement }
}
