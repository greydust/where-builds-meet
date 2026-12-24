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

const build = (rotation: RotationRecord) =>
  buildPresetRotationBundle(
    {
      pathId: "silkbindDeluge",
      martialArts: ["panaceaFan", "soulshadeUmbrella"],
      rotation,
      breakthrough: "19",
      food: "SimmeringFishSlices",
      divinecraft: "WaterFire",
      script: "Purewrath",
      globalDebuffs: { ...defaultGlobalDebuffs },
      skillOverrides: {},
      previewId: null,
    },
    paths.silkbindDeluge.defaultBuild,
  )

it("shares Serene Breeze's max-tier cooldown across a weapon swap", () => {
  const rotation = migrateRotation({
    ...regularFire,
    start: { step: 0, action: 0 },
    steps: [
      { type: "skill", skill: "SereneBreeze" },
      { type: "event", event: "Delay", duration: 22 },
      { type: "event", event: "MartialArt", martialArt: "soulshadeUmbrella", before: { action: "start" } },
      { type: "skill", skill: "SereneBreeze" },
    ],
  } as RotationRecord)
  const casts = calculateRotationBaseline(build(rotation)!).timeline.filter(row => row.step.skill === "SereneBreeze")
  expect(casts).toHaveLength(2)
  expect(casts[1].startTime - casts[0].startTime).toBeCloseTo(30, 6)
})

describe("Soulshade Hidden Sword", () => {
  const simulate = (...ids: string[]) => {
    const rotation = migrateRotation({
      ...regularFire,
      ping: 40,
      start: { step: 0, action: 0 },
      steps: ids.map(skill => ({ type: "skill", skill })),
    } as RotationRecord)
    return calculateRotationBaseline(build(rotation)!)
  }
  it.each([
    "HiddenSwordLight",
    "HiddenSwordHeavy",
    "HiddenSwordAirborneLight",
    "HiddenSwordJumpStrike",
    "HiddenSwordCharged",
  ])("%s requires deployment and lands after it", skill => {
    const unavailable = simulate(skill)
    expect(unavailable.timeline.find(row => row.step.skill === skill)?.invalidCombo).toBe(true)
    expect(unavailable.metrics.totalDamage).toBe(0)
    const deployed = simulate("EchoesOfAThousandPlants", skill)
    expect(deployed.timeline.find(row => row.step.skill === skill)?.invalidCombo).toBeFalsy()
    expect(deployed.metrics.totalDamage).toBeGreaterThan(simulate("EchoesOfAThousandPlants").metrics.totalDamage)
  })
  it.each([
    ["HiddenSwordLight", 4, 7],
    ["HiddenSwordHeavy", 3, 5],
  ] as const)("resolves the %s chain only in order", (root, length, hits) => {
    const chain = Array.from({ length }, (_, i) => (i ? root + (i + 1) : root))
    const deployed = "EchoesOfAThousandPlants"
    expect(simulate(deployed, chain[1]).timeline.find(row => row.step.skill === chain[1])?.invalidCombo).toBe(true)
    const rotation = migrateRotation({
      ...regularFire,
      start: { step: 0, action: 0 },
      steps: [deployed, ...chain].map((skill, i) => ({
        type: "skill",
        skill,
        interruptAt: root === "HiddenSwordHeavy" ? [undefined, 0.600109, 0.7369][i] : undefined,
      })),
    } as RotationRecord)
    const bundle = build(rotation)!
    const result = calculateRotationBaseline(bundle)
    expect(
      rotationInterrupts(rotation.steps, bundle.timeline.skills, "panaceaFan", result.timeline).invalidSteps.size,
    ).toBe(0)
    const rows = result.timeline.filter(row => chain.includes(row.step.skill ?? ""))
    expect(rows.every(row => !row.invalidCombo && !row.skipped)).toBe(true)
    expect(rows.flatMap(row => row.actions.filter(action => action.type === "damage"))).toHaveLength(hits)
  })
  it.each(["JumpHeavy", "HiddenSwordAirborneLight", "HiddenSwordJumpStrike"])(
    "waits for Poet recovery before starting %s even with a saved fifth-hit cancel",
    skill => {
      const rotation = migrateRotation({
        ...regularFire,
        start: { step: 0, action: 0 },
        steps: [
          { type: "skill", skill: "EchoesOfAThousandPlants" },
          { type: "skill", skill: "DrunkenPoet", interruptAt: "DrunkenPoet5HitsCancel" },
          { type: "skill", skill },
        ],
      } as RotationRecord)
      const bundle = build(rotation)!
      const { timeline } = calculateRotationBaseline(bundle)
      expect(
        rotationInterrupts(rotation.steps, bundle.timeline.skills, "panaceaFan", timeline).invalidSteps.has(1),
      ).toBe(true)
      const poet = timeline.find(row => row.step.skill === "DrunkenPoet")!
      const jump = timeline.find(row => row.step.skill === skill)!
      expect(jump.startTime - poet.startTime).toBeCloseTo(4.542 + 0.04, 5)
    },
  )
  it("migrates a contact cancel to grounded recovery and preserves both payments", () => {
    const rotation = migrateRotation({
      ...regularFire,
      start: { step: 0, action: 0 },
      steps: [
        { type: "skill", skill: "JumpHeavy", interruptAt: 1.025 },
        { type: "skill", skill: "Deflect" },
      ],
    } as RotationRecord)
    const result = calculateRotationBaseline(build(rotation)!)
    const jump = result.timeline.find(row => row.step.skill === "JumpHeavy")!
    expect(
      jump.actions.filter(action => action.type === "consumeResource").map(action => [action.time, action.amount]),
    ).toEqual([
      [0, 10],
      [0.2, 25],
    ])
    expect(jump.actions[0].time).toBeCloseTo(0.85916, 5)
    expect(jump.effectiveCastTime).toBeCloseTo(0.94, 5)
  })
  it("pays for a deployed Jump Strike once", () => {
    const deployed = simulate("EchoesOfAThousandPlants", "HiddenSwordJumpStrike")
    expect(deployed.timeline[0].timelineResourceSummary?.Endurance.consumed).toBeCloseTo(35, 8)
  })
  it("charges only for the hold and releases after startup and hold", () => {
    const { timeline } = simulate("EchoesOfAThousandPlants", "HiddenSwordCharged")
    const thrust = timeline.find(row => row.step.skill === "HiddenSwordCharged")!
    expect(timeline[0].timelineResourceSummary?.Endurance.consumed).toBeCloseTo(4.2, 8)
    expect(thrust.actions.find(a => a.type === "damage")?.time).toBeCloseTo(0.66506, 5)
  })
})

describe("Deluge Qi timing", () => {
  it.each([
    { name: "Regular Fire", rotation: regularFire },
    { name: "Smolder", rotation: smolder },
    { name: "World to Sword", rotation: wts },
    { name: "World to Sword Team", rotation: wtsTeam },
  ])("$name funds the opener, avoids incoming attacks and breaks Qi at default ping", ({ rotation: preset }) => {
    const rotation = migrateRotation({ ...preset, ping: 40 } as RotationRecord)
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
    expect(timeline.filter(row => row.invalidCombo || (row.step.event === "Delay" && row.step.automatic))).toHaveLength(
      0,
    )
    // A strike and its triggered explosion can fall on opposite sides of the break.
    expect(metrics.totalDamage).toBe(calculateRotationBaseline(build(calibration)!).metrics.totalDamage)
    for (const row of timeline) {
      if (row.step.skill === "JumpHeavy") {
        assert(row.resources.Endurance >= 35 && row.baseResourceConsumption?.Endurance === 35, row.id)
      }
      if (row.resourceConsumption?.Endurance)
        assert(row.resources.Endurance >= row.resourceConsumption.Endurance, row.id)
      row.actions.forEach((action, index) => {
        if (action.type !== "consumeResource" || action.value !== "Vitality" || !row.actionStates[index]) return
        const state = row.actionStates[index]
        // Yield only adds Vitality. The all-Yield history funds every reachable maximum.
        const available = state.resourceRanges?.Vitality?.maximum ?? state.resources.Vitality
        assert(available >= Number(action.amount), `${row.id} action ${index} cannot pay even with Yield.`)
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
