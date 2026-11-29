// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { cancelGearOptimization, startGearOptimization } from "@/application/gearOptimization"
import type { GearSearchInput, GearSearchProgress } from "@/calculations/gearOptimization"
import { loadBuildState, maxGearRoll, type GearItem } from "@/gear"
import { useGearOptimizationStore } from "@/stores/gearOptimizationStore"
import { useGearStore } from "@/stores/gearStore"

vi.mock("@/notices", () => ({ publishNotice: vi.fn<() => void>(), dismissNotice: vi.fn<() => void>() }))

class SearchWorker {
  static instances: SearchWorker[] = []
  onmessage?: (event: { data: { progress: GearSearchProgress } }) => void
  terminate = vi.fn<() => void>()
  postMessage = vi.fn<() => void>()
  constructor() {
    SearchWorker.instances.push(this)
  }
}

function input(): GearSearchInput {
  return {
    build: {
      id: "search",
      name: "My build",
      equipped: { helmet: "original" },
      setup: { innerWays: [], weaponSets: {}, armorSets: {}, arsenal: "None", bowRingSet: "None" },
    },
    items: [],
    context: {
      environment: { pathId: "stonesplitStrength" },
      buildSetupOverrides: { buildId: "search", overrides: { arsenal: "Other" } },
    } as GearSearchInput["context"],
    rotation: { name: "Original", steps: [] },
  }
}

beforeEach(() => {
  vi.stubGlobal("Worker", SearchWorker)
  SearchWorker.instances = []
  localStorage.clear()
})
afterEach(() => {
  cancelGearOptimization()
  vi.unstubAllGlobals()
})

describe("gear search lifecycle", () => {
  it("snapshots inputs, runs only one worker, and commits the best once on cancellation", () => {
    const original = input()
    useGearStore.setState({ buildState: { entries: [original.build], activeBuildId: "search", gearItems: [] } })
    startGearOptimization(original)
    const worker = SearchWorker.instances[0]
    original.rotation.name = "Edited later"
    original.build.name = "Changed later"
    expect(useGearOptimizationStore.getState().run!.input.rotation.name).toBe("Original")
    expect(useGearOptimizationStore.getState().run!.input.build.name).toBe("My build")
    expect(useGearOptimizationStore.getState().run!.input.context.buildSetupOverrides).toBeUndefined()
    startGearOptimization(input())
    expect(SearchWorker.instances).toHaveLength(1)
    const progress: GearSearchProgress = {
      phase: "searching",
      completed: 5,
      total: 10,
      fast: 9,
      rebuild: 1,
      equipped: { helmet: "best" },
      reading: { dps: 200, hps: 0, totalDamage: 2000 },
    }
    worker.onmessage!({ data: { progress } })
    expect(useGearStore.getState().buildState.entries[0].equipped).toEqual({ helmet: "original" })
    expect(useGearOptimizationStore.getState().run!.progress!.equipped).toEqual({ helmet: "best" })
    cancelGearOptimization()
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(useGearOptimizationStore.getState().run).toBeUndefined()
    expect(useGearStore.getState().buildState.entries[0].equipped).toEqual({ helmet: "best" })
    worker.onmessage!({ data: { progress: { ...progress, equipped: { helmet: "stale" } } } })
    expect(useGearStore.getState().buildState.entries[0].equipped).toEqual({ helmet: "best" })
  })

  it.each(["completed", "searching"] as const)("copies and equips only changed winners when %s", phase => {
    const original = input()
    const sword: GearItem = {
      id: "winner",
      definitionId: "hengBlade",
      level: 110,
      rarity: "Gold",
      baseAffix: { key: "minVoidAttack", value: 40 },
      additionalAffixes: [{ key: "precision", value: 5 }],
      attunement: { key: "physicalPenetration", value: 10 },
    }
    const unchanged: GearItem = {
      id: "unchanged",
      slot: "helmet",
      definitionId: "helmet",
      level: 115,
      rarity: "Gold",
      baseAffix: { key: "maxHp", value: maxGearRoll("maxHp", "affix", true, 115)! + 1 },
      additionalAffixes: [],
    }
    original.context.environment.settings = { breakthrough: "25", weapons: ["snowparting", "phalanxbane"], ping: 40 }
    original.options = { maximizeRelay: true, attunement: "maximize" }
    original.items = [sword, unchanged, { ...sword, id: "unused" }]
    useGearStore.setState({
      buildState: { entries: [original.build], activeBuildId: "search", gearItems: original.items },
    })
    const snapshot = structuredClone(original.items)
    startGearOptimization(original)
    const progress: GearSearchProgress = {
      phase,
      completed: 1,
      total: 1,
      fast: 1,
      rebuild: 0,
      equipped: { leftWeapon: sword.id, helmet: unchanged.id },
    }
    SearchWorker.instances[0].onmessage!({ data: { progress } })
    if (phase === "searching") cancelGearOptimization()
    cancelGearOptimization()
    const { entries, gearItems } = useGearStore.getState().buildState
    expect(gearItems.slice(0, 3)).toEqual(snapshot)
    expect(gearItems).toHaveLength(4)
    const copy = gearItems[3]
    expect(copy.id).not.toBe(sword.id)
    expect(copy).toMatchObject({
      level: 115,
      relayed: true,
      baseAffix: { key: "minVoidAttack", value: maxGearRoll("minVoidAttack", "affix", true, 115) },
      additionalAffixes: [{ key: "precision", value: maxGearRoll("precision", "affix", true, 115) }],
      attunement: { key: "physicalPenetration", value: maxGearRoll("physicalPenetration", "attunement", false, 115) },
    })
    const equipped = { leftWeapon: copy.id, helmet: unchanged.id }
    expect(entries[0].equipped).toEqual(equipped)
    const reloaded = loadBuildState()
    expect(reloaded.entries.find(entry => entry.id === "search")?.equipped?.leftWeapon).toBe(copy.id)
    expect(reloaded.gearItems.find(item => item.id === copy.id)).toMatchObject(copy)
  })

  it.each([false, true])("creates a mixed-roll copy only when the relayed version is selected (%s)", useRelay => {
    const search = input()
    const item: GearItem = {
      id: "original",
      slot: "helmet",
      definitionId: "helmet",
      level: 96,
      rarity: "Gold",
      baseAffix: { key: "maxHp", value: maxGearRoll("maxHp", "affix", true, 96)! + 1 },
      additionalAffixes: [{ key: "precision", value: 0 }],
    }
    search.context.environment.settings = { breakthrough: "17", weapons: ["snowparting", "phalanxbane"], ping: 40 }
    search.options = { maximizeRelay: true }
    search.items = [item]
    useGearStore.setState({ buildState: { entries: [search.build], activeBuildId: "search", gearItems: search.items } })
    startGearOptimization(search)
    SearchWorker.instances[0].onmessage!({
      data: {
        progress: {
          phase: "searching",
          completed: 1,
          total: 2,
          fast: 2,
          rebuild: 0,
          equipped: { helmet: item.id },
          alternateRelay: useRelay ? ["helmet"] : undefined,
        },
      },
    })
    cancelGearOptimization()
    const { entries, gearItems } = useGearStore.getState().buildState
    expect(gearItems).toHaveLength(useRelay ? 2 : 1)
    expect(gearItems[0]).toEqual(item)
    const winner = gearItems.at(-1)!
    expect(entries[0].equipped?.helmet).toBe(winner.id)
    expect(winner.baseAffix.value).toBe(useRelay ? maxGearRoll("maxHp", "affix", true, 96) : item.baseAffix.value)
    expect(winner.relayed === true).toBe(useRelay)
  })

  it("protects the searched build and inventory while allowing another build's setup to change", () => {
    const original = input()
    const other = { ...original.build, id: "other", name: "Other" }
    useGearStore.setState({ buildState: { entries: [original.build, other], activeBuildId: "search", gearItems: [] } })
    startGearOptimization(original)
    useGearStore
      .getState()
      .updateBuildState("stonesplitStrength", state => ({
        ...state,
        entries: state.entries.map(entry => ({ ...entry, name: "Renamed" })),
      }))
    const state = useGearStore.getState().buildState
    expect(state.entries[0].name).toBe("My build")
    expect(state.entries[1].name).toBe("Renamed")
    expect(state.gearItems).toEqual([])
    useGearStore
      .getState()
      .updateBuildState("stonesplitStrength", current => ({ ...current, gearItems: [{ id: "new" }] as never }))
    expect(useGearStore.getState().buildState.gearItems).toEqual([])
  })

  it("commits completed results and releases the run lock", () => {
    const original = input()
    useGearStore.setState({ buildState: { entries: [original.build], activeBuildId: "search", gearItems: [] } })
    startGearOptimization(original)
    SearchWorker.instances[0].onmessage!({
      data: {
        progress: { phase: "completed", completed: 1, total: 1, fast: 1, rebuild: 0, equipped: { helmet: "winner" } },
      },
    })
    expect(useGearOptimizationStore.getState().run).toBeUndefined()
    expect(useGearStore.getState().buildState.entries[0].equipped).toEqual({ helmet: "winner" })
  })
})
