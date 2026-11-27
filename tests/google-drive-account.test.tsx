// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, assert, beforeEach, expect, it, vi } from "vitest"

import App from "@/App"
import {
  encodeCloudData,
  mergeCloudData,
  parseCloudData,
  readCloudSnapshot,
} from "@/application/persistence/cloudSnapshot"
import {
  activeBuildByPathStorageKey,
  activeRotationByPathStorageKey,
  buildListStorageKey,
  gearScopeStorageKey,
  rotationListStorageKey,
  statOverrideStorageKey,
} from "@/application/persistence/keys"
import { migrateRotation } from "@/application/rotationCatalog"
import { buildPresetInventory, defaultBuildPresets, serializeBuildState } from "@/gear"
import { initializeI18n } from "@/i18n"
import { setPersistentItem } from "@/persistentStorage"
import { serializeRotationEntries, type RotationEntry } from "@/rotationTransfer"
import { useRotationStore } from "@/stores/rotationStore"

import english from "../public/locales/en.json"

vi.hoisted(() => vi.stubEnv("VITE_GOOGLE_OAUTH_CLIENT_ID", "test-client.apps.googleusercontent.com"))

vi.mock("@/stores/dpsStore", async () => {
  const { mockDpsStore } = await import("./helpers/dpsStoreMock")
  return mockDpsStore()
})

const updatedAt = "2026-11-24T12:00:00.000Z"
const localId = "local-rotation"
const driveId = "drive-rotation"
const sharedId = "edited-rotation"
const rotation = (id: string, name = id): RotationEntry => ({
  id,
  rotation: migrateRotation({ name, steps: [] }),
  martialArts: ["snowparting"],
})
type Backup = ReturnType<typeof readCloudSnapshot>["data"]

let container: HTMLDivElement
let root: Root
let backup: Backup | undefined
let version: number
let uploads: string[]

globalThis.IS_REACT_ACT_ENVIRONMENT = true

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  setPersistentItem(
    rotationListStorageKey,
    serializeRotationEntries([rotation(localId), rotation(sharedId, "Browser edit")]),
  )
  backup = undefined
  version = 1
  uploads = []

  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal("google", {
    accounts: {
      oauth2: {
        initTokenClient: ({
          callback,
        }: {
          callback: (token: { access_token: string; expires_in: number }) => void
        }) => ({ requestAccessToken: () => callback({ access_token: "test-token", expires_in: 3600 }) }),
      },
    },
  })
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      if (input.endsWith("manifest.json")) return Response.json({ default: "en", locales: ["en"] })
      if (input.endsWith("/en.json")) return Response.json(english)

      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer test-token")
      const { pathname, searchParams } = new URL(input)
      const file = { id: "backup", version: String(version), modifiedTime: updatedAt }
      switch (pathname) {
        case "/drive/v3/about":
          return Response.json({ user: { emailAddress: "player@example.com", permissionId: "account-id" } })
        case "/drive/v3/files":
          assert.equal(searchParams.get("spaces"), "appDataFolder")
          return Response.json({ files: backup ? [file] : [] })
        case "/drive/v3/files/backup":
          if (!backup) return new Response(null, { status: 404 })
          assert.equal(searchParams.get("alt"), "media")
          return new Response(encodeCloudData(backup), { headers: { ETag: '"revision"' } })
        case "/upload/drive/v3/files":
        case "/upload/drive/v3/files/backup": {
          const body = String(init?.body)
          if (init?.method === "PATCH") {
            assert.equal(new Headers(init.headers).get("If-Match"), '"revision"')
            backup = parseCloudData(JSON.parse(body))
          } else {
            assert.include(body, '"parents":["appDataFolder"]')
            const uploadedData = body.split("\r\n").find(line => line.startsWith('{"format":'))
            assert(uploadedData)
            backup = parseCloudData(JSON.parse(uploadedData!))
          }
          uploads.push(init!.method!)
          version++
          return Response.json({ ...file, version: String(version) })
        }
      }
      throw new Error(`Unexpected request to ${pathname}`)
    }),
  )
  await initializeI18n()
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root.render(<App />))
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function click(label: string) {
  const search = openComparison() ?? container
  const button = [...search.querySelectorAll("button")].find(candidate => candidate.textContent?.trim() === label)
  assert(button, label)
  await act(async () => button.click())
}

function openComparison() {
  return container.querySelector("dialog.account-sync-dialog[open]")
}

function localRotations() {
  return useRotationStore
    .getState()
    .entries.filter(entry => !entry.isDefault)
    .map(entry => entry.rotation.name)
}

function driveRotations() {
  return JSON.parse(backup![rotationListStorageKey]).map((entry: { rotation: { name: string } }) => entry.rotation.name)
}

function seedDrive() {
  backup = {
    ...readCloudSnapshot().data,
    [rotationListStorageKey]: serializeRotationEntries([rotation(driveId), rotation(sharedId, "Drive edit")]),
  }
}

it("shows the signed-in email and creates a first backup only after confirmation", async () => {
  const email = () => container.querySelector<HTMLInputElement>(".settings-account-row input")?.value
  await click("Settings")
  expect(email()).toBe("")
  await click("Sign in with Google")
  expect(email()).toBe("player@example.com")
  expect(openComparison()?.textContent).toContain("This Google account has no backup yet.")
  expect(openComparison()?.textContent).toContain("Browser data last updated")
  await click("Cancel")
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual([])

  await click("Sync with Google Drive")
  await click("Save to Drive")
  expect(uploads).toEqual(["POST"])
  expect(driveRotations()).toEqual([localId, "Browser edit"])
  await click("Sync with Google Drive")
  expect(openComparison()).toBeNull()
  await click("Sign out")
  expect(email()).toBe("")
})

it.each([
  {
    action: "Merge",
    local: [localId, "Browser edit", driveId, "Drive edit"],
    drive: [localId, "Browser edit", driveId, "Drive edit"],
    writes: ["PATCH"],
  },
  { action: "Overwrite browser", local: [driveId, "Drive edit"], drive: [driveId, "Drive edit"], writes: [] },
  { action: "Overwrite Drive", local: [localId, "Browser edit"], drive: [localId, "Browser edit"], writes: ["PATCH"] },
])(
  "$action resolves an existing backup and retains the requested rotation versions",
  async ({ action, local, drive, writes }) => {
    seedDrive()
    await click("Sign in with Google")
    expect(openComparison()?.textContent).toContain("Google Drive backup last updated")
    await click(action)
    expect(openComparison()).toBeNull()
    expect(localRotations()).toEqual(local)
    expect(driveRotations()).toEqual(drive)
    expect(uploads).toEqual(writes)
    await click("Settings")
    expect(container.querySelector<HTMLInputElement>(".settings-account-row input")?.value).toBe("player@example.com")
    expect(readCloudSnapshot().data).toEqual(backup)
    await click("Sync with Google Drive")
    expect(openComparison()).toBeNull()
  },
)

it("rechecks a changed Drive backup before overwriting", async () => {
  seedDrive()
  await click("Sign in with Google")
  backup![rotationListStorageKey] = serializeRotationEntries([rotation("new-drive-rotation")])
  version++
  await click("Overwrite Drive")
  expect(openComparison()?.querySelector('[role="alert"]')?.textContent).toContain("The data changed during sync")
  expect(driveRotations()).toEqual(["new-drive-rotation"])
  expect(localRotations()).toEqual([localId, "Browser edit"])
  expect(uploads).toEqual([])
})

it("keeps conflicting single-value settings on their original sides and can merge again without writing", async () => {
  setPersistentItem(statOverrideStorageKey, JSON.stringify({ minPhys: 12 }))
  setPersistentItem(activeRotationByPathStorageKey, JSON.stringify({ stonesplitStrength: sharedId }))
  seedDrive()
  backup![statOverrideStorageKey] = JSON.stringify({ minPhys: 34, maxPhys: 56 })

  await click("Sign in with Google")
  await click("Merge")
  const local = readCloudSnapshot().data
  expect(JSON.parse(local[statOverrideStorageKey])).toEqual({ minPhys: 12, maxPhys: 56 })
  expect(JSON.parse(backup![statOverrideStorageKey])).toEqual({ minPhys: 34, maxPhys: 56 })
  const localEntry = JSON.parse(local[rotationListStorageKey]).find(
    (entry: RotationEntry) => entry.id === JSON.parse(local[activeRotationByPathStorageKey]).stonesplitStrength,
  )
  const driveEntry = JSON.parse(backup![rotationListStorageKey]).find(
    (entry: RotationEntry) => entry.id === JSON.parse(backup![activeRotationByPathStorageKey]).stonesplitStrength,
  )
  expect(localEntry.rotation.name).toBe("Browser edit")
  expect(driveEntry.rotation.name).toBe("Drive edit")
  expect(container.textContent).toContain("Each copy kept its own conflicting settings")

  await click("Settings")
  await click("Sync with Google Drive")
  await click("Merge")
  expect(uploads).toEqual(["PATCH"])
  expect(readCloudSnapshot().data).toEqual(local)
  expect(driveRotations()).toEqual([localId, "Browser edit", driveId, "Drive edit"])
})

it("keeps each edited build equipped with the corresponding gear version and retains its path assignments", () => {
  const sample = buildPresetInventory(defaultBuildPresets[0]).items.find(item => item.slot === "helmet")!
  const current = readCloudSnapshot().data
  const state = (name: string) =>
    serializeBuildState({
      activeBuildId: "shared-build",
      entries: [{ id: "shared-build", name: "Saved build", equipped: { helmet: sample.id } }],
      gearItems: [{ ...sample, name }],
    })
  const scope = (path: string) =>
    JSON.stringify({
      sharedBuilds: false,
      sharedInventory: false,
      buildIdsByPath: { [path]: ["shared-build"] },
      itemIdsByPath: { [path]: [sample.id] },
    })
  const local = {
    ...current,
    [buildListStorageKey]: state("Browser helmet"),
    [gearScopeStorageKey]: scope("stonesplitStrength"),
    [activeBuildByPathStorageKey]: JSON.stringify({ stonesplitStrength: "shared-build" }),
  }
  const drive = {
    ...current,
    [buildListStorageKey]: state("Drive helmet"),
    [gearScopeStorageKey]: scope("bellstrikeUmbra"),
    [activeBuildByPathStorageKey]: JSON.stringify({ bellstrikeUmbra: "shared-build" }),
  }
  const merged = mergeCloudData(local, drive)
  const { entries, gearItems } = JSON.parse(merged.local[buildListStorageKey])
  const placements = JSON.parse(merged.local[gearScopeStorageKey])
  expect(entries).toHaveLength(2)
  expect(gearItems).toHaveLength(2)
  for (const [path, name] of [
    ["stonesplitStrength", "Browser helmet"],
    ["bellstrikeUmbra", "Drive helmet"],
  ]) {
    const buildId = JSON.parse(merged.local[activeBuildByPathStorageKey])[path]
    const build = entries.find((entry: { id: string }) => entry.id === buildId)
    const item = gearItems.find((entry: { id: string }) => entry.id === build.equipped.helmet)
    expect(item.name).toBe(name)
    expect(placements.buildIdsByPath[path]).toEqual([buildId])
    expect(placements.itemIdsByPath[path]).toEqual([item.id])
  }

  const repeated = mergeCloudData(merged.local, drive)
  expect(JSON.parse(repeated.local[buildListStorageKey])).toEqual(JSON.parse(merged.local[buildListStorageKey]))
  expect(JSON.parse(repeated.drive[activeBuildByPathStorageKey])).toEqual(
    JSON.parse(merged.drive[activeBuildByPathStorageKey]),
  )
})
