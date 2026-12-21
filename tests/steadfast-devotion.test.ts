import buffs from "@gamedata/buff/stonesplit-strength.json"
import steadfast from "@gamedata/innerway/steadfast-devotion.json"
import mo from "@gamedata/skill/phalanxbane-blade.json"
import heng from "@gamedata/skill/snowparting-blade.json"
import { expect, it } from "vitest"

import { requirementsPass } from "@/calculations/rotationTimeline"
import { effectState } from "@/calculations/trackedEffectState"

function bonuses(tags: string[], exhausted: boolean, mountainSplitter: boolean) {
  const self = effectState(mountainSplitter ? [{ name: "MountainSplitter" }] : [])
  const target = effectState(exhausted ? [{ name: "Exhausted" }] : [])
  const rules = [
    ...steadfast.effect.SteadfastDevotionT6.effect,
    ...(mountainSplitter ? buffs.MountainSplitter.effect : []),
  ]
  const active = rules.filter(rule => requirementsPass(rule.requirement, self, target, tags, new Set()))
  return {
    criticalDamage: active.reduce((sum, rule) => sum + rule.effect.critDmgBonus, 0),
    conditionalCrit: active.some(rule => rule.effect.SteadfastGuaranteedCrit),
  }
}

const none = { criticalDamage: 0, conditionalCrit: false }
const boosted = { criticalDamage: 0.1, conditionalCrit: true }

it.each([
  mo.AnxiSoldierBurningHeart2,
  mo.AnxiSoldierBurningHeart3,
  mo.AnxiSoldierTotalAnnihilation,
  heng.AnxiSoldierSnowbreakSpring,
  heng.AnxiSoldierSnowbreakSpringEnhanced,
  heng.AnxiSoldierGeneralsBaneStab,
])("$name requires Mountain Splitter for Steadfast bonuses", ({ tags }) => {
  expect(bonuses(tags, true, false)).toEqual(none)
  expect(bonuses(tags, false, true)).toEqual(boosted)
  expect(bonuses(tags, true, true)).toEqual(boosted)
})

it("grants Burning Heart the exhaustion fallback without stacking it with Mountain Splitter", () => {
  const { tags } = mo.PhalanxbaneHeavyFastSlam2
  expect(bonuses(tags, false, false)).toEqual(none)
  expect(bonuses(tags, true, false)).toEqual(boosted)
  expect(bonuses(tags, false, true)).toEqual(boosted)
  expect(bonuses(tags, true, true)).toEqual(boosted)
})
