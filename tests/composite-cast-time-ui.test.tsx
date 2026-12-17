// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { assert, afterEach, beforeEach, expect, it, vi } from "vitest"

import App from "@/App"
import { calculateEditorTimeline } from "@/calculations/editorTimeline"
import { initializeI18n } from "@/i18n"

import english from "../public/locales/en.json"
import { dpsResolves, resetDpsMock } from "./helpers/dpsStoreMock"

vi.mock("@/stores/dpsStore", async () => {
  const { mockDpsStore } = await import("./helpers/dpsStoreMock")
  return mockDpsStore()
})

let container: HTMLDivElement
let root: Root
globalThis.IS_REACT_ACT_ENVIRONMENT = true
beforeEach(async () => {
  resetDpsMock()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, "", "/")
  vi.useFakeTimers()
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.endsWith("manifest.json") ? { default: "en", locales: ["en"] } : english),
    })),
  )
  await initializeI18n()
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})
/** Finds a button by its visible text, or by its accessible name when it carries only an icon. */
async function click(text: string) {
  const button = [...container.querySelectorAll("button")].find(
    node => node.textContent?.trim() === text || node.getAttribute("aria-label") === text,
  )
  assert(button !== undefined, text)
  await act(async () => button!.click())
}

/**
 * Waits for the rotation editor, which is loaded on demand when its tab is first opened.
 *
 * Its module resolves on the real event loop, which the fake clock these tests run on does not
 * drive, so loading it here is what lets the suspended render finish. Anything that opens the
 * editor has to await this rather than assume the editor is already on screen.
 */
async function openRotationEditor() {
  await click("Rotation Editor")
  await act(async () => {
    await import("@/features/rotations/RotationEditorTab")
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0)
  })
  assert(container.querySelector(".rotation-editor-panel") !== null, "the rotation editor did not finish loading")
}

it("flags saved out-of-order combo stages and disables them in the skill picker", async () => {
  localStorage.setItem("wwm-path-session-v1", "bamboocutWind")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ bamboocutWind: "combo-eligibility" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "combo-eligibility",
        martialArts: ["infernalTwinblades", "mortalRopeDart"],
        rotation: {
          name: "Combo eligibility",
          ping: 0,
          steps: [
            { type: "skill", skill: "InfernalLight2" },
            { type: "skill", skill: "InfernalLight1" },
            { type: "skill", skill: "InfernalLight2" },
          ],
        },
      },
    ]),
  )
  dpsResolves("editorTimeline", async request => ({
    ...calculateEditorTimeline(request.build().timeline),
    fingerprint: "combo-eligibility",
  }))
  await act(async () => root.render(<App />))
  await openRotationEditor()
  await act(async () => vi.advanceTimersByTimeAsync(300))

  const picker = (index: number) =>
    container.querySelector<HTMLButtonElement>(`button.rotation-skill-select[data-rotation-step-index="${index}"]`)!
  expect(container.textContent).toContain("Combo unavailable")
  const warningId = picker(0).getAttribute("aria-describedby")
  expect(document.getElementById(warningId ?? "")?.textContent).toContain("Combo unavailable")
  expect(picker(2).hasAttribute("aria-describedby")).toBe(false)
  await act(async () => picker(0).click())
  const option = document.body.querySelector<HTMLButtonElement>('[role="option"][data-value="InfernalLight2"]')
  expect(option?.disabled).toBe(true)
})

it("edits a walking goal separately from the starting distance and saves Stand Still", async () => {
  localStorage.setItem("wwm-path-session-v1", "stonesplitStrength")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitStrength: "walking" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "walking",
        martialArts: ["snowparting", "phalanxbane"],
        rotation: {
          name: "Walking",
          steps: [
            { type: "skill", skill: "FluteOfTheTides", interruptAt: "FluteOfTheTidesCancel" },
            { type: "skill", skill: "PhalanxbaneHeavyCharged3", moveTo: 8 },
            { type: "skill", skill: "Deflect", moveTo: 1.5 },
            { type: "skill", skill: "DeflectSuccessful" },
            { type: "event", event: "Delay", duration: 0.4, moveTo: 6 },
          ],
        },
      },
    ]),
  )
  dpsResolves("editorTimeline", async request => ({
    ...calculateEditorTimeline(request.build().timeline),
    fingerprint: "walking",
  }))
  await act(async () => root.render(<App />))
  await openRotationEditor()
  await act(async () => vi.advanceTimersByTimeAsync(300))
  const cell = (index: number) =>
    container.querySelector<HTMLElement>(
      `.rotation-table-row[data-rotation-step-index="${index}"] .rotation-distance-value`,
    )!
  const choose = async (index: number, mode: string) => {
    const select = cell(index).querySelector("select")!
    await act(async () => {
      select.value = mode
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }
  expect(cell(0).firstElementChild?.textContent).toBe("1m")
  expect(cell(2).querySelector("select, input")).toBeNull()
  expect(cell(3).querySelector("select, input")).toBeNull()
  expect(cell(4).querySelector("input")?.value).toBe("6")
  expect(cell(0).querySelector("input")).toBeNull()
  await choose(0, "move")
  const input = cell(0).querySelector("input")!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "2.75")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  await choose(1, "stand")
  expect(cell(1).querySelector("input")).toBeNull()
  await click("Save")
  const entries = JSON.parse(localStorage.getItem("wwm-rotation-list-session-v1")!)
  expect(entries.find((entry: { id: string }) => entry.id === "walking").rotation.steps).toMatchObject([
    { skill: "FluteOfTheTides", interruptAt: "FluteOfTheTidesCancel", moveTo: 2.75 },
    { skill: "PhalanxbaneHeavyCharged3", moveTo: null },
    { skill: "Deflect", moveTo: 1.5 },
    { skill: "DeflectSuccessful" },
    { event: "Delay", duration: 0.4, moveTo: 6 },
  ])
})

it("shows separate cast times for a saved Crisscross chain and exposes Sweep All timings", async () => {
  localStorage.setItem("wwm-dev-mode-v1", "true")
  localStorage.setItem("wwm-path-session-v1", "bellstrikeUmbra")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ bellstrikeUmbra: "composite-timing" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "composite-timing",
        martialArts: ["strategicSword", "heavenquakerSpear"],
        rotation: {
          name: "Composite timing",
          ping: 0,
          start: { step: 0 },
          steps: [
            { type: "skill", skill: "InnerBalanceStrikeIII2" },
            { type: "skill", skill: "SweepAll" },
            { type: "skill", skill: "InnerBalanceStrikeIII1" },
            { type: "skill", skill: "SweepAllFull" },
          ],
        },
      },
    ]),
  )
  dpsResolves("editorTimeline", async request => ({
    ...calculateEditorTimeline(request.build().timeline),
    fingerprint: "composite-timing",
  }))
  await act(async () => root.render(<App />))
  await openRotationEditor()
  await act(async () => vi.advanceTimersByTimeAsync(300))
  const rows = [...container.querySelectorAll(".rotation-table-row[data-rotation-step-index]")]
  for (const [index, duration] of [
    [0, "1.06s"],
    [1, "0.21s"],
    [2, "0.3s"],
    [3, "1.4s"],
    [4, "1.7s"],
  ] as const) {
    const row = rows.find(node => node.getAttribute("data-rotation-step-index") === String(index))!
    expect(row).toBeDefined()
    const cell = row.querySelector('[data-mobile-label="Cast Time"]')!
    expect(cell.textContent).toBe(duration)
    expect(cell.querySelector("input")).toBeNull()
  }
  expect(rows[1].textContent).toContain("Crisscross - Inner Balance Strike III")
  const sweep = rows[4].querySelector<HTMLSelectElement>(".rotation-interrupt-select")!
  expect([...sweep.options].map(option => option.value)).toEqual(["", "SweepAllFirstHit", "SweepAllSecondHit"])
  expect(sweep.value).toBe("")
})

it("offers old skill names next to their base skills and saves the configured casts", async () => {
  localStorage.setItem("wwm-dev-mode-v1", "true")
  localStorage.setItem("wwm-path-session-v1", "bamboocutWind")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ bamboocutWind: "skill-aliases" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "skill-aliases",
        martialArts: ["infernalTwinblades", "mortalRopeDart"],
        rotation: {
          name: "Skill aliases",
          ping: 0,
          steps: [
            { type: "skill", skill: "Deflect" },
            { type: "skill", skill: "Flamelash" },
          ],
        },
      },
    ]),
  )
  dpsResolves("editorTimeline", async request => ({
    ...calculateEditorTimeline(request.build().timeline),
    fingerprint: "skill-aliases",
  }))
  await act(async () => root.render(<App />))
  await openRotationEditor()
  await act(async () => vi.advanceTimersByTimeAsync(300))

  const chooseAlias = async (index: number, baseId: string, aliasId: string, label: string) => {
    const picker = container.querySelector<HTMLButtonElement>(
      `button.rotation-skill-select[data-rotation-step-index="${index}"]`,
    )!
    await act(async () => picker.click())
    const base = document.querySelector<HTMLElement>(`[role="option"][data-value="${baseId}"]`)!
    const alias = document.querySelector<HTMLButtonElement>(`[role="option"][data-value="__alias:${aliasId}"]`)!
    expect(base.nextElementSibling).toBe(alias)
    expect(alias.textContent).toContain(label)
    await act(async () => alias.click())
    await act(async () => vi.advanceTimersByTimeAsync(300))
    expect(picker.textContent).not.toContain(label)
  }
  await chooseAlias(0, "DrunkenPoet", "DrunkenPoet1Hit", "Drunken Poet 1 Hit")
  await chooseAlias(1, "InfernalLight1", "InfernalLight1Rodent", "Light Attack 1 [Rodent]")

  await click("Save")
  const entries = JSON.parse(localStorage.getItem("wwm-rotation-list-session-v1")!)
  expect(entries.find((entry: { id: string }) => entry.id === "skill-aliases").rotation.steps).toEqual([
    { type: "skill", skill: "DrunkenPoet", interruptAt: "DrunkenPoet1Hit" },
    { type: "skill", skill: "InfernalLight1", interruptAt: "InfernalLight1Rodent" },
  ])
})

it("clamps Defense to 0.2 seconds in the editor and saves the corrected value", async () => {
  localStorage.setItem("wwm-path-session-v1", "stonesplitMight")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitMight: "defense-minimum" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "defense-minimum",
        martialArts: ["thundercry", "stormbreaker"],
        rotation: { name: "Defense minimum", ping: 0, steps: [{ type: "skill", skill: "Defense", duration: 0.1 }] },
      },
    ]),
  )
  dpsResolves("editorTimeline", async request => ({
    ...calculateEditorTimeline(request.build().timeline),
    fingerprint: "defense-minimum",
  }))
  await act(async () => root.render(<App />))
  await openRotationEditor()
  await act(async () => vi.advanceTimersByTimeAsync(300))

  const input = container.querySelector<HTMLInputElement>('[data-rotation-step-index="0"] input.rotation-event-time')!
  expect(input.min).toBe("0.2")
  expect(input.value).toBe("0.2")
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(input, "0.05")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  expect(input.getAttribute("aria-invalid")).toBe("true")
  await act(async () => input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
  expect(input.value).toBe("0.2")
  expect(input.getAttribute("aria-invalid")).toBeNull()
  await click("Save")
  const entries = JSON.parse(localStorage.getItem("wwm-rotation-list-session-v1")!)
  expect(entries.find((entry: { id: string }) => entry.id === "defense-minimum").rotation.steps).toEqual([
    { type: "skill", skill: "Defense", duration: 0.2 },
  ])
})

it("selects Scarlet Spin's described full duration from a shorter hold", async () => {
  localStorage.setItem("wwm-dev-mode-v1", "true")
  localStorage.setItem("wwm-path-session-v1", "bamboocutDust")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ bamboocutDust: "scarlet-timing" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "scarlet-timing",
        martialArts: ["everspring", "unfettered"],
        rotation: { name: "Scarlet timing", ping: 0, steps: [{ type: "skill", skill: "ScarletSpin", duration: 4 }] },
      },
    ]),
  )
  dpsResolves("editorTimeline", async request => ({
    ...calculateEditorTimeline(request.build().timeline),
    fingerprint: "scarlet-timing",
  }))

  await act(async () => root.render(<App />))
  await openRotationEditor()
  await act(async () => vi.advanceTimersByTimeAsync(300))

  const row = '.rotation-table-row[data-rotation-step-index="0"]'
  const select = container.querySelector<HTMLSelectElement>(`${row} .rotation-interrupt-select`)!
  const castTime = () =>
    Number.parseFloat(container.querySelector(`${row} [data-mobile-label="Cast Time"]`)!.textContent!)
  const earlier = castTime()
  const full = [...select.options].find(option => option.textContent?.includes("14 throws"))!
  expect(full.textContent).toContain("12s")
  await act(async () => {
    select.value = full.value
    select.dispatchEvent(new Event("change", { bubbles: true }))
    await vi.advanceTimersByTimeAsync(300)
  })
  expect(castTime()).toBeGreaterThan(earlier)
  expect(container.querySelector(`${row}[data-invalid-interrupt]`)).toBeNull()
})
