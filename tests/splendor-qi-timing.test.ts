import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it("aligns fixed Splendor Qi events with automatic threshold crossings and both breaks", async () => {
  const { pathId, rotation, fixture } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.pathId === "bellstrikeSplendor",
  )!
  const bundle = buildPresetRotationBundle(
    { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
    fixture.build,
  )!
  const { timeline, metrics } = calculateRotationBaseline(bundle)
  const hits = timeline
    .flatMap(row =>
      row.actions.flatMap((action, index) =>
        action.type === "damage" && row.actionStates[index]?.combatOrder !== undefined
          ? [{ skill: row.step.skill, time: row.startTime + Number(action.time), state: row.actionStates[index] }]
          : [],
      ),
    )
    .sort((a, b) => a.time - b.time)
  const qi = timeline.filter(row => row.step.type === "event" && row.step.event === "Qi")
  const automatic = buildPresetRotationBundle(
    {
      pathId,
      ...fixture,
      rotation: {
        ...rotation,
        automaticQiDamage: true,
        steps: rotation.steps.filter(step => step.type !== "event" || step.event !== "Qi"),
      },
      skillOverrides: {},
      previewId: null,
    },
    fixture.build,
  )!
  const simulated = calculateRotationBaseline(automatic)
  expect(metrics.totalDamage).toBe(simulated.metrics.totalDamage)
  const actions = simulated.timeline
    .flatMap(row =>
      row.actions.flatMap((action, index) => {
        const state = row.actionStates[index]
        return state?.combatOrder === undefined
          ? []
          : [{ order: state.combatOrder, time: row.startTime + Number(action.time), ratio: state.targetQiRatio }]
      }),
    )
    .sort((a, b) => a.order - b.order)
  const crossings = actions.flatMap((hit, index) => {
    const next = actions[index + 1]
    if (!next) return []
    return [1, 0.6, 0.4, 0.3, 0]
      .filter(limit => (limit === 0 ? hit.ratio > 0 && next.ratio === 0 : hit.ratio >= limit && next.ratio < limit))
      .map(limit => ({ time: hit.time, ratio: Math.max(0, limit - 0.0001) }))
  })
  expect(qi).toHaveLength(crossings.length)
  for (const [index, event] of qi.entries()) {
    // Direct attachments settle at the wave hit before the simultaneous Moon Burst.
    const offset = event.startTime - crossings[index].time
    expect(offset).toBeGreaterThanOrEqual(-1e-8)
    expect(offset).toBeLessThanOrEqual(0.00100001)
    expect(event.step.type === "event" && event.step.event === "Qi" && event.step.targetQiRatio).toBeCloseTo(
      crossings[index].ratio,
      8,
    )
  }
  const breaks = qi.filter(row => row.step.type === "event" && row.step.event === "Qi" && row.step.targetQiRatio === 0)
  expect(breaks).toHaveLength(2)
  for (const event of breaks) {
    const before = hits.findLast(hit => hit.time < event.startTime)!
    const after = hits.find(hit => hit.time > event.startTime)!
    expect(before.state.debuffs.has("Exhausted")).toBe(false)
    expect(after.state.debuffs.has("Exhausted")).toBe(true)
  }
})
