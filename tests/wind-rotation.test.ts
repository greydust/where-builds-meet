import assert from "node:assert/strict"

import windBuffs from "@gamedata/buff/bamboocut-wind.json"
import rotation from "@gamedata/rotation/bamboocut-wind/wind-dummy-1-min-infinite-vitality.json"
import { describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import { emptyStats } from "@/data/statDefinitions"
import { skillCastDefinitions } from "@/skillInterrupts"

import { presetChanged } from "./helpers/changedPresets"
import { dpsSnapshotEnvironment } from "./helpers/dps-snapshot-fixtures"
import { rowCasting } from "./helpers/timelineRows"

function bundleFor(full = false) {
  const preset = structuredClone(rotation) as RotationRecord
  if (full) preset.steps = preset.steps.filter(step => step.type !== "event" || step.event !== "BattleEnd")
  const bundle = buildPresetRotationBundle(
    {
      ...dpsSnapshotEnvironment,
      pathId: "bamboocutWind",
      martialArts: ["infernalTwinblades", "mortalRopeDart"],
      rotation: preset,
      skillOverrides: {},
      previewId: null,
    },
    "wind-fully-relayed-min",
  )
  if (!bundle) throw new Error("Missing Wind production bundle")
  return bundle
}

describe("Wind dummy preset", () => {
  it("omits the passive from other paths' calculation setup", () => {
    const wind = bundleFor()
    const kite = buildPresetRotationBundle(
      {
        ...dpsSnapshotEnvironment,
        pathId: "bamboocutKite",
        martialArts: ["heavenwill", "skygrasp"],
        rotation: { name: "Equipment scope", steps: [] },
        skillOverrides: {},
        previewId: null,
      },
      "kite-fully-relayed-min",
    )!
    const passive = windBuffs.InfernalLightAttackPveBonus.effect[0]
    expect(wind.timeline.setupEffects).toContain(passive)
    expect(kite.timeline.setupEffects).not.toContain(passive)
  })
  it("applies the persistent PvE bonus only to Infernal Light Attack damage", () => {
    const bundle = bundleFor()
    bundle.enemy = { ...bundle.enemy, defense: 0, physicalResistance: 0, judgementResistance: 0 }
    const passive = windBuffs.InfernalLightAttackPveBonus.effect[0]
    const productionRules = bundle.timeline.setupEffects!.filter(rule => rule === passive)
    const skills = skillCastDefinitions(bundle.timeline.skills)
    const ids = ["InfernalLight1", "InfernalFlamelashLight1", "InfernalFlamelashLight5", "AddledMind", "Rodent"]
    bundle.stats = { ...emptyStats, minPhys: 100, maxPhys: 100, precision: 1 }
    bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
    delete bundle.rawStats
    delete bundle.baseStats
    bundle.startAnchor = { rowId: "rotation-0" }
    bundle.timeline = {
      ...bundle.timeline,
      initialBuffs: [],
      initialDebuffs: [],
      innerWayRules: [],
      innerWayConditions: [],
      setupEffects: [...productionRules, { effect: { hpDMGBonus: 0.2 } }],
      rotation: {
        name: "Persistent Light Attack bonus",
        ping: 0,
        steps: [...ids, "OtherLight"].map(skill => ({ type: "skill" as const, skill })),
      },
      skills: Object.fromEntries(
        [...ids, "OtherLight"].map(id => [
          id,
          {
            castTime: 1,
            tags: id === "OtherLight" ? ["MartialArts", "MortalRopeDart", "Light"] : skills[id].tags,
            action: [{ type: "damage", time: 0, phyCoef: 1 }],
          },
        ]),
      ),
    }
    const boosted = calculateRotationBaseline(bundle)
    bundle.timeline.setupEffects = [{ effect: { hpDMGBonus: 0.2 } }]
    const control = calculateRotationBaseline(bundle)
    for (let index = 0; index < 6; index++) {
      const key = `rotation-${index}:0`
      expect(boosted.actionBreakdowns[key].total / control.actionBreakdowns[key].total).toBeCloseTo(
        index < 3 ? 1.3 / 1.2 : 1,
      )
    }
  })

  it("anchors combat to Dragon's Breath damage and preserves the authored sequence with a 60-second cutoff", () => {
    const bundle = bundleFor()
    const result = calculateRotationBaseline(bundle)
    const full = calculateRotationBaseline(bundleFor(true))
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const fullCasts = full.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const opener = rowCasting(casts, "DragonsBreath1")!
    const fightStart = result.anchorTime
    expect(opener.startTime + Number(opener.actions.find(action => action.type === "damage")!.time)).toBeCloseTo(
      fightStart,
      9,
    )
    expect(result.duration).toBeCloseTo(60)
    expect(Math.min(...result.baseline.map(entry => entry.timelineTime!))).toBeCloseTo(fightStart)
    expect(result.baseline.every(entry => entry.timelineTime! <= fightStart + 60)).toBe(true)
    for (const row of fullCasts.filter(row => row.step.skill === "BladeboundThreadCancel")) {
      const next = fullCasts[fullCasts.indexOf(row) + 1]
      expect(next.step.skill).toBe("Deflect")
      expect(next.startTime).toBeCloseTo(row.startTime + row.effectiveCastTime + rotation.ping / 1000)
    }
    for (const row of fullCasts.filter(row => ["InfernalLight2", "InfernalLight3"].includes(row.step.skill ?? ""))) {
      const previous = fullCasts[fullCasts.indexOf(row) - 1]
      const previousSkill = row.step.skill === "InfernalLight2" ? "InfernalLight1" : "InfernalLight2"
      expect(previous.step.skill).toBe(previousSkill)
      expect(row.startTime).toBeCloseTo(previous.startTime + previous.effectiveCastTime)
    }
    const activations = fullCasts.filter(row => row.step.skill === "Flamelash")
    expect(activations).toHaveLength(4)
    const rodentCancels = fullCasts.filter(
      row => row.step.type === "skill" && row.step.interruptAt === 0 && row.skill?.tags?.includes("Light"),
    )
    expect(rodentCancels.length).toBeGreaterThan(0)
    for (const row of rodentCancels) {
      expect(row.effectiveCastTime).toBe(0)
      const next = fullCasts[fullCasts.indexOf(row) + 1]
      expect(next.startTime - row.startTime + 1e-9).toBeGreaterThanOrEqual(rotation.ping / 1000)
      expect(
        full.timeline.filter(
          trigger =>
            trigger.startTime === row.startTime &&
            trigger.step.skill === "Rodent" &&
            trigger.sourceRowId ===
              (row.buffs.get("EnhancedRodentRampage") ?? row.buffs.get("RodentRampage"))?.sourceRowId,
        ),
      ).toHaveLength(1)
      assert.equal(
        row.actions.some(action => action.type === "damage"),
        false,
      )
    }
    // Flamelash may expire during a cast, but must be active when that cast starts.
    for (const row of casts.filter(
      row =>
        row.step.skill?.startsWith("InfernalFlamelashLight") && row.actions.some(action => action.type === "damage"),
    )) {
      expect(row.buffs.has("Flamelash")).toBe(true)
    }
    const finisher = casts.at(-1)!
    expect(finisher.step.skill).toBe("BurstingNine2Shots7Hits")
    expect(finisher.distance).toBeCloseTo(1, 6)
    const landed = finisher.actions.flatMap((action, index) =>
      action.type === "damage" && result.actionBreakdowns[finisher.id + ":" + index]?.total > 0
        ? [Number(action.time)]
        : [],
    )
    expect(landed).toHaveLength(14)
    expect(new Set(landed).size).toBe(2)
    expect(landed.filter(time => time === landed[0])).toHaveLength(7)
    expect(fullCasts.length).toBe(bundle.timeline.rotation.steps.filter(step => step.type === "skill").length)
    expect(casts.map(row => row.id)).toEqual(
      fullCasts.filter(row => row.startTime < fightStart + 60).map(row => row.id),
    )
    expect(result.metrics.totalDamage).toBeGreaterThan(0)
    expect(Number.isFinite(result.metrics.dps)).toBe(true)
  })

  it("dodges the Lantern splash before the first dummy hit, six later attacks and triggers three Soul dodges", () => {
    const bundle = bundleFor()
    const { timeline } = calculateRotationBaseline(bundle)
    const casts = timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    expect(casts.every(row => !row.skipped && !row.invalidCombo)).toBe(true)
    for (const row of casts.filter(row => row.step.skill === "Flamelash")) {
      expect(row.resources.Hellfire).toBe(80)
      expect(row.buffs.has("Flamelash")).toBe(false)
    }
    const souls = casts.filter(row => row.step.skill === "GreedBaneSoul")
    expect(souls).toHaveLength(3)
    const successes = timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")
    expect(successes).toHaveLength(10)
    for (const soul of souls)
      expect(successes.some(row => Math.abs(row.startTime - soul.startTime - 0.002) < 1e-8)).toBe(true)
    const activations = timeline.filter(row => row.step.skill === "BreakingPointT6Dodge")
    expect(activations.map(row => row.startTime)).toEqual([0, 3, 7, 8].map(index => successes[index].startTime))
    const breaths = casts.filter(row => row.step.skill === "DragonsBreath1")
    expect(breaths).toHaveLength(6)
    const drinks = casts.filter(row => row.step.skill === "DrunkenPoetDrinkCancel")
    expect(drinks).toHaveLength(2)
    for (const drink of drinks) {
      expect(drink.buffs.has("Intoxicated")).toBe(false)
      expect(casts[casts.indexOf(drink) + 1].step.skill).toBe("Deflect")
    }
    for (const breath of breaths) {
      expect(breath.buffs.has("Intoxicated")).toBe(true)
      expect(casts[casts.indexOf(breath) + 1].step.skill).toBe("Defense")
    }
    const dodges = casts.filter(row => row.step.skill === "Dodge")
    expect(dodges).toHaveLength(7)
    const splash = timeline
      .filter(row => row.step.skill === "LanternVolley")
      .flatMap(row =>
        row.actions.filter(action => action.type === "damage").map(action => row.startTime + Number(action.time)),
      )
      .find(time => time > dodges[0].startTime)
    assert(splash)
    const firstAttack = timeline.find(row => row.step.event === "TakeDamage")
    assert(firstAttack)
    expect(splash).toBeLessThan(firstAttack.startTime)
    for (const dodge of dodges) {
      const hit = timeline.find(row => row.step.event === "TakeDamage" && row.startTime >= dodge.startTime)
      assert(hit)
      const lead = hit.startTime - dodge.startTime
      expect(lead).toBeGreaterThan(0.03)
      const contact = dodge === dodges[0] ? splash : hit.startTime
      expect(successes.some(row => Math.abs(row.startTime - contact) < 1e-8)).toBe(true)
    }
    expect(casts.some(row => row.step.skill === "UseMedicine" || row.step.skill === "PerfectDodge")).toBe(false)
    const states = timeline.flatMap(row => Object.values(row.actionStates))
    expect(states.some(state => state.resources.Vitality < 0)).toBe(true)
  })

  it.skipIf(!presetChanged("bamboocut-wind", "wind-dummy-1-min-infinite-vitality"))(
    "depletes Qi and resumes the ramp after recovery",
    () => {
      const { timeline, anchorTime: fightStart } = calculateRotationBaseline(bundleFor())
      const qiRows = timeline.filter(row => row.step.type === "event" && row.step.event === "Qi")
      expect(qiRows).toHaveLength(10)
      const breakTime = qiRows[4].startTime - fightStart
      expect(breakTime).toBeGreaterThan(0)
      expect(breakTime).toBeLessThan(60)
      const recoveryTime = breakTime + 10
      const ramp = [0.9999, 0.5999, 0.3999, 0.2999, 0]
      const ratios = [...ramp, ...ramp]
      expect(qiRows.slice(1).every((row, index) => row.startTime > qiRows[index].startTime)).toBe(true)
      qiRows.forEach((row, index) => {
        const actionIndex = row.actions.findIndex(action => action.type === "setQi")
        expect(row.actionStates[actionIndex + 1].targetQiRatio).toBe(ratios[index])
      })
      const afterRecovery = timeline
        .flatMap(row =>
          row.actions.map((action, index) => ({
            time: row.startTime + Number(action.time ?? 0) - fightStart,
            state: row.actionStates[index],
          })),
        )
        .filter(entry => entry.time > recoveryTime + 0.01 && entry.time < qiRows[5].startTime - fightStart - 0.0001)
      expect(afterRecovery.length).toBeGreaterThan(0)
      expect(afterRecovery.every(entry => entry.state.targetQiRatio === 1)).toBe(true)
    },
  )
  it("applies base Flamelash bonuses at cast start and removes them on Hellfire depletion", () => {
    const bundle = bundleFor()
    bundle.stats = { ...emptyStats, minPhys: 100, maxPhys: 100, precision: 1, critDmgBonus: 0.5 }
    bundle.derivedStats = calculateDerivedStats(bundle.stats, 0)
    delete bundle.rawStats
    delete bundle.baseStats
    bundle.enemy = { ...bundle.enemy, defense: 0, physicalResistance: 0, judgementResistance: 0 }
    bundle.startAnchor = { rowId: "rotation-0" }
    bundle.timeline = {
      ...bundle.timeline,
      initialResources: { Hellfire: 80 },
      setupEffects: [],
      innerWayRules: [],
      innerWayConditions: [],
      rotation: {
        name: "Flamelash lifecycle",
        ping: 0,
        steps: [
          { type: "skill", skill: "Observe" },
          { type: "event", event: "Delay", duration: 0.2 },
          { type: "skill", skill: "Flamelash" },
          { type: "event", event: "Delay", duration: 5 },
        ],
      },
      skills: {
        ...bundle.timeline.skills,
        Observe: { castTime: 0, ignorePing: true, action: [{ type: "trigger", value: "Observation", time: 0 }] },
        Observation: {
          castTime: 0,
          tags: ["Triggered"],
          action: [0.199, 0.201, 5.611, 5.613].map(time => ({ type: "damage", phyCoef: 1, time })),
        },
      },
    }
    const result = calculateRotationBaseline(bundle)
    const row = result.timeline.find(row => row.step.type === "skill" && row.step.skill === "Observation")
    assert(row, "The wind probe must schedule its Observation skill.")
    const damage = [0, 1, 2, 3].map(index => result.actionBreakdowns[`${row?.id ?? ""}:${index}`])
    const criticalRateOf = (index: number) => damage[index]?.outcomeRates?.critical
    expect([0, 1, 2, 3].map(criticalRateOf)).toEqual([0, 0.1, 0.1, 0])
    expect(damage[1].total / damage[0].total).toBeCloseTo(1.07)
    expect(damage[2].total).toBeCloseTo(damage[1].total)
    expect(damage[3].total).toBeCloseTo(damage[0].total)
  })
})
