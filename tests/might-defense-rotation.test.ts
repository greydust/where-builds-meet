import paths from "@gamedata/path.json"
import preset from "@gamedata/rotation/stonesplit-might/dummy-1-min.json"
import { assert, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { migrateRotation } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { type RotationRecord } from "@/calculations/rotationTimeline"
import { rotationInterrupts } from "@/skillInterrupts"

import { dpsSnapshotEnvironment } from "./helpers/dps-snapshot-fixtures"
it("Might holds Defense through the intended dummy pairs and stores two Cadence stacks", () => {
  const bundle = buildPresetRotationBundle(
    {
      ...dpsSnapshotEnvironment,
      pathId: "stonesplitMight",
      martialArts: ["thundercry", "stormbreaker"],
      rotation: preset as RotationRecord,
      skillOverrides: {},
      previewId: null,
    },
    paths.stonesplitMight.defaultBuild,
  )!
  const { timeline, metrics } = calculateRotationBaseline(bundle)
  const defenses = timeline.filter(row => row.step.type === "skill" && row.step.skill === "Defense")
  const rotation = migrateRotation(preset as RotationRecord)
  expect(rotationInterrupts(rotation.steps, bundle.timeline.skills, "thundercry").invalidSteps.size).toBe(0)
  expect(defenses.length).toBe(preset.steps.filter(step => step.skill === "Defense").length)
  const [cancelDefense, ...attackDefenses] = defenses
  expect(cancelDefense.rotationIndex).toBe(6)
  expect(rotation.steps[5]).toMatchObject({ skill: "StonebreakerCleave", interruptAt: "StonebreakerCleave1" })
  expect(cancelDefense.effectiveCastTime).toBe(0.2)
  expect(timeline.some(row => row.step.skill === "DefenseSuccess" && row.sourceRowId === cancelDefense.id)).toBe(false)
  expect(metrics.dps).toBeGreaterThan(0)
  const anchor = timeline.find(row => row.rotationIndex === preset.start.step)!
  const battleStart = anchor.startTime + Number(anchor.actions[preset.start.action].time)
  const openingHits = anchor.actions.filter(action => action.type === "damage")
  expect(anchor.startTime + Number(openingHits[0].time)).toBeCloseTo(battleStart, 8)
  expect(anchor.startTime + Number(openingHits[1].time)).toBeGreaterThan(battleStart)
  const attacks = timeline.filter(row => row.step.type === "event" && row.step.event === "TakeDamage")
  expect(attacks).toHaveLength(20)
  for (const [index, defense] of attackDefenses.entries()) {
    const successes = timeline.filter(
      row => row.step.type === "skill" && row.step.skill === "DefenseSuccess" && row.sourceRowId === defense.id,
    )
    expect(successes).toHaveLength(2)
    expect(successes[0].startTime).toBe(successes[1].startTime)
    expect(defense.startTime).toBeLessThan(successes[0].startTime)
    expect(successes[0].startTime - battleStart).toBeCloseTo([5.5, 17.5, 23.5, 29.5, 41.5, 53.5][index], 7)
    expect(defense.startTime + defense.effectiveCastTime).toBeCloseTo(
      successes[0].startTime + (index === 0 ? 0.169925 : 0.1),
      5,
    )
    const pair = attacks.filter(row => row.startTime === successes[0].startTime)
    expect(pair).toHaveLength(2)
    expect(pair.flatMap(row => row.actions.map(action => action.damage))).toEqual([0, 0])
    const next = timeline.find(
      row => row.kind === "rotation" && row.step.type === "skill" && row.rotationIndex! > defense.rotationIndex!,
    )
    expect(next?.buffs.get("Cadence")?.stack).toBe(2)
    // Later defenses can occur during the cooldown of a stored-Cadence conversion.
    if (index === 0) assert(next?.buffs.has("Riposte"))
  }
  expect(
    timeline.some(row => row.step.type === "event" && row.step.event === "Buff" && row.step.buff === "Cadence"),
  ).toBe(false)
  expect(timeline.some(row => row.step.type === "event" && row.step.event === "Delay" && !row.step.automatic)).toBe(
    false,
  )
})
