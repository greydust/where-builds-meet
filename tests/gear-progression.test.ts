import affixMap from "@gamedata/official/affix-map.json"
import { describe, expect, it } from "vitest"

import { resolveBuildStatState } from "@/application/buildStatState"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { breakthroughProfile, defaultSettings } from "@/application/gameData/setup"
import { buildPresetRotationBundle } from "@/application/graduation"
import { buildMeasurement, measurementSubject, type MeasurementContext } from "@/calculations/rotationCalculationBundle"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationComparisonBundle } from "@/calculations/rotationComparisonBundle"
import { seededSimulationRandom, simulateRotation } from "@/calculations/simulationCalculator"
import {
  affixOptionsForGearDefinition,
  attunementData,
  buildPresetInventory,
  calculateEquippedGearEffects,
  defaultBuildPresets,
  duplicateBuildState,
  gearBaseStats,
  gearData,
  maxGearRoll,
  parseGearInventory,
  resolveBuildInventory,
  type BuildEntry,
} from "@/gear"
import { inferGearLevelAndRarity } from "@/gearOcr"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
import { parseOfficialGearExport } from "@/officialGearImport"

const pathId = "stonesplitStrength"
const preset = defaultBuildPresets.find(build => build.id === typedPathDefinitions[pathId].defaultBuild)!
const build: BuildEntry = { id: preset.id, presetId: preset.id, name: preset.name, isDefault: true }
const weapons = ["snowparting", "phalanxbane"] as ["snowparting", "phalanxbane"]
const setupSelections = { food: "None", enduranceFood: "None", script: "None", divinecraft: "None" }
const settingsFor = (breakthrough: string) => ({ ...defaultSettings, weapons, breakthrough })
const sheet = (breakthrough: string) =>
  resolveBuildStatState({
    build,
    gearItems: [],
    settings: settingsFor(breakthrough),
    pathId,
    setupSelections,
    statOverrides: {},
    attunementOverrides: {},
  })

describe("gear progression", () => {
  it("measures planned gear with its preset scaling and the current sheet's override offsets", () => {
    const settings = settingsFor("17")
    const context: MeasurementContext = {
      environment: {
        pathId,
        settings,
        setupSelections,
        skillOverrides: {},
        previewId: null,
        globalDebuffs: defaultGlobalDebuffs,
        enemy: breakthroughProfile(settings),
      },
      statOverrides: {},
      attunementOverrides: {},
    }
    const rotation = { name: "Planner", steps: [{ type: "skill" as const, skill: "SnowpartingQ" }] }
    const input = { build, gearItems: [], context, rotation }
    const current = buildMeasurement(input)
    const inventory = resolveBuildInventory(build, [], weapons, breakthroughProfile(settings).gearTier)
    expect(buildMeasurement({ ...input, gearInventory: inventory }).cacheKey).toBe(current.cacheKey)
    const planned = buildMeasurement({
      ...input,
      gearInventory: {
        ...inventory,
        items: inventory.items.map(item =>
          item.id === inventory.equipped.leftWeapon ? Object.assign({}, item, { additionalAffixes: [] }) : item,
        ),
      },
    })
    expect(calculateRotationBaseline(planned.bundle).metrics.dps).toBeLessThan(
      calculateRotationBaseline(current.bundle).metrics.dps,
    )

    const overridden = {
      ...input,
      context: { ...context, statOverrides: { minPhys: 1800 }, attunementOverrides: { physicalPenetration: 30 } },
    }
    const baseline = buildMeasurement(overridden)
    const unchanged = buildMeasurement({ ...overridden, gearInventory: inventory })
    const upgraded = buildMeasurement({
      ...overridden,
      gearInventory: {
        ...inventory,
        items: inventory.items.map(item => {
          if (item.id !== inventory.equipped.leftWeapon) return item
          const previousPenetration = item.attunement?.key === "physicalPenetration" ? item.attunement.value : 0
          return Object.assign({}, item, {
            additionalAffixes: [...item.additionalAffixes, { key: "minPhys", value: 100 }],
            attunement: { key: "physicalPenetration", value: previousPenetration + 10 },
          })
        }),
      },
    })
    expect(unchanged.cacheKey).toBe(baseline.cacheKey)
    expect(baseline.bundle.stats.minPhys).toBe(1800)
    expect(upgraded.bundle.stats.minPhys).toBe(1900)
    expect(upgraded.bundle.attunement.physicalPenetration - baseline.bundle.attunement.physicalPenetration).toBeCloseTo(
      10 / (breakthroughProfile(settings).correctablePenetrationDivisor ?? 1),
    )
    expect(calculateRotationBaseline(upgraded.bundle).metrics.dps).toBeGreaterThan(
      calculateRotationBaseline(baseline.bundle).metrics.dps,
    )

    const simulate = (bundle: typeof baseline.bundle) => simulateRotation(bundle, 5, seededSimulationRandom(17))
    const sampledCurrent = simulate(baseline.bundle)
    expect(sampledCurrent.averageDps).toBe(simulate(unchanged.bundle).averageDps)
    expect(sampledCurrent.averageDps).toBeCloseTo(sampledCurrent.runs.reduce((sum, run) => sum + run.dps, 0) / 5)
    expect(simulate(upgraded.bundle).averageDps).toBeGreaterThan(sampledCurrent.averageDps)
  })

  it.each([
    { level: 91, key: "areaMysticDmgBoost" },
    { level: 96, key: "singleTargetMysticDmgBoost" },
    { level: 100, key: "singleTargetMysticDmgBoost" },
    { level: 100, key: "areaMysticDmgBoost" },
    { level: 105, key: "singleTargetMysticDmgBoost" },
    { level: 110, key: "areaMysticDmgBoost" },
    { level: 115, key: "areaMysticDmgBoost" },
  ])("migrates stored tier-$level $key without losing the item or its roll", ({ level, key }) => {
    const inventory = {
      items: [
        {
          id: "legacy-mystic",
          slot: "helmet",
          definitionId: "helmet",
          level,
          rarity: "Gold",
          baseAffix: { key: "precision", value: 20 },
          additionalAffixes: [{ key, value: 0.098 }],
        },
      ],
      equipped: { helmet: "legacy-mystic" },
    }
    const parsed = parseGearInventory(inventory)!
    expect(parsed.items).toHaveLength(1)
    expect(parsed.items[0].additionalAffixes).toEqual([{ key: "allMysticDmgBoost", value: 0.098 }])
    expect(parsed.equipped).toEqual(inventory.equipped)
  })

  it("keeps the canonical tier-115 boss roll when a stored item also has the legacy single-target roll", () => {
    const parsed = parseGearInventory({
      items: [
        {
          id: "legacy-bracer",
          slot: "bracer",
          definitionId: "bracer",
          level: 115,
          rarity: "Gold",
          baseAffix: { key: "maxHp", value: 1000 },
          additionalAffixes: [
            { key: "singleTargetMysticDmgBoost", value: 0.059 },
            { key: "vsBossDmg", value: 0.05 },
            { key: "crit", value: 10 },
          ],
          turnedAffixIndex: 2,
        },
      ],
      equipped: { bracer: "legacy-bracer" },
    })!
    expect(parsed.items[0].additionalAffixes).toEqual([
      { key: "vsBossDmg", value: 0.05 },
      { key: "crit", value: 10 },
    ])
    expect(parsed.items[0].turnedAffixIndex).toBe(1)
    expect(parsed.equipped.bracer).toBe("legacy-bracer")
  })

  it("materializes valid maximum-roll inventories at every supported preset tier", () => {
    for (const preset of defaultBuildPresets)
      for (const tier of [96, 100, 105, 110, 115] as const) {
        const inventory = buildPresetInventory(preset, tier)
        expect(parseGearInventory(inventory)).toEqual(inventory)
        for (const item of inventory.items) {
          expect(item.level).toBe(tier)
          expect(Object.keys(gearBaseStats(item)).length).toBeGreaterThan(0)
          for (const [category, values] of [
            ["baseAffixes", [item.baseAffix]],
            ["additionalAffixes", item.additionalAffixes],
          ] as const) {
            const options = affixOptionsForGearDefinition(
              gearData.gear[item.definitionId],
              category,
              tier,
              item.relayed,
            )
            for (const affix of values) {
              expect(options).toContain(affix.key)
              expect(affix.value).toBeCloseTo(maxGearRoll(affix.key, "affix", item.relayed, tier)!, 10)
            }
          }
          expect(item.attunement?.value).toBe(
            item.attunement ? maxGearRoll(item.attunement.key, "attunement", false, tier) : undefined,
          )
        }
      }
  })

  it("shares selected-tier gear between the sheet and graduation and restores tier 96", () => {
    const before = sheet("17")
    const after = sheet("19")
    expect(after.gearStatEffect.rawStat!.minPhys).toBeGreaterThan(before.gearStatEffect.rawStat!.minPhys as number)
    const bundle = buildPresetRotationBundle(
      {
        pathId,
        martialArts: weapons,
        breakthrough: "19",
        rotation: { name: "Probe", steps: [] },
        ...setupSelections,
        globalDebuffs: defaultGlobalDebuffs,
        skillOverrides: {},
        previewId: null,
      },
      preset.id,
    )!
    expect(bundle.timeline.setupEffects).toContainEqual(after.gearStatEffect)
    expect(sheet("17")).toEqual(before)
    expect(resolveBuildInventory(build, [], weapons, 100).items.every(item => item.level === 100)).toBe(true)
  })

  it("selects comparison rolls independently of enemy level", () => {
    const settings = settingsFor("19")
    const context: MeasurementContext = {
      environment: {
        pathId,
        settings,
        setupSelections,
        enemy: { ...breakthroughProfile(settings), level: 91 },
        globalDebuffs: defaultGlobalDebuffs,
        skillOverrides: {},
        previewId: null,
      },
      statOverrides: {},
      attunementOverrides: {},
    }
    const subject = measurementSubject({ build, gearItems: [], context, rotation: { name: "Probe", steps: [] } })
    const bundle = buildRotationComparisonBundle(subject)
    const minPhys = bundle.statPriority.find(
      variant => variant.stats && variant.stats.minPhys !== subject.build.baseStats.minPhys,
    )!
    expect(minPhys.maxRoll).toBe(maxGearRoll("minPhys", "affix", false, 100))
    const penetration = bundle.attunementPriority.find(
      variant => variant.label === attunementData.physicalPenetration.name,
    )!
    expect(penetration.maxRoll).toBe(maxGearRoll("physicalPenetration", "attunement", false, 100))
    expect(
      bundle.statPriority.some(
        variant => variant.stats && variant.stats.allMysticDmgBoost !== subject.build.baseStats.allMysticDmgBoost,
      ),
    ).toBe(true)
    const otherEnemy = buildRotationComparisonBundle({ ...subject, enemy: { ...subject.enemy, level: 96 } })
    expect(otherEnemy.statPriority).toEqual(bundle.statPriority)
    expect(otherEnemy.attunementPriority).toEqual(bundle.attunementPriority)
  })

  it("reuses named inventory items when duplicating a preset with matching gear values", () => {
    const presetInventory = buildPresetInventory(preset, 100)
    const gearItems = presetInventory.items.map(item => ({ ...item, name: "My gear" }))
    const state = { entries: [build], activeBuildId: build.id, gearItems }
    const copied = duplicateBuildState(state, build.id, { id: "copy", name: "Copy" }, 100)

    expect(gearItems.length).toBeGreaterThan(0)
    expect(copied.gearItems).toEqual(gearItems)
    expect(copied.entries.find(entry => entry.id === "copy")?.equipped).toEqual(presetInventory.equipped)
  })

  it("copies the selected preset tier and preserves existing stored items", () => {
    const old = buildPresetInventory(preset, 96)
    const state = { entries: [build], activeBuildId: build.id, gearItems: old.items }
    const copied = duplicateBuildState(state, build.id, { id: "copy", name: "Copy" }, 100)
    expect(copied.gearItems.slice(0, old.items.length)).toEqual(old.items)
    const entry = copied.entries.find(entry => entry.id === "copy")!
    const inventory = resolveBuildInventory(entry, copied.gearItems, weapons, 96)
    const equipped = Object.values(inventory.equipped).map(id => inventory.items.find(item => item.id === id)!)
    expect(equipped.every(item => item.level === 100)).toBe(true)
    expect(parseGearInventory(inventory)).toEqual(inventory)
    const raw = calculateEquippedGearEffects(inventory, weapons, false)
    expect(raw.stats).toEqual(
      calculateEquippedGearEffects(resolveBuildInventory(entry, copied.gearItems, weapons, 100), weapons, false).stats,
    )
  })

  it.each([
    { id: 9293029, level: 91, baseId: 9243003, roll: 8, expected: 0.08 },
    { id: 9794123, level: 96, baseId: 9743001, roll: 9.8, expected: 0.098 },
    { id: 100931001, level: 100, baseId: 10143001, roll: 11.4, expected: 0.114 },
    { id: 100941001, level: 100, baseId: 10143001, roll: 11.4, expected: 0.114 },
    { id: 105931001, level: 105, baseId: 10643001, roll: 13.4, expected: 0.134 },
    { id: 105941001, level: 105, baseId: 10643001, roll: 13.4, expected: 0.134 },
    { id: 110931001, level: 110, baseId: 11143001, roll: 15.4, expected: 0.154 },
    { id: 110941001, level: 110, baseId: 11143001, roll: 15.4, expected: 0.154 },
    { id: 11693122, level: 115, baseId: 11643001, roll: 17.7, expected: 0.177 },
    { id: 11694122, level: 115, baseId: 11643001, roll: 17.7, expected: 0.177 },
  ])("imports combined Mystic affix $id at tier $level", ({ id, level, baseId, roll, expected }) => {
    const imported = parseOfficialGearExport(
      {
        wearEquipsDetailed: {
          3: {
            exVo: {
              level,
              rarity: "Gold",
              baseAffixes: [
                [baseId, 3444],
                [id, roll],
              ],
            },
          },
        },
      },
      weapons,
    )
    expect(imported.warnings).toEqual([])
    expect(imported.exportValue.gearItems[0].additionalAffixes).toEqual([{ key: "allMysticDmgBoost", value: expected }])
  })

  it("recognizes and imports tier-100 items without changing their rolls", () => {
    expect(
      inferGearLevelAndRarity("hengBlade", "Gear Tier 100 Min Physical Attack 75 Max Physical Attack 175"),
    ).toEqual({ level: 100, rarity: "Gold" })
    const row = (key: string, value: number) => ({
      equipmentDetails: [
        Object.keys(affixMap).find(id => affixMap[id as keyof typeof affixMap] === key),
        value,
        5,
        0,
        true,
      ],
    })
    const imported = parseOfficialGearExport(
      {
        source: "wwm-dashboard",
        wearEquipsDetailed: {
          1: {
            exVo: {
              gearTier: 100,
              baseAttrs: { MIN_W_ATK: 75, MAX_W_ATK: 175 },
              baseAffixes: [
                row("minPhys", 90.6),
                row("minPhys", 90.6),
                row("agility", 57.4),
                row("hengBladeDmgBoost", 7.4),
                row("maxVoidAttack", 51.4),
                row("physicalPenetration", 12.8),
              ],
            },
          },
        },
      },
      weapons,
    )
    expect(imported.warnings).toEqual([])
    expect(imported.exportValue.gearItems[0].level).toBe(100)
    expect(imported.exportValue.gearItems[0].baseAffix.value).toBe(90.6)
    expect(imported.exportValue.gearItems[0].attunement!.value).toBe(12.8)
  })
})
