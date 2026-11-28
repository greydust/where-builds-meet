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
  gearSetStorageKey,
  legacyAttunementStorageKey,
  legacyCharacterStatsStorageKey,
  legacyGearStorageKey,
  legacyInnerWayStorageKey,
  rotationListStorageKey,
  rotationStorageKey,
  skillStorageKey,
  statOverrideStorageKey,
} from "./keys"

export const characterRosterStorageKey = "wwm-characters-v1"
export const activeCharacterStorageKey = "wwm-active-character-v1"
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

const scopedKeys = new Set([...characterBackupKeys, ...legacyCharacterKeys])

export function characterStorageKey(key: string, characterId: string) {
  if (characterId === defaultCharacterId || !scopedKeys.has(key)) return key
  return `wwm-character/${encodeURIComponent(characterId)}/${key}`
}
