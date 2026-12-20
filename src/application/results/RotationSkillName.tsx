import { skillNames } from "@/application/formatting"
import type { SkillRecord, TimelineRow } from "@/calculations/rotationTimeline"

export function RotationSkillName({
  skill,
  fallback = "",
  row,
}: {
  skill: SkillRecord | undefined
  fallback?: string
  row?: TimelineRow
}) {
  const { name, shortName } = skillNames(fallback, skill, row)
  return (
    <span className="rotation-skill-label">
      <span>{name}</span>
      {shortName && <span>({shortName})</span>}
    </span>
  )
}
