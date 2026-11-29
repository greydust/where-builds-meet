import {
  activeBuildByPathStorageKey,
  activeRotationByPathStorageKey,
  attunementOverrideStorageKey,
  buildListStorageKey,
  buildSetupOverrideStorageKey,
  characterProfileStorageKey,
  customPercentileStorageKey,
  gearScopeStorageKey,
  rotationListStorageKey,
  skillStorageKey,
  statOverrideStorageKey,
} from "./keys"

export const cloudStorageKeys = new Set([
  buildListStorageKey,
  rotationListStorageKey,
  characterProfileStorageKey,
  gearScopeStorageKey,
  activeBuildByPathStorageKey,
  activeRotationByPathStorageKey,
  buildSetupOverrideStorageKey,
  statOverrideStorageKey,
  attunementOverrideStorageKey,
  skillStorageKey,
  customPercentileStorageKey,
])

export const cloudStorageUpdatedAtKey = "wwm-cloud-data-updated-at-v1"
