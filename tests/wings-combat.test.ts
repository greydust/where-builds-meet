import build from "@gamedata/build/silkbind-wings/wings-fully-relayed-min.json"
import dawnsun from "@gamedata/rotation/silkbind-wings/wings-dummy-1-min-dawnsun.json"
import jadebreaker from "@gamedata/rotation/silkbind-wings/wings-dummy-1-min-jadebreaker.json"
import system from "@gamedata/system.json"
import { describe, expect, it } from "vitest"

import {
  innerWayConditionsFor,
  innerWayEffectRulesFor,
  selectableRotationSkillGroups,
  setupConditionsFor,
} from "@/application/characterComposition"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { allSkillDefinitions, effectDefinitions } from "@/application/gameData/skills"
import { buildRotationTimeline, type RotationRecord, type SkillRecord } from "@/calculations/rotationTimeline"
import { martialArtEffectsForRank } from "@/data/martialArtTalents"
import type { BuildSetup } from "@/gear"
import type { WeaponId } from "@/types"

const weapons: WeaponId[] = ["museflowWaistDrum", "willowbendFan"]
function timeline(
  rotation: unknown,
  harmonyTier = "T6",
  skills: Record<string, SkillRecord> = allSkillDefinitions,
  extraInnerWays: BuildSetup["innerWays"] = [],
) {
  const innerWays = build.setup.innerWays
    .map(row => Object.assign({}, row, { tier: row.innerWay === "HarmonySong" ? harmonyTier : row.tier }))
    .concat(extraInnerWays) as BuildSetup["innerWays"]
  const setupEffects = martialArtEffectsForRank(martialArtDefinitions, weapons, 14)
  return buildRotationTimeline({
    rotation: rotation as RotationRecord,
    skills,
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions,
    innerWayConditions: [
      ...innerWayConditionsFor(innerWays, undefined),
      ...setupConditionsFor(setupEffects),
      "Cloudshear4P",
    ],
    innerWayRules: innerWayEffectRulesFor(innerWays, 21),
    setupEffects,
    weapons,
    initialResources: system.initialResources,
    resourceMaximums: system.resourceMaximums,
    cooldownPolicy: "wait",
  })
}
describe("Wings preset combat", () => {
  function atDistance(distance: number, skill: string, setup: string[] = []) {
    const rows = timeline({
      name: "Contact",
      distanceEvaluation: true,
      ping: 0,
      targetType: "SwordTrialDummy",
      start: { step: 1 },
      steps: [
        { type: "event", event: "Move", before: { action: "start" }, distance },
        ...[...setup, skill, "Defense"].map(skill => ({ type: "skill", skill })),
      ],
    })
    return rows.find(row => row.step.skill === skill)!
  }
  it("resolves ribbon contact across separate near and far intervals before the gap closes", () => {
    const hit = (distance: number) => atDistance(distance, "RibbonHeavyComboVC").actions[0]
    expect(hit(7.37).time).toBeCloseTo(0.55843, 4)
    expect(hit(5.95).time).toBeCloseTo(0.57132, 4)
    expect(hit(8.8).type).toBe("damage")
    expect(hit(9.49).type).toBe("inactive")
    expect(hit(10.13).type).toBe("inactive")
  })
  it("limits Serene Breeze to the caster sphere and uses the forward fallback for Crane's Cry", () => {
    expect(atDistance(2.9, "SereneBreeze").actions[0].type).toBe("damage")
    expect(atDistance(9, "SereneBreeze").actions[0].type).toBe("inactive")
    expect(atDistance(9.46, "CranesCry").actionStates[1].combatOrder).toBeDefined()
    const miss = atDistance(12, "CranesCry")
    expect(miss.actionStates[1].combatOrder).toBeUndefined()
    expect(miss.actionStates[2].combatOrder).toBeUndefined()
    expect(atDistance(12, "CranesCry", ["CraneWings"]).actionStates[1].combatOrder).toBeDefined()
  })
  it.each([
    ["T3", 6.5],
    ["T6", 10.5],
  ] as const)("extends Dawnsun Radiant Drum at %s", (tier, expiresAt) => {
    const rows = timeline(
      {
        name: "Dawnsun extension",
        ping: 0,
        start: { step: 0 },
        steps: [
          { type: "skill", skill: "VerdantGust" },
          { type: "skill", skill: "RippleDawnsun" },
          { type: "skill", skill: "Observe" },
        ],
      },
      tier,
      { ...allSkillDefinitions, Observe: { castTime: 0, action: [] } },
    )
    const special = rows.find(row => row.step.skill === "RippleDawnsun")!
    const observed = rows.find(row => row.step.skill === "Observe")!
    expect(observed.buffs.get("RadiantDrum")!.expiresAt! - special.startTime).toBeCloseTo(expiresAt)
  })
  it.each([
    ["T0", 1, 0],
    ["T0", 2, 0],
    ["T0", 3, 1],
    ["T4", 1, 0],
    ["T4", 2, 1],
    ["T4", 3, 2],
  ] as const)("applies Cuncao %s with %s enemies and expires its stacks", (tier, enemyCount, perHit) => {
    const rows = timeline(
      {
        name: "Cuncao stacks",
        enemyCount,
        ping: 0,
        start: { step: 0 },
        steps: [
          { type: "skill", skill: "VerdantGust" },
          { type: "skill", skill: "Observe" },
          ...Array.from({ length: 6 }, () => [
            { type: "skill", skill: "RhythmOfAccord" },
            { type: "skill", skill: "Observe" },
          ]).flat(),
          { type: "event", event: "Delay", duration: 8.1 },
          { type: "skill", skill: "Observe" },
        ],
      },
      "T6",
      { ...allSkillDefinitions, Observe: { castTime: 0, action: [] } },
      [{ innerWay: "BladesWill", tier }],
    )
    const observations = rows.filter(row => row.step.skill === "Observe")
    expect(observations[0].debuffs.has("Cuncao")).toBe(false)
    for (let i = 1; i <= 6; i++) expect(observations[i].debuffs.get("Cuncao")?.stack ?? 0).toBe(Math.min(i * perHit, 5))
    expect(observations.at(-1)!.debuffs.has("Cuncao")).toBe(false)
  })
  it.each([1, 2, 3, 4, 5])(
    "uses enemy count %s for Perception dash timing without adding other-target damage",
    enemyCount => {
      const rows = timeline({
        name: "Perception targets",
        enemyCount,
        ping: 0,
        start: { step: 0 },
        steps: [
          { type: "skill", skill: "EndOfGale" },
          { type: "skill", skill: "CraneWings" },
        ],
      })
      const perception = rows.find(row => row.step.skill === "EndOfGale")!
      const hits = perception.actions.filter(
        (action, index) => action.type === "damage" && perception.actionStates[index]?.combatOrder !== undefined,
      )
      const extra = (Math.min(enemyCount, 4) - 1) * 0.4
      expect(hits).toHaveLength(2)
      expect(Number(hits[0].time)).toBeCloseTo(0.3 + 0.17733333333333334, 9)
      expect(Number(hits[1].time)).toBeCloseTo(0.7 + 1.0145454545454546 + extra, 9)
      expect(rows.find(row => row.step.skill === "CraneWings")!.startTime - perception.startTime).toBeCloseTo(
        0.7 + 1.1209090909090909 + extra,
        9,
      )
    },
  )
  it("connects enhanced Fan Q to one-dash Perception on its second callback", () => {
    const rows = timeline({
      name: "Fan perception clock",
      ping: 0,
      start: { step: 0 },
      steps: [
        { type: "skill", skill: "BoundlessBloom" },
        { type: "skill", skill: "EndOfGale" },
        { type: "skill", skill: "CraneWings" },
      ],
    })
    const fan = rows.find(row => row.step.skill === "BoundlessBloom")!
    const perception = rows.find(row => row.step.skill === "EndOfGale")!
    expect(
      fan.actions
        .filter((action, index) => action.type === "damage" && fan.actionStates[index]?.combatOrder !== undefined)
        .map(action => action.time),
    ).toEqual([0.5, 1])
    expect(perception.startTime - fan.startTime).toBeCloseTo(1)
    const hits = perception.actions
      .filter((action, index) => action.type === "damage" && perception.actionStates[index]?.combatOrder !== undefined)
      .map(action => perception.startTime - fan.startTime + Number(action.time))
    expect(hits[0]).toBeCloseTo(1.477333333, 8)
    expect(hits[1]).toBeCloseTo(2.714545455, 8)
    expect(rows.find(row => row.step.skill === "CraneWings")!.startTime - fan.startTime).toBeCloseTo(2.820909091, 8)
  })
  it("connects charged light to VC after pre-charge and release", () => {
    const rows = timeline({
      name: "Charged light clock",
      ping: 0,
      start: { step: 0 },
      steps: [
        { type: "skill", skill: "RibbonLightChargedVC" },
        { type: "skill", skill: "CraneWings" },
      ],
    })
    const combo = rows.find(row => row.step.skill === "RibbonLightChargedVC")!
    const vcHit = combo.actions.find(action => action.type === "damage" && Number(action.time) > 0)!
    expect(Number(vcHit.time)).toBeCloseTo(0.2 + 1.833 + 0.5971428571428572)
    expect(rows.find(row => row.step.skill === "CraneWings")!.startTime - combo.startTime).toBeCloseTo(
      0.2 + 1.833 + 1.1785714285714286,
    )
  })
  it("lands Dawnsun hits and releases the next skill on the nominal perfect-input clock", () => {
    const rows = timeline({
      name: "Dawnsun clock",
      ping: 0,
      start: { step: 0, action: 3 },
      steps: [
        { type: "skill", skill: "RippleDawnsun" },
        { type: "skill", skill: "CraneWings" },
      ],
    })
    const special = rows.find(row => row.step.skill === "RippleDawnsun")!
    const hits = Object.entries(special.actionStates)
      .filter(([index, state]) => special.actions[Number(index)].type === "damage" && state.combatOrder !== undefined)
      .map(([index]) => Number(special.actions[Number(index)].time))
    expect(hits).toEqual([0.982, 2.963, 5.165])
    expect(rows.find(row => row.step.skill === "CraneWings")!.startTime - special.startTime).toBeCloseTo(5.92)
    expect(rows[0].battleStartTime! - special.startTime).toBeCloseTo(0.982)
  })
  it.each(["T3", "T6"])("lands Jadebreaker waves on the nominal perfect-input clock at Harmony %s", tier => {
    const rows = timeline(
      {
        name: "Jadebreaker clock",
        ping: 0,
        start: { step: 1, action: 3 },
        steps: [
          { type: "skill", skill: "VerdantGust" },
          { type: "skill", skill: "RippleJadebreaker" },
          { type: "skill", skill: "CraneWings" },
        ],
      },
      tier,
    )
    const special = rows.find(row => row.step.skill === "RippleJadebreaker")!
    const hits = rows
      .filter(row => row.step.skill === "RippleJadebreaker" || row.step.skill === "JadebreakerEnhanced")
      .flatMap(row =>
        Object.entries(row.actionStates)
          .filter(([index, state]) => row.actions[Number(index)].type === "damage" && state.combatOrder !== undefined)
          .map(([index]) => row.startTime - special.startTime + Number(row.actions[Number(index)].time)),
      )
    const expected = tier === "T6" ? [0.982, 3.033, 4.089, 5.235, 5.435] : [0.982, 3.033, 4.089, 5.235]
    expect(hits).toHaveLength(expected.length)
    hits.forEach((time, index) => expect(time).toBeCloseTo(expected[index]))
    expect(rows.find(row => row.step.skill === "CraneWings")!.startTime - special.startTime).toBeCloseTo(5.852)
    expect(rows[0].battleStartTime! - special.startTime).toBeCloseTo(0.982)
  })
  it.each([0, 40])("combines heavy attacks and VC with the earlier Pre-VC interruption at %sms ping", ping => {
    const run = (ids: string[]) =>
      timeline({ name: "Wings combo", ping, start: { step: 0 }, steps: ids.map(skill => ({ type: "skill", skill })) })
    const separate = run(["RibbonHeavy1", "RibbonHeavy2", "RibbonHeavy3", "RhythmOfAccord", "CraneWings"])
    const combined = run(["RibbonHeavyComboVC", "CraneWings"])
    const end = (rows: ReturnType<typeof run>) => rows.find(row => row.step.skill === "CraneWings")!
    expect(end(separate).startTime - end(combined).startTime).toBeCloseTo(0.25)
    expect(end(combined).resources.NobleWill).toBe(end(separate).resources.NobleWill)
    const damage = (rows: ReturnType<typeof run>) =>
      rows
        .filter(row => row.step.skill !== "CraneWings")
        .flatMap(row =>
          row.actions.filter(action => action.type === "damage").map(({ time: _time, ...action }) => action),
        )
    expect(damage(combined)).toEqual(damage(separate))
  })
  it("offers the two ready-to-use combos while hiding their attack components", () => {
    const ids = selectableRotationSkillGroups(["museflowWaistDrum", "willowbendFan"]).flatMap(group => group.skillIds)
    expect(ids).toEqual(expect.arrayContaining(["RibbonLightChargedVC", "RibbonHeavyComboVC"]))
    for (const id of ["RibbonHeavy1", "RibbonHeavy2", "RibbonHeavy3", "RibbonHeavy3PreVC", "RibbonLightCharged"])
      expect(ids).not.toContain(id)
  })
  it("advances the heavy/light combo by imported cancel times and restores 雅意 on the light hit", () => {
    const rows = timeline(
      {
        name: "Wings timed combo",
        ping: 0,
        start: { step: 0 },
        steps: [
          { type: "skill", skill: "Spend" },
          { type: "skill", skill: "RibbonHeavy1" },
          { type: "skill", skill: "RibbonHeavy2" },
          { type: "skill", skill: "RibbonHeavy3" },
          { type: "skill", skill: "RhythmOfAccord" },
          { type: "skill", skill: "Observe" },
        ],
      },
      "T6",
      {
        ...allSkillDefinitions,
        Spend: { castTime: 0, action: [{ type: "consumeResource", value: "NobleWill", amount: "all", time: 0 }] },
        Observe: { castTime: 0, action: [] },
      },
    )
    const observed = rows.find(row => row.step.skill === "Observe")!
    expect(observed.startTime).toBeCloseTo(
      0.6941666666666667 + 0.4615384615384615 + 0.8333333333333334 + 1.1785714285714286,
    )
    expect(observed.resources.NobleWill).toBe(20)
    const light = rows.find(row => row.step.skill === "RhythmOfAccord")!
    const hit = Object.entries(light.actionStates).find(
      ([index, state]) => light.actions[Number(index)].type === "damage" && state.combatOrder !== undefined,
    )!
    expect(Number(light.actions[Number(hit[0])].time)).toBeCloseTo(0.5971428571428572)
    expect(hit[1].resources.NobleWill).toBe(0)
  })
  it("does not refresh Cloudshear when Radiant Drum expires into Tailwind", () => {
    const rows = timeline(
      {
        name: "Expiry Tailwind",
        ping: 0,
        start: { step: 0 },
        steps: [
          { type: "skill", skill: "VerdantGust" },
          { type: "skill", skill: "RippleJadebreaker" },
          { type: "event", event: "Delay", duration: 10 },
          { type: "skill", skill: "Observe" },
        ],
      },
      "T6",
      { ...allSkillDefinitions, Observe: { castTime: 0, action: [] } },
    )
    const observed = rows.find(row => row.step.skill === "Observe")!
    expect(observed.buffs.has("RadiantDrum")).toBe(false)
    expect(observed.buffs.has("Tailwind")).toBe(true)
    expect(observed.buffs.has("Cloudshear")).toBe(false)
  })
  it.each([jadebreaker, dawnsun])("refreshes Cloudshear on each Fan Q in $name", rotation => {
    const rows = timeline(rotation)
    const fans = rows.filter(
      row => row.kind === "rotation" && (row.step.skill === "BoundlessBloom" || row.step.skill === "VerdantGust"),
    )
    expect(fans.length).toBeGreaterThan(0)
    for (const fan of fans) {
      const next = rows.find(row => row.kind === "rotation" && row.step.skill && row.startTime > fan.startTime)
      // A finishing Bloom has no following skill. Its last hit occurs after the refresh.
      const observed = next ?? fan.actionStates[fan.actions.findLastIndex(action => action.type === "damage")]
      expect(observed.buffs.get("Cloudshear")!.expiresAt).toBeCloseTo(fan.startTime + 15)
    }
  })
  it("caps repeated Cloudshear applications at one stack and expires 15 seconds after refresh", () => {
    const rows = timeline(
      {
        name: "Cloudshear refresh",
        ping: 0,
        start: { step: 0, action: 0 },
        steps: [
          { type: "skill", skill: "VerdantGust" },
          { type: "event", event: "Delay", duration: 1 },
          { type: "skill", skill: "VerdantGust" },
          { type: "event", event: "Delay", duration: 14.9 },
          { type: "skill", skill: "Observe" },
          { type: "event", event: "Delay", duration: 0.2 },
          { type: "skill", skill: "Observe" },
        ],
      },
      "T6",
      {
        ...allSkillDefinitions,
        VerdantGust: { ...allSkillDefinitions.VerdantGust, cooldown: 0, castTime: 0 },
        Observe: { castTime: 0, action: [] },
      },
    )
    const observations = rows.filter(row => row.step.skill === "Observe")
    expect(observations).toHaveLength(2)
    const active = observations[0].buffs.get("Cloudshear")!
    expect(active.stack).toBe(1)
    expect(active.expiresAt! - observations[0].startTime).toBeCloseTo(0.1)
    expect(observations[1].buffs.has("Cloudshear")).toBe(false)
  })
  it.each([jadebreaker, dawnsun])(
    "starts combat on the first opening hit and carries refreshed Driftbreeze into Drum Special",
    rotation => {
      const rows = timeline(rotation)
      const fan = rows.find(
        row => row.kind === "rotation" && (row.step.skill === "BoundlessBloom" || row.step.skill === "VerdantGust"),
      )!
      const perception = rows.find(row => row.kind === "rotation" && row.step.skill === "EndOfGale")!
      const special = rows.find(row => row.kind === "rotation" && row.step.skill?.startsWith("Ripple"))!
      const openingCast = rows.find(
        row =>
          row.kind === "rotation" &&
          row.step.skill !== "NorthwindSweep" &&
          row.actions.some(action => action.type === "damage"),
      )!
      const firstHit = openingCast.actions.find(action => action.type === "damage")!
      expect(fan.startTime).toBeLessThan(perception.startTime)
      expect(perception.buffs.has("Tailwind")).toBe(true)
      expect(rows[0].battleStartTime).toBe(openingCast.startTime + Number(firstHit.time))
      expect(openingCast.startTime).toBeLessThanOrEqual(fan.startTime)
      const afterGale = rows.find(
        row => row.kind === "rotation" && row.step.skill && row.startTime > perception.startTime,
      )!
      expect(afterGale.distance).toBeCloseTo(perception.distance + 1.5, 8)
      expect(special.buffs.get("FlowingWind")!.expiresAt).toBeCloseTo(
        perception.startTime + Number(perception.actions.find(action => action.type === "damage")!.time) + 20,
      )
      expect(fan.buffs.has("FlowingWind")).toBe(fan.step.skill === "BoundlessBloom")
    },
  )
  it("adds the second enhanced Jadebreaker beat only at Harmony T6", () => {
    const beats = (tier: string) =>
      timeline(
        {
          ...jadebreaker,
          steps: jadebreaker.steps.slice(
            0,
            jadebreaker.steps.findIndex(step => step.skill === "RippleJadebreaker") + 1,
          ),
        },
        tier,
      )
        .filter(row => row.step.skill === "JadebreakerEnhanced")
        .flatMap(row =>
          Object.keys(row.actionStates)
            .filter(index => row.actionStates[Number(index)].combatOrder !== undefined)
            .map(index => row.actions[Number(index)])
            .filter(action => action.type === "damage"),
        )
    expect(beats("T3")).toHaveLength(1)
    expect(beats("T6")).toHaveLength(2)
  })
})
