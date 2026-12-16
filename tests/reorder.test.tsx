// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { reorderVisible } from "@/reorder"
import { ReorderList, ReorderRow } from "@/ReorderList"

it("keeps hidden rows and presets in place and preserves item references", () => {
  const all = ["a", "hidden", "b", "preset", "c"].map(id => ({ id }))
  const ids = ["a", "b", "c"]
  const next = reorderVisible(all, ids, "a", "c")
  expect(next.map(row => row.id)).toEqual(["b", "hidden", "c", "preset", "a"])
  expect(next[4]).toBe(all[0])
  expect(reorderVisible(all, ids, "a", "preset")).toBe(all)
})

const rows = [{ id: "a" }, { id: "b" }, { id: "preset", isDefault: true }]
it.each(["touch", "keyboard", "mouse", "grid"])("moves a row by %s", async mode => {
  const dx = mode === "mouse" ? 0 : 100
  const dy = mode === "grid" || mode === "mouse" ? 60 : 0
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement("div")
  document.body.appendChild(host)
  const root = createRoot(host)
  const move = vi.fn<(ids: string[], from: string, to: string) => void>()
  const ids = ["a", "b"]
  try {
    await act(async () =>
      root.render(
        <ReorderList entries={rows} onMove={move}>
          {[...ids, "preset"].map(id => (
            <ReorderRow key={id} id={id} label={id} className="row" disabled={id === "preset"}>
              {handle => (
                <>
                  {handle}
                  {id}
                </>
              )}
            </ReorderRow>
          ))}
        </ReorderList>,
      ),
    )
    host.querySelectorAll(".row").forEach((row, i) => {
      row.getBoundingClientRect = () => new DOMRect(i * dx, i * dy, 100, 50)
    })
    const handles = host.querySelectorAll("button")
    expect(handles).toHaveLength(2)
    const handle = handles[0]
    handle.focus()
    const send = async (event: Event) =>
      act(async () => {
        handle.dispatchEvent(event)
      })
    if (mode !== "keyboard") {
      const pointer = (type: string, x: number) =>
        send(
          new PointerEvent(type, {
            bubbles: true,
            isPrimary: true,
            pointerType: mode === "mouse" ? "mouse" : "touch",
            clientX: x === 115 ? 15 + dx : x,
            clientY: 20 + (x === 115 ? dy : 0),
            button: 0,
          }),
        )
      await pointer("pointerdown", 15)
      await pointer("pointermove", 25)
      await pointer("pointermove", 115)
      await pointer("pointerup", 115)
    } else {
      const key = (code: string) => send(new KeyboardEvent("keydown", { code, bubbles: true }))
      await key("Space")
      await new Promise(resolve => setTimeout(resolve, 5))
      await key("ArrowRight")
      await key("Space")
    }
    expect(move).toHaveBeenCalledWith(ids, "a", "b")
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})
