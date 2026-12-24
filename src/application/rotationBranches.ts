import type { RotationStep, SkillRecord } from "@/calculations/rotationTimeline"

/** Use authored casts only. An editor replacement removes its own vote for a branch. */
export function rotationBranchChecks(steps: readonly RotationStep[], skills: Record<string, SkillRecord>) {
  const casts = new Map<string, { index: number; skill: string }[]>()
  const invalid = new Set<number>()
  steps.forEach((step, index) => {
    if (step.type !== "skill" || !step.skill) return
    const group = skills[step.skill]?.branchGroup
    if (!group) return
    const entries = casts.get(group) ?? []
    if (entries.length && entries[0].skill !== step.skill) invalid.add(index)
    entries.push({ index, skill: step.skill })
    casts.set(group, entries)
  })

  function conflicts(skill: string, replacing?: number) {
    const group = skills[skill]?.branchGroup
    return !!group && !!casts.get(group)?.some(cast => cast.index !== replacing && cast.skill !== skill)
  }
  return { conflicts, invalid }
}
