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
    const { timeline, duration, metrics, actionBreakdowns } = calculateRotationBaseline(bundle)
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
        ? [{ time: row.startTime - battleStart, ratio: row.step.targetQiRatio, timed: "startTime" in row.step }]
        : [],
    )
    const crossings = simulated.qiTimings!.filter(marker => marker.time < duration)
    expect(events.map(event => event.ratio)).toEqual(crossings.map(marker => marker.ratio))
    events.forEach((event, index) => {
      const time = crossings[index].time
      // Indirect hits without a direct attachment use the next millisecond beyond the 0.1 ms tolerance.
      const indirect = rotation === dawn ? time + 0.001 : (Math.floor(time * 1000 + 0.1) + 1) / 1000
      const expected = event.timed ? indirect : time
      expect(event.time).toBeCloseTo(expected, 5)
    })
    expect(specials[0].debuffs.has("InkRhyme")).toBe(true)
    expect(specials.every(row => row.buffs.has("Cloudshear"))).toBe(true)
    const skills = casts.filter(row => row.step.type === "skill")
    expect(duration).toBe(60)
    function checkDawnsun() {
      expect(rotation.infiniteVitality).toBe(false)
      for (const row of casts.filter(row => row.resourceConsumption?.Vitality)) {
        expect(row.resources.Vitality).toBeGreaterThanOrEqual(row.resourceConsumption!.Vitality!)
      }
      const early = specials.filter((row, i) => i > 0 && row.startTime - specials[i - 1].startTime < 20)
      expect(early).toHaveLength(1)
      const ping = rotation.ping / 1000
      for (const [index, ripple] of specials.entries()) {
        if (index === 0 || ripple === early[0]) continue
        expect(ripple.startTime - specials[index - 1].startTime).toBeCloseTo(20 + ping, 6)
      }
      const resetCast = skills[skills.indexOf(early[0]) - 1]
      expect(["CranesCry", "RibbonHeavyComboVC"]).toContain(resetCast.step.skill)
      expect(resetCast.debuffs.has("Exhausted")).toBe(true)
      expect(early[0].startTime - resetCast.startTime).toBeCloseTo(resetCast.effectiveCastTime! + ping, 6)
      expect(rotation.targetAutoAttack).toBe(false)
      const attackResponses = new Set([
        "PerfectDodge",
        "PerfectDodgeSuccess",
        "DeflectSuccessful",
        "DeflectSuccess",
        "DefenseSuccess",
      ])
      expect(
        timeline.filter(
          row =>
            row.step.event === "TakeDamage" ||
            attackResponses.has(row.step.skill ?? "") ||
            row.buffs.has("MysteryDMGBoost"),
        ),
      ).toHaveLength(0)
      const strikes = skills
        .filter(row => row.step.skill?.startsWith("DrunkenPoet"))
        .flatMap(row => row.actions.filter(action => action.type === "damage"))
      const explosions = timeline.filter(row => row.step.skill === "CombustionExplosion")
      expect(strikes.length).toBeGreaterThan(0)
      expect(explosions).toHaveLength(strikes.length)
      for (const explosion of explosions) expect(actionBreakdowns[`${explosion.id}:0`]?.total).toBeGreaterThan(0)
      const enhanced = timeline.filter(row => row.step.skill === "JadebreakerEnhanced")
      expect(enhanced).toHaveLength(0)
      for (const breath of skills.filter(row => row.step.skill?.startsWith("DragonsBreath"))) {
        expect(breath.distance).toBeLessThanOrEqual(5.15)
      }
      for (const row of [...skills, ...enhanced].filter(
        row => row.startTime >= battleStart || row.step.skill !== "NorthwindSweep",
      )) {
        const hits = row.actions.flatMap((action, index) => (action.type === "damage" ? [index] : []))
        for (const index of hits) expect(actionBreakdowns[`${row.id}:${index}`]?.total).toBeGreaterThan(0)
      }
    }
    if (rotation === dawn) return checkDawnsun()
    const followingHeavy = skills.flatMap((row, index) =>
      row.step.skill === "RibbonHeavyComboVC" ? [skills[index + 1]] : [],
    )
    expect(followingHeavy).toHaveLength(4)
    expect(followingHeavy.every(row => row.distance === 1)).toBe(true)
    for (const row of skills.filter(row => row.step.skill === "RibbonHeavyComboVC")) {
      expect(row.walkSpeed).toBeUndefined()
    }
    for (const toad of skills.filter(row => row.step.skill === "LeapingToad")) {
      expect(actionBreakdowns[`${toad.id}:2`]?.total).toBeGreaterThan(0)
      expect(actionBreakdowns[`${toad.id}:3`]?.total).toBeGreaterThan(0)
    }
    const volleys = casts.filter(row => row.step.skill?.startsWith("BurstingNine"))
    expect(volleys).toHaveLength(2)
    for (const volley of volleys) {
      const hits = volley.actions.flatMap((action, index) =>
        action.type === "damage" && volley.actionStates[index]?.combatOrder !== undefined
          ? [volley.actionStates[index].distance]
          : [],
      )
      expect(hits).toHaveLength(14)
      expect(hits[0]).toBeGreaterThan(volley.distance)
      expect(hits[7]).toBeLessThan(hits[0])
    }
  },
)
