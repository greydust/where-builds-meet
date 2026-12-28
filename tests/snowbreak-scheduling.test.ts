import effects from "@gamedata/buff/stonesplit-strength.json"
import general from "@gamedata/skill/general.json"
import skills from "@gamedata/skill/snowparting-blade.json"
import { expect, it } from "vitest"

import {
  buildRotationTimeline,
  expandedSkillInterruptOptions,
  type RotationStep,
} from "@/calculations/rotationTimeline"
import { rotationInterrupts } from "@/skillInterrupts"

import { asEffectDefinitions, asSkillRecords } from "./helpers/shippedData"

function snowbreak(interruptAt: number, enhanced: boolean, tier4 = true, ironGuardUntil = 30, miss = false) {
  const steps: RotationStep[] = [
    { type: "skill", skill: "SnowpartingConversion" },
    { type: "skill", skill: "SnowpartingHeavyVC", interruptAt, ...(miss ? { hitModifier: "miss" as const } : {}) },
    { type: "skill", skill: "Deflect" },
    { type: "event", event: "Delay", duration: 2 },
  ]
  const definitions = asSkillRecords({
    ...general,
    ...skills,
    SnowpartingConversion: {
      ...skills.SnowpartingConversion,
      action: [...skills.SnowpartingConversion.action, { type: "apply", target: "self", value: "IronGuard", time: 0 }],
    },
  })
  const options = expandedSkillInterruptOptions("SnowpartingHeavyVC", definitions)
  expect(options.some(point => point.key === interruptAt)).toBe(true)
  const timeline = buildRotationTimeline({
    rotation: { name: "Snowbreak Deflect", steps, ping: 0 },
    skills: definitions,
    eventDefinitions: {},
    dots: {},
    effectDefinitions: asEffectDefinitions({
      ...effects,
      IronGuard: { ...effects.IronGuard, duration: ironGuardUntil },
    }),
    innerWayConditions: [
      "FrostCladNightT0",
      "FrostCladNightT1",
      "FrostCladNightT3",
      ...(tier4 ? ["FrostCladNightT4"] : []),
    ],
    innerWayRules: [],
    setupEffects: [],
    weapons: ["snowparting", "phalanxbane"],
    initialBuffs: enhanced ? [{ name: "InnerPassion", stack: 1 }] : [],
  })
  expect(rotationInterrupts(steps, definitions, "snowparting", timeline).invalidSteps.size).toBe(0)
  const vc = timeline.find(row => row.id === "rotation-1")!
  const deflect = timeline.find(row => row.id === "rotation-2")!
  expect(deflect.startTime - vc.startTime).toBeCloseTo(interruptAt, 8)
  expect(vc.actionStates[0]).toBeDefined()
  return timeline
    .filter(row => row.step.skill?.startsWith("AnxiSoldierSnowbreakSpring"))
    .map(row => ({
      skill: row.step.skill,
      times: row.actions.map(action => row.startTime + Number(action.time) - vc.startTime),
    }))
}

it.each([false, true])("cancels only the unscheduled VC soldier (enhanced %s)", enhanced => {
  expect(snowbreak(0.565, enhanced)).toEqual([])
  for (const time of [0.58, 0.6]) {
    const soldiers = snowbreak(time, enhanced)
    expect(soldiers).toHaveLength(1)
    expect(soldiers[0].skill).toBe(enhanced ? "AnxiSoldierSnowbreakSpringEnhanced" : "AnxiSoldierSnowbreakSpring")
    expect(soldiers[0].times).toHaveLength(4)
    for (const [index, offset] of [0.174, 0.414, 0.474, 0.714].entries())
      expect(soldiers[0].times[index]).toBeCloseTo(0.565 + offset, 9)
  }
})

it("keeps the regular soldier with Inner Passion below T4", () => {
  expect(snowbreak(0.6, true, false).map(row => row.skill)).toEqual(["AnxiSoldierSnowbreakSpring"])
})
it("does not summon on a missed Snowbreak", () => {
  expect(snowbreak(0.6, true, true, 30, true)).toEqual([])
})

it("checks Iron Guard at contact, before the soldier is scheduled", () => {
  const start = skills.SnowpartingConversion.castTime
  expect(snowbreak(0.6, true, true, start + 0.56)).toHaveLength(0)
  expect(snowbreak(0.6, true, true, start + 0.57)).toHaveLength(1)
})
