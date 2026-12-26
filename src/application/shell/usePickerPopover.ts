import { useEffect, useId, useRef, type ToggleEvent } from "react"

export function usePickerPopover() {
  const menuId = useId()
  const trigger = useRef<HTMLButtonElement>(null)

  const listeners = useRef<AbortController | null>(null)
  useEffect(() => () => listeners.current?.abort(), [])
  function positionMenu(event: ToggleEvent<HTMLDivElement>) {
    listeners.current?.abort()
    if (event.newState !== "open" || !trigger.current) return
    const menu = event.currentTarget
    const button = trigger.current
    const controller = new AbortController()
    listeners.current = controller
    const update = () => {
      const anchor = button.getBoundingClientRect()
      const viewportHeight = document.documentElement.clientHeight
      const viewportWidth = document.documentElement.clientWidth
      if (anchor.bottom <= 0 || anchor.top >= viewportHeight) {
        menu.hidePopover()
        return
      }
      const edge = 8
      const gap = 4
      const width = Math.min(Math.max(anchor.width, 240), viewportWidth - edge * 2)
      const below = viewportHeight - anchor.bottom - edge - gap
      const above = anchor.top - edge - gap
      const openAbove = below < 320 && above > below
      menu.style.left = `${Math.max(edge, Math.min(anchor.left, viewportWidth - width - edge))}px`
      menu.style.width = `${width}px`
      menu.style.top = openAbove ? "auto" : `${anchor.bottom + gap}px`
      menu.style.bottom = openAbove ? `${viewportHeight - anchor.top + gap}px` : "auto"
      menu.style.setProperty("--picker-menu-space", `${Math.max(0, openAbove ? above : below)}px`)
    }
    update()
    window.addEventListener(
      "scroll",
      e => {
        if (e.target === document || (e.target instanceof Element && e.target.contains(button))) update()
      },
      { capture: true, passive: true, signal: controller.signal },
    )
    window.addEventListener("resize", update, { signal: controller.signal })
  }

  return { trigger, menuId, positionMenu }
}
