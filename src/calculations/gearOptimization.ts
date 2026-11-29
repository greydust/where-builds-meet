import { breakthroughProfile } from "@/application/gameData/setup"
import {
  gearData,
  gearSlots,
  isGearItemCompatible,
  maxGearRoll,
  type BuildEntry,
  type GearItem,
  type GearSlot,
  type GearValue,
} from "@/gear"

import { createGearCandidateEvaluator } from "./gearCandidateEvaluator"
import {
  buildRotationCalculationBundle,
  measurementSubject,
  type MeasurementContext,
} from "./rotationCalculationBundle"
import { rotationGearTimelineKey } from "./rotationCalculator"
import type { RotationRecord } from "./rotationTimeline"
import type { ThroughputReading } from "./rotationWorkerTransport"

export const gearSearchLimits = { combinations: 100_000 }
export type EquippedGear = Partial<Record<GearSlot, string>>
export type GearSearchOptions = {
  maximizeRelay?: boolean
  attunement?: "maximize" | { weapon: GearValue; armor: GearValue }
}
export type GearSearchInput = {
  options?: GearSearchOptions
  /** Zero disables both estimated and elapsed time limits. Defaults to two minutes. */
  timeLimitMinutes?: number
  build: BuildEntry
  items: GearItem[]
  context: MeasurementContext
  rotation: RotationRecord
}
export type GearSearchProgress = {
  phase: "preparing" | "searching" | "completed"
  completed: number
  total: number
  fast: number
  rebuild: number
  estimatedMs?: number
  equipped: EquippedGear
  /** Slots using the second version of a mixed-roll item. */
  alternateRelay?: GearSlot[]
  reading?: ThroughputReading
}
export type GearSearchFailure = "tooMany" | "tooLong" | "noCombinations"
export class GearSearchError extends Error {
  readonly reason: GearSearchFailure
  constructor(reason: GearSearchFailure) {
    super(reason)
    this.reason = reason
  }
}

/** Names and ids do not affect damage; affix order does affect floating-point addition. */
export function gearCalculationIdentity(item: GearItem) {
  return JSON.stringify([
    item.definitionId,
    item.slot,
    item.level,
    item.rarity,
    item.relayed === true,
    item.baseAffix,
    item.additionalAffixes,
    item.attunement,
  ])
}

/** Equivalent weapons retain their multiplicity so two physical copies may fill two slots. */
export function gearCombinationCandidates(
  input: GearSearchInput,
  versions = input.items.map(item => [item]),
): EquippedGear[] {
  const groups = new Map<string, GearItem[][]>()
  for (const itemVersions of versions) {
    const key = JSON.stringify(itemVersions.map(gearCalculationIdentity))
    const group = groups.get(key) ?? []
    group.push(itemVersions)
    groups.set(key, group)
  }
  const weapons = input.context.environment.settings.weapons
  const choices = gearSlots.map(slot =>
    [...groups.values()].filter(group => isGearItemCompatible(group[0][0], slot, weapons)),
  )
  const used = new Map<GearItem[][], number>()
  const equipped: EquippedGear = {}
  const results: EquippedGear[] = []
  const visit = (index: number) => {
    if (index === gearSlots.length) {
      results.push({ ...equipped })
      if (results.length > gearSearchLimits.combinations) throw new GearSearchError("tooMany")
      return
    }
    const slot = gearSlots[index]
    if (choices[index].length === 0) {
      visit(index + 1)
      return
    }
    for (const group of choices[index]) {
      const count = used.get(group) ?? 0
      if (count >= group.length) continue
      used.set(group, count + 1)
      for (const version of group[count]) {
        equipped[slot] = version.id
        visit(index + 1)
      }
      used.set(group, count)
    }
    delete equipped[slot]
  }
  visit(0)
  if (!results.length) throw new GearSearchError("noCombinations")
  return results
}

export function gearSearchItemVersions({ items, options, context }: GearSearchInput): GearItem[][] {
  if (!options?.maximizeRelay && !options?.attunement) return items.map(item => [item])
  const { gearTier } = breakthroughProfile(context.environment.settings)
  const applyAttunement = (item: GearItem) => {
    const { attunement } = options
    if (attunement === "maximize" && item.attunement) {
      const { key, value } = item.attunement
      return { ...item, attunement: { key, value: maxGearRoll(key, "attunement", false, item.level) ?? value } }
    }
    if (attunement && attunement !== "maximize") {
      switch (gearData.gear[item.definitionId]?.attunements[0]) {
        case "Weapon":
          return { ...item, attunement: attunement.weapon }
        case "Armor":
          return { ...item, attunement: attunement.armor }
      }
    }
    return item
  }
  return items.map(item => {
    const upgrade = item.level < gearTier && !item.relayed
    if (!options.maximizeRelay || (!upgrade && item.level !== gearTier)) return [applyAttunement(item)]

    let belowCap = false
    let aboveCap = false
    const relayRoll = (affix: GearValue): GearValue => {
      const cap = maxGearRoll(affix.key, "affix", true, gearTier) ?? affix.value
      belowCap ||= affix.value < cap
      aboveCap ||= affix.value > cap
      return { ...affix, value: item.relayed ? Math.max(affix.value, cap) : cap }
    }
    const relayed = {
      ...item,
      level: gearTier,
      relayed: true,
      baseAffix: relayRoll(item.baseAffix),
      additionalAffixes: item.additionalAffixes.map(relayRoll),
    }
    if (upgrade || item.relayed || !aboveCap) return [applyAttunement(relayed)]
    if (!belowCap) return [applyAttunement(item)]
    return [applyAttunement(item), applyAttunement(relayed)]
  })
}

/** Runs entirely in its own worker; only compact progress and best-so-far gear cross the boundary. */
export function optimizeGear(
  input: GearSearchInput,
  report: (progress: GearSearchProgress) => void,
  now: () => number = () => performance.now(),
) {
  const minutes = input.timeLimitMinutes ?? 2
  const timeLimitMs = minutes === 0 ? Infinity : minutes * 60_000
  const started = now()
  const versions = gearSearchItemVersions(input)
  const usedIds = new Set(input.items.map(item => item.id))
  const relaySources = new Map<string, string>()
  let nextRelayId = 0
  for (const [original, relayed] of versions) {
    if (!relayed) continue
    let id: string
    do {
      id = `gear-search-relay:${nextRelayId++}`
    } while (usedIds.has(id))
    relaySources.set(id, original.id)
    relayed.id = id
  }
  const items = versions.flat()
  const candidates = gearCombinationCandidates(input, versions)
  const bundleFor = (equipped: EquippedGear) =>
    buildRotationCalculationBundle(
      measurementSubject({
        build: { ...input.build, equipped },
        gearItems: items,
        context: input.context,
        rotation: input.rotation,
      }),
    )
  const original = bundleFor(input.build.equipped ?? {})
  const { baseline, originalKey, evaluate } = createGearCandidateEvaluator(original)
  let best = { ...input.build.equipped }
  let reading: ThroughputReading = {
    dps: baseline.metrics.dps,
    hps: baseline.metrics.hps,
    totalDamage: baseline.metrics.totalDamage,
  }
  let lastReport = -Infinity
  let progress: GearSearchProgress = {
    phase: "preparing",
    completed: 0,
    total: candidates.length,
    fast: 0,
    rebuild: 0,
    equipped: best,
    reading,
  }
  const publish = (force = false) => {
    if (!force && now() - lastReport < 100) return
    lastReport = now()
    const equipped = { ...best }
    const alternateRelay: GearSlot[] = []
    for (const slot of gearSlots) {
      const sourceId = relaySources.get(best[slot] ?? "")
      if (!sourceId) continue
      equipped[slot] = sourceId
      alternateRelay.push(slot)
    }
    report({ ...progress, equipped, reading, ...(alternateRelay.length ? { alternateRelay } : {}) })
  }
  publish(true)
  const assertBudget = () => {
    if (now() - started > timeLimitMs) {
      publish(true)
      throw new GearSearchError("tooLong")
    }
  }
  const measure = (equipped: EquippedGear) => {
    const bundle = bundleFor(equipped)
    const before = now()
    const result = evaluate(bundle)
    return { ...result, ms: now() - before }
  }
  // The same single-item swaps shown in the inventory rank the exhaustive search; they never prune it.
  const scores = new Map<string, number>()
  for (const slot of gearSlots) {
    for (const id of new Set(candidates.map(candidate => candidate[slot]))) {
      if (!id) continue
      assertBudget()
      const sourceId = relaySources.get(id) ?? id
      const equipped = Object.fromEntries(
        Object.entries(input.build.equipped ?? {}).filter(([, itemId]) => itemId !== sourceId),
      )
      const result = measure({ ...equipped, [slot]: id })
      scores.set(`${slot}:${id}`, result.reading.dps - baseline.metrics.dps)
      publish()
    }
  }
  const samples = { fast: [] as number[], rebuild: [] as number[] }
  const ranked = candidates.map(equipped => {
    assertBudget()
    const bundle = bundleFor(equipped)
    const fast = originalKey !== undefined && rotationGearTimelineKey(bundle, baseline) === originalKey
    if (fast) progress.fast += 1
    else progress.rebuild += 1
    const sample = fast ? samples.fast : samples.rebuild
    if (sample.length < 3) sample.push(measure(equipped).ms)
    publish()
    return { equipped, score: gearSlots.reduce((sum, slot) => sum + (scores.get(`${slot}:${equipped[slot]}`) ?? 0), 0) }
  })
  const conservativeCost = (samples: number[]) => (samples.length ? Math.max(...samples, 0.01) * 1.5 : 0)
  // Include another sheet-resolution pass as well as measured damage evaluation costs.
  const preparationMs = now() - started
  progress.estimatedMs =
    preparationMs * 2 +
    progress.fast * conservativeCost(samples.fast) +
    progress.rebuild * conservativeCost(samples.rebuild)
  if (progress.estimatedMs > timeLimitMs) throw new GearSearchError("tooLong")
  ranked.sort((a, b) => b.score - a.score)
  progress = { ...progress, phase: "searching" }
  publish(true)
  let bestRelayCount = 0
  for (const candidate of ranked) {
    assertBudget()
    const result = measure(candidate.equipped)
    const relayCount = Object.values(candidate.equipped).filter(id => relaySources.has(id)).length
    if (result.reading.dps > reading.dps || (result.reading.dps === reading.dps && relayCount < bestRelayCount)) {
      best = candidate.equipped
      reading = result.reading
      bestRelayCount = relayCount
    }
    progress.completed += 1
    publish()
  }
  progress = { ...progress, phase: "completed" }
  publish(true)
}
