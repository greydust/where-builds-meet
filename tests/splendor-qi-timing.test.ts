import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { presetChanged } from "./helpers/changedPresets"
import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it.skipIf(!presetChanged("bellstrike-splendor", "dummy-1-min-81-waves"))(
  "applies Exhausted to the hits following both fixed Splendor breaks",
  async () => {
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
    const breaks = qi.filter(
      row => row.step.type === "event" && row.step.event === "Qi" && row.step.targetQiRatio === 0,
    )
    expect(breaks).toHaveLength(2)
    for (const event of breaks) {
      const before = hits.findLast(hit => hit.time < event.startTime)!
      const after = hits.find(hit => hit.time > event.startTime)!
      expect(before.state.debuffs.has("Exhausted")).toBe(false)
      expect(after.state.debuffs.has("Exhausted")).toBe(true)
    }
  },
)
