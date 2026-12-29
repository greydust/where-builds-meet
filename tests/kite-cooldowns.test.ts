import gauntlets from "@gamedata/skill/heavenwill-gauntlets.json"
import ropeDart from "@gamedata/skill/skygrasp-rope-dart.json"
import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline } from "@/calculations/rotationTimeline"

import { loadDpsSnapshotCases } from "./helpers/dps-snapshot-fixtures"
import { asSkillRecords } from "./helpers/shippedData"

it.each([
  { sequence: ["SnaringLashCancel", "SnaringLash", "SnaringLashCancel"], cooldown: 15 },
  { sequence: ["SnaringLash", "SnaringLashCancel", "SnaringLash"], cooldown: 15 },
  { sequence: ["SkyGrasped", "SkyGrasped"], cooldown: 18 },
  { sequence: ["AllUnderJustice", "AllUnderJustice"], cooldown: 6 },
  { sequence: ["CelestialMandate", "CelestialMandate"], cooldown: 2 },
  { sequence: ["HeavenwillDeclared", "CelestialMandate", "HeavenwillDeclared"], cooldown: 15 },
])("Kite casts respect cooldowns across $sequence", ({ sequence, cooldown }) => {
  const timeline = buildRotationTimeline({
    rotation: { name: "Kite cooldowns", ping: 0, steps: sequence.map(skill => ({ type: "skill", skill })) },
    skills: asSkillRecords({ ...gauntlets, ...ropeDart }),
    eventDefinitions: {},
    effectDefinitions: {},
    dots: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: ["heavenwill", "skygrasp"],
  })
  const casts = timeline.filter(row => row.step.type === "skill" && row.kind === "rotation")
  expect(casts).toHaveLength(sequence.length)
  expect(casts.at(-1)!.startTime - casts[0].startTime).toBeCloseTo(
    sequence.includes("HeavenwillDeclared") ? cooldown : cooldown * (sequence.length - 1),
    8,
  )
})

it("Kite spends Endurance on All Under Justice and releases Vile Condemned without a held drain", () => {
  const skillIds = ["AllUnderJustice", "VileCondemned"]
  const timeline = buildRotationTimeline({
    rotation: { name: "Kite Endurance", ping: 0, steps: skillIds.map(skill => ({ type: "skill", skill })) },
    skills: asSkillRecords(gauntlets),
    eventDefinitions: {},
    effectDefinitions: {},
    dots: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: ["heavenwill", "skygrasp"],
    initialResources: { Endurance: 100 },
    resourceMaximums: { Endurance: 100 },
    resourceRegeneration: { Endurance: 10 },
  })
  const special = timeline.find(row => row.kind === "rotation")!
  expect(special.resourceConsumption?.Endurance).toBe(25)
  expect(special.timelineResourceSummary?.Endurance?.consumed).toBe(25)
})

it("Kite DH lands Dragon Head during Exhausted and enhances the final End after recovery", async () => {
  const cases = (await loadDpsSnapshotCases()).filter(
    entry => entry.pathId === "bamboocutKite" && entry.fixture.rotation === "dummy-1-min-iv-bp-dh",
  )
  expect(cases.length).toBeGreaterThan(0)
  for (const { pathId, rotation, fixture } of cases) {
    const bundle = buildPresetRotationBundle(
      { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
      fixture.build,
    )!
    const result = calculateRotationBaseline(bundle)

    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const dodges = casts.filter(row => row.step.skill === "Dodge")
    const successes = result.timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")
    expect(successes.map(row => Math.floor(row.startTime - result.anchorTime))).toEqual([5, 11, 17, 23, 53])
    expect(successes.map(row => row.sourceRowId)).toEqual(dodges.map(row => row.id))
    const dragon = casts.find(row => row.step.skill === "DragonHeadTide")!
    const ends = casts.filter(row => row.step.skill === "VileCondemnedEnd4")
    const bp = bundle.timeline.innerWayConditions.includes("BreakingPointT0")
    for (const [row, exhausted] of [
      [dragon, true],
      [ends[1], true],
      [ends[2], false],
    ] as const) {
      const index = row.actions.findIndex(action => action.type === "damage")
      expect(index).toBeGreaterThanOrEqual(0)
      expect(row.actionStates[index].debuffs.has("Exhausted")).toBe(exhausted)
    }
    for (const row of [ends[1], ends[2]]) {
      const index = row.actions.findIndex(action => action.type === "damage")
      const { buffs } = row.actionStates[index]
      const stacks = (buffs.get("Disintegration")?.stack ?? 0) + (buffs.get("DodgeDisintegration")?.stack ?? 0)
      expect(stacks).toBe(bp ? 5 : 0)
    }
  }
})
