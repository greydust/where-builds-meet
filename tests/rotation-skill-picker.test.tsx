// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { RotationSkillPicker, type SkillPickerGroup } from "@/features/rotations/RotationSkillPicker"

vi.mock("@/i18n", () => ({ t: (key: string) => key }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const groups: SkillPickerGroup[] = [
  {
    label: "Panacea Fan",
    options: [
      { value: "MorningDrizzle", label: "Morning Drizzle (Fan Special)" },
      { value: "CloudburstHealing", label: "Cloudburst Healing (Fan Q)" },
      { value: "CloudburstHealingCancel", label: "Cloudburst Healing [Cancel] (Fan Q [Cancel])" },
      { value: "EndlessCloudCancel", label: "Endless Cloud [Cancel] (Fan QQ [Cancel])" },
    ],
  },
  {
    label: "Action",
    options: [
      { value: "__event:Delay", label: "Action: Delay" },
      { value: "__event:MartialArt", label: "Action: Switch Martial Art" },
    ],
  },
]

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function setSearch(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

it("filters options across tokens and group names, supports keyboard navigation, and selects on Enter", async () => {
  const onSelect = vi.fn<(value: string, trigger: HTMLElement) => void>()
  await act(async () =>
    root.render(
      <RotationSkillPicker
        value="MorningDrizzle"
        groups={groups}
        stepIndex={0}
        ariaLabel="Skill or event"
        onSelect={onSelect}
      >
        <span>Morning Drizzle</span>
      </RotationSkillPicker>,
    ),
  )

  const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')!
  expect(trigger.getAttribute("aria-label")).toContain("Morning Drizzle")
  await act(async () => trigger.click())

  const search = document.body.querySelector<HTMLInputElement>('input[type="search"]')!
  expect(search).not.toBeNull()

  await setSearch(search, "fan cancel")
  const visibleLabels = () =>
    [...document.body.querySelectorAll<HTMLButtonElement>('[role="option"]')].map(option => option.textContent)
  expect(visibleLabels()).toEqual([
    "Cloudburst Healing [Cancel] (Fan Q [Cancel])",
    "Endless Cloud [Cancel] (Fan QQ [Cancel])",
  ])

  await act(async () => search.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })))
  await act(async () => search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))

  expect(onSelect).toHaveBeenCalledExactlyOnceWith("EndlessCloudCancel", trigger)
  expect(document.body.querySelector('[role="listbox"]')).toBeNull()
})

it.each(["Escape", "Tab"])("shows the empty state and returns focus on %s", async key => {
  const onSelect = vi.fn<(value: string, trigger: HTMLElement) => void>()
  await act(async () =>
    root.render(
      <RotationSkillPicker
        value="MorningDrizzle"
        groups={groups}
        stepIndex={0}
        ariaLabel="Skill or event"
        onSelect={onSelect}
      >
        <span>Morning Drizzle</span>
      </RotationSkillPicker>,
    ),
  )

  const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')!
  await act(async () => trigger.click())
  const search = document.body.querySelector<HTMLInputElement>('input[type="search"]')!

  await setSearch(search, "nonexistent skill")
  expect(document.body.querySelectorAll('[role="option"]')).toHaveLength(0)
  expect(document.body.querySelector('[role="listbox"]')?.textContent).toContain("ui.app.noMatchingSkills")

  await act(async () => search.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })))
  expect(document.body.querySelector('[role="listbox"]')).toBeNull()
  expect(onSelect).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(trigger)
})
