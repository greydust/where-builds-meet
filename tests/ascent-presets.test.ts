import { expect, it } from "vitest"

import { allSkillDefinitions } from "@/application/gameData/skills"
import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { rotationInterrupts } from "@/skillInterrupts"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it("retains earned Dragon Might through Deflect and spends the full gauge on the next charge", async () => {
  const route = (await loadDpsSnapshotFixtures("19")).find(entry => entry.pathId === "stonesplitAscent")!
  const { fixture, pathId, rotation } = route
  const steps: typeof rotation.steps = [
    { type: "skill", skill: "AscentYuDang", interruptAt: 1.032 },
    { type: "skill", skill: "Deflect" },
    { type: "skill", skill: "AscentChiBo", interruptAt: 0.607 },
    { type: "skill", skill: "Deflect" },
    { type: "skill", skill: "AscentQingZhou", interruptAt: 0.846 },
    { type: "skill", skill: "Deflect" },
    { type: "skill", skill: "AscentLianShan" },
    { type: "skill", skill: "AscentLiuHuo" },
  ]
  const bundle = buildPresetRotationBundle(
    {
      ...fixture,
      pathId,
      rotation: { ...rotation, steps, start: { step: 0, action: 11 } },
      skillOverrides: {},
      previewId: null,
    },
    fixture.build,
  )!
  const { timeline } = calculateRotationBaseline(bundle, true)
  expect(rotationInterrupts(steps, allSkillDefinitions, "cangJiangHuMiao", timeline).invalidSteps.size).toBe(0)
  const deflects = timeline.filter(row => row.step.skill === "Deflect")
  expect(deflects.map(row => row.resources.DragonMight)).toEqual([70, 90, 100])
  const followUp = timeline.find(row => row.step.skill === "AscentLiuHuo")!
  expect(followUp.resources.DragonMight).toBe(0)
  expect(followUp.resources.FuJing).toBe(1)
})

it("replays calibrated Ascent dummy routes with affordable casts and attack-driven staff parries", async () => {
  const routes = (await loadDpsSnapshotFixtures("19")).filter(entry => entry.pathId === "stonesplitAscent")
  expect(routes).toHaveLength(3)
  for (const { pathId, rotation, fixture, id } of routes) {
    const nonTank = id.endsWith("-non-tank")
    const simulate = (automaticQiDamage: boolean, targetAutoAttack = rotation.targetAutoAttack, shift = 0) => {
      const steps = rotation.steps.filter(step => !automaticQiDamage || step.type !== "event" || step.event !== "Qi")
      if (shift) {
        const index = steps.findIndex(step => step.type === "skill" && step.skill === "AscentJianShan")
        steps.splice(index, 0, { type: "event", event: "Delay", duration: shift })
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
    const opener = fixed.timeline.find(row => row.kind === "rotation" && row.step.type === "skill")
    expect(opener?.resources.DragonMight).toBe(50)
    expect(opener?.resources.FuJing ?? 0).toBe(0)
    expect(fixed.duration).toBe(60)
    // The automatic crossing settles before the simultaneous Morale Chant proc.
    // Authored Qi markers follow the hit by 0.15 ms, so only that proc reads the old Qi.
    const simultaneousDamage = (result: typeof fixed) => {
      if (nonTank) return 0
      const crossing = result.timeline.filter(row => row.step.skill === "AscentCangMing")[1]
      const proc = result.timeline.find(
        row => row.step.skill === "MoraleChant" && Math.abs(row.startTime - crossing.startTime - 2.5) < 1e-6,
      )!
      return proc.actions.reduce((sum, _, i) => sum + (result.actionBreakdowns[proc.id + ":" + i]?.total ?? 0), 0)
    }
    expect(fixed.metrics.totalDamage - simultaneousDamage(fixed)).toBeCloseTo(
      auto.metrics.totalDamage - simultaneousDamage(auto),
      6,
    )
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
    expect(finishers).toHaveLength(nonTank ? 2 : 3)
    const finisherHits = finishers.map((finish, index) => {
      expect(finish.resources.FuJing).toBe(3)
      expect(finish.resourceConsumption?.FuJing).toBe(3)
      const hit = finish.actions.findIndex(
        (_, index) => (fixed.actionBreakdowns[finish.id + ":" + index]?.total ?? 0) > 0,
      )
      expect(hit).toBeGreaterThanOrEqual(0)
      const state = finish.actionStates[hit]
      expect(state.buffs.has("ShangQingXiao")).toBe(true)
      expect(state.buffs.get("FuZe")?.stack).toBe(4)
      expect(state.buffs.has("Flute")).toBe(nonTank || index === 2)
      return finish.startTime + Number(finish.actions[hit].time) - fixed.anchorTime
    })
    expect(finisherHits.at(-1)).toBeCloseTo(59.5, 1)
    const extensions = fixed.timeline.filter(row => row.step.skill === "AscentExtendSky")
    for (const row of fixed.timeline) {
      if (row.kind !== "rotation" || row.step.type !== "skill") continue
      for (const key of ["Endurance", "Vitality"] as const) {
        const cost = row.resourceConsumption?.[key] ?? 0
        expect(row.resources[key] ?? 0).toBeGreaterThanOrEqual(cost)
      }
    }
    expect(rotation.targetAutoAttack).toBe(!nonTank)
    expect(rotation.infiniteVitality).toBe(id.endsWith("-iv"))
    const incoming = fixed.timeline.filter(row => row.actions.some(action => action.type === "takeDamage"))
    const enemyHits = incoming.filter(
      row => row.step.skill !== "LanternFirstShot" && row.step.skill !== "LanternVolley",
    )
    expect(enemyHits.length > 0).toBe(!nonTank)
    const counters = fixed.timeline.filter(row => row.step.skill === "AscentZhuXing")
    expect(counters).toHaveLength(nonTank ? 2 : 6)
    const arrows = incoming.filter(row => row.step.skill === "LanternFirstShot")
    expect(arrows).toHaveLength(2)
    for (const arrow of arrows) {
      const impact = arrow.startTime + Number(arrow.actions.find(action => action.type === "takeDamage")!.time)
      expect(counters.some(counter => counter.startTime >= impact && counter.startTime <= impact + 0.466)).toBe(true)
    }
    expect(fixed.timeline.filter(row => row.step.skill === "AscentEnter")).toHaveLength(nonTank ? 5 : 7)
    expect(extensions).toHaveLength(nonTank ? 1 : 2)
    const breaks = auto.qiTimings.filter(marker => marker.ratio === 0)
    expect(breaks).toHaveLength(2)
    const firstExhaustionHit = nonTank ? finisherHits[0] : extensions[0].startTime - fixed.anchorTime
    expect(firstExhaustionHit).toBeGreaterThan(breaks[0].time)
    expect(firstExhaustionHit).toBeLessThan(breaks[0].time + 10)
    const breakingFinisher = nonTank ? 1 : 0
    expect(breaks[breakingFinisher].time).toBeCloseTo(finisherHits[breakingFinisher], 5)
    if (nonTank) continue
    expect(extensions[1].startTime).toBeGreaterThan(finishers[1].startTime)
    expect(extensions[1].startTime).toBeLessThan(finishers[2].startTime)
    expect(extensions[0].startTime).toBeGreaterThan(finishers[0].startTime)
    expect(extensions[0].startTime).toBeLessThan(finishers[1].startTime)
    const dodges = fixed.timeline.filter(row => row.kind === "rotation" && row.step.skill === "Dodge")
    const successes = fixed.timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")
    expect(dodges).toHaveLength(4)
    expect(successes).toHaveLength(dodges.length)
    expect(fixed.timeline.filter(row => row.step.skill === "GhostlyStepsUmbraDodgeHengBlade")).toHaveLength(
      successes.filter(row => row.actionStates[0].buffs.has("MysteryUmbra")).length,
    )
    dodges.forEach((dodge, index) => {
      const lead = successes[index].startTime - dodge.startTime
      expect(lead).toBeGreaterThan(0)
      expect(lead).toBeLessThanOrEqual(0.2)
    })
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
    expect(casts).toHaveLength(counters.length)
    const sky = fixed.timeline.filter(row => row.step.skill === "AscentEnter")
    expect(sky).toHaveLength(counters.length + 1)
    // The second counter now lands just before the first counter's eight-second window expires.
    expect(counters[1].startTime).toBeLessThan(sky[1].startTime + 8)
    expect(sky[2].resources.DragonMight).toBe(0)
    counters.forEach((counter, index) => {
      expect(counter.startTime - casts[index].startTime).toBeCloseTo(0.466)
      expect(counter.resources.DragonMight).toBe(100)
      expect(casts[index].effectiveCastTime).toBeCloseTo(2.299)
      expect(sky[index + 1].startTime - counter.startTime).toBeCloseTo(1.25)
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
    expect(catchesFirst(0.25)).toBe(true)
    expect(catchesFirst(0.4)).toBe(false)
    const passive = simulate(false, false)
    expect(passive.timeline.some(row => row.step.skill === "PerfectDodgeSuccess")).toBe(false)
    expect(passive.timeline.some(row => row.step.skill === "AscentZhuXing" && row.startTime < 10)).toBe(false)
    expect(
      passive.timeline
        .find(row => row.step.skill === "AscentJianShan")!
        .actions.filter(action => action.type === "damage").length,
    ).toBe(7)
  }
})
