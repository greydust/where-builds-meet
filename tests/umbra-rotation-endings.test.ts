import { describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

async function calculateUmbraPreset(rotationId: string, breakthrough?: string) {
  const entry = (await loadDpsSnapshotFixtures(breakthrough)).find(
    entry => entry.id === `bellstrikeUmbra/${rotationId}`,
  )!
  const bundle = buildPresetRotationBundle(
    { pathId: entry.pathId, ...entry.fixture, rotation: entry.rotation, skillOverrides: {}, previewId: null },
    entry.fixture.build,
  )!
  return calculateRotationBaseline(bundle)
}

describe("Umbra preset endings", () => {
  it.each([
    ["dummy-1-min-37-bb-dh", 37, "CrisscrossSecondTrackSlash1", 1, "Deflect"],
    ["dummy-1-min-38-bb", 40, "InnerBalanceStrikeIII1", 3, undefined],
  ] as const)(
    "continues %s through its final in-battle hits",
    async (rotationId, burstCount, finalSkill, finalHits, cancelSkill) => {
      const result = await calculateUmbraPreset(rotationId)
      const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
      const tail = casts.slice(-4)
      for (let i = 1; i < tail.length; i++) {
        const previousEnd = tail[i - 1].startTime + tail[i - 1].effectiveCastTime
        expect(tail[i].startTime - previousEnd).toBeGreaterThanOrEqual(-1e-10)
        expect(tail[i].startTime - previousEnd).toBeLessThanOrEqual(0.04 + 1e-10)
      }
      expect(tail.at(-1)?.step.skill).toBe(cancelSkill ?? finalSkill)
      const last = tail.at(cancelSkill ? -2 : -1)!
      expect(last.step.skill).toBe(finalSkill)
      const hits = last.actions.flatMap((action, index) =>
        action.type === "damage" && (result.actionBreakdowns[`${last.id}:${index}`]?.total ?? 0) > 0
          ? [last.startTime + Number(action.time)]
          : [],
      )
      expect(hits).toHaveLength(finalHits)
      expect(hits.every(time => time < result.anchorTime + 60)).toBe(true)
      expect(result.duration).toBe(60)
      expect(result.timeline.filter(row => row.step.skill === "BloodBurstDamage")).toHaveLength(burstCount)
    },
  )
  it("starts every Sword Special in the 40 BB rotation with at least 50 Endurance without Endurance food", async () => {
    const { timeline } = await calculateUmbraPreset("dummy-1-min-38-bb")
    const swordSpecials = timeline.filter(row => row.kind === "rotation" && row.step.skill === "InnerBalanceStrikeIII1")
    expect(swordSpecials.length).toBeGreaterThan(0)
    expect(Math.min(...swordSpecials.map(row => row.resources.Endurance))).toBeGreaterThanOrEqual(50)
    const casts = timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const ghostly = casts.findIndex(row => row.step.skill === "GhostlyStepsUmbra")
    expect(casts[ghostly - 1]?.step.skill).toBe("InnerTrackSlash")
    expect(casts[ghostly - 1]?.effectiveCastTime).toBeCloseTo(2.7484, 8)
  })

  it("lands 38 bursts at 25 ms with two Flutes and a full Exhausted Dragon Head", async () => {
    const result = await calculateUmbraPreset("dummy-1-min-38-bb-dh-25ms", "19")
    const battleEnd = result.anchorTime + result.duration
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const flutes = casts.flatMap((row, index) => (row.step.skill === "FluteOfTheTidesCancel" ? [index] : []))
    expect(flutes).toHaveLength(2)
    for (const index of flutes) expect(casts[index + 1].step.skill).toBe("Deflect")

    const dragon = casts.find(row => row.step.skill === "DragonHeadTide")!
    const hit = dragon.actions.findIndex(action => action.type === "damage")
    expect(dragon.effectiveCastTime).toBeCloseTo(5.8, 8)
    expect(dragon.actionStates[hit].debuffs.has("Exhausted")).toBe(true)
    expect(result.duration).toBe(60)
    expect(
      result.timeline.filter(row => row.step.skill === "BloodBurstDamage" && row.startTime < battleEnd),
    ).toHaveLength(38)

    expect(casts.filter(cast => cast.skipped)).toHaveLength(0)
    const specials = casts.filter(cast => cast.step.skill === "InnerBalanceStrikeIII1")
    expect(Math.min(...specials.map(cast => cast.resources.Endurance))).toBeGreaterThanOrEqual(50)
    for (const cast of casts) {
      const enduranceCost = cast.actions.reduce((cost, action, index) => {
        if (action.type !== "consumeResource" || action.value !== "Endurance" || typeof action.amount !== "number")
          return cost
        if (action.creditResourceSpend === false || cast.actionStates[index]?.combatOrder === undefined) return cost
        return cost + action.amount
      }, 0)
      expect(cast.baseResourceConsumption?.Endurance ?? 0).toBeCloseTo(enduranceCost, 6)
    }
  })

  it("keeps Dragon Head exhausted, DOTs connected, and the final charge inside battle", async () => {
    const result = await calculateUmbraPreset("dummy-1-min-37-bb-dh")
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const dragon = casts.find(row => row.step.skill === "DragonHeadTide")!
    const hitIndex = dragon.actions.findIndex(action => action.type === "damage")
    expect(dragon.actionStates[hitIndex].debuffs.has("Exhausted")).toBe(true)
    const [lastChargeHit, deflect] = casts.slice(-2)
    const battleEnd = result.anchorTime + result.duration
    expect(lastChargeHit.startTime + lastChargeHit.effectiveCastTime).toBeLessThan(battleEnd)
    expect(deflect.step.skill).toBe("Deflect")
    expect(deflect.startTime).toBeLessThan(battleEnd)
    const short = casts.filter(row => row.step.skill === "SoberSorrow5Hits")
    expect(short).toHaveLength(2)
    expect(short.every(row => row.debuffs.get("UmbraBleeding")?.stack === 5)).toBe(true)
    const soberSorrow = casts.filter(row => row.step.skill === "SoberSorrow")
    expect(soberSorrow).toHaveLength(1)
    const [sixHitCast] = soberSorrow
    const sixHitDamage = sixHitCast.actions.filter(
      (action, index) =>
        action.type === "damage" && (result.actionBreakdowns[`${sixHitCast.id}:${index}`]?.total ?? 0) > 0,
    )
    expect(sixHitDamage).toHaveLength(6)
    const combo = result.timeline.find(
      row => row.step.skill === "SoberSorrowResolve" && row.sourceRowId === sixHitCast.id,
    )
    expect(combo?.startTime).toBeCloseTo(sixHitCast.startTime + sixHitCast.effectiveCastTime, 8)
    const smolder = result.timeline.filter(row => row.kind === "dot" && row.step.skill === "Smolder")
    expect(smolder.at(-1)!.startTime - result.anchorTime).toBeGreaterThan(59)
    for (let i = 1; i < smolder.length; i++)
      expect(smolder[i].startTime - smolder[i - 1].startTime).toBeCloseTo(0.528, 8)
  })
})
