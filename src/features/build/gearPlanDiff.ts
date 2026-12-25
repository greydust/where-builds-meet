import type { BuildStatState } from "@/application/buildStatState"
import { characterStatAvailableForSettings } from "@/application/characterComposition"
import type { CalculatorSettings, PathId } from "@/application/contracts"
import { formatNumber } from "@/application/formatting"
import { mainAttributeForWeapons } from "@/calculations/effectiveStats"
import { allStatDefinitions } from "@/data/statDefinitions"
import {
  attunementData,
  buildEntryMartialArts,
  duplicateGearItem,
  gearData,
  gearSlots,
  gearValuesMatch,
  isGearItemCompatible,
  normalizeBuildSetup,
  resolveBuildInventory,
  resolveBuildSetup,
  type BuildEntry,
  type BuildState,
  type GearInventory,
  type GearItem,
  type GearLevel,
  type GearSlot,
  type GearValue,
  type GearValueDefinition,
} from "@/gear"
import { dataText, gameText, t } from "@/i18n"
import type { CharacterStats, WeaponId } from "@/types"

import { gearAttunementLabel } from "./GearEditor"

const epsilon = 1e-9

export type GearValueDiffKind = "same" | "added" | "changed-key" | "changed-value" | "removed"

export type GearValueDiff = { kind: GearValueDiffKind; current?: GearValue; planned?: GearValue; delta?: number }

export type GearSlotDiff = {
  slot: GearSlot
  hasPlan: boolean
  isModified: boolean
  levelChanged: boolean
  rarityChanged: boolean
  relayedChanged: boolean
  metaChanged: boolean
  baseAffix: GearValueDiff
  additionalAffixes: GearValueDiff[]
  removedAdditionalAffixes: GearValue[]
  attunement: GearValueDiff
  hasAffixChange: boolean
  hasAttunementChange: boolean
  hasAttunementTypeChange: boolean
}

export type GearCardRowDiff = {
  tone: "affix" | "attunement"
  status: "added" | "changed" | "changed-value" | "removed"
  direction?: "up" | "down"
  badge: string
  previousLabel?: string
}

export type GearCardDiff = {
  metaChanged: boolean
  baseAffix?: GearCardRowDiff
  additionalAffixes: ReadonlyArray<GearCardRowDiff | undefined>
  attunement?: GearCardRowDiff
  removedAttunement?: { label: string; value: string; badge: string }
}

export type PlanSlotChangeSummary = { slot: GearSlot; diff: GearSlotDiff }

export type PlanChangesSummary = {
  plannedSlotCount: number
  modifiedSlotCount: number
  attunementChangedCount: number
  attunementTypeChangedCount: number
  affixChangedSlotCount: number
  bySlot: Record<GearSlot, GearSlotDiff>
  attunementChanges: PlanSlotChangeSummary[]
}

export type StatDeltaRow = {
  id: string
  label: string
  current: number
  planned: number
  delta: number
  unit: "%" | ""
  kind: "rate" | "stat"
  overcapped?: boolean
  cap?: number
  uncappedCurrent?: number
  uncappedPlanned?: number
  uncappedDelta?: number
}

function sameNumber(left: number, right: number) {
  return Math.abs(left - right) <= epsilon
}

export function formatGearValue(value: number, definition?: Pick<GearValueDefinition, "percentage" | "hideZero">) {
  if (definition?.hideZero && Math.abs(value) <= epsilon) return ""
  const scaled = definition?.percentage ? value * 100 : value
  return `${formatNumber(scaled, 2)}${definition?.percentage ? "%" : ""}`
}

export function formatAttunementEntry(attunement: GearValue | undefined) {
  if (!attunement) return t("ui.app.none")
  const label = gearAttunementLabel(attunement.key)
  const val = formatGearValue(attunement.value, attunementData[attunement.key])
  return val ? `${label} (${val})` : label
}

export function formatSignedGearValue(value: number, definition?: Pick<GearValueDefinition, "percentage">) {
  const scaled = definition?.percentage ? value * 100 : value
  const formatted = formatNumber(Math.abs(scaled), 2)
  if (formatted === "0") return "0"
  const sign = scaled > 0 ? "+" : "-"
  return `${sign}${formatted}${definition?.percentage ? "%" : ""}`
}

export function formatSignedPercent(pct: number | undefined) {
  if (pct === undefined || Math.abs(pct) < 1e-6) return undefined
  const formatted = formatNumber(Math.abs(pct), 2)
  if (formatted === "0") return undefined
  return `${pct > 0 ? "+" : "-"}${formatted}%`
}

export function formatPercentChange(delta: number, baseline: number | undefined) {
  if (!baseline || baseline <= 0 || Math.abs(delta) < 1e-6) return undefined
  return formatSignedPercent((delta / baseline) * 100)
}

function compareGearValue(current: GearValue | undefined, planned: GearValue | undefined): GearValueDiff {
  if (!current && !planned) return { kind: "same" }
  if (!current && planned) return { kind: "added", planned }
  if (current && !planned) return { kind: "removed", current }
  if (current!.key !== planned!.key) return { kind: "changed-key", current, planned }
  if (!sameNumber(current!.value, planned!.value)) {
    return { kind: "changed-value", current, planned, delta: planned!.value - current!.value }
  }
  return { kind: "same", current, planned }
}

export function diffGearSlot(
  slot: GearSlot,
  current: GearItem | undefined,
  planned: GearItem | undefined,
): GearSlotDiff {
  if (!planned) {
    return {
      slot,
      hasPlan: false,
      isModified: false,
      levelChanged: false,
      rarityChanged: false,
      relayedChanged: false,
      metaChanged: false,
      baseAffix: { kind: "same", current: current?.baseAffix },
      additionalAffixes: [],
      removedAdditionalAffixes: [],
      attunement: { kind: "same", current: current?.attunement },
      hasAffixChange: false,
      hasAttunementChange: false,
      hasAttunementTypeChange: false,
    }
  }

  const levelChanged = current !== undefined && current.level !== planned.level
  const rarityChanged = current !== undefined && current.rarity !== planned.rarity
  const relayedChanged = current !== undefined && Boolean(current.relayed) !== Boolean(planned.relayed)
  const metaChanged = current === undefined || levelChanged || rarityChanged || relayedChanged

  const baseAffix = compareGearValue(current?.baseAffix, planned.baseAffix)

  const currentAdditionalByKey = new Map((current?.additionalAffixes ?? []).map(affix => [affix.key, affix]))
  const plannedAdditionalKeys = new Set(planned.additionalAffixes.map(affix => affix.key))

  const additionalAffixes: GearValueDiff[] = planned.additionalAffixes.map(affix => {
    const existing = currentAdditionalByKey.get(affix.key)
    if (!existing) return { kind: "added", planned: affix }
    if (!sameNumber(existing.value, affix.value)) {
      return { kind: "changed-value", current: existing, planned: affix, delta: affix.value - existing.value }
    }
    return { kind: "same", current: existing, planned: affix }
  })

  const removedAdditionalAffixes = (current?.additionalAffixes ?? []).filter(
    affix => !plannedAdditionalKeys.has(affix.key),
  )

  const attunement = compareGearValue(current?.attunement, planned.attunement)
  const hasAttunementChange = attunement.kind !== "same"
  const hasAttunementTypeChange =
    attunement.kind === "added" || attunement.kind === "removed" || attunement.kind === "changed-key"
  const hasAffixChange =
    baseAffix.kind !== "same" ||
    additionalAffixes.some(diff => diff.kind !== "same") ||
    removedAdditionalAffixes.length > 0
  const isModified = current === undefined || metaChanged || hasAffixChange || hasAttunementChange

  return {
    slot,
    hasPlan: true,
    isModified,
    levelChanged,
    rarityChanged,
    relayedChanged,
    metaChanged,
    baseAffix,
    additionalAffixes,
    removedAdditionalAffixes,
    attunement,
    hasAffixChange,
    hasAttunementChange,
    hasAttunementTypeChange,
  }
}

function previousValueLabel(
  previousKey: string | undefined,
  tone: "affix" | "attunement",
  definitions: Record<string, GearValueDefinition>,
) {
  if (!previousKey) return undefined
  switch (tone) {
    case "attunement":
      return gearAttunementLabel(previousKey)
    case "affix":
      return gameText(definitions[previousKey]?.name ?? previousKey)
  }
}

function deltaDirection(delta: number | undefined): "up" | "down" | undefined {
  if (delta === undefined || Math.abs(delta) <= epsilon) return undefined
  return delta > 0 ? "up" : "down"
}

function rowDiffForValue(
  diff: GearValueDiff,
  tone: "affix" | "attunement",
  definitions: Record<string, GearValueDefinition>,
): GearCardRowDiff | undefined {
  switch (diff.kind) {
    case "same":
    case "removed":
      return undefined
    case "added":
      return { tone, status: "added", badge: t("ui.gearPlanner.diffNew") }
    case "changed-key":
      return {
        tone,
        status: "changed",
        badge: t("ui.gearPlanner.diffChanged"),
        previousLabel: previousValueLabel(diff.current?.key, tone, definitions),
      }
    case "changed-value": {
      const definition = diff.planned ? definitions[diff.planned.key] : undefined
      const deltaLabel =
        diff.delta !== undefined ? formatSignedGearValue(diff.delta, definition) : t("ui.gearPlanner.diffChanged")
      return {
        tone,
        status: "changed-value",
        direction: deltaDirection(diff.delta),
        badge: deltaLabel === "0" ? t("ui.gearPlanner.diffChanged") : deltaLabel,
      }
    }
  }
}

export function toGearCardDiff(slotDiff: GearSlotDiff): GearCardDiff | undefined {
  if (!slotDiff.hasPlan) return undefined
  const baseAffix = rowDiffForValue(slotDiff.baseAffix, "affix", gearData.affixes)
  const additionalAffixes = slotDiff.additionalAffixes.map(diff => rowDiffForValue(diff, "affix", gearData.affixes))
  const attunement = rowDiffForValue(slotDiff.attunement, "attunement", attunementData)
  const removedAttunement =
    slotDiff.attunement.kind === "removed" && slotDiff.attunement.current
      ? {
          label: gearAttunementLabel(slotDiff.attunement.current.key),
          value: formatGearValue(slotDiff.attunement.current.value, attunementData[slotDiff.attunement.current.key]),
          badge: t("ui.gearPlanner.diffRemoved"),
        }
      : undefined
  const labelMetaChanged = slotDiff.levelChanged || slotDiff.rarityChanged

  if (!labelMetaChanged && !baseAffix && !additionalAffixes.some(Boolean) && !attunement && !removedAttunement) {
    return undefined
  }
  return { metaChanged: labelMetaChanged, baseAffix, additionalAffixes, attunement, removedAttunement }
}

export function equippedSlotItem(inventory: GearInventory, slot: GearSlot, weapons: [WeaponId, WeaponId]) {
  return inventory.items.find(item => item.id === inventory.equipped[slot] && isGearItemCompatible(item, slot, weapons))
}

export function summarizePlanChanges(
  current: GearInventory,
  plan: GearInventory,
  weapons: [WeaponId, WeaponId],
): PlanChangesSummary {
  const bySlot = {} as Record<GearSlot, GearSlotDiff>
  const attunementChanges: PlanSlotChangeSummary[] = []
  let plannedSlotCount = 0
  let modifiedSlotCount = 0
  let attunementChangedCount = 0
  let attunementTypeChangedCount = 0
  let affixChangedSlotCount = 0

  for (const slot of gearSlots) {
    const diff = diffGearSlot(slot, equippedSlotItem(current, slot, weapons), equippedSlotItem(plan, slot, weapons))
    bySlot[slot] = diff
    if (diff.hasPlan) plannedSlotCount += 1
    if (diff.isModified) modifiedSlotCount += 1
    if (diff.hasAttunementChange) {
      attunementChangedCount += 1
      if (diff.hasAttunementTypeChange) attunementTypeChangedCount += 1
      attunementChanges.push({ slot, diff })
    }
    if (diff.hasAffixChange) affixChangedSlotCount += 1
  }

  attunementChanges.sort(
    (left, right) => Number(right.diff.hasAttunementTypeChange) - Number(left.diff.hasAttunementTypeChange),
  )

  return {
    plannedSlotCount,
    modifiedSlotCount,
    attunementChangedCount,
    attunementTypeChangedCount,
    affixChangedSlotCount,
    bySlot,
    attunementChanges,
  }
}

const attributeAttackStatKeys = {
  bellstrike: ["minBellstrike", "maxBellstrike"] as const,
  stonesplit: ["minStonesplit", "maxStonesplit"] as const,
  silkbind: ["minSilkbind", "maxSilkbind"] as const,
  bamboocut: ["minBamboocut", "maxBamboocut"] as const,
}

export function diffBuildStats(
  current: BuildStatState,
  planned: BuildStatState,
  settings: CalculatorSettings,
  pathId: PathId,
): StatDeltaRow[] {
  const stats: StatDeltaRow[] = []

  const addRate = (
    id: string,
    label: string,
    currentVal: number,
    plannedVal: number,
    uncappedCurrent: number | undefined,
    uncappedPlanned: number | undefined,
    cap: number,
  ) => {
    const delta = plannedVal - currentVal
    const uncappedDelta = (uncappedPlanned ?? plannedVal) - (uncappedCurrent ?? currentVal)
    if (Math.abs(delta) <= 1e-5 && Math.abs(uncappedDelta) <= 1e-5) return
    stats.push({
      id,
      label,
      current: currentVal * 100,
      planned: plannedVal * 100,
      delta: delta * 100,
      unit: "%",
      kind: "rate",
      overcapped: uncappedPlanned !== undefined && uncappedPlanned > cap + 1e-5,
      cap: cap * 100,
      ...(uncappedCurrent !== undefined && uncappedPlanned !== undefined
        ? {
            uncappedCurrent: uncappedCurrent * 100,
            uncappedPlanned: uncappedPlanned * 100,
            uncappedDelta: uncappedDelta * 100,
          }
        : {}),
    })
  }

  addRate(
    "effectivePrecision",
    t("ui.app.effectivePrecision"),
    current.derivedStats.effectivePrecision,
    planned.derivedStats.effectivePrecision,
    current.derivedStats.uncappedPrecision,
    planned.derivedStats.uncappedPrecision,
    1,
  )
  addRate(
    "effectiveCrit",
    t("ui.app.effectiveCritical"),
    current.derivedStats.effectiveCrit,
    planned.derivedStats.effectiveCrit,
    current.derivedStats.uncappedCrit,
    planned.derivedStats.uncappedCrit,
    0.8,
  )
  addRate(
    "effectiveAffinity",
    t("ui.app.effectiveAffinity"),
    current.derivedStats.effectiveAffinity,
    planned.derivedStats.effectiveAffinity,
    current.derivedStats.uncappedAffinity,
    planned.derivedStats.uncappedAffinity,
    0.4,
  )

  const mainAttribute = mainAttributeForWeapons(settings.weapons)
  const priorityOrder = new Set<keyof CharacterStats>([
    "minPhys",
    "maxPhys",
    ...(mainAttribute ? attributeAttackStatKeys[mainAttribute] : []),
    "minVoidAttack",
    "maxVoidAttack",
    "power",
    "agility",
    "momentum",
    "allMartialArts",
    "allMysticDmgBoost",
    "vsBossDmg",
    "critDmgBonus",
    "affinityDmgBonus",
    "physicalPenetration",
    "formlessPenetration",
  ])

  const orderedDefs = [
    ...allStatDefinitions.filter(def => priorityOrder.has(def.key)),
    ...allStatDefinitions.filter(def => !priorityOrder.has(def.key)),
  ]
  const handled = new Set<keyof CharacterStats>(["precision", "crit", "affinity"])

  for (const def of orderedDefs) {
    if (handled.has(def.key)) continue
    if (!characterStatAvailableForSettings(def.key, settings, pathId)) continue
    const curVal = current.stats[def.key] ?? 0
    const nextVal = planned.stats[def.key] ?? 0
    const rawDelta = nextVal - curVal
    if (Math.abs(rawDelta) <= 1e-6) continue
    const isPercent = def.unit === "%"
    const scale = isPercent ? 100 : 1
    stats.push({
      id: def.key,
      label: dataText(`stat.${def.key}`, def.label),
      current: curVal * scale,
      planned: nextVal * scale,
      delta: rawDelta * scale,
      unit: isPercent ? "%" : "",
      kind: "stat",
    })
  }

  const extraPenKeys: Array<{ key: "physicalPenetration" | "formlessPenetration"; label: string }> = [
    { key: "physicalPenetration", label: t("system.attunement.physicalPenetration") },
    { key: "formlessPenetration", label: t("system.attunement.formlessPenetration") },
  ]
  const includedStatIds = new Set(stats.map(row => row.id))
  for (const { key, label } of extraPenKeys) {
    if (includedStatIds.has(key)) continue
    const curVal = current.stats[key] ?? 0
    const nextVal = planned.stats[key] ?? 0
    if (Math.abs(nextVal - curVal) <= 1e-6) continue
    stats.push({ id: key, label, current: curVal, planned: nextVal, delta: nextVal - curVal, unit: "", kind: "stat" })
  }

  return stats
}

function uniqueGearId(buildId: string, slot: GearSlot, usedIds: Set<string>) {
  const baseId = `${buildId}:gear:${slot}`
  let id = baseId
  let suffix = 2
  while (usedIds.has(id)) id = `${baseId}:${suffix++}`
  usedIds.add(id)
  return id
}

export type SlotUpgradeImpact = {
  slot: GearSlot
  rank: number
  dpsDelta: number
  pctDelta?: number
  hasAttunementTypeChange: boolean
}

/**
 * Produces a complete gear inventory taking `plan`'s item only for slots in `includedSlots`
 * and falling back to `current` for all other slots.
 */
export function mergePlannedSlots(
  current: GearInventory,
  plan: GearInventory,
  weapons: [WeaponId, WeaponId],
  includedSlots: ReadonlySet<GearSlot>,
): GearInventory {
  const items: GearItem[] = []
  const equipped: GearInventory["equipped"] = {}
  for (const slot of gearSlots) {
    const planned = includedSlots.has(slot) ? equippedSlotItem(plan, slot, weapons) : undefined
    const item = planned ?? equippedSlotItem(current, slot, weapons)
    if (!item) continue
    equipped[slot] = item.id
    items.push(item)
  }
  return { items, equipped }
}

/**
 * Copies every slot from `target` that differs from `current` into a fresh plan inventory.
 * Slots already matching `current` stay untouched so the plan highlights only real changes,
 * and `turnedAffixIndex` is stripped because planned gear cannot carry Turn history.
 */
export function planInventoryFromBuild(input: {
  current: GearInventory
  target: GearInventory
  weapons: [WeaponId, WeaponId]
  createId: () => string
}): { inventory: GearInventory; changedSlots: number } {
  const items: GearItem[] = []
  const equipped: GearInventory["equipped"] = {}
  for (const slot of gearSlots) {
    const targetItem = equippedSlotItem(input.target, slot, input.weapons)
    if (!targetItem) continue
    const { turnedAffixIndex: _ignored, ...cleanTarget } = duplicateGearItem(targetItem, input.createId())
    const currentItem = equippedSlotItem(input.current, slot, input.weapons)
    if (!diffGearSlot(slot, currentItem, cleanTarget).isModified) continue
    equipped[slot] = cleanTarget.id
    items.push(cleanTarget)
  }
  return { inventory: { items, equipped }, changedSlots: items.length }
}

/**
 * Promotes a finished gear plan into a brand-new custom build without altering the source build.
 * Reuses identical shared items from `current.gearItems` so saving a plan never floods inventory
 * with duplicate copies of unchanged pieces.
 */
export function buildStateWithPlanAsNewBuild(input: {
  current: BuildState
  sourceBuild: BuildEntry
  plannedInventory: GearInventory
  newBuildId: string
  name: string
  weapons: [WeaponId, WeaponId]
  gearTier: GearLevel
}): BuildState {
  const { current, sourceBuild, plannedInventory, newBuildId, name, weapons, gearTier } = input
  if (current.entries.some(entry => entry.id === newBuildId)) {
    throw new Error(`Cannot create a build using existing ID ${newBuildId}.`)
  }
  const sourceInventory = resolveBuildInventory(sourceBuild, current.gearItems, weapons, gearTier)
  const usedGearIds = new Set(current.gearItems.map(item => item.id))
  const equippedGearIds = new Set<string>()
  const addedItems: GearItem[] = []
  const equipped: Partial<Record<GearSlot, string>> = {}

  for (const slot of gearSlots) {
    const item = equippedSlotItem(plannedInventory, slot, weapons) ?? equippedSlotItem(sourceInventory, slot, weapons)
    if (!item) continue
    const existing = [...current.gearItems, ...addedItems].find(
      candidate =>
        !equippedGearIds.has(candidate.id) &&
        (candidate.name ?? "") === (item.name ?? "") &&
        gearValuesMatch(candidate, item),
    )
    const resolved = existing ?? duplicateGearItem(item, uniqueGearId(newBuildId, slot, usedGearIds))
    if (!existing) addedItems.push(resolved)
    equippedGearIds.add(resolved.id)
    equipped[slot] = resolved.id
  }

  const sourceMartialArts = buildEntryMartialArts(sourceBuild)
  const nextEntry: BuildEntry = {
    id: newBuildId,
    name: name.trim(),
    martialArts: sourceMartialArts.length > 0 ? [...sourceMartialArts] : [...weapons],
    setup: normalizeBuildSetup(resolveBuildSetup(sourceBuild)),
    equipped,
  }

  return { ...current, gearItems: [...current.gearItems, ...addedItems], entries: [...current.entries, nextEntry] }
}
