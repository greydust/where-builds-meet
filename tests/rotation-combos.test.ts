import { describe, expect, it } from "vitest"

import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { allSkillDefinitions, effectDefinitions } from "@/application/gameData/skills"
import { buildRotationTimeline, type TimelineBuildInput } from "@/calculations/rotationTimeline"
import { mergeImportedRotationEntries, rotationExportFormat } from "@/rotationTransfer"
import { rotationInterrupts, canFollowInterrupt } from "@/skillInterrupts"

import { castStep, delayStep } from "./helpers/rotationSteps"

const input = (
  steps: TimelineBuildInput["rotation"]["steps"],
  setup: Partial<TimelineBuildInput> = {},
): TimelineBuildInput => ({
  rotation: { name: "Combo eligibility", distanceEvaluation: true, steps },
  skills: allSkillDefinitions,
  eventDefinitions: rotationEventDefinitions,
  effectDefinitions,
  innerWayConditions: [],
  innerWayRules: [],
  setupEffects: [],
  weapons: [],
  dots: {},
  collectInterruptTimes: true,
  ...setup,
})

const casts = (setup: TimelineBuildInput) =>
  buildRotationTimeline(setup).filter(row => row.kind === "rotation" && row.step.type === "skill")

describe("Nightwick follow-up", () => {
  const tipsylay = castStep("NightwickTipsylay")
  const primepick = castStep("NightwickPrimepick")
  const weapons: TimelineBuildInput["weapons"] = ["skystrikeGauntlets", "rivenTwinblades"]

  it("offers Primepick only for a fresh, unexpired Tipsylay", () => {
    const rows = casts(input([tipsylay, primepick, castStep("Whaledraft")], { weapons }))
    expect(rows.map(row => row.invalidCombo)).toEqual([undefined, undefined, undefined])
    expect(rows[0].unavailableComboSkills).toContain("NightwickPrimepick")
    expect(rows[1].unavailableComboSkills).not.toContain("NightwickPrimepick")
    expect(rows[2].unavailableComboSkills).toContain("NightwickPrimepick")
    expect(casts(input([tipsylay, castStep("Deflect"), primepick], { weapons }))[2].invalidCombo).toBe(true)
    expect(casts(input([tipsylay, delayStep(5), primepick], { weapons })).at(-1)?.invalidCombo).toBe(true)
  })

  it.each([true, false])("loses Primepick on a legal Deflect cancel, editor timing %s", collectInterruptTimes => {
    const steps = [{ ...tipsylay, interruptAt: 0.23912411 }, castStep("Deflect"), primepick]
    const rows = casts(input(steps, { weapons, collectInterruptTimes }))
    expect(rotationInterrupts(steps, allSkillDefinitions, weapons[0], rows).invalidSteps.size).toBe(0)
    expect(rows[2].invalidCombo).toBe(true)
  })
})

describe("Drunken Poet restart validation", () => {
  const poet = (interruptAt: string) => ({ type: "skill", skill: "DrunkenPoet", interruptAt }) as const
  const two = poet("DrunkenPoet2Hits")
  const three = poet("DrunkenPoet3Hits")

  it.each([true, false])("flags 3+2 without changing the second attack, editor timing %s", collectInterruptTimes => {
    const rows = casts(input([three, two, two], { collectInterruptTimes }))
    expect(rows.map(row => row.invalidCombo)).toEqual([undefined, true, true])
    expect(
      rows[1].actions.flatMap((action, i) => (action.type === "damage" ? [rows[1].actionSkillIds?.[i]] : [])),
    ).toEqual(["DrunkenPoet1", "DrunkenPoet2"])
    expect(rows[1].effectiveCastTime).toBeCloseTo(0.58 + 0.436)
  })
  it.each(["DrunkenPoet1Hit", "DrunkenPoet2Hits", "DrunkenPoet3Hits", "DrunkenPoet4Hits"])(
    "blocks a restart after %s even with a delay",
    cut => {
      const rows = casts(input([poet(cut), delayStep(0.2), castStep("DrunkenPoet")]))
      expect(rows[1].unavailableComboSkills).toContain("DrunkenPoet")
      expect(rows[1].invalidCombo).toBe(true)
    },
  )
  it("allows a restart after another skill, the fifth strike or Drink alone", () => {
    const drink = { type: "skill", skill: "DrunkenPoet", interruptAt: 0.626 } as const
    const rows = casts(input([drink, three, castStep("Deflect"), castStep("DrunkenPoet"), two]))
    expect(rows.filter(row => row.invalidCombo)).toHaveLength(0)
    expect(rows.at(-1)?.unavailableComboSkills).not.toContain("DrunkenPoet")
  })
})

describe("rotation combo eligibility", () => {
  const q = castStep("SnowpartingQ")
  const q2 = castStep("SnowpartingQ2")
  const miss = { type: "skill", skill: "SnowpartingQ", hitModifier: "miss" } as const
  const slash = castStep("SnowpartingQSlash")
  const stab = castStep("SnowpartingQStab")
  const special = castStep("SnowpartingSpecial")

  it("starts a fresh Stab window only when Passion upgrades an open Slash", () => {
    const late = casts(input([q, special, stab, slash, slash]))
    expect(late[2].buffs.has("InnerPassion")).toBe(true)
    expect(late[2].unavailableComboSkills).toContain("SnowpartingQSlash")
    expect(late.map(row => row.invalidCombo)).toEqual([undefined, undefined, undefined, true, true])
    expect(casts(input([q, special, delayStep(3.9), stab]))[2].invalidCombo).toBeUndefined()
    expect(casts(input([q, special, delayStep(4), stab]))[2].invalidCombo).toBe(true)
    expect(casts(input([q, delayStep(2), special, stab]))[2].invalidCombo).toBe(true)
    expect(casts(input([q, slash, special, stab]))[3].invalidCombo).toBe(true)
    expect(casts(input([miss, special, stab]))[2].invalidCombo).toBe(true)
    expect(casts(input([special, q, slash, stab])).map(row => row.invalidCombo)).toEqual([
      undefined,
      undefined,
      true,
      undefined,
    ])
    expect(casts(input([q, delayStep(3.8), slash]))[1].invalidCombo).toBeUndefined()
    expect(casts(input([q, delayStep(3.95), slash]))[1].invalidCombo).toBe(true)
  })

  it("samples Passion during the slide and keeps the choice after Passion expires", () => {
    const withPassionAt = (time: number) => ({
      skills: {
        ...allSkillDefinitions,
        SnowpartingQ: {
          ...allSkillDefinitions.SnowpartingQ,
          action: [
            ...allSkillDefinitions.SnowpartingQ.action!,
            { type: "apply", target: "self", value: "InnerPassion", stack: 1, time, duration: 0.05 },
          ],
        },
      },
    })
    const early = casts(input([q, stab], withPassionAt(0.5)))
    expect(early[1].buffs.has("InnerPassion")).toBe(false)
    expect(early[1].invalidCombo).toBeUndefined()
    const alreadyStab = casts(input([q, special, delayStep(2), stab], withPassionAt(0.5)))
    expect(alreadyStab[2].invalidCombo).toBe(true)
    const late = casts(input([q, stab], withPassionAt(0.55)))
    expect(late[1].buffs.has("InnerPassion")).toBe(false)
    expect(late[1].invalidCombo).toBeUndefined()
  })

  it("opens the second slide on a range miss even after the battle has begun", () => {
    const slides = casts(input([{ type: "event", event: "Move", before: { action: "start" }, distance: 18 }, q, q2]))
    expect(slides).toHaveLength(2)
    for (const slide of slides) {
      expect(slide.invalidCombo).toBeUndefined()
      expect(slide.actions.some(action => action.type === "inactive" && action.hitbox)).toBe(true)
    }
    expect(casts(input([q, q2]))[1].invalidCombo).toBe(true)
  })

  it("uses the battle boundary at slide contact and resolves prepull misses on completion", () => {
    const prep = (steps: TimelineBuildInput["rotation"]["steps"], step: number, action?: number) =>
      casts(input(steps, { rotation: { name: "Prep slides", steps, start: { step, action } } }))
    for (const row of prep([q, q2, special, delayStep(3), stab], 2, 5)) {
      expect(row.invalidCombo).toBeUndefined()
      expect(row.unavailableComboSkills).not.toContain(row.step.skill)
    }
    expect(prep([q, special, stab], 1, 5)[2].invalidCombo).toBe(true)
    expect(prep([q, q2, slash], 1)[2].invalidCombo).toBeUndefined()
    expect(prep([q, q2], 0, 0)[1].invalidCombo).toBe(true)
    expect(prep([q, slash], 0, 0)[1].invalidCombo).toBeUndefined()
    const interrupted = { type: "skill", skill: "SnowpartingQ", interruptAt: 0.526 } as const
    expect(prep([interrupted, castStep("Deflect"), q2], 2)[2].invalidCombo).toBe(true)
    expect(prep([q, delayStep(4), q2], 2)[1].invalidCombo).toBe(true)
  })

  it("opens Q2 only on a completed miss and selects again on either Q2 outcome", () => {
    expect(casts(input([q, q2]))[1].invalidCombo).toBe(true)
    expect(casts(input([miss, slash]))[1].invalidCombo).toBe(true)
    expect(casts(input([{ ...miss, interruptAt: 0.526 }, castStep("Deflect"), q2]))[2].invalidCombo).toBe(true)
    expect(casts(input([miss, delayStep(4), q2]))[1].invalidCombo).toBe(true)
    for (const second of [q2, { ...miss, skill: "SnowpartingQ2" }]) {
      expect(casts(input([miss, second, slash])).map(row => row.invalidCombo)).toEqual([
        undefined,
        undefined,
        undefined,
      ])
      expect(casts(input([miss, special, second, stab])).map(row => row.invalidCombo)).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
      ])
    }
  })

  it("finishes Drink without a follow-up or a Poet strike", () => {
    const [poet] = casts(input([castStep("DrunkenPoet")]))
    expect(poet.interruptTimes?.get("DrunkenPoetDrinkCancel")).toBe(0)
    expect(poet.interruptTimes?.get(0.626)).toBeCloseTo(0.626)
    const steps = [{ ...castStep("DrunkenPoet"), interruptAt: 0.626 }]
    const rows = casts(input(steps))
    expect(rotationInterrupts(steps, allSkillDefinitions, undefined, rows).invalidSteps.size).toBe(0)
    expect(rows[0].effectiveCastTime).toBeCloseTo(0.626)
    expect(rows[0].actions).toContainEqual(expect.objectContaining({ type: "apply", value: "Intoxicated" }))
    expect(rows[0].actions.some(action => action.type === "damage")).toBe(false)
  })

  it("retains imported Drink cuts for correction and restores just the drink before equal priority inputs", () => {
    const legacy = castStep("DrunkenPoetDrinkCancel")
    const imported = mergeImportedRotationEntries([], {
      format: rotationExportFormat,
      version: 9,
      rotations: [
        {
          id: "drink",
          martialArts: ["snowparting"],
          rotation: { name: "drink", ping: 40, steps: [miss, legacy, q2, special, stab] },
        },
      ],
    })
    const { steps } = imported.entries[0].rotation
    const rows = casts(input(steps, { collectInterruptTimes: false }))
    expect(rows[1].effectiveCastTime).toBeCloseTo(0.626)
    expect(rows[2].invalidCombo).toBeUndefined()
    expect(rows[4].invalidCombo).toBeUndefined()
    expect(rotationInterrupts(steps, allSkillDefinitions, undefined, rows).invalidSteps).toEqual(new Set([1]))
    const drink = steps[1]
    const pending = rotationInterrupts([drink], allSkillDefinitions).trailing
    expect(pending).toBeDefined()
    for (const id of [
      "SnowpartingQ",
      "SnowpartingQ2",
      "SnowpartingQSlash",
      "SnowpartingQStab",
      "FluteOfTheTides",
      "Avalanche",
    ]) {
      expect(canFollowInterrupt(pending, id, allSkillDefinitions[id])).toBe(false)
    }
    const legal = [miss, drink, castStep("Deflect"), q2]
    expect(rotationInterrupts(legal, allSkillDefinitions).invalidSteps.size).toBe(0)
    expect(casts(input(legal))[1].effectiveCastTime).toBe(0)
  })
  it("offers the next Wind stage and flags direct skips and expiry", () => {
    const steps = [castStep("InfernalLight1"), castStep("InfernalLight2"), castStep("InfernalLight3")]
    const valid = casts(input(steps, { weapons: ["infernalTwinblades"] }))
    expect(valid.map(row => row.invalidCombo)).toEqual([undefined, undefined, undefined])
    expect(valid[0].unavailableComboSkills).toContain("InfernalLight2")
    expect(valid[1].unavailableComboSkills).toContain("InfernalLight3")
    expect(valid[1].unavailableComboSkills).not.toContain("InfernalLight2")
    expect(casts(input([steps[0], steps[2]]))[1].invalidCombo).toBe(true)
    expect(casts(input([steps[0], delayStep(0.364), steps[1]]))[1].invalidCombo).toBe(true)
  })

  it("preserves a Wind successor through dodge after the cue and expires it from the interrupted cast end", () => {
    const cut = { ...castStep("InfernalLight1"), interruptAt: "InfernalLight1Combo" }
    const dodge = castStep("Dodge")
    const next = castStep("InfernalLight2")
    const setup: Partial<TimelineBuildInput> = { weapons: ["infernalTwinblades"] }
    expect(casts(input([cut, dodge, delayStep(2.69), next], setup)).at(-1)?.invalidCombo).toBeUndefined()
    expect(casts(input([cut, dodge, delayStep(2.7), next], setup)).at(-1)?.invalidCombo).toBe(true)
    const skills = { ...allSkillDefinitions, InfernalLight1: { castTime: 0.1 } }
    expect(casts(input([castStep("InfernalLight1"), dodge, next], { ...setup, skills })).at(-1)?.invalidCombo).toBe(
      true,
    )
  })

  it("uses Flamelash state at cast start and preserves saved cast results", () => {
    const setup = input([castStep("InfernalFlamelashLight1"), castStep("InfernalFlamelashLight2")])
    const invalid = casts(setup)
    const baseline = casts({ ...setup, collectInterruptTimes: false })
    expect(invalid[0].invalidCombo).toBe(true)
    expect(invalid.map(row => row.actions)).toEqual(baseline.map(row => row.actions))
    expect(invalid.map(row => row.startTime)).toEqual(baseline.map(row => row.startTime))
    expect(casts({ ...setup, initialBuffs: [{ name: "Flamelash", stack: 1 }] }).map(row => row.invalidCombo)).toEqual([
      undefined,
      undefined,
    ])
  })

  it("uses Strength's readiness grant time, tier, and resolved input latency", () => {
    const tab = castStep("SnowpartingConversion")
    const vc = castStep("SnowpartingHeavyVC")
    const setup = input([tab, delayStep(2.79), vc], { innerWayConditions: ["FrostCladNightT0", "FrostCladNightT3"] })
    expect(casts(setup).at(-1)?.invalidCombo).toBeUndefined()
    expect(casts({ ...setup, rotation: { ...setup.rotation, ping: 40 } }).at(-1)?.invalidCombo).toBe(true)
    expect(casts({ ...setup, innerWayConditions: ["FrostCladNightT0"] }).at(-1)?.invalidCombo).toBe(true)
  })

  it("honors Snowbreak's lockout and clears it for a qualifying Forgetfulness charge", () => {
    const steps = [
      castStep("SnowpartingConversion"),
      castStep("SnowpartingHeavyVC"),
      castStep("SnowpartingLightCharged"),
      castStep("SnowpartingHeavyVC"),
    ]
    const setup = { innerWayConditions: ["FrostCladNightT0", "FrostCladNightT3", "FrostCladNightT6"] }
    const rows = casts(input(steps, setup))
    expect(rows[2].buffs.has("Forgetfulness")).toBe(true)
    expect(rows[3].startTime - rows[1].startTime).toBeLessThan(2)
    expect(rows[3].invalidCombo).toBeUndefined()
  })

  it("offers one Bolt color by default, both with Sacred Sunderpoint, and consumes the prompt", () => {
    const steps = [castStep("BoltRedQ"), castStep("BoltBlueVC"), castStep("BoltRedVC")]
    const setup = input(steps, { weapons: ["jueyuXuanfengSpear", "boshanQuyueSpear"] })
    expect(casts(setup)[1].unavailableComboSkills).toContain("BoltBlueVC")
    expect(casts(setup)[1].unavailableComboSkills).not.toContain("BoltRedVC")
    const withInnerWay = casts({ ...setup, innerWayConditions: ["ShenDuanQingFengT0"] })
    expect(withInnerWay[1].invalidCombo).toBeUndefined()
    expect(withInnerWay[2].invalidCombo).toBe(true)
    expect(casts(input([steps[0], delayStep(4.57), steps[2]], { weapons: setup.weapons })).at(-1)?.invalidCombo).toBe(
      true,
    )
  })

  it("checks Jade's stage window and Wings' qualifying hit", () => {
    const heavy = castStep("VernalHeavy")
    const phoenix = castStep("ColorfulPhoenix")
    expect(casts(input([heavy, phoenix]))[1].invalidCombo).toBeUndefined()
    expect(casts(input([heavy, delayStep(0.35), phoenix]))[1].invalidCombo).toBe(true)

    const bloom = castStep("BoundlessBloom")
    const gale = castStep("EndOfGale")
    const setup = { innerWayConditions: ["ZephyrWhispersT0"] }
    expect(casts(input([bloom, gale], setup))[1].invalidCombo).toBeUndefined()
    expect(
      casts(input([{ type: "skill", skill: "BoundlessBloom", hitModifier: "miss" }, gale], setup))[1].invalidCombo,
    ).toBe(true)
  })

  it("requires the first Cleave to follow Avalanche directly", () => {
    const avalanche = castStep("Avalanche")
    const cleave = castStep("StonebreakerCleaveFull")
    expect(casts(input([avalanche, cleave]))[1].invalidCombo).toBeUndefined()
    for (const skill of ["Deflect", "Defense"]) {
      const rows = casts(input([avalanche, castStep(skill, { duration: 0.2 }), cleave]))
      expect(rows[2].unavailableComboSkills).toContain("StonebreakerCleaveFull")
      expect(rows[2].invalidCombo).toBe(true)
    }
  })

  it("preserves Mountain Shaker uses through other skills without extending their expiry", () => {
    const cleave = castStep("StonebreakerCleaveFull")
    const setup = { initialDebuffs: [{ name: "Exhausted", stack: 1 }] }
    const steps = [
      castStep("Avalanche"),
      cleave,
      castStep("Defense", { duration: 0.2 }),
      cleave,
      castStep("FluteOfTheTides"),
    ]
    const rows = casts(input([...steps, cleave, cleave], setup))
    expect(rows.map(row => row.invalidCombo)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
    ])
    expect(casts(input([...steps, delayStep(4), cleave], setup)).at(-1)?.invalidCombo).toBe(true)
  })

  it("grants two Mountain Shaker follow-ups against a weakened target", () => {
    const avalanche = castStep("Avalanche")
    const cleave = castStep("StonebreakerCleaveFull")
    const steps = [avalanche, cleave, cleave, cleave, cleave]
    const weakened = casts(input(steps, { initialDebuffs: [{ name: "Exhausted", stack: 1 }] }))
    expect(weakened.map(row => row.invalidCombo)).toEqual([undefined, undefined, undefined, undefined, true])
    expect(casts(input(steps))[2].invalidCombo).toBe(true)
  })

  it("checks Wings and Draught follow-ups inside composite casts", () => {
    const drum = castStep("RibbonHeavyComboVC")
    const peakfall = castStep("PeakfallSelect")
    const castlink = castStep("CastlinkSelect")
    expect(casts(input([drum]))[0].invalidCombo).toBeUndefined()
    expect(casts(input([castStep("RhythmOfAccord")]))[0].invalidCombo).toBe(true)
    expect(casts(input([peakfall, castlink]))[1].invalidCombo).toBeUndefined()
    expect(casts(input([peakfall, delayStep(2), castlink]))[1].invalidCombo).toBe(true)
  })

  it("requires a preceding, unspent Kite opener even when Mandate's cooldown is ready", () => {
    const declared = castStep("HeavenwillDeclared")
    const mandate = castStep("CelestialMandate")
    expect(casts(input([mandate]))[0].invalidCombo).toBe(true)
    expect(casts(input([declared, mandate, mandate]))[1].invalidCombo).toBeUndefined()
    expect(casts(input([declared, mandate, mandate]))[2].invalidCombo).toBe(true)
    expect(casts(input([declared, delayStep(3.75), mandate]))[1].invalidCombo).toBe(true)
  })
})
