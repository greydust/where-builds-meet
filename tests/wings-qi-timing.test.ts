import dawn from "@gamedata/rotation/silkbind-wings/wings-dummy-1-min-dawnsun.json"
import jade from "@gamedata/rotation/silkbind-wings/wings-dummy-1-min-jadebreaker.json"
import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import { defaultGlobalDebuffs } from "@/globalDebuffs"

it("applies Perfect Rhythm to the graded Jadebreaker hits and increases their automatic Qi damage", () => {
  const bundle = buildPresetRotationBundle(
    {
      pathId: "silkbindWings",
      martialArts: ["museflowWaistDrum", "willowbendFan"],
      rotation: { ...jade, ping: 24, automaticQiDamage: true } as RotationRecord,
      breakthrough: "19",
      globalDebuffs: { ...defaultGlobalDebuffs },
      food: "SimmeringFishSlices",
      script: "Wraithstrike",
      divinecraft: "FirePoison",
      skillOverrides: {},
      previewId: null,
    },
    "wings-fully-relayed-min",
  )!
  const skills = { ...bundle.timeline.skills }
  for (const id of ["RippleJadebreaker", "JadebreakerEnhanced"]) {
    const skill = skills[id]
    const actions = skill.action as { modifier?: unknown }[]
    skills[id] = { ...skill, action: actions.map(({ modifier: _modifier, ...action }) => action) }
  }
  const perfect = calculateRotationBaseline(bundle)
  const ungraded = calculateRotationBaseline({ ...bundle, timeline: { ...bundle.timeline, skills } })
  const ripple = perfect.timeline.find(row => row.step.skill === "RippleJadebreaker")!
  const enhanced = perfect.timeline.find(
    row => row.step.skill === "JadebreakerEnhanced" && row.sourceRowId === ripple.id,
  )!
  const [selection, ...graded] = [ripple, enhanced].flatMap(row =>
    row.actions.flatMap((action, index) => (action.type === "damage" ? [`${row.id}:${index}`] : [])),
  )
  expect(perfect.actionBreakdowns[selection].total).toBe(ungraded.actionBreakdowns[selection].total)
  expect(graded).toHaveLength(4)
  for (const id of graded) {
    expect(perfect.actionBreakdowns[id].total).toBeGreaterThan(ungraded.actionBreakdowns[id].total)
  }
  const secondFinisher = enhanced.actions.findLastIndex(action => action.type === "damage")
  const ungradedFinisher = ungraded.timeline.find(row => row.id === enhanced.id)!
  expect(enhanced.actionStates[secondFinisher].targetQiRatio).toBeLessThan(
    ungradedFinisher.actionStates[secondFinisher].targetQiRatio,
  )
})

it.each([
  { rotation: jade, resetAfter: 2 },
  { rotation: dawn, resetAfter: 3 },
])(
  "uses calibrated exhaustion to reset Ripple after cast $resetAfter in $rotation.name",
  ({ rotation, resetAfter }) => {
    const bundle = buildPresetRotationBundle(
      {
        pathId: "silkbindWings",
        martialArts: ["museflowWaistDrum", "willowbendFan"],
        rotation: rotation as RotationRecord,
        breakthrough: "19",
        globalDebuffs: { ...defaultGlobalDebuffs },
        food: "SimmeringFishSlices",
        script: "Wraithstrike",
        divinecraft: "FirePoison",
        skillOverrides: {},
        previewId: null,
      },
      "wings-fully-relayed-min",
    )!
    const { timeline, duration, metrics } = calculateRotationBaseline(bundle)
    const casts = timeline.filter(row => row.kind === "rotation" && !row.skipped)
    const specials = casts.filter(row => row.step.skill?.startsWith("Ripple"))
    expect(specials.map(row => row.resourceConsumption?.NobleWill)).toEqual([100, 100, 100, 100])
    const before = specials[resetAfter - 1]
    const after = specials[resetAfter]
    const reset = casts.find(
      row => row.step.skill === "CranesCry" && row.startTime > before.startTime && row.startTime < after.startTime,
    )!
    expect(reset.debuffs.has("Exhausted")).toBe(true)
    expect(after.startTime - before.startTime).toBeLessThan(20)
    const simulated = calculateRotationBaseline({
      ...bundle,
      timeline: { ...bundle.timeline, rotation: { ...bundle.timeline.rotation, automaticQiDamage: true } },
    })
    expect(metrics.totalDamage).toBe(simulated.metrics.totalDamage)
    const battleStart = timeline.find(row => row.battleStartTime !== undefined)!.battleStartTime!
    const events = timeline.flatMap(row =>
      row.step.type === "event" && row.step.event === "Qi"
        ? [{ time: row.startTime - battleStart, ratio: row.step.targetQiRatio }]
        : [],
    )
    const crossings = simulated.qiTimings!.filter(marker => marker.time < duration)
    expect(events.map(event => event.ratio)).toEqual(crossings.map(marker => marker.ratio))
    events.forEach((event, index) => {
      const time = crossings[index].time
      // Post-recovery indirect hits use the first millisecond beyond the timeline's 0.1 ms tolerance.
      const afterRecovery = event.ratio === 0.9999 && index > 0
      const expected = afterRecovery ? (Math.floor(time * 1000 + 0.1) + 1) / 1000 : time
      expect(event.time).toBeCloseTo(expected, 5)
    })
    expect(specials[0].debuffs.has("InkRhyme")).toBe(true)
    expect(specials.every(row => row.buffs.has("Cloudshear"))).toBe(true)
    const skills = casts.filter(row => row.step.type === "skill")
    const followingHeavy = skills.flatMap((row, index) =>
      row.step.skill === "RibbonHeavyComboVC" ? [skills[index + 1]] : [],
    )
    expect(followingHeavy).toHaveLength(4)
    expect(followingHeavy.every(row => row.distance === 1)).toBe(true)
    const volleys = casts.filter(row => row.step.skill?.startsWith("BurstingNine"))
    expect(volleys).toHaveLength(2)
    for (const volley of volleys) {
      const hits = volley.actions.flatMap((action, index) =>
        action.type === "damage" && volley.actionStates[index]?.combatOrder !== undefined
          ? [volley.actionStates[index].distance]
          : [],
      )
      expect(hits).toHaveLength(14)
      expect(new Set(hits)).toEqual(new Set([1]))
    }
    expect(duration).toBe(60)
  },
)
