import { useLayoutEffect } from "react"

import type { DisplaySizing } from "@/application/contracts"

const referenceWidth = 2560

export function useScreenSizing(active: boolean, mode: DisplaySizing) {
  useLayoutEffect(() => {
    if (!active || mode === "default") return

    const root = document.documentElement
    const update = () => {
      // The window's outer width stays in desktop coordinates when page zoom changes.
      const width = mode === "screen" ? window.screen.width : window.outerWidth || window.innerWidth
      if (width > 0) root.style.setProperty("--desktop-fit-font-size", `${(width / referenceWidth) * 100}%`)
    }

    update()
    window.addEventListener("resize", update)
    window.addEventListener("focus", update)
    window.screen.orientation?.addEventListener("change", update)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("focus", update)
      window.screen.orientation?.removeEventListener("change", update)
      root.style.removeProperty("--desktop-fit-font-size")
    }
  }, [active, mode])
}
