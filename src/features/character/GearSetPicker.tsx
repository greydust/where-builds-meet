import effects from "@gamedata/official/gear-set-effects.json"
import { IconChevronDown } from "@tabler/icons-react"
import { startTransition, useOptimistic, useState, type KeyboardEvent, type ReactNode } from "react"

import type { PathId } from "@/application/contracts"
import { formatNumber } from "@/application/formatting"
import { isCN } from "@/application/server"
import { usePickerPopover } from "@/application/shell/usePickerPopover"
import { effectForSoloLevel } from "@/data/soloLevelEffects"
import { allStatDefinitions } from "@/data/statDefinitions"
import { setGearPieces, type GearSetTier, type SetDefinition, type SetSelections } from "@/gear"
import { gameText, t } from "@/i18n"

const pieceTargets = { 0: [2, 4], 2: [0, 4], 4: [0, 2] } as const satisfies Record<GearSetTier, readonly GearSetTier[]>

function previewPlacement(row: HTMLElement) {
  const menu = row.closest(".gear-set-list")!.getBoundingClientRect()
  const bounds = row.getBoundingClientRect()
  const { clientWidth, clientHeight } = document.documentElement
  const right = clientWidth - menu.right
  const space = Math.max(right, menu.left)
  const width = Math.min(space - 8, 400)
  const beside = space >= 280
  return beside
    ? {
        left: right >= menu.left ? menu.right : menu.left - width,
        width,
        top: Math.max(8, Math.min(bounds.top, clientHeight - 416)),
        maxHeight: "min(25rem, calc(100dvh - var(--space-md)))",
      }
    : {
        left: menu.left,
        width: menu.width,
        ...(bounds.top > clientHeight - bounds.bottom
          ? { bottom: clientHeight - bounds.top, maxHeight: bounds.top - 8 }
          : { top: bounds.bottom, maxHeight: clientHeight - bounds.bottom - 8 }),
      }
}

function SetPreview({
  id,
  set,
  soloLevel,
  row,
}: {
  id: string
  set: SetDefinition
  soloLevel: number
  row: HTMLElement
}) {
  const placement = previewPlacement(row)
  const { rawStat } = effectForSoloLevel(set.options["2"].effect ?? {}, soloLevel, id)
  const region = (isCN || !Object.hasOwn(effects.global, id)) && Object.hasOwn(effects.cn, id) ? "cn" : "global"
  return (
    <div
      id={row.closest(".gear-set-list")!.id + "-preview"}
      className="gear-set-preview"
      style={placement}
      role="tooltip"
    >
      <b>{gameText(set.name)}</b>
      <b>{t("ui.gearSet.pieces", { count: 2 })}</b>
      {allStatDefinitions.map(({ key, unit }) => {
        const value = rawStat?.[key]
        if (typeof value !== "number") return null
        return (
          <span key={key}>
            {t("stat." + key)} +{formatNumber(unit === "%" ? value * 100 : value)}
            {unit}
          </span>
        )
      })}
      <b>{t("ui.gearSet.pieces", { count: 4 })}</b>
      <span>{t(`data.official.gearSetEffects.${region}.${id}.description`)}</span>
      {set.passiveOnly && <small>{t("ui.gearSet.unsupported")}</small>}
    </div>
  )
}

export function GearSetPicker({
  soloLevel,
  pathId,
  label,
  definitions,
  curated,
  selected: committed,
  onChange,
  locked = false,
  comparison,
}: {
  soloLevel: number
  pathId: PathId
  label: string
  definitions: Record<string, SetDefinition>
  curated: [string, SetDefinition][]
  selected: SetSelections
  onChange: (value: SetSelections) => void
  locked?: boolean
  comparison?: (id: string) => ReactNode
}) {
  const [preview, setPreview] = useState<{ id: string; row: HTMLElement }>()
  function dismissPreview(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && preview) {
      event.preventDefault()
      setPreview(undefined)
    }
  }
  const [selected, showSelection] = useOptimistic(committed)
  const curatedIds = new Set(curated.map(([id]) => id))
  const remaining = Object.entries(definitions).filter(([id]) => !curatedIds.has(id))
  const experimental = remaining.filter(([, set]) => set.experimentalPaths?.includes(pathId))
  const other = remaining.filter(([, set]) => !set.experimentalPaths?.includes(pathId))
  const groups = [
    { label: t("ui.innerWayPicker.curated"), entries: curated, comparison },
    { label: t("ui.innerWayPicker.experimental"), entries: experimental },
    { label: t("ui.innerWayPicker.others"), entries: other.filter(([, set]) => !set.passiveOnly) },
    { label: t("ui.innerWayPicker.passiveOnly"), entries: other.filter(([, set]) => set.passiveOnly) },
  ]
  const { trigger, menuId, positionMenu } = usePickerPopover()
  const ordered = groups.flatMap(group => group.entries)
  const equipped = ordered.filter(([id]) => selected[id])
  const summary =
    equipped.map(([id, set]) => gameText(set.name) + " (" + selected[id] + ")").join(" + ") || t("ui.app.none")
  return (
    <>
      <button
        className="setup-select gear-set-trigger"
        type="button"
        ref={trigger}
        popoverTarget={menuId}
        disabled={locked}
        title={locked ? t("ui.buildTab.buildLocked") : undefined}
        aria-label={label + " " + summary}
      >
        <span>{summary}</span>
        <IconChevronDown size="1em" aria-hidden />
      </button>
      <div
        className="gear-set-list"
        onPointerLeave={event => {
          if (event.pointerType !== "touch") setPreview(undefined)
        }}
        id={menuId}
        popover="auto"
        onBeforeToggle={event => {
          setPreview(undefined)
          positionMenu(event)
        }}
        onScroll={() => setPreview(undefined)}
        onToggle={event => {
          if (event.newState === "open") {
            const menu = event.currentTarget
            const choice =
              menu.querySelector<HTMLButtonElement>("[data-equipped] .gear-set-actions button") ??
              menu.querySelector<HTMLButtonElement>(".gear-set-actions button:enabled")
            choice?.focus({ preventScroll: true })
            choice?.scrollIntoView({ block: "nearest" })
          }
        }}
      >
        {groups.map(
          group =>
            group.entries.length > 0 && (
              <section key={group.label}>
                <h3>
                  {group.label}
                  {group.comparison && (
                    <span>
                      ({t("system.setPieces.4")}) {t("system.dps")} Δ
                    </span>
                  )}
                </h3>
                {group.entries.map(([id, set]) => {
                  const pieces = selected[id] ?? 0
                  return (
                    <div
                      key={id}
                      className="gear-set-choice"
                      data-equipped={pieces || undefined}
                      onPointerEnter={event => {
                        if (event.pointerType !== "touch") setPreview({ id, row: event.currentTarget })
                      }}
                      onFocus={event => {
                        if (event.target.matches(":focus-visible")) setPreview({ id, row: event.currentTarget })
                      }}
                      onBlur={event => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setPreview(undefined)
                      }}
                    >
                      <button
                        type="button"
                        className="gear-set-name"
                        disabled={locked}
                        onKeyDown={dismissPreview}
                        aria-describedby={preview?.id === id ? menuId + "-preview" : undefined}
                        onClick={event => setPreview({ id, row: event.currentTarget.parentElement! })}
                      >
                        {gameText(set.name)}
                      </button>
                      <span>{pieces !== 4 && group.comparison?.(id)}</span>
                      <span>{pieces > 0 && <strong data-pieces={pieces}>{pieces}</strong>}</span>
                      <span className="gear-set-actions">
                        {pieceTargets[pieces].map(target => {
                          const delta = target - pieces
                          const change = delta > 0 ? "+" + delta : String(delta)
                          return (
                            <button
                              key={target === pieceTargets[pieces][0] ? "lower" : "higher"}
                              type="button"
                              disabled={locked}
                              onKeyDown={dismissPreview}
                              aria-describedby={preview?.id === id ? menuId + "-preview" : undefined}
                              aria-label={gameText(set.name) + " " + change}
                              onClick={() => {
                                const next = setGearPieces(
                                  selected,
                                  id,
                                  target,
                                  ordered.map(([name]) => name),
                                )
                                startTransition(() => {
                                  showSelection(next)
                                  onChange(next)
                                })
                              }}
                            >
                              {change}
                            </button>
                          )
                        })}
                      </span>
                      {preview?.id === id && <SetPreview id={id} set={set} row={preview.row} soloLevel={soloLevel} />}
                    </div>
                  )
                })}
              </section>
            ),
        )}
      </div>
    </>
  )
}
