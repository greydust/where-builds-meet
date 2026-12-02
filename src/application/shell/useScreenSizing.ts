import { useLayoutEffect } from "react"

import type { DisplaySizing } from "@/application/contracts"

/**
 * Scales desktop root font size proportionally without breaking browser page zoom:
 * - `"screen"` keeps a constant monitor-relative size (`screen.width * 16 / 2560`).
 * - `"default"` and `"window"` scale linearly with `window.outerWidth / 120` (16px at 1920px),
 *   so resizing the browser keeps the layout proportional while Ctrl+/Ctrl- zoom still works.
 */
export function useScreenSizing(active: boolean, mode: DisplaySizing = "default") {
  useLayoutEffect(() => {
    if (!active) return

    const root = document.documentElement
    const update = () => {
      if (mode === "screen") {
        root.style.setProperty("--desktop-screen-font-size", `${(window.screen.width * 16) / 2560}px`)
        root.style.removeProperty("--desktop-window-font-size")
      } else {
        const width = window.outerWidth > 0 ? window.outerWidth : window.innerWidth
        if (width > 0) root.style.setProperty("--desktop-window-font-size", `${Math.max(13, width / 120)}px`)
        root.style.removeProperty("--desktop-screen-font-size")
      }
    }

    update()
    window.addEventListener("resize", update)
    window.addEventListener("focus", update)
    window.screen.orientation?.addEventListener("change", update)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("focus", update)
      window.screen.orientation?.removeEventListener("change", update)
      root.style.removeProperty("--desktop-screen-font-size")
      root.style.removeProperty("--desktop-window-font-size")
    }
  }, [active, mode])
}
