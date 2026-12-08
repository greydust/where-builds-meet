import { describe, expect, it } from "vitest"

import { calculateEquippedGearEffects, mergeImportedBuildState, parseGearInventory } from "@/gear"
import { parseOfficialGearExport } from "@/officialGearImport"

describe("official defensive affixes", () => {
  it.each([96, 100])("preserves tier %i defensive rolls through import, storage, and equipped effects", level => {
    const prefix = level === 100 ? 101 : 97
    const parsed = parseOfficialGearExport(
      {
        wearEquipsDetailed: {
          1: {
            exVo: {
              level,
              rarity: "Gold",
              baseAffixes: [
                [Number(`${prefix}11001`), 53],
                [Number(`${prefix}93001`), 40],
                [Number(`${prefix}93003`), 41],
                [Number(`${prefix}93006`), 2500],
                [Number(`${prefix}93009`), 35],
              ],
            },
          },
        },
      },
      ["namelessSword", "snowparting"],
    )
    expect(parsed.warnings).toEqual([])
    const merged = mergeImportedBuildState({ entries: [], activeBuildId: "", gearItems: [] }, parsed.exportValue)
    expect(merged.importedGearCount).toBe(1)
    const inventory = parseGearInventory(
      JSON.parse(JSON.stringify({ items: merged.state.gearItems, equipped: merged.state.entries[0]!.equipped })),
    )
    expect(inventory.items[0]?.additionalAffixes).toEqual([
      { key: "body", value: 40 },
      { key: "defense", value: 41 },
      { key: "maxHp", value: 2500 },
      { key: "physicalDefense", value: 35 },
    ])
    expect(calculateEquippedGearEffects(inventory, ["namelessSword", "snowparting"]).stats).toMatchObject({
      body: 40,
      defense: 41,
      maxHp: 2500,
      physicalDefense: 35,
    })
  })

  it("preserves tier 91 elemental initial and defensive rolls from a dashboard export", () => {
    const parsed = parseOfficialGearExport(
      {
        wearEquipsDetailed: {
          10: {
            exVo: {
              level: 91,
              rarity: "Gold",
              baseAffixes: [
                [9231005, 33],
                [9293006, 2200],
              ],
            },
          },
          3: {
            exVo: {
              level: 91,
              rarity: "Gold",
              baseAffixes: [
                [9241001, 2250],
                [9294009, 30],
              ],
            },
          },
        },
      },
      ["namelessSword", "snowparting"],
    )
    expect(parsed.warnings).toEqual([])
    const merged = mergeImportedBuildState({ entries: [], activeBuildId: "", gearItems: [] }, parsed.exportValue)
    expect(merged.importedGearCount).toBe(2)
    expect(merged.state.gearItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          baseAffix: { key: "minStonesplit", value: 33 },
          additionalAffixes: [{ key: "maxHp", value: 2200 }],
        }),
        expect.objectContaining({
          baseAffix: { key: "maxHp", value: 2250 },
          additionalAffixes: [{ key: "physicalDefense", value: 30 }],
        }),
      ]),
    )
  })

  it("imports tier 100 armor attunements with their percentage roll intact", () => {
    const parsed = parseOfficialGearExport(
      {
        wearEquipsDetailed: {
          3: {
            exVo: {
              level: 100,
              rarity: "Gold",
              baseAffixes: [
                [10143001, 3444],
                [10193103, 41],
                [290202, 7],
              ],
            },
          },
        },
      },
      ["thundercry", "stormbreaker"],
    )
    expect(parsed.warnings).toEqual([])
    expect(parsed.exportValue.gearItems[0]).toMatchObject({
      level: 100,
      baseAffix: { key: "maxHp", value: 3444 },
      additionalAffixes: [{ key: "defense", value: 41 }],
      attunement: { key: "thundercryChargedBoost", value: 0.07 },
    })
  })

  for (const [slot, id, key, value] of [
    [3, 9743001, "maxHp", 2500],
    [4, 9743002, "physicalDefense", 35],
    [5, 9753006, "body", 40],
    [8, 9753001, "maxHp", 2500],
  ] as const) {
    it(`accepts defensive armor base affix ${id}`, () => {
      const parsed = parseOfficialGearExport(
        {
          wearEquipsDetailed: {
            [slot]: {
              exVo: {
                level: 96,
                rarity: "Gold",
                baseAffixes: [
                  [id, value],
                  [9793103, 41],
                ],
              },
            },
          },
        },
        ["namelessSword", "snowparting"],
      )
      expect(parsed.warnings).toEqual([])
      const merged = mergeImportedBuildState({ entries: [], activeBuildId: "", gearItems: [] }, parsed.exportValue)
      expect(merged.importedGearCount).toBe(1)
      expect(merged.state.gearItems[0]?.baseAffix).toEqual({ key, value })
      expect(merged.state.gearItems[0]?.additionalAffixes).toEqual([{ key: "defense", value: 41 }])
    })
  }
})

describe("official import-only attunements", () => {
  it.each([
    { slot: 10, baseId: 9733001, affixId: 280702, key: "physicalResistance", value: 10 },
    { slot: 10, baseId: 9733001, affixId: 283100, key: "pvpAttunement232300", value: 0 },
    { slot: 11, baseId: 9733002, affixId: 232400, key: "pvpAttunement232400", value: 0 },
  ])(
    "preserves affix $affixId on its gear without affecting equipped stats",
    ({ slot, baseId, affixId, key, value }) => {
      const weapons = ["namelessSword", "snowparting"] as const
      const importInventory = (includeAttunement: boolean) => {
        const baseAffixes = [[baseId, 50]]
        if (includeAttunement) baseAffixes.push([affixId, value])
        const parsed = parseOfficialGearExport(
          { wearEquipsDetailed: { [slot]: { exVo: { level: 96, rarity: "Gold", baseAffixes } } } },
          [...weapons],
        )
        expect(parsed.warnings).toEqual([])
        const merged = mergeImportedBuildState({ entries: [], activeBuildId: "", gearItems: [] }, parsed.exportValue)
        expect(merged.importedGearCount).toBe(1)
        return parseGearInventory(
          JSON.parse(JSON.stringify({ items: merged.state.gearItems, equipped: merged.state.entries[0]!.equipped })),
        )
      }

      const inventory = importInventory(true)
      expect(inventory.items[0]?.attunement).toEqual({ key, value })
      expect(calculateEquippedGearEffects(inventory, [...weapons])).toEqual(
        calculateEquippedGearEffects(importInventory(false), [...weapons]),
      )
    },
  )
})

it("removes a CN-only PvP affix while retaining imported and previously saved gear", () => {
  const weapons = ["namelessSword", "snowparting"] as const
  const parsed = parseOfficialGearExport(
    {
      wearEquipsDetailed: {
        1: {
          exVo: {
            level: 96,
            rarity: "Gold",
            baseAffixes: [
              [9713001, 62],
              [320800, 0],
            ],
          },
        },
      },
    },
    [...weapons],
  )
  expect(parsed.warnings.some(warning => warning.includes("320800"))).toBe(true)
  expect(parsed.exportValue.gearItems[0]?.attunement).toBeUndefined()
  const item = parsed.exportValue.gearItems[0]!
  const inventory = parseGearInventory({
    items: [{ ...item, attunement: { key: "pvpAttunement320800", value: 0 } }],
    equipped: { leftWeapon: item.id },
  })
  expect(inventory.items).toEqual([item])
  expect(inventory.equipped.leftWeapon).toBe(item.id)
})
