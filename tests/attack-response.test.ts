import kiteBuffs from "@gamedata/buff/bamboocut-kite.json"
import windBuffs from "@gamedata/buff/bamboocut-wind.json"
import generalBuffs from "@gamedata/buff/general.json"
import mysticBuffs from "@gamedata/buff/mystic.json"
import infernal from "@gamedata/martial-art/infernal-twinblades.json"
import umbrella from "@gamedata/skill/everspring-umbrella.json"
import general from "@gamedata/skill/general.json"
import gauntlets from "@gamedata/skill/heavenwill-gauntlets.json"
import twinblades from "@gamedata/skill/infernal-twinblades.json"
import staff from "@gamedata/skill/jiu-qu-long-jian.json"
import waistDrum from "@gamedata/skill/museflow-waist-drum.json"
import mystic from "@gamedata/skill/mystic.json"
import riven from "@gamedata/skill/riven-twinblades.json"
import blade from "@gamedata/skill/snowparting-blade.json"
import sword from "@gamedata/skill/strategic-sword.json"
import fan from "@gamedata/skill/willowbend-fan.json"
import { describe, expect, it } from "vitest"

import { buildRotationTimeline, type RotationStep, type TimelineBuildInput } from "@/calculations/rotationTimeline"
import { migrateDefenseActionAnchors } from "@/rotationEditing"
import { exportRotationEntries, mergeImportedRotationEntries } from "@/rotationTransfer"

import { asEffectDefinitions, asSkillRecords, rankTalentEffects } from "./helpers/shippedData"

const cast = (skill: string): RotationStep => ({ type: "skill", skill })
const attack = (startTime: number, damage = 200): RotationStep => ({
  type: "event",
  event: "TakeDamage",
  startTime,
  damage,
})
const end = (startTime: number): RotationStep => ({ type: "event", event: "BattleEnd", startTime })
const input = (steps: RotationStep[]): TimelineBuildInput => ({
  rotation: { name: "Attack response", ping: 40, steps },
  skills: asSkillRecords({
    ...general,
    ...mystic,
    ...waistDrum,
    WindowProbe: {
      castTime: 0,
      tags: ["General", "PerfectDodge"],
      attackResponse: {
        endMargin: 0.1,
        durationFrom: "PerfectDodge",
        onSuccess: "PerfectDodgeSuccess",
        fallback: true,
      },
    },
    Follow: { castTime: 1, action: [0.06, 0.36, 0.47].map(time => ({ type: "damage", phyCoef: 1, time })) },
  }),
  eventDefinitions: { TakeDamage: { action: [{ type: "takeDamage", time: 0 }] }, BattleEnd: { action: [] } },
  effectDefinitions: asEffectDefinitions({ ...kiteBuffs, ...windBuffs, ...mysticBuffs, ...generalBuffs }),
  dots: {},
  innerWayConditions: ["Etherwrath4P", "BreakingPointT6", "Cleftpeak4P"],
  innerWayRules: [],
  setupEffects: [],
  weapons: [],
  initialResources: { Vitality: 0 },
  resourceMaximums: { Vitality: 40 },
  maxHP: 10000,
})
const rowsFor = (rows: ReturnType<typeof buildRotationTimeline>, skill: string) =>
  rows.filter(row => row.step.type === "skill" && row.step.skill === skill)
const incoming = (rows: ReturnType<typeof buildRotationTimeline>) =>
  rows
    .filter(row => row.step.type === "event" && row.step.event === "TakeDamage")
    .flatMap(row => row.actions.filter(action => action.type === "takeDamage").map(action => action.damage))

it.each([
  ["SecondTrackSlash1", 0.656, 0.914, true],
  ["NorthwindSweep", 0, 0.2, true],
  ["CelestialMandate", 0, 0.25, true],
  ["CycloneWaltz", 0.25, 0.45, true],
  ["CycloneWaltzReturn", 0, 0.2, true],
  ["SnowpartingQ", 0, 0.2, false],
  ["SnowpartingQ2", 0, 0.2, false],
  ["HeroesBloodInebriate", 0.7727272727272726, 2.9427272727272724, false],
  ["SnowpartingSpecial", 0.73, 1.73, false],
  ["VileCondemnedEndHit", 0, 2.2, false],
] as const)("checks both edges and rewards of %s", (skill, from, to, dodge) => {
  const times = [from || 0.001, to, to + 0.001]
  if (from > 0) times.unshift(from - 0.001)
  const data = input([cast(skill), cast("Follow"), ...times.map(t => attack(t)), end(5)])
  data.rotation.ping = 0
  Object.assign(data.skills, sword, fan, gauntlets, umbrella, blade, riven)
  const rows = buildRotationTimeline(data)
  expect(incoming(rows)).toEqual(times.map(t => (t >= from && t <= to ? 0 : 200)))
  expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(dodge ? 1 : 0)
})
it.each(["AddledMind", "HeroesBloodInebriate"])("excludes the non-PvP route for %s against a player", skill => {
  const data = input([cast(skill), attack(0.1), attack(1), end(4)])
  data.rotation.targetType = "Player"
  data.initialBuffs = [{ name: "Flamelash", stack: 1 }]
  Object.assign(data.skills, twinblades, riven)
  expect(incoming(buildRotationTimeline(data))).toEqual([200, 200])
})
it("keeps the release dodge on the Crisscross route without extending it into the follow-up", () => {
  const data = input([
    { type: "skill", skill: "SecondTrackSlash1", interruptAt: "SecondTrackSlashCrisscross" },
    cast("CrisscrossSecondTrackSlash2"),
    attack(0.3),
    attack(0.8),
    attack(2),
    end(5),
  ])
  data.rotation.ping = 0
  Object.assign(data.skills, sword)
  const rows = buildRotationTimeline(data)
  expect(incoming(rows)).toEqual([200, 0, 200])
  expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(1)
})
describe("attack response windows", () => {
  it("grants Soul's Perfect Dodge without a dummy attack and keeps both slashes", () => {
    const data = input([cast("CalamitysGreed"), cast("GreedBaneSoul"), cast("Follow"), end(4)])
    data.rotation.targetType = "SwordTrialDummy"
    Object.assign(data.skills, twinblades)
    data.initialResources = { Endurance: 100, Hellfire: 0 }
    const rows = buildRotationTimeline(data)
    const soul = rowsFor(rows, "GreedBaneSoul")[0]
    expect(soul.invalidCombo).toBeFalsy()
    const successes = rowsFor(rows, "PerfectDodgeSuccess")
    expect(successes).toHaveLength(1)
    expect(successes[0].startTime - soul.startTime).toBeCloseTo(0.002, 6)
    expect(soul.actions.filter(action => action.type === "damage")).toHaveLength(2)
    expect(rowsFor(rows, "Follow")[0].resources.Hellfire).toBe(42)
  })

  it("offers Pursuit on an early recast and rejects Soul before the blade returns", () => {
    for (const skill of ["GreedBanePursuit", "GreedBaneSoul"]) {
      const data = input([{ type: "skill", skill: "CalamitysGreed", interruptAt: 0.3 }, cast(skill), end(3)])
      Object.assign(data.skills, twinblades)
      data.rotation.targetType = "SwordTrialDummy"
      data.initialResources = { Endurance: 100 }
      const rows = buildRotationTimeline(data)
      expect(Boolean(rowsFor(rows, skill)[0].invalidCombo)).toBe(skill === "GreedBaneSoul")
      expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(0)
    }
  })

  it.each([
    { skill: "RippleJadebreaker", beats: [2.5, 3.5, 4.5] },
    { skill: "RippleDawnsun", beats: [2.3, 4.2] },
    { skill: "RippleFlourishingNotes", beats: [2.5, 4.3] },
  ])("resolves separate QTE and beat dodges for $skill", ({ skill, beats }) => {
    const setup = input([cast(skill), end(7)])
    const idleRows = buildRotationTimeline(setup)
    expect(rowsFor(idleRows, "PerfectDodgeSuccess")).toHaveLength(0)
    const [{ startTime }] = rowsFor(idleRows, skill)
    const hits = [0.7, 0.8, ...beats].map(offset => startTime + offset)
    setup.rotation.steps.push(attack(startTime + 0.5), ...hits.map(time => attack(time)), attack(startTime + 1.2))
    const rows = buildRotationTimeline(setup)
    const [drum] = rowsFor(rows, skill)
    const successes = rowsFor(rows, "PerfectDodgeSuccess")
    expect(successes.map(row => row.startTime)).toEqual([hits[0], ...hits.slice(2)])
    expect(successes.map(row => row.sourceRowId)).toEqual(successes.map(() => drum.id))
    expect(incoming(rows)).toEqual([200, 0, 0, 200, ...beats.map(() => 0)])
  })

  it("awards one dodge when a canceled dodge overlaps Soaring and paired attacks", () => {
    const rows = buildRotationTimeline(input([cast("WindowProbe"), cast("SoaringSpin2"), attack(5), attack(5), end(7)]))
    const soaring = rowsFor(rows, "SoaringSpin2")[0]
    const success = rowsFor(rows, "PerfectDodgeSuccess")
    expect(success).toHaveLength(1)
    expect(success[0].startTime).toBe(5)
    expect(success[0].sourceRowId).toBe(soaring.id)
    expect(rowsFor(rows, "BreakingPointT6Dodge")).toHaveLength(1)
    expect(incoming(rows)).toEqual([0, 0])
  })

  it.each(["SoaringSpin1", "SoaringSpin2"])("%s never grants dodge rewards without an incoming attack", skill => {
    const rows = buildRotationTimeline(input([cast(skill), cast("Follow"), end(4)]))
    expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(0)
    expect(rowsFor(rows, "BreakingPointT6Dodge")).toHaveLength(0)
  })

  it("keeps the canceled dodge window across the next cast and grants buffs exactly on the attack", () => {
    const rows = buildRotationTimeline(
      input([cast("WindowProbe"), cast("Follow"), attack(5), attack(5), attack(5.05), attack(5.2), end(6)]),
    )
    const [dodge] = rowsFor(rows, "WindowProbe")
    const [follow] = rowsFor(rows, "Follow")
    expect(dodge.startTime).toBeCloseTo(4.7)
    expect(dodge.effectiveCastTime).toBe(0)
    expect(dodge.resources.Vitality).toBe(0)
    expect(follow.startTime).toBeCloseTo(4.74)
    expect(follow.actionStates[0].buffs.has("Etherwrath")).toBe(false)
    for (const index of [1, 2]) {
      expect(follow.actionStates[index].resources.Vitality).toBe(3)
      expect(follow.actionStates[index].buffs.get("Etherwrath")?.expiresAt).toBeCloseTo(
        5 + kiteBuffs.Etherwrath.duration,
      )
      expect(follow.actionStates[index].buffs.get("DodgeDisintegration")?.expiresAt).toBeCloseTo(
        5 + windBuffs.DodgeDisintegration.duration,
      )
    }
    expect(incoming(rows)).toEqual([0, 0, 0, 200])
    const success = rowsFor(rows, "PerfectDodgeSuccess")
    expect(success).toHaveLength(1)
    expect(success[0].startTime).toBe(5)
    expect(success[0].sourceRowId).toBe(dodge.id)
    expect(rowsFor(rows, "BreakingPointT6Dodge")).toHaveLength(1)
  })

  it.each(["PerfectDodge", "DeflectSuccessful"])(
    "%s triggers its defensive rewards from its no-attack fallback",
    skill => {
      const rows = buildRotationTimeline(input([cast(skill), cast("Follow"), end(3)]))
      const defense = rowsFor(rows, skill)[0]
      const successSkill = skill === "DeflectSuccessful" ? "DeflectSuccess" : "PerfectDodgeSuccess"
      expect(defense.startTime).toBeCloseTo(0.04)
      expect(defense.actions).toHaveLength(0)
      expect(rowsFor(rows, successSkill)[0].startTime).toBeCloseTo(defense.startTime)
      expect(rowsFor(rows, "Follow")[0].resources.Vitality).toBe(3)
      expect(incoming(rows)).toEqual([])
    },
  )

  describe.each(["Dodge", "PerfectDodge"])("%s", skill => {
    it.each([
      ["Spear", 0.4, 0.2],
      ["Sword", 0.4, 0.2],
      ["Fan", 0.5, 0.2],
      ["MoBlade", 0.7, 0.2],
      ["DualBlades", 0.3, 0.2],
      ["Umbrella", 0.4, 0.2],
      ["RopeDart", 0.4, 0.2],
      ["HengBlade", 0.4, 0.2],
      ["Gauntlet", 0.4, 0.25],
    ] as const)("aligns the %s defensive window independently of recovery", (weapon, recovery, window) => {
      const data = input([cast(skill), cast("Follow"), attack(5), attack(5.1), attack(5.101), end(7)])
      data.weapons = ["heavenwill"]
      data.martialArtState = { heavenwill: { weapon } }
      const rows = buildRotationTimeline(data)
      const dodge = rowsFor(rows, skill)[0]
      expect(dodge.startTime + window).toBeCloseTo(5.1, 9)
      const recoveryEnd = weapon === "DualBlades" ? 5.1 : dodge.startTime + recovery
      expect(rowsFor(rows, "Follow")[0].startTime).toBeCloseTo(recoveryEnd + 0.04, 9)
      expect(incoming(rows)).toEqual([0, 0, 200])
      expect(rowsFor(rows, "PerfectDodgeSuccess").map(row => row.startTime)).toEqual([5])
    })
  })
  it.each([0.15, 0.2])("ends Twinblades reaction exactly 0.1s after success at %s", hitTime => {
    const data = input([cast("PerfectDodge"), cast("Follow"), attack(hitTime), attack(hitTime), attack(0.201), end(2)])
    data.rotation.ping = 0
    data.weapons = ["infernalTwinblades"]
    data.martialArtState = { infernalTwinblades: { weapon: "DualBlades" } }
    data.skills.PerfectDodge = {
      ...data.skills.PerfectDodge,
      attackResponse: { ...data.skills.PerfectDodge.attackResponse!, endMargin: undefined, fallback: false },
    }
    const rows = buildRotationTimeline(data)
    expect(rowsFor(rows, "PerfectDodge")[0].effectiveCastTime).toBeCloseTo(hitTime + 0.1, 9)
    expect(rowsFor(rows, "Follow")[0].startTime).toBeCloseTo(hitTime + 0.1, 9)
    expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(1)
    // Recovery does not extend the 0.2s defensive window.
    expect(incoming(rows)).toEqual([0, 0, 200])
  })

  it("keeps Twinblades base recovery when no attack triggers a reaction", () => {
    const data = input([cast("Dodge"), cast("Follow"), end(2)])
    data.rotation.ping = 0
    data.weapons = ["infernalTwinblades"]
    data.martialArtState = { infernalTwinblades: { weapon: "DualBlades" } }
    const rows = buildRotationTimeline(data)
    expect(rowsFor(rows, "Follow")[0].startTime).toBeCloseTo(0.3, 9)
    expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(0)
  })

  it("blocks for the successful deflect cast and grants success at the attack", () => {
    const rows = buildRotationTimeline(input([cast("DeflectSuccessful"), cast("Follow"), attack(5), end(7)]))
    const defense = rowsFor(rows, "DeflectSuccessful")[0]
    expect(defense.startTime + defense.effectiveCastTime).toBeCloseTo(5.1)
    expect(rowsFor(rows, "Follow")[0].startTime).toBeCloseTo(5.14)
    expect(rowsFor(rows, "DeflectSuccess")[0].startTime).toBe(5)
    expect(incoming(rows)).toEqual([0])
  })

  it("reserves paired attacks once so consecutive attack-gated dodges align to distinct attacks", () => {
    const data = input([cast("Dodge"), cast("Dodge"), cast("Follow"), attack(5.5), end(13)])
    data.rotation.targetType = "DummyAttack"
    const rows = buildRotationTimeline(data)
    const dodges = rowsFor(rows, "Dodge")
    expect(dodges[0].startTime).toBeCloseTo(5.4, 9)
    expect(dodges[1].startTime).toBeCloseTo(11.4, 9)
    expect(rowsFor(rows, "PerfectDodgeSuccess").map(row => row.startTime)).toEqual([5.5, 11.5])
    expect(incoming(rows)).toEqual([0, 0, 0, 0, 0])
  })

  it("resolves the canceled window from the normal dodge's weapon timing and modifiers", () => {
    const data = input([cast("WindowProbe"), cast("Follow"), attack(5), end(7)])
    data.skills.PerfectDodge = {
      ...data.skills.PerfectDodge,
      castTime: { function: "switch", param1: "currentWeapon", param2: { Gauntlet: 0.8 }, fallback: 1 },
      modifier: [{ effect: { castTimeMultiplier: 0.5 } }],
    }
    data.weapons = ["heavenwill"]
    data.martialArtState = { heavenwill: { weapon: "Gauntlet" } } as TimelineBuildInput["martialArtState"]
    const rows = buildRotationTimeline(data)
    expect(rowsFor(rows, "WindowProbe")[0].startTime).toBeCloseTo(4.7)
    expect(rowsFor(rows, "WindowProbe")[0].effectiveCastTime).toBe(0)
    expect(incoming(rows)).toEqual([0])
  })

  it("retains the defensive cast's weapon for success follow-ups without switching the active weapon back", () => {
    const data = input([cast("WindowProbe"), cast("Follow"), cast("Observe"), attack(5), end(7)])
    data.weapons = ["heavenwill", "skygrasp"]
    data.martialArtState = {
      heavenwill: { weapon: "Gauntlet" },
      skygrasp: { weapon: "RopeDart" },
    } as TimelineBuildInput["martialArtState"]
    data.skills.Follow = { ...data.skills.Follow, tags: ["MartialArts"], martialArt: "skygrasp", weapon: "RopeDart" }
    data.skills.Observe = { castTime: 0, action: [] }
    data.initialBuffs = [{ name: "MysteryUmbra" }]
    const rows = buildRotationTimeline(data)
    const proc = rowsFor(rows, "GhostlyStepsUmbraDodgeGauntlet")
    expect(proc).toHaveLength(1)
    expect(proc[0].currentWeapon).toBe("Gauntlet")
    expect(proc[0].sourceRowId).toBe(rowsFor(rows, "WindowProbe")[0].id)
    expect(rowsFor(rows, "GhostlyStepsUmbraDodgeRopeDart")).toHaveLength(0)
    expect(rowsFor(rows, "Observe")[0].currentWeapon).toBe("RopeDart")
  })

  it.each(["PerfectDodge", "WindowProbe"])("%s creates one Dual Blades Umbra explosion for paired attacks", skill => {
    const data = input([cast(skill), cast("Follow"), cast("Observe"), attack(5), attack(5), end(7)])
    data.weapons = ["infernalTwinblades", "mortalRopeDart"]
    data.martialArtState = {
      infernalTwinblades: { weapon: "DualBlades" },
      mortalRopeDart: { weapon: "RopeDart" },
    } as TimelineBuildInput["martialArtState"]
    data.skills.Follow = {
      ...data.skills.Follow,
      tags: ["MartialArts"],
      martialArt: "mortalRopeDart",
      weapon: "RopeDart",
    }
    data.skills.Observe = { castTime: 0, action: [] }
    data.initialBuffs = [{ name: "MysteryUmbra" }]
    const rows = buildRotationTimeline(data)
    const dodge = rowsFor(rows, skill)[0]
    expect(dodge.startTime).toBeCloseTo(skill === "PerfectDodge" ? 4.9 : 4.8)
    expect(dodge.effectiveCastTime).toBeCloseTo(skill === "PerfectDodge" ? 0.2 : 0, 9)
    expect(rowsFor(rows, "Follow")[0].startTime).toBeCloseTo(skill === "PerfectDodge" ? 5.14 : 4.84)
    const procs = rowsFor(rows, "GhostlyStepsUmbraDodgeDualBlades")
    expect(procs).toHaveLength(1)
    expect(procs[0].currentWeapon).toBe("DualBlades")
    expect(procs[0].currentMartialArt).toBe("infernalTwinblades")
    expect(procs[0].sourceRowId).toBe(rowsFor(rows, skill)[0].id)
    const damage = procs[0].actions.filter(action => action.type === "damage")
    expect(damage).toHaveLength(1)
    expect(procs[0].startTime + Number(damage[0].time)).toBeCloseTo(5.8)
    expect(incoming(rows)).toEqual([0, 0])
    expect(rowsFor(rows, "GhostlyStepsUmbraDodgeRopeDart")).toHaveLength(0)
    expect(rowsFor(rows, "Observe")[0].currentWeapon).toBe("RopeDart")
    data.rotation.steps = [cast(skill), cast("Follow"), end(7)]
    expect(rowsFor(buildRotationTimeline(data), "GhostlyStepsUmbraDodgeDualBlades")).toHaveLength(1)
  })

  it("restores talent charges on the successful attack, not on cast start", () => {
    const data = input([cast("Charged"), cast("PerfectDodge"), cast("Charged"), attack(5), end(6)])
    data.rotation.ping = 0
    data.skills.Charged = { castTime: 0, cooldown: 20, cooldownGroup: "AddledMind", action: [] }
    data.setupEffects = rankTalentEffects(infernal.talent[13])
    const rows = buildRotationTimeline(data)
    expect(rowsFor(rows, "PerfectDodgeSuccess").map(row => row.startTime)).toEqual([5])
    expect(rowsFor(rows, "Charged").map(row => row.startTime)).toEqual([0, 5.3])
  })

  it("keeps Dodge attack-gated without an incoming attack", () => {
    const rows = buildRotationTimeline(input([cast("Dodge"), cast("Follow"), end(3)]))
    expect(rowsFor(rows, "Dodge")[0].startTime).toBeCloseTo(0.04)
    expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(0)
    expect(rowsFor(rows, "DeflectSuccess")).toHaveLength(0)
    expect(rowsFor(rows, "Follow")[0].resources.Vitality).toBe(0)
  })

  it.each([
    ["Dodge", "PerfectDodgeSuccess"],
    ["DeflectSuccessful", "DeflectSuccess"],
  ])("treats a zero-damage Take Damage event as an incoming hit for %s", (skill, successSkill) => {
    const rows = buildRotationTimeline(input([cast(skill), cast("Follow"), attack(1, 0), attack(2), end(2)]))
    expect(rowsFor(rows, successSkill)).toHaveLength(1)
    expect(rowsFor(rows, successSkill)[0].startTime).toBe(1)
  })

  it("runs Take Damage effects for a zero-damage event", () => {
    const data = input([cast("Follow"), cast("Observe"), attack(1, 0), end(3)])
    data.skills.Observe = { castTime: 0, action: [] }
    data.effectDefinitions.DamageSeen = { name: "Damage Seen", duration: 10 }
    data.setupEffects = [
      { trigger: { event: "takeDamage", action: { type: "addResource", value: "Vitality", amount: 2 } } },
      { trigger: { event: "takeDamage", action: { type: "apply", target: "self", value: "DamageSeen" } } },
    ]
    const observe = rowsFor(buildRotationTimeline(data), "Observe")[0]
    expect(observe.buffs.has("DamageSeen")).toBe(true)
    expect(observe.resources.Vitality).toBe(2)
  })
})

it("preserves legacy defense anchors on load and import without rewriting the source", () => {
  const rotation = input([
    { type: "event", event: "Qi", before: { action: 0 }, targetQiRatio: 0.4 },
    cast("PerfectDodge"),
    cast("Follow"),
    attack(5),
    end(7),
  ]).rotation
  rotation.start = { step: 1, action: 0 }
  const original = structuredClone(rotation)
  const migrated = migrateDefenseActionAnchors(rotation)
  expect(migrated.steps[0]).toMatchObject({ before: { action: "start" } })
  expect(migrated.start).toEqual({ step: 1 })
  expect(rotation).toEqual(original)
  expect(migrateDefenseActionAnchors(migrated)).toBe(migrated)
  const exported = exportRotationEntries([{ id: "legacy", rotation, martialArts: ["heavenwill", "skygrasp"] }])
  const imported = mergeImportedRotationEntries([], JSON.parse(exported)).entries[0].rotation
  expect(imported.steps).toEqual(migrated.steps)
  expect(imported.start).toEqual(migrated.start)
  const data = input(migrated.steps)
  data.eventDefinitions.Qi = { action: [{ type: "setQi", time: 0 }] }
  const rows = buildRotationTimeline(data)
  expect(rowsFor(rows, "PerfectDodge")[0].targetQiRatio).toBe(0.4)
})

it("starts a late dodge immediately, but skips attacks that land before its ping gap ends", () => {
  for (const [lead, expected] of [
    [4.9, 4.98],
    [5, 7.9],
  ]) {
    const data = input([cast("Lead"), cast("PerfectDodge"), cast("Follow"), attack(5), attack(8), end(9)])
    data.skills.Lead = { castTime: lead, action: [] }
    const rows = buildRotationTimeline(data)
    expect(rowsFor(rows, "PerfectDodge")[0].startTime).toBeCloseTo(expected)
    expect(rowsFor(rows, "PerfectDodgeSuccess")[0].startTime).toBe(lead === 4.9 ? 5 : 8)
  }
})

it.each([true, false])("checks Addled Mind with Flamelash active = %s", active => {
  const data = input([cast("AddledMind"), attack(0.1), end(3)])
  data.initialBuffs = active ? [{ name: "Flamelash", stack: 1 }] : []
  data.rotation.ping = 0
  Object.assign(data.skills, twinblades)
  const rows = buildRotationTimeline(data)
  expect(incoming(rows)).toEqual([active ? 0 : 200])
  expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(active ? 1 : 0)
})
it("ends the Cyclone Waltz response with the channel", () => {
  const data = input([
    { type: "skill", skill: "CycloneWaltz", duration: 0.35 },
    cast("Follow"),
    attack(0.3),
    attack(0.4),
    end(3),
  ])
  data.rotation.ping = 0
  Object.assign(data.skills, umbrella)
  expect(incoming(buildRotationTimeline(data))).toEqual([0, 200])
})
it.each([1, 2, 3, 4])("blocks damage during each of %i End of Gale dashes without dodge rewards", enemyCount => {
  const data = input([cast("EndOfGale"), ...[0.4, 0.6, 0.8, 1.2, 1.6].map(t => attack(t)), end(4)])
  data.rotation.enemyCount = enemyCount
  data.rotation.ping = 0
  Object.assign(data.skills, fan)
  const rows = buildRotationTimeline(data)
  expect(incoming(rows)).toEqual([0, 200, ...[2, 3, 4].map(n => (enemyCount >= n ? 0 : 200))])
  expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(0)
})

it("starts immunity at the successful staff parry and does not grant a second response", () => {
  const data = input([cast("AscentJianShan"), attack(0.149), attack(0.2), attack(1.8), attack(1.801), end(4)])
  Object.assign(data.skills, staff)
  data.rotation.ping = 0
  const rows = buildRotationTimeline(data)
  expect(incoming(rows)).toEqual([200, 0, 0, 200])
  expect(rowsFor(rows, "AscentParrySuccess")).toHaveLength(1)
  expect(rowsFor(rows, "PerfectDodgeSuccess")).toHaveLength(0)
})
