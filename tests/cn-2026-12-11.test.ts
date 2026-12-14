import { expect, it } from "vitest"

import { innerWayConditionsFor, innerWayEffectRulesFor, setEffectsFor } from "@/application/characterComposition"
import { combatDefinitionsFor } from "@/application/gameData/previews"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline, type TimelineBuildInput } from "@/calculations/rotationTimeline"
import { emptyStats } from "@/data/statDefinitions"
import { defaultGlobalDebuffs, globalDebuffTimelineEffects } from "@/globalDebuffs"

import { castStep } from "./helpers/rotationSteps"

const preview = combatDefinitionsFor("cn-2026-12-11")
const current = combatDefinitionsFor(null)
function input(
  definitions: typeof preview,
  ways: Parameters<typeof innerWayConditionsFor>[0],
  skills: string[],
): TimelineBuildInput {
  return {
    rotation: { name: "Balance preview", steps: skills.map(skill => castStep(skill)) },
    skills: Object.assign({}, ...Object.values(definitions.skillMaps)),
    eventDefinitions: {},
    effectDefinitions: definitions.effectDefinitions,
    dots: definitions.dotDefinitions,
    weapons: ["snowparting", "phalanxbane"],
    innerWayConditions: [...innerWayConditionsFor(ways)],
    innerWayRules: innerWayEffectRulesFor(ways, 17, definitions),
    setupEffects: [],
  }
}

it.each(["SnowpartingConversion", "SnowpartingLightCharged"])(
  "opens Snowbreak Spring from %s at preview T1",
  source => {
    const blocked = (definitions: typeof preview, tier: "T0" | "T1" | "T3") =>
      buildRotationTimeline(
        input(definitions, [{ innerWay: "FrostCladNight", tier }], [source, "SnowpartingHeavyVC"]),
      )[1].invalidCombo
    expect(blocked(preview, "T0")).toBe(true)
    expect(blocked(preview, "T1")).toBeUndefined()
    expect(blocked(current, "T1")).toBe(true)
    expect(blocked(current, "T3")).toBeUndefined()
  },
)
it("summons the Stab soldier with base Frost-Clad Night", () => {
  const summons = (definitions: typeof preview) =>
    buildRotationTimeline({
      ...input(definitions, [{ innerWay: "FrostCladNight", tier: "T0" }], ["SnowpartingQ", "SnowpartingQStab"]),
      initialBuffs: [{ name: "IronGuard" }, { name: "InnerPassion" }],
    }).map(row => row.step.skill)
  expect(summons(preview)).toContain("AnxiSoldierGeneralsBaneStab")
  expect(summons(current)).not.toContain("AnxiSoldierGeneralsBaneStab")
})

function hit(
  tag: string,
  ways: Parameters<typeof innerWayConditionsFor>[0],
  crit = 0,
  buff?: string,
  stack = 1,
  time = 1,
  definitions = preview,
  target = "self",
  externalSpringMight = false,
) {
  const timeline = input(definitions, ways, ["Probe"])
  if (externalSpringMight)
    timeline.initialDebuffs = globalDebuffTimelineEffects(
      { ...defaultGlobalDebuffs, springMight: true },
      definitions.effectDefinitions,
    )
  timeline.skills.Probe = {
    castTime: time,
    tags: ["DirectDamage", tag],
    action: [
      ...(buff ? [{ type: "apply", target, value: buff, stack, time: 0 }] : []),
      { type: "damage", phyCoef: 1, time },
    ],
  }
  const stats = { ...emptyStats, minPhys: 100, maxPhys: 100, precision: 1, critDmgBonus: 0.5, crit }
  const result = calculateRotationBaseline({
    timeline,
    stats,
    derivedStats: calculateDerivedStats(stats, 0),
    weapons: timeline.weapons,
    attunement: emptyAttunementStats,
    enemy: {
      name: "Target",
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
    statPriority: [],
    attunementPriority: [],
    innerWayPriority: [],
    setupComparisons: {},
  })
  return result.actionBreakdowns[result.baseline[0].id!]
}
it.each(["BurningHeart", "GraveFrost", "SnowbreakSpring", "AnxiSoldier"])(
  "applies the Frost T3 critical threshold to %s",
  tag => {
    const ways = [{ innerWay: "FrostCladNight", tier: "T3" as const }]
    expect(hit(tag, ways, 0.75).outcomeRates?.critical).toBe(1)
    expect(hit(tag, ways, 0.5).outcomeRates?.critical).toBeCloseTo(0.65)
    expect(hit(tag, ways, 0.75, undefined, 1, 1, current).outcomeRates?.critical).toBeCloseTo(0.75)
  },
)
it("keeps Mountain Splitter critical damage and moves its rate bonus", () => {
  expect(hit("BurningHeart", [], 0.75, "MountainSplitter").outcomeRates?.critical).toBe(0.75)
  expect(hit("BurningHeart", [], 0.75, "MountainSplitter").total).toBeGreaterThan(hit("BurningHeart", [], 0.75).total)
  expect(hit("GraveFrost", [{ innerWay: "FrostCladNight", tier: "T2" }], 0.75).outcomeRates?.critical).toBe(0.75)
})
it("increases only soldier base damage at Steadfast T1", () => {
  const ways = [{ innerWay: "SteadfastDevotion", tier: "T1" as const }]
  expect(hit("AnxiSoldier", ways).total).toBeCloseTo(110)
  expect(hit("BurningHeart", ways).total).toBeCloseTo(100)
})
it("scales Cleftpeak through five stacks and expires after eight seconds", () => {
  expect(hit("AnxiSoldier", [], 0, "Cleftpeak", 3, 7.9).total).toBeCloseTo(103.6)
  expect(hit("AnxiSoldier", [], 0, "Cleftpeak", 5, 7.9).total).toBeCloseTo(116)
  expect(hit("GraveFrost", [], 0, "Cleftpeak", 5, 7.9).total).toBeCloseTo(106)
  expect(hit("AnxiSoldier", [], 0, "Cleftpeak", 5, 8.1).total).toBeCloseTo(100)
})

it.each(["T3", "T6"] as const)("rolls Bitter Seasons %s at 30% only on outgoing hits", tier => {
  const probe = (type: string, roll: number) => {
    const setup = input(preview, [{ innerWay: "BitterSeasons", tier }], ["Probe"])
    setup.skills.Probe = { castTime: 10, tags: ["DirectDamage"], action: [{ type, damage: 1, phyCoef: 1, time: 0 }] }
    return buildRotationTimeline(setup, () => roll).filter(row => row.kind === "dot").length
  }
  expect(probe("damage", 0.299)).toBe(4)
  expect(probe("damage", 0.3)).toBe(0)
  expect(probe("takeDamage", 0.1)).toBe(0)
  expect(probe("takeDamage", 0.099)).toBe(4)
})
it("removes incoming Vitality only on preview dummies", () => {
  function recovery(definitions: typeof preview, targetType: "Dummy" | "Boss") {
    const setup = input(definitions, [], ["Probe"])
    setup.rotation.targetType = targetType
    setup.skills.Probe = {
      castTime: 1,
      action: [
        { type: "takeDamage", damage: 100, time: 0.1 },
        { type: "damage", phyCoef: 1, time: 1 },
      ],
    }
    return buildRotationTimeline({
      ...setup,
      maxHP: 1000,
      initialResources: { Vitality: 0 },
      resourceEvents: definitions.resourceEvents,
    })[0].actionStates[1].resources.Vitality
  }
  expect(recovery(current, "Dummy")).toBe(4)
  expect(recovery(preview, "Dummy")).toBe(0)
  expect(recovery(preview, "Boss")).toBe(4)
})
it("limits Disintegration to one extension per second and ten extra seconds per application", () => {
  const setup = input(preview, [{ innerWay: "BreakingPoint", tier: "T6" }], ["Probe"])
  setup.skills.Probe = {
    castTime: 13,
    tags: ["Light", "DirectDamage"],
    action: [
      { type: "apply", target: "self", value: "Disintegration", time: 0 },
      ...Array.from({ length: 25 }, (_, i) => ({ type: "damage", phyCoef: 1, time: 0.1 + i * 0.5 })),
    ],
  }
  const states = buildRotationTimeline(setup)[0].actionStates
  expect(states[2].buffs.get("Disintegration")?.expiresAt).toBe(6)
  expect(states[25].buffs.get("Disintegration")?.expiresAt).toBe(15)
})
it("retains local Chime stacks only with a second source", () => {
  function convert(shared: boolean) {
    const setup = input(preview, [{ innerWay: "PhantomRally", tier: "T3" }], ["Probe"])
    setup.skills.Probe = {
      castTime: 1,
      action: [
        { type: "apply", target: "target", value: "PhantomChime", stack: 3, time: 0 },
        { type: "trigger", value: "CycloneChimeConvert", time: 0.1 },
        { type: "damage", time: 0.5, phyCoef: 1 },
      ],
    }
    return buildRotationTimeline({
      ...setup,
      initialDebuffs: shared ? [{ name: "PhantomChime", persistent: true, isGlobalFallback: true, stack: 5 }] : [],
    })[0].actionStates[2]
  }
  expect(convert(false).debuffs.has("PhantomChime")).toBe(false)
  const state = convert(true)
  expect(state.debuffs.get("PhantomChime")?.stack).toBe(3)
  expect(state.buffs.get("CyclonePhantomChime")?.stack).toBe(3)
})
it("charges exactly one Vile Condemned hit on a successful Wicked Defiance", () => {
  function run(missed: boolean) {
    const setup = input(preview, [], ["WickedDefiance", "VileCondemnedHit", "VileCondemnedEndHit"])
    if (missed) setup.rotation.steps[0] = { type: "skill", skill: "WickedDefiance", hitModifier: "miss" }
    return buildRotationTimeline(setup)
      .filter(row => row.kind === "rotation")
      .map(row => row.buffs.has("WickedDefianceBonus"))
  }
  expect(run(false)).toEqual([false, true, false])
  expect(run(true)).toEqual([false, false, false])
})
it("refreshes Empowered River Flow and Soul-Shaken on an exhausted Sweep All burst", () => {
  const setup = input(preview, [{ innerWay: "WolfchasersArt", tier: "T4" }], ["Prepare", "SweepAllFull", "Probe"])
  setup.skills.Probe = { castTime: 0.1, action: [] }
  setup.skills.Prepare = {
    castTime: 0.5,
    action: [{ type: "apply", target: "self", value: "EmpoweredRiverFlow", duration: 2, time: 0 }],
  }
  const rows = buildRotationTimeline({
    ...setup,
    initialDebuffs: [{ name: "Exhausted" }],
    initialResources: { Endurance: 60 },
  })
  const probe = rows.find(row => row.step.skill === "Probe")!
  expect(probe.buffs.get("EmpoweredRiverFlow")?.expiresAt).toBeGreaterThan(15)
  expect(probe.debuffs.has("SoulShaken")).toBe(true)
  expect(rows.some(row => row.step.skill === "BloodBurstDamage")).toBe(true)
})
it("restores Blossom on Spring Sorrow without Combo at T6", () => {
  const setup = input(preview, [{ innerWay: "BlossomBarrage", tier: "T6" }], ["SpringSorrowNormal", "Probe"])
  setup.skills.Probe = { castTime: 1, action: [{ type: "damage", phyCoef: 1, time: 0.5 }] }
  const rows = buildRotationTimeline({ ...setup, initialResources: { Blossoms: 0 } })
  expect(rows.find(row => row.step.skill === "Probe")!.actionStates[0].resources.Blossoms).toBe(45)
})
it("preserves Starweave stacks on incoming damage only in the preview", () => {
  function stacks(definitions: typeof preview) {
    const setup = input(definitions, [], ["Probe"])
    setup.weapons = ["everspring", "unfettered"]
    setup.setupEffects = setEffectsFor(
      { Starweave: 4 },
      definitions.weaponSetDefinitions,
      { weapons: ["everspring", "unfettered"], breakthrough: "19", ping: 40 },
      "bamboocutDust",
    )
    setup.skills.Probe = {
      castTime: 2,
      tags: ["DirectDamage"],
      action: [
        { type: "damage", phyCoef: 1, time: 0 },
        { type: "damage", phyCoef: 1, time: 0.6 },
        { type: "takeDamage", damage: 10, time: 1 },
        { type: "damage", phyCoef: 1, time: 1.5 },
      ],
    }
    return buildRotationTimeline({ ...setup, maxHP: 1000 })[0].actionStates[3].buffs.get("Starweave")?.stack
  }
  expect(stacks(current)).toBe(1)
  expect(stacks(preview)).toBe(2)
})
it("retains Rustling for Jadebreaker and converts it to Radiant on Dawnsun", () => {
  const play = (skill: string) =>
    buildRotationTimeline({
      ...input(preview, [{ innerWay: "HarmonySong", tier: "T6" }], [skill]),
      initialBuffs: [{ name: "Tailwind" }],
      initialResources: { NobleWill: 100 },
    })
  const jade = play("RippleJadebreaker")
  expect(jade[0].actionStates[1].buffs.has("RadiantDrum")).toBe(false)
  expect(jade.find(r => r.step.skill === "JadebreakerEnhanced")?.actionStates[1].combatOrder).toBeDefined()
  expect(play("RippleDawnsun")[0].actionStates[3].buffs.has("RadiantDrum")).toBe(true)
})
it("applies both Art of Resistance bonuses", () => {
  const ways = [{ innerWay: "ArtOfResistance", tier: "T6" as const }]
  expect(hit("DirectDamage", ways, 0, "Shield").total).toBeCloseTo(115)
  expect(hit("DirectDamage", ways, 0, "HardenedFoe").total).toBeCloseTo(115)
})
it.each([
  ["T3", "Inebriate", 1.2],
  ["T6", "Inebriate", 1.25],
  ["T6", "InebriateDeepdaze", 1.35],
] as const)("scales Eonpour %s in %s", (tier, buff, ratio) => {
  const ways = [{ innerWay: "Eonpour", tier }]
  expect(hit("BamboocutDraught", ways, 0, buff).total / hit("Other", ways, 0, buff).total).toBeCloseTo(ratio)
})

it.each([
  ["T0", 20],
  ["T4", 25],
] as const)("extends Vendetta's token and summon at %s", (tier, duration) => {
  const setup = input(preview, [{ innerWay: "Vendetta", tier }], ["Prepare", "Probe"])
  setup.skills.Prepare = {
    castTime: 1,
    action: [
      { type: "apply", target: "target", value: "VendettaToken", time: 0.1 },
      { type: "apply", target: "self", value: "RodentRampage", time: 0.1 },
    ],
  }
  setup.skills.Probe = { castTime: 0.5, action: [] }
  const probe = buildRotationTimeline(setup)[1]
  expect(probe.buffs.get("RodentRampage")?.expiresAt).toBeCloseTo(duration + 0.1)
  expect(probe.debuffs.get("VendettaToken")?.expiresAt).toBeCloseTo(duration + 0.1)
})
it("keeps Soaring High's 24% damage scoped to Falcon and Vile Condemned", () => {
  const ways = [{ innerWay: "SoaringHigh", tier: "T0" as const }]
  expect(hit("Falcon", ways).total).toBeCloseTo(124)
  expect(hit("VileCondemned", ways).total).toBeCloseTo(124)
  expect(hit("WickedDefiance", ways).total).toBeCloseTo(100)
})

it("keeps Spring Might's 14% channel bonus separate from the shared 6% all damage", () => {
  const ways = [{ innerWay: "FuLiangYiYe", tier: "T3" as const }]
  const ratio = (tag: string) => hit(tag, ways, 0, "BoltQuanWei", 1, 1, preview, "target").total / hit(tag, ways).total
  expect(ratio("BoltVCSeries")).toBeCloseTo(1.14 * 1.06)
  expect(ratio("Other")).toBeCloseTo(1.08 * 1.06)
})

it("limits external Spring Might to shared damage and prevents double counting", () => {
  const ways = [{ innerWay: "FuLiangYiYe", tier: "T3" as const }]
  const external = (tag: string, local = false, definitions = preview) =>
    hit(tag, ways, 0, local ? "BoltQuanWei" : undefined, 1, 1, definitions, "target", true).total / hit(tag, ways).total
  expect(external("Other")).toBeCloseTo(1.06)
  expect(external("BoltVCSeries")).toBeCloseTo(1.06)
  expect(external("BoltVCSeries", true)).toBeCloseTo(1.14 * 1.06)
  expect(external("Other", false, current)).toBeCloseTo(1)
})
