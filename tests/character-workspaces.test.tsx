// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, assert, beforeEach, expect, it, vi } from "vitest"

import App from "@/App"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { characterRosterStorageKey, characterStorageKey } from "@/application/persistence/characterKeys"
import {
  encodeCloudData,
  initialiseCharacterWorkspaces,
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
  divinecraftStorageKey,
  enduranceFoodStorageKey,
  foodStorageKey,
  gearScopeStorageKey,
  rotationListStorageKey,
  scriptStorageKey,
  statOverrideStorageKey,
} from "@/application/persistence/keys"
import { migrateRotation } from "@/application/rotationCatalog"
import { CharacterMigrationGate } from "@/features/character/CharacterMigrationGate"
import { buildPresetInventory, defaultBuildPresets, mergeImportedBuildState, serializeBuildState } from "@/gear"
import { initializeI18n } from "@/i18n"
import { setPersistentItem } from "@/persistentStorage"
import { mergeImportedRotationEntries, serializeRotationEntries } from "@/rotationTransfer"
import { useGearStore } from "@/stores/gearStore"
import { useLoadoutStore } from "@/stores/loadoutStore"
import { useOverrideStore } from "@/stores/overrideStore"
import { useRotationStore } from "@/stores/rotationStore"

import english from "../public/locales/en.json"
import { dpsRequests, resetDpsMock } from "./helpers/dpsStoreMock"

vi.mock("@/stores/dpsStore", async () => {
  const { mockDpsStore } = await import("./helpers/dpsStoreMock")
  return mockDpsStore()
})

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let container: HTMLDivElement
let root: Root

const path = "stonesplitStrength"
const pairedPaths = Object.values(typedPathDefinitions).filter(definition => definition.lockedWeapons)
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
  resetDpsMock()
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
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
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function clickButton(name: string, within: ParentNode = container) {
  const button = [...within.querySelectorAll("button")].find(candidate => candidate.textContent?.trim() === name)
  assert(button, name)
  await act(async () => button.click())
}

function readBlob(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

function captureDownloads() {
  const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:character-export")
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL() {}
    },
  )
  const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
  return { createObjectURL, download }
}

function selector() {
  return container.querySelector<HTMLSelectElement>(".character-selector select")!
}

function characterList() {
  return container.querySelector(".build-list")!
}

function renderWithMigrationGate() {
  root.render(
    <CharacterMigrationGate>
      <App />
    </CharacterMigrationGate>,
  )
}

function viewedCharacterName() {
  return characterList().querySelector('[aria-pressed="true"]')?.textContent?.trim()
}

function deleteButton(name: string) {
  const row = [...characterList().querySelectorAll(".build-list-item")].find(
    candidate => candidate.querySelector("strong")?.textContent === name,
  )
  const button = row?.querySelector<HTMLButtonElement>('button[aria-label="Delete"]')
  assert(button, name)
  return button
}

function associatedPaths() {
  const fieldset = [...container.querySelectorAll("fieldset")].find(
    field => field.querySelector("legend")?.textContent === "Associated paths",
  )
  assert(fieldset)
  return fieldset
}

function pathSelector() {
  return container.querySelector<HTMLButtonElement>("#header-path")!
}

function pathOption(id: string) {
  return container.querySelector<HTMLButtonElement>(`.path-menu button[data-path-id="${id}"]`)
}

async function selectCombatPath(id: string) {
  const option = pathOption(id)
  assert(option, id)
  await act(async () => option.click())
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

it("limits new names while preserving a longer saved name when the editor is opened and closed", async () => {
  const savedName = "A previously saved long character name"
  setPersistentItem(
    characterRosterStorageKey,
    JSON.stringify({ characters: [{ id: "default", name: savedName }], pathCharacters: {} }),
  )
  await act(async () => root.render(<App />))
  await clickButton("Character")
  const openNameEditor = async () => {
    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Edit character name"]')!.click(),
    )
    return container.querySelector<HTMLInputElement>('input[aria-label="Name"]')!
  }
  let input = await openNameEditor()
  expect(input.value).toBe(savedName)
  await act(async () => input.blur())
  expect(viewedCharacterName()).toBe(savedName)

  input = await openNameEditor()
  expect(input.maxLength).toBe(20)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "12345678901234567890 extra")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => input.blur())
  expect(viewedCharacterName()).toBe("12345678901234567890")
  expect(readCloudSnapshot().data.roster.characters[0].name).toBe("12345678901234567890")
})

it("switches character-owned assets, presets and applied stats while following path associations", async () => {
  seed()
  await act(async () => root.render(<App />))
  expect(selector().selectedOptions[0].textContent).toBe("Default")

  await clickButton("Character")
  for (const value of ["Saved build", "Saved rotation"]) expect(container.textContent).toContain(value)
  expect(container.textContent).not.toContain("Saved helmet")
  expect(container.querySelector('section[aria-label="Character Profiles"] li')?.textContent).toBe("Default stats")

  const activeBuildState = useGearStore.getState().buildState
  const activeRotationEntries = useRotationStore.getState().entries
  const baselineRequests = dpsRequests("baseline").length
  expect(baselineRequests).toBeGreaterThan(0)
  await clickButton("Add character")
  expect(viewedCharacterName()).toBe("New character")
  expect(selector().value).toBe("default")
  expect(container.textContent).not.toContain("Saved build")
  await clickButton("Default", characterList())
  expect(container.textContent).toContain("Saved build")
  await clickButton("New character", characterList())
  expect(dpsRequests("baseline")).toHaveLength(baselineRequests)
  expect(useGearStore.getState().buildState).toBe(activeBuildState)
  expect(useRotationStore.getState().entries).toBe(activeRotationEntries)
  expect(useOverrideStore.getState().statOverrides.minPhys).toBe(101)
  expect(container.textContent).not.toContain("Saved helmet")
  expect(container.textContent).not.toContain("Default stats")

  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Edit character name"]')!.click())
  const input = container.querySelector<HTMLInputElement>('input[aria-label="Name"]')!
  expect(document.activeElement).toBe(input)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Raven")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => {
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  })
  expect(viewedCharacterName()).toBe("Raven")
  expect(selector().selectedOptions[0].textContent).toBe("Default")
  await toggle("Strength", associatedPaths())
  await clickButton("Make Active")
  const id = selector().value
  expect(selector().selectedOptions[0].textContent).toBe("Raven")
  expect(useOverrideStore.getState().statOverrides).toEqual({})
  expect(useGearStore.getState().buildState.gearItems).toEqual([])
  expect(useRotationStore.getState().entries.filter(entry => !entry.isDefault)).toEqual([])
  await act(async () => {
    setPersistentItem(characterProfileStorageKey, profile("Raven stats"))
    useOverrideStore.getState().setStatOverride("minPhys", 303)
  })

  await selectCharacter("default")
  expect(viewedCharacterName()).toBe("Raven")
  expect(container.querySelector('section[aria-label="Character Profiles"] li')?.textContent).toBe("Raven stats")
  await clickButton("Default", characterList())
  expect(container.textContent).toContain("Saved build")
  const association = associatedPaths().querySelector<HTMLButtonElement>('button[aria-label="Strength: Raven"]')
  assert(association)
  const ravenTooltip = () =>
    [...document.body.querySelectorAll('[role="tooltip"]')].find(tooltip => tooltip.textContent === "Raven")
  const checkedPaths = associatedPaths().querySelectorAll('input[role="switch"]:checked').length
  await act(async () => association.focus())
  expect(ravenTooltip()).toBeDefined()
  await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })))
  expect(ravenTooltip()).toBeUndefined()
  await act(async () => association.click())
  expect(ravenTooltip()).toBeDefined()
  expect(associatedPaths().querySelectorAll('input[role="switch"]:checked')).toHaveLength(checkedPaths)
  expect(useOverrideStore.getState().statOverrides.minPhys).toBe(101)
  await selectCombatPath("stonesplitStrength")
  expect(selector().value).toBe(id)
  expect(viewedCharacterName()).toBe("Default")
  expect(container.textContent).toContain("Saved build")
  expect(container.textContent).toContain("Saved rotation")
  expect(useOverrideStore.getState().statOverrides.minPhys).toBe(303)
  await clickButton("Raven", characterList())
  expect(container.textContent).not.toContain("Saved build")
  expect(container.textContent).not.toContain("Saved rotation")
  expect(container.querySelector('section[aria-label="Character Profiles"] li')?.textContent).toBe("Raven stats")

  await selectCombatPath("stonesplitMight")
  expect(selector().value).toBe(id)
  const saved = readCloudSnapshot().data
  expect(saved.roster.pathCharacters[path]).toBe(id)
  expect(JSON.parse(saved.workspaces.default[characterProfileStorageKey])[0].name).toBe("Default stats")
  expect(JSON.parse(saved.workspaces[id][characterProfileStorageKey])[0].name).toBe("Raven stats")
  expect(sameCloudData(parseCloudData(JSON.parse(encodeCloudData(saved))), saved)).toBe(true)
})

it("copies global setup to existing characters only once and preserves personal selections", async () => {
  const characters = [{ id: "default" }, { id: "second" }, { id: "third" }]
  localStorage.setItem(characterRosterStorageKey, JSON.stringify({ characters, pathCharacters: {} }))
  localStorage.setItem(foodStorageKey, "None")
  localStorage.setItem(enduranceFoodStorageKey, "SwallowsAgility")
  localStorage.setItem(scriptStorageKey, "Insight")
  localStorage.setItem(divinecraftStorageKey, "FirePoison")
  localStorage.setItem(characterStorageKey(scriptStorageKey, "third"), "Wraithstrike")

  await act(async () => root.render(<App />))
  await selectCharacter("second")
  expect(useLoadoutStore.getState().setupSelections).toEqual({
    food: "None",
    enduranceFood: "SwallowsAgility",
    script: "Insight",
    divinecraft: "FirePoison",
  })
  await selectCharacter("third")
  expect(useLoadoutStore.getState().setupSelections).toMatchObject({
    script: "Wraithstrike",
    divinecraft: "FirePoison",
  })

  characters.push({ id: "later" })
  localStorage.setItem(characterRosterStorageKey, JSON.stringify({ characters, pathCharacters: {} }))
  initialiseCharacterWorkspaces(path)
  expect(localStorage.getItem(characterStorageKey(scriptStorageKey, "later"))).toBeNull()
})

it("keeps food, script and divinecraft selections with their character", async () => {
  seed()
  await act(async () => root.render(<App />))
  const setupSelections = () => useLoadoutStore.getState().setupSelections
  const setSelections = (selections: Partial<ReturnType<typeof setupSelections>>) =>
    act(async () => {
      for (const [key, value] of Object.entries(selections)) {
        useLoadoutStore.getState().setSetupSelection(key as keyof typeof selections, value)
      }
    })

  await setSelections({ food: "None", enduranceFood: "SwallowsAgility", script: "Insight", divinecraft: "FirePoison" })
  expect(setupSelections()).toMatchObject({
    food: "None",
    enduranceFood: "SwallowsAgility",
    script: "Insight",
    divinecraft: "FirePoison",
  })
  // The default character keeps the plain legacy keys, so its saved values are the former globals.
  expect(localStorage.getItem(divinecraftStorageKey)).toBe("FirePoison")
  expect(localStorage.getItem(scriptStorageKey)).toBe("Insight")

  await clickButton("Character")
  await clickButton("Add character")
  await clickButton("Make Active")
  const secondId = selector().value
  expect(secondId).not.toBe("default")
  // A character with nothing stored yet starts from the defaults, not the other character's picks.
  expect(setupSelections()).toMatchObject({
    food: "SimmeringFishSlices",
    enduranceFood: "None",
    script: "None",
    divinecraft: "Fire",
  })
  expect(localStorage.getItem(characterStorageKey(divinecraftStorageKey, secondId))).toBe("Fire")
  expect(localStorage.getItem(characterStorageKey(foodStorageKey, secondId))).toBe("SimmeringFishSlices")

  await setSelections({ script: "Wraithstrike", divinecraft: "PoisonFire" })
  await selectCharacter("default")
  expect(setupSelections()).toMatchObject({
    food: "None",
    enduranceFood: "SwallowsAgility",
    script: "Insight",
    divinecraft: "FirePoison",
  })

  await selectCharacter(secondId)
  expect(setupSelections()).toMatchObject({ script: "Wraithstrike", divinecraft: "PoisonFire" })
  expect(localStorage.getItem(characterStorageKey(scriptStorageKey, secondId))).toBe("Wraithstrike")
  expect(localStorage.getItem(characterStorageKey(enduranceFoodStorageKey, secondId))).toBe("None")
  // The selections stay device-local: they never enter the cloud/character backup.
  const snapshot = readCloudSnapshot().data
  expect(snapshot.workspaces.default).not.toHaveProperty(divinecraftStorageKey)
  expect(snapshot.workspaces[secondId]).not.toHaveProperty(scriptStorageKey)
})

it("groups only saved builds and rotations by path and shows their path icons", async () => {
  const splendor = typedPathDefinitions.bellstrikeSplendor.lockedWeapons!
  const umbra = typedPathDefinitions.bellstrikeUmbra.lockedWeapons!
  setPersistentItem(
    buildListStorageKey,
    serializeBuildState({
      activeBuildId: "",
      gearItems: [],
      entries: [
        { id: "s1", name: "Splendor build 1", martialArts: splendor },
        { id: "s2", name: "Splendor build 2", martialArts: [...splendor].reverse() },
        { id: "u1", name: "Umbra build 1", martialArts: umbra },
      ],
    }),
  )
  setPersistentItem(
    rotationListStorageKey,
    serializeRotationEntries([
      { ...rotation, rotation: { ...rotation.rotation, name: "Umbra rotation" }, martialArts: umbra },
      {
        ...rotation,
        id: "mixed-rotation",
        rotation: { ...rotation.rotation, name: "Mixed rotation" },
        martialArts: [splendor[0], umbra[1]],
      },
    ]),
  )
  await act(async () => root.render(<App />))
  await clickButton("Character")

  const content = container.querySelector(".build-editor-content")!
  expect([...content.querySelectorAll(":scope > div > section > h3")].map(heading => heading.textContent)).toEqual([
    "Builds",
    "Rotations",
    "Character Profiles",
  ])
  expect(content.querySelector('section[aria-label="Character Profiles"] p')?.textContent).toBe("None")
  const groups = (label: string) =>
    [...content.querySelectorAll(`section[aria-label="${label}"] h4`)].map(heading => ({
      path: heading.textContent,
      items: [...heading.parentElement!.querySelectorAll("li")].map(item => item.textContent),
      icon: Boolean(heading.querySelector("img, svg")),
    }))
  expect(groups("Builds")).toEqual([
    { path: "Splendor", items: ["Splendor build 1", "Splendor build 2"], icon: true },
    { path: "Umbra", items: ["Umbra build 1"], icon: true },
  ])
  expect(groups("Rotations")).toEqual([
    { path: "Umbra", items: ["Umbra rotation"], icon: true },
    { path: "Mixed", items: ["Mixed rotation"], icon: true },
  ])
  const association = [...content.querySelectorAll("fieldset label")].find(label => label.textContent === "Splendor")
  expect(association?.querySelector("img")?.nextElementSibling?.textContent).toBe("Splendor")
})

it("exports the selected character and imports a copy with its saved workspace", async () => {
  seed()
  const { createObjectURL, download } = captureDownloads()
  await act(async () => root.render(<App />))
  await clickButton("Character")
  await toggle("Strength", associatedPaths())
  await toggle("Umbra", associatedPaths())
  await clickButton("Add character")
  await clickButton("Default", characterList())
  await clickButton("Export")

  const exportDialog = container.querySelector('dialog[aria-label="Export characters"][open]')!
  const otherCharacter = [...exportDialog.querySelectorAll("label")].find(
    label => label.textContent === "New character",
  )
  await act(async () => otherCharacter!.querySelector("input")!.click())
  await clickButton("Export", exportDialog)
  expect(download).toHaveBeenCalledOnce()

  const payload = await readBlob(createObjectURL.mock.calls[0][0])
  const exported = parseCloudData(JSON.parse(payload))
  expect(exported.roster.characters.map(character => character.id)).toEqual(["default"])
  expect(exported.roster.pathCharacters).toEqual({ stonesplitStrength: "default", bellstrikeUmbra: "default" })
  expect(JSON.parse(exported.workspaces.default[characterProfileStorageKey])[0].name).toBe("Default stats")

  await toggle("Umbra", associatedPaths())
  const input = container.querySelector<HTMLInputElement>('input[aria-label="Import characters"]')!
  Object.defineProperty(input, "files", { value: [{ text: async () => payload }] })
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })))
  const importDialog = container.querySelector('dialog[aria-label="Import characters"][open]')!
  await clickButton("Import", importDialog)

  const snapshot = readCloudSnapshot().data
  const importedId = snapshot.roster.characters.at(-1)!.id
  expect(importedId).not.toBe("default")
  expect(viewedCharacterName()).toBe("Default")
  expect(characterList().querySelector('[aria-pressed="true"] .active-build-icon')).toBeNull()
  expect(selector().value).toBe("default")
  expect(snapshot.roster.characters).toHaveLength(3)
  expect(snapshot.roster.pathCharacters).toEqual({ stonesplitStrength: "default", bellstrikeUmbra: importedId })
  expect(snapshot.workspaces[importedId]).toEqual(exported.workspaces.default)
  expect(snapshot.workspaces.default).toEqual(exported.workspaces.default)
  expect(container.textContent).toContain("Saved rotation")
  expect(container.textContent).toContain("Saved build")
})

it("confirms deletion, removes only the deleted workspace and keeps at least one character", async () => {
  seed()
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true)
  await act(async () => root.render(<App />))
  await clickButton("Character")
  expect(deleteButton("Default").disabled).toBe(true)
  await clickButton("Add character")
  await toggle("Umbra", associatedPaths())
  await clickButton("Make Active")
  const secondId = selector().value
  await act(async () => setPersistentItem(characterProfileStorageKey, profile("Second stats")))
  await selectCharacter("default")
  const activeBuildState = useGearStore.getState().buildState

  await act(async () => deleteButton("New character").click())
  expect(confirm).toHaveBeenCalledWith("Delete character “New character” and all its saved data?")
  expect(localStorage.getItem(characterStorageKey(characterProfileStorageKey, secondId))).toBe(profile("Second stats"))
  await act(async () => deleteButton("New character").click())
  expect(localStorage.getItem(characterStorageKey(characterProfileStorageKey, secondId))).toBeNull()
  expect(readCloudSnapshot().data.roster.pathCharacters).toEqual({})
  expect(viewedCharacterName()).toBe("Default")
  expect(selector().value).toBe("default")
  expect(useGearStore.getState().buildState).toBe(activeBuildState)
  expect(deleteButton("Default").disabled).toBe(true)

  await toggle("Umbra", associatedPaths())
  await clickButton("Add character")
  const nextId = readCloudSnapshot().data.roster.characters[1].id
  expect(viewedCharacterName()).toBe("New character")
  await act(async () => deleteButton("Default").click())
  expect(localStorage.getItem(buildListStorageKey)).toBeNull()
  expect(localStorage.getItem(rotationListStorageKey)).toBeNull()
  expect(localStorage.getItem(characterProfileStorageKey)).toBeNull()
  expect(readCloudSnapshot().data.roster).toEqual({ characters: [{ id: nextId }], pathCharacters: {} })
  expect(selector().value).toBe(nextId)
  expect(viewedCharacterName()).toBe("New character")
  expect(useOverrideStore.getState().statOverrides).toEqual({})
})

it("exports every legacy build, gear item and rotation before migrating path inventories", async () => {
  seed()
  const initial = readCloudSnapshot().data.workspaces.default
  const buildData = JSON.parse(initial[buildListStorageKey])
  const umbra = typedPathDefinitions.bellstrikeUmbra.lockedWeapons!
  buildData.entries.push({
    ...buildData.entries[0],
    id: "umbra-build",
    name: "Umbra build",
    martialArts: umbra,
    equipped: {},
  })
  buildData.gearItems.push({ ...sample, id: "unplaced-item", name: "Unplaced helmet" })
  const legacy = {
    ...initial,
    [buildListStorageKey]: JSON.stringify(buildData),
    [rotationListStorageKey]: serializeRotationEntries([
      rotation,
      {
        ...rotation,
        id: "umbra-rotation",
        rotation: migrateRotation({ name: "Umbra rotation", steps: [] }),
        martialArts: umbra,
      },
    ]),
    [gearScopeStorageKey]: JSON.stringify({
      sharedInventory: false,
      sharedBuilds: false,
      buildIdsByPath: { [path]: ["custom-build"], bellstrikeUmbra: ["umbra-build"] },
    }),
  }
  for (const [key, value] of Object.entries(legacy)) setPersistentItem(key, value)
  const drive = parseCloudData({ format: "where-builds-meet-cloud", version: 1, data: legacy })
  expect(drive.roster.characters).toHaveLength(pairedPaths.length + 1)
  expect(Object.keys(drive.roster.pathCharacters)).toHaveLength(pairedPaths.length)
  expect(drive.roster.pathCharacters).not.toHaveProperty("mixed")

  const { createObjectURL, download } = captureDownloads()
  await act(async () => renderWithMigrationGate())
  const dialog = container.querySelector('dialog[aria-label="Update saved data"][open]')!
  expect([...dialog.querySelectorAll("button")].map(button => button.textContent)).toEqual([
    "Export builds",
    "Export rotations",
    "Proceed",
  ])
  expect(selector()).toBeNull()
  const escape = new Event("cancel", { bubbles: true, cancelable: true })
  await act(async () => dialog.dispatchEvent(escape))
  expect(escape.defaultPrevented).toBe(true)
  await clickButton("Export builds", dialog)
  await clickButton("Export rotations", dialog)
  expect(download).toHaveBeenCalledTimes(2)

  const [buildExport, rotationExport] = await Promise.all(
    createObjectURL.mock.calls.map(async ([blob]) => JSON.parse(await readBlob(blob))),
  )
  const builds = mergeImportedBuildState({ entries: [], gearItems: [], activeBuildId: "" }, buildExport).state
  expect(builds.entries.map(build => build.name)).toEqual(["Saved build", "Umbra build"])
  expect(builds.gearItems.map(item => item.name)).toEqual(["Saved helmet", "Unplaced helmet"])
  const rotations = mergeImportedRotationEntries([], rotationExport).entries
  expect(rotations.map(entry => entry.rotation.name)).toEqual(["Saved rotation", "Umbra rotation"])
  expect(localStorage.getItem(characterRosterStorageKey)).toBeNull()
  for (const [key, data] of Object.entries(legacy)) expect(localStorage.getItem(key)).toBe(data)

  await clickButton("Proceed", dialog)
  expect(dialog.isConnected).toBe(false)
  expect(selector().selectedOptions[0].textContent).toBe("Strength")
  expect(useGearStore.getState().buildState.gearItems.map(item => item.name)).toEqual(["Saved helmet"])
  expect(useRotationStore.getState().entries.some(entry => entry.id === rotation.id)).toBe(true)
  expect(sameCloudData(readCloudSnapshot().data, drive)).toBe(true)

  await selectCharacter("unassigned")
  expect(useGearStore.getState().buildState.gearItems.map(item => item.name)).toEqual(["Unplaced helmet"])

  await act(async () => root.unmount())
  root = createRoot(container)
  await act(async () => renderWithMigrationGate())
  expect(container.querySelector("dialog[open]")).toBeNull()
  expect(selector().selectedOptions[0].textContent).toBe("Unassigned")
})

it("lets a shared legacy save proceed directly into the Default character", async () => {
  seed()
  await act(async () => renderWithMigrationGate())
  const dialog = container.querySelector('dialog[aria-label="Update saved data"][open]')!
  await clickButton("Proceed", dialog)
  expect(selector().selectedOptions[0].textContent).toBe("Default")
  expect(useGearStore.getState().buildState.gearItems.map(item => item.name)).toEqual(["Saved helmet"])
  expect(useRotationStore.getState().entries.some(entry => entry.id === rotation.id)).toBe(true)
  expect(readCloudSnapshot().data.roster.pathCharacters).toEqual({})
})

it("migrates sharing and preset selections without asking to back up empty collections", async () => {
  sessionStorage.setItem(scriptStorageKey, "Insight")
  setPersistentItem(gearScopeStorageKey, JSON.stringify({ sharedInventory: false, sharedBuilds: false }))
  setPersistentItem(activeBuildByPathStorageKey, JSON.stringify({ [path]: typedPathDefinitions[path].defaultBuild }))
  setPersistentItem(
    activeRotationByPathStorageKey,
    JSON.stringify({ [path]: typedPathDefinitions[path].defaultRotation }),
  )
  setPersistentItem(buildListStorageKey, serializeBuildState({ activeBuildId: "", entries: [], gearItems: [] }))
  setPersistentItem(rotationListStorageKey, "[]")

  await act(async () => renderWithMigrationGate())

  expect(container.querySelector('dialog[aria-label="Update saved data"][open]')).toBeNull()
  expect(selector().options).toHaveLength(pairedPaths.length)
  expect(useLoadoutStore.getState().setupSelections.script).toBe("Insight")
  for (const { id } of readCloudSnapshot().data.roster.characters) {
    expect(localStorage.getItem(characterStorageKey(scriptStorageKey, id))).toBe("Insight")
  }
  expect(localStorage.getItem(scriptStorageKey)).toBeNull()
  expect(selector().selectedOptions[0].textContent).toBe("Strength")
})

it("opens directly when the legacy save only contains stat profiles", async () => {
  setPersistentItem(characterProfileStorageKey, profile("Default stats"))
  await act(async () => renderWithMigrationGate())
  expect(container.querySelector('dialog[aria-label="Update saved data"][open]')).toBeNull()
  await clickButton("Character")
  expect(container.querySelector('section[aria-label="Character Profiles"] li')?.textContent).toBe("Default stats")
})

it.each([
  {
    type: "gear",
    key: buildListStorageKey,
    saved: serializeBuildState({ activeBuildId: "", entries: [], gearItems: [sample] }),
  },
  { type: "rotations", key: rotationListStorageKey, saved: serializeRotationEntries([rotation]) },
])("offers the migration popup when the legacy save contains only $type", async ({ key, saved }) => {
  setPersistentItem(key, saved)
  await act(async () => renderWithMigrationGate())
  expect(container.querySelector('dialog[aria-label="Update saved data"][open]')).not.toBeNull()
  expect(localStorage.getItem(characterRosterStorageKey)).toBeNull()
})

it("opens the Ascent preview with its locked weapon pair without Dev mode", async () => {
  await act(async () => renderWithMigrationGate())
  await clickButton("Settings")
  expect(pathOption("stonesplitAscent")?.textContent).toContain("Preview")
  await selectCombatPath("stonesplitAscent")
  expect(pathSelector().dataset.pathId).toBe("stonesplitAscent")
  expect(pathSelector().querySelector("img")?.getAttribute("src")).toBeTruthy()
  const selected = [...container.querySelectorAll<HTMLOptionElement>("select:disabled option:checked")]
  expect(selected.map(option => option.value)).toEqual(expect.arrayContaining(["cangJiangHuMiao", "jiuQuLongJian"]))
})

it("shows Mixed and Skill Editor only in Dev mode and removes the old sharing controls", async () => {
  await act(async () => renderWithMigrationGate())
  const tabNames = () => [...container.querySelectorAll(".main-tabs button")].map(button => button.textContent?.trim())
  const mixedPath = () => pathOption("mixed")
  expect(tabNames()).not.toContain("Skill Editor")
  expect(mixedPath()).toBeNull()
  const pathGroups = [...container.querySelectorAll(".path-menu fieldset")]
  expect(pathGroups.map(group => group.querySelector("legend")?.textContent)).toEqual([
    "Bellstrike",
    "Stonesplit",
    "Silkbind",
    "Bamboocut",
  ])
  const pathOptions = [...container.querySelectorAll(".path-menu button")]
  expect(pathOptions.every(option => option.querySelector("img[src]"))).toBe(true)
  await clickButton("Settings")
  expect(container.textContent).not.toContain("Share inventory across paths")
  expect(container.textContent).not.toContain("Share builds across paths")
  await toggle("Dev mode")
  expect(tabNames().indexOf("Skill Editor")).toBe(tabNames().indexOf("Character") + 1)
  expect(mixedPath()?.disabled).toBe(false)
  await selectCombatPath("mixed")
  expect(pathSelector().dataset.pathId).toBe("mixed")
  await toggle("Dev mode")
  expect(mixedPath()).toBeNull()
  expect(pathSelector().dataset.pathId).toBe("stonesplitStrength")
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
