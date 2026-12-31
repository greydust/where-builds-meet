import assert from "node:assert/strict"

import rotation from "@gamedata/rotation/bamboocut-wind/wind-dummy-1-min-iv-no-dodge.json"
import { describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import type { RotationRecord, TimelineRow, TrackedEffect } from "@/calculations/rotationTimeline"

import { dpsSnapshotEnvironment } from "./helpers/dps-snapshot-fixtures"

function simulate(breakthrough: string, full = false) {
  const preset = structuredClone(rotation) as RotationRecord
  if (full) preset.steps = preset.steps.filter(step => step.type !== "event" || step.event !== "BattleEnd")
  const bundle = buildPresetRotationBundle(
    {
      ...dpsSnapshotEnvironment,
      breakthrough,
      pathId: "bamboocutWind",
      martialArts: ["infernalTwinblades", "mortalRopeDart"],
      rotation: preset,
      skillOverrides: {},
      previewId: null,
    },
    "wind-fully-relayed-min",
  )!
  return calculateRotationBaseline(bundle)
}

function appliedEffect(row: TimelineRow, names: string[]): TrackedEffect {
  const effects = Object.values(row.actionStates).flatMap(state => Array.from(state.buffs.values()))
  const effect = effects.find(effect => names.includes(effect.name) && effect.sourceRowId === row.id)
  assert(effect, `Missing applied effect on ${row.step.skill}`)
  return effect!
}

describe.each(["17", "19"])("Wind no-dodge preset at breakthrough %s", breakthrough => {
  it("triggers Perfect Dodge only through Soul while the dummy is idle", () => {
    const result = simulate(breakthrough)
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    expect(result.duration).toBeCloseTo(60)
    const full = simulate(breakthrough, true)
    const cutoff = full.timeline[0].battleStartTime! + 60
    expect(
      full.timeline
        .filter(row => row.kind === "rotation" && row.step.type === "skill")
        .every(row => row.startTime < cutoff),
    ).toBe(true)
    expect(result.metrics.dps).toBeGreaterThan(0)
    expect(casts.every(row => !row.skipped)).toBe(true)
    const { timeline } = result
    expect(
      casts.every(row => !row.invalidCombo && !row.skill?.tags?.includes("Dodge") && row.step.skill !== "PerfectDodge"),
    ).toBe(true)
    expect(timeline.some(row => row.step.event === "TakeDamage")).toBe(false)
    const breaths = casts.filter(row => row.step.skill === "DragonsBreath1")
    expect(breaths).toHaveLength(5)
    const drinks = casts.filter(row => row.step.skill === "DrunkenPoetDrinkCancel")
    expect(drinks).toHaveLength(2)
    for (const drink of drinks) {
      expect(drink.buffs.has("Intoxicated")).toBe(false)
      expect(casts[casts.indexOf(drink) + 1].step.skill).toBe(drink === drinks[0] ? "Deflect" : "Defense")
    }
    const opener = breaths[0]
    expect(opener.startTime + Number(opener.actions.find(action => action.type === "damage")!.time)).toBeCloseTo(
      result.anchorTime,
      9,
    )
    for (const breath of breaths) {
      expect(breath.buffs.has("Intoxicated")).toBe(true)
      expect(casts[casts.indexOf(breath) + 1].step.skill).toBe("Defense")
    }
    const souls = casts.filter(row => row.step.skill === "GreedBaneSoul")
    expect(souls).toHaveLength(5)
    const successes = timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")
    expect(successes).toHaveLength(souls.length)
    for (const soul of souls)
      expect(successes.some(row => Math.abs(row.startTime - soul.startTime - 0.002) < 1e-8)).toBe(true)
    const activations = timeline.filter(row => row.step.skill === "BreakingPointT6Dodge")
    expect(activations.map(row => row.startTime)).toEqual([0, 1, 3, 4].map(index => successes[index].startTime))
    for (const sword of casts.filter(row => row.step.skill === "WorldToSword")) {
      const previous = casts[casts.indexOf(sword) - 1]
      const hit = previous.actions.findLast(action => action.type === "damage")
      assert(hit)
      expect(previous.effectiveCastTime).toBeCloseTo(Number(hit.time), 9)
      expect(sword.startTime).toBeCloseTo(previous.startTime + previous.effectiveCastTime, 9)
    }
    const flutes = casts.filter(row => row.step.skill === "FluteOfTheTidesCancel")
    expect(flutes).toHaveLength(3)
    const lastGreed = casts.findLast(row => row.step.skill === "CalamitysGreed")!
    expect(lastGreed.distance).toBeLessThan(3)
    for (const [index, flute] of flutes.slice(1).entries()) {
      expect(flute.startTime - flutes[index].startTime).toBeGreaterThanOrEqual(flutes[index].skill!.cooldown!)
    }
    expect(result.timeline.some(row => row.step.skill === "UseMedicine")).toBe(false)
    for (const row of casts.filter(row => row.step.skill === "Flamelash")) {
      expect(row.resources.Hellfire).toBe(80)
      expect(row.buffs.has("Flamelash")).toBe(false)
    }
    for (const row of casts.filter(row => row.step.skill?.startsWith("InfernalFlamelashLight")))
      expect(row.buffs.has("Flamelash")).toBe(true)
  })

  it("lands the last FA5 and both volleys before Battle End", () => {
    const result = simulate(breakthrough)
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const fa5 = casts.findLast(row => row.step.skill === "InfernalFlamelashLight5" && row.step.interruptAt === 1.023)!
    const volley = casts.at(-1)!
    expect(fa5.effectiveCastTime).toBeCloseTo(1.023)
    expect(volley.step.skill).toBe("BurstingNine2Shots7Hits")
    expect(volley.distance).toBeCloseTo(1, 6)
    const landed = (row: TimelineRow) =>
      row.actions.flatMap((action, index) =>
        action.type === "damage" && result.actionBreakdowns[row.id + ":" + index]?.total > 0
          ? [row.startTime + Number(action.time)]
          : [],
      )
    const blades = landed(fa5)
    expect(blades).toHaveLength(5)
    expect(volley.startTime).toBeGreaterThan(blades.at(-1)!)
    const bonus = result.timeline.filter(row => row.sourceRowId === fa5.id && row.step.skill === "Rodent")
    expect(bonus.flatMap(landed)).toHaveLength(2)
    const arrows = landed(volley)
    expect(arrows).toHaveLength(14)
    expect(new Set(arrows).size).toBe(2)
    expect(arrows.filter(time => time === arrows[0])).toHaveLength(7)
    expect(arrows[13]).toBeLessThan(result.anchorTime + 60)
  })

  it("launches a Rodent on each light and renews Rampage across light chains", () => {
    const { timeline, metrics } = simulate(breakthrough)
    const rodent = metrics.breakdown.skills.find(skill => skill.id === "Rodent")
    assert(rodent)
    const recorded = timeline
      .filter(row => row.step.skill === "RodentHuntDamage")
      .flatMap(row => row.actions)
      .reduce((sum, action) => sum + Number(action.replaySourceDamage ?? 0), 0)
    expect(recorded).toBeCloseTo(rodent.damage, 6)
    const casts = timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const lights = casts.filter(row => row.skill?.tags?.includes("Light"))
    expect(lights.length).toBeGreaterThan(50)
    for (const row of lights) {
      assert(row.buffs.has("RodentRampage") || row.buffs.has("EnhancedRodentRampage"), "Missing Rampage on " + row.id)
      const launches = timeline.filter(
        trigger => trigger.step.skill === "Rodent" && Math.abs(trigger.startTime - row.startTime) < 1e-9,
      )
      // FA5 bonuses from the previous cast may land on the same input.
      const rampage = row.buffs.get("EnhancedRodentRampage") ?? row.buffs.get("RodentRampage")
      const coordinated = launches.filter(launch => launch.sourceRowId === rampage?.sourceRowId)
      assert(coordinated.length > 0, row.id)
      if (row.step.type === "skill" && row.step.interruptAt === 0) {
        assert.equal(coordinated.length, 1)
        const next = casts[casts.indexOf(row) + 1]
        assert(
          [
            "Flamelash",
            "DragonsBreath1",
            "CalamitysGreed",
            "BurstingNine2Shots7Hits",
            "Deflect",
            "FluteOfTheTidesCancel",
            "WorldToSword",
          ].includes(next.step.skill ?? ""),
        )
        const wait = rotation.ping / 1000
        assert(Math.abs(next.startTime - row.startTime - wait) < 1e-9)
        assert(!row.actions.some(a => a.type === "damage"))
      }
    }
    const refreshes = casts.filter(row => row.step.skill === "RodentRampage")
    expect(refreshes.length).toBeGreaterThanOrEqual(3)
    for (let i = 1; i < refreshes.length; i++) {
      const row = refreshes[i]
      const previous = appliedEffect(refreshes[i - 1], ["RodentRampage", "EnhancedRodentRampage"])
      const index = casts.indexOf(row)
      const launch = casts.slice(index + 1).find(cast => cast.skill?.tags?.includes("Light"))
      assert(launch)
      const current = appliedEffect(row, ["EnhancedRodentRampage"])
      expect(current.expiresAt!).toBeGreaterThan(previous.expiresAt!)
      expect(launch.startTime).toBeGreaterThanOrEqual(current.appliedAt!)
      expect(launch.buffs.get("EnhancedRodentRampage")?.sourceRowId).toBe(row.id)
      expect(casts[index - 1].startTime).toBeLessThan(previous.expiresAt!)
    }
  })
})
