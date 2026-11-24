import { describe, expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { allSkillDefinitions } from "@/application/gameData/skills"
import { buildRotationTimeline, type RotationRecord, type SkillRecord } from "@/calculations/rotationTimeline"
import { exportRotationEntries, mergeImportedRotationEntries } from "@/rotationTransfer"
import { rotationInterrupts, skillInterruptPoints } from "@/skillInterrupts"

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

  it("cuts a composite at the selected segment and drops the remaining segments", () => {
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
        Combo: { subAction: ["Hold", "Hit", "Hit"], interruptPoints: [{ segment: 1, time: 0.75 }] },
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

  it("preserves the selected timing and existing skill IDs through a rotation export", () => {
    const steps: RotationRecord["steps"] = [
      { type: "skill", skill: "CloudburstHealing", interruptAt: 0 },
      { type: "skill", skill: "Deflect" },
      { type: "skill", skill: "CloudburstHealingCancel" },
    ]
    const exported = exportRotationEntries([
      { id: "interrupt", rotation: { name: "Interrupt", steps }, martialArts: ["panaceaFan", "soulshadeUmbrella"] },
    ])
    const imported = mergeImportedRotationEntries([], JSON.parse(exported))

    expect(imported.entries[0]?.rotation.steps).toEqual(steps)
  })
})
