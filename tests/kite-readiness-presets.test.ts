import bp from "@gamedata/rotation/bamboocut-kite/dummy-1-min-iv-bp.json"
import finiteBP from "@gamedata/rotation/bamboocut-kite/kite-dummy-1-min-bp.json"
import finite from "@gamedata/rotation/bamboocut-kite/kite-dummy-1-min.json"
import { assert, describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import { defaultGlobalDebuffs } from "@/globalDebuffs"

import { loadDpsSnapshotCases } from "./helpers/dps-snapshot-fixtures"

function calculateKite(rotation: RotationRecord, build: string, calibrated = false) {
  const bundle = buildPresetRotationBundle(
    {
      pathId: "bamboocutKite",
      martialArts: ["heavenwill", "skygrasp"],
      rotation,
      breakthrough: calibrated ? "19" : "17",
      food: "SimmeringFishSlices",
      divinecraft: calibrated ? "FirePoison" : "Fire",
      script: calibrated ? "Wraithstrike" : "None",
      globalDebuffs: { ...defaultGlobalDebuffs },
      skillOverrides: {},
      previewId: null,
    },
    build,
  )
  expect(bundle).toBeDefined()
  return calculateRotationBaseline(bundle!)
}
describe("Kite preset release readiness", () => {
  it("all supported builds land all enhanced Ends with legal resource generators before cutoff", async () => {
    const cases = (await loadDpsSnapshotCases()).filter(entry => entry.pathId === "bamboocutKite")
    expect(cases.length).toBeGreaterThan(0)
    for (const { id, pathId, rotation, fixture } of cases) {
      const bundle = buildPresetRotationBundle(
        { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
        fixture.build,
      )!
      const result = calculateRotationBaseline(bundle)
      const casts = result.timeline.filter(
        row => row.kind === "rotation" && row.step.type === "skill" && row.step.skill?.startsWith("VileCondemned"),
      )
      expect(casts).toHaveLength(["kite-dummy-1-min", "kite-dummy-1-min-bp"].includes(fixture.rotation) ? 4 : 3)
      for (const [index, row] of casts.entries()) {
        const hit = row.actions.find(action => action.phyCoef === 11.7527)
        expect(hit).toBeDefined()
        expect(hit!.type).toBe("damage")
        expect(row.startTime + Number(hit!.time) - result.anchorTime).toBeLessThan(result.duration)
        const damageIndex = row.actions.findIndex(action => action.type === "damage")
        const bonus = row.actionModifierEffects?.[damageIndex]?.some(effect => effect.baseDMGBonus === 0.3)
        assert(bonus === true, id + ": every End must carry the four-HW enhancement.")
        expect(row.resourceConsumption?.HeavensWill).toBe(4)
        expect(row.actionStates[damageIndex].debuffs.get("SoaringHighEndVulnerability")?.stack ?? 0).toBe(
          Math.min(index, 2),
        )
      }
      let declared = false
      for (const row of result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")) {
        switch (row.step.skill) {
          case "HeavenwillDeclared":
            declared = true
            break
          case "CelestialMandate":
            assert(declared, id + ": Mandate requires an unused Heavenwill Declared.")
            declared = false
            break
          case "RighteousReign5thHit":
            assert(row.buffs.get("HeavenwillLightCombo")?.stack === 5, id + ": A5 requires stage 5.")
            break
          case "RighteousReign6thHitCancel":
            assert(row.buffs.get("HeavenwillLightCombo")?.stack === 6, id + ": A6 requires stage 6.")
            break
        }
      }
    }
  })
})

it("Kite BP uses ordinary Dodge to align with the first dummy attack", () => {
  const result = calculateKite({ ...bp, ping: 40 } as RotationRecord, "kite-fully-relayed-min-bp")
  const dodge = result.timeline.find(
    row => row.kind === "rotation" && row.step.type === "skill" && row.step.skill === "Dodge",
  )!
  const success = result.timeline.find(row => row.step.type === "skill" && row.step.skill === "PerfectDodgeSuccess")!
  expect(dodge.startTime - result.anchorTime).toBeLessThan(5.5)
  expect(dodge.startTime + dodge.effectiveCastTime - result.anchorTime).toBeGreaterThan(5.5)
  expect(success.startTime - result.anchorTime).toBeCloseTo(5.5)
  expect(success.sourceRowId).toBe(dodge.id)
  const attacks = result.timeline.filter(
    row =>
      row.step.type === "event" &&
      row.step.event === "TakeDamage" &&
      Math.abs(row.startTime - result.anchorTime - 5.5) < 1e-8,
  )
  expect(attacks).toHaveLength(2)
  expect(attacks.every(row => row.actions.find(action => action.type === "takeDamage")?.damage === 0)).toBe(true)
})

it.each([
  { preset: finite, build: "kite-fully-relayed-min" },
  { preset: finiteBP, build: "kite-fully-relayed-min-bp" },
])("replays finite Kite Qi crossings including recovery at BT19 with $build", ({ preset, build }) => {
  const rotation = preset as RotationRecord
  const fixed = calculateKite(rotation, build, true)
  const auto = calculateKite({ ...rotation, automaticQiDamage: true }, build, true)
  const markers = fixed.timeline.filter(row => row.step.event === "Qi")
  expect(markers).toHaveLength(auto.qiTimings!.length)
  auto.qiTimings!.forEach(({ time, ratio }, i) => {
    expect(markers[i].step).toMatchObject({ targetQiRatio: ratio })
    const offset = markers[i].startTime - fixed.anchorTime - time
    expect(offset).toBeGreaterThan(0)
    expect(offset).toBeLessThanOrEqual(0.0011)
  })
  expect(fixed.metrics.totalDamage).toBe(auto.metrics.totalDamage)
})
