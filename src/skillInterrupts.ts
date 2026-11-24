import type { EditableObject, RotationStep, SkillRecord } from "@/calculations/rotationTimeline"

export type SkillInterruptPoint = {
  /** Seconds from cast start, or from the start of the selected composite segment. */
  time: number
  segment?: number
  /** Additional follow-ups admitted at this timing. */
  allow?: string[]
  /** Only the listed follow-ups are admitted at this timing. */
  only?: string[]
  denyTags?: string[]
  /** Action indexes that remain scheduled after this interruption. */
  retain?: number[]
  /** Action indexes whose effects resolve when the interrupted cast ends. */
  atEnd?: number[]
  /** Action indexes omitted even if timed at or before interruption. */
  omit?: number[]
}

export function skillInterruptPoint(step: RotationStep | undefined, skill: SkillRecord | undefined) {
  if (step?.type !== "skill" || step.interruptAt === undefined) return undefined
  return skillInterruptPoints(skill).find(point => point.time === step.interruptAt)
}

export function skillInterruptPoints(skill: SkillRecord | undefined): readonly SkillInterruptPoint[] {
  if (!skill) return []
  if (skill.interruptPoints) return skill.interruptPoints
  if (!skill.interruptAtActionTimes || typeof skill.castTime !== "number" || !Array.isArray(skill.action)) return []
  const castTime = skill.castTime
  const times = new Set(
    (skill.action as EditableObject[]).flatMap(({ time }) =>
      typeof time === "number" && time > 0 && time < castTime ? [time] : [],
    ),
  )
  return [...times].sort((left, right) => left - right).map(time => ({ time }))
}

export function canFollowInterrupt(
  point: SkillInterruptPoint,
  source: SkillRecord,
  followUpId: string,
  followUp: SkillRecord | undefined,
) {
  if (point.only) return point.only.includes(followUpId)
  if (point.allow?.includes(followUpId)) return true
  if (followUp?.tags?.some(tag => point.denyTags?.includes(tag))) return false
  const priority = source.interruptPriority?.priority
  const nextPriority = followUp?.interruptPriority?.priority
  return priority !== undefined && nextPriority !== undefined && nextPriority > priority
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

export function rotationInterrupts(steps: readonly RotationStep[], skills: Record<string, SkillRecord>) {
  const invalidSteps = new Set<number>()
  const before = new Map<number, { source: SkillRecord; point: SkillInterruptPoint }>()
  let pending: { index: number; source: SkillRecord; point: SkillInterruptPoint } | undefined
  for (const [index, step] of steps.entries()) {
    if (pending) before.set(index, pending)
    if (step.type === "event") {
      if (step.event === "Delay" && step.duration > 0 && pending) {
        invalidSteps.add(pending.index)
        pending = undefined
      }
      continue
    }
    const skill = skills[step.skill ?? ""]
    if (pending) {
      if (!step.skill || !canFollowInterrupt(pending.point, pending.source, step.skill, skill))
        invalidSteps.add(pending.index)
      pending = undefined
    }
    if (step.interruptAt === undefined) continue
    const point = skillInterruptPoint(step, skill)
    if (point && skill) pending = { index, source: skill, point }
    else invalidSteps.add(index)
  }
  if (pending) invalidSteps.add(pending.index)
  return { invalidSteps, before, trailing: pending }
}
