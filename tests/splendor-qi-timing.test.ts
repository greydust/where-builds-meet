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
  const swords = timeline.filter(row => row.step.skill === "VagrantSword2")
  const waves = swords.flatMap(row => {
    return row.actions.flatMap((action, index) =>
      action.type === "damage" && row.actionStates[index]?.combatOrder !== undefined
        ? [{ time: row.startTime + Number(action.time), exhausted: row.actionStates[index].debuffs.has("Exhausted") }]
        : [],
    )
  })
  const qi = timeline.filter(row => row.step.type === "event" && row.step.event === "Qi")
  const crossings = [11, 15, 25, 57, 61, 70]
  expect(qi).toHaveLength(crossings.length)
  for (const [index, wave] of crossings.entries()) {
    expect(qi[index].startTime - waves[wave - 1].time).toBeCloseTo(0.001, 8)
  }
  for (const wave of [25, 70]) {
    expect(waves[wave - 1].exhausted).toBe(false)
    expect(waves[wave].exhausted).toBe(true)
  }
})
