// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, assert, beforeEach, expect, it, vi } from "vitest"

import App from "@/App"
import { typedPathDefinitions } from "@/application/gameData/paths"
import {
  encodeCloudData,
  mergeCloudData,
  parseCloudData,
  readCloudSnapshot,
  sameCloudData,
} from "@/application/persistence/cloudSnapshot"
import {
  activeBuildByPathStorageKey,
  activeRotationByPathStorageKey,
  buildListStorageKey,
  characterProfileStorageKey,
  gearScopeStorageKey,
  rotationListStorageKey,
  statOverrideStorageKey,
} from "@/application/persistence/keys"
import { migrateRotation } from "@/application/rotationCatalog"
import { buildPresetInventory, defaultBuildPresets, serializeBuildState } from "@/gear"
import { initializeI18n } from "@/i18n"
import { setPersistentItem } from "@/persistentStorage"
import { serializeRotationEntries } from "@/rotationTransfer"
import { useGearStore } from "@/stores/gearStore"
import { useOverrideStore } from "@/stores/overrideStore"
import { useRotationStore } from "@/stores/rotationStore"

import english from "../public/locales/en.json"

vi.mock("@/stores/dpsStore", async () => {
  const { mockDpsStore } = await import("./helpers/dpsStoreMock")
  return mockDpsStore()
})

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let container: HTMLDivElement
let root: Root

const path = "stonesplitStrength"
const weapons = typedPathDefinitions[path].lockedWeapons!
const sample = buildPresetInventory(defaultBuildPresets[0]).items.find(item => item.slot === "helmet")!
const rotation = {
  id: "custom-rotation",
  rotation: migrateRotation({ name: "Saved rotation", steps: [] }),
  martialArts: weapons,
}
const profile = (name: string) => JSON.stringify([{ id: "stat-preset", name, statOverrides: { minPhys: 200 } }])

function seed() {
  setPersistentItem(
    buildListStorageKey,
    serializeBuildState({
      activeBuildId: "custom-build",
      entries: [{ id: "custom-build", name: "Saved build", martialArts: weapons, equipped: { helmet: sample.id } }],
      gearItems: [{ ...sample, name: "Saved helmet" }],
    }),
  )
  setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation]))
  setPersistentItem(characterProfileStorageKey, profile("Default stats"))
  setPersistentItem(statOverrideStorageKey, JSON.stringify({ minPhys: 101 }))
  setPersistentItem(activeBuildByPathStorageKey, JSON.stringify({ [path]: "custom-build" }))
  setPersistentItem(activeRotationByPathStorageKey, JSON.stringify({ [path]: rotation.id }))
}

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      Response.json(url.endsWith("manifest.json") ? { default: "en", locales: ["en"] } : english),
    ),
  )
  await initializeI18n()
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function clickButton(name: string, within: ParentNode = container) {
  const button = [...within.querySelectorAll("button")].find(candidate => candidate.textContent?.trim() === name)
  assert(button, name)
  await act(async () => button.click())
}

function selector() {
  return container.querySelector<HTMLSelectElement>(".character-selector select")!
}

async function selectCharacter(id: string) {
  await act(async () => {
    const control = selector()
    control.value = id
    control.dispatchEvent(new Event("change", { bubbles: true }))
  })
}

async function toggle(label: string, within: ParentNode = container) {
  const row = [...within.querySelectorAll("label")].find(candidate => candidate.textContent?.trim() === label)
  const input = row?.querySelector<HTMLInputElement>('input[role="switch"]')
  assert(input, label)
  await act(async () => input.click())
}

it("switches character-owned assets, presets and applied stats while following path associations", async () => {
  seed()
  await act(async () => root.render(<App />))
  expect(selector().selectedOptions[0].textContent).toBe("Default")

  await clickButton("Character")
  for (const value of ["Saved helmet", "Saved build", "Saved rotation", "Default stats"])
    expect(container.textContent).toContain(value)

  await clickButton("Add character")
  const id = selector().value
  expect(id).not.toBe("default")
  expect(container.textContent).not.toContain("Saved helmet")
  expect(container.textContent).not.toContain("Default stats")
  expect(useOverrideStore.getState().statOverrides).toEqual({})
  expect(useGearStore.getState().buildState.gearItems).toEqual([])
  expect(useRotationStore.getState().entries.filter(entry => !entry.isDefault)).toEqual([])

  const input = [...container.querySelectorAll("label")]
    .find(label => label.textContent === "Name")!
    .querySelector("input")!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Raven")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => {
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  })
  expect(selector().selectedOptions[0].textContent).toBe("Raven")
  await toggle("Strength", container.querySelector("fieldset")!)
  await act(async () => {
    setPersistentItem(characterProfileStorageKey, profile("Raven stats"))
    useOverrideStore.getState().setStatOverride("minPhys", 303)
  })

  await selectCharacter("default")
  expect(container.textContent).toContain("Default stats")
  expect(useOverrideStore.getState().statOverrides.minPhys).toBe(101)
  await clickButton("Strength", container.querySelector(".path-selector")!)
  expect(selector().value).toBe(id)
  expect(container.textContent).toContain("Raven stats")
  expect(container.textContent).not.toContain("Default stats")
  expect(useOverrideStore.getState().statOverrides.minPhys).toBe(303)

  await clickButton("Might", container.querySelector(".path-selector")!)
  expect(selector().value).toBe(id)
  const saved = readCloudSnapshot().data
  expect(saved.roster.pathCharacters[path]).toBe(id)
  expect(JSON.parse(saved.workspaces.default[characterProfileStorageKey])[0].name).toBe("Default stats")
  expect(JSON.parse(saved.workspaces[id][characterProfileStorageKey])[0].name).toBe("Raven stats")
  expect(sameCloudData(parseCloudData(JSON.parse(encodeCloudData(saved))), saved)).toBe(true)
})

it("migrates legacy path inventories and retains unplaced gear in a recoverable character", async () => {
  seed()
  const initial = readCloudSnapshot().data.workspaces.default
  const buildData = JSON.parse(initial[buildListStorageKey])
  buildData.gearItems.push({ ...sample, id: "unplaced-item", name: "Unplaced helmet" })
  const legacy = {
    ...initial,
    [buildListStorageKey]: JSON.stringify(buildData),
    [gearScopeStorageKey]: JSON.stringify({
      sharedInventory: false,
      sharedBuilds: false,
      buildIdsByPath: { [path]: ["custom-build"] },
    }),
  }
  for (const [key, value] of Object.entries(legacy)) setPersistentItem(key, value)
  const drive = parseCloudData({ format: "where-builds-meet-cloud", version: 1, data: legacy })
  expect(drive.roster.characters).toHaveLength(13)
  expect(Object.keys(drive.roster.pathCharacters)).toHaveLength(12)
  expect(drive.roster.pathCharacters).not.toHaveProperty("mixed")

  await act(async () => root.render(<App />))
  expect(selector().selectedOptions[0].textContent).toBe("Strength")
  expect(useGearStore.getState().buildState.gearItems.map(item => item.name)).toEqual(["Saved helmet"])
  expect(useRotationStore.getState().entries.some(entry => entry.id === rotation.id)).toBe(true)
  expect(sameCloudData(readCloudSnapshot().data, drive)).toBe(true)

  await selectCharacter("unassigned")
  expect(useGearStore.getState().buildState.gearItems.map(item => item.name)).toEqual(["Unplaced helmet"])
})

it("shows Skill Editor only in Dev mode and removes the old sharing controls", async () => {
  await act(async () => root.render(<App />))
  const tabNames = () => [...container.querySelectorAll(".main-tabs button")].map(button => button.textContent?.trim())
  expect(tabNames()).not.toContain("Skill Editor")
  await clickButton("Settings")
  expect(container.textContent).not.toContain("Share inventory across paths")
  expect(container.textContent).not.toContain("Share builds across paths")
  await toggle("Dev mode")
  expect(tabNames().indexOf("Skill Editor")).toBe(tabNames().indexOf("Character") + 1)
})

it("merges independent character workspaces and preserves conflicting path assignments on both sides", () => {
  seed()
  const saved = readCloudSnapshot().data
  const makeCopy = (id: string, name: string) => ({
    roster: { characters: [...saved.roster.characters, { id, name }], pathCharacters: { [path]: id } },
    workspaces: {
      ...saved.workspaces,
      [id]: { ...saved.workspaces.default, [characterProfileStorageKey]: profile(name) },
    },
  })
  const merged = mergeCloudData(makeCopy("browser", "Browser stats"), makeCopy("drive", "Drive stats"))
  expect(merged.local.roster.pathCharacters[path]).toBe("browser")
  expect(merged.drive.roster.pathCharacters[path]).toBe("drive")
  for (const backup of [merged.local, merged.drive]) {
    expect(backup.roster.characters.map(character => character.id)).toEqual(["default", "browser", "drive"])
    expect(JSON.parse(backup.workspaces.browser[characterProfileStorageKey])[0].name).toBe("Browser stats")
    expect(JSON.parse(backup.workspaces.drive[characterProfileStorageKey])[0].name).toBe("Drive stats")
  }
})
