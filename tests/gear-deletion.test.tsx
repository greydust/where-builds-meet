// @vitest-environment jsdom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { breakthroughProfile } from "@/application/gameData/setup"
import BuildTab from "@/features/build/BuildTab"
import { buildPresetInventory, defaultBuildPresets, normalizeBuildSetup } from "@/gear"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
import { useGearStore } from "@/stores/gearStore"

import { weaponPair } from "./helpers/weaponPair"

vi.mock("@/features/build/useBuildThroughputs", () => ({
  useBuildThroughputs: () => ({
    viewed: { dps: 200, hps: 0, totalDamage: 2000 },
    active: { dps: 100, hps: 0, totalDamage: 1000 },
  }),
}))
vi.mock("@/notices", () => ({ publishNotice: () => {}, dismissNotice: () => {} }))
vi.mock("@/gearOcr", () => ({
  recognizeGearImage: async () => ({
    definitionId: "hengBlade",
    level: 100,
    rarity: "Gold",
    relayed: false,
    baseAffix: { key: "maxPhys", value: 66.7 },
    additionalAffixes: [{ key: "maxVoidAttack", value: 49.4 }],
  }),
}))
vi.mock("@/i18n", () => ({
  getLocale: () => "en",
  t: (key: string, parameters: Record<string, string | number> = {}) => [key, ...Object.values(parameters)].join(" "),
  gameText: (value: string) => value,
  dataText: (_key: string, value: string) => value,
}))

function mountBuildInventory(weapons: ReturnType<typeof weaponPair>, visibleBuildId?: string) {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const settings = { weapons, breakthrough: "17", ping: 40 }
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  function Owner() {
    const state = useGearStore(store => store.buildState)
    return createElement(BuildTab, {
      pathId: "stonesplitStrength",
      builds: visibleBuildId ? state.entries.filter(entry => entry.id === visibleBuildId) : state.entries,
      visibleItems: state.gearItems,
      weapons,
      martialArtTags: [],
      graduatedBuildIds: [],
      onActiveBuildChange: () => {},
      onSelectBuildWeapons: () => true,
      activeRotation: { name: "Test", steps: [] },
      measurement: {
        environment: {
          pathId: "stonesplitStrength",
          settings,
          enemy: breakthroughProfile(settings),
          globalDebuffs: defaultGlobalDebuffs,
          setupSelections: { food: "None", script: "None", divinecraft: "None" },
          skillOverrides: {},
          previewId: null,
        },
        statOverrides: {},
        attunementOverrides: {},
      },
    })
  }
  return {
    container,
    render: () => act(async () => root.render(createElement(Owner))),
    async cleanup() {
      await act(async () => root.unmount())
      container.remove()
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    },
  }
}

it.each([
  { equipped: false, bulk: false, confirmed: true },
  { equipped: true, bulk: false, confirmed: true },
  { equipped: false, bulk: true, confirmed: false },
  { equipped: false, bulk: true, confirmed: true },
  { equipped: true, bulk: true, confirmed: true },
])("deletes gear safely: %j", async ({ equipped, bulk, confirmed }) => {
  const preset = defaultBuildPresets[0]
  const weapons = weaponPair(preset.martialArts)
  const inventory = buildPresetInventory(preset)
  const item = inventory.items.find(item => item.id === inventory.equipped.leftWeapon)!
  const usedItem = { ...item, id: "used-in-other-build" }
  const otherCategory = inventory.items.find(item => item.id === inventory.equipped.helmet)!
  const builds = [
    { id: "mine", name: "Mine", martialArts: [...weapons], equipped: {}, setup: normalizeBuildSetup({}) },
    {
      id: "other",
      name: "Other",
      martialArts: [...weapons],
      equipped: { leftWeapon: usedItem.id, ...(equipped ? { rightWeapon: item.id } : {}) },
      setup: normalizeBuildSetup({}),
    },
  ]
  useGearStore.setState({
    buildState: { entries: builds, gearItems: [item, usedItem, otherCategory], activeBuildId: "mine" },
  })
  const { container, render, cleanup } = mountBuildInventory(weapons, bulk ? "mine" : undefined)
  try {
    await render()
    const click = async (label: string) =>
      act(async () => {
        const button = container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)
        expect(button).not.toBeNull()
        button!.click()
      })
    const button = [...container.querySelectorAll<HTMLButtonElement>(".build-inventory-panel button")].find(
      button => button.textContent === "ui.buildTab.removeUnusedGear",
    )!
    expect(button.disabled).toBe(equipped)
    let countBeforeRemoval = 3
    if (bulk) {
      await act(async () => button.click())
      countBeforeRemoval = useGearStore.getState().buildState.gearItems.length
      const dialog = container.querySelector<HTMLDialogElement>('dialog[aria-label="ui.buildTab.removeUnusedGear"]')!
      const action = [...dialog.querySelectorAll("button")].find(
        button => button.textContent === (confirmed ? "ui.buildTab.removeUnusedGear" : "ui.buildTab.cancel"),
      )!
      await act(async () => {
        if (dialog.open) action.click()
      })
    } else {
      await click("ui.buildTab.deleteGear")
      countBeforeRemoval = useGearStore.getState().buildState.gearItems.length
      await click("ui.buildTab.confirmDeleteGear")
    }
    expect(countBeforeRemoval).toBe(3)
    expect(container.querySelector('dialog[aria-label="ui.buildTab.removeUnusedGear"][open]')).toBeNull()
    const next = useGearStore.getState().buildState
    const removed = !bulk || (confirmed && !equipped)
    expect(next.gearItems).toEqual(removed ? [usedItem, otherCategory] : [item, usedItem, otherCategory])
    expect(next.entries[0]).toBe(builds[0])
    expect(next.entries[1] === builds[1]).toBe(bulk || !equipped)
    expect(next.entries[1].equipped).toEqual({
      leftWeapon: usedItem.id,
      ...(equipped && !removed ? { rightWeapon: item.id } : {}),
    })
  } finally {
    await cleanup()
  }
})

it("saves an imported weapon to shared inventory when the build has no matching slot", async () => {
  const weapons = weaponPair(["phalanxbane", "thundercry"])
  const build = { id: "mine", name: "Mine", martialArts: [...weapons], equipped: {}, setup: normalizeBuildSetup({}) }
  useGearStore.setState({ buildState: { entries: [build], gearItems: [], activeBuildId: build.id } })
  const { container, render, cleanup } = mountBuildInventory(weapons)
  try {
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL = () => "blob:gear-import"
        static revokeObjectURL = () => {}
      },
    )
    await render()
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[aria-label^="ui.buildTab.addNamedGear"]')!.click(),
    )
    const click = async (label: string) => {
      const button = [...container.querySelectorAll("button")].find(candidate => candidate.textContent === label)!
      await act(async () => button.click())
    }
    await click("ui.buildTab.importFromImage")
    const input = container.querySelector<HTMLInputElement>('input[accept^="image/png"]')!
    Object.defineProperty(input, "files", { value: [new File(["image"], "heng.png", { type: "image/png" })] })
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }))
      await vi.dynamicImportSettled()
    })
    expect(container.querySelector('[data-testid="gear-editor"]')?.textContent).toContain("Heng Blade")
    await click("ui.buildTab.save")

    const saved = useGearStore.getState().buildState
    expect(saved.gearItems).toEqual([
      expect.objectContaining({ definitionId: "hengBlade", baseAffix: { key: "maxPhys", value: 66.7 } }),
    ])
    expect(saved.entries[0].equipped).toEqual({})
    expect(saved.entries[0].martialArts).toEqual(weapons)
  } finally {
    await cleanup()
  }
})

it("renames shared gear without changing its attunement outside the current build's choices", async () => {
  const preset = defaultBuildPresets[0]
  const weapons = weaponPair(preset.martialArts)
  const inventory = buildPresetInventory(preset)
  const helmet = inventory.items.find(item => item.id === inventory.equipped.helmet)!
  const item = {
    ...helmet,
    name: "Old helmet",
    attunement: { key: "phalanxbaneChargedBoost", value: 0.0245678912345678 },
  }
  const equipped = { helmet: item.id }
  const builds = ["mine", "other"].map(id => ({
    id,
    name: id,
    martialArts: [...weapons],
    equipped,
    setup: normalizeBuildSetup({}),
  }))
  useGearStore.setState({ buildState: { entries: builds, gearItems: [item], activeBuildId: "mine" } })
  const { container, render, cleanup } = mountBuildInventory(weapons)
  try {
    await render()
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="equipped-helmet"]')!.click())
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="ui.buildTab.edit"]')!.click())

    const editor = container.querySelector('[data-testid="gear-editor"]')!
    const currentAttunement = editor.querySelector<HTMLOptionElement>('option[value="phalanxbaneChargedBoost"]')!
    expect(currentAttunement.selected).toBe(true)
    expect(currentAttunement.disabled).toBe(true)

    const name = editor.querySelector<HTMLInputElement>("input[maxlength]")!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Renamed helmet")
      name.dispatchEvent(new Event("input", { bubbles: true }))
    })
    const save = [...editor.querySelectorAll("button")].find(
      button => button.textContent === "ui.buildTab.saveChanges",
    )!
    await act(async () => save.click())

    const saved = useGearStore.getState().buildState
    expect(saved.gearItems).toEqual([{ ...item, name: "Renamed helmet" }])
    expect(saved.entries.map(build => build.equipped)).toEqual([equipped, equipped])
    expect(container.querySelector('[data-testid="gear-editor"]')).toBeNull()
  } finally {
    await cleanup()
  }
})
