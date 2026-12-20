import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { damagePerSecond } from "@/calculations/rotationMetrics"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it.each(["bellstrikeBolt/bolt-dummy-1-min", "stonesplitStrength/mixed-dummy-1-min"])(
  "matches the worker DPS and per-skill breakdown through the last frame of %s",
  async id => {
    const { pathId, fixture, rotation } = (await loadDpsSnapshotFixtures("19")).find(entry => entry.id === id)!
    const bundle = buildPresetRotationBundle(
      { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
      fixture.build,
    )!
    bundle.timeline.collectPlayback = true
    bundle.timeline.rotation.targetHP = 12345678
    const { timeline, metrics, duration } = calculateRotationBaseline(bundle, true)
    const stats = timeline[0].playback!.stats!
    expect(stats.target.level).toBe(bundle.enemy.level)
    expect(stats.target.maxHP).toBe(12345678)
    expect(stats.start).toBeCloseTo(timeline[0].timelineEndTime! - duration)
    expect(stats.totals.length).toBeGreaterThan(1)
    expect(stats.totals[0].time).toBeGreaterThanOrEqual(stats.start)
    expect(stats.totals.every((hit, i) => i === 0 || hit.time >= stats.totals[i - 1].time - 1e-9)).toBe(true)
    expect(damagePerSecond(stats.totals.at(-1)!.damage, duration)).toBeCloseTo(metrics.dps, 7)
    for (const group of metrics.breakdown.groupedSkills) {
      const series = stats.skills.find(skill => skill.id === group.id)!
      expect(series.totals.at(-1)?.damage ?? 0).toBeCloseTo(group.damage, 5)
    }
  },
)
