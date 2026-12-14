import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it("Mixed opens at 3 m and returns from both soldier contacts before each Burning Heart slam", async () => {
  const { pathId, rotation, fixture } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.id === "stonesplitStrength/mixed-dummy-1-min",
  )!
  const bundle = buildPresetRotationBundle(
    { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
    fixture.build,
  )!
  const { timeline } = calculateRotationBaseline(bundle)
  const casts = timeline.filter(row => row.kind === "rotation" && row.step.type === "skill" && !row.skipped)
  expect(casts[0].distance).toBe(3)
  expect(casts.find(row => row.step.skill === "SnowpartingSpecial")?.distance).toBe(3)
  const charges = casts.filter(row => row.step.skill === "PhalanxbaneHeavyCharged3")
  expect(charges).toHaveLength(15)
  for (const charge of charges) {
    const soldierDistance = (skill: string) =>
      timeline.find(row => row.kind === "trigger" && row.sourceRowId === charge.id && row.step.skill === skill)
        ?.actionStates[0]?.distance
    expect(soldierDistance("AnxiSoldierBurningHeart2")).toBe(6)
    expect(soldierDistance("AnxiSoldierBurningHeart3")).toBe(4)
    const slamDistances = charge.actions.flatMap((action, index) =>
      action.type === "damage" ? [charge.actionStates[index]?.distance] : [],
    )
    expect(slamDistances).toEqual([2, 2])
  }
})
