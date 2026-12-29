import { expect, it } from "vitest"

import { innerWayConditionsFor, innerWayEffectRulesFor, setEffectsFor } from "@/application/characterComposition"
import { combatDefinitionsFor } from "@/application/gameData/previews"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline, type EditableObject, type TimelineBuildInput } from "@/calculations/rotationTimeline"
import { distanceAt, planSkillMovement } from "@/calculations/skillMovement"
import { emptyStats } from "@/data/statDefinitions"
import { defaultGlobalDebuffs, globalDebuffTimelineEffects } from "@/globalDebuffs"

import { checkCNCombat } from "./helpers/cnCombatChecks"
import { castStep } from "./helpers/rotationSteps"

checkCNCombat("cn-2026-12-11", ["19", "26", "27"])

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

it.each([
  ["T3", 0.1],
  ["T4", 0.15],
  ["T6", 0.15],
] as const)("rolls Bitter Seasons %s independently for outgoing and incoming hits", (tier, chance) => {
  const probe = (type: string, roll: number) => {
    const setup = input(preview, [{ innerWay: "BitterSeasons", tier }], ["Probe"])
    setup.skills.Probe = { castTime: 10, tags: ["DirectDamage"], action: [{ type, damage: 1, phyCoef: 1, time: 0 }] }
    return buildRotationTimeline(setup, () => roll).filter(row => row.kind === "dot").length
  }
  expect(probe("damage", chance - 0.001)).toBe(4)
  expect(probe("damage", chance)).toBe(0)
  expect(probe("takeDamage", 0.3)).toBe(0)
  expect(probe("takeDamage", 0.299)).toBe(4)
})
it("retains incoming Vitality until the first outgoing hit", () => {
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
  expect(recovery(preview, "Dummy")).toBe(4)
  expect(recovery(preview, "Boss")).toBe(4)
})
it("extends ordinary five-stack Disintegration once per second beyond ten hits", () => {
  const setup = input(preview, [{ innerWay: "BreakingPoint", tier: "T6" }], ["Probe"])
  setup.skills.Probe = {
    castTime: 13,
    tags: ["LightAttackTriggeredEffect", "DirectDamage"],
    action: [
      { type: "apply", target: "self", value: "Disintegration", stack: 5, time: 0 },
      ...Array.from({ length: 25 }, (_, i) => ({ type: "damage", phyCoef: 1, time: 0.1 + i * 0.5 })),
    ],
  }
  const states = buildRotationTimeline(setup)[0].actionStates
  expect(states[2].buffs.get("Disintegration")?.expiresAt).toBe(6)
  expect(states[25].buffs.get("Disintegration")?.expiresAt).toBe(17)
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
it.each([false, true])("restores Heaven's Will on Wicked Defiance's first contact (miss %s)", missed => {
  const setup = input(preview, [], ["WickedDefiance", "Probe"])
  setup.skills.Probe = { castTime: 0.1, action: [{ type: "damage", phyCoef: 1, time: 0 }] }
  if (missed) setup.rotation.steps[0] = { type: "skill", skill: "WickedDefiance", hitModifier: "miss" }
  const rows = buildRotationTimeline({ ...setup, initialResources: { HeavensWill: 1 } })
  expect(rows.find(row => row.step.skill === "Probe")!.actionStates[0].resources.HeavensWill).toBeCloseTo(
    missed ? 1 : 1.2,
  )
})
it("opens ordinary Rainhush Verdict recovery earlier in the preview", () => {
  for (const [definitions, seconds] of [
    [current, 1.3],
    [preview, 1.15],
  ] as const) {
    const setup = input(definitions, [], ["BoltRedVCBase", "Probe"])
    setup.rotation.ping = 0
    setup.skills.Probe = { castTime: 0.1, action: [] }
    expect(buildRotationTimeline(setup)[0].effectiveCastTime).toBeCloseTo(seconds)
  }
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
it("requires Combo for the Spring Sorrow refund outside boss encounters", () => {
  const setup = input(preview, [{ innerWay: "BlossomBarrage", tier: "T6" }], ["SpringSorrowNormal", "Probe"])
  setup.skills.Probe = { castTime: 1, action: [{ type: "damage", phyCoef: 1, time: 0.5 }] }
  const rows = buildRotationTimeline({ ...setup, initialResources: { Blossoms: 0 } })
  expect(rows.find(row => row.step.skill === "Probe")!.actionStates[0].resources.Blossoms).toBe(20)
  const boss = buildRotationTimeline({
    ...setup,
    rotation: { ...setup.rotation, targetType: "Boss" },
    initialResources: { Blossoms: 0 },
  })
  expect(boss.find(row => row.step.skill === "Probe")!.actionStates[0].resources.Blossoms).toBe(45)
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
  ["T6", "Inebriate", 1.2],
  ["T6", "InebriateDeepdaze", 1.35],
] as const)("scales Eonpour %s in %s", (tier, buff, ratio) => {
  const ways = [{ innerWay: "Eonpour", tier }]
  expect(hit("BamboocutDraught", ways, 0, buff).total / hit("Other", ways, 0, buff).total).toBeCloseTo(ratio)
})

it.each([
  ["T0", 15, 15],
  ["T1", 15, 20],
  ["T3", 15, 20],
  ["T4", 30, 30],
] as const)("applies Vendetta summon and token durations at %s", (tier, summonDuration, tokenDuration) => {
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
  expect(probe.buffs.get("RodentRampage")?.expiresAt).toBeCloseTo(summonDuration + 0.1)
  expect(probe.debuffs.get("VendettaToken")?.expiresAt).toBeCloseTo(tokenDuration + 0.1)
})
it("keeps Soaring High's 24% damage scoped to Falcon and Vile Condemned", () => {
  const ways = [{ innerWay: "SoaringHigh", tier: "T0" as const }]
  expect(hit("Falcon", ways).total).toBeCloseTo(124)
  expect(hit("VileCondemned", ways).total).toBeCloseTo(124)
  expect(hit("WickedDefiance", ways).total).toBeCloseTo(100)
})

it("limits Spring Might series bonuses to Hush and Calm", () => {
  const ways = [{ innerWay: "FuLiangYiYe", tier: "T3" as const }]
  const ratio = (tag: string) => hit(tag, ways, 0, "BoltQuanWei", 1, 1, preview, "target").total / hit(tag, ways).total
  expect(ratio("BoltVCSeries")).toBeCloseTo(1.14)
  expect(ratio("Other")).toBeCloseTo(1.03)
})

it("limits external Spring Might to shared damage and prevents double counting", () => {
  const ways = [{ innerWay: "FuLiangYiYe", tier: "T3" as const }]
  const external = (tag: string, local = false, definitions = preview) =>
    hit(tag, ways, 0, local ? "BoltQuanWei" : undefined, 1, 1, definitions, "target", true).total / hit(tag, ways).total
  expect(external("Other")).toBeCloseTo(1.03)
  expect(external("BoltVCSeries")).toBeCloseTo(1.03)
  expect(external("BoltVCSeries", true)).toBeCloseTo(1.14)
  expect(external("Other", false, current)).toBeCloseTo(1)
})

it("grants Energy Surge independently every twelve seconds against an exhausted target", () => {
  const setup = input(preview, [{ innerWay: "SwordMorph", tier: "T6" }], ["Probe"])
  setup.skills.Probe = {
    castTime: 14,
    tags: ["MartialArt", "DirectDamage"],
    action: [0, 6, 7, 12.1, 13].map(time => ({ type: "damage", phyCoef: 1, time })),
  }
  const states = buildRotationTimeline({ ...setup, initialDebuffs: [{ name: "Exhausted", persistent: true }] })[0]
    .actionStates
  expect(states[2].buffs.has("EnergySurge")).toBe(false)
  expect(states[4].buffs.get("EnergySurge")?.expiresAt).toBeCloseTo(17.1)
})
it("grants five seconds of Bone Grinding and extends it on a T6 light hit", () => {
  const setup = input(preview, [{ innerWay: "RiptideReflex", tier: "T6" }], ["Control", "Probe"])
  setup.skills.Control = {
    castTime: 1,
    tags: ["BladeboundThread", "MartialArt", "DirectDamage"],
    action: [{ type: "damage", phyCoef: 1, time: 0 }],
  }
  setup.skills.Probe = {
    castTime: 2,
    tags: ["Light", "DirectDamage"],
    action: [0, 1].map(time => ({ type: "damage", phyCoef: 1, time })),
  }
  const states = buildRotationTimeline(setup).find(row => row.step.skill === "Probe")!.actionStates
  expect(states[0].buffs.get("BoneGrinding")?.expiresAt).toBe(5)
  expect(states[1].buffs.get("BoneGrinding")?.expiresAt).toBe(6)
})

it("starts dummy recovery on first contact and blocks subsequent incoming recovery", () => {
  const setup = input(preview, [], ["Probe"])
  setup.rotation.targetType = "Dummy"
  setup.skills.Probe = {
    castTime: 6,
    tags: ["DirectDamage"],
    action: [
      { type: "damage", phyCoef: 1, time: 2 },
      { type: "takeDamage", damage: 100, time: 2.1 },
      { type: "damage", phyCoef: 1, time: 2.9 },
      { type: "damage", phyCoef: 1, time: 3.1 },
      { type: "damage", phyCoef: 1, time: 4.1 },
      { type: "damage", phyCoef: 1, time: 5.1 },
    ],
  }
  const states = buildRotationTimeline({
    ...setup,
    maxHP: 1000,
    initialResources: { Vitality: 0 },
    resourceEvents: preview.resourceEvents,
  })[0].actionStates
  expect([0, 1, 2, 3, 4, 5].map(i => states[i].resources.Vitality)).toEqual([0, 2, 2, 3, 4, 7])
})
it.each([
  ["Dummy", false, 6],
  ["Dummy", true, 7],
  ["Boss", false, 3],
] as const)("adds the dummy Deflect refund independently on %s with Fury Harvest %s", (targetType, fury, refund) => {
  const setup = input(preview, fury ? [{ innerWay: "FuryHarvest", tier: "T4" }] : [], [
    "Open",
    "DeflectSuccess",
    "Probe",
  ])
  setup.rotation.targetType = targetType
  setup.skills.Open = { castTime: 0.2, action: [{ type: "damage", time: 0, phyCoef: 1 }] }
  setup.skills.Probe = { castTime: 0.2, action: [{ type: "damage", time: 0.1, phyCoef: 1 }] }
  const rows = buildRotationTimeline({
    ...setup,
    initialResources: { Vitality: 0 },
    resourceEvents: preview.resourceEvents,
  })
  expect(
    rows.find(r => r.step.skill === "Probe")!.actionStates[0].resources.Vitality -
      rows.find(r => r.step.skill === "DeflectSuccess")!.resources.Vitality,
  ).toBeCloseTo(refund)
})
it("refreshes both Energy Surge charges and spends only one on instant release", () => {
  const setup = input(preview, [], ["Prepare", "VagrantSwordShootThree", "Probe"])
  setup.skills.Prepare = {
    castTime: 4.5,
    action: [0, 1, 4].map(time => ({ type: "apply", value: "EnergySurge", target: "self", time })),
  }
  setup.skills.Probe = { castTime: 0.1, action: [] }
  const rows = buildRotationTimeline(setup)
  expect(rows.find(r => r.step.skill === "VagrantSwordShootThree")!.buffs.get("EnergySurge")).toMatchObject({
    stack: 2,
    expiresAt: 9,
  })
  expect(rows.find(r => r.step.skill === "Probe")!.buffs.get("EnergySurge")).toMatchObject({ stack: 1, expiresAt: 9 })
})

it("restarts dummy ticks only on an eligible reapplication, with no post-spend lockout", () => {
  const setup = input(preview, [], ["Probe"])
  setup.rotation.targetType = "DummyAttack"
  setup.skills.Probe = {
    castTime: 12,
    tags: ["DirectDamage"],
    action: [
      { type: "damage", phyCoef: 1, time: 0 },
      { type: "damage", phyCoef: 1, time: 9.5 },
      { type: "damage", phyCoef: 1, time: 10.25 },
      { type: "consumeResource", value: "Vitality", amount: 5, time: 10.8 },
      { type: "damage", phyCoef: 1, time: 11.1 },
      { type: "damage", phyCoef: 1, time: 11.3 },
    ],
  }
  const states = buildRotationTimeline({
    ...setup,
    initialResources: { Vitality: 0 },
    resourceEvents: preview.resourceEvents,
  })[0].actionStates
  expect(states[2].resources.Vitality).toBe(14)
  expect(states[4].resources.Vitality).toBe(9)
  expect(states[5].resources.Vitality).toBe(10)
})

it("limits Perfect Dodge Disintegration to ten extensions and resets the count on the next grant", () => {
  const setup = input(
    preview,
    [{ innerWay: "BreakingPoint", tier: "T6" }],
    ["BreakingPointT6Dodge", "Hits", "BreakingPointT6Dodge", "Hits"],
  )
  setup.skills.Hits = {
    castTime: 16,
    tags: ["LightAttackTriggeredEffect", "DirectDamage"],
    action: Array.from({ length: 13 }, (_, i) => ({ type: "damage", phyCoef: 1, time: i + 0.1 })),
  }
  const hits = buildRotationTimeline(setup).filter(r => r.step.skill === "Hits")
  expect(hits).toHaveLength(2)
  for (const row of hits) {
    const state = row.actionStates[12]
    expect(state.buffs.get("DodgeDisintegration")?.expiresAt).toBeCloseTo(row.startTime + 15)
    expect(state.buffs.get("DisintegrationExtensions")?.stack).toBe(10)
    expect(state.buffs.has("Disintegration")).toBe(false)
  }
})
it("starts the grey Rainhush finisher before the original movement decision", () => {
  function position(definitions: typeof preview) {
    const { skills } = input(definitions, [], [])
    const movement = planSkillMovement(skills.BoltRedVCBase.movement!, skills, 2.4, 0.5, [], 1.15, 0, t => t, 1e-4)!
    return distanceAt(movement, 0.92)
  }
  expect(position(preview)).toBeLessThan(position(current))
})
it("starts training recovery from replay damage without a calcpoint refund", () => {
  const setup = input(preview, [], ["Probe"])
  setup.rotation.targetType = "Dummy"
  setup.skills.Probe = {
    castTime: 1.5,
    action: [
      { type: "replay", replaySourceDamage: 100, time: 0 },
      { type: "damage", phyCoef: 1, time: 1.1 },
    ],
  }
  const states = buildRotationTimeline({
    ...setup,
    initialResources: { Vitality: 0 },
    resourceEvents: preview.resourceEvents,
  })[0].actionStates
  expect(states[1].resources.Vitality).toBe(1)
})

it.each([
  ["BoltRedVCBase", 1.15, [0.306381, 0.434684, 0.660991, 0.991172]],
  ["BoltRedVCSharp", 1.7, [0.309804, 0.452911, 0.693986, 1.070965, 1.398617]],
] as const)("settles %s contacts and their follow-ups before the next cast", (skill, recovery, contacts) => {
  const setup = input(preview, [], [skill, "Probe"])
  setup.rotation.ping = 0
  setup.rotation.targetType = "Dummy"
  setup.skills.Probe = { castTime: 0.1, action: [] }
  const rows = buildRotationTimeline(setup)
  const row = rows[0]
  const settled = row.actions.filter((_, index) => row.actionStates[index]?.combatOrder !== undefined)
  const hits = settled.filter(action => action.type === "damage").map(action => Number(action.time))
  // Lethal C5 opens at 1.356028 s. The returning sphere reaches the dummy later.
  expect(hits).toHaveLength(contacts.length)
  for (const [i, contact] of contacts.entries()) expect(hits[i]).toBeCloseTo(contact, 6)
  expect(settled.filter(action => action.value === "BoltZaige").map(action => action.time)).toEqual(
    hits.filter((_, i) => i === 1 || i >= 3),
  )
  expect(rows.find(next => next.step.skill === "Probe")!.startTime).toBeCloseTo(recovery)
})

it("cuts off the Rainhush finisher and its Momentum grant together before C4", () => {
  const { skills } = input(preview, [], [])
  const skill = skills.BoltRedVCBase
  function finish(duration: number) {
    const actions = structuredClone(skill.action as EditableObject[])
    planSkillMovement(skill.movement!, skills, 1, 0.5, actions, duration, 0, t => t, 1e-4)
    return actions.filter(action => action.type !== "inactive" && Number(action.time) > 0.9).map(action => action.type)
  }
  expect(finish(0.99)).toEqual([])
  expect(finish(1)).toEqual(["damage", "trigger", "addResource", "addResource"])
})
