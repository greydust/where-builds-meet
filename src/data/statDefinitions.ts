import { DIRECT_CRIT_RATE_CAP } from "@/calculations/statCaps"
import type { CharacterStats, StatDefinition } from "@/types"

export const combatStats: StatDefinition[] = [
  { key: "minPhys", label: "Min Physical Attack" },
  { key: "maxPhys", label: "Max Physical Attack" },
  { key: "power", label: "Power" },
  { key: "agility", label: "Agility" },
  { key: "momentum", label: "Momentum" },
  { key: "precision", label: "Precision Rate", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  { key: "crit", label: "Critical Rate", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "directCrit",
    label: "Direct Critical Rate",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
    maximum: DIRECT_CRIT_RATE_CAP,
  },
  { key: "affinity", label: "Affinity Rate", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  { key: "directAffinity", label: "Direct Affinity Rate", unit: "%", showUnitInLabel: false, showUnitInInput: true },
]

export const martialArtsStats: StatDefinition[] = [
  { key: "minBellstrike", label: "Min Bellstrike Attack" },
  { key: "maxBellstrike", label: "Max Bellstrike Attack" },
  { key: "minStonesplit", label: "Min Stonesplit Attack" },
  { key: "maxStonesplit", label: "Max Stonesplit Attack" },
  { key: "minSilkbind", label: "Min Silkbind Attack" },
  { key: "maxSilkbind", label: "Max Silkbind Attack" },
  { key: "minBamboocut", label: "Min Bamboocut Attack" },
  { key: "maxBamboocut", label: "Max Bamboocut Attack" },
  { key: "minVoidAttack", label: "Min Formless Attack" },
  { key: "maxVoidAttack", label: "Max Formless Attack" },
]

export const survivalStats: StatDefinition[] = [
  { key: "body", label: "Body" },
  { key: "defense", label: "Defense" },
  { key: "maxHp", label: "Max HP" },
  { key: "physicalDefense", label: "Physical Defense" },
  {
    key: "physicalDmgReduction",
    label: "Physical DMG Reduction",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "maxEndurance", label: "Max Endurance" },
  { key: "maxVitality", label: "Max Vitality" },
]

export const defenseStats: StatDefinition[] = [
  { key: "bellstrikePenetration", label: "Bellstrike Penetration" },
  { key: "silkbindPenetration", label: "Silkbind Penetration" },
  { key: "stonesplitPenetration", label: "Stonesplit Penetration" },
  { key: "bamboocutPenetration", label: "Bamboocut Penetration" },
  { key: "physDmgBonus", label: "Phys DMG Bonus", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "bellstrikeDmgBonus",
    label: "Bellstrike DMG Bonus",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  {
    key: "stonesplitDmgBonus",
    label: "Stonesplit DMG Bonus",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "silkbindDmgBonus", label: "Silkbind DMG Bonus", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "silkbindHealingBonus",
    label: "Silkbind Healing Bonus",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  {
    key: "criticalHealingBonus",
    label: "Critical Healing Bonus",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "bamboocutDmgBonus", label: "Bamboocut DMG Bonus", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "physicalHealingBonus",
    label: "Physical Healing Bonus",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "allMartialArts", label: "All Martial Arts Boost", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  { key: "vsPlayerDmg", label: "Combat Boost on Players", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  { key: "vsBossDmg", label: "Boss DMG Bonus", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  { key: "moBladeDmgBoost", label: "Mo Blade DMG Boost", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "hengBladeDmgBoost",
    label: "Art of Heng Blade DMG Boost",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "critDmgBonus", label: "Crit DMG Bonus", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "panlongStaffDmgBoost",
    label: "Art of Panlong Staff DMG Boost",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "affinityDmgBonus", label: "Affinity DMG Bonus", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "allMysticDmgBoost",
    label: "All Mystic Skill DMG Boost",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "umbrellaDmgBoost", label: "Art of Umbrella Boost", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "ropeDartDmgBoost",
    label: "Art of Rope Dart DMG Boost",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  {
    key: "gauntletDmgBoost",
    label: "Gauntlets Martial Art DMG Boost",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "spearDmgBoost", label: "Spear DMG Boost", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  { key: "swordDmgBoost", label: "Sword DMG Boost", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "ribbonAndDrumDmgBoost",
    label: "Waist Drum Martial Art DMG Boost",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
  { key: "fanDmgBoost", label: "Art of Fan Boost", unit: "%", showUnitInLabel: false, showUnitInInput: true },
  {
    key: "dualBladesDmgBoost",
    label: "Dual Blades DMG Boost",
    unit: "%",
    showUnitInLabel: false,
    showUnitInInput: true,
  },
]

export const allStatDefinitions = [...combatStats, ...survivalStats, ...martialArtsStats, ...defenseStats]

export const emptyStats = Object.fromEntries(allStatDefinitions.map(({ key }) => [key, 0])) as CharacterStats
emptyStats.effectivePrecisionBonus = 0
emptyStats.effectiveCritBonus = 0
emptyStats.effectiveAffinityBonus = 0
emptyStats.heavensWillRegen = 0
emptyStats.physicalPenetration = 0
emptyStats.formlessPenetration = 0
emptyStats.physicalResistance = 0
