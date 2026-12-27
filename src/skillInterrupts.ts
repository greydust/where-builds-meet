import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { martialArtBySkillId, skillDataNamespaceById } from "@/application/gameData/skills"
import { resolveTargetCategory, type TargetCategory } from "@/calculations/combatDefaults"
import {
  fullCastEnd,
  interruptRouteEventTime,
  resolveActionTime,
  subActionInterruptPoints,
  type EditableObject,
  type RotationRecord,
  type RotationStep,
  type SkillRecord,
  type TimelineRow,
} from "@/calculations/rotationTimeline"
import { attachedEventAnchorStepIndex, attachedTargetForStep, migrateCrisscrossRoutes } from "@/rotationEditing"
import { migrateSkillId } from "@/skillIdMigrations"
import type { WeaponFamily, WeaponId } from "@/types"

export type SkillInterruptPoint = {
  /** Seconds from cast start, or from the start of the selected composite segment. */
  time: number
  segment?: number
  key?: string
  actionIndex?: number
  fallbackActionIndex?: number
  /** Mutually exclusive composite segments that share a single selectable endpoint. */
  alternativeSegments?: number[]
  description?: SkillInterruptDescription
  route?: {
    legacySkillId: string
    fields?: Partial<SkillRecord>
    unset?: string[]
    actions?: Array<number | EditableObject>
  }
  /** Endpoint on a separate cast definition. */
  routeEvent?: InterruptRouteEvent
  /** Saved shortcut now represented by a timing on the base skill. */
  legacySkillId?: string
  legacyTriggerSkillId?: string
  legacyActionIndexes?: number[]
  /** Component recovery measured on the same clock as time. */
  recoveryTime?: number
  /** Cast to finish when the selected cut lacks a legal interrupt. */
  recoverySkill?: string
  /** Additional follow-ups admitted at this timing. */
  allow?: string[]
  /** Only the listed follow-ups are admitted at this timing. */
  only?: string[]
  /** Previously authored waits, in seconds, that lead to a specific follow-up. */
  afterWait?: Record<string, number>
  denyTags?: string[]
  /** Action indexes that remain scheduled after this interruption. */
  retain?: number[]
  /** Action indexes whose effects resolve when the interrupted cast ends. */
  atEnd?: number[]
  /** Action indexes omitted even if timed at or before interruption. */
  omit?: number[]
}

export type SkillInterruptDescription =
  | { kind: "hit" | "blossoms" | "throws"; count: number }
  | { kind: "skillShortName" | "alias"; skillId: string }
  | { kind: "instantDrink" | "startup" | "recovery" | "interrupt" | "summon" | "dodge" }

export type SubActionInterrupt = Omit<SkillInterruptPoint, "time" | "segment"> & {
  action: number
  /** Position in a sub-action sequence. Defaults to its first component. */
  part?: number
}

export type InterruptRouteEvent = { action: number; segment?: number; fromSegment?: number }

export type SkillInterruptRoute = Omit<SkillInterruptPoint, "time" | "segment" | "route"> & {
  event: InterruptRouteEvent
  route: NonNullable<SkillInterruptPoint["route"]>
}

export function skillInterruptKey(point: SkillInterruptPoint): number | string {
  return point.route?.legacySkillId ?? point.key ?? point.time
}

const interruptEventTypes = new Set(["damage", "heal", "apply", "trigger", "extend", "addResource", "setResource"])

export function isInterruptEvent(action: EditableObject, skill: SkillRecord) {
  return (
    action.interrupt !== false &&
    !action.afterCast &&
    (skill.interruptAtActionTimes || interruptEventTypes.has(String(action.type)))
  )
}

export function skillInterruptPoint(
  step: RotationStep | undefined,
  skill: SkillRecord | undefined,
  skills?: Record<string, SkillRecord>,
) {
  if (step?.type !== "skill" || step.interruptAt === undefined) return undefined
  const points = skillInterruptPoints(skill, step.skill, skills)
  const interruptAt = step.interruptAt
  return (
    points.find(point => skillInterruptKey(point) === interruptAt || point.legacySkillId === interruptAt) ??
    points.find(point => point.time === interruptAt) ??
    (typeof interruptAt === "number"
      ? points.find(point => point.route && Math.abs(point.time - interruptAt) < 1e-9)
      : undefined)
  )
}

export function skillInterruptPoints(
  skill: SkillRecord | undefined,
  skillId?: string,
  skills?: Record<string, SkillRecord>,
  includeAutomatic = true,
): readonly SkillInterruptPoint[] {
  if (!skill) return []
  const routePoints = skill.interruptRoutes?.flatMap(({ event, route, ...metadata }) => {
    const definition = skillCastRouteDefinition({ kind: "timing", source: skill, route })
    const timing = interruptRouteEventTime(route.legacySkillId, definition, skills ?? {}, event)
    if (!timing) return []
    const { time, recoveryTime } = timing
    const resolvedRoute =
      event.segment === undefined ? { ...route, fields: { castTime: time, ...route.fields } } : route
    return [{ ...metadata, time, recoveryTime, route: resolvedRoute, routeEvent: event }]
  })
  const legacyPoints = skill.interruptPoints ?? []
  const explicit: SkillInterruptPoint[] = routePoints?.length ? [...legacyPoints, ...routePoints] : legacyPoints
  const componentPoints =
    skillId && skills && skill.subAction?.length ? subActionInterruptPoints(skillId, skills, includeAutomatic) : []
  const actionPoints = new Map<number, SkillInterruptPoint>()
  const actions = Array.isArray(skill.action) ? (skill.action as EditableObject[]) : []
  const end = fullCastEnd(
    Math.max(resolveActionTime(skill.castTime), resolveActionTime(skill.defaultInterruptTime)),
    actions,
  )
  for (const [actionIndex, action] of actions.entries()) {
    const { type, interrupt } = action
    const time = resolveActionTime(action.time, {}, Number.NaN)
    if (!Number.isFinite(time) || time < 0) continue
    const metadata = interrupt as Omit<SkillInterruptPoint, "time"> | undefined
    if (type === "interrupt" || metadata) {
      const point = { ...metadata, time }
      if (skillId && point.recoverySkill === skillId) point.actionIndex = actionIndex
      if (point.route) point.route = { ...point.route, fields: { castTime: time, ...point.route.fields } }
      actionPoints.set(time, point)
    } else if (includeAutomatic && isInterruptEvent(action, skill) && time > 0 && time < end) {
      if (!actionPoints.has(time)) {
        const point = typeof action.time === "number" ? { time } : { time, actionIndex, key: `event:${actionIndex}` }
        actionPoints.set(time, point)
      }
    }
  }
  const movePost = skill.interruptPriority?.movePost
  if (movePost) {
    const point = actionPoints.get(movePost.time)
    actionPoints.set(movePost.time, { description: { kind: "recovery" }, ...movePost, ...point })
  }
  if (!actionPoints.size && !componentPoints.length && !routePoints?.length) return explicit
  for (const point of explicit) {
    if (point.segment !== undefined) continue
    const actionPoint = actionPoints.get(point.time)
    if (!actionPoint?.route || skillInterruptKey(actionPoint) === skillInterruptKey(point))
      actionPoints.delete(point.time)
  }
  return [...legacyPoints, ...actionPoints.values(), ...(routePoints ?? []), ...componentPoints].sort(
    (left, right) => left.time - right.time,
  )
}

type InterruptWeapon = { martialArt?: WeaponId; family?: WeaponFamily }
export type InterruptContext = {
  targetCategory?: TargetCategory
  sourceBuffs?: TimelineRow["buffs"]
  followUpBuffs?: TimelineRow["buffs"]
  followUpTime?: number
  source: SkillRecord
  point: SkillInterruptPoint
  recoveryRelativeInterruptTime?: number
  waited: number
  weapon?: InterruptWeapon
}

function interruptWeapon(martialArt: WeaponId | undefined, family?: WeaponFamily): InterruptWeapon | undefined {
  if (!martialArt && !family) return undefined
  return { martialArt, family: family ?? (martialArt && martialArtDefinitions[martialArt]?.weapon) }
}

function skillInterruptWeapon(skillId: string, skill: SkillRecord | undefined) {
  return interruptWeapon(skill?.martialArt ?? martialArtBySkillId.get(skillId), skill?.weapon)
}

function canUseInterruptWeapon(weapon: InterruptWeapon | undefined, followUpId: string, followUp: SkillRecord) {
  const category = skillDataNamespaceById.get(followUpId)
  if (category === "mystic" || category === "general") return true
  if (!category && followUp.tags?.some(tag => tag === "Mystic" || tag === "General")) return true

  const nextWeapon = skillInterruptWeapon(followUpId, followUp)
  if (weapon?.martialArt && nextWeapon?.martialArt) return weapon.martialArt === nextWeapon.martialArt
  return weapon?.family !== undefined && weapon.family === nextWeapon?.family
}

function castPriority(skill: SkillRecord, buffs?: TimelineRow["buffs"], time?: number) {
  const entry = skill.interruptPriority
  const alternate = entry?.whenBuffed
  if (alternate) {
    const active = buffs?.get(alternate.buff)
    if (active && (time === undefined || active.expiresAt === undefined || active.expiresAt > time))
      return alternate.priority
  }
  return entry?.priority
}

export function canFollowInterrupt(
  context: InterruptContext | undefined,
  followUpId: string,
  followUp: SkillRecord | undefined,
) {
  if (!context) return !followUp?.requiresInterrupt
  const { point, source, waited, weapon } = context
  if (!followUp || !canUseInterruptWeapon(weapon, followUpId, followUp)) return false
  const guard = followUpId === "Defense"
  if (guard && source.defenseWindows === false) return false
  if (waited > 0) {
    const duration = point.afterWait?.[followUpId]
    return duration !== undefined && Math.abs(waited - duration) < 1e-9
  }
  if (point.only) return point.only.includes(followUpId)
  const pve = context.targetCategory !== "Player"
  if (point.allow?.includes(followUpId) && (!guard || pve)) return true
  if (followUp.requiresInterrupt || followUp.tags?.some(tag => point.denyTags?.includes(tag))) return false
  if (guard) {
    const windows = source.defenseWindows
    return (
      !!windows &&
      windows.some(
        ({ segment, from, until, pveOnly }) =>
          (!pveOnly || pve) &&
          segment === point.segment &&
          from <= point.time &&
          (until === undefined || point.time < until),
      )
    )
  }
  const window = source.interruptPriority?.windows?.find(
    ({ from, until, segment, martialArt, shiftEndWithRecovery }) => {
      if (martialArt !== undefined && martialArt !== (weapon?.martialArt ?? source.martialArt)) return false
      if (segment !== undefined && segment !== point.segment) return false
      const endTime = shiftEndWithRecovery ? (context.recoveryRelativeInterruptTime ?? point.time) : point.time
      return from <= point.time && (until === undefined || endTime < until)
    },
  )
  const priority = window?.priority ?? castPriority(source, context.sourceBuffs)
  const nextPriority =
    followUp.interruptPriority?.entryCommand?.priority ??
    castPriority(followUp, context.followUpBuffs, context.followUpTime)
  if (priority === undefined || nextPriority === undefined) return false
  if (nextPriority > priority) return true
  const movePost = source.interruptPriority?.movePost
  return movePost !== undefined && point.segment === undefined && point.time >= movePost.time
}

export function interruptedActionTime(time: number, actionIndex: number, point: SkillInterruptPoint) {
  if (point.omit?.includes(actionIndex)) return undefined
  if (point.atEnd?.includes(actionIndex)) return point.time
  if (time > point.time && !point.retain?.includes(actionIndex)) return undefined
  return time
}

export function interruptedAction(action: EditableObject | undefined, time: number): EditableObject {
  return {
    type: "inactive",
    interrupted: true,
    time,
    ...(action?.type === "trigger" ? { interruptedTrigger: true } : {}),
  }
}

type SkillCastVariant = { source: SkillRecord } & (
  | { kind: "timing"; route: NonNullable<SkillInterruptPoint["route"]> }
  | { kind: "miss" }
)
type LegacySkillCast = { sourceId: string } & (SkillCastVariant | { kind: "point"; interruptAt: number | string })

const skillCastIndexes = new WeakMap<Record<string, SkillRecord>, Map<string, LegacySkillCast>>()

function legacySkillCasts(skills: Record<string, SkillRecord>) {
  const cached = skillCastIndexes.get(skills)
  if (cached) return cached
  const casts = collectLegacySkillCasts(skills)
  skillCastIndexes.set(skills, casts)
  return casts
}

function collectLegacySkillCasts(skills: Record<string, SkillRecord>) {
  const casts = new Map<string, LegacySkillCast>()
  for (const [sourceId, source] of Object.entries(skills)) {
    if (source?.legacyMissSkillId) casts.set(source.legacyMissSkillId, { sourceId, source, kind: "miss" })
    for (const point of skillInterruptPoints(source, sourceId, skills)) {
      if (point.legacySkillId)
        casts.set(point.legacySkillId, { sourceId, kind: "point", interruptAt: skillInterruptKey(point) })
      if (point.route) casts.set(point.route.legacySkillId, { sourceId, source, kind: "timing", route: point.route })
    }
  }
  return casts
}

// Numeric interrupt keys saved before Global timing and contact corrections.
const retimedInterrupts: Record<string, Record<number, number | string>> = {
  JumpHeavy: { 1.025: 0.94 },
  EchoesOfAThousandPlants: { 0.625: "EchoesOfAThousandPlantsCancel" },
  PhalanxbaneQ: { 0.311: "segment:0:0" },
  PhalanxbaneHeavyCharged1: { 0.3875: 0.48175799, 0.4875: 0.60844938 },
  PhalanxbaneHeavyCharged2: { 0.7: 0.642618515, 0.85: 0.8001455641666667 },
  PhalanxbaneHeavyCharged3: { 0.7: 0.7158, 0.642618515: 0.7158, 0.775: 0.8001455641666667 },
  BladeboundThread: { 0.385: "BladeboundThreadCancel" },
  PiercingDart: { 0.796: "PiercingDart4Hits" },
  LeapingToadFull: { 0.5: 0.659846 },
  CraneWings: { 0: 0.54167 },
  EndOfGale: {
    0.566: 0.47733333333333333,
    0.966: 0.8773333333333333,
    1.366: 1.2773333333333334,
    1.766: 1.6773333333333333,
    1.816: 1.7145454545454546,
  },
}

export function migrateSkillTiming(step: RotationStep, skills: Record<string, SkillRecord>): RotationStep {
  if (step.type !== "skill" || !step.skill) return step
  const skill = migrateSkillId(step.skill)
  if (typeof step.interruptAt === "number") {
    const interruptAt = retimedInterrupts[skill]?.[step.interruptAt]
    if (interruptAt !== undefined && !skillInterruptPoint(step, skills[skill], skills))
      return { ...step, skill, interruptAt }
  }
  if (skill === "SweepAll" && skills.SweepAllFull)
    return { ...step, skill: "SweepAllFull", interruptAt: step.interruptAt ?? "SweepAllFirstHit" }
  if (
    skill === "PerfectDodge" &&
    (skill !== step.skill || step.interruptAt === 0 || step.interruptAt === "PerfectDodgeCancel")
  ) {
    const { interruptAt: _retiredTiming, ...rest } = step
    return { ...rest, skill }
  }
  const normalized = skill === step.skill ? step : { ...step, skill }
  const casts = legacySkillCasts(skills)
  if (typeof step.interruptAt === "string") {
    const saved = casts.get(step.interruptAt)
    if (saved?.kind === "point" && saved.sourceId === skill && saved.interruptAt !== step.interruptAt)
      return { ...normalized, interruptAt: saved.interruptAt }
  }
  const legacy = casts.get(skill)
  if (!legacy) return normalized
  const migrated = { ...normalized, skill: legacy.sourceId }
  if (legacy.kind === "point") return { ...migrated, interruptAt: legacy.interruptAt }
  if (legacy.kind === "miss") return { ...migrated, hitModifier: "miss" }
  if (skillInterruptPoint(migrated, legacy.source, skills)) return migrated
  return { ...migrated, interruptAt: legacy.route.legacySkillId }
}

/** Legacy timing variants stored only the actions retained at their cutoff. */
export function migrateSkillTimings(rotation: RotationRecord, skills: Record<string, SkillRecord>): RotationRecord {
  const steps = rotation.steps.map(step => migrateSkillTiming(step, skills))
  const remap = (index: number, action: number) => {
    const saved = rotation.steps[index]
    const current = steps[index]
    if (saved?.type !== "skill" || current?.type !== "skill" || !current.skill || saved === current) return action
    const point = skillInterruptPoint(current, skills[current.skill], skills)
    return point?.legacyActionIndexes?.[action] ?? action
  }
  for (const [index, step] of steps.entries()) {
    const target = attachedTargetForStep(step)
    if (!target || target.action === "start" || target.trigger !== undefined) continue
    const action = remap(attachedEventAnchorStepIndex(steps, index), target.action)
    if (action !== target.action)
      steps[index] = { ...step, ["before" in step ? "before" : "after"]: { ...target, action } }
  }
  const start = rotation.start
  if (start?.action === undefined) return { ...rotation, steps }
  return { ...rotation, steps, start: { ...start, action: remap(start.step, start.action) } }
}

function skillCastRouteDefinition(cast: SkillCastVariant): SkillRecord {
  const {
    interruptPoints: _points,
    interruptRoutes: _routes,
    interruptAtActionTimes: _times,
    legacyMissSkillId: _miss,
    ...base
  } = cast.source
  if (cast.kind === "miss")
    return { ...base, action: base.action?.filter(action => (action as EditableObject).type !== "damage") }
  const { fields, unset, actions } = cast.route
  const definition: SkillRecord = { ...base, ...fields }
  if (!base.subAction?.length) definition.defaultInterruptTime ??= base.castTime
  for (const field of unset ?? []) delete definition[field]
  if (actions)
    definition.action = actions.map(action => (typeof action === "number" ? cast.source.action?.[action] : action))
  return definition
}

export function skillCastDefinitions(skills: Record<string, SkillRecord>) {
  const casts = legacySkillCasts(skills)
  if (!casts.size) return skills
  const resolved = { ...skills }
  for (const [id, cast] of casts) {
    if (resolved[id] || cast.kind === "point") continue
    const definition = skillCastRouteDefinition(cast)
    // A timing or miss route spends the same charge as the original cast.
    if (definition.cooldown !== undefined) definition.cooldownGroup ??= cast.sourceId
    resolved[id] = definition
  }
  return resolved
}

/** Reconstruct removed cast shapes for simulation while keeping authored steps canonical. */
export function resolveSkillCastRoutes(rotation: RotationRecord, skills: Record<string, SkillRecord>) {
  if (skills.CrisscrossInnerBalanceStrikeIII || skills.CrisscrossSecondTrackSlash2)
    rotation = migrateCrisscrossRoutes(rotation)
  const resolvedSkills = skillCastDefinitions(skills)
  const timingRoutes = new Set(
    Array.from(legacySkillCasts(skills), ([id, variant]) => (variant.kind === "timing" ? [id] : [])).flat(),
  )
  if (resolvedSkills === skills && !skills.SweepAllFull) return { rotation, skills, timingRoutes }
  let changedSteps = false
  const steps = rotation.steps.map(original => {
    if (original.type !== "skill" || !original.skill) return original
    const step =
      !skills[original.skill] || typeof original.interruptAt === "string"
        ? migrateSkillTiming(original, skills)
        : original
    if (step.type !== "skill" || !step.skill) return step
    if (step.skill === "SweepAll" && skills.SweepAllFull) {
      changedSteps = true
      return migrateSkillTiming(step, skills)
    }
    const skill = skills[step.skill]
    const point = skillInterruptPoint(step, skill, skills)
    const missSkillId =
      step.hitModifier === "miss" && step.interruptAt === undefined ? skill?.legacyMissSkillId : undefined
    const id = point?.route?.legacySkillId ?? missSkillId
    if (!id) {
      if (step !== original) changedSteps = true
      return step
    }
    changedSteps = true
    const { interruptAt: _point, ...rest } = step
    return { ...rest, skill: id }
  })
  return { rotation: changedSteps ? { ...rotation, steps } : rotation, skills: resolvedSkills, timingRoutes }
}

type PendingInterrupt = InterruptContext & { index: number }

/** A staged cast cannot borrow a later segment's priority to enter early.
 * Keep the original cutoff in storage and in the editor for correction. */
export function withInterruptRecovery(
  rotation: RotationRecord,
  skills: Record<string, SkillRecord>,
  weapon?: WeaponId,
) {
  const staged = (step: RotationStep) => {
    if (step.type !== "skill" || !step.skill) return false
    const entry = skills[step.skill]?.interruptPriority
    return entry?.windows?.some(window => window.segment !== undefined && window.priority > entry.priority)
  }
  if (
    !rotation.steps.some(
      step =>
        staged(step) ||
        (step.type === "skill" && (step.interruptAt !== undefined || (step.skill && !skills[step.skill]))),
    )
  )
    return rotation
  const steps = rotation.steps.map(step => migrateSkillTiming(step, skills))
  if (!steps.some(step => step.type === "skill" && step.interruptAt !== undefined)) return rotation
  const { before, invalidSteps } = rotationInterrupts(
    steps,
    skills,
    weapon,
    undefined,
    resolveTargetCategory(rotation),
    true,
  )
  let resolved: RotationStep[] | undefined
  for (const index of invalidSteps) {
    const step = steps[index]
    if (step.type !== "skill" || !step.skill) continue
    const recovery = skillInterruptPoint(step, skills[step.skill], skills)?.recoverySkill
    if (!recovery) continue
    const { interruptAt: _cutoff, ...full } = step
    resolved ??= rotation.steps.slice()
    resolved[index] = { ...full, skill: recovery }
  }
  for (const [index, pending] of before) {
    const next = steps[index]
    if (next.type !== "skill" || !next.skill || !invalidSteps.has(pending.index)) continue
    const source = steps[pending.index]
    if (pending.point.recoverySkill) continue
    // A saved PvE cut can lose guard eligibility when the target changes.
    const playerGuard = next.skill === "Defense" && pending.targetCategory === "Player"
    if (!playerGuard && !skills[next.skill]?.interruptPriority?.entryCommand && !staged(next) && !staged(source))
      continue
    if (source.type !== "skill" || !pending.source.interruptPriority || !skills[next.skill]?.interruptPriority) continue
    // Recovery-relative windows need the live modifier state to judge the cutoff.
    if (pending.source.interruptPriority.windows?.some(window => window.shiftEndWithRecovery)) continue
    const { interruptAt: _cutoff, ...full } = source
    resolved ??= rotation.steps.slice()
    resolved[pending.index] = full
  }
  return resolved ? { ...rotation, steps: resolved } : rotation
}

export function rotationInterrupts(
  steps: readonly RotationStep[],
  skills: Record<string, SkillRecord>,
  startingWeapon?: WeaponId,
  timeline?: readonly TimelineRow[],
  targetCategory?: TargetCategory,
  preparingRecovery = false,
) {
  const invalidSteps = new Set<number>()
  const before = new Map<number, PendingInterrupt>()
  const resolvedTimings = new Map(timeline?.filter(row => row.kind === "rotation").map(row => [row.rotationIndex, row]))
  let activeWeapon = interruptWeapon(startingWeapon)
  let pending: PendingInterrupt | undefined
  for (const [index, step] of steps.entries()) {
    const resolved = resolvedTimings.get(index)
    if (pending && resolved && step.type === "skill") {
      pending.followUpBuffs = resolved.buffs
      pending.followUpTime = resolved.startTime
    }
    if (pending) before.set(index, pending)
    if (step.type === "event") {
      if (step.event === "MartialArt") activeWeapon = interruptWeapon(step.martialArt)
      if (step.event === "Delay" && step.duration > 0 && pending) {
        const waited = pending.waited + step.duration
        if (Object.values(pending.point.afterWait ?? {}).some(duration => duration + 1e-9 >= waited))
          pending = {
            index: pending.index,
            targetCategory,
            source: pending.source,
            point: pending.point,
            weapon: pending.weapon,
            waited,
          }
        else {
          invalidSteps.add(pending.index)
          pending = undefined
        }
      }
      continue
    }
    const skill = skills[step.skill ?? ""]
    const followUpAllowed = canFollowInterrupt(pending, step.skill ?? "", skill)
    if (pending) {
      if (!step.skill || !followUpAllowed) invalidSteps.add(pending.index)
      pending = undefined
    }
    if (skill?.requiresInterrupt && !followUpAllowed) invalidSteps.add(index)
    if (step.skill) activeWeapon = skillInterruptWeapon(step.skill, skill) ?? activeWeapon
    if (step.interruptAt === undefined) continue
    const point = skillInterruptPoint(step, skill, skills)
    if (!point || !skill) {
      invalidSteps.add(index)
      continue
    }
    // Compare component-local times without adding skipped components or input latency.
    if (!point.only && point.recoveryTime !== undefined && point.time + 1e-9 >= point.recoveryTime) continue
    const recovery =
      resolved?.defaultInterruptTime ??
      resolveActionTime(point.route?.fields?.defaultInterruptTime ?? skill.defaultInterruptTime ?? skill.castTime)
    const restored =
      resolved?.step.type === "skill" && resolved.step.skill === step.skill && resolved.step.interruptAt === undefined
    // A buff can move the last hit ahead of recovery. Without a legal cancel,
    // schedule the full cast and validate the selected hit on the live clock.
    const fullRecovery = point.recoverySkill === step.skill
    const marker =
      restored && fullRecovery && point.actionIndex !== undefined
        ? resolved.actions[point.actionIndex]?.time
        : undefined
    const cutoff = restored ? Number(marker ?? point.time) : (resolved?.effectiveCastTime ?? point.time)
    const needsLiveGate = preparingRecovery && fullRecovery
    if (
      !needsLiveGate &&
      !point.only &&
      point.recoveryTime === undefined &&
      point.segment === undefined &&
      cutoff + 1e-9 >= recovery
    )
      continue
    pending = {
      index,
      targetCategory,
      source: skill,
      point,
      weapon: activeWeapon,
      waited: 0,
      sourceBuffs: resolved?.buffs,
      followUpBuffs: resolved?.buffs,
      followUpTime: resolved && resolved.startTime + cutoff,
      recoveryRelativeInterruptTime: resolved?.recoveryRelativeInterruptTime,
    }
  }
  if (pending) {
    invalidSteps.add(pending.index)
    // The picker can append a skill before a follow-up row exists. Use the
    // latest resolved action at the cutoff, including buffs gained mid-cast.
    const row = resolvedTimings.get(pending.index)
    if (row) {
      let lastOrder = -1
      for (const [index, state] of Object.entries(row.actionStates)) {
        if (state.combatOrder === undefined || state.combatOrder <= lastOrder) continue
        if (Number(row.actions[Number(index)]?.time) > row.effectiveCastTime) continue
        lastOrder = state.combatOrder
        pending.followUpBuffs = state.buffs
      }
    }
  }
  return { invalidSteps, before, trailing: pending }
}
