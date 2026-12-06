import spearSkills from "@gamedata/skill/heavenquaker-spear.json"
import { expect, it } from "vitest"

import { allSkillDefinitions } from "@/application/gameData/skills"
import { emptyAttunementStats } from "@/calculations/attunementStats"
import { calculateDamageBreakdown, type DamageContext } from "@/calculations/damage"
import { calculateDerivedStats } from "@/calculations/effectiveStats"
import { buildRotationTimeline } from "@/calculations/rotationTimeline"
import { emptyStats } from "@/data/statDefinitions"

it.each([
  ["SweepAllWaterDrop", 0.8, "WaterDrop"],
  ["SweepAllSpringSurge", 1, "SpringSurge"],
  ["SweepAllRiverFlow", 1.2, "RiverFlow"],
] as const)(
  "%s has two hits on full cast and retains 40%% of its damage on the first-hit cancel",
  (id, stanceMultiplier, buff) => {
    const stats = { ...emptyStats, minPhys: 1000, maxPhys: 1000, minBellstrike: 500, maxBellstrike: 500, precision: 1 }
    const context: DamageContext = {
      stats,
      derivedStats: calculateDerivedStats(stats, 0),
      attunement: emptyAttunementStats,
      skillTags: spearSkills[id].tags,
      weapons: ["heavenquakerSpear"],
      buffs: [],
      effects: [],
      isDot: false,
      enemy: {
        name: "Probe",
        level: 96,
        defense: 0,
        physicalResistance: 0,
        bellstrikeResistance: 0,
        stonesplitResistance: 0,
        silkbindResistance: 0,
        bamboocutResistance: 0,
        judgementResistance: 0,
      },
    }
    const baseline = spearSkills.SoberSorrow.action
      .filter(action => action.type === "damage")
      .reduce((sum, action) => sum + calculateDamageBreakdown(action, context).total, 0)
    const cast = (interruptAt?: string) =>
      buildRotationTimeline({
        rotation: {
          name: "Sweep All timings",
          ping: 0,
          steps: [{ type: "skill", skill: "SweepAllFull", interruptAt }],
        },
        skills: allSkillDefinitions,
        dots: {},
        effectDefinitions: {},
        eventDefinitions: {},
        initialBuffs: [{ name: buff }],
        weapons: ["heavenquakerSpear"],
        setupEffects: [],
        innerWayConditions: [],
        innerWayRules: [],
      }).find(row => row.kind === "rotation")!
    const check = (cutoff: string | undefined, duration: number, hitCount: number, fraction: number) => {
      const row = cast(cutoff)
      const hits = row.actions.filter(action => action.type === "damage")
      const damage = hits.reduce((sum, action) => sum + calculateDamageBreakdown(action, context).total, 0)
      expect(row.effectiveCastTime).toBeCloseTo(duration, 10)
      expect(hits).toHaveLength(hitCount)
      expect(damage / baseline).toBeCloseTo(stanceMultiplier * fraction, 10)
    }
    check("SweepAllFirstHit", 0.304, 1, 0.4)
    check("SweepAllSecondHit", 0.9685594372727272, 2, 1)
    check(undefined, 1.7036363636363636, 2, 1)
  },
)
