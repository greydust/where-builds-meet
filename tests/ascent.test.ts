// @vitest-environment jsdom
import { expect, it } from "vitest"

import {
  innerWayConditionsFor,
  innerWayEffectRulesFor,
  setupConditionsFor,
  setEffectsFor,
  settingsForPath,
} from "@/application/characterComposition"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { defaultSettings, typedWeaponSetDefinitions } from "@/application/gameData/setup"
import { defaultSkillMaps, effectDefinitions } from "@/application/gameData/skills"
import { emptyAttunementStats, matchingAttunementEntries } from "@/calculations/attunementStats"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { calculateStatsWithEffects } from "@/calculations/statEffects"
import { martialArtEffectsForRank } from "@/data/martialArtTalents"
import { emptyStats } from "@/data/statDefinitions"
import { availableSetEntriesForTags, weaponSetDefinitions } from "@/gear"
import { normalizeStoredWeaponIds, weaponIds } from "@/types"

const weapons = typedPathDefinitions.stonesplitAscent.lockedWeapons!
function calculate(
  sequence: string[],
  dragon = 0,
  rank = 19,
  pieces: 0 | 2 | 4 = 0,
  targetType: "Dummy" | "Boss" | "Player" = "Dummy",
) {
  const innerWays = typedPathDefinitions.stonesplitAscent.curatedInnerWays
    .slice(0, pieces ? 0 : 4)
    .map(innerWay => ({ innerWay, tier: "T6" }))
  const setupEffects = [...martialArtEffectsForRank(martialArtDefinitions, weapons, rank), ...liuHuoEffects(pieces)]
  const stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000, precision: 1, maxEndurance: 100 }
  return calculateRotationBaseline(
    {
      timeline: {
        rotation: {
          name: "Ascent",
          targetType,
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
        resourceMaximums: { DragonMight: 100, Endurance: 100, StoredDragonMight: 50, FuJing: 3 },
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

function liuHuoEffects(pieces: 0 | 2 | 4) {
  const settings = settingsForPath({ ...defaultSettings, breakthrough: "19" }, "stonesplitAscent")
  return setEffectsFor({ LiuHuo: pieces }, typedWeaponSetDefinitions, settings, "stonesplitAscent")
}
it("offers only the Ascent weapon pair's two sets and retains maximum attack at four pieces", () => {
  const sets = availableSetEntriesForTags(
    weaponSetDefinitions,
    ["CangJiangHuMiao", "JiuQuLongJian"],
    "StonesplitAscent",
  )
  expect(sets.map(([id]) => id).sort()).toEqual(["Etherwrath", "LiuHuo"])
  for (const pieces of [2, 4] as const)
    expect(calculateStatsWithEffects(emptyStats, liuHuoEffects(pieces), 0).rawStats.maxPhys).toBeCloseTo(90.6)
})
it("builds LiuHuo independently of Inner Ways on alternating charges only", () => {
  const sequence = ["MoJian", "QingZhou", "ChiBo", "YuDang", "YuDang", "QingZhou", "ChiBo"]
  const rows = calculate(sequence, 0, 19, 4).timeline.filter(row => row.kind === "rotation")
  expect(rows.map(row => row.buffs.get("LiuHuo")?.stack ?? 0)).toEqual([0, 0, 0, 0, 1, 1, 2])
  expect(calculate(sequence, 0, 19, 2).timeline.some(row => row.buffs.has("LiuHuo"))).toBe(false)
})
it("boosts charged and derived HP damage without boosting ordinary hits", () => {
  const damage = (skills: string[], pieces: 2 | 4) => calculate(skills, 0, 19, pieces).metrics.totalDamage
  for (const skills of [["QingZhou"], ["QingZhou", "ChiBo"]])
    expect(damage(skills, 4)).toBeGreaterThan(damage(skills, 2))
  expect(damage(["MoJian"], 4)).toBe(damage(["MoJian"], 2))
})

it("shares charged attunement across Ascent weapons and isolates their Martial Art and Special hits", () => {
  const skills = { ...defaultSkillMaps.CangJiangHuMiao, ...defaultSkillMaps.JiuQuLongJian }
  const matches = (id: keyof typeof skills) =>
    matchingAttunementEntries(emptyAttunementStats, skills[id].tags ?? [])
      .filter(entry => entry.stat?.attunementDMGBonus)
      .map(entry => entry.key)
  expect(matches("AscentLianShan")).toEqual(["ascentChargedBoost"])
  expect(matches("AscentCangMing")).toEqual(["ascentChargedBoost"])
  expect(matches("AscentZhuXing")).toEqual(["jiuQuLongJianMartialBoost"])
  expect(matches("AscentQianShan")).toEqual(["jiuQuLongJianSpecialBoost"])
  expect(matches("AscentLinLiu")).toEqual(["cangJiangHuMiaoMartialBoost"])
  expect(matches("AscentMoJian")).toEqual(["cangJiangHuMiaoSpecialBoost"])
  expect(matches("AscentLiuHuo")).not.toContain("ascentChargedBoost")
})

it("applies the staff talent cooldown to dummy and boss casts without requiring an Inner Way", () => {
  for (const target of ["Dummy", "Boss", "Player"] as const) {
    const casts = calculate(["JianShan", "JianShan"], 0, 19, 2, target).timeline.filter(
      row => row.step.skill === "AscentJianShan",
    )
    expect(casts[1].startTime - casts[0].startTime).toBeCloseTo(target === "Player" ? 15 : 9)
  }
})

it("returns only the excess of a normal staff follow-up after the enhanced window ends", () => {
  for (const initial of [50, 75, 100]) {
    const rows = simulate(["LuanYun", "ZheLong", "LianShan", "ZheLong", "LianShan", "ZheLong", "LianShan"], initial)
    expect(rows[2].resources.DragonMight).toBe(0)
    expect(rows[2].resources.StoredDragonMight).toBe(initial - 50)
    expect(rows.at(-1)?.resources.DragonMight).toBe(initial - 50)
    expect(rows.at(-1)?.resources.StoredDragonMight).toBe(0)
  }
})

it("does not deal finisher damage without three 伏鯨 charges", () => {
  const result = calculate(["CangMing"])
  expect(result.metrics.totalDamage).toBe(0)
})
