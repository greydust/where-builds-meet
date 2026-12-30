import bossData from "@gamedata/boss.json"
import cnBossData from "@gamedata/cn/boss.json"

import { isCN } from "@/application/server"

export const DEFAULT_TARGET_HP_RATIO = 0.99

export const DEFAULT_ROTATION_EVENT_LIMIT = 6000

export const DEFAULT_PING_MS = 40

export function normalizePing(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined
}

export function resolvePing(override: unknown, setting: unknown = DEFAULT_PING_MS): number {
  return normalizePing(override) ?? normalizePing(setting) ?? DEFAULT_PING_MS
}

export function normalizeEnemyCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1
}

export const TARGET_CATEGORIES = ["Dummy", "Boss", "Player"] as const
export type TargetCategory = (typeof TARGET_CATEGORIES)[number]

export const TARGET_TYPES = [
  "Dummy",
  "DummyAttack",
  "SwordTrialDummy",
  "HerosRealmDummy",
  "Player",
  "Boss",
  "RosyFaced",
  "YeluAbuli",
  "Wayfarer",
  "Peng",
  "GuoXin",
  "MoongazingMaiden",
] as const
export type TargetType = (typeof TARGET_TYPES)[number]
export const DEFAULT_TARGET_TYPE: TargetType = "Dummy"

/**
 * One entry of a practice target's attack pattern: the first generated hit lands
 * `firstDelay` seconds after battle start, then `interval` seconds apart, with
 * `count` simultaneous hits dealing `damage` each. An empty pattern never attacks.
 */
export type TargetAttackPattern = {
  sourceSkillId: number
  range: number
  firstDelay: number
  interval: number
  count: number
  damage: number
}
export type BossDefinition = {
  id: TargetType
  name: string
  type: TargetCategory
  hitboxRadius?: number
  attackPattern: TargetAttackPattern[]
  maxHP?: number
  qi?: {
    initial: number
    max: number
    hpDamageCoefficient: number
    additionalDamageCoefficient: number
    defense: number
    recoveryImmunity: number
  }
}
export const bossDefinitions: BossDefinition[] = (isCN ? cnBossData : bossData) as BossDefinition[]
export const bossDefinitionById = new Map(bossDefinitions.map(definition => [definition.id, definition]))

/** Resolves a rotation's practice target. The legacy `dummyAttack` flag is its former two-value form. */
export function resolveTargetType(source: { targetType?: unknown; dummyAttack?: unknown }): TargetType {
  const stored = source.targetType
  if (typeof stored === "string" && bossDefinitionById.has(stored as TargetType)) return stored as TargetType
  return source.dummyAttack === true ? "DummyAttack" : DEFAULT_TARGET_TYPE
}

/** The selected practice target's record, or the inert default when the stored ID is unknown. */
export function bossDefinitionFor(type: TargetType): BossDefinition {
  return bossDefinitionById.get(type) ?? bossDefinitionById.get(DEFAULT_TARGET_TYPE)!
}

type RotationTarget = {
  targetType?: TargetType
  targetHP?: number
  targetAutoAttack?: boolean
  automaticQiDamage?: boolean
}

export const targetProfiles = bossDefinitions.filter(
  ({ id }) => id !== "Dummy" && id !== "DummyAttack" && id !== "Boss",
)

export function resolveTargetCategory(rotation: RotationTarget): TargetCategory {
  return bossDefinitionFor(resolveTargetType(rotation)).type
}

export function targetAutoAttackEnabled(rotation: RotationTarget) {
  return rotation.targetAutoAttack ?? resolveTargetType(rotation) === "DummyAttack"
}

export function targetAttackPatterns(rotation: RotationTarget): TargetAttackPattern[] {
  return resolveTargetCategory(rotation) === "Dummy" && targetAutoAttackEnabled(rotation)
    ? bossDefinitionFor("DummyAttack").attackPattern
    : []
}

export function resolveTargetMaxHP(rotation: RotationTarget) {
  return rotation.targetHP ?? bossDefinitionFor(resolveTargetType(rotation)).maxHP
}

export function targetRatioAfterDamage(ratio: number, damage: number, maximum: number) {
  return Math.max(0, ratio - damage / maximum)
}

export function clampCombatHP(value: number, maximum: number) {
  return Math.min(maximum, Math.max(0, value))
}

export function hpAfterCost(current: number, cost: number) {
  return current * Math.max(0, 1 - cost)
}

export function automaticQiProfile(rotation: RotationTarget) {
  return rotation.automaticQiDamage && resolveTargetMaxHP(rotation)
    ? bossDefinitionFor(resolveTargetType(rotation)).qi
    : undefined
}
