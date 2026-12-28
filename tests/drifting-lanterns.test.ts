import buffs from "@gamedata/buff/mystic.json"
import general from "@gamedata/skill/general.json"
import mystic from "@gamedata/skill/mystic.json"
import sword from "@gamedata/skill/strategic-sword.json"
import { expect, it } from "vitest"

import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateEditorTimeline } from "@/calculations/editorTimeline"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline, type RotationStep } from "@/calculations/rotationTimeline"
import { flightSeconds } from "@/calculations/skillMovement"
import { emptyStats } from "@/data/statDefinitions"
import { rotationInterrupts } from "@/skillInterrupts"

import { asEffectDefinitions, asSkillRecords } from "./helpers/shippedData"

function simulate(wait?: number, attack?: number, interruptAt?: number) {
  const steps: RotationStep[] = [{ type: "skill", skill: "DriftingLanterns", interruptAt }]
  if (wait !== undefined)
    steps.push({ type: "skill", skill: "Wait" }, { type: "skill", skill: "DriftingLanternsDetonate" })
  if (attack !== undefined) steps.push({ type: "event", event: "TakeDamage", startTime: attack, damage: 1 })
  steps.push({ type: "skill", skill: "Finish" })
  return buildRotationTimeline({
    rotation: { name: "Lanterns", steps },
    initialResources: { Vitality: 100 },
    skills: { ...asSkillRecords(mystic), Wait: { castTime: wait, action: [] }, Finish: { castTime: 16, action: [] } },
    effectDefinitions: asEffectDefinitions(buffs),
    eventDefinitions: { TakeDamage: { action: [{ type: "takeDamage", time: 0 }] } },
    dots: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: [],
  })
}
function hits(rows: ReturnType<typeof simulate>) {
  return rows.flatMap(r =>
    r.actions
      .filter(a => a.type === "damage")
      .map(a => ({ skill: r.step.skill, time: r.startTime + Number(a.time), coef: Number(a.phyCoef) })),
  )
}
it("accelerates before each flight tick and cruises at the speed cap", () => {
  const arrow = { speed: 6, acceleration: 35, maxSpeed: 25, duration: 3 }
  expect(flightSeconds(arrow, 100)).toBeUndefined()
  expect(flightSeconds({ ...arrow, detonateOnExpiry: true }, 100)).toBe(3)
  expect([1, 3, 5, 10, 15].map(distance => flightSeconds(arrow, distance))).toEqual(
    [8, 17, 24, 37, 49].map(ticks => ticks / 60),
  )
})

it("allows only higher priority skills at the early cancel and ordinary chaining at recovery", () => {
  const skills = asSkillRecords({ ...general, ...mystic })
  const invalid = (skill: string, interruptAt?: number) =>
    rotationInterrupts(
      [
        { type: "skill", skill: "DriftingLanterns", interruptAt },
        { type: "skill", skill },
      ],
      skills,
    ).invalidSteps
  expect(invalid("Deflect", 1.217391).size).toBe(0)
  expect(invalid("GoldenBodyCancel", 1.217391)).toEqual(new Set([0]))
  expect(invalid("GoldenBodyCancel").size).toBe(0)
  expect(simulate().find(row => row.step.skill === "Finish")!.startTime).toBeCloseTo(1.737391, 6)
})

it("spends Vitality once on launch for both automatic arrows and manual detonation", () => {
  for (const wait of [undefined, 2]) {
    const rows = simulate(wait)
    expect(rows.find(row => row.step.skill === "DriftingLanterns")!.resourceConsumption?.Vitality).toBe(50)
    expect(rows.find(row => row.step.skill === "Finish")!.resources.Vitality).toBe(50)
  }
})

it("fires five independent delayed arrows at level 81", () => {
  const shots = hits(simulate())
  expect(shots).toHaveLength(5)
  expect(shots.reduce((sum, a) => sum + a.coef, 0)).toBeCloseTo(5.9417358 * 2)
  expect(shots[4].time - shots[0].time).toBeCloseTo(6.4)
})
it("reserves only uncommitted lanterns and preserves a pending launch", () => {
  const shots = hits(simulate(4.68))
  expect(shots.filter(a => a.skill === "LanternBlast")).toHaveLength(4)
  expect(shots.filter(a => a.skill === "LanternFirstShot")).toHaveLength(1)
  expect(shots.reduce((sum, a) => sum + a.coef, 0)).toBeCloseTo(5.9417358 * (0.4 + 4 * 0.28))
  expect(shots).toHaveLength(5)
})
it("keeps a committed self hit inside the detonation backstep's dodge window", () => {
  const rows = simulate(4.83)
  const shots = hits(rows)
  const first = shots.find(a => a.skill === "LanternFirstShot")!
  const recast = rows.find(r => r.step.skill === "DriftingLanternsDetonate")!
  expect(first.time - recast.startTime).toBeGreaterThan(0.05)
  expect(first.time - recast.startTime).toBeLessThan(0.35)
  expect(shots.filter(a => a.skill === "LanternCounter")).toHaveLength(1)
  expect(shots.filter(a => a.skill === "LanternBlast")).toHaveLength(4)
})
it("only permits detonation during Archery", () => {
  for (const wait of [0, 2, 12]) {
    const rows = simulate(wait)
    const recast = rows.find(r => r.step.skill === "DriftingLanternsDetonate")!
    expect(!!recast.invalidCombo).toBe(wait !== 2)
    expect(hits(rows).filter(a => a.skill === "LanternBlast")).toHaveLength(wait === 2 ? 5 : 0)
  }
})
it("rewards only a hit inside the recast dodge window", () => {
  const start = simulate(2).find(r => r.step.skill === "DriftingLanternsDetonate")!.startTime
  for (const offset of [0.02, 0.2, 0.4]) {
    const shots = hits(simulate(2, start + offset))
    expect(shots.filter(a => a.skill === "LanternCounter")).toHaveLength(offset === 0.2 ? 1 : 0)
  }
})

function splash(
  distance: number,
  {
    avoid,
    manual,
    defense = 0,
    extra = [],
    ping = 0,
  }: { avoid?: "Dodge" | "Deflect"; manual?: boolean; defense?: number; extra?: RotationStep[]; ping?: number } = {},
) {
  const steps: RotationStep[] = [
    { type: "skill", skill: "DriftingLanterns" },
    { type: "event", event: "Move", startTime: 6.7, distance },
  ]
  if (manual) steps.push({ type: "skill", skill: "Wait" }, { type: "skill", skill: "DriftingLanternsDetonate" })
  if (avoid) steps.push({ type: "skill", skill: "Wait" }, { type: "skill", skill: avoid })
  steps.push(...extra, { type: "skill", skill: "Observe" })
  const result = calculateRotationBaseline(
    {
      timeline: {
        rotation: { name: "Lantern splash", steps, eventTimeReference: "battleStart", distanceEvaluation: true, ping },
        maxHP: 10000,
        skills: {
          ...asSkillRecords({ ...general, ...mystic, ...sword }),
          Wait: { castTime: avoid ? 5.03 : 2, action: [] },
          Observe: { castTime: 16, action: [{ type: "setResource", value: "Probe", amount: 1, time: 15 }] },
        },
        effectDefinitions: asEffectDefinitions(buffs),
        eventDefinitions: {
          Move: { action: [{ type: "move", time: 0 }] },
          TakeDamage: { action: [{ type: "takeDamage", time: 0 }] },
        },
        dots: {},
        weapons: [],
        innerWayConditions: [],
        innerWayRules: [],
        setupEffects: [],
      },
      startAnchor: { rowId: "rotation-0" },
      stats: { ...emptyStats, minPhys: 100, maxPhys: 100, precision: 1, maxHp: 10000 },
      weapons: [],
      attunement: emptyAttunementStats,
      enemy: {
        name: "Dummy",
        level: 1,
        defense,
        physicalResistance: 0,
        bellstrikeResistance: 0,
        stonesplitResistance: 0,
        silkbindResistance: 0,
        bamboocutResistance: 0,
        judgementResistance: 0,
      },
      statPriority: [],
      attunementPriority: [],
      innerWayPriority: [],
      setupComparisons: {},
    },
    true,
  )
  const losses = result.timeline.flatMap(r => r.actions.filter(a => a.type === "takeDamage").map(a => Number(a.damage)))
  return {
    losses,
    timeline: result.timeline,
    hp: result.timeline.find(r => r.step.skill === "Observe")!.actionStates[0].currentHP,
    damage: result.metrics.totalDamage,
  }
}

it("checks self splash at impact, without crediting it to outgoing damage", () => {
  const close = splash(3)
  const far = splash(3.001)
  expect(close.losses).toHaveLength(5)
  expect(close.losses[0]).toBeCloseTo((5.9417358 * 100 + 980.386407) * 0.02)
  expect(close.hp).toBeCloseTo(10000 - 5 * close.losses[0])
  expect(far.losses).toEqual([])
  expect(far.hp).toBe(10000)
  expect(far.damage).toBeCloseTo(close.damage)
  expect(splash(3, { defense: 1000 }).losses).toEqual(close.losses)
})

it.each(["Deflect", "Dodge"] as const)("allows %s to avoid the first splash", avoid => {
  const guarded = splash(1, { avoid })
  expect(guarded.losses[0]).toBe(0)
  expect(guarded.losses[1]).toBeGreaterThan(0)
})
it("excludes manual blasts from self damage", () => {
  expect(splash(1, { manual: true }).losses).toEqual([])
})

it("dodges automatic Lanterns splash during Sword Charged release without a dodge input", () => {
  const baseline = splash(1)
  const shot = hits(baseline.timeline)[0].time
  const start = baseline.timeline.find(r => r.step.skill === "Observe")!.startTime
  const { losses, timeline } = splash(1, {
    extra: [
      { type: "event", event: "Delay", duration: shot - start - 0.8 },
      { type: "skill", skill: "SecondTrackSlash1" },
    ],
  })
  expect(losses[0]).toBe(0)
  expect(losses[1]).toBeGreaterThan(0)
  expect(timeline.find(r => r.step.skill === "PerfectDodgeSuccess")?.startTime).toBeCloseTo(shot)
})
const parry: RotationStep = { type: "skill", skill: "DeflectSuccessful" }
const dodge: RotationStep = { type: "skill", skill: "PerfectDodge" }

it("shows actual contact rewards in the editor and skips a shot after moving out of range", () => {
  const { timeline } = calculateEditorTimeline({
    rotation: {
      name: "Lantern preview",
      eventTimeReference: "battleStart",
      steps: [
        { type: "skill", skill: "DriftingLanterns" },
        { type: "event", event: "Move", startTime: 6.7, distance: 4 },
        { type: "event", event: "Move", startTime: 8, distance: 2 },
        dodge,
      ],
    },
    skills: asSkillRecords({ ...general, ...mystic }),
    effectDefinitions: asEffectDefinitions(buffs),
    eventDefinitions: { Move: { action: [{ type: "move", time: 0 }] } },
    dots: {},
    weapons: [],
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
  })
  const second = hits(timeline)[1].time
  expect(timeline.find(row => row.step.skill === "PerfectDodge")!.startTime).toBeCloseTo(second - 0.1)
  expect(timeline.filter(row => row.step.skill === "PerfectDodgeSuccess").map(row => row.startTime)).toEqual([second])
})

it("reserves successive automatic hits for successful deflect and perfect dodge before either shot commits", () => {
  const { timeline, losses } = splash(3, { extra: [parry, dodge], ping: 40 })
  const shots = hits(timeline)
  const start = (skill: string) => timeline.find(row => row.step.skill === skill)!.startTime
  expect(start("DeflectSuccessful")).toBeCloseTo(shots[0].time - 0.2)
  expect(start("PerfectDodge")).toBeCloseTo(shots[1].time - 0.1)
  expect(start("DeflectSuccess")).toBeCloseTo(shots[0].time)
  expect(start("PerfectDodgeSuccess")).toBeCloseTo(shots[1].time)
  expect(losses.slice(0, 2)).toEqual([0, 0])
  expect(losses[2]).toBeGreaterThan(0)
})

it("aligns to a committed arrow and gives earlier scheduled enemy hits priority", () => {
  const { timeline, losses } = splash(1, {
    extra: [{ type: "event", event: "TakeDamage", startTime: 6.55, damage: 20 }, parry, dodge],
  })
  expect(timeline.find(r => r.step.skill === "DeflectSuccess")!.startTime).toBeCloseTo(6.55)
  expect(timeline.find(r => r.step.skill === "PerfectDodgeSuccess")!.startTime).toBeCloseTo(hits(timeline)[0].time)
  expect(losses.slice(0, 2)).toEqual([0, 0])
})

it("skips out-of-range and detonated shots when choosing an attack", () => {
  for (const result of [splash(3.01, { extra: [parry] }), splash(1, { manual: true, extra: [parry] })]) {
    const start = result.timeline.find(r => r.step.skill === "DeflectSuccessful")!.startTime
    expect(start).toBeLessThan(7)
    expect(result.timeline.find(r => r.step.skill === "DeflectSuccess")!.startTime).toBe(start)
  }
})

it.each([1.217391, 1.234783])("preserves automatic arrows and detonation after a %ss cut", interruptAt => {
  const rows = simulate(undefined, undefined, interruptAt)
  expect(rows.find(r => r.step.skill === "Finish")!.startTime).toBeCloseTo(interruptAt, 6)
  expect(hits(rows)).toEqual(hits(simulate()))
  expect(hits(simulate(3, undefined, interruptAt)).filter(hit => hit.skill === "LanternBlast")).toHaveLength(5)
})
