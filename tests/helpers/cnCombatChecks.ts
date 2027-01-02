import cnBolt from "@gamedata/cn/rotation/bellstrike-bolt/bolt-dummy-1-min.json"
import cnUmbraDragonHead from "@gamedata/cn/rotation/bellstrike-umbra/dummy-1-min-37-bb-dh.json"
import cnUmbra from "@gamedata/cn/rotation/bellstrike-umbra/dummy-1-min-38-bb.json"
import cnAscentNonTank from "@gamedata/cn/rotation/stonesplit-ascent/ascent-dummy-1-min-non-tank.json"
import cnAscent from "@gamedata/cn/rotation/stonesplit-ascent/ascent-dummy-1-min.json"
import cnMightIV from "@gamedata/cn/rotation/stonesplit-might/dummy-1-min-iv.json"
import cnMight from "@gamedata/cn/rotation/stonesplit-might/dummy-1-min.json"
import cnMixed from "@gamedata/cn/rotation/stonesplit-strength/mixed-dummy-1-min-finite.json"
import cnMixedIV from "@gamedata/cn/rotation/stonesplit-strength/mixed-dummy-1-min.json"
import cnPure from "@gamedata/cn/rotation/stonesplit-strength/pure-dummy-1-min-ew.json"
import cnPureDodgeIV from "@gamedata/cn/rotation/stonesplit-strength/pure-dummy-1-min-infinite-vitality.json"
import cnPureDodge from "@gamedata/cn/rotation/stonesplit-strength/pure-dummy-1-min.json"
import { assert, expect, it } from "vitest"

import { innerWayConditionsFor, innerWayEffectRulesFor } from "@/application/characterComposition"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { combatDefinitionsFor } from "@/application/gameData/previews"
import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { typedBreakthroughProfiles } from "@/application/gameData/setup"
import { buildPresetRotationBundle } from "@/application/graduation"
import { defaultRotationEntries, migrateRotation, rotationRecordForEntry } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline, type RotationRecord } from "@/calculations/rotationTimeline"
import { martialArtEffectsForRank } from "@/data/martialArtTalents"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
import { rotationInterrupts } from "@/skillInterrupts"

export function checkCNCombat(previewId: string | null, breakthroughs: string[]) {
  const definitions = combatDefinitionsFor(previewId)
  it.each([
    { id: "ascent-dummy-1-min", source: cnAscent },
    { id: "ascent-dummy-1-min-non-tank", source: cnAscentNonTank },
    { id: "mixed-dummy-1-min-finite", source: cnMixed },
    { id: "mixed-dummy-1-min", source: cnMixedIV },
    { id: "pure-dummy-1-min-ew", source: cnPure },
    { id: "pure-dummy-1-min-infinite-vitality", source: cnPureDodgeIV },
    { id: "pure-dummy-1-min", source: cnPureDodge },
  ])("uses the CN casts and fixed Qi events for $id", ({ id, source }) => {
    const preset = defaultRotationEntries.find(entry => entry.id === id)
    assert(preset)
    expect(rotationRecordForEntry(preset, previewId)).toEqual(migrateRotation(source as RotationRecord))
    expect(rotationRecordForEntry(preset, null)).toEqual(preset.rotation)
  })
  it.each(["dummy-1-min", "dummy-1-min-iv"])("guards six CN Might pairs and finishes %s with Quake", id => {
    const pathId = "stonesplitMight"
    const path = typedPathDefinitions[pathId]
    const preset = defaultRotationEntries.find(entry => entry.id === id)
    assert(preset && path.lockedWeapons)
    const rotation = rotationRecordForEntry(preset, previewId)
    expect(rotation).toEqual(migrateRotation((id === "dummy-1-min" ? cnMight : cnMightIV) as RotationRecord))
    const bundle = buildPresetRotationBundle(
      {
        pathId,
        martialArts: path.lockedWeapons,
        breakthrough: "26",
        rotation,
        skillOverrides: {},
        previewId,
        globalDebuffs: defaultGlobalDebuffs,
        food: "SimmeringFishSlices",
        enduranceFood: "SwallowsAgility",
        script: "Wraithstrike",
        divinecraft: "FirePoison",
      },
      path.defaultBuild,
    )
    assert(bundle)
    bundle.timeline.collectInterruptTimes = true
    const result = calculateRotationBaseline(bundle, true)
    const { timeline, anchorTime } = result
    expect(rotationInterrupts(rotation.steps, bundle.timeline.skills, "thundercry", timeline).invalidSteps.size).toBe(0)
    const casts = timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    expect(casts.filter(row => row.skipped || row.invalidCombo || row.cooldownWait).map(row => row.id)).toEqual([])
    const underfunded = casts.filter(
      row =>
        !rotation.infiniteVitality &&
        row.baseResourceConsumption?.Vitality &&
        row.resources.Vitality < row.baseResourceConsumption.Vitality,
    )
    expect(underfunded.map(row => row.id)).toEqual([])
    for (const time of [5.5, 11.5, 17.5, 29.5, 41.5, 53.5]) {
      const pair = timeline.filter(
        row => row.step.skill === "DefenseSuccess" && Math.abs(row.startTime - anchorTime - time) < 1e-6,
      )
      expect(pair).toHaveLength(2)
      // At 5.69 s Riposte spends a stack before the next cast.
      expect(Object.values(pair[1].actionStates).at(-1)?.buffs.get("Cadence")?.stack).toBe(2)
    }
    const dodges = timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")
    expect(dodges.map(row => row.sourceRowId)).toEqual(
      casts.filter(row => row.step.skill === "Dodge").map(row => row.id),
    )
    expect(dodges.length > 0).toBe(rotation.infiniteVitality)
    const hits = casts
      .filter(row => row.step.skill === "Avalanche")
      .flatMap(row => {
        const times = row.actions.flatMap((action, i) =>
          action.type === "damage" && result.actionBreakdowns[row.id + ":" + i]?.total > 0
            ? [row.startTime + Number(action.time) - anchorTime]
            : [],
        )
        expect(times).toHaveLength(2)
        return times
      })
    expect(hits[0]).toBeCloseTo(0, 6)
    expect(hits).toHaveLength(36)
    const quakes = timeline.filter(row => row.step.skill === "StonebreakerQuake")
    expect(quakes).toHaveLength(rotation.infiniteVitality ? 15 : 17)
    const last = quakes.at(-1)!
    expect(result.actionBreakdowns[last.id + ":0"].total).toBeGreaterThan(0)
    expect(Math.abs(last.startTime - anchorTime - 59.5)).toBeLessThan(0.25)
  })

  it("lands four CN Bolt detonations with finite Vitality and no incoming attacks", () => {
    const pathId = "bellstrikeBolt"
    const path = typedPathDefinitions[pathId]
    const preset = defaultRotationEntries.find(entry => entry.id === path.defaultRotation)
    assert(preset && path.lockedWeapons)
    const rotation = rotationRecordForEntry(preset, previewId)
    expect(rotation).toEqual(migrateRotation(cnBolt as RotationRecord))
    const bundle = buildPresetRotationBundle(
      {
        pathId,
        martialArts: path.lockedWeapons,
        breakthrough: "26",
        rotation,
        skillOverrides: {},
        previewId,
        globalDebuffs: defaultGlobalDebuffs,
        food: "SimmeringFishSlices",
        enduranceFood: "SwallowsAgility",
        script: "Voidrot",
        divinecraft: "FirePoison",
      },
      path.defaultBuild,
    )
    assert(bundle)
    const result = calculateRotationBaseline(bundle, true)
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
    expect(casts.filter(row => row.skipped || row.invalidCombo || row.cooldownWait).map(row => row.id)).toEqual([])
    for (const row of casts.filter(row => row.baseResourceConsumption?.Vitality))
      expect(row.resources.Vitality).toBeGreaterThanOrEqual(row.baseResourceConsumption!.Vitality)
    expect(result.timeline.some(row => row.step.skill === "PerfectDodgeSuccess")).toBe(false)
    const hits = result.timeline.filter(
      row => row.step.skill === "BoltMingGe" && result.actionBreakdowns[row.id + ":0"]?.total > 0,
    )
    expect(hits).toHaveLength(4)
    const finish = casts.at(-1)!
    expect(finish.startTime).toBeGreaterThan(hits[3].startTime)
    const damage = finish.actions.flatMap((action, index) =>
      action.type === "damage" && result.actionBreakdowns[finish.id + ":" + index]?.total > 0
        ? [finish.startTime + Number(action.time ?? 0) - result.anchorTime]
        : [],
    )
    expect(damage.at(-1)).toBeGreaterThan(59)
    expect(damage.at(-1)).toBeLessThan(60)
  })

  it.each(["dummy-1-min-38-bb", "dummy-1-min-37-bb-dh"])(
    "lands the advertised CN Umbra bursts in %s without underfunding Sword Special",
    id => {
      const pathId = "bellstrikeUmbra"
      const path = typedPathDefinitions[pathId]
      const preset = defaultRotationEntries.find(entry => entry.id === id)
      assert(preset && path.lockedWeapons)
      const rotation = rotationRecordForEntry(preset, previewId)
      const bundle = buildPresetRotationBundle(
        {
          pathId,
          martialArts: path.lockedWeapons,
          breakthrough: "26",
          rotation,
          skillOverrides: {},
          previewId,
          globalDebuffs: defaultGlobalDebuffs,
          food: "SimmeringFishSlices",
          enduranceFood: "SwallowsAgility",
          script: "Voidrot",
          divinecraft: "FirePoison",
        },
        path.defaultBuild,
      )
      assert(bundle)
      bundle.timeline.collectInterruptTimes = true
      const result = calculateRotationBaseline(bundle, true)
      expect(result.duration).toBeCloseTo(60)
      expect(rotation.automaticQiDamage).not.toBe(true)
      const source = id.endsWith("-dh") ? cnUmbraDragonHead : cnUmbra
      expect(rotation).toEqual(migrateRotation(source as RotationRecord))
      expect(result.timeline.filter(row => row.step.event === "Qi" && row.step.targetQiRatio === 0)).toHaveLength(1)
      const landed = result.timeline.filter(row =>
        row.actions.some(
          (action, index) => action.type === "damage" && result.actionBreakdowns[row.id + ":" + index]?.total > 0,
        ),
      )
      const bursts = landed.filter(row => row.step.skill === "BloodBurstDamage").length
      expect(rotation.name).toBe(`${bursts} BB${id.endsWith("-dh") ? " DH" : ""}`)
      expect(landed.filter(row => row.step.skill === "DragonHeadTide")).toHaveLength(id.endsWith("-dh") ? 1 : 0)
      const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
      expect(casts.filter(row => row.skipped || row.invalidCombo).map(row => row.id)).toEqual([])
      const specials = casts.filter(row => row.step.skill === "InnerBalanceStrikeIII1")
      for (const row of specials) expect(row.resources.Endurance).toBeGreaterThanOrEqual(50)
    },
  )

  it("lands all 87 Splendor waves with the shared CN schedule and finite resources", () => {
    const preset = defaultRotationEntries.find(entry => entry.id === "dummy-1-min-84-waves")!
    const rotation = rotationRecordForEntry(preset, previewId)
    const bundle = buildPresetRotationBundle(
      {
        pathId: "bellstrikeSplendor",
        martialArts: ["namelessSword", "namelessSpear"],
        breakthrough: "26",
        rotation,
        previewId,
        skillOverrides: {},
        globalDebuffs: defaultGlobalDebuffs,
        food: "SimmeringFishSlices",
        enduranceFood: "SwallowsAgility",
        script: "Voidrot",
        divinecraft: "FirePoison",
      },
      "splendor-fully-relayed",
    )
    assert(bundle)
    const result = calculateRotationBaseline(bundle, true)
    const waves = result.timeline.filter(row => row.step.skill === "VagrantSword2")
    expect(waves).toHaveLength(29)
    for (const row of waves) {
      expect(row.baseResourceConsumption?.Endurance).toBeCloseTo(20)
      expect(
        row.actions.filter(
          (action, index) => action.type === "damage" && result.actionBreakdowns[row.id + ":" + index]?.total > 0,
        ),
      ).toHaveLength(3)
    }
    const spends = result.timeline.filter(row => row.resourceConsumption?.Vitality)
    for (const row of spends) expect(row.resources.Vitality).toBeGreaterThanOrEqual(row.resourceConsumption!.Vitality!)
    const finisher = result.timeline.find(row => row.step.skill === "BurstingNine7Hits")
    assert(finisher)
    expect(finisher.distance).toBeCloseTo(1)
    expect(
      finisher.actions.filter(
        (action, index) => action.type === "damage" && result.actionBreakdowns[finisher.id + ":" + index]?.total > 0,
      ),
    ).toHaveLength(7)
    expect(result.duration).toBeCloseTo(60)
  })
  it.each([
    ["Rodent", 6],
    ["LightAttackFalcon", 6],
    ["FalconsPursuit", 6],
    ["SnaringLashFalcon", 5],
    ["SpringAwayProjectile", 5],
  ] as const)("checks Breaking Point T6 expiry after %s", (skill, expiry) => {
    const ways: Parameters<typeof innerWayConditionsFor>[0] = [{ innerWay: "BreakingPoint", tier: "T6" }]
    const timeline = buildRotationTimeline({
      rotation: { name: "Breaking Point", steps: [{ type: "skill", skill: "Probe" }] },
      skills: {
        ...Object.assign({}, ...Object.values(definitions.skillMaps)),
        Probe: {
          castTime: 2,
          tags: ["Light", "DirectDamage"],
          action: [
            { type: "apply", target: "self", value: "Disintegration", stack: 5, time: 0 },
            { type: "trigger", value: skill, time: 0.1 },
            { type: "damage", phyCoef: 1, time: 1.2 },
            { type: "damage", phyCoef: 1, time: 1.9 },
          ],
        },
      },
      eventDefinitions: rotationEventDefinitions,
      dots: definitions.dotDefinitions,
      effectDefinitions: definitions.effectDefinitions,
      innerWayConditions: [...innerWayConditionsFor(ways)],
      innerWayRules: innerWayEffectRulesFor(ways, 17, definitions),
      setupEffects: [],
      weapons: ["snowparting", "phalanxbane"],
    })
    expect(timeline.some(row => row.step.skill === skill)).toBe(true)
    expect(timeline[0].actionStates[3].buffs.get("Disintegration")?.expiresAt).toBe(expiry)
  })

  it("refreshes dodge BP during exhaustion without losing its extension count", () => {
    const ways: Parameters<typeof innerWayConditionsFor>[0] = [{ innerWay: "BreakingPoint", tier: "T6" }]
    const timeline = buildRotationTimeline({
      rotation: { name: "BP refresh", steps: [{ type: "skill", skill: "Probe" }] },
      skills: {
        ...Object.assign({}, ...Object.values(definitions.skillMaps)),
        Probe: {
          castTime: 3,
          tags: ["DirectDamage"],
          action: [
            { type: "damage", phyCoef: 1, time: 0 },
            { type: "trigger", value: "BreakingPointT6Dodge", time: 0.1 },
            { type: "trigger", value: "Rodent", time: 0.5 },
            { type: "damage", phyCoef: 1, time: 1.2 },
            { type: "damage", phyCoef: 1, time: 1.4 },
          ],
        },
      },
      initialDebuffs: [{ name: "Exhausted", persistent: true }],
      eventDefinitions: rotationEventDefinitions,
      dots: definitions.dotDefinitions,
      effectDefinitions: definitions.effectDefinitions,
      innerWayConditions: [...innerWayConditionsFor(ways)],
      innerWayRules: innerWayEffectRulesFor(ways, 17, definitions),
      setupEffects: [],
      weapons: ["snowparting", "phalanxbane"],
    })
    const states = timeline[0].actionStates
    expect(states[1].buffs.get("Disintegration")?.stack).toBe(1)
    for (const state of [states[3], states[4]]) {
      expect(state.buffs.has("Disintegration")).toBe(false)
      expect(state.buffs.get("DodgeDisintegration")?.stack).toBe(5)
      expect(state.buffs.get("DisintegrationExtensions")?.stack).toBe(1)
    }
    expect(states[3].buffs.get("DodgeDisintegration")?.expiresAt).toBeCloseTo(7)
    expect(states[4].buffs.get("DodgeDisintegration")?.expiresAt).toBeCloseTo(6.2)
  })

  it.each(breakthroughs)("limits CN Unfading Flower refunds to 160 Blossoms per 12 seconds at BT%s", bt => {
    const times = [0, ...Array<number>(31).fill(1), 11.99, 12, 12.01, 13, 13.1]
    const timeline = buildRotationTimeline({
      rotation: { name: "Refund window", steps: [{ type: "skill", skill: "Volley" }] },
      skills: {
        Volley: {
          name: "Volley",
          castTime: 14,
          tags: ["UnfadingFlowerProjectile"],
          action: times.map(time => ({ type: "damage", phyCoef: 1, time })),
        },
      },
      initialDebuffs: [{ name: "Exhausted", persistent: true }],
      initialResources: { Blossoms: 0 },
      resourceMaximums: { Blossoms: 200 },
      eventDefinitions: rotationEventDefinitions,
      dots: {},
      effectDefinitions: definitions.effectDefinitions,
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: martialArtEffectsForRank(
        definitions.martialArtDefinitions,
        ["vernalUmbrella"],
        typedBreakthroughProfiles[bt].martialArtTalentRank,
      ),
      weapons: ["vernalUmbrella"],
      maxHP: 1000,
    })
    const states = timeline.find(row => row.step.skill === "Volley")!.actionStates
    expect(times.slice(32).map((_, i) => states[i + 32].resources.Blossoms)).toEqual([160, 160, 165, 165, 170])
  })

  it.each(["pure-dummy-1-min", "pure-dummy-1-min-infinite-vitality"])(
    "keeps Snowparting follow-ups available in CN %s",
    id => {
      const preset = defaultRotationEntries.find(entry => entry.id === id)!
      const bundle = buildPresetRotationBundle(
        {
          pathId: "stonesplitStrength",
          martialArts: ["snowparting", "phalanxbane"],
          breakthrough: "26",
          rotation: preset.rotation,
          skillOverrides: {},
          previewId,
          globalDebuffs: defaultGlobalDebuffs,
          food: "SimmeringFishSlices",
          script: "None",
          divinecraft: "Fire",
        },
        "pure-full-min",
      )
      assert(bundle)
      const { timeline } = calculateRotationBaseline(bundle, true)
      expect(timeline.some(row => row.step.skill === "SnowpartingConversion")).toBe(true)
      expect(timeline.filter(row => row.invalidCombo).map(row => row.step.skill)).toEqual([])
    },
  )
}
