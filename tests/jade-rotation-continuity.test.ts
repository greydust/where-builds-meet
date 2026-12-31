import { describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { checkChangedPresetQi } from "./helpers/changedPresets"
import { loadDpsSnapshotCases } from "./helpers/dps-snapshot-fixtures"

const cases = (await loadDpsSnapshotCases()).filter(
  entry => entry.pathId === "silkbindJade" && entry.fixture.rotation !== "jade-three-rounds",
)

describe("Jade one-minute preset continuity", () => {
  it.each(cases)("$id attacks through cooldown and UF recovery windows", ({ pathId, fixture, rotation }) => {
    const bundle = buildPresetRotationBundle(
      { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
      fixture.build,
    )!
    const result = calculateRotationBaseline(bundle)
    const end = result.timeline.find(row => row.step.type === "event" && row.step.event === "BattleEnd")!
    const rows = result.timeline.filter(row => row.startTime < end.startTime)
    expect(result.duration).toBe(60)
    const delays = rows.filter(row => row.step.type === "event" && row.step.event === "Delay")
    for (const { step, startTime } of delays) {
      if (step.event !== "Delay" || step.automatic === "requirement") continue
      if (step.automatic === "cooldown" || step.automatic === "attack") continue
      expect(step.moveTo).toBeGreaterThan(0)
      expect(step.duration).toBeLessThanOrEqual(startTime < result.anchorTime ? 1 : 0.75)
    }
    const cooldowns = delays.filter(row => row.step.event === "Delay" && row.step.automatic === "cooldown")
    expect(cooldowns).toHaveLength(0)
    expect(rows.filter(row => row.skipped)).toEqual([])
    const flowers = rows.filter(row => row.step.type === "skill" && row.step.skill === "UnfadingFlowerCancel")
    const blossoms = new Map([
      ["jade-grounded", [100, 56, 61, 100, 100, 100, 61]],
      ["jade-hybrid", [55, 100, 81, 100, 100]],
      ["jade-flying", [66, 100, 100]],
    ])
    expect(flowers.map(row => Math.round(row.resources.Blossoms))).toEqual(blossoms.get(fixture.rotation))
    let expectedFlowers = 0
    let expectedPursuits = 0
    switch (fixture.rotation) {
      case "jade-flying":
        expectedFlowers = 3
        expectedPursuits = 3
        break
      case "jade-grounded":
        expectedFlowers = 7
        expectedPursuits = 11
        break
      case "jade-hybrid":
        expectedFlowers = 5
        expectedPursuits = 6
        break
    }
    expect(flowers).toHaveLength(expectedFlowers)

    const casts = rows.filter(row => row.kind === "rotation" && row.step.type === "skill")
    for (const row of casts) {
      if (row.startTime < result.anchorTime || row.skill?.weapon !== "Umbrella") continue
      expect(row.actions.filter(action => action.hitbox && action.type === "inactive")).toEqual([])
    }
    const pursuits = casts.filter(row => row.step.skill === "MoonShatterSpring")
    expect(pursuits).toHaveLength(expectedPursuits)
    const minimumSpacing = fixture.rotation === "jade-grounded" ? 2.433 + fixture.ping / 1000 : 6
    for (const [index, pursuit] of pursuits.slice(1).entries())
      expect(pursuit.startTime - pursuits[index].startTime).toBeGreaterThanOrEqual(minimumSpacing - 1e-9)
    for (const pursuit of pursuits) {
      expect(pursuit.debuffs.has("LingeringBone") || pursuit.debuffs.has("Airborne")).toBe(true)
      const enhanced = pursuit.buffs.has("Windrider")
      expect(pursuit.effectiveCastTime).toBeCloseTo(enhanced ? 2.433 : 1.557, 9)
      const hits = pursuit.actions.filter(
        (action, i) => action.type === "damage" && result.actionBreakdowns[`${pursuit.id}:${i}`],
      )
      expect(hits).toHaveLength(enhanced ? 5 : 3)
      const next = casts[casts.indexOf(pursuit) + 1]
      if (!next) continue
      expect(next.startTime).toBeGreaterThanOrEqual(pursuit.startTime + pursuit.effectiveCastTime - 1e-9)
    }
    const peaks = casts.filter(row =>
      ["PeaksSpringlessSilence", "PeaksSpringlessSilenceCancel"].includes(row.step.skill ?? ""),
    )
    for (const [index, peak] of peaks.slice(1).entries())
      expect(peak.startTime - peaks[index].startTime).toBeGreaterThanOrEqual(12 - 1e-9)
    for (const peak of peaks.filter(row => row.step.skill === "PeaksSpringlessSilenceCancel")) {
      const next = casts[casts.indexOf(peak) + 1]
      expect(next.step.skill).toBe("MoonShatterSpring")
      expect(next.startTime - peak.startTime - peak.effectiveCastTime).toBeLessThanOrEqual(0.040001)
    }
    // Both Fan Q variants and the precombat miss spend the same two sequential charges.
    const recoveries: number[] = []
    for (const row of casts.filter(row =>
      ["EmeraldBarrier", "EmeraldBarrierMiss", "EmeraldBarrierCancel"].includes(row.step.skill ?? ""),
    )) {
      while (recoveries.length && recoveries[0] <= row.startTime + 1e-9) recoveries.shift()
      expect(recoveries.length).toBeLessThan(2)
      recoveries.push(Math.max(row.startTime, recoveries.at(-1) ?? row.startTime) + 15)
    }
  })
  it.each(cases.filter(entry => ["jade-grounded", "jade-hybrid"].includes(entry.fixture.rotation)))(
    "$id keeps Flower projectiles landing through both exhaustion windows",
    ({ pathId, fixture, rotation }) => {
      const bundle = buildPresetRotationBundle(
        { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
        fixture.build,
      )!
      const result = calculateRotationBaseline(bundle)
      const end = result.timeline.find(row => row.step.type === "event" && row.step.event === "BattleEnd")!
      const rows = result.timeline.filter(row => row.startTime < end.startTime)
      const flowers = rows.filter(row => row.step.type === "skill" && row.step.skill === "UnfadingFlowerCancel")
      for (const flower of flowers) {
        const next = rows.find(row => row.kind === "rotation" && row.rotationIndex === flower.rotationIndex! + 1)!
        expect(next.step.skill).toBe("Deflect")
        const wait = next.startTime - flower.startTime - flower.effectiveCastTime
        expect(wait).toBeGreaterThanOrEqual(-1e-9)
        expect(wait).toBeCloseTo(fixture.ping / 1000, 9)
      }
      for (const [index, step] of rotation.steps.entries()) {
        if (step.type !== "skill") continue
        expect(rows.some(row => row.kind === "rotation" && row.rotationIndex === index)).toBe(true)
      }

      const pursuits = rows.filter(row => row.step.skill === "MoonShatterSpring")
      const isHybrid = fixture.rotation === "jade-hybrid"
      checkChangedPresetQi("silkbind-jade", fixture.rotation, () => {
        const qi = rows.filter(row => row.step.event === "Qi")
        const breaks = qi.filter(row => row.step.event === "Qi" && row.step.targetQiRatio === 0)
        expect(breaks).toHaveLength(2)
        expect(qi.at(-1)!.startTime).toBeGreaterThan(breaks[0].startTime + 10)
        const activeFlower = flowers.findLast(row => row.startTime < breaks[0].startTime)!
        expect(activeFlower.resources.Blossoms).toBeGreaterThanOrEqual(isHybrid ? 100 : 60)
        expect(activeFlower.debuffs.has("Exhausted")).toBe(false)
        expect(pursuits.some(row => row.debuffs.has("Exhausted"))).toBe(true)
        const shots = rows.flatMap(row =>
          row.step.skill === "UnfadingFlowerProjectile"
            ? row.actions.flatMap((action, i) =>
                action.type === "damage" &&
                result.actionBreakdowns[`${row.id}:${i}`]?.total &&
                row.actionStates[i].debuffs.has("Exhausted")
                  ? [row.startTime + Number(action.time)]
                  : [],
              )
            : [],
        )
        const firstWindow = shots.filter(time => time < breaks[1].startTime)
        expect(firstWindow).toHaveLength(isHybrid ? 34 : 26)
        expect(firstWindow.every(time => time >= breaks[0].startTime && time < breaks[0].startTime + 10)).toBe(true)
        expect(shots).toHaveLength(isHybrid ? 49 : 48)
      })
      if (isHybrid) return

      const thirdFlowerShots = rows.filter(
        row =>
          row.step.skill === "UnfadingFlowerProjectile" &&
          row.startTime >= flowers[2].startTime &&
          row.startTime < flowers[3].startTime,
      )
      expect(
        thirdFlowerShots.some(row =>
          row.actions.some(
            (action, i) =>
              action.type === "damage" &&
              row.actionStates[i].buffs.has("StarReacherBoneEnhanced") &&
              !row.actionStates[i].debuffs.has("Exhausted"),
          ),
        ),
      ).toBe(true)
      const firstRefillQ = rows.find(row => row.step.skill === "SpringSorrow" && row.startTime > flowers[0].startTime)!
      const firstRefillQHit = firstRefillQ.actions.findIndex(action => action.type === "damage")
      const wearsMistwillow = fixture.build === "jade-bp-max"
      const hasMistwillow = firstRefillQ.actionStates[firstRefillQHit].buffs.has("Mistwillow")
      expect(wearsMistwillow && !hasMistwillow).toBe(false)
      const lastQ = rows.findLast(row => row.step.skill === "SpringSorrow")!
      const refillWindow = rows.filter(row => row.startTime > flowers[5].startTime && row.startTime < lastQ.startTime)
      expect(refillWindow.some(row => row.step.event === "Delay" && row.step.automatic === "cooldown")).toBe(false)
      expect(pursuits.every(row => row.buffs.has("Windrider"))).toBe(true)
      const finisher = rows.findLast(row => row.kind === "rotation" && row.step.skill)!
      expect(finisher.step.skill).toBe("MoonShatterSpring")
      expect(
        finisher.actions.some(
          (action, i) =>
            action.type === "damage" &&
            result.actionBreakdowns[`${finisher.id}:${i}`]?.total &&
            finisher.actionStates[i].debuffs.has("Exhausted"),
        ),
      ).toBe(true)
    },
  )
})
