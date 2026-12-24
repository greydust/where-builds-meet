import { describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

async function calculateUmbraPreset(rotationId: string, automaticQiDamage = false) {
  const entry = (await loadDpsSnapshotFixtures("19")).find(entry => entry.id === `bellstrikeUmbra/${rotationId}`)!
  const bundle = buildPresetRotationBundle(
    {
      pathId: entry.pathId,
      ...entry.fixture,
      divinecraft: "FirePoison",
      script: "Voidrot",
      rotation: { ...entry.rotation, automaticQiDamage },
      skillOverrides: {},
      previewId: null,
    },
    entry.fixture.build,
  )!
  return calculateRotationBaseline(bundle, true)
}

describe("Umbra preset endings", () => {
  it("leaves room for every Sword Charged in the 40 BB preset", async () => {
    const result = await calculateUmbraPreset("dummy-1-min-38-bb")
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    const charges = casts.filter(row => row.step.skill?.startsWith("SecondTrackSlash1"))
    expect(charges.length).toBeGreaterThan(0)
    for (const charge of charges) {
      const index = casts.indexOf(charge)
      const previous = casts[index - 1]
      const fullSpecial = previous.step.skill === "InnerBalanceStrikeIII1" && previous.effectiveCastTime >= 1.4 - 1e-8
      const retreat = charge.startTime - previous.startTime - previous.effectiveCastTime
      expect(fullSpecial || retreat >= 0.5 - 1e-8).toBe(true)
    }
    expect(charges[0].distance).toBeCloseTo(8.9, 8)
  })

  it.each([
    ["dummy-1-min-37-bb-dh", 38],
    ["dummy-1-min-38-bb", 40],
  ] as const)(
    "finishes %s by 59.5 seconds with every intended hit and calibrated Qi crossing",
    async (rotationId, burstCount) => {
      const result = await calculateUmbraPreset(rotationId)
      const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
      const tail = casts.slice(-4)
      for (let i = 1; i < tail.length; i++) {
        const previousEnd = tail[i - 1].startTime + tail[i - 1].effectiveCastTime
        const inputGap = tail[i].startTime - previousEnd
        expect(inputGap).toBeGreaterThanOrEqual(-1e-10)
        expect(inputGap).toBeLessThanOrEqual(0.04 + 1e-10)
      }

      const last = tail.at(-1)!
      expect(last.step.skill).toBe("InnerBalanceStrikeIII1")
      const hits = last.actions.flatMap((action, index) =>
        action.type === "damage" && (result.actionBreakdowns[`${last.id}:${index}`]?.total ?? 0) > 0
          ? [last.startTime + Number(action.time)]
          : [],
      )
      expect(hits).toHaveLength(4)
      expect(hits.every(time => time < result.anchorTime + 60)).toBe(true)
      expect(result.duration).toBe(60)
      const automatic = await calculateUmbraPreset(rotationId, true)
      expect(result.metrics.totalDamage).toBe(automatic.metrics.totalDamage)
      const crossings = automatic.qiTimings!
      const markers = result.timeline
        .flatMap(row => (row.step.event === "Qi" ? [{ row, ratio: row.step.targetQiRatio }] : []))
        .sort((a, b) => a.row.startTime - b.row.startTime)
      expect(markers).toHaveLength(crossings.length)
      for (const [index, { row: marker, ratio }] of markers.entries()) {
        const crossing = crossings[index]
        expect(ratio).toBe(crossing.ratio)
        const nextMillisecond = (Math.floor((crossing.time + 0.0001) * 1000) + 1) / 1000
        expect(marker.startTime - result.anchorTime).toBeCloseTo(
          marker.sourceRowId ? crossing.time : nextMillisecond,
          8,
        )
      }
      for (const { row: marker } of markers.filter(({ row }) => row.sourceRowId)) {
        const source = casts.find(cast => cast.id === marker.sourceRowId)!
        expect(
          source.actions.some(
            action =>
              action.type === "damage" && Math.abs(source.startTime + Number(action.time) - marker.startTime) < 1e-8,
          ),
        ).toBe(true)
      }
      const battleEnd = result.anchorTime + result.duration
      const ghostly = casts.findIndex(row => row.step.skill === "GhostlyStepsUmbra")
      const slashes = casts.filter(row => row.step.skill?.startsWith("InnerTrackSlash"))
      const firstSlash = slashes[0]
      const dragonHead = rotationId.includes("-dh")
      const landedHits = (cast: (typeof casts)[number]) =>
        cast.actions.filter(
          (action, index) =>
            action.type === "damage" && (result.actionBreakdowns[`${cast.id}:${index}`]?.total ?? 0) > 0,
        ).length
      expect(slashes.map(landedHits)).toEqual(dragonHead ? [7, 5, 7] : [7, 2, 7, 7])
      const volleys = casts.filter(cast => cast.step.skill === "BurstingNine2Shots7Hits")
      expect(volleys.map(landedHits)).toEqual(dragonHead ? [] : [14])
      const expectedHits: Record<string, number> = {
        SecondTrackSlash1: 4,
        SecondTrackSlash1Cancel: 4,
        CrisscrossInnerBalanceStrikeIII: 1,
        CrisscrossSecondTrackSlash1: 1,
        SweepAllFull: 1,
        DragonsBreathSmolder1: 1,
        DragonHeadTide: 1,
        SoberSorrow5Hits: 5,
        SoberSorrow5Hits10Combos: 5,
      }
      for (const cast of casts.filter(row => row.step.skill && row.step.skill in expectedHits)) {
        expect(landedHits(cast)).toBe(expectedHits[cast.step.skill!])
      }
      expect(casts[ghostly].startTime).toBeGreaterThanOrEqual(
        firstSlash.startTime + firstSlash.effectiveCastTime - 1e-8,
      )
      const flutes = casts.flatMap((row, index) => (row.step.skill === "FluteOfTheTidesCancel" ? [index] : []))
      expect(flutes).toHaveLength(3)
      for (const index of flutes) expect(casts[index + 1].step.skill).toBe("Deflect")
      expect(ghostly).toBe(casts.indexOf(firstSlash) + 1)

      const dragons = casts.filter(row => row.step.skill === "DragonHeadTide")
      expect(dragons).toHaveLength(dragonHead ? 1 : 0)
      for (const dragon of dragons) {
        const hit = dragon.actions.findIndex(action => action.type === "damage")
        expect(dragon.effectiveCastTime).toBeCloseTo(5.8, 8)
        expect(dragon.actionStates[hit].debuffs.has("Exhausted")).toBe(true)
        expect(dragon.actionStates[hit].buffs.has("Flute")).toBe(true)
      }
      const bursts = result.timeline.filter(row => row.step.skill === "BloodBurstDamage" && row.startTime < battleEnd)
      expect(bursts).toHaveLength(burstCount)
      const deadline = 59.5
      expect(last.startTime + last.effectiveCastTime - result.anchorTime).toBeLessThanOrEqual(deadline)
      expect(bursts.at(-1)!.startTime - result.anchorTime).toBeLessThanOrEqual(deadline)
      for (const burst of bursts.slice(0, 2)) {
        const hit = burst.actions.findIndex(action => action.type === "damage")
        expect(burst.actionStates[hit].buffs.has("EmpoweredRiverFlow")).toBe(true)
        expect(burst.actionStates[hit].debuffs.get("SoulShaken")?.stack).toBe(5)
      }

      expect(casts.filter(cast => cast.skipped || cast.invalidCombo)).toHaveLength(0)
      const specials = casts.filter(cast => cast.step.skill === "InnerBalanceStrikeIII1")
      expect(Math.min(...specials.map(cast => cast.resources.Endurance))).toBeGreaterThanOrEqual(50)
      for (const cast of specials) {
        const canceled = cast.step.type === "skill" && cast.step.interruptAt !== undefined
        expect(landedHits(cast)).toBe(canceled ? 3 : 4)
      }
      for (const cast of casts) {
        const enduranceCost = cast.actions.reduce((cost, action, index) => {
          if (action.type !== "consumeResource" || action.value !== "Endurance" || typeof action.amount !== "number")
            return cost
          if (action.creditResourceSpend === false || cast.actionStates[index]?.combatOrder === undefined) return cost
          return cost + action.amount
        }, 0)
        expect(cast.baseResourceConsumption?.Endurance ?? 0).toBeCloseTo(enduranceCost, 6)
      }
      const smolder = result.timeline.filter(row => row.kind === "dot" && row.step.skill === "Smolder")
      expect(smolder.at(-1)!.startTime - result.anchorTime).toBeGreaterThan(59)
      for (let i = 1; i < smolder.length; i++)
        expect(smolder[i].startTime - smolder[i - 1].startTime).toBeCloseTo(0.528, 8)
    },
  )
})
