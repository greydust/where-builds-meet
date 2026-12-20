import { expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { defaultSkillMaps } from "@/application/gameData/skills"
import { buildPresetRotationBundle } from "@/application/graduation"
import type { TargetType } from "@/calculations/combatDefaults"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline } from "@/calculations/rotationTimeline"
import { exportRotationEntries, mergeImportedRotationEntries } from "@/rotationTransfer"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"

it("inherits a walk through a renamed Medicine cast and stops at an unknown action", () => {
  const rows = buildRotationTimeline({
    rotation: {
      name: "Walk through item use",
      ping: 0,
      steps: [
        { type: "event", event: "Delay", duration: 0.1, moveTo: 20 },
        { type: "skill", skill: "Item", interruptAt: 1.371 },
        { type: "skill", skill: "Unknown", moveTo: 20 },
        { type: "skill", skill: "Observe" },
      ],
    },
    skills: {
      Item: defaultSkillMaps.General.UseMedicine,
      Unknown: { castTime: 1, interruptPriority: { sourceSkillId: -1, priority: 2 } },
      Observe: { castTime: 0.1 },
    },
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: [],
  }).filter(row => row.kind === "rotation")
  const [, medicine, unknown, after] = rows
  expect(medicine.inheritedMoveTo).toBe(20)
  expect(medicine.actionStates[0].distance).toBeCloseTo(1 + 4.75 * (0.1 + 0.797), 8)
  expect(unknown.distance).toBeCloseTo(1 + 4.75 * (0.1 + 1.371), 8)
  expect(unknown.walkSpeed).toBeUndefined()
  expect(after.distance).toBe(unknown.distance)
})

it("round-trips speed-limited goals alongside explicit user positions", () => {
  const data = exportRotationEntries([
    {
      id: "position",
      martialArts: ["phalanxbane", "snowparting"],
      rotation: {
        name: "Approach",
        distanceEvaluation: true,
        steps: [
          { type: "event", event: "Move", before: { action: "start" }, distance: 19 },
          { type: "skill", skill: "FluteOfTheTides", moveTo: 1.5, moveAfter: 0.1 },
          { type: "skill", skill: "PhalanxbaneHeavyCharged3", moveTo: null },
          { type: "event", event: "Delay", duration: 0.4, moveTo: 6 },
        ],
      },
    },
  ])
  const { entries } = mergeImportedRotationEntries([], JSON.parse(data))
  expect(entries[0].rotation.distanceEvaluation).toBe(true)
  expect(entries[0].rotation.steps).toMatchObject([
    { event: "Move", distance: 19 },
    { skill: "FluteOfTheTides", moveTo: 1.5, moveAfter: 0.1 },
    { skill: "PhalanxbaneHeavyCharged3", moveTo: null },
    { event: "Delay", duration: 0.4, moveTo: 6 },
  ])
})

it("checks each Mo slam against a manual Move only when distance evaluation is enabled", async () => {
  const { pathId, fixture, rotation } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.fixture.rotation === "mixed-dummy-1-min",
  )!
  const hits = (distance: number, distanceEvaluation?: boolean) => {
    const bundle = buildPresetRotationBundle(
      {
        pathId,
        ...fixture,
        rotation: {
          name: "Mo slam",
          targetType: rotation.targetType,
          distanceEvaluation,
          steps: [
            { type: "event", event: "Move", before: { action: "start" }, distance: 2 },
            { type: "event", event: "Move", before: { action: 3 }, distance },
            { type: "skill", skill: "PhalanxbaneHeavyCharged3" },
          ],
        },
        skillOverrides: {},
        previewId: null,
      },
      fixture.build,
    )!
    return (
      calculateRotationBaseline(bundle).metrics.breakdown.skills.find(skill => skill.id === "PhalanxbaneHeavyCharged3")
        ?.hits ?? 0
    )
  }
  expect(hits(2, true)).toBe(2)
  expect(hits(4, true)).toBe(1)
  expect(hits(20, true)).toBe(0)
  expect(hits(20)).toBe(2)
})

it("keeps earlier casts and automatic attacks from hitting before the selected opener", async () => {
  for (const { id, pathId, fixture, rotation } of await loadDpsSnapshotFixtures("19")) {
    if (!rotation.start) continue
    const bundle = buildPresetRotationBundle(
      { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
      fixture.build,
    )!
    const rows = buildRotationTimeline(bundle.timeline)
    const start = rows.find(row => row.battleStartTime !== undefined)!.battleStartTime!
    const early = rows.flatMap(row => {
      // Fleeting Trace can deliberately start the clock partway through its own sequence.
      if (
        row.kind === "rotation" &&
        row.rotationIndex === rotation.start!.step &&
        row.step.skill === "SnowpartingSpecial"
      )
        return []
      return row.actions.flatMap(action =>
        action.type === "damage" && !action.interrupted && row.startTime + Number(action.time ?? 0) < start - 1e-6
          ? [{ id, skill: row.step.skill }]
          : [],
      )
    })
    expect(early).toEqual([])
  }
}, 120000)

it.each([
  "draught-dummy-1-min-10ms",
  "draught-dummy-1-min-bp",
  "dust-dummy-1-min",
  "dust-dummy-1-min-100pc",
  "wind-dummy-1-min-infinite-vitality",
  "wind-dummy-1-min-iv-no-dodge",
  "wind-dummy-1-min-no-dodge",
  "jade-flying",
  "jade-hybrid",
  "jade-grounded",
  "jade-three-rounds",
  "dummy-1-min-infinite-vitality",
  "dummy-1-min-iv-bp",
  "dummy-1-min-iv-bp-dh",
  "dummy-1-min-regular-fire",
  "dummy-1-min-smolder",
  "dummy-1-min-wts",
  "dummy-1-min-wts-team",
])("%s replays automatic Qi crossings after moving into position", async id => {
  const { pathId, fixture, rotation } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.fixture.rotation === id,
  )!
  if (["silkbindJade", "bamboocutWind", "bamboocutDraught"].includes(pathId))
    Object.assign(fixture, { divinecraft: "FirePoison", script: "Wraithstrike" })
  if (id === "jade-hybrid" || id === "jade-flying") fixture.build = "jade-fully-relayed-max"
  if (pathId === "bamboocutDust")
    Object.assign(fixture, { build: "dust-fully-relayed-min", divinecraft: "FirePoison", script: "Wraithstrike" })
  if (id === "dummy-1-min-wts") Object.assign(fixture, { divinecraft: "FirePoison", script: "Purewrath" })
  if (id === "draught-dummy-1-min-bp") fixture.build = "draught-fully-relayed-min-bp"
  if (pathId === "bamboocutKite" && id !== "dummy-1-min-infinite-vitality")
    Object.assign(fixture, { build: "kite-fully-relayed-max-bp", divinecraft: "FirePoison", script: "Wraithstrike" })
  if (pathId === "bamboocutKite" && id === "dummy-1-min-infinite-vitality")
    Object.assign(fixture, {
      build: "kite-fully-relayed-min-bp",
      breakthrough: "17",
      food: "None",
      divinecraft: "None",
    })
  const simulate = (automaticQiDamage: boolean) =>
    calculateRotationBaseline(
      buildPresetRotationBundle(
        { pathId, ...fixture, rotation: { ...rotation, automaticQiDamage }, skillOverrides: {}, previewId: null },
        fixture.build,
      )!,
    )
  const fixed = simulate(false)
  const auto = simulate(true)
  if (id === "wind-dummy-1-min-no-dodge") checkFiniteWind(fixed, fixture.ping)
  const exhaustedShots = fixed.timeline.filter(
    row =>
      row.step.skill === "UnfadingFlowerProjectile" &&
      row.actions.some(
        (action, i) =>
          action.type === "damage" &&
          fixed.actionBreakdowns[`${row.id}:${i}`]?.total &&
          row.actionStates[i].debuffs.has("Exhausted"),
      ),
  )
  const minimumJadeShots = id === "jade-flying" ? 14 : 25
  expect(exhaustedShots.length).toBeGreaterThanOrEqual(pathId === "silkbindJade" ? minimumJadeShots : 0)
  const markers = fixed.timeline.filter(row => row.step.event === "Qi")
  const crossings = auto.qiTimings!.filter(marker => marker.time < auto.duration)
  expect(markers).toHaveLength(crossings.length)
  crossings.forEach(({ ratio, time }, index) => {
    expect(markers[index].step).toMatchObject({ targetQiRatio: ratio })
    const offset = markers[index].startTime - fixed.anchorTime - time
    const attached = Boolean(markers[index].sourceRowId)
    expect(offset).toBeGreaterThan(attached ? -1e-8 : 0)
    expect(offset).toBeLessThanOrEqual(attached ? 1e-8 : 0.0011)
  })
  expect(fixed.metrics.totalDamage).toBe(auto.metrics.totalDamage)
})

function checkFiniteWind(fixed: ReturnType<typeof calculateRotationBaseline>, ping: number) {
  // Rodent-only routes discard the original light's priority, so check their follow-ups separately.
  const casts = fixed.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
  const cancels = casts.flatMap((row, i) => (row.step.skill?.endsWith("Rodent") ? [i] : []))
  for (const i of cancels) {
    const next = casts[i + 1]
    expect(next.startTime - casts[i].startTime).toBeGreaterThanOrEqual(ping / 1000 - 1e-9)
    expect(["BladeboundThread", "BladeboundThreadCancel", "RodentRampage"]).not.toContain(next.step.skill)
  }
  const souls = fixed.timeline.filter(row => row.step.skill === "GreedBaneSoul")
  const activations = fixed.timeline.filter(row => row.step.skill === "BreakingPointT6Dodge")
  expect(activations).toHaveLength(4)
  expect(activations.at(-1)!.startTime).toBeCloseTo(souls.at(-1)!.startTime + 0.002, 8)
  expect(fixed.timeline.filter(row => row.step.event === "Qi" && row.step.targetQiRatio === 0)).toHaveLength(2)
  const finisher = fixed.timeline.find(row => row.step.skill === "BurstingNine2Shots7Hits")!
  const hits = finisher.actions.flatMap((action, index) =>
    action.type === "damage" && fixed.actionBreakdowns[`${finisher.id}:${index}`]?.total
      ? [finisher.startTime + Number(action.time) - fixed.anchorTime]
      : [],
  )
  expect(hits).toHaveLength(14)
  // Keep the final volley near 59.5 s even when a later volley would still score.
  expect(Math.abs(hits.at(-1)! - 59.5)).toBeLessThanOrEqual(0.2)
  expect(fixed.duration).toBeCloseTo(60, 8)
  for (const row of fixed.timeline) {
    expect(row.step.event).not.toBe("TakeDamage")
    if (row.kind !== "rotation" || row.step.type !== "skill") continue
    expect(row.invalidCombo || row.skipped).toBeFalsy()
    expect(row.skill?.tags?.includes("Dodge")).toBeFalsy()
    expect(["PerfectDodge", "UseMedicine"]).not.toContain(row.step.skill)
    const cost = row.baseResourceConsumption?.Vitality
    expect(row.resources.Vitality).toBeGreaterThanOrEqual(cost ?? 0)
  }
}

async function mixedTimeline(id: string, approach?: { targetType: TargetType; distance: number }) {
  const { pathId, rotation, fixture } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.id === "stonesplitStrength/" + id,
  )!
  const scenario: typeof rotation = approach
    ? {
        ...rotation,
        targetType: approach.targetType,
        start: { step: 1 },
        steps: [
          { type: "event", event: "Move", before: { action: "start" }, distance: 5 },
          { type: "skill", skill: "FluteOfTheTides", interruptAt: "FluteOfTheTidesCancel", moveTo: approach.distance },
          { type: "skill", skill: "Deflect", moveTo: 8 },
          { type: "skill", skill: "LeapingToadFull", interruptAt: "LeapingToad" },
          { type: "skill", skill: "Deflect" },
        ],
      }
    : rotation
  const bundle = buildPresetRotationBundle(
    { pathId, ...fixture, rotation: scenario, skillOverrides: {}, previewId: null },
    fixture.build,
  )!
  const { timeline, actionBreakdowns } = calculateRotationBaseline(bundle)
  const casts = timeline.filter(row => row.kind === "rotation" && row.step.type === "skill" && !row.skipped)
  return { timeline, casts, actionBreakdowns }
}

it.each([
  ["SwordTrialDummy", 1.7, true],
  ["HerosRealmDummy", 1.76, true],
  ["HerosRealmDummy", 1.78, true],
  ["SwordTrialDummy", 1.79, true],
  ["SwordTrialDummy", 1.954, true],
  ["SwordTrialDummy", 1.955, false],
  ["HerosRealmDummy", 1.5, true],
  ["Boss", 1.454, true],
  ["Boss", 1.455, false],
  ["Boss", 1.5, false],
] as const)(
  "checks Leaping Toad's first hit against %s at %s m independently of the lunge",
  async (targetType, distance, lands) => {
    const { casts, actionBreakdowns } = await mixedTimeline("mixed-dummy-1-min", { targetType, distance })
    const toad = casts.find(row => row.step.skill === "LeapingToad")!
    expect(toad.distance).toBeCloseTo(distance, 8)
    expect((actionBreakdowns[`${toad.id}:2`]?.total ?? 0) > 0).toBe(lands)
    expect(actionBreakdowns[`${toad.id}:3`]?.total).toBeGreaterThan(0)
  },
)

it.each([
  [2.5, true],
  [4.084, false],
] as const)("only grants Toad Venom on contact before the 1.15 s cancel from %s m", async (distance, hits) => {
  const { casts, actionBreakdowns } = await mixedTimeline("mixed-dummy-1-min", {
    targetType: "SwordTrialDummy",
    distance,
  })
  const toad = casts.find(row => row.step.skill === "LeapingToad")!
  const after = casts[casts.indexOf(toad) + 1]
  expect(toad.effectiveCastTime).toBeCloseTo(1.15)
  expect(actionBreakdowns[`${toad.id}:2`]).toBeUndefined()
  expect((actionBreakdowns[`${toad.id}:3`]?.total ?? 0) > 0).toBe(hits)
  expect(after.debuffs.has("ToadVenom")).toBe(hits)
  expect(after.distance).toBeCloseTo(distance - (hits ? 1.23 : 1.59), 1)
})

it.each([
  ["mixed-dummy-1-min", 18, 4.41],
  ["mhysa-5-min", 5, 5],
] as const)("%s reaches melee distance during Flute without walking during Deflect", async (id, opening, from) => {
  const { casts } = await mixedTimeline(id)
  expect(casts[0].distance).toBe(opening)
  const flute = casts.find(row => row.step.skill === "FluteOfTheTidesCancel")!
  const next = casts[casts.indexOf(flute) + 1]
  expect(flute.distance).toBeCloseTo(from, 2)
  expect(next.step.skill).toBe("Deflect")
  const goal = id === "mixed-dummy-1-min" ? 2.8 : 1.5
  expect(next.distance).toBe(goal)
  expect(next.inheritedMoveTo).toBeUndefined()
  expect(casts.find(row => row.step.skill === "SnowpartingSpecial")!.distance).toBe(goal)
  expect(flute.walkSpeed).toBe(5)
  expect((flute.distance - next.distance) / 5).toBeLessThan(0.8)
})

it("uses Burning Heart's run loop without counting ping or pre-charge", async () => {
  const { pathId, rotation, fixture } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.id === "stonesplitStrength/mixed-dummy-1-min",
  )!
  const { timeline } = buildPresetRotationBundle(
    { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
    fixture.build,
  )!
  const rows = buildRotationTimeline({
    ...timeline,
    rotation: {
      name: "Unenhanced charge",
      ping: 120,
      steps: [
        { type: "skill", skill: "PhalanxbaneHeavyCharged1", moveTo: 10 },
        { type: "skill", skill: "PhalanxbaneHeavyCharged3", moveTo: 10 },
      ],
    },
  }).filter(row => row.kind === "rotation" && row.step.type === "skill")
  expect(rows[0].walkSpeed).toBeUndefined()
  expect(rows[1].walkSpeed).toBeCloseTo(3.397067 / 0.866, 5)
  expect(rows[1].actionStates[1].distance - rows[1].distance).toBeCloseTo(3.92271 * 1.55, 8)
  expect(rows[1].actionStates[4].distance).toBeLessThan(rows[1].actionStates[1].distance)
})

it("moves slowly during Dart charge and lets Flute continue or stop the retreat", async () => {
  const { pathId, rotation, fixture } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.fixture.rotation === "dust-dummy-1-min",
  )!
  const index = rotation.steps.findIndex(step => step.skill === "FluteOfTheTides")
  const simulate = (stand: boolean) => {
    const steps = rotation.steps.map((step, i) => {
      if (step.type === "event" && step.event === "Move") return { ...step, distance: 2 }
      if (step.type !== "skill") return step
      if (step.skill === "PiercingDartCharge") return { ...step, moveTo: 9 }
      return stand && i === index ? { ...step, moveTo: null } : step
    })
    const bundle = buildPresetRotationBundle(
      { pathId, ...fixture, rotation: { ...rotation, steps }, skillOverrides: {}, previewId: null },
      fixture.build,
    )!
    const { timeline } = calculateRotationBaseline(bundle)
    return timeline.filter(
      row => row.kind === "rotation" && (row.rotationIndex === index || row.rotationIndex === index + 1),
    )
  }
  const [walking, afterWalk] = simulate(false)
  const [standing, afterStop] = simulate(true)
  expect(walking.distance).toBeCloseTo(2 + 1.5 * 2.275, 8)
  expect(walking.inheritedMoveTo).toBe(9)
  expect(afterWalk.distance).toBe(9)
  expect(standing.distance).toBe(walking.distance)
  expect(afterStop.distance).toBe(standing.distance)
})

it.each([
  [0.6, 10],
  [1.7, 6.4],
  [3.95, 4.31],
])("clips Cyclone Waltz travel to the input window for a %s s channel", async (duration, end) => {
  const { pathId, rotation, fixture } = (await loadDpsSnapshotFixtures("19")).find(
    entry => entry.fixture.rotation === "dust-dummy-1-min",
  )!
  const { timeline } = buildPresetRotationBundle(
    { pathId, ...fixture, rotation, skillOverrides: {}, previewId: null },
    fixture.build,
  )!
  const channel = (moveTo: number | null) =>
    buildRotationTimeline({
      ...timeline,
      rotation: {
        name: "Waltz",
        steps: [
          { type: "event", event: "Move", before: { action: "start" }, distance: 10 },
          { type: "skill", skill: "CycloneWaltz", duration, moveTo },
          { type: "skill", skill: "ScarletSpin", duration: 12, moveTo: 9 },
          { type: "skill", skill: "Deflect" },
        ],
      },
    }).filter(row => row.kind === "rotation" && row.step.type === "skill")
  const rows = channel(9)
  const stationary = channel(null)
  const travel = Math.max(0, Math.min(duration, 3.3) - 1.554)
  expect(rows[0].walkSpeed).toBe(travel ? 1 : undefined)
  expect(stationary[1].distance).toBeCloseTo(end, 1)
  for (const row of rows.slice(1, 3)) {
    expect(row.walkSpeed).toBeUndefined()
    expect(row.distance).toBeCloseTo(stationary[1].distance + travel, 8)
  }
})

it.each(["mixed-dummy-1-min", "mixed-dummy-1-min-finite"])(
  "%s holds position during Legion Summon between the opening slides",
  async id => {
    const { casts, actionBreakdowns } = await mixedTimeline(id)
    const opening = 18
    expect(casts[0].distance).toBe(opening)
    const summon = casts.find(row => row.step.skill === "PhalanxbaneSpecial")!
    expect(summon.actionStates[0].distance).toBeCloseTo(summon.distance, 8)
    const special = casts.find(row => row.step.skill === "SnowpartingSpecial")!
    const opener = casts.slice(0, casts.indexOf(special))
    const firstSlide = opener.find(row => row.step.skill === "SnowpartingQ")!
    const secondSlide = opener.find(row => row.step.skill === "SnowpartingQ2")!
    expect(firstSlide.distance).toBe(opening)
    expect(secondSlide.distance).toBeCloseTo(summon.distance, 8)
    expect(secondSlide.distance).toBeLessThan(firstSlide.distance)
    expect(secondSlide.distance).toBeGreaterThanOrEqual(10)
    expect(special.distance).toBeCloseTo(2.8, 2)
    const stab = casts.find(row => row.step.skill === "SnowpartingQStab")!
    for (const hit of [0, 1]) expect(actionBreakdowns[`${stab.id}:${hit}`]?.total).toBeGreaterThan(0)
  },
)

it("connects with Leaping Toad before the Mixed IV Deflect", async () => {
  const { casts, actionBreakdowns } = await mixedTimeline("mixed-dummy-1-min")
  const toad = casts.find(row => row.step.skill === "LeapingToad")!
  expect(toad.distance).toBeGreaterThan(0)
  expect(toad.distance).toBeLessThanOrEqual(1.77)
  expect(actionBreakdowns[`${toad.id}:2`]?.total).toBeGreaterThan(0)
  expect(casts[casts.indexOf(toad) + 1].step.skill).toBe("Deflect")
})

it.each(["mixed-dummy-1-min", "mixed-dummy-1-min-finite", "mhysa-5-min"])(
  "%s follows Fleeting Trace and keeps both slam hits within the tracked release range",
  async id => {
    const { timeline, casts, actionBreakdowns } = await mixedTimeline(id)
    const trace = casts.find(row => row.step.skill === "SnowpartingSpecial")!
    const firstScored = trace.actions.findIndex(
      action =>
        trace.startTime + Number(action.time) >=
        timeline.find(row => row.battleStartTime !== undefined)!.battleStartTime! - 1e-8,
    )
    expect(firstScored).toBeGreaterThan(0)
    const contacts = trace.actions.flatMap((action, index) =>
      action.type === "damage"
        ? [{ ...trace.actionStates[index], scored: Boolean(actionBreakdowns[`${trace.id}:${index}`]) }]
        : [],
    )
    expect(contacts).toHaveLength(9)
    expect(contacts[0].distance).toBeGreaterThan(trace.distance)
    expect(contacts[1].distance).toBeLessThan(trace.distance)
    for (const [index, contact] of contacts.entries()) {
      expect(contact.combatOrder !== undefined).toBe(index >= firstScored)
      expect(contact.scored).toBe(index >= firstScored)
    }
    expect(casts[casts.indexOf(trace) + 1].distance).toBeCloseTo(trace.distance + 0.254, 3)
    const charges = casts.filter(row => row.step.skill === "PhalanxbaneHeavyCharged3")
    expect(charges).toHaveLength(id === "mhysa-5-min" ? 63 : 15)
    for (const charge of charges) {
      const release = charge.actionStates[1].distance
      expect(charge.walkSpeed).toBeCloseTo(3.397067 / 0.866, 5)
      // All three presets use enhanced charging. Pre-charge and ping must add no travel.
      expect(release).toBeCloseTo(Math.min(7.99, charge.distance + 3.92271 * (1.55 / 1.5)), 8)
      const soldierDistance = (skill: string) =>
        timeline.find(row => row.kind === "trigger" && row.sourceRowId === charge.id && row.step.skill === skill)
          ?.actionStates[0]?.distance
      const early = soldierDistance("AnxiSoldierBurningHeart2")!
      const late = soldierDistance("AnxiSoldierBurningHeart3")!
      expect(early).toBeCloseTo(release, 1)
      expect(late).toBeLessThan(early)
      const slamDistances = charge.actions.flatMap((action, index) =>
        action.type === "damage" && charge.actionStates[index]?.combatOrder !== undefined
          ? [charge.actionStates[index].distance]
          : [],
      )
      expect(slamDistances).toHaveLength(2)
      expect(slamDistances[0]).toBeLessThan(late)
      expect(slamDistances[0]).toBeCloseTo(2.5, 6)
      expect(slamDistances[1]).toBeCloseTo(2.5, 6)
    }
  },
)
