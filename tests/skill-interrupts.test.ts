import { describe, expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { allSkillDefinitions, effectDefinitions } from "@/application/gameData/skills"
import { buildPresetRotationBundle } from "@/application/graduation"
import { defaultRotationEntries, migrateRotation } from "@/application/rotationCatalog"
import { rotationSkillAliases, rotationSkillAliasValue } from "@/application/rotationSkillAliases"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import {
  buildRotationTimeline,
  expandedSkillInterruptOptions,
  type RotationRecord,
  type SkillRecord,
  type TimelineBuildInput,
} from "@/calculations/rotationTimeline"
import { exportRotationEntries, mergeImportedRotationEntries } from "@/rotationTransfer"
import { canFollowInterrupt, migrateSkillTiming, rotationInterrupts, skillInterruptPoints } from "@/skillInterrupts"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

const skills: Record<string, SkillRecord> = {
  Cast: {
    castTime: 2,
    interruptPriority: { sourceSkillId: 1, priority: 2 },
    interruptPoints: [{ time: 1, atEnd: [3], retain: [4] }],
    modifier: [{ effect: { castTimeMultiplier: 0.5 } }],
    action: [
      { type: "damage", time: 0.25, phyCoef: 1 },
      { type: "damage", time: 1, phyCoef: 1 },
      { type: "trigger", time: 1.5, value: "Late" },
      { type: "apply", time: 2, target: "self", value: "Completed" },
      { type: "damage", time: 2, phyCoef: 1 },
    ],
  },
  Swift: {
    castTime: 1,
    interruptPriority: { sourceSkillId: 2, priority: 7 },
    action: [{ type: "damage", time: 0, phyCoef: 1 }],
  },
  Late: { castTime: 0, action: [{ type: "damage", time: 0, phyCoef: 1 }] },
}

const timeline = (
  rotation: RotationRecord,
  definitions = skills,
  setup: Partial<
    Pick<
      TimelineBuildInput,
      "innerWayConditions" | "initialBuffs" | "initialResources" | "collectInterruptTimes" | "effectDefinitions"
    >
  > = {},
) =>
  buildRotationTimeline({
    rotation,
    skills: definitions,
    eventDefinitions: rotationEventDefinitions,
    effectDefinitions: { Completed: { duration: 10 } },
    setupEffects: [],
    innerWayRules: [],
    innerWayConditions: [],
    weapons: [],
    dots: {},
    ...setup,
  })

describe("skill interrupts", () => {
  it("uses Flamelash's active martial art for its outgoing priority only", () => {
    const source = allSkillDefinitions.Flamelash
    const allows = (martialArt: "infernalTwinblades" | "mortalRopeDart", priority: number) =>
      canFollowInterrupt({ source, point: { time: 0.1 }, weapon: { martialArt }, waited: 0 }, "Probe", {
        tags: ["General"],
        interruptPriority: { priority },
      })
    expect(allows("infernalTwinblades", 8)).toBe(false)
    expect(allows("infernalTwinblades", 9)).toBe(true)
    expect(allows("mortalRopeDart", 9)).toBe(false)
    expect(allows("mortalRopeDart", 1000)).toBe(false)
    expect(allows("mortalRopeDart", 1001)).toBe(true)
    const context = { point: { time: 0.1 }, weapon: { martialArt: "infernalTwinblades" as const }, waited: 0 }
    const incoming = (priority: number) =>
      canFollowInterrupt({ ...context, source: { interruptPriority: { priority } } }, "Flamelash", source)
    expect(incoming(1)).toBe(true)
    expect(incoming(2)).toBe(false)
  })

  it("cuts Echoes at contact without granting the buff, and preserves saved buff cancels", () => {
    const skill = "EchoesOfAThousandPlants"
    const [contact] = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    const run = (cast: RotationRecord["steps"][number]) => {
      const rotation = migrateRotation({ name: "Echoes", ping: 0, steps: [cast, { type: "skill", skill: "Deflect" }] })
      const rows = timeline(rotation, allSkillDefinitions, { effectDefinitions: { [skill]: { duration: 60 } } })
      expect(rotationInterrupts(rotation.steps, allSkillDefinitions, undefined, rows).invalidSteps.size).toBe(0)
      expect(rows[0].actions.filter(action => action.type === "damage")).toHaveLength(1)
      return rows.find(row => row.step.skill === "Deflect")!
    }
    const early = run({ type: "skill", skill, interruptAt: contact.key })
    expect(early.startTime).toBeCloseTo(0.5963992753846155, 9)
    expect(early.buffs.has(skill)).toBe(false)
    for (const saved of [
      { type: "skill", skill: "EchoesOfAThousandPlantsCancel" },
      { type: "skill", skill, interruptAt: 0.625 },
    ] as const) {
      const next = run(saved)
      expect(next.startTime).toBeCloseTo(0.6, 9)
      expect(next.buffs.get(skill)?.appliedAt).toBeCloseTo(0.6, 9)
    }
  })

  it.each([1, 2, 3, 4])("resets End of Gale on return after %i dashes", enemyCount => {
    const skill = "EndOfGale"
    const options = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    const check = (index: number) => {
      const steps: RotationRecord["steps"] = [
        { type: "skill", skill, interruptAt: options[index].key },
        { type: "skill", skill: "Deflect" },
      ]
      const rows = timeline({ name: skill, enemyCount, ping: 40, steps }, allSkillDefinitions, {
        collectInterruptTimes: true,
        innerWayConditions: ["ZephyrWhispersT0", "ZephyrWhispersT3"],
      })
      return rotationInterrupts(steps, allSkillDefinitions, undefined, rows).invalidSteps
    }
    expect(check(enemyCount - 1)).toEqual(new Set([0]))
    expect(check(options.length - 1).size).toBe(0)
  })

  it.each([
    ["PhalanxbaneHeavyCharged1", 0.3875],
    ["PhalanxbaneHeavyCharged2", 0.85],
    ["PhalanxbaneHeavyCharged3", 0.775],
  ] as const)("keeps the saved %s slam marker and blocks equal-priority follow-ups", (skill, interruptAt) => {
    const cast = migrateSkillTiming({ type: "skill", skill, interruptAt }, allSkillDefinitions)
    const invalid = (next: string) =>
      rotationInterrupts([cast, { type: "skill", skill: next }], allSkillDefinitions).invalidSteps
    expect(invalid("LeapingToadFull")).toEqual(new Set([0]))
    expect(invalid("PhalanxbaneQ")).toEqual(new Set([0]))
    expect(invalid("Deflect").size).toBe(0)
    const [slam] = timeline(
      { name: skill, steps: [cast, { type: "skill", skill: "PhalanxbaneQ" }] },
      allSkillDefinitions,
    )
    const [full] = timeline({ name: skill, steps: [{ type: "skill", skill }] }, allSkillDefinitions)
    expect(slam.effectiveCastTime).toBe(full.effectiveCastTime)
    expect(slam.actions.filter(action => action.type === "damage")).toHaveLength(2)
  })

  it.each(["DragonsBreath", "DragonsBreathSmolder"])("requires full Intoxicated %s before Mo QQ", skill => {
    const breath = { type: "skill", skill, interruptAt: skill + "1" } as const
    const qq = { type: "skill", skill: "PhalanxbaneQ" } as const
    const steps = [breath, qq]
    const setup = { initialBuffs: [{ name: "Intoxicated", stack: 1 }], collectInterruptTimes: true }
    const run = (first: RotationRecord["steps"][number]) =>
      timeline({ name: skill, ping: 0, infiniteVitality: true, steps: [first, qq] }, allSkillDefinitions, setup)
    const rows = run(breath)
    expect(rotationInterrupts(steps, allSkillDefinitions, "phalanxbane", rows).invalidSteps).toEqual(new Set([0]))
    const pending = rotationInterrupts([breath], allSkillDefinitions, "phalanxbane").trailing
    expect(canFollowInterrupt(pending, qq.skill, allSkillDefinitions[qq.skill])).toBe(false)
    expect(canFollowInterrupt(pending, "Deflect", allSkillDefinitions.Deflect)).toBe(true)
    expect(rows[0].interruptTimes?.get(skill + "1")).toBeCloseTo(0.6064791536363636, 8)
    expect(rows[0].effectiveCastTime).toBeCloseTo(2.28, 8)
    expect(run({ type: "skill", skill: skill + "1" })[0].effectiveCastTime).toBe(rows[0].effectiveCastTime)
  })

  it.each(["DragonsBreath", "DragonsBreathSmolder"])(
    "uses the active %s recovery gate for second-hit follow-ups",
    skill => {
      const run = (intoxicated: boolean, next: string) => {
        const steps: RotationRecord["steps"] = [
          { type: "skill", skill, interruptAt: skill + "2" },
          { type: "skill", skill: next },
        ]
        const rows = timeline({ name: skill, ping: 0, infiniteVitality: true, steps }, allSkillDefinitions, {
          initialBuffs: intoxicated ? [{ name: "Intoxicated", stack: 1 }] : [],
          collectInterruptTimes: true,
        })
        const invalid = rotationInterrupts(steps, allSkillDefinitions, "willowbendFan", rows).invalidSteps
        return { invalid, duration: rows[0].effectiveCastTime, nextStart: rows[1].startTime }
      }
      for (const next of ["DrunkenPoet", "WorldToSword", "EndOfGale"]) {
        const regular = run(false, next)
        expect(regular.invalid.size).toBe(0)
        expect(regular.duration).toBeCloseTo(2.72768958, 8)
        const buffed = run(true, next)
        expect(buffed.invalid).toEqual(new Set([0]))
        expect(buffed.duration).toBeCloseTo(2.28, 8)
        expect(buffed.nextStart).toBeCloseTo(2.28, 8)
      }
      const cancel = run(true, "Deflect")
      expect(cancel.invalid.size).toBe(0)
      expect(cancel.duration).toBeCloseTo(1.6975969436, 8)
    },
  )

  it("holds Blue Charged through both hits and lowers priority before recovery", () => {
    const source = allSkillDefinitions.BoltBlueCharged
    const deflect = (time: number) =>
      canFollowInterrupt({ source, point: { time }, waited: 0 }, "Deflect", allSkillDefinitions.Deflect)
    expect(deflect(0.199)).toBe(true)
    expect(deflect(0.2)).toBe(false)
    for (const point of skillInterruptPoints(source)) expect(deflect(point.time)).toBe(false)
    expect(deflect(0.955)).toBe(true)
    expect(
      canFollowInterrupt(
        { source, point: { time: 0.955 }, waited: 0 },
        "LeapingToadFull",
        allSkillDefinitions.LeapingToadFull,
      ),
    ).toBe(false)
  })

  it.each(["BoltBlueVC", "BoltRedVC", "Whaledraft"])(
    "blocks Toad but permits Deflect during %s and releases Toad at recovery",
    skill => {
      const options = expandedSkillInterruptOptions(skill, allSkillDefinitions)
      expect(options.length).toBeGreaterThan(0)
      const invalid = (next: string, interruptAt?: string | number) =>
        rotationInterrupts(
          [
            { type: "skill", skill, interruptAt },
            { type: "skill", skill: next },
          ],
          allSkillDefinitions,
        ).invalidSteps
      for (const { key } of options) {
        expect(invalid("LeapingToadFull", key)).toEqual(new Set([0]))
        expect(invalid("Deflect", key).size).toBe(0)
      }
      expect(invalid("LeapingToadFull").size).toBe(0)
      const source = { interruptPriority: { priority: 1 } }
      expect(
        canFollowInterrupt(
          { source, point: { time: 0.1 }, weapon: { family: allSkillDefinitions[skill].weapon }, waited: 0 },
          skill,
          allSkillDefinitions[skill],
        ),
      ).toBe(false)
    },
  )

  it.each(["BoltBlueVC", "BoltRedVC"])("uses the same priority at both first-hit timings of %s", skill => {
    const [{ key }] = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    const steps: RotationRecord["steps"] = [
      { type: "skill", skill, interruptAt: key },
      { type: "skill", skill: "LeapingToadFull" },
    ]
    const cutoffs = [false, true].map(lethal => {
      const rows = timeline({ name: skill, ping: 0, steps }, allSkillDefinitions, {
        collectInterruptTimes: true,
        effectDefinitions: { BoltFengRui: { duration: 10 } },
        initialBuffs: lethal ? [{ name: "BoltFengRui", stack: 1 }] : [],
      })
      expect(rotationInterrupts(steps, allSkillDefinitions, undefined, rows).invalidSteps).toEqual(new Set([0]))
      expect(rows[0].effectiveCastTime).toBeCloseTo(rows[0].interruptTimes!.get(key)!, 9)
      return rows[0].effectiveCastTime
    })
    expect(cutoffs[0]).toBeGreaterThan(cutoffs[1])
  })

  it.each(["RippleJadebreaker", "RippleDawnsun"])("keeps %s locked through its finisher", skill => {
    const options = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    expect(options.length).toBeGreaterThan(0)
    const deflect = { type: "skill", skill: "Deflect" } as const
    for (const { key } of options) {
      const cast = { type: "skill", skill, interruptAt: key } as const
      expect(rotationInterrupts([cast, deflect], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    }
    expect(rotationInterrupts([{ type: "skill", skill }, deflect], allSkillDefinitions).invalidSteps.size).toBe(0)
  })

  it("rejects the saved Dragon Head hit cancel and offers the full cast", () => {
    const result = rotationInterrupts(
      [
        { type: "skill", skill: "DragonHeadTide", interruptAt: 4.7375 },
        { type: "skill", skill: "Deflect" },
      ],
      allSkillDefinitions,
      "namelessSword",
    )
    expect([...result.invalidSteps]).toEqual([0])
    expect(expandedSkillInterruptOptions("DragonHeadTide", allSkillDefinitions)).toEqual([])
    const [fullCast] = timeline(
      { name: "Dragon Head – Tide", ping: 0, steps: [{ type: "skill", skill: "DragonHeadTide" }] },
      allSkillDefinitions,
    )
    expect(fullCast.effectiveCastTime).toBeCloseTo(5.8, 9)
  })

  it("checks the outgoing cast's time window while honoring an authored follow-up", () => {
    const deflect = allSkillDefinitions.Deflect
    const allowsDeflect = (source: SkillRecord, time: number, family: "DualBlades" | "HengBlade" = "DualBlades") =>
      canFollowInterrupt({ source, point: { time }, weapon: { family }, waited: 0 }, "Deflect", deflect)
    const heroesBlood = allSkillDefinitions.HeroesBloodInebriate
    expect(allowsDeflect(heroesBlood, 0.7)).toBe(true)
    expect(allowsDeflect(heroesBlood, 0.7727272727272726)).toBe(false)
    expect(allowsDeflect(heroesBlood, 2.909090909090909)).toBe(true)
    expect(allowsDeflect(allSkillDefinitions.SnowpartingSpecial, 0.8473957101428573, "HengBlade")).toBe(false)
    expect(allowsDeflect(allSkillDefinitions.Realmplay, 0.160908678)).toBe(false)

    const reveldrift = allSkillDefinitions.Reveldrift
    const followUp = skillInterruptPoints(reveldrift).find(point => point.allow?.includes("Realmplay"))!
    expect(allowsDeflect(reveldrift, 0.40194170999999995)).toBe(true)
    expect(allowsDeflect(reveldrift, followUp.time)).toBe(false)
    expect(
      canFollowInterrupt(
        { source: reveldrift, point: followUp, waited: 0, weapon: { martialArt: "rivenTwinblades" } },
        "Realmplay",
        allSkillDefinitions.Realmplay,
      ),
    ).toBe(true)
  })
  it("reports start-locked hit timing with speed and input ping, including hits later than the selected cutoff", () => {
    const [row] = timeline(
      { name: "Selector timing", ping: 40, steps: [{ type: "skill", skill: "Cast", interruptAt: 0.25 }] },
      skills,
      { collectInterruptTimes: true },
    )
    expect(row.interruptTimes?.get(0.25)).toBeCloseTo(0.165, 9)
    expect(row.interruptTimes?.get(1)).toBeCloseTo(0.54, 9)
    expect(row.actions.filter(action => action.type === "damage")).toHaveLength(1)
  })

  it("shows only the authored Colorful Phoenix timing choices while keeping previous cutoffs playable", () => {
    const skill = "ColorfulPhoenix"
    const options = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    expect(options.map(({ description }) => description)).toEqual([
      { kind: "hit", count: 1 },
      { kind: "hit", count: 2 },
      { kind: "blossoms", count: 35 },
    ])
    const [selected] = timeline(
      { name: "Phoenix route", ping: 40, steps: [{ type: "skill", skill, interruptAt: options[1].key }] },
      allSkillDefinitions,
      { collectInterruptTimes: true },
    )
    expect(selected.interruptTimes?.get(options[0].key)).toBeCloseTo(0.3651, 9)
    expect(selected.interruptTimes?.get(options[1].key)).toBeCloseTo(0.57, 9)
    expect(selected.actions.filter(action => action.type === "damage")).toHaveLength(2)
    const [saved] = timeline(
      { name: "Saved Phoenix timing", ping: 0, steps: [{ type: "skill", skill, interruptAt: 0.4442 }] },
      allSkillDefinitions,
    )
    expect(saved.effectiveCastTime).toBeCloseTo(0.4442, 9)
    expect(saved.actions.filter(action => action.type === "damage")).toHaveLength(2)
  })

  it("uses the saved-step migration for timing, miss, and compound picker aliases", () => {
    const aliases = rotationSkillAliases(allSkillDefinitions).byValue
    const alias = (id: string) => aliases.get(rotationSkillAliasValue(id))
    expect(alias("DrunkenPoet1Hit")?.first).toEqual({
      type: "skill",
      skill: "DrunkenPoet",
      interruptAt: "DrunkenPoet1Hit",
    })
    expect(alias("EmeraldBarrierMiss")?.first).toEqual({ type: "skill", skill: "EmeraldBarrier", hitModifier: "miss" })
    expect(alias("InnerBalanceStrikeIII2")).toMatchObject({
      first: { skill: "InnerBalanceStrikeIII1", interruptAt: 1.063 },
      remaining: [{ skill: "CrisscrossInnerBalanceStrikeIII", interruptAt: 0.224 }],
    })
  })

  it("omits full-cast shortcuts while preserving distinct timing and saved Poet steps", () => {
    const aliases = rotationSkillAliases(allSkillDefinitions)
    expect(aliases.bySkill.get("InnerTrackSlash")?.map(({ id }) => id)).toEqual(["InnerTrackSlashCancel"])
    expect(aliases.byValue.has(rotationSkillAliasValue("DrunkenPoet5HitsCancel"))).toBe(false)
    expect(migrateSkillTiming({ type: "skill", skill: "DrunkenPoet5HitsCancel" }, allSkillDefinitions)).toEqual({
      type: "skill",
      skill: "DrunkenPoet",
      interruptAt: "DrunkenPoet5HitsCancel",
    })
  })

  it("keeps the normal and guaranteed five-hit Sober Sorrow routes at the same timestamp", () => {
    const skill = allSkillDefinitions.SoberSorrow
    const points = skillInterruptPoints(skill, "SoberSorrow", allSkillDefinitions)
    const routes = points.filter(point => point.time === 1.3743002960000001).map(point => point.route?.legacySkillId)
    expect(routes).toEqual(["SoberSorrow5Hits", "SoberSorrow5Hits10Combos"])
  })

  it.each(["SoberSorrow5Hits", "SoberSorrow5Hits10Combos"])("requires an interrupt after %s", interruptAt => {
    const cast = { type: "skill", skill: "SoberSorrow", interruptAt } as const
    expect(rotationInterrupts([cast], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    expect(rotationInterrupts([cast, { type: "skill", skill: "Deflect" }], allSkillDefinitions).invalidSteps.size).toBe(
      0,
    )
    expect(
      rotationInterrupts([cast, { type: "skill", skill: "InnerBalanceStrikeIII1" }], allSkillDefinitions).invalidSteps,
    ).toEqual(new Set([0]))
  })

  it("opens Second Track Slash's separate Crisscross cast only at the perfect input", () => {
    const opener = { type: "skill", skill: "SecondTrackSlash1" } as const
    const followUp = { type: "skill", skill: "CrisscrossSecondTrackSlash2" } as const
    const timedOpener = { ...opener, interruptAt: "SecondTrackSlashCrisscross" }
    expect(rotationInterrupts([opener, followUp], allSkillDefinitions).invalidSteps).toEqual(new Set([1]))
    expect(rotationInterrupts([timedOpener, followUp], allSkillDefinitions).invalidSteps.size).toBe(0)
    expect(
      rotationInterrupts([timedOpener, { type: "skill", skill: "Deflect" }], allSkillDefinitions).invalidSteps,
    ).toEqual(new Set([0]))
    const [normal] = timeline({ name: "Normal charge", ping: 0, steps: [opener] }, allSkillDefinitions)
    const [early, full] = timeline(
      { name: "Crisscross charge", ping: 0, steps: [timedOpener, followUp] },
      allSkillDefinitions,
    )
    const hits = (row: typeof normal) => row.actions.filter(action => action.type === "damage")
    expect(hits(normal)).toHaveLength(5)
    expect(hits(early)).toHaveLength(4)
    expect(hits(full)).toHaveLength(2)
    expect(normal.effectiveCastTime).toBeCloseTo(2.513, 8)
    expect(full.startTime - early.startTime).toBeCloseTo(1.447, 8)
    expect(full.effectiveCastTime).toBeCloseTo(1.4391666666666667, 8)
  })

  it("requires a legal interrupt at the first hit of Crisscross - Second Track Slash", () => {
    const opener = { type: "skill", skill: "SecondTrackSlash1", interruptAt: "SecondTrackSlashCrisscross" } as const
    const crisscross = { type: "skill", skill: "CrisscrossSecondTrackSlash2" } as const
    const firstHit = { ...crisscross, interruptAt: "CrisscrossSecondTrackSlash1" }
    const invalid = (...steps: RotationRecord["steps"]) => rotationInterrupts(steps, allSkillDefinitions).invalidSteps
    expect(invalid(opener, crisscross)).toEqual(new Set())
    expect(invalid(opener, firstHit)).toEqual(new Set([1]))
    expect(invalid(opener, firstHit, { type: "skill", skill: "SecondTrackSlash1" })).toEqual(new Set([1]))
    expect(invalid(opener, firstHit, { type: "skill", skill: "Deflect" })).toEqual(new Set())
  })

  it("migrates saved five-hit Second Track Slash entries and preserves their action anchor", () => {
    const old = "SecondTrackSlash2Casts1Hit"
    const savedSteps = [
      { type: "skill", skill: old },
      { type: "skill", skill: "SecondTrackSlash1", interruptAt: old },
      { type: "skill", skill: "SecondTrackSlash1", interruptAt: 1.6720464700000002 },
    ] as const
    for (const step of savedSteps) {
      const saved = { name: "Old five-hit cast", start: { step: 0, action: 10 }, steps: [step] }
      const migrated = migrateRotation(saved)
      expect(migrated.start).toEqual({ step: 1, action: 1 })
      expect(migrated.steps).toMatchObject([
        { skill: "SecondTrackSlash1", interruptAt: "SecondTrackSlashCrisscross" },
        { skill: "CrisscrossSecondTrackSlash2", interruptAt: "CrisscrossSecondTrackSlash1" },
      ])
      expect(migrateRotation(migrated)).toEqual(migrated)
    }
  })

  it("accepts the interrupt follow-ups in every bundled rotation", async () => {
    const fixtures = await loadDpsSnapshotFixtures("19")
    for (const entry of defaultRotationEntries) {
      const { steps } = entry.rotation
      const needsBuffs = steps.some(
        step => step.type === "skill" && step.skill && allSkillDefinitions[step.skill]?.interruptPriority?.whenBuffed,
      )
      let rows
      if (needsBuffs) {
        const { pathId, fixture } = fixtures.find(item => item.fixture.rotation === entry.id)!
        const bundle = buildPresetRotationBundle(
          { pathId, ...fixture, rotation: entry.rotation, skillOverrides: {}, previewId: null },
          fixture.build,
        )!
        rows = calculateRotationBaseline(bundle).timeline
      }
      const invalid = rotationInterrupts(steps, allSkillDefinitions, entry.martialArts[0], rows).invalidSteps
      expect.soft([...invalid], entry.id).toEqual([])
    }
  })

  it("lets guard cut Instant Drink after Intoxicated, but not the fifth strike in MOVEPRE", () => {
    const guard = { type: "skill", skill: "Defense" } as const
    const poet = { type: "skill", skill: "DrunkenPoet", interruptAt: "DrunkenPoetDrinkCancel" } as const
    const steps = [poet, guard]
    const rows = timeline({ name: "Drink", ping: 0, steps }, allSkillDefinitions, { effectDefinitions })
    expect(rotationInterrupts(steps, allSkillDefinitions, undefined, rows).invalidSteps.size).toBe(0)
    expect(rows.find(row => row.step.skill === "Defense")?.startTime).toBe(0)
    expect(rows[0].actions).toContainEqual(expect.objectContaining({ type: "apply", value: "Intoxicated" }))
    expect(
      rotationInterrupts([{ ...poet, interruptAt: "DrunkenPoet5HitsCancel" }, guard], allSkillDefinitions).invalidSteps,
    ).toEqual(new Set([0]))
  })

  it.each(["Dummy", "Boss", "Player"] as const)(
    "uses %s guard windows for the picker and Drink recovery",
    targetType => {
      const drink = { type: "skill", skill: "DrunkenPoet", interruptAt: "DrunkenPoetDrinkCancel" } as const
      const breath = { type: "skill", skill: "DragonsBreath", interruptAt: "DragonsBreath1" } as const
      const guard = { type: "skill", skill: "Defense" } as const
      const player = targetType === "Player"
      const full = timeline(
        { name: "Full Breath", targetType, steps: [{ type: "skill", skill: breath.skill }, guard], ping: 0 },
        allSkillDefinitions,
        { effectDefinitions },
      )
      for (const [cut, expectedStart] of [
        [drink, player ? 0.626 : 0],
        [breath, player ? full[0].effectiveCastTime : 1.27292535],
      ] as const) {
        const steps = [cut, guard]
        const rows = timeline({ name: "Guard", targetType, steps, ping: 0 }, allSkillDefinitions, { effectDefinitions })
        const checks = rotationInterrupts(steps, allSkillDefinitions, undefined, rows, targetType)
        expect(checks.invalidSteps.has(0)).toBe(player)
        const pending = rotationInterrupts([cut], allSkillDefinitions, undefined, undefined, targetType).trailing
        expect(canFollowInterrupt(pending, "Defense", allSkillDefinitions.Defense)).toBe(!player)
        expect(canFollowInterrupt(pending, "Deflect", allSkillDefinitions.Deflect)).toBe(true)
        const guardStart = rows.find(row => row.step.skill === "Defense")?.startTime
        expect(guardStart).toBeCloseTo(expectedStart)
      }
      const allows = (time: number) =>
        canFollowInterrupt(
          { source: allSkillDefinitions.DragonsBreath, point: { time }, waited: 0, targetCategory: targetType },
          "Defense",
          allSkillDefinitions.Defense,
        )
      expect(allows(1.576)).toBe(false)
      expect(allows(2.5)).toBe(true)
    },
  )

  it("checks guard state on the local clock independently of priority", () => {
    const guard = { ...allSkillDefinitions.Defense, interruptPriority: { priority: 9999 } }
    const accepts = (skill: string, time: number, segment?: number) =>
      canFollowInterrupt({ source: allSkillDefinitions[skill], point: { time, segment }, waited: 0 }, "Defense", guard)
    expect(accepts("DrunkenPoet", 0.504, 0)).toBe(true)
    expect(accepts("DrunkenPoet", 0.505, 0)).toBe(false)
    expect(accepts("DrunkenPoet", 0.626, 0)).toBe(true)
    expect(accepts("DrunkenPoet", 0.5382, 1)).toBe(true)
    expect(accepts("Flamelash", 0)).toBe(false)
    expect(accepts("Flamelash", 0.682)).toBe(true)
    expect(accepts("WickedDefiance", 0.01)).toBe(false)
    expect(accepts("DragonsBreathSmolder", 1.27292535)).toBe(true)
  })

  it("allows Defense during Stonebreaker Cleave's PRE state", () => {
    const defend = { type: "skill", skill: "Defense" } as const
    const strike = { type: "skill", skill: "InnerBalanceStrikeIII1", interruptAt: 0.48 } as const
    for (const interruptAt of ["StonebreakerCleave1", "StonebreakerCleave"]) {
      const cleave = { type: "skill", skill: "StonebreakerCleaveFull", interruptAt } as const
      expect(rotationInterrupts([cleave, defend], allSkillDefinitions).invalidSteps.size).toBe(0)
    }
    expect(rotationInterrupts([strike, defend], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
  })

  it("preserves explicit earlier timings from before the full-cast split", () => {
    const stones = { type: "skill", skill: "StonebreakerCleave", interruptAt: "StonebreakerCleave1" } as const
    const breath = { type: "skill", skill: "DragonsBreath2", interruptAt: "DragonsBreath1" } as const
    expect(migrateSkillTiming(stones, allSkillDefinitions)).toEqual({ ...stones, skill: "StonebreakerCleaveFull" })
    expect(migrateSkillTiming(breath, allSkillDefinitions)).toEqual({ ...breath, skill: "DragonsBreath" })
    const [row] = timeline({ name: "Saved Stonebreaker", ping: 0, steps: [stones] }, allSkillDefinitions)
    expect(row.effectiveCastTime).toBeCloseTo(0.5, 9)
  })

  it("preserves the third Emerald Dewtouch heal when cutting to Deflect", () => {
    const skill = "EmeraldDewtouch3"
    const saved = { type: "skill", skill: "EmeraldDewtouch3Cancel" } as const
    const short = migrateSkillTiming(saved, allSkillDefinitions)
    const full = { type: "skill", skill } as const
    expect(short).toEqual({ ...full, interruptAt: saved.skill })
    expect(rotationInterrupts([short], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    expect(
      rotationInterrupts([short, { type: "skill", skill: "Deflect" }], allSkillDefinitions).invalidSteps.size,
    ).toBe(0)
    expect(
      timeline({ name: "Full heal", ping: 0, steps: [full] }, allSkillDefinitions)[0].effectiveCastTime,
    ).toBeCloseTo(0.7692307692307692, 9)
    const [cancel] = timeline({ name: "Short heal", ping: 0, steps: [short] }, allSkillDefinitions)
    expect(cancel.actions.filter(action => action.type === "heal").map(action => action.time)).toEqual([0.3375])
    expect(cancel.effectiveCastTime).toBe(0.3375)
    for (const step of [full, short, saved]) {
      const [row] = timeline(
        { name: "Fan H3 timing", ping: 40, steps: [step, { type: "skill", skill: "Deflect" }] },
        allSkillDefinitions,
        { collectInterruptTimes: true },
      )
      expect(row.interruptTimes?.get(saved.skill)).toBeCloseTo(0.3775, 9)
    }
  })

  it("keeps Bladebound Thread's opening hit when Deflect cancels the boss continuation", () => {
    const full = { type: "skill", skill: "BladeboundThread" } as const
    const first = migrateSkillTiming({ type: "skill", skill: "BladeboundThreadCancel" }, allSkillDefinitions)
    const deflect = { type: "skill", skill: "Deflect" } as const
    expect(rotationInterrupts([first], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    expect(rotationInterrupts([first, deflect], allSkillDefinitions).invalidSteps.size).toBe(0)
    const [fullCast] = timeline({ name: "Bladebound", ping: 0, steps: [full] }, allSkillDefinitions)
    const [shortCast] = timeline({ name: "Bladebound cancel", ping: 0, steps: [first, deflect] }, allSkillDefinitions)
    expect(fullCast.effectiveCastTime).toBeCloseTo(1.144444444, 9)
    expect(fullCast.actions.filter(action => action.type === "damage")).toHaveLength(3)
    expect(shortCast.effectiveCastTime).toBeCloseTo(0.4003, 9)
    expect(shortCast.actions.filter(action => action.type === "damage")).toHaveLength(1)
  })

  it.each([
    [1, 0.4003],
    [6, 0.41934],
    [8, 0.469],
  ])("follows the first Bladebound contact from %s m", (distance, contact) => {
    const [cast, next] = timeline(
      {
        name: "Bladebound reach",
        ping: 0,
        steps: [
          { type: "event", event: "Move", before: { action: "start" }, distance },
          { type: "skill", skill: "BladeboundThread", interruptAt: "BladeboundThreadCancel" },
          { type: "skill", skill: "Deflect" },
        ],
      },
      allSkillDefinitions,
    ).filter(row => row.step.skill)
    expect(cast.effectiveCastTime).toBeCloseTo(contact, 3)
    expect(next.startTime).toBeCloseTo(cast.startTime + cast.effectiveCastTime)
    expect(cast.actions.filter(action => action.type === "damage")).toHaveLength(1)
    expect(cast.actions.find(action => action.value === "VendettaToken")?.time).toBe(cast.actions[0].time)
  })

  it("only opens the Crisscross recast at Inner Balance Strike III's perfect input", () => {
    const special = { type: "skill", skill: "InnerBalanceStrikeIII1" } as const
    const followup = { type: "skill", skill: "CrisscrossInnerBalanceStrikeIII" } as const
    const valid = (interruptAt?: number) =>
      rotationInterrupts([{ ...special, interruptAt }, followup], allSkillDefinitions).invalidSteps.size === 0
    const options = expandedSkillInterruptOptions(special.skill, allSkillDefinitions)
    expect(options.map(point => point.elapsed)).toEqual([0.48, 0.586, 0.724, 1.063, 1.266])
    expect(valid(1.063)).toBe(true)
    expect(valid(0.724)).toBe(false)
    expect(valid()).toBe(false)
    expect(
      timeline({ name: "Full special", ping: 0, steps: [special] }, allSkillDefinitions)[0].effectiveCastTime,
    ).toBe(1.4)
  })

  it("uses the active Spring Sorrow route's hit time when a conditional timing is selected", () => {
    const skill = "SpringSorrow"
    const [option] = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    const [cast] = timeline(
      { name: "Spring Sorrow cancel", ping: 0, steps: [{ type: "skill", skill, interruptAt: option.key }] },
      allSkillDefinitions,
      { collectInterruptTimes: true },
    )
    expect(option.elapsed).toBeCloseTo(0.7779487, 7)
    expect(cast.effectiveCastTime).toBeCloseTo(1.0066667, 7)
    expect(cast.interruptTimes?.get(option.key)).toBeCloseTo(1.0066667, 7)
    expect(cast.actions.filter(action => action.type === "damage")).toHaveLength(1)
  })

  it("offers all three Vagrant Sword wave timings and respects the active release", () => {
    const skill = "VagrantSword2"
    const options = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    expect(options.map(({ description }) => description)).toEqual([1, 2, 3].map(count => ({ kind: "hit", count })))
    expect(options[0].key).toBe("segment:2:1")
    for (const [index, option] of options.entries()) {
      const rotation: RotationRecord = {
        name: "Vagrant Sword wave",
        ping: 0,
        steps: [{ type: "skill", skill, interruptAt: option.key }],
      }
      const [threeWaves] = timeline(rotation, allSkillDefinitions, {
        innerWayConditions: ["SwordMorphT0"],
        initialBuffs: [{ name: "Shield", stack: 1, appliedAt: 0 }],
      })
      const [singleWave] = timeline(rotation, allSkillDefinitions)
      const hits = (row: typeof singleWave) => row.actions.filter(action => action.type === "damage")
      expect(hits(threeWaves)).toHaveLength(index + 1)
      expect(threeWaves.effectiveCastTime).toBeCloseTo([1.501, 1.667, 2.155][index], 9)
      expect(threeWaves.effectiveCastTime).toBeCloseTo(option.elapsed, 9)
      expect(hits(singleWave)).toHaveLength(1)
      expect(singleWave.effectiveCastTime).toBeCloseTo(1.602307692, 9)
      expect(rotationInterrupts(rotation.steps, allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    }
  })

  it("preserves Daunting Strike's saved first-hit cancel but rejects an ordinary Vagrant Sword", () => {
    const skill = "DauntingStrike"
    const old = { type: "skill", skill: "DauntingStrikeCancel" } as const
    const short = migrateSkillTiming(old, allSkillDefinitions)
    const full = { type: "skill", skill } as const
    const [option] = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    expect(short).toEqual({ ...full, interruptAt: option.key })
    expect(option).toMatchObject({ elapsed: 0.293, description: { kind: "hit", count: 1 } })
    expect(rotationInterrupts([short], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    expect(
      rotationInterrupts([short, { type: "skill", skill: "VagrantSword2" }], allSkillDefinitions).invalidSteps,
    ).toEqual(new Set([0]))
    expect(
      rotationInterrupts(
        [short, { type: "skill", skill: "Deflect" }, { type: "skill", skill: "VagrantSword2" }],
        allSkillDefinitions,
      ).invalidSteps.size,
    ).toBe(0)
    expect(
      rotationInterrupts([short, { type: "skill", skill: "ShadowStep" }], allSkillDefinitions).invalidSteps,
    ).toEqual(new Set([0]))
    const [cast] = timeline({ name: "Daunting Strike Full cast", ping: 0, steps: [full] }, allSkillDefinitions)
    expect(cast.effectiveCastTime).toBeCloseTo(0.9117647058823529, 9)
    expect(cast.actions.filter(action => action.type === "damage").map(action => action.time)).toEqual([0.293])
  })

  it("selects the instant Vagrant Sword priority in both directions at cast entry", () => {
    const q = { type: "skill", skill: "DauntingStrike", interruptAt: "DauntingStrikeCancel" } as const
    const wave = { type: "skill", skill: "VagrantSword2", interruptAt: "segment:2:3" } as const
    const steps = [q, wave, { type: "skill", skill: "DauntingStrike" } as const]
    for (const instant of [false, true]) {
      const rows = timeline({ name: "Sword Q and Vagrant", ping: 0, steps }, allSkillDefinitions, {
        initialBuffs: [{ name: instant ? "EnergySurge" : "Shield", stack: 1, appliedAt: 0 }],
        innerWayConditions: ["SwordMorphT0"],
        collectInterruptTimes: true,
      })
      expect(rows.find(row => row.rotationIndex === 1)?.effectiveCastTime).toBeCloseTo(instant ? 0.755 : 2.155, 6)
      const result = rotationInterrupts(steps, allSkillDefinitions, "namelessSword", rows)
      expect(result.invalidSteps).toEqual(new Set([instant ? 1 : 0]))
      expect(canFollowInterrupt(result.before.get(2), "Deflect", allSkillDefinitions.Deflect)).toBe(true)
    }
  })

  it("keeps Shadow Step's old cancel timing and exposes its normal recovery as Full cast", () => {
    const full = { type: "skill", skill: "ShadowStep" } as const
    const saved = { type: "skill", skill: "ShadowStepCancel" } as const
    const short = migrateSkillTiming(saved, allSkillDefinitions)
    expect(short).toEqual({ ...full, interruptAt: saved.skill })
    expect(rotationInterrupts([short], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    expect(
      rotationInterrupts([short, { type: "skill", skill: "Deflect" }], allSkillDefinitions).invalidSteps.size,
    ).toBe(0)
    const [fullCast] = timeline({ name: "Shadow Step", ping: 0, steps: [full] }, allSkillDefinitions)
    const [shortCast] = timeline({ name: "Shadow Step [Cancel]", ping: 0, steps: [short] }, allSkillDefinitions)
    expect(fullCast.effectiveCastTime).toBeCloseTo(0.737, 9)
    expect(shortCast.effectiveCastTime).toBeCloseTo(0.287, 9)
    expect(fullCast.actions.filter(action => action.type === "damage").map(action => action.time)).toEqual([0.287])
    expect(shortCast.actions).toEqual(fullCast.actions)
  })

  it("restricts early follow-ups to the interrupted weapon, Mystic and General skills", () => {
    const heng = { type: "skill", skill: "SnowpartingQ", interruptAt: 0.526 } as const
    const mo = { type: "skill", skill: "PhalanxbaneQ" } as const
    const check = (skill: string) =>
      rotationInterrupts([heng, { type: "skill", skill }], allSkillDefinitions).invalidSteps

    expect(check(mo.skill)).toEqual(new Set([0]))
    expect(check("Deflect").size).toBe(0)
    expect(check("YakshaRush").size).toBe(0)
    expect(check("SummonLightning")).toEqual(new Set([0]))
    expect(rotationInterrupts([{ ...heng, interruptAt: undefined }, mo], allSkillDefinitions).invalidSteps.size).toBe(0)
    expect(
      rotationInterrupts(
        [{ type: "skill", skill: "PhalanxbaneHeavyCharged1", interruptAt: 0.48175799 }, mo],
        allSkillDefinitions,
      ).invalidSteps.size,
    ).toBe(1)
  })

  it.each(["InfernalLight1", "InfernalFlamelashLight1"])("keeps %s Rodent cancels on Twinblades", skill => {
    const check = (followUp: string) => {
      const rotation = migrateRotation({
        name: "Rodent",
        ping: 40,
        steps: [
          { type: "skill", skill: skill + "Rodent" },
          { type: "skill", skill: followUp },
        ],
      })
      return rotationInterrupts(rotation.steps, allSkillDefinitions).invalidSteps
    }
    expect(check("BladeboundThread")).toEqual(new Set([0]))
    expect(check("RodentRampage")).toEqual(new Set([0]))
    expect(check("CalamitysGreed").size).toBe(0)
    expect(check("Dodge").size).toBe(0)
  })

  it.each([
    "InfernalLight1",
    "InfernalLight2",
    "InfernalLight3",
    "InfernalFlamelashLight1",
    "InfernalFlamelashLight2",
    "InfernalFlamelashLight3",
    "InfernalFlamelashLight4",
  ])("migrates %s combo cues without permitting a weapon switch", skill => {
    const alias = skill + "Combo"
    const cut = migrateSkillTiming({ type: "skill", skill: alias }, allSkillDefinitions)
    expect(cut).toEqual(migrateSkillTiming({ type: "skill", skill, interruptAt: alias }, allSkillDefinitions))
    expect(cut).toMatchObject({ skill, interruptAt: expect.any(Number) })
    const check = (next: string) =>
      rotationInterrupts([cut, { type: "skill", skill: next }], allSkillDefinitions).invalidSteps
    expect(check("Dodge").size).toBe(0)
    expect(check("BladeboundThread")).toEqual(new Set([0]))
    expect(check("RodentRampage")).toEqual(new Set([0]))
    expect(check("CalamitysGreed")).toEqual(new Set([0]))
  })
  it("distinguishes the fifth Poet hit from recovery with and without Drink", () => {
    const full = { type: "skill", skill: "DrunkenPoet" } as const
    const cut = { ...full, interruptAt: "DrunkenPoet5HitsCancel" }
    const fan = { type: "skill", skill: "EmeraldBarrier" } as const
    for (const sober of [true, false]) {
      const setup = { effectDefinitions, initialBuffs: sober ? [] : [{ name: "Intoxicated", stack: 1, appliedAt: 0 }] }
      const run = (step: typeof full) =>
        timeline({ name: "Recovery", ping: 0, steps: [step, fan] }, allSkillDefinitions, setup)
      const a = run(full),
        b = run(cut)
      expect(a[0].effectiveCastTime - b[0].effectiveCastTime).toBeCloseTo(1.75 - 0.5382, 8)
      expect(rotationInterrupts([cut, fan], allSkillDefinitions, "vernalUmbrella", b).invalidSteps).toEqual(
        new Set([0]),
      )
      expect(rotationInterrupts([full, fan], allSkillDefinitions, "vernalUmbrella", a).invalidSteps.size).toBe(0)
    }
    expect(
      rotationInterrupts([cut, { type: "skill", skill: "Deflect" }], allSkillDefinitions, "vernalUmbrella").invalidSteps
        .size,
    ).toBe(0)
    expect(
      rotationInterrupts([{ ...full, interruptAt: "DrunkenPoet4Hits" }, fan], allSkillDefinitions, "vernalUmbrella")
        .invalidSteps.size,
    ).toBe(0)
  })

  it("keeps the battle start and attached event on the same retained FA1 actions after migration", () => {
    const saved: RotationRecord = {
      name: "FA1",
      start: { step: 1, action: 1 },
      steps: [
        { type: "event", event: "Qi", after: { action: 2 }, targetQiRatio: 0.5 },
        { type: "skill", skill: "InfernalFlamelashLight1Combo" },
        { type: "skill", skill: "Dodge" },
      ],
    }
    const migrated = migrateRotation(saved)
    expect(migrated.start).toEqual({ step: 1, action: 2 })
    expect(migrated.steps[0]).toMatchObject({ after: { action: 4 } })
    expect(migrateRotation(migrated)).toEqual(migrated)
  })

  it("requires a legal cancel between Flute and Ghostly Step", () => {
    const flute = { type: "skill", skill: "FluteOfTheTides", interruptAt: 0.8 } as const
    const ghostly = { type: "skill", skill: "GhostlyStepsUmbra" } as const
    const deflect = { type: "skill", skill: "Deflect" } as const
    expect(rotationInterrupts([flute, ghostly], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    expect(rotationInterrupts([flute, deflect, ghostly], allSkillDefinitions).invalidSteps.size).toBe(0)
  })

  it("uses the active weapon for a Mystic cast and holds it through a pending interrupt", () => {
    const flute = { type: "skill", skill: "FluteOfTheTides", interruptAt: 0.8 } as const
    const mo = { type: "skill", skill: "PhalanxbaneQ" } as const
    const definitions = {
      ...allSkillDefinitions,
      FluteOfTheTides: { ...allSkillDefinitions.FluteOfTheTides, interruptPriority: { priority: 1 } },
    }
    const swap = { type: "event", event: "MartialArt", before: { action: "start" }, martialArt: "phalanxbane" } as const
    expect(rotationInterrupts([swap, flute, mo], allSkillDefinitions, "snowparting").invalidSteps).toEqual(new Set([1]))
    expect(rotationInterrupts([flute, mo], definitions, "snowparting").invalidSteps).toEqual(new Set([0]))
    expect(rotationInterrupts([swap, flute, mo], definitions, "snowparting").invalidSteps.size).toBe(0)
    expect(rotationInterrupts([flute, swap, mo], definitions, "snowparting").invalidSteps).toEqual(new Set([0]))
  })

  it("preserves the saved Leaping Toad cancel and gives full cast its own recovery", () => {
    const saved = { type: "skill", skill: "LeapingToad" } as const
    const timed = migrateSkillTiming(saved, allSkillDefinitions)
    expect(timed).toMatchObject({ skill: "LeapingToadFull", interruptAt: "LeapingToad" })
    const rows = timeline(
      { name: "Toad timings", ping: 0, steps: [{ type: "skill", skill: "LeapingToadFull" }] },
      allSkillDefinitions,
    )
    expect(rows[0].effectiveCastTime).toBeCloseTo(2.333095643, 9)
    expect(rows[0].actions.filter(action => action.type === "damage")).toHaveLength(2)
  })

  it("releases Flute's delayed ripple at the startup interruption boundary", () => {
    const flute = allSkillDefinitions.FluteOfTheTides
    // Exercise an earlier cutoff even though the editor offers startup as the first choice.
    const definitions = {
      ...allSkillDefinitions,
      FluteOfTheTides: { ...flute, interruptPoints: [{ time: 0.79 }, ...(flute.interruptPoints ?? [])] },
    }
    const cast = (interruptAt?: number) =>
      timeline(
        {
          name: "Flute startup",
          ping: 0,
          infiniteVitality: true,
          steps: [
            { type: "skill", skill: "FluteOfTheTides", interruptAt },
            { type: "skill", skill: "Defense" },
            { type: "event", event: "BattleEnd", startTime: 15 },
          ],
        },
        definitions,
      )

    expect(cast(0.79).some(row => row.step.skill === "FluteRipple")).toBe(false)
    for (const interruptAt of [0.8, undefined]) {
      const rows = cast(interruptAt)
      const parent = rows.find(row => row.kind === "rotation")!
      const ripples = rows.filter(row => row.step.skill === "FluteRipple")

      expect(parent.effectiveCastTime).toBe(interruptAt ?? 3.3)
      expect(ripples).toHaveLength(1)
      const [ripple] = ripples
      expect(ripple.startTime - parent.startTime).toBeCloseTo(0.8, 9)
      const hits = Object.keys(ripple.actionStates).map(
        index => ripple.startTime - parent.startTime + Number(ripple.actions[Number(index)].time),
      )
      expect(hits).toHaveLength(5)
      expect(hits[0]).toBeCloseTo(3.825, 9)
      expect(hits[4]).toBeCloseTo(13.825, 9)
    }
  })

  it("applies the weapon rule before timing-specific priority allowances", () => {
    const steps: RotationRecord["steps"] = [
      { type: "skill", skill: "QiankunsLock", interruptAt: "QiankunsLockCancel" },
      { type: "skill", skill: "VagrantSword2" },
    ]
    expect(rotationInterrupts(steps, allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
  })

  it("uses each alternate cast's own event to time Bursting Nine routes", () => {
    const skill = "BurstingNine"
    const longVolley = "BurstingNine2Shots"
    const shortVolley = "BurstingNine2Shots7Hits"
    const timings = (definitions: Record<string, SkillRecord>) =>
      expandedSkillInterruptOptions(skill, definitions).filter(option => typeof option.key === "string")
    const original = timings(allSkillDefinitions)
    expect(original.filter(option => option.elapsed === 1.925).map(option => option.key)).toEqual([
      longVolley,
      shortVolley,
    ])

    const source = structuredClone(allSkillDefinitions[skill])
    const shortRoute = source.interruptRoutes!.find(entry => entry.route.legacySkillId === shortVolley)!
    const event = shortRoute.route.actions![shortRoute.event.action]
    if (typeof event !== "object") throw new Error("Expected an event defined on the short volley")
    event.time = 1.975
    const definitions = { ...allSkillDefinitions, [skill]: source }

    expect(timings(definitions).find(option => option.key === longVolley)?.elapsed).toBe(1.925)
    expect(timings(definitions).find(option => option.key === shortVolley)?.elapsed).toBe(1.975)
    const [cast] = timeline(
      { name: "Short volley", ping: 0, steps: [{ type: "skill", skill, interruptAt: shortVolley }] },
      definitions,
    )
    expect(cast.effectiveCastTime).toBe(1.975)
    expect(cast.actions.filter(action => action.type === "damage")).toHaveLength(14)
  })

  it("distinguishes Soaring Spin's first-hit timing from the existing one-hit cancel alias", () => {
    const skill = "SoaringSpin2"
    const [, hit, gate] = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    expect(hit).toMatchObject({ elapsed: expect.closeTo(0.794697005, 9), description: { kind: "hit", count: 1 } })
    expect(gate).toMatchObject({ elapsed: expect.closeTo(1.181818182, 9), description: { kind: "interrupt" } })
    const alias = rotationSkillAliases(allSkillDefinitions).byValue.get(rotationSkillAliasValue("SoaringSpin1"))
    expect(alias?.first).toEqual({ type: "skill", skill, interruptAt: gate.key })
  })

  it("accepts ordinary follow-ups at Soaring Spin's one-hit recovery gate", () => {
    const cast = { type: "skill", skill: "SoaringSpin2", interruptAt: "SoaringSpin1" } as const
    const followUps = ["DragonsBreathSmolder", "EmeraldBarrier"]
    for (const skill of followUps) {
      const steps: RotationRecord["steps"] = [cast, { type: "skill", skill }]
      expect(rotationInterrupts(steps, allSkillDefinitions, "vernalUmbrella").invalidSteps.size).toBe(0)
    }
    const steps: RotationRecord["steps"] = [cast, { type: "skill", skill: "EmeraldBarrier" }]
    const [soaring, fan] = timeline(
      { name: "Soaring Spin recovery", ping: 0, infiniteVitality: true, steps },
      allSkillDefinitions,
    )
    expect(soaring.actions.filter(action => action.type === "damage")).toHaveLength(1)
    expect(fan.startTime - soaring.startTime).toBeCloseTo(1.181818182, 9)
    expect(
      rotationInterrupts(
        [{ ...cast, interruptAt: 0.7946970054545454 }, steps[1]],
        allSkillDefinitions,
        "vernalUmbrella",
      ).invalidSteps,
    ).toEqual(new Set([0]))
  })

  it("can interrupt Soaring Spin as soon as its dodge window opens", () => {
    const skill = "SoaringSpin2"
    const [dodge] = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    const steps: RotationRecord["steps"] = [
      { type: "skill", skill, interruptAt: dodge.key },
      { type: "skill", skill: "Deflect" },
    ]
    expect(dodge.description).toEqual({ kind: "dodge" })
    expect(rotationInterrupts(steps, allSkillDefinitions).invalidSteps.size).toBe(0)
    const [soaring, deflect] = timeline(
      { name: "Immediate Soaring Spin dodge", ping: 40, infiniteVitality: true, steps },
      allSkillDefinitions,
      { collectInterruptTimes: true },
    )
    expect(soaring.interruptTimes?.get(dodge.key)).toBe(0)
    expect(soaring.effectiveCastTime).toBe(0)
    expect(soaring.actions.some(action => action.type === "damage")).toBe(false)
    expect(deflect.step.skill).toBe("Deflect")
    expect(deflect.startTime).toBeCloseTo(soaring.startTime + 0.04)
  })

  it("uses Reveldrift's non-combat marker to open the Realmplay recast", () => {
    const reveldrift = { type: "skill", skill: "Reveldrift" } as const
    const realmplay = { type: "skill", skill: "Realmplay" } as const
    const chain = [{ ...reveldrift, interruptAt: 0.63 }, realmplay]
    const validate = (steps: RotationRecord["steps"]) => rotationInterrupts(steps, allSkillDefinitions).invalidSteps

    expect(validate(chain).size).toBe(0)
    expect(validate([realmplay])).toEqual(new Set([0]))
    expect(validate([reveldrift, realmplay])).toEqual(new Set([1]))
    expect(validate([{ ...reveldrift, interruptAt: "ReveldriftCancel" }, realmplay])).toEqual(new Set([0, 1]))
    expect(validate([chain[0], { type: "skill", skill: "HeroesBloodInebriate" }])).toEqual(new Set([0]))
    expect(validate([chain[0], { type: "skill", skill: "Deflect" }])).toEqual(new Set([0]))
    expect(migrateSkillTiming({ ...reveldrift, skill: "ReveldriftCancel" }, allSkillDefinitions)).toEqual({
      ...reveldrift,
      interruptAt: "ReveldriftCancel",
    })

    const rows = timeline({ name: "Twinblade recast", ping: 0, steps: chain }, allSkillDefinitions)
    const opener = rows.find(row => row.step.skill === "Reveldrift")!
    const followUp = rows.find(row => row.step.skill === "Realmplay")!
    expect(opener.effectiveCastTime).toBe(0.63)
    expect(followUp.startTime - opener.startTime).toBeCloseTo(0.63, 9)
    expect(Object.keys(opener.actionStates)).toHaveLength(3)
    expect(followUp.actions.filter(action => action.type === "damage")).toHaveLength(1)
  })

  it("rejects equal and lower priority unless the selected point explicitly allows the follow-up", () => {
    const point = { type: "skill", skill: "EndlessCloud", interruptAt: 0.3125 } as const
    const check = (skill: string) =>
      rotationInterrupts(
        [point, { type: "event", event: "Move", before: { action: "start" }, distance: 2 }, { type: "skill", skill }],
        allSkillDefinitions,
      ).invalidSteps

    expect(check("Deflect").size).toBe(0)
    expect(check("EmeraldDewtouch1").size).toBe(0)
    expect(check("MorningDrizzle")).toEqual(new Set([0]))
    expect(check("FourfoldInquiry1")).toEqual(new Set([0]))
    expect(rotationInterrupts([point], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
    expect(
      rotationInterrupts(
        [point, { type: "event", event: "Delay", duration: 1 }, { type: "skill", skill: "Deflect" }],
        allSkillDefinitions,
      ).invalidSteps,
    ).toEqual(new Set([0]))
  })

  it("offers an existing hit time as an interrupt when the source admits higher priority throughout the cast", () => {
    const skill = allSkillDefinitions.AddledMind
    const cast = timeline(
      {
        name: "Existing hit timing",
        ping: 0,
        infiniteVitality: true,
        steps: [
          { type: "skill", skill: "AddledMind", interruptAt: 0.408 },
          { type: "skill", skill: "Deflect" },
        ],
      },
      allSkillDefinitions,
    )[0]
    const retainedHits = Object.keys(cast.actionStates).filter(index => cast.actions[Number(index)].type === "damage")

    expect(skillInterruptPoints(skill)).toContainEqual({ time: 0.408 })
    expect(cast.effectiveCastTime).toBe(0.408)
    expect(retainedHits).toHaveLength(2)
  })

  it("shortens recovery and keeps the boundary hit, detached action and cast-end effect", () => {
    const rows = timeline({
      name: "Interrupt",
      ping: 40,
      steps: [
        { type: "event", event: "Qi", before: { action: 2 }, targetQiRatio: 0 },
        { type: "skill", skill: "Cast", interruptAt: 1 },
        { type: "skill", skill: "Swift" },
      ],
    })
    const cast = rows.find(row => row.step.skill === "Cast")!
    const followUp = rows.find(row => row.step.skill === "Swift")!

    expect(followUp.startTime - cast.startTime).toBeCloseTo(0.54, 9)
    expect(cast.actions.map(action => action.type)).toEqual(["damage", "damage", "inactive", "apply", "damage"])
    expect(Object.keys(cast.actionStates)).toEqual(["0", "1", "3", "4"])
    expect(followUp.buffs.has("Completed")).toBe(true)
    expect(followUp.targetQiRatio).toBe(1)
    expect(rows.some(row => row.step.skill === "Late")).toBe(false)
  })

  it("cuts a composite at its referenced hit and drops the remaining segments", () => {
    const rows = timeline(
      {
        name: "Composite interrupt",
        ping: 0,
        steps: [
          { type: "skill", skill: "Combo", interruptAt: 0.75 },
          { type: "skill", skill: "Swift" },
        ],
      },
      {
        ...skills,
        Combo: { subAction: [{ value: ["Hold", "Hit"], interrupts: [{ part: 1, action: 0 }] }, "Hit"] },
        Hold: { castTime: 0.5 },
        Hit: {
          castTime: 1,
          action: [
            { type: "damage", time: 0.75, phyCoef: 1 },
            { type: "damage", time: 1, phyCoef: 1 },
          ],
        },
      },
    )

    expect(rows[0].effectiveCastTime).toBe(1.25)
    expect(rows[1].startTime).toBe(1.25)
    expect(rows[0].actions.map(action => action.type)).toEqual(["damage", "inactive", "inactive", "inactive"])
    expect(Object.keys(rows[0].actionStates)).toEqual(["0"])
  })

  it("preserves the trigger ordinal of an action that survives a cancelled trigger", () => {
    const rows = timeline(
      {
        name: "Triggered attachment",
        ping: 0,
        steps: [
          { type: "event", event: "Qi", before: { trigger: 0, action: 0 }, targetQiRatio: 0 },
          { type: "event", event: "Qi", before: { trigger: 1, action: 0 }, targetQiRatio: 0.5 },
          { type: "skill", skill: "Cast", interruptAt: 1 },
          { type: "skill", skill: "Swift" },
        ],
      },
      {
        ...skills,
        Cast: {
          castTime: 2,
          interruptPoints: [{ time: 1, retain: [1] }],
          action: [
            { type: "trigger", time: 1.25, value: "Late" },
            { type: "trigger", time: 1.5, value: "Late" },
          ],
        },
      },
    )
    const triggers = rows.filter(row => row.step.skill === "Late")

    expect(triggers).toHaveLength(1)
    expect(triggers[0]?.actionStates[0]?.targetQiRatio).toBe(0.5)
  })

  it("applies the hit modifier to authored damage, including components, while triggers use their own outcomes", () => {
    const rows = timeline(
      { name: "Forced hit", steps: [{ type: "skill", skill: "Composite", hitModifier: "affinity" }] },
      { ...skills, Composite: { subAction: ["Cast"] } },
    )
    const cast = rows.find(row => row.step.skill === "Composite")!
    const trigger = rows.find(row => row.step.skill === "Late")!
    expect(cast.actions.filter(action => action.type === "damage").map(action => action.hitModifier)).toEqual([
      "affinity",
      "affinity",
      "affinity",
    ])
    expect(trigger.actions[0].hitModifier).toBeUndefined()
  })

  it("applies Force Critical to the delayed Flute ripples after a startup cancel", () => {
    const rows = timeline(
      {
        name: "Forced Flute ripple",
        ping: 0,
        infiniteVitality: true,
        steps: [
          { type: "skill", skill: "FluteOfTheTides", interruptAt: "FluteOfTheTidesCancel", hitModifier: "critical" },
          { type: "skill", skill: "Defense" },
          { type: "event", event: "BattleEnd", startTime: 15 },
        ],
      },
      allSkillDefinitions,
    )
    const ripple = rows.find(row => row.step.skill === "FluteRipple")
    const hits = ripple?.actions.filter(action => action.type === "damage") ?? []
    expect(hits).toHaveLength(5)
    expect(hits.every(hit => hit.hitModifier === "critical")).toBe(true)
  })

  it.each([
    ["PiercingDart", "PiercingDartSweep7"],
    ["ScarletSpin", "ScarletSpinStage4"],
    ["SpringAway", "SpringAwayProjectile"],
    ["Whaledraft", "FalconsPursuit"],
  ])("shares %s's forced critical outcome with its follow-up hits", (skill, followUp) => {
    const rows = timeline(
      {
        name: "Forced follow-up",
        ping: 0,
        steps: [
          { type: "skill", skill, hitModifier: "critical" },
          { type: "event", event: "BattleEnd", startTime: 15 },
        ],
      },
      allSkillDefinitions,
      {
        effectDefinitions: {
          FlowerBurial: { duration: 12 },
          SpringAwayChannel: { duration: 10 },
          DraughtDrinkMarks: {},
        },
        initialBuffs: [{ name: "DraughtDrinkMarks", stack: 1 }],
      },
    )
    const hits = rows.filter(row => row.step.skill === followUp).flatMap(row => row.actions)
    const outcomes = new Set(hits.filter(action => action.type === "damage").map(action => action.hitModifier))
    expect(outcomes).toEqual(new Set(["critical"]))
  })

  it.each([
    ...[1, 2, 3, 4].map(stage => `InfernalLight${stage}`),
    ...[1, 2, 3, 4, 5].map(stage => `InfernalFlamelashLight${stage}`),
  ])("forces Critical and Affinity on the Rodent triggered by %s", skill => {
    for (const hitModifier of ["critical", "affinity"] as const) {
      const rows = timeline(
        {
          name: "Forced Rodent",
          ping: 0,
          steps: [
            { type: "event", event: "Qi", before: { trigger: 0, action: 0 }, targetQiRatio: 0.5 },
            { type: "skill", skill, interruptAt: `${skill}Rodent`, hitModifier },
            { type: "event", event: "BattleEnd", startTime: 2 },
          ],
        },
        allSkillDefinitions,
        { effectDefinitions, initialBuffs: [{ name: "RodentRampage", stack: 1, appliedAt: 0 }] },
      )
      const rodent = rows.find(row => row.step.skill === "Rodent")
      expect(rodent?.actionStates[0]?.targetQiRatio).toBe(0.5)
      expect(rodent?.actions.find(action => action.type === "damage")?.hitModifier).toBe(hitModifier)
    }
  })

  it("keeps a forced miss's cast duration and independent triggers while removing its direct hits", () => {
    const definitions = { ...skills, Composite: { subAction: ["Cast"] } }
    const full = timeline({ name: "Full", steps: [{ type: "skill", skill: "Composite" }] }, definitions)
    const missed = timeline(
      { name: "Missed", steps: [{ type: "skill", skill: "Composite", hitModifier: "miss" }] },
      definitions,
    )
    expect(missed[0].effectiveCastTime).toBe(full[0].effectiveCastTime)
    expect(missed[0].actions.filter(action => action.type === "damage")).toEqual([])
    expect(missed.find(row => row.step.skill === "Late")?.actions[0]?.type).toBe("damage")
  })

  it.each([
    ["EmeraldBarrierMiss", "EmeraldBarrier"],
    ["CycloneWaltzReturnNoHit", "CycloneWaltzReturn"],
  ])("migrates %s to Force Miss while preserving its historical action slots", (legacy, base) => {
    const original = { type: "skill", skill: legacy } as const
    const migrated = migrateSkillTiming(original, allSkillDefinitions)
    expect(migrated).toEqual({ type: "skill", skill: base, hitModifier: "miss" })
    const known = timeline({ name: "Legacy miss", steps: [original] }, allSkillDefinitions)[0]
    const current = timeline({ name: "Migrated miss", steps: [migrated] }, allSkillDefinitions)[0]
    expect(current.actions).toEqual(known.actions)
    expect(current.actions.some(action => action.type === "damage")).toBe(false)
    expect(current.effectiveCastTime).toBe(known.effectiveCastTime)
  })

  it("migrates a variant to its base skill and preserves its timeline through export", () => {
    const steps: RotationRecord["steps"] = [
      { type: "skill", skill: "CloudburstHealing", interruptAt: 0 },
      { type: "skill", skill: "Deflect", hitModifier: "affinity" },
      { type: "skill", skill: "CloudburstHealingCancel" },
    ]
    const exported = exportRotationEntries([
      { id: "interrupt", rotation: { name: "Interrupt", steps }, martialArts: ["panaceaFan", "soulshadeUmbrella"] },
    ])
    const imported = mergeImportedRotationEntries([], JSON.parse(exported))

    const migrated = imported.entries[0]!.rotation.steps
    expect(migrated).toEqual([
      steps[0],
      steps[1],
      { type: "skill", skill: "CloudburstHealing", interruptAt: "CloudburstHealingCancel" },
    ])
    expect(allSkillDefinitions.CloudburstHealingCancel).toBeUndefined()
    const originalRows = timeline({ name: "Original", steps }, allSkillDefinitions)
    const migratedRows = timeline({ name: "Migrated", steps: migrated }, allSkillDefinitions)
    expect(migratedRows).toEqual(originalRows)
  })

  it("loads all saved forms of the retired zero-second dodge as full Perfect Dodge", () => {
    const rotation: RotationRecord = {
      name: "Legacy dodge",
      steps: [
        { type: "skill", skill: "PerfectDodgeCancel" },
        { type: "skill", skill: "PerfectDodge", interruptAt: "PerfectDodgeCancel" },
        { type: "skill", skill: "PerfectDodge", interruptAt: 0 },
      ],
    }
    const exported = exportRotationEntries([{ id: "legacy-dodge", rotation, martialArts: ["heavenwill", "skygrasp"] }])
    const imported = mergeImportedRotationEntries([], JSON.parse(exported)).entries[0].rotation
    const fullDodge = { type: "skill", skill: "PerfectDodge" }
    expect(migrateRotation(rotation).steps).toEqual([fullDodge, fullDodge, fullDodge])
    expect(imported.steps).toEqual([fullDodge, fullDodge, fullDodge])
    const rows = timeline(imported, allSkillDefinitions)
    expect(rows.filter(row => row.step.skill === "PerfectDodge").map(row => row.effectiveCastTime)).toEqual([
      0.4, 0.4, 0.4,
    ])
  })
})

it("opens ordinary follow-ups at MOVEPOST while keeping the early priority cut and weapon checks", () => {
  const valid = (interruptAt: number, followUp: string) =>
    rotationInterrupts(
      [
        { type: "skill", skill: "DriftingLanterns", interruptAt },
        { type: "skill", skill: followUp },
      ],
      allSkillDefinitions,
      "snowparting",
    ).invalidSteps.size === 0
  expect(valid(1.217391, "SnowpartingSpecial")).toBe(false)
  expect(valid(1.217391, "Deflect")).toBe(true)
  expect(valid(1.234783, "SnowpartingSpecial")).toBe(true)
  expect(valid(1.234783, "Flamelash")).toBe(false)
})

it("admits lower priorities at and after MOVEPOST without bypassing exclusive routes", () => {
  const source = allSkillDefinitions.SnaringLash
  const accepts = (time: number, only?: string[]) =>
    canFollowInterrupt({ source, point: { time, only }, waited: 0 }, "Probe", {
      tags: ["General"],
      interruptPriority: { priority: 1 },
    })
  expect(accepts(0.365)).toBe(false)
  expect(accepts(0.97)).toBe(true)
  expect(accepts(1.231)).toBe(true)
  expect(accepts(1.231, ["Other"])).toBe(false)
})

it.each(Object.keys(allSkillDefinitions).filter(skill => allSkillDefinitions[skill].interruptPriority?.movePost))(
  "%s offers MOVEPOST once and schedules the next input there",
  skill => {
    const gate = allSkillDefinitions[skill].interruptPriority!.movePost!
    const options = expandedSkillInterruptOptions(skill, allSkillDefinitions)
    expect(options.filter(option => option.elapsed === gate.time)).toHaveLength(1)
    const steps: RotationRecord["steps"] = [
      { type: "skill", skill, interruptAt: gate.time },
      { type: "skill", skill: "GoldenBodyCancel" },
    ]
    const rows = timeline({ name: skill, ping: 0, steps }, allSkillDefinitions, {
      effectDefinitions,
      initialResources: { Dew: 100, Endurance: 100, Vitality: 100, Hellfire: 100 },
    })
    expect(rows.find(row => row.rotationIndex === 1 && row.kind === "rotation")?.startTime).toBeCloseTo(gate.time, 6)
    expect(rotationInterrupts(steps, allSkillDefinitions, undefined, rows).invalidSteps).toEqual(new Set())
  },
)
