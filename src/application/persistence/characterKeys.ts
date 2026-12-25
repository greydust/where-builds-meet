import {
  activeBuildByPathStorageKey,
  activeBuildStorageKey,
  activeRotationByPathStorageKey,
  activeRotationStorageKey,
  arsenalStorageKey,
  attunementOverrideStorageKey,
  attunementStorageKey,
  bowRingSetStorageKey,
  buildListStorageKey,
  buildSetupOverrideStorageKey,
  characterProfileStorageKey,
  characterStatsStorageKey,
  customPercentileStorageKey,
  divinecraftStorageKey,
  enduranceFoodStorageKey,
  foodStorageKey,
  gearSetStorageKey,
  legacyAttunementStorageKey,
  legacyCharacterStatsStorageKey,
  legacyGearStorageKey,
  legacyInnerWayStorageKey,
  rotationListStorageKey,
  rotationStorageKey,
  scriptStorageKey,
  skillStorageKey,
  statOverrideStorageKey,
} from "./keys"

export const characterRosterStorageKey = "wwm-characters-v1"
export const activeCharacterStorageKey = "wwm-active-character-v1"
export const legacyGearPlannerStorageKey = "wwm-gear-planner-v1"
export const gearPlannerStorageKey = "wwm-gear-planner-v2"
export const setupMigrationStorageKey = "wwm-character-setup-migrated-v1"
export const defaultCharacterId = "default"

export const characterBackupKeys = new Set([
  buildListStorageKey,
  rotationListStorageKey,
  characterProfileStorageKey,
  activeBuildByPathStorageKey,
  activeRotationByPathStorageKey,
  buildSetupOverrideStorageKey,
  attunementOverrideStorageKey,
  statOverrideStorageKey,
  skillStorageKey,
  customPercentileStorageKey,
])

export const legacyCharacterKeys = [
  activeBuildStorageKey,
  activeRotationStorageKey,
  arsenalStorageKey,
  attunementStorageKey,
  bowRingSetStorageKey,
  characterStatsStorageKey,
  gearSetStorageKey,
  legacyAttunementStorageKey,
  legacyCharacterStatsStorageKey,
  legacyGearStorageKey,
  legacyInnerWayStorageKey,
  rotationStorageKey,
]

/**
 * Setup selections are stored per character, like the backup keys, but are deliberately not part
 * of `characterBackupKeys`: they stay device-local session state and do not travel in cloud or
 * character backups. The default character keeps the plain legacy keys.
 */
export const characterSetupStorageKeys = [
  enduranceFoodStorageKey,
  foodStorageKey,
  scriptStorageKey,
  divinecraftStorageKey,
]

const scopedKeys = new Set([
  ...characterBackupKeys,
  ...legacyCharacterKeys,
  ...characterSetupStorageKeys,
  legacyGearPlannerStorageKey,
  gearPlannerStorageKey,
])

export function characterStorageKey(key: string, characterId: string) {
  if (characterId === defaultCharacterId || !scopedKeys.has(key)) return key
  return `wwm-character/${encodeURIComponent(characterId)}/${key}`
}
