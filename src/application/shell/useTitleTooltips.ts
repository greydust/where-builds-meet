import { useEffect } from "react"

const TOOLTIP_GAP = 8
const TOOLTIP_EDGE = 8
const XHTML_NS = "http://www.w3.org/1999/xhtml"

/**
 * Displays a custom top-layer tooltip styled identically to `@/ui/Tooltip` whenever the user
 * hovers or keyboard-focuses any HTML element with a `title` attribute.
 *
 * The native `title` attribute is temporarily stashed only while its target is active and
 * restored on leave/blur, suppressing the browser's default hover box without mutating the
 * resting DOM or breaking `title`-based selectors.
 */
export function useTitleTooltips() {
  useEffect(() => {
    if (typeof document === "undefined") return

    let activeTarget: Element | null = null
    let stashedTitle: string | null = null

    const tooltipEl = document.createElement("span")
    tooltipEl.className = "title-tooltip"
    tooltipEl.setAttribute("role", "tooltip")
    const supportsPopover = typeof tooltipEl.showPopover === "function" && typeof tooltipEl.hidePopover === "function"
    if (supportsPopover) {
      tooltipEl.popover = "manual"
    } else {
      tooltipEl.hidden = true
    }
    document.body.append(tooltipEl)

    function position(target: Element) {
      const trigger = target.getBoundingClientRect()
      const box = tooltipEl.getBoundingClientRect()
      const above = trigger.top >= box.height + TOOLTIP_GAP + TOOLTIP_EDGE
      const preferredTop = above ? trigger.top - box.height - TOOLTIP_GAP : trigger.bottom + TOOLTIP_GAP
      const top = Math.max(TOOLTIP_EDGE, Math.min(preferredTop, window.innerHeight - box.height - TOOLTIP_EDGE))
      const centeredLeft = trigger.left + trigger.width / 2 - box.width / 2
      const furthest = Math.max(TOOLTIP_EDGE, window.innerWidth - box.width - TOOLTIP_EDGE)
      const left = Math.min(Math.max(TOOLTIP_EDGE, centeredLeft), furthest)
      tooltipEl.style.top = `${top}px`
      tooltipEl.style.left = `${left}px`
    }

    function hide() {
      if (activeTarget && stashedTitle !== null && !activeTarget.hasAttribute("title")) {
        activeTarget.setAttribute("title", stashedTitle)
      }
      activeTarget = null
      stashedTitle = null
      if (supportsPopover) {
        if (tooltipEl.matches(":popover-open")) tooltipEl.hidePopover()
      } else {
        tooltipEl.hidden = true
      }
    }

    function show(target: Element) {
      if (target === activeTarget) return
      hide()
      if (target.namespaceURI !== XHTML_NS) return
      const text = target.getAttribute("title")
      if (!text) return
      activeTarget = target
      stashedTitle = text
      target.removeAttribute("title")
      tooltipEl.textContent = text
      tooltipEl.style.visibility = "hidden"
      if (supportsPopover) {
        if (!tooltipEl.matches(":popover-open")) tooltipEl.showPopover()
      } else {
        tooltipEl.hidden = false
      }
      position(target)
      tooltipEl.style.visibility = ""
    }

    function findTarget(node: EventTarget | null) {
      if (!(node instanceof Element)) return null
      if (activeTarget && activeTarget.contains(node)) return activeTarget
      return node.closest("[title]")
    }

    const onPointerOver = (event: PointerEvent) => {
      const target = findTarget(event.target)
      if (!target) {
        if (activeTarget) hide()
        return
      }
      if (target !== activeTarget) show(target)
    }

    const onPointerOut = (event: PointerEvent) => {
      if (!activeTarget) return
      const next = findTarget(event.relatedTarget)
      if (next === activeTarget) return
      if (next) show(next)
      else hide()
    }

    const onFocusIn = (event: FocusEvent) => {
      const target = findTarget(event.target)
      if (target && target.matches(":focus-visible")) show(target)
    }

    const onFocusOut = () => {
      if (activeTarget) hide()
    }

    const onPointerDown = () => {
      if (activeTarget) hide()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && activeTarget) hide()
    }

    const repositionActive = () => {
      if (activeTarget && activeTarget.isConnected) position(activeTarget)
      else if (activeTarget) hide()
    }

    document.addEventListener("pointerover", onPointerOver)
    document.addEventListener("pointerout", onPointerOut)
    document.addEventListener("focusin", onFocusIn)
    document.addEventListener("focusout", onFocusOut)
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    window.addEventListener("scroll", repositionActive, { capture: true, passive: true })
    window.addEventListener("resize", repositionActive)

    return () => {
      hide()
      document.removeEventListener("pointerover", onPointerOver)
      document.removeEventListener("pointerout", onPointerOut)
      document.removeEventListener("focusin", onFocusIn)
      document.removeEventListener("focusout", onFocusOut)
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("scroll", repositionActive, { capture: true })
      window.removeEventListener("resize", repositionActive)
      tooltipEl.remove()
    }
  }, [])
}
