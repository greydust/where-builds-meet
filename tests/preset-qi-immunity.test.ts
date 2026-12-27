import assert from "node:assert/strict"

import { it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { changedPresetFiles, presetChanged } from "./helpers/changedPresets"
import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it.skipIf(!changedPresetFiles.length)(
  "allows only DOT-triggered preset Qi loss during the four seconds after Exhausted",
  async () => {
    for (const { id, pathId, rotation, fixture, buildGroup } of await loadDpsSnapshotFixtures()) {
      if (!presetChanged(buildGroup, fixture.rotation)) continue
      const bundle = buildPresetRotationBundle(
        { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
        fixture.build,
      )!
      const { timeline, duration } = calculateRotationBaseline(bundle)
      const battleStart = timeline[0].battleStartTime ?? 0
      let immuneUntil = -Infinity
      for (const row of timeline) {
        if (row.step.type !== "event" || row.step.event !== "Qi") continue
        const time = row.startTime - battleStart
        assert(time < duration, id + ": Qi event must precede Battle End")
        if (time + 1e-8 < immuneUntil) {
          assert(time + 1e-8 >= immuneUntil - 4, id + ": Qi depletion during Exhausted")
          const dotHit = timeline.some(source =>
            source.actions.some((action, index) => {
              const tags = source.actionSkillTags?.[index] ?? source.skill?.tags
              return (
                action.type === "damage" &&
                (source.kind === "dot" || tags?.includes("DOT")) &&
                source.actionStates[index]?.combatOrder !== undefined &&
                // Timed markers follow their triggering hit by a small positive offset.
                row.startTime > source.startTime + Number(action.time) &&
                row.startTime - source.startTime - Number(action.time) < 0.0012
              )
            }),
          )
          assert(dotHit && row.step.targetQiRatio === 0.9999, id + ": recovery Qi loss requires a triggering DOT hit")
        }
        if (row.step.targetQiRatio === 0) {
          // A late break can appear in a row snapshot without another action before Battle End.
          const nextDebuffs = timeline
            .flatMap(next => [next.debuffs].concat(Object.values(next.actionStates).map(state => state.debuffs)))
            .find(debuffs => {
              const exhausted = debuffs.get("Exhausted")
              return exhausted?.appliedAt !== undefined && Math.abs(exhausted.appliedAt - row.startTime) < 1e-8
            })
          assert(nextDebuffs, id + ": Qi break must apply Exhausted")
          immuneUntil = nextDebuffs!.get("Exhausted")!.expiresAt! - battleStart + 4
        }
      }
    }
  },
)
