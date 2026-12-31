import { afterEach, describe, expect, it, vi } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { compactInnerWayResults } from "@/calculations/compactInnerWayResults"
import { createEditorCalculator } from "@/calculations/editorCalculator"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { ExpectedInsightfulStrikeTracker } from "@/calculations/insightfulStrike"
import {
  calculateRotationBaseline,
  calculateRotationComparisons,
  calculateSimulatedRotationRun,
  prepareSimulationBaseline,
  type RotationSimulationBundle,
} from "@/calculations/rotationCalculator"
import * as timeline from "@/calculations/rotationTimeline"
import { simulationBatches } from "@/calculations/simulationBatches"
import {
  prepareSimulation,
  sampleSimulationRuns,
  simulateRotation,
  summarizeSimulation,
} from "@/calculations/simulationCalculator"
import { emptyStats } from "@/data/statDefinitions"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

function fixture(): RotationSimulationBundle {
  const stats = { ...emptyStats, minPhys: 100, maxPhys: 100, precision: 1 }
  return {
    stats,
    derivedStats: calculateDerivedStats(stats, 0),
    weapons: [],
    attunement: emptyAttunementStats,
    enemy: {
      name: "Reuse",
      level: 96,
      defense: 0,
      physicalResistance: 0,
      bellstrikeResistance: 0,
      stonesplitResistance: 0,
      silkbindResistance: 0,
      bamboocutResistance: 0,
      judgementResistance: 0,
    },
    startAnchor: { rowId: "rotation-0" },
    statPriority: [
      { label: "Higher attack", stats: { ...stats, minPhys: 200, maxPhys: 200 } },
      { label: "Zero attack", stats: { ...stats, minPhys: 0, maxPhys: 0 } },
    ],
    attunementPriority: [],
    innerWayPriority: [],
    setupComparisons: {},
    timeline: {
      rotation: {
        name: "Reuse",
        steps: [
          { type: "skill", skill: "Apply" },
          { type: "skill", skill: "Hit" },
          { type: "event", event: "Delay", duration: 3 },
        ],
      },
      skills: {
        Apply: { castTime: 0, action: [{ type: "apply", target: "self", value: "Collector", time: 0 }] },
        Hit: { castTime: 0, tags: ["Recorded"], action: [{ type: "damage", phyCoef: 1, time: 0 }] },
        Payout: { castTime: 0, tags: ["Replayed"], action: [{ type: "replay", coef: 0.3, time: 0 }] },
        Heal: { castTime: 0, action: [{ type: "heal", phyCoef: 1, time: 0 }] },
        Proc: { castTime: 0, action: [{ type: "damage", phyCoef: 1, time: 0 }] },
      },
      effectDefinitions: {
        Collector: {
          duration: 2,
          maxStack: 1,
          recording: {
            event: "damage",
            requirement: [{ target: "skillTag", value: "Recorded" }],
            action: { type: "trigger", value: "Payout" },
          },
          action: [{ type: "resolveRecording", target: "self", value: "Collector", time: "expire" }],
        },
      },
      dots: {},
      eventDefinitions: {},
      weapons: [],
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [],
    },
  }
}

function checkAgainstRebuild(bundle: RotationSimulationBundle, rebuilds: number, published = false) {
  const baseline = published
    ? structuredClone(calculateRotationBaseline(bundle, true))
    : calculateRotationBaseline(bundle)
  const saved = JSON.stringify(baseline)
  const build = vi.spyOn(timeline, "buildRotationTimeline")
  const reused = calculateRotationComparisons(bundle, baseline)
  expect(build).toHaveBeenCalledTimes(rebuilds)
  build.mockRestore()
  const forced = calculateRotationComparisons(
    {
      ...bundle,
      statPriority: bundle.statPriority.map(variant => ({ ...variant, timeline: bundle.timeline })),
      attunementPriority: bundle.attunementPriority.map(variant =>
        Object.assign({}, variant, { timeline: bundle.timeline }),
      ),
    },
    baseline,
  )
  expect(reused).toEqual(forced)
  expect(JSON.stringify(baseline)).toBe(saved)
  return baseline
}

it("recalculates a listener payout from the changed hit and rebuilds if the hit stops triggering it", () => {
  const bundle = fixture()
  bundle.timeline.effectDefinitions.Collector = { duration: 2, maxStack: 1 }
  bundle.timeline.innerWayRules.push({
    source: "ReplayProbe",
    tier: 6,
    requirement: [],
    effect: {},
    listen: {
      event: "damage",
      requirement: [],
      action: { type: "trigger", value: "Payout", parameter: { damage: "event.damage" } },
    },
  })
  const baseline = checkAgainstRebuild(bundle, 1, true)
  expect(baseline.baseline.find(hit => hit.replay)?.replay?.sourceDamage).toBeGreaterThan(0)
})

it("replays positive hits from a published baseline and rebuilds when a hit becomes zero", () => {
  const bundle = fixture()
  bundle.timeline.effectDefinitions.Collector = { duration: 2, maxStack: 1 }
  // The catalog contains leech, but this rotation never activates it.
  bundle.timeline.effectDefinitions.Leech = { maxStack: 1, effect: [{ effect: { leech: 0.2 } }] }
  expect(checkAgainstRebuild(bundle, 1, true).preAnchorHits).toEqual([])
})

it("ignores prepull leech but rebuilds when a stat change alters recovery in combat", () => {
  const bundle = fixture()
  bundle.timeline.effectDefinitions.Collector = { duration: 2, maxStack: 1 }
  bundle.timeline.rotation.steps.splice(
    2,
    0,
    { type: "event", event: "Delay", duration: 1 },
    { type: "skill", skill: "Hit" },
  )
  bundle.startAnchor = { rowId: "rotation-3" }
  bundle.timeline.setupEffects = [{ effect: { leech: 0.1 } }]
  const baseline = checkAgainstRebuild(bundle, 2, true)
  expect(baseline.preAnchorHits).toEqual([])
  expect(baseline.actionBreakdowns["rotation-3:0"].selfRecovery).toBeGreaterThan(0)
})

afterEach(() => vi.restoreAllMocks())

it.each([
  "bellstrikeUmbra/dummy-1-min-37-bb-dh",
  "bellstrikeSplendor/dummy-1-min-84-waves",
  "bellstrikeBolt/bolt-dummy-1-min",
])(
  "checks linked buff probabilities before replaying stat changes for %s",
  async id => {
    const { pathId, fixture: settings, rotation } = (await loadDpsSnapshotFixtures("19")).find(item => item.id === id)!
    const bundle = buildPresetRotationBundle(
      { ...settings, pathId, rotation: { ...rotation, ping: settings.ping }, skillOverrides: {}, previewId: null },
      settings.build,
    )!
    const stats = bundle.baseStats!
    bundle.statPriority = [
      { label: "Attack", stats: { ...stats, minPhys: stats.minPhys + 1 } },
      { label: "Affinity", stats: { ...stats, affinity: stats.affinity - 0.1 } },
    ]
    // Lantern splash changes the player's HP as attack changes, so both variants need live resolution.
    const baseline = checkAgainstRebuild(bundle, pathId === "bellstrikeSplendor" ? 1 : 2, true)
    expect(Object.values(baseline.actionBreakdowns).some(hit => hit.machineChecks?.length)).toBe(true)
  },
  30000,
)

it("reuses Focus history only while both conditional Affinity transitions match", async () => {
  const { pathId, fixture: settings } = (await loadDpsSnapshotFixtures("19")).find(
    item => item.id === "bellstrikeBolt/bolt-dummy-1-min",
  )!
  // Isolate Focus replay from the preset's incoming Lantern damage.
  const focusRotation: timeline.RotationRecord = {
    name: "Focus replay",
    targetType: "SwordTrialDummy",
    ping: settings.ping,
    steps: [
      { type: "skill", skill: "BoltBlueSpecial" },
      { type: "skill", skill: "BoltBlueVC" },
      { type: "skill", skill: "BoltRedQ" },
      { type: "skill", skill: "BoltRedVC" },
    ],
  }
  const bundle = buildPresetRotationBundle(
    { ...settings, pathId, rotation: focusRotation, skillOverrides: {}, previewId: null },
    settings.build,
  )!
  const stats = bundle.baseStats!
  bundle.statPriority = [{ label: "Attack", stats: { ...stats, minPhys: stats.minPhys + 1 } }]
  const baseline = structuredClone(calculateRotationBaseline(bundle, true))
  const mixed = Object.values(baseline.actionBreakdowns).find(hit => hit.concentrationRates)
  expect(mixed?.concentrationRates).toBeDefined()
  const advance = vi.spyOn(ExpectedInsightfulStrikeTracker.prototype, "resolveAffinity")
  const expected = calculateRotationComparisons(bundle, baseline)
  expect(advance).not.toHaveBeenCalled()
  // A stale conditional transition must invalidate replay even if the
  // published weighted outcome and damage still match the original hit.
  const rates = mixed!.concentrationRates!
  rates.active = rates.active === 0 ? 1 : 0
  expect(calculateRotationComparisons(bundle, baseline)).toEqual(expected)
  expect(advance).toHaveBeenCalled()
}, 30000)

it("batches custom rotations by live feedback and preserves every sampled result and percentile", () => {
  const bundle = fixture()
  bundle.timeline.rotation.name = "Custom"
  bundle.stats.maxPhys = 350
  bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
  expect(simulationBatches(prepareSimulation(bundle).live, 100, 16)).toEqual([100])
  bundle.timeline.rotation.steps.splice(1, 0, { type: "skill", skill: "Heal" })
  bundle.timeline.rotation.targetType = "SwordTrialDummy"
  bundle.timeline.rotation.automaticQiDamage = true
  const plan = prepareSimulation(bundle)
  expect(plan.live).toBe(true)
  expect(simulationBatches(plan.live, 100, 2)).toEqual([100])
  expect(simulationBatches(plan.live, 9, 16)).toEqual([9])
  expect(simulationBatches(plan.live, 43, 3)).toEqual([22, 21])
  const batches = simulationBatches(plan.live, 43, 16)
  expect(batches).toEqual([11, 11, 11, 10])
  let seed = 29
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const expected = simulateRotation(bundle, 43, draw)
  const finalSeed = seed
  seed = 29
  const runs = batches.flatMap(count =>
    sampleSimulationRuns(structuredClone(bundle), structuredClone(plan), count, draw),
  )
  expect(seed).toBe(finalSeed)
  expect(summarizeSimulation(runs, plan.duration)).toEqual(expected)
})

it("resumes edited hits with pending recording payouts and invalidates on structural and setup changes", () => {
  const bundle = fixture()
  const { rotation, skills } = bundle.timeline
  skills.Hit.castTime = 0.25
  rotation.steps.splice(2, 0, ...Array.from({ length: 5 }, () => ({ type: "skill" as const, skill: "Hit" })))
  const calculate = createEditorCalculator()
  const compare = () => {
    const result = calculate(structuredClone(bundle))
    expect(result).toEqual(calculateRotationBaseline(structuredClone(bundle), true))
    return result.metrics.totalDamage
  }
  const initial = compare()
  const original = rotation.steps[5]
  rotation.steps[5] = { type: "skill", skill: "Hit", hitModifier: "miss" }
  expect(compare()).toBeLessThan(initial)
  rotation.steps[5] = { type: "skill", skill: "Hit", hitModifier: "critical" }
  compare()
  rotation.steps[5] = original
  expect(compare()).toBe(initial)
  skills.Hit.action = [{ type: "damage", phyCoef: 2, time: 0 }]
  rotation.steps[5] = { type: "skill", skill: "Hit", hitModifier: "miss" }
  expect(compare()).toBeGreaterThan(initial)
  rotation.steps.splice(1, 0, { type: "event", event: "Delay", duration: 3 })
  compare()
})

it("matches full resolution for random attacks, multiple channels and recorded payouts", () => {
  const bundle = fixture()
  Object.assign(bundle.stats, { maxPhys: 350, crit: 0.3, affinity: 0.2, maxBellstrike: 150 })
  bundle.timeline.skills.Hit.action = [{ type: "damage", phyCoef: 1, attrCoef: 1, time: 0 }]
  bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
  bundle.timeline.rotation.steps.splice(
    2,
    0,
    { type: "skill", skill: "Hit" },
    { type: "skill", skill: "Hit", hitModifier: "affinity" },
  )
  let seed = 91
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const expected = Array.from({ length: 30 }, () =>
    calculateSimulatedRotationRun(bundle, draw).resolvedSequence.reduce((sum, hit) => sum + hit.breakdown.total, 0),
  )
  const last = seed
  seed = 91
  const actual = simulateRotation(bundle, 30, draw)
  expect(seed).toBe(last)
  expect(actual.runs.map(run => run.totalDamage)).toEqual(expected.sort((a, b) => b - a))
})

it("keeps recording feedback, timing and automatic Qi calibration without editor history", () => {
  const bundle = fixture()
  bundle.timeline.rotation.targetType = "SwordTrialDummy"
  bundle.timeline.rotation.automaticQiDamage = true
  bundle.timeline.skills.Hit.action = [{ type: "damage", phyCoef: 100000, time: 0 }]
  const editor = calculateRotationBaseline(bundle, true)
  const fixed = calculateRotationBaseline(bundle, false, editor.qiTimings)
  const simulation = prepareSimulationBaseline(bundle)
  expect(simulation.hasRecording).toBe(true)
  expect(simulation.qiTimings?.length).toBeGreaterThan(0)
  expect(simulation.qiTimings).toEqual(editor.qiTimings)
  expect(simulation.duration).toBe(fixed.duration)
  expect(simulation.baseline.map(hit => hit.id)).toEqual(fixed.baseline.map(hit => hit.id))
  expect(simulation.mysticVitalityDamageScale).toBe(fixed.mysticVitalityDamageScale)
})

it("samples pre-anchor recording sources in order without scoring them twice", () => {
  const bundle = fixture()
  bundle.stats.maxPhys = 300
  bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
  bundle.timeline.rotation.steps.splice(2, 0, { type: "skill", skill: "Hit" })
  bundle.startAnchor = { rowId: "rotation-2" }
  let seed = 42
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const expected = Array.from({ length: 8 }, () => {
    const run = calculateSimulatedRotationRun(bundle, draw)
    expect(run.resolvedSequence.map(hit => hit.entry.action.type)).toEqual(["damage", "replay"])
    return run.resolvedSequence.reduce((sum, hit) => sum + hit.breakdown.total, 0)
  })
  const finalSeed = seed
  seed = 42
  const build = vi.spyOn(timeline, "buildRotationTimeline")
  expect(simulateRotation(bundle, 8, draw).runs.map(run => run.totalDamage)).toEqual(expected.sort((a, b) => b - a))
  expect(seed).toBe(finalSeed)
  expect(build).toHaveBeenCalledTimes(1)
})

it("draws fresh outcomes and attack rolls on every repeated timeline", () => {
  const bundle = fixture()
  bundle.timeline.rotation.steps.shift()
  bundle.stats.maxPhys = 300
  bundle.stats.crit = 0.5
  bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
  let seed = 42
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const batch = simulateRotation(bundle, 20, draw)
  const finalSeed = seed
  seed = 42
  const single = Array.from({ length: 20 }, () => simulateRotation(bundle, 1, draw).runs[0])
  expect(seed).toBe(finalSeed)
  expect(new Set(single.map(run => run.totalDamage)).size).toBeGreaterThan(1)
  expect(batch.runs).toEqual(single.sort((a, b) => b.totalDamage - a.totalDamage))
})

describe("comparison timeline reuse", () => {
  it("keeps comparison reuse when a group owns a single unmerged hit", () => {
    const bundle = fixture()
    bundle.timeline.rotation.targetType = "SwordTrialDummy"
    const baseline = calculateRotationBaseline(bundle)
    const row = baseline.timeline.find(row => row.id === "rotation-1")!
    row.sourceRowId = "owned"
    baseline.timeline.push({ ...row, kind: "damageGroup", id: "owned", actions: [] })
    const published = compactInnerWayResults(baseline)
    const build = vi.spyOn(timeline, "buildRotationTimeline")
    expect(calculateRotationComparisons(bundle, published)).toEqual(calculateRotationComparisons(bundle, baseline))
    expect(build).not.toHaveBeenCalled()
  })
  it("replays separate stat requests with fresh skill stats and raw talent bonuses", () => {
    const bundle = fixture()
    bundle.timeline.rotation.targetType = "SwordTrialDummy"
    bundle.timeline.rotation.steps.splice(2, 0, { type: "skill", skill: "Proc" })
    bundle.timeline.setupEffects.push({
      statStage: "talent",
      requirement: [{ target: "skillTag", value: "Recorded" }],
      effect: { dmgBonus: { formula: { source: "minPhys", multiplier: 0.001, max: 0.25 } } },
    })
    const baseline = calculateRotationBaseline(bundle)
    for (const [minPhys, maxPhys] of [
      [110, 150],
      [110, 240],
      [200, 240],
      [110, 150],
    ]) {
      const variant = { label: "Attack", stats: { ...bundle.stats, minPhys, maxPhys } }
      const request = structuredClone({ ...bundle, statPriority: [variant] })
      const result = calculateRotationComparisons(request, baseline)
      const rebuilt = calculateRotationComparisons(
        { ...bundle, statPriority: [{ ...variant, timeline: bundle.timeline }] },
        baseline,
      )
      expect(result).toEqual(rebuilt)
    }
  })

  it("replays stat changes on profile targets when no rule reads their HP", () => {
    const bundle = fixture()
    bundle.timeline.rotation.targetType = "SwordTrialDummy"
    const baseline = checkAgainstRebuild(bundle, 0)
    expect(baseline.baseline.find(entry => entry.replay)?.context.targetHPRatio).toBeLessThan(1)
  })

  it("rebuilds for an HP requirement reached through a second effect", () => {
    const bundle = fixture()
    bundle.timeline.rotation.targetType = "SwordTrialDummy"
    bundle.timeline.effectDefinitions.Collector.action!.push({
      type: "apply",
      target: "self",
      value: "Conditional",
      time: 0,
    })
    bundle.timeline.effectDefinitions.Conditional = {
      duration: 2,
      maxStack: 1,
      effect: [
        { requirement: [{ target: "targetHPPercentage", comparison: "<", amount: 100 }], effect: { dmgBonus: 0.1 } },
      ],
    }
    bundle.timeline.skills.Hit.action!.push({ type: "damage", phyCoef: 1, time: 0.5 })
    const baseline = checkAgainstRebuild(bundle, 2)
    const [first, second] = baseline.baseline.filter(entry => !entry.replay)
    expect(second.context.targetHPRatio).toBeLessThan(first.context.targetHPRatio!)
    const build = vi.spyOn(timeline, "buildRotationTimeline")
    simulateRotation(bundle, 3, () => 0.5)
    expect(build).toHaveBeenCalledTimes(4)
  })

  it("rebuilds when stat changes affect Endurance capacity on a profile target", () => {
    const bundle = fixture()
    bundle.timeline.rotation.targetType = "SwordTrialDummy"
    bundle.statPriority[0].stats!.maxEndurance += 10
    bundle.timeline.initialResources = { Endurance: 100 }
    bundle.timeline.resourceMaximums = { Endurance: 100 }
    const baseline = checkAgainstRebuild(bundle, 1)
    expect(baseline.timeline[0].resources.Endurance).toBe(100)
  })

  it("recalculates damage-only recordings, including zero-damage variants", () => {
    const baseline = checkAgainstRebuild(fixture(), 0)
    expect(baseline.baseline.some(entry => entry.replay)).toBe(true)
  })

  it("excludes prepull hits from recordings and combat damage", () => {
    const bundle = fixture()
    bundle.timeline.rotation.steps.splice(
      2,
      0,
      { type: "event", event: "Delay", duration: 1 },
      { type: "skill", skill: "Hit" },
    )
    bundle.startAnchor = { rowId: "rotation-3" }
    const baseline = checkAgainstRebuild(bundle, 0)
    expect(baseline.baseline.some(entry => entry.id === "rotation-1:0")).toBe(false)
    expect(baseline.baseline.find(entry => entry.replay)?.replay?.sourceActionIds).toEqual(["rotation-3:0"])
  })

  it("keeps replacement recording windows separate", () => {
    const bundle = fixture()
    bundle.timeline.effectDefinitions.Collector.refresh = true
    bundle.timeline.rotation.steps.splice(
      2,
      0,
      { type: "event", event: "Delay", duration: 1 },
      { type: "skill", skill: "Apply" },
      { type: "skill", skill: "Hit" },
    )
    const baseline = checkAgainstRebuild(bundle, 0)
    const payouts = baseline.baseline.filter(entry => entry.replay)
    expect(payouts).toHaveLength(2)
    expect(payouts.map(entry => entry.replay?.sourceActionIds)).toEqual([["rotation-1:0"], ["rotation-4:0"]])
  })

  it("excludes prepull outcome buffs and recordings from attunement comparisons", () => {
    const bundle = fixture()
    bundle.stats.affinity = 0.5
    bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
    bundle.statPriority = []
    bundle.attunementPriority = [
      { label: "Penetration", attunement: { ...bundle.attunement, physicalPenetration: 0.1 } },
    ]
    bundle.timeline.setupEffects = [
      {
        trigger: {
          event: "damageOutcome",
          outcome: "affinity",
          action: { type: "apply", target: "self", value: "Hawkwing", stack: 1, reapply: true },
        },
      },
    ]
    bundle.timeline.effectDefinitions.Hawkwing = {
      duration: 5,
      maxStack: 5,
      refresh: true,
      stackEffects: Array.from({ length: 5 }, (_, index) => [{ effect: { physicalAttackBonus: (index + 1) * 0.02 } }]),
    }
    bundle.timeline.rotation.steps = [
      { type: "skill", skill: "Apply" },
      { type: "skill", skill: "Hit" },
      { type: "event", event: "Delay", duration: 0.5 },
      { type: "skill", skill: "Hit" },
      { type: "event", event: "Delay", duration: 0.5 },
      { type: "skill", skill: "Hit" },
      { type: "event", event: "Delay", duration: 3 },
    ]
    bundle.startAnchor = { rowId: "rotation-5" }
    const baseline = checkAgainstRebuild(bundle, 0)
    expect(baseline.baseline.find(entry => entry.replay)?.replay?.sourceActionIds).toEqual(["rotation-5:0"])
    expect(baseline.actionBreakdowns["rotation-5:0"].expectedBuffStacks?.Hawkwing).toBe(0)
    const draw = vi.fn<() => number>(() => 0.2)
    const sampled = calculateSimulatedRotationRun(bundle, draw)
    const rolls = draw.mock.calls.length
    expect(rolls).toBeGreaterThan(0)
    draw.mockClear()
    // Replace just the prepull hits with waits of the same duration.
    for (const index of [1, 3]) bundle.timeline.rotation.steps[index] = { type: "event", event: "Delay", duration: 0 }
    const control = calculateSimulatedRotationRun(bundle, draw)
    expect(draw).toHaveBeenCalledTimes(rolls)
    expect(sampled.resolvedSequence.map(hit => hit.breakdown)).toEqual(
      control.resolvedSequence.map(hit => hit.breakdown),
    )
    expect(
      [...baseline.timeline.find(row => row.id === "rotation-5")!.buffs.values()].some(
        buff => buff.name === "Hawkwing",
      ),
    ).toBe(false)
  })

  it("preserves the combat cutoff when recording settlement occurs later", () => {
    const bundle = fixture()
    bundle.timeline.rotation.steps[2] = { type: "event", event: "Delay", duration: 1 }
    const baseline = checkAgainstRebuild(bundle, 0)
    expect(baseline.baseline.some(entry => entry.replay)).toBe(false)
  })

  it("reuses an overheal accumulator when no healing action can feed it", () => {
    const bundle = fixture()
    bundle.timeline.effectDefinitions.Collector = {
      duration: 2,
      maxStack: 1,
      accumulator: { event: "overheal", threshold: { physical: 12, silkbind: 18 }, checkEvent: "Check" },
      listen: [{ event: "Check", action: { type: "trigger", value: "Proc" } }],
    }
    const baseline = checkAgainstRebuild(bundle, 0)
    expect(baseline.timeline.some(row => row.step.skill === "Proc")).toBe(false)
  })

  it("rebuilds when healing can feed the accumulator", () => {
    const bundle = fixture()
    bundle.timeline.effectDefinitions.Collector = {
      duration: 2,
      maxStack: 1,
      accumulator: { event: "overheal", threshold: 10, checkEvent: "Check" },
      listen: [{ event: "Check", maxTriggers: 1, action: { type: "trigger", value: "Proc" } }],
    }
    bundle.timeline.rotation.steps.splice(1, 0, { type: "skill", skill: "Heal" })
    const baseline = checkAgainstRebuild(bundle, 2)
    expect(baseline.timeline.some(row => row.step.skill === "Proc")).toBe(true)
  })

  it("rebuilds a recording whose payout changes combat state", () => {
    const bundle = fixture()
    bundle.timeline.skills.Payout.action!.push({ type: "addResource", value: "Vitality", amount: 10, time: 0 })
    const baseline = checkAgainstRebuild(bundle, 2)
    expect(baseline.baseline.some(entry => entry.replay)).toBe(true)
  })

  it("rebuilds when recorded damage changes target HP", () => {
    const bundle = fixture()
    bundle.timeline.rotation.targetHP = 10000
    const baseline = checkAgainstRebuild(bundle, 2)
    expect(baseline.baseline.find(entry => entry.replay)?.context.targetHPRatio).toBeLessThan(1)
  })
})
