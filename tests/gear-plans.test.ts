// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"

import { resolveBuildStatState } from "@/application/buildStatState"
import type { CalculatorSettings, SetupSelections } from "@/application/contracts"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { legacyGearPlannerStorageKey } from "@/application/persistence/characterKeys"
import { limitPlanName, loadGearPlans, saveGearPlans } from "@/application/persistence/gearPlans"
import { newDraft, prepareGearItem } from "@/features/build/GearEditor"
import {
  buildStateWithPlanAsNewBuild,
  diffBuildStats,
  diffGearSlot,
  mergePlannedSlots,
  planInventoryFromBuild,
  summarizePlanChanges,
  toGearCardDiff,
} from "@/features/build/gearPlanDiff"
import { plannerSlotGroups } from "@/features/build/GearPlannerTab"
import {
  affixOptionsForGearDefinition,
  attunementData,
  buildPresetInventory,
  cachedAttunementOptions,
  defaultBuildPresets,
  defaultBuildSetup,
  gearDefinitionForSlot,
  gearSlots,
  type BuildEntry,
  type BuildState,
  type GearInventory,
  type GearItem,
} from "@/gear"
import { setPersistentItem } from "@/persistentStorage"
import type { WeaponId } from "@/types"

afterEach(() => localStorage.clear())

const weapons: [WeaponId, WeaponId] = ["snowparting", "phalanxbane"]
const emptySetupSelections: SetupSelections = {
  food: "None",
  enduranceFood: "None",
  script: "None",
  divinecraft: "None",
}

function sampleHelmet(overrides: Partial<GearItem> = {}): GearItem {
  return {
    id: "helmet-1",
    definitionId: "helmet",
    slot: "helmet",
    level: 100,
    rarity: "Gold",
    baseAffix: { key: "precision", value: 0.06 },
    additionalAffixes: [
      { key: "crit", value: 0.05 },
      { key: "maxPhys", value: 40 },
    ],
    attunement: { key: "snowpartingChargedBoost", value: 0.06 },
    ...overrides,
  }
}

describe("gearPlans persistence", () => {
  it("keeps legacy gear, optional plan names, and separate plans on their assigned combat path", () => {
    const inventory: GearInventory = {
      items: [
        {
          id: "planned-helmet",
          definitionId: "helmet",
          slot: "helmet",
          level: 100,
          rarity: "Gold",
          baseAffix: { key: "precision", value: 0.06 },
          additionalAffixes: [],
        },
      ],
      equipped: { helmet: "planned-helmet" },
    }
    setPersistentItem(legacyGearPlannerStorageKey, JSON.stringify({ build: inventory }))
    const original = loadGearPlans("stonesplitStrength", "build").plans[0]
    const namedAlternate = {
      id: "alternate",
      name: limitPlanName("  Boss Swap Target  "),
      inventory: { items: [], equipped: {} },
    }
    saveGearPlans("stonesplitStrength", "build", { plans: [original, namedAlternate], selectedId: namedAlternate.id })

    expect(original.inventory).toEqual(inventory)
    expect(loadGearPlans("stonesplitStrength", "build")).toEqual({
      plans: [original, { id: "alternate", name: "Boss Swap Target", inventory: { items: [], equipped: {} } }],
      selectedId: namedAlternate.id,
    })
    expect(loadGearPlans("bamboocutWind", "build").plans.map(plan => plan.inventory.items)).toEqual([[]])

    saveGearPlans("stonesplitStrength", "build", { plans: [], selectedId: "" })
    expect(loadGearPlans("stonesplitStrength", "build")).toEqual({ plans: [], selectedId: "" })
    expect(loadGearPlans("bamboocutWind", "build").plans.map(plan => plan.inventory.items)).toEqual([[]])
  })

  it("strips any saved turnedAffixIndex from planned gear on load", () => {
    const turnedPlanItem: GearItem = {
      id: "planned-pendant",
      definitionId: "pendant",
      slot: "pendant",
      level: 100,
      rarity: "Gold",
      turnedAffixIndex: 0,
      baseAffix: { key: "maxPhys", value: 45 },
      additionalAffixes: [{ key: "crit", value: 0.05 }],
    }
    saveGearPlans("stonesplitStrength", "build", {
      selectedId: "p1",
      plans: [{ id: "p1", inventory: { items: [turnedPlanItem], equipped: { pendant: turnedPlanItem.id } } }],
    })
    const loaded = loadGearPlans("stonesplitStrength", "build").plans[0]?.inventory.items[0]
    expect(loaded?.turnedAffixIndex).toBeUndefined()
  })

  it("persists completedSlots and prunes slots no longer present in the plan inventory", () => {
    const plannedHelmet = sampleHelmet({ id: "plan-helmet-done" })
    saveGearPlans("stonesplitStrength", "build", {
      selectedId: "p1",
      plans: [
        {
          id: "p1",
          inventory: { items: [plannedHelmet], equipped: { helmet: plannedHelmet.id } },
          completedSlots: ["helmet", "helmet", "greaves"],
        },
      ],
    })
    expect(loadGearPlans("stonesplitStrength", "build").plans[0]?.completedSlots).toEqual(["helmet"])
  })
})

describe("gearPlanDiff", () => {
  it("ignores additional affix order while flagging attunement and affix diffs accurately", () => {
    const current = sampleHelmet()
    const reorderedSame = sampleHelmet({ id: "helmet-2", additionalAffixes: [...current.additionalAffixes].reverse() })
    const sameDiff = diffGearSlot("helmet", current, reorderedSame)
    expect(sameDiff.isModified).toBe(false)
    expect(sameDiff.hasAttunementChange).toBe(false)
    expect(sameDiff.hasAffixChange).toBe(false)
    expect(toGearCardDiff(sameDiff)).toBeUndefined()

    const swappedAttunement = sampleHelmet({
      id: "helmet-3",
      additionalAffixes: [
        { key: "crit", value: 0.062 },
        { key: "power", value: 30 },
      ],
      attunement: { key: "phalanxbaneMartialBoost", value: 0.055 },
    })
    const changedDiff = diffGearSlot("helmet", current, swappedAttunement)
    expect(changedDiff.isModified).toBe(true)
    expect(changedDiff.hasAttunementChange).toBe(true)
    expect(changedDiff.hasAttunementTypeChange).toBe(true)
    expect(changedDiff.attunement.kind).toBe("changed-key")
    expect(changedDiff.hasAffixChange).toBe(true)
    expect(changedDiff.additionalAffixes.map(entry => entry.kind)).toEqual(["changed-value", "added"])
    expect(changedDiff.removedAdditionalAffixes.map(entry => entry.key)).toEqual(["maxPhys"])

    const cardDiff = toGearCardDiff(changedDiff)
    expect(cardDiff?.attunement?.tone).toBe("attunement")
    expect(cardDiff?.attunement?.status).toBe("changed")
    expect(cardDiff?.attunement?.previousLabel).toBeTruthy()
    expect(cardDiff?.additionalAffixes[0]).toMatchObject({
      tone: "affix",
      status: "changed-value",
      direction: "up",
      badge: "+1.2%",
    })
    expect(cardDiff?.additionalAffixes[1]).toMatchObject({ tone: "affix", status: "added" })

    const removedAttunementItem = sampleHelmet({ id: "helmet-4", attunement: undefined })
    const removedDiff = diffGearSlot("helmet", current, removedAttunementItem)
    expect(removedDiff.attunement.kind).toBe("removed")
    expect(toGearCardDiff(removedDiff)?.removedAttunement).toBeTruthy()
  })

  it("summarizes plan changes and effective stat deltas", () => {
    const currentHelmet = sampleHelmet()
    const plannedHelmet = sampleHelmet({
      id: "helmet-plan",
      additionalAffixes: [
        { key: "crit", value: 0.08 },
        { key: "power", value: 45 },
      ],
      attunement: { key: "snowpartingChargedBoost", value: 0.075 },
    })
    const currentInventory: GearInventory = { items: [currentHelmet], equipped: { helmet: currentHelmet.id } }
    const planInventory: GearInventory = { items: [plannedHelmet], equipped: { helmet: plannedHelmet.id } }

    const summary = summarizePlanChanges(currentInventory, planInventory, weapons)
    expect(summary.plannedSlotCount).toBe(1)
    expect(summary.modifiedSlotCount).toBe(1)
    expect(summary.attunementChangedCount).toBe(1)
    expect(summary.attunementTypeChangedCount).toBe(0)
    expect(summary.attunementChanges.map(entry => entry.slot)).toEqual(["helmet"])

    const build: BuildEntry = {
      id: "custom-build",
      name: "Main",
      martialArts: [...weapons],
      equipped: { helmet: currentHelmet.id },
      setup: defaultBuildSetup,
    }
    const settings: CalculatorSettings = { weapons: [...weapons], breakthrough: "20", ping: 40 }
    const currentState = resolveBuildStatState({
      build,
      gearItems: [currentHelmet],
      settings,
      statOverrides: {},
      attunementOverrides: {},
      setupSelections: emptySetupSelections,
      pathId: "stonesplitStrength",
    })
    const plannedState = resolveBuildStatState({
      build,
      gearItems: [currentHelmet],
      gearInventory: planInventory,
      settings,
      statOverrides: {},
      attunementOverrides: {},
      setupSelections: emptySetupSelections,
      pathId: "stonesplitStrength",
    })
    const statDiff = diffBuildStats(currentState, plannedState, settings, "stonesplitStrength")
    expect(statDiff.some(row => row.id === "effectiveCrit" && row.delta > 0)).toBe(true)
    expect(statDiff.some(row => row.id === "power" && row.delta > 0)).toBe(true)
  })

  it("promotes a plan to a new custom build while reusing identical shared items", () => {
    const unchangedHelmet = sampleHelmet({ id: "shared-helmet" })
    const currentGreaves: GearItem = {
      id: "shared-greaves",
      definitionId: "greaves",
      slot: "greaves",
      level: 100,
      rarity: "Gold",
      baseAffix: { key: "maxPhys", value: 45 },
      additionalAffixes: [{ key: "crit", value: 0.05 }],
      attunement: { key: "snowpartingChargedBoost", value: 0.05 },
    }
    const plannedGreaves: GearItem = {
      ...currentGreaves,
      id: "plan-greaves",
      attunement: { key: "phalanxbaneMartialBoost", value: 0.06 },
    }
    const sourceBuild: BuildEntry = {
      id: "source-build",
      name: "Main Build",
      martialArts: [...weapons],
      equipped: { helmet: unchangedHelmet.id, greaves: currentGreaves.id },
      setup: defaultBuildSetup,
    }
    const state: BuildState = {
      entries: [sourceBuild],
      activeBuildId: sourceBuild.id,
      gearItems: [unchangedHelmet, currentGreaves],
    }

    const next = buildStateWithPlanAsNewBuild({
      current: state,
      sourceBuild,
      plannedInventory: {
        items: [unchangedHelmet, plannedGreaves],
        equipped: { helmet: unchangedHelmet.id, greaves: plannedGreaves.id },
      },
      newBuildId: "promoted-build",
      name: "Main Build - Plan 1",
      weapons,
      gearTier: 100,
    })

    expect(next.entries).toHaveLength(2)
    const promoted = next.entries.find(entry => entry.id === "promoted-build")!
    expect(promoted.name).toBe("Main Build - Plan 1")
    // Unchanged helmet reuses the existing shared inventory item; changed greaves creates a new item.
    expect(promoted.equipped?.helmet).toBe("shared-helmet")
    expect(promoted.equipped?.greaves).not.toBe("shared-greaves")
    expect(next.gearItems).toHaveLength(3)
    // Source build remains completely untouched.
    expect(next.entries.find(entry => entry.id === "source-build")?.equipped).toEqual(sourceBuild.equipped)

    // A source build with empty martialArts falls back to the active weapon pair so the saved build stays visible.
    const untaggedSource: BuildEntry = { ...sourceBuild, id: "untagged-source", martialArts: [] }
    const fromUntagged = buildStateWithPlanAsNewBuild({
      current: { ...state, entries: [untaggedSource] },
      sourceBuild: untaggedSource,
      plannedInventory: {
        items: [unchangedHelmet, plannedGreaves],
        equipped: { helmet: unchangedHelmet.id, greaves: plannedGreaves.id },
      },
      newBuildId: "promoted-from-untagged",
      name: "Untagged Target",
      weapons,
      gearTier: 100,
    })
    expect(fromUntagged.entries.find(entry => entry.id === "promoted-from-untagged")?.martialArts).toEqual(weapons)
  })

  it("loads differing gear from a target build while skipping identical slots and stripping Turn", () => {
    const unchangedHelmet = sampleHelmet({ id: "cur-helmet", turnedAffixIndex: 0 })
    const currentGreaves: GearItem = {
      id: "cur-greaves",
      definitionId: "greaves",
      slot: "greaves",
      level: 100,
      rarity: "Gold",
      baseAffix: { key: "maxPhys", value: 45 },
      additionalAffixes: [{ key: "crit", value: 0.05 }],
      attunement: { key: "snowpartingChargedBoost", value: 0.05 },
    }
    const targetHelmet = sampleHelmet({ id: "preset-helmet" })
    const targetGreaves: GearItem = {
      ...currentGreaves,
      id: "preset-greaves",
      turnedAffixIndex: 0,
      attunement: { key: "phalanxbaneMartialBoost", value: 0.06 },
    }
    let nextId = 1
    const result = planInventoryFromBuild({
      current: {
        items: [unchangedHelmet, currentGreaves],
        equipped: { helmet: unchangedHelmet.id, greaves: currentGreaves.id },
      },
      target: {
        items: [targetHelmet, targetGreaves],
        equipped: { helmet: targetHelmet.id, greaves: targetGreaves.id },
      },
      weapons,
      createId: () => `plan-item-${nextId++}`,
    })

    expect(result.changedSlots).toBe(1)
    expect(result.inventory.equipped.helmet).toBeUndefined()
    expect(result.inventory.equipped.greaves).toBe("plan-item-2")
    expect(result.inventory.items).toHaveLength(1)
    expect(result.inventory.items[0]?.turnedAffixIndex).toBeUndefined()
    expect(result.inventory.items[0]?.attunement?.key).toBe("phalanxbaneMartialBoost")

    const partial = mergePlannedSlots(
      {
        items: [unchangedHelmet, currentGreaves],
        equipped: { helmet: unchangedHelmet.id, greaves: currentGreaves.id },
      },
      result.inventory,
      weapons,
      new Set(["greaves"]),
    )
    expect(partial.equipped.helmet).toBe(unchangedHelmet.id)
    expect(partial.equipped.greaves).toBe("plan-item-2")
  })

  it("automatically covers all gear slots, combat path attunements, and preset builds from game data", () => {
    const groupedSlots = plannerSlotGroups.flatMap(group => group.slots)
    expect(new Set(groupedSlots)).toEqual(new Set(gearSlots))
    expect(groupedSlots).toHaveLength(gearSlots.length)

    for (const [pathId, pathDef] of Object.entries(typedPathDefinitions)) {
      if (!pathDef.lockedWeapons) continue
      const pair = pathDef.lockedWeapons
      const martialArtTags = pair.map(weapon => martialArtDefinitions[weapon].tag)
      const pathTag = pathId === "mixed" ? undefined : pathDef.tag

      for (const slot of gearSlots) {
        const { definition, definitionId } = gearDefinitionForSlot(slot, pair)
        const baseOptions = affixOptionsForGearDefinition(definition, "baseAffixes", 100, false, false)
        const additionalOptions = affixOptionsForGearDefinition(definition, "additionalAffixes", 100, false)
        const attunements = cachedAttunementOptions(definitionId, pathTag, martialArtTags)
        expect(attunements.length).toBeGreaterThan(0)

        const sampleAttunement = attunements[0]
        const draft = newDraft(100)
        draft.baseAffix = { key: baseOptions[0], value: "1" }
        draft.attunement = { key: sampleAttunement, value: attunementData[sampleAttunement]?.hideZero ? "0" : "1" }
        const prepared = prepareGearItem({
          draft,
          definitionId,
          slot,
          name: "",
          baseAffixOptions: baseOptions,
          additionalAffixOptions: additionalOptions,
          attunementOptions: attunements,
        })
        expect("item" in prepared).toBe(true)
      }
    }

    let idSeq = 1
    for (const preset of defaultBuildPresets) {
      if (preset.id === "empty" || !preset.martialArts || preset.martialArts.length < 2) continue
      const pair: [WeaponId, WeaponId] = [preset.martialArts[0], preset.martialArts[1]]
      const target = buildPresetInventory(preset, 100)
      const loaded = planInventoryFromBuild({
        current: { items: [], equipped: {} },
        target,
        weapons: pair,
        createId: () => `auto-${idSeq++}`,
      })
      expect(loaded.changedSlots).toBeGreaterThan(0)
      expect(loaded.inventory.items.every(item => item.turnedAffixIndex === undefined)).toBe(true)
    }
  })
})
