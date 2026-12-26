import * as v from "valibot"

import type { PathId } from "@/application/contracts"
import { gearSlots, parseGearInventory, type GearInventory, type GearSlot } from "@/gear"
import { getPersistentItem, setPersistentItem } from "@/persistentStorage"
import { gearInventoryInputSchema } from "@/schemas/build"
import { parseJson } from "@/schemas/json"

import { gearPlannerStorageKey, legacyGearPlannerStorageKey } from "./characterKeys"

export const planNameMaxLength = 32

export function limitPlanName(name: string) {
  return name.trim().slice(0, planNameMaxLength)
}

const gearSlotSchema = v.picklist(gearSlots)

const planGroupSchema = v.object({
  selectedId: v.string(),
  plans: v.array(
    v.object({
      id: v.string(),
      name: v.optional(v.string()),
      inventory: gearInventoryInputSchema,
      completedSlots: v.optional(v.array(gearSlotSchema)),
    }),
  ),
})
const planCatalogSchema = v.record(v.string(), v.unknown())

export type SavedGearPlan = { id: string; name?: string; inventory: GearInventory; completedSlots?: GearSlot[] }
export type GearPlans = { selectedId: string; plans: SavedGearPlan[] }

const initialPlanId = "initial"

function readCatalog(key: string) {
  const parsed = parseJson(planCatalogSchema, getPersistentItem(key) ?? "{}")
  return parsed.success ? parsed.output : {}
}

function planGroupKey(pathId: PathId, buildId: string) {
  return `${pathId}/${buildId}`
}

function stripPlannedTurn(inventory: GearInventory): GearInventory {
  if (!inventory.items.some(item => item.turnedAffixIndex !== undefined)) return inventory
  return {
    ...inventory,
    items: inventory.items.map(item => {
      if (item.turnedAffixIndex === undefined) return item
      const { turnedAffixIndex: _ignored, ...clean } = item
      return clean
    }),
  }
}

function sanitizeCompletedSlots(
  completedSlots: readonly GearSlot[] | undefined,
  inventory: GearInventory,
): GearSlot[] | undefined {
  if (!completedSlots?.length) return undefined
  const seen = new Set<GearSlot>()
  const valid: GearSlot[] = []
  for (const slot of completedSlots) {
    if (seen.has(slot) || !inventory.equipped[slot]) continue
    seen.add(slot)
    valid.push(slot)
  }
  return valid.length ? valid : undefined
}

export function loadGearPlans(pathId: PathId, buildId: string): GearPlans {
  const catalog = readCatalog(gearPlannerStorageKey)
  const parsed = v.safeParse(planGroupSchema, catalog[planGroupKey(pathId, buildId)])
  if (parsed.success) {
    const { selectedId, plans } = parsed.output
    return {
      selectedId: plans.some(plan => plan.id === selectedId) ? selectedId : (plans[0]?.id ?? ""),
      plans: plans.map(plan => {
        const name = plan.name ? limitPlanName(plan.name) : undefined
        const inventory = stripPlannedTurn(parseGearInventory(plan.inventory))
        const completedSlots = sanitizeCompletedSlots(plan.completedSlots, inventory)
        const next: SavedGearPlan = { id: plan.id, inventory }
        if (name) next.name = name
        if (completedSlots) next.completedSlots = completedSlots
        return next
      }),
    }
  }
  // An old draft knew its build but not its path. Keep it with the first path that saves it.
  const alreadyScoped = Object.keys(catalog).some(key => key.slice(key.indexOf("/") + 1) === buildId)
  const legacy = alreadyScoped ? undefined : readCatalog(legacyGearPlannerStorageKey)[buildId]
  return {
    selectedId: initialPlanId,
    plans: [{ id: initialPlanId, inventory: stripPlannedTurn(parseGearInventory(legacy)) }],
  }
}

export function saveGearPlans(pathId: PathId, buildId: string, group: GearPlans) {
  const catalog = readCatalog(gearPlannerStorageKey)
  const sanitized: GearPlans = {
    ...group,
    plans: group.plans.map(plan => {
      const inventory = stripPlannedTurn(plan.inventory)
      const completedSlots = sanitizeCompletedSlots(plan.completedSlots, inventory)
      const { completedSlots: _old, ...rest } = plan
      return completedSlots ? { ...rest, inventory, completedSlots } : { ...rest, inventory }
    }),
  }
  setPersistentItem(gearPlannerStorageKey, JSON.stringify({ ...catalog, [planGroupKey(pathId, buildId)]: sanitized }))
}
