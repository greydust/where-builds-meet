import { assert, describe, expect, it } from "vitest"

import type { InnerWayEffectRule, SkillRecord } from "@/calculations/rotationTimeline"

import { withImmediateAttacks } from "./helpers/attack-response-fixtures"
import { castStep, delayStep } from "./helpers/rotationSteps"
import { asEffectDefinitions, asSkillRecords } from "./helpers/shippedData"

// Ported from script/probe/check-breaking-point.mjs.
describe("breaking-point", () => {
  it("Breaking Point stacking and dodge proc cooldown checks passed", async () => {
    const { buildRotationTimeline } = await import("@/calculations/rotationTimeline")
    const buffs = (await import("@gamedata/buff/bamboocut-wind.json")).default
    const generalBuffs = (await import("@gamedata/buff/general.json")).default
    const breakingPoint = (await import("@gamedata/innerway/breaking-point.json")).default
    const generalSkills = (await import("@gamedata/skill/general.json")).default

    const hit: SkillRecord = {
      name: "Breaking Point probe hit",
      castTime: 1,
      action: [{ type: "damage", phyCoef: 1, attrCoef: 1, time: 0.5 }],
      modifier: [],
      tags: ["DirectDamage"],
    }
    const exhausted: SkillRecord = {
      name: "Exhausted",
      castTime: 0,
      action: [{ type: "apply", target: "target", value: "Exhausted", time: 0 }],
      tags: ["Event"],
    }
    const triggerDefinition = breakingPoint.effect.BreakingPointT0.trigger[0]
    const triggerRule: InnerWayEffectRule = {
      requirement: triggerDefinition.requirement,
      trigger: { target: triggerDefinition.target, action: triggerDefinition.action },
      effect: {},
      source: "BreakingPoint",
      tier: 0,
    }
    // The T4 tier only raises Disintegration's cap, so it carries a modify rule and the
    // empty effect sheet the app's own inner-way builder gives a rule without one.
    const maxStackRule: InnerWayEffectRule = {
      ...breakingPoint.effect.BreakingPointT4.effect[0],
      effect: {},
      source: "BreakingPoint",
      tier: 4,
    }
    const exhaustion = { name: "Exhausted", duration: 100, maxStack: 1 }
    const stackStarts = (hitCount: number, highTier: boolean) => {
      const timeline = buildRotationTimeline({
        rotation: {
          name: "Breaking Point stacking probe",
          steps: [
            ...Array.from({ length: hitCount }, () => castStep("Hit")),
            { type: "event", event: "Exhausted", startTime: 0 },
          ],
          eventTimeReference: "battleStart",
        },
        skills: { Hit: hit },
        eventDefinitions: { Exhausted: exhausted },
        dots: {},
        effectDefinitions: asEffectDefinitions({ ...buffs, Exhausted: exhaustion }),
        innerWayConditions: Array.from({ length: highTier ? 5 : 1 }, (_, tier) => `BreakingPointT${tier}`),
        innerWayRules: highTier ? [triggerRule, maxStackRule] : [triggerRule],
        setupEffects: [],
        weapons: [],
      })
      return timeline
        .filter(row => row.kind === "rotation" && row.step.type === "skill")
        .map(row => row.buffs.get("Disintegration")?.stack ?? 0)
    }
    expect(
      JSON.stringify(stackStarts(4, false)) === JSON.stringify([0, 1, 2, 3]),
      "Repeated Breaking Point triggers must accumulate to the default three-stack cap.",
    ).toBeTruthy()
    expect(
      JSON.stringify(stackStarts(6, true)) === JSON.stringify([0, 1, 2, 3, 4, 5]),
      "Breaking Point T4 must accumulate Disintegration to five stacks.",
    ).toBeTruthy()
    const runDodgeProbe = (tier: number, sequence?: string[]) =>
      buildRotationTimeline({
        rotation: {
          name: "Breaking Point dodge cooldown probe",
          steps: [
            ...(sequence
              ? sequence.map(skill => castStep(skill))
              : [
                  castStep("PerfectDodge"),
                  castStep("Observe"),
                  delayStep(3.6),
                  castStep("PerfectDodge"),
                  castStep("Observe"),
                  castStep("Hit"),
                  castStep("Observe"),
                  delayStep(9.6),
                  castStep("PerfectDodge"),
                  castStep("Observe"),
                ]),
            { type: "event", event: "Exhausted", startTime: 0 },
          ],
          eventTimeReference: "battleStart",
        },
        skills: withImmediateAttacks({
          ...asSkillRecords(generalSkills),
          Hit: hit,
          Observe: { name: "Observe", castTime: 0, action: [], tags: [] },
        }),
        eventDefinitions: { Exhausted: exhausted },
        dots: {},
        effectDefinitions: asEffectDefinitions({ ...generalBuffs, ...buffs, Exhausted: exhaustion }),
        innerWayConditions: Array.from({ length: tier + 1 }, (_, index) => `BreakingPointT${index}`),
        innerWayRules: [triggerRule, maxStackRule],
        setupEffects: [],
        weapons: [],
        initialResources: { Vitality: 0 },
        resourceMaximums: { Vitality: 40 },
      })
    const swaps = runDodgeProbe(6, [
      "Hit",
      "Hit",
      "Hit",
      "Observe",
      "PerfectDodge",
      "Observe",
      ...Array.from({ length: 5 }, () => ["Hit", "Observe"]).flat(),
    ]).filter(row => row.step.skill === "Observe")
    expect(swaps.map(row => row.buffs.get("Disintegration")?.stack ?? 0)).toEqual([3, 0, 1, 2, 3, 4, 5])
    expect(swaps.map(row => row.buffs.get("DodgeDisintegration")?.stack ?? 0)).toEqual([0, 5, 0, 0, 0, 0, 0])
    const timeline = runDodgeProbe(6)
    const observations = timeline.filter(row => row.step.skill === "Observe")
    expect(observations.map(row => row.buffs.get("BreakingPointCooldown")?.expiresAt)).toEqual([15, 15, 15, 30])
    const procRows = timeline.filter(row => row.step.skill === "BreakingPointT6Dodge")
    expect(procRows.map(row => row.startTime)).toEqual([0, 15])
    expect(procRows[1].actionStates[0].buffs.has("BreakingPointCooldown")).toBe(false)
    const finalObservation = timeline.findLast(row => row.step.skill === "Observe")
    assert(finalObservation, "The dodge probe must observe the buff plate after its final dodge.")
    assert(
      finalObservation.resources.Vitality === 9,
      "All three dodges must grant Vitality even when the BP T6 proc is on cooldown.",
    )
    expect(observations.map(row => row.buffs.get("DodgeDisintegration")?.stack ?? 0)).toEqual([5, 5, 0, 5])
    const observedStacks = timeline
      .filter(row => row.step.skill === "Observe")
      .map(row => row.buffs.get("Disintegration")?.stack ?? 0)
    expect(
      JSON.stringify(observedStacks) === JSON.stringify([0, 0, 1, 0]),
      "Dodge must share only the T6 proc cooldown, permit normal stacks during it, and proc again at 15 seconds.",
    ).toBeTruthy()
    const dodges = timeline.filter(row => row.kind === "rotation" && row.step.skill === "PerfectDodge")
    expect(
      JSON.stringify(dodges.map(row => row.startTime)) === JSON.stringify([0, 4, 15]),
      "The BP T6 proc cooldown must not delay Perfect Dodge.",
    ).toBeTruthy()
    const lowerTierTimeline = runDodgeProbe(5)
    expect(lowerTierTimeline.every(row => !row.buffs.has("BreakingPointCooldown"))).toBe(true)
    expect(lowerTierTimeline.every(row => !row.buffs.has("DodgeDisintegration"))).toBe(true)
    const belowT6 = lowerTierTimeline
      .filter(row => row.step.skill === "Observe")
      .map(row => row.buffs.get("Disintegration")?.stack ?? 0)
    expect(
      JSON.stringify(belowT6) === JSON.stringify([0, 0, 1, 0]),
      "Dodges must not grant Disintegration below Breaking Point T6.",
    ).toBeTruthy()
  })
})
