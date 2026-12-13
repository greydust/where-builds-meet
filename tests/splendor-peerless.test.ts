import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotCases } from "./helpers/dps-snapshot-fixtures"

it("keeps all 84 Splendor waves within one minute without Peerless Stance on the dummy", async () => {
  const cases = (await loadDpsSnapshotCases()).filter(entry => entry.pathId === "bellstrikeSplendor")
  expect(new Set(cases.map(entry => entry.fixture.ping))).toEqual(new Set([40, 25]))
  for (const entry of cases) {
    const bundle = buildPresetRotationBundle(
      { pathId: entry.pathId, ...entry.fixture, rotation: entry.rotation, skillOverrides: {}, previewId: null },
      entry.fixture.build,
    )!
    bundle.timeline.collectInterruptTimes = true
    const result = calculateRotationBaseline(bundle, true)
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    expect(casts.filter(row => row.skipped || row.invalidCombo)).toHaveLength(0)
    for (const sword of result.timeline.filter(row => row.step.skill === "VagrantSword2")) {
      expect(sword.baseResourceConsumption?.Endurance).toBeCloseTo(20, 6)
    }
    for (const row of result.timeline.filter(row => row.baseResourceConsumption?.Vitality)) {
      expect(row.resources.Vitality).toBeGreaterThanOrEqual(row.baseResourceConsumption!.Vitality)
    }
    const hits = result.timeline.flatMap(row =>
      row.step.skill === "VagrantSword2"
        ? row.actions.flatMap((action, index) => {
            const time = row.startTime + Number(action.time ?? 0) - result.anchorTime
            return action.type === "damage" &&
              (result.actionBreakdowns[`${row.id}:${index}`]?.total ?? 0) > 0 &&
              time >= 0 &&
              time <= result.duration
              ? [time]
              : []
          })
        : [],
    )
    expect(hits).toHaveLength(84)
    expect(hits.at(-1)).toBeCloseTo(entry.fixture.ping === 25 ? 59.876 : 59.473, 6)
    const damageHits = (skill: string) =>
      result.timeline.flatMap(row =>
        row.step.skill === skill ? row.actions.filter(action => action.type === "damage") : [],
      )
    expect(damageHits("QiankunsLock")).toHaveLength(0)
    expect(damageHits("QiankunsLockCancel")).toHaveLength(0)
    expect(damageHits("DauntingStrikeCancel")).toHaveLength(entry.fixture.ping === 25 ? 5 : 4)
    expect(result.duration).toBeCloseTo(60, 8)
    for (const row of result.timeline) {
      expect(row.buffs.has("PeerlessStance")).toBe(false)
      for (const state of Object.values(row.actionStates)) expect(state.buffs.has("PeerlessStance")).toBe(false)
    }
  }
})
