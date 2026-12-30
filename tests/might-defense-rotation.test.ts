import paths from "@gamedata/path.json"
import iv from "@gamedata/rotation/stonesplit-might/dummy-1-min-iv.json"
import practical from "@gamedata/rotation/stonesplit-might/dummy-1-min.json"
import { assert, describe, expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { migrateRotation } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { type RotationRecord } from "@/calculations/rotationTimeline"
import { rotationInterrupts } from "@/skillInterrupts"

import { dpsSnapshotEnvironment } from "./helpers/dps-snapshot-fixtures"

describe.each([iv, practical])("$name", preset => {
  it("lands the final Avalanche with fixed events", () => {
    const simulate = (rotation: RotationRecord) =>
      calculateRotationBaseline(
        buildPresetRotationBundle(
          {
            ...dpsSnapshotEnvironment,
            breakthrough: "19",
            script: "Wraithstrike",
            divinecraft: "FirePoison",
            pathId: "stonesplitMight",
            martialArts: ["thundercry", "stormbreaker"],
            rotation,
            skillOverrides: {},
            previewId: null,
          },
          paths.stonesplitMight.defaultBuild,
        )!,
        true,
      )
    const rotation = preset as RotationRecord
    const fixed = simulate(rotation)
    expect(fixed.qiTimings).toBeUndefined()
    const start = fixed.timeline.find(row => row.battleStartTime !== undefined)!.battleStartTime!
    const avalanches = fixed.timeline.filter(row => row.kind === "rotation" && row.step.skill === "Avalanche")
    for (const cast of avalanches) {
      const hits = cast.actions.flatMap((action, i) =>
        action.type === "damage" ? [fixed.actionBreakdowns[cast.id + ":" + i]?.total ?? 0] : [],
      )
      expect(hits).toHaveLength(2)
      expect(hits.every(damage => damage > 0)).toBe(true)
    }
    const last = avalanches.at(-1)!
    const hit = last.actions.findLastIndex(action => action.type === "damage")
    expect(fixed.actionBreakdowns[last.id + ":" + hit].total).toBeGreaterThan(0)
    const finish = last.startTime + Number(last.actions[hit].time) - start
    expect(finish).toBeCloseTo(59.5, 2)
    expect(fixed.timeline.some(row => row.step.skill === "PerfectDodge")).toBe(false)
    const inputs = fixed.timeline.filter(row => row.step.skill === "Dodge")
    expect(inputs.map(row => Math.round((row.startTime - start) * 1000))).toEqual(
      preset.infiniteVitality ? [23415, 35408] : [],
    )
    expect(fixed.timeline.filter(row => row.step.skill === "PerfectDodgeSuccess").map(row => row.sourceRowId)).toEqual(
      inputs.map(row => row.id),
    )
    const balances = fixed.timeline.flatMap(row =>
      [row, ...Object.values(row.actionStates ?? {})].map(state => state.resources?.Vitality ?? 0),
    )
    expect(Math.min(...balances) < 0).toBe(preset.infiniteVitality === true)
  })

  it("Might holds Defense through the intended dummy pairs and stores two Cadence stacks", () => {
    const bundle = buildPresetRotationBundle(
      {
        ...dpsSnapshotEnvironment,
        pathId: "stonesplitMight",
        martialArts: ["thundercry", "stormbreaker"],
        rotation: preset as RotationRecord,
        skillOverrides: {},
        previewId: null,
      },
      paths.stonesplitMight.defaultBuild,
    )!
    const { timeline, metrics } = calculateRotationBaseline(bundle, true)
    const defenses = timeline.filter(row => row.step.type === "skill" && row.step.skill === "Defense")
    const rotation = migrateRotation(preset as RotationRecord)
    expect(rotationInterrupts(rotation.steps, bundle.timeline.skills, "thundercry", timeline).invalidSteps.size).toBe(0)
    expect(timeline.filter(row => row.invalidCombo || row.skipped)).toHaveLength(0)
    for (const [index, step] of rotation.steps.entries()) {
      if (step.type !== "skill" || step.skill !== "StonebreakerCleaveFull" || !step.interruptAt) continue
      expect(rotation.steps.slice(index + 1).find(next => next.type === "skill")?.skill).toBe("Defense")
    }
    expect(metrics.dps).toBeGreaterThan(0)
    const anchor = timeline.find(row => row.rotationIndex === preset.start.step)!
    const battleStart = anchor.startTime + Number(anchor.actions[preset.start.action].time)
    const openingHits = anchor.actions.filter(action => action.type === "damage")
    expect(anchor.startTime + Number(openingHits[0].time)).toBeCloseTo(battleStart, 8)
    expect(anchor.startTime + Number(openingHits[1].time)).toBeGreaterThan(battleStart)
    const attacks = timeline.filter(row => row.step.type === "event" && row.step.event === "TakeDamage")
    expect(attacks).toHaveLength(20)
    const attackTimes = new Set(attacks.map(row => row.startTime))
    const blocks = timeline.filter(row => row.step.skill === "DefenseSuccess")
    const dummyBlocks = blocks.filter(row => attackTimes.has(row.startTime))
    const attackDefenses = defenses.filter(defense => dummyBlocks.some(row => row.sourceRowId === defense.id))
    expect(attackDefenses).toHaveLength(5)

    const splashes = timeline.flatMap(row =>
      row.actions
        .filter(action => action.type === "takeDamage" && row.step.skill?.startsWith("Lantern") && action.damage === 0)
        .map(action => row.startTime + Number(action.time)),
    )
    expect(splashes).toHaveLength(preset.infiniteVitality ? 1 : 3)
    const selfBlocks = blocks.filter(row => !attackTimes.has(row.startTime))
    expect(selfBlocks).toHaveLength(splashes.length)
    selfBlocks.forEach((block, index) => expect(block.startTime).toBeCloseTo(splashes[index], 7))
    for (const [index, defense] of attackDefenses.entries()) {
      const successes = dummyBlocks.filter(row => row.sourceRowId === defense.id)
      expect(successes).toHaveLength(2)
      expect(successes[0].startTime).toBe(successes[1].startTime)
      expect(defense.startTime).toBeLessThan(successes[0].startTime)
      expect(successes[0].startTime - battleStart).toBeCloseTo([5.5, 17.5, 29.5, 41.5, 53.5][index], 7)
      const recovery = defense.startTime + defense.effectiveCastTime - successes[0].startTime
      expect(recovery).toBeGreaterThan(0)
      const pair = attacks.filter(row => row.startTime === successes[0].startTime)
      expect(pair).toHaveLength(2)
      expect(pair.flatMap(row => row.actions.map(action => action.damage))).toEqual([0, 0])
      const next = timeline.find(
        row => row.kind === "rotation" && row.step.type === "skill" && row.rotationIndex! > defense.rotationIndex!,
      )
      expect(next?.buffs.get("Cadence")?.stack).toBe(2)
      // Later defenses can occur during the cooldown of a stored-Cadence conversion.
      if (index === 0 && preset.infiniteVitality) assert(next?.buffs.has("Riposte"))
    }
    expect(
      timeline.some(row => row.step.type === "event" && row.step.event === "Buff" && row.step.buff === "Cadence"),
    ).toBe(false)
    const dodges = timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")
    expect(dodges.map(row => Math.round((row.startTime - battleStart) * 10) / 10)).toEqual(
      preset.infiniteVitality ? [23.5, 35.5] : [],
    )
  })
})
