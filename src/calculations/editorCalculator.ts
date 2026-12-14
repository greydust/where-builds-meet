import { rotationBundleFingerprint } from "./calculationFingerprint"
import { calculateRotationBaseline, type RotationSimulationBundle } from "./rotationCalculator"
import { isSequentialStep, type RotationStep, type TimelineCheckpoints } from "./rotationTimeline"

/** Only an authored hit override is local to its cast. Timing and structural edits
 * can affect earlier events, including queued casts and attachment placement. */
function changedCast(previous: RotationStep[], steps: RotationStep[]) {
  if (previous.length !== steps.length) return
  let position = 0
  let changed: number | undefined
  for (const [i, step] of steps.entries()) {
    const prior = previous[i]
    if (JSON.stringify(prior) !== JSON.stringify(step)) {
      if (changed !== undefined || prior.type !== "skill" || step.type !== "skill") return
      if (JSON.stringify({ ...prior, hitModifier: undefined }) !== JSON.stringify({ ...step, hitModifier: undefined }))
        return
      changed = position
    }
    if (isSequentialStep(step)) position++
  }
  return changed
}

/** One history per editor worker. Never put the mutable checkpoints in a posted bundle. */
export function createEditorCalculator() {
  let previous: { signature: string; steps: RotationStep[]; points: TimelineCheckpoints["points"] } | undefined
  return (bundle: RotationSimulationBundle) => {
    const rotation = bundle.timeline.rotation
    const { steps } = rotation
    const signature = rotationBundleFingerprint({
      ...bundle,
      timeline: { ...bundle.timeline, rotation: { ...rotation, steps: [] } },
    })
    const focus = previous?.signature === signature ? changedCast(previous.steps, steps) : undefined
    const points: TimelineCheckpoints["points"] = new Map()
    let resume = 0
    if (previous && focus !== undefined) {
      for (const [index, point] of previous.points) {
        if (index > focus) continue
        points.set(index, point)
        resume = Math.max(resume, index)
      }
    }
    const result = calculateRotationBaseline(bundle, true, undefined, { points, resume, focus })
    // Limit retained states even when the user edits every cast in sequence.
    while (points.size > 5) points.delete(points.keys().next().value!)
    previous = { signature, steps: structuredClone(steps), points }
    return result
  }
}
