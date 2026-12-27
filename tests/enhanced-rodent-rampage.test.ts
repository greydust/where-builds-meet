import buffs from "@gamedata/buff/bamboocut-wind.json"
import echoes from "@gamedata/innerway/echoes-of-oblivion.json"
import vendetta from "@gamedata/innerway/vendetta.json"
import infernal from "@gamedata/skill/infernal-twinblades.json"
import mortal from "@gamedata/skill/mortal-rope-dart.json"
import { describe, expect, it } from "vitest"

import {
  buildRotationTimeline,
  type InnerWayEffectRule,
  type RotationStep,
  type TimelineBuildInput,
} from "@/calculations/rotationTimeline"

import { asEffectDefinitions, asSkillRecords, skillActions } from "./helpers/shippedData"
import { rowCasting } from "./helpers/timelineRows"

const cast = (skill: string): RotationStep => ({ type: "skill", skill })
const delay = (duration: number): RotationStep => ({ type: "event", event: "Delay", duration })
function input(steps: RotationStep[], tier = -1): TimelineBuildInput {
  return {
    rotation: { name: "Enhanced Rodent Rampage", ping: 0, steps },
    skills: asSkillRecords({ ...mortal, ...infernal }),
    effectDefinitions: asEffectDefinitions(buffs),
    eventDefinitions: {},
    dots: {},
    innerWayConditions: [],
    setupEffects: [],
    weapons: ["mortalRopeDart", "infernalTwinblades"],
    innerWayRules: Array.from({ length: tier + 1 }, (_, index) => {
      const definition = vendetta.effect[`VendettaT${index}` as keyof typeof vendetta.effect]
      // A tier entry that only raises a cap carries a modify rule and the empty
      // effect sheet the app's own inner-way builder gives a rule without one.
      return ("effect" in definition ? definition.effect : []).map((effect): InnerWayEffectRule =>
        Object.assign({ effect: {} }, effect, { source: "Vendetta", tier: index }),
      )
    }).flat(),
    initialResources: { Hellfire: 0 },
    resourceMaximums: { Hellfire: 80 },
  }
}
const rodentTimes = (rows: ReturnType<typeof buildRotationTimeline>) =>
  rows
    .filter(row => row.step.skill === "Rodent")
    .flatMap(row =>
      row.actions.filter(action => action.type === "damage").map(action => row.startTime + Number(action.time)),
    )
const opener = [cast("RodentsResilienceCharge"), cast("RodentRampage")]
const appliedAt = 2.041

for (const sampled of [false, true]) {
  const build = (data: TimelineBuildInput) => buildRotationTimeline(data, sampled ? () => 0.5 : undefined)
  describe(`Enhanced Rodent Rampage (sampled=${sampled})`, () => {
    it.each([
      ["RodentRampage", "EnhancedRodentRampage"],
      ["EnhancedRodentRampage", "RodentRampage"],
    ])("clears partial coordinated progress when %s is replaced by %s", (first, second) => {
      const data = input([cast("First"), cast("Slow"), cast("Second"), cast("Slow"), cast("Slow"), delay(0.6)])
      data.skills.First = { castTime: 0, action: [{ type: "apply", target: "self", value: first, time: 0 }] }
      data.skills.Second = { castTime: 0, action: [{ type: "apply", target: "self", value: second, time: 0 }] }
      data.skills.Slow = {
        castTime: 0.1,
        martialArt: "snowparting",
        weapon: "HengBlade",
        tags: ["MartialArts", "Light"],
        action: [{ type: "damage", phyCoef: 1, time: 0.05 }],
      }
      const rows = build(data)
      const coordinated = rows.filter(row => row.step.skill === "Rodent" && row.startTime < 0.4)
      expect(coordinated).toHaveLength(1)
      expect(coordinated[0].startTime).toBeCloseTo(0.2)
      expect(coordinated[0].sourceRowId).toBe(rowCasting(rows, "Second")!.id)
    })

    it("preserves partial progress beyond the old expiry when the parent refreshes", () => {
      const data = input([cast("Apply"), cast("Slow"), delay(0.5), cast("Apply"), delay(0.5), cast("Slow"), delay(0.6)])
      data.skills.Apply = {
        castTime: 0,
        action: [{ type: "apply", target: "self", value: "RodentRampage", duration: 1, time: 0 }],
      }
      data.skills.Slow = {
        castTime: 0.1,
        martialArt: "snowparting",
        weapon: "HengBlade",
        tags: ["MartialArts", "Light"],
        action: [{ type: "damage", phyCoef: 1, time: 0.05 }],
      }
      const rows = build(data)
      const rodent = rows.filter(row => row.step.skill === "Rodent")
      expect(rodent).toHaveLength(1)
      expect(rodent[0].startTime).toBeCloseTo(1.1)
      expect(rodent[0].sourceRowId).toBe(rows.findLast(row => row.step.skill === "Apply")!.id)
    })

    it.each([
      [-1, 10],
      [0, 15],
      [3, 15],
      [4, 20],
      [6, 20],
    ])("lands once per second through expiry at tier %s", (tier, duration) => {
      const rows = build(input([...opener, delay(21)], tier))
      const times = rodentTimes(rows)
      expect(times).toHaveLength(duration)
      rows
        .filter(row => row.step.skill === "Rodent")
        .forEach((row, index) => expect(row.startTime).toBeCloseTo(appliedAt + index + 0.5))
      times.forEach((time, index) => expect(time).toBeCloseTo(appliedAt + index + 1))
    })
    it("does not trigger automatic attacks without a charge or beyond Battle End", () => {
      expect(rodentTimes(build(input([cast("RodentRampage"), delay(25)])))).toEqual([])
      const cut = build(
        input([...opener, delay(20), { type: "event", event: "BattleEnd", startTime: appliedAt + 3.2 }]),
      )
      expect(rodentTimes(cut)).toHaveLength(3)
      expect(rodentTimes(build(input(opener)))).toEqual([])
    })
    it("restarts automatic launches on refresh while the previous projectile is in flight", () => {
      const refreshed = build(input([...opener, delay(2.2), cast("RodentRampage"), delay(11)]))
      const times = rodentTimes(refreshed)
      expect(times).toHaveLength(13)
      const refreshAt = appliedAt + 2.2 + mortal.RodentRampage.castTime
      // The launch at +2.5 has already happened. Its hit at +3 survives refresh.
      times.slice(0, 3).forEach((time, index) => expect(time).toBeCloseTo(appliedAt + index + 1))
      times.slice(3).forEach((time, index) => expect(time).toBeCloseTo(refreshAt + index + 1))
    })
    it("keeps both launched Rodents when the third cast replaces the enhanced buff", () => {
      const replaced = build(input([...opener, cast("RodentRampage"), cast("RodentRampage"), delay(11)]))
      expect(rodentTimes(replaced)).toEqual([
        expect.closeTo(appliedAt + 1),
        expect.closeTo(appliedAt + mortal.RodentRampage.castTime + 1),
      ])
      const light = build(input([cast("RodentRampage"), ...opener, cast("InfernalLight1Rodent")])).find(
        row => row.step.skill === "InfernalLight1",
      )!
      expect(
        Array.from(light.buffs.values())
          .filter(buff => ["RodentRampage", "EnhancedRodentRampage"].includes(buff.name))
          .map(buff => buff.name),
      ).toEqual(["EnhancedRodentRampage"])
    })
    it.each([
      "InfernalLight1Rodent",
      "InfernalLight3Rodent",
      "InfernalLight4Rodent",
      "InfernalFlamelashLight4Rodent",
      "InfernalFlamelashLight5Cancel",
    ])("retains coordinated and T6 attacks for %s", skill => {
      const data = input([...opener, cast(skill), delay(0.6)])
      data.initialBuffs = [{ name: "Flamelash", stack: 1 }]
      data.innerWayConditions = ["EchoesOfOblivionT6"]
      const times = rodentTimes(build(data))
      const isCancel = skill === "InfernalFlamelashLight5Cancel"
      expect(times).toHaveLength(isCancel ? 4 : 1)
      expect(times.filter(time => Math.abs(time - appliedAt - 1.523) < 1e-6)).toHaveLength(isCancel ? 2 : 0)
      expect(times.filter(time => Math.abs(time - appliedAt - 0.5) < 1e-6)).toHaveLength(1)
    })
    it.each([15, 20])("blocks all Rodent routes out of range and resumes after moving back from %s", distance => {
      const data = input([
        cast("MoveOut"),
        ...opener,
        cast("InfernalFlamelashLight5Cancel"),
        cast("InfernalLight1Rodent"),
        delay(1.2),
        cast("MoveIn"),
        cast("InfernalLight1Rodent"),
        delay(1.1),
      ])
      data.skills.MoveOut = { castTime: 0, action: [{ type: "move", distance, time: 0 }] }
      data.skills.MoveIn = { castTime: 0, action: [{ type: "move", distance: 5, time: 0 }] }
      data.initialBuffs = [
        { name: "Samsara", stack: 1 },
        { name: "Flamelash", stack: 1 },
      ]
      data.innerWayConditions = ["EchoesOfOblivionT6"]
      data.innerWayRules = [
        { source: "EchoesOfOblivion", tier: 3, effect: {}, trigger: echoes.effect.EchoesOfOblivionT3.trigger[0] },
      ]
      // Use damage-free out-of-range FA5 actions so Hellfire only measures Rodent income.
      data.skills.InfernalFlamelashLight5 = {
        ...data.skills.InfernalFlamelashLight5,
        action: skillActions(data.skills.InfernalFlamelashLight5).map(action =>
          action.type === "addResource" || action.type === "damage"
            ? Object.assign({}, action, { type: "inactive" })
            : action,
        ),
      }
      const rows = build(data)
      const returnedAt = rowCasting(rows, "MoveIn")!.startTime
      const times = rodentTimes(rows)
      expect(times).toHaveLength(2)
      expect(times[0]).toBeCloseTo(returnedAt + 0.5)
      expect(times[1]).toBeCloseTo(appliedAt + 3)
      expect(rows[0].timelineResourceSummary!.Hellfire.final).toBe(2)
    })
    it("earns Hellfire through Samsara from automatic hits, including the last tick", () => {
      const data = input([...opener, delay(11)])
      data.skills.SamsaraStart = {
        castTime: 0,
        action: [{ type: "apply", target: "self", value: "Samsara", duration: 30, time: 0 }],
      }
      data.rotation.steps.unshift(cast("SamsaraStart"))
      data.innerWayRules = [
        { source: "EchoesOfOblivion", tier: 3, effect: {}, trigger: echoes.effect.EchoesOfOblivionT3.trigger[0] },
      ]
      const rows = build(data)
      expect(rows[0].timelineResourceSummary!.Hellfire.final).toBe(10)
      for (const [offset, expected] of [
        [0.999, 0],
        [1.001, 1],
      ]) {
        const cut = {
          ...data,
          rotation: {
            ...data.rotation,
            steps: [
              ...data.rotation.steps,
              { type: "event" as const, event: "BattleEnd" as const, startTime: appliedAt + offset },
            ],
          },
        }
        expect(build(cut)[0].timelineResourceSummary!.Hellfire.final).toBe(expected)
      }
      data.innerWayRules = []
      expect(build(data)[0].timelineResourceSummary!.Hellfire.final).toBe(0)
    })
  })
}
