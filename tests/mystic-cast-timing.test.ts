import generalBuffsJson from "@gamedata/buff/general.json"
import { describe, expect, it } from "vitest"
const generalBuffs = asEffectDefinitions(generalBuffsJson)
import mysticBuffsJson from "@gamedata/buff/mystic.json"
const mysticBuffs = asEffectDefinitions(mysticBuffsJson)
import mysticDebuffsJson from "@gamedata/debuff/mystic.json"

import { asEffectDefinitions, asSkillRecords } from "./helpers/shippedData"
const mysticDebuffs = asEffectDefinitions(mysticDebuffsJson)
import mysticJson from "@gamedata/skill/mystic.json"
const mystic = asSkillRecords(mysticJson)
import { buildRotationTimeline, type TimelineBuildInput } from "@/calculations/rotationTimeline"
import { rotationInterrupts } from "@/skillInterrupts"

function mysticInput(skill: string, intoxicated = false, interruptAt?: string): TimelineBuildInput {
  return {
    rotation: {
      name: "Mystic timing",
      distanceEvaluation: true,
      ping: 40,
      infiniteVitality: true,
      steps: [
        { type: "skill", skill, interruptAt },
        { type: "skill", skill: "Followup" },
      ],
    },
    skills: { ...mystic, Followup: { castTime: 0.5, action: [{ type: "damage", time: 0.5, phyCoef: 1 }] } },
    eventDefinitions: { Move: { name: "Move", castTime: 0, action: [{ type: "move", time: 0 }] } },
    dots: {},
    effectDefinitions: { ...mysticBuffs, ...generalBuffs, ...mysticDebuffs },
    initialBuffs: intoxicated ? [{ name: "Intoxicated", stack: 1 }] : [],
    innerWayConditions: ["FuryHarvestT6"],
    innerWayRules: [],
    setupEffects: [],
    weapons: [],
  }
}

function castWithFollowup(skill: string, intoxicated = false, interruptAt?: string) {
  const rows = buildRotationTimeline(mysticInput(skill, intoxicated, interruptAt))
  return { cast: rows.find(row => row.rotationIndex === 0)!, next: rows.find(row => row.rotationIndex === 1)! }
}

describe("Flute release", () => {
  it.each([undefined, "FluteOfTheTidesCancel"])(
    "checks each target at selection and keeps the selected position through the delay (%s)",
    interruptAt => {
      const input = mysticInput("FluteOfTheTides", false, interruptAt)
      input.rotation.steps.unshift({ type: "event", event: "Move", before: { action: "start" }, distance: 20 })
      input.rotation.steps.push(
        { type: "event", event: "Move", startTime: 1, distance: 1 },
        { type: "event", event: "Move", startTime: 3.6, distance: 21 },
        { type: "event", event: "Move", startTime: 6, distance: 2 },
        { type: "event", event: "BattleEnd", startTime: 16 },
      )
      const rows = buildRotationTimeline(input)
      const ripple = rows.find(row => row.step.skill === "FluteRipple")!
      const landed = ripple.actions.flatMap((action, i) =>
        ripple.actionStates[i]?.combatOrder === undefined ? [] : [ripple.startTime + Number(action.time)],
      )
      expect(landed).toEqual([3.8, 8.8, 11.3, 13.8])
      expect(ripple.actionStates[0].distance).toBe(21)
      const cast = rows.find(row => row.rotationIndex === 1)!
      const attacks = cast.actions.flatMap((action, i) =>
        action.type === "damage" && cast.actionStates[i]?.combatOrder !== undefined ? [action.time] : [],
      )
      expect(attacks).toEqual(interruptAt ? [] : [3.187])
    },
  )

  function atDistance(distance: number, end?: number, anchor?: number, moveTo?: number) {
    const input = mysticInput("FluteOfTheTides")
    input.rotation.steps[0] = { type: "skill", skill: "FluteOfTheTides", moveTo }
    input.rotation.start = { step: 1, action: anchor }
    input.rotation.steps.unshift({ type: "event", event: "Move", before: { action: "start" }, distance })
    input.rotation.steps.push({ type: "event", event: "Move", startTime: 3.31, distance: 1 })
    if (end !== undefined) input.rotation.steps.push({ type: "event", event: "BattleEnd", startTime: end })
    const rows = buildRotationTimeline(input)
    const cast = rows.find(row => row.step.skill === "FluteOfTheTides")!
    const next = rows.find(row => row.step.skill === "Followup")!
    return { cast, next, battleStart: rows[0].battleStartTime }
  }

  it.each([
    [10, 3.397],
    [14, 3.517],
    [18, 3.607],
  ])("travels to %i m even after the player moves and starts the next cast", (distance, impact) => {
    const { cast, next } = atDistance(distance)
    expect(cast.effectiveCastTime).toBeCloseTo(3.3)
    expect(next.startTime).toBeCloseTo(3.34)
    expect(cast.actions[3].time).toBeCloseTo(impact, 8)
    expect(cast.actions[3].type).toBe("damage")
    expect(cast.actionStates[3].combatOrder).toBeDefined()
    expect(cast.actionStates[3].distance).toBe(1)
  })

  it.each([20, 21])("misses the outer edge or beyond at %i m even when the player closes the gap", distance => {
    const { cast, next } = atDistance(distance)
    expect(cast.actions[3].type).toBe("inactive")
    expect(cast.actionStates[3]?.combatOrder).toBeUndefined()
    expect(next.buffs.has("Flute")).toBe(false)
    expect(next.actionStates[0].buffs.get("Flute")?.appliedAt).toBeCloseTo(3.4)
  })

  it("does not credit an in-flight hit at Battle End", () => {
    expect(atDistance(10, 3.397).cast.actionStates[3]?.combatOrder).toBeUndefined()
  })

  it("samples walking at release and opens an action-anchored battle at impact", () => {
    const { cast, battleStart } = atDistance(25.935, undefined, 3, 1)
    expect(cast.actions[3].time).toBeCloseTo(3.397, 8)
    expect(battleStart).toBeCloseTo(3.397, 8)
    expect(cast.actionStates[3].combatOrder).toBeDefined()
  })
})

describe("Mystic cast timing with ping", () => {
  it.each([
    { skill: "SoaringSpin1", duration: 1.1818181818181817, hits: [0.8363151561377549] },
    { skill: "SoaringSpin2", duration: 2.02492899, hits: [0.8363151561377549, 2.02492899] },
    { skill: "DragonHeadTide", duration: 5.8, hits: [4.7375] },
    { skill: "BurstingNine", duration: 1.4, hits: Array(9).fill(1.1625) },
    { skill: "BurstingNine7Hits", duration: 1.4, hits: Array(7).fill(1.1625) },
    { skill: "BurstingNine2Shots7Hits", duration: 1.925, hits: [...Array(7).fill(1.1625), ...Array(7).fill(1.6125)] },
    { skill: "FluteOfTheTides", duration: 3.3, hits: [1.3, 3.187] },
  ])(
    "$skill preserves its hits, finishes at the selected boundary, and then pays the next ping",
    ({ skill, duration, hits }) => {
      const { cast, next } = castWithFollowup(skill)
      expect(cast.startTime).toBe(0)
      expect(cast.effectiveCastTime).toBeCloseTo(duration, 10)
      expect(next.startTime).toBeCloseTo(duration + 0.04, 10)
      const damage = cast.actions.flatMap((action, index) => (action.type === "damage" ? [{ action, index }] : []))
      expect(damage).toHaveLength(hits.length)
      damage.forEach(({ action, index }, i) => {
        expect(action.time).toBeCloseTo(hits[i], 10)
        expect(cast.actionStates[index]).toBeDefined()
      })
      const turnaround = next.buffs.get("Turnaround")
      expect(turnaround?.appliedAt).toBeCloseTo(cast.startTime + duration, 10)
    },
  )

  it.each(
    ["DragonsBreath1", "DragonsBreathSmolder1", "DragonsBreath2", "DragonsBreathSmolder2"].flatMap(skill =>
      [false, true].map(intoxicated => ({ skill, intoxicated })),
    ),
  )("$skill resolves the complete selected route with intoxicated=$intoxicated", ({ skill, intoxicated }) => {
    const { cast, next } = castWithFollowup(skill, intoxicated)
    const times = intoxicated ? [0.6064791536363635, 1.6975969436363636] : [1.27292535, 2.72768958]
    const two = skill.endsWith("2"),
      duration = times[two ? 1 : 0]
    expect(cast.effectiveCastTime).toBeCloseTo(duration, 10)
    expect(next.startTime).toBeCloseTo(cast.startTime + duration + 0.04, 10)
    const damage = cast.actions.filter(action => action.type === "damage")
    expect(damage).toHaveLength(two ? 3 : 1)
    expect(damage[0].time).toBeCloseTo(times[0], 10)
    damage.slice(1).forEach(action => expect(action.time).toBeCloseTo(times[1], 10))
    const burn = skill.includes("Smolder") ? "Smolder" : "Combustion"
    const lifetime = burn === "Combustion" ? 8 : 3.9
    const extension = burn === "Combustion" ? 3 : 8
    expect(next.debuffs.get(burn)?.expiresAt).toBeCloseTo(
      cast.startTime + times[0] + lifetime + (two ? extension : 0),
      10,
    )
    cast.actions.forEach((action, index) => {
      if (action.value !== burn) return
      expect(action.time).toBeCloseTo(action.type === "extend" && index > 5 ? times[1] : times[0], 10)
      expect(cast.actionStates[index]).toBeDefined()
    })
    expect(next.buffs.get("Turnaround")?.appliedAt).toBeCloseTo(cast.startTime + duration, 10)
    expect(next.buffs.has("Intoxicated")).toBe(true)
  })

  it.each(["DragonsBreath", "DragonsBreathSmolder"])("%s compares Hit 2 with the active recovery gate", skill => {
    const interruptAt = `${skill}2`
    const steps = [{ type: "skill", skill, interruptAt }] as const
    const regular = castWithFollowup(skill, false, interruptAt).cast
    const intoxicated = castWithFollowup(skill, true, interruptAt).cast
    expect(regular.defaultInterruptTime).toBeCloseTo(2.5, 9)
    expect(intoxicated.defaultInterruptTime).toBeCloseTo(2.28, 9)
    expect(rotationInterrupts(steps, mystic, undefined, [regular]).invalidSteps.size).toBe(0)
    expect(rotationInterrupts(steps, mystic, undefined, [intoxicated]).invalidSteps).toEqual(new Set([0]))
    expect(castWithFollowup(skill).cast.effectiveCastTime).toBeCloseTo(2.72768958, 9)
    expect(castWithFollowup(skill, true).cast.effectiveCastTime).toBeCloseTo(2.28, 9)
  })
})
