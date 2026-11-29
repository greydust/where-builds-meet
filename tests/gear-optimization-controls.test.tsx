// @vitest-environment jsdom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import type { PathId } from "@/application/contracts"
import { breakthroughProfile } from "@/application/gameData/setup"
import { cancelGearOptimization } from "@/application/gearOptimization"
import type { GearSearchInput, GearSearchProgress } from "@/calculations/gearOptimization"
import BuildTab from "@/features/build/BuildTab"
import { attunementData, defaultBuildPresets, maxGearRoll, normalizeBuildSetup } from "@/gear"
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
vi.mock("@/i18n", () => ({
  getLocale: () => "en",
  t: (key: string, parameters: Record<string, string | number> = {}) => [key, ...Object.values(parameters)].join(" "),
  gameText: (value: string) => value,
  dataText: (_key: string, value: string) => value,
}))

it("shows progress in the build list, locks editing, and turns the action into Cancel", async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  class Worker {
    static current: Worker
    onmessage?: (event: { data: { progress: GearSearchProgress } }) => void
    constructor() {
      Worker.current = this
    }
    input?: GearSearchInput
    postMessage(input: GearSearchInput) {
      this.input = input
    }
    terminate() {}
  }
  vi.stubGlobal("Worker", Worker)
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const preset = defaultBuildPresets[0]
  const weapons = weaponPair(preset.martialArts)
  const settings = { weapons, breakthrough: "17", ping: 40 }
  const builds = [
    { id: "mine", name: "My Build", martialArts: [...weapons], equipped: {}, setup: normalizeBuildSetup({}) },
    { id: "other", name: "Other Build", martialArts: [...weapons], equipped: {}, setup: normalizeBuildSetup({}) },
  ]
  useGearStore.setState({ buildState: { entries: builds, gearItems: [], activeBuildId: "mine" } })
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  const button = (label: string) =>
    [...container.querySelectorAll("button")].find(button => button.textContent === label)!
  const show = async (rotationName: string, pathId: PathId = "stonesplitStrength") =>
    act(async () =>
      root.render(
        createElement(BuildTab, {
          pathId,
          builds,
          visibleItems: [],
          weapons,
          martialArtTags: [],
          graduatedBuildIds: [],
          onActiveBuildChange: () => {},
          onSelectBuildWeapons: () => true,
          activeRotation: { name: rotationName, steps: [] },
          measurement: {
            environment: {
              pathId,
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
        }),
      ),
    )
  try {
    await show("Snapshot")
    await act(async () => button("ui.buildTab.findBestCombination").click())
    const dialog = container.querySelector<HTMLDialogElement>('dialog[aria-label="ui.buildTab.findBestCombination"]')!
    expect(dialog.open).toBe(true)
    expect(Worker.current).toBeUndefined()
    const [maximize, relay, replace] = dialog.querySelectorAll<HTMLInputElement>("input[type=checkbox]")
    const helpButtons = [...dialog.querySelectorAll("button")].filter(button => button.textContent === "!")
    expect(
      helpButtons.map(button => document.getElementById(button.getAttribute("aria-describedby") ?? "")?.textContent),
    ).toEqual([
      "ui.buildTab.optimizationMaximizeAttunementHelp",
      "ui.buildTab.optimizationMaximizeRelayHelp",
      "ui.buildTab.optimizationReplaceAttunementHelp",
    ])
    await act(async () => maximize.click())
    await act(async () => relay.click())
    await act(async () => replace.click())
    expect(maximize.checked).toBe(false)
    expect(replace.checked).toBe(true)
    expect(relay.checked).toBe(true)
    const start = button("ui.buildTab.optimizationStart")
    expect(start.disabled).toBe(true)
    await act(async () => maximize.click())
    expect(replace.checked).toBe(false)
    expect(dialog.querySelector("select")).toBeNull()
    await act(async () => replace.click())
    const [weaponPicker, armorPicker] = dialog.querySelectorAll("select")
    const armorKeys = [...armorPicker.options].slice(1).map(option => option.value)
    expect(armorKeys).toContain("phalanxbaneChargedBoost")
    expect(armorKeys.every(key => attunementData[key].tags.includes("StonesplitStrength"))).toBe(true)
    const weaponKey = "physicalPenetration"
    const armorKey = armorPicker.options[1].value
    await act(async () => {
      weaponPicker.value = weaponKey
      weaponPicker.dispatchEvent(new Event("change", { bubbles: true }))
      armorPicker.value = armorKey
      armorPicker.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(start.disabled).toBe(true)
    await act(async () => button("ui.buildTab.max").click())
    expect(start.disabled).toBe(false)
    await act(async () => start.click())
    expect(dialog.open).toBe(false)
    const { gearTier } = breakthroughProfile(settings)
    expect(Worker.current.input?.options).toEqual({
      maximizeRelay: true,
      attunement: {
        weapon: { key: weaponKey, value: maxGearRoll(weaponKey, "attunement", false, gearTier) },
        armor: { key: armorKey, value: maxGearRoll(armorKey, "attunement", false, gearTier) },
      },
    })
    expect(container.querySelector(".build-detail-title output")?.textContent).toContain(
      "ui.buildTab.optimizationInlineStatus Snapshot",
    )
    await show("Different rotation")
    expect(container.textContent).toContain("ui.buildTab.optimizationInlineStatus Snapshot")
    expect(container.textContent).not.toContain("ui.buildTab.optimizationInlineStatus Different rotation")
    expect(button("ui.buildTab.cancel")).toBeDefined()
    expect(container.querySelector("progress")).not.toBeNull()
    expect(container.querySelector<HTMLButtonElement>('[aria-label="ui.buildTab.editBuildName"]')!.disabled).toBe(true)
    expect([...container.querySelectorAll("select")].every(select => select.disabled)).toBe(true)
    await act(async () =>
      Worker.current.onmessage!({
        data: {
          progress: {
            phase: "searching",
            completed: 3,
            total: 10,
            fast: 8,
            rebuild: 2,
            equipped: {},
            reading: { dps: 1234, hps: 0, totalDamage: 12340 },
          },
        },
      }),
    )
    expect(container.querySelector("progress")!.value).toBe(3)
    expect(container.querySelector("progress")!.max).toBe(10)
    expect([...container.querySelectorAll("output")].map(output => output.textContent).join(" ")).toContain("1234")
    await act(async () => container.querySelectorAll<HTMLButtonElement>(".build-select-button")[1].click())
    expect(container.querySelector(".build-detail-title output")).toBeNull()
    expect(button("ui.buildTab.findBestCombination").disabled).toBe(true)
    expect(container.querySelector(".build-detail-dps")!.textContent).toContain("+100")
    expect(container.querySelector(".build-detail-dps")!.textContent).not.toContain("1234")
    await act(async () => container.querySelectorAll<HTMLButtonElement>(".build-select-button")[0].click())
    await act(async () => button("ui.buildTab.cancel").click())
    expect(container.querySelector(".build-detail-title output")).toBeNull()
    expect(container.querySelector("progress")).toBeNull()
    expect(button("ui.buildTab.findBestCombination").disabled).toBe(false)
    await show("Mixed rotation", "mixed")
    await act(async () => button("ui.buildTab.findBestCombination").click())
    const mixedDialog = container.querySelector<HTMLDialogElement>(
      'dialog[aria-label="ui.buildTab.findBestCombination"]',
    )!
    await act(async () => mixedDialog.querySelectorAll<HTMLInputElement>("input[type=checkbox]")[2].click())
    const mixedArmorKeys = [...mixedDialog.querySelectorAll("select")[1].options].slice(1).map(option => option.value)
    expect(mixedArmorKeys).toEqual(
      Object.keys(attunementData).filter(
        key => attunementData[key].tags.includes("Armor") && attunementData[key].pickable !== false,
      ),
    )
  } finally {
    await act(async () => {
      cancelGearOptimization()
      root.unmount()
    })
    container.remove()
    vi.unstubAllGlobals()
  }
})
