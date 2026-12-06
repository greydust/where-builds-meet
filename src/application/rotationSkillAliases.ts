import aliasNames from "@gamedata/rotation-skill-alias.json"

import type { RotationStep, SkillRecord } from "@/calculations/rotationTimeline"
import { dataText } from "@/i18n"
import { migrateCrisscrossRoutes } from "@/rotationEditing"
import { migrateSkillTiming } from "@/skillInterrupts"

type ConfiguredSkillStep = Extract<RotationStep, { type: "skill" }> & { skill: string }
type AliasName = { name: string; shortName?: string }
export type RotationSkillAlias = { id: string; first: ConfiguredSkillStep; remaining: ConfiguredSkillStep[] }

const names: Record<string, AliasName> = aliasNames

export function rotationSkillAliasName(id: string) {
  return dataText(`data.rotationSkillAlias.${id}.name`, names[id]?.name ?? id)
}

export function rotationSkillAliasLabel(id: string) {
  const name = rotationSkillAliasName(id)
  const originalShortName = names[id]?.shortName
  if (!originalShortName) return name
  const shortName = dataText(`data.rotationSkillAlias.${id}.shortName`, originalShortName)
  return shortName === name ? name : `${name} (${shortName})`
}

/** Reuse the saved-step migrations so a picker shortcut and an older rotation select the same cast. */
export function rotationSkillAliases(skills: Record<string, SkillRecord>) {
  const bySkill = new Map<string, RotationSkillAlias[]>()
  const byValue = new Map<string, RotationSkillAlias>()
  for (const id of Object.keys(names)) {
    const rotation = migrateCrisscrossRoutes({ name: "", steps: [{ type: "skill", skill: id }] })
    const steps = rotation.steps.map(step => migrateSkillTiming(step, skills))
    if (
      !steps.every((step): step is ConfiguredSkillStep => step.type === "skill" && !!step.skill && !!skills[step.skill])
    )
      continue
    const [first, ...remaining] = steps
    if (!first) continue
    if (
      !remaining.length &&
      first.interruptAt === undefined &&
      first.hitModifier === undefined &&
      first.duration === undefined
    )
      continue
    const alias = { id, first, remaining }
    const group = bySkill.get(first.skill) ?? []
    group.push(alias)
    bySkill.set(first.skill, group)
    byValue.set(rotationSkillAliasValue(id), alias)
  }
  return { bySkill, byValue }
}

export function rotationSkillAliasValue(id: string) {
  return `__alias:${id}`
}
