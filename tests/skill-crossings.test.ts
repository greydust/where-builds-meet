import { expect, it } from "vitest"

import { allSkillDefinitions } from "@/application/gameData/skills"
import type { EditableObject } from "@/calculations/rotationTimeline"
import { distanceAt, planSkillMovement, skillWalkWindow } from "@/calculations/skillMovement"

it("resolves forced travel, walking or an explicit stationary decision for each player action", () => {
  const skills = allSkillDefinitions
  const unknown: string[] = []
  for (const [id, skill] of Object.entries(skills)) {
    if (skill.tags?.includes("Triggered") || skill.subAction?.length || skill.movement === null) continue
    if (!skill.movement) {
      const parents = Object.values(skills).filter(parent =>
        parent.subAction?.some(part => {
          if (typeof part === "string") return part === id
          return [part.value, part.fallback].flat().includes(id)
        }),
      )
      if (!(parents.length ? parents : [undefined]).every(parent => skillWalkWindow(skill, parent, 10, t => t)))
        unknown.push(id)
      continue
    }
    const phases = [skill.movement, ...(skill.movement.phases ?? [])]
    for (const phase of phases) {
      if (!("path" in phase)) continue
      const samples = typeof phase.path === "string" ? skills[phase.path]?.movement?.path : phase.path
      const paths = [samples, ...(phase.bands?.flatMap(band => (band.path ? [band.path] : [])) ?? [])]
      for (const band of phase.bands ?? []) {
        if (band.correctUntil === undefined) continue
        const track = band.path ?? samples
        expect(Array.isArray(track) && track.some(([at, travel]) => at === band.correctUntil && travel !== 0)).toBe(
          true,
        )
      }
      for (const points of paths) {
        if (!Array.isArray(points)) throw new Error(`Unknown motion path for ${id}`)
        expect(points.length).toBeGreaterThan(1)
        expect(points[0][1]).toBe(0)
        expect(points.every(([time, z], i) => Number.isFinite(z) && time > (points[i - 1]?.[0] ?? -1))).toBe(true)
        expect(!phase.bands?.length || points.at(-1)![1] !== 0).toBe(true)
      }
    }
    for (const start of [1, 4, 12]) {
      const at = path(id, start, 15)
      expect(Number.isFinite(at(15))).toBe(true)
    }
  }
  expect(unknown).toEqual([])
})

function plan(skill: string, distance: number, duration: number) {
  const definition = allSkillDefinitions[skill]
  const actions = structuredClone(definition.action ?? []) as EditableObject[]
  const motion = planSkillMovement(
    definition.movement!,
    allSkillDefinitions,
    distance,
    0.5,
    actions,
    duration,
    0,
    time => time,
    1e-4,
  )!
  return { motion, actions }
}

function path(skill: string, distance: number, duration: number) {
  const { motion } = plan(skill, distance, duration)
  return (time: number) => distanceAt(motion, time)
}

it("clips weapon contact at the actual cancel and withholds dependent rewards", () => {
  const heavy = plan("VernalHeavy", 3, 0.2)
  expect(heavy.actions.map(action => action.type)).toEqual(["inactive", "inactive"])
  const full = plan("VernalHeavy", 3, 0.46)
  expect(full.actions.map(action => action.type)).toEqual(["damage", "addResource"])
  expect(full.actions[0].time).toBeCloseTo(0.203, 3)
  expect(full.actions[1].time).toBe(full.actions[0].time)
  const dart = (duration: number) =>
    plan("PiercingDart", 2, duration).actions.filter(action => action.type === "trigger")
  expect(dart(0.796)).toHaveLength(3)
  expect(dart(0.9)).toHaveLength(4)
})

it("checks Peakfall throughout its approach and keeps Jadeflush's first strike before tracking", () => {
  const tracked = plan("Peakfall", 5.75, 0.632)
  expect(tracked.actions[0].type).toBe("damage")
  expect(plan("Peakfall", 6, 0.632).actions[0].type).toBe("damage")
  const tail = plan("Peakfall", 6.75, 0.632)
  expect(Number(tail.actions[0].time)).toBeGreaterThan(0.422)
  const opener = plan("Peakfall", 8, 0.632)
  expect(opener.actions[0].type).toBe("inactive")
  expect(distanceAt(opener.motion, 0.632)).toBeCloseTo(3.08769, 5)
  expect(Number(plan("PeakfallJadeflush", 2.5, 0.86).actions[0].time)).toBeCloseTo(0.343, 3)
  const close = path("PeakfallJadeflush", 2.5, 0.86)
  const far = path("PeakfallJadeflush", 7, 0.86)
  expect(far(0.338) - close(0.338)).toBeCloseTo(4.5, 6)
  expect(close(0.338)).toBeLessThan(2.3)
  expect(far(0.86)).toBe(close(0.86))
})

it("selects the slide animation before moving and checks the later sweep", () => {
  const slide = (distance: number) => plan("SnowpartingQ", distance, 0.615).actions[0]
  expect(path("SnowpartingQ", 2.49, 0.615)(0.2)).toBeCloseTo(3.573)
  expect(path("SnowpartingQ", 2.5, 0.615)(0.2)).toBeCloseTo(1.828)
  expect(slide(2.49).time).toBeCloseTo(0.526, 3)
  expect(slide(2.5).time).toBeCloseTo(0.539, 3)
  expect(slide(9).type).toBe("damage")
  expect(slide(9.99).type).toBe("damage")
  expect(slide(10).type).toBe("inactive")
  expect(plan("SnowpartingQ2", 9.58, 0.708).actions[0].type).toBe("damage")
  expect(plan("SnowpartingQ2", 10, 0.708).actions[0].type).toBe("inactive")
  expect(plan("SnowpartingConversion", 6, 0.56).actions[0].time).toBeCloseTo(0.498, 3)
  expect(plan("SnowpartingConversion", 7, 0.56).actions[0].type).toBe("inactive")
  expect(plan("SnowpartingQStab", 5.733, 1.15).actions.every(action => action.type === "inactive")).toBe(true)
})

it("does not award a distant Bladebound contact on an earlier cutoff or a miss", () => {
  for (const [distance, cutoff] of [
    [8, 0.41],
    [10, 0.49],
  ]) {
    const { actions } = plan("BladeboundThread", distance, cutoff)
    expect(actions.slice(0, 3).map(action => action.type)).toEqual(["inactive", "inactive", "inactive"])
  }
  const hits = (distance: number) =>
    plan("BladeboundThread", distance, 1.144).actions.filter(action => action.type === "damage")
  expect(hits(6)).toHaveLength(3)
  expect(path("BladeboundThread", 8, 1.144)(1.144)).toBe(1)
  expect(hits(10)).toHaveLength(1)
  expect(Number(hits(10)[0].time)).toBeCloseTo(0.496, 2)
  expect(hits(14)).toHaveLength(0)
})

it("resolves the four ribbons independently and grants Gauze on the first contact", () => {
  const { actions } = plan("CraneWings", 4.186228, 1)
  const times = actions.filter(a => a.type === "damage").map(a => Number(a.time))
  expect(times).toHaveLength(4)
  expect(Math.min(...times)).toBeCloseTo(1.09, 2)
  expect(Math.max(...times)).toBeCloseTo(1.15, 2)
  expect(actions.find(a => a.type === "apply")?.time).toBe(Math.min(...times))
  expect(plan("CraneWings", 17, 1).actions.filter(a => a.type === "damage")).toHaveLength(4)
  for (const [distance, duration] of [
    [18, 1],
    [1, 0.54],
  ]) {
    expect(plan("CraneWings", distance, duration).actions.some(a => a.type === "damage" || a.type === "apply")).toBe(
      false,
    )
  }
})

it("retains the launched Falcon and its reward independently of the melee hit", () => {
  const close = plan("SkyGrasped", 1, 0.666).actions
  expect(close[2].time).toBeCloseTo(1.076, 3)
  expect(close[3].time).toBe(close[2].time)
  for (const [start, end] of [
    [14, 1],
    [1, 0.65],
  ]) {
    expect(
      plan("SkyGrasped", start, end)
        .actions.slice(2)
        .map(a => a.type),
    ).toEqual(["inactive", "inactive"])
  }
})

it("checks Jump Heavy through the landing and clips the late contact at cancellation", () => {
  const hit = (distance: number, end = 1.3125) => plan("JumpHeavy", distance, end).actions[0]
  expect(hit(1).time).toBeCloseTo(0.65916, 5)
  expect(hit(6).time).toBeCloseTo(0.727, 3)
  expect(hit(6, 0.71).type).toBe("inactive")
  expect(hit(8).type).toBe("inactive")
})

it("uses the fixed Northwind anchor even after the caster enters range", () => {
  const { motion } = plan("NorthwindSweep", 7.8, 0.7)
  expect(motion.hitboxDistance).toBeGreaterThan(4.9)
  expect(distanceAt(motion, 0.664)).toBeLessThan(4.9)
})

it("allows a late Hero's Blood registration without granting extra hits or rewards on a miss", () => {
  const { actions } = plan("HeroesBlood", 8.5, 0.75)
  const hits = actions.filter(action => action.type === "damage")
  expect(hits).toHaveLength(2)
  expect(Number(hits[0].time)).toBeGreaterThan(0.55)
  expect(actions.find(action => action.value === "Binge")?.time).toBe(hits[0].time)
  const miss = plan("HeroesBlood", 12, 0.75)
  expect(miss.actions.every(action => action.type === "inactive")).toBe(true)
})

it("keeps both blue VC variants in front and crosses on the red finisher", () => {
  for (const blue of ["BoltBlueVCBase", "BoltBlueVCSharp"]) {
    const position = path(blue, 1.5, 1.2)
    for (const time of [0.34, 0.64, 0.9, 1.2]) expect(position(time)).toBeGreaterThan(0)
  }
  const red = path("BoltRedVCBase", 2.4, 1.3)
  expect(red(0.73)).toBeGreaterThan(0)
  expect(red(1.3)).toBeCloseTo(-3, 6)
  const canceled = path("BoltRedVCBase", 2.4, 0.73)
  expect(canceled(1.3)).toBeCloseTo(red(0.73), 6)
})

it("faces back toward the dummy before enhanced red VC's return dash", () => {
  const red = path("BoltRedVCSharp", 1, 1.7)
  expect(red(1.42)).toBeCloseTo(-4, 6)
  expect(red(1.52)).toBeGreaterThan(3.9)
  expect(red(1.685)).toBeGreaterThan(0)
  expect(red(1.685)).toBeLessThan(1.5)
  expect(path("BoltRedVCSharp", 1, 1.42)(1.7)).toBeCloseTo(-4, 6)
})

it("retreats, passes through the dummy and connects behind the actor on Soaring Spin", () => {
  const spin = path("SoaringSpin2", 1.5, 2.02492899)
  expect(spin(0.72)).toBeGreaterThan(1.5)
  expect(spin(1.18)).toBeLessThan(-2.5)
  expect(spin(2.02492899)).toBeCloseTo(-1.515, 3)
  expect(path("SoaringSpin2", 9.322, 2.025)(2)).toBeLessThan(0)
  expect(path("SoaringSpin2", 9.323, 2.025)(2)).toBeGreaterThan(0)
})

it("distinguishes an Umbra pierce from a distant charge that stops short", () => {
  const pierce = path("SecondTrackSlash1Release", 4.8, 0.831139)
  expect(pierce(0.1)).toBeGreaterThan(0)
  expect(pierce(0.508)).toBeLessThan(0)
  expect(pierce(0.831139)).toBeCloseTo(-2.69, 2)
  expect(path("SecondTrackSlash1Release", 12, 0.831139)(0.831139)).toBeGreaterThan(0)
})

it("crosses on Hero's Blood and clips Inebriate before its second dash", () => {
  const ordinary = path("HeroesBlood", 2, 0.7589)
  expect(ordinary(0.35)).toBeGreaterThan(2)
  expect(ordinary(0.7589)).toBeCloseTo(-2.5)
  expect(path("HeroesBlood", 12, 0.7589)(0.7589)).toBeGreaterThan(5)

  const full = path("HeroesBloodInebriate", 4, 2.9491)
  expect(full(0.7)).toBe(4)
  expect(full(1)).toBeCloseTo(1)
  expect(full(2.9491)).toBeCloseTo(-4)
  const canceled = path("HeroesBloodInebriate", 4, 2.4)
  expect(canceled(2.9491)).toBeCloseTo(1)
})

it("recovers some of Bursting Nine's retreat only on the second volley", () => {
  const first = path("BurstingNine", 1.5, 1.4)
  const both = path("BurstingNine", 1.5, 1.925)
  expect(first(1.925)).toBeCloseTo(3.25, 1)
  expect(both(1.4)).toBeCloseTo(first(1.4))
  expect(both(1.925)).toBeCloseTo(2.9, 1)
})

it("returns behind Gale's saved origin only if the teleport is reached", () => {
  for (const start of [1.5, 4]) {
    const full = path("EndOfGale", start, 1.82)
    expect(full(0.69)).toBeCloseTo(1)
    expect(full(0.7)).toBeCloseTo(start + 1.5)
    expect(path("EndOfGale", start, 0.6)(1.82)).toBeCloseTo(1)
  }
})

it.each(["SoulSweep", "Dragonquench4", "PhalanxbaneQBase"])(
  "blocks %s at the dummy without pushing a closer caster away",
  id => {
    const recoil = id === "Dragonquench4" ? 0.029783 : 0
    expect(path(id, 1.5, 2)(2)).toBeCloseTo(1 + recoil, 5)
    expect(path(id, 0.8, 2)(2)).toBeCloseTo(0.8 + recoil, 5)
    expect(path(id, 10, 2)(2)).toBeLessThan(10)
  },
)

it("selects Northwind's retreat, approach and untracked clip by starting range", () => {
  expect(path("NorthwindSweep", 2, 0.7)(0.7)).toBe(3)
  expect(path("NorthwindSweep", 2.5, 0.7)(0.7)).toBe(2.5)
  expect(path("NorthwindSweep", 3, 0.7)(0.7)).toBe(2.5)
  expect(path("NorthwindSweep", 5, 0.7)(0.7)).toBeLessThan(2)
})

it("replaces the Toad lunge with impact and recoil only after contact", () => {
  const close = path("LeapingToadFull", 1.5, 2.33)
  expect(close(1.15)).toBe(1)
  expect(close(1.283)).toBe(1)
  expect(close(1.383)).toBeGreaterThan(1)
  expect(close(2.133)).toBeCloseTo(2.84, 2)
  expect(path("LeapingToadFull", 4.084, 1.15)(2)).toBeCloseTo(2.5, 2)
  expect(path("LeapingToadFull", 10, 2.33)(2.33)).toBeCloseTo(3.6, 1)
})
