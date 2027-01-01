// @vitest-environment jsdom
import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { GearSetPicker } from "@/features/character/GearSetPicker"
import { weaponSetDefinitions as definitions, availableSetEntriesForTags, type SetSelections } from "@/gear"
import { gameText, t } from "@/i18n"

it("changes pieces only via actions, keeps Deluge comparisons curated and respects locked builds", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const container = document.createElement("div")
  const root = createRoot(container)
  const curated = availableSetEntriesForTags(definitions, ["PanaceaFan", "SoulshadeUmbrella"], "SilkbindDeluge")
  function Picker({ locked = false }) {
    const [selected, onChange] = useState<SetSelections>({ Ivorybloom: 2 })
    return (
      <GearSetPicker
        soloLevel={19}
        pathId="silkbindDeluge"
        label={t("ui.app.weaponSet")}
        definitions={definitions}
        curated={curated}
        selected={selected}
        onChange={onChange}
        locked={locked}
        comparison={locked ? undefined : () => "+1%"}
      />
    )
  }
  const buttons = () => Array.from(container.querySelectorAll<HTMLButtonElement>("[popover] button"))
  const row = (id: string) =>
    Array.from(container.querySelectorAll<HTMLElement>(".gear-set-choice")).find(
      el => el.firstElementChild?.textContent === gameText(definitions[id].name),
    )!
  const click = async (id: string, change: string) =>
    act(async () =>
      Array.from(row(id).querySelectorAll("button"))
        .find(button => button.textContent === change)!
        .click(),
    )
  try {
    await act(async () => root.render(<Picker />))
    const trigger = container.querySelector<HTMLButtonElement>("button[popovertarget]")!
    expect(trigger.getAttribute("popovertarget")).toBe(container.querySelector("[popover]")?.id)
    expect(row("Hawkwing").closest("section")?.textContent).toContain(t("ui.innerWayPicker.experimental"))
    expect(row("RainWhisper").closest("section")?.textContent).toContain(t("ui.innerWayPicker.others"))
    expect(row("SwiftGale").closest("section")?.textContent).toContain(t("ui.innerWayPicker.passiveOnly"))
    expect(row("Ivorybloom").textContent).toContain("+1%")
    expect(row("Hawkwing").textContent).not.toContain("%")
    expect(row("RainWhisper").textContent).not.toContain("%")
    await act(async () => {
      row("SwiftGale").dispatchEvent(new MouseEvent("pointerover", { bubbles: true }))
    })
    const preview = () => container.querySelector('[role="tooltip"]')?.textContent
    expect(preview()).toContain(t("stat.maxPhys") + " +90.6")
    expect(preview()).toContain(t("data.official.gearSetEffects.global.SwiftGale.description"))
    expect(preview()).toContain(t("ui.gearSet.unsupported"))
    await act(async () => {
      row("Hawkwing").dispatchEvent(new MouseEvent("pointerover", { bubbles: true }))
    })
    expect(preview()).toContain(t("stat.affinity"))
    expect(preview()).toContain("%")
    expect(preview()).not.toContain(t("ui.gearSet.unsupported"))
    await act(async () => {
      row("Hawkwing").dispatchEvent(new MouseEvent("pointerout", { bubbles: true }))
    })
    expect(preview()).toBeUndefined()
    await act(async () => row("Hawkwing").click())
    expect(trigger.textContent).toBe(gameText(definitions.Ivorybloom.name) + " (2)")
    await click("RainWhisper", "+2")
    await click("Hawkwing", "+2")
    expect(trigger.textContent).toBe(
      gameText(definitions.Hawkwing.name) + " (2) + " + gameText(definitions.RainWhisper.name) + " (2)",
    )
    await click("Hawkwing", "-2")
    expect(trigger.textContent).toBe(gameText(definitions.RainWhisper.name) + " (2)")
    await click("RainWhisper", "+2")
    expect(trigger.textContent).toBe(gameText(definitions.RainWhisper.name) + " (4)")
    await click("RainWhisper", "-2")
    await click("Ivorybloom", "+4")
    expect(trigger.textContent).toBe(gameText(definitions.Ivorybloom.name) + " (4)")
    await click("Ivorybloom", "-4")
    expect(trigger.textContent).toBe(t("ui.app.none"))
    await act(async () => root.render(<Picker locked />))
    expect(trigger.disabled).toBe(true)
    expect(buttons().every(row => row.disabled)).toBe(true)
    expect(container.textContent).not.toContain("%")
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
