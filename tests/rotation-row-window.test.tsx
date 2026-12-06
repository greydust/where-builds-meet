// @vitest-environment jsdom
import { act, useRef } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { useVirtualRowWindow } from "@/features/rotations/useVirtualRowWindow"

const castKeys = Array.from({ length: 270 }, (_, index) => `cast-${index}`)
const actionKeys = ["hit-1", "hit-2", "hit-3"]
const expandedKeys = [...castKeys.slice(0, 1), ...actionKeys, ...castKeys.slice(1)]

function TestList({ expanded }: { expanded: boolean }) {
  const keys = expanded ? expandedKeys : castKeys
  const containerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const window = useVirtualRowWindow({ keys, containerRef, listRef, layoutKey: "test", enabled: true })
  return (
    <>
      <button onClick={() => window.scrollToKey("cast-269")}>Last cast</button>
      <div id="viewport" ref={containerRef}>
        <div id="list" ref={listRef}>
          {keys.slice(window.start, window.end).map(key => (
            <div key={key} data-row={key} ref={window.measure(key)}>
              {key}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

it("keeps the window bounded on open and expansion and can jump to an unmeasured cast", async () => {
  vi.useFakeTimers()
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => setTimeout(() => callback(0), 16))
  vi.stubGlobal("cancelAnimationFrame", clearTimeout)
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.id === "viewport" ? 160 : 0
  })
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40)
  const originalRect = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.id === "list" ? new DOMRect(0, -(this.parentElement?.scrollTop ?? 0), 0, 0) : originalRect.call(this)
  })
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  const rows = () => container.querySelectorAll("[data-row]")
  const settle = () => act(async () => vi.advanceTimersByTimeAsync(80))
  try {
    await act(async () => root.render(<TestList expanded={false} />))
    expect(rows().length).toBeLessThan(30)
    await settle()

    await act(async () => root.render(<TestList expanded />))
    expect(rows().length).toBeLessThan(30)
    await settle()
    expect(container.querySelector('[data-row="hit-3"]')).not.toBeNull()

    await act(async () => container.querySelector("button")?.click())
    expect(container.querySelector<HTMLDivElement>("#viewport")?.scrollTop).toBeGreaterThan(10_000)
    expect(container.querySelector('[data-row="cast-269"]')).not.toBeNull()
    await settle()
    expect(container.querySelector('[data-row="cast-269"]')).not.toBeNull()
    expect(rows().length).toBeLessThan(30)
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
