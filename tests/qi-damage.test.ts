import generalDebuffs from "@gamedata/debuff/general.json"
import strategicSword from "@gamedata/skill/strategic-sword.json"
import { expect, it } from "vitest"

import {
  innerWayEffectRulesFor,
  selectedMartialArtEffects,
  selectedSetupEffects,
} from "@/application/characterComposition"
import { divinecraftEffectFor } from "@/application/gameData/setup"
import { dotDefinitions, effectDefinitions } from "@/application/gameData/skills"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { createGearCandidateEvaluator } from "@/calculations/gearCandidateEvaluator"
import { calculateQiDamage } from "@/calculations/qiDamage"
import {
  calculateRotationBaseline,
  calculateRotationComparisons,
  calculateSimulatedRotationRun,
  type RotationSimulationBundle,
} from "@/calculations/rotationCalculator"
import { emptyStats } from "@/data/statDefinitions"
import { normalizeBuildSetup } from "@/gear"

import { asEffectDefinitions } from "./helpers/shippedData"

const hit = {
  hpDamage: 125728.476,
  targetMaxHP: 12572847.6,
  attackerCoefficient: 3,
  targetCoefficient: 1.8,
  flatQi: 0,
  enhancement: 0,
  defense: 0,
  additionalDamageCoefficient: 1,
  targetClass: "boss",
  hit: { rate: 1, additionalDamage: { player: 200, boss: 10 }, hitWeight: 0.3 },
} as const

it("settles both Qi terms with the same correction before adding the flat adjustment", () => {
  expect(calculateQiDamage(hit)).toBeCloseTo(8.4, 12)
  const corrected = { ...hit, enhancement: 600, defense: 200, ratios: [0.1, 0.15, -0.5], flatAdjustment: 2 }
  expect(calculateQiDamage(corrected)).toBeCloseTo(8.3, 12)
  expect(calculateQiDamage({ ...corrected, defense: 1000 })).toBe(2)
})

function qiBundle(): RotationSimulationBundle {
  return {
    timeline: {
      rotation: {
        name: "Automatic Qi",
        targetType: "SwordTrialDummy",
        automaticQiDamage: true,
        steps: [
          { type: "skill", skill: "Test" },
          { type: "event", event: "Qi", startTime: 0.5, targetQiRatio: 0 },
        ],
      },
      skills: {
        Test: {
          castTime: 17,
          tags: ["DirectDamage"],
          action: [0, 1, 2, 11, 14, 15, 16].map(time => ({
            type: "damage",
            phyCoef: 1,
            phyBonus: 1000,
            time,
            qi: { rate: 1, additionalDamage: 400, hitWeight: 1 },
          })),
        },
      },
      eventDefinitions: { Qi: { castTime: 0, action: [{ type: "setQi", time: 0 }] } },
      effectDefinitions: asEffectDefinitions(generalDebuffs),
      dots: {},
      weapons: [],
      setupEffects: [],
      innerWayConditions: [],
      innerWayRules: [],
    },
    stats: emptyStats,
    derivedStats: calculateDerivedStats(emptyStats, 0),
    enemy: {
      name: "Target",
      level: 100,
      defense: 0,
      physicalResistance: 0,
      bellstrikeResistance: 0,
      stonesplitResistance: 0,
      silkbindResistance: 0,
      bamboocutResistance: 0,
      judgementResistance: 0,
    },
    weapons: [],
    startAnchor: { rowId: "rotation-0" },
    attunement: emptyAttunementStats,
    statPriority: [],
    attunementPriority: [],
    innerWayPriority: [],
    setupComparisons: {},
  }
}

it("keeps baseline Qi crossings and recovery when a gear candidate no longer deals Qi damage", () => {
  const original = qiBundle()
  const { baseline, evaluate } = createGearCandidateEvaluator(original)
  const candidate = qiBundle()
  for (const action of candidate.timeline.skills.Test.action as { qi: unknown }[]) action.qi = false
  const replay = calculateRotationBaseline(candidate, false, baseline.qiTimings)
  const states = replay.timeline.find(row => row.id === "rotation-0")!.actionStates
  expect(Object.values(states).map(state => state.targetQiRatio)).toEqual([1, 0.5999, 0, 1, 1, 1, 0.5999])
  expect(states[1].debuffs.has("Exhausted")).toBe(false)
  expect(states[2].debuffs.has("Exhausted")).toBe(true)
  expect(states[3].debuffs.has("Exhausted")).toBe(false)
  expect(evaluate(candidate).reading.totalDamage).toBe(baseline.metrics.totalDamage)
  original.setupComparisons = { qi: [{ label: "No Qi damage", timeline: candidate.timeline }] }
  expect(calculateRotationComparisons(original, baseline).setupComparisons.qi[0].dpsDifference).toBe(0)
  const sample = calculateSimulatedRotationRun(candidate, () => 0.5, baseline.qiTimings)
  expect(sample.resolvedSequence[2].breakdown.total).toBeGreaterThan(sample.resolvedSequence[1].breakdown.total)
  expect(calculateRotationBaseline(candidate).metrics.totalDamage).toBeLessThan(baseline.metrics.totalDamage)
})

it("applies fixed Qi between simultaneous hits and skips bands crossed by a single hit", () => {
  const bundle = qiBundle()
  const actions = bundle.timeline.skills.Test.action as { time: number; qi: { additionalDamage: number } }[]
  for (const [index, amount] of [10, 320, 160, 80, 240, 0, 0].entries()) {
    actions[index].time = 0
    actions[index].qi.additionalDamage = amount
  }
  const live = calculateRotationBaseline(bundle)
  const replay = calculateRotationBaseline(bundle, false, live.qiTimings)
  const states = replay.timeline.find(row => row.id === "rotation-0")!.actionStates
  expect(Object.values(states).map(state => state.targetQiRatio)).toEqual([1, 0.9999, 0.5999, 0.3999, 0.2999, 0, 0])
  expect(replay.metrics.totalDamage).toBe(live.metrics.totalDamage)
})

it("automatically exhausts and refills the Sword Trial Dummy, then protects it for four seconds", () => {
  const result = calculateRotationBaseline(qiBundle())
  const states = result.timeline.find(row => row.id === "rotation-0")!.actionStates
  expect(states[0].targetQiRatio).toBe(1)
  const firstHitHPFraction = 1 - states[1].targetHPRatio
  const firstHitQi = 400 + firstHitHPFraction * 100 * 51.84
  expect(states[1].targetQiRatio).toBeCloseTo(1 - firstHitQi / 800, 12)
  expect(states[2].targetQiRatio).toBe(0)
  expect(states[2].debuffs.has("Exhausted")).toBe(true)
  expect(states[3].targetQiRatio).toBe(1)
  expect(states[3].debuffs.has("Exhausted")).toBe(false)
  expect(states[4].targetQiRatio).toBe(1)
  expect(states[5].targetQiRatio).toBe(1)
  expect(states[6].targetQiRatio).toBeCloseTo(0.5, 2)
  expect(states[1].targetHPRatio).toBeLessThan(1)
})

it.each([false, true])("moves only expiry hits across extensions and respects early consumption (%s)", consume => {
  const bundle = qiBundle()
  bundle.timeline.effectDefinitions.Pulse = {
    duration: 4,
    action: [
      { type: "trigger", value: "Tick", time: 0 },
      { type: "trigger", value: "Tick", time: "expire" },
    ],
  }
  bundle.timeline.skills.Tick = { castTime: 0, tags: ["DOT"], action: [{ type: "damage", time: 0, phyBonus: 1000 }] }
  const skill = bundle.timeline.skills.Test
  skill.action = [
    ...skill.action!,
    { type: "apply", target: "self", value: "Pulse", time: 0 },
    { type: "extend", target: "self", value: "Pulse", duration: 2, time: 2 },
    { type: "extend", target: "self", value: "Pulse", duration: 3, time: 5 },
    ...(consume ? [{ type: "consume", target: "self", value: "Pulse", stack: "all", time: 7 }] : []),
  ]
  const result = calculateRotationBaseline(bundle)
  const ticks = result.timeline.filter(row => row.step.skill === "Tick")
  expect(ticks.map(row => row.startTime)).toEqual(consume ? [0] : [0, 9])
})

it("refills Qi before an indirect hit triggered by another effect expiring at the same time", () => {
  const bundle = qiBundle()
  bundle.timeline.effectDefinitions.Pulse = {
    duration: 11,
    action: [{ type: "trigger", value: "Tick", time: "expire" }],
  }
  bundle.timeline.skills.Tick = {
    castTime: 0,
    tags: ["DOT"],
    action: [{ type: "damage", time: 0, phyBonus: 1000, qi: { rate: 0, additionalDamage: 80, hitWeight: 1 } }],
  }
  const skill = bundle.timeline.skills.Test
  skill.action = [{ type: "apply", target: "self", value: "Pulse", time: 0 }, ...skill.action!]
  const result = calculateRotationBaseline(bundle)
  const tick = result.timeline.find(row => row.step.skill === "Tick")!
  expect(tick.actionStates[0].targetQiRatio).toBe(1)
  const following = result.timeline.find(row => row.id === "rotation-0")!.actionStates[5]
  expect(following.targetQiRatio).toBeCloseTo(0.9, 8)
  expect(following.debuffs.has("Exhausted")).toBe(false)
})

it("uses the Hero's Realm profile for both the HP denominator and Qi capacity", () => {
  const bundle = qiBundle()
  bundle.timeline.rotation.targetType = "HerosRealmDummy"
  const result = calculateRotationBaseline(bundle)
  const states = result.timeline.find(row => row.id === "rotation-0")!.actionStates
  const firstHit = result.actionBreakdowns["rotation-0:0"].total
  const expectedQi = 400 + (firstHit / 45291951) * 100 * 36
  expect(states[1].targetHPRatio).toBeCloseTo(1 - firstHit / 45291951, 12)
  expect(states[1].targetQiRatio).toBeCloseTo(1 - expectedQi / 1200, 12)
  expect(states[2].targetQiRatio).toBeGreaterThan(0)
  expect(states[3].targetQiRatio).toBe(0)
})

it.each([
  [false, 0.2],
  [true, 0.5],
] as const)("settles Blood Burst with Soul-Shaken %s", (soulShaken, rate) => {
  const bundle = qiBundle()
  const hit = strategicSword.BloodBurstDamage.action[0]
  bundle.timeline.rotation.steps = [{ type: "skill", skill: "Test" }]
  bundle.timeline.skills.Test = {
    ...strategicSword.BloodBurstDamage,
    castTime: 2,
    action: [
      ...(soulShaken ? [{ type: "apply", target: "target", value: "SoulShaken", time: 0 }] : []),
      { ...hit, time: 0.5 },
      { type: "setHP", currentHPRatio: 1, time: 1 },
    ],
  }
  bundle.timeline.effectDefinitions = { ...effectDefinitions }
  bundle.timeline.weapons = ["strategicSword"]
  bundle.weapons = ["strategicSword"]
  bundle.stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000 }
  bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)

  const result = calculateRotationBaseline(bundle)
  const states = result.timeline.find(row => row.id === "rotation-0")!.actionStates
  const before = states[soulShaken ? 1 : 0]
  const after = states[soulShaken ? 2 : 1]
  const hpLost = before.targetHPRatio - after.targetHPRatio
  expect(hpLost).toBeGreaterThan(0)
  expect((before.targetQiRatio - after.targetQiRatio) * 800).toBeCloseTo(hpLost * 100 * 51.84 * rate, 10)
})

it("settles recorded Qi once, with the recording holder's adjustment", () => {
  const bundle = qiBundle()
  bundle.timeline.rotation.steps = [{ type: "skill", skill: "Test" }]
  bundle.timeline.skills = {
    Test: {
      castTime: 6,
      action: [
        { type: "apply", target: "target", value: "Record", time: 0 },
        { type: "damage", phyBonus: 1000, time: 1, qi: { rate: 0, additionalDamage: 400, hitWeight: 1 } },
        { type: "setHP", currentHPRatio: 1, time: 2 },
        { type: "setHP", currentHPRatio: 1, time: 4 },
      ],
    },
    Replay: { castTime: 0, tags: ["Replayed"], action: [{ type: "replay", time: 0, coef: 0.2 }] },
  }
  bundle.timeline.effectDefinitions.Record = {
    duration: 3,
    recording: { event: "damage", qi: [{ fraction: 0.12 }], action: { type: "trigger", value: "Replay" } },
    action: [{ type: "resolveRecording", target: "target", value: "Record", time: "expire" }],
  }
  bundle.timeline.setupEffects = [{ recordedQiBonus: 0.2 }]
  const states = calculateRotationBaseline(bundle).timeline.find(row => row.id === "rotation-0")!.actionStates
  expect(states[2].targetQiRatio * 800).toBeCloseTo(400)
  expect(states[3].targetQiRatio * 800).toBeCloseTo(400 - 400 * 0.12 * 1.2)
})

function measureBoosts(tags: string[], settings: Partial<RotationSimulationBundle["timeline"]> = {}) {
  const bundle = qiBundle()
  bundle.timeline = {
    ...bundle.timeline,
    rotation: { ...bundle.timeline.rotation, steps: [{ type: "skill", skill: "Test" }] },
    skills: {
      Test: {
        castTime: 0.7,
        tags,
        action: [
          { type: "damage", phyBonus: 10000, time: 0 },
          { type: "setHP", currentHPRatio: 1, time: 0.1 },
          { type: "setHP", currentHPRatio: 1, time: 0.6 },
        ],
      },
    },
    effectDefinitions,
    dots: dotDefinitions,
    ...settings,
  }
  bundle.weapons = bundle.timeline.weapons
  bundle.stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000 }
  bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
  const result = calculateRotationBaseline(bundle)
  const states = result.timeline.find(row => row.id === "rotation-0")!.actionStates
  return {
    hp: result.actionBreakdowns["rotation-0:0"].total,
    qi: (1 - states[1].targetQiRatio) * 800,
    tickHP: (states[1].targetHPRatio - states[2].targetHPRatio) * 12572847.6,
    tickQi: (states[1].targetQiRatio - states[2].targetQiRatio) * 800,
  }
}

it("gates Sky Gripped's additive Qi bonus by tier and attack tags", () => {
  const base = measureBoosts(["Falcon"])
  const tier2 = innerWayEffectRulesFor([{ innerWay: "SkyGripped", tier: "T2" }], 19)
  const tier3 = innerWayEffectRulesFor([{ innerWay: "SkyGripped", tier: "T3" }], 19)
  const tier2Falcon = measureBoosts(["Falcon", "SkyGrippedQiHit"], { innerWayRules: tier2 })
  const tier3Falcon = measureBoosts(["Falcon", "SkyGrippedQiHit"], { innerWayRules: tier3 })
  const tier3Vile = measureBoosts(["VileCondemned"], { innerWayRules: tier3 })
  const tier3Light = measureBoosts(["Light"], { innerWayRules: tier3 })
  expect(tier2Falcon.qi / tier2Falcon.hp).toBeCloseTo(base.qi / base.hp, 10)
  expect(tier3Falcon.qi / tier3Falcon.hp).toBeCloseTo((base.qi / base.hp) * 1.3, 10)
  expect(tier3Vile.qi / tier3Vile.hp).toBeCloseTo(base.qi / base.hp, 10)
  expect(tier3Light.qi / tier3Light.hp).toBeCloseTo(base.qi / base.hp, 10)
})

it("combines Nameless Sword, Sky Gripped and Fire-Poison in the same Qi bonus bracket", () => {
  const base = measureBoosts(["Falcon"])
  const weapons = ["namelessSword", "namelessSpear"] as const
  const martialArt = selectedMartialArtEffects({ weapons: [...weapons], breakthrough: "19", ping: 40 })
  const sword = measureBoosts(["Light"], { setupEffects: martialArt, weapons: [...weapons] })
  expect(sword.qi / sword.hp).toBeCloseTo((base.qi / base.hp) * 1.1, 10)
  const combined = measureBoosts(["Falcon", "SkyGrippedQiHit"], {
    weapons: [...weapons],
    setupEffects: [...martialArt, divinecraftEffectFor("FirePoison")],
    innerWayRules: innerWayEffectRulesFor([{ innerWay: "SkyGripped", tier: "T3" }], 19),
  })
  expect(combined.qi / combined.hp).toBeCloseTo((base.qi / base.hp) * 1.44, 10)
})

it.each([
  [["skystrikeGauntlets", "rivenTwinblades"], 1.578, 1.625],
  [["skystrikeGauntlets", "heavenwill"], 1.578, 1],
  [["heavenwill", "rivenTwinblades"], 1.04, 1],
] as const)("applies the Skystrike Qi rules with %j equipped", (pair, correction, falconRate) => {
  const weapons = [...pair]
  const setupEffects = selectedSetupEffects(
    { weapons: [...pair], breakthrough: "19", ping: 25 },
    {},
    normalizeBuildSetup(undefined),
    { food: "None", script: "None", divinecraft: "FirePoison" },
    "bamboocutDraught",
  )
  const base = measureBoosts([])
  const baseQiPerHP = base.qi / base.hp
  const qiPerHP = (tag: string) => {
    const { hp, qi } = measureBoosts([tag], { weapons, setupEffects })
    return qi / hp
  }
  expect(qiPerHP("DragonquenchInebriate")).toBeCloseTo(baseQiPerHP * correction, 10)
  expect(qiPerHP("SkystrikeCoefficientEnhanced")).toBeCloseTo(baseQiPerHP * correction * falconRate, 10)
  expect(qiPerHP("InebriateEnhanced")).toBeCloseTo(baseQiPerHP * 1.04, 10)
})

it.each([
  ["Fire", 1],
  ["FirePoison", 1.04],
  ["WaterPoison", 1.04],
  ["PoisonFire", 1.05],
  ["PoisonWater", 1.05],
] as const)("applies %s's direct Qi modifier independently of its HP modifier", (selection, factor) => {
  const base = measureBoosts([])
  const boosted = measureBoosts([], { setupEffects: [divinecraftEffectFor(selection)] })
  expect(boosted.qi / boosted.hp).toBeCloseTo((base.qi / base.hp) * factor, 10)
})

it.each(["PoisonFire", "PoisonWater"])("applies %s's Qi bonus to both parts of periodic poison damage", selection => {
  const base = measureBoosts([])
  const boosted = measureBoosts([], { setupEffects: [divinecraftEffectFor(selection)] })
  expect(boosted.tickHP).toBeGreaterThan(0)
  expect(boosted.tickQi).toBeCloseTo((boosted.tickHP * (base.qi / base.hp) + 1) * 1.05, 9)
})

it.each([
  ["BoneCorrosion", ["Light"], 1.1],
  ["BoneCorrosion", ["Heavy"], 1],
  ["QiImbalance", [], 1.1],
  ["Vulnerable", [], 1],
] as const)("applies %s's Qi modifier only where specified", (name, tags, factor) => {
  const base = measureBoosts([...tags])
  const boosted = measureBoosts([...tags], { initialDebuffs: [{ name, stack: 1 }] })
  expect(boosted.qi / boosted.hp).toBeCloseTo((base.qi / base.hp) * factor, 10)
})

it("applies Empty Peak's Qi bonus on the pursuit hit that triggers it", () => {
  const weapons = ["inkwellFan", "vernalUmbrella"] as const
  const setupEffects = selectedMartialArtEffects({ weapons: [...weapons], breakthrough: "19", ping: 40 })
  const base = measureBoosts(["MoonShatterSpring"])
  const pursuit = measureBoosts(["MoonShatterSpring"], { weapons: [...weapons], setupEffects })
  const other = measureBoosts(["Heavy"], { weapons: [...weapons], setupEffects })
  expect(pursuit.qi / pursuit.hp).toBeCloseTo((base.qi / base.hp) * 1.05, 10)
  expect(other.qi / other.hp).toBeCloseTo(base.qi / base.hp, 10)
})
