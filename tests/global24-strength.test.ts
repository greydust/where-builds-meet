import { assert, describe, expect, it } from "vitest"

import { combatDefinitionsFor } from "@/application/gameData/previews"
import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import {
  buildRotationTimeline,
  expandedSkillInterruptOptions,
  type TimelineBuildInput,
} from "@/calculations/rotationTimeline"
import type { TrackedEffect } from "@/calculations/rotationTimeline"
import { migrateSkillTiming, rotationInterrupts } from "@/skillInterrupts"
import { resolveSkillCalculationDefinitions } from "@/skillOverrides"

const current = combatDefinitionsFor(null)

function timelineFor(definitions: typeof current, rotation: TimelineBuildInput["rotation"]): TimelineBuildInput {
  return {
    rotation,
    skills: Object.assign({}, ...Object.values(definitions.skillMaps)),
    dots: definitions.dotDefinitions,
    effectDefinitions: definitions.effectDefinitions,
    eventDefinitions: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: ["snowparting", "phalanxbane"],
  }
}

describe("Global 2.4 shipped combat behavior", () => {
  it.each([false, true])("times the second Q and its retained summon with Guard %s", guarded => {
    const skill = "PhalanxbaneQ"
    const input = timelineFor(current, { name: "Mo QQ", ping: 40, steps: [] })
    const cast = migrateSkillTiming({ type: "skill", skill, interruptAt: 0.311 }, input.skills)
    const check = (next: string) =>
      rotationInterrupts([cast, { type: "skill", skill: next }], input.skills).invalidSteps
    expect(check("Deflect").size).toBe(0)
    input.skills.TestSweep = { martialArt: "phalanxbane", interruptPriority: { priority: 3 } }
    expect(check("TestSweep")).toEqual(new Set([0]))
    input.rotation.steps = [
      cast,
      { type: "skill", skill: "Deflect" },
      { type: "skill", skill: "PhalanxbaneLight1" },
      { type: "skill", skill: "PhalanxbaneLight1" },
    ]
    const rows = buildRotationTimeline({
      ...input,
      collectInterruptTimes: true,
      initialBuffs: guarded ? [{ name: "IronGuard", stack: 1 }] : [],
    })
    const hit = guarded ? 0.23939795133333333 : 0.310754856
    const row = rows[0]
    expect(row.startTime).toBeCloseTo(0.04, 9)
    expect(row.actions[1].time).toBeCloseTo(0.04 + hit, 9)
    expect(row.effectiveCastTime).toBeCloseTo(0.04 + hit, 9)
    expect(row.interruptTimes?.get("segment:0:0")).toBeCloseTo(0.08 + hit, 9)
    const soldiers = rows.filter(entry => entry.step.skill === "AnxiSoldierTotalAnnihilation")
    expect(soldiers.map(soldier => Number(soldier.startTime.toFixed(9)))).toEqual(guarded ? [0.993] : [])
  })

  it.each([
    ["PhalanxbaneHeavyCharged1", [0.88175799, 1.00844938], [0.88175799, 1.00844938]],
    ["PhalanxbaneHeavyCharged2", [1.992618515, 2.150145564], [1.675951848, 1.833478898]],
    ["PhalanxbaneHeavyCharged3", [2.601688992, 2.750145564], [2.085022326, 2.233478898]],
  ] as const)("offers both direct hits on %s and preserves fast and regular charge timing", (skill, regular, fast) => {
    const definitions = timelineFor(current, { name: "Burning Heart", steps: [] })
    const options = expandedSkillInterruptOptions(skill, definitions.skills).filter(
      option => option.description.kind === "hit",
    )
    expect(options.map(({ description }) => description)).toEqual([
      { kind: "hit", count: 1 },
      { kind: "hit", count: 2 },
    ])
    for (const [index, option] of options.entries()) {
      for (const accelerated of [false, true]) {
        const [cast] = buildRotationTimeline({
          ...definitions,
          rotation: {
            ...definitions.rotation,
            ping: 0,
            steps: [
              { type: "skill", skill, interruptAt: option.key },
              { type: "skill", skill: "Deflect" },
            ],
          },
          initialBuffs: accelerated ? [{ name: "InnerPassion", stack: 1 }] : [],
        })
        expect(cast.actions.filter(action => action.type === "damage")).toHaveLength(index + 1)
        expect(cast.effectiveCastTime).toBeCloseTo((accelerated ? fast : regular)[index], 7)
      }
    }
  })

  it.each([false, true])("tracks Burning Heart III only below 8 m with accelerated charge %s", accelerated => {
    function hits(distance: number) {
      const input = timelineFor(current, {
        name: "Burning Heart boundary",
        distanceEvaluation: true,
        targetType: "SwordTrialDummy",
        steps: [
          { type: "event", event: "Move", before: { action: "start" }, distance },
          { type: "skill", skill: "PhalanxbaneHeavyCharged3", moveTo: null },
        ],
      })
      const rows = buildRotationTimeline({
        ...input,
        eventDefinitions: rotationEventDefinitions,
        initialBuffs: accelerated ? [{ name: "InnerPassion", stack: 1 }] : [],
      })
      return rows.flatMap(row => row.actions.flatMap(action => (action.type === "damage" ? [action.time] : [])))
    }
    const tracked = hits(7.99)
    expect(tracked).toHaveLength(2)
    expect(hits(8)).toEqual(tracked.slice(1))
    expect(hits(10)).toEqual(tracked.slice(1))
    expect(hits(11)).toEqual([])
  })

  it("grants Charge Enhancement only on the second contact against an exhausted target", () => {
    const remaining = (interruptAt: number) => {
      const rows = buildRotationTimeline({
        ...timelineFor(current, {
          name: "Burning Heart impact",
          steps: [
            { type: "skill", skill: "PhalanxbaneHeavyCharged3", interruptAt },
            { type: "skill", skill: "Deflect" },
          ],
        }),
        innerWayConditions: ["SteadfastDevotionT6"],
        initialDebuffs: [{ name: "Exhausted", stack: 1 }],
      })
      return rows.find(row => row.step.skill === "Deflect")!.buffs.get("ChargeEnhancement")?.stack ?? 0
    }
    expect(remaining(0.7158)).toBe(0)
    expect(remaining(0.8001455641666667)).toBe(3)
  })

  it("reports both third-stage Burning Heart markers with the row's charge route and ping", () => {
    const skill = "PhalanxbaneHeavyCharged3"
    const input = timelineFor(current, {
      name: "Burning Heart selector",
      ping: 40,
      steps: [
        { type: "skill", skill, interruptAt: 0.7158 },
        { type: "skill", skill: "Deflect" },
      ],
    })
    for (const [initialBuffs, expected] of [
      [[], [2.6416889924, 2.790145564166667]],
      [[{ name: "InnerPassion", stack: 1 }], [2.1250223258, 2.2734788975]],
    ] as const) {
      const [row] = buildRotationTimeline({ ...input, collectInterruptTimes: true, initialBuffs: [...initialBuffs] })
      expect(row.interruptTimes?.get(0.7158)).toBeCloseTo(expected[0], 9)
      expect(row.interruptTimes?.get(0.8001455641666667)).toBeCloseTo(expected[1], 9)
      expect(row.effectiveCastTime).toBeCloseTo(expected[0], 9)
      expect(row.actions.filter(action => action.type === "damage")).toHaveLength(1)
    }
  })

  it("can finish Legion Summon at its one-second Iron Guard application", () => {
    const skill = "PhalanxbaneSpecial"
    const input = timelineFor(current, {
      name: "Legion Summon",
      ping: 0,
      steps: [
        { type: "skill", skill, interruptAt: 1 },
        { type: "skill", skill: "Deflect" },
      ],
    })
    expect(expandedSkillInterruptOptions(skill, input.skills)[0]).toMatchObject({
      key: 1,
      elapsed: 1,
      description: { kind: "summon" },
    })
    const [summon, followUp] = buildRotationTimeline(input)
    expect(summon.effectiveCastTime).toBe(1)
    expect(followUp.buffs.get("IronGuard")?.appliedAt).toBe(summon.startTime + 1)
  })

  it("refreshes Iron Guard to 40 seconds under Steadfast Devotion and 30 without it", () => {
    // Both applies are always present in the row's action list, so neither the actions nor the
    // casting row can show which one ran: a row snapshots the buff as it resolves, and the
    // re-application happens on the sub-action row. A second cast waits out QQ's cooldown, so
    // a later row observes the refreshed window.
    const ironGuardWindow = (innerWayConditions: string[]) => {
      const timeline = buildRotationTimeline({
        ...timelineFor(current, {
          name: "Preview",
          steps: [
            // Legion Summon puts Iron Guard up first, which is what lets the Soul resolve.
            { type: "skill", skill: "PhalanxbaneSpecial" },
            { type: "skill", skill: "PhalanxbaneQ" },
            // A second cast waits out QQ's cooldown, so a later row observes the window the
            // Soul's re-application left behind rather than the one Legion Summon opened.
            { type: "skill", skill: "PhalanxbaneQ" },
          ],
        }),
        innerWayConditions,
      })
      let widest = 0
      for (const row of timeline) {
        const guard = (row.buffs.get("IronGuard") ?? {}) as { appliedAt?: number; expiresAt?: number }
        if (guard?.appliedAt === undefined || guard.expiresAt === undefined) continue
        widest = Math.max(widest, guard.expiresAt - guard.appliedAt)
      }
      assert(widest > 0, "Iron Guard must be tracked.")
      return widest
    }
    const withoutDevotion = ["FrostCladNightT0", "FrostCladNightT1"]
    const withDevotion = [...withoutDevotion, "SteadfastDevotionT0", "SteadfastDevotionT1"]
    // The Soul re-applies the buff outright, so the window is the applied duration rather
    // than 30 seconds plus an extension.
    expect(ironGuardWindow(withoutDevotion)).toBe(30)
    expect(ironGuardWindow(withDevotion)).toBe(40)
  })

  it("resolves Total Annihilation to the base hit without Iron Guard and the Soul hit with it", () => {
    const rotation = {
      name: "Preview",
      steps: [
        { type: "skill" as const, skill: "PhalanxbaneQ" },
        { type: "skill" as const, skill: "PhalanxbaneSpecial" },
        { type: "skill" as const, skill: "PhalanxbaneQ" },
      ],
    }
    const timeline = buildRotationTimeline(timelineFor(current, rotation))
    const qq = timeline.filter(row => row.step.skill === "PhalanxbaneQ")
    assert(qq.length === 2, "Both Total Annihilation casts must produce a row.")
    // The first cast has no Iron Guard, so it falls back to the shipped coefficients; Legion
    // Summon then applies Iron Guard, so the second cast resolves the Soul sub-action.
    const coefficientsOf = (row: (typeof qq)[number]) =>
      row.actions
        .filter(action => action.type === "damage")
        .map(action => (action as { phyCoef?: number }).phyCoef)
        .filter(value => typeof value === "number")
    expect(coefficientsOf(qq[0])).toContain(1.8948)
    expect(coefficientsOf(qq[1])).toContain(3.5256)
    expect(coefficientsOf(qq[1])).not.toContain(1.8948)
  })

  it("picks the soldier from Inner Passion at cast start, not after VC consumes it", () => {
    // VC consumes Inner Passion at 0.565 and its triggers land on that same timestamp, so a
    // live requirement would read the stack the consume just spent. One stack is what separates
    // the two readings: the consume empties it, so a live check finds nothing and dispatches
    // the plain soldier instead. The trigger also needs Frost-Clad Night and Iron Guard.
    const dispatched = buildRotationTimeline({
      ...timelineFor(current, {
        name: "Preview",
        steps: [
          { type: "skill", skill: "PhalanxbaneSpecial" },
          { type: "skill", skill: "SnowpartingHeavyVC" },
        ],
      }),
      innerWayConditions: ["FrostCladNightT0", "FrostCladNightT1", "SteadfastDevotionT0", "SteadfastDevotionT1"],
      // An initial buff is applied persistent with no expiry, so a partial lifetime is
      // expressed as an apply action carrying the remaining seconds, not as a field on
      // the initial buff.
      initialBuffs: [{ name: "InnerPassion", stack: 1, maxStack: 4 } satisfies TrackedEffect],
      setupEffects: [
        {
          trigger: {
            event: "battleStart",
            action: { type: "apply", target: "self", value: "InnerPassion", duration: 12, time: 0 },
          },
        },
      ],
    })
      .filter(row => /AnxiSoldierSnowbreakSpring/.test(String(row.step.skill ?? "")))
      .map(row => String(row.step.skill))
    expect(dispatched).toEqual(["AnxiSoldierSnowbreakSpringEnhanced"])
  })

  it("still resolves a current record through the skill-override merge used by the editor", () => {
    const merged = resolveSkillCalculationDefinitions(
      current.skillMaps,
      current.effectDefinitions,
      current.dotDefinitions,
      {},
    )
    expect(merged.skills.PhalanxbaneQSoul).toBeDefined()
    expect(merged.effectDefinitions.Dread.effect).toEqual([{ stat: { physDmgBonus: 0.12, stonesplitDmgBonus: 0.12 } }])
    // A user override still wins over the shipped data, which is the documented precedence.
    const overridden = resolveSkillCalculationDefinitions(
      current.skillMaps,
      current.effectDefinitions,
      current.dotDefinitions,
      { Debuff: { Dread: { name: "Dread", effect: [{ hpDMGBonus: 0.5 }] } } },
    )
    expect(overridden.effectDefinitions.Dread.effect).toEqual([{ hpDMGBonus: 0.5 }])
  })
})
