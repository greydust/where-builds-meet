// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import App from "@/App"
import { rotationBundleFingerprint } from "@/calculations/calculationFingerprint"
import { calculateEditorTimeline } from "@/calculations/editorTimeline"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { initializeI18n } from "@/i18n"

import english from "../public/locales/en.json"
import { dpsDispatches, dpsHeldKeys, dpsRequests, dpsResolves, resetDpsMock } from "./helpers/dpsStoreMock"
import { openRotationEditorTab } from "./helpers/rotationEditorTab"

/**
 * A path with several rotations, so this fails if the editor calculates rotations the
 * user has not asked for. Only the active one is needed on first render; the rest are
 * calculated when selected.
 */
const rotations = [
  "dummy-1-min",
  "dummy-1-min-wts",
  "dummy-1-min-wts-team",
  "dummy-infinite-vitality-1-min",
  "dummy-smolder-poet-1-min",
]

vi.mock("@/stores/dpsStore", async () => {
  const { mockDpsStore } = await import("./helpers/dpsStoreMock")
  return mockDpsStore()
})

dpsResolves("editorTimeline", async request => {
  const bundle = request.build()
  return {
    rotation: bundle.timeline.rotation,
    timeline: calculateEditorTimeline(bundle.timeline).timeline,
    fingerprint: rotationBundleFingerprint(bundle),
  }
})

/**
 * A baseline that never arrives leaves the editor showing a calculation that has not
 * finished, which is the state the toolbar's placeholder exists for.
 */
let baselinePending = false
let compactBaseline = false
dpsResolves("baseline", async request => {
  if (baselinePending) return new Promise(() => {})
  const baseline = calculateRotationBaseline(request.build(), true)
  return compactBaseline ? { ...baseline, compactedInnerWayResults: true } : baseline
})

/**
 * Comparisons only need to resolve for the batch to publish; their numbers are not what
 * this test measures, and calculating every variant for real would dominate the runtime.
 */
const emptyMetrics = () => ({
  totalDamage: 1,
  dps: 1,
  unscaledTotalDamage: 1,
  unscaledDps: 1,
  totalHealing: 0,
  hps: 0,
  breakdown: { skills: [], casts: [], categories: [], damageTypes: [] },
  statPriority: [],
  attunementPriority: [],
  innerWayPriority: [],
  setupComparisons: {},
})
dpsResolves("comparisons", async () => ({ metrics: emptyMetrics() as never }))

let container: HTMLDivElement
let root: Root
globalThis.IS_REACT_ACT_ENVIRONMENT = true

beforeEach(async () => {
  resetDpsMock()
  baselinePending = false
  compactBaseline = false
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, "", "/")
  localStorage.setItem("wwm-path-session-v1", "stonesplitStrength")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitStrength: "dummy-1-min-wts" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify(
      rotations.map(id => ({
        id,
        martialArts: ["stonecleaverHalberd", "stonecleaverGlaive"],
        rotation: {
          name: id,
          eventTimeReference: "battleStart",
          start: { step: 0, action: 0 },
          steps: [{ type: "skill", skill: "MountainCleaver" }],
        },
      })),
    ),
  )
  vi.useFakeTimers()
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.endsWith("manifest.json") ? { default: "en", locales: ["en"] } : english),
      text: async () => "{}",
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
})

async function settle() {
  await Array.from({ length: 25 }).reduce(
    (previous: Promise<unknown>) => previous.then(() => act(async () => vi.advanceTimersByTimeAsync(400))),
    Promise.resolve(),
  )
}

/**
 * Rotation names a baseline was actually built for. A graduation preset is a separate kind
 * of request now, so asking for baselines already excludes them.
 */
function calculatedRotations() {
  return dpsRequests("baseline").map(request => (request.build().timeline.rotation.name as string).trim())
}

async function click(text: string) {
  const button = [...container.querySelectorAll("button")].find(
    node => node.textContent?.trim() === text || node.getAttribute("aria-label") === text,
  )
  expect(button).toBeDefined()
  await act(async () => button!.click())
}

/** Display names in the rotation list, and which one is active. */
function listedRotations() {
  const items = [...container.querySelectorAll<HTMLElement>(".rotation-list-item")]
  return items.map(item => ({
    name: item.querySelector(".rotation-select-button")?.textContent?.trim() ?? "",
    active: item.classList.contains("active"),
  }))
}

it("locks conflicting branches and their cancel shortcuts across the editor until the last cast changes", async () => {
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "branch-test",
        rotation: {
          name: "Branch test",
          steps: [
            { type: "skill", skill: "Deflect" },
            { type: "skill", skill: "DragonsBreathSmolder2" },
            { type: "skill", skill: "Deflect" },
          ],
        },
      },
    ]),
  )
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitStrength: "branch-test" }))
  await act(async () => root.render(<App />))
  await settle()
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()
  const toggle = async (index: number) => {
    const picker = container.querySelector<HTMLButtonElement>(
      `button.rotation-skill-select[data-rotation-step-index="${index}"]`,
    )!
    await act(async () => picker.click())
  }
  const option = (id: string) => document.querySelector<HTMLButtonElement>(`[role="option"][data-value="${id}"]`)!
  await toggle(0)
  expect(option("DragonsBreath").disabled).toBe(true)
  expect(option("__alias:DragonsBreath1").disabled).toBe(true)
  expect(option("__alias:DragonsBreathSmolder1").disabled).toBe(false)
  await toggle(0)
  await toggle(1)
  expect(option("DragonsBreath").disabled).toBe(false)
  await act(async () => option("DragonsBreath").click())
  await settle()
  await toggle(2)
  expect(option("DragonsBreathSmolder").disabled).toBe(true)
  expect(option("DragonsBreath").disabled).toBe(false)
})

it("marks an ineligible interrupt and orders legal follow-ups before disabled skills", async () => {
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "interrupt-test",
        rotation: {
          name: "Interrupt test",
          steps: [
            { type: "skill", skill: "FluteOfTheTides" },
            { type: "skill", skill: "SoaringSpin2" },
          ],
        },
      },
    ]),
  )
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitStrength: "interrupt-test" }))
  await act(async () => root.render(<App />))
  await settle()
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  expect(
    container.querySelector('[data-rotation-step-index="1"] .rotation-interrupt-select option[value="0"]')?.textContent,
  ).toBe("0s · dodge")

  const change = async (selector: string, value: string) => {
    const previews = dpsRequests("editorTimeline").length
    const select = container.querySelector<HTMLSelectElement>(selector)
    expect(select).not.toBeNull()
    await act(async () => {
      select!.value = value
      select!.dispatchEvent(new Event("change", { bubbles: true }))
    })
    await act(async () => vi.advanceTimersByTimeAsync(50))
    expect(dpsRequests("editorTimeline")).toHaveLength(previews)
    await settle()
  }
  const firstRow = '.rotation-table-row[data-rotation-step-index="0"]'
  const timing = `${firstRow} .rotation-interrupt-select`
  const nextSkill = 'button.rotation-skill-select[data-rotation-step-index="1"]'
  const toggleNextSkill = async () => {
    const picker = container.querySelector<HTMLButtonElement>(nextSkill)
    expect(picker).not.toBeNull()
    await act(async () => picker!.click())
  }
  const availableOptions = () => [...document.querySelectorAll<HTMLButtonElement>('[role="option"][data-value]')]
  const castTimeLabel = () =>
    container.querySelector(`${firstRow} [data-mobile-label="Cast Time"]`)?.textContent?.trim()
  const fullCastTime = castTimeLabel()
  const baselineCount = dpsRequests("baseline").length
  await change(timing, "FluteOfTheTidesCancel")

  expect(castTimeLabel()).toMatch(/^0\.8/)
  expect(castTimeLabel()).not.toBe(fullCastTime)
  expect(container.querySelector(`${timing} option:checked`)?.textContent).toContain("Startup")
  await toggleNextSkill()
  const options = availableOptions()
  const equal = options.find(option => option.dataset.value === "SoaringSpin2")!
  const higher = options.find(option => option.dataset.value === "Deflect")!
  const ghostly = options.find(option => option.dataset.value === "GhostlyStepsUmbra")!
  expect(equal.disabled).toBe(true)
  expect(higher.disabled).toBe(false)
  expect(ghostly.disabled).toBe(true)
  expect(options.indexOf(higher)).toBeLessThan(options.indexOf(equal))
  expect(options.indexOf(higher)).toBeLessThan(options.indexOf(ghostly))
  expect(container.querySelector('[data-rotation-step-index="0"][data-invalid-interrupt]')).not.toBeNull()
  expect(container.querySelector(".rotation-interrupt-error")?.textContent).toContain("Invalid rotation")
  expect(dpsRequests("baseline").length).toBeGreaterThan(baselineCount)
  expect(container.querySelector(".rotation-results-rate")?.textContent).toContain("DPS")

  await act(async () => higher.click())
  await settle()
  expect(container.querySelector("[data-invalid-interrupt]")).toBeNull()
  expect(container.querySelector(".rotation-interrupt-error")).toBeNull()
  expect(container.querySelector('[data-rotation-step-index="1"] .rotation-interrupt-select')).toBeNull()
  expect(container.querySelector('[data-rotation-step-index="1"] .rotation-hit-modifier')).toBeNull()

  await change(timing, "")
  expect(castTimeLabel()).toBe(fullCastTime)
  await toggleNextSkill()
  expect(availableOptions().find(option => option.dataset.value === "SoaringSpin2")?.disabled).toBe(false)
  await toggleNextSkill()
  await change(`${firstRow} .rotation-hit-modifier`, "affinity")
  expect(container.querySelector<HTMLSelectElement>(`${firstRow} .rotation-hit-modifier`)?.value).toBe("affinity")
  await change(`${firstRow} .rotation-hit-modifier`, "miss")
  expect(container.querySelector(`${firstRow} .rotation-hit-modifier option:checked`)?.textContent).toBe("Force Miss")
})

it("shows only applicable modifier labels as plain text in a default rotation", async () => {
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitStrength: "mixed-dummy-1-min" }))
  await act(async () => root.render(<App />))
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  const rows = [...container.querySelectorAll(".rotation-table-row")]
  const modifiersFor = (skill: string) =>
    rows
      .find(row => row.querySelector(".rotation-skill-name")?.textContent?.includes(skill))
      ?.querySelector(".rotation-step-modifiers")
  expect(modifiersFor("Deflect")?.textContent).toBe("")
  expect(modifiersFor("Legion Summon")?.textContent).toBe("Full cast")
  expect(modifiersFor("Flute of the Tide")?.textContent).toBe("0.8s · StartupDefault")
  expect(modifiersFor("Drunken Poet")?.textContent).toBe("0s · Instant Drink")
  expect(container.querySelector(".rotation-step-modifiers select")).toBeNull()
})

it("offers Realmplay as a selectable follow-up at Reveldrift's recast marker", async () => {
  localStorage.setItem("wwm-path-session-v1", "bamboocutDraught")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ bamboocutDraught: "recast" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "recast",
        martialArts: ["skystrikeGauntlets", "rivenTwinblades"],
        rotation: {
          name: "Twinblade recast",
          steps: [
            { type: "skill", skill: "Reveldrift" },
            { type: "skill", skill: "HeroesBlood" },
          ],
        },
      },
    ]),
  )
  await act(async () => root.render(<App />))
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  const toggleFollowUpPicker = () =>
    act(async () =>
      container.querySelector<HTMLButtonElement>('button.rotation-skill-select[data-rotation-step-index="1"]')!.click(),
    )
  const realmplayOption = () => document.querySelector<HTMLButtonElement>('[role="option"][data-value="Realmplay"]')!
  await toggleFollowUpPicker()
  expect(realmplayOption().disabled).toBe(true)
  await toggleFollowUpPicker()

  const timing = container.querySelector<HTMLSelectElement>(
    '[data-rotation-step-index="0"] .rotation-interrupt-select',
  )!
  await act(async () => {
    timing.value = "0.63"
    timing.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await settle()
  expect(timing.selectedOptions[0].textContent).toBe("0.67s · Realmplay")
  await toggleFollowUpPicker()
  expect(realmplayOption().disabled).toBe(false)
  await act(async () => realmplayOption().click())
  await settle()
  expect(container.querySelector("[data-invalid-interrupt]")).toBeNull()
})

it.each([
  { skill: "SnowpartingQ", interruptAt: 0.526 },
  { skill: "PhalanxbaneHeavyCharged3", interruptAt: 0.642618515 },
  { skill: "DragonsBreath", interruptAt: "DragonsBreath1" },
])("disables Mo QQ after a $skill interrupt and allows it after a full cast", async first => {
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitStrength: "weapon-interrupt" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "weapon-interrupt",
        martialArts: ["snowparting", "phalanxbane"],
        rotation: {
          name: "Weapon interrupt",
          steps: [
            { type: "skill", ...first },
            { type: "skill", skill: "PhalanxbaneQ" },
          ],
        },
      },
    ]),
  )
  await act(async () => root.render(<App />))
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  const source = '.rotation-table-row[data-rotation-step-index="0"]'
  const togglePick = async () => {
    const button = container.querySelector<HTMLButtonElement>(
      'button.rotation-skill-select[data-rotation-step-index="1"]',
    )!
    await act(async () => button.click())
  }
  const option = (id: string) => document.querySelector<HTMLButtonElement>(`[role="option"][data-value="${id}"]`)!
  expect(container.querySelector(`${source}[data-invalid-interrupt]`)).not.toBeNull()
  await togglePick()
  expect(option("PhalanxbaneQ").disabled).toBe(true)
  expect(option("Deflect").disabled).toBe(false)
  await togglePick()

  const timing = container.querySelector<HTMLSelectElement>(`${source} .rotation-interrupt-select`)!
  await act(async () => {
    timing.value = ""
    timing.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await settle()
  expect(container.querySelector(`${source}[data-invalid-interrupt]`)).toBeNull()
  await togglePick()
  expect(option("PhalanxbaneQ").disabled).toBe(false)
})

it("offers the one-hit Avalanche route with its millisecond timing in the editor", async () => {
  localStorage.setItem("wwm-path-session-v1", "stonesplitMight")
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ stonesplitMight: "avalanche-timing" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "avalanche-timing",
        martialArts: ["thundercry", "stormbreaker"],
        rotation: {
          name: "Avalanche timing",
          ping: 0,
          steps: [
            { type: "skill", skill: "Avalanche" },
            { type: "skill", skill: "Deflect" },
          ],
        },
      },
    ]),
  )
  await act(async () => root.render(<App />))
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  const row = '.rotation-table-row[data-rotation-step-index="0"]'
  const timing = container.querySelector<HTMLSelectElement>(`${row} .rotation-interrupt-select`)!
  const oneHit = [...timing.options].find(option => option.value === "Avalanche1")!
  expect(oneHit).toBeDefined()
  expect(oneHit.textContent).toBe("Hit 1")
  await act(async () => {
    timing.value = oneHit.value
    timing.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await settle()
  expect(container.querySelector(`${row} .rotation-interrupt-select option:checked`)?.textContent).toBe(
    "2.318s · Hit 1",
  )
  expect(container.querySelector(`${row} [data-mobile-label="Cast Time"]`)?.textContent).toBe("2.32s")
})

it.each([
  {
    path: "silkbindDeluge",
    martialArts: ["panaceaFan", "soulshadeUmbrella"],
    steps: [
      { type: "skill", skill: "CloudburstHealing", hitModifier: "affinity" },
      { type: "skill", skill: "MorningDrizzle" },
    ],
    choices: ["", "critical", "miss"],
  },
  {
    path: "bamboocutWind",
    martialArts: ["infernalTwinblades", "mortalRopeDart"],
    steps: [{ type: "skill", skill: "InfernalLight1", interruptAt: "InfernalLight1Rodent" }],
    choices: ["", "affinity", "critical", "miss"],
  },
] as const)("offers the supported outcomes for $path rotation rows", async ({ path, martialArts, steps, choices }) => {
  localStorage.setItem("wwm-path-session-v1", path)
  localStorage.setItem("wwm-active-rotation-by-path-v1", JSON.stringify({ [path]: "outcome-options" }))
  localStorage.setItem(
    "wwm-rotation-list-session-v1",
    JSON.stringify([
      {
        id: "outcome-options",
        martialArts,
        rotation: { name: "Outcome options", steps: [...steps, { type: "skill", skill: "Deflect" }] },
      },
    ]),
  )
  await act(async () => root.render(<App />))
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  const selectors = [...container.querySelectorAll<HTMLSelectElement>(".rotation-hit-modifier")]
  expect(selectors.map(select => [...select.options].map(option => option.value))).toEqual(steps.map(() => choices))
  expect(selectors[0]?.value).toBe("")
})

it("resolves only the active rotation before the editor is opened", async () => {
  await act(async () => root.render(<App />))
  await settle()

  expect(container.querySelector(".rotation-editor-panel")).toBeNull()
  // Only the active rotation, which every surface shows. The editor is what needs the rest, and
  // it is not on screen yet.
  expect(calculatedRotations()).toHaveLength(1)
})

it("does not calculate every rotation when the editor is opened", async () => {
  await act(async () => root.render(<App />))
  await settle()
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  // Stored entries merge with the path's bundled presets, so the list is longer than what
  // this test stores. Only the active rotation and the one being edited are ever needed;
  // the rest are calculated when selected.
  const listed = listedRotations()
  expect(listed.length).toBeGreaterThanOrEqual(rotations.length)
  const calculated = new Set(calculatedRotations())
  expect(
    calculated.size,
    `expected at most the active and edited rotations, got ${[...calculated].join(", ")}`,
  ).toBeLessThanOrEqual(2)
  expect(calculated.size).toBeLessThan(listed.length)
})

it("rebuilds the editor timeline when the published baseline merged hits", async () => {
  compactBaseline = true
  await act(async () => root.render(<App />))
  await settle()
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  expect(dpsDispatches("editorTimeline")).toHaveLength(1)
})

it("shares the ready baseline but requests a new timeline for a different rotation", async () => {
  await act(async () => root.render(<App />))
  await settle()
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  expect(dpsDispatches("editorTimeline")).toHaveLength(0)
  expect(dpsDispatches("baseline")).toHaveLength(1)
  await settle()
  const before = calculatedRotations()

  const idleName = listedRotations().find(entry => !entry.active)?.name ?? ""
  const target = [...container.querySelectorAll<HTMLButtonElement>(".rotation-select-button")].find(
    button => button.textContent?.trim() === idleName,
  )
  expect(target).toBeDefined()
  await act(async () => target!.click())
  expect(dpsRequests("editorTimeline").at(-1)?.build().timeline.rotation.name).toBe(idleName)
  await settle()

  const after = calculatedRotations()
  expect(after.length).toBeGreaterThan(before.length)
  expect(after).toContain(idleName)
})

it("forgets a path's cached calculations when another path is selected", async () => {
  await act(async () => root.render(<App />))
  await settle()
  const firstPath = dpsHeldKeys()
  expect(firstPath.length).toBeGreaterThan(0)

  const otherPath = container.querySelector<HTMLButtonElement>('.path-menu button[aria-pressed="false"]:enabled')
  expect(otherPath).not.toBeNull()
  await act(async () => otherPath!.click())
  await settle()

  const retained = firstPath.filter(key => dpsHeldKeys().includes(key))
  expect(retained, `still holding ${retained.length} calculations from the previous path`).toEqual([])
})

/** The results row of the rotation toolbar, as its rendered text. */
function rotationResults() {
  return container.querySelector(".rotation-results")?.textContent ?? ""
}

it("reports a pending calculation instead of a zeroed result", async () => {
  baselinePending = true
  await act(async () => root.render(<App />))
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()
  expect(dpsDispatches("baseline")).toHaveLength(1)
  expect(dpsDispatches("editorTimeline")).toHaveLength(0)

  const results = rotationResults()
  expect(results).toContain("Recalculating")
  expect(results).not.toMatch(/0\.00/)
  expect(container.querySelector(".rotation-results [data-calculation-status]")).not.toBeNull()
})

it("shows the calculated result once it arrives", async () => {
  await act(async () => root.render(<App />))
  await openRotationEditorTab(container, () => click("Rotation Editor"))
  await settle()

  const results = rotationResults()
  expect(results).toContain("DPS")
  expect(results).not.toContain("Recalculating")
  expect(container.querySelector(".rotation-results [data-calculation-status]")).toBeNull()
})
