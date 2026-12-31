import assert from "node:assert/strict"

import { expect, it } from "vitest"

import type { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { changedPresetFiles as files } from "./helpers/changedPresets"
import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

type Fixture = Awaited<ReturnType<typeof loadDpsSnapshotFixtures>>[number]
type Result = ReturnType<typeof calculateRotationBaseline>

function calibrationSetup({ pathId, fixture }: Fixture) {
  const id = fixture.rotation
  let build = fixture.build
  const attack = { divinecraft: "FirePoison", script: "Wraithstrike" }
  switch (pathId) {
    case "bellstrikeBolt":
      return { build: "bolt-fully-relayed-hawkwing", divinecraft: "FirePoison", script: "Voidrot" }
    case "bellstrikeUmbra":
      return { build, divinecraft: "FirePoison", script: "Voidrot" }
    case "silkbindDeluge":
      return { build, divinecraft: "WaterFire", script: "Purewrath" }
    case "bamboocutDust":
      if (id === "dust-dummy-1-min-bp" || id === "dust-dummy-1-min-bp-iv")
        return { build: "dust-fully-relayed-min-bp", ...attack }
      return { build: "dust-fully-relayed-min", ...attack }
    case "silkbindWings":
      return { build: "wings-fully-relayed-min", ...attack }
    case "bamboocutKite":
      if (id === "dummy-1-min-iv-bp-dh") build = "kite-fully-relayed-max-bp"
      if (id === "kite-dummy-1-min-bp") build = "kite-fully-relayed-min-bp"
      return { build, ...attack }
    case "bamboocutDraught":
      if (id === "draught-dummy-1-min-bp") build = "draught-fully-relayed-min-bp"
      return { build, ...attack }
    case "silkbindJade":
      if (id === "jade-hybrid" || id === "jade-flying") build = "jade-fully-relayed-max"
      return { build, ...attack }
    case "stonesplitStrength":
      if (!id.includes("pure")) build = "mixed-fully-relayed-min"
      if (id.startsWith("mhysa-")) return { build }
      return { build, ...attack }
    case "stonesplitMight":
    case "bamboocutWind":
      return { build, ...attack }
    default:
      return { build }
  }
}

// The tank Ascent route places the marker just after a simultaneous Morale Chant proc.
function comparableDamage(entry: Fixture, result: Result) {
  if (entry.id !== "stonesplitAscent/ascent-dummy-1-min") return result.metrics.totalDamage
  const crossing = result.timeline.filter(row => row.step.skill === "AscentCangMing")[1]
  const proc = result.timeline.find(
    row => row.step.skill === "MoraleChant" && Math.abs(row.startTime - crossing.startTime - 2.5) < 1e-6,
  )
  if (!proc) return result.metrics.totalDamage
  return (
    result.metrics.totalDamage -
    proc.actions.reduce((sum, _, i) => sum + (result.actionBreakdowns[proc.id + ":" + i]?.total ?? 0), 0)
  )
}

function checkMhysaSchedule(fixed: Result) {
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

function boltHitGates(result: Result) {
  return result.timeline.flatMap(row =>
    row.actions.flatMap((action, index) => {
      const state = row.actionStates[index]
      if (action.type !== "damage" || !state) return []
      const qi = state.targetQiRatio
      return [
        [
          row.step.skill,
          row.startTime + Number(action.time ?? 0),
          // A timed marker cannot split simultaneous periodic procs. Check Jadeware on authored hits.
          row.kind === "rotation" && qi === 1,
          qi > 0.6,
          qi < 0.4,
          qi < 0.3,
          state.debuffs.has("Exhausted"),
        ],
      ]
    }),
  )
}

function jadeDamageEvents(result: Result) {
  return result.timeline.flatMap(row =>
    row.actions.flatMap((action, index) => {
      const damage = result.actionBreakdowns[row.id + ":" + index]?.total
      if (!damage) return []
      return [
        {
          skill: row.step.skill,
          time: row.startTime + Number(action.time ?? 0) - result.anchorTime,
          damage,
          exhausted: row.actionStates[index].debuffs.has("Exhausted"),
        },
      ]
    }),
  )
}

async function verifyCalibration(entry: Fixture) {
  const { buildPresetRotationBundle } = await import("@/application/graduation")
  const { calculateRotationBaseline } = await import("@/calculations/rotationCalculator")
  const { pathId, fixture, rotation } = entry
  const { build, ...setup } = calibrationSetup(entry)
  const simulate = (automaticQiDamage: boolean) => {
    const bundle = buildPresetRotationBundle(
      {
        pathId,
        ...fixture,
        ...setup,
        rotation: { ...rotation, automaticQiDamage },
        skillOverrides: {},
        previewId: null,
      },
      build,
    )
    if (!bundle) throw new Error("Cannot build calibration fixture for " + entry.id)
    return calculateRotationBaseline(bundle, true)
  }
  expect(rotation.automaticQiDamage).toBeFalsy()
  const fixed = simulate(false)
  if (pathId === "stonesplitStrength" && fixture.rotation.startsWith("mhysa-")) return checkMhysaSchedule(fixed)
  const auto = simulate(true)
  if (!auto.qiTimings) throw new Error("Automatic Qi unavailable for " + entry.id)
  const events = fixed.timeline.filter(row => row.step.event === "Qi").sort((a, b) => a.startTime - b.startTime)
  // One hit can cross several thresholds. Automatic Qi reports only the last.
  const thresholds = [0.9999, 0.5999, 0.3999, 0.2999, 0]
  let cursor = 0
  const crossings = auto.qiTimings
    .filter(marker => marker.time < auto.duration)
    .flatMap(({ time, ratio }) => {
      const end = thresholds.indexOf(ratio) + 1
      const crossed = thresholds.slice(cursor, end)
      cursor = end % thresholds.length
      return crossed.map(value => ({ time, ratio: value }))
    })
  expect(crossings.length).toBeGreaterThan(0)
  expect(events).toHaveLength(crossings.length)
  crossings.forEach(({ ratio, time }, index) => {
    const event = events[index]
    expect(event.step).toMatchObject({ targetQiRatio: ratio })
    const actual = event.startTime - fixed.anchorTime
    const context = "Qi " + ratio + " expected at " + time + " s, recorded at " + actual + " s"
    assert(actual - time >= -1e-8 && actual - time <= (event.sourceRowId ? 1e-8 : 0.0011), context)
  })
  if (pathId === "bellstrikeBolt") assert.deepEqual(boltHitGates(fixed), boltHitGates(auto))
  if (pathId === "silkbindJade") assert.deepEqual(jadeDamageEvents(fixed), jadeDamageEvents(auto))
  expect(comparableDamage(entry, fixed)).toBeCloseTo(comparableDamage(entry, auto), 6)
}

const fixtures = files.length ? await loadDpsSnapshotFixtures("19") : []
it.skipIf(!files.length).each(files.length ? files : ["no changed presets"])(
  "validates Qi calibration for %s",
  async file => {
    const matches = fixtures.filter(
      entry => "data/rotation/" + entry.buildGroup + "/" + entry.fixture.rotation + ".json" === file,
    )
    assert(matches.length, "No preset fixture for " + file)
    await Promise.all(matches.map(verifyCalibration))
  },
)
