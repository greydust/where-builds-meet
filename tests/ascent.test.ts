// @vitest-environment jsdom
import { expect, it } from "vitest"

import { innerWayConditionsFor, innerWayEffectRulesFor, setupConditionsFor } from "@/application/characterComposition"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { defaultSkillMaps, effectDefinitions } from "@/application/gameData/skills"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { martialArtEffectsForRank } from "@/data/martialArtTalents"
import { emptyStats } from "@/data/statDefinitions"
import { normalizeStoredWeaponIds, weaponIds } from "@/types"

const weapons = typedPathDefinitions.stonesplitAscent.lockedWeapons!
function calculate(sequence: string[], dragon = 0, rank = 19) {
  const innerWays = typedPathDefinitions.stonesplitAscent.curatedInnerWays
    .slice(0, 4)
    .map(innerWay => ({ innerWay, tier: "T6" }))
  const setupEffects = martialArtEffectsForRank(martialArtDefinitions, weapons, rank)
  const stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000, precision: 1, maxEndurance: 100 }
  return calculateRotationBaseline(
    {
      timeline: {
        rotation: {
          name: "Ascent",
          steps: sequence.map(skill => ({ type: "skill" as const, skill: "Ascent" + skill })),
        },
        skills: { ...defaultSkillMaps.CangJiangHuMiao, ...defaultSkillMaps.JiuQuLongJian },
        effectDefinitions,
        dots: {},
        eventDefinitions: {},
        weapons,
        setupEffects,
        innerWayConditions: [...innerWayConditionsFor(innerWays, undefined), ...setupConditionsFor(setupEffects)],
        innerWayRules: innerWayEffectRulesFor(innerWays, 19),
        initialResources: { DragonMight: dragon, Endurance: 100 },
        resourceMaximums: { DragonMight: 100, Endurance: 100 },
        martialArtState: Object.fromEntries(weapons.map(w => [w, { weapon: martialArtDefinitions[w].weapon }])),
      },
      startAnchor: { rowId: "rotation-0" },
      stats,
      derivedStats: calculateDerivedStats(stats, 0),
      attunement: emptyAttunementStats,
      weapons,
      enemy: {
        name: "Dummy",
        level: 1,
        defense: 0,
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
}
function simulate(sequence: string[], dragon = 0) {
  return calculate(sequence, dragon).timeline.filter(row => row.kind === "rotation")
}
it("expands pre-Ascent universal lists and leaves individual weapon pairs alone", () => {
  expect(normalizeStoredWeaponIds(weaponIds.filter(id => !weapons.includes(id)))).toEqual([...weaponIds])
  expect(normalizeStoredWeaponIds(weapons)).toEqual(weapons)
})
it("spends full Dragon Might on the next charge and resolves only one set of enhanced hits", () => {
  const rows = simulate(["LuanYun", "LianShan", "ZheLong", "LiuHuo"], 50)
  expect(rows[1].resources.DragonMight).toBe(100)
  expect(rows[2].resources.DragonMight).toBe(0)
  expect(rows[2].buffs.has("ShangQingXiao")).toBe(true)
  expect(rows[2].buffs.has("FuZe")).toBe(true)
  expect(rows[3].buffs.has("PoChongJi")).toBe(true)
  expect(rows[3].buffs.has("ChengYun")).toBe(true)
  expect(
    rows[1].actions.filter((a, i) => a.type === "damage" && rows[1].actionStates[i]?.combatOrder !== undefined),
  ).toHaveLength(4)
})
it("applies Mist on contact and pays the staff special cost", () => {
  const rows = simulate(["MoJian", "QianShan", "YaoLing"])
  expect(rows[1].debuffs.has("MiJin")).toBe(true)
  expect(rows[2].resources.Endurance).toBe(50)
  expect(
    rows[1].actions.filter((a, i) => a.type === "damage" && rows[1].actionStates[i]?.combatOrder !== undefined),
  ).toHaveLength(7)
})

it("settles the enhanced four-hit charge once, with more damage than the ordinary charge", () => {
  const damage = (amount: number) => {
    const result = calculate(["LianShan"], amount)
    const row = result.timeline.find(r => r.kind === "rotation")!
    const hits = row.actions
      .map((_, index) => result.actionBreakdowns[row.id + ":" + index]?.total ?? 0)
      .filter(n => n > 0)
    expect(hits.length).toBe(4)
    return hits.reduce((sum, n) => sum + n, 0)
  }
  expect(damage(100)).toBeGreaterThan(damage(0))
})
