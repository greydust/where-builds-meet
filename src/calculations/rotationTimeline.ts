import {
  interruptedAction,
  interruptedActionTime,
  isInterruptEvent,
  migrateSkillTiming,
  resolveSkillCastRoutes,
  skillCastDefinitions,
  skillInterruptKey,
  skillInterruptPoint,
  skillInterruptPoints,
  withInterruptRecovery,
  type InterruptRouteEvent,
  type SkillInterruptDescription,
  type SkillInterruptPoint,
  type SkillInterruptRoute,
  type SubActionInterrupt,
} from "@/skillInterrupts"
import type { WeaponFamily, WeaponId } from "@/types"

import { finishCalculationPhase, startCalculationPhase } from "./calculationBenchmark"
import {
  automaticQiProfile,
  bossDefinitionFor,
  resolveTargetType,
  targetAttackPatterns,
  resolveTargetMaxHP,
  targetRatioAfterDamage,
  clampCombatHP,
  hpAfterCost,
  DEFAULT_TARGET_HP_RATIO,
  DEFAULT_ROTATION_EVENT_LIMIT,
  normalizeEnemyCount,
  normalizePing,
  resolveTargetCategory,
  type TargetAttackPattern,
  type TargetCategory,
  type TargetType,
} from "./combatDefaults"
import type { RotationHitModifier } from "./damage"
import { resolveSegmentValue, resolveSwitchValue, type SwitchValue } from "./dynamicValues"
import { OutcomeMachine, type OutcomeMachineDefinition } from "./outcomeMachine"
import {
  ExpectedPeriodicTracker,
  OutcomeCooldownTracker,
  nextBattlePeriodicTick,
  outcomeProbability,
  maxStackActionFor,
  type MaxStackAction,
} from "./outcomeTriggeredBuffs"
import { regenerateResource, resourceRegenerationDelay, type ResourceRegenerationBonus } from "./resourceRegeneration"
import { createRotationCombos, grantsOnHit, hasComboRule } from "./rotationCombos"
import {
  combatMoveSpeed,
  contactBounds,
  stationaryContact,
  distanceAt,
  flightSeconds,
  type AcceleratedFlight,
  planSkillMovement,
  skillWalkWindow,
  type Movement,
  type SkillMovement,
} from "./skillMovement"
import { requirementIsUnconditional } from "./statEffects"
import {
  nextEffectExpiry,
  reuseTrackedEffectState,
  effectKey,
  effectState,
  mapTrackedEffects,
  type EffectState,
} from "./trackedEffectState"
import {
  addUnconditionalDamageEffects,
  splitUnconditionalDamageEffectRules,
  type UnconditionalDamageEffects,
} from "./unconditionalDamageEffects"

export type EditableObject = Record<string, unknown>
export type EffectResourceRate = {
  resource: string
  regeneration?: number
  consumption?: number
  /** Live self/target state controls which rates apply. */
  requirement?: unknown
  /** Actions at zero resource, relative to the depletion instant. */
  onDepleted?: unknown[]
}
export type PeriodicEffect = {
  interval?: number
  firstTick?: number
  /** Healing ticks share the hit modifier of the cast that applies this effect. */
  inheritHitModifier?: boolean
  /** Expected timelines only: share interval boundaries relative to battle start. */
  expectedTickAlignment?: "battle"
  resetOnRefresh?: boolean
  tickOnExpire?: boolean
  action?: unknown[]
}
export type SubActionReference = {
  skillBreakdownCategory?: string
  value: string | string[]
  requirement?: unknown
  fallback?: string | string[]
  /** Interrupt options tied to action slots of this reference's components. */
  interrupts?: SubActionInterrupt[]
  /** Delay the ordered cast until this component is ready after its action-free prefix. */
  waitForRequirement?: boolean
}
export type EditableCastTimeOptions = {
  /** Fixed preparation and recovery outside the user-entered hold. */
  startup?: number
  recovery?: number
  /** Enter recovery when the held effect is removed early (for example at depletion). */
  endOnEffectRemoval?: boolean
  /** The tracked effect whose duration follows the user-entered rotation duration. */
  effect?: string
  /** Hard upper bound for the authored duration. */
  max?: number
  defense?: boolean
  /** Minimum hold unless canceled by an eligible follow-up. */
  min?: number
  /** Reject persisted/imported steps that omit an explicit duration. */
  required?: boolean
}
export type SkillRecord = {
  [key: string]: unknown
  /** Starting balance for an ordered cast. Only consumeResource actions spend it. */
  minimumResources?: ResourceState
  requiresMissingHP?: boolean
  /** null records that this action has no forced travel. Walking has separate evidence. */
  movement?: SkillMovement | null
  /** Which phase of the source game action this timed component executes. */
  sourcePhase?: "startup" | "hold" | "release"
  name?: string
  damageGroup?: { id: string; name: string }
  shortName?: string
  skillBreakdownCategory?: string
  group?: boolean
  ignorePing?: boolean
  /** Opt in to paying the rotation ping when this skill is started by a trigger. */
  triggerPing?: boolean
  /** This triggered component shares the hit modifier of the cast that explicitly triggers it. */
  inheritHitModifier?: boolean
  /** An inert charging component: no actions, cooldown, or skill-start notifications. */
  silent?: boolean
  attackResponse?: {
    /** Grant the response directly in this encounter without opening an avoidance window. */
    automatic?: { targetType: TargetType; time: number }
    /** Window length. The default cast-start window is clipped by an earlier cast end. */
    duration?: number | SwitchValue
    /** Independent window starts in seconds relative to the cast start. */
    starts?: number[]
    independent?: boolean
    endMargin?: number
    /** Include pending self hits when choosing the next incoming attack. */
    alignSelfHits?: boolean
    durationFrom?: string
    /** Replace the still-active cast's recovery with this delay after success. */
    successRecovery?: number | SwitchValue
    /** Fixed cast length when a successful response branches at an authored animation time. */
    successCastTime?: number
    requirement?: unknown
    /** Null prevents damage without triggering a successful defense. */
    onSuccess: string | null
    perAttack?: boolean
    /** Resolve success at cast start only when no incoming attack is selected. */
    fallback?: boolean
  }
  /**
   * A duration-controlled skill uses the step duration as its held cast duration and
   * can mirror that value onto an internal tracked effect.
   */
  hideFromRotationEditor?: boolean
  editableCastTime?: EditableCastTimeOptions | boolean
  castTime?: number | SwitchValue | { function: "segment"; param1: "distance"; param2: number[]; param3: number[] }
  /** Ordinary recovery gate when it differs from the cast duration. Defaults to castTime. */
  defaultInterruptTime?: SkillRecord["castTime"]
  /** Guard entry in unscaled action seconds. False is an explicit game prohibition. */
  defenseWindows?: false | { segment?: number; from: number; until?: number; pveOnly?: boolean }[]
  interruptPriority?: {
    canCancelDefense?: boolean
    sourceSkillId?: number
    priority: number
    /** Earlier code-3 opening on the same clock as the cast's interrupt points. */
    movePost?: Pick<SkillInterruptPoint, "time" | "retain">
    /** Separate command that must interrupt the preceding skill before this attack can start. */
    entryCommand?: { sourceSkillId: number; priority: number }
    /** A different action selected at cast entry retains its priority after consuming the buff. */
    whenBuffed?: { buff: string; sourceSkillId: number; priority: number }
    /** First matching outgoing priority on [from, until) in unscaled action seconds. */
    windows?: {
      from: number
      until?: number
      segment?: number
      martialArt?: WeaponId
      shiftEndWithRecovery?: boolean
      priority: number
    }[]
  }
  /** This skill can be used only when the previous interrupt point explicitly admits it. */
  requiresInterrupt?: boolean
  /** Previous ID for a full miss with damage actions removed from its legacy action layout. */
  legacyMissSkillId?: string
  /** The source admits higher-priority breaks through ordinary cast states. */
  interruptAtActionTimes?: boolean
  /** Explicit times from older skill overrides. */
  interruptPoints?: SkillInterruptPoint[]
  /** Show authored choices in the editor and keep automatic timings for saved steps. */
  showOnlyAuthoredInterrupts?: boolean
  /** Alternate cast layouts whose endpoints reference their own timeline events. */
  interruptRoutes?: SkillInterruptRoute[]
  fullCastDescription?: SkillInterruptDescription
  /**
   * Resource rates held for this skill's own cast. Regeneration replaces the
   * base rate and consumption drains on top of it; a direct spend suspends
   * regeneration without stopping consumption. A composite skill carries no
   * rates here â€” each sub-skill owns the phase it covers.
   */
  endurance?: { regeneration?: number; consumption?: number }
  cooldown?: number
  cooldownGroup?: string
  branchGroup?: string
  cooldownUses?: number
  cooldownRecovery?: "window" | "independent" | "sequential"
  cooldownReductionCarries?: boolean
  duration?: number
  collectBoostDamage?: string
  subAction?: Array<string | SubActionReference>
  action?: unknown[]
  periodic?: PeriodicEffect
  modifier?: unknown[]
  tags?: string[]
  martialArt?: WeaponId
  weapon?: WeaponFamily
}
export type AttachedEventTarget = { action: number | "start"; trigger?: number }
/** Every event step also reads as carrying no skill, so `step.skill` stays a total read across
    `RotationStep` and a step can be filtered by name; only the skill variant may set it. */
export type ControlEvent = "Controlled" | "SelfControlled" | "Staggered"

export function isControlEvent(event: string): event is ControlEvent {
  return event === "Controlled" || event === "SelfControlled" || event === "Staggered"
}

type RotationEventStep =
  | {
      event: "BossGeneralDamageBoost"
      before: AttachedEventTarget
      startTime?: number
      duration: number
      damageBonus: number
    }
  | { event: "BossGeneralDamageBoost"; startTime: number; duration: number; damageBonus: number }
  | { event: "Exhausted"; after: AttachedEventTarget; duration?: number; startTime?: number }
  | { event: "Exhausted"; before: AttachedEventTarget; duration?: number; startTime?: number }
  | { event: "Move"; before: AttachedEventTarget; distance: number; startTime?: number }
  | { event: "SelfHP"; before: AttachedEventTarget; currentHP: number; currentHPRatio?: number; startTime?: number }
  | { event: "SelfHP"; before: AttachedEventTarget; currentHPRatio: number; currentHP?: number; startTime?: number }
  | { event: "SelfHP"; startTime: number; currentHP: number; currentHPRatio?: number }
  | { event: "SelfHP"; startTime: number; currentHPRatio: number; currentHP?: number }
  | { event: "TakeDamage"; startTime: number; damage: number; automatic?: "targetAttack" }
  | { event: "UseMedicine"; startTime: number }
  | { event: "Hellfire" | "Blossoms" | "Dew"; startTime: number; amount: number }
  // Accepted only at persistence/import boundaries and migrated to startTime.
  | { event: "TakeDamage"; before: AttachedEventTarget; damage: number; startTime?: number }
  | { event: "HP"; before: AttachedEventTarget; targetHPRatio: number; startTime?: number }
  | { event: "HP"; startTime: number; targetHPRatio: number; automatic?: true }
  | { event: "Qi"; before: AttachedEventTarget; targetQiRatio: number; startTime?: number }
  | { event: "Qi"; after: AttachedEventTarget; targetQiRatio: number; startTime?: number }
  | { event: "Qi"; startTime: number; targetQiRatio: number }
  | { event: "Buff"; before: AttachedEventTarget; buff: string; stack?: number; startTime?: number }
  | { event: "Buff"; startTime: number; buff: string; stack?: number }
  | { event: "Debuff"; before: AttachedEventTarget; debuff: string; stack?: number; startTime?: number }
  | { event: "Debuff"; startTime: number; debuff: string; stack?: number }
  | {
      event: "MartialArt"
      before: AttachedEventTarget & { action: "start"; trigger?: undefined }
      martialArt: WeaponId
    }
  | { event: "Delay"; duration: number; moveTo?: number | null; automatic?: "cooldown" | "attack" | "requirement" }
  | { event: ControlEvent; before: AttachedEventTarget; duration?: number; startTime?: number }
  | { event: "ShieldBroken"; before: AttachedEventTarget; startTime?: number }
  | { event: "BattleEnd"; before: AttachedEventTarget; startTime?: number }
  | { event: ControlEvent | "BattleEnd" | "ShieldBroken"; startTime: number; duration?: number }
  | { event: "Exhausted"; startTime: number; duration?: number }
  | { event: "Move"; startTime: number; distance: number }
  | { event: "Hellfire" | "Blossoms" | "Dew"; before: AttachedEventTarget; amount: number; startTime?: number }
export type RotationStep =
  | {
      type: "skill"
      skill?: string
      event?: undefined
      duration?: number
      interruptAt?: number | string
      hitModifier?: RotationHitModifier
      /** Metres from the target. Omit to continue walking, null to stop. */
      moveTo?: number | null
      moveAfter?: number
      causesBreak?: boolean
      condition?: string
    }
  | ({ type: "event"; skill?: undefined } & RotationEventStep)

export function isFixedTimeEvent(
  step: RotationStep | undefined,
): step is Extract<RotationStep, { type: "event" }> & { startTime: number } {
  return (
    step?.type === "event" &&
    step.event !== "Delay" &&
    step.event !== "MartialArt" &&
    "startTime" in step &&
    typeof step.startTime === "number" &&
    Number.isFinite(step.startTime)
  )
}

export function isAttachmentAnchorStep(step: RotationStep | undefined): boolean {
  return Boolean(
    step && (step.type === "skill" || (step.type === "event" && step.event === "TakeDamage" && isFixedTimeEvent(step))),
  )
}

export function canAnchorAttachedEvent(step: RotationStep | undefined, target: AttachedEventTarget): boolean {
  if (!step) return false
  if (step.type === "skill") return true
  return (
    step.type === "event" &&
    step.event === "TakeDamage" &&
    isFixedTimeEvent(step) &&
    target.trigger === undefined &&
    target.action === 0
  )
}
export type RotationRecord = {
  name: string
  steps: RotationStep[]
  distanceEvaluation?: boolean
  targetHP?: number
  /** Practice target for the encounter; omitted records resolve to `DEFAULT_TARGET_TYPE`. */
  targetType?: TargetType
  targetAutoAttack?: boolean
  groupSize?: 1 | 5 | 10
  enemyCount?: number
  /** Optional per-rotation latency override, in milliseconds. */
  ping?: number
  infiniteVitality?: boolean
  automaticQiDamage?: boolean
  /**
   * Whether the selected Divinecraft contributes its burn, poison, and Solid
   * Foundation to this rotation. Omitted means damage applies.
   */
  divinecraftDamage?: boolean
  start?: { step: number; action?: number }
  eventTimeReference?: "battleStart"
}
export type TrackedEffect = {
  /** Position of a placed object relative to the target. */
  distance?: number
  /** Per-activation effect rules supplied by a manual encounter event. */
  appliedEffectRules?: unknown[]
  name: string
  /** Zero is self; positive indexes are the other players represented by the rotation. */
  playerRecipientIndex?: number
  appliedAt?: number
  expiresAt?: number
  stack?: number
  maxStack?: number
  /** Remaining successful triggers for a finite effect listener. */
  remainingTriggers?: number
  /** Frozen attack conversion threshold for this activation. */
  accumulatorThreshold?: number
  persistent?: boolean
  /** Externally maintained effect that yields to a rotation application. */
  isGlobalFallback?: boolean
  extensionSeconds?: number
  globalFallback?: TrackedEffect
  sourceRowId?: string
  collectBoostDamage?: string
  unconditionalDamageEffects?: UnconditionalDamageEffects
  perHitEffectRules?: unknown[]
}
export type ExpectedEffectDistribution = Array<{ probability: number; effects: EditableObject[] }>
export type ResourceState = Record<string, number>
export type ResolvedHealingState = { self: number[]; teammateOverhealContributions: number[] }
export type ResourceRangeState = Record<string, { minimum: number; maximum: number; expected?: number }>
export type TimelineResourceSummary = Record<
  string,
  { initial: number; consumed: number; regenerated: number; final: number }
>
export type InnerWayEffectRule = {
  requirement?: unknown
  effect: EditableObject
  trigger?: EditableObject
  listen?: EditableObject
  target?: string
  modify?: EditableObject
  source: string
  tier: number
}
export type TimelineRowKind = "rotation" | "trigger" | "dot" | "periodic" | "damageGroup"
export type DamageSample = { time: number; damage: number }
export type PlaybackStats = {
  target: { name: string; level: number; maxHP?: number; maxQi?: number }
  start: number
  totals: DamageSample[]
  skills: { id: string; name: string; totals: DamageSample[] }[]
}
export type PlaybackFrame = {
  time: number
  currentWeapon?: WeaponFamily
  buffs: EffectState
  debuffs: EffectState
  resources: ResourceState
  rates: Record<string, { regeneration: number; drain: number; bonus?: ResourceRegenerationBonus }>
  cooldowns: { skill: string; uses: number; readyTimes: number[] }[]
  currentHPRatio: number
  targetHPRatio: number
  targetQiRatio: number
  distance: number
  expectedDebuffStacks?: Record<string, number>
}

export type TimelineRow = {
  /** Only on the first row of an explicitly requested playback. */
  playback?: {
    frames: PlaybackFrame[]
    stats?: PlaybackStats
    /** Battle start and each scheduled dummy volley, including the next one beyond the cut. */
    attackTimes: number[]
    paths: Movement[]
    components: Record<string, { skill: string; time: number }[]>
    maximums: ResourceState
    infinite: string[]
    expectedBuffs?: Record<string, Record<string, number>>
  }
  outcomeMachineToken?: string
  /** Resolved combat endpoint, including a final cast/Delay with no damage. */
  timelineEndTime?: number
  /** Internal clock timestamp of the detected battle start; -1 means no start was reached. */
  battleStartTime?: number
  /** Presentation-only placeholder while the editor's worker request is pending. */
  pendingCalculation?: boolean
  expectedBranch?: { effect: string; id: string }
  expectedExpiration?: { effect: string; source: string; time: number }
  /** Fractional cast attribution for an expected periodic tick. */
  sourceDamageWeights?: Record<string, number>
  id: string
  kind: TimelineRowKind
  sourceRowId?: string
  /** Ordered row whose queued trigger started this generated row. */
  queuedFrom?: string
  /** Recipient of a periodic player-target effect. Zero is self. */
  playerRecipientIndex?: number
  triggerSource?: "skill" | "setup" | "innerWay"
  /** Original cast tags for buff duration rules, independent of damage ownership and damage tags. */
  buffSourceSkillTags?: string[]
  rotationIndex?: number
  order: number
  step: RotationStep
  startTime: number
  distance: number
  /** Metres per second during the first executed walking window, if any. */
  walkSpeed?: number
  inheritedMoveTo?: number
  currentHP: number
  currentHPRatio: number
  targetHPRatio: number
  targetQiRatio: number
  resources: ResourceState
  /** Current Endurance below its maximum, for the `enduranceLost` damage parameter. */
  enduranceLost: number
  /** Gross resource costs from accepted actions on this resolved row. */
  resourceConsumption?: ResourceState
  /** Paid fraction of each authored cost, before cost modifiers; excludes rate drains. */
  baseResourceConsumption?: ResourceState
  resourceRanges?: ResourceRangeState
  currentMartialArt?: WeaponId
  currentWeapon?: WeaponFamily
  effectiveCastTime: number
  defaultInterruptTime?: number
  /** Priority comparison time on the authored clock, undoing delays shared with recovery. */
  recoveryRelativeInterruptTime?: number
  /** Seconds from input to each timing choice resolved for this cast. */
  interruptTimes?: Map<number | string, number>
  /** Follow-up restrictions at this row's resolved input time. */
  unavailableComboSkills?: string[]
  invalidCombo?: boolean
  skill?: SkillRecord
  actions: EditableObject[]
  buffs: EffectState
  debuffs: EffectState
  modifierEffects: EditableObject[]
  unconditionalDamageEffects?: UnconditionalDamageEffects
  actionSkillTags?: Record<number, string[]>
  /** Selected component skill for breakdown attribution; action indexes remain on the composite row. */
  actionSkillIds?: Record<number, string>
  actionSkillCategories?: Record<number, string>
  actionModifierEffects?: Record<number, EditableObject[]>
  actionStates: Record<
    number,
    {
      /** Accepted action order in the live traversal, including precombat. */
      combatOrder?: number
      vitalityCost?: number
      hpCostRatio?: number
      buffs: EffectState
      debuffs: EffectState
      distance: number
      currentHP: number
      currentHPRatio: number
      targetHPRatio: number
      targetQiRatio: number
      resources: ResourceState
      enduranceLost?: number
      resourceRanges?: ResourceRangeState
      currentMartialArt?: WeaponId
      currentWeapon?: WeaponFamily
      unconditionalDamageEffects?: UnconditionalDamageEffects
      expectedEffects?: ExpectedEffectDistribution[]
      expectedFallbackDebuffs?: string[]
      expectedDebuffStacks?: Record<string, number>
    }
  >
  /** Final ledger for the whole timeline. Present only on the first sorted row. */
  timelineResourceSummary?: TimelineResourceSummary
  /** Seconds at maximum stacks during combat, probability-weighted for chance debuffs. */
  debuffMaxStackSeconds?: Record<string, number>
  skipped?: boolean
  cooldownWait?: number
}

type OrderedQueueEntry<T> = { value: T; sequence: number }

class OrderedQueue<T> {
  private entries: Array<OrderedQueueEntry<T>> = []
  private nextSequence = 0
  private dirty = false
  private readonly compareValues: (left: T, right: T) => number

  constructor(compareValues: (left: T, right: T) => number) {
    this.compareValues = compareValues
  }

  get length() {
    return this.entries.length
  }

  peek() {
    this.ensureHeap()
    return this.entries[0]?.value
  }

  push(...values: T[]) {
    values.forEach(value => {
      const entry = { value, sequence: this.nextSequence++ }
      this.entries.push(entry)
      if (!this.dirty) this.siftUp(this.entries.length - 1)
    })
  }

  shift() {
    this.ensureHeap()
    const first = this.entries[0]
    const last = this.entries.pop()
    if (!first) return undefined
    if (last && this.entries.length > 0) {
      this.entries[0] = last
      this.siftDown(0)
    }
    return first.value
  }

  mutate(callback: (value: T) => void) {
    this.entries.forEach(entry => callback(entry.value))
    this.dirty = true
  }

  forEach(callback: (value: T) => void) {
    this.entries.forEach(entry => callback(entry.value))
  }

  /** Update retained queue entries without searching the rest of the queue. */
  update(values: readonly T[], callback: (value: T) => void) {
    values.forEach(callback)
    this.dirty = true
  }

  remove(predicate: (value: T) => boolean) {
    const remaining = this.entries.filter(entry => !predicate(entry.value))
    if (remaining.length === this.entries.length) return
    this.entries = remaining
    this.dirty = true
  }

  private compare(left: OrderedQueueEntry<T>, right: OrderedQueueEntry<T>) {
    return this.compareValues(left.value, right.value) || left.sequence - right.sequence
  }

  private ensureHeap() {
    if (!this.dirty) return
    for (let index = Math.floor(this.entries.length / 2) - 1; index >= 0; index -= 1) this.siftDown(index)
    this.dirty = false
  }

  private siftUp(startIndex: number) {
    let index = startIndex
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (this.compare(this.entries[parent], this.entries[index]) <= 0) return
      ;[this.entries[parent], this.entries[index]] = [this.entries[index], this.entries[parent]]
      index = parent
    }
  }

  private siftDown(startIndex: number) {
    let index = startIndex
    while (true) {
      const left = index * 2 + 1
      const right = left + 1
      let smallest = index
      if (left < this.entries.length && this.compare(this.entries[left], this.entries[smallest]) < 0) smallest = left
      if (right < this.entries.length && this.compare(this.entries[right], this.entries[smallest]) < 0) smallest = right
      if (smallest === index) return
      ;[this.entries[index], this.entries[smallest]] = [this.entries[smallest], this.entries[index]]
      index = smallest
    }
  }
}

function timelineRowsRepresentSameStep(left: TimelineRow, right: TimelineRow) {
  if (left.kind !== right.kind || left.step.type !== right.step.type) return false
  switch (left.step.type) {
    case "skill":
      return right.step.type === "skill" && left.step.skill === right.step.skill
    case "event":
      return right.step.type === "event" && left.step.event === right.step.event
  }
}

export function mergeCalculatedTimelineState(structuralTimeline: TimelineRow[], calculatedTimeline?: TimelineRow[]) {
  if (!calculatedTimeline) return structuralTimeline
  const groupIds = new Set(calculatedTimeline.filter(row => row.kind === "damageGroup").map(row => row.id))
  const calculatedRows = new Map(calculatedTimeline.map(row => [row.id, row]))
  const mergeEffectRuntimeState = (structural: EffectState, calculated: EffectState) =>
    mapTrackedEffects(structural, effect => {
      const calculatedEffect = calculated.get(effectKey(effect.name, effect.playerRecipientIndex))
      return calculatedEffect?.remainingTriggers === undefined
        ? effect
        : { ...effect, remainingTriggers: calculatedEffect.remainingTriggers }
    })
  const mergeStructuralRow = (row: TimelineRow) => {
    const calculatedRow = calculatedRows.get(row.id)
    if (!calculatedRow || !timelineRowsRepresentSameStep(row, calculatedRow)) return row
    const actionStates = Object.fromEntries(
      Object.entries(row.actionStates).map(([actionIndex, state]) => {
        const calculatedState = calculatedRow.actionStates[Number(actionIndex)]
        return [
          actionIndex,
          calculatedState
            ? {
                ...state,
                currentHP: calculatedState.currentHP,
                currentHPRatio: calculatedState.currentHPRatio,
                targetHPRatio: calculatedState.targetHPRatio,
                resourceRanges: calculatedState.resourceRanges,
                expectedDebuffStacks: calculatedState.expectedDebuffStacks,
                buffs: mergeEffectRuntimeState(state.buffs, calculatedState.buffs),
                debuffs: mergeEffectRuntimeState(state.debuffs, calculatedState.debuffs),
              }
            : state,
        ]
      }),
    )
    return {
      ...row,
      currentHP: calculatedRow.currentHP,
      currentHPRatio: calculatedRow.currentHPRatio,
      targetHPRatio: calculatedRow.targetHPRatio,
      resourceRanges: calculatedRow.resourceRanges,
      buffs: mergeEffectRuntimeState(row.buffs, calculatedRow.buffs),
      debuffs: mergeEffectRuntimeState(row.debuffs, calculatedRow.debuffs),
      actionStates,
    }
  }
  const mergedStructuralRows = new Map(structuralTimeline.map(row => [row.id, mergeStructuralRow(row)]))
  const acceptedRowIds = new Set(structuralTimeline.map(row => row.id))
  const displayedRows: TimelineRow[] = []
  const displayedRowIds = new Set<string>()

  for (const calculatedRow of calculatedTimeline) {
    if (calculatedRow.sourceRowId && groupIds.has(calculatedRow.sourceRowId)) {
      displayedRows.push(calculatedRow)
      displayedRowIds.add(calculatedRow.id)
      continue
    }
    const structuralRow = mergedStructuralRows.get(calculatedRow.id)
    if (structuralRow && timelineRowsRepresentSameStep(structuralRow, calculatedRow)) {
      displayedRows.push(structuralRow)
      displayedRowIds.add(structuralRow.id)
      continue
    }
    if (
      calculatedRow.kind === "rotation" ||
      !calculatedRow.sourceRowId ||
      !acceptedRowIds.has(calculatedRow.sourceRowId)
    )
      continue
    displayedRows.push(calculatedRow)
    displayedRowIds.add(calculatedRow.id)
    acceptedRowIds.add(calculatedRow.id)
  }

  for (const structuralRow of mergedStructuralRows.values()) {
    if (structuralRow.sourceRowId && groupIds.has(structuralRow.sourceRowId)) continue
    if (!displayedRowIds.has(structuralRow.id)) displayedRows.push(structuralRow)
  }
  return displayedRows.sort(
    (left, right) =>
      compareTimelineTime(left.startTime, right.startTime) ||
      left.order - right.order ||
      (left.kind === "rotation" ? -1 : right.kind === "rotation" ? 1 : 0),
  )
}

export type EffectDefinition = {
  /** Prevent ordered skills with any matching tag from starting while this buff is active. */
  blocksSkillTags?: string[]
  badgeColor?: "red"
  damageGroup?: { id: string; name: string }
  onMaxStack?: MaxStackAction
  /** Opt numeric stack effects into the shared outcome-probability stack tracker. */
  outcomeStack?: boolean
  name?: string
  shortName?: string
  description?: string
  global?: boolean | { equippedMartialArt: WeaponId }
  shared?: boolean
  showCoverage?: boolean
  /** Internal bookkeeping effect, such as a cadence counter. Never shown in the timeline. */
  hidden?: boolean
  /** Internal counter lifetime and attribution follow this self buff. */
  parentEffect?: string
  /**
   * Reactive actions while this buff is active; uses the shared setup-trigger contract.
   * A definition always supplies the event and requirement here, so only `action`
   * may be an array, and that array is resolved by the timeline rather than indexed.
   */
  trigger?: EditableObject & { action?: EditableObject | EditableObject[] }
  refresh?: boolean
  duration?: number
  cooldown?: number
  maxStack?: number
  effect?: unknown[]
  stackEffects?: unknown[][]
  action?: unknown[]
  periodic?: PeriodicEffect
  /** Rates owned by this buff, independent of the currently casting skill. */
  resourceRates?: EffectResourceRate[]
  recording?: {
    event: "damage"
    requirement?: unknown
    qi?: { fraction: number; requirement?: unknown }[]
    action: { type: "trigger"; value: string }
  }
  incomingDamageReduction?: { chance: number; reduction: number }
  accumulator?: {
    threshold?: number | { physical: number; silkbind: number }
    event?: string
    checkEvent?: string
    amount?: number | SwitchValue
    requirement?: unknown
    oncePerSkill?: boolean
    resetOnRefresh?: boolean
    /** Subtract thresholds and allow multiple payouts from one increment. */
    preserveRemainder?: boolean
  }
  listen?: Array<{ event?: string; cooldown?: number; maxTriggers?: number; action?: EditableObject }>
}

function finiteListenerTriggerLimit(definition: EffectDefinition) {
  const limit = definition.listen?.find(
    listener => typeof listener.maxTriggers === "number" && Number.isFinite(listener.maxTriggers),
  )?.maxTriggers
  return typeof limit === "number" ? Math.max(0, Math.floor(limit)) : undefined
}

export function effectsForTrackedEffect(stack: number | undefined, definition: EffectDefinition | undefined) {
  if (Array.isArray(definition?.stackEffects)) {
    const stackEffects = definition.stackEffects[Math.max(0, (stack ?? 1) - 1)]
    return Array.isArray(stackEffects) ? stackEffects : []
  }
  return definition?.effect ?? []
}

function boostDamageCollection(
  skill: SkillRecord | undefined,
  effectName: string,
  source: TrackedEffect | undefined,
  fallbackSourceRowId: string,
) {
  if (typeof skill?.collectBoostDamage === "string") {
    return { sourceRowId: fallbackSourceRowId, collectBoostDamage: skill.collectBoostDamage }
  }
  const inheritedSource = source?.collectBoostDamage === effectName && source.sourceRowId ? source : undefined
  return inheritedSource
    ? { sourceRowId: inheritedSource.sourceRowId ?? fallbackSourceRowId, collectBoostDamage: effectName }
    : { sourceRowId: fallbackSourceRowId }
}

export type QiTiming = { time: number; sortOrder: number[]; ratio: number }

// Preserve each distinct set of percentage requirements, including Convergence at exactly 60%.
function fixedQiRatio(ratio: number) {
  if (ratio === 0) return 0
  if (ratio < 0.3) return 0.2999
  if (ratio < 0.4) return 0.3999
  if (ratio <= 0.6) return 0.5999
  if (ratio < 1) return 0.9999
  return 1
}

export type TimelineCheckpoints = { points: Map<number, unknown>; resume: number; focus?: number }

/** The queue and several indexes share the same mutable rows. Copy them as
 * one graph, preserving the prototypes of the heap and combat trackers.
 * Published action snapshots and effect states are immutable. */
function copyCheckpoint<
  T extends {
    runtime: { buffs: EffectState; debuffs: EffectState; resources: ResourceState; unconditionalDamageEffects: unknown }
    resolution: unknown
  },
>(state: T): T {
  const seen = new Map<object, unknown>()
  const resolution = state.resolution as { resolved?: unknown; cache?: unknown } | undefined
  for (const part of [
    state.runtime.buffs,
    state.runtime.debuffs,
    state.runtime.resources,
    state.runtime.unconditionalDamageEffects,
    resolution?.resolved,
    resolution?.cache,
  ]) {
    if (part && typeof part === "object") seen.set(part, part)
  }
  function copy(value: unknown): unknown {
    if (!value || typeof value !== "object") return value
    if (seen.has(value)) return seen.get(value)
    if (value instanceof Map) {
      const result = new Map<unknown, unknown>()
      seen.set(value, result)
      for (const [key, item] of value) result.set(key?.actionStates ? copy(key) : key, copy(item))
      return result
    }
    if (value instanceof Set) {
      const result = new Set<unknown>()
      seen.set(value, result)
      for (const item of value) result.add(copy(item))
      return result
    }
    if (ArrayBuffer.isView(value)) return structuredClone(value)
    if (Array.isArray(value)) {
      const result: unknown[] = []
      seen.set(value, result)
      for (const item of value) result.push(copy(item))
      return result
    }
    if ("actionStates" in value && "actions" in value && "step" in value) {
      const row = value as TimelineRow
      const result = { ...row, actions: row.actions.slice(), actionStates: { ...row.actionStates } }
      seen.set(value, result)
      return result
    }
    const result: Record<string, unknown> = Object.create(Object.getPrototypeOf(value))
    seen.set(value, result)
    for (const [key, item] of Object.entries(value)) result[key] = copy(item)
    return result
  }
  return { ...state, runtime: copy(state.runtime), resolution: copy(state.resolution) }
}

export type TimelineBuildInput = {
  checkpoints?: TimelineCheckpoints
  savedCrossings?: QiTiming[]
  fixedQi?: readonly QiTiming[]
  onQiCrossing?: (timing: QiTiming) => void
  /** Collect interrupt timings and combo eligibility for the rotation editor. */
  collectInterruptTimes?: boolean
  collectPlayback?: boolean
  /** Maximum processed combat events; 0 disables the limit. */
  eventLimit?: number
  /** Benchmark only. Fraction of each overheal credited to accumulators after HP restoration. */
  benchmarkOverhealRatio?: number
  /** Storage comparison for the stack-indexed expected tracker. */
  expectedPeriodicStorage?: "packed" | "indexed"
  /** Diagnostic opt-out for the expected shared-clock tiny-state approximation. */
  expectedPeriodicStateMerging?: boolean
  rotation: RotationRecord
  skills: Record<string, SkillRecord>
  eventDefinitions: Record<string, SkillRecord>
  dots: Record<string, SkillRecord>
  effectDefinitions: Record<string, EffectDefinition>
  innerWayConditions: string[]
  innerWayRules: InnerWayEffectRule[]
  setupEffects: EditableObject[]
  weapons: WeaponId[]
  martialArtState?: Partial<Record<WeaponId, { weapon: WeaponFamily }>>
  initialBuffs?: TrackedEffect[]
  initialDebuffs?: TrackedEffect[]
  initialResources?: ResourceState
  resourceRegeneration?: ResourceState
  resourceRegenerationOutOfCombat?: ResourceState
  /** Seconds that a direct spend suppresses regeneration, per resource. */
  resourceSpendRegenDelay?: ResourceState
  resourceMaximums?: ResourceState
  infiniteResources?: string[]
  resourceEvents?: ResourceEventRule[]
  maxHP?: number
  cooldownPolicy?: "skip" | "wait"
}

/** Runtime callbacks stay inside the worker; they are never included in serialized calculation bundles. */
export type TimelineActionResolverFactory = (
  input: TimelineBuildInput,
  timeline: TimelineRow[],
  initialEffects: { buffs: EffectState; debuffs: EffectState },
) => ((
  row: TimelineRow,
  actionIndex: number,
) =>
  | {
      healing?: ResolvedHealingState
      damage?: number
      selfDamage?: number
      selfRecovery?: number
      outcomeRates?: Record<string, number>
      outcome?: string
      qiDamage?: number
      outcomeRatesForState?: (
        effects: EditableObject[],
        distributionIndex: number,
      ) => Record<string, number> | undefined
      accumulatorThreshold?: number
    }
  | undefined) & {
  save?: () => unknown
  load?: (snapshot: unknown) => void
  onCastEnd?: (row: TimelineRow) => void
  resolveIncomingDamage?: (damage: number, time: number) => number
}

export type ResourceEventRule = {
  blockedBy?: string
  trigger?: EditableObject
  targetType?: TargetCategory
  event: "damage" | "takeDamage"
  resource: string
  amount: number | SwitchValue
  cooldown?: number
  perMaxHPRatio?: number
}

export type RequirementState = {
  enemyCount?: number
  distance?: number
  selfHPPercentage?: number
  targetHPPercentage?: number
  targetQiPercentage?: number
  /** Endurance as a percentage of the current maximum; absent while Endurance is not a tracked resource. */
  endurancePercentage?: number
  skillCooldowns?: Record<string, number>
  skillCooldownGroups?: Record<string, string>
  currentTime?: number
  currentMartialArt?: WeaponId
  currentWeapon?: WeaponFamily
  targetType?: TargetType
  /** False until the fight-start anchor, so a rule can exclude prepull hits. */
  battleStarted?: boolean
}

export function resolveActionTime(value: unknown, state: RequirementState = {}, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback
  const resolved = resolveSwitchValue(value, state) ?? resolveSegmentValue(value, { distance: state.distance ?? 1 })
  return typeof resolved === "number" && Number.isFinite(resolved) ? resolved : fallback
}

function resolveSkillCastTime(skill: SkillRecord | undefined, state: RequirementState = {}): number {
  return resolveActionTime(skill?.castTime, state)
}

export function fullCastEnd(defaultTime: number, actions: readonly EditableObject[]) {
  return actions.reduce((end, action) => {
    if (action.afterCast || action.type === "inactive" || action.type === "interrupt") return end
    const time = typeof action.time === "number" ? action.time : 0
    return time > end + 1e-9 ? time : end
  }, defaultTime)
}

function editableCastTimeOptions(skill: SkillRecord | undefined) {
  const input = skill?.editableCastTime
  return input && typeof input === "object" ? input : undefined
}

export function editableCastTimeMaximum(skill: SkillRecord | undefined) {
  const maximum = editableCastTimeOptions(skill)?.max
  return typeof maximum === "number" && Number.isFinite(maximum) && maximum >= 0 ? maximum : undefined
}

export function editableCastTimeMinimum(
  skill: SkillRecord | undefined,
  steps?: readonly RotationStep[],
  index?: number,
  skills?: Record<string, SkillRecord>,
) {
  if (editableCastTimeOptions(skill)?.defense && steps && index !== undefined && skills) {
    for (let i = index + 1; i < steps.length; i++) {
      const next = steps[i]
      if (!isSequentialStep(next)) continue
      if (next.type === "skill" && skills[next.skill ?? ""]?.interruptPriority?.canCancelDefense) return 0
      break
    }
  }
  const minimum = editableCastTimeOptions(skill)?.min
  return typeof minimum === "number" && Number.isFinite(minimum) && minimum >= 0 ? minimum : 0
}

export function editableCastTimeRequired(skill: SkillRecord | undefined) {
  return editableCastTimeOptions(skill)?.required === true
}

function editableCastTimeEffect(skill: SkillRecord | undefined) {
  return editableCastTimeOptions(skill)?.effect
}

/** Resolve the held duration, defaulting a bounded duration input to its maximum. */
export function resolveSkillStepDuration(
  step: RotationStep | undefined,
  skill: SkillRecord | undefined,
  minimum = editableCastTimeMinimum(skill),
): number | undefined {
  if (step?.type !== "skill" || !skill) return undefined
  if (!skill.editableCastTime) return undefined
  const maximum = editableCastTimeMaximum(skill)
  if (typeof step.duration !== "number" || !Number.isFinite(step.duration)) return maximum
  return Math.max(minimum, Math.min(step.duration, maximum ?? Infinity))
}

export function resolveSkillStepCastTime(
  step: RotationStep | undefined,
  skill: SkillRecord | undefined,
  skills?: Record<string, SkillRecord>,
  state?: RequirementState,
  minimum = editableCastTimeMinimum(skill),
) {
  const interrupt = skillInterruptPoint(step, skill, skills)
  if (interrupt && interrupt.segment === undefined) return resolveInterruptEventTime(interrupt, skill, state)
  const duration = resolveSkillStepDuration(step, skill, minimum)
  if (duration === undefined) return undefined
  const options = editableCastTimeOptions(skill)
  return duration + (options?.startup ?? 0) + (options?.recovery ?? 0)
}

function resolveInterruptEventTime(
  point: SkillInterruptPoint,
  skill: SkillRecord | undefined,
  state: RequirementState | undefined,
  usingFallback = false,
) {
  const actionIndex = usingFallback ? point.fallbackActionIndex : point.actionIndex
  const event = actionIndex === undefined ? undefined : (skill?.action?.[actionIndex] as EditableObject | undefined)
  return resolveActionTime(event?.time, state, point.time)
}

type ExpandedSkillSegment = {
  skillId: string
  skill: SkillRecord
  reference?: {
    value?: string
    requirement?: unknown
    fallback?: string
    waitForRequirement?: boolean
    skillBreakdownCategory?: string
    choiceGroup?: number
    choiceIndex?: number
    interrupts?: SubActionInterrupt[]
  }
  baseCastTime: number
  baseStartOffset: number
  actionIndexes: number[]
  localActionTimes: number[]
}
function expandSkill(
  skillId: string,
  skills: Record<string, SkillRecord>,
  resolveConditions = false,
  root = skills[skillId],
) {
  const segments: ExpandedSkillSegment[] = []
  const actions: EditableObject[] = []
  let castTime = 0
  let nextChoiceGroup = 0
  const normalizeSubAction = (value: string | SubActionReference): SubActionReference =>
    typeof value === "string" ? { value } : value
  const append = (
    currentSkillId: string | undefined,
    ancestry: Set<string>,
    reference?: ExpandedSkillSegment["reference"],
  ) => {
    if (currentSkillId && ancestry.has(currentSkillId)) return
    let skill = currentSkillId ? skills[currentSkillId] : undefined
    if (currentSkillId === skillId) skill = root
    const fallbackSkill = reference?.fallback ? skills[reference.fallback] : undefined
    if (!skill && !fallbackSkill) return
    const baseActions = Array.isArray(skill?.action) ? (skill.action as EditableObject[]) : []
    const baseCastTime = fullCastEnd(resolveSkillCastTime(skill), baseActions)
    if (skill?.silent && (baseActions.length || skill.cooldown !== undefined || skill.attackResponse))
      throw new Error(`Silent skill ${currentSkillId} cannot define actions, cooldowns, or attack responses.`)
    const fallbackActions = Array.isArray(fallbackSkill?.action) ? (fallbackSkill.action as EditableObject[]) : []
    const actionSlotCount = Math.max(baseActions.length, fallbackActions.length)
    const actionIndexes = Array.from({ length: actionSlotCount }, (_, localIndex) => {
      const action = baseActions[localIndex]
      const actionIndex = actions.length
      actions.push(
        action
          ? { ...action, time: castTime + (typeof action.time === "number" ? action.time : 0) }
          : { type: "inactive", time: castTime + baseCastTime },
      )
      return actionIndex
    })
    segments.push({
      skillId: currentSkillId ?? reference?.fallback ?? "",
      skill: skill ?? { name: "Inactive sub-action", castTime: 0, action: [], tags: ["SubAction"] },
      reference,
      baseCastTime,
      baseStartOffset: castTime,
      actionIndexes,
      localActionTimes: Array.from({ length: actionSlotCount }, (_, localIndex) => {
        const action = baseActions[localIndex]
        return action && typeof action.time === "number" ? action.time : baseCastTime
      }),
    })
    castTime += baseCastTime
    const nextAncestry = currentSkillId ? new Set(ancestry).add(currentSkillId) : new Set(ancestry)
    if (Array.isArray(skill?.subAction))
      skill.subAction.forEach(entry => {
        const subAction = normalizeSubAction(entry)
        appendSubAction(
          {
            ...subAction,
            skillBreakdownCategory: subAction.skillBreakdownCategory ?? reference?.skillBreakdownCategory,
            interrupts: ancestry.size === 0 ? subAction.interrupts : undefined,
          },
          nextAncestry,
        )
      })
  }
  const appendSubAction = (reference: SubActionReference, ancestry: Set<string>) => {
    const primary = Array.isArray(reference.value) ? reference.value : [reference.value]
    const fallback = Array.isArray(reference.fallback)
      ? reference.fallback
      : reference.fallback
        ? [reference.fallback]
        : []
    if (resolveConditions && reference.requirement !== undefined) {
      const passes = requirementsPass(reference.requirement, effectState(), effectState(), [], new Set(), [], {}, {})
      for (const id of passes ? primary : fallback) append(id, ancestry)
      return
    }
    const isSequence = Array.isArray(reference.value) || Array.isArray(reference.fallback)
    if (!isSequence) {
      append(primary[0], ancestry, {
        value: primary[0],
        requirement: reference.requirement,
        waitForRequirement: reference.waitForRequirement,
        skillBreakdownCategory: reference.skillBreakdownCategory,
        fallback: fallback[0],
        interrupts: reference.interrupts,
      })
      return
    }
    const choiceGroup = nextChoiceGroup++
    const componentCount = Math.max(primary.length, fallback.length)
    for (let choiceIndex = 0; choiceIndex < componentCount; choiceIndex += 1)
      append(primary[choiceIndex], ancestry, {
        value: primary[choiceIndex],
        requirement: reference.requirement,
        waitForRequirement: reference.waitForRequirement,
        fallback: fallback[choiceIndex],
        choiceGroup,
        skillBreakdownCategory: reference.skillBreakdownCategory,
        choiceIndex,
        interrupts: reference.interrupts?.filter(point => (point.part ?? 0) === choiceIndex),
      })
  }
  append(skillId, new Set())
  return { skill: root, actions, segments, castTime, isMultiAction: Boolean(root?.subAction?.length) }
}

export function interruptRouteEventTime(
  skillId: string,
  definition: SkillRecord,
  skills: Record<string, SkillRecord>,
  { action, segment, fromSegment }: InterruptRouteEvent,
) {
  const numericEventTime = (skill: SkillRecord | undefined) => {
    const time = (skill?.action?.[action] as EditableObject | undefined)?.time
    return typeof time === "number" && Number.isFinite(time) && time >= 0 ? time : undefined
  }
  if (segment === undefined) {
    const time = numericEventTime(definition)
    return time === undefined ? undefined : { time, recoveryTime: undefined }
  }
  const { segments } = expandSkill(skillId, skills, false, definition)
  const target = segment + 1
  const time = numericEventTime(segments[target]?.skill)
  if (time === undefined) return undefined
  const start = fromSegment === undefined ? 0 : fromSegment + 1
  const offset = segments.slice(start, target).reduce((elapsed, component) => elapsed + component.baseCastTime, 0)
  return { time: offset + time, recoveryTime: offset + segments[target].baseCastTime }
}

/** Project an authored reference's action slots onto the parent cast's segment indexes. */
export function subActionInterruptPoints(
  skillId: string,
  skills: Record<string, SkillRecord>,
  includeAutomatic = true,
): SkillInterruptPoint[] {
  const { segments } = expandSkill(skillId, skills)
  const points: SkillInterruptPoint[] = []
  const alternatives = new Map<string, SkillInterruptPoint>()
  for (const [index, segment] of segments.entries()) {
    if (!index) continue
    const actions = (segment.skill.action ?? []) as EditableObject[]
    const authoredTimes = new Set<number>()
    for (const { action, part: _part, ...metadata } of segment.reference?.interrupts ?? []) {
      const time = actions[action]?.time
      if (typeof time !== "number" || !Number.isFinite(time) || time < 0) continue
      authoredTimes.add(time)
      const point = {
        ...metadata,
        time,
        segment: index - 1,
        recoveryTime: resolveActionTime(segment.skill.defaultInterruptTime, {}, segment.baseCastTime),
      }
      if (point.key) {
        const shared = alternatives.get(point.key)
        if (shared) {
          shared.alternativeSegments!.push(point.segment)
          continue
        }
        alternatives.set(point.key, { ...point, alternativeSegments: [point.segment] })
        continue
      }
      points.push(point)
    }

    if (!includeAutomatic) continue
    // Authored shared timings replace branch-local choices for those alternatives.
    if (segment.reference?.interrupts?.some(point => point.key)) continue
    if (segment.reference?.requirement !== undefined && skills[skillId]?.interruptRoutes?.length) continue
    const fallback = segment.reference?.fallback ? skills[segment.reference.fallback] : undefined
    const fallbackActions = (fallback?.action ?? []) as EditableObject[]
    for (const [actionIndex, action] of actions.entries()) {
      const time = resolveActionTime(action.time, {}, Number.NaN)
      if (time <= 0 || !Number.isFinite(time) || authoredTimes.has(time)) continue
      if (!isInterruptEvent(action, segment.skill)) continue
      if (time > segment.baseCastTime || (time === segment.baseCastTime && index === segments.length - 1)) continue
      let fallbackActionIndex: number | undefined
      if (fallback) {
        const sameEvent = (candidate: EditableObject) =>
          candidate.type === action.type && candidate.value === action.value
        const ordinal = actions.slice(0, actionIndex).filter(sameEvent).length
        const match = fallbackActions
          .map((candidate, i) => ({ candidate, i }))
          .filter(({ candidate }) => sameEvent(candidate))[ordinal]
        if (!match) continue
        const fallbackTime = resolveActionTime(match.candidate.time)
        const fallbackDuration = resolveSkillCastTime(fallback)
        if (fallbackTime > fallbackDuration || (fallbackTime === fallbackDuration && index === segments.length - 1))
          continue
        fallbackActionIndex = match.i
      }
      authoredTimes.add(time)
      points.push({
        time,
        segment: index - 1,
        key: `segment:${index - 1}:${actionIndex}`,
        actionIndex,
        fallbackActionIndex,
      })
    }
  }
  return [...points, ...alternatives.values()]
}

export function skillHasTimelineEvents(skillId: string, skills: Record<string, SkillRecord>) {
  const skill = skills[skillId]
  if (!skill || skill.silent) return false
  if (skill.action?.length) return true
  return Boolean(
    skill.subAction?.length && expandSkill(skillId, skills).actions.some(action => action.type !== "inactive"),
  )
}

export function skillOutcomeActions(
  skillId: string,
  skills: Record<string, SkillRecord>,
  effects: Record<string, EffectDefinition>,
) {
  const outcomes = new Set<"damage" | "heal">()
  const addOutcome = (action: EditableObject) => {
    if (action?.type === "damage" || action?.type === "heal") outcomes.add(action.type)
  }
  const addSkillOutcomes = (skill: SkillRecord | undefined) => {
    for (const action of (skill?.action as EditableObject[] | undefined) ?? []) {
      addOutcome(action)
      if (typeof action?.value !== "string") continue
      switch (action.type) {
        case "trigger": {
          const triggeredSkill = skills[action.value]
          if (triggeredSkill?.inheritHitModifier)
            (triggeredSkill.action as EditableObject[] | undefined)?.forEach(addOutcome)
          break
        }
        case "apply": {
          const periodic = effects[action.value]?.periodic
          if (
            periodic?.inheritHitModifier &&
            (periodic.action as EditableObject[] | undefined)?.some(tick => tick?.type === "heal")
          )
            outcomes.add("heal")
          break
        }
      }
    }
  }
  const skill = skills[skillId]
  if (skill?.subAction?.length) {
    for (const segment of expandSkill(skillId, skills).segments) {
      addSkillOutcomes(segment.skill)
      const fallback = segment.reference?.fallback
      if (fallback !== undefined) addSkillOutcomes(skills[fallback])
    }
  } else addSkillOutcomes(skill)
  return outcomes
}

/** Resolve the reserved action slots and local times produced by a composite skill. */
export function expandedSkillActionLayout(skillId: string, skills: Record<string, SkillRecord>) {
  if (!skills[skillId]) skills = skillCastDefinitions(skills)
  const expanded = expandSkill(skillId, skills)
  const actionTimes = expanded.segments.flatMap(segment => {
    const primary = Array.isArray(segment.skill.action) ? (segment.skill.action as EditableObject[]) : []
    const fallbackSkill = segment.reference?.fallback ? skills[segment.reference.fallback] : undefined
    const fallback = Array.isArray(fallbackSkill?.action) ? (fallbackSkill.action as EditableObject[]) : []
    return segment.actionIndexes.map((_, index) => {
      const action = primary[index] ?? fallback[index]
      return segment.baseStartOffset + resolveActionTime(action?.time, {}, segment.baseCastTime)
    })
  })
  return {
    actionTimes,
    castTime: expanded.castTime,
    conditional: expanded.segments.some(segment => segment.reference?.requirement !== undefined),
  }
}
/** Base duration with conditional subactions selected against an empty combat state, excluding ping. */
export function expandedSkillBaseCastTime(skillId: string, skills: Record<string, SkillRecord>) {
  return expandSkill(skillId, skills[skillId] ? skills : skillCastDefinitions(skills), true).castTime
}

/** Count the reserved action slots produced by a composite skill and all fallback branches. */
export function expandedSkillActionCount(skillId: string, skills: Record<string, SkillRecord>) {
  return expandedSkillActionLayout(skillId, skills).actionTimes.length
}

/** Nominal cast-relative times for choices whose endpoint is inside a composite segment. */
export function expandedSkillInterruptOptions(skillId: string, skills: Record<string, SkillRecord>) {
  const skill = skills[skillId]
  const points = skillInterruptPoints(skill, skillId, skills, !skill?.showOnlyAuthoredInterrupts)
  if (!points.length) return []
  const { segments, actions } = expandSkill(skillId, skills)
  return points
    .map(point => {
      const elapsed =
        point.time +
        (point.segment === undefined || (point.alternativeSegments?.length ?? 0) > 1
          ? 0
          : (segments[point.segment + 1]?.baseStartOffset ?? 0))
      const hits = actions.filter(
        (action, index) =>
          action.type === "damage" && resolveActionTime(action.time) <= elapsed && !point.omit?.includes(index),
      ).length
      const eventSkill = point.segment === undefined ? skills[skillId] : segments[point.segment + 1]?.skill
      const event =
        point.actionIndex === undefined
          ? undefined
          : (eventSkill?.action?.[point.actionIndex] as EditableObject | undefined)
      let description = point.description
      if (!description && hits > 0) description = { kind: "hit", count: hits }
      if (!description && event?.type === "trigger" && typeof event.value === "string" && skills[event.value])
        description = { kind: "skillShortName", skillId: event.value }
      description ??= { kind: point.time === 0 ? "startup" : "recovery" }
      return { key: skillInterruptKey(point), time: point.time, elapsed, description }
    })
    .sort((left, right) => left.elapsed - right.elapsed)
}

export const TIMELINE_TIME_EPSILON = 1e-4

export function compareTimelineTime(left: number, right: number): number {
  const difference = left - right
  return Math.abs(difference) <= TIMELINE_TIME_EPSILON ? 0 : difference
}

export function indexEffectModifiers(setupEffects: EditableObject[], innerWayRules: InnerWayEffectRule[]) {
  // Setup order is significant: later modifiers can replace fields from earlier ones.
  const modifiersByTarget = new Map<string, Array<{ requirement: unknown; modify: EditableObject }>>()
  for (const rule of [...setupEffects, ...innerWayRules]) {
    if (
      typeof rule.target !== "string" ||
      !rule.modify ||
      typeof rule.modify !== "object" ||
      Array.isArray(rule.modify)
    )
      continue
    let modifiers = modifiersByTarget.get(rule.target)
    if (!modifiers) modifiersByTarget.set(rule.target, (modifiers = []))
    modifiers.push({ requirement: rule.requirement, modify: rule.modify as EditableObject })
  }
  return modifiersByTarget
}

export function mergeEffectDefinition(definition: EffectDefinition, modify: EditableObject): EffectDefinition {
  const appendedEffects = Array.isArray(modify.effect)
    ? [...(Array.isArray(definition.effect) ? definition.effect : []), ...modify.effect]
    : definition.effect
  return {
    ...definition,
    ...modify,
    ...(appendedEffects === undefined ? {} : { effect: appendedEffects }),
    ...(definition.periodic || modify.periodic
      ? {
          periodic: {
            ...definition.periodic,
            ...(modify.periodic && typeof modify.periodic === "object" && !Array.isArray(modify.periodic)
              ? (modify.periodic as PeriodicEffect)
              : {}),
          },
        }
      : {}),
  }
}

type RequirementContext = {
  buffs: EffectState
  debuffs: EffectState
  skillTags: string[]
  innerWayConditions: Set<string>
  weapons: WeaponId[]
  resources: ResourceState
  state: RequirementState
  startEffects?: { buffs: EffectState; debuffs: EffectState }
}
type Predicate = (context: RequirementContext) => boolean
type NumericReader = (state: RequirementState, resources: ResourceState) => number | undefined

function percentageReader(key: unknown): NumericReader | undefined {
  switch (key) {
    case "selfHPPercentage":
      return state => state.selfHPPercentage ?? 100
    case "targetHPPercentage":
      return state => state.targetHPPercentage ?? DEFAULT_TARGET_HP_RATIO * 100
    case "targetQiPercentage":
      return state => state.targetQiPercentage ?? 100
    case "endurancePercentage":
      return state => state.endurancePercentage
  }
}

/** Resolve the inputs and comparison once. A missing Endurance meter never passes. */
export function compileNumericRequirement(item: EditableObject) {
  let read: NumericReader | undefined
  const { value, amount } = item
  switch (item.target) {
    case "enemyCount":
      read = state => normalizeEnemyCount(state.enemyCount)
      break
    case "distance":
      read = state => state.distance ?? 1
      break
    case "resource":
      read = (_, resources) => (typeof value === "string" ? (resources[value] ?? 0) : 0)
      break
    default:
      read = percentageReader(item.target)
  }
  if (!read) return undefined
  const threshold: NumericReader | undefined =
    typeof amount === "number" && Number.isFinite(amount) ? () => amount : percentageReader(item.compareTo)
  if (!threshold) return () => false
  let compare: (left: number, right: number) => boolean
  switch (item.comparison) {
    case ">=":
      compare = (a, b) => a >= b
      break
    case ">":
      compare = (a, b) => a > b
      break
    case "<=":
      compare = (a, b) => a <= b
      break
    case "<":
      compare = (a, b) => a < b
      break
    case "==":
      compare = (a, b) => a === b
      break
    case "!=":
      compare = (a, b) => a !== b
      break
    default:
      return () => false
  }
  return (state: RequirementState, resources: ResourceState) => {
    const current = read(state, resources)
    const compared = threshold(state, resources)
    return current !== undefined && compared !== undefined && compare(current, compared)
  }
}

function compileCondition(condition: unknown): Predicate {
  if (Array.isArray(condition)) {
    const tests = condition.map(compileCondition)
    if (tests.length === 1) return tests[0]
    return context => {
      for (const test of tests) if (!test(context)) return false
      return true
    }
  }
  if (!condition || typeof condition !== "object") return () => false
  const item = condition as EditableObject
  const { operator, operand, target, value, stack } = item
  if (operator === "or" && Array.isArray(operand)) {
    const tests = operand.map(compileCondition)
    return context => {
      for (const test of tests) if (test(context)) return true
      return false
    }
  }
  if (operator === "not" && Array.isArray(operand) && operand.length === 1) {
    const test = compileCondition(operand[0])
    return context => !test(context)
  }
  if (target === "battleStarted") return context => context.state.battleStarted === true
  const numeric = compileNumericRequirement(item)
  if (numeric) return context => numeric(context.state, context.resources)
  if (typeof value !== "string") return () => false
  switch (target) {
    case "skillCooldown":
      if (item.comparison !== "ready") return () => false
      return ({ state }) => {
        const identity = state.skillCooldownGroups?.[value] ?? value
        return (state.skillCooldowns?.[`skill:${identity}`] ?? 0) <= (state.currentTime ?? 0)
      }
    case "skillTag":
    case "martialArt":
      return context => context.skillTags.includes(value)
    case "equippedMartialArt":
      return context => context.weapons.includes(value as WeaponId)
    case "multipleSources":
      return context => Boolean(context.debuffs.get(value)?.globalFallback)
    case "currentMartialArt":
      return context => context.state.currentMartialArt === value
    case "currentWeapon":
      return context => context.state.currentWeapon === value
    case "targetType":
      return context => context.state.targetType === value
  }
  const atStart = item.resolveAt === "skillStart"
  const enemy = target === "target"
  return context => {
    const source = atStart && context.startEffects ? context.startEffects : context
    const tracked = (enemy ? source.debuffs : source.buffs).get(value)
    if (stack === "max") return tracked?.maxStack !== undefined && (tracked.stack ?? 0) >= tracked.maxStack
    if (typeof stack === "number") return Boolean(tracked && (tracked.stack ?? 0) >= stack)
    return Boolean(tracked) || (!enemy && context.innerWayConditions.has(value))
  }
}

/** A traversal owns its cache. Never reuse a compiled rule across edits to its data. */
export function createRequirementEvaluator() {
  const compiled = new WeakMap<object, Predicate>()
  return function evaluate(
    requirement: unknown,
    buffs: EffectState,
    debuffs: EffectState,
    skillTags: string[],
    innerWayConditions: Set<string>,
    weapons: WeaponId[] = [],
    resources: ResourceState = {},
    state: RequirementState = {},
    startEffects?: { buffs: EffectState; debuffs: EffectState },
  ): boolean {
    if (!Array.isArray(requirement) || !requirement.length) return true
    let test = compiled.get(requirement)
    if (!test) {
      test = compileCondition(requirement)
      compiled.set(requirement, test)
    }
    return test({ buffs, debuffs, skillTags, innerWayConditions, weapons, resources, state, startEffects })
  }
}

export function requirementsPass(...args: Parameters<ReturnType<typeof createRequirementEvaluator>>) {
  return createRequirementEvaluator()(...args)
}

function applyTrackedEffect(
  effects: EffectState,
  name: string,
  stack: number | undefined,
  duration: number | undefined,
  time: number,
  maxStackOverride?: number,
  refresh = true,
  sourceRowId?: string,
  collectBoostDamage?: string,
  playerRecipientIndex?: number,
  remainingTriggers?: number,
) {
  const active = effects.get(effectKey(name, playerRecipientIndex))
  const existing = active?.isGlobalFallback ? undefined : active
  const globalFallback = active?.isGlobalFallback ? active : active?.globalFallback
  const nextStack = Math.min(maxStackOverride ?? Number.POSITIVE_INFINITY, (existing?.stack ?? 0) + (stack ?? 1))
  const persistent = existing?.persistent === true
  const expiresAt =
    persistent || duration === undefined ? undefined : existing && !refresh ? existing.expiresAt : time + duration
  const nextEffect: TrackedEffect = {
    name,
    ...(playerRecipientIndex !== undefined ? { playerRecipientIndex } : {}),
    appliedAt: existing && !refresh ? existing.appliedAt : time,
    stack: nextStack,
    maxStack: maxStackOverride,
    ...(remainingTriggers !== undefined ? { remainingTriggers } : {}),
    expiresAt,
    ...(persistent ? { persistent: true } : {}),
    ...(persistent && existing.appliedEffectRules ? { appliedEffectRules: existing.appliedEffectRules } : {}),
    ...(globalFallback ? { globalFallback } : {}),
    ...(sourceRowId ? { sourceRowId } : existing?.sourceRowId ? { sourceRowId: existing.sourceRowId } : {}),
    ...(collectBoostDamage
      ? { collectBoostDamage }
      : existing?.collectBoostDamage
        ? { collectBoostDamage: existing.collectBoostDamage }
        : {}),
  }
  return new Map(effects).set(effectKey(name, playerRecipientIndex), nextEffect)
}

function extendTrackedEffect(
  effects: EffectState,
  name: string,
  duration: number,
  time: number,
  maxRemaining?: number,
  maxExtension?: number,
) {
  return mapTrackedEffects(effects, effect => {
    if (effect.name !== name || effect.expiresAt === undefined || effect.expiresAt <= time) return effect
    const extended = effect.extensionSeconds ?? 0
    const available = maxExtension === undefined ? duration : Math.min(duration, maxExtension - extended)
    const expiresAt = Math.max(
      effect.expiresAt,
      Math.min(effect.expiresAt + available, time + (maxRemaining ?? Infinity)),
    )
    return {
      ...effect,
      expiresAt,
      ...(maxExtension !== undefined ? { extensionSeconds: extended + (expiresAt - effect.expiresAt) } : {}),
    }
  })
}

function consumeTrackedEffect(effects: EffectState, name: string, stack: number | "all" | undefined) {
  return mapTrackedEffects(effects, effect => {
    if (effect.name !== name || effect.isGlobalFallback) return effect
    if (stack === "all") return effect.globalFallback
    if (effect.persistent) return effect
    const remaining = (effect.stack ?? 1) - Math.max(1, stack ?? 1)
    return remaining > 0 ? { ...effect, stack: remaining } : effect.globalFallback
  })
}

function pruneTrackedEffects(effects: EffectState, time: number) {
  if (nextEffectExpiry(effects) > time) return effects
  return mapTrackedEffects(effects, effect =>
    effect.expiresAt !== undefined && effect.expiresAt <= time ? effect.globalFallback : effect,
  )
}

function resolveCastModifierEffect(effect: EditableObject, buffs: EffectState, debuffs: EffectState) {
  return Object.fromEntries(
    Object.entries(effect).map(([field, value]) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return [field, value]
      const dynamicValue = value as EditableObject
      if (
        dynamicValue.function !== "byStack" ||
        typeof dynamicValue.param1 !== "string" ||
        typeof dynamicValue.param2 !== "number"
      )
        return [field, value]
      const trackedEffects = dynamicValue.target === "target" ? debuffs : buffs
      const stack = trackedEffects.get(dynamicValue.param1)?.stack ?? 0
      return [field, stack * dynamicValue.param2]
    }),
  )
}

export function selfHitAtDistance(action: EditableObject, distance: number) {
  const hit = action.selfHit as EditableObject | undefined
  return hit && distance <= Number(hit.radius) ? hit : undefined
}

function triggeredFlightTiming(action: EditableObject, distance: number) {
  if (!action.flight) return
  const flight = flightSeconds(action.flight as AcceleratedFlight, distance)
  return flight === undefined ? { type: "inactive" } : { time: Number(action.time) + flight }
}

function authoredHitOverride(action: EditableObject, hitModifier: RotationHitModifier | undefined) {
  if (hitModifier === "miss" && action.requiresHit === true) return { type: "inactive" }
  if (!hitModifier || (action.type !== "damage" && action.type !== "heal")) return {}
  if (action.type === "heal" && hitModifier === "affinity") return {}
  return hitModifier === "miss" ? { type: "inactive" } : { hitModifier }
}

const compareSortOrder = (left: number[], right: number[]) => {
  const sharedLength = Math.min(left.length, right.length)
  for (let index = 0; index < sharedLength; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index]
  }
  return left.length - right.length
}

function compareQueuedEvents(
  left: { time: number; sortOrder: number[] },
  right: { time: number; sortOrder: number[] },
) {
  return compareTimelineTime(left.time, right.time) || compareSortOrder(left.sortOrder, right.sortOrder)
}

export const isSequentialStep = (step: RotationStep) => step.type === "skill" || step.event === "Delay"

export function buildRotationTimeline(
  input: TimelineBuildInput,
  procRoll?: (key: string) => number,
  createActionResolver?: TimelineActionResolverFactory,
  history: "full" | "totals" = "full",
): TimelineRow[] {
  const keepHistory = history === "full"
  const evaluateRequirement = createRequirementEvaluator()
  type TimelineEvent = {
    fixedQiRatio?: number
    time: number
    sortOrder: number[]
    kind:
      | "start"
      | "battleStart"
      | "fixedQi"
      | "controlQiTransfer"
      | "castEnd"
      | "attackResponse"
      | "subActionStart"
      | "queueTrigger"
      | "targetSample"
      | "ringLaunch"
      | "action"
      | "periodicTick"
      | "expectedTick"
      | "expectedExpire"
      | "nextOrdered"
      | "orderedReady"
      | "targetAttack"
      | "resourceBoundary"
    row: TimelineRow
    actionIndex?: number
    pattern?: TargetAttackPattern
    response?: SkillRecord["attackResponse"]
    subActionIndex?: number
    selectedSubAction?: { skillId: string | undefined }
    /** Shared completion effects run after the ending cast's same-time actions. */
    castEndEffects?: boolean
    castEndEffectOrder?: number[]
    expiresEffect?: { target: "self" | "target" | "player"; name: string; expiresAt: number; scheduleId: number }
    expectedWakeup?: { name: string; active: ActivePeriodicEffect }
    periodicWakeup?: { name: string; active: ActivePeriodicEffect }
  }
  const { eventDefinitions, dots, effectDefinitions, innerWayRules, setupEffects, weapons } = input
  const { rotation, skills, timingRoutes } = resolveSkillCastRoutes(
    withInterruptRecovery(input.rotation, input.skills, weapons[0]),
    input.skills,
  )
  const qiProfile = automaticQiProfile(rotation)
  const controlTransfer =
    resolveTargetCategory(rotation) === "Player"
      ? (setupEffects.find(rule => rule.controlQiTransfer)?.controlQiTransfer as
          | { duration: number; maxGap: number; amount: number; states: string[] }
          | undefined)
      : undefined
  let controlWindow: { deadline: number; lastUpdate: number } | undefined
  const changesResourceCost = (candidate: unknown) => {
    if (!candidate || typeof candidate !== "object") return false
    const rule = candidate as EditableObject
    const effect = (rule.effect ?? rule) as EditableObject
    return effect.resourceCostMultiplier !== undefined || effect.resourceCostBonus !== undefined
  }
  const walkSpeedMultiplier = setupEffects.reduce((speed, effect) => speed + Number(effect.walkSpeedBonus ?? 0), 1)
  const staticResourceCostRules = [
    ...setupEffects,
    ...innerWayRules.map(rule => ({ ...rule.effect, requirement: rule.requirement })),
  ].filter(changesResourceCost)
  // Application bundles resolve the Settings default before reaching the scheduler.
  const pingSeconds = (normalizePing(rotation.ping) ?? 0) / 1000
  const skillPing = (skill: SkillRecord | undefined) => (skill && !skill.ignorePing ? pingSeconds : 0)
  const hasBattleEnd = rotation.steps.some(step => step.type === "event" && step.event === "BattleEnd")
  let timelineEndTime = 0
  let resolvedRows = new Set<TimelineRow>()
  const selectedInnerWays = new Set(innerWayRules.map(rule => rule.source))
  const damageGroups = new Map<string, { id: string; name: string }>()
  for (const definition of [...Object.values(skills), ...Object.values(dots)]) {
    const group = definition.damageGroup
    if (group && selectedInnerWays.has(group.id)) damageGroups.set(group.id, group)
  }
  const damageSource = (definition: Pick<SkillRecord, "damageGroup">, fallback: string) =>
    definition.damageGroup && damageGroups.has(definition.damageGroup.id)
      ? `innerway-${definition.damageGroup.id}`
      : fallback

  const sequentialCastTime = (step: RotationStep) => {
    if (step.type === "skill") {
      const skill = skills[step.skill ?? ""]
      return resolveSkillStepCastTime(step, skill, skills) ?? expandSkill(step.skill ?? "", skills).castTime
    }
    return step.event === "Delay" ? Math.max(0, step.duration) : 0
  }
  const innerWayConditions = new Set(input.innerWayConditions)
  const machineDefinitions = input.innerWayRules.flatMap(rule =>
    rule.effect.outcomeMachine && typeof rule.effect.outcomeMachine === "object"
      ? [rule.effect.outcomeMachine as OutcomeMachineDefinition]
      : [],
  )
  let outcomeMachine = machineDefinitions.length ? new OutcomeMachine(machineDefinitions, Boolean(procRoll)) : undefined
  const conditionParameters = Object.fromEntries(input.innerWayConditions.map(condition => [condition, true]))
  let subActionChoices = new Map<string, boolean>()
  const rows: TimelineRow[] = []
  let rotationRows = new Map<string, TimelineRow>()
  let events = new OrderedQueue<TimelineEvent>(compareQueuedEvents)
  const attachedEvent = (step: RotationStep) => {
    if (step.type !== "event" || step.event === "Delay" || isFixedTimeEvent(step)) return undefined
    if (step.event === "Exhausted") {
      if ("after" in step && step.after)
        return { target: step.after as AttachedEventTarget, placement: "after" as const }
      if ("before" in step && step.before)
        return { target: step.before as AttachedEventTarget, placement: "after" as const }
    }
    if ("before" in step && step.before)
      return { target: step.before as AttachedEventTarget, placement: "before" as const }
    if ("after" in step && step.event === "Qi" && step.after)
      return { target: step.after as AttachedEventTarget, placement: "after" as const }
    return undefined
  }
  const authoredStart = rotation.start
  const authoredStartStep = authoredStart ? rotation.steps[authoredStart.step] : undefined
  const startStepCanAnchor =
    authoredStartStep?.type === "skill" ||
    (authoredStartStep?.type === "event" &&
      (authoredStartStep.event === "Delay" ||
        (!isFixedTimeEvent(authoredStartStep) && ("before" in authoredStartStep || "after" in authoredStartStep))))
  const authoredStartActions =
    authoredStartStep?.type === "skill" ? expandSkill(authoredStartStep.skill ?? "", skills).actions : undefined
  const startAction =
    authoredStart?.action !== undefined &&
    Number.isInteger(authoredStart.action) &&
    authoredStart.action >= 0 &&
    authoredStartStep?.type === "skill" &&
    authoredStart.action < (authoredStartActions?.length ?? 0)
      ? authoredStart.action
      : undefined
  const hasUsableStart = Boolean(
    authoredStart && startStepCanAnchor && (authoredStart.action === undefined || startAction !== undefined),
  )
  const startStepIndex = hasUsableStart ? authoredStart!.step : 0
  let battleStartTime = -1
  let battleStarted = false
  let anchoredRow: TimelineRow | undefined
  let multiActionSegments = new Map<
    string,
    Array<ExpandedSkillSegment & { startOffset: number; effectiveCastTime: number }>
  >()
  const createRow = (rowIndex: number, step: RotationStep, startTime: number) => {
    const expandedSkill = step.type === "skill" ? expandSkill(step.skill ?? "", skills) : undefined
    const skill = expandedSkill?.skill ?? (step.type === "event" ? eventDefinitions[step.event] : undefined)
    const interrupt = skillInterruptPoint(step, skill, skills)
    const interruptedSegmentIndex =
      interrupt?.segment === undefined || interrupt.alternativeSegments ? -1 : interrupt.segment + 1
    const interruptedSegment = expandedSkill?.segments[interruptedSegmentIndex]
    if (expandedSkill && interrupt && interruptedSegment) {
      expandedSkill.castTime = interruptedSegment.baseStartOffset + interrupt.time
      interruptedSegment.baseCastTime = interrupt.time
      for (const segment of expandedSkill.segments.splice(interruptedSegmentIndex + 1)) {
        for (const actionIndex of segment.actionIndexes)
          expandedSkill.actions[actionIndex] = interruptedAction(
            expandedSkill.actions[actionIndex],
            expandedSkill.castTime,
          )
      }
    }
    const minimum = editableCastTimeMinimum(skill, rotation.steps, rowIndex, skills)
    const requestedDuration = resolveSkillStepDuration(step, skill, minimum)
    const castTime =
      resolveSkillStepCastTime(step, skill, skills, undefined, minimum) ??
      expandedSkill?.castTime ??
      sequentialCastTime(step)
    const durationEffect = editableCastTimeEffect(skill)
    const sourceActions =
      qiProfile && step.type === "event" && (step.event === "Qi" || step.event === "Exhausted")
        ? []
        : expandedSkill?.isMultiAction
          ? expandedSkill.actions
          : Array.isArray(skill?.action)
            ? (skill.action as EditableObject[])
            : []
    const actions: EditableObject[] = sourceActions.map(action =>
      Object.assign(
        {},
        action,
        authoredHitOverride(action, step.type === "skill" ? step.hitModifier : undefined),
        step.type === "event" &&
          (isControlEvent(step.event) || step.event === "Exhausted") &&
          action.type === "apply" &&
          "duration" in step &&
          step.duration !== undefined
          ? { duration: step.duration }
          : {},
        step.type === "event" && step.event === "Move" && action.type === "move" ? { distance: step.distance } : {},
        step.type === "event" && step.event === "SelfHP" && action.type === "setHP"
          ? "currentHP" in step && typeof step.currentHP === "number"
            ? { currentHP: step.currentHP }
            : { currentHPRatio: step.currentHPRatio }
          : {},
        step.type === "event" && step.event === "TakeDamage" && action.type === "takeDamage"
          ? { damage: step.damage }
          : {},
        step.type === "event" &&
          (step.event === "Hellfire" || step.event === "Blossoms" || step.event === "Dew") &&
          action.type === "addResource"
          ? { type: step.amount < 0 ? "consumeResource" : "addResource", amount: Math.abs(step.amount) }
          : {},
        step.type === "event" && step.event === "HP" && action.type === "setTargetHP"
          ? { targetHPRatio: step.targetHPRatio }
          : {},
        step.type === "event" && step.event === "Qi" && action.type === "setQi"
          ? { targetQiRatio: step.targetQiRatio }
          : {},
        step.type === "event" && step.event === "BossGeneralDamageBoost" && action.type === "apply"
          ? { duration: step.duration, appliedEffectRules: [{ effect: { dmgBonus: step.damageBonus } }] }
          : {},
        step.type === "event" && step.event === "Buff" && action.type === "apply"
          ? { value: step.buff, stack: step.stack ?? 1 }
          : {},
        step.type === "event" && step.event === "Debuff" && action.type === "apply"
          ? { value: step.debuff, stack: step.stack ?? 1 }
          : {},
        step.type === "event" && step.event === "MartialArt" && action.type === "switchMartialArt"
          ? { martialArt: step.martialArt }
          : {},
        requestedDuration !== undefined &&
          durationEffect !== undefined &&
          action.type === "apply" &&
          action.value === durationEffect
          ? { duration: requestedDuration }
          : {},
      ),
    )
    // Fixed-time and Move events resolve before other rows at an equal timestamp.
    // After-action Qi attachments receive a causal order after their target action below.
    const rowOrder = step.type === "event" ? -((rotation.steps.length - rowIndex) * 1000) : rowIndex * 1000
    const row: TimelineRow = {
      id: `rotation-${rowIndex}`,
      kind: "rotation",
      rotationIndex: rowIndex,
      order: rowOrder,
      step,
      startTime,
      distance: 1,
      currentHP: Math.max(0, input.maxHP ?? 1),
      currentHPRatio: 1,
      targetHPRatio: 1,
      targetQiRatio: 1,
      resources: {},
      enduranceLost: 0,
      effectiveCastTime: castTime,
      skill,
      actions,
      buffs: effectState(),
      debuffs: effectState(),
      modifierEffects: [],
      actionStates: {},
    }
    rows.push(row)
    rotationRows.set(row.id, row)
    if (rowIndex === startStepIndex) anchoredRow = row
    if (expandedSkill?.isMultiAction)
      multiActionSegments.set(
        row.id,
        expandedSkill.segments.map(segment =>
          Object.assign({}, segment, { startOffset: segment.baseStartOffset, effectiveCastTime: segment.baseCastTime }),
        ),
      )
    return row
  }
  const queueTargetSamples = (row: TimelineRow, actionIndex: number, sortPrefix: number[]) => {
    const samples = row.actions[actionIndex].targetSamples
    if (!Array.isArray(samples)) return
    for (const sample of samples)
      events.push({
        kind: "targetSample",
        time: row.startTime + sample,
        sortOrder: [...sortPrefix, 1, actionIndex, -1],
        row,
        actionIndex,
      })
  }
  const queueRow = (row: TimelineRow) => {
    const { step, startTime, actions } = row
    const rowIndex = row.rotationIndex ?? 0
    const sortPrefix = step.type === "event" ? [-1, rowIndex] : [0, rowIndex]
    events.push({ time: startTime, sortOrder: [...sortPrefix, 0], kind: "start", row })
    multiActionSegments
      .get(row.id)
      ?.forEach((segment, subActionIndex) =>
        events.push({
          time: startTime + segment.startOffset,
          sortOrder: [...sortPrefix, 1, segment.actionIndexes[0] ?? actions.length, -1, subActionIndex],
          kind: "subActionStart",
          row,
          subActionIndex,
        }),
      )
    actions.forEach((action, actionIndex) => {
      queueTargetSamples(row, actionIndex, sortPrefix)
      events.push({
        time: startTime + (typeof action.time === "number" ? action.time : 0),
        sortOrder: [...sortPrefix, 1, actionIndex, 0],
        kind: action.growingRing ? "ringLaunch" : "action",
        row,
        actionIndex,
      })
      if (
        action.type === "trigger" &&
        typeof action.queueTime === "number" &&
        Number.isFinite(action.queueTime) &&
        action.queueTime >= 0
      )
        events.push({
          time: startTime + action.queueTime,
          sortOrder: [...sortPrefix, 1, actionIndex, -1],
          kind: "queueTrigger",
          row,
          actionIndex,
        })
    })
  }
  const ordered = rotation.steps.flatMap((step, index) => (isSequentialStep(step) ? [{ step, index }] : []))
  type TimedStep = Extract<RotationStep, { type: "event" }> & { startTime: number }
  const timed: Array<{ step: TimedStep; index: number; time: number }> = rotation.steps.flatMap((step, index) =>
    isFixedTimeEvent(step)
      ? [{ step, index, time: step.startTime + (rotation.eventTimeReference === "battleStart" ? Infinity : 0) }]
      : [],
  )
  timed.sort(
    (left, right) => compareTimelineTime(left.step.startTime, right.step.startTime) || left.index - right.index,
  )
  let orderedCursor = 0
  let timedCursor = 0
  let nextOrderedEvent: TimelineEvent | undefined
  type AutomaticWait = { row: TimelineRow; until: number; reason: "cooldown" | "attack" | "requirement" }
  let waitingCast: { row: TimelineRow; requestedAt: number; delay: AutomaticWait } | undefined
  const automaticDelayRows: AutomaticWait[] = []
  let pendingCharge:
    | {
        event: TimelineEvent
        segment: ExpandedSkillSegment
        held: TimelineEvent[]
        earliest: number
        observed: number
        delay: AutomaticWait
      }
    | undefined
  let silentChargeStarts = new Map<TimelineRow, number>()
  let alignedAttacks = new Map<TimelineRow, number>()
  let fallbackResponseRows = input.checkpoints ? new Set<TimelineRow>() : new WeakSet<TimelineRow>()
  let reservedAttacks = new Set<number>()
  type ResponseWindow = {
    response: NonNullable<SkillRecord["attackResponse"]>
    row: TimelineRow
    startTime: number
    endTime: number
    succeeded: boolean
  }
  let responseWindows: ResponseWindow[] = []
  type ResponseContext = Pick<TimelineRow, "currentMartialArt" | "currentWeapon">
  let responseContexts = new Map<TimelineRow, ResponseContext>()
  let responseContext: ResponseContext | undefined
  const queueAttackResponse = (window: ResponseWindow, time: number, sortOrder: number[]) => {
    const { row, response } = window
    if (!response.onSuccess || (window.succeeded && !response.perAttack)) return
    window.succeeded = true
    responseContexts.set(row, { currentMartialArt: row.currentMartialArt, currentWeapon: row.currentWeapon })
    events.push({ kind: "attackResponse", response, row, time, sortOrder: [...sortOrder, 0] })
  }

  type ResolvedAttachment = { eventRow: TimelineRow; target: AttachedEventTarget; placement: "before" | "after" }
  let directAttachments = new Map<string, ResolvedAttachment[]>()
  let triggeredAttachments = new Map<string, ResolvedAttachment[]>()
  const queueAttachedEvent = (
    attachment: ResolvedAttachment,
    targetTime: number,
    targetSortOrder: number[],
    targetDisplayOrder: number,
  ) => {
    const { eventRow } = attachment
    eventRow.startTime = targetTime
    if (attachment.placement === "after") eventRow.order = targetDisplayOrder + 0.5
    const prefix = attachment.placement === "before" ? [-1, eventRow.rotationIndex ?? 0] : [...targetSortOrder, 1]
    events.push({ time: targetTime, sortOrder: [...prefix, 0], kind: "start", row: eventRow })
    eventRow.actions.forEach((action, actionIndex) =>
      events.push({
        time: targetTime + Number(action.time ?? 0),
        sortOrder: [...prefix, 1, actionIndex],
        kind: "action",
        row: eventRow,
        actionIndex,
      }),
    )
  }
  const attachmentInputs = new Map<number, Array<{ step: RotationStep; index: number }>>()
  rotation.steps.forEach((step, index) => {
    const attachment = attachedEvent(step)
    if (!attachment) return
    const anchor = rotation.steps.findIndex(
      (candidate, candidateIndex) => candidateIndex > index && canAnchorAttachedEvent(candidate, attachment.target),
    )
    if (anchor < 0) return
    const entries = attachmentInputs.get(anchor) ?? []
    entries.push({ step, index })
    attachmentInputs.set(anchor, entries)
  })
  const hasAttachedTakeDamage = (row: TimelineRow) =>
    (attachmentInputs.get(row.rotationIndex ?? -1) ?? []).some(
      entry => entry.step.type === "event" && entry.step.event === "TakeDamage",
    )
  const expandRow = (targetRow: TimelineRow) => {
    queueRow(targetRow)
    for (const entry of attachmentInputs.get(targetRow.rotationIndex ?? -1) ?? []) {
      const eventRow = createRow(entry.index, entry.step, targetRow.startTime)
      const resolved = attachedEvent(entry.step)!
      eventRow.sourceRowId = targetRow.id
      const attachment = { eventRow, ...resolved }
      const collection = attachment.target.trigger === undefined ? directAttachments : triggeredAttachments
      collection.set(targetRow.id, [...(collection.get(targetRow.id) ?? []), attachment])
      if (attachment.target.trigger !== undefined) continue
      const targetTime =
        attachment.target.action === "start"
          ? targetRow.startTime
          : targetRow.startTime + Number(targetRow.actions[attachment.target.action]?.time ?? 0)
      const targetSortOrder =
        attachment.target.action === "start"
          ? [0, targetRow.rotationIndex ?? 0, 0]
          : [0, targetRow.rotationIndex ?? 0, 1, attachment.target.action, 0]
      const targetDisplayOrder =
        attachment.target.action === "start" ? targetRow.order : targetRow.order + 10 + attachment.target.action
      queueAttachedEvent(attachment, targetTime, targetSortOrder, targetDisplayOrder)
    }
  }
  const startNextOrdered = (time: number) => {
    const entry = ordered[orderedCursor++]
    if (!entry) return false
    const row = createRow(entry.index, entry.step, time)
    events.push({ time, row, kind: "orderedReady", sortOrder: [-2, entry.index] })
    return true
  }
  const scheduleNextOrdered = (row: TimelineRow) => {
    nextOrderedEvent = {
      time: row.startTime + row.effectiveCastTime,
      kind: "nextOrdered",
      row,
      sortOrder: [0, row.rotationIndex ?? 0, 2],
    }
    events.push(nextOrderedEvent)
  }
  const updateNextOrdered = (row: TimelineRow) => {
    events.mutate(event => {
      if (event.row === row && (event === nextOrderedEvent || event.kind === "castEnd"))
        event.time = row.startTime + row.effectiveCastTime
    })
  }

  const extendQueuedCast = (sourceRowId: string, endTime: number) => {
    const source = rotationRows.get(sourceRowId)
    if (!source || source.step.type !== "skill" || endTime <= source.startTime + source.effectiveCastTime) return
    source.effectiveCastTime = endTime - source.startTime
    events.mutate(event => {
      if (event.row === source && (event.kind === "nextOrdered" || event.kind === "castEnd")) event.time = endTime
    })
    if (nextOrderedEvent?.row === source) nextOrderedEvent.time = endTime
  }

  const shiftSkillSegments = (row: TimelineRow, fromIndex: number, shift: number) => {
    if (!shift) return
    const shiftedSegments = multiActionSegments.get(row.id)!.slice(fromIndex)
    const shiftedActionIndexes = new Set(shiftedSegments.flatMap(segment => segment.actionIndexes))
    row.effectiveCastTime += shift
    for (const segment of shiftedSegments) segment.startOffset += shift
    for (const actionIndex of shiftedActionIndexes) {
      const action = row.actions[actionIndex]
      action.time = Number(action.time ?? 0) + shift
    }
    events.mutate(queued => {
      if (queued.row !== row) return
      if (queued.kind === "subActionStart" && (queued.subActionIndex ?? -1) >= fromIndex) queued.time += shift
      if (
        (queued.kind === "action" || queued.kind === "ringLaunch" || queued.kind === "queueTrigger") &&
        shiftedActionIndexes.has(queued.actionIndex ?? -1)
      )
        queued.time += shift
    })
    updateNextOrdered(row)
  }

  const modifiersByTarget = indexEffectModifiers(setupEffects, innerWayRules)
  const conditionalModifiedNames = new Set<string>()
  const preparedDefinitions = new Map<string, EffectDefinition>(Object.entries(effectDefinitions))
  for (const [name, modifiers] of modifiersByTarget) {
    if (modifiers.some(modifier => !requirementIsUnconditional(modifier.requirement))) {
      conditionalModifiedNames.add(name)
      continue
    }
    preparedDefinitions.set(
      name,
      modifiers.reduce((definition, modifier) => mergeEffectDefinition(definition, modifier.modify), {
        ...effectDefinitions[name],
      }),
    )
  }
  const withoutAggregatedDamageEffects = (tracked: TrackedEffect): TrackedEffect => {
    const {
      unconditionalDamageEffects: _removedDamageEffects,
      perHitEffectRules: _removedPerHitRules,
      ...unchanged
    } = tracked
    return unchanged
  }
  const preparedEffects = new WeakMap<TrackedEffect, TrackedEffect>()
  const preparedContributions = new Map<string, Map<number, ReturnType<typeof splitUnconditionalDamageEffectRules>>>()
  const prepareTrackedEffect = (tracked: TrackedEffect): TrackedEffect => {
    const cached = preparedEffects.get(tracked)
    if (cached) return cached
    let prepared: TrackedEffect
    if (tracked.appliedEffectRules) {
      const contribution = splitUnconditionalDamageEffectRules(tracked.appliedEffectRules)
      prepared = {
        ...tracked,
        unconditionalDamageEffects: contribution.unconditional,
        perHitEffectRules: contribution.remaining,
      }
    } else if (conditionalModifiedNames.has(tracked.name)) prepared = withoutAggregatedDamageEffects(tracked)
    else {
      let stacks = preparedContributions.get(tracked.name)
      if (!stacks) preparedContributions.set(tracked.name, (stacks = new Map()))
      const stack = tracked.stack ?? 1
      let contribution = stacks.get(stack)
      if (!contribution) {
        contribution = splitUnconditionalDamageEffectRules(
          effectsForTrackedEffect(
            tracked.stack,
            preparedDefinitions.get(tracked.name) ?? effectDefinitions[tracked.name],
          ),
        )
        stacks.set(stack, contribution)
      }
      prepared = {
        ...tracked,
        unconditionalDamageEffects: contribution.unconditional,
        perHitEffectRules: contribution.remaining,
      }
    }
    preparedEffects.set(tracked, prepared)
    preparedEffects.set(prepared, prepared)
    return prepared
  }
  const prepareTrackedEffects = (effects: EffectState) => mapTrackedEffects(effects, prepareTrackedEffect)
  let buffs: EffectState = prepareTrackedEffects(
    effectState(
      (input.initialBuffs ?? []).map(effect => Object.assign({}, effect, { persistent: true, expiresAt: undefined })),
    ),
  )
  let debuffs: EffectState = prepareTrackedEffects(
    effectState(
      (input.initialDebuffs ?? []).map(effect => Object.assign({}, effect, { persistent: true, expiresAt: undefined })),
    ),
  )
  const resolveAction = createActionResolver?.(input, rows, { buffs, debuffs })
  let unconditionalDamageEffects = addUnconditionalDamageEffects(
    ...Array.from(buffs.values())
      .filter(effect => (effect.playerRecipientIndex ?? 0) === 0)
      .map(effect => effect.unconditionalDamageEffects),
    ...Array.from(debuffs.values()).map(effect => effect.unconditionalDamageEffects),
  )
  const refreshUnconditionalDamageEffects = () => {
    unconditionalDamageEffects = addUnconditionalDamageEffects(
      ...Array.from(buffs.values())
        .filter(effect => (effect.playerRecipientIndex ?? 0) === 0)
        .map(effect => effect.unconditionalDamageEffects),
      ...Array.from(debuffs.values()).map(effect => effect.unconditionalDamageEffects),
    )
  }
  const parentBoundEffects = Object.entries(effectDefinitions).flatMap(([name, definition]) =>
    definition.parentEffect ? [{ name, parent: definition.parentEffect }] : [],
  )
  const setBuffs = (next: EffectState) => {
    if (next === buffs) return
    for (const { name, parent: parentName } of parentBoundEffects) {
      const effect = next.get(name)
      if (!effect) continue
      const parent = next.get(parentName)
      if (parent && effect.expiresAt === parent.expiresAt && effect.sourceRowId === parent.sourceRowId) continue
      const updated = new Map(next)
      if (parent) updated.set(name, { ...effect, expiresAt: parent.expiresAt, sourceRowId: parent.sourceRowId })
      else {
        updated.delete(name)
        const key = periodicEffectKey("self", name)
        const periodic = activePeriodicEffects[key]
        if (periodic) {
          removePendingPeriodicRows(periodic, currentTimelineTime, true)
          delete activePeriodicEffects[key]
        }
      }
      next = updated
    }
    const prepared = prepareTrackedEffects(next)
    const sameContributions = reuseTrackedEffectState(buffs, prepared)
    buffs = prepared
    for (const name of accumulatorStates.keys()) {
      if (!buffs.has(name)) accumulatorStates.delete(name)
    }
    if (!sameContributions) refreshUnconditionalDamageEffects()
  }
  let debuffMaxStackSeconds: Record<string, number> = {}
  let debuffCoverageTime = 0
  const advanceDebuffCoverage = (time: number) => {
    if (!keepHistory) return
    if (battleStartTime >= 0) {
      const start = Math.max(battleStartTime, debuffCoverageTime)
      for (const effect of debuffs.values()) {
        const definition = effectDefinitions[effect.name]
        if (!definition?.showCoverage) continue
        const end = Math.min(time, effect.expiresAt ?? time)
        const maxStack = effect.maxStack ?? definition.maxStack ?? 1
        if ((effect.stack ?? 1) === maxStack)
          debuffMaxStackSeconds[effect.name] = (debuffMaxStackSeconds[effect.name] ?? 0) + Math.max(0, end - start)
        const fallback = effect.globalFallback
        if (fallback && (fallback.stack ?? 1) === (fallback.maxStack ?? definition.maxStack ?? 1))
          debuffMaxStackSeconds[effect.name] =
            (debuffMaxStackSeconds[effect.name] ?? 0) + Math.max(0, time - Math.max(start, end))
      }
    }
    debuffCoverageTime = time
  }
  // The represented victim has one timer across overlapping control states.
  // A new notification refreshes eligibility without moving an active deadline.
  const notifyControl = (name: string, event: TimelineEvent) => {
    if (!controlTransfer?.states.includes(name)) return
    if (controlWindow && compareTimelineTime(event.time, controlWindow.lastUpdate + controlTransfer.maxGap) <= 0) {
      controlWindow.lastUpdate = event.time
      return
    }
    const deadline = event.time + controlTransfer.duration
    controlWindow = { deadline, lastUpdate: event.time }
    events.push({ kind: "controlQiTransfer", time: deadline, row: event.row, sortOrder: [-2] })
  }
  const setDebuffs = (next: EffectState) => {
    if (controlWindow && !controlTransfer?.states.some(name => next.has(name))) controlWindow = undefined
    if (next === debuffs) return
    advanceDebuffCoverage(currentTimelineTime)
    const prepared = prepareTrackedEffects(next)
    const sameContributions = reuseTrackedEffectState(debuffs, prepared)
    debuffs = prepared
    if (!sameContributions) refreshUnconditionalDamageEffects()
  }
  let distance = 1
  let movement: Movement | undefined
  let walking: (Movement & { until: number; stopsEarly: boolean }) | undefined
  // Only executed components can grant walking. Cap travel at their end, including
  // when the next component pays ping or the next cast waits for a cooldown.
  const startWalk = (
    row: TimelineRow,
    skill: SkillRecord | undefined,
    time: number,
    duration: number,
    adjust: (time: number) => number,
  ) => {
    const step = row.step
    if (row.kind !== "rotation" || (step.type !== "skill" && step.event !== "Delay") || duration <= 0) return
    const window =
      step.type === "skill"
        ? skillWalkWindow(skill, row.skill, duration, adjust)
        : { from: 0, until: duration, speed: combatMoveSpeed() }
    if (!window) {
      walking = undefined
      return
    }
    const { from, until } = window
    const speed = window.speed * walkSpeedMultiplier
    const previousGoal = walking?.distances[1]
    let goal = previousGoal
    if (row.walkSpeed === undefined) {
      row.walkSpeed = speed
      if (step.moveTo === undefined) row.inheritedMoveTo = previousGoal
      else goal = step.moveTo ?? undefined
    }
    if (goal === undefined || (!skill?.movement && goal === distance)) {
      walking = undefined
      return
    }
    const delay = step.type === "skill" ? (step.moveAfter ?? 0) : 0
    const start = Math.max(time + from, row.startTime + delay)
    if (skill?.movement) {
      walking = undefined
      return { from: Math.max(from, row.startTime + delay - time), until, speed, goal }
    }
    walking = {
      times: [start, start + Math.abs(distance - goal) / speed],
      distances: [distance, goal],
      until: time + until,
      stopsEarly: until < duration,
    }
  }
  const maxHP = Math.max(0, input.maxHP ?? 1)
  let currentHP = maxHP
  let currentHPRatio = maxHP > 0 ? 1 : 0
  const setCurrentHP = (value: number) => {
    currentHP = clampCombatHP(value, maxHP)
    currentHPRatio = maxHP > 0 ? currentHP / maxHP : 0
  }
  const targetMaxHP = resolveTargetMaxHP(rotation)
  const evaluateDistance = rotation.distanceEvaluation === true
  const targetRadius = bossDefinitionFor(resolveTargetType(rotation)).hitboxRadius ?? 0
  let targetHPRatio = targetMaxHP ? 1 : DEFAULT_TARGET_HP_RATIO
  let targetQi = qiProfile?.initial ?? 100
  let targetQiRatio = targetQi / (qiProfile?.max ?? 100)
  let qiImmuneUntil = -Infinity
  type AccumulatorState = {
    threshold: number
    accumulated: number
    firedTriggers: number
    nextReadyAt: number
    sourceRowId: string
    expiresAt?: number
  }
  let accumulatorStates = new Map<string, AccumulatorState>()
  let recordings = new Map<
    string,
    {
      id: number
      sourceDamage: number
      sourceQi: number
      sourceActionIds: string[]
      hasMatchedDamage: boolean
      expiresAt: number
      definition: NonNullable<EffectDefinition["recording"]>
    }
  >()
  let nextRecordingId = 0
  let nextCombatActionOrder = 0
  let currentMartialArt = weapons[0]
  let currentWeapon = currentMartialArt ? input.martialArtState?.[currentMartialArt]?.weapon : undefined
  const resourceMaximums = Object.fromEntries(
    Object.entries(input.resourceMaximums ?? {}).filter(
      ([, maximum]) => typeof maximum === "number" && Number.isFinite(maximum) && maximum >= 0,
    ),
  )
  const infiniteResources = new Set(input.infiniteResources)
  const ignoresResourceCost = (name: string) =>
    infiniteResources.has(name) || (name === "Vitality" && rotation.infiniteVitality === true)
  const clampResource = (name: string, value: number) => {
    const rounded = Math.round(value * 1e9) / 1e9
    const lowerBound = name === "Vitality" ? Number.NEGATIVE_INFINITY : 0
    return Math.min(resourceMaximums[name] ?? Number.POSITIVE_INFINITY, Math.max(lowerBound, rounded))
  }
  let resources: ResourceState = Object.fromEntries(
    Object.entries({ Qi: targetQiRatio * 100, ...input.initialResources }).map(([name, value]) => [
      name,
      clampResource(name, value),
    ]),
  )
  for (const rule of innerWayRules) {
    if (!requirementIsUnconditional(rule.requirement)) continue
    const bonus = rule.effect.initialResourceBonus
    if (!bonus || typeof bonus !== "object" || Array.isArray(bonus)) continue
    for (const [name, amount] of Object.entries(bonus)) {
      if (typeof amount === "number" && Number.isFinite(amount))
        resources[name] = clampResource(name, (resources[name] ?? 0) + amount)
    }
  }
  infiniteResources.forEach(name => {
    resources[name] = resourceMaximums[name] ?? resources[name] ?? Number.MAX_SAFE_INTEGER
  })
  const initialResources = { ...resources }
  let resourceTotals = new Map<string, { consumed: number; regenerated: number }>()
  const recordResourceChange = (name: string, before: number, after: number, kind: "consume" | "regenerate") => {
    if (!keepHistory && name !== "Vitality") return
    const current = resourceTotals.get(name) ?? { consumed: 0, regenerated: 0 }
    const difference = after - before
    if (kind === "consume" && difference < 0) current.consumed -= difference
    if (kind === "regenerate" && difference > 0) current.regenerated += difference
    resourceTotals.set(name, current)
  }
  const resourceRegeneration = Object.fromEntries(
    Object.entries(input.resourceRegeneration ?? {}).filter(
      ([, rate]) => typeof rate === "number" && Number.isFinite(rate) && rate > 0,
    ),
  )
  const resourceRegenerationOutOfCombat = input.resourceRegenerationOutOfCombat ?? {}
  const naturalResourceRate = (name: string, time: number) =>
    name === "Endurance" || (battleStartTime >= 0 && time >= battleStartTime)
      ? (resourceRegeneration[name] ?? 0)
      : (resourceRegenerationOutOfCombat[name] ?? 0)
  const resourceSpendRegenDelay = Object.fromEntries(
    Object.entries(input.resourceSpendRegenDelay ?? {}).filter(
      ([, delay]) => typeof delay === "number" && Number.isFinite(delay) && delay > 0,
    ),
  )
  const resourceRegenerationBonuses = new Map(
    setupEffects.flatMap(effect => {
      const bonus = effect.resourceRegenerationBonus as ResourceRegenerationBonus | undefined
      return bonus ? [[bonus.resource, bonus] as const] : []
    }),
  )
  /** Absolute-time rate overrides contributed by casts currently in progress. */
  let resourceRateWindows: Array<{
    resource: string
    from: number
    to: number
    regeneration?: number
    consumption?: number
  }> = []
  const resourceRateEffectNames = new Set(
    Object.entries(effectDefinitions)
      .filter(([, definition]) => definition.resourceRates?.length)
      .map(([name]) => name),
  )
  const costEffectNames = new Set(conditionalModifiedNames)
  for (const [name, definition] of preparedDefinitions) {
    if (
      definition.effect?.some(changesResourceCost) ||
      definition.stackEffects?.some(level => Array.isArray(level) && level.some(changesResourceCost))
    )
      costEffectNames.add(name)
  }
  let depletedRateEffects = input.checkpoints ? new Set<TrackedEffect>() : new WeakSet<TrackedEffect>()
  const activeEffectResourceRates = (time: number) => {
    if (!resourceRateEffectNames.size) return []
    const activeBuffs = prune(buffs, time)
    const activeDebuffs = prune(debuffs, time)
    const rates = []
    for (const tracked of activeBuffs.values()) {
      if (!resourceRateEffectNames.has(tracked.name)) continue
      const definition = getModifiedEffectDefinition(tracked.name, activeBuffs, activeDebuffs, [])
      for (const rate of definition.resourceRates ?? []) {
        if (
          !evaluateRequirement(
            rate.requirement,
            activeBuffs,
            activeDebuffs,
            [],
            innerWayConditions,
            weapons,
            resources,
            { ...requirementState(), currentTime: time },
          )
        )
          continue
        const source = tracked.sourceRowId
          ? (rotationRows.get(tracked.sourceRowId) ?? rows.find(row => row.id === tracked.sourceRowId))
          : undefined
        rates.push(
          Object.assign({}, rate, {
            tracked,
            definition,
            ...(rate.consumption === undefined
              ? {}
              : {
                  consumption:
                    rate.consumption * resourceCostMultiplier(rate.resource, source?.skill?.tags ?? [], time),
                }),
          }),
        )
      }
    }
    return rates
  }
  /** Resource regeneration stays at zero until this time after a direct spend. */
  let regenSuppressedUntil = new Map<string, number>()
  const resourceEventParameters = Object.fromEntries([...innerWayConditions].map(condition => [condition, true]))
  const resourceEventRules = (input.resourceEvents ?? [])
    .filter(rule => !rule.targetType || rule.targetType === resolveTargetCategory(rotation))
    .map(rule =>
      Object.assign({}, rule, {
        amount:
          typeof rule.amount === "number" ? rule.amount : resolveSwitchValue(rule.amount, resourceEventParameters),
      }),
    )
    .filter(
      (rule): rule is Omit<ResourceEventRule, "amount"> & { amount: number } =>
        typeof rule.resource === "string" &&
        typeof rule.amount === "number" &&
        Number.isFinite(rule.amount) &&
        rule.amount >= 0,
    )
  let resourceEventCooldowns = new Map<number, number>()
  const applyResourceEvent = (eventName: ResourceEventRule["event"], time: number, hpLost = 0, probability = 1) => {
    resourceEventRules.forEach((rule, ruleIndex) => {
      if (
        rule.event !== eventName ||
        (rule.blockedBy && buffs.has(rule.blockedBy)) ||
        infiniteResources.has(rule.resource) ||
        (resourceEventCooldowns.get(ruleIndex) ?? 0) > time
      )
        return
      let amount = rule.amount * probability
      if (eventName === "takeDamage") {
        if (!(typeof rule.perMaxHPRatio === "number" && rule.perMaxHPRatio > 0) || maxHP <= 0) return
        amount *= hpLost / maxHP / rule.perMaxHPRatio
      }
      if (amount <= 0) return
      const before = resources[rule.resource] ?? 0
      const after = clampResource(rule.resource, before + amount)
      resources = { ...resources, [rule.resource]: after }
      recordResourceChange(rule.resource, before, after, "regenerate")
      if (typeof rule.cooldown === "number" && rule.cooldown > 0)
        resourceEventCooldowns.set(ruleIndex, time + rule.cooldown)
    })
  }
  const resourceCostMultiplier = (resource: string, tags: string[], time: number) => {
    const activeBuffs = pruneTrackedEffects(buffs, time)
    const rules: unknown[] = [...staticResourceCostRules]
    for (const buff of activeBuffs.values()) {
      if (!costEffectNames.has(buff.name)) continue
      const definition = getModifiedEffectDefinition(buff.name, activeBuffs, debuffs, tags)
      const effects = effectsForTrackedEffect(buff.stack, definition)
      const repeats = definition.stackEffects ? 1 : Math.floor(buff.stack ?? 1)
      for (let index = 0; index < repeats; index++) rules.push(...effects)
    }
    let multiplier = 1
    let bonus = 0
    for (const candidate of rules) {
      const rule = candidate as EditableObject
      const effect = (rule.effect ?? rule) as EditableObject
      const factors = effect.resourceCostMultiplier as Record<string, number> | undefined
      const bonuses = effect.resourceCostBonus as Record<string, number> | undefined
      const factor = factors?.[resource]
      const additive = bonuses?.[resource]
      if (typeof factor !== "number" && typeof additive !== "number") continue
      if (
        !evaluateRequirement(
          rule.requirement,
          activeBuffs,
          debuffs,
          tags,
          innerWayConditions,
          weapons,
          resources,
          requirementState(),
        )
      )
        continue
      if (typeof factor === "number") multiplier += factor - 1
      if (typeof additive === "number") bonus += additive
    }
    return Math.max(0, multiplier) * Math.max(0, 1 + bonus)
  }
  const applyResourceAction = (
    originalAction: EditableObject,
    row: TimelineRow,
    tags = row.skill?.tags ?? [],
    state?: TimelineRow["actionStates"][number],
  ) => {
    const action =
      originalAction.type === "consumeResource" &&
      typeof originalAction.amount === "number" &&
      typeof originalAction.value === "string"
        ? {
            ...originalAction,
            amount:
              originalAction.amount *
              resourceCostMultiplier(
                originalAction.value,
                Array.isArray(originalAction.resourceCostTags) ? (originalAction.resourceCostTags as string[]) : tags,
                currentTimelineTime,
              ),
          }
        : originalAction
    if (
      (action.type !== "setResource" && action.type !== "addResource" && action.type !== "consumeResource") ||
      typeof action.value !== "string" ||
      !(
        (typeof action.amount === "number" && Number.isFinite(action.amount) && action.amount >= 0) ||
        (action.type === "setResource" && typeof action.fromResource === "string") ||
        (action.type === "consumeResource" && action.amount === "all")
      )
    )
      return false
    if (action.type === "consumeResource") {
      const requested = action.amount === "all" ? Math.max(0, resources[action.value] ?? 0) : Number(action.amount)
      const spent =
        action.value === "Vitality" || infiniteResources.has(action.value)
          ? requested
          : Math.min(requested, Math.max(0, resources[action.value] ?? 0))
      row.resourceConsumption = {
        ...row.resourceConsumption,
        [action.value]: (row.resourceConsumption?.[action.value] ?? 0) + spent,
      }
      let baseSpent =
        typeof originalAction.amount === "number"
          ? originalAction.amount * (requested > 0 ? spent / requested : 1)
          : spent
      // Cast costs can drain the meter without funding resource-scaled damage.
      if (originalAction.creditResourceSpend === false) baseSpent = 0
      row.baseResourceConsumption = {
        ...row.baseResourceConsumption,
        [action.value]: (row.baseResourceConsumption?.[action.value] ?? 0) + baseSpent,
      }
      // Vitality costs are accounted in full even when its finite-budget meter
      // is empty or disabled, matching the centralized consumption totals.
      if (action.value === "Vitality") {
        if (state && !rotation.infiniteVitality && typeof action.amount === "number") state.vitalityCost = spent
        onResourceSpent?.(action.value, spent)
      }
    }
    if (infiniteResources.has(action.value)) return true
    const current = resources[action.value] ?? 0
    const amount = typeof action.amount === "number" ? action.amount : 0
    let next = current
    switch (action.type) {
      case "setResource":
        next = amount
        if (typeof action.fromResource === "string") {
          const threshold = typeof action.threshold === "number" ? action.threshold : 0
          next = Math.max(0, (resources[action.fromResource] ?? 0) - threshold)
        }
        break
      case "addResource":
        next = current + amount
        break
      case "consumeResource":
        next = action.amount === "all" ? 0 : current - amount
        break
    }
    resources = { ...resources, [action.value]: clampResource(action.value, next) }
    recordResourceChange(
      action.value,
      current,
      resources[action.value],
      action.type === "consumeResource" ? "consume" : "regenerate",
    )
    // A direct spend suppresses regeneration for the configured delay. Only the
    // spend matters here: a windowed consumption rate drains on its own schedule.
    const spendDelay = resourceSpendRegenDelay[action.value]
    if (typeof spendDelay === "number" && resources[action.value] < current)
      regenSuppressedUntil.set(action.value, currentTimelineTime + spendDelay)
    if (action.type === "consumeResource" && action.value !== "Vitality" && resources[action.value] < current)
      onResourceSpent?.(action.value, current - resources[action.value])
    return true
  }
  let onResourceSpent: ((resource: string, amount: number) => void) | undefined
  // Endurance uses the ordered timeline clock, including preparation before battle.
  // Other resources use their explicit prepull rate before battle, or zero if omitted.
  let lastResourceRegenerationTime = 0
  /** Current Endurance against its own maximum, for the `endurancePercentage` requirement target. */
  const endurancePercentage = () => {
    const maximum = resourceMaximums.Endurance
    if (typeof maximum !== "number" || maximum <= 0) return undefined
    return ((resources.Endurance ?? 0) / maximum) * 100
  }
  /** Current Endurance below its maximum. Recovered Endurance counts as un-lost again. */
  const enduranceLost = () => {
    const maximum = resourceMaximums.Endurance
    if (typeof maximum !== "number" || maximum <= 0) return 0
    return Math.max(0, maximum - (resources.Endurance ?? 0))
  }
  /**
   * Register a cast's Endurance rates for the span the cast itself covers. A
   * composite skill's phases are separate sub-skills, each of which registers its
   * own span, so the window needs no authored start or end. Consumption cost
   * modifiers are snapshotted here; direct release payments resolve separately.
   */
  const registerEnduranceRates = (skill: SkillRecord | undefined, startTime: number, duration: number) => {
    const rates = skill?.endurance
    if (!rates || duration <= 0) return
    const regeneration = rates.regeneration
    const consumption = rates.consumption
    if (
      (typeof regeneration !== "number" || !Number.isFinite(regeneration)) &&
      (typeof consumption !== "number" || !Number.isFinite(consumption))
    )
      return
    resourceRateWindows.push({
      resource: "Endurance",
      from: startTime,
      to: startTime + duration,
      ...(typeof regeneration === "number" && Number.isFinite(regeneration) ? { regeneration } : {}),
      ...(typeof consumption === "number" && Number.isFinite(consumption)
        ? { consumption: consumption * resourceCostMultiplier("Endurance", skill?.tags ?? [], startTime) }
        : {}),
    })
  }
  // Cast windows precede buff rates. Consumption adds in that order and the last regeneration override wins.
  const resourceRatesAt = (name: string, time: number, rates: EffectResourceRate[]) => {
    let override: number | undefined
    let drain = 0
    for (const window of resourceRateWindows) {
      if (window.resource !== name || !(window.from <= time && time < window.to)) continue
      if (window.regeneration !== undefined) override = window.regeneration
      drain += window.consumption ?? 0
    }
    for (const rate of rates) {
      if (rate.resource !== name) continue
      if (rate.regeneration !== undefined) override = rate.regeneration
      drain += rate.consumption ?? 0
    }
    return { override, drain }
  }
  const playback = input.collectPlayback
    ? {
        frames: [] as PlaybackFrame[],
        attackTimes: [] as number[],
        paths: [] as Movement[],
        components: {} as Record<string, { skill: string; time: number }[]>,
        maximums: resourceMaximums,
        infinite: [...infiniteResources],
        skills: new Map<string, { skill: string; uses: number }>(),
      }
    : undefined
  // Retain the resolved signed path only for playback. Combat snapshots
  // intentionally report absolute separation, which loses target crossings.
  const recordPath = (time: number, path?: Movement) => {
    if (!playback) return
    if (path) playback.paths.push(path)
    else if (walking) {
      const end = Math.min(walking.until, walking.times[1])
      playback.paths.push({
        times: [time, Math.max(time, walking.times[0]), Math.max(time, end)],
        distances: [distance, distance, distanceAt(walking, end)],
      })
    } else playback.paths.push({ times: [time], distances: [distance] })
  }
  // A span begins after all events at its timestamp. Recording here also captures
  // changes to recovery rates inside waits without adding events to the queue.
  const recordFrame = (time: number) => {
    if (!playback) return
    const frame: PlaybackFrame = {
      time,
      currentWeapon,
      buffs,
      debuffs,
      resources,
      distance,
      currentHPRatio,
      targetHPRatio,
      targetQiRatio,
      rates: {},
      cooldowns: [],
      expectedDebuffStacks: expectedDebuffs.size ? expectedDebuffSnapshot(time).expectedDebuffStacks : undefined,
    }
    for (const [key, source] of playback.skills) {
      const state = skillCooldownStates[key]
      if (!state) continue
      const readyTimes =
        state.recovery === "window" ? Array<number>(state.uses).fill(state.expiresAt) : state.readyTimes
      if (readyTimes.some(t => t > time)) frame.cooldowns.push({ ...source, readyTimes })
    }
    playback.frames.push(frame)
    return frame
  }
  // Count ticks in (from, to] from absolute timeline zero, including preparation before battle.
  const enduranceTick = (time: number) => Math.floor(time * 10 + 1e-8)
  const recoveryDuration = (name: string, from: number, to: number) =>
    name === "Endurance" ? (enduranceTick(to) - enduranceTick(from)) / 10 : to - from
  const recoveryStart = (name: string, time: number) =>
    name === "Endurance" ? Math.max(time, regenSuppressedUntil.get(name) ?? time) : time
  const recoveryReadyAt = (name: string, time: number, amount: number) => {
    const delay = resourceRegenerationDelay(
      resources[name] ?? 0,
      amount,
      naturalResourceRate(name, time),
      resourceMaximums[name],
      resourceRegenerationBonuses.get(name),
    )
    if (delay <= 0) return time
    const from = recoveryStart(name, time)
    if (name !== "Endurance") return from + delay
    const ticks = Math.max(1, Math.ceil(delay * 10 - 1e-8))
    return (enduranceTick(from) + ticks) / 10
  }
  const regenerateResources = (time: number) => {
    const from = lastResourceRegenerationTime
    if (from !== Infinity && time > from) {
      const effectRates = activeEffectResourceRates(from)
      // Split the span at every window boundary so a rate change lands exactly
      // where it is authored rather than being smeared across the gap. A spend's
      // suppression deadline is an event time, so it splits too and the
      // suppression test below is exact within each piece.
      const boundaries = new Set<number>()
      if (battleStartTime > from && battleStartTime < time) boundaries.add(battleStartTime)
      for (const buff of [...buffs.values(), ...(effectRates.length ? debuffs.values() : [])]) {
        if (buff.expiresAt !== undefined && buff.expiresAt > from && buff.expiresAt < time)
          boundaries.add(buff.expiresAt)
      }
      for (const window of resourceRateWindows) {
        if (window.from > from && window.from < time) boundaries.add(window.from)
        if (window.to > from && window.to < time) boundaries.add(window.to)
      }
      for (const deadline of regenSuppressedUntil.values())
        if (deadline > from && deadline < time) boundaries.add(deadline)
      const names = new Set([
        ...Object.keys(resourceRegeneration),
        ...Object.keys(resourceRegenerationOutOfCombat),
        ...resourceRateWindows.map(window => window.resource),
        ...effectRates.map(rate => rate.resource),
      ])
      const stops = [from, ...[...boundaries].toSorted((a, b) => a - b), time]
      for (let index = 0; index < stops.length - 1; index += 1) {
        const spanStart = stops[index]
        const elapsed = stops[index + 1] - spanStart
        if (elapsed <= 0) continue
        // Requirements see the same pre-span resources for every resource in this interval.
        const spanRates = spanStart === from ? effectRates : activeEffectResourceRates(spanStart)
        const next = { ...resources }
        const frame = playback && recordFrame(spanStart)
        for (const name of names) {
          if (infiniteResources.has(name)) continue
          const { override, drain } = resourceRatesAt(name, spanStart, spanRates)
          const regenerationActive =
            name === "Endurance" ||
            (battleStartTime >= 0 && spanStart >= battleStartTime) ||
            resourceRegenerationOutOfCombat[name] !== undefined
          const rate = regenerationActive ? (override ?? naturalResourceRate(name, spanStart)) : 0
          const suppressed = (regenSuppressedUntil.get(name) ?? Number.NEGATIVE_INFINITY) > spanStart
          if (rate <= 0 && drain <= 0) continue
          if (frame)
            frame.rates[name] = {
              regeneration: suppressed ? 0 : rate,
              drain,
              bonus: resourceRegenerationBonuses.get(name),
            }
          const before = next[name] ?? 0
          const after = clampResource(
            name,
            regenerateResource(
              before,
              override === undefined && drain === 0 ? recoveryDuration(name, spanStart, stops[index + 1]) : elapsed,
              suppressed ? 0 : rate,
              drain,
              resourceMaximums[name],
              resourceRegenerationBonuses.get(name),
            ),
          )
          if (after > before) recordResourceChange(name, before, after, "regenerate")
          if (after < before) recordResourceChange(name, before, after, "consume")
          next[name] = after
        }
        resources = next
      }
    }
    lastResourceRegenerationTime = Math.max(lastResourceRegenerationTime, time)
  }
  let cooldowns: Record<string, number> = {}
  const damageListeners = innerWayRules.filter(rule => rule.listen?.event === "damage")
  let listenerCooldowns = new Map<InnerWayEffectRule, number>()
  let skillCooldownStates: Record<
    string,
    | { recovery: "window"; expiresAt: number; uses: number }
    | { recovery: "independent" | "sequential"; readyTimes: number[] }
  > = {}
  let effectTriggerCooldowns = new Map<number, number>()
  let effectTriggerCounts = new Map<number, number>()
  let effectTriggerWindows = new Map<number, number[]>()
  const buffDurationRules = setupEffects.filter(effect => typeof effect.buffDurationBonus === "number")
  const prepareTriggerActions = (value: unknown) => {
    let declared: unknown[] = []
    if (value && typeof value === "object") declared = Array.isArray(value) ? value : [value]
    return {
      count: declared.length,
      actions: declared.filter(
        (action): action is EditableObject => Boolean(action) && typeof action === "object" && !Array.isArray(action),
      ),
    }
  }
  type PreparedEffectTrigger = {
    triggerIndex: number
    trigger: EditableObject
    actions: EditableObject[]
    owner?: string
  }
  const effectTriggersByEvent = new Map<
    string,
    { permanent: PreparedEffectTrigger[]; owned: PreparedEffectTrigger[] }
  >()
  const registerEffectTrigger = (triggerIndex: number, trigger: EditableObject, owner?: string) => {
    if (typeof trigger.event !== "string") return
    let group = effectTriggersByEvent.get(trigger.event)
    if (!group) effectTriggersByEvent.set(trigger.event, (group = { permanent: [], owned: [] }))
    const entry = { triggerIndex, trigger, owner, actions: prepareTriggerActions(trigger.action).actions }
    ;(owner ? group.owned : group.permanent).push(entry)
  }
  let setupTriggerIndex = 0
  for (const rule of resourceEventRules) {
    if (rule.trigger) registerEffectTrigger(setupTriggerIndex++, rule.trigger)
  }
  setupEffects.forEach(setup => {
    const declared = Array.isArray(setup.trigger) ? setup.trigger : [setup.trigger]
    for (const candidate of declared) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue
      const trigger = candidate as EditableObject
      if (typeof trigger.event !== "string") continue
      registerEffectTrigger(setupTriggerIndex++, trigger)
    }
  })
  Object.entries(effectDefinitions).forEach(([owner, definition], index) => {
    const trigger = definition.trigger
    if (typeof trigger?.event !== "string") return
    registerEffectTrigger(setupEffects.length + setupTriggerIndex + index, trigger, owner)
  })
  const innerWayTriggersByEvent = new Map<
    string,
    Array<{ rule: InnerWayEffectRule; actions: EditableObject[]; actionCount: number; outcomes: string[] }>
  >()
  let outcomeResourceCooldowns = new Map<InnerWayEffectRule, OutcomeCooldownTracker>()
  let innerWayTriggerStates = new Map<InnerWayEffectRule, { hits: number[]; readyAt: number }>()
  innerWayRules.forEach(rule => {
    if (!rule.trigger) return
    const triggerEvent = rule.trigger.event ?? "damage"
    if (typeof triggerEvent !== "string") return
    const prepared = prepareTriggerActions(rule.trigger.action)
    if (triggerEvent === "damageOutcome") {
      const declared = Array.isArray(rule.trigger.action) ? rule.trigger.action : [rule.trigger.action]
      if (
        !declared.every(
          action => action && typeof action === "object" && (action as EditableObject).type === "addResource",
        )
      )
        return
    }
    const outcomes = (Array.isArray(rule.trigger.outcome) ? rule.trigger.outcome : [rule.trigger.outcome]).map(String)
    let entries = innerWayTriggersByEvent.get(triggerEvent)
    if (!entries) innerWayTriggersByEvent.set(triggerEvent, (entries = []))
    entries.push({ rule, actions: prepared.actions, actionCount: prepared.count, outcomes })
  })
  const skillCooldownGroups = Object.fromEntries(
    Object.entries(skills)
      .filter((entry): entry is [string, SkillRecord & { cooldownGroup: string }] => Boolean(entry[1]?.cooldownGroup))
      .map(([skillId, skill]) => [skillId, skill.cooldownGroup]),
  )
  let currentTimelineTime = 0
  /**
   * The anchor's live instant. Row construction supplies its identity directly;
   * charging and cast adjustments invalidate the cached action time by changing
   * the row's start or actions. Requirements read battleStarted instead.
   */
  let anchoredInstant: { startTime: number; actions: readonly EditableObject[]; time: number } | undefined
  const anchoredActionTime = (): number | undefined => {
    if (!hasUsableStart) return undefined
    const anchored = anchoredRow
    if (!anchored) return undefined
    if (startAction === undefined) return anchored.startTime
    const action = anchored.actions[startAction]
    if (!action) return undefined
    if (action.interrupted) return anchored.startTime
    if (anchoredInstant?.startTime !== anchored.startTime || anchoredInstant.actions !== anchored.actions)
      anchoredInstant = {
        startTime: anchored.startTime,
        actions: anchored.actions,
        time: anchored.startTime + Number(action.time ?? 0),
      }
    return anchoredInstant.time
  }
  /**
   * Whether a queued event opens the fight. The anchor names an action, but the
   * boundary is that action's resolved time: an action ordered ahead of it that
   * resolves at the same instant is in combat, including timed target effects and
   * delayed follow-ups. Readiness and cast-start events are not that instant;
   * a step-level anchor also opens on the anchored row's start event.
   */
  const opensBattleStart = (event: TimelineEvent | undefined): boolean => {
    if (!hasUsableStart || !event) return false
    if (startAction === undefined && event.kind === "start") return event.row.rotationIndex === startStepIndex
    if (event.kind !== "action") return false
    const anchoredTime = anchoredActionTime()
    return anchoredTime !== undefined && event.time >= anchoredTime
  }
  const requirementState = (): RequirementState => ({
    enemyCount: normalizeEnemyCount(rotation.enemyCount),
    distance,
    selfHPPercentage: currentHPRatio * 100,
    targetHPPercentage: targetHPRatio * 100,
    targetQiPercentage: targetQiRatio * 100,
    endurancePercentage: endurancePercentage(),
    skillCooldowns: cooldowns,
    skillCooldownGroups,
    currentTime: currentTimelineTime,
    currentMartialArt,
    currentWeapon,
    targetType: resolveTargetCategory(rotation),
    battleStarted,
    ...responseContext,
  })
  const applicationDuration = (
    duration: number | undefined,
    target: unknown,
    row: TimelineRow,
    skillTags: string[],
  ) => {
    if (duration === undefined || target === "target") return duration
    const sourceTags = row.buffSourceSkillTags ?? skillTags
    let bonus = 0
    for (const rule of buffDurationRules) {
      if (
        evaluateRequirement(
          rule.requirement,
          buffs,
          debuffs,
          sourceTags,
          innerWayConditions,
          weapons,
          resources,
          requirementState(),
        )
      )
        bonus += rule.buffDurationBonus as number
    }
    return duration * Math.max(0, 1 + bonus)
  }
  const skillCooldownKey = (skillId: string, skill = skills[skillId]) => `skill:${skill?.cooldownGroup ?? skillId}`
  const resolveActionChance = (value: unknown) => {
    if (value === undefined) return 1
    const resolved =
      typeof value === "number" ? value : resolveSwitchValue(value, { ...conditionParameters, ...requirementState() })
    if (typeof resolved !== "number" || !Number.isFinite(resolved))
      throw new Error("Action chance must resolve to a finite number.")
    return outcomeProbability(resolved)
  }
  const skillCooldownDuration = (skill: SkillRecord, modifierEffects: EditableObject[]) => {
    for (let index = modifierEffects.length - 1; index >= 0; index -= 1) {
      const override = modifierEffects[index]?.cooldown
      if (typeof override === "number") return override
    }
    return skill.cooldown
  }
  const skillCooldownUses = (skill: SkillRecord | undefined, time = currentTimelineTime) => {
    const modifiers = modifiersFor(skill, time)
    for (let index = modifiers.length - 1; index >= 0; index -= 1) {
      const uses = modifiers[index]?.cooldownUses
      if (typeof uses === "number") return Math.max(1, Math.floor(uses))
    }
    return Math.max(1, Math.floor(skill?.cooldownUses ?? 1))
  }
  const skillCooldownReadyAt = (key: string, time: number, uses: number) => {
    const state = skillCooldownStates[key]
    if (!state) return time
    switch (state.recovery) {
      case "window":
        if (compareTimelineTime(time, state.expiresAt) >= 0 || state.uses < uses) return time
        return state.expiresAt
      case "sequential":
      case "independent": {
        const pending = state.readyTimes.filter(readyAt => compareTimelineTime(readyAt, time) > 0)
        return pending.length < uses ? time : pending[0]
      }
    }
  }
  const recordSkillCooldownCast = (
    skill: string,
    key: string,
    time: number,
    duration: number,
    uses: number,
    recovery: SkillRecord["cooldownRecovery"] = "window",
  ) => {
    playback?.skills.set(key, { skill, uses })
    const state = skillCooldownStates[key]
    switch (recovery) {
      case "window":
        if (state?.recovery === "window" && compareTimelineTime(time, state.expiresAt) < 0)
          state.uses = Math.min(uses, state.uses + 1)
        else skillCooldownStates[key] = { recovery, expiresAt: time + duration, uses: 1 }
        break
      case "independent": {
        const readyTimes = state?.recovery === "independent" ? state.readyTimes : []
        skillCooldownStates[key] = {
          recovery,
          readyTimes: [...readyTimes.filter(readyAt => compareTimelineTime(readyAt, time) > 0), time + duration].sort(
            (left, right) => left - right,
          ),
        }
        break
      }
      case "sequential": {
        const pending =
          state?.recovery === "sequential"
            ? state.readyTimes.filter(readyAt => compareTimelineTime(readyAt, time) > 0)
            : []
        skillCooldownStates[key] = { recovery, readyTimes: [...pending, (pending.at(-1) ?? time) + duration] }
        break
      }
    }
    cooldowns[key] = skillCooldownReadyAt(key, time, uses)
  }
  const clearSkillCooldown = (skillId: string, time: number, charges?: number, seconds?: number) => {
    const key = skillCooldownKey(skillId)
    const state = skillCooldownStates[key]
    if (seconds !== undefined) {
      if (!Number.isFinite(seconds) || seconds < 0)
        throw new Error("Cooldown reduction seconds must be nonnegative and finite.")
      if (state) {
        switch (state.recovery) {
          case "window":
            state.expiresAt = Math.max(time, state.expiresAt - seconds)
            break
          case "independent":
            state.readyTimes = state.readyTimes.map(readyAt => Math.max(time, readyAt - seconds))
            break
          case "sequential": {
            const pending = state.readyTimes.filter(readyAt => compareTimelineTime(readyAt, time) > 0)
            const reduction = skills[skillId]?.cooldownReductionCarries
              ? seconds
              : Math.min(seconds, Math.max(0, (pending[0] ?? time) - time))
            state.readyTimes = pending.map(readyAt => Math.max(time, readyAt - reduction))
            break
          }
        }
      }
    } else if (charges === undefined) delete skillCooldownStates[key]
    else if (state) {
      const restored = Math.max(0, Math.floor(charges))
      switch (state.recovery) {
        case "window":
          state.uses = Math.max(0, state.uses - restored)
          if (state.uses === 0) delete skillCooldownStates[key]
          break
        case "independent":
          // Restore the next recovering charge; all other recovery timestamps stay intact.
          state.readyTimes = state.readyTimes.filter(readyAt => compareTimelineTime(readyAt, time) > 0).slice(restored)
          break
        case "sequential": {
          const pending = state.readyTimes.filter(readyAt => compareTimelineTime(readyAt, time) > 0)
          const removed = Math.min(restored, pending.length)
          const shift = removed > 0 ? pending[removed - 1] - time : 0
          state.readyTimes = pending.slice(removed).map(readyAt => readyAt - shift)
          break
        }
      }
    }
    const readyAt = skillCooldownReadyAt(key, time, skillCooldownUses(skills[skillId], time))
    cooldowns[key] = readyAt
    if (
      waitingCast &&
      compareTimelineTime(readyAt, waitingCast.delay.until) < 0 &&
      waitingCast.delay.reason === "cooldown" &&
      waitingCast.row.step.type === "skill" &&
      skillCooldownKey(waitingCast.row.step.skill ?? "", waitingCast.row.skill) === key
    ) {
      waitingCast.row.startTime = readyAt
      events.mutate(queued => {
        if (queued.kind === "orderedReady" && queued.row === waitingCast!.row) queued.time = readyAt
      })
      waitingCast.row.cooldownWait = readyAt - waitingCast.requestedAt
      waitingCast.delay.until = readyAt
    }
  }
  const prune = pruneTrackedEffects
  const groupSize = input.rotation.groupSize === 5 || input.rotation.groupSize === 10 ? input.rotation.groupSize : 1
  const selectPlayerRecipient = (effects: EffectState, name: string) => {
    const copies = Array.from(effects.values()).filter(
      effect => effect.name === name && effect.playerRecipientIndex !== undefined,
    )
    const occupied = new Set(copies.map(effect => effect.playerRecipientIndex))
    for (let recipientIndex = 0; recipientIndex < groupSize; recipientIndex += 1) {
      if (!occupied.has(recipientIndex)) return recipientIndex
    }
    return copies.reduce((selected, candidate) => {
      const selectedExpiry = selected.expiresAt ?? Number.POSITIVE_INFINITY
      const candidateExpiry = candidate.expiresAt ?? Number.POSITIVE_INFINITY
      if (candidateExpiry !== selectedExpiry) return candidateExpiry < selectedExpiry ? candidate : selected
      return (candidate.playerRecipientIndex ?? 0) < (selected.playerRecipientIndex ?? 0) ? candidate : selected
    }).playerRecipientIndex!
  }
  const getModifiedEffectDefinition = (
    name: string,
    currentBuffs: EffectState,
    currentDebuffs: EffectState,
    skillTags: string[],
  ) => {
    if (!conditionalModifiedNames.has(name)) return preparedDefinitions.get(name) ?? {}
    let definition = { ...effectDefinitions[name] }
    for (const modifier of modifiersByTarget.get(name)!) {
      if (
        requirementIsUnconditional(modifier.requirement) ||
        evaluateRequirement(
          modifier.requirement,
          currentBuffs,
          currentDebuffs,
          skillTags,
          innerWayConditions,
          weapons,
          resources,
          requirementState(),
        )
      )
        definition = mergeEffectDefinition(definition, modifier.modify)
    }
    return definition
  }
  let nextDerivedOrder = rotation.steps.length * 1000 + 1
  type ActivePeriodicEffect = {
    expected?: ExpectedPeriodicTracker
    definition: EffectDefinition
    appliedAt: number
    expiresAt: number
    sourceRowId: string
    playerRecipientIndex?: number
    rows: TimelineRow[]
    schedulerRow?: TimelineRow
    pendingTick?: TimelineEvent
    pendingExpiration?: TimelineEvent
    expirationAfter?: number
    pendingTickSchedule?: {
      sortOrder: number[]
      sourceOrder: number
      enduranceLost: number
      pendingEvents: TimelineEvent[]
    }
  }
  let activePeriodicEffects: Record<string, ActivePeriodicEffect> = {}
  type ExpectedDebuffState = {
    tracker: ExpectedPeriodicTracker
    definition: EffectDefinition
    linkedDot?: string
    coverageTime: number
    maxStackSeconds: number
    globalFallback?: TrackedEffect
  }
  let expectedDebuffs = new Map<string, ExpectedDebuffState>()
  const expectedMaxStackDuration = (state: ExpectedDebuffState, start: number, end: number) => {
    const maxStack = state.definition.maxStack ?? 1
    return state.globalFallback
      ? Math.max(0, end - start) - state.tracker.stackDuration(start, end, 1, maxStack - 1)
      : state.tracker.stackDuration(start, end, maxStack)
  }
  const expectedDebuffSnapshot = (time: number, dot?: string) => {
    const expectedEffects: ExpectedEffectDistribution[] = []
    const expectedDebuffStacks: Record<string, number> = {}
    const expectedFallbackDebuffs: string[] = []
    for (const [name, { tracker, definition, linkedDot }] of expectedDebuffs) {
      const active = debuffs.get(name)
      const fallback = active?.isGlobalFallback ? active : undefined
      if (active?.persistent && !fallback) continue
      const probabilities =
        dot && dot === linkedDot ? tracker.tickStackProbabilities(time) : tracker.stackProbabilities(time)
      if (fallback && (probabilities.get(0) ?? 0) >= 1) continue
      const distribution = [...probabilities].flatMap(([stack, probability]) => {
        if (probability <= 0) return []
        const lowerStack = Math.floor(stack)
        const fraction = stack - lowerStack
        const outcomes =
          fraction === 0
            ? [[stack, probability]]
            : [
                [lowerStack, probability * (1 - fraction)],
                [lowerStack + 1, probability * fraction],
              ]
        return outcomes.map(([resolvedStack, weight]) => ({
          probability: weight,
          effects: (resolvedStack === 0
            ? (fallback?.appliedEffectRules ?? (fallback ? effectsForTrackedEffect(fallback.stack, definition) : []))
            : effectsForTrackedEffect(resolvedStack, definition)
          ).map(rule => (rule as { effect: EditableObject }).effect),
        }))
      })
      if (distribution.length) {
        expectedEffects.push(distribution)
        if (fallback) expectedFallbackDebuffs.push(name)
      }
      if (keepHistory && definition.showCoverage)
        expectedDebuffStacks[name] = [...tracker.stackProbabilities(time)].reduce(
          (total, [stack, probability]) =>
            total + probability * (stack + Math.max(0, 1 - stack) * (fallback?.stack ?? 0)),
          0,
        )
    }
    return {
      expectedEffects,
      expectedDebuffStacks,
      ...(expectedFallbackDebuffs.length ? { expectedFallbackDebuffs } : {}),
    }
  }

  let expirationScheduleIds = new Map<string, number>()
  let procOccurrences = new Map<string, number>()
  const periodicEffectKey = (target: "self" | "target" | "player", name: string, playerRecipientIndex?: number) =>
    target === "player" ? `${target}:${name}:${playerRecipientIndex ?? 0}` : `${target}:${name}`
  const removePendingPeriodicRows = (
    activeEffect: ActivePeriodicEffect,
    afterTime: number,
    includeRowsAtTime = false,
  ) => {
    const pendingRows = new Set(
      activeEffect.rows.filter(
        row =>
          (row.startTime > afterTime + 1e-6 || (includeRowsAtTime && Math.abs(row.startTime - afterTime) <= 1e-6)) &&
          Object.keys(row.actionStates).length === 0,
      ),
    )
    events.remove(
      event =>
        event.periodicWakeup?.active === activeEffect &&
        (!activeEffect.pendingTickSchedule || pendingRows.has(event.row)),
    )
    if (activeEffect.pendingTickSchedule?.pendingEvents.some(event => pendingRows.has(event.row)))
      activeEffect.pendingTickSchedule.pendingEvents = []
    if (pendingRows.size === 0) return
    activeEffect.rows = activeEffect.rows.filter(row => !pendingRows.has(row))
    for (let index = rows.length - 1; index >= 0; index -= 1) if (pendingRows.has(rows[index])) rows.splice(index, 1)
    events.remove(event => pendingRows.has(event.row))
  }
  const schedulePeriodicActions = (
    name: string,
    activeEffect: ActivePeriodicEffect,
    afterTime: number,
    causalSortOrder: number[],
    sourceOrder: number,
    includeCurrentTime = false,
    resolvedTicks?: Array<ReturnType<ExpectedPeriodicTracker["tickAt"]>>,
    retainScheduledRows = false,
  ) => {
    if (activeEffect.expected && !resolvedTicks) {
      scheduleExpectedTick(name, activeEffect, afterTime, causalSortOrder, includeCurrentTime)
      return
    }
    const periodic = activeEffect.definition.periodic
    const interval = typeof periodic?.interval === "number" && periodic.interval > 0 ? periodic.interval : undefined
    let firstTick = typeof periodic?.firstTick === "number" && periodic.firstTick >= 0 ? periodic.firstTick : interval
    const baseActions = Array.isArray(periodic?.action) ? (periodic.action as EditableObject[]) : []
    if (!interval || firstTick === undefined || baseActions.length === 0) return
    if (periodic?.expectedTickAlignment === "battle" && !procRoll) {
      if (battleStartTime < 0) return
      firstTick = nextBattlePeriodicTick(activeEffect.appliedAt, interval, battleStartTime) - activeEffect.appliedAt
    }
    const isDot = Boolean(dots[name])
    const rowSkill = (dots[name] ?? effectDefinitions[name]) as SkillRecord | undefined
    // Long-lived resource buffs restart on refresh. Queue only the next tick, as for DOTs.
    const indefinite = !Number.isFinite(activeEffect.expiresAt)
    const singleTick =
      isDot || (periodic?.resetOnRefresh === true && baseActions.every(action => action.type === "addResource"))
    const incremental = singleTick || indefinite
    if (singleTick && !activeEffect.expected)
      activeEffect.pendingTickSchedule ??= {
        sortOrder: causalSortOrder,
        sourceOrder,
        enduranceLost: enduranceLost(),
        pendingEvents: [],
      }
    const nextTickIndex = Math.max(0, Math.ceil((afterTime - activeEffect.appliedAt - firstTick - 1e-6) / interval))
    let nextTickTime = activeEffect.appliedAt + firstTick + nextTickIndex * interval
    if (!includeCurrentTime && nextTickTime <= afterTime + 1e-6) nextTickTime += interval
    const firstScheduledIndex = Math.max(0, Math.round((nextTickTime - activeEffect.appliedAt - firstTick) / interval))
    const retainedRows = retainScheduledRows
      ? new Map(activeEffect.rows.filter(row => row.startTime > afterTime + 1e-6).map(row => [row.startTime, row]))
      : undefined
    const retainedOrders = new Map<TimelineRow, number[]>()
    // Indefinite schedules keep one successor wakeup. Retaining its row must
    // replace that wakeup rather than enqueue a second successor chain.
    if (retainScheduledRows && indefinite) events.remove(event => event.periodicWakeup?.active === activeEffect)
    const queueWakeup = (row: TimelineRow, tickTime: number, sortOrder: number[]) => {
      if (indefinite)
        events.push({
          time: tickTime + interval,
          sortOrder: [...sortOrder, 2],
          kind: "periodicTick",
          row,
          periodicWakeup: { name, active: activeEffect },
        })
    }
    const scheduledTicks =
      resolvedTicks ??
      (incremental
        ? [{ time: nextTickTime, probability: undefined, sources: undefined }]
        : Array.from(
            {
              length: Math.max(
                0,
                Math.floor((activeEffect.expiresAt - activeEffect.appliedAt - firstTick + 1e-6) / interval) -
                  firstScheduledIndex +
                  1,
              ),
            },
            (_, index) => ({
              time: activeEffect.appliedAt + firstTick + (firstScheduledIndex + index) * interval,
              probability: undefined,
              sources: undefined,
            }),
          ))
    for (const [tickIndex, tick] of scheduledTicks.entries()) {
      const tickTime = tick.time
      if (!resolvedTicks && tickTime > activeEffect.expiresAt + 1e-6) continue
      if (periodic?.tickOnExpire === false && tickTime >= activeEffect.expiresAt - 1e-6) continue
      if (tickTime < afterTime - 1e-6 || (!includeCurrentTime && Math.abs(tickTime - afterTime) <= 1e-6)) continue
      const derivedId = nextDerivedOrder++
      const derivedSortOrder = [...causalSortOrder, derivedId]
      const ordinal = Math.max(0, Math.round((tickTime - activeEffect.appliedAt - firstTick) / interval))
      const order = sourceOrder + 10 + (resolvedTicks || indefinite ? tickIndex : ordinal) / 1000
      const retained = retainedRows?.get(tickTime)
      if (retained) {
        retained.sourceRowId = activeEffect.sourceRowId
        retained.order = order
        retained.enduranceLost = enduranceLost()
        retainedOrders.set(retained, derivedSortOrder)
        queueWakeup(retained, tickTime, derivedSortOrder)
        continue
      }
      const actions = baseActions.map(action =>
        Object.assign(
          {},
          action,
          typeof action.amount === "number" && typeof action.amountPerTick === "number"
            ? { amount: action.amount + ordinal * action.amountPerTick }
            : {},
          { time: 0 },
          tick.probability !== undefined ? { damageScale: tick.probability, hitProbability: tick.probability } : {},
        ),
      )
      const row: TimelineRow = {
        id: `${isDot ? "dot" : "periodic"}-${derivedId}`,
        kind: isDot ? "dot" : "periodic",
        sourceRowId: activeEffect.sourceRowId,
        ...(tick.sources
          ? {
              sourceDamageWeights: Object.fromEntries(
                Object.entries(tick.sources).map(([source, weight]) => [source, weight / tick.probability!]),
              ),
            }
          : {}),
        ...(activeEffect.playerRecipientIndex !== undefined
          ? { playerRecipientIndex: activeEffect.playerRecipientIndex }
          : {}),
        order,
        step: { type: "skill", skill: name },
        startTime: tickTime,
        distance,
        currentHP,
        currentHPRatio,
        targetHPRatio,
        targetQiRatio,
        resources: { ...resources },
        enduranceLost: activeEffect.pendingTickSchedule?.enduranceLost ?? enduranceLost(),
        currentMartialArt,
        currentWeapon,
        effectiveCastTime: 0,
        skill: rowSkill,
        actions,
        buffs: effectState(),
        debuffs: effectState(),
        modifierEffects: [],
        actionStates: {},
      }
      if (!activeEffect.pendingTickSchedule) queueWakeup(row, tickTime, derivedSortOrder)
      activeEffect.rows.push(row)
      rows.push(row)
      const tickEvents: TimelineEvent[] = [
        { time: tickTime, sortOrder: [...derivedSortOrder, 0], kind: "start", row },
        ...actions.map((_action, actionIndex): TimelineEvent => ({
          time: tickTime,
          sortOrder: [...derivedSortOrder, 1, actionIndex],
          kind: "action",
          row,
          actionIndex,
        })),
      ]
      if (activeEffect.pendingTickSchedule) {
        // Run after this tick's actions and their causal follow-ups. Only then
        // can the next tick be scheduled against the resulting effect lifetime.
        tickEvents.push({
          time: tickTime,
          sortOrder: [...derivedSortOrder, 2],
          kind: "periodicTick",
          row,
          periodicWakeup: { name, active: activeEffect },
        })
        activeEffect.pendingTickSchedule.pendingEvents = tickEvents
      }
      events.push(...tickEvents)
    }
    if (retainedOrders.size)
      events.mutate(event => {
        const sortOrder = retainedOrders.get(event.row)
        if (!sortOrder) return
        switch (event.kind) {
          case "start":
            event.sortOrder = [...sortOrder, 0]
            break
          case "action":
            event.sortOrder = [...sortOrder, 1, event.actionIndex!]
            break
          case "periodicTick":
            event.sortOrder = [...sortOrder, 2]
            break
        }
      })
  }
  const scheduleExpectedTick = (
    name: string,
    active: ActivePeriodicEffect,
    afterTime: number,
    sortOrder: number[],
    includeCurrentTime = false,
  ) => {
    const time = active.expected!.nextTick(afterTime, includeCurrentTime)
    if (time === undefined) return
    if (active.pendingTick) {
      events.mutate(queued => {
        if (queued !== active.pendingTick) return
        queued.time = time
        queued.sortOrder = [...sortOrder, nextDerivedOrder++]
      })
      return
    }
    const wakeup: TimelineEvent = {
      time,
      sortOrder: [...sortOrder, nextDerivedOrder++],
      kind: "expectedTick",
      row: active.schedulerRow!,
      expectedWakeup: { name, active },
    }
    active.pendingTick = wakeup
    events.push(wakeup)
  }
  const scheduleExpectedExpiration = (name: string, active: ActivePeriodicEffect, sortOrder: number[]) => {
    const hasExpirationActions = active.definition.action?.some(
      action => action && typeof action === "object" && (action as EditableObject).time === "expire",
    )
    if (!hasExpirationActions) return
    const time = active.expected!.nextExpiration(active.expirationAfter)
    if (time === undefined) {
      if (active.pendingExpiration) events.remove(event => event === active.pendingExpiration)
      active.pendingExpiration = undefined
      return
    }
    if (active.pendingExpiration) {
      if (active.pendingExpiration.time !== time)
        events.mutate(event => {
          if (event === active.pendingExpiration) event.time = time
        })
      return
    }
    const wakeup: TimelineEvent = {
      time,
      kind: "expectedExpire",
      row: active.schedulerRow!,
      sortOrder: [-1, ...sortOrder, nextDerivedOrder++],
      expectedWakeup: { name, active },
    }
    active.pendingExpiration = wakeup
    events.push(wakeup)
  }
  const mergeTinyExpectedStates = (name: string, active: ActivePeriodicEffect, time: number, sortOrder: number[]) => {
    if (input.expectedPeriodicStateMerging !== false && active.expected?.mergeTinyExpirations(time))
      scheduleExpectedTick(name, active, time, sortOrder, true)
    scheduleExpectedExpiration(name, active, sortOrder)
  }
  const transferAndReschedulePeriodicEffect = (
    name: string,
    target: "self" | "target" | "player",
    definition: EffectDefinition,
    expiresAt: number,
    eventTime: number,
    sourceRowId: string,
    causalSortOrder: number[],
    sourceOrder: number,
    resetCadence = false,
    playerRecipientIndex?: number,
  ) => {
    const activeEffect = activePeriodicEffects[periodicEffectKey(target, name, playerRecipientIndex)]
    if (!activeEffect) return
    const samePeriodic =
      activeEffect.definition.periodic === definition.periodic ||
      JSON.stringify(activeEffect.definition.periodic) === JSON.stringify(definition.periodic)
    const retainScheduledRows =
      !resetCadence && samePeriodic && Number.isFinite(activeEffect.expiresAt) === Number.isFinite(expiresAt)
    if (!retainScheduledRows) {
      // A resource refresh replaces any callback that has not run yet, even at the same deadline.
      removePendingPeriodicRows(
        activeEffect,
        eventTime,
        resetCadence && !!activeEffect.pendingTickSchedule && !dots[name],
      )
      if (activeEffect.pendingTickSchedule) {
        events.remove(event => event.periodicWakeup?.active === activeEffect)
        activeEffect.pendingTickSchedule.pendingEvents = []
      }
    } else if (expiresAt < activeEffect.expiresAt)
      removePendingPeriodicRows(activeEffect, expiresAt, definition.periodic?.tickOnExpire === false)
    activeEffect.definition = definition
    activeEffect.expiresAt = expiresAt
    activeEffect.sourceRowId = sourceRowId
    if (resetCadence) activeEffect.appliedAt = eventTime
    const pendingTickSchedule = activeEffect.pendingTickSchedule
    if (pendingTickSchedule) {
      pendingTickSchedule.sortOrder = causalSortOrder
      pendingTickSchedule.sourceOrder = sourceOrder
      pendingTickSchedule.enduranceLost = enduranceLost()
      const pending = pendingTickSchedule.pendingEvents[0]?.row
      if (pending) {
        // A refresh at the tick boundary affects subsequent ticks, matching
        // the existing strict-future ownership rule.
        if (pending.startTime > eventTime + 1e-6) {
          const periodic = definition.periodic!
          const interval = periodic.interval!
          const ordinal = Math.max(
            0,
            Math.round((pending.startTime - activeEffect.appliedAt - (periodic.firstTick ?? interval)) / interval),
          )
          pending.sourceRowId = sourceRowId
          pending.order = sourceOrder + 10 + (Number.isFinite(expiresAt) ? ordinal / 1000 : 0)
          pending.enduranceLost = pendingTickSchedule.enduranceLost
          const sortOrder = [...causalSortOrder, nextDerivedOrder++]
          events.update(pendingTickSchedule.pendingEvents, event => {
            switch (event.kind) {
              case "start":
                event.sortOrder = [...sortOrder, 0]
                break
              case "action":
                event.sortOrder = [...sortOrder, 1, event.actionIndex!]
                break
              case "periodicTick":
                event.sortOrder = [...sortOrder, 2]
                break
            }
          })
        }
        return
      }
    }
    schedulePeriodicActions(
      name,
      activeEffect,
      eventTime,
      causalSortOrder,
      sourceOrder,
      resetCadence,
      undefined,
      retainScheduledRows,
    )
  }
  const enqueueEffectActions = (
    name: string,
    definition: EffectDefinition,
    eventTime: number,
    sourceRowId: string,
    causalSortOrder: number[],
    sourceOrder: number,
    target: "self" | "target" | "player",
    expiresAt?: number,
    expectedProbability?: number,
    publishRow = true,
  ) => {
    const actions = Array.isArray(definition.action) ? (definition.action as EditableObject[]) : []
    if (actions.length === 0) return
    const derivedId = nextDerivedOrder++
    if (expectedProbability === undefined && actions.some(action => action.time === "expire"))
      expirationScheduleIds.set(periodicEffectKey(target, name), derivedId)
    const derivedSortOrder = [...causalSortOrder, derivedId]
    const row: TimelineRow = {
      id: `effect-${derivedId}`,
      kind: "periodic",
      ...(expectedProbability !== undefined
        ? { expectedExpiration: { effect: name, source: sourceRowId, time: expiresAt! } }
        : {}),
      sourceRowId,
      order: sourceOrder + 10,
      step: { type: "skill", skill: name },
      startTime: eventTime,
      distance,
      currentHP,
      currentHPRatio,
      targetHPRatio,
      targetQiRatio,
      resources: { ...resources },
      enduranceLost: enduranceLost(),
      currentMartialArt,
      currentWeapon,
      effectiveCastTime: 0,
      skill: definition,
      actions: actions.map(action =>
        Object.assign(
          {},
          action,
          expectedProbability !== undefined ? { hitProbability: expectedProbability } : {},
          action.time === "expire" && expiresAt !== undefined ? { time: expiresAt - eventTime } : {},
          action.type === "resolveRecording"
            ? { recordingId: recordings.get(periodicEffectKey(target, name))?.id }
            : {},
        ),
      ),
      buffs: effectState(),
      debuffs: effectState(),
      modifierEffects: [],
      actionStates: {},
    }
    if (publishRow) rows.push(row)
    events.push({
      time: eventTime,
      sortOrder: [...(expectedProbability !== undefined ? [-1] : []), ...derivedSortOrder, 0],
      kind: "start",
      row,
    })
    row.actions.forEach((action, actionIndex) => {
      const definitionAction = actions[actionIndex]
      if (definitionAction.time === "expire" && expiresAt === undefined) return
      // Refill Qi before same-time expiration hits can break the empty meter again.
      const expirationOrder = definitionAction.type === "setQi" ? -2 : -1
      events.push({
        time:
          definitionAction.time === "expire"
            ? expiresAt!
            : eventTime + (typeof action.time === "number" ? action.time : 0),
        sortOrder: [
          ...(definitionAction.time === "expire" ? [expirationOrder] : []),
          ...derivedSortOrder,
          1,
          actionIndex,
        ],
        kind: "action",
        row,
        actionIndex,
        ...(definitionAction.time === "expire" && expectedProbability === undefined
          ? { expiresEffect: { target, name, expiresAt: expiresAt!, scheduleId: derivedId } }
          : {}),
      })
    })
    return row
  }
  let processedEvents = 0
  let validatedExpirationSchedules = new Set<number>()
  let startResolvedActionValues = new Map<string, unknown>()
  let startResolvedActionRequirements = new Map<string, boolean>()
  let queuedTriggerKeys = new Set<string>()
  const actionResolutionKey = (row: TimelineRow, actionIndex: number) => `${row.id}:${actionIndex}`
  const resolveStartBoundActionValues = (row: TimelineRow, actionIndexes: number[]) => {
    actionIndexes.forEach(actionIndex => {
      const action = row.actions[actionIndex]
      const requirementObject =
        action?.requirement && typeof action.requirement === "object" && !Array.isArray(action.requirement)
          ? (action.requirement as EditableObject)
          : undefined
      if (requirementObject?.resolveAt === "skillStart" && Array.isArray(requirementObject.operand))
        startResolvedActionRequirements.set(
          actionResolutionKey(row, actionIndex),
          evaluateRequirement(
            requirementObject.operand,
            buffs,
            debuffs,
            row.actionSkillTags?.[actionIndex] ?? row.skill?.tags ?? [],
            innerWayConditions,
            weapons,
            resources,
            requirementState(),
          ),
        )
      const valueObject =
        action?.value && typeof action.value === "object" && !Array.isArray(action.value)
          ? (action.value as EditableObject)
          : undefined
      if (valueObject?.function === "switch" && valueObject.resolveAt === "skillStart") {
        const resolvedValue = resolveSwitchValue(valueObject, requirementState())
        startResolvedActionValues.set(actionResolutionKey(row, actionIndex), resolvedValue)
        row.actions[actionIndex] = { ...action, value: resolvedValue }
        return
      }
      if (valueObject?.operator !== "first" || valueObject.resolveAt !== "skillStart") return
      const targetEffects = action.target === "target" ? debuffs : buffs
      const resolvedValue = Array.isArray(valueObject.operand)
        ? valueObject.operand.find(candidate => typeof candidate === "string" && targetEffects.has(candidate))
        : undefined
      startResolvedActionValues.set(actionResolutionKey(row, actionIndex), resolvedValue)
    })
  }
  const syncDirectAttachments = (row: TimelineRow) => {
    ;(directAttachments.get(row.id) ?? []).forEach(attachment => {
      if (attachment.target.action !== "start" && (row.skipped || row.actions[attachment.target.action]?.interrupted)) {
        attachment.eventRow.skipped = true
        events.remove(queued => queued.row === attachment.eventRow)
        return
      }
      const targetTime =
        attachment.target.action === "start"
          ? (silentChargeStarts.get(row) ?? row.startTime)
          : row.startTime + Number(row.actions[attachment.target.action]?.time ?? 0)
      attachment.eventRow.startTime = targetTime
      events.mutate(queued => {
        if (queued.row !== attachment.eventRow) return
        queued.time =
          targetTime +
          (queued.kind === "action" ? Number(attachment.eventRow.actions[queued.actionIndex ?? -1]?.time ?? 0) : 0)
      })
    })
  }
  const timingValue = (value: unknown, actionTime: number, fallback: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? value
      : (resolveSegmentValue(value, { actionTime }) ?? fallback)
  const castOffset = (modifiers: EditableObject[], time: number) =>
    modifiers.reduce((total, effect) => total + timingValue(effect.castTimeModifier, time, 0), 0)
  const castTimingAdjuster = (modifiers: EditableObject[]) => {
    return (time: number) => {
      const modifier = castOffset(modifiers, time)
      const multiplier = modifiers.reduce((total, effect) => total * timingValue(effect.castTimeMultiplier, time, 1), 1)
      return Math.max(0, time + modifier) * multiplier
    }
  }
  const editorInterruptPoints = input.collectInterruptTimes
    ? new Map<string, readonly SkillInterruptPoint[]>()
    : undefined
  const combos =
    input.collectInterruptTimes ||
    input.rotation.steps.some(step => step.type === "skill" && step.skill && hasComboRule(step.skill))
      ? createRotationCombos(input.skills)
      : undefined
  const comboId = (row: TimelineRow) => {
    const resolved = row.step.skill
    if (!resolved || hasComboRule(resolved)) return resolved
    const authored = input.rotation.steps[row.rotationIndex ?? -1]
    return authored?.type === "skill" ? migrateSkillTiming(authored, input.skills).skill : resolved
  }
  const requirementsAt = (time: number) => {
    const activeBuffs = prune(buffs, time)
    const activeDebuffs = prune(debuffs, time)
    const state = { ...requirementState(), currentTime: time }
    return (requirement: unknown) =>
      evaluateRequirement(requirement, activeBuffs, activeDebuffs, [], innerWayConditions, weapons, resources, state)
  }
  // Contact decides the outcome, but only a completed cast can report a miss.
  let landedComboHit: TimelineRow | undefined
  const grantComboEvent = (id: string, time: number, phase: "hit" | "miss" | "end", missed = phase === "miss") => {
    combos?.grant(
      id,
      time,
      () => time,
      offset => offset,
      requirementsAt(time),
      missed,
      phase,
    )
  }
  const recordInterruptTimes = (
    row: TimelineRow,
    activeSkill: SkillRecord | undefined,
    adjust: (time: number) => number,
    segmentIndex = -1,
    offset = 0,
    usingFallback = false,
  ) => {
    if (!editorInterruptPoints || row.kind !== "rotation" || row.step.type !== "skill" || !activeSkill) return
    const authoredStep = input.rotation.steps[row.rotationIndex ?? -1]
    if (authoredStep?.type !== "skill" || !authoredStep.skill) return
    const sourceId = input.skills[authoredStep.skill]
      ? authoredStep.skill
      : migrateSkillTiming(authoredStep, input.skills).skill
    if (!sourceId) return
    const source = input.skills[sourceId]
    if (!source) return
    let points = editorInterruptPoints.get(sourceId)
    if (!points) {
      points = skillInterruptPoints(source, sourceId, input.skills)
      editorInterruptPoints.set(sourceId, points)
    }
    if (!points.length) return

    const standalone = segmentIndex === -1 && !row.skill?.subAction?.length
    const sameCast = row.step.skill === sourceId
    // Direct variants with the same timing rules can share start-locked markers even if they truncate the actions.
    const sharedDirectTiming =
      standalone &&
      !source.subAction?.length &&
      source.modifier === activeSkill.modifier &&
      skillPing(source) === skillPing(activeSkill)
    const state = requirementState()
    const inputOffset = skillPing(row.skill) + offset
    for (const point of points) {
      const activeRoute = point.route?.legacySkillId === row.step.skill && point.route !== undefined
      if ((!sameCast && !activeRoute && !sharedDirectTiming) || (point.routeEvent && !activeRoute)) continue
      const endpointSegment = point.routeEvent?.segment ?? point.segment ?? -1
      const matchesSegment = point.alternativeSegments?.includes(segmentIndex) ?? endpointSegment === segmentIndex
      if (!matchesSegment && !(standalone && activeRoute)) continue

      let time: number
      if (standalone && activeRoute) {
        time = row.effectiveCastTime
      } else if (point.routeEvent) {
        const action = activeSkill.action?.[point.routeEvent.action] as EditableObject | undefined
        time = adjust(resolveActionTime(action?.time, state, Number.NaN))
      } else {
        const eventSkill = sharedDirectTiming ? source : activeSkill
        const local = resolveInterruptEventTime(point, eventSkill, state, usingFallback)
        time = adjust(activeSkill.movement && movement?.contact?.marker === local ? movement.contact.time : local)
      }
      if (!Number.isFinite(time)) continue
      ;(row.interruptTimes ??= new Map()).set(skillInterruptKey(point), inputOffset + time)
    }
  }
  const applyCastTimingModifiers = (row: TimelineRow, baseCastTime: number) => {
    const adjust = castTimingAdjuster(row.modifierEffects)
    const point = skillInterruptPoint(row.step, row.skill, skills)
    const interrupt = point && { ...point, time: resolveInterruptEventTime(point, row.skill, requirementState()) }
    row.effectiveCastTime = adjust(baseCastTime)
    if (row.kind === "rotation" && row.skill?.movement) {
      const walk = startWalk(row, row.skill, row.startTime, baseCastTime, time => time)
      walking = undefined
      movement = planSkillMovement(
        row.skill.movement,
        skills,
        distance,
        targetRadius,
        row.actions,
        baseCastTime,
        row.startTime,
        adjust,
        TIMELINE_TIME_EPSILON,
        buffs,
        walk,
        evaluateDistance,
      )
      // A resolved route can already be a standalone cast ending at the hit.
      if (movement?.contact && movement.contact.marker === (interrupt?.time ?? baseCastTime)) {
        if (interrupt) interrupt.time = movement.contact.time
        row.effectiveCastTime = adjust(movement.contact.time)
      }
    }
    row.actions = row.actions.map((action, actionIndex) => {
      const originalTime = resolveActionTime(action.time, requirementState(), Number.NaN)
      const time = interrupt ? interruptedActionTime(originalTime, actionIndex, interrupt) : originalTime
      if (time === undefined) return interruptedAction(action, row.effectiveCastTime)
      return Object.assign({}, action, Number.isFinite(time) ? { time: adjust(time) } : {})
    })
    if (row.kind === "rotation" && row.step.type === "skill") {
      const recoveryTime = resolveActionTime(row.skill?.defaultInterruptTime ?? row.skill?.castTime, requirementState())
      row.defaultInterruptTime = adjust(recoveryTime)
      if (interrupt && row.skill?.interruptPriority?.windows?.some(window => window.shiftEndWithRecovery))
        row.recoveryRelativeInterruptTime =
          interrupt.time +
          castOffset(row.modifierEffects, interrupt.time) -
          castOffset(row.modifierEffects, recoveryTime)
      if (!interrupt && row.step.duration === undefined && !timingRoutes.has(row.step.skill ?? ""))
        row.effectiveCastTime = fullCastEnd(Math.max(row.effectiveCastTime, row.defaultInterruptTime), row.actions)
    }
    recordInterruptTimes(row, row.skill, adjust)
    if (interrupt)
      events.remove(queued => queued.row === row && Boolean(row.actions[queued.actionIndex ?? -1]?.interrupted))
    events.mutate(queued => {
      if (queued.row !== row) return
      if (queued.kind === "action" || queued.kind === "ringLaunch")
        queued.time =
          queued.expiresEffect?.expiresAt ??
          row.startTime +
            (typeof row.actions[queued.actionIndex ?? -1]?.time === "number"
              ? (row.actions[queued.actionIndex ?? -1].time as number)
              : 0)
      if (queued.kind === "queueTrigger") {
        const queueTime = row.actions[queued.actionIndex ?? -1]?.queueTime
        if (typeof queueTime === "number" && Number.isFinite(queueTime)) queued.time = row.startTime + adjust(queueTime)
      }
    })
    syncDirectAttachments(row)
    if (!row.skill?.movement) startWalk(row, row.skill, row.startTime, row.effectiveCastTime, adjust)
    if (playback && row.kind === "rotation" && isSequentialStep(row.step))
      recordPath(row.startTime, row.skill?.movement ? movement : undefined)
  }

  const modifiersFor = (skill: SkillRecord | undefined, time = currentTimelineTime) => {
    const activeBuffs = prune(buffs, time)
    const activeDebuffs = prune(debuffs, time)
    return Array.isArray(skill?.modifier)
      ? (skill.modifier as EditableObject[])
          .filter(item =>
            evaluateRequirement(
              item.requirement,
              activeBuffs,
              activeDebuffs,
              skill.tags ?? [],
              innerWayConditions,
              weapons,
              resources,
              { ...requirementState(), currentTime: time },
            ),
          )
          .map(item =>
            item.effect && typeof item.effect === "object" && !Array.isArray(item.effect)
              ? resolveCastModifierEffect(item.effect as EditableObject, activeBuffs, activeDebuffs)
              : {},
          )
      : []
  }
  const finishOrderedWait = (time: number) => {
    if (!waitingCast) return
    waitingCast.delay.until = time
    if (waitingCast.delay.reason === "cooldown") waitingCast.row.cooldownWait = time - waitingCast.requestedAt
    waitingCast = undefined
  }
  const waitForOrdered = (event: TimelineEvent, until: number, reason: AutomaticWait["reason"]) => {
    const row = event.row
    if (waitingCast && waitingCast.delay.reason !== reason) finishOrderedWait(event.time)
    if (!waitingCast) {
      const delay: AutomaticWait = {
        reason,
        until,
        row: {
          id: reason + "-" + row.id + "-" + automaticDelayRows.length,
          kind: "rotation",
          order: row.order,
          step: { type: "event", event: "Delay", duration: 0, automatic: reason },
          startTime: event.time,
          effectiveCastTime: 0,
          skill: { name: "Action: Delay", castTime: 0, action: [], tags: ["Event"] },
          actions: [],
          actionStates: {},
          modifierEffects: [],
          distance,
          currentHP,
          currentHPRatio,
          targetHPRatio,
          targetQiRatio,
          resources: { ...resources },
          enduranceLost: enduranceLost(),
          currentMartialArt,
          currentWeapon,
          buffs,
          debuffs,
          unconditionalDamageEffects: { ...unconditionalDamageEffects },
        },
      }
      automaticDelayRows.push(delay)
      waitingCast = { row, requestedAt: event.time, delay }
    }
    waitingCast.delay.until = until
    if (reason === "cooldown") row.cooldownWait = until - waitingCast.requestedAt
    row.startTime = until
    events.push({ ...event, time: until })
  }
  // Between queued events only passive resources and natural effect expiry can
  // change release readiness. Discrete gains/resets resolve in the live loop
  // while the silent charge's release and successor remain suspended.
  const nextRequirementTime = (segment: ExpandedSkillSegment, time: number, earliest: number) => {
    const candidates = [Math.max(time, earliest)]
    const collectThresholds = (value: unknown) => {
      if (Array.isArray(value)) {
        value.forEach(collectThresholds)
        return
      }
      if (!value || typeof value !== "object") return
      const item = value as EditableObject
      if (Array.isArray(item.operand)) collectThresholds(item.operand)
      if (item.target !== "resource" || typeof item.value !== "string" || typeof item.amount !== "number") return
      const rate = item.value === "Endurance" || battleStarted ? (resourceRegeneration[item.value] ?? 0) : 0
      if (rate > 0 && !infiniteResources.has(item.value))
        candidates.push(
          Math.max(time, earliest, recoveryReadyAt(item.value, lastResourceRegenerationTime, item.amount)),
        )
    }
    collectThresholds(segment.reference?.requirement)
    for (const effect of [...buffs.values(), ...debuffs.values()])
      if (effect.expiresAt !== undefined) candidates.push(Math.max(time, earliest, effect.expiresAt))
    return (
      candidates
        .sort((a, b) => a - b)
        .find(candidate => {
          const projected = { ...resources }
          for (const [name, rate] of Object.entries(resourceRegeneration))
            if (!infiniteResources.has(name) && (name === "Endurance" || battleStarted))
              projected[name] = clampResource(
                name,
                regenerateResource(
                  resources[name] ?? 0,
                  Math.max(0, recoveryDuration(name, recoveryStart(name, lastResourceRegenerationTime), candidate)),
                  rate,
                  0,
                  resourceMaximums[name],
                  resourceRegenerationBonuses.get(name),
                ),
              )
          return evaluateRequirement(
            segment.reference?.requirement,
            prune(buffs, candidate),
            prune(debuffs, candidate),
            segment.skill.tags ?? [],
            innerWayConditions,
            weapons,
            projected,
            { ...requirementState(), currentTime: candidate },
          )
        }) ?? Infinity
    )
  }
  const validateSilentCharge = (row: TimelineRow) => {
    const segments = multiActionSegments.get(row.id) ?? []
    const targetIndex = segments.findIndex(segment => segment.reference?.waitForRequirement)
    if (targetIndex < 0) return undefined
    for (let index = 0; index < targetIndex; index++) {
      const segment = segments[index]
      if (
        !segment.skill.silent ||
        segment.actionIndexes.length ||
        segment.reference?.requirement ||
        segment.skill.cooldown !== undefined
      )
        throw new Error("Readiness waits require an unconditional silent charging prefix without actions or cooldowns.")
    }
    return true
  }
  const requiredStartingBalances = (row: TimelineRow, time: number) => {
    const costs: ResourceState = {}
    for (const candidate of row.skill?.action ?? []) {
      const action = candidate as EditableObject
      if (
        action.type !== "consumeResource" ||
        action.required !== true ||
        typeof action.value !== "string" ||
        typeof action.amount !== "number"
      )
        continue
      if (ignoresResourceCost(action.value)) continue
      if (
        !evaluateRequirement(
          action.requirement,
          buffs,
          debuffs,
          row.skill?.tags ?? [],
          innerWayConditions,
          weapons,
          resources,
          requirementState(),
        )
      )
        continue
      costs[action.value] =
        (costs[action.value] ?? 0) + action.amount * resourceCostMultiplier(action.value, row.skill?.tags ?? [], time)
    }
    if (row.skill?.minimumResources) {
      for (const [resource, minimum] of Object.entries(row.skill.minimumResources)) {
        if (!ignoresResourceCost(resource)) costs[resource] = Math.max(costs[resource] ?? 0, minimum)
      }
    }
    return costs
  }
  const canPayRequiredResources = (row: TimelineRow, time: number) =>
    Object.entries(requiredStartingBalances(row, time)).every(
      ([resource, amount]) => (resources[resource] ?? 0) >= amount,
    )
  const requiredResourcesReadyAt = (row: TimelineRow, time: number) =>
    Math.max(
      time,
      ...Object.entries(requiredStartingBalances(row, time)).map(([resource, amount]) =>
        recoveryReadyAt(resource, time, amount),
      ),
    )
  let firstTargetAttack = Infinity
  // A target may declare several patterns; each repeats independently on its own cadence.
  const attackPatterns = targetAttackPatterns(rotation)
  const battleEndTime = (pendingRow?: TimelineRow) => {
    const timedEnd = timed.find(entry => entry.step.event === "BattleEnd")?.time ?? Infinity
    const resolvedEnd = rows
      .filter(
        row =>
          row.kind === "rotation" && row.sourceRowId && row.step.type === "event" && row.step.event === "BattleEnd",
      )
      .reduce((earliest, row) => Math.min(earliest, row.startTime), Infinity)
    // The current ordered row has not expanded its attachments yet, so include direct Battle End anchors here.
    const pendingEnd =
      pendingRow && pendingRow.step.type === "skill"
        ? (attachmentInputs.get(pendingRow.rotationIndex ?? -1) ?? []).reduce((earliest, entry) => {
            if (entry.step.type !== "event" || entry.step.event !== "BattleEnd" || !("before" in entry.step))
              return earliest
            if (entry.step.before.trigger !== undefined) return earliest
            const action = entry.step.before.action
            if (action !== "start" && !pendingRow.actions[action]) return earliest
            const time = pendingRow.startTime + (action === "start" ? 0 : Number(pendingRow.actions[action]?.time ?? 0))
            return Math.min(earliest, time)
          }, Infinity)
        : Infinity
    return Math.min(timedEnd, resolvedEnd, pendingEnd)
  }
  const responseDuration = (skill: SkillRecord, time: number) => {
    const durationSkill = skill.attackResponse?.durationFrom ? skills[skill.attackResponse.durationFrom] : skill
    return castTimingAdjuster(modifiersFor(durationSkill, time))(
      resolveSkillCastTime(durationSkill, { ...requirementState(), currentTime: time }),
    )
  }
  const responseWindowLimit = (skill: SkillRecord) => {
    const value = skill.attackResponse?.duration
    if (value === undefined) return Infinity
    const duration = typeof value === "number" ? value : resolveSwitchValue(value, requirementState())
    if (typeof duration !== "number" || !Number.isFinite(duration)) throw new Error("Invalid attack response duration.")
    return duration
  }
  const registerResponse = (
    event: TimelineEvent,
    skill: SkillRecord,
    castDuration: number,
    skillModifiers: ReturnType<typeof modifiersFor>,
  ) => {
    const response = skill.attackResponse
    if (response?.automatic) {
      if (response.automatic.targetType === resolveTargetType(rotation) && !event.row.invalidCombo) {
        const time = event.time + response.automatic.time
        queueAttackResponse(
          { row: event.row, response, startTime: time, endTime: time, succeeded: false },
          time,
          event.sortOrder,
        )
      }
    } else if (
      response &&
      (!response.requirement ||
        evaluateRequirement(
          response.requirement,
          prune(buffs, event.time),
          prune(debuffs, event.time),
          skill.tags ?? [],
          innerWayConditions,
          weapons,
          resources,
          { ...requirementState(), currentTime: event.time },
        ))
    ) {
      const limit = responseWindowLimit(skill)
      const duration = response.durationFrom ? responseDuration(skill, event.time) : castDuration
      // A talent may open detection earlier without delaying the outcome frame.
      const lead = skillModifiers.reduce(
        (total, effect) => total + (typeof effect.attackResponseLead === "number" ? effect.attackResponseLead : 0),
        0,
      )
      const starts = [...(response.starts ?? [0])]
      for (const effect of skillModifiers)
        if (typeof effect.attackResponseStart === "number") starts.push(effect.attackResponseStart)
      for (const offset of starts) {
        const startTime = event.time + Math.max(0, offset - lead)
        const window = {
          row: event.row,
          response,
          startTime,
          endTime: event.time + (response.independent ? offset + limit : Math.min(offset + limit, duration)),
          succeeded: false,
        }
        responseWindows.push(window)
        if (offset === 0 && response.fallback && fallbackResponseRows.has(event.row))
          queueAttackResponse(window, event.time, event.sortOrder)
      }
    }
  }
  const attackReserved = (time: number) =>
    [...reservedAttacks].some(reserved => compareTimelineTime(reserved, time) === 0)
  const nextTargetAttackAt = (time: number, pattern: TargetAttackPattern, includeReserved: boolean) => {
    if (!Number.isFinite(firstTargetAttack)) return Infinity
    const occurrence = Math.max(0, Math.ceil((time - firstTargetAttack) / pattern.interval))
    let attackTime = firstTargetAttack + occurrence * pattern.interval
    while (!includeReserved && attackReserved(attackTime)) attackTime += pattern.interval
    return attackTime
  }
  // While waiting for a response, only ongoing movement and scheduled moves
  // can change the distance. A later ordered cast has not started yet.
  const projectedDistance = (at: number) => {
    for (let i = timed.length - 1; i >= timedCursor; i--) {
      const { step, time } = timed[i]
      if (step.event === "Move" && compareTimelineTime(time, at) <= 0) return Math.max(0, step.distance)
    }
    if (walking) return distanceAt(walking, Math.min(at, walking.until))
    return movement ? Math.abs(distanceAt(movement, at)) : distance
  }
  const nextSelfHitAt = (time: number, next: number) => {
    const consider = (action: EditableObject, impact: number) => {
      if (impact >= next || compareTimelineTime(impact, time) < 0 || attackReserved(impact)) return
      if (selfHitAtDistance(action, projectedDistance(impact))) next = impact
    }
    events.forEach(event => {
      if (event.kind !== "action" || event.time >= next || event.row.skipped) return
      const action = event.row.actions[event.actionIndex!]
      if (!action || action.interrupted) return
      // Committed shots already carry their resolved flight time. Reserving
      // the remaining summons on a recast cannot cancel these impacts.
      if (action.type === "damage" && action.selfHit) {
        consider(action, event.time)
        return
      }
      if (action.type !== "trigger" || typeof action.value !== "string") return
      const skill = skills[action.value]
      if (
        !skill?.action ||
        (skill.inheritHitModifier && event.row.step.type === "skill" && event.row.step.hitModifier === "miss")
      )
        return
      for (const shot of skill.action as EditableObject[]) {
        if (!shot.selfHit || !requirementsAt(event.time)(action.requirement)) continue
        const timing = triggeredFlightTiming(shot, projectedDistance(event.time) - targetRadius)
        if (timing?.type !== "inactive") consider(shot, event.time + (timing?.time ?? Number(shot.time)))
      }
    })
    return next
  }
  const nextAttackAt = (time: number, pendingRow?: TimelineRow, includeReserved = false) => {
    let next =
      timed.find(
        entry =>
          entry.step.event === "TakeDamage" &&
          compareTimelineTime(entry.time, time) >= 0 &&
          (includeReserved || !attackReserved(entry.time)),
      )?.time ?? Infinity
    for (const pattern of attackPatterns) next = Math.min(next, nextTargetAttackAt(time, pattern, includeReserved))
    if (pendingRow?.skill?.attackResponse?.alignSelfHits) next = nextSelfHitAt(time, next)
    return compareTimelineTime(next, battleEndTime(pendingRow)) < 0 ? next : undefined
  }

  if (!startNextOrdered(0) && !hasBattleEnd) return []
  let targetAttackOccurrence = 0
  // A timed-only encounter still has a clock even without an ordered cast.
  const initialTimedRow =
    (attackPatterns.length > 0 || input.fixedQi?.length) && !rows.length && timed[0]
      ? createRow(timed[0].index, timed[0].step, timed[0].time)
      : undefined
  const startBattle = (time: number, row = rows[0] ?? initialTimedRow) => {
    battleStarted = true
    battleStartTime = time
    outcomeMachine?.startBattle(time)
    if (row && input.fixedQi)
      for (const marker of input.fixedQi)
        events.push({
          kind: "fixedQi",
          time: time + marker.time,
          sortOrder: marker.sortOrder,
          fixedQiRatio: marker.ratio,
          row,
        })
    if (row && effectTriggersByEvent.has("battleStart"))
      events.push({ kind: "battleStart", time, sortOrder: [-3], row })
    if (rotation.eventTimeReference === "battleStart")
      for (const entry of timed)
        entry.time = time + (typeof entry.step.startTime === "number" ? entry.step.startTime : 0)
    if (initialTimedRow) initialTimedRow.startTime = timed[0].time
    for (const pattern of attackPatterns) {
      firstTargetAttack = time + pattern.firstDelay
      if (rows[0]) {
        playback?.attackTimes.push(time, firstTargetAttack)
        events.push({
          kind: "targetAttack",
          time: firstTargetAttack,
          sortOrder: [-1, rotation.steps.length],
          row: rows[0],
          pattern,
        })
      }
    }
    for (const { tracker, linkedDot } of expectedDebuffs.values())
      if (linkedDot && effectDefinitions[linkedDot]?.periodic?.expectedTickAlignment === "battle")
        tracker.startBattle(time)
    for (const [key, active] of Object.entries(activePeriodicEffects)) {
      if (active.definition.periodic?.expectedTickAlignment !== "battle" || procRoll) continue
      const name = key.split(":")[1]
      if (active.expected) {
        active.expected.startBattle(time)
        scheduleExpectedTick(name, active, time, [-1])
      } else schedulePeriodicActions(name, active, time, [-1], 0)
    }
  }
  if (!hasUsableStart || !ordered.length) startBattle(0)
  const nextTimedEvent = () =>
    rotation.eventTimeReference === "battleStart" && battleStartTime < 0 ? undefined : timed[timedCursor]
  let resourceBoundaryQueued = false
  const queueResourceBoundary = (until: number) => {
    if (resourceBoundaryQueued || !Number.isFinite(lastResourceRegenerationTime)) return
    const from = lastResourceRegenerationTime
    const rates = activeEffectResourceRates(from)
    if (!rates.length) return
    let boundary = Infinity
    for (const tracked of [...buffs.values(), ...debuffs.values()])
      if (tracked.expiresAt !== undefined && tracked.expiresAt > from) boundary = Math.min(boundary, tracked.expiresAt)
    for (const window of resourceRateWindows)
      for (const time of [window.from, window.to]) if (time > from) boundary = Math.min(boundary, time)
    for (const deadline of regenSuppressedUntil.values()) if (deadline > from) boundary = Math.min(boundary, deadline)
    for (const rate of rates) {
      if (!rate.onDepleted?.length || infiniteResources.has(rate.resource) || depletedRateEffects.has(rate.tracked))
        continue
      const value = resources[rate.resource] ?? 0
      if (value <= 0) {
        boundary = from
        break
      }
      const { override, drain: consumption } = resourceRatesAt(rate.resource, from, rates)
      const regenerationActive = rate.resource === "Endurance" || (battleStartTime >= 0 && from >= battleStartTime)
      const suppressed = (regenSuppressedUntil.get(rate.resource) ?? -Infinity) > from
      const regeneration =
        regenerationActive && !suppressed ? (override ?? resourceRegeneration[rate.resource] ?? 0) : 0
      // Use the same integrator as regeneration, including a low-resource bonus.
      const bonus = resourceRegenerationBonuses.get(rate.resource)
      const maximum = resourceMaximums[rate.resource]
      const lowRate = regeneration * (1 + (bonus?.bonus ?? 0)) - consumption
      if (regeneration - consumption >= 0 || (bonus && regeneration > 0 && lowRate >= 0)) continue
      let duration = value / (consumption - regeneration)
      if (bonus && maximum !== undefined && regeneration > 0) {
        const threshold = maximum * bonus.belowRatio
        duration = Math.max(0, value - threshold) / (consumption - regeneration) + Math.min(value, threshold) / -lowRate
      }
      boundary = Math.min(boundary, from + duration)
    }
    if (!Number.isFinite(boundary) || boundary > until) return
    const source = rows.find(row => row.id === rates[0].tracked.sourceRowId) ?? rows[0]
    if (!source) return
    resourceBoundaryQueued = true
    events.push({ kind: "resourceBoundary", row: source, time: boundary, sortOrder: [-2] })
  }
  let machineWake: TimelineEvent | undefined
  const queueMachineWake = (source: TimelineRow) => {
    if (!outcomeMachine) return
    const time = outcomeMachine.nextTime()
    if (machineWake?.time === time) return
    if (machineWake) events.remove(candidate => candidate === machineWake)
    machineWake = undefined
    if (!Number.isFinite(time)) return
    const row: TimelineRow = {
      ...source,
      id: "__outcome-timer",
      kind: "trigger",
      startTime: time,
      effectiveCastTime: 0,
      step: { type: "skill", skill: "__outcome-timer" },
      skill: { tags: ["OutcomeMachineInternal", "SubAction"] },
      actions: [{ type: "outcomeMachineWake", time: 0 }],
      actionStates: {},
      modifierEffects: [],
    }
    machineWake = { kind: "action", row, actionIndex: 0, time, sortOrder: [-2] }
    events.push(machineWake)
  }
  const configuredEventLimit = input.eventLimit ?? (outcomeMachine ? 20000 : DEFAULT_ROTATION_EVENT_LIMIT)
  const eventLimit = configuredEventLimit === 0 ? Infinity : configuredEventLimit

  // Save only between sequential casts, after all end grants and before queuing the next row.
  const checkpoints = input.checkpoints
  const capture = () => ({
    runtime: {
      resolvedRows,
      outcomeMachine,
      subActionChoices,
      rotationRows,
      events,
      multiActionSegments,
      silentChargeStarts,
      alignedAttacks,
      fallbackResponseRows,
      reservedAttacks,
      responseWindows,
      responseContexts,
      directAttachments,
      triggeredAttachments,
      debuffMaxStackSeconds,
      accumulatorStates,
      recordings,
      resourceTotals,
      resourceRateWindows,
      depletedRateEffects,
      regenSuppressedUntil,
      resourceEventCooldowns,
      cooldowns,
      listenerCooldowns,
      skillCooldownStates,
      effectTriggerCooldowns,
      effectTriggerCounts,
      effectTriggerWindows,
      outcomeResourceCooldowns,
      innerWayTriggerStates,
      activePeriodicEffects,
      expectedDebuffs,
      expirationScheduleIds,
      procOccurrences,
      validatedExpirationSchedules,
      startResolvedActionValues,
      startResolvedActionRequirements,
      queuedTriggerKeys,
      timelineEndTime,
      battleStartTime,
      battleStarted,
      anchoredRow,
      orderedCursor,
      timedCursor,
      nextOrderedEvent,
      waitingCast,
      pendingCharge,
      buffs,
      debuffs,
      unconditionalDamageEffects,
      debuffCoverageTime,
      distance,
      walking,
      movement,
      currentHP,
      currentHPRatio,
      targetHPRatio,
      targetQi,
      controlWindow,
      targetQiRatio,
      qiImmuneUntil,
      nextRecordingId,
      nextCombatActionOrder,
      currentMartialArt,
      currentWeapon,
      resources,
      lastResourceRegenerationTime,
      currentTimelineTime,
      anchoredInstant,
      nextDerivedOrder,
      processedEvents,
      landedComboHit,
      firstTargetAttack,
      targetAttackOccurrence,
      resourceBoundaryQueued,
      machineWake,
      rows,
      automaticDelayRows,
      times: timed.map(x => x.time),
      combo: combos?.save(),
    },
    resolution: resolveAction?.save?.(),
    initialRules: innerWayRules,
  })
  const snapshot = checkpoints?.points.get(checkpoints.resume) as ReturnType<typeof capture> | undefined
  if (snapshot) {
    const saved = copyCheckpoint(snapshot)
    ;({
      resolvedRows,
      outcomeMachine,
      subActionChoices,
      rotationRows,
      events,
      multiActionSegments,
      silentChargeStarts,
      alignedAttacks,
      fallbackResponseRows,
      reservedAttacks,
      responseWindows,
      responseContexts,
      directAttachments,
      triggeredAttachments,
      debuffMaxStackSeconds,
      accumulatorStates,
      recordings,
      resourceTotals,
      resourceRateWindows,
      depletedRateEffects,
      regenSuppressedUntil,
      resourceEventCooldowns,
      cooldowns,
      listenerCooldowns,
      skillCooldownStates,
      effectTriggerCooldowns,
      effectTriggerCounts,
      effectTriggerWindows,
      outcomeResourceCooldowns,
      innerWayTriggerStates,
      activePeriodicEffects,
      expectedDebuffs,
      expirationScheduleIds,
      procOccurrences,
      validatedExpirationSchedules,
      startResolvedActionValues,
      startResolvedActionRequirements,
      queuedTriggerKeys,
      timelineEndTime,
      battleStartTime,
      battleStarted,
      anchoredRow,
      orderedCursor,
      timedCursor,
      nextOrderedEvent,
      waitingCast,
      pendingCharge,
      buffs,
      debuffs,
      unconditionalDamageEffects,
      debuffCoverageTime,
      distance,
      walking,
      movement,
      currentHP,
      currentHPRatio,
      targetHPRatio,
      targetQi,
      controlWindow,
      targetQiRatio,
      qiImmuneUntil,
      nextRecordingId,
      nextCombatActionOrder,
      currentMartialArt,
      currentWeapon,
      resources,
      lastResourceRegenerationTime,
      currentTimelineTime,
      anchoredInstant,
      nextDerivedOrder,
      processedEvents,
      landedComboHit,
      firstTargetAttack,
      targetAttackOccurrence,
      resourceBoundaryQueued,
      machineWake,
    } = saved.runtime)
    // Structured cloning the next worker request gives the same rules new object identities.
    function remap<T>(map: Map<InnerWayEffectRule, T>) {
      const pairs = Array.from(map)
      map.clear()
      for (const [key, value] of pairs) map.set(innerWayRules[saved.initialRules.indexOf(key)], value)
    }
    remap(listenerCooldowns)
    remap(outcomeResourceCooldowns)
    remap(innerWayTriggerStates)
    rows.length = 0
    rows.push(...saved.runtime.rows)
    automaticDelayRows.push(...saved.runtime.automaticDelayRows)
    timed.forEach((item, i) => (item.time = saved.runtime.times[i]))
    if (saved.runtime.combo) combos?.load(saved.runtime.combo)
    resolveAction?.load?.(saved.resolution)
    startNextOrdered(timelineEndTime)
  }
  while ((events.length || timedCursor < timed.length || pendingCharge) && processedEvents < eventLimit) {
    onResourceSpent = undefined
    responseContext = undefined
    if (
      waitingCast?.delay.reason === "requirement" &&
      canPayRequiredResources(waitingCast.row, currentTimelineTime) &&
      ![...prune(buffs, currentTimelineTime).values()].some(active =>
        effectDefinitions[active.name]?.blocksSkillTags?.some(tag => waitingCast!.row.skill?.tags?.includes(tag)),
      )
    ) {
      const waitingRow = waitingCast.row
      events.mutate(queued => {
        if (queued.kind === "orderedReady" && queued.row === waitingRow) queued.time = currentTimelineTime
      })
    }
    queueResourceBoundary(Math.min(events.peek()?.time ?? Infinity, nextTimedEvent()?.time ?? Infinity))
    const anchorEvent = events.peek()
    if (
      battleStartTime < 0 &&
      opensBattleStart(anchorEvent) &&
      (anchorEvent?.time ?? Infinity) <= (nextTimedEvent()?.time ?? Infinity)
    ) {
      startBattle(anchorEvent!.time, anchorEvent!.row)
      continue
    }
    if (pendingCharge) {
      const pending = pendingCharge
      const readyAt = nextRequirementTime(pending.segment, pending.observed, pending.earliest)
      const nextTime = Math.min(events.peek()?.time ?? Infinity, nextTimedEvent()?.time ?? Infinity)
      // Resolve every event at a boundary first, including causal refunds/resets.
      if (compareTimelineTime(readyAt, nextTime) < 0 || !Number.isFinite(nextTime)) {
        pendingCharge = undefined
        const row = pending.event.row
        if (Number.isFinite(readyAt)) {
          const shift = readyAt - pending.earliest
          row.startTime += shift
          pending.delay.until = row.startTime
          for (const held of pending.held) {
            held.time += shift
            events.push(held)
          }
          events.push({ ...pending.event, time: readyAt, selectedSubAction: { skillId: pending.segment.skillId } })
          syncDirectAttachments(row)
        } else {
          row.skipped = true
          row.actions = []
          row.effectiveCastTime = 0
          row.startTime = pending.observed
          pending.delay.until = pending.observed
          scheduleNextOrdered(row)
        }
        continue
      }
    }
    const nextTimed = nextTimedEvent()
    const nextExpanded = events.peek()
    if (!nextTimed && !nextExpanded) break
    if (nextTimed && (!nextExpanded || compareTimelineTime(nextTimed.time, nextExpanded.time) <= 0)) {
      timedCursor++
      const row =
        initialTimedRow?.rotationIndex === nextTimed.index
          ? initialTimedRow
          : createRow(nextTimed.index, nextTimed.step, nextTimed.time)
      if (nextTimed.step.event === "BattleEnd") {
        timelineEndTime = nextTimed.time
        resolvedRows.add(row)
        break
      }
      expandRow(row)
      continue
    }
    const queueStartedAt = import.meta.env.DEV ? startCalculationPhase() : 0
    const event = events.shift()!
    if (movement) distance = Math.abs(distanceAt(movement, event.time))
    if (walking) {
      const sample = Math.min(event.time, walking.until)
      distance = distanceAt(walking, sample)
      if (sample >= walking.times[1] || (walking.stopsEarly && sample >= walking.until)) walking = undefined
    }
    if (import.meta.env.DEV) finishCalculationPhase("timelineQueueOrdering", queueStartedAt)
    if (event.kind === "ringLaunch") {
      // Sample the stationary target once, after any walking or Move up to release.
      // Requeue the original slot so subsequent casts cannot drag the ring with them.
      const { row } = event
      const index = event.actionIndex!
      const action = row.actions[index]
      if (!action || action.interrupted) continue
      const ring = action.growingRing as {
        innerRadius: number
        radius: number
        speed: number
        limitRadius: number
        tickInterval: number
        duration: number
      }
      // Use the configured callback clock. Both edges of the annulus are open.
      const tick = Math.max(0, Math.floor((distance - ring.radius) / (ring.speed * ring.tickInterval)))
      const elapsed = tick * ring.tickInterval
      const flight = ring.radius + elapsed * ring.speed > distance ? elapsed : (tick + 1) * ring.tickInterval
      const inner = ring.innerRadius + flight * ring.speed
      const outer = Math.min(ring.limitRadius, ring.radius + flight * ring.speed)
      if (evaluateDistance && (flight > ring.duration || distance <= inner || distance >= outer)) {
        row.actions[index] = { ...action, type: "inactive" }
        continue
      }
      const time = Number(action.time) + flight
      if (flight > 0) {
        row.actions[index] = { ...action, time }
        if (row === anchoredRow) anchoredInstant = undefined
        syncDirectAttachments(row)
      }
      events.push({ ...event, kind: "action", time: row.startTime + time })
      continue
    }
    if (event.kind === "action" && event.row.actions[event.actionIndex ?? -1]?.type === "interrupt") continue
    responseContext = responseContexts.get(event.row)
    if (pendingCharge) pendingCharge.observed = event.time
    if (event.kind === "castEnd" && !event.castEndEffects) {
      resolveAction?.onCastEnd?.(event.row)
      if (event.castEndEffectOrder) events.push({ ...event, castEndEffects: true, sortOrder: event.castEndEffectOrder })
      continue
    }
    if (event.kind === "targetAttack") {
      const pattern = event.pattern!
      const nextAttack = event.time + pattern.interval
      playback?.attackTimes.push(nextAttack)
      events.push({ ...event, time: nextAttack })
      // Resolve range after movement at impact, including movement during a dodge.
      if (evaluateDistance && distance > pattern.range) continue
      for (let hit = 0; hit < pattern.count; hit++) {
        const index = rotation.steps.length + targetAttackOccurrence++
        expandRow(
          createRow(
            index,
            {
              type: "event",
              event: "TakeDamage",
              startTime: event.time,
              damage: pattern.damage,
              automatic: "targetAttack",
            },
            event.time,
          ),
        )
      }
      continue
    }
    if (event.kind === "nextOrdered") {
      movement = undefined
      nextOrderedEvent = undefined
      timelineEndTime = event.time
      if (combos && !event.row.skipped && !event.row.invalidCombo) {
        const id = comboId(event.row)
        if (id && hasComboRule(id)) {
          const step = event.row.step
          const missed =
            step.type === "skill" && (step.hitModifier === "miss" || (grantsOnHit(id) && landedComboHit !== event.row))
          if (missed && step.interruptAt === undefined) grantComboEvent(id, event.time, "miss")
          combos.finish(id, event.row.actionSkillIds)
          grantComboEvent(id, event.time, "end", missed)
        }
      }
      if (
        checkpoints &&
        orderedCursor < ordered.length &&
        (checkpoints.focus === undefined
          ? orderedCursor % Math.ceil(ordered.length / 5) === 0
          : checkpoints.focus === orderedCursor)
      ) {
        checkpoints.points.set(orderedCursor, copyCheckpoint(capture()))
      }
      if (!startNextOrdered(event.time) && !hasBattleEnd) break
      continue
    }
    if (event.row.step.type === "event" && event.row.step.event === "BattleEnd") {
      timelineEndTime = event.time
      resolvedRows.add(event.row)
      break
    }
    if (event.kind === "orderedReady") {
      const row = event.row
      currentTimelineTime = event.time
      regenerateResources(event.time)
      const blockingBuffs = [...prune(buffs, event.time).values()].filter(active =>
        effectDefinitions[active.name]?.blocksSkillTags?.some(tag => row.skill?.tags?.includes(tag)),
      )
      if (row.step.type === "skill" && (blockingBuffs.length || !canPayRequiredResources(row, event.time))) {
        const retryAt = Math.min(
          events.peek()?.time ?? Infinity,
          nextTimedEvent()?.time ?? Infinity,
          ...blockingBuffs.map(active => active.expiresAt ?? Infinity),
          canPayRequiredResources(row, event.time) ? Infinity : requiredResourcesReadyAt(row, event.time),
        )
        if (!Number.isFinite(retryAt)) {
          finishOrderedWait(event.time)
          row.skipped = true
          row.actions = []
          row.effectiveCastTime = 0
          row.startTime = event.time
          resolvedRows.add(row)
          scheduleNextOrdered(row)
          continue
        }
        // Resolve all actions at the boundary before retrying, including depletion,
        // refunds and periodic follow-ups. Triggered skills bypass ordered readiness.
        waitForOrdered({ ...event, sortOrder: [Infinity] }, retryAt, "requirement")
        continue
      }
      const skillId = row.step.type === "skill" ? (row.step.skill ?? "") : ""
      const readyAt =
        row.step.type === "skill"
          ? skillCooldownReadyAt(
              skillCooldownKey(skillId, row.skill),
              event.time,
              skillCooldownUses(row.skill, event.time),
            )
          : event.time
      if (compareTimelineTime(readyAt, event.time) > 0) {
        if (input.cooldownPolicy === "skip") {
          row.skipped = true
          row.actions = []
          row.effectiveCastTime = 0
          resolvedRows.add(row)
          scheduleNextOrdered(row)
          continue
        }
        waitForOrdered(event, readyAt, "cooldown")
        continue
      }
      if (waitingCast?.delay.reason === "cooldown") finishOrderedWait(event.time)
      if (row.step.type === "skill" && row.skill?.attackResponse?.endMargin !== undefined) {
        const attackTime = alignedAttacks.get(row) ?? nextAttackAt(event.time + skillPing(row.skill), row)
        if (attackTime !== undefined) {
          alignedAttacks.set(row, attackTime)
          reservedAttacks.add(attackTime)
          const duration = Math.min(responseDuration(row.skill, event.time), responseWindowLimit(row.skill))
          const alignedStart = attackTime + row.skill.attackResponse.endMargin - duration - skillPing(row.skill)
          if (compareTimelineTime(alignedStart, event.time) > 0) {
            waitForOrdered(event, alignedStart, "attack")
            continue
          }
        } else if (row.skill.attackResponse.fallback && !hasAttachedTakeDamage(row)) {
          fallbackResponseRows.add(row)
        }
      }
      if (validateSilentCharge(row)) silentChargeStarts.set(row, event.time + skillPing(row.skill))
      // Before-start attachments belong to the accepted cast, not its automatic wait.
      finishOrderedWait(event.time)
      if (row.step.type === "skill") row.startTime = event.time + skillPing(row.skill)
      expandRow(row)
      continue
    }
    if (event.periodicWakeup) {
      const { name, active } = event.periodicWakeup
      if (Object.values(activePeriodicEffects).includes(active)) {
        const pendingTickSchedule = active.pendingTickSchedule
        if (pendingTickSchedule) {
          if (!pendingTickSchedule.pendingEvents.includes(event)) continue
          pendingTickSchedule.pendingEvents = []
          active.rows = active.rows.filter(row => row !== event.row)
          schedulePeriodicActions(
            name,
            active,
            event.time,
            pendingTickSchedule.sortOrder,
            pendingTickSchedule.sourceOrder,
          )
        } else schedulePeriodicActions(name, active, event.time, event.sortOrder, event.row.order, true)
      }
      continue
    }
    if (event.expectedWakeup) {
      const { name, active } = event.expectedWakeup
      if (activePeriodicEffects[periodicEffectKey("target", name)] !== active) continue
      switch (event.kind) {
        case "expectedTick": {
          active.pendingTick = undefined
          const tick = active.expected!.tickAt(event.time)
          if (tick.probability > 0)
            schedulePeriodicActions(name, active, event.time, event.sortOrder, active.schedulerRow!.order, true, [tick])
          scheduleExpectedTick(name, active, event.time, event.sortOrder)
          break
        }
        case "expectedExpire": {
          active.pendingExpiration = undefined
          active.expirationAfter = event.time
          const action = active.definition.action?.filter(
            item => item && typeof item === "object" && (item as EditableObject).time === "expire",
          )
          if (action?.length)
            for (const source of active.expected!.expirationSources(event.time)) {
              const probability = active.expected!.expirationProbability(event.time, source)
              if (!(probability > 0)) continue
              enqueueEffectActions(
                name,
                { ...active.definition, action },
                event.time,
                source,
                event.sortOrder,
                active.schedulerRow!.order,
                "target",
                event.time,
                probability,
                false,
              )
            }
          scheduleExpectedExpiration(name, active, event.sortOrder)
          break
        }
      }
      continue
    }
    if (!event.row.actions.some(action => typeof action.hitProbability === "number")) processedEvents += 1
    currentTimelineTime = event.time
    regenerateResources(event.time)
    // Natural expiration belongs to the clock boundary, even if another action
    // at that timestamp happens to be dequeued before the expiration action.
    for (const [target, effects] of [
      ["self", buffs],
      ["target", debuffs],
    ] as const) {
      if (nextEffectExpiry(effects) > event.time) continue
      for (const effect of effects.values()) {
        if (effect.expiresAt === undefined || effect.expiresAt > event.time) continue
        const schedule = expirationScheduleIds.get(
          periodicEffectKey(effect.playerRecipientIndex === undefined ? target : "player", effect.name),
        )
        if (schedule !== undefined) validatedExpirationSchedules.add(schedule)
      }
    }
    if (event.expiresEffect && !validatedExpirationSchedules.has(event.expiresEffect.scheduleId)) {
      const targetEffects = event.expiresEffect.target === "target" ? debuffs : buffs
      const current = targetEffects.get(event.expiresEffect!.name)
      if (
        current?.expiresAt !== event.expiresEffect.expiresAt ||
        expirationScheduleIds.get(periodicEffectKey(event.expiresEffect.target, event.expiresEffect.name)) !==
          event.expiresEffect.scheduleId
      )
        continue
      validatedExpirationSchedules.add(event.expiresEffect.scheduleId)
    }
    const activeBuffs = prune(buffs, event.time)
    const activeDebuffs = prune(debuffs, event.time)
    if (activeBuffs !== buffs) setBuffs(activeBuffs)
    if (activeDebuffs !== debuffs) setDebuffs(activeDebuffs)
    if (event.kind === "resourceBoundary") {
      resourceBoundaryQueued = false
      for (const rate of activeEffectResourceRates(event.time)) {
        if (
          !rate.onDepleted?.length ||
          infiniteResources.has(rate.resource) ||
          (resources[rate.resource] ?? 0) > 0 ||
          depletedRateEffects.has(rate.tracked)
        )
          continue
        depletedRateEffects.add(rate.tracked)
        enqueueEffectActions(
          rate.tracked.name,
          { ...rate.definition, action: rate.onDepleted },
          event.time,
          rate.tracked.sourceRowId ?? event.row.id,
          event.sortOrder,
          event.row.order,
          "self",
        )
      }
      continue
    }
    if (event.kind === "queueTrigger") {
      const action = event.row.actions[event.actionIndex ?? -1]
      if (action?.type === "trigger") {
        const sourceEffect = action.sourceEffect
        const sourceMatches =
          typeof sourceEffect !== "string" ||
          buffs.get(sourceEffect)?.sourceRowId === (event.row.sourceRowId ?? event.row.id)
        const queueRequirement = action.queueRequirement ?? action.requirement
        const queuePasses = evaluateRequirement(
          queueRequirement,
          buffs,
          debuffs,
          event.row.actionSkillTags?.[event.actionIndex ?? -1] ?? event.row.skill?.tags ?? [],
          innerWayConditions,
          weapons,
          resources,
          requirementState(),
        )
        if (sourceMatches && queuePasses) {
          queuedTriggerKeys.add(actionResolutionKey(event.row, event.actionIndex ?? -1))
          // A hit-delayed proc checks eligibility at contact. Its attacks do not occupy the caster.
          if (action.queueExtendsCast === false) continue
          const target = typeof action.value === "string" ? skills[action.value] : undefined
          if (target) {
            const targetPing = target.triggerPing ? skillPing(target) : 0
            const targetModifiers = modifiersFor(target, event.time)
            const adjustTarget = castTimingAdjuster(targetModifiers)
            const targetCastTime = adjustTarget(
              resolveSkillCastTime(target, { ...requirementState(), currentTime: event.time }),
            )
            const targetActionEnd = Math.max(
              0,
              ...(Array.isArray(target.action)
                ? (target.action as EditableObject[]).map(item =>
                    typeof item.time === "number" ? adjustTarget(item.time) : 0,
                  )
                : []),
            )
            const targetStart = event.row.startTime + Number(action.time ?? 0) + targetPing
            extendQueuedCast(
              event.row.sourceRowId ?? event.row.id,
              targetStart + Math.max(targetCastTime, targetActionEnd),
            )
          }
        }
      }
      continue
    }
    if (event.kind === "subActionStart") {
      const segments = multiActionSegments.get(event.row.id)
      const segment = segments?.[event.subActionIndex ?? -1]
      if (!segment) continue
      if (segment.reference?.waitForRequirement && !event.selectedSubAction) {
        const ping = skillPing(segment.skill)
        shiftSkillSegments(event.row, event.subActionIndex ?? 0, ping)
        const held: TimelineEvent[] = []
        const attachments = new Set(
          (directAttachments.get(event.row.id) ?? [])
            .filter(attachment => attachment.target.action !== "start")
            .map(attachment => attachment.eventRow),
        )
        events.remove(queued => {
          if (queued.row !== event.row && !attachments.has(queued.row)) return false
          held.push(queued)
          return true
        })
        const delay: AutomaticWait = {
          reason: "requirement",
          until: Infinity,
          row: {
            ...event.row,
            id: `requirement-${event.row.id}`,
            skill: undefined,
            step: { type: "event", event: "Delay", duration: 0, automatic: "requirement" },
            effectiveCastTime: 0,
            actions: [],
            actionStates: {},
            resourceConsumption: undefined,
            baseResourceConsumption: undefined,
          },
        }
        automaticDelayRows.push(delay)
        pendingCharge = { event, segment, held, earliest: event.time + ping, observed: event.time, delay }
        continue
      }
      const reference = segment.reference
      const choiceKey = reference?.choiceGroup === undefined ? undefined : `${event.row.id}:${reference.choiceGroup}`
      let primaryPasses = choiceKey ? subActionChoices.get(choiceKey) : undefined
      if (!event.selectedSubAction && primaryPasses === undefined) {
        primaryPasses =
          !reference?.requirement ||
          evaluateRequirement(
            reference.requirement,
            buffs,
            debuffs,
            segment.skill.tags ?? [],
            innerWayConditions,
            weapons,
            resources,
            requirementState(),
          )
        if (choiceKey) subActionChoices.set(choiceKey, primaryPasses)
      }
      let selectedId: string | undefined = segment.skillId
      if (reference) selectedId = primaryPasses ? reference.value : reference.fallback
      if (event.selectedSubAction) selectedId = event.selectedSubAction.skillId
      const selectedSkill = selectedId ? skills[selectedId] : undefined
      // Parent latency is paid at dispatch; each selected component pays separately.
      // Skipped alternatives and triggered effects do not consume input latency.
      const ping = (event.subActionIndex ?? 0) > 0 ? skillPing(selectedSkill) : 0
      if (!event.selectedSubAction && ping > 0) {
        shiftSkillSegments(event.row, event.subActionIndex ?? 0, ping)
        syncDirectAttachments(event.row)
        events.push({ ...event, time: event.time + ping, selectedSubAction: { skillId: selectedId } })
        continue
      }
      let selectedActions = Array.isArray(selectedSkill?.action) ? (selectedSkill.action as EditableObject[]) : []
      // Record the actual dispatch after choices, waits and ping. Charge and
      // wind-up segments may have no actions to recover this time from.
      if (playback && reference && selectedId && event.row.kind === "rotation") {
        const components = (playback.components[event.row.id] ??= [])
        components.push({ skill: selectedId, time: event.time })
      }
      const segmentStartOffset = event.time - event.row.startTime
      segment.skillId = selectedId ?? segment.skillId
      segment.skill = selectedSkill ?? { name: "Inactive sub-action", castTime: 0, action: [], tags: ["SubAction"] }
      const interrupt = skillInterruptPoint(event.row.step, event.row.skill, skills)
      const segmentIndex = (event.subActionIndex ?? 0) - 1
      const matchesInterrupt = interrupt?.alternativeSegments
        ? interrupt.alternativeSegments.includes(segmentIndex)
        : interrupt?.segment === segmentIndex
      const segmentInterrupt =
        selectedSkill && matchesInterrupt && interrupt
          ? {
              ...interrupt,
              time: resolveInterruptEventTime(
                interrupt,
                selectedSkill,
                requirementState(),
                selectedId === reference?.fallback,
              ),
            }
          : undefined
      const baseCastTime = resolveSkillCastTime(selectedSkill, requirementState())
      segment.baseCastTime = segmentInterrupt?.time ?? baseCastTime
      const modifiers = modifiersFor(segment.skill)
      const adjust = castTimingAdjuster(modifiers)
      if (event.row.kind === "rotation" && selectedSkill?.movement) {
        const walk = startWalk(event.row, selectedSkill, event.time, segment.baseCastTime, time => time)
        walking = undefined
        selectedActions = selectedActions.map(action => ({ ...action }))
        movement = planSkillMovement(
          selectedSkill.movement,
          skills,
          distance,
          targetRadius,
          selectedActions,
          segment.baseCastTime,
          event.time,
          adjust,
          TIMELINE_TIME_EPSILON,
          buffs,
          walk,
          evaluateDistance,
        )
        if (segmentInterrupt && movement?.contact?.marker === segmentInterrupt.time) {
          segmentInterrupt.time = movement.contact.time
          segment.baseCastTime = segmentInterrupt.time
        }
      }
      registerEnduranceRates(segment.skill, event.time, segment.baseCastTime)
      segment.localActionTimes = segment.actionIndexes.map((_, localIndex) => {
        const action = selectedActions[localIndex]
        return resolveActionTime(action?.time, requirementState(), segment.baseCastTime)
      })
      segment.actionIndexes.forEach((actionIndex, localIndex) => {
        const selectedAction = selectedActions[localIndex]
        const originalTime = segment.localActionTimes[localIndex]
        const time = segmentInterrupt
          ? interruptedActionTime(originalTime, actionIndex, segmentInterrupt)
          : originalTime
        segment.localActionTimes[localIndex] = time ?? segment.baseCastTime
        const segmentEnd = segmentStartOffset + segment.baseCastTime
        if (time === undefined) event.row.actions[actionIndex] = interruptedAction(selectedAction, segmentEnd)
        else
          event.row.actions[actionIndex] = selectedAction
            ? {
                ...selectedAction,
                time: segmentStartOffset + time,
                ...authoredHitOverride(
                  selectedAction,
                  event.row.step.type === "skill" ? event.row.step.hitModifier : undefined,
                ),
              }
            : { type: "inactive", time: segmentEnd }
      })
      if (segmentInterrupt)
        events.remove(
          queued => queued.row === event.row && Boolean(event.row.actions[queued.actionIndex ?? -1]?.interrupted),
        )
      // The parent charge is already spent by the cast-start event. Only
      // subsequent components can spend an additional skill cooldown.
      if ((event.subActionIndex ?? 0) > 0 && selectedId && typeof selectedSkill?.cooldown === "number")
        recordSkillCooldownCast(
          selectedId,
          skillCooldownKey(selectedId, selectedSkill),
          event.time,
          selectedSkill.cooldown,
          skillCooldownUses(selectedSkill, event.time),
          selectedSkill.cooldownRecovery,
        )
      const inactiveActionIndexes = new Set(segment.actionIndexes.slice(selectedActions.length))
      ;(directAttachments.get(event.row.id) ?? []).forEach(({ eventRow, target }) => {
        if (typeof target.action !== "number" || !inactiveActionIndexes.has(target.action)) return
        eventRow.skipped = true
        events.remove(queued => queued.row === eventRow)
      })
      const skillTags = segment.skill.tags ?? []
      event.row.actionSkillTags ??= {}
      event.row.actionSkillIds ??= {}
      event.row.actionSkillCategories ??= {}
      segment.actionIndexes.forEach(actionIndex => {
        event.row.actionSkillTags![actionIndex] = skillTags
        event.row.actionSkillIds![actionIndex] = segment.skillId
        const category = segment.reference?.skillBreakdownCategory ?? segment.skill.skillBreakdownCategory
        if (category !== undefined) event.row.actionSkillCategories![actionIndex] = category
      })
      resolveStartBoundActionValues(event.row, segment.actionIndexes)
      recordInterruptTimes(
        event.row,
        selectedSkill,
        adjust,
        segmentIndex,
        segmentStartOffset,
        selectedId === reference?.fallback,
      )
      event.row.actionModifierEffects ??= {}
      segment.actionIndexes.forEach((actionIndex, localIndex) => {
        const actionTime = segmentStartOffset + adjust(segment.localActionTimes[localIndex] ?? 0)
        event.row.actions[actionIndex] = { ...event.row.actions[actionIndex], time: actionTime }
        event.row.actionModifierEffects![actionIndex] = modifiers
        events.mutate(queued => {
          if (queued.row !== event.row || queued.actionIndex !== actionIndex) return
          if (queued.kind === "action" || queued.kind === "ringLaunch") queued.time = event.row.startTime + actionTime
          if (queued.kind === "queueTrigger") {
            const queueTime = event.row.actions[actionIndex]?.queueTime
            if (typeof queueTime === "number" && Number.isFinite(queueTime))
              queued.time = event.row.startTime + adjust(queueTime)
          }
        })
      })
      let adjustedCastTime = adjust(segment.baseCastTime)
      if (!segmentInterrupt && !timingRoutes.has(event.row.step.skill ?? "")) {
        const recoveryTime = resolveActionTime(selectedSkill?.defaultInterruptTime, requirementState(), baseCastTime)
        const actions = segment.actionIndexes.map(index => {
          const action = event.row.actions[index]
          return { ...action, time: Number(action.time) - segmentStartOffset }
        })
        adjustedCastTime = fullCastEnd(Math.max(adjustedCastTime, adjust(recoveryTime)), actions)
      }
      const shift = adjustedCastTime - segment.effectiveCastTime
      segment.effectiveCastTime = adjustedCastTime
      if (selectedSkill?.attackResponse && selectedSkill !== event.row.skill)
        registerResponse(event, selectedSkill, adjustedCastTime, modifiers)
      if (!selectedSkill?.movement) startWalk(event.row, selectedSkill, event.time, adjustedCastTime, adjust)
      // An empty composite parent can dispatch after its moving child at
      // the same timestamp. It leaves the worker's movement in force.
      if (playback && event.row.kind === "rotation" && (selectedSkill?.movement || walking || !movement))
        recordPath(event.time, selectedSkill?.movement ? movement : undefined)
      shiftSkillSegments(event.row, (event.subActionIndex ?? -1) + 1, shift)
      if (
        combos &&
        event.row.kind === "rotation" &&
        selectedId &&
        hasComboRule(selectedId) &&
        selectedId !== comboId(event.row) &&
        !event.row.invalidCombo
      ) {
        const passes = requirementsAt(event.time)
        if (combos.available(selectedId, event.time, passes)) {
          combos.use(selectedId, event.time, false)
          combos.grant(
            selectedId,
            event.time,
            () => event.time + segment.effectiveCastTime,
            adjust,
            passes,
            event.row.step.type === "skill" && event.row.step.hitModifier === "miss",
          )
        } else event.row.invalidCombo = true
      }
      if (event.row.queuedFrom) {
        const lastActionTime = Math.max(
          0,
          ...event.row.actions.map(action => (typeof action.time === "number" ? action.time : 0)),
        )
        extendQueuedCast(
          event.row.queuedFrom,
          event.row.startTime + Math.max(event.row.effectiveCastTime, lastActionTime),
        )
      }
      syncDirectAttachments(event.row)
      // The parent start already counted the first stage. Later active stages can opt into the same lifecycle.
      if (!event.subActionIndex || !selectedSkill || selectedSkill.silent || !effectTriggersByEvent.has("skillStart"))
        continue
    }
    if (event.kind === "start") {
      const row = event.row
      if (row.kind === "rotation" && row.step.type === "skill" && row.skill?.requiresMissingHP && currentHP >= maxHP) {
        row.skipped = true
        row.effectiveCastTime = 0
        row.actions = []
        events.remove(queued => queued.row === row)
        syncDirectAttachments(row)
        resolvedRows.add(row)
        scheduleNextOrdered(row)
        continue
      }
      const skillId = event.row.step.type === "skill" ? (event.row.step.skill ?? "") : ""
      const skillModifiers = event.row.step.type === "skill" ? modifiersFor(event.row.skill, event.time) : []
      // A composite casts each phase as its own segment, so only standalone
      // skills take their span from the cast-start event.
      if (!multiActionSegments.has(event.row.id))
        registerEnduranceRates(
          event.row.skill,
          event.time,
          skillInterruptPoint(event.row.step, event.row.skill, skills)?.time ?? resolveSkillCastTime(event.row.skill),
        )
      const cooldownDuration = event.row.skill ? skillCooldownDuration(event.row.skill, skillModifiers) : undefined
      const cooldownUses = skillCooldownUses(event.row.skill, event.time)
      const cooldownKey = skillCooldownKey(skillId, event.row.skill)
      resolvedRows.add(event.row)
      if (waitingCast?.row === event.row) waitingCast = undefined
      if (event.row.kind === "rotation" && event.row.step.type === "skill" && typeof cooldownDuration === "number")
        recordSkillCooldownCast(
          skillId,
          cooldownKey,
          event.time,
          cooldownDuration,
          cooldownUses,
          event.row.skill?.cooldownRecovery,
        )
      if (
        event.row.step.type === "skill" &&
        event.row.skill?.tags?.includes("MartialArts") &&
        event.row.skill.martialArt &&
        event.row.skill.weapon
      ) {
        currentMartialArt = event.row.skill.martialArt
        currentWeapon = event.row.skill.weapon
      }
      event.row.buffs = buffs
      event.row.debuffs = debuffs
      event.row.distance = distance
      event.row.currentHP = currentHP
      event.row.currentHPRatio = currentHPRatio
      event.row.targetHPRatio = targetHPRatio
      event.row.targetQiRatio = targetQiRatio
      event.row.resources = { ...resources }
      event.row.currentMartialArt = requirementState().currentMartialArt
      event.row.currentWeapon = requirementState().currentWeapon
      event.row.unconditionalDamageEffects = { ...unconditionalDamageEffects }
      const comboSkill = combos && comboId(event.row)
      const orderedInput = event.row.kind === "rotation" && event.row.step.type === "skill"
      if (combos && orderedInput) {
        const passes = requirementsAt(event.time)
        if (input.collectInterruptTimes) {
          const unavailable = combos.unavailable(event.time, passes)
          if (unavailable.length) event.row.unavailableComboSkills = unavailable
        }
        if (comboSkill) {
          if (combos.available(comboSkill, event.time, passes)) combos.use(comboSkill, event.time, true)
          else event.row.invalidCombo = true
        }
      }
      if (combos && event.row.step.type === "event" && event.row.step.event === "MartialArt")
        combos.use("", event.time, true)
      if (multiActionSegments.has(event.row.id)) {
        if (event.row.kind === "rotation") scheduleNextOrdered(event.row)
      } else {
        resolveStartBoundActionValues(
          event.row,
          event.row.actions.map((_action, actionIndex) => actionIndex),
        )
        event.row.modifierEffects = skillModifiers
        let baseCastTime =
          event.row.step.type === "event" && event.row.step.event === "Delay"
            ? Math.max(0, event.row.step.duration)
            : resolveSkillCastTime(event.row.skill, requirementState())
        const requestedDuration = resolveSkillStepCastTime(
          event.row.step,
          event.row.skill,
          skills,
          requirementState(),
          editableCastTimeMinimum(event.row.skill, rotation.steps, event.row.rotationIndex, skills),
        )
        if (requestedDuration !== undefined) baseCastTime = requestedDuration
        applyCastTimingModifiers(event.row, baseCastTime)
        if (event.row.kind === "rotation" && isSequentialStep(event.row.step)) scheduleNextOrdered(event.row)
      }
      if (combos && comboSkill && !event.row.invalidCombo && hasComboRule(comboSkill))
        combos.grant(
          comboSkill,
          event.time,
          () => event.row.startTime + event.row.effectiveCastTime,
          castTimingAdjuster(skillModifiers),
          requirementsAt(event.time),
          event.row.step.type === "skill" && event.row.step.hitModifier === "miss",
        )
      if (event.row.queuedFrom) {
        const lastActionTime = Math.max(
          0,
          ...event.row.actions.map(action => (typeof action.time === "number" ? action.time : 0)),
        )
        extendQueuedCast(
          event.row.queuedFrom,
          event.row.startTime + Math.max(event.row.effectiveCastTime, lastActionTime),
        )
      }
      if (event.row.skill?.attackResponse)
        registerResponse(event, event.row.skill, event.row.effectiveCastTime, skillModifiers)
      if (
        (resolveAction?.onCastEnd ||
          effectTriggersByEvent.has("skillEnd") ||
          innerWayTriggersByEvent.has("skillEnd")) &&
        event.row.step.type === "skill" &&
        !event.row.skill?.silent &&
        (event.row.kind === "rotation" || event.row.kind === "trigger")
      )
        events.push({
          kind: "castEnd",
          row: event.row,
          time: event.row.startTime + event.row.effectiveCastTime,
          sortOrder: [-2, event.row.order],
          // Keep Seasonal Edge's callback priority unchanged. Generic effects
          // follow final hits, before the next ordered cast starts.
          ...(effectTriggersByEvent.has("skillEnd") || innerWayTriggersByEvent.has("skillEnd")
            ? { castEndEffectOrder: [...event.sortOrder.slice(0, -1), 1, Number.MAX_SAFE_INTEGER] }
            : {}),
        })
      if (
        event.row.skill?.silent ||
        (!effectTriggersByEvent.has("skillStart") && !innerWayTriggersByEvent.has("skillStart")) ||
        event.row.step.type !== "skill" ||
        (event.row.kind !== "rotation" && event.row.kind !== "trigger")
      )
        continue
    }

    // Lifecycle triggers share the ordinary action executor without adding a stored or displayed action.
    const lifecycleAction = () => {
      switch (event.kind) {
        case "controlQiTransfer":
          return { type: "controlQiTransfer" }
        case "fixedQi":
          return { type: "fixedQi" }
        case "battleStart":
          return { type: "battleStart" }
        case "start":
        case "subActionStart":
          return { type: "skillStart" }
        case "castEnd":
          return { type: "skillEnd" }
        case "attackResponse":
          return { type: "attackResponse" }
        default:
          return event.row.actions[event.actionIndex ?? -1]
      }
    }
    const action: EditableObject | undefined = lifecycleAction()
    if (!action) continue
    if (event.row.kind === "dot" && event.row.step.type === "skill" && event.row.step.skill) {
      const active = activePeriodicEffects[periodicEffectKey("target", event.row.step.skill)]
      if (active?.expected) {
        active.expected.consumeTick(event.time)
        active.rows = active.rows.filter(row => row !== event.row)
      }
    }
    if (event.row.kind === "dot" && action.type === "damage" && action.damageScale === undefined) action.damageScale = 1
    // DOT cleanup tests whether a row has started. Apply actions can snapshot
    // accumulators or open recording windows, even when no damage is dealt.
    const captureAction =
      event.kind === "action" &&
      (keepHistory ||
        event.row.kind === "dot" ||
        action.type === "damage" ||
        action.type === "heal" ||
        action.type === "replay" ||
        action.type === "apply")
    if (captureAction)
      event.row.actionStates[event.actionIndex ?? -1] = {
        buffs,
        debuffs,
        distance,
        currentHP,
        currentHPRatio,
        targetHPRatio,
        targetQiRatio,
        resources: { ...resources },
        enduranceLost: enduranceLost(),
        currentMartialArt: responseContext ? responseContext.currentMartialArt : currentMartialArt,
        currentWeapon: responseContext ? responseContext.currentWeapon : currentWeapon,
        unconditionalDamageEffects,
        ...expectedDebuffSnapshot(
          event.time,
          event.row.kind === "dot" && event.row.step.type === "skill" ? event.row.step.skill : undefined,
        ),
      }
    const skillTags = event.row.actionSkillTags?.[event.actionIndex ?? -1] ?? event.row.skill?.tags ?? []
    const resolutionKey = actionResolutionKey(event.row, event.actionIndex ?? -1)
    const sampling = event.kind === "targetSample"
    const requirementPasses =
      !sampling && startResolvedActionRequirements.has(resolutionKey)
        ? startResolvedActionRequirements.get(resolutionKey) === true
        : evaluateRequirement(
            action.requirement,
            buffs,
            debuffs,
            skillTags,
            innerWayConditions,
            weapons,
            resources,
            requirementState(),
            { buffs: event.row.buffs, debuffs: event.row.debuffs },
          )
    if (!sampling && !requirementPasses) continue
    if (action.sweep && action.type === "inactive") continue
    let inRange = true
    if (
      evaluateDistance &&
      Array.isArray(action.hitbox) &&
      (sampling || !action.targetSamples) &&
      !(action.sweep && movement)
    ) {
      // A delayed trigger samples the actor's current position, even during another skill's locked aim.
      const sampleActor = sampling && event.row.kind === "trigger"
      const offset = movement && !sampleActor ? (movement.hitboxDistance ?? distanceAt(movement, event.time)) : distance
      if (Array.isArray(action.hitbox[0])) {
        // A manual Move stopped travel. Test the animated weapon against the new stationary position.
        inRange = stationaryContact(action, offset, targetRadius)
      } else {
        const [low, high] = contactBounds(action, targetRadius)
        inRange = action.strictHitbox ? low < offset && offset < high : low <= offset && offset <= high
      }
      const mark = action.markedRange as { effect: string; distance: number } | undefined
      if (mark && debuffs.has(mark.effect) && Math.abs(offset) <= mark.distance) inRange = true
    }
    if (sampling) {
      // Retain each route's union of eligible targets until settlement.
      if (!startResolvedActionRequirements.get(resolutionKey))
        startResolvedActionRequirements.set(resolutionKey, requirementPasses && inRange)
      continue
    }
    const skillKey = event.row.step.type === "skill" ? (event.row.step.skill ?? "") : event.row.step.event
    if (
      combos &&
      action.type === "damage" &&
      event.row.kind === "rotation" &&
      !event.row.invalidCombo &&
      grantsOnHit(skillKey)
    ) {
      if (battleStarted && inRange) {
        landedComboHit = event.row
        grantComboEvent(skillKey, event.time, "hit")
      }
    }
    if (!inRange) {
      event.row.actions[event.actionIndex!] = { ...action, type: "inactive" }
      continue
    }
    // Keep the editor marker and prepull miss, but never resolve a hit before
    // combat. Even an unscored hit would advance outcome trackers and consume RNG.
    if (!battleStarted && (action.type === "damage" || action.type === "replay")) continue
    const queuedTrigger = action.type === "trigger" && typeof action.queueTime === "number"
    if (action.type === "trigger" && queuedTrigger) {
      if (!queuedTriggerKeys.has(resolutionKey)) continue
    } else if (
      action.type === "trigger" &&
      typeof action.sourceEffect === "string" &&
      buffs.get(action.sourceEffect)?.sourceRowId !== (event.row.sourceRowId ?? event.row.id)
    )
      continue
    const actionCooldownKey = `action:${skillKey}:${event.actionIndex ?? -1}`
    if (typeof action.cooldown === "number" && (cooldowns[actionCooldownKey] ?? 0) > event.time) continue
    if (action.type === "apply" && typeof action.value === "string" && (cooldowns[action.value] ?? 0) > event.time)
      continue
    if (event.kind === "action") {
      if (captureAction) event.row.actionStates[event.actionIndex ?? -1].combatOrder = nextCombatActionOrder
      nextCombatActionOrder++
    }
    outcomeMachine?.advance(event.time)
    const machineEffectCache = new Map<string, EditableObject[]>()
    const machineEffects = (name: string, stack: number) => {
      const key = `${name}:${stack}`
      const cached = machineEffectCache.get(key)
      if (cached) return cached
      const definition = getModifiedEffectDefinition(name, buffs, debuffs, skillTags)
      const effects = effectsForTrackedEffect(stack, definition)
        .filter(item =>
          evaluateRequirement(
            (item as EditableObject).requirement,
            buffs,
            debuffs,
            skillTags,
            innerWayConditions,
            weapons,
            resources,
            requirementState(),
          ),
        )
        .map(item => {
          const value = item as EditableObject
          return value.effect && typeof value.effect === "object" ? (value.effect as EditableObject) : value
        })
      machineEffectCache.set(key, effects)
      return effects
    }
    let machineDistributionIndex = -1
    if (outcomeMachine && event.kind === "action" && action.type === "damage") {
      const state = event.row.actionStates[event.actionIndex ?? -1]
      const distribution = outcomeMachine.distribution(machineEffects, event.row.outcomeMachineToken)
      if (!distribution.length) continue
      machineDistributionIndex = state.expectedEffects?.length ?? 0
      state.expectedEffects = [...(state.expectedEffects ?? []), distribution]
    }
    const beforeDamage = action.type === "damage" && effectTriggersByEvent.has("beforeDamage")
    let resolvedAction =
      captureAction && !beforeDamage ? resolveAction?.(event.row, event.actionIndex ?? -1) : undefined
    if (action.type === "clearCD" && typeof action.value === "string") {
      if (action.seconds === undefined) cooldowns[action.value] = event.time
      clearSkillCooldown(
        action.value,
        event.time,
        typeof action.charges === "number" ? action.charges : undefined,
        typeof action.seconds === "number" ? action.seconds : undefined,
      )
      continue
    }
    if (action.type === "move" && typeof action.distance === "number" && Number.isFinite(action.distance)) {
      movement = undefined
      walking = undefined
      distance = Math.max(0, action.distance)
      if (playback) recordPath(event.time)
      continue
    }
    if (action.type === "setHP") {
      if (typeof action.currentHP === "number" && Number.isFinite(action.currentHP)) setCurrentHP(action.currentHP)
      else if (typeof action.currentHPRatio === "number" && Number.isFinite(action.currentHPRatio))
        setCurrentHP(action.currentHPRatio * maxHP)
      continue
    }
    if (
      action.type === "setTargetHP" &&
      typeof action.targetHPRatio === "number" &&
      Number.isFinite(action.targetHPRatio)
    ) {
      targetHPRatio = Math.min(1, Math.max(0, action.targetHPRatio))
      continue
    }
    if (action.type === "setQi" && typeof action.targetQiRatio === "number" && Number.isFinite(action.targetQiRatio)) {
      targetQiRatio = Math.min(1, Math.max(0, action.targetQiRatio))
      targetQi = targetQiRatio * (qiProfile?.max ?? 100)
      resources = { ...resources, Qi: targetQiRatio * 100 }
      continue
    }
    if (action.type === "consume") {
      const targetEffects = action.target === "target" ? debuffs : buffs
      const valueObject =
        action.value && typeof action.value === "object" && !Array.isArray(action.value)
          ? (action.value as EditableObject)
          : undefined
      let value = startResolvedActionValues.has(resolutionKey)
        ? startResolvedActionValues.get(resolutionKey)
        : action.value
      if (
        !startResolvedActionValues.has(resolutionKey) &&
        valueObject?.operator === "first" &&
        Array.isArray(valueObject.operand)
      )
        value = valueObject.operand.find(candidate => typeof candidate === "string" && targetEffects.has(candidate))
      if (typeof value === "string") {
        const removedEffect = targetEffects.get(value)
        const next = consumeTrackedEffect(
          targetEffects,
          value,
          action.stack === "all" ? "all" : typeof action.stack === "number" ? action.stack : undefined,
        )
        if (action.target === "target") setDebuffs(next)
        else setBuffs(next)
        if (!next.has(value) || (next.get(value)?.isGlobalFallback && !removedEffect?.isGlobalFallback)) {
          const source = removedEffect?.sourceRowId ? rotationRows.get(removedEffect.sourceRowId) : undefined
          const hold = editableCastTimeOptions(source?.skill)
          if (source && action.target !== "target" && hold?.effect === value && hold.endOnEffectRemoval) {
            source.effectiveCastTime = Math.min(
              source.effectiveCastTime,
              event.time - source.startTime + (hold.recovery ?? 0),
            )
            updateNextOrdered(source)
          }
          const target = action.target === "target" ? "target" : "self"
          const key = periodicEffectKey(target, value)
          const activeEffect = activePeriodicEffects[key]
          if (activeEffect) {
            removePendingPeriodicRows(activeEffect, event.time, true)
            delete activePeriodicEffects[key]
          }
        }
      }
    }
    const enqueueTriggeredSkill = (
      skillId: string,
      sourceRowId?: string,
      attachedTriggerOrdinal?: number,
      triggerSource: "skill" | "setup" | "innerWay" = "skill",
      probability?: number,
      expectedBranch?: TimelineRow["expectedBranch"],
      triggerTags?: string[],
      replaySourceDamage?: number,
      suppressFallback = false,
      queuedFrom?: string,
      replaySourceActionIds?: string[],
      outcomeMachineToken?: string,
      sourceHitModifier?: RotationHitModifier,
      replaySourceQi?: number,
    ) => {
      const definition = skills[skillId]
      const triggeredSkill =
        definition && triggerTags?.length
          ? { ...definition, tags: [...(definition.tags ?? []), ...triggerTags] }
          : definition
      if (triggeredSkill) sourceRowId = damageSource(triggeredSkill, sourceRowId ?? event.row.id)
      const key = skillCooldownKey(skillId, triggeredSkill)
      if (!triggeredSkill) return false
      const uses = skillCooldownUses(triggeredSkill, event.time)
      if (compareTimelineTime(skillCooldownReadyAt(key, event.time, uses), event.time) > 0) return false
      const actions = Array.isArray(triggeredSkill.action) ? (triggeredSkill.action as EditableObject[]) : []
      const hitModifier = triggeredSkill.inheritHitModifier ? sourceHitModifier : undefined
      const step: RotationStep = { type: "skill", skill: skillId, ...(hitModifier ? { hitModifier } : {}) }
      const triggeredStartTime = event.time + (triggeredSkill.triggerPing ? skillPing(triggeredSkill) : 0)
      const derivedId = nextDerivedOrder++
      const derivedSortOrder = [...event.sortOrder, derivedId]
      const rowOrder = event.row.order + 10 + (event.actionIndex ?? 0) + 0.5
      const row: TimelineRow = {
        id: `trigger-${derivedId}`,
        kind: "trigger",
        ...(outcomeMachineToken ? { outcomeMachineToken } : {}),
        ...(expectedBranch ? { expectedBranch } : {}),
        sourceRowId,
        ...(queuedFrom ? { queuedFrom } : {}),
        triggerSource,
        buffSourceSkillTags: event.row.buffSourceSkillTags ?? skillTags,
        order: rowOrder,
        step,
        startTime: triggeredStartTime,
        distance,
        currentHP,
        currentHPRatio,
        targetHPRatio,
        targetQiRatio,
        resources: { ...resources },
        enduranceLost: enduranceLost(),
        currentMartialArt,
        currentWeapon,
        effectiveCastTime: resolveSkillCastTime(triggeredSkill, requirementState()),
        skill: triggeredSkill,
        actions: actions.map(item =>
          Object.assign(
            {},
            item,
            item.type === "replay" && replaySourceDamage !== undefined ? { replaySourceDamage } : {},
            item.type === "replay" && replaySourceQi ? { replaySourceQi } : {},
            item.type === "replay" && replaySourceActionIds ? { replaySourceActionIds } : {},
            probability !== undefined && item.type === "damage"
              ? { damageScale: Number(item.damageScale ?? 1) * probability, hitProbability: probability }
              : {},
            authoredHitOverride(item, hitModifier),
            triggeredFlightTiming(item, distance - targetRadius),
          ),
        ),
        buffs,
        debuffs,
        modifierEffects: [],
        actionStates: {},
      }
      if (
        triggeredSkill.attackResponse?.fallback &&
        !suppressFallback &&
        nextAttackAt(event.time, undefined, true) === undefined
      )
        fallbackResponseRows.add(row)
      rows.push(row)
      if (responseContext) responseContexts.set(row, responseContext)
      events.push({ time: triggeredStartTime, sortOrder: [...derivedSortOrder, 0], kind: "start", row })
      row.actions.forEach((item, index) => {
        queueTargetSamples(row, index, derivedSortOrder)
        events.push({
          time: triggeredStartTime + (typeof item.time === "number" ? item.time : 0),
          sortOrder: [...derivedSortOrder, 1, index],
          kind: item.growingRing ? "ringLaunch" : "action",
          row,
          actionIndex: index,
        })
        if (
          item.type === "trigger" &&
          typeof item.queueTime === "number" &&
          Number.isFinite(item.queueTime) &&
          item.queueTime >= 0
        )
          events.push({
            time: triggeredStartTime + item.queueTime,
            sortOrder: [...derivedSortOrder, 1, index, -1],
            kind: "queueTrigger",
            row,
            actionIndex: index,
          })
      })
      // A former direct trigger can now fire from a stack threshold. Keep its saved anchors.
      let attachmentSource = sourceRowId
      if (
        attachedTriggerOrdinal === undefined &&
        triggeredAttachments.has(event.row.id) &&
        skillInterruptPoint(event.row.step, event.row.skill, skills)?.legacyTriggerSkillId === skillId
      ) {
        attachmentSource = event.row.id
        attachedTriggerOrdinal = 0
      }
      if (attachmentSource && attachedTriggerOrdinal !== undefined) {
        ;(triggeredAttachments.get(attachmentSource) ?? [])
          .filter(attachment => attachment.target.trigger === attachedTriggerOrdinal)
          .forEach(attachment => {
            directAttachments.set(row.id, [...(directAttachments.get(row.id) ?? []), attachment])
            const targetTime =
              attachment.target.action === "start"
                ? row.startTime
                : row.startTime + Number(row.actions[attachment.target.action]?.time ?? 0)
            const targetSortOrder =
              attachment.target.action === "start"
                ? [...derivedSortOrder, 0]
                : [...derivedSortOrder, 1, attachment.target.action]
            const targetDisplayOrder =
              attachment.target.action === "start" ? row.order : row.order + 10 + attachment.target.action
            queueAttachedEvent(attachment, targetTime, targetSortOrder, targetDisplayOrder)
          })
      }
      if (typeof triggeredSkill.cooldown === "number")
        recordSkillCooldownCast(
          skillId,
          key,
          triggeredStartTime,
          triggeredSkill.cooldown,
          uses,
          triggeredSkill.cooldownRecovery,
        )
      return true
    }
    const resolveMaxStackApplication = (
      name: string,
      definition: EffectDefinition,
      resultingStack: number,
      target: "self" | "target" | "player",
      sourceRowId: string,
      playerRecipientIndex?: number,
    ) => {
      const threshold = maxStackActionFor(resultingStack, definition.maxStack, definition.onMaxStack)
      if (!threshold) return false
      const remaining = new Map(target === "target" ? debuffs : buffs)
      const effectId = effectKey(name, playerRecipientIndex)
      const active = remaining.get(effectId)
      const fallback = active?.isGlobalFallback ? active : active?.globalFallback
      if (fallback) remaining.set(effectId, fallback)
      else remaining.delete(effectId)
      if (target === "target") setDebuffs(remaining)
      else setBuffs(remaining)
      const key = periodicEffectKey(target, name, playerRecipientIndex)
      const periodic = activePeriodicEffects[key]
      if (periodic) removePendingPeriodicRows(periodic, event.time, true)
      delete activePeriodicEffects[key]
      accumulatorStates.delete(name)
      if (definition.cooldown !== undefined) cooldowns[name] = event.time + definition.cooldown
      enqueueTriggeredSkill(
        threshold.trigger,
        sourceRowId,
        undefined,
        "skill",
        undefined,
        undefined,
        threshold.triggerTags,
        undefined,
        false,
        undefined,
        undefined,
        undefined,
        event.row.step.type === "skill" ? event.row.step.hitModifier : undefined,
      )
      return true
    }
    const emitCustomEvent = (eventName: string) => {
      for (const activeBuff of buffs.values()) {
        const definition = effectDefinitions[activeBuff.name]
        const accumulator = accumulatorStates.get(activeBuff.name)
        if (!accumulator || (accumulator.expiresAt !== undefined && accumulator.expiresAt <= event.time)) continue
        for (const listener of definition?.listen ?? []) {
          if (listener.event !== eventName) continue
          const maxTriggers = Math.max(0, Math.floor(listener.maxTriggers ?? Number.POSITIVE_INFINITY))
          if (accumulator.firedTriggers >= maxTriggers || accumulator.nextReadyAt > event.time) continue
          if (accumulator.accumulated < accumulator.threshold) continue
          const triggerAction = listener.action
          if (triggerAction?.type !== "trigger" || typeof triggerAction.value !== "string") continue
          const previousTriggers = accumulator.firedTriggers
          while (accumulator.accumulated >= accumulator.threshold && accumulator.firedTriggers < maxTriggers) {
            if (!enqueueTriggeredSkill(triggerAction.value, accumulator.sourceRowId)) break
            accumulator.firedTriggers += 1
            accumulator.accumulated = definition.accumulator?.preserveRemainder
              ? accumulator.accumulated - accumulator.threshold
              : 0
            if (!definition.accumulator?.preserveRemainder || (listener.cooldown ?? 0) > 0) break
          }
          if (accumulator.firedTriggers === previousTriggers) continue
          if (Number.isFinite(maxTriggers))
            setBuffs(
              mapTrackedEffects(buffs, effect =>
                effect.name === activeBuff.name && effect.playerRecipientIndex === activeBuff.playerRecipientIndex
                  ? { ...effect, remainingTriggers: Math.max(0, maxTriggers - accumulator.firedTriggers) }
                  : effect,
              ),
            )
          accumulator.nextReadyAt = event.time + Math.max(0, listener.cooldown ?? 0)
        }
      }
    }
    const isFirstDamageAction = () => {
      const stage = multiActionSegments
        .get(event.row.id)
        ?.find(segment => segment.actionIndexes.includes(event.actionIndex ?? -1))
      const firstDamageIndex = stage
        ? stage.actionIndexes.find(index => event.row.actions[index]?.type === "damage")
        : event.row.actions.findIndex(entry => entry.type === "damage")
      return event.actionIndex === firstDamageIndex
    }
    const accumulateEventValue = (eventName: string, amount: number) => {
      if (eventName === "overheal") amount *= input.benchmarkOverhealRatio ?? 1
      if (!(amount > 0)) return
      for (const activeBuff of buffs.values()) {
        const definition = getModifiedEffectDefinition(activeBuff.name, buffs, debuffs, skillTags)
        const accumulatorDefinition = definition?.accumulator
        if (!accumulatorDefinition || accumulatorDefinition.event !== eventName) continue
        if (
          !evaluateRequirement(
            accumulatorDefinition.requirement,
            buffs,
            debuffs,
            skillTags,
            innerWayConditions,
            weapons,
            resources,
            requirementState(),
          )
        )
          continue
        if (accumulatorDefinition.oncePerSkill && !isFirstDamageAction()) continue
        let accumulator = accumulatorStates.get(activeBuff.name)
        if (
          !accumulator &&
          typeof accumulatorDefinition.threshold === "number" &&
          accumulatorDefinition.threshold > 0
        ) {
          accumulator = {
            threshold: accumulatorDefinition.threshold,
            accumulated: 0,
            firedTriggers: 0,
            nextReadyAt: event.time,
            sourceRowId: activeBuff.sourceRowId ?? event.row.id,
            expiresAt: activeBuff.expiresAt,
          }
          accumulatorStates.set(activeBuff.name, accumulator)
        }
        if (!accumulator) continue
        const configuredAmount = accumulatorDefinition.amount
        let increment: unknown
        switch (typeof configuredAmount) {
          case "undefined":
            increment = amount
            break
          case "number":
            increment = configuredAmount
            break
          default:
            increment = resolveSwitchValue(configuredAmount, requirementState())
        }
        if (typeof increment !== "number" || !Number.isFinite(increment) || increment <= 0) continue
        accumulator.accumulated += increment
        if (accumulatorDefinition.checkEvent) emitCustomEvent(accumulatorDefinition.checkEvent)
      }
    }
    // Both replacement and expiry settle the same activation exactly once.
    const resolveRecording = (key: string, settlementSourceRowId: string, expectedId?: number) => {
      const recording = recordings.get(key)
      if (!recording || (expectedId !== undefined && recording.id !== expectedId)) return
      recordings.delete(key)
      if (recording.hasMatchedDamage || recording.sourceQi > 0)
        enqueueTriggeredSkill(
          recording.definition.action.value,
          settlementSourceRowId,
          undefined,
          "skill",
          undefined,
          undefined,
          undefined,
          recording.sourceDamage,
          false,
          undefined,
          recording.sourceActionIds,
          undefined,
          undefined,
          recording.sourceQi,
        )
    }
    const startRecording = (
      name: string,
      definition: EffectDefinition,
      target: "self" | "target" | "player",
      appliedEffect: TrackedEffect,
      sourceRowId: string,
      resetRecording = true,
    ) => {
      if (!definition.recording || appliedEffect.expiresAt === undefined) return
      const key = periodicEffectKey(target, name)
      const previous = resetRecording ? undefined : recordings.get(key)
      if (!previous) resolveRecording(key, sourceRowId)
      recordings.set(key, {
        id: nextRecordingId++,
        sourceDamage: previous?.sourceDamage ?? 0,
        sourceQi: previous?.sourceQi ?? 0,
        sourceActionIds: previous?.sourceActionIds ?? [],
        hasMatchedDamage: previous?.hasMatchedDamage ?? false,
        expiresAt: appliedEffect.expiresAt,
        definition: definition.recording,
      })
    }
    const applyTriggerAction = (
      triggerAction: EditableObject,
      triggerSource: "setup" | "innerWay",
      linkedDot?: string,
    ) => {
      // Multiple applications share one proc roll; expected mode retains each marginal distribution.
      if (triggerAction.type === "apply" && Array.isArray(triggerAction.value)) {
        const chance = resolveActionChance(triggerAction.chance)
        if (chance <= 0) return
        if (procRoll) {
          const key = `group:${event.row.sourceRowId ?? event.row.id}:${event.actionIndex}:${triggerSource}:${triggerAction.value.join(",")}`
          const occurrence = procOccurrences.get(key) ?? 0
          procOccurrences.set(key, occurrence + 1)
          if (procRoll(`${key}:${occurrence}`) >= chance) return
        }
        const groupDot = triggerAction.value.find(value => typeof value === "string" && dots[value]) as
          | string
          | undefined
        for (const value of triggerAction.value) {
          if (typeof value !== "string") throw new Error("Grouped applications require effect IDs.")
          applyTriggerAction(
            { ...triggerAction, value, chance: procRoll ? undefined : chance },
            triggerSource,
            groupDot,
          )
        }
        return
      }
      const hitProbability = typeof action.hitProbability === "number" ? action.hitProbability : 1
      if (triggerAction.type === "addResource" && typeof triggerAction.amount === "number" && hitProbability !== 1)
        triggerAction = { ...triggerAction, amount: triggerAction.amount * hitProbability }
      if (triggerAction.type === "addResource" && triggerAction.chance !== undefined) {
        const chance = resolveActionChance(triggerAction.chance)
        if (chance <= 0) return
        if (procRoll && chance < 1) {
          const key = `resource:${event.row.sourceRowId ?? event.row.id}:${event.actionIndex}:${triggerSource}:${triggerAction.value}`
          const occurrence = procOccurrences.get(key) ?? 0
          procOccurrences.set(key, occurrence + 1)
          if (procRoll(`${key}:${occurrence}`) >= chance) return
        } else if (!procRoll) {
          triggerAction = { ...triggerAction, amount: Number(triggerAction.amount) * chance }
        }
      }
      if (applyResourceAction(triggerAction, event.row, skillTags)) return
      if (triggerAction.type === "clearCD" && typeof triggerAction.value === "string") {
        if (triggerAction.seconds === undefined) cooldowns[triggerAction.value] = event.time
        clearSkillCooldown(
          triggerAction.value,
          event.time,
          typeof triggerAction.charges === "number" ? triggerAction.charges : undefined,
          typeof triggerAction.seconds === "number" ? triggerAction.seconds : undefined,
        )
        return
      }
      if (triggerAction.type === "consume" && typeof triggerAction.value === "string") {
        const targetEffects = triggerAction.target === "target" ? debuffs : buffs
        const next = consumeTrackedEffect(
          targetEffects,
          triggerAction.value,
          triggerAction.stack === "all"
            ? "all"
            : typeof triggerAction.stack === "number"
              ? triggerAction.stack
              : undefined,
        )
        if (triggerAction.target === "target") setDebuffs(next)
        else setBuffs(next)
        const remaining = next.get(triggerAction.value)
        if (!remaining || (remaining.isGlobalFallback && !targetEffects.get(triggerAction.value)?.isGlobalFallback)) {
          const target = triggerAction.target === "target" ? "target" : "self"
          const key = periodicEffectKey(target, triggerAction.value)
          const activeEffect = activePeriodicEffects[key]
          if (activeEffect) {
            removePendingPeriodicRows(activeEffect, event.time, true)
            delete activePeriodicEffects[key]
          }
        }
        return
      }
      if (triggerAction.type === "trigger" && typeof triggerAction.value === "string") {
        enqueueTriggeredSkill(triggerAction.value, event.row.sourceRowId ?? event.row.id, undefined, triggerSource)
        return
      }
      if (
        triggerAction.type !== "apply" ||
        typeof triggerAction.value !== "string" ||
        (cooldowns[triggerAction.value] ?? 0) > event.time ||
        (triggerAction.target === "target" && !battleStarted)
      )
        return
      const targetEffects = triggerAction.target === "target" ? debuffs : buffs
      const periodicTarget = triggerAction.target === "target" ? "target" : "self"
      const definition = getModifiedEffectDefinition(triggerAction.value, buffs, debuffs, skillTags)
      const applicationSource = damageSource(definition, event.row.sourceRowId ?? event.row.id)
      const duration = applicationDuration(
        typeof triggerAction.duration === "number" ? triggerAction.duration : definition.duration,
        triggerAction.target,
        event.row,
        skillTags,
      )
      const baseStack = typeof triggerAction.stack === "number" ? triggerAction.stack : 1
      const conditionalBranch =
        event.row.expectedBranch?.effect === triggerAction.value ? event.row.expectedBranch.id : undefined
      if (triggerAction.chance !== undefined || conditionalBranch !== undefined) {
        const chance = resolveActionChance(triggerAction.chance)
        if (chance <= 0) return
        if (procRoll) {
          const key = `${event.row.sourceRowId ?? event.row.id}:${event.row.step.type === "skill" ? event.row.step.skill : "event"}:${event.actionIndex}:${triggerSource}:${triggerAction.value}`
          const occurrence = procOccurrences.get(key) ?? 0
          procOccurrences.set(key, occurrence + 1)
          if (procRoll(`${key}:${occurrence}`) >= chance) return
        } else {
          const periodic = definition.periodic
          if (!periodic && triggerAction.target === "target" && duration && definition.refresh !== false) {
            const active = targetEffects.get(triggerAction.value)
            if (active?.persistent && !active.isGlobalFallback) return
            const stackRules = definition.stackEffects?.flat() ?? definition.effect ?? []
            if (
              definition.action?.length ||
              stackRules.some(
                rule => !rule || typeof rule !== "object" || Object.keys(rule).some(key => key !== "effect"),
              )
            )
              throw new Error("Chance debuffs support unconditional damage effects only.")
            let expected = expectedDebuffs.get(triggerAction.value)
            if (!expected) {
              const dot = linkedDot ? effectDefinitions[linkedDot] : undefined
              const periodic = dot?.periodic
              let tickOrigin: number | null | undefined = linkedDot ? undefined : null
              if (periodic?.expectedTickAlignment === "battle")
                tickOrigin = battleStartTime < 0 ? null : battleStartTime
              expected = {
                tracker: new ExpectedPeriodicTracker(
                  periodic?.interval ?? 1,
                  periodic?.firstTick ?? periodic?.interval ?? 1,
                  tickOrigin,
                  input.expectedPeriodicStorage,
                  periodic?.tickOnExpire !== false,
                  dot?.duration,
                ),
                definition,
                linkedDot,
                coverageTime: event.time,
                maxStackSeconds: active?.isGlobalFallback ? Math.max(0, event.time - battleStartTime) : 0,
                globalFallback: active?.isGlobalFallback ? active : undefined,
              }
              expectedDebuffs.set(triggerAction.value, expected)
            }
            expected.definition = definition
            if (keepHistory && definition.showCoverage && battleStartTime >= 0)
              expected.maxStackSeconds += expectedMaxStackDuration(
                expected,
                Math.max(battleStartTime, expected.coverageTime),
                event.time,
              )
            expected.coverageTime = event.time
            expected.tracker.apply(
              event.time,
              chance * hitProbability,
              duration,
              definition.maxStack ?? 1,
              baseStack,
              triggerAction.value,
            )
            return
          }
          if (
            event.row.kind === "dot" ||
            !dots[triggerAction.value] ||
            triggerAction.target !== "target" ||
            !duration ||
            !periodic?.interval ||
            periodic.resetOnRefresh ||
            definition.refresh === false
          )
            throw new Error("Chance applications require a refreshing target DOT with a preserved cadence.")
          const key = periodicEffectKey("target", triggerAction.value)
          const activeEffect: ActivePeriodicEffect = activePeriodicEffects[key] ?? {
            definition,
            appliedAt: event.time,
            expiresAt: event.time + duration,
            sourceRowId: applicationSource,
            rows: [],
          }
          activeEffect.expected ??= new ExpectedPeriodicTracker(
            periodic.interval,
            periodic.firstTick ?? periodic.interval,
            periodic.expectedTickAlignment === "battle" ? (battleStartTime < 0 ? null : battleStartTime) : undefined,
            input.expectedPeriodicStorage,
            periodic.tickOnExpire !== false,
          )
          const emittedBranch = `threshold-${nextDerivedOrder++}`
          const thresholdProbability = activeEffect.expected.apply(
            event.time,
            conditionalBranch !== undefined ? chance : chance * hitProbability,
            duration,
            definition.maxStack ?? 1,
            baseStack,
            applicationSource,
            definition.onMaxStack,
            emittedBranch,
            conditionalBranch,
          )
          activeEffect.expiresAt = event.time + duration
          activeEffect.definition = definition
          activeEffect.schedulerRow = event.row
          removePendingPeriodicRows(activeEffect, event.time, true)
          activePeriodicEffects[key] = activeEffect
          schedulePeriodicActions(
            triggerAction.value,
            activeEffect,
            event.time,
            event.sortOrder,
            event.row.order + (event.actionIndex ?? 0),
            true,
          )
          scheduleExpectedExpiration(triggerAction.value, activeEffect, event.sortOrder)
          if (conditionalBranch === undefined)
            mergeTinyExpectedStates(triggerAction.value, activeEffect, event.time, event.sortOrder)
          if (thresholdProbability > 0 && definition.onMaxStack)
            enqueueTriggeredSkill(
              definition.onMaxStack.trigger,
              event.row.sourceRowId ?? event.row.id,
              undefined,
              "skill",
              thresholdProbability,
              { effect: triggerAction.value, id: emittedBranch },
              definition.onMaxStack.triggerTags,
            )
          return
        }
      }
      const additional =
        triggerAction.additionalStack &&
        typeof triggerAction.additionalStack === "object" &&
        !Array.isArray(triggerAction.additionalStack)
          ? (triggerAction.additionalStack as EditableObject)
          : undefined
      const additionalStack =
        additional &&
        evaluateRequirement(
          additional.requirement,
          buffs,
          debuffs,
          skillTags,
          innerWayConditions,
          weapons,
          resources,
          requirementState(),
        )
          ? typeof additional.stack === "number"
            ? additional.stack
            : 1
          : 0
      const fallbackSourceRowId =
        event.row.step.type === "event" ? event.row.id : (event.row.sourceRowId ?? event.row.id)
      const collection = boostDamageCollection(
        undefined,
        triggerAction.value,
        typeof triggerAction.boostDamageSource === "string" ? buffs.get(triggerAction.boostDamageSource) : undefined,
        damageSource(
          definition,
          (definition.parentEffect ? buffs.get(definition.parentEffect)?.sourceRowId : undefined) ??
            fallbackSourceRowId,
        ),
      )
      const active = targetEffects.get(triggerAction.value)
      const existing = active?.isGlobalFallback ? undefined : active
      if (existing && triggerAction.reapply === false) return
      if (
        resolveMaxStackApplication(
          triggerAction.value,
          definition,
          (existing?.stack ?? 0) + baseStack + additionalStack,
          periodicTarget,
          collection.sourceRowId,
        )
      )
        return
      const next = applyTrackedEffect(
        targetEffects,
        triggerAction.value,
        baseStack + additionalStack,
        duration,
        event.time,
        definition.maxStack,
        definition.refresh !== false,
        collection.sourceRowId,
        collection.collectBoostDamage,
        undefined,
        finiteListenerTriggerLimit(definition),
      )
      if (triggerAction.target === "target") {
        setDebuffs(next)
        if (controlTransfer && next.has(triggerAction.value)) notifyControl(triggerAction.value, event)
      } else setBuffs(next)
      const appliedEffect = next.get(triggerAction.value as string)
      if (appliedEffect && periodicTarget === "self") combos?.applyBuff(triggerAction.value, event.time)
      if (definition.periodic && appliedEffect) {
        const key = periodicEffectKey(periodicTarget, triggerAction.value)
        const effectSourceRowId = applicationSource
        if (existing && activePeriodicEffects[key] && definition.refresh !== false) {
          transferAndReschedulePeriodicEffect(
            triggerAction.value,
            periodicTarget,
            definition,
            appliedEffect.expiresAt ?? Number.POSITIVE_INFINITY,
            event.time,
            effectSourceRowId,
            event.sortOrder,
            event.row.order + (event.actionIndex ?? 0),
            definition.periodic?.resetOnRefresh === true,
          )
        } else if (!existing || !activePeriodicEffects[key]) {
          const activeEffect: ActivePeriodicEffect = {
            definition,
            appliedAt: event.time,
            expiresAt: appliedEffect.expiresAt ?? Number.POSITIVE_INFINITY,
            sourceRowId: effectSourceRowId,
            rows: [],
          }
          activePeriodicEffects[key] = activeEffect
          schedulePeriodicActions(
            triggerAction.value,
            activeEffect,
            event.time,
            event.sortOrder,
            event.row.order + (event.actionIndex ?? 0),
            true,
          )
        }
      }
      if (appliedEffect) {
        startRecording(
          triggerAction.value,
          definition,
          periodicTarget,
          appliedEffect,
          collection.sourceRowId,
          triggerAction.resetRecording !== false,
        )
        enqueueEffectActions(
          triggerAction.value,
          definition,
          event.time,
          collection.sourceRowId,
          event.sortOrder,
          event.row.order + (event.actionIndex ?? 0),
          periodicTarget,
          appliedEffect.expiresAt,
        )
        if (definition.cooldown !== undefined) cooldowns[triggerAction.value] = event.time + definition.cooldown
      }
    }
    const runEffectTriggers = (triggerEvent: string, tracked = false) => {
      ;(effectTriggersByEvent.get(triggerEvent)?.[tracked ? "owned" : "permanent"] ?? []).forEach(
        ({ triggerIndex, trigger, owner, actions: runnable }) => {
          if (owner && !buffs.has(owner)) return
          if (event.kind === "subActionStart" && !trigger.includeSubActions) return
          if (trigger.oncePerSkill) {
            if (action.type !== "damage" || (!procRoll && action.hitProbability !== undefined)) return
            if (!isFirstDamageAction()) return
          }
          const maxTriggers = typeof trigger.maxTriggers === "number" ? trigger.maxTriggers : Infinity
          const windowSeconds = typeof trigger.triggerWindow === "number" ? trigger.triggerWindow : 0
          const recent = windowSeconds > 0 ? (effectTriggerWindows.get(triggerIndex) ?? []) : undefined
          if (recent) {
            while (recent.length && compareTimelineTime(recent[0] + windowSeconds, event.time) <= 0) recent.shift()
          }
          const triggerCount = recent?.length ?? effectTriggerCounts.get(triggerIndex) ?? 0
          if (
            triggerCount >= maxTriggers ||
            (effectTriggerCooldowns.get(triggerIndex) ?? 0) > event.time ||
            !evaluateRequirement(
              trigger.requirement,
              buffs,
              debuffs,
              skillTags,
              innerWayConditions,
              weapons,
              resources,
              requirementState(),
            )
          )
            return
          // A trigger's actions run in order in this one pass, so a `consume` ahead of a
          // `trigger` completes before the triggered row is queued. Ordering by
          // timestamp cannot do that: two damage actions sharing a timestamp would both
          // see the buff before either queued row removed it.
          if (runnable.length) {
            for (const triggerAction of runnable) applyTriggerAction(triggerAction, "setup")
            if (recent) {
              recent.push(event.time)
              effectTriggerWindows.set(triggerIndex, recent)
            } else if (Number.isFinite(maxTriggers)) effectTriggerCounts.set(triggerIndex, triggerCount + 1)
            if (typeof trigger.cooldown === "number" && trigger.cooldown > 0)
              effectTriggerCooldowns.set(triggerIndex, event.time + trigger.cooldown)
          }
        },
      )
    }
    const runInnerWayTriggers = (
      triggerEvent: "damage" | "heal" | "takeDamage" | "damageOutcome" | "skillStart" | "skillEnd",
      row?: TimelineRow,
    ) => {
      ;(innerWayTriggersByEvent.get(triggerEvent) ?? []).forEach(
        ({ rule, actions: triggerActions, actionCount, outcomes }) => {
          const requirement = rule.requirement ?? rule.trigger?.requirement
          if (
            !evaluateRequirement(
              requirement,
              buffs,
              debuffs,
              skillTags,
              innerWayConditions,
              weapons,
              resources,
              requirementState(),
              // Rows carry the effect state as it was when the skill started, which is
              // what a resolveAt: "skillStart" element reads.
              row ? { buffs: row.buffs, debuffs: row.debuffs } : undefined,
            )
          )
            return
          if (triggerEvent === "damageOutcome") {
            const probability = outcomes.reduce<number>(
              (total, outcome) => total + (resolvedAction?.outcomeRates?.[outcome] ?? 0),
              0,
            )
            let tracker = outcomeResourceCooldowns.get(rule)
            if (!tracker) outcomeResourceCooldowns.set(rule, (tracker = new OutcomeCooldownTracker()))
            const proc = tracker.resolve(event.time, probability, Number(rule.trigger?.cooldown ?? 0))
            if (proc > 0)
              for (const action of triggerActions) {
                const resourceAction = action as EditableObject
                applyTriggerAction({ ...resourceAction, amount: Number(resourceAction.amount) * proc }, "innerWay")
              }
            return
          }
          const hitWindow = rule.trigger?.hitWindow as { count: number; seconds: number } | undefined
          const triggerCooldown = rule.trigger?.cooldown
          let triggerState: { hits: number[]; readyAt: number } | undefined
          if (hitWindow || typeof triggerCooldown === "number") {
            triggerState = innerWayTriggerStates.get(rule)
            if (!triggerState) {
              triggerState = { hits: [], readyAt: Number.NEGATIVE_INFINITY }
              innerWayTriggerStates.set(rule, triggerState)
            }
            if (hitWindow) {
              // Expected probability-weighted rows do not count, even at probability one.
              // Sampled timelines contain concrete successful procs and may count those hits.
              if (action.type !== "damage" || (!procRoll && action.hitProbability !== undefined)) return
              if (
                !Number.isInteger(hitWindow.count) ||
                hitWindow.count < 1 ||
                !Number.isFinite(hitWindow.seconds) ||
                hitWindow.seconds < 0
              )
                return
              triggerState.hits = triggerState.hits.filter(
                time => compareTimelineTime(time, event.time - hitWindow.seconds) >= 0,
              )
              triggerState.hits.push(event.time)
              if (triggerState.hits.length > hitWindow.count) triggerState.hits.shift()
              if (triggerState.hits.length < hitWindow.count) return
            }
            if (compareTimelineTime(event.time, triggerState.readyAt) < 0) return
          }
          triggerActions.forEach(triggerAction => applyTriggerAction(triggerAction, "innerWay"))
          if (triggerState && typeof triggerCooldown === "number" && triggerCooldown > 0 && actionCount > 0)
            triggerState.readyAt = event.time + triggerCooldown
        },
      )
    }
    const flushMachine = () => {
      if (!outcomeMachine) return
      for (const emission of outcomeMachine.drainEmissions()) {
        enqueueTriggeredSkill(
          emission.skill,
          emission.source,
          undefined,
          "innerWay",
          emission.probability,
          undefined,
          undefined,
          undefined,
          false,
          undefined,
          undefined,
          emission.token,
        )
      }
      queueMachineWake(event.row)
    }
    if (beforeDamage) {
      runEffectTriggers("beforeDamage")
      runEffectTriggers("beforeDamage", true)
      Object.assign(event.row.actionStates[event.actionIndex ?? -1], { buffs, debuffs, unconditionalDamageEffects })
      resolvedAction = resolveAction?.(event.row, event.actionIndex ?? -1)
    }
    if (action.type === "outcomeMachineWake") {
      machineWake = undefined
      flushMachine()
      continue
    }
    if (event.kind === "battleStart") {
      runEffectTriggers("battleStart")
      runEffectTriggers("battleStart", true)
      continue
    }
    if (event.kind === "start" || action.type === "skillStart") {
      runEffectTriggers("skillStart")
      if (event.kind !== "subActionStart") runInnerWayTriggers("skillStart", event.row)
      runEffectTriggers("skillStart", true)
      continue
    }
    onResourceSpent = (resource, amount) => accumulateEventValue(`resourceSpent:${resource}`, amount)
    if (
      applyResourceAction(
        action,
        event.row,
        skillTags,
        captureAction ? event.row.actionStates[event.actionIndex ?? -1] : undefined,
      )
    ) {
      if (typeof action.cooldown === "number") cooldowns[actionCooldownKey] = event.time + action.cooldown
      continue
    }
    if (action.type === "useMedicine") {
      if (battleStarted && compareTimelineTime(event.time, battleStartTime) >= 0) {
        runEffectTriggers("useMedicine")
        runEffectTriggers("useMedicine", true)
      }
      continue
    }
    if (
      action.type === "switchMartialArt" &&
      typeof action.martialArt === "string" &&
      input.martialArtState?.[action.martialArt as WeaponId]?.weapon
    ) {
      const changed = currentMartialArt !== action.martialArt
      currentMartialArt = action.martialArt as WeaponId
      currentWeapon = input.martialArtState?.[currentMartialArt]?.weapon
      if (changed) {
        runEffectTriggers("martialArtSwitch")
        runEffectTriggers("martialArtSwitch", true)
      }
      continue
    }
    if (event.kind === "castEnd") {
      runEffectTriggers("skillEnd")
      runInnerWayTriggers("skillEnd", event.row)
      runEffectTriggers("skillEnd", true)
      continue
    }
    if (event.kind === "attackResponse") {
      const { successCastTime, successRecovery: recoveryValue, onSuccess } = event.response!
      if (!onSuccess) continue
      const recovery =
        typeof recoveryValue === "number" ? recoveryValue : resolveSwitchValue(recoveryValue, requirementState())
      const castTime =
        successCastTime ?? (typeof recovery === "number" ? event.time + recovery - event.row.startTime : undefined)
      if (typeof castTime === "number" && Number.isFinite(castTime) && nextOrderedEvent?.row === event.row) {
        event.row.effectiveCastTime = castTime
        updateNextOrdered(event.row)
      }
      runEffectTriggers("attackResponse")
      runEffectTriggers("attackResponse", true)
      enqueueTriggeredSkill(
        onSuccess,
        event.row.sourceRowId ?? event.row.id,
        undefined,
        "skill",
        undefined,
        undefined,
        undefined,
        undefined,
        true,
      )
      continue
    }
    if (action.type === "takeDamage" && typeof action.damage === "number" && Number.isFinite(action.damage)) {
      const activeResponses = responseWindows.filter(
        ({ startTime, endTime }) =>
          compareTimelineTime(event.time, startTime) >= 0 && compareTimelineTime(event.time, endTime) <= 0,
      )
      // A Take Damage action is an incoming attack even when its resolved HP loss is zero.
      // This lets zero-damage manual events activate responses.
      // Overlapping windows can avoid the same attack, but cannot award its
      // response twice. Attribute it to the most recently started action.
      const response = activeResponses.findLast(window => window.response.onSuccess)
      if (response) queueAttackResponse(response, event.time, event.sortOrder)
      const incomingDamage = Math.max(0, action.damage)
      // Incoming attacks use the pre-hit HP and stacks, before takeDamage triggers.
      const incomingEffects = [
        ...setupEffects,
        ...innerWayRules,
        ...[...buffs.values()].flatMap(tracked =>
          effectsForTrackedEffect(tracked.stack, getModifiedEffectDefinition(tracked.name, buffs, debuffs, skillTags)),
        ),
      ]
      let directDamageReduction = 0
      for (const rule of incomingEffects) {
        if (!rule || typeof rule !== "object" || Array.isArray(rule)) continue
        const effectRule = rule as EditableObject
        const effect = (effectRule.effect ?? effectRule) as EditableObject
        if (effect.directDamageReduction === undefined) continue
        if (
          !evaluateRequirement(
            effectRule.requirement,
            buffs,
            debuffs,
            skillTags,
            innerWayConditions,
            weapons,
            resources,
            requirementState(),
          )
        )
          continue
        const value = effect.directDamageReduction
        directDamageReduction +=
          typeof value === "number"
            ? value
            : (resolveSegmentValue(value, { currentHPPercentage: currentHPRatio * 100 }) ?? 0)
      }
      const reducedIncomingDamage = incomingDamage * Math.max(0, 1 - directDamageReduction)
      const resolvedDamage = activeResponses.length
        ? 0
        : (resolveAction?.resolveIncomingDamage?.(reducedIncomingDamage, event.time) ?? reducedIncomingDamage)
      action.damage = resolvedDamage
      // A manually authored zero-damage event is still a Take Damage event. A
      // positive attack that a defense avoids remains excluded from damage-taken
      // effects; its response rewards are delivered by the attackResponse event.
      const applyTakeDamageEffects =
        resolvedDamage > 0 ||
        (incomingDamage === 0 && event.row.step.type === "event" && event.row.step.event === "TakeDamage")
      if (!applyTakeDamageEffects) continue
      const previousHP = currentHP
      setCurrentHP(currentHP - resolvedDamage)
      applyResourceEvent("takeDamage", event.time, previousHP - currentHP)
      const triggerStartedAt = import.meta.env.DEV ? startCalculationPhase() : 0
      runEffectTriggers("takeDamage")
      runInnerWayTriggers("takeDamage", event.row)
      runEffectTriggers("takeDamage", true)
      if (import.meta.env.DEV) finishCalculationPhase("effectTriggering", triggerStartedAt)
      continue
    }
    if (action.type === "resolveRecording" && typeof action.value === "string") {
      if (typeof action.recordingId === "number")
        resolveRecording(
          periodicEffectKey(action.target === "target" ? "target" : "self", action.value),
          event.row.sourceRowId ?? event.row.id,
          action.recordingId,
        )
      continue
    }
    const updateTargetQi = (ratio: number) => {
      targetQiRatio = ratio
      resources = { ...resources, Qi: ratio * 100 }
      if (ratio === 0) applyTriggerAction({ type: "apply", target: "target", value: "Exhausted" }, "setup")
    }
    if (event.kind === "controlQiTransfer") {
      if (!controlTransfer || !controlWindow || event.time !== controlWindow.deadline) continue
      const { lastUpdate } = controlWindow
      controlWindow = undefined
      if (compareTimelineTime(event.time, lastUpdate + controlTransfer.maxGap) > 0) continue
      const selfMax = resourceMaximums.SelfQi ?? 100
      resources = { ...resources, SelfQi: Math.min(selfMax, (resources.SelfQi ?? selfMax) + controlTransfer.amount) }
      targetQi = Math.max(0, targetQi - controlTransfer.amount)
      updateTargetQi(targetQi / (qiProfile?.max ?? 100))
      continue
    }
    if (event.kind === "fixedQi" && qiProfile) {
      targetQi = event.fixedQiRatio! * qiProfile.max
      updateTargetQi(event.fixedQiRatio!)
      continue
    }
    const settleTargetQi = (damage: number | undefined, indirect: boolean) => {
      if (!qiProfile || !damage || debuffs.has("Exhausted")) return
      if (!indirect && compareTimelineTime(event.time, qiImmuneUntil) < 0) return
      targetQi = Math.min(qiProfile.max, Math.max(0, targetQi - damage))
      const ratio = targetQi / qiProfile.max
      if (input.onQiCrossing && fixedQiRatio(ratio) !== fixedQiRatio(targetQiRatio))
        input.onQiCrossing({
          time: event.time - battleStartTime,
          sortOrder: [...event.sortOrder, -1],
          ratio: fixedQiRatio(ratio),
        })
      updateTargetQi(ratio)
      if (targetQi === 0) {
        qiImmuneUntil = (debuffs.get("Exhausted")?.expiresAt ?? event.time) + qiProfile.recoveryImmunity
      }
    }
    // Replays also dispatch normal damage, independently of outgoing calcpoint recovery.
    if (action.type === "damage" || action.type === "replay") runEffectTriggers("normalDamage")
    if (action.type === "replay") {
      if (resolvedAction?.damage && targetMaxHP && targetMaxHP > 0)
        targetHPRatio = targetRatioAfterDamage(targetHPRatio, resolvedAction.damage, targetMaxHP)
      settleTargetQi(resolvedAction?.qiDamage, true)
      continue
    }
    if (action.type === "damage") {
      // Timing-only editor runs have no damage resolver. Keep the contact
      // for defensive responses without inventing an HP loss.
      const selfDamage = !resolveAction && selfHitAtDistance(action, distance) ? 0 : resolvedAction?.selfDamage
      if (selfDamage !== undefined) {
        const actionIndex = event.row.actions.push({ type: "takeDamage", time: action.time, damage: selfDamage }) - 1
        events.push({
          kind: "action",
          time: event.time,
          row: event.row,
          actionIndex,
          sortOrder: [...event.sortOrder, 0],
        })
      }
      if ((resolvedAction?.selfRecovery ?? 0) > 0) setCurrentHP(currentHP + resolvedAction!.selfRecovery!)
      if ((resolvedAction?.damage ?? 0) > 0) {
        for (const rule of damageListeners) {
          const listener = rule.listen!
          if (
            (listenerCooldowns.get(rule) ?? -Infinity) > event.time ||
            !evaluateRequirement(
              listener.requirement ?? rule.requirement,
              buffs,
              debuffs,
              skillTags,
              innerWayConditions,
              weapons,
              resources,
              requirementState(),
            )
          )
            continue
          const trigger = listener.action as EditableObject | undefined
          const parameter = trigger?.parameter as EditableObject | undefined
          if (
            trigger?.type !== "trigger" ||
            typeof trigger.value !== "string" ||
            parameter?.damage !== "event.damage" ||
            !skills[trigger.value]?.tags?.includes("Replayed")
          )
            continue
          if (
            enqueueTriggeredSkill(
              trigger.value,
              event.row.sourceRowId ?? event.row.id,
              undefined,
              "innerWay",
              undefined,
              undefined,
              undefined,
              resolvedAction!.damage,
              false,
              undefined,
              [`${event.row.id}:${event.actionIndex}`],
            )
          )
            listenerCooldowns.set(rule, event.time + Math.max(0, Number(listener.cooldown ?? 0)))
        }
      }
      for (const recording of recordings.values()) {
        if (compareTimelineTime(event.time, recording.expiresAt) >= 0) continue
        const matches = (requirement: unknown) =>
          evaluateRequirement(
            requirement,
            buffs,
            debuffs,
            skillTags,
            innerWayConditions,
            weapons,
            resources,
            requirementState(),
          )
        if (matches(recording.definition.requirement)) {
          recording.sourceDamage += resolvedAction?.damage ?? 0
          if (resolvedAction) recording.sourceActionIds.push(`${event.row.id}:${event.actionIndex}`)
          recording.hasMatchedDamage = true
        }
        if (resolvedAction?.qiDamage && targetQi > 0 && recording.definition.qi) {
          for (const rule of recording.definition.qi) {
            if (matches(rule.requirement))
              recording.sourceQi += Math.min(resolvedAction.qiDamage * rule.fraction, targetQi)
          }
        }
      }
      const triggerStartedAt = import.meta.env.DEV ? startCalculationPhase() : 0
      runEffectTriggers("damage")
      runInnerWayTriggers("damage", event.row)
      runInnerWayTriggers("damageOutcome", event.row)
      runEffectTriggers("damage", true)
      if (outcomeMachine && resolvedAction?.damage && battleStarted) {
        const cache = new Map<string, number>()
        const cost = outcomeMachine.settle(
          event.time,
          event.row.sourceRowId ?? event.row.id,
          requirement =>
            evaluateRequirement(
              requirement,
              buffs,
              debuffs,
              skillTags,
              innerWayConditions,
              weapons,
              resources,
              requirementState(),
            ),
          machineEffects,
          effects => {
            const key = JSON.stringify(effects)
            let probability = cache.get(key)
            if (probability === undefined) {
              probability =
                resolvedAction.outcomeRatesForState?.(effects, machineDistributionIndex)?.affinity ??
                resolvedAction.outcomeRates?.affinity ??
                0
              cache.set(key, probability)
            }
            return probability
          },
          resolvedAction.outcome,
          event.row.outcomeMachineToken,
        )
        if (cost > 0) {
          if (captureAction) event.row.actionStates[event.actionIndex ?? -1].hpCostRatio = cost
          setCurrentHP(hpAfterCost(currentHP, cost))
        }
        flushMachine()
      }
      if (procRoll || action.hitProbability === undefined) accumulateEventValue("damage", 1)
      if (event.row.expectedBranch) {
        const branch = event.row.expectedBranch
        const active = activePeriodicEffects[periodicEffectKey("target", branch.effect)]
        active?.expected?.releaseBranch(branch.id)
        if (active) mergeTinyExpectedStates(branch.effect, active, event.time, event.sortOrder)
      }
      if (import.meta.env.DEV) finishCalculationPhase("effectTriggering", triggerStartedAt)
      applyResourceEvent("damage", event.time, 0, Number(action.hitProbability ?? 1))
      if (resolvedAction?.damage && targetMaxHP && targetMaxHP > 0)
        targetHPRatio = targetRatioAfterDamage(targetHPRatio, resolvedAction.damage, targetMaxHP)
      settleTargetQi(resolvedAction?.qiDamage, event.row.kind === "dot" || skillTags.includes("DOT"))
    }
    if (action.type === "heal") {
      const resolvedHealing = resolvedAction?.healing
      if (resolvedHealing) {
        resolvedHealing.self.forEach(healing => {
          const rawHealing = typeof healing === "number" && Number.isFinite(healing) ? Math.max(0, healing) : 0
          const missingHP = Math.max(0, maxHP - currentHP)
          const effectiveHealing = Math.min(rawHealing, missingHP)
          const overhealing = Math.max(0, rawHealing - effectiveHealing)
          setCurrentHP(currentHP + effectiveHealing)
          accumulateEventValue("overheal", overhealing)
        })
        resolvedHealing.teammateOverhealContributions.forEach(healing =>
          accumulateEventValue("overheal", Math.max(0, healing)),
        )
      }
      const triggerStartedAt = import.meta.env.DEV ? startCalculationPhase() : 0
      runEffectTriggers("heal")
      runInnerWayTriggers("heal", event.row)
      runEffectTriggers("heal", true)
      if (import.meta.env.DEV) finishCalculationPhase("effectTriggering", triggerStartedAt)
    }
    if (action.type === "trigger" && typeof action.value === "string") {
      const chance = resolveActionChance(action.chance)
      if (chance <= 0) continue
      let probability = Number(action.hitProbability ?? 1) * chance
      let expectedBranch: TimelineRow["expectedBranch"]
      if (!procRoll && event.row.expectedExpiration) {
        const expiration = event.row.expectedExpiration
        expectedBranch = { effect: expiration.effect, id: `expiration-${nextDerivedOrder++}` }
        probability =
          activePeriodicEffects[periodicEffectKey("target", expiration.effect)]?.expected?.expire(
            expiration.time,
            expiration.source,
            chance,
            expectedBranch.id,
          ) ?? 0
        if (probability <= 0) continue
      }
      if (procRoll && chance < 1) {
        const key = `${event.row.sourceRowId ?? event.row.id}:${event.row.step.type === "skill" ? event.row.step.skill : "event"}:${event.actionIndex}:trigger:${action.value}`
        const occurrence = procOccurrences.get(key) ?? 0
        procOccurrences.set(key, occurrence + 1)
        if (procRoll(`${key}:${occurrence}`) >= chance) continue
        probability = 1
      }
      const triggerOrdinal =
        event.row.kind === "rotation"
          ? event.row.actions
              .slice(0, (event.actionIndex ?? 0) + 1)
              .filter(candidate => candidate.type === "trigger" || candidate.interruptedTrigger).length - 1
          : undefined
      enqueueTriggeredSkill(
        action.value,
        event.row.sourceRowId ?? event.row.id,
        triggerOrdinal,
        "skill",
        probability === 1 ? undefined : probability,
        expectedBranch,
        undefined,
        undefined,
        false,
        queuedTrigger && action.queueExtendsCast !== false ? (event.row.sourceRowId ?? event.row.id) : undefined,
        undefined,
        undefined,
        event.row.step.type === "skill" ? event.row.step.hitModifier : undefined,
      )
    }
    if (action.type === "emitEvent" && typeof action.value === "string") emitCustomEvent(action.value)
    if ((action.type === "apply" || action.type === "extend") && typeof action.value === "string") {
      // Nothing reaches the target before the fight starts.
      if (action.target === "target" && !battleStarted) continue
      const targetEffects = action.target === "target" ? debuffs : buffs
      const periodicTarget = action.target === "target" ? "target" : action.target === "player" ? "player" : "self"
      const playerRecipientIndex =
        action.type === "apply" && action.target === "player"
          ? selectPlayerRecipient(targetEffects, action.value)
          : undefined
      const modifierDuration = (
        event.row.actionModifierEffects?.[event.actionIndex ?? -1] ?? event.row.modifierEffects
      ).find(effect => typeof effect.duration === "number")
      const definition = getModifiedEffectDefinition(action.value, buffs, debuffs, skillTags)
      if (action.type === "extend" && definition.recording) continue
      let duration = definition.duration
      if (typeof modifierDuration?.duration === "number") duration = modifierDuration.duration
      if (typeof action.duration === "number") duration = action.duration
      if (action.type === "apply") duration = applicationDuration(duration, action.target, event.row, skillTags)
      const active = targetEffects.get(effectKey(action.value, playerRecipientIndex))
      const existing = active?.isGlobalFallback ? undefined : active
      const fallbackSourceRowId =
        event.row.step.type === "event" ? event.row.id : (event.row.sourceRowId ?? event.row.id)
      const collection = boostDamageCollection(
        event.row.skill,
        action.value,
        typeof action.boostDamageSource === "string" ? buffs.get(action.boostDamageSource) : undefined,
        damageSource(definition, fallbackSourceRowId),
      )
      const shouldApply = action.type === "apply" && (!existing || action.reapply !== false)
      if (
        shouldApply &&
        resolveMaxStackApplication(
          action.value,
          definition,
          (existing?.stack ?? 0) + (typeof action.stack === "number" ? action.stack : 1),
          periodicTarget,
          collection.sourceRowId,
          playerRecipientIndex,
        )
      )
        continue
      const next =
        action.type === "extend" && typeof duration === "number"
          ? extendTrackedEffect(
              targetEffects,
              action.value,
              duration,
              event.time,
              typeof action.maxRemaining === "number" ? action.maxRemaining : undefined,
              typeof action.maxExtension === "number" ? action.maxExtension : undefined,
            )
          : shouldApply
            ? applyTrackedEffect(
                targetEffects,
                action.value,
                typeof action.stack === "number" ? action.stack : undefined,
                duration,
                event.time,
                definition.maxStack,
                definition.refresh !== false,
                collection.sourceRowId,
                collection.collectBoostDamage,
                playerRecipientIndex,
                finiteListenerTriggerLimit(definition),
              )
            : targetEffects
      if (shouldApply && Array.isArray(action.appliedEffectRules)) {
        const applied = next.get(effectKey(action.value, playerRecipientIndex))
        if (applied) applied.appliedEffectRules = action.appliedEffectRules
      }
      const snapshotThreshold = resolvedAction?.accumulatorThreshold
      if (shouldApply && definition.accumulator && typeof snapshotThreshold === "number") {
        const applied = next.get(effectKey(action.value, playerRecipientIndex))
        if (applied) applied.accumulatorThreshold = snapshotThreshold
      }
      const appliedEffect = next.get(effectKey(action.value, playerRecipientIndex))
      if (shouldApply && appliedEffect && action.saveStartDistance) appliedEffect.distance = event.row.distance
      if (action.target === "target") {
        setDebuffs(next)
        if (controlTransfer && shouldApply && appliedEffect) notifyControl(action.value, event)
      } else setBuffs(next)
      // Moving the expiry invalidates its old schedule. Requeue only expiration
      // actions, never the effects that fired when the buff was first applied.
      if (
        action.type === "extend" &&
        appliedEffect?.expiresAt !== undefined &&
        appliedEffect.expiresAt !== existing?.expiresAt &&
        definition.action
      ) {
        const expiration = definition.action.filter(
          entry => entry && typeof entry === "object" && (entry as EditableObject).time === "expire",
        )
        if (expiration.length)
          enqueueEffectActions(
            action.value,
            { ...definition, action: expiration },
            event.time,
            collection.sourceRowId,
            event.sortOrder,
            event.row.order + (event.actionIndex ?? 0),
            periodicTarget,
            appliedEffect.expiresAt,
          )
      }
      if (shouldApply && appliedEffect && periodicTarget === "self") combos?.applyBuff(action.value, event.time)
      if (shouldApply && definition.periodic && appliedEffect) {
        const key = periodicEffectKey(periodicTarget, action.value, playerRecipientIndex)
        const effectSourceRowId = damageSource(definition, event.row.sourceRowId ?? event.row.id)
        const periodic = definition.periodic
        const hitModifier = event.row.step.type === "skill" ? event.row.step.hitModifier : undefined
        const periodicDefinition =
          periodic.inheritHitModifier && hitModifier && hitModifier !== "affinity"
            ? {
                ...definition,
                periodic: {
                  ...periodic,
                  action: (periodic.action as EditableObject[] | undefined)?.map(tick =>
                    tick.type === "heal" ? Object.assign({}, tick, authoredHitOverride(tick, hitModifier)) : tick,
                  ),
                },
              }
            : definition
        if (existing && activePeriodicEffects[key] && definition.refresh !== false) {
          transferAndReschedulePeriodicEffect(
            action.value,
            periodicTarget,
            periodicDefinition,
            appliedEffect.expiresAt ?? Number.POSITIVE_INFINITY,
            event.time,
            effectSourceRowId,
            event.sortOrder,
            event.row.order + (event.actionIndex ?? 0),
            definition.periodic?.resetOnRefresh === true,
            playerRecipientIndex,
          )
        } else if (!existing || !activePeriodicEffects[key]) {
          const activeEffect: ActivePeriodicEffect = {
            definition: periodicDefinition,
            appliedAt: event.time,
            expiresAt: appliedEffect.expiresAt ?? Number.POSITIVE_INFINITY,
            sourceRowId: effectSourceRowId,
            ...(playerRecipientIndex !== undefined ? { playerRecipientIndex } : {}),
            rows: [],
          }
          activePeriodicEffects[key] = activeEffect
          schedulePeriodicActions(
            action.value,
            activeEffect,
            event.time,
            event.sortOrder,
            event.row.order + (event.actionIndex ?? 0),
            true,
          )
        }
      }
      if (
        action.type === "extend" &&
        typeof duration === "number" &&
        existing?.expiresAt !== undefined &&
        existing.expiresAt > event.time &&
        activePeriodicEffects[periodicEffectKey(periodicTarget, action.value, playerRecipientIndex)]
      ) {
        transferAndReschedulePeriodicEffect(
          action.value,
          periodicTarget,
          definition,
          appliedEffect!.expiresAt!,
          event.time,
          event.row.sourceRowId ?? event.row.id,
          event.sortOrder,
          event.row.order + (event.actionIndex ?? 0),
          false,
          playerRecipientIndex,
        )
      }
      if (shouldApply && appliedEffect) {
        startRecording(
          action.value,
          definition,
          periodicTarget,
          appliedEffect,
          collection.sourceRowId,
          action.resetRecording !== false,
        )
        if (definition.accumulator) {
          const threshold =
            typeof definition.accumulator.threshold === "number"
              ? definition.accumulator.threshold
              : resolvedAction?.accumulatorThreshold
          if (typeof threshold === "number" && Number.isFinite(threshold) && threshold > 0) {
            const previous =
              existing && definition.accumulator.resetOnRefresh === false
                ? accumulatorStates.get(action.value)
                : undefined
            accumulatorStates.set(action.value, {
              threshold,
              accumulated: previous?.accumulated ?? 0,
              firedTriggers: previous?.firedTriggers ?? 0,
              nextReadyAt: previous?.nextReadyAt ?? event.time,
              sourceRowId: collection.sourceRowId,
              expiresAt: appliedEffect.expiresAt,
            })
          }
        }
        enqueueEffectActions(
          action.value,
          definition,
          event.time,
          collection.sourceRowId,
          event.sortOrder,
          event.row.order + (event.actionIndex ?? 0),
          periodicTarget,
          appliedEffect.expiresAt,
        )
        if (definition.cooldown !== undefined) cooldowns[action.value] = event.time + definition.cooldown
      }
    }
    if (typeof action.cooldown === "number") cooldowns[actionCooldownKey] = event.time + action.cooldown
  }
  if (processedEvents >= eventLimit && (events.length || timedCursor < timed.length))
    throw new Error(
      `Combat timeline exceeded its ${eventLimit.toLocaleString("en-US")}-event safety limit before reaching combat end (time ${currentTimelineTime}, outcome states ${outcomeMachine?.maximumStates ?? 0}).`,
    )
  regenerateResources(timelineEndTime)
  if (pendingCharge) resolvedRows.delete(pendingCharge.event.row)
  if (keepHistory) {
    for (const row of rows)
      row.actions = row.actions.map((action, index) =>
        row.actionStates[index] ? action : Object.assign({}, action, { type: "inactive" }),
      )
    // Describe elapsed waits without adding events or changing saved rotation steps.
    for (const { row: delay, until, reason } of automaticDelayRows) {
      const duration = Math.max(0, Math.min(until, timelineEndTime) - delay.startTime)
      if (compareTimelineTime(duration, 0) <= 0) continue
      delay.step = { type: "event", event: "Delay", duration, automatic: reason }
      delay.effectiveCastTime = duration
      rows.push(delay)
      resolvedRows.add(delay)
    }
  }
  const sortedRows = rows
    .filter(row => resolvedRows.has(row))
    .sort(
      (left, right) =>
        compareTimelineTime(left.startTime, right.startTime) ||
        left.order - right.order ||
        (left.kind === "rotation" ? -1 : right.kind === "rotation" ? 1 : 0),
    )
  const firstRow = sortedRows[0]
  if (keepHistory && firstRow) {
    const groupRows: TimelineRow[] = [...damageGroups.values()].map((group, index) =>
      Object.assign({}, firstRow, {
        id: `innerway-${group.id}`,
        kind: "damageGroup",
        step: { type: "skill", skill: group.id },
        skill: { name: group.name, action: [], tags: [] },
        sourceRowId: undefined,
        sourceDamageWeights: undefined,
        rotationIndex: undefined,
        skipped: false,
        order: -1000 + index,
        effectiveCastTime: 0,
        actions: [],
        actionStates: {},
        buffs: effectState(),
        debuffs: effectState(),
        resourceConsumption: undefined,
        baseResourceConsumption: undefined,
      }),
    )
    sortedRows.unshift(...groupRows)
  }
  if (sortedRows[0]) {
    if (playback) {
      recordFrame(timelineEndTime)
      sortedRows[0].playback = {
        frames: playback.frames,
        attackTimes: playback.attackTimes,
        paths: playback.paths,
        components: playback.components,
        maximums: playback.maximums,
        infinite: playback.infinite,
      }
    }
    sortedRows[0].battleStartTime = battleStartTime
    sortedRows[0].timelineEndTime = timelineEndTime
    if (keepHistory) {
      advanceDebuffCoverage(timelineEndTime)
      sortedRows[0].debuffMaxStackSeconds = {
        ...debuffMaxStackSeconds,
        ...Object.fromEntries(
          Array.from(expectedDebuffs)
            .filter(([, state]) => state.definition.showCoverage)
            .map(([name, state]) => [
              name,
              state.maxStackSeconds +
                expectedMaxStackDuration(state, Math.max(battleStartTime, state.coverageTime), timelineEndTime),
            ]),
        ),
      }
    }
    const resourceNames = keepHistory
      ? new Set([...Object.keys(initialResources), ...Object.keys(resources), ...resourceTotals.keys()])
      : new Set(["Vitality"])
    sortedRows[0].timelineResourceSummary = Object.fromEntries(
      [...resourceNames].map(name => {
        const totals = resourceTotals.get(name) ?? { consumed: 0, regenerated: 0 }
        return [
          name,
          {
            initial: initialResources[name] ?? 0,
            consumed: totals.consumed,
            regenerated: totals.regenerated,
            final: resources[name] ?? 0,
          },
        ]
      }),
    )
  }
  return sortedRows
}
