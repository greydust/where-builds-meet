import { IconAlertTriangle, IconArrowUp, IconCopy, IconEdit, IconTrash } from "@tabler/icons-react"
import { useEffect, useMemo, type MouseEvent, type ReactNode } from "react"

import { attunementData, gearBaseStats, gearData, type GearItem, type GearSlot } from "@/gear"
import { gameText, t } from "@/i18n"
import { Button } from "@/ui/Button"

import { formatNumber, gearAttunementLabel, gearRarityLabel } from "./GearEditor"
import type { GearCardDiff, GearCardRowDiff } from "./gearPlanDiff"
import { OptimizationSuggestion, type PresentedItemSuggestion } from "./OptimizationSuggestion"
import { useInViewport } from "./useInViewport"

function displayValue(value: number, definition?: { percentage?: boolean; hideZero?: boolean }) {
  if (definition?.hideZero && value === 0) return ""
  return `${formatNumber(definition?.percentage ? value * 100 : value)}${definition?.percentage ? "%" : ""}`
}

type GearAttributeRow = { key: string; label: string; value: string; kind: string }

function itemAttributes(item: GearItem): GearAttributeRow[] {
  const rows: GearAttributeRow[] = []
  const baseDefinition = gearData.affixes[item.baseAffix.key]
  rows.push({
    key: item.baseAffix.key,
    label: gameText(baseDefinition?.name ?? item.baseAffix.key),
    value: displayValue(item.baseAffix.value, baseDefinition),
    kind: "Base affix",
  })
  for (const [index, affix] of item.additionalAffixes.entries()) {
    const definition = gearData.affixes[affix.key]
    const prefix = item.turnedAffixIndex === index ? `[${t("ui.gearSuggestions.turn")}] ` : ""
    rows.push({
      key: affix.key,
      label: `${prefix}${gameText(definition?.name ?? affix.key)}`,
      value: displayValue(affix.value, definition),
      kind: "Affix",
    })
  }
  if (item.attunement) {
    const attunementDefinition = attunementData[item.attunement.key]
    rows.push({
      key: item.attunement.key,
      label: gearAttunementLabel(item.attunement.key),
      value: displayValue(item.attunement.value, attunementDefinition),
      kind: "Attunement",
    })
  }
  return rows
}

function GearBaseStatSummary({ item }: { item: GearItem }) {
  const stats = gearBaseStats(item)
  if (typeof stats.minPhys === "number" && typeof stats.maxPhys === "number") {
    return (
      <span className="gear-base-stats">
        <span className="gear-base-stat">
          {t("ui.buildTab.physicalAttack")}{" "}
          <strong>
            {formatNumber(stats.minPhys)}~{formatNumber(stats.maxPhys)}
          </strong>
        </span>
      </span>
    )
  }
  if (typeof stats.minPhys === "number")
    return (
      <span className="gear-base-stats">
        <span className="gear-base-stat">
          {t("stat.minPhys")} <strong>{formatNumber(stats.minPhys)}</strong>
        </span>
      </span>
    )
  if (typeof stats.maxPhys === "number")
    return (
      <span className="gear-base-stats">
        <span className="gear-base-stat">
          {t("stat.maxPhys")} <strong>{formatNumber(stats.maxPhys)}</strong>
        </span>
      </span>
    )
  if (typeof stats.maxHp === "number" || typeof stats.physicalDefense === "number")
    return (
      <span className="gear-base-stats">
        {typeof stats.maxHp === "number" && (
          <span className="gear-base-stat">
            {t("stat.maxHp")} <strong>{formatNumber(stats.maxHp)}</strong>
          </span>
        )}
        {typeof stats.physicalDefense === "number" && (
          <span className="gear-base-stat">
            {t("stat.physicalDefense")} <strong>{formatNumber(stats.physicalDefense)}</strong>
          </span>
        )}
      </span>
    )
  return null
}

function GearAttributes({
  item,
  compact = false,
  suggestion,
  diff,
  attunementOriginChanged = false,
  plannerLayout = false,
}: {
  item: GearItem
  compact?: boolean
  suggestion?: PresentedItemSuggestion
  diff?: GearCardDiff
  attunementOriginChanged?: boolean
  plannerLayout?: boolean
}) {
  const rowSuggestions = useMemo(() => {
    const rows = new Map<number, PresentedItemSuggestion>()
    if (!suggestion) return rows
    const options = [...suggestion.options, ...(suggestion.retuneAlternative?.options ?? [])]
    for (let position = 0; position <= item.additionalAffixes.length; position += 1) {
      const matching = options.filter(option =>
        option.replacement
          ? option.changes.some(change => change.position === position) ||
            (position === 0 && option.changes.every(change => change.position > item.additionalAffixes.length))
          : option.position === position,
      )
      if (matching.length) rows.set(position, { ...suggestion, position, options: matching })
    }
    return rows
  }, [suggestion, item.additionalAffixes.length])

  const rowDiffAt = (kind: string, position: number): GearCardRowDiff | undefined => {
    if (!diff) return undefined
    switch (kind) {
      case "Base affix":
        return diff.baseAffix
      case "Affix":
        return diff.additionalAffixes[position - 1]
      case "Attunement":
        return diff.attunement
      default:
        return undefined
    }
  }

  return (
    <div className={`gear-attribute-list ${compact ? "compact" : ""}`}>
      {itemAttributes(item).map((row, position) => {
        const key = `${row.kind}-${position}`
        const rowSuggestion = rowSuggestions.get(position)
        if (row.kind !== "Attunement" && rowSuggestion)
          return <OptimizationSuggestion key={key} suggestion={rowSuggestion} label={row.label} value={row.value} />
        const rowDiff = rowDiffAt(row.kind, position)
        const originChanged = row.kind === "Attunement" && attunementOriginChanged
        if (row.kind === "Attunement" && plannerLayout) {
          const showAttunementBadge = Boolean(rowDiff && !(rowDiff.status === "changed" && rowDiff.previousLabel))
          return (
            <div
              className="gear-attribute gear-attunement-attribute gear-attunement-attribute--planner"
              data-diff-tone={rowDiff?.tone}
              data-diff-status={rowDiff?.status}
              data-diff-direction={rowDiff?.direction}
              data-diff-origin={originChanged ? "attunement" : undefined}
              key={key}
            >
              <div className="gear-attunement-header">
                <small>{t("ui.buildTab.attunement")}</small>
                {(row.value || showAttunementBadge) && (
                  <span className="gear-attribute-values">
                    {row.value && <strong>{row.value}</strong>}
                    {showAttunementBadge && rowDiff && <em className="gear-diff-badge">{rowDiff.badge}</em>}
                  </span>
                )}
              </div>
              <span className="gear-attunement-label">
                {row.label}
                {rowDiff?.previousLabel && (
                  <small className="gear-diff-previous">
                    {t("ui.gearPlanner.replacesAttunement", { name: rowDiff.previousLabel })}
                  </small>
                )}
              </span>
            </div>
          )
        }
        return (
          <div
            className={`gear-attribute ${row.kind === "Attunement" ? "gear-attunement-attribute" : ""}`}
            data-diff-tone={rowDiff?.tone}
            data-diff-status={rowDiff?.status}
            data-diff-direction={rowDiff?.direction}
            key={key}
          >
            <span>
              {row.kind === "Attunement" && <small>{t("ui.buildTab.attunement")}</small>}
              {row.label}
              {rowDiff?.previousLabel && (
                <small className="gear-diff-previous">
                  {t("ui.gearPlanner.replacesAttunement", { name: rowDiff.previousLabel })}
                </small>
              )}
            </span>
            {rowDiff ? (
              <span className="gear-attribute-values">
                {row.value && <strong>{row.value}</strong>}
                <em className="gear-diff-badge">{rowDiff.badge}</em>
              </span>
            ) : (
              row.value && <strong>{row.value}</strong>
            )}
          </div>
        )
      })}
      {diff?.removedAttunement && (
        <div
          className="gear-attribute gear-attunement-attribute gear-attunement-attribute--planner"
          data-diff-tone="attunement"
          data-diff-status="removed"
        >
          <div className="gear-attunement-header">
            <small>{t("ui.buildTab.attunement")}</small>
            <span className="gear-attribute-values">
              {diff.removedAttunement.value && (
                <strong>
                  <del>{diff.removedAttunement.value}</del>
                </strong>
              )}
              <em className="gear-diff-badge">{diff.removedAttunement.badge}</em>
            </span>
          </div>
          <span className="gear-attunement-label">
            <del>{diff.removedAttunement.label}</del>
          </span>
        </div>
      )}
    </div>
  )
}

function RelayedIndicator({ item }: { item?: GearItem }) {
  return item?.relayed ? (
    <span
      className="gear-relayed-indicator"
      aria-label={t("ui.buildTab.relayedGear")}
      title={t("ui.buildTab.relayedGear")}
    >
      <IconArrowUp size="1em" aria-hidden />
    </span>
  ) : null
}

/**
 * What one gear card holds, whichever grid it is in: a relayed badge, an optional heading line
 * above the name, the name with its level and base stats, a status column opposite them, the
 * affixes behind a separator, and a footer.
 *
 * The two grids ask different questions of the same object, so they differ only in what they put
 * in these slots. The equipped grid names the slot in the heading and leaves the status and
 * footer empty; the inventory grid adds usage information and fills the status and footer. A
 * value added to a slot therefore appears in both grids or neither, rather than in whichever one
 * happened to be written first.
 */
export type GearCardContent = {
  /** The item shown. A slot with nothing equipped passes nothing and gets the empty note. */
  item: GearItem | undefined
  /** The item's gear name, already resolved by the caller, which has the definition and locale. */
  name: string | undefined
  /** A line above the name. The equipped grid puts the slot here. */
  eyebrowLabel?: string
  emptyLabel?: string
  /** Usage information beside the slot label and relay indicator. */
  usageCount?: number
  /** The header's right-hand column, opposite the name. */
  status?: ReactNode
  /** Below the affix separator, pinned to the bottom of the card. */
  footer?: ReactNode
  /** The equipped grid runs its affixes closer to the separator, because it is the denser card. */
  compact?: boolean
  /** The explicitly requested suggestion for one affix row. */
  suggestion?: PresentedItemSuggestion
  /** Optional row-level diff metadata when comparing a planned piece against main gear. */
  diff?: GearCardDiff
  /** Marks the main card's attunement row subtly when the planned piece changes it. */
  attunementOriginChanged?: boolean
  /** Uses the Gear Planner's stacked attunement header layout without altering Build tab cards. */
  plannerLayout?: boolean
}

export function GearCard({
  item,
  name,
  eyebrowLabel,
  emptyLabel,
  usageCount,
  status,
  footer,
  compact = false,
  suggestion,
  diff,
  attunementOriginChanged = false,
  plannerLayout = false,
}: GearCardContent) {
  const displayName = item?.name?.trim() || name
  return (
    <div className="gear-card-body">
      {(eyebrowLabel || usageCount !== undefined || item?.relayed) && (
        <div className="gear-card-topline">
          {eyebrowLabel && <span className="gear-slot-name">{eyebrowLabel}</span>}
          {usageCount !== undefined && <strong>{displayName}</strong>}
          {usageCount !== undefined && (
            <small className="gear-card-usage">
              {t("ui.buildTab.usedIn")} {usageCount}{" "}
              {usageCount === 1 ? t("ui.buildTab.build") : t("ui.buildTab.buildCountNoun")}
            </small>
          )}
          <RelayedIndicator item={item} />
        </div>
      )}
      {item ? (
        <>
          <div className="gear-card-heading">
            <div className="gear-card-identity">
              {usageCount === undefined && <strong>{displayName}</strong>}
              <small data-diff-meta={diff?.metaChanged ? "changed" : undefined}>
                {item.level} {gearRarityLabel(item.rarity)}
              </small>
            </div>
            {status && (
              <div className="gear-card-status" data-gear-card-status="">
                {status}
              </div>
            )}
          </div>
          <GearBaseStatSummary item={item} />
          <GearAttributes
            item={item}
            compact={compact}
            suggestion={suggestion}
            diff={diff}
            attunementOriginChanged={attunementOriginChanged}
            plannerLayout={plannerLayout}
          />
        </>
      ) : (
        <span className="gear-empty">{emptyLabel ?? t("ui.buildTab.noGearEquipped")}</span>
      )}
      {footer && (
        <div className="gear-card-actions" data-gear-card-actions="">
          {footer}
        </div>
      )}
    </div>
  )
}

/**
 * A slot in the equipped grid. The whole card is the control that opens that slot's inventory,
 * so it is a button and it carries no actions of its own.
 */
export function EquippedGearCard(props: {
  slot: GearSlot
  slotLabel: string
  item: GearItem | undefined
  name: string | undefined
  selected: boolean
  /** A preset build's gear is fixed, so its slots cannot be opened. */
  disabled: boolean
  /** The explicitly requested suggestion for this item. */
  suggestion?: PresentedItemSuggestion
  onSelect: () => void
}) {
  const handleCardClick = (event: MouseEvent<HTMLDivElement>) => {
    if (props.disabled) return
    if (event.target instanceof Element && event.target.closest("button, a, input, select, textarea")) return
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed && selection.toString().length > 0) return
    props.onSelect()
  }

  return (
    // Keyboard and ARIA semantics live on the stretched trigger button below; this container
    // only delegates non-selection pointer clicks so users can highlight text on the card.
    <div
      role="presentation"
      className={`gear-card gear-card--select ${props.selected ? "gear-card--selected" : ""} ${props.disabled ? "gear-card--disabled" : ""}`}
      onClick={handleCardClick}
    >
      <button
        className="gear-card-select-trigger"
        type="button"
        data-testid={`equipped-${props.slot}`}
        aria-label={props.name ? `${props.slotLabel}: ${props.name}` : props.slotLabel}
        disabled={props.disabled}
        onClick={props.onSelect}
      />
      <GearCard
        item={props.item}
        name={props.name}
        eyebrowLabel={props.slotLabel}
        compact
        suggestion={props.suggestion}
      />
    </div>
  )
}

/**
 * An item in the selected slot's inventory. It is the reference item when it is the one equipped,
 * which is why the equipped state is stated in both the status and the action: the status says
 * what the item is, the action says there is nothing left to do to it.
 */
export function AvailableGearCard(props: {
  handle?: ReactNode
  item: GearItem
  name: string
  /** Equipped in the slot being shopped, and so the baseline the other cards are read against. */
  equipped: boolean
  usageCount: number
  /** Read alongside the equipped state, where a comparison against the equipped item would go. */
  status?: ReactNode
  onEquip: () => void
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
  /** The first click of the two-step delete, which changes the action into a confirmation. */
  deleting: boolean
  /**
   * Reports whether this card is on screen, so a candidate is measured once it can be read rather
   * than when the slot opens. The equipped card is the reading the others are compared against
   * and so has nothing to ask for, and the card that is measuring nothing should not hold an
   * observer open.
   */
  onVisibilityChange?: (visible: boolean) => void
}) {
  const { ref, visible } = useInViewport<HTMLElement>(Boolean(props.onVisibilityChange) && !props.equipped)
  const { onVisibilityChange } = props
  useEffect(() => {
    onVisibilityChange?.(visible)
  }, [onVisibilityChange, visible])

  const status = (
    <>
      {props.equipped && <span>{t("ui.buildTab.equippedGearStatus")}</span>}
      {props.status}
    </>
  )
  const footer = (
    <>
      {props.handle}
      <Button
        className="gear-card-equip"
        variant="primary"
        size="small"
        type="button"
        disabled={props.equipped}
        onClick={props.onEquip}
      >
        {props.equipped ? t("ui.buildTab.equippedGearStatus") : t("ui.buildTab.equip")}
      </Button>
      <Button
        aria-label={t("ui.buildTab.edit")}
        title={t("ui.buildTab.edit")}
        variant="secondary"
        size="small"
        iconOnly
        type="button"
        onClick={props.onEdit}
      >
        <IconEdit size="1em" aria-hidden />
      </Button>
      <Button
        aria-label={t("ui.app.duplicate")}
        title={t("ui.app.duplicate")}
        variant="secondary"
        size="small"
        iconOnly
        type="button"
        onClick={props.onDuplicate}
      >
        <IconCopy size="1em" aria-hidden />
      </Button>
      {/* Armed, the action is a warning rather than a trash can: an icon-only confirmation has no
          label to change, so the glyph and the variant are what say so. */}
      <Button
        aria-label={props.deleting ? t("ui.buildTab.confirmDeleteGear") : t("ui.buildTab.deleteGear")}
        title={props.deleting ? t("ui.buildTab.confirmDeleteGear") : t("ui.buildTab.deleteGear")}
        variant={props.deleting ? "danger" : "secondary"}
        size="small"
        iconOnly
        type="button"
        onClick={props.onDelete}
      >
        {props.deleting ? <IconAlertTriangle size="1em" aria-hidden /> : <IconTrash size="1em" aria-hidden />}
      </Button>
    </>
  )
  return (
    <article ref={ref} className={`gear-card gear-card--item ${props.equipped ? "gear-card--equipped" : ""}`}>
      <GearCard item={props.item} name={props.name} usageCount={props.usageCount} status={status} footer={footer} />
    </article>
  )
}
