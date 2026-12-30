import buffs from "@gamedata/buff/stonesplit-strength.json"
import skills from "@gamedata/skill/thundercry-blade.json"
import { expect, it } from "vitest"

import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateDamageBreakdown } from "@/calculations/damage"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { buildRotationTimeline, expandedSkillInterruptOptions } from "@/calculations/rotationTimeline"
import { emptyStats } from "@/data/statDefinitions"
import { migrateSkillTiming } from "@/skillInterrupts"

import { asEffectDefinitions, asSkillRecords, skillActions } from "./helpers/shippedData"
import { rowCasting } from "./helpers/timelineRows"
it.each([
  [1, [1, 2]],
  [3, [1, 2]],
  [4.5, [2]],
  [5.2, [2]],
  [6, []],
  [11.5, []],
] as const)("checks Avalanche sweeps independently from %s m", (distance, expected) => {
  const simulate = (interruptAt?: string) => {
    const rows = buildRotationTimeline({
      rotation: {
        name: "Avalanche reach",
        targetType: "SwordTrialDummy",
        distanceEvaluation: true,
        steps: [
          { type: "event", event: "Move", before: { action: "start" }, distance },
          { type: "skill", skill: "Avalanche", interruptAt },
        ],
      },
      skills: asSkillRecords(skills),
      eventDefinitions: { Move: { action: [{ type: "move", time: 0 }] } },
      effectDefinitions: asEffectDefinitions(buffs),
      dots: {},
      weapons: ["thundercry"],
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [],
    })
    const cast = rows.find(row => row.step.skill === (interruptAt ?? "Avalanche"))!
    return cast.actions.flatMap((action, index) => (action.type === "damage" ? [index] : []))
  }
  expect(simulate()).toEqual(expected)
  expect(simulate("Avalanche1")).toEqual(expected.filter(index => index === 1))
})

it.each([
  [undefined, 1.85, 1.545, [0.393701, 1.065505]],
  ["Avalanche1", 2, 0.393701, [0.393701]],
] as const)(
  "%s removes only its charge when Riposte is consumed",
  (interruptAt, chargeDuration, releaseDuration, hitOffsets) => {
    const cast = { type: "skill", skill: "Avalanche", interruptAt } as const
    const timeline = buildRotationTimeline({
      rotation: {
        name: "Avalanche charge",
        ping: 40,
        steps: [{ type: "skill", skill: "Prepare" }, cast, cast, { type: "skill", skill: "Observe" }],
      },
      skills: asSkillRecords({
        ...skills,
        Prepare: { castTime: 0, action: [{ type: "apply", target: "self", value: "Riposte", time: 0 }] },
        Observe: { castTime: 0, action: [] },
      }),
      effectDefinitions: asEffectDefinitions(buffs),
      eventDefinitions: {},
      dots: {},
      weapons: ["thundercry"],
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [],
    })
    const [fast, slow] = timeline.filter(row => row.step.skill === (interruptAt ?? "Avalanche"))
    expect(fast.effectiveCastTime).toBeCloseTo(releaseDuration)
    expect(slow.effectiveCastTime).toBeCloseTo(chargeDuration + releaseDuration)
    expect(fast.actionStates[0].buffs.has("Riposte")).toBe(true)
    for (const [i, offset] of hitOffsets.entries()) {
      expect(fast.actions[i + 1].time).toBeCloseTo(offset)
      expect(slow.actions[i + 1].time).toBeCloseTo(offset + chargeDuration)
      expect(fast.actionStates[i + 1].buffs.has("Riposte")).toBe(false)
      expect(slow.actionStates[i + 1]).toBeDefined()
    }
    expect(slow.startTime).toBeCloseTo(fast.startTime + releaseDuration + 0.04)
    expect(rowCasting(timeline, "Observe")!.startTime).toBeCloseTo(
      slow.startTime + releaseDuration + chargeDuration + 0.04,
    )
  },
)
it("offers the legacy one-hit cast as a 2.318-second Avalanche timing", () => {
  const definitions = asSkillRecords(skills)
  expect(expandedSkillInterruptOptions("Avalanche", definitions)).toContainEqual({
    key: "Avalanche1",
    time: 2.318,
    elapsed: 2.318,
    description: { kind: "hit", count: 1 },
  })
  expect(migrateSkillTiming({ type: "skill", skill: "Avalanche1" }, definitions)).toEqual({
    type: "skill",
    skill: "Avalanche",
    interruptAt: "Avalanche1",
  })
})

it("resolves Avalanche hit damage from the corrected datamined coefficients and bonuses", () => {
  const stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000, minStonesplit: 1000, maxStonesplit: 1000, precision: 1 }
  const context = {
    stats,
    attunement: emptyAttunementStats,
    weapons: ["thundercry" as const],
    skillTags: skills.Avalanche.tags,
    buffs: [],
    effects: [],
    derivedStats: calculateDerivedStats(stats, 0),
    enemy: {
      name: "Dummy",
      level: 96,
      defense: 0,
      physicalResistance: 0,
      bellstrikeResistance: 0,
      stonesplitResistance: 0,
      silkbindResistance: 0,
      bamboocutResistance: 0,
      judgementResistance: 0,
    },
  }
  const hits = skills.Avalanche.action
    .filter(action => action.type === "damage")
    .map(action => calculateDamageBreakdown(action, context))
  expect(hits[0].physical).toBeCloseTo(2487.38, 6)
  expect(hits[0].stonesplit).toBeCloseTo(3363.045, 6)
  expect(hits[1].physical).toBeCloseTo(3672.08356, 6)
  expect(hits[1].stonesplit).toBeCloseTo(4964.81529, 6)
  const canceled = calculateDamageBreakdown(skillActions(asSkillRecords(skills).Avalanche1)[1], context)
  expect(canceled.total).toBeCloseTo(hits[0].total, 6)
})
