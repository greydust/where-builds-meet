import {
  buildRotationTimeline,
  type TimelineBuildInput,
  type TimelineRow,
  type RotationRecord,
} from "./rotationTimeline"

export function firstUnaffordableVitalityCast(timeline: readonly TimelineRow[]) {
  let firstOrder = Infinity
  let firstIndex: number | undefined
  for (const row of timeline) {
    if (row.kind !== "rotation" || row.rotationIndex === undefined) continue
    for (const state of Object.values(row.actionStates)) {
      if (!state.vitalityCost || state.combatOrder === undefined || state.combatOrder >= firstOrder) continue
      const available = state.resourceRanges?.Vitality?.maximum ?? state.resources.Vitality ?? 0
      if (available < state.vitalityCost) {
        firstOrder = state.combatOrder
        firstIndex = row.rotationIndex
      }
    }
  }
  return firstIndex
}

export type EditorTimelineResult = { rotation: RotationRecord; timeline: TimelineRow[]; fingerprint: string }

/** Worker-only construction from authored input, using the baseline's live combat rules. */
export function calculateEditorTimeline(input: TimelineBuildInput) {
  return { rotation: input.rotation, timeline: buildRotationTimeline({ ...input, collectInterruptTimes: true }) }
}
