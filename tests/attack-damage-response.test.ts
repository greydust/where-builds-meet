import { afterEach, describe, expect, it, vi } from "vitest"

import * as actionStats from "@/calculations/actionStats"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import {
  calculateDamageBreakdown,
  createPreparedDamageCalculator,
  prepareDamageFormula,
  type DamageContext,
} from "@/calculations/damage"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import {
  calculateRotationBaseline,
  calculateRotationComparisons,
  type RotationSimulationBundle,
} from "@/calculations/rotationCalculator"
import { attackStatFields, RotationDamageResponse } from "@/calculations/rotationDamageResponse"
import { emptyStats } from "@/data/statDefinitions"

const enemy = {
  name: "Response target",
  level: 96,
  defense: 405,
  physicalResistance: 12,
  bellstrikeResistance: 10,
  stonesplitResistance: 10,
  silkbindResistance: 10,
  bamboocutResistance: 10,
  judgementResistance: 0,
}
const stats = {
  ...emptyStats,
  minPhys: 1000,
  maxPhys: 1800,
  minBamboocut: 100,
  maxBamboocut: 200,
  precision: 0.9,
  crit: 0.3,
  affinity: 0.2,
  critDmgBonus: 0.5,
  affinityDmgBonus: 0.8,
}
function context(): DamageContext {
  return {
    stats,
    derivedStats: calculateDerivedStats(stats, 0, {}, ["infernalTwinblades"]),
    attunement: emptyAttunementStats,
    enemy,
    weapons: ["infernalTwinblades"],
    effects: [],
    buffs: [],
    skillTags: ["DirectDamage"],
  }
}
function bundle(): RotationSimulationBundle {
  return {
    stats,
    enemy,
    attunement: emptyAttunementStats,
    weapons: ["infernalTwinblades"],
    startAnchor: { rowId: "rotation-0" },
    statPriority: [],
    attunementPriority: [],
    innerWayPriority: [],
    setupComparisons: {},
    timeline: {
      rotation: { name: "Response", steps: [{ type: "skill", skill: "Hit" }] },
      skills: {
        Hit: {
          name: "Hit",
          castTime: 3,
          tags: ["DirectDamage"],
          action: [
            { type: "damage", time: 0, phyCoef: 1.5, attrCoef: 0.7, phyBonus: 20 },
            { type: "damage", time: 1, phyCoef: 0.9, attrCoef: 0.3 },
          ],
        },
      },
      dots: {},
      effectDefinitions: {},
      eventDefinitions: {},
      innerWayRules: [],
      innerWayConditions: [],
      setupEffects: [],
      weapons: ["infernalTwinblades"],
    },
  }
}
it("routes Void Attack, the flat attribute bonus, and Formless Penetration after each weapon swap", () => {
  const input = bundle()
  input.weapons = ["namelessSword", "vernalUmbrella"]
  input.timeline.weapons = input.weapons
  input.stats = {
    ...stats,
    minBamboocut: 0,
    maxBamboocut: 0,
    minVoidAttack: 40,
    maxVoidAttack: 100,
    formlessPenetration: 20,
  }
  const action = { type: "damage", time: 0, attrCoef: 1, attrBonus: 25 }
  input.timeline.skills = {
    Sword: {
      name: "Sword",
      castTime: 1,
      tags: ["MartialArts"],
      martialArt: "namelessSword",
      weapon: "Sword",
      action: [action],
    },
    Umbrella: {
      name: "Umbrella",
      castTime: 1,
      tags: ["MartialArts"],
      martialArt: "vernalUmbrella",
      weapon: "Umbrella",
      action: [action],
    },
  }
  input.timeline.rotation.steps = [
    { type: "skill", skill: "Sword" },
    { type: "skill", skill: "Umbrella" },
    { type: "skill", skill: "Sword" },
  ]
  const baseline = calculateRotationBaseline(input)
  for (const [index, weapon] of [input.weapons[0], input.weapons[1], input.weapons[0]].entries()) {
    const expected = calculateDamageBreakdown(action, {
      ...context(),
      stats: input.stats,
      derivedStats: calculateDerivedStats(input.stats, 0, {}, [weapon]),
      weapons: [weapon],
      skillTags: ["MartialArts"],
    })
    const actual = baseline.actionBreakdowns[`rotation-${index}:0`]
    expect(actual.bellstrike).toBeCloseTo(expected.bellstrike, 10)
    expect(actual.silkbind).toBeCloseTo(expected.silkbind, 10)
    expect(actual.total).toBeGreaterThan(0)
  }

  const variant = { label: "Max Void", stats: { ...input.stats, maxVoidAttack: 120 } }
  const fast = calculateRotationComparisons({ ...input, statPriority: [variant] }, baseline)
  const full = calculateRotationComparisons(
    { ...input, statPriority: [{ ...variant, timeline: input.timeline }] },
    baseline,
  )
  expect(fast.statPriority[0].dpsDifference).toBeGreaterThan(0)
  expect(fast.statPriority[0].dpsDifference).toBeCloseTo(full.statPriority[0].dpsDifference, 10)
})

afterEach(() => vi.restoreAllMocks())

describe("prepared damage responses", () => {
  it("reuses per-hit outcome formulas across attack and rate changes, including capped/guaranteed outcomes", () => {
    const action = { type: "damage", phyCoef: 1.5, attrCoef: 0.7, phyBonus: 31, attrBonus: 15, damageScale: 0.37 }
    const calculate = createPreparedDamageCalculator()
    for (const effects of [
      [],
      [{ GuaranteedCrit: true }],
      [{ GuaranteedAffinity: true }],
      [{ convert: { from: "abrasionRate", to: "normalRate", ratio: 1 } }],
      [{ convert: { from: "effectiveCrit", to: "effectiveAffinity", ratio: 0.25 } }],
    ]) {
      for (let i = 0; i < 20; i++) {
        const next = {
          ...stats,
          minPhys: 200 + i * 90,
          maxPhys: 1500 + i * 37,
          minBamboocut: i * 10,
          precision: 0.6 + i * 0.03,
          crit: i * 0.07,
          affinity: i * 0.03,
        }
        const input = {
          ...context(),
          stats: next,
          derivedStats: calculateDerivedStats(next, 0, {}, ["infernalTwinblades"]),
          effects,
        }
        expect(calculate(action, input)).toEqual(calculateDamageBreakdown(action, input))
      }
    }
  })
  it("reevaluates a prepared hit without rereading fixed damage effects", () => {
    let reads = 0
    const effects = [
      {
        get dmgBonus() {
          reads++
          return 0.15
        },
      },
    ]
    const calculate = createPreparedDamageCalculator()
    const action = { type: "damage", phyCoef: 1, attrCoef: 0.7 }
    calculate(action, { ...context(), effects })
    reads = 0
    const next = { ...stats, minPhys: 1100, crit: 0.4 }
    const result = calculate(action, {
      ...context(),
      stats: next,
      derivedStats: calculateDerivedStats(next, 0, {}, ["infernalTwinblades"]),
      effects,
    })
    expect(reads).toBe(0)
    expect(result).toEqual(
      calculateDamageBreakdown(action, {
        ...context(),
        stats: next,
        derivedStats: calculateDerivedStats(next, 0, {}, ["infernalTwinblades"]),
        effects,
      }),
    )
  })
  it("invalidates prepared multipliers and reevaluates formulas that read changed attack", () => {
    const calculate = createPreparedDamageCalculator()
    const action = { type: "damage", phyCoef: 1, attrCoef: 1 }
    for (const minPhys of [1000, 1500])
      for (const physDmgBonus of [0, 0.2]) {
        const next = { ...stats, minPhys, physDmgBonus }
        const input = {
          ...context(),
          stats: next,
          derivedStats: calculateDerivedStats(next, 0),
          effects: [{ dmgBonus: { formula: { source: "minPhys", multiplier: 0.0001 } } }],
        }
        expect(calculate(action, input)).toEqual(calculateDamageBreakdown(action, input))
      }
  })
  it("aggregates physical and attribute slopes and rejects crossing physical clamps or attack normalization", () => {
    const input = context()
    const action = { type: "damage", phyCoef: 1.5, attrCoef: 0.7, phyBonus: 20, attrBonus: 10 }
    const response = new RotationDamageResponse()
    response.addDamage(action, input)
    const delta = { minPhys: 23, maxPhys: 40, minBamboocut: 7, maxBamboocut: 11 }
    const next = {
      ...input,
      derivedStats: {
        ...input.derivedStats,
        ...Object.fromEntries(
          Object.entries(delta).map(([field, value]) => [
            attackStatFields[field as keyof typeof attackStatFields],
            input.derivedStats[attackStatFields[field as keyof typeof attackStatFields]] + value,
          ]),
        ),
      },
    }
    expect(response.evaluate(delta)).toBeCloseTo(
      calculateDamageBreakdown(action, next).total - calculateDamageBreakdown(action, input).total,
      10,
    )
    expect(response.evaluate({ minPhys: -900 })).toBeUndefined()
    expect(response.evaluate({ minPhys: 1000 })).toBeUndefined()
  })
  it("evaluates cached rotation coefficients without visiting hits and matches forced full calculations", () => {
    const input = bundle()
    input.statPriority = [
      { label: "Attack", stats: { ...stats, minPhys: 1023, maxPhys: 1840, minBamboocut: 107, maxBamboocut: 211 } },
    ]
    const baseline = calculateRotationBaseline(input)
    const fast = calculateRotationComparisons(input, baseline)
    const observed = vi.spyOn(actionStats, "resolveActionStatContext")
    const repeated = calculateRotationComparisons(input, baseline)
    expect(observed).not.toHaveBeenCalled()
    expect(repeated).toEqual(fast)
    const full = calculateRotationComparisons(
      {
        ...input,
        statPriority: input.statPriority.map(variant => Object.assign({}, variant, { timeline: input.timeline })),
      },
      baseline,
    )
    expect(fast.statPriority[0].dpsDifference).toBeCloseTo(full.statPriority[0].dpsDifference, 10)
    expect(fast.statPriority[0].increase).toBeCloseTo(full.statPriority[0].increase, 10)
  })
  it("handles normalized attack ranges and capped raw talents without visiting hits", () => {
    const input = bundle()
    input.stats = { ...stats, minPhys: 1800, maxPhys: 1000, minVoidAttack: 50, maxVoidAttack: 10 }
    input.timeline.setupEffects = [
      { statStage: "talent", stat: { critDmgBonus: { formula: { source: "minPhys", multiplier: 0.001, max: 0.25 } } } },
    ]
    input.statPriority = [{ label: "Minimum", stats: { ...input.stats, minPhys: 1810 } }]
    const baseline = calculateRotationBaseline(input)
    const fast = calculateRotationComparisons(input, baseline)
    const observed = vi.spyOn(actionStats, "resolveActionStatContext")
    calculateRotationComparisons(input, baseline)
    expect(observed).not.toHaveBeenCalled()
    const full = calculateRotationComparisons(
      {
        ...input,
        statPriority: input.statPriority.map(variant => Object.assign({}, variant, { timeline: input.timeline })),
      },
      baseline,
    )
    expect(fast.statPriority[0].dpsDifference).toBeCloseTo(full.statPriority[0].dpsDifference, 10)
  })
  it("falls back for clamp crossings, attack-dependent formulas, non-attack changes, and foreign baselines", () => {
    for (const change of [{ minPhys: 2000 }, { minPhys: 200 }, { crit: 0.5 }, { physDmgBonus: 0.1 }]) {
      const input = bundle()
      input.statPriority = [{ label: "Variant", stats: { ...stats, ...change } }]
      const baseline = calculateRotationBaseline(input)
      const full = calculateRotationComparisons(
        {
          ...input,
          statPriority: input.statPriority.map(variant => Object.assign({}, variant, { timeline: input.timeline })),
        },
        baseline,
      )
      expect(calculateRotationComparisons(input, baseline).statPriority).toEqual(full.statPriority)
      expect(calculateRotationComparisons(input, structuredClone(baseline)).statPriority).toEqual(full.statPriority)
    }
    const input = bundle()
    input.timeline.setupEffects = [{ stat: { physDmgBonus: { formula: { source: "minPhys", multiplier: 0.0001 } } } }]
    input.statPriority = [{ label: "Attack", stats: { ...stats, minPhys: 1023 } }]
    const baseline = calculateRotationBaseline(input)
    const full = calculateRotationComparisons(
      {
        ...input,
        statPriority: input.statPriority.map(variant => Object.assign({}, variant, { timeline: input.timeline })),
      },
      baseline,
    )
    expect(calculateRotationComparisons(input, baseline).statPriority).toEqual(full.statPriority)
  })
})

describe("attunement damage responses", () => {
  it("matches full calculation with overlapping bonuses and skips hits after preparation", () => {
    const input = bundle()
    input.timeline.skills.Hit.tags = ["InfernalTwinblades", "MartialArt", "Special"]
    input.attunement = { ...emptyAttunementStats, infernalMartialBoost: 0.2, infernalSpecialBoost: 0.15 }
    const baseline = calculateRotationBaseline(input)
    const variant = { label: "Martial boost", attunement: { ...input.attunement, infernalMartialBoost: 0.27 } }
    const comparison = { ...input, attunementPriority: [variant] }
    const first = calculateRotationComparisons(comparison, baseline)
    const spy = vi.spyOn(actionStats, "resolveActionStatContext")
    const cached = calculateRotationComparisons(comparison, baseline)
    expect(spy).not.toHaveBeenCalled()
    expect(cached).toEqual(first)
    const full = calculateRotationComparisons(
      { ...comparison, attunementPriority: [{ ...variant, timeline: input.timeline }] },
      baseline,
    )
    expect(cached.attunementPriority[0].dpsDifference).toBeCloseTo(full.attunementPriority[0].dpsDifference, 10)
    expect(cached.attunementPriority[0].dpsDifference).toBeGreaterThan(0)
  })

  it("guards multiplier sign crossings and excludes unrelated stats", () => {
    const response = new RotationDamageResponse()
    const input = {
      ...context(),
      skillTags: ["InfernalTwinblades", "MartialArt"],
      attunement: { ...emptyAttunementStats, infernalMartialBoost: 0.2 },
    }
    response.addAttunementDamage(120, input)
    expect(response.evaluateAttunement("infernalMartialBoost", 0.1)).toBeCloseTo(10, 12)
    expect(response.evaluateAttunement("infernalMartialBoost", -1.2)).toBeUndefined()
    expect(response.evaluateAttunement("physicalResistance", 1)).toBeUndefined()
    expect(response.evaluateAttunement("mortalMartialBoost", 0.1)).toBe(0)
    const excluded = new RotationDamageResponse()
    excluded.addAttunementDamage(120, { ...input, skillTags: ["ThundercryBlade", "Charged", "StonebreakerQuake"] })
    expect(excluded.evaluateAttunement("thundercryChargedBoost", 0.1)).toBe(0)
    const replay = new RotationDamageResponse()
    replay.add(response, 0.35)
    expect(replay.evaluateAttunement("infernalMartialBoost", 0.1)).toBeCloseTo(3.5, 12)
  })
})

describe("penetration damage responses", () => {
  it("matches full formulas above and below resistance with expected effects", () => {
    const action = { type: "damage", phyCoef: 1.5, attrCoef: 0.7, phyBonus: 20, attrBonus: 17 }
    for (const penetration of [0, 30]) {
      const input = {
        ...context(),
        attunement: { ...emptyAttunementStats, physicalPenetration: penetration, formlessPenetration: penetration },
        expectedEffects: [
          [
            { probability: 0.3, effects: [{ physicalPenetration: 2, bamboocutPenetration: 3 }] },
            { probability: 0.7, effects: [] },
          ],
        ],
      }
      const response = new RotationDamageResponse()
      response.addDamage(action, input)
      for (const key of ["physicalPenetration", "formlessPenetration"] as const) {
        const difference =
          calculateDamageBreakdown(action, { ...input, attunement: { ...input.attunement, [key]: penetration + 1 } })
            .total - calculateDamageBreakdown(action, input).total
        expect(response.evaluateAttunement(key, 1)).toBeCloseTo(difference, 10)
        const replay = new RotationDamageResponse()
        replay.add(response, 0.35)
        expect(replay.evaluateAttunement(key, 1)).toBeCloseTo(difference * 0.35, 10)
      }
    }
  })

  it("falls back across resistance branches and physical zero multipliers", () => {
    const response = new RotationDamageResponse()
    response.addDamage({ type: "damage", phyCoef: 1, attrCoef: 1 }, context())
    expect(response.evaluateAttunement("physicalPenetration", 13)).toBeUndefined()
    expect(response.evaluateAttunement("formlessPenetration", 11)).toBeUndefined()
    expect(response.evaluateAttunement("physicalPenetration", -100)).toBeUndefined()
  })

  it("evaluates cached rotation penetration variants without visiting hits", () => {
    const input = bundle()
    input.attunementPriority = ["physicalPenetration", "formlessPenetration"].map(key => ({
      label: key,
      attunement: { ...input.attunement, [key]: 1 },
    }))
    const baseline = calculateRotationBaseline(input)
    const cached = calculateRotationComparisons(input, baseline)
    const spy = vi.spyOn(actionStats, "resolveActionStatContext")
    expect(calculateRotationComparisons(input, baseline)).toEqual(cached)
    expect(spy).not.toHaveBeenCalled()
    const full = calculateRotationComparisons(
      {
        ...input,
        attunementPriority: input.attunementPriority.map(variant =>
          Object.assign({}, variant, { timeline: input.timeline }),
        ),
      },
      baseline,
    )
    for (let i = 0; i < cached.attunementPriority.length; i++)
      expect(cached.attunementPriority[i].dpsDifference).toBeCloseTo(full.attunementPriority[i].dpsDifference, 10)
  })
})

describe("cached outcome channel coefficients", () => {
  it("reweights rates exactly across caps, guarantees, conversions and restricted routes", () => {
    for (const effects of [
      [],
      [{ GuaranteedCrit: true }],
      [{ GuaranteedAffinity: true }],
      [{ convert: { from: "abrasionRate", to: "normalRate", ratio: 1 } }],
      [{ convert: { from: "effectiveCrit", to: "effectiveAffinity", ratio: 0.25 } }],
    ]) {
      for (const rateRoute of [undefined, "healing", "divinecraft"]) {
        const input = { ...context(), effects }
        const action = { rateRoute, type: "damage", phyCoef: 1.5, attrCoef: 0.7, phyBonus: 19, attrBonus: 13 }
        const prepared = prepareDamageFormula(action, input)
        for (let i = 0; i < 20; i++) {
          const next = {
            ...stats,
            precision: i * 0.1,
            crit: i * 0.08,
            affinity: i * 0.06,
            directCrit: i * 0.02,
            directAffinity: i * 0.01,
          }
          const snapshot = calculateDerivedStats(next, 0, {}, input.weapons)
          expect(prepared.evaluate(snapshot)).toEqual(
            calculateDamageBreakdown(action, { ...input, stats: next, derivedStats: snapshot }),
          )
        }
      }
    }
  })

  it("reads each attack input once on rate-only reuse and rebuilds for attack/critical multiplier changes", () => {
    const input = context()
    const action = { type: "damage", phyCoef: 1.5, attrCoef: 0.7 }
    const prepared = prepareDamageFormula(action, input)
    let reads = 0
    const snapshot = {
      ...input.derivedStats,
      effectiveCrit: 0.5,
      get effectiveMaxBamboocut() {
        reads++
        return input.derivedStats.effectiveMaxBamboocut
      },
    }
    prepared.evaluate(snapshot)
    expect(reads).toBe(1)
    const changed = { ...stats, maxBamboocut: 230, critDmgBonus: 0.75, crit: 0.5 }
    const next = calculateDerivedStats(changed, 0, {}, input.weapons)
    expect(prepared.evaluate(next)).toEqual(
      calculateDamageBreakdown(action, { ...input, stats: changed, derivedStats: next }),
    )
    expect(prepared.evaluate(input.derivedStats)).toEqual(calculateDamageBreakdown(action, input))
  })
})

describe("rotation-wide rate groups", () => {
  it("matches full calculations across caps with guarantees and static rate modifiers", () => {
    const input = bundle()
    input.stats = { ...stats, directCrit: 0.65 }
    input.timeline.rotation.steps = Array.from({ length: 12 }, () => ({ type: "skill", skill: "Hit" }))
    input.timeline.skills.Hit.action = [
      { type: "damage", time: 0, phyCoef: 1.5, attrCoef: 0.7 },
      { type: "damage", time: 1, phyCoef: 0.9, modifier: [{ effect: { GuaranteedCrit: true } }] },
      { type: "damage", time: 2, attrCoef: 0.8, modifier: [{ effect: { stat: { crit: 0.15, directCrit: -0.4 } } }] },
    ]
    input.statPriority = [0.2, 0.7, 1.2].map(crit => ({
      label: String(crit),
      stats: { ...input.stats, crit, precision: 0.8, affinity: 0.3, directCrit: crit },
    }))
    const baseline = calculateRotationBaseline(input)
    const grouped = calculateRotationComparisons(input, baseline)
    const spy = vi.spyOn(actionStats, "resolveActionStatContext")
    expect(calculateRotationComparisons(input, baseline)).toEqual(grouped)
    expect(spy.mock.calls.length).toBeLessThan(12)
    const full = calculateRotationComparisons(
      {
        ...input,
        statPriority: input.statPriority.map(variant => Object.assign({}, variant, { timeline: input.timeline })),
      },
      baseline,
    )
    for (let i = 0; i < grouped.statPriority.length; i++)
      expect(grouped.statPriority[i].dpsDifference).toBeCloseTo(full.statPriority[i].dpsDifference, 8)
  })

  it("falls back when rate-dependent formulas change damage inputs", () => {
    const input = bundle()
    input.timeline.setupEffects = [{ stat: { physDmgBonus: { formula: { source: "crit", multiplier: 0.2 } } } }]
    input.statPriority = [{ label: "Crit", stats: { ...stats, crit: 0.5 } }]
    const baseline = calculateRotationBaseline(input)
    const fast = calculateRotationComparisons(input, baseline)
    const full = calculateRotationComparisons(
      {
        ...input,
        statPriority: input.statPriority.map(variant => Object.assign({}, variant, { timeline: input.timeline })),
      },
      baseline,
    )
    expect(fast).toEqual(full)
  })
})

it("propagates rotation rate coefficients through recorded source weights", () => {
  const input = context()
  const action = { type: "damage", phyCoef: 1.5, attrCoef: 0.7 }
  const source = new RotationDamageResponse(true)
  source.addDamage(action, input)
  const replay = new RotationDamageResponse(true)
  replay.add(source, 0.35)
  const next = { ...stats, crit: stats.crit + 0.2 }
  const difference =
    calculateDamageBreakdown(action, {
      ...input,
      stats: next,
      derivedStats: calculateDerivedStats(next, 0, {}, input.weapons),
    }).total - calculateDamageBreakdown(action, input).total
  expect(replay.evaluateRates({ crit: 0.2 }, {})).toBeCloseTo(difference * 0.35, 10)
})

describe("Void attack rotation coefficients", () => {
  it("matches full normalization on both stages for each primary attribute", () => {
    const weapons = ["namelessSword", "snowparting", "panaceaFan", "infernalTwinblades"] as const
    const action = { type: "damage", phyCoef: 0.9, attrCoef: 0.7, attrBonus: 11 }
    for (const weapon of weapons) {
      for (const [minimum, maximum, voidMin, voidMax] of [
        [100, 200, 10, 50],
        [300, 100, 10, 50],
        [300, 100, 50, 10],
        [100, 200, 200, 0],
      ]) {
        const attack = {
          ...stats,
          minBellstrike: minimum,
          maxBellstrike: maximum,
          minStonesplit: minimum,
          maxStonesplit: maximum,
          minSilkbind: minimum,
          maxSilkbind: maximum,
          minBamboocut: minimum,
          maxBamboocut: maximum,
          minVoidAttack: voidMin,
          maxVoidAttack: voidMax,
        }
        const input = {
          ...context(),
          weapons: [weapon],
          stats: attack,
          derivedStats: calculateDerivedStats(attack, 0, {}, [weapon]),
        }
        const response = new RotationDamageResponse()
        response.addDamage(action, input)
        for (const delta of [
          { minVoidAttack: 3 },
          { maxVoidAttack: 4 },
          { minVoidAttack: 3, maxVoidAttack: 4, minBamboocut: 2 },
        ]) {
          const next = {
            ...attack,
            ...Object.fromEntries(
              Object.entries(delta).map(([field, amount]) => [field, attack[field as keyof typeof attack] + amount!]),
            ),
          }
          const difference =
            calculateDamageBreakdown(action, {
              ...input,
              stats: next,
              derivedStats: calculateDerivedStats(next, 0, {}, [weapon]),
            }).total - calculateDamageBreakdown(action, input).total
          expect(response.evaluate(delta)).toBeCloseTo(difference, 10)
        }
      }
    }
  })

  it("falls back when Void changes cross the post-Void normalization boundary", () => {
    const attack = { ...stats, minVoidAttack: 200, maxVoidAttack: 0 }
    const input = { ...context(), stats: attack, derivedStats: calculateDerivedStats(attack, 0, {}, context().weapons) }
    const response = new RotationDamageResponse()
    response.addDamage({ type: "damage", attrCoef: 1 }, input)
    expect(response.evaluate({ maxVoidAttack: 101 })).toBeUndefined()
    expect(response.evaluate({ minVoidAttack: -101 })).toBeUndefined()
  })
})

describe("Void attack rotation comparisons", () => {
  it("evaluates repeated Void variants without visiting hits", () => {
    const input = bundle()
    input.timeline.setupEffects = [{ effectiveStat: { minVoidAttack: 30, maxVoidAttack: 60, critDmgBonus: 0.2 } }]
    const fields = ["minVoidAttack", "maxVoidAttack"] as const
    input.statPriority = fields.map(field => ({ label: field, stats: { ...stats, [field]: stats[field] + 5 } }))
    const baseline = calculateRotationBaseline(input)
    const fast = calculateRotationComparisons(input, baseline)
    const spy = vi.spyOn(actionStats, "resolveActionStatContext")
    expect(calculateRotationComparisons(input, baseline)).toEqual(fast)
    expect(spy).not.toHaveBeenCalled()
    const full = calculateRotationComparisons(
      {
        ...input,
        statPriority: input.statPriority.map(variant => Object.assign({}, variant, { timeline: input.timeline })),
      },
      baseline,
    )
    for (let i = 0; i < fields.length; i++)
      expect(fast.statPriority[i].dpsDifference).toBeCloseTo(full.statPriority[i].dpsDifference, 10)
  })
})
