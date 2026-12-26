import { IconChevronDown } from "@tabler/icons-react"
import { startTransition, useOptimistic, type ReactNode } from "react"

import type { PathId } from "@/application/contracts"
import { usePickerPopover } from "@/application/shell/usePickerPopover"
import { setGearPieces, type GearSetTier, type SetDefinition, type SetSelections } from "@/gear"
import { gameText, t } from "@/i18n"

const pieceTargets = { 0: [2, 4], 2: [0, 4], 4: [0, 2] } as const satisfies Record<GearSetTier, readonly GearSetTier[]>

export function GearSetPicker({
  pathId,
  label,
  definitions,
  curated,
  selected: committed,
  onChange,
  locked = false,
  comparison,
}: {
  pathId: PathId
  label: string
  definitions: Record<string, SetDefinition>
  curated: [string, SetDefinition][]
  selected: SetSelections
  onChange: (value: SetSelections) => void
  locked?: boolean
  comparison?: (id: string) => ReactNode
}) {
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
        id={menuId}
        popover="auto"
        onBeforeToggle={positionMenu}
        onToggle={event => {
          if (event.newState === "open") {
            const menu = event.currentTarget
            const choice =
              menu.querySelector<HTMLButtonElement>("[data-equipped] button") ??
              menu.querySelector<HTMLButtonElement>("button:enabled")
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
                    <div key={id} className="gear-set-choice" data-equipped={pieces || undefined}>
                      <span>{gameText(set.name)}</span>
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
