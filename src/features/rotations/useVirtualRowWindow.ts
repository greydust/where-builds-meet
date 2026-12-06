import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefCallback,
  type RefObject,
} from "react"

/** Must match the `gap` on `.rotation-step-list`, so spacer heights reproduce the real rhythm. */
const ROW_GAP = 7
const ESTIMATED_ROW_HEIGHT = 48
const INITIAL_WINDOW_SIZE = 24

type MeasuredHeights = Record<string, number>

/**
 * Window the desktop list from the first render. Use a fixed estimate for unseen rows
 * so a measurement only changes that row's height. Keep the top visible row anchored
 * when measurements above it correct the scroll offset.
 */
const NO_HEIGHTS: MeasuredHeights = {}
const skipMeasurement = () => undefined

export function useVirtualRowWindow({
  keys,
  containerRef,
  listRef,
  layoutKey: inputLayoutKey,
  enabled,
  overscan = 6,
}: {
  keys: readonly string[]
  containerRef: RefObject<HTMLElement | null>
  listRef: RefObject<HTMLElement | null>
  /** Changes when the row layout changes, forcing a fresh measuring pass. */
  layoutKey: string
  enabled: boolean
  overscan?: number
}) {
  const [widthRevision, invalidateWidth] = useState(0)
  const layoutKey = `${inputLayoutKey}:${widthRevision}`
  // Measurements are tagged with the layout they were taken in, so a layout change simply
  // makes them stale instead of needing an effect to clear them.
  const [measurement, setMeasurement] = useState<{ layoutKey: string; heights: MeasuredHeights }>()
  const heights = measurement?.layoutKey === layoutKey ? measurement.heights : NO_HEIGHTS
  const [window, setWindow] = useState(() => ({
    start: 0,
    end: enabled ? Math.min(keys.length, INITIAL_WINDOW_SIZE) : keys.length,
  }))
  const pendingFrame = useRef<number | undefined>(undefined)
  const flushFrame = useRef<number | undefined>(undefined)
  const scheduled = useRef(false)
  const pendingHeights = useRef<MeasuredHeights>({})
  const rowObservers = useRef(new Map<string, ResizeObserver>())
  const measureCallbacks = useRef(new Map<string, RefCallback<HTMLElement>>())
  const mountedRows = useRef(new Map<string, HTMLElement>())
  const currentLayoutKey = useRef(layoutKey)
  const positioned = useRef(false)
  const anchor = useRef<{ key: string; top: number; oldScrollTop: number; layoutKey: string } | undefined>(undefined)

  const offsets = useMemo(() => buildOffsets(keys, heights), [keys, heights])
  const geometry = useRef({ keys, offsets, heights, layoutKey })

  const listOffset = useCallback(() => {
    const container = containerRef.current
    const list = listRef.current
    if (!container || !list) return 0
    return list.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
  }, [containerRef, listRef])

  const applyWindow = useCallback(
    (keepCoveredWindow = false) => {
      const container = containerRef.current
      const { keys, offsets } = geometry.current
      const total = offsets[keys.length]
      if (enabled && container?.clientHeight === 0 && container.closest(".tab-hidden")) return
      if (!enabled || !container || container.clientHeight === 0 || keys.length === 0) {
        setWindow(previous =>
          previous.start === 0 && previous.end === keys.length ? previous : { start: 0, end: keys.length },
        )
        return
      }
      if (total <= container.clientHeight) {
        setWindow(previous =>
          previous.start === 0 && previous.end === keys.length ? previous : { start: 0, end: keys.length },
        )
        return
      }
      const scrollTop = container.scrollTop - listOffset()
      const end = firstEndingAfter(offsets, scrollTop + container.clientHeight)
      const start = firstEndingAfter(offsets, scrollTop)
      setWindow(previous => {
        // Expansion can insert rows without exposing anything beyond the current window.
        // Keep that window through the commit instead of forcing an extra render to resize overscan.
        if (keepCoveredWindow && previous.start <= start && previous.end > end && previous.end <= keys.length)
          return previous
        const next = { start: Math.max(0, start - overscan), end: Math.min(keys.length, end + 1 + overscan) }
        return previous.start === next.start && previous.end === next.end ? previous : next
      })
    },
    [containerRef, enabled, listOffset, overscan],
  )

  const scheduleWindow = useCallback(() => {
    if (pendingFrame.current !== undefined) return
    pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = undefined
      applyWindow()
    })
  }, [applyWindow])

  // Ref callbacks fire during the commit, once per mounted row, and a row can resize later
  // when its own content changes. Both paths record a height and request one coalesced
  // flush, so a window shift costs a single re-render rather than one per row.
  const flush = useCallback(() => {
    if (scheduled.current) return
    scheduled.current = true
    flushFrame.current = requestAnimationFrame(() => {
      scheduled.current = false
      flushFrame.current = undefined
      const pending = pendingHeights.current
      if (Object.keys(pending).length === 0) return
      pendingHeights.current = {}
      const { keys, offsets, heights, layoutKey } = geometry.current
      if (Object.entries(pending).every(([key, height]) => heights[key] === height)) return
      const container = containerRef.current
      if (enabled && container?.clientHeight && keys.length) {
        const scroll = container.scrollTop - listOffset()
        const index = firstEndingAfter(offsets, scroll)
        const key = keys[index]
        if (key !== undefined && scroll >= 0)
          anchor.current = { key, top: scroll - offsets[index], oldScrollTop: container.scrollTop, layoutKey }
      }
      setMeasurement(previous => {
        const base = previous?.layoutKey === layoutKey ? previous.heights : NO_HEIGHTS
        const next = { ...base }
        let changed = false
        for (const [key, height] of Object.entries(pending)) {
          if (next[key] === height) continue
          next[key] = height
          changed = true
        }
        return changed ? { layoutKey, heights: next } : previous
      })
    })
  }, [containerRef, enabled, listOffset])

  useLayoutEffect(() => {
    geometry.current = { keys, offsets, heights, layoutKey }
    const pending = anchor.current
    anchor.current = undefined
    const container = containerRef.current
    if (pending?.layoutKey === layoutKey && container && Math.abs(container.scrollTop - pending.oldScrollTop) < 1) {
      const index = keys.indexOf(pending.key)
      if (index >= 0) container.scrollTop = Math.max(0, listOffset() + offsets[index] + pending.top)
    }
    const layoutChanged = currentLayoutKey.current !== layoutKey
    if (layoutChanged) {
      currentLayoutKey.current = layoutKey
      pendingHeights.current = {}
      for (const [key, node] of mountedRows.current) {
        const height = node.offsetHeight
        if (height > 0) pendingHeights.current[key] = height
      }
      flush()
    }
    applyWindow(positioned.current && !layoutChanged)
    if (enabled && container?.clientHeight) positioned.current = true
  }, [applyWindow, containerRef, enabled, flush, heights, keys, layoutKey, listOffset, offsets])

  useEffect(() => {
    const container = containerRef.current
    if (!container || !enabled) return
    const onScroll = () => scheduleWindow()
    container.addEventListener("scroll", onScroll, { passive: true })
    let width = container.clientWidth
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            const nextWidth = container.clientWidth
            if (nextWidth > 0) {
              if (width > 0 && nextWidth !== width) invalidateWidth(current => current + 1)
              width = nextWidth
            }
            scheduleWindow()
          })
    observer?.observe(container)
    return () => {
      container.removeEventListener("scroll", onScroll)
      observer?.disconnect()
    }
  }, [containerRef, enabled, scheduleWindow])

  useEffect(
    () => () => {
      if (pendingFrame.current !== undefined) cancelAnimationFrame(pendingFrame.current)
      if (flushFrame.current !== undefined) cancelAnimationFrame(flushFrame.current)
      // Clearing the guard matters: a cancelled frame never runs, so leaving the flag set
      // would wedge every later measurement and the window would never engage.
      flushFrame.current = undefined
      pendingFrame.current = undefined
      scheduled.current = false
      for (const observer of rowObservers.current.values()) observer.disconnect()
    },
    [],
  )

  const measure = useCallback(
    (key: string): RefCallback<HTMLElement> => {
      const existing = measureCallbacks.current.get(key)
      if (existing) return existing
      const record = (node: HTMLElement) => {
        const height = node.offsetHeight
        if (height > 0) pendingHeights.current[key] = height
        flush()
      }
      const callback: RefCallback<HTMLElement> = node => {
        rowObservers.current.get(key)?.disconnect()
        rowObservers.current.delete(key)
        if (!node) {
          mountedRows.current.delete(key)
          return
        }
        mountedRows.current.set(key, node)
        record(node)
        if (typeof ResizeObserver === "undefined") return
        const observer = new ResizeObserver(() => record(node))
        observer.observe(node)
        rowObservers.current.set(key, observer)
      }
      measureCallbacks.current.set(key, callback)
      return callback
    },
    [flush],
  )

  const scrollToKey = useCallback(
    (key: string, align: "start" | "center" | "nearest" = "nearest") => {
      const container = containerRef.current
      if (!enabled || !container || container.clientHeight === 0) return
      const index = keys.indexOf(key)
      if (index < 0) return
      const top = listOffset() + offsets[index]
      const height = offsets[index + 1] - offsets[index]
      let next = container.scrollTop
      if (align === "start") next = top
      else if (align === "center") next = top - container.clientHeight / 2 + height / 2
      else if (top < container.scrollTop) next = top
      else if (top + height > container.scrollTop + container.clientHeight) {
        next = top + height - container.clientHeight
      }
      container.scrollTop = Math.max(0, next)
      applyWindow()
    },
    [applyWindow, containerRef, enabled, keys, listOffset, offsets],
  )

  const start = Math.min(window.start, keys.length)
  const end = Math.min(window.end, keys.length)
  return {
    start,
    end,
    paddingTop: start === 0 ? 0 : offsets[start],
    paddingBottom: end >= keys.length ? 0 : offsets[keys.length] - offsets[end],
    measure: enabled ? measure : skipMeasurement,
    scrollToKey,
  }
}

/** Prefix offsets: `offsets[i]` is where row `i` starts and `offsets[length]` is the total height. */
function buildOffsets(keys: readonly string[], heights: MeasuredHeights): number[] {
  const offsets = Array.from({ length: keys.length + 1 }, () => 0)
  for (let index = 0; index < keys.length; index += 1) {
    const height = heights[keys[index]] ?? ESTIMATED_ROW_HEIGHT
    offsets[index + 1] = offsets[index] + height + (index < keys.length - 1 ? ROW_GAP : 0)
  }
  return offsets
}

/** Smallest index whose row extends past `value`. */
function firstEndingAfter(offsets: number[], value: number): number {
  let low = 0
  let high = offsets.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (offsets[middle + 1] > value) high = middle
    else low = middle + 1
  }
  return low
}
