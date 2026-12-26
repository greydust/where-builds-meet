import { IconArrowRight } from "@tabler/icons-react"
import { useMemo, useState } from "react"

import { resolveBuildStatState } from "@/application/buildStatState"
import { formatNumber, formatThroughput, formatThroughputDelta, throughputDeltaClass } from "@/application/formatting"
import type { MeasurementContext } from "@/calculations/rotationCalculationBundle"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import type { ThroughputReading } from "@/calculations/rotationWorkerTransport"
import { startSimulationComparison } from "@/calculations/simulationWorkerClient"
import { SimulationProgress } from "@/features/simulation/SimulationProgress"
import { SimulationRunControls } from "@/features/simulation/SimulationRunControls"
import { useSimulationTask } from "@/features/simulation/useSimulationRun"
import {
  attunementData,
  gearData,
  gearSlots,
  type BuildEntry,
  type GearInventory,
  type GearItem,
  type GearSlot,
} from "@/gear"
import { dataText, t } from "@/i18n"
import { Chip } from "@/ui/Chip"
import { Panel, PanelHeading } from "@/ui/Panel"

import { gearAttunementLabel } from "./GearEditor"
import {
  diffBuildStats,
  formatAttunementEntry,
  formatGearValue,
  formatPercentChange,
  formatSignedGearValue,
  formatSignedPercent,
  type GearValueDiff,
  type PlanChangesSummary,
  type SlotUpgradeImpact,
} from "./gearPlanDiff"
import type { useBuildMeasurements } from "./useBuildThroughputs"

import styles from "./gearPlanner.module.css"

export type PlannerMeasurementProps = {
  measurement: MeasurementContext
  rotation?: RotationRecord
  rotationName: string
}

type MeasuredEntry = ReturnType<typeof useBuildMeasurements>["measured"][number]

type AttunementSummaryRow =
  | { kind: "swap"; badge: string; from: string; to: string }
  | { kind: "value"; label: string; fromValue: string; toValue: string; deltaText: string; positive: boolean }

function attunementSummaryDetail(diff: GearValueDiff): AttunementSummaryRow | undefined {
  switch (diff.kind) {
    case "added":
      return {
        kind: "swap",
        badge: t("ui.gearPlanner.diffNew"),
        from: t("ui.app.none"),
        to: formatAttunementEntry(diff.planned),
      }
    case "removed":
      return {
        kind: "swap",
        badge: t("ui.gearPlanner.diffRemoved"),
        from: formatAttunementEntry(diff.current),
        to: t("ui.app.none"),
      }
    case "changed-key":
      return {
        kind: "swap",
        badge: t("ui.gearPlanner.diffChanged"),
        from: formatAttunementEntry(diff.current),
        to: formatAttunementEntry(diff.planned),
      }
    case "changed-value": {
      if (!diff.current || !diff.planned) return undefined
      const def = attunementData[diff.planned.key]
      const delta = diff.delta ?? diff.planned.value - diff.current.value
      const signed = formatSignedGearValue(delta, def)
      return {
        kind: "value",
        label: gearAttunementLabel(diff.planned.key),
        fromValue: formatGearValue(diff.current.value, attunementData[diff.current.key]),
        toValue: formatGearValue(diff.planned.value, def),
        deltaText: signed,
        positive: delta >= 0,
      }
    }
    case "same":
      return undefined
  }
}

function DpsComparison({
  current,
  planned,
  currentHps,
  plannedHps,
  hasCurrentGear,
  hasPlannedGear,
}: {
  current?: number
  planned?: number
  currentHps?: number
  plannedHps?: number
  hasCurrentGear: boolean
  hasPlannedGear: boolean
}) {
  const currentDps = hasCurrentGear ? current : 0
  const plannedDps = hasPlannedGear ? planned : undefined
  const delta =
    hasPlannedGear && currentDps !== undefined && plannedDps !== undefined ? plannedDps - currentDps : undefined
  const deltaText = delta !== undefined ? formatThroughputDelta(delta) : undefined
  const pctText = delta !== undefined ? formatPercentChange(delta, currentDps) : undefined
  const showHps = (currentHps ?? 0) > 0 || (plannedHps ?? 0) > 0
  const hpsDelta =
    showHps && hasPlannedGear && currentHps !== undefined && plannedHps !== undefined
      ? plannedHps - currentHps
      : undefined

  return (
    <div className={styles.summaryCards}>
      <div className={styles.metricTile} aria-label={t("ui.gearPlanner.currentGear")}>
        <h3>{t("ui.gearPlanner.currentGear")}</h3>
        <div className={styles.dpsReading} aria-live="polite">
          <strong>
            {currentDps === undefined ? "—" : formatThroughput(currentDps, currentDps === 0 ? 0 : undefined)}
          </strong>
        </div>
        {showHps && currentHps !== undefined && (
          <div className={styles.hpsReading}>
            <span>{t("system.hps")}</span>
            <strong>{formatThroughput(currentHps)}</strong>
          </div>
        )}
      </div>
      <div
        className={`${styles.metricTile} ${hasPlannedGear ? styles.metricTileActive : ""}`}
        aria-label={t("ui.gearPlanner.plan")}
      >
        <h3>{t("ui.gearPlanner.plan")}</h3>
        {hasPlannedGear ? (
          <>
            <div className={styles.dpsReading} aria-live="polite">
              <strong>
                {plannedDps === undefined ? "—" : formatThroughput(plannedDps, plannedDps === 0 ? 0 : undefined)}
              </strong>
              {delta !== undefined && deltaText && deltaText !== "0" && (
                <span className={`${styles.deltaPill} ${throughputDeltaClass(delta, "damage")}`}>
                  {deltaText}
                  {pctText ? ` (${pctText})` : ""}
                </span>
              )}
            </div>
            {showHps && plannedHps !== undefined && (
              <div className={styles.hpsReading}>
                <span>{t("system.hps")}</span>
                <strong>{formatThroughput(plannedHps)}</strong>
                {hpsDelta !== undefined && formatThroughputDelta(hpsDelta) !== "0" && (
                  <span className={throughputDeltaClass(hpsDelta, "healing")}>{formatThroughputDelta(hpsDelta)}</span>
                )}
              </div>
            )}
          </>
        ) : (
          <p className={styles.emptyMetricNote}>{t("ui.gearPlanner.planToCompareDps")}</p>
        )}
      </div>
    </div>
  )
}

export function GearPlannerDpsPanel({
  build,
  gearItems,
  hasCurrentGear,
  plannedInventory,
  planName,
  changesSummary,
  completedCount,
  remainingAttunementSwaps,
  currentReading,
  plannedReading,
  currentMeasured,
  plannedMeasured,
  slotImpacts,
  onSelectSlot,
  measurement,
  rotation,
  rotationName,
}: PlannerMeasurementProps & {
  build: BuildEntry
  gearItems: GearItem[]
  hasCurrentGear: boolean
  plannedInventory: GearInventory | undefined
  planName: string
  changesSummary: PlanChangesSummary
  completedCount: number
  remainingAttunementSwaps: number
  currentReading?: ThroughputReading
  plannedReading?: ThroughputReading
  currentMeasured?: MeasuredEntry
  plannedMeasured?: MeasuredEntry
  slotImpacts: readonly SlotUpgradeImpact[]
  onSelectSlot?: (slot: GearSlot) => void
}) {
  const gearPresence = { hasCurrentGear, hasPlannedGear: plannedInventory !== undefined }
  const currentBundle = currentMeasured?.bundle
  const plannedBundle = plannedMeasured?.bundle
  const comparisonKey = `${currentMeasured?.cacheKey ?? ""}|${plannedMeasured?.cacheKey ?? ""}`
  const [count, setCount] = useState("100")
  const [result, setResult] = useState<{ key: string; current: number; planned: number }>()
  const { progress, running, error, run } = useSimulationTask(
    currentBundle && plannedBundle
      ? (runCount, onProgress) => startSimulationComparison(currentBundle, plannedBundle, runCount, onProgress)
      : undefined,
    dps => setResult({ key: comparisonKey, ...dps }),
    2,
  )

  const statChanges = useMemo(() => {
    if (!plannedInventory) return []
    const activeOverrides =
      measurement.buildSetupOverrides?.buildId === build.id ? measurement.buildSetupOverrides.overrides : undefined
    const sharedInput = {
      build,
      gearItems,
      settings: measurement.environment.settings,
      statOverrides: measurement.statOverrides,
      attunementOverrides: measurement.attunementOverrides,
      setupSelections: measurement.environment.setupSelections,
      pathId: measurement.environment.pathId,
      buildSetupOverrides: activeOverrides,
    }
    const currentState = resolveBuildStatState(sharedInput)
    const plannedState = resolveBuildStatState({ ...sharedInput, gearInventory: plannedInventory })
    return diffBuildStats(currentState, plannedState, measurement.environment.settings, measurement.environment.pathId)
  }, [build, gearItems, plannedInventory, measurement])

  const allCompleted = changesSummary.modifiedSlotCount > 0 && completedCount >= changesSummary.modifiedSlotCount
  const hasPriorityPanel = slotImpacts.length >= 2 || (slotImpacts.length === 1 && completedCount > 0) || allCompleted
  const hasAttunementPanel = changesSummary.attunementChanges.length > 0
  const hasStatsPanel = statChanges.length > 0
  const detailCount = Number(hasPriorityPanel) + Number(hasAttunementPanel) + Number(hasStatsPanel)
  const statsSpanFull = hasStatsPanel && detailCount !== 2
  const prioritySpanFull = hasPriorityPanel && detailCount === 1
  const attunementSpanFull = hasAttunementPanel && detailCount === 1

  return (
    <div className={styles.setupStack}>
      <Panel className={`build-setup-panel ${styles.summaryGroup}`} aria-label={t("system.dps")}>
        <PanelHeading>
          <div>
            <h2>{t("system.dps")}</h2>
            {rotation && <p>{rotationName}</p>}
          </div>
          {changesSummary.modifiedSlotCount > 0 && (
            <div className={styles.summaryChipGroup}>
              <Chip className={styles.slotSummaryChip}>
                {completedCount > 0
                  ? t("ui.gearPlanner.obtainedSlotsCount", {
                      count: completedCount,
                      total: changesSummary.modifiedSlotCount,
                    })
                  : t("ui.gearPlanner.modifiedSlotsCount", {
                      count: changesSummary.modifiedSlotCount,
                      total: gearSlots.length,
                    })}
              </Chip>
              {remainingAttunementSwaps > 0 && (
                <Chip className={styles.attunementSummaryChip}>
                  {t("ui.gearPlanner.attunementCountBadge", { count: remainingAttunementSwaps })}
                </Chip>
              )}
            </div>
          )}
        </PanelHeading>
        <DpsComparison
          {...gearPresence}
          current={currentReading?.dps}
          planned={plannedReading?.dps}
          currentHps={currentReading?.hps}
          plannedHps={plannedReading?.hps}
        />
      </Panel>

      <Panel className={`build-setup-panel ${styles.summaryGroup}`} aria-label={t("ui.app.simulation")}>
        <PanelHeading>
          <div>
            <h2>{t("ui.app.simulation")}</h2>
            <p>{planName}</p>
          </div>
        </PanelHeading>
        <SimulationRunControls
          count={count}
          disabled={(!currentBundle || !plannedBundle) && !running}
          running={running}
          onCountChange={setCount}
          onRun={() => void run(count)}
        />
        {running && <SimulationProgress completed={progress.completed} total={progress.total} />}
        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        {result?.key === comparisonKey && (
          <DpsComparison {...gearPresence} current={result.current} planned={result.planned} />
        )}
      </Panel>

      {hasPriorityPanel && (
        <Panel
          className={`build-setup-panel ${styles.summaryGroup} ${prioritySpanFull ? styles.fullSpanPanel : ""}`}
          aria-label={t("ui.gearPlanner.upgradePriority")}
        >
          <PanelHeading>
            <h2>{t("ui.gearPlanner.upgradePriority")}</h2>
            {!allCompleted && (
              <Chip className={styles.slotSummaryChip}>
                {t("ui.gearPlanner.remainingCount", { count: slotImpacts.length })}
              </Chip>
            )}
          </PanelHeading>
          {allCompleted ? (
            <p className={styles.emptyMetricNote}>{t("ui.gearPlanner.allSlotsObtained")}</p>
          ) : (
            <ol className={styles.priorityList}>
              {slotImpacts.map(entry => {
                const slotLabel = dataText(`system.gearSlot.${entry.slot}`, gearData.slots[entry.slot])
                const deltaText = formatThroughputDelta(entry.dpsDelta)
                const pctText = formatSignedPercent(entry.pctDelta)
                const isZero = deltaText === "0"
                return (
                  <li key={entry.slot} className={styles.priorityItem}>
                    <button
                      type="button"
                      className={styles.priorityRowButton}
                      onClick={() => onSelectSlot?.(entry.slot)}
                    >
                      <span className={styles.prioritySlotGroup}>
                        <span className={styles.priorityRank}>{`#${entry.rank}`}</span>
                        <strong>{slotLabel}</strong>
                        {entry.hasAttunementTypeChange && (
                          <span className={styles.priorityAttuneTag}>{t("ui.gearPlanner.attunementDiffBadge")}</span>
                        )}
                      </span>
                      <span className={styles.statDiffValues}>
                        {pctText && <small>{pctText}</small>}
                        <strong className={isZero ? styles.mutedDelta : throughputDeltaClass(entry.dpsDelta, "damage")}>
                          {deltaText}
                        </strong>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
        </Panel>
      )}

      {hasAttunementPanel && (
        <Panel
          className={`build-setup-panel ${styles.summaryGroup} ${attunementSpanFull ? styles.fullSpanPanel : ""}`}
          aria-label={t("ui.gearPlanner.attunementChanges")}
        >
          <PanelHeading>
            <h2>{t("ui.gearPlanner.attunementChanges")}</h2>
            <Chip className={remainingAttunementSwaps > 0 ? styles.attunementSummaryChip : styles.slotSummaryChip}>
              {changesSummary.attunementChangedCount}
            </Chip>
          </PanelHeading>
          <ul className={styles.attunementChangeList}>
            {changesSummary.attunementChanges.map(({ slot, diff }) => {
              const detail = attunementSummaryDetail(diff.attunement)
              if (!detail) return null
              const slotLabel = dataText(`system.gearSlot.${slot}`, gearData.slots[slot])
              if (detail.kind === "swap") {
                return (
                  <li key={slot} className={styles.attunementSwapRow} data-diff-status={diff.attunement.kind}>
                    <div className={styles.attunementChangeHeader}>
                      <strong>{slotLabel}</strong>
                      <span className={styles.attunementBadge}>{detail.badge}</span>
                    </div>
                    <div className={styles.attunementChangeValues}>
                      <span className={styles.attunementFrom}>{detail.from}</span>
                      <IconArrowRight size="0.875rem" stroke={2} className={styles.inlineArrow} aria-hidden />
                      <span className={styles.attunementTo}>{detail.to}</span>
                    </div>
                  </li>
                )
              }
              return (
                <li key={slot} className={styles.attunementValueRow} data-diff-status={diff.attunement.kind}>
                  <span className={styles.attunementValueLabel}>
                    <strong>{slotLabel}</strong>
                    <small>{detail.label}</small>
                  </span>
                  <span className={styles.statDiffValues}>
                    <small>
                      {detail.fromValue}
                      <IconArrowRight size="0.75rem" stroke={2} className={styles.inlineArrow} aria-hidden />
                      {detail.toValue}
                    </small>
                    <strong className={detail.positive ? "damage-positive" : "damage-negative"}>
                      {detail.deltaText}
                    </strong>
                  </span>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      {hasStatsPanel && (
        <Panel
          className={`build-setup-panel ${styles.summaryGroup} ${statsSpanFull ? styles.fullSpanPanel : ""}`}
          aria-label={t("ui.gearPlanner.statChanges")}
        >
          <PanelHeading>
            <h2>{t("ui.gearPlanner.statChanges")}</h2>
          </PanelHeading>
          <ul className={`${styles.statDiffList} ${statsSpanFull ? styles.statDiffListMultiCol : ""}`}>
            {statChanges.map(row => {
              const effectiveZero = formatNumber(Math.abs(row.delta), 2) === "0"
              const showUncapped =
                effectiveZero &&
                row.uncappedCurrent !== undefined &&
                row.uncappedPlanned !== undefined &&
                row.uncappedDelta !== undefined
              const fromVal = showUncapped ? row.uncappedCurrent! : row.current
              const toVal = showUncapped ? row.uncappedPlanned! : row.planned
              const shownDelta = showUncapped ? row.uncappedDelta! : row.delta
              const formattedDelta = formatNumber(Math.abs(shownDelta), 2)
              const signed = formattedDelta === "0" ? "0" : `${shownDelta > 0 ? "+" : "-"}${formattedDelta}${row.unit}`
              const deltaClass =
                showUncapped || formattedDelta === "0" ? styles.mutedDelta : throughputDeltaClass(shownDelta, "damage")
              return (
                <li key={row.id} className={styles.statDiffRow}>
                  <span className={styles.statDiffLabel}>
                    {row.label}
                    {row.overcapped && <em className={styles.overcapBadge}>{t("ui.gearPlanner.overcapped")}</em>}
                  </span>
                  <span className={styles.statDiffValues}>
                    <small>
                      {formatNumber(fromVal, 2)}
                      {row.unit}
                      <IconArrowRight size="0.75rem" stroke={2} className={styles.inlineArrow} aria-hidden />
                      {formatNumber(toVal, 2)}
                      {row.unit}
                    </small>
                    <strong className={deltaClass}>{signed}</strong>
                  </span>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}
    </div>
  )
}
