import { IconCheck, IconChevronDown } from "@tabler/icons-react"
import { useId, useRef, type ToggleEvent } from "react"

import type { PathId } from "@/application/contracts"
import { pathIcons } from "@/application/gameData/pathIcons"
import { pathIsSelectable, pathStatusLabel, typedPathDefinitions } from "@/application/gameData/paths"
import { gameText, t } from "@/i18n"

const pathCategories = ["bellstrike", "stonesplit", "silkbind", "bamboocut"] as const
type PathCategory = (typeof pathCategories)[number]

export function pathCategory(pathId: PathId): PathCategory | undefined {
  return pathCategories.find(category => pathId.startsWith(category))
}

const paths = Object.keys(typedPathDefinitions) as PathId[]
const pathGroups = [...pathCategories, "other" as const].map(category => ({
  category,
  ids: paths.filter(id => (pathCategory(id) ?? "other") === category),
}))

export function CombatPathPicker({
  value,
  devMode,
  onSelect,
}: {
  value: PathId
  devMode: boolean
  onSelect: (pathId: PathId) => void
}) {
  const menuId = useId()
  const trigger = useRef<HTMLButtonElement>(null)

  function positionMenu(event: ToggleEvent<HTMLDivElement>) {
    if (event.newState !== "open" || !trigger.current) return
    const menu = event.currentTarget
    const anchor = trigger.current.getBoundingClientRect()
    const viewportHeight = document.documentElement.clientHeight
    const viewportWidth = document.documentElement.clientWidth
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
    menu.style.setProperty("--path-menu-space", `${Math.max(0, openAbove ? above : below)}px`)
  }

  const icon = pathIcons[value]
  return (
    <div className="path-selector">
      <button
        ref={trigger}
        type="button"
        id="header-path"
        className="path-selector-trigger"
        data-path-id={value}
        popoverTarget={menuId}
      >
        {icon && <img src={icon} alt="" />}
        <span className="path-selector-text">
          <span>{t("ui.app.combatPath")}</span>
          <strong>{gameText(typedPathDefinitions[value].name)}</strong>
        </span>
        <IconChevronDown aria-hidden />
      </button>
      <div
        id={menuId}
        className="path-menu"
        popover="auto"
        onBeforeToggle={positionMenu}
        onToggle={event => {
          if (event.newState === "open") {
            const menu = event.currentTarget
            const selected = menu.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
            selected?.focus()
          }
        }}
      >
        {pathGroups.map(({ category, ids }) => {
          const visiblePaths = ids.filter(id => id !== "mixed" || devMode)
          if (visiblePaths.length === 0) return null
          return (
            <fieldset className="path-menu-group" key={category}>
              <legend className="path-menu-label">{t(`system.damageType.${category}`)}</legend>
              {visiblePaths.map(id => {
                const definition = typedPathDefinitions[id]
                const status = pathStatusLabel(definition)
                const optionIcon = pathIcons[id]
                return (
                  <button
                    type="button"
                    key={id}
                    data-path-id={id}
                    popoverTarget={menuId}
                    popoverTargetAction="hide"
                    aria-pressed={id === value}
                    disabled={!pathIsSelectable(definition, devMode)}
                    onClick={() => {
                      trigger.current?.focus({ preventScroll: true })
                      onSelect(id)
                    }}
                    onKeyDown={event => {
                      if (event.key !== "Escape") return
                      event.preventDefault()
                      event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()
                      trigger.current?.focus({ preventScroll: true })
                    }}
                  >
                    {optionIcon && <img src={optionIcon} alt="" />}
                    <span>
                      {gameText(definition.name)}
                      {status && <small>{status}</small>}
                    </span>
                    {id === value && <IconCheck aria-hidden />}
                  </button>
                )
              })}
            </fieldset>
          )
        })}
      </div>
    </div>
  )
}
