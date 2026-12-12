import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it("resolves both fixed Splendor Qi breaks after their triggering hits", async () => {
  const { pathId, rotation, fixture } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.pathId === "bellstrikeSplendor",
  )!
  const bundle = buildPresetRotationBundle(
    { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
    fixture.build,
  )!
  const { timeline } = calculateRotationBaseline(bundle)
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
  expect(qi).toHaveLength(6)
  for (const [index, event] of qi.entries()) {
    const skill = index === 5 ? "FluteRipple" : "VagrantSword2"
    const trigger = hits.findLast(hit => hit.skill === skill && hit.time < event.startTime)!
    expect(event.startTime - trigger.time).toBeCloseTo(0.001, 8)
  }
  for (const event of [qi[2], qi[5]]) {
    const before = hits.findLast(hit => hit.time < event.startTime)!
    const after = hits.find(hit => hit.time > event.startTime)!
    expect(before.state.debuffs.has("Exhausted")).toBe(false)
    expect(after.state.debuffs.has("Exhausted")).toBe(true)
  }
})
