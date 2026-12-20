import retuningJson from "@gamedata/retuning.json"

import type { PathId } from "@/application/contracts"
import { affixOptionsForGearDefinition, gearData, legalAdditionalAffixes, type GearItem } from "@/gear"

export function legalSuggestedAffixes(keys: readonly string[]) {
  return legalAdditionalAffixes(keys, "suggestion")
}

export type RetuneOutcome = { key: string; min: number; max: number }
type RetuningData = { items: Record<string, string>; pools: Record<string, Partial<Record<PathId, RetuneOutcome[]>>> }
const data = retuningJson as RetuningData

export function retunePool(item: GearItem, pathId: PathId): readonly RetuneOutcome[] | undefined {
  const group = data.items[`${item.level}/${item.rarity}/${item.definitionId}`]
  return data.pools[group]?.[pathId]
}

export type RetuneCandidate = RetuneOutcome & { index: number; item: GearItem }

export function retuneCandidates(item: GearItem, pathId: PathId): RetuneCandidate[] {
  if (item.relayed) return []
  const pool = retunePool(item, pathId)
  const definition = gearData.gear[item.definitionId]
  if (!pool || !definition) return []
  const allowed = affixOptionsForGearDefinition(definition, "additionalAffixes", item.level)
  return item.additionalAffixes.flatMap((source, index) => {
    if (item.turnedAffixIndex !== undefined && item.turnedAffixIndex !== index) return []
    return pool.flatMap(outcome => {
      if (outcome.key === source.key || !allowed.includes(outcome.key)) return []
      const additionalAffixes = item.additionalAffixes.map((affix, position) =>
        position === index ? { key: outcome.key, value: outcome.max } : affix,
      )
      if (!legalSuggestedAffixes(additionalAffixes.map(affix => affix.key))) return []
      return [{ ...outcome, index, item: { ...item, additionalAffixes, turnedAffixIndex: index } }]
    })
  })
}
