import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

export function BuildOverviewLayout({
  children: [gear, setup],
  groupedGear = false,
}: {
  children: [ReactNode, ReactNode]
  groupedGear?: boolean
}) {
  const overviewRef = useRef<HTMLDivElement>(null)
  const [stacked, setStacked] = useState(false)

  useLayoutEffect(() => {
    const overview = overviewRef.current
    if (!overview) return

    // Keep keyboard and screen-reader order aligned with the responsive grid.
    const readStacked = () =>
      setStacked(getComputedStyle(overview).getPropertyValue("--build-overview-stacked").trim() === "1")
    readStacked()
    if (typeof ResizeObserver !== "function") return
    const observer = new ResizeObserver(readStacked)
    observer.observe(overview)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="build-overview-container">
      <div className="build-overview-grid" data-grouped-gear={groupedGear || undefined} ref={overviewRef}>
        {stacked ? [setup, gear] : [gear, setup]}
      </div>
    </div>
  )
}
