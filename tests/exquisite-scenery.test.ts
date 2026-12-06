import { describe, expect, it } from "vitest"

import { emptyAttunementStats } from "@/calculations/attunementStats"
import type { InnerWayEffectRule } from "@/calculations/rotationTimeline"
import { effectState } from "@/calculations/trackedEffectState"

// Ported from script/probe/check-exquisite-scenery.mjs.
describe("exquisite-scenery", () => {
  it("Exquisite Scenery T6 tagged-damage checks passed", async () => {
    const { requirementsPass } = await import("@/calculations/rotationTimeline")
    const { calculateRotationBaseline } = await import("@/calculations/rotationCalculator")
    const { calculateDerivedStats } = await import("@/calculations/effectiveStats")
    const { emptyStats } = await import("@/data/statDefinitions")
    const exquisiteScenery = (await import("@gamedata/innerway/exquisite-scenery.json")).default

    const sceneryT6 = exquisiteScenery.effect.ExquisiteSceneryT6.effect[0]
    const sceneryT6Applies = (tags: string[]) =>
      requirementsPass(sceneryT6.requirement, effectState([]), effectState([]), tags, new Set(["ExquisiteSceneryT6"]), [
        "thundercry",
        "stormbreaker",
      ])
    expect(
      [
        ["ThundercryBlade", "Light", "Charged"],
        ["ThundercryBlade", "Heavy", "Charged"],
        ["ThundercryBlade", "Light", "VariedCombo"],
        ["ThundercryBlade", "Heavy", "VariedCombo"],
      ].every(sceneryT6Applies),
      "Exquisite Scenery T6 must grant its damage bonus to all four charged and charged-varied attack categories.",
    ).toBeTruthy()
    expect(
      !sceneryT6Applies(["ThundercryBlade", "Light"]) &&
        !sceneryT6Applies(["ThundercryBlade", "Charged"]) &&
        !sceneryT6Applies(["ThundercryBlade", "Heavy", "MartialArts"]),
      "Exquisite Scenery T6 must not affect attacks outside its charged and varied-combo categories.",
    ).toBeTruthy()

    const t6Rule = { requirement: sceneryT6.requirement, effect: sceneryT6.effect, source: "ExquisiteScenery", tier: 6 }
    const stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000, precision: 1 }
    const enemy = {
      name: "Probe",
      level: 96,
      defense: 0,
      physicalResistance: 0,
      bellstrikeResistance: 0,
      stonesplitResistance: 0,
      silkbindResistance: 0,
      bamboocutResistance: 0,
      judgementResistance: 0,
    }
    const sceneryDamage = (tags: string[], innerWayRules: InnerWayEffectRule[]) =>
      calculateRotationBaseline({
        timeline: {
          rotation: { name: "Scenery T6 probe", steps: [{ type: "skill", skill: "Hit" }] },
          skills: {
            Hit: {
              name: "Hit",
              castTime: 1,
              action: [{ type: "damage", phyCoef: 1, attrCoef: 1, phyBonus: 0, attrBonus: 0, time: 1 }],
              modifier: [],
              tags,
            },
          },
          eventDefinitions: {},
          dots: {},
          effectDefinitions: {},
          innerWayConditions: ["ExquisiteSceneryT6"],
          innerWayRules,
          setupEffects: [],
          weapons: ["thundercry", "stormbreaker"],
        },
        startAnchor: { rowId: "rotation-0", actionIndex: 0 },
        stats,
        attunement: emptyAttunementStats,
        enemy,
        derivedStats: calculateDerivedStats(stats, enemy.judgementResistance),
        weapons: ["thundercry", "stormbreaker"],
        statPriority: [],
        attunementPriority: [],
        innerWayPriority: [],
        setupComparisons: {},
      }).metrics.totalDamage

    const heavyCharged = ["ThundercryBlade", "Heavy", "Charged"]
    const heavyChargedBase = sceneryDamage(heavyCharged, [])
    expect(
      Math.abs(sceneryDamage(heavyCharged, [t6Rule]) / heavyChargedBase - 1.5) < 1e-9,
      "Exquisite Scenery T6 must multiply qualifying calculated damage by 1.5 when no other damage bonus is present.",
    ).toBeTruthy()
    const categoryBonusRule = { requirement: [], effect: { dmgBonus: 0.2 }, source: "Category bonus probe", tier: 0 }
    expect(
      Math.abs(sceneryDamage(heavyCharged, [categoryBonusRule, t6Rule]) / heavyChargedBase - 1.8) < 1e-9,
      "Exquisite Scenery T6 must multiply ordinary damage bonuses as a separate Base DMG Bonus category.",
    ).toBeTruthy()
    for (const tags of [
      ["ThundercryBlade", "Heavy", "MartialArts"],
      ["SnowpartingBlade", "Light", "Charged"],
      ["WillowbendFan", "Heavy", "VariedCombo"],
    ]) {
      expect(sceneryDamage(tags, [t6Rule])).toBe(sceneryDamage(tags, []))
    }
  })
})
