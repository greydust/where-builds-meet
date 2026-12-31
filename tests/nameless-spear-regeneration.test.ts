import { describe, expect, it } from "vitest"

import { innerWayConditionsFor, innerWayEffectRulesFor } from "@/application/characterComposition"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { allSkillDefinitions, effectDefinitions } from "@/application/gameData/skills"
import { buildRotationTimeline, type EditableObject, type SkillRecord } from "@/calculations/rotationTimeline"
import { martialArtEffectsForRank } from "@/data/martialArtTalents"

const setupEffects = martialArtEffectsForRank(martialArtDefinitions, ["namelessSpear"], 13)
const hit = (time: number) => ({ type: "damage", phyCoef: 1, time })

function run({
  startAction,
  initial = 10,
  maximum = 100,
  duration = 1,
  endurance,
  actions = [hit(0), hit(duration)],
  talent = true,
  suppression = 0,
}: {
  startAction?: number
  initial?: number
  maximum?: number
  duration?: number
  endurance?: SkillRecord["endurance"]
  actions?: EditableObject[]
  talent?: boolean
  suppression?: number
} = {}) {
  return buildRotationTimeline({
    rotation: {
      name: "Natural recovery",
      ping: 0,
      start: startAction === undefined ? undefined : { step: 0, action: startAction },
      steps: [{ type: "skill", skill: "Probe" }],
    },
    skills: { Probe: { castTime: duration, endurance, action: actions } },
    eventDefinitions: {},
    dots: {},
    effectDefinitions: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: talent ? setupEffects : [],
    weapons: ["namelessSpear"],
    initialResources: { Endurance: initial, HeavensWill: 0 },
    resourceMaximums: { Endurance: maximum },
    resourceRegeneration: { Endurance: 10, HeavensWill: 0.1 },
    resourceSpendRegenDelay: { Endurance: suppression },
  })[0]
}

describe("Nameless Spear natural Endurance recovery", () => {
  it.each([
    { initial: 10, expected: 22 },
    { initial: 30, expected: 40 },
    { initial: 40, expected: 50 },
    { initial: 24, expected: 35 },
    { initial: 95, expected: 100 },
  ])("regenerates from $initial to $expected across one second", ({ initial, expected }) => {
    const row = run({ initial })
    expect(row.actionStates[1].resources.Endurance).toBeCloseTo(expected, 8)
    expect(row.actionStates[1].resources.HeavensWill).toBeCloseTo(0.1, 8)
  })

  it("requires the talent and uses the current maximum for its threshold", () => {
    expect(run({ talent: false }).actionStates[1].resources.Endurance).toBe(20)
    expect(run({ initial: 40, maximum: 200 }).actionStates[1].resources.Endurance).toBe(52)
  })

  it("splits a draining span when it falls below the threshold", () => {
    const row = run({ initial: 35, duration: 2, endurance: { consumption: 20 } })
    // Half a second at -10/s, followed by 1.5 seconds at -8/s.
    expect(row.actionStates[1].resources.Endurance).toBe(18)
  })

  it("does not depend on unrelated events subdividing a regeneration span", () => {
    const whole = run({ initial: 24, duration: 3 })
    const split = run({ initial: 24, duration: 3, actions: [hit(0), hit(0.25), hit(0.5), hit(1), hit(3)] })
    expect(split.actionStates[4].resources.Endurance).toBe(whole.actionStates[1].resources.Endurance)
  })

  it("holds at the threshold when drain falls between the two natural rates", () => {
    for (const initial of [29, 30, 31]) {
      expect(run({ initial, duration: 3, endurance: { consumption: 11 } }).actionStates[1].resources.Endurance).toBe(30)
    }
  })

  it("applies to a cast's natural rate override without increasing its drain", () => {
    const row = run({ endurance: { regeneration: 0.001, consumption: 2 } })
    expect(row.actionStates[1].resources.Endurance).toBeCloseTo(8.0012, 8)
  })

  it("keeps battle ticks across off-grid spends, suppression and a direct refund", () => {
    const row = run({
      initial: 100,
      talent: false,
      suppression: 0.12,
      actions: [
        hit(0),
        { type: "consumeResource", value: "Endurance", amount: 10, time: 0.05 },
        hit(0.199),
        hit(0.2),
        { type: "addResource", value: "Endurance", amount: 2, time: 0.24 },
        hit(0.299),
        hit(0.3),
        hit(0.301),
      ],
    })
    expect([2, 3, 5, 6, 7].map(i => row.actionStates[i].resources.Endurance)).toEqual([90, 91, 93, 94, 94])
  })

  it("anchors the first tick to the battle action after preparation", () => {
    const row = run({ talent: false, startAction: 1, actions: [hit(0), hit(0.075), hit(0.174), hit(0.175)] })
    expect(row.actionStates[1].resources.Endurance).toBeCloseTo(10.75)
    expect(row.actionStates[2].resources.Endurance).toBeCloseTo(10.75)
    expect(row.actionStates[3].resources.Endurance).toBeCloseTo(11.75)
  })

  it("waits for the first affordable tick when a minimum falls between ticks", () => {
    const rows = buildRotationTimeline({
      rotation: {
        name: "Readiness",
        ping: 0,
        steps: [
          { type: "skill", skill: "Spend" },
          { type: "skill", skill: "Gated" },
        ],
      },
      skills: {
        Spend: {
          castTime: 0.16,
          action: [hit(0), { type: "consumeResource", value: "Endurance", amount: 10, time: 0.05 }],
        },
        Gated: { castTime: 0.1, minimumResources: { Endurance: 50 }, action: [hit(0)] },
      },
      initialResources: { Endurance: 59.5 },
      resourceMaximums: { Endurance: 100 },
      resourceRegeneration: { Endurance: 10 },
      resourceSpendRegenDelay: { Endurance: 0.12 },
      eventDefinitions: {},
      dots: {},
      effectDefinitions: {},
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [],
      weapons: [],
    })
    const gated = rows.find(row => row.step.skill === "Gated")!
    expect(gated.startTime).toBeCloseTo(0.2, 8)
    expect(gated.resources.Endurance).toBeCloseTo(50.5, 8)
  })

  it("respects suppression after a direct spend", () => {
    const row = run({
      initial: 20,
      duration: 2,
      suppression: 1.2,
      actions: [{ type: "consumeResource", value: "Endurance", amount: 10, time: 0 }, hit(1), hit(2)],
    })
    expect(row.actionStates[1].resources.Endurance).toBe(10)
    expect(row.actionStates[2].resources.Endurance).toBeCloseTo(19.6, 8)
  })

  it("leaves Spear Q and Mountain's Might direct restores unchanged below 30%", () => {
    const ways = [{ innerWay: "MountainsMight", tier: "T6" }] as const
    for (const skill of ["QiankunsLock", "QiankunsLockCancel", "ChargedHit"]) {
      const rows = buildRotationTimeline({
        rotation: { name: "Direct recovery", ping: 0, steps: [{ type: "skill", skill }] },
        skills: { ...allSkillDefinitions, ChargedHit: { castTime: 0, tags: ["Charged"], action: [hit(0)] } },
        eventDefinitions: {},
        dots: {},
        effectDefinitions,
        innerWayConditions: [...innerWayConditionsFor([...ways], undefined)],
        innerWayRules: innerWayEffectRulesFor([...ways], 17),
        setupEffects,
        weapons: ["namelessSword", "namelessSpear"],
        initialDebuffs: [{ name: "QiImbalance", stack: 1, appliedAt: 0 }],
        initialResources: { Endurance: 0 },
        resourceMaximums: { Endurance: 100 },
      })
      expect(rows[0].timelineResourceSummary?.Endurance.final).toBe(skill === "ChargedHit" ? 8 : 60)
    }
  })
})
