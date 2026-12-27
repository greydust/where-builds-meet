import bamboocutDraughtBuffs from "@gamedata/buff/bamboocut-draught.json"
import bamboocutDustBuffs from "@gamedata/buff/bamboocut-dust.json"
import bamboocutKiteBuffs from "@gamedata/buff/bamboocut-kite.json"
import bamboocutWindBuffs from "@gamedata/buff/bamboocut-wind.json"
import boltBuffs from "@gamedata/buff/bellstrike-bolt.json"
import bellstrikeSplendorBuffs from "@gamedata/buff/bellstrike-splendor.json"
import bellstrikeUmbraBuffs from "@gamedata/buff/bellstrike-umbra.json"
import generalBuffs from "@gamedata/buff/general.json"
import mechanismBuffs from "@gamedata/buff/mechanism.json"
import mysticBuffs from "@gamedata/buff/mystic.json"
import silkbindDelugeBuffs from "@gamedata/buff/silkbind-deluge.json"
import jadeBuffs from "@gamedata/buff/silkbind-jade.json"
import wingBuffs from "@gamedata/buff/silkbind-wings.json"
import ascentBuffs from "@gamedata/buff/stonesplit-ascent.json"
import stonesplitMightBuffs from "@gamedata/buff/stonesplit-might.json"
import stonesplitStrengthBuffs from "@gamedata/buff/stonesplit-strength.json"
import bamboocutDraughtDebuffs from "@gamedata/debuff/bamboocut-draught.json"
import bamboocutDustDebuffs from "@gamedata/debuff/bamboocut-dust.json"
import bamboocutKiteDebuffs from "@gamedata/debuff/bamboocut-kite.json"
import bamboocutWindDebuffs from "@gamedata/debuff/bamboocut-wind.json"
import boltDebuffs from "@gamedata/debuff/bellstrike-bolt.json"
import bellstrikeSplendorDebuffs from "@gamedata/debuff/bellstrike-splendor.json"
import bellstrikeUmbraDebuffs from "@gamedata/debuff/bellstrike-umbra.json"
import generalDebuffs from "@gamedata/debuff/general.json"
import innerWayDebuffs from "@gamedata/debuff/innerway.json"
import mechanismDebuffs from "@gamedata/debuff/mechanism.json"
import mysticDebuffs from "@gamedata/debuff/mystic.json"
import jadeDebuffs from "@gamedata/debuff/silkbind-jade.json"
import wingDebuffs from "@gamedata/debuff/silkbind-wings.json"
import ascentDebuffs from "@gamedata/debuff/stonesplit-ascent.json"
import stonesplitMightDebuffs from "@gamedata/debuff/stonesplit-might.json"
import stonesplitStrengthDebuffs from "@gamedata/debuff/stonesplit-strength.json"
import umbraDots from "@gamedata/dot/bellstrike-umbra.json"
import divinecraftDots from "@gamedata/dot/divinecraft.json"
import innerWayDots from "@gamedata/dot/innerway.json"
import mysticDots from "@gamedata/dot/mystic.json"
import boshanQuyueSpearSkills from "@gamedata/skill/boshan-quyue-spear.json"
import cangJiangHuMiaoSkills from "@gamedata/skill/cang-jiang-hu-miao.json"
import everspringSkills from "@gamedata/skill/everspring-umbrella.json"
import generalSkills from "@gamedata/skill/general.json"
import heavenquakerSkills from "@gamedata/skill/heavenquaker-spear.json"
import heavenwillSkills from "@gamedata/skill/heavenwill-gauntlets.json"
import infernalSkills from "@gamedata/skill/infernal-twinblades.json"
import inkwellSkills from "@gamedata/skill/inkwell-fan.json"
import jiuQuLongJianSkills from "@gamedata/skill/jiu-qu-long-jian.json"
import jueyuXuanfengSpearSkills from "@gamedata/skill/jueyu-xuanfeng-spear.json"
import mechanismSkills from "@gamedata/skill/mechanism.json"
import mortalSkills from "@gamedata/skill/mortal-rope-dart.json"
import drumSkills from "@gamedata/skill/museflow-waist-drum.json"
import mysticSkills from "@gamedata/skill/mystic.json"
import namelessSpearSkills from "@gamedata/skill/nameless-spear.json"
import namelessSwordSkills from "@gamedata/skill/nameless-sword.json"
import panaceaSkills from "@gamedata/skill/panacea-fan.json"
import phalanxbaneSkills from "@gamedata/skill/phalanxbane-blade.json"
import rivenSkills from "@gamedata/skill/riven-twinblades.json"
import skygraspSkills from "@gamedata/skill/skygrasp-rope-dart.json"
import skystrikeSkills from "@gamedata/skill/skystrike-gauntlets.json"
import snowpartingSkills from "@gamedata/skill/snowparting-blade.json"
import soulshadeSkills from "@gamedata/skill/soulshade-umbrella.json"
import stormbreakerSkills from "@gamedata/skill/stormbreaker-spear.json"
import strategicSwordSkills from "@gamedata/skill/strategic-sword.json"
import thundercrySkills from "@gamedata/skill/thundercry-blade.json"
import unfetteredSkills from "@gamedata/skill/unfettered-rope-dart.json"
import vernalSkills from "@gamedata/skill/vernal-umbrella.json"
import wingFanSkills from "@gamedata/skill/willowbend-fan.json"

import { isCN } from "@/application/server"
import type { EffectDefinition, SkillRecord, TrackedEffect } from "@/calculations/rotationTimeline"
import type { EditorCategory, SkillCategory, SkillMap } from "@/skillOverrides"
import type { WeaponId } from "@/types"

export const defaultSkillMaps: Record<SkillCategory, SkillMap> = {
  JueyuXuanfengSpear: jueyuXuanfengSpearSkills as SkillMap,
  BoshanQuyueSpear: boshanQuyueSpearSkills as SkillMap,
  CangJiangHuMiao: cangJiangHuMiaoSkills as SkillMap,
  JiuQuLongJian: jiuQuLongJianSkills as SkillMap,
  Skystrike: skystrikeSkills as SkillMap,
  Riven: rivenSkills as SkillMap,
  VernalUmbrella: vernalSkills as SkillMap,
  InkwellFan: inkwellSkills as SkillMap,
  MuseflowWaistDrum: drumSkills as SkillMap,
  WillowbendFan: wingFanSkills as SkillMap,
  Snowparting: snowpartingSkills as SkillMap,
  Phalanxbane: phalanxbaneSkills as SkillMap,
  Thundercry: thundercrySkills as SkillMap,
  Stormbreaker: stormbreakerSkills as SkillMap,
  Heavenwill: heavenwillSkills as SkillMap,
  Skygrasp: skygraspSkills as SkillMap,
  Panacea: panaceaSkills as SkillMap,
  Soulshade: soulshadeSkills as SkillMap,
  Infernal: infernalSkills as SkillMap,
  Mortal: mortalSkills as SkillMap,
  Everspring: everspringSkills as SkillMap,
  Unfettered: unfetteredSkills as SkillMap,
  NamelessSword: namelessSwordSkills as SkillMap,
  NamelessSpear: namelessSpearSkills as SkillMap,
  StrategicSword: strategicSwordSkills as SkillMap,
  HeavenQuakerSpear: heavenquakerSkills as SkillMap,
  Mystic: mysticSkills as SkillMap,
  General: generalSkills as SkillMap,
  Mechanism: mechanismSkills as SkillMap,
}
export const buffDefinitions = {
  ...boltBuffs,
  ...jadeBuffs,
  ...wingBuffs,
  ...bellstrikeSplendorBuffs,
  ...bamboocutDustBuffs,
  ...mysticBuffs,
  ...generalBuffs,
  ...stonesplitStrengthBuffs,
  ...stonesplitMightBuffs,
  ...ascentBuffs,
  ...bamboocutWindBuffs,
  ...bamboocutDraughtBuffs,
  ...bamboocutKiteBuffs,
  ...silkbindDelugeBuffs,
  ...bellstrikeUmbraBuffs,
  ...mechanismBuffs,
} as Record<string, EffectDefinition>
export const debuffDefinitions = {
  ...boltDebuffs,
  ...mechanismDebuffs,
  ...jadeDebuffs,
  ...wingDebuffs,
  ...mysticDebuffs,
  ...stonesplitStrengthDebuffs,
  ...stonesplitMightDebuffs,
  ...ascentDebuffs,
  ...bellstrikeSplendorDebuffs,
  ...bellstrikeUmbraDebuffs,
  ...bamboocutDustDebuffs,
  ...bamboocutDraughtDebuffs,
  ...bamboocutWindDebuffs,
  ...bamboocutKiteDebuffs,
  ...innerWayDebuffs,
  ...generalDebuffs,
} as Record<string, EffectDefinition>
export const dotDefinitions = { ...mysticDots, ...innerWayDots, ...divinecraftDots, ...umbraDots } as Record<
  string,
  SkillRecord
>
export const dotEffectIds = new Set(Object.keys(dotDefinitions))
export const effectDefinitions: Record<string, EffectDefinition> = {
  ...buffDefinitions,
  ...debuffDefinitions,
  ...dotDefinitions,
}
export const defaultEditorMaps: Record<EditorCategory, SkillMap> = {
  ...defaultSkillMaps,
  Buff: Object.fromEntries(Object.entries(buffDefinitions).filter(([, definition]) => !definition.global)) as SkillMap,
  Debuff: debuffDefinitions as SkillMap,
  DOT: dotDefinitions,
}
export const skillCategoryByWeapon: Partial<Record<WeaponId, SkillCategory>> = {
  jueyuXuanfengSpear: "JueyuXuanfengSpear",
  boshanQuyueSpear: "BoshanQuyueSpear",
  cangJiangHuMiao: "CangJiangHuMiao",
  jiuQuLongJian: "JiuQuLongJian",
  skystrikeGauntlets: "Skystrike",
  rivenTwinblades: "Riven",
  vernalUmbrella: "VernalUmbrella",
  inkwellFan: "InkwellFan",
  snowparting: "Snowparting",
  phalanxbane: "Phalanxbane",
  thundercry: "Thundercry",
  stormbreaker: "Stormbreaker",
  heavenwill: "Heavenwill",
  museflowWaistDrum: "MuseflowWaistDrum",
  willowbendFan: "WillowbendFan",
  skygrasp: "Skygrasp",
  panaceaFan: "Panacea",
  soulshadeUmbrella: "Soulshade",
  infernalTwinblades: "Infernal",
  mortalRopeDart: "Mortal",
  everspring: "Everspring",
  unfettered: "Unfettered",
  namelessSword: "NamelessSword",
  namelessSpear: "NamelessSpear",
  strategicSword: "StrategicSword",
  heavenquakerSpear: "HeavenQuakerSpear",
}
export const allSkillDefinitions = Object.assign({}, ...Object.values(defaultSkillMaps)) as SkillMap
export const skillDataNamespaceByCategory: Record<SkillCategory, string> = {
  JueyuXuanfengSpear: "jueyuXuanfengSpear",
  BoshanQuyueSpear: "boshanQuyueSpear",
  CangJiangHuMiao: "cangJiangHuMiao",
  JiuQuLongJian: "jiuQuLongJian",
  Skystrike: "skystrikeGauntlets",
  Riven: "rivenTwinblades",
  VernalUmbrella: "vernalUmbrella",
  InkwellFan: "inkwellFan",
  MuseflowWaistDrum: "museflowWaistDrum",
  WillowbendFan: "willowbendFan",
  Snowparting: "snowpartingBlade",
  Phalanxbane: "phalanxbaneBlade",
  Thundercry: "thundercryBlade",
  Stormbreaker: "stormbreakerSpear",
  Heavenwill: "heavenwillGauntlets",
  Skygrasp: "skygraspRopeDart",
  Panacea: "panaceaFan",
  Soulshade: "soulshadeUmbrella",
  Infernal: "infernalTwinblades",
  Mortal: "mortalRopeDart",
  Everspring: "everspringUmbrella",
  Unfettered: "unfetteredRopeDart",
  NamelessSword: "namelessSword",
  NamelessSpear: "namelessSpear",
  StrategicSword: "strategicSword",
  HeavenQuakerSpear: "heavenquakerSpear",
  Mystic: "mystic",
  General: "general",
  Mechanism: "mechanism",
}
export const skillDataNamespaceById = new Map<string, string>(
  (Object.entries(defaultSkillMaps) as Array<[SkillCategory, SkillMap]>).flatMap(([category, definitions]) =>
    Object.keys(definitions).map(id => [id, skillDataNamespaceByCategory[category]]),
  ),
)
export const allSkillIds = (Object.keys(defaultSkillMaps) as SkillCategory[]).flatMap(category =>
  Object.keys(defaultSkillMaps[category]),
)
export const editorSkillIds = Array.from(new Set(allSkillIds))
export const martialArtBySkillId = new Map<string, WeaponId>([
  ...Object.keys(boshanQuyueSpearSkills).map(id => [id, "boshanQuyueSpear"] as const),
  ...Object.keys(cangJiangHuMiaoSkills).map(id => [id, "cangJiangHuMiao"] as const),
  ...Object.keys(jiuQuLongJianSkills).map(id => [id, "jiuQuLongJian"] as const),
  ...Object.keys(jueyuXuanfengSpearSkills).map(id => [id, "jueyuXuanfengSpear"] as const),
  ...Object.keys(skystrikeSkills).map(id => [id, "skystrikeGauntlets"] as const),
  ...Object.keys(rivenSkills).map(id => [id, "rivenTwinblades"] as const),
  ...Object.keys(vernalSkills).map(id => [id, "vernalUmbrella"] as const),
  ...Object.keys(inkwellSkills).map(id => [id, "inkwellFan"] as const),
  ...Object.keys(strategicSwordSkills).map(id => [id, "strategicSword"] as const),
  ...Object.keys(heavenquakerSkills).map(id => [id, "heavenquakerSpear"] as const),
  ...Object.keys(snowpartingSkills).map(id => [id, "snowparting"] as const),
  ...Object.keys(phalanxbaneSkills).map(id => [id, "phalanxbane"] as const),
  ...Object.keys(thundercrySkills).map(id => [id, "thundercry"] as const),
  ...Object.keys(stormbreakerSkills).map(id => [id, "stormbreaker"] as const),
  ...Object.keys(heavenwillSkills).map(id => [id, "heavenwill"] as const),
  ...Object.keys(skygraspSkills).map(id => [id, "skygrasp"] as const),
  ...Object.keys(everspringSkills).map(id => [id, "everspring"] as const),
  ...Object.keys(unfetteredSkills).map(id => [id, "unfettered"] as const),
  ...Object.keys(panaceaSkills).map(id => [id, "panaceaFan"] as const),
  ...Object.keys(soulshadeSkills).map(id => [id, "soulshadeUmbrella"] as const),
])
export const rotationActionOptionIds = ["__event:Delay", "__event:MartialArt", "UseMedicine"]
export const rotationEventOptionIds = [
  "__event:Controlled",
  ...(isCN ? ["__event:SelfControlled", "__event:Staggered"] : []),
  "__event:ShieldBroken",
  "__event:BossGeneralDamageBoost",
  "__event:BattleEnd",
  "__event:Move",
  "__event:SelfHP",
  "__event:TakeDamage",
  "__event:Hellfire",
  "__event:Blossoms",
  "__event:Dew",
  "__event:HP",
  "__event:Qi",
  "__event:Buff",
  "__event:Debuff",
]
export const expectedOutcomeBuffPlateDefinitions = [
  { name: "RestoringBlossomNurturing", maxStack: 6 },
  { name: "RestoringBlossomConcentration", maxStack: 6 },
  { name: "Hawkwing", maxStack: 5 },
  { name: "Concentration", maxStack: 1 },
  { name: "Bloom", maxStack: 1 },
  { name: "Flare", maxStack: 1 },
  { name: "Yield", maxStack: 1 },
  { name: "Frost", maxStack: 1 },
] as const
export const expectedOutcomeBuffPlateNames = new Set<string>(
  expectedOutcomeBuffPlateDefinitions.map(({ name }) => name),
)
export type DisplayedTimelineEffect = TrackedEffect & { hideRemainingTime?: boolean; averageStackOnly?: boolean }
export function withExpectedOutcomeBuffPlates(
  buffs: TrackedEffect[],
  expectedBuffStacks: Record<string, number> | undefined,
): DisplayedTimelineEffect[] {
  return withExpectedStackPlates(buffs, expectedBuffStacks, expectedOutcomeBuffPlateDefinitions)
}
export function withExpectedDebuffPlates(
  debuffs: TrackedEffect[],
  expectedDebuffStacks: Record<string, number> | undefined,
  definitions: Record<string, EffectDefinition> = effectDefinitions,
): DisplayedTimelineEffect[] {
  const plates = Object.keys(expectedDebuffStacks ?? {}).map(name => ({
    name,
    maxStack: definitions[name]?.maxStack ?? 1,
  }))
  return withExpectedStackPlates(debuffs, expectedDebuffStacks, plates)
}
function withExpectedStackPlates(
  effects: TrackedEffect[],
  expectedStacks: Record<string, number> | undefined,
  plates: readonly { name: string; maxStack: number }[],
): DisplayedTimelineEffect[] {
  if (!expectedStacks) return effects
  const names = new Set(plates.map(({ name }) => name))
  return [
    ...effects.filter(effect => !names.has(effect.name)),
    ...plates.flatMap(({ name, maxStack }) => {
      const stack = expectedStacks[name]
      return stack !== undefined && stack > 0
        ? [{ name, stack, maxStack, hideRemainingTime: true, averageStackOnly: true }]
        : []
    }),
  ]
}
export const globalEffectDefinitions = Object.values(effectDefinitions).filter(definition => definition.global)
export const manualBuffDefinitions = Object.fromEntries(
  Object.entries(defaultEditorMaps.Buff).filter(([id]) => id !== "BossGeneralDamageBoost"),
) as Record<string, { name?: string }>
export const manualGeneralDebuffs = Object.fromEntries(
  Object.entries(generalDebuffs).filter(([id]) => id !== "Exhausted"),
)
export const manualDebuffDefinitions = {
  ...mysticDebuffs,
  ...stonesplitStrengthDebuffs,
  ...stonesplitMightDebuffs,
  ...ascentDebuffs,
  ...bellstrikeSplendorDebuffs,
  ...bellstrikeUmbraDebuffs,
  ...bamboocutDustDebuffs,
  ...bamboocutDraughtDebuffs,
  ...bamboocutWindDebuffs,
  ...bamboocutKiteDebuffs,
  ...innerWayDebuffs,
  ...manualGeneralDebuffs,
} as Record<string, { name?: string }>
