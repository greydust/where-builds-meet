import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import type { RotationRecord } from "@/calculations/rotationTimeline"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

function checkAttackedRotation(fixed: ReturnType<typeof calculateRotationBaseline>) {
  expect(fixed.timeline.some(row => row.step.type === "event" && row.step.event === "TakeDamage")).toBe(true)
  const dodges = fixed.timeline.filter(row => row.step.skill === "Dodge")
  expect(dodges.length).toBeGreaterThan(0)
  expect(fixed.timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")).toHaveLength(dodges.length)
  expect(fixed.timeline.some(row => row.step.skill === "PerfectDodge")).toBe(false)
  const missedWindows = fixed.timeline.filter(
    ({ step }) => step.type === "event" && step.event === "Delay" && step.automatic === "attack" && step.duration >= 1,
  )
  expect(missedWindows.map(row => row.id)).toEqual([])
}

function checkVcHits(fixed: ReturnType<typeof calculateRotationBaseline>, expectedCasts: number) {
  const casts = fixed.timeline.filter(row => row.step.skill === "SnowpartingHeavyVC")
  expect(casts).toHaveLength(expectedCasts)
  expect(casts.at(-1)!.startTime + Number(casts.at(-1)!.actions[0].time) - fixed.anchorTime).toBeCloseTo(59.5, 1)
  expect(fixed.metrics.breakdown.skills.find(skill => skill.id === "SnowpartingHeavyVC")?.hits).toBe(casts.length)
  for (const cast of casts) {
    const impact = cast.actions.find(action => action.type === "damage")
    expect(cast.effectiveCastTime).toBeGreaterThanOrEqual(Number(impact?.time))
  }
  const soldiers = fixed.timeline.filter(row => row.step.skill?.startsWith("AnxiSoldierSnowbreakSpring"))
  expect(soldiers).toHaveLength(casts.length)
  for (const [index, row] of soldiers.entries()) {
    const hits = row.actions.filter(
      action =>
        action.type === "damage" && row.startTime + Number(action.time ?? 0) <= fixed.anchorTime + fixed.duration,
    )
    expect(hits).toHaveLength(index === soldiers.length - 1 ? 3 : 4)
  }
}

function checkVitality(fixed: ReturnType<typeof calculateRotationBaseline>) {
  for (const cast of fixed.timeline.filter(row => row.resourceConsumption?.Vitality)) {
    expect(cast.resources.Vitality).toBeGreaterThanOrEqual(cast.resourceConsumption!.Vitality!)
  }
}

function checkBurstingNine(fixed: ReturnType<typeof calculateRotationBaseline>, volleys: 1 | 2) {
  const skillId = volleys === 2 ? "BurstingNine2Shots7Hits" : "BurstingNine7Hits"
  const cast = fixed.timeline.find(row => row.step.skill === skillId)
  expect(cast?.distance).toBeCloseTo(1, 6)
  expect(fixed.metrics.breakdown.skills.find(skill => skill.id === skillId)?.hits).toBe(7 * volleys)
}

function checkUnattackedRotation(fixed: ReturnType<typeof calculateRotationBaseline>) {
  const responses = fixed.timeline.filter(row =>
    row.step.type === "event"
      ? row.step.event === "TakeDamage"
      : ["PerfectDodge", "PerfectDodgeSuccess", "DeflectSuccessful", "DeflectSuccess"].includes(row.step.skill ?? ""),
  )
  expect(responses.map(row => row.id)).toEqual([])
}

function checkMhysaSchedule(fixed: ReturnType<typeof calculateRotationBaseline>) {
  const events = fixed.timeline.filter(row => row.step.type === "event" && row.step.event === "Qi")
  const times = events.map(row => row.startTime - fixed.anchorTime)
  const breaks = events.filter(row => "targetQiRatio" in row.step && row.step.targetQiRatio === 0)
  expect(breaks).toHaveLength(1)
  const duration = breaks[0].startTime - fixed.anchorTime
  const thresholds = [0.0001, 0.4, 0.6, 0.7].map(fraction => duration * fraction)
  const expected = [...thresholds, duration, ...thresholds.map(time => time + duration + 14)].filter(
    time => time < fixed.duration,
  )
  expect(times).toHaveLength(expected.length)
  expected.forEach((time, index) => expect(times[index]).toBeCloseTo(time, 8))
}

it("replays Strength slide choices and every calibrated Qi cycle with the fixed schedule", async () => {
  const cases = (await loadDpsSnapshotFixtures("19")).filter(entry => entry.pathId === "stonesplitStrength")
  expect(cases.length).toBeGreaterThan(0)
  for (const { pathId, fixture, rotation } of cases) {
    const build = fixture.rotation.includes("pure") ? fixture.build : "mixed-fully-relayed-min"
    const setup =
      fixture.rotation.startsWith("mixed-dummy-1-min") || fixture.rotation.startsWith("pure-dummy-1-min")
        ? { divinecraft: "FirePoison", script: "Wraithstrike" }
        : {}
    const simulate = (record: RotationRecord) =>
      calculateRotationBaseline(
        buildPresetRotationBundle(
          { pathId, ...fixture, ...setup, rotation: record, skillOverrides: {}, previewId: null },
          build,
        )!,
        true,
      )
    const fixed = simulate(rotation)
    if (fixture.rotation.startsWith("pure-dummy-1-min")) {
      const isEw = fixture.rotation === "pure-dummy-1-min-ew"
      if (isEw) checkUnattackedRotation(fixed)
      else checkAttackedRotation(fixed)
      checkVcHits(fixed, 25)
      checkBurstingNine(fixed, isEw ? 2 : 1)
      if (!rotation.infiniteVitality) checkVitality(fixed)
    }
    if (fixture.rotation.startsWith("mixed-dummy-1-min")) checkUnattackedRotation(fixed)
    expect(fixed.timeline.filter(row => row.invalidCombo || row.skipped).map(row => row.rotationIndex)).toEqual([])
    const events = fixed.timeline.filter(row => row.step.type === "event" && row.step.event === "Qi")
    if (fixture.rotation.startsWith("mhysa-")) {
      checkMhysaSchedule(fixed)
      continue
    }
    const start = rotation.start!
    const steps = rotation.steps.filter(step => step.type !== "event" || step.event !== "Qi")
    const automatic = simulate({
      ...rotation,
      steps,
      automaticQiDamage: true,
      start: { ...start, step: steps.findIndex(step => step === rotation.steps[start.step]) },
    })
    expect(events).toHaveLength(automatic.qiTimings!.length)
    for (const [index, event] of events.entries()) {
      const crossing = automatic.qiTimings![index]
      expect(event.step).toMatchObject({ targetQiRatio: crossing.ratio })
      expect(event.startTime - fixed.anchorTime).toBeCloseTo(crossing.time + ("startTime" in event.step ? 0.001 : 0), 8)
    }
    expect(fixed.metrics.totalDamage).toBe(automatic.metrics.totalDamage)
  }
})
