// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { CalculatorSettings } from "@/application/contracts"
import { breakthroughProfile } from "@/application/gameData/setup"
import { saveGearPlans } from "@/application/persistence/gearPlans"
import type { MeasurementContext } from "@/calculations/rotationCalculationBundle"
import GearPlannerTab from "@/features/build/GearPlannerTab"
import { defaultBuildSetup, type BuildEntry, type GearItem } from "@/gear"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
import { initializeI18n } from "@/i18n"
import { useGearStore } from "@/stores/gearStore"
import type { WeaponId } from "@/types"

import english from "../public/locales/en.json"

const weapons: [WeaponId, WeaponId] = ["snowparting", "phalanxbane"]

const baseSettings: CalculatorSettings = { weapons: [...weapons], breakthrough: "20", ping: 40 }

const measurement: MeasurementContext = {
  environment: {
    pathId: "stonesplitStrength",
    settings: baseSettings,
    setupSelections: { food: "None", enduranceFood: "None", script: "None", divinecraft: "None" },
    skillOverrides: {},
    previewId: null,
    globalDebuffs: defaultGlobalDebuffs,
    enemy: breakthroughProfile(baseSettings),
    rotationEventLimit: 500,
  },
  statOverrides: {},
  attunementOverrides: {},
  buildSetupOverrides: { buildId: "build-main", overrides: {} },
}

const equippedHelmet: GearItem = {
  id: "helmet-equipped",
  definitionId: "helmet",
  slot: "helmet",
  level: 100,
  rarity: "Gold",
  baseAffix: { key: "precision", value: 0.06 },
  additionalAffixes: [{ key: "crit", value: 0.05 }],
  attunement: { key: "snowpartingChargedBoost", value: 0.05 },
}

const plannedHelmet: GearItem = {
  id: "helmet-planned",
  definitionId: "helmet",
  slot: "helmet",
  level: 100,
  rarity: "Gold",
  baseAffix: { key: "precision", value: 0.06 },
  additionalAffixes: [{ key: "crit", value: 0.062 }],
  attunement: { key: "phalanxbaneMartialBoost", value: 0.06 },
}

const mainBuild: BuildEntry = {
  id: "build-main",
  name: "Strength Main",
  martialArts: [...weapons],
  equipped: { helmet: equippedHelmet.id },
  setup: defaultBuildSetup,
}

const presetBuild: BuildEntry = {
  id: "preset:pure-fully-relayed-max",
  presetId: "pure-fully-relayed-max",
  name: "Pure Fully Relayed Max Build",
  isDefault: true,
  martialArts: [...weapons],
  setup: defaultBuildSetup,
}

const initialBuilds = [mainBuild, presetBuild]
const initialGearItems = [equippedHelmet]

describe("GearPlannerTab UX and attunement diff accents", () => {
  let container: HTMLDivElement
  let root: Root

  globalThis.IS_REACT_ACT_ENVIRONMENT = true

  beforeAll(async () => {
    vi.stubGlobal("fetch", async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.endsWith("manifest.json") ? { default: "en", locales: ["en"] } : english),
      text: async () => "{}",
    }))
    await initializeI18n()
  })

  afterAll(() => vi.unstubAllGlobals())

  beforeEach(() => {
    localStorage.clear()
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
      this.open = true
    }
    HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
      this.open = false
    }
    useGearStore.getState().initialise("stonesplitStrength")
    useGearStore
      .getState()
      .updateBuildState("stonesplitStrength", state => ({
        ...state,
        gearItems: [equippedHelmet],
        entries: [...state.entries.filter(entry => entry.id !== mainBuild.id), mainBuild],
        activeBuildId: mainBuild.id,
      }))
    saveGearPlans("stonesplitStrength", mainBuild.id, {
      selectedId: "plan-1",
      plans: [
        {
          id: "plan-1",
          name: "Tier 100 Target",
          inventory: { items: [plannedHelmet], equipped: { helmet: plannedHelmet.id } },
        },
      ],
    })
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    localStorage.clear()
  })

  it("highlights changed attunements with dedicated diff attributes, tracks obtained slots, and loads or promotes builds", async () => {
    const onOpenBuildTab = vi.fn<(buildId: string) => void>()

    await act(async () => {
      root.render(
        <GearPlannerTab
          pathId="stonesplitStrength"
          tabActive
          activeBuild={mainBuild}
          builds={initialBuilds}
          gearItems={initialGearItems}
          weapons={weapons}
          gearTier={100}
          measurement={measurement}
          rotationName="Default"
          onOpenBuildTab={onOpenBuildTab}
        />,
      )
    })

    // Plan displays its custom name and highlights the changed attunement & affix rows.
    expect(container.textContent).toContain("Tier 100 Target")
    const attunementDiffRow = container.querySelector('[data-diff-tone="attunement"][data-diff-status="changed"]')
    expect(attunementDiffRow).not.toBeNull()
    expect(container.querySelector('[data-diff-origin="attunement"]')).not.toBeNull()
    expect(
      container.querySelector('[data-diff-tone="affix"][data-diff-status="changed-value"][data-diff-direction="up"]'),
    ).not.toBeNull()
    expect(container.querySelectorAll("article.gear-card")).toHaveLength(16)

    // Marking a planned slot as Obtained persists the obtained state and can be toggled back.
    const obtainedBtn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      button => button.textContent?.trim() === "Obtained",
    )
    expect(obtainedBtn).toBeDefined()
    await act(async () => obtainedBtn!.click())
    expect(container.querySelector('[data-slot-completed="true"]')).not.toBeNull()
    expect(container.textContent).toContain("1/1 obtained")
    await act(async () => {
      const markedBtn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
        button => button.getAttribute("aria-pressed") === "true" && button.textContent?.includes("Obtained"),
      )
      markedBtn?.click()
    })
    expect(container.querySelector('[data-slot-completed="true"]')).toBeNull()

    // Opening the Plan Slot Editor shows live attunement diff accenting for type swaps, no Cyan accent for same-type value rolls, preset + inventory picker, and omits Turn checkboxes.
    const editBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Edit"]')
    expect(editBtn).not.toBeNull()
    await act(async () => editBtn!.click())
    expect(container.querySelector('[data-attunement-diff="changed"]')).not.toBeNull()
    const attunementSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Attunement type"]')
    expect(attunementSelect).not.toBeNull()
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(
        attunementSelect,
        "snowpartingChargedBoost",
      )
      attunementSelect!.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(container.querySelector("[data-attunement-diff]")).toBeNull()
    expect(container.querySelector('aside[aria-label="Live Preview"]')?.textContent).toContain("+1%")
    const pieceSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Load from preset or inventory"]')
    expect(pieceSelect).not.toBeNull()
    expect(pieceSelect?.querySelector('option[value="preset:preset:pure-fully-relayed-max"]')).not.toBeNull()
    expect(container.querySelector(".gear-turn-toggle")).toBeNull()
    const cancelBtn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      button => button.textContent?.trim() === "Cancel",
    )
    await act(async () => cancelBtn!.click())

    // Clicking Clear once arms confirmation; clicking another toolbar action disarms it.
    const clearBtn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(button =>
      button.textContent?.includes("Clear"),
    )
    expect(clearBtn).toBeDefined()
    await act(async () => clearBtn!.click())
    expect(clearBtn?.textContent).toContain("Confirm clear")

    // Clicking "Load build" disarms Confirm clear, opens the preset/build loader, and creates a plan targeting the premade build's gear.
    const loadBuildBtn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(button =>
      button.textContent?.includes("Load build"),
    )
    expect(loadBuildBtn).toBeDefined()
    await act(async () => loadBuildBtn!.click())
    expect(clearBtn?.textContent).not.toContain("Confirm clear")
    const targetSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Target build"]')
    expect(targetSelect?.value).toBe(presetBuild.id)
    const loadDialogForm = targetSelect?.closest("form")
    expect(loadDialogForm).not.toBeNull()
    await act(async () => {
      loadDialogForm!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    })
    expect(container.textContent).toContain("Pure Fully Relayed Max Build")

    // Clicking "Save as Build" opens the dialog and promotes the plan into a new custom build.
    const saveAsBuildBtn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(button =>
      button.textContent?.includes("Save as Build"),
    )
    expect(saveAsBuildBtn).toBeDefined()
    await act(async () => saveAsBuildBtn!.click())
    const saveInput = container.querySelector<HTMLInputElement>("dialog[open] input")
    const dialogForm = saveInput?.closest("form")
    expect(dialogForm).not.toBeNull()
    await act(async () => {
      dialogForm!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    })

    const builds = useGearStore.getState().buildState.entries
    expect(builds.some(entry => entry.name === "Strength Main - Pure Fully Relayed Max Build")).toBe(true)
    expect(onOpenBuildTab).toHaveBeenCalledTimes(1)
  })
})
