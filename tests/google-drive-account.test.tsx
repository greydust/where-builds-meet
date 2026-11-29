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
  vi.useRealTimers()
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

async function reloadPage() {
  await act(async () => root.unmount())
  root = createRoot(container)
  await act(async () => root.render(<App />))
  await act(async () => vi.advanceTimersByTimeAsync(0))
}

function localRotations() {
  return useRotationStore
    .getState()
    .entries.filter(entry => !entry.isDefault)
    .map(entry => entry.rotation.name)
}

function driveRotations() {
  return JSON.parse(backup!.workspaces.default[rotationListStorageKey]).map(
    (entry: { rotation: { name: string } }) => entry.rotation.name,
  )
}

function seedDrive() {
  backup = readCloudSnapshot().data
  backup.workspaces.default[rotationListStorageKey] = serializeRotationEntries([
    rotation(driveId),
    rotation(sharedId, "Drive edit"),
  ])
}

it("shows Account and the email only when signed in, and creates a first backup automatically", async () => {
  const email = () => container.querySelector(".settings-account-row dd")?.textContent
  await click("Settings")
  expect(container.querySelector(".settings-account-row")).toBeNull()
  expect(container.querySelector(".settings-account-row input")).toBeNull()
  await click("Sign in with Google")
  expect(email()).toBe("player@example.com")
  expect(container.querySelector(".settings-account-row dt")?.textContent).toBe("Account")
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["POST"])
  expect(driveRotations()).toEqual([localId, "Browser edit"])
  expect(container.textContent).toContain("Google Drive sync complete.")
  await click("Sync with Google Drive")
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["POST"])
  expect(container.textContent).toContain("Google Drive sync complete.")
  await click("Sign out")
  expect(container.querySelector(".settings-account-row")).toBeNull()
})

it("resumes the same Drive session and automatic sync across a refresh until sign-out", async () => {
  vi.useFakeTimers()
  await click("Sign in with Google")
  vi.mocked(fetch).mockClear()
  await reloadPage()
  await click("Settings")
  expect(container.querySelector(".settings-account-row dd")?.textContent).toBe("player@example.com")
  expect(openComparison()).toBeNull()
  const paths = vi.mocked(fetch).mock.calls.map(([url]) => String(url))
  expect(paths.some(url => url.includes("/drive/v3/files?"))).toBe(true)
  expect(paths.some(url => url.includes("/drive/v3/about"))).toBe(false)

  await act(async () => {
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("after-refresh")]))
    await vi.advanceTimersByTimeAsync(800)
  })
  expect(uploads).toEqual(["POST", "PATCH"])
  expect(driveRotations()).toEqual(["after-refresh"])

  await click("Sign out")
  vi.mocked(fetch).mockClear()
  await reloadPage()
  await click("Settings")
  expect(container.querySelector(".settings-account-row")).toBeNull()
  expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/drive/v3/"))).toBe(false)
})

it("asks for sign-in after refreshing with an expired Drive session", async () => {
  vi.useFakeTimers()
  await click("Sign in with Google")
  vi.setSystemTime(Date.now() + 3_600_001)
  vi.mocked(fetch).mockClear()
  await reloadPage()
  await click("Settings")
  expect(container.querySelector(".settings-account-row")).toBeNull()
  expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/drive/v3/"))).toBe(false)
})

it("restores Drive automatically into a browser with only default data", async () => {
  seedDrive()
  setPersistentItem(rotationListStorageKey, "[]")
  setPersistentItem(statOverrideStorageKey, "{}")
  await click("Sign in with Google")
  expect(openComparison()).toBeNull()
  expect(localRotations()).toEqual([driveId, "Drive edit"])
  expect(uploads).toEqual([])
  expect(container.textContent).toContain("Google Drive sync complete.")
})

it("backs up saved browser data automatically when the existing Drive backup is empty", async () => {
  backup = readCloudSnapshot().data
  backup.workspaces.default[rotationListStorageKey] = "[]"
  await click("Sign in with Google")
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["PATCH"])
  expect(driveRotations()).toEqual([localId, "Browser edit"])
})

it("opens the comparison if another device creates a backup before the automatic upload", async () => {
  const request = vi.mocked(fetch).getMockImplementation()!
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const response = await request(input, init)
    if (!backup && String(input).includes("/drive/v3/files?")) seedDrive()
    return response
  })

  await click("Sign in with Google")
  expect(openComparison()?.textContent).toContain("Google Drive backup last updated")
  await click("Cancel")
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual([])
  expect(localRotations()).toEqual([localId, "Browser edit"])
  expect(driveRotations()).toEqual([driveId, "Drive edit"])
})

it.each([false, true])("skips transferring empty copies (existing Drive file: %s)", async hasDriveFile => {
  setPersistentItem(rotationListStorageKey, "[]")
  if (hasDriveFile) backup = readCloudSnapshot().data
  await click("Sign in with Google")
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual([])
  expect(backup !== undefined).toBe(hasDriveFile)
  expect(container.textContent).toContain("Google Drive sync complete.")
})

it("automatically backs up a batch of signed-in edits, including deleting the last saved rotation", async () => {
  vi.useFakeTimers()
  await click("Sign in with Google")
  await act(async () => {
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("first-edit")]))
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("latest-edit")]))
    await vi.advanceTimersByTimeAsync(800)
  })
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["POST", "PATCH"])
  expect(driveRotations()).toEqual(["latest-edit"])

  await act(async () => {
    setPersistentItem(rotationListStorageKey, "[]")
    await vi.advanceTimersByTimeAsync(800)
  })
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["POST", "PATCH", "PATCH"])
  expect(driveRotations()).toEqual([])

  await click("Sign out")
  await act(async () => {
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("signed-out-edit")]))
    await vi.advanceTimersByTimeAsync(800)
  })
  expect(driveRotations()).toEqual([])
})

it("opens the comparison without uploading if Drive changed independently", async () => {
  vi.useFakeTimers()
  await click("Sign in with Google")
  backup!.workspaces.default[rotationListStorageKey] = serializeRotationEntries([rotation("another-device")])
  version++

  await act(async () => {
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("browser-edit")]))
    await vi.advanceTimersByTimeAsync(800)
  })
  expect(openComparison()?.textContent).toContain("Google Drive backup last updated")
  expect(uploads).toEqual(["POST"])
  expect(driveRotations()).toEqual(["another-device"])
})

it("uploads edits made while an earlier automatic upload was in flight", async () => {
  vi.useFakeTimers()
  await click("Sign in with Google")
  const request = vi.mocked(fetch).getMockImplementation()!
  let releaseUpload!: () => void
  const firstUpload = new Promise<void>(resolve => {
    releaseUpload = resolve
  })
  let shouldDelay = true
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    if (shouldDelay && init?.method === "PATCH") {
      shouldDelay = false
      await firstUpload
    }
    return request(input, init)
  })

  await act(async () => {
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("first-edit")]))
    await vi.advanceTimersByTimeAsync(800)
  })
  expect(uploads).toEqual(["POST"])
  await act(async () => {
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("queued-edit")]))
    releaseUpload()
    await firstUpload
  })
  await act(async () => vi.advanceTimersByTimeAsync(800))

  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["POST", "PATCH", "PATCH"])
  expect(driveRotations()).toEqual(["queued-edit"])
})

it("signs out after an edit detects expiry and syncs local edits when the same account signs back in", async () => {
  vi.useFakeTimers()
  await click("Settings")
  await click("Sign in with Google")
  vi.setSystemTime(Date.now() + 3_600_000)
  await act(async () => {
    setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("after-expiry")]))
    await vi.advanceTimersByTimeAsync(800)
  })
  expect(uploads).toEqual(["POST"])
  expect(container.textContent).toContain(english["ui.account.expired"])
  expect(container.textContent).not.toContain("Sign out")
  expect(container.textContent).not.toContain("Sync with Google Drive")
  expect(container.querySelector(".settings-account-row")).toBeNull()
  await click("Sign in with Google")
  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["POST", "PATCH"])
  expect(driveRotations()).toEqual(["after-expiry"])
})

it("clears the expired session and closes the comparison when its timer elapses", async () => {
  vi.useFakeTimers()
  seedDrive()
  await click("Sign in with Google")
  expect(openComparison()).not.toBeNull()
  expect(sessionStorage.getItem("wwm-google-drive-tab-session-v1")).not.toBeNull()

  await act(async () => vi.advanceTimersByTimeAsync(3_600_000))

  expect(openComparison()).toBeNull()
  expect(sessionStorage.getItem("wwm-google-drive-tab-session-v1")).toBeNull()
  expect(container.textContent).toContain(english["ui.account.expired"])
  expect(container.textContent).toContain("Sign in with Google")
  expect(localRotations()).toEqual([localId, "Browser edit"])
  expect(driveRotations()).toEqual([driveId, "Drive edit"])
})

it("signs out when Drive rejects the token and checks both copies for a different account", async () => {
  await click("Settings")
  await click("Sign in with Google")
  vi.mocked(fetch).mockImplementationOnce(async () => new Response(null, { status: 401 }))

  await click("Sync with Google Drive")

  expect(container.textContent).toContain(english["ui.account.expired"])
  expect(container.textContent).not.toContain("Sign out")
  expect(container.querySelector(".settings-account-row")).toBeNull()
  expect(sessionStorage.getItem("wwm-google-drive-tab-session-v1")).toBeNull()
  setPersistentItem(rotationListStorageKey, serializeRotationEntries([rotation("signed-out-edit")]))
  // This account happens to have the same backup as the previous account's last sync.
  vi.mocked(fetch).mockImplementationOnce(async () =>
    Response.json({ user: { emailAddress: "other@example.com", permissionId: "other-account-id" } }),
  )

  await click("Sign in with Google")

  expect(openComparison()).not.toBeNull()
  expect(container.querySelector(".settings-account-row dd")?.textContent).toBe("other@example.com")
  expect(uploads).toEqual(["POST"])
  expect(driveRotations()).toEqual([localId, "Browser edit"])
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
    expect(container.querySelector(".settings-account-row dd")?.textContent).toBe("player@example.com")
    expect(readCloudSnapshot().data).toEqual(backup)
    await click("Sync with Google Drive")
    expect(openComparison()).toBeNull()
  },
)

it("rechecks a changed Drive backup before overwriting", async () => {
  seedDrive()
  await click("Sign in with Google")
  backup!.workspaces.default[rotationListStorageKey] = serializeRotationEntries([rotation("new-drive-rotation")])
  version++
  await click("Overwrite Drive")
  expect(openComparison()?.querySelector('[role="alert"]')?.textContent).toContain("The data changed during sync")
  expect(driveRotations()).toEqual(["new-drive-rotation"])
  expect(localRotations()).toEqual([localId, "Browser edit"])
  expect(uploads).toEqual([])
})

it.each([
  { action: "Merge", expected: [localId, "Browser edit", "edited-on-drive"] },
  { action: "Overwrite Drive", expected: [localId, "Browser edit"] },
])("reviews a concurrent Drive edit before retrying $action", async ({ action, expected }) => {
  seedDrive()
  await click("Sign in with Google")
  await click("Cancel")
  await click("Settings")
  await click("Sync with Google Drive")
  const request = vi.mocked(fetch).getMockImplementation()!
  let driveChanged = false
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    if (!driveChanged && init?.method === "PATCH") {
      driveChanged = true
      backup!.workspaces.default[rotationListStorageKey] = serializeRotationEntries([rotation("edited-on-drive")])
      version++
      return new Response(null, { status: 412 })
    }
    return request(input, init)
  })

  await click(action)

  expect(openComparison()?.querySelector('[role="alert"]')?.textContent).toContain("The data changed during sync")
  expect(localRotations()).toEqual([localId, "Browser edit"])
  expect(driveRotations()).toEqual(["edited-on-drive"])
  expect(uploads).toEqual([])

  await click(action)

  expect(openComparison()).toBeNull()
  expect(uploads).toEqual(["PATCH"])
  expect(driveRotations()).toEqual(expected)
  expect(localRotations()).toEqual(expected)
})

it("keeps conflicting single-value settings on their original sides and can merge again without writing", async () => {
  setPersistentItem(statOverrideStorageKey, JSON.stringify({ minPhys: 12 }))
  setPersistentItem(activeRotationByPathStorageKey, JSON.stringify({ stonesplitStrength: sharedId }))
  seedDrive()
  backup!.workspaces.default[statOverrideStorageKey] = JSON.stringify({ minPhys: 34, maxPhys: 56 })

  await click("Sign in with Google")
  await click("Merge")
  const local = readCloudSnapshot().data.workspaces.default
  expect(JSON.parse(local[statOverrideStorageKey])).toEqual({ minPhys: 12, maxPhys: 56 })
  expect(JSON.parse(backup!.workspaces.default[statOverrideStorageKey])).toEqual({ minPhys: 34, maxPhys: 56 })
  const localEntry = JSON.parse(local[rotationListStorageKey]).find(
    (entry: RotationEntry) => entry.id === JSON.parse(local[activeRotationByPathStorageKey]).stonesplitStrength,
  )
  const driveEntry = JSON.parse(backup!.workspaces.default[rotationListStorageKey]).find(
    (entry: RotationEntry) =>
      entry.id === JSON.parse(backup!.workspaces.default[activeRotationByPathStorageKey]).stonesplitStrength,
  )
  expect(localEntry.rotation.name).toBe("Browser edit")
  expect(driveEntry.rotation.name).toBe("Drive edit")
  expect(container.textContent).toContain("Each copy kept its own conflicting settings")

  await click("Settings")
  await click("Sync with Google Drive")
  await click("Merge")
  expect(uploads).toEqual(["PATCH"])
  expect(readCloudSnapshot().data.workspaces.default).toEqual(local)
  expect(driveRotations()).toEqual([localId, "Browser edit", driveId, "Drive edit"])
})

it("keeps each edited build equipped with the corresponding gear version and remaps its saved selection", () => {
  const sample = buildPresetInventory(defaultBuildPresets[0]).items.find(item => item.slot === "helmet")!
  const current = readCloudSnapshot().data
  const state = (name: string) =>
    serializeBuildState({
      activeBuildId: "shared-build",
      entries: [{ id: "shared-build", name: "Saved build", equipped: { helmet: sample.id } }],
      gearItems: [{ ...sample, name }],
    })
  const snapshot = (path: string, name: string) => ({
    ...current,
    workspaces: {
      default: {
        ...current.workspaces.default,
        [buildListStorageKey]: state(name),
        [activeBuildByPathStorageKey]: JSON.stringify({ [path]: "shared-build" }),
      },
    },
  })
  const local = snapshot("stonesplitStrength", "Browser helmet")
  const drive = snapshot("bellstrikeUmbra", "Drive helmet")
  const merged = mergeCloudData(local, drive)
  const { entries, gearItems } = JSON.parse(merged.local.workspaces.default[buildListStorageKey])
  expect(entries).toHaveLength(2)
  expect(gearItems).toHaveLength(2)
  for (const [path, name] of [
    ["stonesplitStrength", "Browser helmet"],
    ["bellstrikeUmbra", "Drive helmet"],
  ]) {
    const buildId = JSON.parse(merged.local.workspaces.default[activeBuildByPathStorageKey])[path]
    const build = entries.find((entry: { id: string }) => entry.id === buildId)
    const item = gearItems.find((entry: { id: string }) => entry.id === build.equipped.helmet)
    expect(item.name).toBe(name)
  }

  const repeated = mergeCloudData(merged.local, drive)
  expect(JSON.parse(repeated.local.workspaces.default[buildListStorageKey])).toEqual(
    JSON.parse(merged.local.workspaces.default[buildListStorageKey]),
  )
  expect(JSON.parse(repeated.drive.workspaces.default[activeBuildByPathStorageKey])).toEqual(
    JSON.parse(merged.drive.workspaces.default[activeBuildByPathStorageKey]),
  )
})
