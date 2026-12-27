import {
  IconChevronDown,
  IconChevronRight,
  IconChevronUp,
  IconClockPin,
  IconCopy,
  IconEdit,
  IconPlus,
  IconPointFilled,
  IconX,
} from "@tabler/icons-react"
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type SetStateAction,
} from "react"

import { EditorExtension } from "@/access/EditorExtension"
import { logout, useAccess } from "@/access/session"
import {
  innerWayConditionsFor,
  innerWayEffectRulesFor,
  selectableRotationSkillGroups,
} from "@/application/characterComposition"
import { baselineMetricsWithPreviousComparisons } from "@/application/comparison"
import type { CharacterState, PathId } from "@/application/contracts"
import {
  formatThroughput,
  formatThroughputDelta,
  formatNumber,
  formatResourceRange,
  interruptDescriptionText,
  skillCategoryLabel,
  skillDisplayName,
  throughputDeltaClass,
} from "@/application/formatting"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { combatDefinitionsFor, type PreviewId } from "@/application/gameData/previews"
import { rotationEventDisplayName } from "@/application/gameData/rotationEffects"
import { breakthroughProfile, typedSystemStats } from "@/application/gameData/setup"
import {
  dotEffectIds,
  manualBuffDefinitions,
  manualDebuffDefinitions,
  rotationActionOptionIds,
  rotationEventOptionIds,
  withExpectedOutcomeBuffPlates,
  withExpectedDebuffPlates,
} from "@/application/gameData/skills"
import {
  buildGraduationBundleSet,
  selectHighestGraduationResult,
  type GraduationPresetEnvironment,
} from "@/application/graduation"
import { initialRotationEditorState } from "@/application/persistence/rotations"
import { calculationStatusLabel } from "@/application/results/calculationStatusLabel"
import { RotationActionBreakdownValue } from "@/application/results/DamageBreakdownValue"
import { RotationSkillName } from "@/application/results/RotationSkillName"
import { rotationBranchChecks } from "@/application/rotationBranches"
import {
  baseSkillCastTime,
  createRotationId,
  eventDefaultDuration,
  migrateRotation,
  normalizeStartAction,
  rotationAvailableForWeapons,
  rotationRecordForEntry,
} from "@/application/rotationCatalog"
import {
  rotationSkillAliasLabel,
  rotationSkillAliases,
  rotationSkillAliasValue,
} from "@/application/rotationSkillAliases"
import { calculationFingerprint, rotationBundleFingerprint } from "@/calculations/calculationFingerprint"
import {
  automaticQiProfile,
  bossDefinitionFor,
  resolveTargetMaxHP,
  resolveTargetCategory,
  TARGET_CATEGORIES,
  targetProfiles,
  targetAutoAttackEnabled,
  targetAttackPatterns,
  type TargetCategory,
  normalizeEnemyCount,
  resolvePing,
  resolveTargetType,
  type TargetType,
} from "@/calculations/combatDefaults"
import { isRotationHitModifier, type RotationHitModifier } from "@/calculations/damage"
import { firstUnaffordableVitalityCast, type EditorTimelineResult } from "@/calculations/editorTimeline"
import { buildRotationCalculationBundle, type CalculationSubject } from "@/calculations/rotationCalculationBundle"
import {
  type RotationActionBreakdown,
  type RotationSimulationBundle,
  type RotationSimulationResult,
} from "@/calculations/rotationCalculator"
import { emptyRotationBreakdown, type RotationMetrics, type RotationPriority } from "@/calculations/rotationMetrics"
import {
  editableCastTimeMaximum,
  editableCastTimeMinimum,
  isControlEvent,
  editableCastTimeRequired,
  expandedSkillInterruptOptions,
  skillOutcomeActions,
  skillHasTimelineEvents,
  isFixedTimeEvent,
  mergeEffectDefinition,
  type RotationRecord,
  type RotationStep,
  type TimelineRow,
} from "@/calculations/rotationTimeline"
import { sameEditorRevision, type EditorRevision } from "@/editorTimelinePreview"
import { ExportSelection, TransferSelectionDialog } from "@/features/transfer/ExportSelection"
import { transferItemGroup } from "@/features/transfer/transferItemGroup"
import { gameText, getLocale, t } from "@/i18n"
import { publishNotice, dismissNotice } from "@/notices"
import { reorderVisible } from "@/reorder"
import { ReorderList, ReorderRow } from "@/ReorderList"
import { displayEntryKey, visibleTimelineEffects } from "@/rotationDisplay"
import {
  attachedEventPhase,
  attachedEventSiblingIndex,
  attachedTargetForStep,
  canUseRotationStart,
  canUseRotationStartAction,
  canUseRotationStartAt,
  isAutomaticDelay,
  isRuntimeAttachedEvent,
  moveEventToAttachmentTarget,
  normalizeRotationStart,
  reorderAttachedEventWithinTarget,
  resolveAttachmentTargetIndex,
  supportsEventStartTime,
  type RotationAttachmentTarget,
} from "@/rotationEditing"
import { exportRotationEntries, mergeImportedRotationEntries, type RotationEntry } from "@/rotationTransfer"
import {
  canFollowInterrupt,
  rotationInterrupts,
  skillCastDefinitions,
  skillInterruptKey,
  skillInterruptPoint,
  type InterruptContext,
  type SkillInterruptDescription,
} from "@/skillInterrupts"
import { resolveSkillCalculationDefinitions, type SkillOverrides } from "@/skillOverrides"
import { useDpsStore } from "@/stores/dpsStore"
import { useLoadoutStore } from "@/stores/loadoutStore"
import { useRotationStore } from "@/stores/rotationStore"
import { useSettingsStore } from "@/stores/settingsStore"
import { type WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { CalculationStatus } from "@/ui/CalculationStatus"
import { NumberInput } from "@/ui/NumberInput"

function SkillWalkControl({
  goal,
  onChange,
}: {
  goal: number | null | undefined
  onChange?: (distance: number | null) => void
}) {
  if (!onChange) {
    return (
      <span className="rotation-walk-summary">
        {goal == null ? t("ui.app.standStill") : `${t("ui.app.moveTo")} ${formatNumber(goal)}${t("ui.app.m")}`}
      </span>
    )
  }
  return (
    <span className="rotation-walk-control">
      <select
        className="rotation-effect-select"
        aria-label={t("ui.app.distance")}
        value={goal == null ? "stand" : "move"}
        onChange={event => onChange(event.currentTarget.value === "move" ? 1.5 : null)}
      >
        <option value="move">{t("ui.app.moveTo")}</option>
        <option value="stand">{t("ui.app.standStill")}</option>
      </select>
      {goal != null && (
        <span className="rotation-distance-input-wrap">
          <NumberInput
            className="rotation-event-time"
            min={0}
            step="any"
            allowEmpty
            aria-label={t("ui.app.distanceAfterMove")}
            value={goal}
            onCommit={value => {
              if (value !== undefined && value !== goal) onChange(value)
            }}
          />
          <span>{t("ui.app.m")}</span>
        </span>
      )}
    </span>
  )
}

function rotationEntryDisplayName(entry: RotationEntry) {
  const name = entry.rotation.name || t("ui.app.unnamedRotation")
  return entry.isDefault ? gameText(name) : name
}

function interruptTimingText(time: number, description?: SkillInterruptDescription) {
  const seconds = `${formatNumber(time, 3)}${t("ui.app.s")}`
  return description ? `${seconds} · ${interruptDescriptionText(description)}` : seconds
}

const EMPTY_ACTION_BREAKDOWNS: Record<string, RotationActionBreakdown> = {}
const EMPTY_CAST_DISPLAY: { skillExpectedStacks: undefined; skillBreakdown: RotationActionBreakdown } = {
  skillExpectedStacks: undefined,
  skillBreakdown: { physical: 0, bellstrike: 0, stonesplit: 0, silkbind: 0, bamboocut: 0, total: 0 },
}

function interruptOptionText(row: TimelineRow, point: ReturnType<typeof expandedSkillInterruptOptions>[number]) {
  if (row.pendingCalculation || row.skipped) return interruptDescriptionText(point.description)
  const resolved = row.interruptTimes?.get(point.key)
  return resolved === undefined
    ? interruptDescriptionText(point.description)
    : interruptTimingText(resolved, point.description)
}

function hitModifierText(modifier: RotationHitModifier | undefined) {
  switch (modifier) {
    case "critical":
      return t("ui.app.forceCritical")
    case "affinity":
      return t("ui.app.forceAffinity")
    case "miss":
      return t("ui.app.forceMiss")
    default:
      return t("ui.app.default")
  }
}
import { Chip } from "@/ui/Chip"
import { Panel } from "@/ui/Panel"
import { Tooltip } from "@/ui/Tooltip"

import { RotationEnemyCountField } from "./RotationEnemyCountField"
import { RotationOverrideField } from "./RotationOverrideField"
import { RotationSkillPicker, type SkillPickerGroup } from "./RotationSkillPicker"
import { useRotationTimelineDisplay } from "./useRotationTimelineDisplay"
import { useVirtualRowWindow } from "./useVirtualRowWindow"

/**
 * Finds a currently rendered row by its window key, without building a CSS selector.
 * The windowing wrapper carries the key, but the inner row is what scroll anchoring
 * measures, so that is what is returned.
 */
function renderedRowFor(container: HTMLElement, key: string): HTMLElement | null {
  for (const node of container.querySelectorAll<HTMLElement>("[data-window-key]")) {
    if (node.dataset.windowKey !== key) continue
    return node.querySelector<HTMLElement>(".rotation-table-row") ?? node
  }
  return null
}

function rotationUsesEndurance(timeline: readonly TimelineRow[]): boolean {
  return timeline.some(
    row =>
      (row.timelineResourceSummary?.Endurance?.consumed ?? 0) > 0 ||
      row.actions.some(
        action =>
          action.value === "Endurance" &&
          typeof action.type === "string" &&
          ["consumeResource", "addResource", "setResource"].includes(action.type),
      ),
  )
}

function useRotationInterruptChecks(...args: Parameters<typeof rotationInterrupts>) {
  const [steps, skills, weapon, timeline, category] = args
  return useMemo(
    () => rotationInterrupts(steps, skills, weapon, timeline, category),
    [steps, skills, weapon, timeline, category],
  )
}

function useRotationComboChecks(timeline: readonly TimelineRow[] | undefined) {
  return useMemo(() => {
    const unavailable = new Map<number, Set<string>>()
    const invalid = new Set<number>()
    for (const row of timeline ?? []) {
      if (row.kind !== "rotation" || row.rotationIndex === undefined) continue
      if (row.unavailableComboSkills) unavailable.set(row.rotationIndex, new Set(row.unavailableComboSkills))
      if (row.invalidCombo) invalid.add(row.rotationIndex)
    }
    return { unavailable, invalid }
  }, [timeline])
}

function useRotationBranchChecks(steps: readonly RotationStep[], skills: Parameters<typeof rotationBranchChecks>[1]) {
  return useMemo(() => rotationBranchChecks(steps, skills), [steps, skills])
}

function useRotationSkillPickerGroups(
  skills: Parameters<typeof rotationInterrupts>[1],
  before: ReadonlyMap<number, InterruptContext>,
  unavailableCombos: ReadonlyMap<number, ReadonlySet<string>>,
  branches: ReturnType<typeof rotationBranchChecks>,
  skillAliases: ReturnType<typeof rotationSkillAliases>,
  skillPickerGroups: SkillPickerGroup[],
) {
  return useMemo(() => {
    return (stepIndex: number | undefined) => {
      if (stepIndex === undefined) return skillPickerGroups
      const interrupt = before.get(stepIndex)
      const combo = unavailableCombos.get(stepIndex)
      const disabledOptions: SkillPickerGroup["options"] = []
      const groups = skillPickerGroups.map(group => ({
        label: group.label,
        options: group.options.flatMap(option => {
          const id = skillAliases.byValue.get(option.value)?.first.skill ?? option.value
          if (!skills[id]) return [option]
          if (combo?.has(id) || !canFollowInterrupt(interrupt, id, skills[id])) {
            disabledOptions.push({ ...option, disabled: true })
            return []
          }
          return [branches.conflicts(id, stepIndex) ? { ...option, disabled: true } : option]
        }),
      }))
      if (disabledOptions.length) groups.push({ label: t("ui.app.unavailable"), options: disabledOptions })
      return groups
    }
  }, [skills, before, unavailableCombos, branches, skillAliases, skillPickerGroups])
}

function useSkillModifierOptions(
  skills: Parameters<typeof expandedSkillInterruptOptions>[1],
  effects: Parameters<typeof skillOutcomeActions>[2],
  steps: readonly RotationStep[],
  timeline: readonly TimelineRow[],
) {
  return useMemo(() => {
    const ids = new Set<string>()
    const routeIds = new Set<string>()
    const addSkill = (step: RotationStep) => {
      if (step.type !== "skill" || !step.skill) return
      ids.add(step.skill)
      const routeId = skillInterruptPoint(step, skills[step.skill], skills)?.route?.legacySkillId
      if (routeId) routeIds.add(routeId)
    }
    for (const step of steps) addSkill(step)
    for (const row of timeline) if (row.kind === "rotation") addSkill(row.step)
    const optionsBySkill = new Map<string, ReturnType<typeof expandedSkillInterruptOptions>>()
    const outcomesBySkill = new Map<string, ReturnType<typeof skillOutcomeActions>>()
    for (const id of ids) {
      const options = expandedSkillInterruptOptions(id, skills)
      if (options.length || skillHasTimelineEvents(id, skills)) optionsBySkill.set(id, options)
      outcomesBySkill.set(id, skillOutcomeActions(id, skills, effects))
    }
    if (routeIds.size) {
      const routeSkills = skillCastDefinitions(skills)
      for (const id of routeIds) outcomesBySkill.set(id, skillOutcomeActions(id, routeSkills, effects))
    }
    return { optionsBySkill, outcomesBySkill }
  }, [skills, effects, steps, timeline])
}

function useCastDisplayByRow(
  timeline: readonly TimelineRow[],
  damageRowsByOwner: ReadonlyMap<string, readonly TimelineRow[]>,
  workerActionBreakdowns: Readonly<Record<string, RotationActionBreakdown>>,
) {
  return useMemo(() => {
    type CastDisplay = {
      skillExpectedStacks?: { time: number; buffs?: Record<string, number>; debuffs?: Record<string, number> }
      skillBreakdown: RotationActionBreakdown
    }
    const displays = new Map<TimelineRow, CastDisplay>()
    for (const row of timeline) {
      if (row.kind !== "rotation" || row.step.type !== "skill") continue
      const skillDamageRows = damageRowsByOwner.get(row.id) ?? [row]
      const skillExpectedStacks = skillDamageRows.reduce<
        { time: number; buffs?: Record<string, number>; debuffs?: Record<string, number> } | undefined
      >((earliest, damageRow) => {
        let next = earliest
        damageRow.actions.forEach((action, damageIndex) => {
          if (action.type !== "damage") return
          const expectedBuffStacks = workerActionBreakdowns[`${damageRow.id}:${damageIndex}`]?.expectedBuffStacks
          const expectedDebuffStacks = damageRow.actionStates[damageIndex]?.expectedDebuffStacks
          if (!expectedBuffStacks && !expectedDebuffStacks) return
          const time = damageRow.startTime + Number(action.time ?? 0)
          if (!next || time < next.time) next = { time, buffs: expectedBuffStacks, debuffs: expectedDebuffStacks }
        })
        return next
      }, undefined)
      const skillBreakdown = skillDamageRows.reduce<RotationActionBreakdown>(
        (skillTotal, damageRow) =>
          damageRow.actions.reduce<RotationActionBreakdown>((total, action, damageIndex) => {
            if (action.type !== "damage" && action.type !== "replay" && action.type !== "heal") return total
            const breakdown = workerActionBreakdowns[`${damageRow.id}:${damageIndex}`]
            if (!breakdown) return total
            const physicalHealing = (total.healing?.physical ?? 0) + (breakdown.healing?.physical ?? 0)
            const silkbindHealing = (total.healing?.silkbind ?? 0) + (breakdown.healing?.silkbind ?? 0)
            const totalHealing = (total.healing?.total ?? 0) + (breakdown.healing?.total ?? 0)
            return {
              physical: total.physical + breakdown.physical,
              bellstrike: total.bellstrike + breakdown.bellstrike,
              stonesplit: total.stonesplit + breakdown.stonesplit,
              silkbind: total.silkbind + breakdown.silkbind,
              bamboocut: total.bamboocut + breakdown.bamboocut,
              total: total.total + breakdown.total,
              ...(totalHealing > 0
                ? { healing: { physical: physicalHealing, silkbind: silkbindHealing, total: totalHealing } }
                : {}),
            }
          }, skillTotal),
        { physical: 0, bellstrike: 0, stonesplit: 0, silkbind: 0, bamboocut: 0, total: 0 } as RotationActionBreakdown,
      )
      displays.set(row, { skillExpectedStacks, skillBreakdown })
    }
    return displays
  }, [damageRowsByOwner, timeline, workerActionBreakdowns])
}

export function RotationEditorTab({
  character,
  pathId,
  devMode,
  active,
  windowRows,
  defaultRotationId,
  selectedRotationId,
  skillOverrides,
  previewId,
  onSelectRotationWeapons,
  onActiveRotationChange,
}: {
  character: CharacterState
  pathId: PathId
  devMode: boolean
  /** Whether this tab is the visible one. Hidden tabs keep their scroll offset across engines. */
  active: boolean
  windowRows: boolean
  defaultRotationId: string
  selectedRotationId: string
  skillOverrides: SkillOverrides
  previewId: PreviewId | null
  onSelectRotationWeapons: (weapons: [WeaponId, WeaponId], rotationId: string) => boolean
  onActiveRotationChange: (id: string) => void
}) {
  const {
    stats: displayedCharacterStats,
    baseStats: rawCharacterStats,
    rawStats: talentFormulaStats,
    attunementStats,
    settings,
    enemy,
    innerWayRevision: _innerWayRevision,
    setupSelections,
    gearStatEffect,
    buildSetup,
  } = character
  const rotationSkillGroups = useMemo(() => selectableRotationSkillGroups(settings.weapons), [settings.weapons])
  const rotationSkillIds = useMemo(() => rotationSkillGroups.flatMap(group => group.skillIds), [rotationSkillGroups])
  const innerWayConditions = useMemo(
    () => innerWayConditionsFor(buildSetup.innerWays, undefined),
    [buildSetup.innerWays],
  )
  const soloLevel = breakthroughProfile(settings).soloLevel
  const preview = useMemo(() => combatDefinitionsFor(previewId), [previewId])
  const innerWayEffectRules = useMemo(
    () => innerWayEffectRulesFor(buildSetup.innerWays, soloLevel, preview),
    [buildSetup.innerWays, soloLevel, preview],
  )
  const calculationDefinitions = useMemo(
    () =>
      resolveSkillCalculationDefinitions(
        preview.skillMaps,
        preview.effectDefinitions,
        preview.dotDefinitions,
        skillOverrides,
      ),
    [preview, skillOverrides],
  )
  const skillAliases = useMemo(
    () => rotationSkillAliases(calculationDefinitions.skills),
    [calculationDefinitions.skills],
  )
  const manualEffectMaxStacks = useMemo(() => {
    const maxStacks = new Map<string, number>()
    for (const [id, definition] of Object.entries(calculationDefinitions.effectDefinitions)) {
      const modifiedDefinition = innerWayEffectRules.reduce((current, rule) => {
        if (rule.target !== id || !rule.modify || rule.requirement !== undefined) return current
        return mergeEffectDefinition(current, rule.modify)
      }, definition)
      maxStacks.set(id, modifiedDefinition.maxStack ?? 1)
    }
    return maxStacks
  }, [calculationDefinitions.effectDefinitions, innerWayEffectRules])
  const [importPreview, setImportPreview] = useState<RotationEntry[]>()
  const rotationEntries = useRotationStore(state => state.entries)
  const updateRotationEntries = useRotationStore(state => state.updateEntries)
  const persistEntries = useRotationStore(state => state.persistEntries)
  const globalDebuffs = useLoadoutStore(state => state.globalDebuffs)
  const [initialState] = useState(() =>
    initialRotationEditorState(devMode, selectedRotationId || defaultRotationId, settings.weapons, previewId),
  )
  const savedRotationSnapshotsRef = useRef<Map<string, RotationRecord> | null>(null)
  if (savedRotationSnapshotsRef.current === null)
    savedRotationSnapshotsRef.current = new Map(
      rotationEntries.map(entry => [entry.id, JSON.parse(JSON.stringify(entry.rotation)) as RotationRecord]),
    )
  const [editingRotationId, setEditingRotationId] = useState(initialState.activeId)
  const rotationNameInputRef = useRef<HTMLInputElement>(null)
  const [rotation, setRotation] = useState<RotationRecord>(() => migrateRotation(initialState.rotation))
  const [editorStepReplacements] = useState(() => new WeakMap<RotationStep, RotationStep>())
  const [startAnchor, setStartAnchor] = useState<{ rowId: string; actionIndex?: number }>(initialState.startAnchor)
  const [expandedSkillRows, setExpandedSkillRows] = useState<Set<string>>(() => new Set())
  const [editingName, setEditingName] = useState(false)
  const setStatus = (message: string) => {
    if (message) publishNotice({ id: "rotation-save", message })
    else dismissNotice("rotation-save")
  }
  const [error, setError] = useState("")
  const [eventTimeDrafts, setEventTimeDrafts] = useState<Record<string, string>>({})
  const [eventDurationDrafts, setEventDurationDrafts] = useState<Record<string, string>>({})
  const [eventDistanceDrafts, setEventDistanceDrafts] = useState<Record<string, string>>({})
  const [eventHPDrafts, setEventHPDrafts] = useState<Record<string, string>>({})
  // The context a result was calculated under is kept beside it, so the toolbar can tell a
  // result that still describes the current inputs from one the pending calculation is about
  // to replace, without fingerprinting every listed rotation on each render.
  const [rotationResults, setRotationResults] = useState<
    Record<string, { key: string; context: string; result: RotationSimulationResult }>
  >({})
  const rotationResultsRef = useRef(rotationResults)
  const editorPreviewRequestSequenceRef = useRef(0)
  const baselineRequestSequenceRef = useRef(0)
  const graduationFingerprintRef = useRef<string | null>(null)
  const [readableDialogOpen, setReadableDialogOpen] = useState(false)
  const { view } = useAccess()
  const [extensionOpen, setExtensionOpen] = useState(false)
  const previewOpen = Boolean(extensionOpen && view && active)
  if (extensionOpen && (!view || !active)) setExtensionOpen(false)
  const [previewTimeline, setPreviewTimeline] = useState<TimelineRow[]>()
  const [readableCopyStatus, setReadableCopyStatus] = useState("")
  const readableDialogRef = useRef<HTMLDialogElement>(null)
  const readableTextRef = useRef<HTMLTextAreaElement>(null)
  const rotationImportInputRef = useRef<HTMLInputElement>(null)
  const rotationScrollRef = useRef<HTMLDivElement>(null)
  const rotationStepListRef = useRef<HTMLDivElement>(null)
  // The tab wrapper is `display: none` while another tab is active, which drops the
  // scroll box. Chromium keeps the offset across that and Firefox does not, so the last
  // rendered offset is recorded here and reapplied when the tab becomes visible again.
  const savedScrollTopRef = useRef(0)
  const pendingEventScrollRef = useRef<{
    stepIndex: number
    top: number
    step?: RotationStep
    rotationId?: string
  } | null>(null)
  const pendingSkillFocusRef = useRef<number | null>(null)
  useEffect(
    () => () => {
      editorPreviewRequestSequenceRef.current += 1
      baselineRequestSequenceRef.current += 1
    },
    [],
  )
  const listedRotationEntries = useMemo(
    () =>
      rotationEntries
        .filter(entry => (devMode || !entry.test) && rotationAvailableForWeapons(entry, settings.weapons))
        .sort((left, right) => Number(left.isDefault === true) - Number(right.isDefault === true)),
    [devMode, rotationEntries, settings.weapons],
  )
  const editingEntry = listedRotationEntries.find(entry => entry.id === editingRotationId) ?? listedRotationEntries[0]
  const activeRotationId =
    listedRotationEntries.find(entry => entry.id === selectedRotationId)?.id ??
    listedRotationEntries.find(entry => entry.id === defaultRotationId)?.id ??
    listedRotationEntries[0]?.id
  const resolvedActiveRotationIdRef = useRef(activeRotationId)
  useEffect(() => {
    resolvedActiveRotationIdRef.current = activeRotationId
  }, [activeRotationId])
  const rotationLocked = editingEntry?.isDefault === true
  const editingRotationDisplayName =
    (rotationLocked ? gameText(rotation.name) : rotation.name) || t("ui.app.unnamedRotation")
  const {
    food: currentFood,
    enduranceFood: currentEnduranceFood,
    script: currentScript,
    divinecraft: currentDivinecraft,
  } = setupSelections
  const rotationEventLimit = useSettingsStore(state => state.rotationEventLimit)
  const calculationContextKey = useMemo(
    () =>
      calculationFingerprint({
        rotationEventLimit,
        characterStats: rawCharacterStats,
        attunementStats,
        settings,
        enemy,
        innerWayConditions: [...innerWayConditions],
        innerWayEffectRules,
        innerWayRevision: _innerWayRevision,
        gearStatEffect,
        buildSetup,
        food: currentFood,
        enduranceFood: currentEnduranceFood,
        script: currentScript,
        divinecraft: currentDivinecraft,
        globalDebuffs,
        skillOverrides,
        previewId,
      }),
    [
      rotationEventLimit,
      rawCharacterStats,
      attunementStats,
      settings,
      enemy,
      innerWayConditions,
      innerWayEffectRules,
      _innerWayRevision,
      gearStatEffect,
      buildSetup,
      currentFood,
      currentEnduranceFood,
      currentScript,
      currentDivinecraft,
      globalDebuffs,
      skillOverrides,
      previewId,
    ],
  )
  const calculationContextKeyRef = useRef(calculationContextKey)
  useEffect(() => {
    calculationContextKeyRef.current = calculationContextKey
  }, [calculationContextKey])
  useEffect(() => {
    rotationResultsRef.current = rotationResults
  }, [rotationResults])

  useEffect(() => {
    if (activeRotationId && selectedRotationId !== activeRotationId) onActiveRotationChange(activeRotationId)
  }, [activeRotationId, onActiveRotationChange, selectedRotationId])

  const expansionAnchor = `${editingRotationId}:${startAnchor.rowId}:${startAnchor.actionIndex ?? "start"}`
  const [previousExpansionAnchor, setPreviousExpansionAnchor] = useState<string>()
  if (previousExpansionAnchor !== expansionAnchor) {
    setPreviousExpansionAnchor(expansionAnchor)
    // Reveal newly selected action anchors without overriding a later manual collapse.
    const anchorKey = `${editingRotationId}:${startAnchor.rowId}`
    if (startAnchor.actionIndex !== undefined && !expandedSkillRows.has(anchorKey)) {
      const nextExpandedSkillRows = new Set(expandedSkillRows)
      nextExpandedSkillRows.add(anchorKey)
      setExpandedSkillRows(nextExpandedSkillRows)
    }
  }

  useEffect(() => {
    const dialog = readableDialogRef.current
    if (!dialog) return
    if (readableDialogOpen && !dialog.open) dialog.showModal()
    else if (!readableDialogOpen && dialog.open) dialog.close()
  }, [readableDialogOpen])

  useEffect(() => {
    if (editingName) rotationNameInputRef.current?.focus()
  }, [editingName])

  function createEditorSkillStep(skillId: string | undefined): RotationStep {
    if (!skillId) return { type: "skill" }
    const skill = calculationDefinitions.skills[skillId]
    const maximum = editableCastTimeMaximum(skill)
    return {
      type: "skill",
      skill: skillId,
      ...(editableCastTimeRequired(skill) ? { duration: maximum ?? baseSkillCastTime(skill) } : {}),
    }
  }

  function updateStep(index: number, changes: Record<string, unknown>) {
    if (rotationLocked) return
    const step = rotation.steps[index]
    if (!step || isAutomaticDelay(step)) return
    const replacement = { ...step, ...changes } as RotationStep
    editorStepReplacements.set(step, replacement)
    setRotation({
      ...rotation,
      steps: rotation.steps.map((candidate, stepIndex) => (stepIndex === index ? replacement : candidate)),
    })
  }
  function updateRotationCalculationSetting(value: SetStateAction<RotationRecord>) {
    setRotation(value)
  }
  function selectRotationItem(index: number, value: string, control: HTMLElement) {
    if (rotationLocked) return
    if (isAutomaticDelay(rotation.steps[index])) return
    const precedingInterrupt = interrupts.before.get(index)
    const alias = skillAliases.byValue.get(value)
    const skillId = alias?.first.skill ?? value
    if (
      !value.startsWith("__event:") &&
      (branches.conflicts(skillId, index) ||
        comboChecks.unavailable.get(index)?.has(skillId) ||
        !canFollowInterrupt(precedingInterrupt, skillId, calculationDefinitions.skills[skillId]))
    )
      return
    if (
      [
        "__event:Move",
        "__event:SelfHP",
        "__event:HP",
        "__event:Qi",
        "__event:Buff",
        "__event:Debuff",
        "__event:MartialArt",
      ].includes(value)
    ) {
      const scrollContainer = rotationScrollRef.current
      const row = control.closest<HTMLElement>("[data-rotation-step-index]")
      if (scrollContainer && row)
        pendingEventScrollRef.current = {
          stepIndex: index,
          top: row.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top,
        }
    }
    const rowId = `rotation-${index}`
    setEventDistanceDrafts(current => {
      if (!(rowId in current)) return current
      const next = { ...current }
      delete next[rowId]
      return next
    })
    const previousSkills = timeline.filter(
      row => row.kind === "rotation" && (row.rotationIndex ?? -1) < index && row.step.type === "skill",
    )
    const previousSkill = previousSkills[previousSkills.length - 1]
    const current = rotation
    const nextRotation = (() => {
      const requiresFollowingAnchor = [
        "__event:Move",
        "__event:SelfHP",
        "__event:HP",
        "__event:Qi",
        "__event:Buff",
        "__event:Debuff",
        "__event:MartialArt",
      ]
      if (
        requiresFollowingAnchor.includes(value) &&
        current.steps[index]?.type === "skill" &&
        current.steps.filter(step => step.type === "skill").length <= 1
      )
        return current
      let steps = current.steps.map((step, stepIndex) => {
        if (stepIndex !== index) return step
        switch (value) {
          case "__event:Dew":
          case "__event:Blossoms":
          case "__event:Hellfire":
            return {
              type: "event",
              event: (
                { "__event:Dew": "Dew", "__event:Blossoms": "Blossoms", "__event:Hellfire": "Hellfire" } as const
              )[value],
              startTime: previousSkill ? previousSkill.startTime - anchorTime : 0,
              amount: 0,
            }
          case "__event:Delay":
            return { type: "event", event: "Delay", duration: 1 }
          case "__event:Controlled":
          case "__event:Staggered":
          case "__event:SelfControlled": {
            const event = value.slice("__event:".length)
            if (!isControlEvent(event)) return step
            return {
              type: "event",
              event,
              startTime: previousSkill ? previousSkill.startTime - anchorTime : 0,
              duration: eventDefaultDuration(event),
            }
          }
          case "__event:BossGeneralDamageBoost":
            return {
              type: "event",
              event: "BossGeneralDamageBoost",
              startTime: previousSkill ? previousSkill.startTime - anchorTime : 0,
              duration: 10,
              damageBonus: 0,
            }
          case "__event:ShieldBroken":
            return {
              type: "event",
              event: "ShieldBroken",
              startTime: previousSkill ? previousSkill.startTime - anchorTime : 0,
            }
          case "__event:BattleEnd":
            return {
              type: "event",
              event: "BattleEnd",
              startTime: previousSkill ? previousSkill.startTime - anchorTime : 0,
            }
          case "__event:Move":
            return { type: "event", event: "Move", before: { action: "start" }, distance: 1 }
          case "__event:SelfHP":
            return {
              type: "event",
              event: "SelfHP",
              before: { action: "start" },
              currentHP: displayedCharacterStats.maxHp,
            }
          case "__event:TakeDamage":
            return {
              type: "event",
              event: "TakeDamage",
              startTime: previousSkill ? previousSkill.startTime - anchorTime : 0,
              damage: 0,
            }
          case "__event:HP":
            return { type: "event", event: "HP", before: { action: "start" }, targetHPRatio: 1 }
          case "__event:Qi":
            return { type: "event", event: "Qi", before: { action: "start" }, targetQiRatio: 1 }
          case "__event:Buff":
            return {
              type: "event",
              event: "Buff",
              before: { action: "start" },
              buff: Object.keys(manualBuffDefinitions)[0],
              stack: 1,
            }
          case "__event:Debuff":
            return {
              type: "event",
              event: "Debuff",
              before: { action: "start" },
              debuff: Object.keys(manualDebuffDefinitions)[0],
              stack: 1,
            }
          case "__event:MartialArt":
            return { type: "event", event: "MartialArt", before: { action: "start" }, martialArt: settings.weapons[0] }
          default:
            return { ...createEditorSkillStep(skillId), ...alias?.first }
        }
      }) as RotationStep[]
      const hasOrderedStep = steps.some(
        step => step.type === "skill" || (step.type === "event" && step.event === "Delay"),
      )
      const hasBattleEnd = steps.some(step => step.type === "event" && step.event === "BattleEnd")
      if (
        current.steps[index]?.type === "skill" &&
        current.steps.filter(step => step.type === "skill").length <= 1 &&
        !hasOrderedStep &&
        !hasBattleEnd
      )
        return current
      const attached = [
        "__event:Move",
        "__event:SelfHP",
        "__event:HP",
        "__event:Qi",
        "__event:Buff",
        "__event:Debuff",
        "__event:MartialArt",
      ].includes(value)
      if (attached && !steps.slice(index + 1).some(step => step.type === "skill"))
        steps.push(createEditorSkillStep(rotationSkillIds.find(id => !branches.conflicts(id, index))))
      const additional = alias?.remaining.length ?? 0
      if (alias && additional)
        steps.splice(
          index + 1,
          0,
          ...alias.remaining.map(step => Object.assign(createEditorSkillStep(step.skill), step)),
        )
      const previousStart = current.start
      const shiftedStart =
        previousStart && previousStart.step > index
          ? { ...previousStart, step: previousStart.step + additional }
          : previousStart
      const start = normalizeStartAction(normalizeRotationStart(shiftedStart, steps), steps)
      return { ...current, steps, ...(start ? { start } : current.start ? { start: undefined } : {}) }
    })()
    if (nextRotation !== current) {
      editorStepReplacements.set(current.steps[index], nextRotation.steps[index])
      if (
        current.start &&
        (nextRotation.start?.step !== current.start.step || nextRotation.start?.action !== current.start.action)
      )
        setStartAnchor(
          nextRotation.start
            ? { rowId: `rotation-${nextRotation.start.step}`, actionIndex: nextRotation.start.action }
            : { rowId: "rotation-0" },
        )
      setRotation(nextRotation)
    }
  }
  function commitEventTime(rowId: string, stepIndex: number) {
    const draft = eventTimeDrafts[rowId]
    if (draft === undefined) return
    const step = rotation.steps[stepIndex]
    const time = Number(draft)
    if (supportsEventStartTime(step) && Number.isFinite(time)) updateStep(stepIndex, { startTime: time })
    setEventTimeDrafts(current => {
      const next = { ...current }
      delete next[rowId]
      return next
    })
  }
  function commitEventDuration(rowId: string, stepIndex: number) {
    const draft = eventDurationDrafts[rowId]
    if (draft === undefined) return
    const duration = Number(draft)
    const step = rotation.steps[stepIndex]
    const skill = step?.type === "skill" ? calculationDefinitions.skills[step.skill ?? ""] : undefined
    const maximum = editableCastTimeMaximum(skill)
    const minimum = editableCastTimeMinimum(skill, rotation.steps, stepIndex, calculationDefinitions.skills)
    if (Number.isFinite(duration))
      updateStep(stepIndex, { duration: Math.max(minimum, Math.min(duration, maximum ?? Infinity)) })
    setEventDurationDrafts(current => {
      const next = { ...current }
      delete next[rowId]
      return next
    })
  }
  function commitEventDistance(rowId: string, stepIndex: number) {
    const draft = eventDistanceDrafts[rowId]
    if (draft === undefined) return
    const distance = Number(draft)
    if (Number.isFinite(distance)) updateStep(stepIndex, { distance: Math.max(0, distance) })
    setEventDistanceDrafts(current => {
      const next = { ...current }
      delete next[rowId]
      return next
    })
  }
  function commitEventHP(rowId: string, stepIndex: number) {
    const draft = eventHPDrafts[rowId]
    if (draft === undefined) return
    const value = Number(draft)
    const step = rotation.steps[stepIndex]
    if (Number.isFinite(value) && step?.type === "event") {
      switch (step.event) {
        case "Dew":
        case "Blossoms":
        case "Hellfire":
          updateStep(stepIndex, { amount: value })
          break
        case "SelfHP":
          updateStep(stepIndex, {
            currentHP: (Math.min(100, Math.max(0, value)) / 100) * displayedCharacterStats.maxHp,
            currentHPRatio: undefined,
          })
          break
        case "TakeDamage":
          updateStep(stepIndex, { damage: Math.max(0, value) })
          break
        case "HP":
          updateStep(stepIndex, { targetHPRatio: Math.min(1, Math.max(0, value / 100)) })
          break
        case "Qi":
          updateStep(stepIndex, { targetQiRatio: Math.min(1, Math.max(0, value / 100)) })
          break
      }
    }
    setEventHPDrafts(current => {
      const next = { ...current }
      delete next[rowId]
      return next
    })
  }
  function availableAttachmentTargetsForEvent(step: RotationStep): RotationAttachmentTarget[] {
    if (step.type !== "event") return []
    if (step.event === "MartialArt") return attachmentTargets.filter(target => target.target.action === "start")
    return attachmentTargets
  }
  function attachmentTargetIndexForEvent(
    stepIndex: number,
    eventRow: TimelineRow | undefined,
    availableTargets: RotationAttachmentTarget[],
    direction: -1 | 0 | 1 = 0,
  ) {
    const step = rotation.steps[stepIndex]
    const time = isFixedTimeEvent(step)
      ? step.startTime + (rotation.eventTimeReference === "battleStart" ? anchorTime : 0)
      : eventRow?.startTime
    return resolveAttachmentTargetIndex(rotation.steps, stepIndex, availableTargets, time, direction)
  }
  function moveAttachedEvent(stepIndex: number, direction: -1 | 1, control: HTMLButtonElement) {
    if (rotationLocked) return
    const eventStep = rotation.steps[stepIndex]
    if (eventStep?.type !== "event" || eventStep.event === "Delay") return
    const eventAfterAction = attachedEventPhase(eventStep) === "after"
    const availableTargets = availableAttachmentTargetsForEvent(eventStep)
    const eventRow = timeline.find(row => row.rotationIndex === stepIndex)
    const fixedTime = isFixedTimeEvent(eventStep)
    if (!fixedTime) {
      const reordered = reorderAttachedEventWithinTarget(rotation.steps, stepIndex, direction)
      if (reordered) {
        const scrollContainer = rotationScrollRef.current
        const eventElement = control.closest<HTMLElement>("[data-rotation-step-index]")
        if (scrollContainer && eventElement)
          pendingEventScrollRef.current = {
            stepIndex: reordered.movedIndex,
            top: eventElement.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top,
          }
        const startStep = rotation.start ? rotation.steps[rotation.start.step] : undefined
        const nextStartStep = startStep ? reordered.steps.indexOf(startStep) : -1
        setRotation({
          ...rotation,
          steps: reordered.steps,
          ...(rotation.start && nextStartStep >= 0 ? { start: { ...rotation.start, step: nextStartStep } } : {}),
        })
        if (nextStartStep >= 0 && rotation.start)
          setStartAnchor({ rowId: `rotation-${nextStartStep}`, actionIndex: rotation.start.action })
        return
      }
    }
    const currentTargetIndex = attachmentTargetIndexForEvent(stepIndex, eventRow, availableTargets)
    const nextTargetIndex = attachmentTargetIndexForEvent(stepIndex, eventRow, availableTargets, direction)
    const nextTarget = availableTargets[nextTargetIndex]
    if (!nextTarget) return
    const currentTarget = availableTargets[currentTargetIndex]
    const currentTargetStep = currentTarget ? rotation.steps[currentTarget.sourceStepIndex] : undefined
    const currentTargetRow = currentTarget
      ? timeline.find(row => row.rotationIndex === currentTarget.sourceStepIndex)
      : undefined
    const targetStep = rotation.steps[nextTarget.sourceStepIndex]
    const moved = moveEventToAttachmentTarget(
      rotation.steps,
      stepIndex,
      nextTarget,
      eventAfterAction ? "after" : "before",
    )
    if (!moved) return
    const startStep = rotation.start ? rotation.steps[rotation.start.step] : undefined
    const nextStartStep =
      rotation.start?.step === stepIndex ? moved.movedIndex : startStep ? moved.steps.indexOf(startStep) : -1
    const movedEvent = moved.steps[moved.movedIndex]
    editorStepReplacements.set(eventStep, movedEvent)
    const scrollContainer = rotationScrollRef.current
    const eventElement = control.closest<HTMLElement>("[data-rotation-step-index]")
    if (scrollContainer && eventElement)
      pendingEventScrollRef.current = {
        stepIndex: moved.movedIndex,
        top: eventElement.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top,
      }
    setRotation({
      ...rotation,
      steps: moved.steps,
      ...(rotation.start && nextStartStep >= 0 ? { start: { ...rotation.start, step: nextStartStep } } : {}),
    })
    if (nextStartStep >= 0 && rotation.start)
      setStartAnchor({ rowId: `rotation-${nextStartStep}`, actionIndex: rotation.start.action })
    const movedTargetIndex = moved.steps.indexOf(targetStep)
    const previousTargetIndex = currentTargetStep ? moved.steps.indexOf(currentTargetStep) : -1
    setExpandedSkillRows(current => {
      const next = new Set(current)
      if (currentTargetStep !== targetStep) {
        if (currentTargetRow) next.delete(`${editingRotationId}:${currentTargetRow.id}`)
        if (previousTargetIndex >= 0) next.delete(`${editingRotationId}:rotation-${previousTargetIndex}`)
      }
      if (targetStep?.type === "skill" && nextTarget.target.action !== "start")
        next.add(`${editingRotationId}:rotation-${movedTargetIndex}`)
      return next
    })
  }
  function addStepBelow(index: number) {
    if (rotationLocked) return
    pendingSkillFocusRef.current = index + 1
    const precedingInterrupt =
      index + 1 === rotation.steps.length ? interrupts.trailing : interrupts.before.get(index + 1)
    const unavailable = comboChecks.unavailable.get(index + 1)
    const firstAvailableSkill = rotationSkillIds.find(
      id =>
        !branches.conflicts(id) &&
        !unavailable?.has(id) &&
        canFollowInterrupt(precedingInterrupt, id, calculationDefinitions.skills[id]),
    )
    setRotation(current => ({
      ...current,
      steps: [
        ...current.steps.slice(0, index + 1),
        createEditorSkillStep(firstAvailableSkill),
        ...current.steps.slice(index + 1),
      ],
    }))
  }
  function moveStep(index: number, direction: number) {
    if (rotationLocked) return
    const current = rotation
    if (isAutomaticDelay(current.steps[index])) return
    const movable = (step: RotationStep | undefined) =>
      step?.type === "skill" || (step?.type === "event" && step.event === "Delay" && !isAutomaticDelay(step))
    if (!movable(current.steps[index])) return
    const attached = (step: RotationStep | undefined) => isRuntimeAttachedEvent(step)
    let blockStart = index
    if (current.steps[index]?.type === "skill")
      while (blockStart > 0 && attached(current.steps[blockStart - 1])) blockStart -= 1
    const currentBlock = current.steps.slice(blockStart, index + 1)
    let steps: RotationStep[] | undefined
    if (direction < 0) {
      let previousSkill = blockStart - 1
      while (previousSkill >= 0 && !movable(current.steps[previousSkill])) previousSkill -= 1
      if (previousSkill >= 0) {
        let previousStart = previousSkill
        if (current.steps[previousSkill]?.type === "skill")
          while (previousStart > 0 && attached(current.steps[previousStart - 1])) previousStart -= 1
        steps = [
          ...current.steps.slice(0, previousStart),
          ...currentBlock,
          ...current.steps.slice(previousStart, blockStart),
          ...current.steps.slice(index + 1),
        ]
      }
    } else {
      let nextSkill = index + 1
      while (nextSkill < current.steps.length && !movable(current.steps[nextSkill])) nextSkill += 1
      if (nextSkill < current.steps.length)
        steps = [
          ...current.steps.slice(0, blockStart),
          ...current.steps.slice(index + 1, nextSkill + 1),
          ...currentBlock,
          ...current.steps.slice(nextSkill + 1),
        ]
    }
    if (!steps) return
    const startStep = current.start ? current.steps[current.start.step] : undefined
    const nextStartStep = startStep ? steps.indexOf(startStep) : -1
    setRotation({
      ...current,
      steps,
      ...(current.start && nextStartStep >= 0 ? { start: { ...current.start, step: nextStartStep } } : {}),
    })
    if (nextStartStep >= 0 && current.start)
      setStartAnchor({ rowId: `rotation-${nextStartStep}`, actionIndex: current.start.action })
  }
  function removeStep(index: number) {
    if (rotationLocked) return
    const step = rotation.steps[index]
    if (!step || isAutomaticDelay(step)) return
    let start = index
    if (step.type === "skill") {
      if (rotation.steps.filter(candidate => candidate.type === "skill").length <= 1) return
      while (start > 0 && isRuntimeAttachedEvent(rotation.steps[start - 1])) start -= 1
    }
    const steps = rotation.steps.filter((_, stepIndex) => stepIndex < start || stepIndex > index)
    const previousStart = rotation.start ? rotation.steps[rotation.start.step] : undefined
    let nextStartStep =
      previousStart && rotation.start && canUseRotationStartAt(rotation.steps, rotation.start.step)
        ? steps.indexOf(previousStart)
        : -1
    const startSurvived = nextStartStep >= 0
    if (nextStartStep < 0 && rotation.start) {
      const nextOriginal = rotation.steps.findIndex(
        (candidate, originalIndex) =>
          originalIndex > index && steps.includes(candidate) && canUseRotationStartAt(rotation.steps, originalIndex),
      )
      const previousOriginal = rotation.steps.findIndex(
        (candidate, originalIndex) =>
          originalIndex < start && steps.includes(candidate) && canUseRotationStartAt(rotation.steps, originalIndex),
      )
      const replacement = nextOriginal >= 0 ? nextOriginal : previousOriginal
      if (replacement >= 0) nextStartStep = steps.indexOf(rotation.steps[replacement])
    }
    const nextStart =
      rotation.start && nextStartStep >= 0
        ? {
            step: nextStartStep,
            ...(startSurvived && previousStart?.type === "skill" && rotation.start.action !== undefined
              ? { action: rotation.start.action }
              : {}),
          }
        : undefined
    const scrollContainer = rotationScrollRef.current
    pendingEventScrollRef.current = null
    pendingSkillFocusRef.current = null
    if (scrollContainer) {
      const rows = [...scrollContainer.querySelectorAll<HTMLElement>(".rotation-table-row[data-rotation-step-index]")]
      const deletedPosition = rows.findIndex(row => Number(row.dataset.rotationStepIndex) === index)
      const surviving = (row: HTMLElement) => steps.includes(rotation.steps[Number(row.dataset.rotationStepIndex)])
      const anchor =
        rows.slice(0, deletedPosition).reverse().find(surviving) ?? rows.slice(deletedPosition + 1).find(surviving)
      if (anchor) {
        const anchorStep = rotation.steps[Number(anchor.dataset.rotationStepIndex)]
        pendingEventScrollRef.current = {
          stepIndex: steps.indexOf(anchorStep),
          step: anchorStep,
          rotationId: editingRotationId,
          top: anchor.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top,
        }
      }
    }
    if (rotation.start && (nextStart?.step !== rotation.start.step || nextStart?.action !== rotation.start.action))
      setStartAnchor(
        nextStart ? { rowId: `rotation-${nextStart.step}`, actionIndex: nextStart.action } : { rowId: "rotation-0" },
      )
    setRotation({ ...rotation, steps, ...(rotation.start ? { start: nextStart } : {}) })
  }
  function selectStart(step: number, action?: number) {
    if (rotationLocked) return
    const target = rotation.steps[step]
    if (
      !canUseRotationStartAt(rotation.steps, step) ||
      (action !== undefined && !canUseRotationStartAction(target, action))
    )
      return
    setStartAnchor({ rowId: `rotation-${step}`, actionIndex: action })
    setRotation(current => ({ ...current, start: { step, ...(action === undefined ? {} : { action }) } }))
  }
  function save() {
    if (rotationLocked) return
    if (!rotation.name.trim()) {
      setError(t("ui.app.rotationNameRequired"))
      setStatus("")
      return
    }
    const normalized = migrateRotation(rotation)
    const nextEntries = rotationEntries.map(entry =>
      entry.id === editingRotationId && !entry.isDefault ? { ...entry, rotation: normalized } : entry,
    )
    updateRotationEntries(() => nextEntries)
    setRotation(normalized)
    savedRotationSnapshotsRef.current?.set(editingRotationId, JSON.parse(JSON.stringify(normalized)) as RotationRecord)
    setError("")
    setStatus(t("ui.app.savedForThisSession"))
    if (editingRotationId === activeRotationId && editorTimelineReady)
      void resolveRotationForEditor(editingRotationId, normalized)
  }
  function resetRotation() {
    if (rotationLocked) return
    const saved = savedRotationSnapshotsRef.current?.get(editingRotationId)
    if (!saved) return
    const restored = JSON.parse(JSON.stringify(saved)) as RotationRecord
    setRotation(restored)
    setStartAnchor(
      restored.start
        ? { rowId: `rotation-${restored.start.step}`, actionIndex: restored.start.action }
        : { rowId: "rotation-0" },
    )
    setEventTimeDrafts({})
    setEventDurationDrafts({})
    setEventDistanceDrafts({})
    setEventHPDrafts({})
    setEditingName(false)
    setStatus("")
    setError("")
  }
  function activateRotation(id: string) {
    if (id === activeRotationId) return
    const current = migrateRotation(rotation)
    const nextEntries = rotationEntries.map(entry =>
      entry.id === editingRotationId && !entry.isDefault ? { ...entry, rotation: current } : entry,
    )
    const nextEntry = nextEntries.find(entry => entry.id === id)
    if (!nextEntry) return
    const nextRotation = rotationRecordForEntry(nextEntry, previewId)
    updateRotationEntries(() => nextEntries)
    onActiveRotationChange(id)
    setEditingRotationId(id)
    setRotation(JSON.parse(JSON.stringify(nextRotation)) as RotationRecord)
    setStartAnchor(
      nextRotation.start
        ? { rowId: `rotation-${nextRotation.start.step}`, actionIndex: nextRotation.start.action }
        : { rowId: "rotation-0" },
    )
    setEventTimeDrafts({})
  }
  function editRotation(id: string) {
    if (id === editingRotationId) return
    const current = migrateRotation(rotation)
    const nextEntries = rotationEntries.map(entry =>
      entry.id === editingRotationId && !entry.isDefault ? { ...entry, rotation: current } : entry,
    )
    const nextEntry = nextEntries.find(entry => entry.id === id)
    if (!nextEntry) return
    const nextRotation = rotationRecordForEntry(nextEntry, previewId)
    updateRotationEntries(() => nextEntries)
    setEditingRotationId(id)
    setRotation(JSON.parse(JSON.stringify(nextRotation)) as RotationRecord)
    setStartAnchor(
      nextRotation.start
        ? { rowId: `rotation-${nextRotation.start.step}`, actionIndex: nextRotation.start.action }
        : { rowId: "rotation-0" },
    )
    setEventTimeDrafts({})
  }
  function selectRotation(entry: RotationEntry) {
    if (!rotationAvailableForWeapons(entry, settings.weapons)) {
      const entryMartialArts = [...new Set(entry.martialArts)]
      if (entryMartialArts.length !== 2) return
      persistEntries()
      onSelectRotationWeapons([entryMartialArts[0], entryMartialArts[1]], entry.id)
      return
    }
    editRotation(entry.id)
  }
  function addRotation() {
    const current = migrateRotation(rotation)
    const id = createRotationId()
    const nextRotation: RotationRecord = {
      name: t("ui.app.newRotation"),
      steps: [createEditorSkillStep(rotationSkillIds[0])],
      groupSize: 1,
      enemyCount: 1,
      eventTimeReference: "battleStart",
    }
    const nextEntries = [
      ...rotationEntries.map(entry =>
        entry.id === editingRotationId && !entry.isDefault ? { ...entry, rotation: current } : entry,
      ),
      { id, rotation: nextRotation, martialArts: [...new Set(settings.weapons)] },
    ]
    updateRotationEntries(() => nextEntries)
    setEditingRotationId(id)
    setRotation(nextRotation)
    savedRotationSnapshotsRef.current?.set(id, JSON.parse(JSON.stringify(nextRotation)) as RotationRecord)
    setStartAnchor({ rowId: "rotation-0" })
    setEventTimeDrafts({})
  }
  function duplicateRotation() {
    const id = createRotationId()
    const source = migrateRotation(rotation)
    const duplicate: RotationRecord = JSON.parse(
      JSON.stringify({ ...source, name: t("ui.app.copyOfName", { name: editingRotationDisplayName }) }),
    ) as RotationRecord
    const sourceEntry = rotationEntries.find(entry => entry.id === editingRotationId)
    const nextEntries = [
      ...rotationEntries,
      { id, rotation: duplicate, martialArts: [...(sourceEntry?.martialArts ?? new Set(settings.weapons))] },
    ]
    updateRotationEntries(() => nextEntries)
    setEditingRotationId(id)
    setRotation(duplicate)
    savedRotationSnapshotsRef.current?.set(id, JSON.parse(JSON.stringify(duplicate)) as RotationRecord)
    setStartAnchor(
      duplicate.start
        ? { rowId: `rotation-${duplicate.start.step}`, actionIndex: duplicate.start.action }
        : { rowId: "rotation-0" },
    )
    setEventTimeDrafts({})
    setEventDurationDrafts({})
    setEditingName(false)
    setStatus("")
    setError("")
  }
  function removeRotation(id: string) {
    const entry = rotationEntries.find(candidate => candidate.id === id)
    if (
      !entry ||
      entry.isDefault ||
      !window.confirm(t("ui.app.deleteNamedRotationConfirmation", { name: rotationEntryDisplayName(entry) }))
    )
      return
    if (listedRotationEntries.length <= 1) return
    const nextEntries = rotationEntries.filter(entry => entry.id !== id)
    savedRotationSnapshotsRef.current?.delete(id)
    if (id !== editingRotationId && id !== activeRotationId) {
      updateRotationEntries(() => nextEntries)
      return
    }
    const nextVisibleEntries = nextEntries.filter(entry => rotationAvailableForWeapons(entry, settings.weapons))
    const nextActive =
      nextVisibleEntries[Math.max(0, listedRotationEntries.findIndex(entry => entry.id === id) - 1)] ??
      nextVisibleEntries[0]
    if (!nextActive) return
    updateRotationEntries(() => nextEntries)
    if (id === activeRotationId) {
      onActiveRotationChange(nextActive.id)
    }
    if (id === editingRotationId) {
      setEditingRotationId(nextActive.id)
      setRotation(JSON.parse(JSON.stringify(nextActive.rotation)) as RotationRecord)
      setStartAnchor(
        nextActive.rotation.start
          ? { rowId: `rotation-${nextActive.rotation.start.step}`, actionIndex: nextActive.rotation.start.action }
          : { rowId: "rotation-0" },
      )
    }
    setEventTimeDrafts({})
  }

  function currentRotationEntries() {
    const current = migrateRotation(rotation)
    return rotationEntries.map(entry =>
      entry.id === editingRotationId && !entry.isDefault ? { ...entry, rotation: current } : entry,
    )
  }

  function exportRotations(ids: Set<string>) {
    const entries = currentRotationEntries().filter(entry => ids.has(entry.id))
    const exportedCount = entries.filter(entry => !entry.isDefault).length
    const blob = new Blob([exportRotationEntries(entries)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `where-builds-meet-rotations-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    publishNotice({ id: "rotation-transfer", message: t("ui.app.rotationsExported", { count: exportedCount }) })
  }

  async function importRotations(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ""
    if (!file) return
    try {
      const result = mergeImportedRotationEntries([], JSON.parse(await file.text()) as unknown)
      setImportPreview(result.entries)
    } catch (error) {
      publishNotice({
        id: "rotation-transfer",
        message: error instanceof Error ? error.message : t("ui.app.rotationImportError"),
        error: true,
      })
    }
  }

  function confirmRotationImport(ids: Set<string>) {
    if (!importPreview) return
    const result = mergeImportedRotationEntries(
      currentRotationEntries(),
      JSON.parse(exportRotationEntries(importPreview.filter(entry => ids.has(entry.id)))) as unknown,
    )
    const migratedEntries = result.entries.map(entry =>
      result.importedIds.includes(entry.id) ? { ...entry, rotation: migrateRotation(entry.rotation) } : entry,
    )
    result.importedIds.forEach(id => {
      const imported = migratedEntries.find(entry => entry.id === id)
      if (imported)
        savedRotationSnapshotsRef.current?.set(id, JSON.parse(JSON.stringify(imported.rotation)) as RotationRecord)
    })
    updateRotationEntries(() => migratedEntries)
    const importedEntry = migratedEntries.find(entry => entry.id === result.importedIds[0])
    if (importedEntry) {
      setEditingRotationId(importedEntry.id)
      setRotation(JSON.parse(JSON.stringify(importedEntry.rotation)) as RotationRecord)
      setStartAnchor(
        importedEntry.rotation.start
          ? { rowId: `rotation-${importedEntry.rotation.start.step}`, actionIndex: importedEntry.rotation.start.action }
          : { rowId: "rotation-0" },
      )
      setEventTimeDrafts({})
      setEventDurationDrafts({})
      setEditingName(false)
      setStatus("")
      setError("")
    }
    publishNotice({ id: "rotation-transfer", message: t("ui.app.rotationsImported", { count: result.importedCount }) })
  }

  const currentCachedEntry = rotationResults[editingRotationId]
  const currentCachedResult = currentCachedEntry?.result
  /**
   * True until a result calculated under the current inputs exists. The previous result stays
   * on screen while its replacement is calculated; before the first one arrives there is
   * nothing to show, so the toolbar reports the calculation instead of a zeroed result.
   */
  const rotationResultPending = currentCachedEntry?.context !== calculationContextKey
  const editorRevision: EditorRevision = { id: editingRotationId, context: calculationContextKey, rotation }

  const [editorTimelineState, setEditorTimelineState] = useState<EditorTimelineResult & { revision: EditorRevision }>()
  const editorTimelineReady = Boolean(
    editorTimelineState && sameEditorRevision(editorTimelineState.revision, editorRevision),
  )
  const resolvedEditorTimeline = editorTimelineReady ? editorTimelineState?.timeline : undefined
  const comboChecks = useRotationComboChecks(resolvedEditorTimeline)
  const vitalityWarningId = useId()
  const unfundedCast = useMemo(
    () => firstUnaffordableVitalityCast(resolvedEditorTimeline ?? []),
    [resolvedEditorTimeline],
  )
  const comboWarningId = useId()
  const branches = useRotationBranchChecks(rotation.steps, calculationDefinitions.skills)
  const branchWarningId = useId()
  const interrupts = useRotationInterruptChecks(
    rotation.steps,
    calculationDefinitions.skills,
    settings.weapons[0],
    resolvedEditorTimeline,
    resolveTargetCategory(rotation),
  )
  const invalidInterrupt = interrupts.invalidSteps.size > 0
  const {
    timeline,
    anchorTime,
    damageRowsByOwner,
    attachmentTargets,
    displayEntries,
    readableRotation,
    displayedCalculation,
  } = useRotationTimelineDisplay({
    rotation,
    calculationDefinitions,
    editingRotationId,
    editorTimelineReady,
    editorTimelineState,
    rotationResults,
    editorStepReplacements,
    startAnchor,
    expandedSkillRows,
    readableDialogOpen,
  })
  const rotationSkillCount = useMemo(
    () => rotation.steps.filter(step => step.type === "skill").length,
    [rotation.steps],
  )
  const { optionsBySkill: interruptOptionsBySkill, outcomesBySkill } = useSkillModifierOptions(
    calculationDefinitions.skills,
    calculationDefinitions.effectDefinitions,
    rotation.steps,
    timeline,
  )
  const workerActionBreakdowns = displayedCalculation?.actionBreakdowns ?? EMPTY_ACTION_BREAKDOWNS
  const displayTime = (time: number) => time - anchorTime
  const castDisplayByRow = useCastDisplayByRow(timeline, damageRowsByOwner, workerActionBreakdowns)
  const skillExpansionKey = (rowId: string) => `${editingRotationId}:${rowId}`
  const skillActionsExpanded = (rowId: string) => expandedSkillRows.has(skillExpansionKey(rowId))
  const toggleSkillActions = (rowId: string) =>
    setExpandedSkillRows(current => {
      const next = new Set(current)
      const key = skillExpansionKey(rowId)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const showWalkControls = timeline.some(row => row.kind === "rotation" && row.walkSpeed !== undefined)
  const showDistanceColumn =
    showWalkControls ||
    timeline.some(row => row.distance !== 1 || row.skill?.movement) ||
    rotation.steps.some(
      step =>
        (step.type === "event" && step.event === "Move") ||
        (step.type === "skill" &&
          (step.moveTo !== undefined || calculationDefinitions.skills[step.skill ?? ""]?.tags?.includes("Distance"))),
    )
  const target = bossDefinitionFor(resolveTargetType(rotation))
  const targetProfilesForCategory = targetProfiles.filter(profile => profile.type === target.type)
  const profileId = targetProfilesForCategory.some(profile => profile.id === target.id) ? target.id : ""
  const targetMaxHP = resolveTargetMaxHP(rotation)
  const automaticQi = Boolean(automaticQiProfile(rotation))
  // A target whose declared attack pattern deals Self HP damage, so that target needs
  // the column. Reading the pattern keeps this a property of `data/boss.json` instead of
  // a target-ID special case, and it resolves without touching the timeline.
  const showSelfHPColumn = useMemo(
    () =>
      targetAttackPatterns(rotation).length > 0 ||
      rotation.steps.some(
        step =>
          (step.type === "event" && (step.event === "SelfHP" || step.event === "TakeDamage")) ||
          (step.type === "skill" && calculationDefinitions.skills[step.skill ?? ""]?.tags?.includes("HP")),
      ),
    [calculationDefinitions, rotation],
  )
  const showTargetHPColumn = useMemo(
    () => targetMaxHP !== undefined || rotation.steps.some(step => step.type === "event" && step.event === "HP"),
    [rotation.steps, targetMaxHP],
  )
  const showQiColumn = useMemo(
    () => automaticQi || rotation.steps.some(step => step.type === "event" && step.event === "Qi"),
    [automaticQi, rotation.steps],
  )
  const showHellfireColumn =
    settings.weapons.includes("infernalTwinblades") ||
    rotation.steps.some(step => step.type === "event" && step.event === "Hellfire")
  const showZenithColumn = pathId === "bellstrikeUmbra" || settings.weapons.includes("strategicSword")
  const showNobleWillColumn = pathId === "silkbindWings" || settings.weapons.includes("museflowWaistDrum")
  const showHeavensWillColumn = settings.weapons.includes("heavenwill") && settings.weapons.includes("skygrasp")
  const showBlossoms =
    pathId === "silkbindJade" ||
    settings.weapons.includes("vernalUmbrella") ||
    rotation.steps.some(step => step.type === "event" && step.event === "Blossoms")
  const displayedResources = [
    ...(pathId === "silkbindDeluge" || rotation.steps.some(step => step.type === "event" && step.event === "Dew")
      ? [{ resource: "Dew", label: t("system.resource.dew") }]
      : []),
    ...(pathId === "bamboocutDraught" ||
    settings.weapons.includes("skystrikeGauntlets") ||
    settings.weapons.includes("rivenTwinblades")
      ? [{ resource: "Binge", label: t("system.resource.binge") }]
      : []),
    ...(showBlossoms ? [{ resource: "Blossoms", label: t("system.resource.blossoms") }] : []),
    ...(pathId === "stonesplitAscent"
      ? [
          { resource: "FuJing", label: t("system.resource.fuJing") },
          { resource: "DragonMight", label: t("system.resource.dragonMight") },
        ]
      : []),
    ...(pathId === "bellstrikeBolt" ? [{ resource: "SpearMomentum", label: t("system.resource.spearMomentum") }] : []),
    ...(pathId !== "stonesplitAscent" && (showBlossoms || rotationUsesEndurance(timeline))
      ? [{ resource: "Endurance", label: t("system.resource.endurance") }]
      : []),
  ]
  function previewResources() {
    return [
      { resource: "Vitality", label: t("system.resource.vitality") },
      ...(pathId === "stonesplitAscent" ? [] : [{ resource: "Endurance", label: t("system.resource.endurance") }]),
      ...displayedResources.filter(item => item.resource !== "Endurance"),
      ...(showHellfireColumn ? [{ resource: "Hellfire", label: t("system.resource.hellfire") }] : []),
      ...(showZenithColumn ? [{ resource: "SwordsZenith", label: t("system.resource.swordsZenith") }] : []),
      ...(showNobleWillColumn ? [{ resource: "NobleWill", label: t("system.resource.nobleWill") }] : []),
      ...(showHeavensWillColumn ? [{ resource: "HeavensWill", label: t("system.resource.heavensWill") }] : []),
    ]
  }
  const showVitalityColumn = useMemo(
    () =>
      rotation.steps.some(step => {
        if (step.type !== "skill") return false
        const skill = calculationDefinitions.skills[step.skill ?? ""]
        return skill?.tags?.includes("Mystic") === true && skill.tags.includes("Triggered") === false
      }),
    [calculationDefinitions, rotation.steps],
  )
  const distanceColumn = showWalkControls
    ? "minmax(var(--rotation-walk-min), 1fr)"
    : "minmax(var(--rotation-state-min, 0), 0.7fr)"
  const stateColumnDefs = [
    showDistanceColumn ? distanceColumn : "",
    showSelfHPColumn ? "minmax(var(--rotation-state-min, 0), 0.65fr)" : "",
    showTargetHPColumn ? "minmax(var(--rotation-state-min, 0), 0.65fr)" : "",
    showQiColumn ? "minmax(var(--rotation-state-min, 0), 0.65fr)" : "",
    showHellfireColumn ? "minmax(var(--rotation-state-min, 0), 0.7fr)" : "",
    showZenithColumn ? "minmax(var(--rotation-state-min, 0), 0.7fr)" : "",
    showNobleWillColumn ? "minmax(var(--rotation-state-min, 0), 0.7fr)" : "",
    showHeavensWillColumn ? "minmax(var(--rotation-state-min, 0), 0.9fr)" : "",
    showVitalityColumn ? "minmax(var(--rotation-state-min, 0), 0.7fr)" : "",
    ...displayedResources.map(() => "minmax(var(--rotation-state-min, 0), 0.7fr)"),
  ].filter(Boolean)
  const stateColumns = stateColumnDefs.join(" ")
  const stateColumnCount = stateColumnDefs.length
  const rotationTableStyle = useMemo(
    () => ({ "--rotation-state-columns": stateColumns, "--rotation-state-count": stateColumnCount }) as CSSProperties,
    [stateColumns, stateColumnCount],
  )
  // The desktop viewport renders nearby rows and reserves space for the rest.
  const displayEntryKeys = useMemo(() => displayEntries.map(displayEntryKey), [displayEntries])
  const rowWindow = useVirtualRowWindow({
    keys: displayEntryKeys,
    containerRef: rotationScrollRef,
    listRef: rotationStepListRef,
    layoutKey: `${editingRotationId}:${stateColumns}`,
    enabled: windowRows,
  })
  const { start: windowStart, end: windowEnd, scrollToKey: scrollToRow } = rowWindow
  const visibleEntries = useMemo(
    () => displayEntries.slice(windowStart, windowEnd),
    [displayEntries, windowStart, windowEnd],
  )
  const stepListStyle = useMemo(
    () => ({ paddingBlockStart: rowWindow.paddingTop, paddingBlockEnd: rowWindow.paddingBottom }),
    [rowWindow.paddingTop, rowWindow.paddingBottom],
  )
  // Scroll targets are recorded as authored step indexes, so resolve them to display keys.
  const displayKeyByStepIndex = useMemo(() => {
    const byStepIndex = new Map<number, string>()
    for (const [index, entry] of displayEntries.entries()) {
      const stepIndex = entry.row.rotationIndex
      if (stepIndex === undefined || byStepIndex.has(stepIndex)) continue
      byStepIndex.set(stepIndex, displayEntryKeys[index])
    }
    return byStepIndex
  }, [displayEntries, displayEntryKeys])
  useLayoutEffect(() => {
    if (!editorTimelineReady) return
    const scrollContainer = rotationScrollRef.current
    const pendingScroll = pendingEventScrollRef.current
    if (scrollContainer && pendingScroll) {
      let stepIndex = pendingScroll.stepIndex
      if (pendingScroll.step) {
        let step = pendingScroll.step
        while (editorStepReplacements.has(step)) step = editorStepReplacements.get(step)!
        stepIndex = rotation.steps.indexOf(step)
      }
      const sameRotation = pendingScroll.rotationId === undefined || pendingScroll.rotationId === editingRotationId
      const key = sameRotation ? displayKeyByStepIndex.get(stepIndex) : undefined
      // The target row may sit outside the rendered window, so bring it into view first.
      const row = key ? renderedRowFor(scrollContainer, key) : null
      if (row) {
        const currentTop = row.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top
        scrollContainer.scrollTop += currentTop - pendingScroll.top
        pendingEventScrollRef.current = null
      } else if (key) {
        scrollToRow(key)
      } else {
        pendingEventScrollRef.current = null
      }
    }
    const pendingFocus = pendingSkillFocusRef.current
    if (scrollContainer && pendingFocus !== null) {
      const focusKey = displayKeyByStepIndex.get(pendingFocus)
      const select = scrollContainer.querySelector<HTMLElement>(
        `.rotation-skill-select[data-rotation-step-index="${pendingFocus}"]`,
      )
      if (select) {
        select.focus({ preventScroll: true })
        select.scrollIntoView({ block: "nearest" })
        pendingSkillFocusRef.current = null
      } else if (focusKey) {
        scrollToRow(focusKey)
      }
    }
  }, [
    timeline,
    editorTimelineReady,
    rotation.steps,
    editorStepReplacements,
    editingRotationId,
    scrollToRow,
    displayKeyByStepIndex,
    windowStart,
    windowEnd,
  ])
  // Only a rendered container reports a real offset: a hidden one measures 0 and would
  // otherwise overwrite the saved position with the top of the list.
  useEffect(() => {
    const scrollContainer = rotationScrollRef.current
    if (!scrollContainer) return
    const record = () => {
      if (scrollContainer.clientHeight === 0) return
      savedScrollTopRef.current = scrollContainer.scrollTop
    }
    record()
    scrollContainer.addEventListener("scroll", record, { passive: true })
    return () => scrollContainer.removeEventListener("scroll", record)
  }, [rotationScrollRef])
  useLayoutEffect(() => {
    if (!active) return
    const scrollContainer = rotationScrollRef.current
    if (!scrollContainer) return
    // A pending event scroll or skill focus already chose a deliberate position.
    if (pendingEventScrollRef.current || pendingSkillFocusRef.current !== null) return
    // A different rotation, or a column change, makes the saved offset meaningless.
    if (scrollContainer.scrollHeight <= scrollContainer.clientHeight) return
    if (scrollContainer.scrollTop === savedScrollTopRef.current) return
    scrollContainer.scrollTop = savedScrollTopRef.current
  }, [active, rotationScrollRef])
  const totalRotationTime = currentCachedResult?.duration ?? 0
  const totalRotationDamage = currentCachedResult?.metrics.totalDamage ?? 0
  const rotationDps = currentCachedResult?.metrics.dps ?? 0
  const totalRotationHealing = currentCachedResult?.metrics.totalHealing ?? 0
  const rotationHps = currentCachedResult?.metrics.hps ?? 0
  const priorityStats: RotationPriority[] = []
  const priorityAttunementRows: RotationPriority[] = []
  const priorityInnerWays: RotationPriority[] = []
  const setupComparisons: Record<string, RotationPriority[]> = {}
  function openReadableRotation() {
    setReadableCopyStatus("")
    setReadableDialogOpen(true)
  }
  async function copyReadableRotation() {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(readableRotation)
      else {
        readableTextRef.current?.focus()
        readableTextRef.current?.select()
        if (!document.execCommand("copy")) throw new Error("Copy is unavailable")
      }
      setReadableCopyStatus(t("ui.app.copied"))
    } catch {
      readableTextRef.current?.focus()
      readableTextRef.current?.select()
      setReadableCopyStatus(t("ui.app.manualCopyInstruction"))
    }
  }
  /**
   * The subject a bundle is built from. One per rotation, so every variant below it and the
   * bundle that carries them are the same rotation measured against the same build.
   */
  const calculationSubjectFor = (rotationRecord: RotationRecord): CalculationSubject => ({
    rotationEventLimit,
    pathId,
    settings,
    skillOverrides,
    previewId,
    globalDebuffs,
    enemy,
    rotation: rotationRecord,
    setupSelections,
    build: {
      buildSetup,
      gearStatEffect,
      stats: displayedCharacterStats,
      rawStats: talentFormulaStats,
      baseStats: rawCharacterStats,
      attunement: attunementStats,
    },
  })

  const calculationBundleFor = useEffectEvent((rotationRecord: RotationRecord): RotationSimulationBundle =>
    buildRotationCalculationBundle(calculationSubjectFor(rotationRecord)),
  )

  // Only a complete baseline with the same calculation fingerprint can be shared.
  // Draft requests keep unique keys so cleanup can never cancel another revision or Main.
  const editorTimelineRequestRef = useRef(0)
  const lastPreviewRotationId = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (editorTimelineReady) {
      lastPreviewRotationId.current = editingRotationId
      return
    }
    const requested: EditorRevision = { id: editingRotationId, context: calculationContextKey, rotation }
    const newSelection = lastPreviewRotationId.current !== requested.id
    const cacheKey = `editor:${requested.id}:${(editorTimelineRequestRef.current += 1)}`
    let cancelled = false
    let timer: number
    const current = () => !cancelled
    const run = async () => {
      lastPreviewRotationId.current = requested.id
      try {
        const store = useDpsStore.getState()
        const bundle = calculationBundleFor(requested.rotation)
        if (newSelection) {
          const fingerprint = rotationBundleFingerprint(bundle)
          const status = store.entry("baseline", fingerprint)?.status
          if (status === "pending" || status === "ready") {
            const shared = await store.ensure({ kind: "baseline", cacheKey: fingerprint, build: () => bundle })
            if (!current()) return
            // Merged hits no longer correspond to individual editor rows.
            if (!shared.compactedInnerWayResults) {
              setEditorTimelineState({
                timeline: shared.timeline,
                fingerprint,
                rotation: requested.rotation,
                revision: requested,
              })
              return
            }
          }
        }
        const result = await store.ensure({ kind: "editorTimeline", cacheKey, build: () => bundle, priority: 450 })
        if (!current()) return
        setEditorTimelineState({ ...result, rotation: requested.rotation, revision: requested })
      } catch (error) {
        if (!current()) return
        if (error instanceof Error && error.message.includes("superseded")) {
          timer = window.setTimeout(() => void run(), 150)
          return
        }
        publishNotice({
          id: "editor-timeline",
          error: true,
          message: error instanceof Error ? error.message : t("ui.notices.calculationError"),
        })
      }
    }
    // Start the worker before the next render. Only edits to the same rotation need debouncing.
    if (newSelection) void run()
    else timer = window.setTimeout(() => void run(), 100)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      useDpsStore.getState().cancel("editorTimeline", cacheKey)
    }
  }, [calculationContextKey, editingRotationId, rotation, editorTimelineReady])

  useEffect(() => {
    if (!previewOpen || !editorTimelineReady) return
    const cacheKey = `playback:${editingRotationId}:${++editorTimelineRequestRef.current}`
    let cancelled = false
    const store = useDpsStore.getState()
    void store
      .ensure({
        kind: "editorTimeline",
        cacheKey,
        priority: 450,
        build: () => {
          const bundle = calculationBundleFor(rotation)
          return { ...bundle, timeline: { ...bundle.timeline, collectPlayback: true } }
        },
      })
      .then(result => {
        if (!cancelled) setPreviewTimeline(result.timeline)
      })
      .catch(error => {
        if (cancelled) return
        setExtensionOpen(false)
        publishNotice({
          id: "internal-experiment",
          error: true,
          message: error instanceof Error ? error.message : t("ui.notices.calculationError"),
        })
      })
    return () => {
      cancelled = true
      store.cancel("editorTimeline", cacheKey)
      setPreviewTimeline(undefined)
    }
  }, [previewOpen, editorTimelineReady, editingRotationId, calculationContextKey, rotation])

  const prepareBaselineCalculation = useEffectEvent((rotationRecord: RotationRecord) => {
    const bundle = calculationBundleFor(rotationRecord)
    return { bundle, fingerprint: rotationBundleFingerprint(bundle) }
  })
  const prepareGraduationCalculation = useEffectEvent((rotationRecord: RotationRecord) => {
    const environment: GraduationPresetEnvironment = {
      rotationEventLimit,
      pathId,
      martialArts: [...settings.weapons],
      rotation: { ...rotationRecord, ping: resolvePing(rotationRecord.ping, settings.ping) },
      breakthrough: settings.breakthrough,
      globalDebuffs,
      food: currentFood,
      enduranceFood: currentEnduranceFood,
      script: currentScript,
      divinecraft: currentDivinecraft,
      graduatedBuildIds: typedPathDefinitions[pathId].graduated,
      skillOverrides,
      previewId,
    }
    return buildGraduationBundleSet(environment)
  })

  /**
   * The graduation reading already in the cache, or undefined while any candidate is missing.
   * Every candidate names the same environment, so a partial set is not a smaller answer.
   */
  function cachedGraduationDps(prepared: ReturnType<typeof buildGraduationBundleSet>) {
    if (!prepared) return undefined
    const cached = prepared.candidates.flatMap(candidate => {
      const reading = useDpsStore.getState().peek("throughput", candidate.fingerprint)
      return reading ? [reading] : []
    })
    if (cached.length !== prepared.candidates.length) return undefined
    return selectHighestGraduationResult(cached)?.dps
  }
  function storeBaselineResult(id: string, key: string, result: RotationSimulationResult) {
    const next = { ...rotationResultsRef.current, [id]: { key, context: calculationContextKeyRef.current, result } }
    rotationResultsRef.current = next
    setRotationResults(next)
  }

  async function calculateBaselineForRotation(
    id: string,
    rotationRecord: RotationRecord,
    priority = 100,
    prepared = prepareBaselineCalculation(rotationRecord),
  ) {
    const resultKey = prepared.fingerprint
    const displayed = rotationResultsRef.current[id]
    if (displayed?.key === resultKey) {
      const cachedBaseline = useDpsStore.getState().peek("baseline", resultKey)
      if (cachedBaseline) return cachedBaseline
    }
    const result = await useDpsStore
      .getState()
      .ensure({ kind: "baseline", cacheKey: resultKey, build: () => prepared.bundle, priority })
    storeBaselineResult(id, resultKey, result)
    return result
  }

  const calculateEditorPreview = useEffectEvent(
    async (id: string, rotationRecord: RotationRecord, requestSequence: number) => {
      const prepared = prepareBaselineCalculation(rotationRecord)
      const resultKey = prepared.fingerprint
      const result = await useDpsStore
        .getState()
        .ensure({ kind: "baseline", cacheKey: resultKey, build: () => prepared.bundle, priority: 200 })
      if (editorPreviewRequestSequenceRef.current === requestSequence) storeBaselineResult(id, resultKey, result)
    },
  )

  async function calculateGraduationDps(rotationRecord: RotationRecord) {
    const prepared = prepareGraduationCalculation(rotationRecord)
    if (!prepared) return
    const throughputs = await Promise.all(
      prepared.candidates.map(candidate =>
        useDpsStore
          .getState()
          .ensure({
            kind: "throughput" as const,
            cacheKey: candidate.fingerprint,
            build: () => candidate.bundle,
            priority: 390,
          }),
      ),
    )
    const highest = selectHighestGraduationResult(throughputs)
    // The published graduation belongs to the rotation the editor published, so a reading that
    // arrived after the rotation changed is dropped rather than attributed to the new one.
    if (highest && graduationFingerprintRef.current === prepared.fingerprint) {
      const published = useRotationStore.getState().result
      if (published?.graduation?.fingerprint === prepared.fingerprint)
        useRotationStore.getState().publish({ ...published, graduation: { ...published.graduation, dps: highest.dps } })
    }
  }

  /**
   * Publishes the rotation being edited, when it is also the active one.
   *
   * Unsaved edits to the active rotation have always moved the headline, so while that is the
   * rotation on screen the editor is the authority on it. The application publishes the stored
   * record otherwise, and keeps this draft as its subject after leaving the editor. Publishing happens
   * where the numbers arrive rather than in an effect watching them, because the metrics are a
   * fresh object each render and an effect depending on one would republish on every render.
   */
  const publishDraft = useEffectEvent((id: string, rotationRecord: RotationRecord, metrics: RotationMetrics) => {
    if (id !== activeRotationId || editingRotationId !== activeRotationId) return
    const entry = rotationEntries.find(candidate => candidate.id === id)
    if (!entry) return
    const graduation = prepareGraduationCalculation(rotationRecord)
    graduationFingerprintRef.current = graduation?.fingerprint ?? null
    const bundle = calculationBundleFor(rotationRecord)
    const bundleKey = `${id}:${rotationBundleFingerprint(bundle)}`
    const held = useRotationStore.getState().result
    useRotationStore
      .getState()
      .publish({
        pathId,
        rotationId: id,
        rotationName: rotationEntryDisplayName(entry),
        rotationIsDefault: entry.isDefault === true,
        rotation: rotationRecord,
        bundle,
        bundleKey,
        metrics: baselineMetricsWithPreviousComparisons(
          metrics,
          held?.bundleKey === bundleKey ? held.metrics : undefined,
        ),
        draft: true,
        graduation: graduation
          ? { fingerprint: graduation.fingerprint, dps: cachedGraduationDps(graduation) }
          : undefined,
      })
  })

  /**
   * Resolves the active rotation's baseline without comparison variants. The baseline carries
   * the complete timeline and per-action results the editor displays; Main requests variants
   * separately when its comparison panels are visible.
   */
  const resolveRotationForEditor = useEffectEvent(
    async (id: string, rotationRecord: RotationRecord, prepared = prepareBaselineCalculation(rotationRecord)) => {
      const requestSequence = ++baselineRequestSequenceRef.current
      const contextKey = calculationContextKey
      const current = () =>
        baselineRequestSequenceRef.current === requestSequence &&
        calculationContextKeyRef.current === contextKey &&
        resolvedActiveRotationIdRef.current === id
      const store = useRotationStore.getState()
      try {
        store.startCategory("baseline")
        const baseline = await calculateBaselineForRotation(id, rotationRecord, 400, prepared)
        if (!current()) return "superseded" as const
        store.settleCategory("baseline")
        publishDraft(id, rotationRecord, baseline.metrics)

        // Graduation is the denominator of a percentage shown next to the current DPS, not a step
        // toward it, so it runs alongside the panels rather than holding them up.
        void calculateGraduationDps(rotationRecord).catch((graduationError: unknown) => {
          if (!current()) return
          publishNotice({
            id: "graduation-calculation",
            error: true,
            message: graduationError instanceof Error ? graduationError.message : t("ui.notices.calculationError"),
          })
        })

        return "published" as const
      } catch (calculationError) {
        if (baselineRequestSequenceRef.current !== requestSequence) return "superseded" as const
        publishNotice({
          id: "rotation-calculation",
          error: true,
          message: calculationError instanceof Error ? calculationError.message : t("ui.notices.calculationError"),
        })
        return "failed" as const
      }
    },
  )

  const localRotationCalculation: RotationMetrics = {
    totalDamage: totalRotationDamage,
    dps: rotationDps,
    unscaledTotalDamage: currentCachedResult?.metrics.unscaledTotalDamage ?? totalRotationDamage,
    unscaledDps: currentCachedResult?.metrics.unscaledDps ?? rotationDps,
    totalHealing: totalRotationHealing,
    hps: rotationHps,
    breakdown: currentCachedResult?.metrics.breakdown ?? emptyRotationBreakdown(),
    statPriority: priorityStats,
    attunementPriority: priorityAttunementRows,
    innerWayPriority: priorityInnerWays,
    setupComparisons,
  }
  const publishedResult = useRotationStore(state => state.result)
  const rotationCalculation = currentCachedResult?.metrics ?? localRotationCalculation

  // The rotation on screen is weighed against the active one the same way the build list weighs a
  // build against the active build. The editor publishes into the store only while the rotation on
  // screen is the active one, so whenever the two differ the store still holds the active
  // rotation's own reading, and no further calculation is needed to compare them.
  const editingIsActiveRotation = editingRotationId === activeRotationId
  const activeRotationReading =
    !editingIsActiveRotation && publishedResult?.rotationId === activeRotationId ? publishedResult : undefined
  const dpsDelta = activeRotationReading ? rotationCalculation.dps - activeRotationReading.metrics.dps : undefined

  useEffect(() => {
    const requestSequence = ++editorPreviewRequestSequenceRef.current
    if (!editorTimelineReady) return
    const timer = window.setTimeout(() => {
      void calculateEditorPreview(editingRotationId, rotation, requestSequence).catch(calculationError => {
        if (editorPreviewRequestSequenceRef.current !== requestSequence) return
        if (calculationError instanceof Error && calculationError.message.includes("superseded")) return
        publishNotice({
          id: "rotation-preview",
          error: true,
          message: calculationError instanceof Error ? calculationError.message : t("ui.notices.calculationError"),
        })
      })
    }, 250)
    return () => {
      window.clearTimeout(timer)
      if (editorPreviewRequestSequenceRef.current === requestSequence) editorPreviewRequestSequenceRef.current += 1
    }
  }, [calculationContextKey, editingRotationId, rotation, editorTimelineReady])

  useEffect(() => {
    const entries = rotationEntries.filter(entry => rotationAvailableForWeapons(entry, settings.weapons))
    const activeEntry =
      entries.find(entry => entry.id === activeRotationId) ??
      entries.find(entry => entry.id === defaultRotationId) ??
      entries[0]
    if (!activeEntry) return
    if (activeEntry.id === editingRotationId && !editorTimelineReady) return
    const activeRotation =
      activeEntry.id === editingRotationId ? rotation : rotationRecordForEntry(activeEntry, previewId)
    const prepared = prepareBaselineCalculation(activeRotation)
    void (async () => {
      const outcome = await resolveRotationForEditor(activeEntry.id, activeRotation, prepared)
      if (outcome !== "published") return
      if (calculationContextKeyRef.current !== calculationContextKey) return
    })()
  }, [
    activeRotationId,
    calculationContextKey,
    defaultRotationId,
    editingRotationId,
    editorTimelineReady,
    rotation,
    rotationEntries,
    previewId,
    settings.weapons,
  ])
  const exportLocale = getLocale()
  const skillPickerGroups = useMemo<SkillPickerGroup[]>(() => {
    void exportLocale
    return [
      ...rotationSkillGroups.map(group => ({
        label: skillCategoryLabel(group.category),
        options: group.skillIds.flatMap(id => {
          if (rotationActionOptionIds.includes(id)) return []
          const option = { value: id, label: skillDisplayName(calculationDefinitions.skills[id], id) }
          const aliases = (skillAliases.bySkill.get(id) ?? []).map(alias => ({
            value: rotationSkillAliasValue(alias.id),
            label: rotationSkillAliasLabel(alias.id),
          }))
          return [option].concat(aliases)
        }),
      })),
      {
        label: t("ui.app.events"),
        options: rotationEventOptionIds.map(id => ({ value: id, label: rotationEventDisplayName(id.slice(8)) })),
      },
      {
        label: t("ui.app.action"),
        options: rotationActionOptionIds.map(id => ({
          value: id,
          label: id.startsWith("__event:")
            ? rotationEventDisplayName(id.slice(8))
            : skillDisplayName(calculationDefinitions.skills[id], id),
        })),
      },
    ]
  }, [rotationSkillGroups, calculationDefinitions.skills, skillAliases, exportLocale])
  const pickerGroupsForStep = useRotationSkillPickerGroups(
    calculationDefinitions.skills,
    interrupts.before,
    comboChecks.unavailable,
    branches,
    skillAliases,
    skillPickerGroups,
  )
  const exportItems = useMemo(() => {
    // Rebuild localized names when the selected language changes.
    void exportLocale
    return rotationEntries
      .filter(entry => !entry.isDefault)
      .map(entry =>
        Object.assign(
          {
            id: entry.id,
            name: rotationEntryDisplayName(entry),
            detail: entry.martialArts.map(weapon => gameText(martialArtDefinitions[weapon].name)).join(" / "),
          },
          transferItemGroup(entry.martialArts),
        ),
      )
  }, [rotationEntries, exportLocale])

  const importItems = useMemo(() => {
    void exportLocale
    return (importPreview ?? []).map(entry =>
      Object.assign(
        {
          id: entry.id,
          name: rotationEntryDisplayName(entry),
          detail: entry.martialArts.map(weapon => gameText(martialArtDefinitions[weapon].name)).join(" / "),
        },
        transferItemGroup(entry.martialArts),
      ),
    )
  }, [importPreview, exportLocale])

  return (
    <Panel className="rotation-editor-panel">
      {previewOpen && editorTimelineReady && (
        <EditorExtension
          timeline={previewTimeline}
          resources={previewResources()}
          definitions={calculationDefinitions}
          anchor={anchorTime}
          targetType={target.id}
          onClose={() => setExtensionOpen(false)}
        />
      )}
      {importPreview && (
        <TransferSelectionDialog
          title={t("ui.app.importRotations")}
          items={importItems}
          confirmLabel={t("ui.app.import")}
          onConfirm={confirmRotationImport}
          onClose={() => setImportPreview(undefined)}
        />
      )}

      <div className="rotation-editor-layout">
        <aside className="rotation-list">
          <div className="rotation-list-heading">
            <span>{t("ui.app.rotations")}</span>
          </div>
          <div className="rotation-list-entries">
            <Button
              className="rotation-list-create"
              variant="secondary"
              size="small"
              type="button"
              onClick={addRotation}
            >
              <IconPlus size="1em" aria-hidden />
              <span>{t("ui.app.newRotation")}</span>
            </Button>
            <ReorderList
              entries={listedRotationEntries}
              onMove={(ids, from, to) => updateRotationEntries(current => reorderVisible(current, ids, from, to))}
            >
              {listedRotationEntries.map(entry => {
                const incompatible = !rotationAvailableForWeapons(entry, settings.weapons)
                return (
                  <ReorderRow
                    id={entry.id}
                    disabled={!!entry.isDefault}
                    label={rotationEntryDisplayName(entry)}
                    className={`rotation-list-item ${entry.id === activeRotationId ? "active" : ""} ${entry.id === editingRotationId ? "editing" : ""} ${incompatible ? "incompatible" : ""}`}
                    key={entry.id}
                  >
                    {handle => (
                      <>
                        {handle}
                        <button
                          className="rotation-select-button"
                          type="button"
                          title={incompatible ? t("ui.app.selectThisRotationAndSwitchToItsMartial") : undefined}
                          onClick={() => selectRotation(entry)}
                        >
                          <strong>
                            {entry.id === activeRotationId && (
                              <span className="active-rotation-icon" title={t("ui.app.activeRotation")}>
                                <IconPointFilled size="1em" aria-hidden />
                              </span>
                            )}
                            {rotationEntryDisplayName(entry)}
                          </strong>
                        </button>
                        {!entry.isDefault && (
                          <span className="rotation-list-actions">
                            <button
                              className="rotation-remove-button"
                              type="button"
                              aria-label={t("ui.app.removeNamedRotation", {
                                name: entry.rotation.name || t("ui.app.rotation"),
                              })}
                              title={t("ui.app.removeRotation")}
                              disabled={listedRotationEntries.length <= 1}
                              onClick={event => {
                                event.stopPropagation()
                                removeRotation(entry.id)
                              }}
                            >
                              <IconX size="1em" aria-hidden />
                            </button>
                          </span>
                        )}
                      </>
                    )}
                  </ReorderRow>
                )
              })}
            </ReorderList>
          </div>
          <div className="rotation-transfer-actions">
            <div>
              <ExportSelection
                title={t("ui.exportSelection.rotations")}
                items={exportItems}
                onExport={exportRotations}
              />
              <Button
                variant="secondary"
                size="small"
                type="button"
                onClick={() => rotationImportInputRef.current?.click()}
              >
                {t("ui.app.import")}
              </Button>
              <input
                ref={rotationImportInputRef}
                type="file"
                accept="application/json,.json"
                aria-label={t("ui.app.importRotations")}
                onChange={importRotations}
                hidden
              />
            </div>
          </div>
        </aside>
        {editingEntry ? (
          <div className="rotation-editor-content">
            <div className="skill-detail-heading">
              <div>
                {editingName && !rotationLocked ? (
                  <input
                    ref={rotationNameInputRef}
                    className="rotation-name-input"
                    value={rotation.name}
                    onChange={event => setRotation({ ...rotation, name: event.target.value })}
                    onBlur={() => setEditingName(false)}
                    onKeyDown={event => {
                      if (event.key === "Enter") setEditingName(false)
                    }}
                  />
                ) : (
                  <h3>
                    {editingRotationDisplayName}
                    {!rotationLocked && (
                      <button
                        className="icon-button"
                        type="button"
                        aria-label={t("ui.app.editRotationName")}
                        title={t("ui.app.editRotationName")}
                        onClick={() => setEditingName(true)}
                      >
                        <IconEdit size="1em" aria-hidden />
                      </button>
                    )}
                  </h3>
                )}
                {rotationLocked && (
                  <p className="rotation-default-note">{t("ui.app.thisIsAPrebuiltDefaultRotationAndCannot")}</p>
                )}
              </div>
              <div className="detail-active-actions">
                <span className="rotation-heading-actions">
                  {view && (
                    <>
                      {" "}
                      <Button
                        variant="secondary"
                        size="small"
                        disabled={!resolvedEditorTimeline?.[0]?.timelineEndTime}
                        onClick={() => setExtensionOpen(true)}
                      >
                        {view.label}
                      </Button>
                      <Button variant="secondary" size="small" onClick={logout}>
                        {t("ui.access.signOut")}
                      </Button>
                    </>
                  )}
                  <Button
                    variant="secondary"
                    size="small"
                    type="button"
                    disabled={timeline.length === 0}
                    onClick={openReadableRotation}
                  >
                    {t("ui.app.readableFormat")}
                  </Button>
                  {!rotationLocked && (
                    <>
                      <Button variant="secondary" size="small" type="button" onClick={resetRotation}>
                        {t("ui.app.reset")}
                      </Button>
                      <Button variant="primary" size="small" type="button" onClick={save}>
                        {t("ui.app.save")}
                      </Button>
                    </>
                  )}
                  <span className="rotation-activation-actions">
                    <Button
                      aria-label={t("ui.app.duplicate")}
                      title={t("ui.app.duplicate")}
                      variant="secondary"
                      size="small"
                      iconOnly
                      type="button"
                      onClick={duplicateRotation}
                    >
                      <IconCopy size="1em" aria-hidden />
                    </Button>
                    <Button
                      className="detail-active-button"
                      size="small"
                      type="button"
                      disabled={editingRotationId === activeRotationId}
                      onClick={() => activateRotation(editingRotationId)}
                    >
                      {editingRotationId === activeRotationId ? t("ui.app.active") : t("ui.app.makeActive")}
                    </Button>
                  </span>
                </span>
              </div>
            </div>
            <div className="rotation-target-controls">
              <div className="rotation-target-settings">
                <label className="rotation-target-select">
                  <span>{t("ui.app.target")}</span>
                  <select
                    disabled={rotationLocked}
                    value={target.type}
                    onChange={event => {
                      const category = event.target.value as TargetCategory
                      const profile = targetProfiles.find(candidate => candidate.type === category)
                      if (!profile) return
                      updateRotationCalculationSetting(current => ({
                        ...current,
                        targetType: profile.id,
                        targetAutoAttack: targetAutoAttackEnabled(current),
                      }))
                    }}
                  >
                    {TARGET_CATEGORIES.map(category => (
                      <option key={category} value={category}>
                        {gameText(category)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="rotation-group-size">
                  <span>{t("ui.app.groupType")}</span>
                  <select
                    disabled={rotationLocked}
                    value={rotation.groupSize ?? 1}
                    onChange={event => {
                      const groupSize = Number(event.target.value)
                      if (groupSize !== 1 && groupSize !== 5 && groupSize !== 10) return
                      updateRotationCalculationSetting(current => ({ ...current, groupSize }))
                    }}
                  >
                    <option value={1}>{t("ui.app.solo")}</option>
                    <option value={5}>{t("ui.app.team")}</option>
                    <option value={10}>{t("ui.app.group")}</option>
                  </select>
                </label>
                <RotationEnemyCountField
                  key={`enemy-count-${editingRotationId}`}
                  value={normalizeEnemyCount(rotation.enemyCount)}
                  disabled={rotationLocked}
                  onCommit={enemyCount => updateRotationCalculationSetting(current => ({ ...current, enemyCount }))}
                />
                <RotationOverrideField
                  label={t("ui.app.ping")}
                  className="rotation-ping-field ping-field"
                  resetTitle={t("ui.app.pingInherit")}
                  min={0}
                  max={999}
                  step={1}
                  inputMode="numeric"
                  key={editingRotationId}
                  value={rotation.ping}
                  inheritedValue={settings.ping}
                  disabled={rotationLocked}
                  onCommit={ping => updateRotationCalculationSetting(current => ({ ...current, ping }))}
                />
                <label className="rotation-option-toggle">
                  <input
                    type="checkbox"
                    disabled={rotationLocked}
                    checked={rotation.divinecraftDamage !== false}
                    onChange={event =>
                      updateRotationCalculationSetting(current => ({
                        ...current,
                        divinecraftDamage: event.target.checked,
                      }))
                    }
                  />
                  <span>{t("ui.app.divinecraftDamage")}</span>
                </label>
              </div>
              <div className="rotation-target-profile">
                <label className="rotation-target-select">
                  <span>{t("ui.app.type")}</span>
                  <select
                    disabled={rotationLocked}
                    value={profileId}
                    onChange={event =>
                      updateRotationCalculationSetting(current => ({
                        ...current,
                        targetType: event.target.value as TargetType,
                        targetAutoAttack: targetAutoAttackEnabled(current),
                      }))
                    }
                  >
                    {profileId === "" && (
                      <option value="" disabled>
                        {t("ui.app.notSpecified")}
                      </option>
                    )}
                    {targetProfilesForCategory.map(profile => (
                      <option key={profile.id} value={profile.id}>
                        {gameText(profile.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="rotation-option-toggle">
                  <input
                    type="checkbox"
                    disabled={rotationLocked}
                    checked={rotation.infiniteVitality === true}
                    onChange={event =>
                      updateRotationCalculationSetting(current => ({
                        ...current,
                        infiniteVitality: event.target.checked,
                      }))
                    }
                  />
                  <span>{t("ui.app.infiniteVitality")}</span>
                </label>
                <label className="rotation-option-toggle">
                  <input
                    type="checkbox"
                    disabled={rotationLocked || target.type !== "Dummy"}
                    checked={target.type === "Dummy" && targetAutoAttackEnabled(rotation)}
                    onChange={event =>
                      updateRotationCalculationSetting(current => ({
                        ...current,
                        targetAutoAttack: event.target.checked,
                      }))
                    }
                  />
                  <span>{t("ui.app.targetAutoAttack")}</span>
                </label>
                <label className="rotation-option-toggle">
                  <input
                    type="checkbox"
                    disabled={rotationLocked || !target.qi || targetMaxHP === undefined}
                    checked={automaticQi}
                    onChange={event =>
                      updateRotationCalculationSetting(current => ({
                        ...current,
                        automaticQiDamage: event.target.checked,
                      }))
                    }
                  />
                  <span>{t("ui.app.targetQiCalculation")}</span>
                </label>
                <label className="rotation-option-toggle">
                  <input
                    type="checkbox"
                    disabled={rotationLocked}
                    checked={rotation.distanceEvaluation === true}
                    onChange={event =>
                      updateRotationCalculationSetting(current => ({
                        ...current,
                        distanceEvaluation: event.target.checked,
                      }))
                    }
                  />
                  <span>{t("ui.app.distanceEvaluation")}</span>
                </label>
                <RotationOverrideField
                  key={editingRotationId}
                  label={t("ui.app.targetHp")}
                  className="rotation-target-hp"
                  inheritedValue={target.maxHP}
                  value={rotation.targetHP}
                  min={1}
                  step="any"
                  inputMode="decimal"
                  formatDisplay={formatThroughput}
                  disabled={rotationLocked}
                  onCommit={targetHP => updateRotationCalculationSetting(current => ({ ...current, targetHP }))}
                />
              </div>
            </div>
            <div className="rotation-toolbar">
              <span>
                {rotation.steps.filter(step => step.type === "skill").length} {t("ui.app.steps")}{" "}
                {formatNumber(totalRotationTime)}
                {t("ui.app.sTotalTime")}
              </span>
              {invalidInterrupt && <output className="rotation-interrupt-error">{t("ui.app.invalidInterrupt")}</output>}
              {branches.invalid.size > 0 && (
                <output id={branchWarningId} className="rotation-interrupt-error">
                  {t("ui.app.invalidSkillBranch")}
                </output>
              )}
              {unfundedCast !== undefined && (
                <output id={vitalityWarningId} className="rotation-interrupt-error">
                  {t("ui.app.insufficientVitality")}
                </output>
              )}
              {comboChecks.invalid.size > 0 && (
                <output id={comboWarningId} className="rotation-interrupt-error">
                  {t("ui.app.invalidCombo")}
                </output>
              )}
              <span className="rotation-results">
                {currentCachedResult ? (
                  <>
                    <span>
                      {t("system.totalDamage")}: {formatThroughput(rotationCalculation.totalDamage)}{" "}
                      {dpsDelta === undefined ? (
                        <small className="rotation-results-rate">
                          ({formatThroughput(rotationCalculation.dps)} {t("system.dps")})
                        </small>
                      ) : (
                        <Tooltip
                          className="rotation-results-rate-tooltip"
                          content={
                            <>
                              <span className="rotation-results-rate-row">
                                <span>{t("ui.app.notActiveDps")}</span>
                                <strong>{formatThroughput(rotationCalculation.dps)}</strong>
                              </span>
                              <span className="rotation-results-rate-row">
                                <span>{t("ui.app.rotationUsed")}</span>
                                <strong>{activeRotationReading?.rotationName ?? ""}</strong>
                              </span>
                            </>
                          }
                        >
                          <small className={`rotation-results-rate ${throughputDeltaClass(dpsDelta, "damage")}`}>
                            ({formatThroughput(rotationCalculation.dps)}, {formatThroughputDelta(dpsDelta)}{" "}
                            {t("system.dps")})
                          </small>
                        </Tooltip>
                      )}
                    </span>
                    {rotationCalculation.totalHealing > 0 ? (
                      <span className="healing-value">
                        {t("system.totalHealing")}: +{formatThroughput(rotationCalculation.totalHealing)}
                        {rotationCalculation.hps > 0 ? (
                          <>
                            {" "}
                            <small className="rotation-results-rate">
                              ({formatThroughput(rotationCalculation.hps)} {t("system.hps")})
                            </small>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                  </>
                ) : null}
                {rotationResultPending ? (
                  <CalculationStatus
                    busy
                    label={calculationStatusLabel(true, undefined)}
                    className="rotation-results-status"
                  />
                ) : null}
              </span>
            </div>
            <div className="rotation-scroll-content" ref={rotationScrollRef}>
              <div className="rotation-table" style={rotationTableStyle}>
                <div className="rotation-table-header">
                  <span></span>
                  <span>#</span>
                  <span>{t("ui.app.startTime")}</span>
                  <span>{t("ui.app.castTime")}</span>
                  <span>{t("ui.app.skill")}</span>
                  <span>{t("ui.app.modifiers")}</span>
                  {showDistanceColumn && <span>{t("ui.app.distance")}</span>}
                  {showSelfHPColumn && <span>{t("ui.app.selfHp")}</span>}
                  {showTargetHPColumn && <span>{t("ui.app.hp")}</span>}
                  {showQiColumn && <span>{t("ui.app.qi")}</span>}
                  {showHellfireColumn && <span>{t("system.resource.hellfire")}</span>}
                  {showZenithColumn && <span>{t("system.resource.swordsZenith")}</span>}
                  {showNobleWillColumn && <span>{t("system.resource.nobleWill")}</span>}
                  {showHeavensWillColumn && <span>{t("system.resource.heavensWill")}</span>}
                  {showVitalityColumn && <span>{t("system.resource.vitality")}</span>}
                  {displayedResources.map(({ resource, label }) => (
                    <span key={resource}>{label}</span>
                  ))}
                  <span className="rotation-damage-heading">{t("ui.app.damage")}</span>
                  <span>{t("ui.app.buff")}</span>
                  <span>{t("ui.app.debuff")}</span>
                  <span>{t("ui.app.actions")}</span>
                </div>
                <div className="rotation-step-list" ref={rotationStepListRef} style={stepListStyle}>
                  {visibleEntries.map((entry, visibleIndex) => {
                    const row = entry.row
                    if (row.kind === "damageGroup") {
                      const groupSkillId = row.step.type === "skill" ? row.step.skill : undefined
                      const damage =
                        currentCachedResult?.metrics.breakdown.casts.find(cast => cast.skillId === groupSkillId)
                          ?.damage ?? 0
                      return (
                        <div
                          className="rotation-row-group"
                          key={`${row.id}-summary`}
                          data-window-key={`${row.id}-summary`}
                          ref={rowWindow.measure(`${row.id}-summary`)}
                        >
                          <div className="rotation-table-row">
                            <span aria-hidden="true" />
                            <span aria-hidden="true" />
                            <span aria-hidden="true" />
                            <span aria-hidden="true" />
                            <span className="rotation-skill-name">
                              <RotationSkillName skill={row.skill} fallback={groupSkillId ?? ""} />
                            </span>
                            <span aria-hidden="true" />
                            {showDistanceColumn && <span aria-hidden="true" />}
                            {showSelfHPColumn && <span aria-hidden="true" />}
                            {showTargetHPColumn && <span aria-hidden="true" />}
                            {showQiColumn && <span aria-hidden="true" />}
                            {showHellfireColumn && <span aria-hidden="true" />}
                            {showZenithColumn && <span aria-hidden="true" />}
                            {showNobleWillColumn && <span aria-hidden="true" />}
                            {showHeavensWillColumn && <span aria-hidden="true" />}
                            {showVitalityColumn && <span aria-hidden="true" />}
                            {displayedResources.map(({ resource }) => (
                              <span key={resource} aria-hidden="true" />
                            ))}
                            <span className="rotation-damage-value" data-mobile-label={t("ui.app.damage")}>
                              {formatThroughput(damage)}
                            </span>
                            <span aria-hidden="true" />
                            <span aria-hidden="true" />
                            <span aria-hidden="true" />
                          </div>
                        </div>
                      )
                    }
                    const isAction = entry.kind === "action"
                    const { step: timelineStep, startTime, skill: timelineSkill } = row
                    const authoredStep =
                      isAutomaticDelay(timelineStep) || row.rotationIndex === undefined || !editorTimelineReady
                        ? timelineStep
                        : (rotation.steps[row.rotationIndex] ?? timelineStep)
                    // Input values follow the current edit while the timeline keeps its last resolved display.
                    const currentStep = row.rotationIndex === undefined ? undefined : rotation.steps[row.rotationIndex]
                    const walkGoal =
                      currentStep?.type === "skill" || currentStep?.event === "Delay" ? currentStep.moveTo : undefined
                    const bossBoostStep =
                      currentStep?.type === "event" && currentStep.event === "BossGeneralDamageBoost"
                        ? currentStep
                        : undefined
                    const step = authoredStep
                    const skill =
                      authoredStep.type === "skill"
                        ? (calculationDefinitions.skills[authoredStep.skill ?? ""] ?? timelineSkill)
                        : timelineSkill
                    const castTime = row.effectiveCastTime
                    const effectNames = (
                      effects: Array<{
                        name: string
                        stack?: number
                        maxStack?: number
                        remainingTriggers?: number
                        expiresAt?: number
                        hideRemainingTime?: boolean
                        averageStackOnly?: boolean
                      }>,
                      atTime: number,
                    ) => {
                      const shown = visibleTimelineEffects(effects, calculationDefinitions.effectDefinitions)
                      return shown.length === 0 ? (
                        ""
                      ) : (
                        <span className="effect-plates">
                          {shown.map(effect => {
                            const definition = calculationDefinitions.effectDefinitions[effect.name]
                            const description = gameText(definition?.description?.trim())
                            const name = gameText(definition?.name ?? effect.name)
                            const showStack =
                              effect.stack !== undefined &&
                              (effect.maxStack === undefined ||
                                effect.maxStack > 1 ||
                                (effect.averageStackOnly && Math.abs(effect.stack - 1) > 1e-9))
                            const label = `${gameText(definition?.shortName) || name}${showStack ? ` ×${formatNumber(effect.stack ?? 0)}` : ""}`
                            const timeLeft =
                              effect.expiresAt === undefined ? "∞" : Math.max(0, effect.expiresAt - atTime).toFixed(2)
                            const finiteListener = definition?.listen?.find(
                              listener =>
                                typeof listener.maxTriggers === "number" &&
                                Number.isFinite(listener.maxTriggers) &&
                                listener.action?.type === "trigger" &&
                                typeof listener.action.value === "string",
                            )
                            const triggerSkillId = finiteListener?.action?.value
                            const remainingTriggerName =
                              typeof triggerSkillId === "string"
                                ? gameText(calculationDefinitions.skills[triggerSkillId]?.name ?? triggerSkillId)
                                : ""
                            let plateKind = ""
                            switch (true) {
                              case dotEffectIds.has(effect.name):
                                plateKind = " effect-plate-dot"
                                break
                              case definition?.badgeColor === "red":
                                plateKind = " effect-plate-general-debuff"
                                break
                            }
                            return (
                              <Tooltip
                                key={`${effect.name}-${effect.stack ?? 1}`}
                                className="effect-plate-tooltip"
                                align="end"
                                tabIndex={0}
                                content={
                                  <>
                                    {effect.averageStackOnly ? (
                                      <span>
                                        {t("ui.app.averageStack")}: {formatNumber(effect.stack ?? 0)}
                                      </span>
                                    ) : (
                                      <>
                                        {effect.remainingTriggers !== undefined && remainingTriggerName ? (
                                          <>
                                            <strong>{name}</strong>
                                            <span>
                                              {t("ui.app.remainingTriggerCount", {
                                                name: remainingTriggerName,
                                                number: effect.remainingTriggers,
                                              })}
                                            </span>
                                            {!effect.hideRemainingTime ? (
                                              <span>{t("ui.app.sLeft", { number: timeLeft })}</span>
                                            ) : null}
                                          </>
                                        ) : (
                                          <strong>
                                            {effect.hideRemainingTime
                                              ? name
                                              : `${name} - ${t("ui.app.sLeft", { number: timeLeft })}`}
                                          </strong>
                                        )}
                                        {description ? <span>{description}</span> : null}
                                      </>
                                    )}
                                  </>
                                }
                              >
                                <Chip className={`effect-plate${plateKind}`}>{label}</Chip>
                              </Tooltip>
                            )
                          })}
                        </span>
                      )
                    }
                    const actionIndex = entry.actionIndex
                    const actionTime = entry.time
                    const isManualEvent = step.type === "event"
                    const isDelayEvent = isManualEvent && step.event === "Delay"
                    const isFixedTime = isFixedTimeEvent(authoredStep)
                    const canStartAtRow =
                      row.rotationIndex === undefined
                        ? canUseRotationStart(authoredStep)
                        : canUseRotationStartAt(rotation.steps, row.rotationIndex)
                    const isEventMovable = authoredStep.type === "event" && authoredStep.event !== "Delay"
                    const isEventTimeEditable = supportsEventStartTime(authoredStep)
                    const isProtectedDelay = isAutomaticDelay(step)
                    const isGeneratedEvent =
                      step.type === "event" &&
                      step.event === "TakeDamage" &&
                      "automatic" in step &&
                      step.automatic === "targetAttack"
                    const rowReadOnly = rotationLocked || isGeneratedEvent || row.rotationIndex === undefined
                    const resolvedTakeDamage =
                      step.type === "event" && step.event === "TakeDamage"
                        ? Number(row.actions.find(action => action.type === "takeDamage")?.damage ?? step.damage)
                        : 0
                    const skillNumber =
                      step.type === "skill" && row.rotationIndex !== undefined
                        ? rotation.steps.slice(0, row.rotationIndex).filter(candidate => candidate.type === "skill")
                            .length
                        : ""
                    const isAttachedEvent = Boolean(attachedTargetForStep(authoredStep))
                    const availableAttachmentTargets = isEventMovable
                      ? availableAttachmentTargetsForEvent(authoredStep)
                      : []
                    const attachedTargetIndex =
                      isEventMovable && row.rotationIndex !== undefined
                        ? attachmentTargetIndexForEvent(row.rotationIndex, row, availableAttachmentTargets)
                        : -1
                    const previousAttachmentTargetIndex =
                      isEventMovable && row.rotationIndex !== undefined
                        ? attachmentTargetIndexForEvent(row.rotationIndex, row, availableAttachmentTargets, -1)
                        : -1
                    const nextAttachmentTargetIndex =
                      isEventMovable && row.rotationIndex !== undefined
                        ? attachmentTargetIndexForEvent(row.rotationIndex, row, availableAttachmentTargets, 1)
                        : -1
                    const attachedSiblingAbove =
                      isAttachedEvent && !isFixedTime && row.rotationIndex !== undefined
                        ? attachedEventSiblingIndex(rotation.steps, row.rotationIndex, -1)
                        : -1
                    const attachedSiblingBelow =
                      isAttachedEvent && !isFixedTime && row.rotationIndex !== undefined
                        ? attachedEventSiblingIndex(rotation.steps, row.rotationIndex, 1)
                        : -1
                    const eventStartTime =
                      isFixedTime &&
                      !isGeneratedEvent &&
                      "startTime" in authoredStep &&
                      typeof authoredStep.startTime === "number"
                        ? authoredStep.startTime
                        : isAttachedEvent && attachedTargetIndex >= 0
                          ? (availableAttachmentTargets[attachedTargetIndex]?.time ?? startTime) - anchorTime
                          : displayTime(startTime)
                    const stepSkill = step.type === "skill" ? step.skill : undefined
                    const actionsExpanded = skillActionsExpanded(row.id)
                    const actionState =
                      actionIndex === undefined
                        ? undefined
                        : (row.actionStates[actionIndex] ?? {
                            buffs: row.buffs,
                            debuffs: row.debuffs,
                            distance: row.distance,
                            currentHPRatio: row.currentHPRatio,
                            targetHPRatio: row.targetHPRatio,
                            targetQiRatio: row.targetQiRatio,
                            resources: row.resources,
                          })
                    const selfHPMaximum = Math.max(1, displayedCharacterStats.maxHp)
                    const selfHPPercentage = (actionState?.currentHPRatio ?? row.currentHPRatio) * 100
                    const selfHPEventPercentage =
                      step.type === "event" && step.event === "SelfHP"
                        ? ("currentHP" in step && typeof step.currentHP === "number"
                            ? step.currentHP / selfHPMaximum
                            : (step.currentHPRatio ?? 1)) * 100
                        : selfHPPercentage
                    const durationEvent =
                      isManualEvent && (isControlEvent(step.event) || step.event === "Delay") ? step.event : undefined
                    const editableCastTime =
                      step.type === "skill" && Boolean(skill?.editableCastTime) && !skill?.subAction?.length
                    const durationMaximum = step.type === "skill" ? editableCastTimeMaximum(row.skill) : undefined
                    const durationMinimum =
                      step.type === "skill"
                        ? editableCastTimeMinimum(
                            row.skill,
                            rotation.steps,
                            row.rotationIndex,
                            calculationDefinitions.skills,
                          )
                        : 0
                    const durationDraft = eventDurationDrafts[row.id]
                    const belowMinimum =
                      durationMinimum > 0 && durationDraft !== undefined && Number(durationDraft) < durationMinimum
                    const selectedInterrupt = isAction
                      ? undefined
                      : skillInterruptPoint(step, skill, calculationDefinitions.skills)
                    const fullCastTiming =
                      skill?.fullCastDescription && typeof skill.castTime === "number"
                        ? { time: skill.castTime, description: skill.fullCastDescription }
                        : undefined
                    const stepInterruptAt = selectedInterrupt
                      ? skillInterruptKey(selectedInterrupt)
                      : step.type === "skill"
                        ? step.interruptAt
                        : undefined
                    const interruptPoints = stepSkill && !isAction ? interruptOptionsBySkill.get(stepSkill) : undefined
                    const showDurationInput =
                      !rowReadOnly &&
                      !isProtectedDelay &&
                      (durationEvent ||
                        (editableCastTime &&
                          stepInterruptAt === undefined &&
                          (!interruptPoints || typeof row.skill?.editableCastTime === "object")))
                    const invalidStepInterrupt =
                      row.rotationIndex !== undefined && interrupts.invalidSteps.has(row.rotationIndex)
                    const precedingInterrupt =
                      row.rotationIndex === undefined ? undefined : interrupts.before.get(row.rotationIndex)
                    const invalidFollowUp = Boolean(
                      stepSkill &&
                      !canFollowInterrupt(precedingInterrupt, stepSkill, calculationDefinitions.skills[stepSkill]),
                    )
                    const invalidVitality = unfundedCast !== undefined && row.rotationIndex === unfundedCast
                    const invalidCombo = row.rotationIndex !== undefined && comboChecks.invalid.has(row.rotationIndex)
                    const invalidBranch = row.rotationIndex !== undefined && branches.invalid.has(row.rotationIndex)
                    const durationLabel =
                      step.type === "skill" && typeof row.skill?.editableCastTime === "object"
                        ? t("ui.app.duration")
                        : t("ui.app.castTime")
                    let durationValue = 0
                    switch (step.type) {
                      case "skill":
                        durationValue = Math.max(
                          durationMinimum,
                          Math.min(
                            step.duration ?? durationMaximum ?? baseSkillCastTime(row.skill),
                            durationMaximum ?? Number.POSITIVE_INFINITY,
                          ),
                        )
                        break
                      case "event":
                        if (durationEvent)
                          durationValue =
                            ("duration" in step ? step.duration : undefined) ??
                            (durationEvent === "Delay" ? 1 : eventDefaultDuration(durationEvent))
                        break
                    }
                    const hasSkillModifiers = step.type === "skill" && row.kind === "rotation"
                    const hitSkillId = selectedInterrupt?.route?.legacySkillId ?? stepSkill
                    const outcomes = hitSkillId === undefined ? undefined : outcomesBySkill.get(hitSkillId)
                    const canForceAffinity = outcomes?.has("damage") === true
                    const hasHitModifier = hasSkillModifiers && Boolean(outcomes?.size)
                    const hitModifier =
                      step.type === "skill" && (canForceAffinity || step.hitModifier !== "affinity")
                        ? step.hitModifier
                        : undefined
                    const hasTimingControl =
                      hasSkillModifiers && Boolean(fullCastTiming || interruptPoints || stepInterruptAt !== undefined)
                    const timingValue = stepInterruptAt ?? (fullCastTiming?.time === durationValue ? "full" : "")
                    const defaultTimingLabel = fullCastTiming ? t("ui.app.duration") : t("ui.app.fullCast")
                    const fullCastTimingLabel =
                      fullCastTiming && interruptTimingText(fullCastTiming.time, fullCastTiming.description)
                    const selectedTimingOption = interruptPoints?.find(point => point.key === stepInterruptAt)
                    const missingTimingTime =
                      stepInterruptAt === undefined ? undefined : row.interruptTimes?.get(stepInterruptAt)
                    const missingTimingLabel =
                      missingTimingTime !== undefined
                        ? interruptTimingText(missingTimingTime)
                        : typeof stepInterruptAt === "number"
                          ? t("ui.app.interruptTiming")
                          : stepInterruptAt
                    const fullCastSelectionLabel = timingValue === "full" ? fullCastTimingLabel : undefined
                    const readOnlyTimingLabel = selectedTimingOption
                      ? interruptOptionText(row, selectedTimingOption)
                      : (missingTimingLabel ?? fullCastSelectionLabel ?? defaultTimingLabel)
                    const actionBuffs =
                      Array.from(actionState?.buffs.values() ?? []).filter(
                        effect => effect.expiresAt === undefined || effect.expiresAt > actionTime,
                      ) ?? []
                    const actionDebuffs =
                      Array.from(actionState?.debuffs.values() ?? []).filter(
                        effect => effect.expiresAt === undefined || effect.expiresAt > actionTime,
                      ) ?? []
                    const fengRui = row.buffs.get("BoltFengRui")
                    const fengRuiActive = Boolean(
                      fengRui && (fengRui.expiresAt === undefined || fengRui.expiresAt > startTime),
                    )
                    const actionFengRuiActive = actionBuffs.some(effect => effect.name === "BoltFengRui")
                    const fengRuiLabel = gameText(
                      calculationDefinitions.effectDefinitions.BoltFengRui?.name ?? "Lethal",
                    )
                    const { skillExpectedStacks, skillBreakdown } =
                      (!isAction && castDisplayByRow.get(row)) || EMPTY_CAST_DISPLAY
                    const displayedSkillBuffs = withExpectedOutcomeBuffPlates(
                      Array.from(row.buffs.values()),
                      skillExpectedStacks?.buffs,
                    )
                    const displayedSkillDebuffs = withExpectedDebuffPlates(
                      Array.from(row.debuffs.values()),
                      skillExpectedStacks?.debuffs,
                      calculationDefinitions.effectDefinitions,
                    )
                    const displayedActionDebuffs = withExpectedDebuffPlates(
                      actionDebuffs,
                      actionState?.expectedDebuffStacks,
                      calculationDefinitions.effectDefinitions,
                    )
                    return (
                      <div
                        className="rotation-row-group"
                        key={displayEntryKey(entry)}
                        data-window-key={displayEntryKey(entry)}
                        data-window-last={windowStart + visibleIndex === displayEntries.length - 1 ? "" : undefined}
                        ref={rowWindow.measure(displayEntryKey(entry))}
                      >
                        {!isAction && (
                          <div
                            className={`rotation-table-row ${isManualEvent ? "rotation-event-row" : ""} ${isManualEvent && step.event === "Move" ? "rotation-move-event-row" : ""} ${isManualEvent && step.event === "TakeDamage" ? "rotation-take-damage-event-row" : ""} ${isFixedTime ? "rotation-fixed-time-event" : ""}`}
                            data-rotation-step-index={row.rotationIndex}
                            data-invalid-interrupt={
                              invalidStepInterrupt ||
                              invalidFollowUp ||
                              invalidCombo ||
                              invalidBranch ||
                              invalidVitality
                                ? ""
                                : undefined
                            }
                          >
                            {row.kind === "rotation" ? (
                              <button
                                className={`start-marker ${startAnchor.rowId === row.id && startAnchor.actionIndex === undefined ? "active" : ""}`}
                                type="button"
                                aria-label={t("ui.app.setFightStartHere")}
                                title={t("ui.app.setFightStartHere")}
                                disabled={rowReadOnly || isProtectedDelay || !canStartAtRow}
                                onClick={() => selectStart(row.rotationIndex ?? 0)}
                              >
                                {startAnchor.rowId === row.id && startAnchor.actionIndex === undefined ? "→" : "•"}
                              </button>
                            ) : (
                              <span aria-hidden="true" />
                            )}
                            <span className="rotation-index">{skillNumber}</span>
                            <span className="rotation-mobile-field" data-mobile-label={t("ui.app.startTime")}>
                              {isManualEvent ? (
                                !isEventTimeEditable || rowReadOnly ? (
                                  <span>
                                    {formatNumber(eventStartTime)}
                                    {t("ui.app.s")}
                                  </span>
                                ) : (
                                  <span className={`rotation-event-time-control ${isFixedTime ? "fixed" : ""}`}>
                                    <input
                                      className="rotation-event-time"
                                      data-fixed-time={isFixedTime || undefined}
                                      aria-label={t("ui.app.startTime")}
                                      title={isFixedTime ? t("ui.app.fixedTime") : undefined}
                                      type="number"
                                      step="0.01"
                                      value={eventTimeDrafts[row.id] ?? formatNumber(eventStartTime)}
                                      onChange={event =>
                                        setEventTimeDrafts(current => ({ ...current, [row.id]: event.target.value }))
                                      }
                                      onBlur={() => commitEventTime(row.id, row.rotationIndex ?? 0)}
                                      onKeyDown={event => {
                                        if (event.key === "Enter") event.currentTarget.blur()
                                      }}
                                    />
                                    {isFixedTime ? <IconClockPin size="1em" aria-hidden /> : null}
                                  </span>
                                )
                              ) : !row.skipped ? (
                                <span>
                                  {formatNumber(displayTime(startTime))}
                                  {t("ui.app.s")}
                                </span>
                              ) : null}
                            </span>
                            <span className="rotation-mobile-field" data-mobile-label={t("ui.app.castTime")}>
                              {(!isEventMovable || durationEvent) && (
                                <>
                                  {formatNumber(durationEvent ? durationValue : castTime)}
                                  {t("ui.app.s")}
                                </>
                              )}
                            </span>
                            {row.kind === "rotation" ? (
                              rowReadOnly || isProtectedDelay ? (
                                <span className="rotation-skill-name">
                                  {isManualEvent ? (
                                    <span>{rotationEventDisplayName(step.event)}</span>
                                  ) : (
                                    <RotationSkillName skill={skill} fallback={stepSkill ?? ""} row={row} />
                                  )}
                                </span>
                              ) : (
                                <RotationSkillPicker
                                  value={isManualEvent ? `__event:${step.event}` : (stepSkill ?? "")}
                                  unavailableValue={
                                    stepSkill && !rotationSkillIds.includes(stepSkill) ? stepSkill : undefined
                                  }
                                  unavailableLabel={
                                    stepSkill && !rotationSkillIds.includes(stepSkill)
                                      ? `${skillDisplayName(calculationDefinitions.skills[stepSkill], stepSkill)} ${t("ui.app.unavailable")}`
                                      : undefined
                                  }
                                  groups={skillPickerGroups}
                                  groupsForStep={pickerGroupsForStep}
                                  stepIndex={row.rotationIndex}
                                  ariaLabel={t("ui.app.skillOrEvent")}
                                  describedBy={
                                    [
                                      invalidCombo && comboWarningId,
                                      invalidBranch && branchWarningId,
                                      invalidVitality && vitalityWarningId,
                                    ]
                                      .filter(Boolean)
                                      .join(" ") || undefined
                                  }
                                  onSelect={(selectedValue, trigger) =>
                                    selectRotationItem(row.rotationIndex ?? 0, selectedValue, trigger)
                                  }
                                >
                                  <RotationSkillName
                                    skill={isManualEvent ? undefined : skill}
                                    row={row}
                                    fallback={isManualEvent ? rotationEventDisplayName(step.event) : (stepSkill ?? "")}
                                  />
                                </RotationSkillPicker>
                              )
                            ) : (
                              <span className="rotation-skill-name">
                                <RotationSkillName skill={skill} fallback={stepSkill ?? ""} />
                              </span>
                            )}
                            <span className="rotation-step-modifiers" data-mobile-label={t("ui.app.modifiers")}>
                              {(hasTimingControl || showDurationInput) && (
                                <span className="rotation-timing-modifier">
                                  {hasTimingControl && rowReadOnly && <span>{readOnlyTimingLabel}</span>}
                                  {hasTimingControl && !rowReadOnly && (
                                    <select
                                      className="rotation-interrupt-select"
                                      aria-label={t("ui.app.interruptTiming")}
                                      aria-invalid={invalidStepInterrupt || undefined}
                                      value={timingValue}
                                      onChange={event => {
                                        const value = event.currentTarget.value
                                        if (value === "full" && fullCastTiming) {
                                          updateStep(row.rotationIndex ?? 0, {
                                            duration: fullCastTiming.time,
                                            interruptAt: undefined,
                                          })
                                          return
                                        }
                                        updateStep(row.rotationIndex ?? 0, {
                                          ...(value === "" && !fullCastTiming ? { duration: undefined } : {}),
                                          interruptAt: interruptPoints?.find(point => String(point.key) === value)?.key,
                                        })
                                      }}
                                    >
                                      <option value="" disabled={Boolean(fullCastTiming && !interruptPoints?.length)}>
                                        {defaultTimingLabel}
                                      </option>
                                      {fullCastTimingLabel && <option value="full">{fullCastTimingLabel}</option>}
                                      {stepInterruptAt !== undefined && !selectedTimingOption && (
                                        <option disabled value={stepInterruptAt}>
                                          {missingTimingLabel}
                                        </option>
                                      )}
                                      {interruptPoints?.map(point => (
                                        <option key={point.key} value={point.key}>
                                          {interruptOptionText(row, point)}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  {showDurationInput && (
                                    <input
                                      aria-label={durationLabel}
                                      aria-invalid={belowMinimum || undefined}
                                      className="rotation-event-time"
                                      type="number"
                                      min={durationMinimum}
                                      max={durationMaximum}
                                      step="0.01"
                                      value={durationDraft ?? String(durationValue)}
                                      onChange={event =>
                                        setEventDurationDrafts(current => ({
                                          ...current,
                                          [row.id]: event.target.value,
                                        }))
                                      }
                                      onBlur={() => commitEventDuration(row.id, row.rotationIndex ?? 0)}
                                      onKeyDown={event => {
                                        if (event.key === "Enter") event.currentTarget.blur()
                                      }}
                                    />
                                  )}
                                </span>
                              )}
                              {hasHitModifier && rowReadOnly && <span>{hitModifierText(hitModifier)}</span>}
                              {hasHitModifier && !rowReadOnly && (
                                <select
                                  className="rotation-hit-modifier"
                                  aria-label={t("ui.app.hitModifier")}
                                  value={hitModifier ?? ""}
                                  onChange={event => {
                                    const value = event.currentTarget.value
                                    updateStep(row.rotationIndex ?? 0, {
                                      hitModifier: isRotationHitModifier(value) ? value : undefined,
                                    })
                                  }}
                                >
                                  <option value="">{hitModifierText(undefined)}</option>
                                  {canForceAffinity && <option value="affinity">{hitModifierText("affinity")}</option>}
                                  <option value="critical">{hitModifierText("critical")}</option>
                                  <option value="miss">{hitModifierText("miss")}</option>
                                </select>
                              )}
                            </span>
                            {showDistanceColumn && (
                              <span data-mobile-label={t("ui.app.distance")}>
                                {isManualEvent && step.event === "Move" ? (
                                  rowReadOnly ? (
                                    <span>
                                      {step.distance}
                                      {t("ui.app.m")}
                                    </span>
                                  ) : (
                                    <span className="rotation-distance-input-wrap">
                                      <input
                                        className="rotation-event-time"
                                        aria-label={t("ui.app.distanceAfterMove")}
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={eventDistanceDrafts[row.id] ?? String(step.distance)}
                                        onChange={event =>
                                          setEventDistanceDrafts(current => ({
                                            ...current,
                                            [row.id]: event.target.value,
                                          }))
                                        }
                                        onBlur={() => commitEventDistance(row.id, row.rotationIndex ?? 0)}
                                        onKeyDown={event => {
                                          if (event.key === "Enter") event.currentTarget.blur()
                                        }}
                                      />
                                      <span>{t("ui.app.m")}</span>
                                    </span>
                                  )
                                ) : (
                                  <span className="rotation-distance-value">
                                    <span>
                                      {formatNumber(row.distance)}
                                      {t("ui.app.m")}
                                    </span>
                                    {row.kind === "rotation" && row.walkSpeed !== undefined && (
                                      <SkillWalkControl
                                        goal={walkGoal === undefined ? row.inheritedMoveTo : walkGoal}
                                        onChange={
                                          rowReadOnly ? undefined : moveTo => updateStep(row.rotationIndex!, { moveTo })
                                        }
                                      />
                                    )}
                                  </span>
                                )}
                              </span>
                            )}
                            {showSelfHPColumn && (
                              <span data-mobile-label={t("ui.app.selfHp")}>
                                {isManualEvent && step.event === "TakeDamage" ? (
                                  rowReadOnly ? (
                                    <span>{formatThroughput(resolvedTakeDamage)}</span>
                                  ) : (
                                    <span className="rotation-distance-input-wrap">
                                      <input
                                        className="rotation-event-time"
                                        aria-label={t("ui.app.damageTaken")}
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={eventHPDrafts[row.id] ?? String(step.damage)}
                                        onChange={event =>
                                          setEventHPDrafts(current => ({ ...current, [row.id]: event.target.value }))
                                        }
                                        onBlur={() => commitEventHP(row.id, row.rotationIndex ?? 0)}
                                        onKeyDown={event => {
                                          if (event.key === "Enter") event.currentTarget.blur()
                                        }}
                                      />
                                    </span>
                                  )
                                ) : isManualEvent && step.event === "SelfHP" ? (
                                  rotationLocked ? (
                                    <span>{formatNumber(selfHPEventPercentage)}%</span>
                                  ) : (
                                    <span className="rotation-distance-input-wrap">
                                      <input
                                        className="rotation-event-time"
                                        aria-label={t("ui.app.currentSelfHp")}
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={eventHPDrafts[row.id] ?? String(selfHPEventPercentage)}
                                        onChange={event =>
                                          setEventHPDrafts(current => ({ ...current, [row.id]: event.target.value }))
                                        }
                                        onBlur={() => commitEventHP(row.id, row.rotationIndex ?? 0)}
                                        onKeyDown={event => {
                                          if (event.key === "Enter") event.currentTarget.blur()
                                        }}
                                      />
                                      <span>%</span>
                                    </span>
                                  )
                                ) : (
                                  <span>{formatNumber(row.currentHPRatio * 100)}%</span>
                                )}
                              </span>
                            )}
                            {showTargetHPColumn && (
                              <span data-mobile-label={t("ui.app.hp")}>
                                {isManualEvent && step.event === "HP" ? (
                                  rotationLocked ? (
                                    <span>{formatNumber(step.targetHPRatio * 100)}%</span>
                                  ) : (
                                    <span className="rotation-distance-input-wrap">
                                      <input
                                        className="rotation-event-time"
                                        aria-label={t("ui.app.targetHpPercentage")}
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={eventHPDrafts[row.id] ?? String(step.targetHPRatio * 100)}
                                        onChange={event =>
                                          setEventHPDrafts(current => ({ ...current, [row.id]: event.target.value }))
                                        }
                                        onBlur={() => commitEventHP(row.id, row.rotationIndex ?? 0)}
                                        onKeyDown={event => {
                                          if (event.key === "Enter") event.currentTarget.blur()
                                        }}
                                      />
                                      <span>%</span>
                                    </span>
                                  )
                                ) : (
                                  <span>{formatNumber(row.targetHPRatio * 100)}%</span>
                                )}
                              </span>
                            )}
                            {showQiColumn && (
                              <span data-mobile-label={t("ui.app.qi")}>
                                {isManualEvent && step.event === "Qi" && !automaticQi ? (
                                  rotationLocked ? (
                                    <span>{formatNumber(step.targetQiRatio * 100)}%</span>
                                  ) : (
                                    <span className="rotation-distance-input-wrap">
                                      <input
                                        className="rotation-event-time"
                                        aria-label={t("ui.app.targetQiPercentage")}
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={eventHPDrafts[row.id] ?? String(step.targetQiRatio * 100)}
                                        onChange={event =>
                                          setEventHPDrafts(current => ({ ...current, [row.id]: event.target.value }))
                                        }
                                        onBlur={() => commitEventHP(row.id, row.rotationIndex ?? 0)}
                                        onKeyDown={event => {
                                          if (event.key === "Enter") event.currentTarget.blur()
                                        }}
                                      />
                                      <span>%</span>
                                    </span>
                                  )
                                ) : (
                                  <span>{formatNumber(row.targetQiRatio * 100)}%</span>
                                )}
                              </span>
                            )}
                            {showHellfireColumn && (
                              <span
                                className="rotation-hellfire-value"
                                data-full={(row.resources.Hellfire ?? 0) >= typedSystemStats.resourceMaximums.Hellfire}
                                data-flamelash={row.buffs.has("Flamelash")}
                                data-mobile-label={t("system.resource.hellfire")}
                              >
                                {isManualEvent && step.event === "Hellfire" ? (
                                  rowReadOnly ? (
                                    <span>
                                      {step.amount > 0 ? "+" : ""}
                                      {formatNumber(step.amount)}
                                    </span>
                                  ) : (
                                    <input
                                      className="rotation-event-time"
                                      aria-label={t("ui.app.hellfireChange")}
                                      title={t("ui.app.hellfireChange")}
                                      type="number"
                                      step="0.01"
                                      value={eventHPDrafts[row.id] ?? String(step.amount)}
                                      onChange={event =>
                                        setEventHPDrafts(current => ({ ...current, [row.id]: event.target.value }))
                                      }
                                      onBlur={() => commitEventHP(row.id, row.rotationIndex ?? 0)}
                                      onKeyDown={event => {
                                        if (event.key === "Enter") event.currentTarget.blur()
                                      }}
                                    />
                                  )
                                ) : (
                                  formatNumber(row.resources.Hellfire ?? 0)
                                )}
                              </span>
                            )}
                            {showZenithColumn && (
                              <span data-mobile-label={t("system.resource.swordsZenith")}>
                                {formatNumber(row.resources.SwordsZenith ?? 0)}
                              </span>
                            )}
                            {showNobleWillColumn && (
                              <span data-mobile-label={t("system.resource.nobleWill")}>
                                {formatNumber(row.resources.NobleWill ?? 0)}
                              </span>
                            )}
                            {showHeavensWillColumn && (
                              <span data-mobile-label={t("system.resource.heavensWill")}>
                                {formatNumber(row.resources.HeavensWill ?? 0)}
                              </span>
                            )}
                            {showVitalityColumn && (
                              <span data-mobile-label={t("system.resource.vitality")}>
                                {formatResourceRange(row.resources.Vitality ?? 0, row.resourceRanges?.Vitality)}
                              </span>
                            )}
                            {displayedResources.map(({ resource: displayedResource, label: resourceLabel }) => (
                              <span
                                key={displayedResource}
                                data-mobile-label={resourceLabel}
                                className={
                                  displayedResource === "SpearMomentum" && fengRuiActive
                                    ? "rotation-resource-feng-rui"
                                    : undefined
                                }
                                title={
                                  displayedResource === "SpearMomentum" && fengRuiActive ? fengRuiLabel : undefined
                                }
                              >
                                {isManualEvent &&
                                (step.event === "Blossoms" || step.event === "Dew") &&
                                displayedResource === step.event ? (
                                  rowReadOnly ? (
                                    <span>
                                      {step.amount > 0 ? "+" : ""}
                                      {formatNumber(step.amount)}
                                    </span>
                                  ) : (
                                    <input
                                      className="rotation-event-time"
                                      aria-label={
                                        step.event === "Dew" ? t("ui.app.dewChange") : t("ui.app.blossomsChange")
                                      }
                                      title={step.event === "Dew" ? t("ui.app.dewChange") : t("ui.app.blossomsChange")}
                                      type="number"
                                      step="0.01"
                                      value={eventHPDrafts[row.id] ?? String(step.amount)}
                                      onChange={event =>
                                        setEventHPDrafts(current => ({ ...current, [row.id]: event.target.value }))
                                      }
                                      onBlur={() => commitEventHP(row.id, row.rotationIndex ?? 0)}
                                      onKeyDown={event => {
                                        if (event.key === "Enter") event.currentTarget.blur()
                                      }}
                                    />
                                  )
                                ) : (
                                  formatResourceRange(
                                    row.resources[displayedResource] ?? 0,
                                    row.resourceRanges?.[displayedResource],
                                  )
                                )}
                              </span>
                            ))}
                            <span className="rotation-damage-value" data-mobile-label={t("ui.app.damage")}>
                              {isManualEvent ? (
                                step.event === "MartialArt" ? (
                                  rotationLocked ? (
                                    <span>{gameText(martialArtDefinitions[step.martialArt].name)}</span>
                                  ) : (
                                    <select
                                      className="rotation-martial-art-select"
                                      aria-label={t("ui.app.martialArtToSwitchTo")}
                                      value={step.martialArt}
                                      onChange={event =>
                                        updateStep(row.rotationIndex ?? 0, {
                                          martialArt: event.target.value as WeaponId,
                                        })
                                      }
                                    >
                                      {!settings.weapons.includes(step.martialArt) && (
                                        <option value={step.martialArt} disabled>
                                          {gameText(martialArtDefinitions[step.martialArt].name)}{" "}
                                          {t("ui.app.unavailable")}
                                        </option>
                                      )}
                                      {settings.weapons.map(martialArt => (
                                        <option value={martialArt} key={martialArt}>
                                          {gameText(martialArtDefinitions[martialArt].name)}
                                        </option>
                                      ))}
                                    </select>
                                  )
                                ) : (
                                  ""
                                )
                              ) : step.type === "skill" &&
                                (skillBreakdown.total > 0 || (skillBreakdown.healing?.total ?? 0) > 0) ? (
                                <RotationActionBreakdownValue breakdown={skillBreakdown} />
                              ) : (
                                ""
                              )}
                            </span>
                            <span className="rotation-buff-cell" data-mobile-label={t("ui.app.buff")}>
                              {isManualEvent && bossBoostStep ? (
                                <span className="rotation-boss-boost-control">
                                  <label>
                                    {t("ui.app.durationSeconds")}
                                    {rotationLocked ? (
                                      <span>{formatNumber(bossBoostStep.duration)}</span>
                                    ) : (
                                      <NumberInput
                                        className="rotation-effect-stack"
                                        aria-label={t("ui.app.durationSeconds")}
                                        min={0}
                                        step="0.1"
                                        value={bossBoostStep.duration}
                                        onCommit={duration => {
                                          if (duration !== undefined && duration !== bossBoostStep.duration)
                                            updateStep(row.rotationIndex ?? 0, { duration })
                                        }}
                                      />
                                    )}
                                  </label>
                                  <label>
                                    {t("ui.app.bonus")}
                                    {rotationLocked ? (
                                      <span>{formatNumber(bossBoostStep.damageBonus * 100)}%</span>
                                    ) : (
                                      <span className="rotation-boss-boost-percentage">
                                        <NumberInput
                                          className="rotation-effect-stack"
                                          aria-label={t("ui.app.bonus")}
                                          min={0}
                                          step="0.1"
                                          value={bossBoostStep.damageBonus * 100}
                                          onCommit={percentage => {
                                            if (
                                              percentage !== undefined &&
                                              percentage / 100 !== bossBoostStep.damageBonus
                                            )
                                              updateStep(row.rotationIndex ?? 0, { damageBonus: percentage / 100 })
                                          }}
                                        />
                                        <i aria-hidden="true">%</i>
                                      </span>
                                    )}
                                  </label>
                                </span>
                              ) : isManualEvent && step.event === "Buff" ? (
                                rotationLocked ? (
                                  <span>
                                    {calculationDefinitions.effectDefinitions[step.buff]?.name ?? step.buff}
                                    {(step.stack ?? 1) > 1 ? ` ×${step.stack}` : ""}
                                  </span>
                                ) : (
                                  <span
                                    className={`rotation-effect-event-control ${(manualEffectMaxStacks.get(step.buff) ?? 1) <= 1 ? "single" : ""}`}
                                  >
                                    <select
                                      className="rotation-effect-select"
                                      aria-label={t("ui.app.buffToApply")}
                                      value={step.buff}
                                      onChange={event => {
                                        const buff = event.target.value
                                        updateStep(row.rotationIndex ?? 0, {
                                          buff,
                                          stack: Math.min(step.stack ?? 1, manualEffectMaxStacks.get(buff) ?? 1),
                                        })
                                      }}
                                    >
                                      {Object.keys(manualBuffDefinitions).map(id => (
                                        <option value={id} key={id}>
                                          {calculationDefinitions.effectDefinitions[id]?.name ?? id}
                                        </option>
                                      ))}
                                    </select>
                                    {(manualEffectMaxStacks.get(step.buff) ?? 1) > 1 && (
                                      <input
                                        className="rotation-effect-stack"
                                        aria-label={t("ui.app.buffStacks")}
                                        type="number"
                                        min="1"
                                        max={manualEffectMaxStacks.get(step.buff) ?? 1}
                                        step="1"
                                        value={step.stack ?? 1}
                                        onChange={event => {
                                          const stack = Number(event.target.value)
                                          if (Number.isFinite(stack))
                                            updateStep(row.rotationIndex ?? 0, {
                                              stack: Math.max(
                                                1,
                                                Math.min(manualEffectMaxStacks.get(step.buff) ?? 1, Math.floor(stack)),
                                              ),
                                            })
                                        }}
                                      />
                                    )}
                                  </span>
                                )
                              ) : isManualEvent ? (
                                ""
                              ) : (
                                effectNames(displayedSkillBuffs, startTime)
                              )}
                            </span>
                            <span className="rotation-debuff-cell" data-mobile-label={t("ui.app.debuff")}>
                              {isManualEvent && step.event === "Debuff" ? (
                                rotationLocked ? (
                                  <span>
                                    {calculationDefinitions.effectDefinitions[step.debuff]?.name ?? step.debuff}
                                    {(step.stack ?? 1) > 1 ? ` ×${step.stack}` : ""}
                                  </span>
                                ) : (
                                  <span
                                    className={`rotation-effect-event-control ${(manualEffectMaxStacks.get(step.debuff) ?? 1) <= 1 ? "single" : ""}`}
                                  >
                                    <select
                                      className="rotation-effect-select"
                                      aria-label={t("ui.app.debuffToApply")}
                                      value={step.debuff}
                                      onChange={event => {
                                        const debuff = event.target.value
                                        updateStep(row.rotationIndex ?? 0, {
                                          debuff,
                                          stack: Math.min(step.stack ?? 1, manualEffectMaxStacks.get(debuff) ?? 1),
                                        })
                                      }}
                                    >
                                      {Object.keys(manualDebuffDefinitions).map(id => (
                                        <option value={id} key={id}>
                                          {calculationDefinitions.effectDefinitions[id]?.name ?? id}
                                        </option>
                                      ))}
                                    </select>
                                    {(manualEffectMaxStacks.get(step.debuff) ?? 1) > 1 && (
                                      <input
                                        className="rotation-effect-stack"
                                        aria-label={t("ui.app.debuffStacks")}
                                        type="number"
                                        min="1"
                                        max={manualEffectMaxStacks.get(step.debuff) ?? 1}
                                        step="1"
                                        value={step.stack ?? 1}
                                        onChange={event => {
                                          const stack = Number(event.target.value)
                                          if (Number.isFinite(stack))
                                            updateStep(row.rotationIndex ?? 0, {
                                              stack: Math.max(
                                                1,
                                                Math.min(
                                                  manualEffectMaxStacks.get(step.debuff) ?? 1,
                                                  Math.floor(stack),
                                                ),
                                              ),
                                            })
                                        }}
                                      />
                                    )}
                                  </span>
                                )
                              ) : isManualEvent ? (
                                ""
                              ) : (
                                effectNames(displayedSkillDebuffs, startTime)
                              )}
                            </span>
                            <span className="rotation-controls">
                              {isEventMovable && (
                                <>
                                  <span className="rotation-control-placeholder" aria-hidden="true" />
                                  <button
                                    type="button"
                                    aria-label={t("ui.app.moveEventToPreviousAction")}
                                    title={t("ui.app.moveEventToPreviousAction")}
                                    disabled={
                                      rowReadOnly || (attachedSiblingAbove < 0 && previousAttachmentTargetIndex < 0)
                                    }
                                    onClick={event =>
                                      moveAttachedEvent(row.rotationIndex ?? 0, -1, event.currentTarget)
                                    }
                                  >
                                    <IconChevronUp size="1em" aria-hidden />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={t("ui.app.moveEventToNextAction")}
                                    title={t("ui.app.moveEventToNextAction")}
                                    disabled={
                                      rowReadOnly || (attachedSiblingBelow < 0 && nextAttachmentTargetIndex < 0)
                                    }
                                    onClick={event => moveAttachedEvent(row.rotationIndex ?? 0, 1, event.currentTarget)}
                                  >
                                    <IconChevronDown size="1em" aria-hidden />
                                  </button>
                                </>
                              )}
                              {row.kind === "rotation" && !isManualEvent && (
                                <button
                                  className="rotation-expand-button"
                                  type="button"
                                  aria-label={t("ui.app.toggleNamedSkillActions", {
                                    action: actionsExpanded ? t("ui.app.collapse") : t("ui.app.expand"),
                                    name: skillDisplayName(skill, stepSkill ?? t("ui.app.skillFallback")),
                                  })}
                                  title={actionsExpanded ? t("ui.app.collapse") : t("ui.app.expand")}
                                  aria-expanded={actionsExpanded}
                                  onClick={() => toggleSkillActions(row.id)}
                                >
                                  {actionsExpanded ? (
                                    <IconChevronDown size="1em" aria-hidden />
                                  ) : (
                                    <IconChevronRight size="1em" aria-hidden />
                                  )}
                                </button>
                              )}
                              {row.kind === "rotation" && (!isManualEvent || isDelayEvent) && !isProtectedDelay && (
                                <>
                                  <button
                                    type="button"
                                    aria-label={t("ui.app.moveUp")}
                                    title={t("ui.app.moveUp")}
                                    disabled={rowReadOnly || (row.rotationIndex ?? 0) === 0}
                                    onClick={() => moveStep(row.rotationIndex ?? 0, -1)}
                                  >
                                    <IconChevronUp size="1em" aria-hidden />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={t("ui.app.moveDown")}
                                    title={t("ui.app.moveDown")}
                                    disabled={rowReadOnly || (row.rotationIndex ?? 0) === rotation.steps.length - 1}
                                    onClick={() => moveStep(row.rotationIndex ?? 0, 1)}
                                  >
                                    <IconChevronDown size="1em" aria-hidden />
                                  </button>
                                </>
                              )}{" "}
                              {row.kind === "rotation" && !isProtectedDelay && !isGeneratedEvent && (
                                <>
                                  <button
                                    type="button"
                                    aria-label={t("ui.app.deleteStep")}
                                    title={t("ui.app.deleteStep")}
                                    disabled={rowReadOnly || (!isManualEvent && rotationSkillCount <= 1)}
                                    onClick={() => removeStep(row.rotationIndex ?? 0)}
                                  >
                                    <IconX size="1em" aria-hidden />
                                  </button>
                                  {(!isManualEvent || isDelayEvent) && (
                                    <button
                                      type="button"
                                      aria-label={t("ui.app.addStepBelow")}
                                      title={t("ui.app.addStepBelow")}
                                      disabled={rowReadOnly}
                                      onClick={() => addStepBelow(row.rotationIndex ?? 0)}
                                    >
                                      <IconPlus size="1em" aria-hidden />
                                    </button>
                                  )}
                                </>
                              )}
                              {isEventMovable && <span className="rotation-control-placeholder" aria-hidden="true" />}
                            </span>
                          </div>
                        )}
                        {isAction &&
                          (() => {
                            const actionKey = `${row.id}:${actionIndex ?? 0}`
                            const actionCalculated = Object.prototype.hasOwnProperty.call(
                              workerActionBreakdowns,
                              actionKey,
                            )
                            const actionBreakdown = workerActionBreakdowns[actionKey]
                            const expectedBuffStacks = actionBreakdown?.expectedBuffStacks
                            const displayedActionBuffs = withExpectedOutcomeBuffPlates(actionBuffs, expectedBuffStacks)
                            return (
                              <div
                                className={`rotation-action-row ${row.kind === "trigger" ? "rotation-action-trigger" : row.kind === "dot" ? "rotation-action-dot" : ""}`}
                              >
                                {row.kind === "rotation" ? (
                                  <button
                                    className={`start-marker ${startAnchor.rowId === row.id && startAnchor.actionIndex === actionIndex ? "active" : ""}`}
                                    type="button"
                                    aria-label={t("ui.app.setFightStartHere")}
                                    title={t("ui.app.setFightStartHere")}
                                    disabled={
                                      rowReadOnly || !canUseRotationStartAction(authoredStep, actionIndex ?? -1)
                                    }
                                    onClick={() => selectStart(row.rotationIndex ?? 0, actionIndex)}
                                  >
                                    {startAnchor.rowId === row.id && startAnchor.actionIndex === actionIndex
                                      ? "→"
                                      : "•"}
                                  </button>
                                ) : (
                                  <span aria-hidden="true" />
                                )}
                                <span aria-hidden="true" />
                                <span className="rotation-mobile-field" data-mobile-label={t("ui.app.startTime")}>
                                  {formatNumber(displayTime(actionTime))}
                                  {t("ui.app.s")}
                                </span>
                                <span aria-hidden="true" />
                                <span>
                                  <RotationSkillName skill={skill} fallback={stepSkill ?? ""} />
                                </span>
                                <span aria-hidden="true" />
                                {showDistanceColumn && (
                                  <span data-mobile-label={t("ui.app.distance")}>
                                    {formatNumber(actionState?.distance ?? row.distance)}
                                    {t("ui.app.m")}
                                  </span>
                                )}
                                {showSelfHPColumn && (
                                  <span data-mobile-label={t("ui.app.selfHp")}>{formatNumber(selfHPPercentage)}%</span>
                                )}
                                {showTargetHPColumn && (
                                  <span data-mobile-label={t("ui.app.hp")}>
                                    {formatNumber((actionState?.targetHPRatio ?? row.targetHPRatio) * 100)}%
                                  </span>
                                )}
                                {showQiColumn && (
                                  <span data-mobile-label={t("ui.app.qi")}>
                                    {formatNumber((actionState?.targetQiRatio ?? row.targetQiRatio) * 100)}%
                                  </span>
                                )}
                                {showHellfireColumn && (
                                  <span
                                    className="rotation-hellfire-value"
                                    data-full={
                                      (actionState?.resources.Hellfire ?? row.resources.Hellfire ?? 0) >=
                                      typedSystemStats.resourceMaximums.Hellfire
                                    }
                                    data-flamelash={(actionState?.buffs ?? row.buffs).has("Flamelash")}
                                    data-mobile-label={t("system.resource.hellfire")}
                                  >
                                    {formatNumber(actionState?.resources.Hellfire ?? row.resources.Hellfire ?? 0)}
                                  </span>
                                )}
                                {showZenithColumn && (
                                  <span data-mobile-label={t("system.resource.swordsZenith")}>
                                    {formatNumber(
                                      actionState?.resources.SwordsZenith ?? row.resources.SwordsZenith ?? 0,
                                    )}
                                  </span>
                                )}
                                {showNobleWillColumn && (
                                  <span data-mobile-label={t("system.resource.nobleWill")}>
                                    {formatNumber(actionState?.resources.NobleWill ?? row.resources.NobleWill ?? 0)}
                                  </span>
                                )}
                                {showHeavensWillColumn && (
                                  <span data-mobile-label={t("system.resource.heavensWill")}>
                                    {formatNumber(actionState?.resources.HeavensWill ?? row.resources.HeavensWill ?? 0)}
                                  </span>
                                )}
                                {showVitalityColumn && (
                                  <span data-mobile-label={t("system.resource.vitality")}>
                                    {formatResourceRange(
                                      actionState?.resources.Vitality ?? row.resources.Vitality ?? 0,
                                      actionState?.resourceRanges?.Vitality ?? row.resourceRanges?.Vitality,
                                    )}
                                  </span>
                                )}
                                {displayedResources.map(({ resource: displayedResource, label: resourceLabel }) => (
                                  <span
                                    key={displayedResource}
                                    data-mobile-label={resourceLabel}
                                    className={
                                      displayedResource === "SpearMomentum" && actionFengRuiActive
                                        ? "rotation-resource-feng-rui"
                                        : undefined
                                    }
                                    title={
                                      displayedResource === "SpearMomentum" && actionFengRuiActive
                                        ? fengRuiLabel
                                        : undefined
                                    }
                                  >
                                    {formatResourceRange(
                                      actionState?.resources[displayedResource] ??
                                        row.resources[displayedResource] ??
                                        0,
                                      actionState?.resourceRanges?.[displayedResource] ??
                                        row.resourceRanges?.[displayedResource],
                                    )}
                                  </span>
                                ))}
                                <span className="rotation-action-damage" data-mobile-label={t("ui.app.damage")}>
                                  {actionCalculated ? (
                                    <RotationActionBreakdownValue
                                      breakdown={actionBreakdown ?? EMPTY_CAST_DISPLAY.skillBreakdown}
                                    />
                                  ) : null}
                                </span>
                                <span className="rotation-buff-cell" data-mobile-label={t("ui.app.buff")}>
                                  {effectNames(displayedActionBuffs, actionTime)}
                                </span>
                                <span className="rotation-debuff-cell" data-mobile-label={t("ui.app.debuff")}>
                                  {effectNames(displayedActionDebuffs, actionTime)}
                                </span>
                                <span aria-hidden="true" />
                              </div>
                            )
                          })()}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {error && <p className="editor-error">{error}</p>}
          </div>
        ) : (
          <div className="rotation-editor-content">
            <p className="array-editor-empty">{t("ui.app.noRotationsMatchTheSelectedMartialArtsAdd")}</p>
          </div>
        )}
      </div>
      <dialog className="rotation-readable-dialog" ref={readableDialogRef} onClose={() => setReadableDialogOpen(false)}>
        <div className="rotation-readable-heading">
          <div>
            <span className="detail-kicker">{t("ui.app.readableFormat")}</span>
            <h3>{editingRotationDisplayName}</h3>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label={t("ui.app.closeReadableRotation")}
            onClick={() => readableDialogRef.current?.close()}
          >
            <IconX size="1.25rem" aria-hidden />
          </button>
        </div>
        <p>{t("ui.app.skillsBeforeTheStartUseARoundedPre")}</p>
        <textarea
          ref={readableTextRef}
          readOnly
          value={readableRotation}
          aria-label={t("ui.app.readableRotation")}
          onFocus={event => event.currentTarget.select()}
        />
        <div className="rotation-readable-actions">
          <output>{readableCopyStatus}</output>
          <Button variant="secondary" type="button" onClick={() => readableDialogRef.current?.close()}>
            {t("ui.app.close")}
          </Button>
          <Button variant="primary" type="button" onClick={copyReadableRotation}>
            {t("ui.app.copy")}
          </Button>
        </div>
      </dialog>
    </Panel>
  )
}
