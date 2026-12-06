import { describe, expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { allSkillDefinitions } from "@/application/gameData/skills"
import { defaultRotationEntries, migrateRotation } from "@/application/rotationCatalog"
import {
  buildRotationTimeline,
  expandedSkillInterruptOptions,
  type RotationRecord,
  type SkillRecord,
} from "@/calculations/rotationTimeline"
import { exportRotationEntries, mergeImportedRotationEntries } from "@/rotationTransfer"
import { migrateSkillTiming, rotationInterrupts, skillInterruptPoints } from "@/skillInterrupts"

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

const timeline = (rotation: RotationRecord, definitions = skills) =>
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
  })

describe("skill interrupts", () => {
  it("accepts the interrupt follow-ups in every bundled rotation", () => {
    const invalid = defaultRotationEntries.filter(
      entry => rotationInterrupts(entry.rotation.steps, allSkillDefinitions, entry.martialArts[0]).invalidSteps.size,
    )
    expect(invalid.map(entry => entry.id)).toEqual([])
  })

  it("allows Defense at Stonebreaker Cleave's hit with its native priority", () => {
    const defend = { type: "skill", skill: "Defense" } as const
    const cleave = { type: "skill", skill: "StonebreakerCleave", interruptAt: 0.5 } as const
    const strike = { type: "skill", skill: "InnerBalanceStrikeIII1", interruptAt: 0.48 } as const
    expect(rotationInterrupts([cleave, defend], allSkillDefinitions).invalidSteps.size).toBe(0)
    expect(rotationInterrupts([strike, defend], allSkillDefinitions).invalidSteps).toEqual(new Set([0]))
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
    )
    expect(option.elapsed).toBeCloseTo(0.7779487, 7)
    expect(cast.effectiveCastTime).toBeCloseTo(1.0066667, 7)
    expect(cast.actions.filter(action => action.type === "damage")).toHaveLength(1)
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
        [{ type: "skill", skill: "PhalanxbaneHeavyCharged1", interruptAt: 0.3875 }, mo],
        allSkillDefinitions,
      ).invalidSteps.size,
    ).toBe(0)
  })

  it("uses the active weapon for a Mystic cast and holds it through a pending interrupt", () => {
    const flute = { type: "skill", skill: "FluteOfTheTides", interruptAt: 0.8 } as const
    const mo = { type: "skill", skill: "PhalanxbaneQ" } as const
    const swap = { type: "event", event: "MartialArt", before: { action: "start" }, martialArt: "phalanxbane" } as const
    expect(rotationInterrupts([flute, mo], allSkillDefinitions, "snowparting").invalidSteps).toEqual(new Set([0]))
    expect(rotationInterrupts([swap, flute, mo], allSkillDefinitions, "snowparting").invalidSteps.size).toBe(0)
    expect(rotationInterrupts([flute, swap, mo], allSkillDefinitions, "snowparting").invalidSteps).toEqual(new Set([0]))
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
    expect(validate([chain[0], { type: "skill", skill: "Deflect" }]).size).toBe(0)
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
