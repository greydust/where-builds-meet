// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { assert, expect, it, vi } from "vitest"

import { resolveBuildStatState } from "@/application/buildStatState"
import { innerWayEffectRulesFor, setEffectsFor, setupConditionsFor } from "@/application/characterComposition"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { currentCombatDefinitions } from "@/application/gameData/previews"
import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import {
  typedArmorSetDefinitions,
  scriptEffectsFor,
  defaultSettings,
  selectableBreakthroughs,
  breakthroughProfile,
  typedBreakthroughProfiles,
} from "@/application/gameData/setup"
import { buildPresetRotationBundle } from "@/application/graduation"
import { characterRosterStorageKey } from "@/application/persistence/characterKeys"
import {
  initialiseCharacterWorkspaces,
  readCloudSnapshot,
  replaceLocalCloudData,
} from "@/application/persistence/cloudSnapshot"
import { rotationListStorageKey, buildListStorageKey, previewSelectionStorageKey } from "@/application/persistence/keys"
import { loadPreviewSelection } from "@/application/persistence/previewSelection"
import { defaultRotationEntries } from "@/application/rotationCatalog"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { resolveTargetType, targetProfiles } from "@/calculations/combatDefaults"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { calculateHealingBreakdown } from "@/calculations/healing"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import {
  buildRotationTimeline,
  requirementsPass,
  indexEffectModifiers,
  mergeEffectDefinition,
} from "@/calculations/rotationTimeline"
import { skillWalkWindow } from "@/calculations/skillMovement"
import { emptyStats } from "@/data/statDefinitions"
import {
  activeBuildStorageKey,
  loadBuildState,
  defaultBuildPresets,
  buildPresetInventory,
  duplicateBuildState,
  exportSharedBuild,
  resolveBuildSetup,
} from "@/gear"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
import { getPersistentItem, setPersistentItem, removePersistentItem } from "@/persistentStorage"
import { exportRotationEntries, mergeImportedRotationEntries } from "@/rotationTransfer"
import { rotationInterrupts } from "@/skillInterrupts"

import { checkCNCombat } from "./helpers/cnCombatChecks"
import { skillActions } from "./helpers/shippedData"

vi.hoisted(() => {
  sessionStorage.setItem("wwm-server-v1", "CN")
})

it("uses the CN Bolt default for a fresh build and resolves the graduation set at each breakthrough", () => {
  const path = typedPathDefinitions.bellstrikeBolt
  for (const id of [path.defaultBuild, ...path.graduated]) {
    const preset = defaultBuildPresets.find(build => build.id === id)
    assert(preset)
    assert(path.lockedWeapons)
    for (const breakthrough of ["26", "27"]) {
      const sheet = resolveBuildStatState({
        build: { id, name: preset.name, presetId: id, isDefault: true },
        pathId: "bellstrikeBolt",
        settings: { ...defaultSettings, breakthrough, weapons: path.lockedWeapons },
        gearItems: [],
        setupSelections: { food: "None", script: "None", divinecraft: "None" },
        statOverrides: {},
        attunementOverrides: {},
      })
      expect(sheet.buildSetup.weaponSets.HanMang).toBe(4)
      expect(sheet.buildSetup.innerWays.some(way => way.innerWay === "MingFeiTongPan")).toBe(true)
      expect(sheet.buildSetup.bowRingSet).toBe(breakthrough === "26" ? "Affinity" : "ZhaoShuang")
      expect(sheet.derivedStats.effectiveAffinity).toBeGreaterThanOrEqual(id === path.defaultBuild ? 0.4 : 0.399)
    }
  }
})

it("opens the consolidated CN Pure Min build for a saved EW selection", () => {
  const id = "pure-fully-relayed-min-ew"
  setPersistentItem(activeBuildStorageKey, id)
  setPersistentItem(buildListStorageKey, JSON.stringify([{ id, name: "Pure Fully Relayed Min EW Build" }]))
  try {
    const state = loadBuildState()
    expect(state.activeBuildId).toBe("pure-fully-relayed-min")
    expect(state.entries.some(entry => entry.id === id)).toBe(false)
    const active = state.entries.find(entry => entry.id === state.activeBuildId)
    expect(active?.name).toBe(defaultBuildPresets.find(preset => preset.id === state.activeBuildId)?.name)
    expect(resolveBuildSetup(active).innerWays.map(way => way.innerWay)).toEqual(
      expect.arrayContaining(["EnvigoratedWarrior", "EchoesOfOblivion"]),
    )
  } finally {
    removePersistentItem(activeBuildStorageKey)
    removePersistentItem(buildListStorageKey)
  }
})

it("isolates CN startup and restore from Global characters, custom lists and previews", () => {
  const keys = [characterRosterStorageKey, rotationListStorageKey, buildListStorageKey, previewSelectionStorageKey]
  for (const key of keys) localStorage.setItem(key, "global")
  expect(loadPreviewSelection()).toBeNull()
  expect(getPersistentItem(rotationListStorageKey)).toBeNull()
  expect(getPersistentItem(buildListStorageKey)).toBeNull()
  const { roster } = initialiseCharacterWorkspaces("stonesplitStrength")
  const { data } = readCloudSnapshot()
  data.roster.characters[0].name = "CN save"
  replaceLocalCloudData(data, new Date().toISOString())
  expect(readCloudSnapshot().data.roster.characters[0].name).toBe("CN save")
  expect(roster.characters).toHaveLength(1)
  for (const key of keys) expect(localStorage.getItem(key)).toBe("global")
})

const strengthDummies = [
  "mixed-dummy-1-min",
  "mixed-dummy-1-min-finite",
  "pure-dummy-1-min",
  "pure-dummy-1-min-infinite-vitality",
  "pure-dummy-1-min-ew",
]

const ascentDummies = ["ascent-dummy-1-min", "ascent-dummy-1-min-non-tank"]

it.each(ascentDummies)("lands fully charged CN Ascent finishers with affordable inputs in %s", id => {
  const rotation = defaultRotationEntries.find(entry => entry.id === id)!.rotation
  const bundle = buildPresetRotationBundle(
    {
      pathId: "stonesplitAscent",
      martialArts: ["cangJiangHuMiao", "jiuQuLongJian"],
      breakthrough: "26",
      rotation,
      previewId: null,
      skillOverrides: {},
      globalDebuffs: defaultGlobalDebuffs,
      food: "SimmeringFishSlices",
      enduranceFood: "SwallowsAgility",
      script: "Wraithstrike",
      divinecraft: "FirePoison",
    },
    "ascent-fully-relayed",
  )
  assert(bundle)
  bundle.timeline.collectInterruptTimes = true
  const { timeline, actionBreakdowns } = calculateRotationBaseline(bundle, true)
  expect(
    rotationInterrupts(rotation.steps, bundle.timeline.skills, "cangJiangHuMiao", timeline).invalidSteps.size,
  ).toBe(0)
  const casts = timeline.filter(row => row.kind === "rotation" && row.step.type === "skill")
  expect(casts.filter(row => row.invalidCombo || row.skipped).map(row => row.id)).toEqual([])
  const underfunded = casts.filter(row => row.resources.Vitality < (row.baseResourceConsumption?.Vitality ?? 0))
  expect(underfunded.map(row => row.id)).toEqual([])
  const tank = rotation.targetAutoAttack
  const unintendedDeflects = timeline.filter(row => !tank && row.step.skill === "DeflectSuccess")
  expect(unintendedDeflects).toHaveLength(0)
  expect(timeline.filter(row => row.step.skill === "AscentZhuXing")).toHaveLength(tank ? 6 : 2)
  expect(timeline.filter(row => row.step.skill === "PerfectDodgeSuccess")).toHaveLength(tank ? 5 : 0)
  const finishers = casts.filter(row => row.step.skill === "AscentCangMing")
  expect(finishers).toHaveLength(tank ? 3 : 2)
  for (const row of finishers) {
    expect(row.resourceConsumption?.FuJing).toBe(3)
    const hit = row.actions.findIndex((_, i) => (actionBreakdowns[row.id + ":" + i]?.total ?? 0) > 0)
    expect(hit).toBeGreaterThanOrEqual(0)
    expect(row.actionStates[hit].buffs.get("FuZe")?.stack).toBe(4)
  }
})

it.each(strengthDummies)("lands the CN Strength opener and finisher with legal inputs in %s", id => {
  const rotation = defaultRotationEntries.find(entry => entry.id === id)!.rotation
  const pure = id.startsWith("pure-")
  const bundle = buildPresetRotationBundle(
    {
      pathId: "stonesplitStrength",
      martialArts: ["snowparting", "phalanxbane"],
      breakthrough: "26",
      rotation,
      previewId: null,
      skillOverrides: {},
      globalDebuffs: defaultGlobalDebuffs,
      food: "SimmeringFishSlices",
      enduranceFood: "SwallowsAgility",
      script: "Wraithstrike",
      divinecraft: "FirePoison",
    },
    pure ? "pure-fully-relayed-min" : "mixed-fully-relayed-min",
  )
  assert(bundle)
  bundle.timeline.collectInterruptTimes = true
  const result = calculateRotationBaseline(bundle, true)
  const rows = result.timeline
  const dodges = rows.filter(row => row.step.skill === "Dodge")
  const perfectDodges = rows.filter(row => row.step.skill === "PerfectDodgeSuccess")
  expect(dodges.length > 0).toBe(rotation.targetAutoAttack)
  expect(perfectDodges).toHaveLength(dodges.length)
  expect(rotationInterrupts(rotation.steps, bundle.timeline.skills, "snowparting", rows).invalidSteps.size).toBe(0)
  expect(rows.filter(row => row.invalidCombo).map(row => row.step.skill)).toEqual([])
  const spends = rows.filter(row => !rotation.infiniteVitality && row.resourceConsumption?.Vitality)
  for (const row of spends) expect(row.resources.Vitality).toBeGreaterThanOrEqual(row.resourceConsumption!.Vitality!)
  const casts = rows.filter(row => row.kind === "rotation" && row.step.type === "skill")
  const hits = (row: (typeof casts)[number]) =>
    row.actions.flatMap((action, i) =>
      action.type === "damage" && result.actionBreakdowns[row.id + ":" + i]?.total > 0
        ? [row.startTime + Number(action.time ?? 0) - result.anchorTime]
        : [],
    )
  const opener = casts.find(row => row.step.skill === (pure ? "SnowpartingHeavyVC" : "SnowpartingQStab"))
  assert(opener)
  expect(hits(opener)).toHaveLength(pure ? 1 : 2)
  function checkPureWithoutAttacks() {
    expect(rows.some(row => row.step.skill === "DeflectSuccess")).toBe(false)
    const stabs = casts.filter(row => row.step.skill === "SnowpartingQStab")
    expect(stabs.length).toBeGreaterThan(0)
    for (const stab of stabs) expect(hits(stab)).toHaveLength(2)
  }
  if (pure && !rotation.targetAutoAttack) checkPureWithoutAttacks()
  expect(hits(casts.at(-1)!).at(-1)).toBeGreaterThan(59)
  expect(result.duration).toBeCloseTo(60)
})

it.each(["build", "rotation"])("keeps shared CN %s presets aligned with Global", kind => {
  function presets(root: string) {
    return Object.fromEntries(
      readdirSync(root, { recursive: true, encoding: "utf8" })
        .filter(file => file.endsWith(".json"))
        .map(file => {
          const data = JSON.parse(readFileSync(join(root, file), "utf8"))
          if (kind === "build") delete data.bowRingSetByBreakthrough
          return [file, data]
        }),
    )
  }
  const cn = presets(join("data", "cn", kind))
  const global = presets(join("data", kind))
  if (kind === "build") {
    delete global[join("stonesplit-strength", "pure-fully-relayed-min-ew.json")]
    for (const presets of [cn, global]) {
      // Jade tunes the tier-120 fan for Grounded and uses Formbend for the short shield windows.
      const jade = (id: string) => presets[join("silkbind-jade", id + ".json")]
      for (const id of ["jade-bp-max", "jade-bp-min", "jade-full-bp", "jade-fully-relayed-min"]) {
        jade(id).gearByTier[120].rightWeapon.additionalAffixes.splice(3, 1)
      }
      for (const id of ["jade-graduate", "jade-fully-relayed-max"]) {
        jade(id).gearByTier[120].rightWeapon.additionalAffixes.splice(2, 1)
      }
      jade("jade-fully-relayed-max").gearByTier[120].helmet.additionalAffixes.splice(2, 1)
      jade("jade-bp-min").gearByTier[120].chestpiece.additionalAffixes.splice(2, 1)
      jade("jade-fully-relayed-min-bp").gearByTier[120].helmet.additionalAffixes.splice(2, 1)
      for (const id of ["jade-bp-min", "jade-fully-relayed-min-bp"]) delete jade(id).setup.bowRingSet
      for (const id of ["jade-graduate-short", "jade-fully-relayed-max-bp", "jade-fully-relayed-min-bp"]) {
        delete jade(id).setup.armorSets.Formbend
      }
      // The two servers tune Smolder and WTS Team against different rotations.
      const deluge = (id: string) => presets[join("silkbind-deluge", id + ".json")]
      const affinity = deluge("deluge-fully-relayed-max-affinity")
      delete affinity.setup.innerWays[2].innerWay
      const fullIvory = deluge("deluge-full-max-ib").gearByTier
      for (const tier of [100, 120]) {
        for (const slot of ["rightWeapon", "disc", "pendant"]) {
          affinity.gearByTier[tier][slot].additionalAffixes.splice(2, 1)
        }
        fullIvory[tier].disc.additionalAffixes.splice(2, 1)
      }
      deluge("deluge-fully-relayed-max-ib").gearByTier[100].rightWeapon.additionalAffixes.splice(3, 1)
      fullIvory[120].rightWeapon.additionalAffixes.splice(2, 1)
      deluge("deluge-fully-relayed-max-cs").gearByTier[120].leftWeapon.additionalAffixes.splice(3, 1)
      deluge("deluge-fully-relayed-max-ew").gearByTier[120].leftWeapon.additionalAffixes.splice(1, 1)
      // CN tunes the Ascent Max weapons, helmet and bracers for BT26.
      const ascentFull = presets[join("stonesplit-ascent", "ascent-full.json")].gearByTier[120]
      const ascentRelayed = presets[join("stonesplit-ascent", "ascent-fully-relayed.json")].gearByTier[120]
      ascentFull.leftWeapon.additionalAffixes.splice(1, 1)
      ascentRelayed.leftWeapon.additionalAffixes.splice(1, 1)
      ascentFull.rightWeapon.additionalAffixes.splice(3, 1)
      ascentFull.helmet.additionalAffixes.splice(2, 1)
      ascentFull.bracer.additionalAffixes.splice(1, 1)
      ascentRelayed.bracer.additionalAffixes.splice(1, 1)
      // CN Pure Min uses EW and Echoes with a different bow/ring and fourth roll on each item.
      for (const id of ["pure-full-min", "pure-fully-relayed-min"]) {
        const strength = presets[join("stonesplit-strength", id + ".json")]
        strength.setup.innerWays.splice(1, 2)
        delete strength.setup.bowRingSet
        for (const slot of Object.keys(strength.gearByTier[120])) {
          strength.gearByTier[120][slot].additionalAffixes.splice(3, 1)
        }
      }
      // CN tunes one level-120 chestpiece roll for the regular Might rotation.
      for (const id of ["might-full-max", "might-fully-relayed-max"]) {
        presets[join("stonesplit-might", id + ".json")].gearByTier[120].chestpiece.additionalAffixes.splice(2, 1)
      }
      // CN Frostgleam builds use Lucid Judicature and tune the relayed disc for the Affinity cap.
      for (const id of ["bolt-full", "bolt-fully-relayed"]) {
        const bolt = presets[join("bellstrike-bolt", id + ".json")]
        bolt.setup.innerWays.splice(3, 1)
        if (id === "bolt-fully-relayed") bolt.gearByTier[120].disc.additionalAffixes.splice(1, 1)
      }
      // CN tunes these level-120 rolls for 40 BB and 37 BB DH.
      const umbra = (id: string) => presets[join("bellstrike-umbra", id + ".json")].gearByTier[120]
      for (const id of ["umbra-fully-relayed", "umbra-fully-relayed-max-mystic"]) {
        const sword = umbra(id).leftWeapon
        delete sword.baseAffix
        sword.additionalAffixes.splice(1, 1)
      }
      for (const id of ["umbra-full", "umbra-fully-relayed"]) {
        umbra(id).rightWeapon.additionalAffixes.splice(3, 1)
      }
      umbra("umbra-full-max-mystic").helmet.additionalAffixes.splice(3, 1)
      umbra("umbra-full-max-mystic").chestpiece.additionalAffixes.splice(2, 1)
      umbra("umbra-fully-relayed-max-mystic").helmet.additionalAffixes.splice(2, 1)
      umbra("umbra-fully-relayed-max-mystic").chestpiece.additionalAffixes.splice(3, 1)
    }
  }
  if (kind === "rotation") {
    for (const id of strengthDummies) {
      const file = join("stonesplit-strength", id + ".json")
      for (const presets of [cn, global]) {
        delete presets[file].steps
        delete presets[file].start
      }
    }
    for (const id of ["dummy-1-min", "dummy-1-min-iv"]) {
      const file = join("stonesplit-might", id + ".json")
      for (const presets of [cn, global]) {
        delete presets[file].steps
        delete presets[file].start.step
      }
    }
    // CN Ascent uses a different dodge sequence and opens non-tank with Lanterns.
    for (const id of ascentDummies) {
      const file = join("stonesplit-ascent", id + ".json")
      for (const presets of [cn, global]) {
        delete presets[file].steps
        delete presets[file].start.step
      }
    }
    // CN Bolt uses Flute and a single exhaustion window on the BT26 dummy.
    const bolt = join("bellstrike-bolt", "bolt-dummy-1-min.json")
    delete cn[bolt].steps
    delete global[bolt].steps
    delete cn[bolt].start
    delete global[bolt].start
    const splendor = join("bellstrike-splendor", "dummy-1-min-84-waves.json")
    cn[splendor] = cn[splendor].martialArts
    global[splendor] = global[splendor].martialArts
    // Umbra shares the encounter settings. Its title reflects each server's burst count.
    for (const id of ["dummy-1-min-38-bb", "dummy-1-min-37-bb-dh"]) {
      const file = join("bellstrike-umbra", id + ".json")
      delete cn[file].steps
      delete global[file].steps
      delete cn[file].name
      delete global[file].name
    }
  }
  expect(cn).toEqual(global)
})

it.each(["umbra-full", "umbra-fully-relayed", "umbra-full-max-mystic", "umbra-fully-relayed-max-mystic"])(
  "resolves %s by breakthrough and freezes copies at the selected set",
  id => {
    const pathId = "bellstrikeUmbra"
    const path = typedPathDefinitions[pathId]
    const rotation = defaultRotationEntries.find(x => x.id === path.defaultRotation)
    const preset = defaultBuildPresets.find(x => x.id === id)
    assert(preset && rotation && path.lockedWeapons)
    const build = { id, name: preset.name, presetId: id, isDefault: true }
    const state = { entries: [build], activeBuildId: id, gearItems: [] }
    const setupSelections = { food: "None", script: "None", divinecraft: "None" }
    for (const [breakthrough, other, expected] of [
      ["26", "27", "Affinity"],
      ["27", "26", "ZhaoShuang"],
    ] as const) {
      const settings = { ...defaultSettings, breakthrough, weapons: path.lockedWeapons }
      const tier = breakthroughProfile(settings).gearTier
      const sheet = resolveBuildStatState({
        build,
        pathId,
        settings,
        gearItems: [],
        setupSelections,
        statOverrides: {},
        attunementOverrides: {},
      })
      expect(sheet.buildSetup.bowRingSet).toBe(expected)
      const bundle = buildPresetRotationBundle(
        {
          pathId,
          martialArts: settings.weapons,
          breakthrough,
          rotation: rotation.rotation,
          skillOverrides: {},
          previewId: null,
          globalDebuffs: defaultGlobalDebuffs,
          ...setupSelections,
        },
        id,
      )
      assert(bundle)
      expect(bundle.stats.crit).toBe(sheet.stats.crit)
      expect(bundle.stats.affinity).toBe(sheet.stats.affinity)
      const copy = duplicateBuildState(state, id, { id: "copy", name: "Copy" }, tier, breakthrough)
      const entry = copy.entries.find(x => x.id === "copy")
      assert(entry)
      expect(resolveBuildSetup(entry, other).bowRingSet).toBe(expected)
      const shared = exportSharedBuild(build, buildPresetInventory(preset, tier), build.name, breakthrough)
      expect(JSON.parse(shared).builds[0].setup.bowRingSet).toBe(expected)
    }
  },
)

it("runs a CN preset with the default progression and CN combat rules", () => {
  expect(selectableBreakthroughs).toEqual(["26", "27"])
  expect(defaultSettings.breakthrough).toBe("26")
  const tier = breakthroughProfile(defaultSettings).gearTier
  for (const build of defaultBuildPresets)
    for (const item of buildPresetInventory(build, tier).items) expect(item.level).toBe(tier)
  const pathId = "bellstrikeUmbra"
  const path = typedPathDefinitions[pathId]
  const preset = defaultRotationEntries.find(x => x.id === path.defaultRotation)
  assert(preset && path.lockedWeapons)
  const bundle = buildPresetRotationBundle(
    {
      pathId,
      martialArts: path.lockedWeapons,
      breakthrough: defaultSettings.breakthrough,
      rotation: preset.rotation,
      skillOverrides: {},
      previewId: null,
      globalDebuffs: defaultGlobalDebuffs,
      food: "None",
      script: "None",
      divinecraft: "None",
    },
    path.defaultBuild,
  )
  assert(bundle)
  expect(bundle.timeline.skills.BloodBurstDamage.action?.[0]).toMatchObject({ qi: { rate: 0.3 } })
  expect(calculateRotationBaseline(bundle, true).metrics.dps).toBeGreaterThan(0)
})

checkCNCombat(null, [...selectableBreakthroughs])

it("restores a CN script two seconds after the last direct hit", () => {
  const timeline = buildRotationTimeline({
    rotation: {
      name: "Script recovery",
      steps: [
        { type: "event", event: "TakeDamage", before: { action: 1 }, damage: 1 },
        { type: "skill", skill: "Hit" },
      ],
      start: { step: 1 },
    },
    skills: {
      Hit: {
        name: "Hit",
        castTime: 4,
        tags: [],
        action: [0, 1, 2.9, 3.1].map(time => ({ type: "damage", phyCoef: 1, attrCoef: 1, time })),
      },
    },
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: currentCombatDefinitions.effectDefinitions,
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: scriptEffectsFor("Jieyi"),
    weapons: [],
    maxHP: 1000,
  })
  expect(
    Object.values(timeline.find(row => row.id === "rotation-1")?.actionStates ?? {}).map(state =>
      state.buffs.has("ScriptSuppressed"),
    ),
  ).toEqual([false, true, true, false])
})
it("preserves Mingyun stacks during staff parry immunity and spends them on subsequent hits", () => {
  const effects = setEffectsFor({ MingYun: 4 }, typedArmorSetDefinitions, defaultSettings)
  const timeline = buildRotationTimeline({
    rotation: {
      name: "Mingyun",
      steps: [
        { type: "skill", skill: "AscentParrySuccess" },
        { type: "event", event: "TakeDamage", startTime: 1, damage: 100 },
        { type: "event", event: "TakeDamage", startTime: 2, damage: 100 },
        { type: "event", event: "TakeDamage", startTime: 3, damage: 100 },
        { type: "event", event: "TakeDamage", startTime: 3.5, damage: 100 },
        { type: "event", event: "BattleEnd", startTime: 4 },
      ],
      start: { step: 0 },
    },
    skills: currentCombatDefinitions.skillMaps.JiuQuLongJian,
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: currentCombatDefinitions.effectDefinitions,
    innerWayConditions: setupConditionsFor(effects),
    innerWayRules: [],
    setupEffects: effects,
    weapons: [],
    maxHP: 1000,
  })
  expect(
    timeline.flatMap(row => row.actions.filter(action => action.type === "takeDamage").map(action => action.damage)),
  ).toEqual([0, 40, 40, 90])
})

it("resolves a complete talent rank for each CN weapon and selectable breakthrough", () => {
  for (const bt of selectableBreakthroughs) {
    const rank = typedBreakthroughProfiles[bt].martialArtTalentRank
    for (const [id, art] of Object.entries(currentCombatDefinitions.martialArtDefinitions)) {
      assert(art.talent[rank]?.length, id + " at BT" + bt)
    }
  }
})

it("retains CN practice targets and safely resolves stored named bosses", () => {
  expect(targetProfiles.some(profile => profile.type === "Boss")).toBe(false)
  expect(resolveTargetType({ targetType: "Peng" })).toBe("Dummy")
  for (const targetType of ["SwordTrialDummy", "HerosRealmDummy"])
    expect(resolveTargetType({ targetType })).toBe(targetType)
})

it.each([
  [26, 0.156],
  [27, 0.166],
])("resolves the cumulative Ascent crit bonus at BT %i", (level, crit) => {
  const rules = innerWayEffectRulesFor([{ innerWay: "DaZeShengYun", tier: "T6" }], level)
  expect(rules.find(rule => rule.tier === 2)?.effect).toMatchObject({ rawStat: { crit } })
})

it("applies CN Swaying Heights damage and healing bonuses as target HP falls", () => {
  const effects = setEffectsFor({ SwayingHeights: 4 }, currentCombatDefinitions.weaponSetDefinitions, defaultSettings)
  expect(effects[0].rawStat).toEqual({ maxPhys: 160.4 })
  for (const [targetHPPercentage, expected] of [
    [100, 0.08],
    [60, 0.08],
    [59, 0.1],
    [50, 0.1],
    [49, 0.12],
    [19, 0.18],
    [1, 0.18],
  ]) {
    const active = effects.filter(rule =>
      requirementsPass(rule.requirement, new Map(), new Map(), [], new Set(), [], {}, { targetHPPercentage }),
    )
    for (const field of ["hpDMGBonus", "healingBonus"]) {
      expect(
        active.reduce(
          (total, rule) => total + Number((rule as { effect?: Record<string, number> }).effect?.[field] ?? 0),
          0,
        ),
      ).toBeCloseTo(expected)
    }
  }
})

it("reduces incoming damage for five seconds after granting a Mingke support buff", () => {
  const effects = setEffectsFor({ MingKe: 4 }, typedArmorSetDefinitions, defaultSettings)
  const timeline = buildRotationTimeline({
    rotation: {
      name: "Mingke",
      steps: [
        { type: "skill", skill: "Support" },
        { type: "event", event: "TakeDamage", startTime: 1, damage: 100 },
        { type: "event", event: "TakeDamage", startTime: 6, damage: 100 },
        { type: "event", event: "BattleEnd", startTime: 7 },
      ],
      start: { step: 0 },
    },
    skills: {
      Support: {
        name: "Support",
        castTime: 1,
        tags: [],
        action: [{ type: "apply", value: "Tailwind", target: "self", stack: 1, time: 0 }],
      },
    },
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: currentCombatDefinitions.effectDefinitions,
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: effects,
    weapons: [],
    maxHP: 1000,
  })
  expect(
    timeline.flatMap(row => row.actions.filter(action => action.type === "takeDamage").map(action => action.damage)),
  ).toEqual([94, 100])
})

it("applies Hudong to directed walking and Dodge endurance cost", () => {
  const rows = buildRotationTimeline({
    rotation: {
      name: "Hudong",
      ping: 0,
      steps: [
        { type: "event", event: "Delay", duration: 1, moveTo: 20 },
        { type: "skill", skill: "Dodge" },
      ],
    },
    skills: currentCombatDefinitions.skillMaps.General,
    initialResources: { Endurance: 100 },
    maxHP: 1000,
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: currentCombatDefinitions.effectDefinitions,
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: scriptEffectsFor("Hudong"),
    weapons: [],
  })
  const dodge = rows.find(row => row.step.type === "skill" && row.step.skill === "Dodge")
  expect(dodge?.distance).toBeCloseTo(1 + 4.75 * 1.05)
  expect(dodge?.resourceConsumption?.Endurance).toBeCloseTo(15 * 0.95)
})

it("uses CN walking permissions and applies Longevity to both parts of medicine recovery", () => {
  const medicine = currentCombatDefinitions.skillMaps.General.UseMedicine
  expect(skillWalkWindow(medicine, undefined, 1, time => time)?.speed).toBe(4.75)
  expect(
    skillWalkWindow({ interruptPriority: { sourceSkillId: 2300075, priority: 2 } }, undefined, 1, time => time),
  ).toBeUndefined()
  const [script] = scriptEffectsFor("Changsheng")
  expect(requirementsPass(script.requirement, new Map(), new Map(), medicine.tags ?? [], new Set())).toBe(true)
  const stats = { ...emptyStats, maxHp: 100000 }
  const action = skillActions(medicine).find(entry => entry.type === "heal")
  assert(action)
  const healing = calculateHealingBreakdown(action, {
    stats,
    derivedStats: calculateDerivedStats(stats, 0),
    enemy: breakthroughProfile(defaultSettings),
    weapons: [],
    skillTags: medicine.tags ?? [],
    buffs: [],
    effects: [(script as { effect: Record<string, unknown> }).effect],
    attunement: emptyAttunementStats,
  })
  expect(healing.total).toBeCloseTo(86000 * 1.15)
})

function cnScriptTimeline(script: string, enemyCount = 1) {
  return buildRotationTimeline({
    rotation: {
      name: script,
      enemyCount,
      steps: [
        { type: "skill", skill: "Probe" },
        { type: "event", event: "Controlled", startTime: 0.1, duration: 2.5 },
        { type: "event", event: "SelfControlled", startTime: 1.1, duration: 2 },
        { type: "event", event: "Staggered", startTime: 1.5, duration: 2 },
        ...[0.5, 2, 4].map(startTime => ({
          type: "event" as const,
          event: "TakeDamage" as const,
          startTime,
          damage: 100,
        })),
        { type: "event", event: "BattleEnd", startTime: 13 },
      ],
      start: { step: 0 },
    },
    skills: {
      ...currentCombatDefinitions.skillMaps.General,
      Probe: {
        name: "Probe",
        castTime: 13,
        tags: [],
        action: [0, 1, 2, 5.1, 11].map(time => ({ type: "damage", phyCoef: 1, time })),
      },
    },
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: currentCombatDefinitions.effectDefinitions,
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: scriptEffectsFor(script),
    weapons: [],
    maxHP: 1000,
  })
}
it("keeps self control separate from target control and stagger", () => {
  const rows = cnScriptTimeline("Wuxin")
  expect(
    rows.flatMap(row => row.actions.filter(action => action.type === "takeDamage").map(action => action.damage)),
  ).toEqual([100, 80, 100])
  const states = Object.values(rows.find(row => row.id === "rotation-0")!.actionStates)
  expect(
    states.map(state =>
      requirementsPass(scriptEffectsFor("Yinguo")[0].requirement, state.buffs, state.debuffs, [], new Set()),
    ),
  ).toEqual([false, false, true, false, false])
})
it.each(["Zhanjin", "Youmu"])("refreshes %s only on three-enemy hits", script => {
  const coverage = (count: number) =>
    Object.values(cnScriptTimeline(script, count).find(row => row.id === "rotation-0")!.actionStates).map(state =>
      state.buffs.has(script),
    )
  expect(coverage(2)).toEqual([false, false, false, false, false])
  expect(coverage(3)).toEqual([false, true, true, true, false])
})
it("limits Yama recovery to one heal per five seconds at three targets", () => {
  const heals = (count: number) =>
    cnScriptTimeline("Yanwang", count).flatMap(row =>
      row.actions.filter(action => action.type === "heal").map(() => row.startTime),
    )
  expect(heals(2)).toEqual([])
  expect(heals(3)).toEqual([0, 5.1, 11])
})

it("preserves CN control intervals in rotation transfers", () => {
  const text = exportRotationEntries([
    {
      id: "control",
      martialArts: ["jueyuXuanfengSpear", "boshanQuyueSpear"],
      rotation: {
        name: "Control",
        steps: [
          { type: "event", event: "Staggered", startTime: 0.25, duration: 1.5 },
          { type: "event", event: "SelfControlled", startTime: 2, duration: 1 },
        ],
      },
    },
  ])
  const result = mergeImportedRotationEntries([], JSON.parse(text))
  expect(result.entries[0].rotation.steps).toMatchObject([
    { event: "Staggered", startTime: 0.25, duration: 1.5 },
    { event: "SelfControlled", startTime: 2, duration: 1 },
  ])
})
it("evaluates both Chaos bonuses independently on overlapping hits", () => {
  const states = Object.values(cnScriptTimeline("Wuchang").find(row => row.id === "rotation-0")!.actionStates)
  const sums = states.map(state =>
    scriptEffectsFor("Wuchang")
      .filter(rule => requirementsPass(rule.requirement, state.buffs, state.debuffs, [], new Set()))
      .reduce((sum, rule) => sum + (rule as { effect: { dmgBonus: number } }).effect.dmgBonus, 0),
  )
  expect(sums).toEqual([0, 0.1, 0.16, 0, 0])
})
it("retains Frostgleam base attack but gates both four-piece bonuses by weapon family", () => {
  const sets = currentCombatDefinitions.weaponSetDefinitions
  const mixed = setEffectsFor({ HanMang: 4 }, sets, {
    ...defaultSettings,
    weapons: ["jueyuXuanfengSpear", "snowparting"],
  })
  expect(mixed).toEqual(setEffectsFor({ HanMang: 2 }, sets, defaultSettings))
  const same = setEffectsFor({ HanMang: 4 }, sets, {
    ...defaultSettings,
    weapons: ["jueyuXuanfengSpear", "boshanQuyueSpear"],
  })
  expect(same).toContainEqual(expect.objectContaining({ hpDMGBonus: 0.1 }))
  expect(same).toContainEqual(expect.objectContaining({ effect: { affinityDmgBonus: 0.1 } }))
})
it.each(["BoltFengRui", "ShangQingXiao"])("grants Tiltrim and Brimflow during %s and expires them", buff => {
  const setupEffects = [
    ...setEffectsFor({ Tiltrim: 4 }, currentCombatDefinitions.weaponSetDefinitions, defaultSettings),
    ...setEffectsFor({ Brimflow: 4 }, typedArmorSetDefinitions, defaultSettings),
  ]
  const rows = buildRotationTimeline({
    rotation: {
      name: "Empower",
      steps: [
        { type: "skill", skill: "Probe" },
        ...[1, 2, 9].map(startTime => ({
          type: "event" as const,
          event: "TakeDamage" as const,
          startTime,
          damage: 100,
        })),
        { type: "event", event: "BattleEnd", startTime: 11 },
      ],
      start: { step: 0 },
    },
    skills: {
      Probe: {
        name: "Probe",
        castTime: 10,
        tags: [],
        action: [
          { type: "apply", target: "self", value: buff, stack: 1, time: 0 },
          ...[0.5, 1.5, 8].map(time => ({ type: "damage", phyCoef: 1, time })),
        ],
      },
    },
    eventDefinitions: rotationEventDefinitions,
    dots: {},
    effectDefinitions: currentCombatDefinitions.effectDefinitions,
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects,
    weapons: [],
    maxHP: 1000,
  })
  expect(
    rows.flatMap(row => row.actions.filter(action => action.type === "takeDamage").map(action => action.damage)),
  ).toEqual([100, 99, 100])
  const states = Object.values(rows.find(row => row.id === "rotation-0")!.actionStates)
  expect(states.map(state => state.buffs.has("Tiltrim"))).toEqual([false, false, true, false])
})

it.each([
  ["Kudu", "DivinecraftPoison", 8],
  ["Xinhuo", "DivinecraftFire", 4],
] as const)("does not extend the on-hit DoT with %s", (script, id, seconds) => {
  const modifiers = indexEffectModifiers(scriptEffectsFor(script), [])
  const dot = (modifiers.get(id) ?? []).reduce(
    (current, rule) => mergeEffectDefinition(current, rule.modify),
    currentCombatDefinitions.effectDefinitions[id],
  )
  expect(dot.duration).toBe(seconds)
})

it("transfers Qi only during fresh, overlapping PvP control notifications", () => {
  const afterControl = (refresh: number | undefined, targetType: "Player" | "Dummy" = "Player", duration = 4) => {
    const rows = buildRotationTimeline({
      rotation: {
        name: "Cloudwater",
        targetType,
        steps: [
          { type: "skill", skill: "Probe" },
          { type: "event", event: "Controlled", startTime: 0.1, duration },
          ...(refresh === undefined
            ? []
            : [{ type: "event" as const, event: "Staggered" as const, startTime: refresh, duration: 5 }]),
          { type: "event", event: "BattleEnd", startTime: 9 },
        ],
        start: { step: 0 },
      },
      skills: {
        Probe: {
          name: "Probe",
          castTime: 8,
          tags: [],
          action: [0, 6, 6.2, 7].map(time => ({ type: "damage", phyCoef: 1, time })),
        },
      },
      eventDefinitions: rotationEventDefinitions,
      dots: {},
      effectDefinitions: currentCombatDefinitions.effectDefinitions,
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: scriptEffectsFor("Yunshui"),
      weapons: [],
      initialResources: { SelfQi: 75 },
      maxHP: 1000,
    })
    return Object.values(rows.find(row => row.id === "rotation-0")!.actionStates).map(state => [
      state.targetQiRatio,
      state.resources.SelfQi,
    ])
  }
  const unchanged = Array.from({ length: 4 }, () => [1, 75])
  expect(afterControl(undefined, "Player", 8)).toEqual(unchanged)
  expect(afterControl(3.7, "Dummy")).toEqual(unchanged)
  expect(afterControl(3.71)).toEqual(unchanged)
  expect(afterControl(3.7, "Player", 2)).toEqual(unchanged)
  expect(afterControl(3.7)).toEqual([
    [1, 75],
    [1, 75],
    [0.9, 85],
    [0.9, 85],
  ])
})
