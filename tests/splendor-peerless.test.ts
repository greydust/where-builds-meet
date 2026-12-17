import { expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { defaultSkillMaps } from "@/application/gameData/skills"
import { buildPresetRotationBundle } from "@/application/graduation"
import { migrateRotation } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline } from "@/calculations/rotationTimeline"
import { rotationInterrupts } from "@/skillInterrupts"

import { loadDpsSnapshotCases } from "./helpers/dps-snapshot-fixtures"

it("moves on the single-wave release and clips travel when canceled at the projectile request", () => {
  const rows = buildRotationTimeline({
    rotation: {
      name: "Single wave",
      steps: [
        { type: "event", event: "Move", before: { action: "start" }, distance: 8 },
        { type: "skill", skill: "VagrantSword2", interruptAt: "segment:2:1" },
        { type: "skill", skill: "VagrantSword2" },
        { type: "skill", skill: "Deflect" },
      ],
    },
    skills: { ...defaultSkillMaps.NamelessSword, ...defaultSkillMaps.General },
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: ["namelessSword"],
  }).filter(row => row.kind === "rotation" && row.step.type === "skill")
  expect(rows[0].actionStates[1].distance).toBeCloseTo(8 - 0.5343459, 6)
  expect(rows[1].distance).toBeCloseTo(rows[0].actionStates[1].distance, 6)
  expect(rows[2].distance).toBeCloseTo(rows[1].distance - 1.405372, 6)
})

it("keeps all 84 Splendor waves within one minute without Peerless Stance on the dummy", async () => {
  const cases = (await loadDpsSnapshotCases()).filter(entry => entry.pathId === "bellstrikeSplendor")
  expect(cases).toHaveLength(4)
  for (const entry of cases) {
    const bundle = buildPresetRotationBundle(
      { pathId: entry.pathId, ...entry.fixture, rotation: entry.rotation, skillOverrides: {}, previewId: null },
      entry.fixture.build,
    )!
    bundle.timeline.collectInterruptTimes = true
    const result = calculateRotationBaseline(bundle, true)
    const { steps } = migrateRotation(entry.rotation)
    const checks = rotationInterrupts(steps, bundle.timeline.skills, bundle.timeline.weapons[0], result.timeline)
    expect([...checks.invalidSteps]).toEqual([])
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    expect(casts.filter(row => row.skipped || row.invalidCombo)).toHaveLength(0)
    const flutes = casts.flatMap((row, index) => (row.step.skill === "FluteOfTheTidesCancel" ? [index] : []))
    expect(flutes).toHaveLength(2)
    expect(casts[flutes[0] + 1].distance).toBe(12)
    expect(casts[flutes[1]].distance).toBe(1)
    expect(casts[flutes[1] + 1].distance).toBeCloseTo(5, 8)
    const opening = casts.findIndex(row => row.step.skill === "VagrantSword2")
    const first = casts[opening]
    expect(first.actionStates[1].distance).toBeCloseTo(15.5 - 0.1699277, 6)
    expect(casts[opening + 1].distance).toBeCloseTo(15.5 - 1.3250752, 6)
    const instant = casts[opening + 2]
    expect(instant.effectiveCastTime).toBeCloseTo(0.85, 8)
    expect(casts[opening + 3].distance).toBeCloseTo(instant.distance - 1.3821897, 6)
    expect(Math.min(...casts.map(row => row.distance))).toBe(1)
    for (const sword of result.timeline.filter(row => row.step.skill === "VagrantSword2")) {
      expect(sword.baseResourceConsumption?.Endurance).toBeCloseTo(20, 6)
    }
    for (const row of result.timeline.filter(row => row.baseResourceConsumption?.Vitality)) {
      expect(row.resources.Vitality).toBeGreaterThanOrEqual(row.baseResourceConsumption!.Vitality)
    }
    let distantWaves = 0
    const hits = result.timeline.flatMap(row =>
      row.step.skill === "VagrantSword2"
        ? row.actions.flatMap((action, index) => {
            const time = row.startTime + Number(action.time ?? 0) - result.anchorTime
            const landed =
              action.type === "damage" &&
              (result.actionBreakdowns[`${row.id}:${index}`]?.total ?? 0) > 0 &&
              time >= 0 &&
              time <= result.duration
            if (!landed) return []
            const state = row.actionStates[index]
            if (state.distance >= 9 && state.buffs.has("Flute")) distantWaves++
            return [time]
          })
        : [],
    )
    expect(hits).toHaveLength(84)
    expect(distantWaves).toBeGreaterThanOrEqual(14)
    expect(hits.at(-1)).toBeCloseTo(59.511, 6)
    const damageHits = (skill: string) =>
      result.timeline.flatMap(row =>
        row.step.skill === skill ? row.actions.filter(action => action.type === "damage") : [],
      )
    expect(damageHits("QiankunsLock")).toHaveLength(1)
    expect(damageHits("QiankunsLockCancel")).toHaveLength(0)
    expect(damageHits("DauntingStrikeCancel")).toHaveLength(5)
    const finisher = casts.at(-1)!
    expect(finisher.step.skill).toBe("ShadowStep")
    expect(finisher.baseResourceConsumption?.Endurance).toBeCloseTo(20, 6)
    expect(
      finisher.actions.some(
        (action, index) =>
          action.type === "damage" && (result.actionBreakdowns[`${finisher.id}:${index}`]?.total ?? 0) > 0,
      ),
    ).toBe(true)
    expect(result.duration).toBeCloseTo(60, 8)
    for (const row of result.timeline) {
      expect(row.buffs.has("PeerlessStance")).toBe(false)
      for (const state of Object.values(row.actionStates)) expect(state.buffs.has("PeerlessStance")).toBe(false)
    }
  }
})
