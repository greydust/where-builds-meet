// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi, type Mock } from "vitest"

import App from "@/App"
import { developmentModeStorageKey } from "@/application/persistence/keys"
import { initializeI18n } from "@/i18n"
import { useGearStore } from "@/stores/gearStore"
import { useLoadoutStore } from "@/stores/loadoutStore"

import english from "../public/locales/en.json"

vi.mock("@/stores/dpsStore", async () => {
  const { mockDpsStore } = await import("./helpers/dpsStoreMock")
  return mockDpsStore()
})

async function reviewUidImport(
  container: HTMLElement,
  button: (label: string) => HTMLButtonElement,
  uid: string,
  lookup: Mock<(token?: string) => Promise<Response>>,
  isPublic: boolean,
) {
  await act(async () => button(english["ui.uidImport.title"]).click())
  const dialog = container.querySelector<HTMLDialogElement>(`[aria-label="${english["ui.uidImport.title"]}"]`)!
  const input = dialog.querySelector("input")!
  const enter = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
  await enter(uid)
  const submit = button(english["ui.uidImport.lookUp"])
  if (isPublic) {
    await act(async () => submit.click())
    return
  }
  const confirmSaved = async () => {
    const checkbox = dialog.querySelector<HTMLInputElement>('input[type="checkbox"]')!
    expect(checkbox.checked).toBe(false)
    expect(submit.disabled).toBe(true)
    await act(async () => checkbox.click())
    expect(submit.disabled).toBe(false)
  }
  vi.useFakeTimers()
  try {
    await act(async () => submit.click())
    expect(dialog.querySelector('[role="alert"]')?.textContent).toBe(english["ui.uidImport.retryLater"])
    expect(submit.disabled).toBe(true)
    expect(lookup).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTimeAsync(1_000))
    expect(submit.disabled).toBe(false)
    const send = () => act(async () => submit.click())
    await send()
    expect(dialog.textContent).toContain("WBM111111111111")
    const writeText = vi
      .fn<Clipboard["writeText"]>()
      .mockRejectedValueOnce(new Error("blocked"))
      .mockResolvedValue(undefined)
    vi.stubGlobal("navigator", Object.create(navigator, { clipboard: { value: { writeText } } }))
    const copy = [...dialog.querySelectorAll("button")].find(item => item.textContent === english["ui.app.copy"])!
    await act(async () => copy.click())
    expect(dialog.textContent).toContain(english["ui.app.manualCopyInstruction"])
    await act(async () => copy.click())
    expect(writeText).toHaveBeenLastCalledWith("WBM111111111111")
    expect(copy.textContent).toBe(english["ui.app.copied"])
    expect(submit.disabled).toBe(true)
    await act(async () => dialog.querySelector("form")!.requestSubmit())
    expect(lookup).toHaveBeenCalledTimes(2)
    expect(dialog.textContent).not.toContain("private")
    await enter("123")
    expect(dialog.querySelector("strong")).toBeNull()
    expect(submit.textContent).toBe(english["ui.uidImport.lookUp"])
    await enter(uid)
    await send()
    await act(async () => vi.advanceTimersByTimeAsync(600_000))
    expect(dialog.textContent).toContain(english["ui.uidImport.expired"])
    expect(dialog.querySelector("strong")).toBeNull()
    await send()
    await confirmSaved()
    await send()
    expect(dialog.textContent).toContain(english["ui.uidImport.replaced"])
    expect(dialog.textContent).toContain("WBM444444444444")
    await confirmSaved()
    await send()
    expect(dialog.textContent).toContain(english["ui.uidImport.mismatch"])
    expect(submit.disabled).toBe(false)
  } finally {
    vi.useRealTimers()
  }
  await act(async () => submit.click())
}

it.each([
  { source: "dashboard", tokens: [], grant: null },
  { source: "public", tokens: [undefined], grant: null },
  {
    source: "uid",
    tokens: [undefined, undefined, undefined, undefined, "private3", "private4", "private4"],
    grant: "privateGrant",
  },
])("activates a $source import on the explicitly selected Mixed path", async ({ source, tokens, grant }) => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem(developmentModeStorageKey, "true")
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const uid = "1234567890"
  const challenge = (digit: string) =>
    Response.json(
      { error: "verification_required", code: "WBM" + digit.repeat(12), challenge: "private" + digit },
      { status: 401 },
    )
  const loadout = {
    uid,
    playerName: "River Moon",
    region: "EU",
    gear: [],
    combatPlan: { mainMartialArt: 20501, secondaryMartialArt: 20701, innerWaySlots: [1, 81, 4, 0] },
  }
  const lookup = vi.fn<(token?: string) => Promise<Response>>()
  if (source === "public") lookup.mockResolvedValueOnce(Response.json(loadout))
  lookup
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "1" } }))
    .mockResolvedValueOnce(challenge("1"))
    .mockResolvedValueOnce(challenge("2"))
    .mockResolvedValueOnce(challenge("3"))
    .mockResolvedValueOnce(challenge("4"))
    .mockResolvedValueOnce(Response.json({ error: "profile_mismatch" }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ verificationToken: "privateGrant", ...loadout }))
  vi.stubGlobal("fetch", async (url: URL | string, options?: RequestInit) =>
    url instanceof URL && url.pathname === `/v1/loadouts/${uid}`
      ? lookup(new Headers(options?.headers).get("X-WBM-Verification") ?? undefined)
      : Response.json(english),
  )
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  await initializeI18n()
  await import("@/features/build/BuildTab")
  await import("@/officialGearImport")
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  const button = (label: string) =>
    [...container.querySelectorAll("button")].find(button => button.textContent === label)!
  try {
    await act(async () => root.render(<App />))
    await act(async () => button(english["ui.app.build"]).click())
    const initialBuildCount = useGearStore.getState().buildState.entries.length
    if (source !== "dashboard") {
      await reviewUidImport(container, button, uid, lookup, source === "public")
    } else {
      await act(async () => button(english["ui.buildTab.importFromOfficial"]).click())
      const textarea = container.querySelector(".official-import-dialog textarea")!
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
          textarea,
          JSON.stringify({
            source: "wwm-dashboard",
            v: 2,
            roleInfo: { roleName: "Mixed Review", kongfuMain: 20501, kongfuSub: 20701, wearEquipsDetailed: {} },
          }),
        )
        textarea.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await act(async () => button(english["ui.buildTab.importGear"]).click())
    }
    expect(lookup.mock.calls.map(([token]) => token)).toEqual(tokens)
    expect(localStorage.getItem("wbm.uidVerification." + uid)).toBe(grant)
    expect(container.querySelector(`dialog[open][aria-label="${english["ui.uidImport.title"]}"]`)).toBeNull()
    const review = container.querySelector<HTMLDialogElement>(
      `[aria-label="${english["ui.buildTab.officialImportPreview"]}"]`,
    )!
    expect(review.open).toBe(true)
    expect(review.textContent?.includes(english["ui.uidImport.restore"])).toBe(source === "uid")
    expect(review.textContent).not.toContain("private")
    expect(useGearStore.getState().buildState.entries).toHaveLength(initialBuildCount)
    const destination = review.querySelector<HTMLSelectElement>("label select")!
    await act(async () => {
      destination.value = "mixed"
      destination.dispatchEvent(new Event("change", { bubbles: true }))
      review.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click()
    })
    await act(async () => review.querySelector<HTMLButtonElement>(".dialog-actions button:last-child")!.click())
    const state = useGearStore.getState()
    const importedName = source !== "dashboard" ? "River Moon Import" : "Mixed Review Import"
    const imported = state.buildState.entries.find(entry => entry.name === importedName)!
    expect(imported).toBeDefined()
    expect(useLoadoutStore.getState().pathId).toBe("mixed")
    expect(useLoadoutStore.getState().settings.weapons).toEqual(["infernalTwinblades", "mortalRopeDart"])
    expect(state.activeBuildIdsByPath.mixed).toBe(imported.id)
    expect(state.buildState.activeBuildId).toBe(imported.id)
    expect(review.open).toBe(false)
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})
