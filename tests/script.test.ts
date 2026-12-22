import generalBuffs from "@gamedata/buff/general.json"
import scripts from "@gamedata/script.json"
import { describe, expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { defaultSkillMaps } from "@/application/gameData/skills"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import {
  buildRotationTimeline,
  expandedSkillInterruptOptions,
  type RotationStep,
} from "@/calculations/rotationTimeline"
import { effectState } from "@/calculations/trackedEffectState"
import { emptyStats } from "@/data/statDefinitions"
import { canFollowInterrupt } from "@/skillInterrupts"

import { probeLoad } from "./helpers/probe-loader.js"
import { asEffectDefinitions } from "./helpers/shippedData"
import { rowWithId } from "./helpers/timelineRows"

// Ported from script/probe/check-script.mjs.
describe("setup timeline selection", () => {
  it.each([
    ["Plain", "Timed", true],
    ["Timed", "Plain", true],
    ["Plain", "OtherPlain", false],
    ["Timed", "Timed", false],
    ["Plain", "Plain", false],
  ])("%s -> %s rebuilds=%s", async (current, replacement, expected) => {
    const { setupSelectionChangesTimeline } = await import("@/data/scriptDefinitions")
    expect(
      setupSelectionChangesTimeline(current, replacement, {
        Plain: {},
        OtherPlain: { altersTimeline: false },
        Timed: { altersTimeline: true },
      }),
    ).toBe(expected)
  })
})

describe("script", () => {
  it("Script thresholds, absolute self HP, Take Damage, and Revelry checks passed", async () => {
    const { buildRotationTimeline, requirementsPass } = await probeLoad<
      typeof import("@/calculations/rotationTimeline")
    >("/src/calculations/rotationTimeline.ts")
    expect(
      requirementsPass(
        scripts.Wraithstrike.effect.requirement,
        effectState([]),
        effectState([]),
        [],
        new Set(),
        [],
        {},
        { targetQiPercentage: 39 },
      ),
      "Wraithstrike must activate below 40% target Qi.",
    ).toBeTruthy()
    expect(
      !requirementsPass(
        scripts.Insight.effect.requirement,
        effectState([]),
        effectState([]),
        ["MartialArts"],
        new Set(),
        [],
        {},
        { targetHPPercentage: 80 },
      ),
      "Insight must require the Mystic skill tag.",
    ).toBeTruthy()

    const timeline = buildRotationTimeline({
      rotation: {
        name: "Revelry probe",
        steps: [
          { type: "event", event: "SelfHP", before: { action: 1 }, currentHP: 200 },
          { type: "event", event: "TakeDamage", before: { action: 1 }, damage: 1 },
          { type: "skill", skill: "Hit" },
        ],
        start: { step: 2 },
      },
      skills: {
        Hit: {
          name: "Hit",
          castTime: 1,
          action: [
            { type: "damage", phyCoef: 1, attrCoef: 1, time: 0 },
            { type: "damage", phyCoef: 1, attrCoef: 1, time: 1 },
          ],
          tags: [],
        },
      },
      eventDefinitions: {
        SelfHP: { name: "Self HP", castTime: 0, action: [{ type: "setHP", time: 0 }], tags: ["Event"] },
        TakeDamage: { name: "Take Damage", castTime: 0, action: [{ type: "takeDamage", time: 0 }], tags: ["Event"] },
      },
      dots: {},
      effectDefinitions: asEffectDefinitions(generalBuffs),
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [scripts.Revelry.effect],
      weapons: [],
      maxHP: 1000,
    })
    const hit = rowWithId(timeline, "rotation-2")
    const takeDamageRow = rowWithId(timeline, "rotation-1")
    expect(
      takeDamageRow?.sourceRowId === hit?.id && takeDamageRow?.startTime === 1,
      "Take Damage must remain attached to its selected skill action.",
    ).toBeTruthy()
    expect(
      hit?.actionStates[0].currentHP === 1000 && hit?.actionStates[1].currentHP === 199,
      "Self HP and Take Damage must affect only their attached action and later state.",
    ).toBeTruthy()
    expect(
      !hit?.actionStates[0].buffs.has("Revelry") && hit?.actionStates[1].buffs.has("Revelry"),
      "Revelry Script must apply Revelry when Take Damage leaves self HP at 30% or below.",
    ).toBeTruthy()

    const stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000, precision: 1, critical: 1, critDmgBonus: 0.35 }
    const thresholdResult = calculateRotationBaseline({
      timeline: {
        rotation: {
          name: "Target HP Script probe",
          targetHP: 2500,
          steps: [{ type: "skill", skill: "DoubleHit" }],
          start: { step: 0 },
        },
        skills: {
          DoubleHit: {
            name: "Double Hit",
            castTime: 1,
            action: [
              { type: "damage", phyCoef: 1, attrCoef: 1, time: 0 },
              { type: "damage", phyCoef: 1, attrCoef: 1, time: 1 },
            ],
            tags: ["Mystic"],
          },
        },
        eventDefinitions: {},
        dots: {},
        effectDefinitions: asEffectDefinitions(generalBuffs),
        innerWayConditions: [],
        innerWayRules: [],
        setupEffects: [scripts.Insight.effect],
        weapons: [],
        maxHP: 1000,
      },
      startAnchor: { rowId: "rotation-0" },
      stats,
      attunement: emptyAttunementStats,
      enemy: {
        name: "Probe",
        level: 96,
        defense: 0,
        physicalResistance: 0,
        bellstrikeResistance: 0,
        stonesplitResistance: 0,
        silkbindResistance: 0,
        bamboocutResistance: 0,
        judgementResistance: 0,
      },
      derivedStats: calculateDerivedStats(stats, 0),
      weapons: [],
      statPriority: [],
      attunementPriority: [],
      innerWayPriority: [],
      setupComparisons: {},
    })
    expect(
      thresholdResult.actionBreakdowns["rotation-0:0"].total > thresholdResult.actionBreakdowns["rotation-0:1"].total,
      `Target-HP Script requirements must be reevaluated after preceding calculated damage (${thresholdResult.actionBreakdowns["rotation-0:0"].total} -> ${thresholdResult.actionBreakdowns["rotation-0:1"].total}).`,
    ).toBeTruthy()
  })
})

describe("medicine Scripts", () => {
  const medicineAt = (startTime: number): RotationStep => ({ type: "event", event: "UseMedicine", startTime })
  const observe = (script: keyof typeof scripts, uses: number[], observations: number[], anchorTime = 0) => {
    const rows = buildRotationTimeline({
      rotation: {
        name: "Medicine Script",
        steps: [{ type: "skill", skill: "Observe" }, ...uses.map(medicineAt)],
        start: { step: 0, action: observations.indexOf(anchorTime) },
      },
      skills: {
        Observe: {
          name: "Observe",
          castTime: 40,
          action: observations.map(time => ({ type: "damage", phyCoef: 1, time })),
        },
      },
      eventDefinitions: rotationEventDefinitions,
      dots: {},
      effectDefinitions: asEffectDefinitions(generalBuffs),
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [scripts[script].effect],
      weapons: [],
      initialResources: { Vitality: 0 },
      resourceMaximums: { Vitality: 100 },
      maxHP: 1000,
    })
    return rowWithId(rows, "rotation-0").actionStates
  }

  it.each([
    ["Clarity", "ClarityScript"],
    ["HonedBlade", "HonedBladeScript"],
    ["Dusting", "DustingScript"],
  ] as const)("%s ignores prep and stops applying after three uses", (script, buff) => {
    const states = observe(script, [0.5, 1, 13, 25, 37], [1, 2, 12, 14, 26, 38], 1)
    expect(Object.values(states).map(state => state.buffs.has(buff))).toEqual([true, true, false, true, true, false])
  })

  it("Dusting restores two Vitality on each of ten ticks", () => {
    const states = observe("Dusting", [1], [0, 1.5, 2.1, 3.1, 11.2, 12])
    expect(Object.values(states).map(state => state.resources.Vitality)).toEqual([0, 0, 2, 4, 20, 20])
  })

  it.each([
    { route: "full cast", interruptAt: undefined, duration: 1.623, scriptExpiresAt: 12.623 },
    { route: "recovery interrupt", interruptAt: 1.371, duration: 1.371, scriptExpiresAt: undefined },
  ])("heals at item use and handles the Script after a $route", ({ interruptAt, duration, scriptExpiresAt }) => {
    const stats = { ...emptyStats, maxHp: 200_000, crit: 0.8, criticalHealingBonus: 1.5 }
    const result = calculateRotationBaseline({
      timeline: {
        rotation: {
          name: "Use Medicine",
          ping: 85,
          groupSize: 5,
          steps: [
            { type: "skill", skill: "Prepare" },
            { type: "event", event: "TakeDamage", startTime: 0.25, damage: 180_000 },
            { type: "skill", skill: "UseMedicine", interruptAt },
            { type: "skill", skill: "Observe" },
          ],
        },
        skills: {
          Prepare: { castTime: 1, ignorePing: true, action: [] },
          UseMedicine: defaultSkillMaps.General.UseMedicine,
          Observe: { castTime: 0, ignorePing: true, action: [{ type: "damage", time: 0, phyCoef: 1 }] },
        },
        eventDefinitions: rotationEventDefinitions,
        dots: {},
        effectDefinitions: asEffectDefinitions(generalBuffs),
        innerWayConditions: [],
        innerWayRules: [],
        setupEffects: [scripts.Clarity.effect],
        weapons: [],
        maxHP: stats.maxHp,
      },
      startAnchor: { rowId: "rotation-0" },
      stats,
      derivedStats: calculateDerivedStats(stats, 0),
      attunement: emptyAttunementStats,
      enemy: {
        name: "Probe",
        level: 96,
        defense: 0,
        physicalResistance: 0,
        bellstrikeResistance: 0,
        stonesplitResistance: 0,
        silkbindResistance: 0,
        bamboocutResistance: 0,
        judgementResistance: 0,
      },
      weapons: [],
      statPriority: [],
      attunementPriority: [],
      innerWayPriority: [],
      setupComparisons: {},
    })
    const medicine = rowWithId(result.timeline, "rotation-2")
    const observation = rowWithId(result.timeline, "rotation-3")
    expect(medicine.startTime).toBe(1)
    expect(medicine.effectiveCastTime).toBeCloseTo(duration)
    expect(medicine.actions[0].time).toBeCloseTo(0.797)
    expect(medicine.actionStates[0].currentHP).toBe(20_000)
    expect(medicine.actionStates[0].buffs.has("ClarityScript")).toBe(false)
    expect(observation.startTime).toBeCloseTo(1 + duration)
    expect(observation.actionStates[0].currentHP).toBe(132_000)
    const expiresAt = observation.actionStates[0].buffs.get("ClarityScript")?.expiresAt
    expect(expiresAt === undefined ? undefined : Number(expiresAt.toFixed(3))).toBe(scriptExpiresAt)
    expect(result.metrics.totalHealing).toBe(112_000)
  })

  it("skips medicine at full HP without delaying a subsequent valid cast or activating its Script", () => {
    const rows = buildRotationTimeline({
      rotation: {
        name: "Medicine eligibility",
        steps: [
          { type: "event", event: "SelfHP", before: { action: 0 }, currentHP: 500 },
          { type: "skill", skill: "UseMedicine" },
          { type: "skill", skill: "Wait" },
          { type: "event", event: "TakeDamage", startTime: 0.1, damage: 1 },
          { type: "skill", skill: "UseMedicine" },
        ],
      },
      skills: {
        UseMedicine: defaultSkillMaps.General.UseMedicine,
        Wait: { castTime: 0.2, ignorePing: true, action: [] },
      },
      eventDefinitions: rotationEventDefinitions,
      dots: {},
      effectDefinitions: asEffectDefinitions(generalBuffs),
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [scripts.Clarity.effect],
      weapons: [],
      maxHP: 1000,
    })
    expect(rowWithId(rows, "rotation-1")).toMatchObject({ skipped: true, effectiveCastTime: 0, actions: [] })
    const second = rowWithId(rows, "rotation-4")
    expect(second.startTime).toBeCloseTo(0.2)
    expect(second.actionStates[0].currentHP).toBe(999)
    expect(second.actionStates[0].buffs.has("ClarityScript")).toBe(false)
  })

  it("offers the exported recovery and uses medicine's ordinary priority", () => {
    const { UseMedicine, Deflect } = defaultSkillMaps.General
    const options = expandedSkillInterruptOptions("UseMedicine", defaultSkillMaps.General)
    expect(options.map(option => option.time)).toEqual([1.371])
    expect(canFollowInterrupt({ source: UseMedicine, point: { time: 1.371 }, waited: 0 }, "Deflect", Deflect)).toBe(
      true,
    )
    expect(canFollowInterrupt({ source: Deflect, point: { time: 0 }, waited: 0 }, "UseMedicine", UseMedicine)).toBe(
      false,
    )
  })
})
