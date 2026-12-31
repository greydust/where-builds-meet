import { expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { allSkillDefinitions, effectDefinitions } from "@/application/gameData/skills"
import {
  buildRotationTimeline,
  type RotationStep,
  type SkillRecord,
  type EditableObject,
} from "@/calculations/rotationTimeline"
import { skillCastDefinitions } from "@/skillInterrupts"

import { castStep, delayStep } from "./helpers/rotationSteps"

function simulate(distance: number, steps: RotationStep[], distanceEvaluation = true) {
  return buildRotationTimeline({
    rotation: {
      name: "Contact",
      targetType: "SwordTrialDummy",
      distanceEvaluation,
      steps: [{ type: "event", event: "Move", before: { action: "start" }, distance }, ...steps, delayStep(2)],
    },
    skills: allSkillDefinitions,
    eventDefinitions: rotationEventDefinitions,
    effectDefinitions,
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: ["infernalTwinblades", "mortalRopeDart"],
    initialResources: { Endurance: 100, Hellfire: 0 },
    resourceMaximums: { Endurance: 100, Hellfire: 100 },
    dots: {},
  })
}

it.each([
  [1, 6, 2, 1],
  [3, 5, 0, 0],
  [7, 0, 0, 0],
])("resolves Wind contacts and grants separately at %i m", (distance, greedHits, soulHits, lightHits) => {
  const rows = simulate(distance, [castStep("CalamitysGreed"), castStep("GreedBaneSoul"), castStep("InfernalLight1")])
  for (const [skill, count] of [
    ["CalamitysGreed", greedHits],
    ["GreedBaneSoul", soulHits],
    ["InfernalLight1", lightHits],
  ] as const) {
    const row = rows.find(r => r.step.skill === skill)!
    expect(row.distance).toBeCloseTo(distance)
    expect(row.actions.filter(a => a.type === "damage")).toHaveLength(count)
    expect(row.actions.filter(a => a.type === "addResource" && a.value === "Hellfire")).toHaveLength(count)
  }
  const soul = rows.find(row => row.step.skill === "GreedBaneSoul")!
  expect(soul.actions.some(a => a.type === "clearCD")).toBe(soulHits === 2)
  expect(rows.some(r => r.step.skill === "PerfectDodgeSuccess")).toBe(true)
})

it("keeps Greed ticks when range evaluation is off", () => {
  const cast = simulate(9, [castStep("CalamitysGreed")], false).find(r => r.step.skill === "CalamitysGreed")!
  expect(cast.actions.filter(a => a.type === "damage")).toHaveLength(6)
})

it("requires the Lash to connect before dispatching the Falcon", () => {
  const lash = castStep("SnaringLash")
  const full = simulate(8, [lash])
  const row = full.find(r => r.step.skill === "SnaringLash")!
  const hits = row.actions.filter(a => a.type === "damage")
  expect(hits).toHaveLength(1)
  expect(Number(hits[0].time)).toBeGreaterThan(0.365)
  expect(full.find(r => r.step.skill === "SnaringLashFalcon")?.startTime).toBeCloseTo(
    row.startTime + Number(hits[0].time),
  )
  const cancel = { ...lash, interruptAt: "SnaringLashCancel" }
  const near = simulate(8, [cancel, castStep("Deflect")])
  const cut = near.find(r => r.step.skill === "SnaringLashCancel")!
  expect(cut.effectiveCastTime).toBeCloseTo(Number(hits[0].time))
  expect(near.some(r => r.step.skill === "SnaringLashFalcon")).toBe(true)
  for (const rows of [simulate(16, [cancel, castStep("Deflect")]), simulate(16, [lash])]) {
    expect(rows.some(r => r.step.skill === "SnaringLashFalcon")).toBe(false)
    expect(rows.find(r => r.step.skill?.startsWith("SnaringLash"))?.actions.some(a => a.type === "damage")).toBe(false)
  }
})

it("keeps an interrupted Bladebound hit separate from the following melee attacks", () => {
  const rows = simulate(9, [
    { type: "skill", skill: "BladeboundThread", interruptAt: "BladeboundThreadCancel" },
    castStep("Deflect"),
    castStep("CalamitysGreed"),
    castStep("GreedBaneSoul"),
    castStep("InfernalLight1"),
  ])
  const thread = rows.find(r => r.step.skill === "BladeboundThreadCancel")!
  expect(thread.actions.filter(a => a.type === "damage")).toHaveLength(1)
  const greed = rows.find(r => r.step.skill === "CalamitysGreed")!
  expect(greed.distance).toBeGreaterThan(6)
  expect(greed.distance).toBeLessThan(9)
  expect(
    rows
      .filter(r => ["CalamitysGreed", "GreedBaneSoul", "InfernalLight1"].includes(r.step.skill ?? ""))
      .flatMap(r => r.actions.filter(a => a.type === "damage")),
  ).toHaveLength(0)
})

// Upper bounds on independently unchecked damage requests per resolved cast.
// See doc/attack-contact.md for the source decisions and limits of this check.
const unchecked: Record<string, number> = {
  // Target damage, replay, or triggered payload without a new player swing
  BoltZaige: 1,
  BoltMingGe: 1,
  BoltMoonTide: 1,
  BoltMoonBurst: 1,
  Resonance: 1,
  BubblesResonance: 1,
  CycloneChimeBonus: 1,
  PiercingDamage: 1,
  MoraleChant: 2,
  DivinecraftSolidFoundationStrike: 1,
  SkyGrippedReplay: 3,
  RodentHuntDamage: 1,
  CombustionExplosion: 1,
  SmolderExplosion: 1,
  DrunkslayDamage: 1,
  BloodBurstDamage: 1,
  SoulbreakDamage: 2,
  // Secondary actor or a separate selection. Do not measure from the player at payout
  LightAttackFalcon: 3,
  SnaringLashFalcon: 3,
  Rodent: 1,
  AnxiSoldierBurningHeart2: 1,
  AnxiSoldierBurningHeart3: 1,
  AnxiSoldierTotalAnnihilation: 2,
  AnxiSoldierSnowbreakSpring: 4,
  AnxiSoldierGeneralsBaneStab: 4,
  AnxiSoldierSnowbreakSpringEnhanced: 4,
  FalconsPursuit: 3,
  CelestialMandate: 5,
  RippleFlourishingNotes: 3,
  FlourishingNotesField: 4,
  // Unresolved projectile, field, or multi-target selection
  DreamwroughtBubblesRelease: 2,
  BurstingNine: 9,
  QiBlade: 1,
  UnfadingFlowerProjectile: 1,
  SpringSorrowNormal: 1,
  SpringSorrowBarrage: 1,
  SpringAwayProjectile: 1,
  VerdantGust: 1,
  BoundlessBloom: 2,
  EndOfGale: 2,
  SoulSweep: 3,
  // Unresolved trigger or counter geometry
  BoltBlueParrySuccess: 1,
  GhostlyStepsUmbraDodgeHengBlade: 1,
  GhostlyStepsUmbraDodgeMoBlade: 1,
  GhostlyStepsUmbraDodgeSpear: 1,
  GhostlyStepsUmbraDodgeUmbrella: 1,
  GhostlyStepsUmbraDodgeRopeDart: 1,
  GhostlyStepsUmbraDodgeGauntlet: 1,
  GhostlyStepsUmbraDodgeDualBlades: 1,
  StonebreakerQuake: 1,
  // Unresolved clip, attachment, or action branch
  BoltBlueCounter: 7,
  BoltRedCharged: 4,
  Castlink: 2,
  CastlinkJadeflush: 4,
  Dragonquench4: 3,
  DrunkenPoet1: 1,
  DrunkenPoet2: 1,
  DrunkenPoet3: 1,
  DrunkenPoet4: 1,
  DrunkenPoet5: 1,
  EchoesOfAThousandPlants: 1,
  ForsakenFame: 1,
  FourfoldInquiry1: 1,
  FourfoldInquiry2: 1,
  FourfoldInquiry3: 1,
  FourfoldInquiry4: 1,
  MoonShatterSpringNormal: 3,
  MoonShatterSpringWindrider: 6,
  PhalanxbaneLight1: 1,
  PhalanxbaneQBase: 1,
  PhalanxbaneQSoul: 1,
  PiercingDartSweep1: 1,
  PiercingDartSweep2: 1,
  PiercingDartSweep3: 1,
  PiercingDartSweep4: 1,
  PiercingDartSweep5: 1,
  PiercingDartSweep6: 1,
  PiercingDartSweep7: 1,
  Realmplay: 1,
  RibbonLightCharged: 6,
  ShadowStep: 1,
  StonebreakerCleaveFull: 1,
  VileCondemnedEndHit: 1,
  VileCondemnedHit: 1,
  VirtuousEnthroned1stHit: 1,
  VirtuousEnthroned2ndHit: 1,
  VirtuousEnthroned3rdHit: 3,
  VirtuousEnthroned4thHit: 1,
  Dragonquench4Cancel: 3,
  ForsakenFameCancel: 1,
  StonebreakerCleave1: 1,
  StonebreakerCleave: 1,
  EchoesOfAThousandPlantsCancel: 1,
  ShadowStepCancel: 1,
  BurstingNine7Hits: 7,
  BurstingNine2Shots: 18,
  BurstingNine2Shots7Hits: 14,
}

it("accounts for attacks in the shipped catalogs and their resolved interrupt routes", () => {
  const files = import.meta.glob<Record<string, SkillRecord>>(
    ["../data/skill/*.json", "../data/cn/combat/skill/*.json", "../data/preview/*/skill/*.json"],
    { eager: true, import: "default" },
  )
  const catalogs = new Map<string, Record<string, SkillRecord>>()
  for (const [path, skills] of Object.entries(files)) {
    const registry = path.split("/skill/")[0]
    const records = catalogs.get(registry) ?? {}
    Object.assign(records, skills)
    catalogs.set(registry, records)
  }
  const failures: string[] = []
  for (const [registry, overrides] of catalogs) {
    const skills = skillCastDefinitions({ ...allSkillDefinitions, ...overrides })
    for (const [id, skill] of Object.entries(skills)) {
      const missing =
        (skill.action as EditableObject[] | undefined)?.filter(
          a =>
            (a.type === "damage" || a.type === "replay") &&
            !a.hitbox &&
            !a.projectile &&
            !a.growingRing &&
            !a.flight &&
            !(a.missHitbox && skill.movement?.onHitPath),
        ) ?? []
      if (missing.length > (unchecked[id] ?? 0)) failures.push(registry + "/" + id + " " + missing.length)
    }
  }
  expect(failures).toEqual([])
})

it.each([
  [1, 0],
  [8, 0.12],
  [10, null],
])("checks a triggered Jadebreaker ring from %i m", (distance, flight) => {
  const rows = simulate(distance, [castStep("RippleJadebreaker")])
  const wave = rows.find(row => row.step.skill === "JadebreakerEnhanced")!
  const hit = wave.actions.find(a => a.type === "damage")
  expect(hit?.time ?? null).toBe(flight)
})
