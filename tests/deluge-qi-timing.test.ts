import paths from "@gamedata/path.json"
import regularFire from "@gamedata/rotation/silkbind-deluge/dummy-1-min-regular-fire.json"
import smolder from "@gamedata/rotation/silkbind-deluge/dummy-1-min-smolder.json"
import wtsTeam from "@gamedata/rotation/silkbind-deluge/dummy-1-min-wts-team.json"
import wts from "@gamedata/rotation/silkbind-deluge/dummy-1-min-wts.json"
import { assert, describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { migrateRotation } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { type RotationRecord } from "@/calculations/rotationTimeline"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
import { rotationInterrupts } from "@/skillInterrupts"

describe("Deluge Qi timing", () => {
  it.each([
    { name: "Regular Fire", rotation: regularFire },
    { name: "Smolder", rotation: smolder },
    { name: "World to Sword", rotation: wts },
    { name: "World to Sword Team", rotation: wtsTeam },
  ])("$name funds the opener, avoids incoming attacks and breaks Qi at default ping", ({ rotation: preset }) => {
    const rotation = migrateRotation({ ...preset, ping: 40 } as RotationRecord)
    const build = (rotation: RotationRecord) =>
      buildPresetRotationBundle(
        {
          pathId: "silkbindDeluge",
          martialArts: ["panaceaFan", "soulshadeUmbrella"],
          rotation,
          breakthrough: "19",
          food: "SimmeringFishSlices",
          divinecraft: "FirePoison",
          script: "Purewrath",
          globalDebuffs: { ...defaultGlobalDebuffs },
          skillOverrides: {},
          previewId: null,
        },
        paths.silkbindDeluge.defaultBuild,
      )
    const bundle = build(rotation)
    expect(bundle).toBeDefined()
    const calibration = structuredClone(rotation)
    const opener = calibration.steps[rotation.start!.step]
    calibration.automaticQiDamage = true
    calibration.steps = calibration.steps.filter(step => step.type !== "event" || step.event !== "Qi")
    calibration.start!.step = calibration.steps.indexOf(opener)
    const { timeline, metrics } = calculateRotationBaseline(bundle!)
    expect(rotationInterrupts(rotation.steps, bundle!.timeline.skills, "panaceaFan", timeline).invalidSteps).toEqual(
      new Set(),
    )
    expect(
      timeline.filter(row => row.invalidCombo || (row.step.event === "Delay" && row.step.automatic === "requirement")),
    ).toHaveLength(0)
    // A strike and its triggered explosion can fall on opposite sides of the break.
    expect(metrics.totalDamage).toBe(calculateRotationBaseline(build(calibration)!).metrics.totalDamage)
    for (const row of timeline) {
      row.actions.forEach((action, index) => {
        if (action.type !== "consumeResource" || action.value !== "Vitality" || !row.actionStates[index]) return
        assert(
          row.actionStates[index].resources.Vitality >= Number(action.amount),
          `${row.id} action ${index} cannot pay its Vitality cost.`,
        )
      })
    }
    const anchor = timeline.find(row => row.rotationIndex === (rotation.start?.step ?? 0))!
    expect(anchor.resources.Dew).toBe(100)
    const startTime =
      anchor.startTime + (rotation.start?.action === undefined ? 0 : Number(anchor.actions[rotation.start.action].time))
    const ordered = timeline
      .filter(row => row.kind === "rotation" && row.step.type === "skill" && !row.skipped)
      .sort((a, b) => (a.rotationIndex ?? 0) - (b.rotationIndex ?? 0))
    const breeze = ordered.find(row => row.step.skill === "SereneBreeze")!
    const procTime = breeze.startTime + breeze.effectiveCastTime
    for (const row of ordered.filter(row => row.startTime < procTime - 1e-8)) {
      expect(row.buffs.has("SeasonalEdgeCooldown")).toBe(false)
    }
    const nextCast = ordered[ordered.indexOf(breeze) + 1]
    expect(nextCast.buffs.get("SeasonalEdgeCooldown")?.expiresAt).toBeCloseTo(procTime + 30)
    if (preset === wts || preset === wtsTeam) {
      const firstCloud = ordered.find(row => row.step.skill?.startsWith("EndlessCloud"))!
      assert(
        firstCloud.resources.Dew >= firstCloud.resourceConsumption!.Dew,
        "The first Endless Cloud must be fully funded.",
      )
      assert(
        !timeline.some(
          row =>
            row.startTime < firstCloud.startTime &&
            row.step.type === "event" &&
            row.step.event === "Delay" &&
            row.step.automatic === "requirement",
        ),
        "The opener must fund the first Endless Cloud without a resource wait.",
      )
    }
    const attacks = timeline.filter(row => row.step.type === "event" && row.step.event === "TakeDamage")
    expect(timeline.some(row => row.step.event === "Delay" && row.step.automatic === "attack")).toBe(false)
    const responses = timeline.filter(
      row => row.step.skill === "DeflectSuccess" || row.step.skill === "PerfectDodgeSuccess",
    )
    expect(responses).toHaveLength(10)
    expect(new Set(responses.map(row => row.startTime)).size).toBe(10)
    for (const response of responses) {
      const input = response.step.skill === "PerfectDodgeSuccess" ? "Dodge" : "Deflect"
      const attack = attacks.find(row => Math.abs(row.startTime - response.startTime) < 1e-8)
      expect(attack?.actions.find(action => action.type === "takeDamage")?.damage).toBe(0)
      expect(
        ordered.some(
          row =>
            row.step.skill === input &&
            row.startTime <= response.startTime &&
            response.startTime <= row.startTime + row.effectiveCastTime,
        ),
      ).toBe(true)
    }
    const qiRows = timeline.filter(
      row => row.kind === "rotation" && row.step.type === "event" && row.step.event === "Qi",
    )
    const exhausted = qiRows.find(
      row => row.step.type === "event" && row.step.event === "Qi" && row.step.targetQiRatio === 0,
    )!
    expect(exhausted.startTime).toBeGreaterThan(startTime)
    expect(exhausted.startTime - startTime).toBeLessThan(60)
    expect(qiRows.every(row => row.actions.some(action => action.type === "setQi"))).toBe(true)
  })
})
