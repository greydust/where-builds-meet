import { IconCheck, IconChevronDown, IconSearch, IconX } from "@tabler/icons-react"
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"

import { t } from "@/i18n"

import styles from "./rotationSkillPicker.module.css"

export type SkillPickerOption = { value: string; label: string; disabled?: boolean }

export type SkillPickerGroup = { label: string; options: SkillPickerOption[] }

type RotationSkillPickerProps = {
  value: string
  children: ReactNode
  unavailableValue?: string
  unavailableLabel?: string
  groups: SkillPickerGroup[]
  stepIndex: number | undefined
  ariaLabel: string
  onSelect: (value: string, trigger: HTMLElement) => void
}

function matchesQuery(optionLabel: string, groupLabel: string, tokens: string[]) {
  if (tokens.length === 0) return true
  const haystack = `${optionLabel} ${groupLabel}`.toLowerCase()
  return tokens.every(token => haystack.includes(token))
}

export function RotationSkillPicker({
  value,
  children,
  unavailableValue,
  unavailableLabel,
  groups,
  stepIndex,
  ariaLabel,
  onSelect,
}: RotationSkillPickerProps) {
  const listboxId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>()

  const tokens = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query])

  const filteredGroups = useMemo(() => {
    const result: SkillPickerGroup[] = []
    for (const group of groups) {
      const options = group.options.filter(option => matchesQuery(option.label, group.label, tokens))
      if (options.length > 0) result.push({ label: group.label, options })
    }
    return result
  }, [groups, tokens])

  const showUnavailable = Boolean(unavailableValue && unavailableLabel && matchesQuery(unavailableLabel, "", tokens))

  const enabledOptions = useMemo(() => {
    const list: SkillPickerOption[] = []
    for (const group of filteredGroups) {
      for (const option of group.options) {
        if (!option.disabled) list.push(option)
      }
    }
    return list
  }, [filteredGroups])

  const safeActiveIndex = enabledOptions.length > 0 ? Math.min(activeIndex, enabledOptions.length - 1) : -1
  const activeOption = safeActiveIndex >= 0 ? enabledOptions[safeActiveIndex] : undefined

  const closePicker = useCallback((restoreFocus = false) => {
    setOpen(false)
    setQuery("")
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true })
  }, [])

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    if (trigger.closest(".tab-hidden") || trigger.closest("[hidden]")) {
      closePicker(false)
      return
    }
    const rect = trigger.getBoundingClientRect()
    const visualViewport = window.visualViewport
    const viewportWidth = visualViewport?.width ?? window.innerWidth
    const viewportHeight = visualViewport?.height ?? window.innerHeight
    const edgeMargin = 8
    const width = Math.min(Math.max(rect.width, 320), Math.max(180, viewportWidth - edgeMargin * 2))
    const left = Math.min(Math.max(edgeMargin, rect.left), Math.max(edgeMargin, viewportWidth - width - edgeMargin))
    const spaceBelow = viewportHeight - rect.bottom - edgeMargin
    const spaceAbove = rect.top - edgeMargin
    const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow
    const maxListHeight = Math.min(352, Math.max(160, (openAbove ? spaceAbove : spaceBelow) - 56))
    setPopoverStyle(
      openAbove
        ? ({
            bottom: `${Math.max(edgeMargin, viewportHeight - rect.top + 4)}px`,
            left: `${left}px`,
            width: `${width}px`,
            "--skill-picker-list-max": `${maxListHeight}px`,
          } as CSSProperties)
        : ({
            top: `${rect.bottom + 4}px`,
            left: `${left}px`,
            width: `${width}px`,
            "--skill-picker-list-max": `${maxListHeight}px`,
          } as CSSProperties),
    )
  }, [closePicker])

  const openPicker = useCallback(
    (initialQuery = "") => {
      setQuery(initialQuery)
      if (!initialQuery) {
        const flat: SkillPickerOption[] = []
        for (const group of groups) {
          for (const option of group.options) {
            if (!option.disabled) flat.push(option)
          }
        }
        const selectedIndex = flat.findIndex(option => option.value === value)
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
      } else {
        setActiveIndex(0)
      }
      setOpen(true)
    },
    [groups, value],
  )

  const commitSelection = useCallback(
    (selectedValue: string) => {
      const trigger = triggerRef.current
      closePicker(true)
      if (trigger) onSelect(selectedValue, trigger)
    },
    [closePicker, onSelect],
  )

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    searchInputRef.current?.focus({ preventScroll: true })
    const selectedElement = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (selectedElement && typeof selectedElement.scrollIntoView === "function") {
      selectedElement.scrollIntoView({ block: "nearest" })
    }
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
    const handleOutside = (event: Event) => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      closePicker(false)
    }
    const handleScroll = (event: Event) => {
      const target = event.target as Node | null
      if (target && popoverRef.current?.contains(target)) return
      updatePosition()
    }
    const trigger = triggerRef.current
    const observer =
      trigger && typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            if (trigger.closest(".tab-hidden") || trigger.closest("[hidden]")) closePicker(false)
            else updatePosition()
          })
        : undefined
    if (trigger && observer) observer.observe(trigger)
    const visualViewport = window.visualViewport
    document.addEventListener("pointerdown", handleOutside)
    document.addEventListener("mousedown", handleOutside)
    document.addEventListener("click", handleOutside, true)
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", handleScroll, true)
    visualViewport?.addEventListener("resize", updatePosition)
    visualViewport?.addEventListener("scroll", updatePosition)
    return () => {
      observer?.disconnect()
      document.removeEventListener("pointerdown", handleOutside)
      document.removeEventListener("mousedown", handleOutside)
      document.removeEventListener("click", handleOutside, true)
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", handleScroll, true)
      visualViewport?.removeEventListener("resize", updatePosition)
      visualViewport?.removeEventListener("scroll", updatePosition)
    }
  }, [open, closePicker, updatePosition])

  useEffect(() => {
    if (!open || !activeOption) return
    const activeElement = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
    if (activeElement && typeof activeElement.scrollIntoView === "function") {
      activeElement.scrollIntoView({ block: "nearest" })
    }
  }, [open, activeOption])

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault()
        openPicker("")
        break
      case "Escape":
        if (open) {
          event.preventDefault()
          closePicker(true)
        }
        break
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== " ") {
          event.preventDefault()
          openPicker(event.key)
        }
    }
  }

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault()
        if (enabledOptions.length > 0) setActiveIndex(current => (current + 1) % enabledOptions.length)
        break
      case "ArrowUp":
        event.preventDefault()
        if (enabledOptions.length > 0)
          setActiveIndex(current => (current - 1 + enabledOptions.length) % enabledOptions.length)
        break
      case "Enter":
        event.preventDefault()
        if (activeOption) commitSelection(activeOption.value)
        break
      case "Escape":
        event.preventDefault()
        closePicker(true)
        break
      case "Tab":
        closePicker(false)
        break
    }
  }

  let runningEnabledIndex = -1

  return (
    <span className="rotation-skill-select-wrap">
      <button
        ref={triggerRef}
        type="button"
        aria-controls={open ? listboxId : undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        data-rotation-step-index={stepIndex}
        data-value={value}
        className="rotation-skill-select-display rotation-skill-select"
        onClick={() => {
          if (open) closePicker(true)
          else openPicker("")
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        {children}
        <IconChevronDown className={styles.chevron} size="1em" aria-hidden />
      </button>
      {open &&
        createPortal(
          <div ref={popoverRef} className={styles.popover} style={popoverStyle}>
            <div className={styles.searchRow}>
              <IconSearch className={styles.searchIcon} size="0.875rem" aria-hidden />
              <input
                ref={searchInputRef}
                type="search"
                role="combobox"
                aria-expanded="true"
                aria-autocomplete="list"
                className={styles.searchInput}
                aria-label={t("ui.app.searchSkillOrEvent")}
                aria-controls={listboxId}
                aria-activedescendant={activeOption ? `${listboxId}-opt-${safeActiveIndex}` : undefined}
                placeholder={t("ui.app.searchSkillOrEvent")}
                value={query}
                onChange={event => {
                  setQuery(event.target.value)
                  setActiveIndex(0)
                }}
                onKeyDown={handleSearchKeyDown}
              />
              {query && (
                <button
                  type="button"
                  className={styles.clearButton}
                  aria-label={t("ui.exportSelection.clearAll")}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => {
                    setQuery("")
                    setActiveIndex(0)
                    searchInputRef.current?.focus({ preventScroll: true })
                  }}
                >
                  <IconX size="0.875rem" aria-hidden />
                </button>
              )}
            </div>
            {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Native <select> cannot host a search filter input. */}
            <div ref={listRef} id={listboxId} role="listbox" aria-label={ariaLabel} className={styles.list}>
              {showUnavailable && unavailableValue && unavailableLabel && (
                <button
                  type="button"
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Custom listbox option inside searchable picker.
                  role="option"
                  aria-selected={unavailableValue === value}
                  disabled
                  data-value={unavailableValue}
                  className={styles.option}
                >
                  <span className={styles.checkSlot} aria-hidden>
                    {unavailableValue === value && <IconCheck size="0.875rem" />}
                  </span>
                  <span className={styles.optionLabel}>{unavailableLabel}</span>
                </button>
              )}
              {filteredGroups.map((group, groupIndex) => {
                const groupHeadingId = `${listboxId}-group-${groupIndex}`
                return (
                  <fieldset key={group.label} aria-labelledby={groupHeadingId} className={styles.group}>
                    <div id={groupHeadingId} className={styles.groupLabel}>
                      {group.label}
                    </div>
                    {group.options.map(option => {
                      const optionEnabledIndex = option.disabled ? -1 : ++runningEnabledIndex
                      const isSelected = option.value === value
                      const isActive = optionEnabledIndex >= 0 && optionEnabledIndex === safeActiveIndex
                      return (
                        <button
                          key={option.value}
                          id={optionEnabledIndex >= 0 ? `${listboxId}-opt-${optionEnabledIndex}` : undefined}
                          type="button"
                          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Custom listbox option inside searchable picker.
                          role="option"
                          aria-selected={isSelected}
                          disabled={option.disabled}
                          data-value={option.value}
                          data-active={isActive ? "true" : undefined}
                          className={styles.option}
                          onMouseEnter={() => {
                            if (optionEnabledIndex >= 0) setActiveIndex(optionEnabledIndex)
                          }}
                          onMouseDown={event => event.preventDefault()}
                          onClick={() => commitSelection(option.value)}
                        >
                          <span className={styles.checkSlot} aria-hidden>
                            {isSelected && <IconCheck size="0.875rem" />}
                          </span>
                          <span className={styles.optionLabel}>{option.label}</span>
                        </button>
                      )
                    })}
                  </fieldset>
                )
              })}
              {!showUnavailable && filteredGroups.length === 0 && (
                <div className={styles.empty}>{t("ui.app.noMatchingSkills")}</div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </span>
  )
}
