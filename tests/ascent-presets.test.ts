import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it("replays calibrated Ascent dummy routes with affordable casts and attack-driven staff parries", async () => {
  const routes = (await loadDpsSnapshotFixtures("19")).filter(entry => entry.pathId === "stonesplitAscent")
  expect(routes).toHaveLength(2)
  for (const { pathId, rotation, fixture, id } of routes) {
    const simulate = (automaticQiDamage: boolean, targetAutoAttack = rotation.targetAutoAttack, shift = 0) => {
      const steps = rotation.steps.filter(step => !automaticQiDamage || step.type !== "event" || step.event !== "Qi")
      if (shift) {
        const index = steps.findIndex(step => step.type === "event" && step.event === "Delay")
        const wait = steps[index]
        if (wait.type !== "event" || wait.event !== "Delay") throw new Error(id)
        steps[index] = { ...wait, duration: wait.duration + shift }
      }
      const bundle = buildPresetRotationBundle(
        {
          pathId,
          ...fixture,
          rotation: { ...rotation, steps, automaticQiDamage, targetAutoAttack },
          skillOverrides: {},
          previewId: null,
        },
        fixture.build,
      )
      if (!bundle) throw new Error(id)
      return calculateRotationBaseline(bundle, true)
    }
    const fixed = simulate(false)
    const auto = simulate(true)
    expect(fixed.duration).toBe(60)
    expect(fixed.metrics.totalDamage).toBe(auto.metrics.totalDamage)
    const qi = rotation.steps.filter(step => step.type === "event" && step.event === "Qi")
    if (!auto.qiTimings) throw new Error(id)
    // A single hit can cross several thresholds. Automatic Qi reports the last one.
    const thresholds = [0.9999, 0.5999, 0.3999, 0.2999, 0]
    let cursor = 0
    const crossings = auto.qiTimings.flatMap(({ time, ratio }) => {
      const end = thresholds.indexOf(ratio) + 1
      const crossed = thresholds.slice(cursor, end)
      cursor = end % thresholds.length
      return crossed.map(value => ({ time, ratio: value }))
    })
    expect(qi).toHaveLength(crossings.length)
    crossings.forEach(({ time, ratio }, index) => {
      const step = qi[index]
      if (step.type !== "event" || step.event !== "Qi" || !("startTime" in step)) throw new Error(id)
      expect(step.startTime).toBeCloseTo(time, 3)
      expect(step.targetQiRatio).toBe(ratio)
    })
    const finishers = fixed.timeline.filter(row => row.step.skill === "AscentCangMing")
    expect(finishers).toHaveLength(2)
    const finisherHits = finishers.map(finish => {
      expect(finish.resources.FuJing).toBe(3)
      expect(finish.resourceConsumption?.FuJing).toBe(3)
      const hit = finish.actions.findIndex(
        (_, index) => (fixed.actionBreakdowns[finish.id + ":" + index]?.total ?? 0) > 0,
      )
      expect(hit).toBeGreaterThanOrEqual(0)
      const state = finish.actionStates[hit]
      expect(state.buffs.has("ShangQingXiao")).toBe(true)
      expect(state.buffs.get("FuZe")?.stack).toBe(4)
      expect(state.buffs.has("Flute")).toBe(true)
      return finish.startTime + Number(finish.actions[hit].time) - fixed.anchorTime
    })
    expect(finisherHits[1]).toBeCloseTo(59.5, 1)
    const extensions = fixed.timeline.filter(row => row.step.skill === "AscentExtendSky")
    expect(extensions).toHaveLength(1)
    expect(extensions[0].startTime).toBeGreaterThan(finishers[0].startTime)
    expect(extensions[0].startTime).toBeLessThan(finishers[1].startTime)
    const dodges = fixed.timeline.filter(row => row.kind === "rotation" && row.step.skill === "Dodge")
    const successes = fixed.timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")
    expect(dodges).toHaveLength(3)
    expect(successes).toHaveLength(dodges.length)
    expect(fixed.timeline.filter(row => row.step.skill === "GhostlyStepsUmbraDodgeHengBlade")).toHaveLength(
      dodges.filter(row => row.currentWeapon === "HengBlade").length,
    )
    dodges.forEach((dodge, index) => {
      const lead = successes[index].startTime - dodge.startTime
      expect(lead).toBeGreaterThan(0)
      expect(lead).toBeLessThanOrEqual(0.2)
    })
    const counters = fixed.timeline.filter(row => row.step.skill === "AscentZhuXing")
    const casts = fixed.timeline.filter(row => row.step.skill === "AscentJianShan")
    const returnCharge = fixed.timeline.find(
      row =>
        row.step.skill === "AscentLianShan" &&
        row.startTime > finishers[0].startTime &&
        row.startTime < casts[3].startTime,
    )!
    expect(
      returnCharge.actions.filter(
        (_, index) => (fixed.actionBreakdowns[returnCharge.id + ":" + index]?.total ?? 0) > 0,
      ),
    ).toHaveLength(4)
    expect(counters).toHaveLength(5)
    expect(casts).toHaveLength(counters.length)
    const sky = fixed.timeline.filter(row => row.step.skill === "AscentEnter")
    expect(sky).toHaveLength(counters.length)
    counters.forEach((counter, index) => {
      expect(counter.startTime - casts[index].startTime).toBeCloseTo(0.466)
      expect(counter.resources.DragonMight).toBe(100)
      expect(casts[index].effectiveCastTime).toBeCloseTo(2.299)
      expect(sky[index].startTime - counter.startTime).toBeCloseTo(1.25)
    })
    const hitsOnLastCast = (result: typeof fixed, skill: string) => {
      const cast = result.timeline.findLast(row => row.step.skill === skill)!
      return cast.actions.filter((_, index) => (result.actionBreakdowns[cast.id + ":" + index]?.total ?? 0) > 0).length
    }
    expect(hitsOnLastCast(fixed, "AscentJianShan")).toBe(0)
    expect(hitsOnLastCast(fixed, "AscentZhuXing")).toBe(2)
    expect(hitsOnLastCast(fixed, "AscentLianShan")).toBe(4)
    // Move the first parry into the dungeon-only first 150 ms, then past the attack.
    const catchesFirst = (shift: number) =>
      simulate(true, true, shift).timeline.some(row => row.step.skill === "AscentZhuXing" && row.startTime < 10)
    expect(catchesFirst(0.2)).toBe(true)
    expect(catchesFirst(0.4)).toBe(false)
    const passive = simulate(false, false)
    expect(passive.timeline.some(row => row.step.skill === "PerfectDodgeSuccess")).toBe(false)
    expect(passive.timeline.some(row => row.step.skill === "AscentZhuXing")).toBe(false)
    expect(hitsOnLastCast(passive, "AscentJianShan")).toBe(7)
    for (const row of fixed.timeline) {
      if (row.kind !== "rotation" || row.step.type !== "skill") continue
      for (const key of ["Endurance", "Vitality"] as const) {
        const cost = row.resourceConsumption?.[key] ?? 0
        expect(row.resources[key] ?? 0).toBeGreaterThanOrEqual(cost)
      }
    }
  }
})
