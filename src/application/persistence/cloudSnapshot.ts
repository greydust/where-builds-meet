import * as v from "valibot"

import type { PathId } from "@/application/contracts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { loadGearScope } from "@/application/gearScope"
import { loadAttunementOverrides } from "@/application/persistence/attunements"
import {
  characterBackupKeys,
  characterRosterStorageKey,
  characterSetupStorageKeys,
  characterStorageKey,
  defaultCharacterId,
  legacyCharacterKeys,
  setupMigrationStorageKey,
} from "@/application/persistence/characterKeys"
import {
  characterRosterSchema,
  defaultCharacterRoster,
  loadCharacterRoster,
  migrateCharacterBackup,
  type CharacterBackup,
  type CharacterRoster,
  type WorkspaceData,
} from "@/application/persistence/characterWorkspaces"
import { cloudStorageKeys, cloudStorageUpdatedAtKey } from "@/application/persistence/cloudKeys"
import {
  activeBuildByPathStorageKey,
  activeBuildStorageKey,
  activeRotationByPathStorageKey,
  activeRotationStorageKey,
  attunementOverrideStorageKey,
  buildListStorageKey,
  buildSetupOverrideStorageKey,
  characterProfileStorageKey,
  customPercentileStorageKey,
  gearScopeStorageKey,
  rotationListStorageKey,
  skillStorageKey,
  statOverrideStorageKey,
} from "@/application/persistence/keys"
import { loadPathSelectionIds } from "@/application/persistence/pathSelection"
import { loadCustomRotationEntries } from "@/application/persistence/rotations"
import { loadSelectedPath } from "@/application/persistence/settings"
import { loadBuildSetupOverrides } from "@/application/persistence/setupOverrides"
import { loadSkillOverrides } from "@/application/persistence/skillOverrides"
import { loadStatOverrides } from "@/application/persistence/stats"
import { serverStorageKey } from "@/application/server"
import { loadCharacterProfiles, serializeCharacterProfiles } from "@/characterProfiles"
import { loadBuildState, resolveBuildSetup, serializeBuildState } from "@/gear"
import {
  activateCharacterStorage,
  activeCharacterStorageId,
  getPersistentItem,
  notifyCloudDataChanged,
  setPersistentItem,
  withCharacterStorage,
} from "@/persistentStorage"
import { serializeRotationEntries } from "@/rotationTransfer"
import { gearScopeSchema, pathSelectionSchema, simulationPercentilesSchema } from "@/schemas/storage"
import { serializeSkillOverrides } from "@/skillOverrides"

export type CloudSnapshot = { data: CharacterBackup; updatedAt: string | null }

const format = "where-builds-meet-cloud"
const legacyBackupSchema = v.strictObject({
  format: v.literal(format),
  version: v.literal(1),
  data: v.record(v.string(), v.string()),
})
const backupSchema = v.strictObject({
  format: v.literal(format),
  version: v.literal(2),
  data: v.object({ roster: characterRosterSchema, workspaces: v.record(v.string(), v.record(v.string(), v.string())) }),
})
const mapSchema = v.record(v.string(), v.unknown())
const entrySchema = v.looseObject({ id: v.pipe(v.string(), v.nonEmpty()) })
const entriesSchema = v.array(entrySchema)
type Entry = v.InferOutput<typeof entrySchema>
const skillsDataSchema = v.object({ version: v.literal(4), overrides: v.record(v.string(), mapSchema) })
const buildDataSchema = v.object({ version: v.literal(8), entries: entriesSchema, gearItems: entriesSchema })

const selectionDefaults = [
  [activeBuildByPathStorageKey, "defaultBuild"],
  [activeRotationByPathStorageKey, "defaultRotation"],
] as const

const mapStorageKeys = [buildSetupOverrideStorageKey, statOverrideStorageKey, attunementOverrideStorageKey]
const requiredKeys = [
  buildListStorageKey,
  rotationListStorageKey,
  characterProfileStorageKey,
  skillStorageKey,
  statOverrideStorageKey,
  attunementOverrideStorageKey,
]

function readWorkspace(legacy = false): WorkspaceData {
  const data: WorkspaceData = {}
  for (const key of characterBackupKeys) {
    const value = getPersistentItem(key)
    if (value !== null) data[key] = value
  }
  if (legacy) {
    const path = loadSelectedPath()
    data[gearScopeStorageKey] = JSON.stringify(loadGearScope())
    data[activeBuildByPathStorageKey] = JSON.stringify(
      loadPathSelectionIds(activeBuildByPathStorageKey, activeBuildStorageKey, path),
    )
    data[activeRotationByPathStorageKey] = JSON.stringify(
      loadPathSelectionIds(activeRotationByPathStorageKey, activeRotationStorageKey, path),
    )
    if (data[buildSetupOverrideStorageKey] === undefined) {
      const builds = loadBuildState()
      const id = JSON.parse(data[activeBuildByPathStorageKey])[path] ?? typedPathDefinitions[path].defaultBuild
      data[buildSetupOverrideStorageKey] = JSON.stringify(
        loadBuildSetupOverrides(resolveBuildSetup(builds.entries.find(entry => entry.id === id))),
      )
    }
  }
  // Read old saves through the same migrations used by the editors.
  data[buildListStorageKey] = serializeBuildState(loadBuildState())
  data[rotationListStorageKey] = serializeRotationEntries(loadCustomRotationEntries())
  data[characterProfileStorageKey] = serializeCharacterProfiles(loadCharacterProfiles())
  data[buildSetupOverrideStorageKey] ??= "{}"
  data[skillStorageKey] = serializeSkillOverrides(loadSkillOverrides())
  data[statOverrideStorageKey] = JSON.stringify(loadStatOverrides())
  data[attunementOverrideStorageKey] = JSON.stringify(loadAttunementOverrides())
  return legacy ? data : normaliseWorkspace(data)
}

function normaliseWorkspace(data: WorkspaceData): WorkspaceData {
  // Opening a path writes its default selection. That alone does not change the backup.
  for (const [key, field] of selectionDefaults) {
    if (data[key] === undefined) continue
    const selections = v.parse(pathSelectionSchema, JSON.parse(data[key]))
    const chosen = Object.entries(selections).filter(
      ([path, id]) => Object.hasOwn(typedPathDefinitions, path) && typedPathDefinitions[path as PathId][field] !== id,
    )
    if (chosen.length) data[key] = JSON.stringify(Object.fromEntries(chosen))
    else delete data[key]
  }
  data[buildSetupOverrideStorageKey] ??= "{}"
  return data
}

function normaliseBackup(data: CharacterBackup): CharacterBackup {
  for (const workspace of Object.values(data.workspaces)) normaliseWorkspace(workspace)
  return data
}

function migrateGlobalSetupSelections(roster: CharacterRoster) {
  if (getPersistentItem(setupMigrationStorageKey)) return

  const next = new Map<string, string | null>()
  const hasDefault = roster.characters.some(({ id }) => id === defaultCharacterId)
  withCharacterStorage(defaultCharacterId, () => {
    for (const key of characterSetupStorageKeys) {
      const value = getPersistentItem(key)
      if (value === null) continue
      for (const { id } of roster.characters) {
        const target = characterStorageKey(key, id)
        if (getPersistentItem(target) === null) next.set(target, value)
      }
      if (!hasDefault) next.set(key, null)
    }
  })
  // Commit the marker with the copies, even on a fresh device with no legacy selections.
  next.set(setupMigrationStorageKey, "1")
  writeLocalCloudEntries(next)
}

export function initialiseCharacterWorkspaces(pathId: PathId) {
  let roster = loadCharacterRoster()
  const savedId = activeCharacterStorageId()
  if (!roster) {
    const backup = migrateCharacterBackup(withCharacterStorage(defaultCharacterId, () => readWorkspace(true)))
    roster = backup.roster
    if (roster === defaultCharacterRoster) setPersistentItem(characterRosterStorageKey, JSON.stringify(roster))
    else replaceLocalCloudData(backup, new Date().toISOString())
  }
  migrateGlobalSetupSelections(roster)
  const activeId = roster.characters.some(character => character.id === savedId)
    ? savedId
    : (roster.pathCharacters[pathId] ?? roster.characters[0].id)
  activateCharacterStorage(activeId)
  return { roster, activeId }
}

export function readCloudSnapshot(): CloudSnapshot {
  const roster = loadCharacterRoster()
  const data = roster
    ? {
        roster,
        workspaces: Object.fromEntries(
          roster.characters.map(({ id }) => [id, withCharacterStorage(id, readWorkspace)]),
        ),
      }
    : normaliseBackup(migrateCharacterBackup(withCharacterStorage(defaultCharacterId, () => readWorkspace(true))))
  const updatedAt = window.localStorage.getItem(serverStorageKey(cloudStorageUpdatedAtKey))
  return { data, updatedAt: updatedAt && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : null }
}

export function parseCloudData(value: unknown): CharacterBackup {
  const legacy = v.safeParse(legacyBackupSchema, value)
  if (legacy.success) {
    validateWorkspace(legacy.output.data, true)
    return normaliseBackup(migrateCharacterBackup(legacy.output.data))
  }
  const { data } = v.parse(backupSchema, value)
  if (Object.keys(data.workspaces).length !== data.roster.characters.length)
    throw new Error("Incomplete character backup")
  for (const { id } of data.roster.characters) {
    if (!Object.hasOwn(data.workspaces, id)) throw new Error("Missing character workspace")
    validateWorkspace(data.workspaces[id])
  }
  return normaliseBackup(data)
}

function validateWorkspace(data: WorkspaceData, legacy = false) {
  for (const key of requiredKeys) {
    if (!Object.hasOwn(data, key)) throw new Error("Incomplete cloud backup")
  }
  for (const [key, raw] of Object.entries(data)) {
    if (!(legacy ? cloudStorageKeys : characterBackupKeys).has(key)) throw new Error("Unknown cloud backup key")
    const parsed: unknown = JSON.parse(raw)
    switch (key) {
      case buildListStorageKey:
        v.parse(buildDataSchema, parsed)
        break
      case rotationListStorageKey:
      case characterProfileStorageKey:
        v.parse(entriesSchema, parsed)
        break
      case gearScopeStorageKey:
        v.parse(gearScopeSchema, parsed)
        break
      case skillStorageKey:
        v.parse(skillsDataSchema, parsed)
        break
      case customPercentileStorageKey:
        v.parse(simulationPercentilesSchema, parsed)
        break
      default:
        v.parse(mapSchema, parsed)
    }
  }
}

export function encodeCloudData(data: CharacterBackup) {
  return JSON.stringify({ format, version: 2, data })
}

function jsonValuesMatch(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (Array.isArray(left) || Array.isArray(right))
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value: unknown, index) => jsonValuesMatch(value, right[index]))
    )
  if (!left || !right || typeof left !== "object" || typeof right !== "object") return false
  const entries = Object.entries(left)
  return (
    entries.length === Object.keys(right).length &&
    entries.every(
      ([key, value]) => Object.hasOwn(right, key) && jsonValuesMatch(value, (right as Record<string, unknown>)[key]),
    )
  )
}

export function hasCloudData(data: CharacterBackup) {
  if (!jsonValuesMatch(data.roster, defaultCharacterRoster)) return true
  const workspace = data.workspaces[defaultCharacterId]
  return Object.entries(workspace).some(([key, raw]) => {
    const value: unknown = JSON.parse(raw)
    switch (key) {
      case buildListStorageKey: {
        const { entries, gearItems } = v.parse(buildDataSchema, value)
        return entries.length > 0 || gearItems.length > 0
      }
      case skillStorageKey: {
        const { overrides } = v.parse(skillsDataSchema, value)
        return Object.values(overrides).some(category => Object.keys(category).length > 0)
      }
      default:
        return !jsonValuesMatch(value, {}) && !jsonValuesMatch(value, [])
    }
  })
}

export function sameCloudData(left: CharacterBackup, right: CharacterBackup) {
  if (!jsonValuesMatch(left.roster, right.roster)) return false
  return left.roster.characters.every(({ id }) => {
    const a = left.workspaces[id]
    const b = right.workspaces[id]
    const keys = Object.keys(a)
    return (
      keys.length === Object.keys(b).length &&
      keys.every(key => Object.hasOwn(b, key) && jsonValuesMatch(JSON.parse(a[key]), JSON.parse(b[key])))
    )
  })
}

function mergeEntries(local: Entry[], drive: Entry[]) {
  const entries = [...local]
  const byId = new Map(local.map(entry => [entry.id, entry]))
  const reservedIds = new Set([...byId.keys(), ...drive.map(entry => entry.id)])
  const driveIds = new Map<string, string>()
  for (const entry of drive) {
    const existing = byId.get(entry.id)
    if (!existing) {
      entries.push(entry)
      byId.set(entry.id, entry)
      continue
    }
    if (jsonValuesMatch(existing, entry)) continue

    // Reuse an identical copy from an earlier merge when the same source is merged again.
    const prefix = `${entry.id}:merged:`
    const previousCopy = entries.find(
      candidate => candidate.id.startsWith(prefix) && jsonValuesMatch(candidate, { ...entry, id: candidate.id }),
    )
    if (previousCopy) {
      driveIds.set(entry.id, previousCopy.id)
      continue
    }
    let suffix = 1
    let id = `${prefix}${suffix}`
    while (reservedIds.has(id)) id = `${prefix}${++suffix}`
    reservedIds.add(id)
    const copy = { ...entry, id }
    entries.push(copy)
    byId.set(id, copy)
    driveIds.set(entry.id, id)
  }
  return { entries, driveIds }
}

function remapIds(record: Record<string, string>, ids: Map<string, string>) {
  return Object.fromEntries(Object.entries(record).map(([key, id]) => [key, ids.get(id) ?? id]))
}

function mergeWorkspaceData(local: WorkspaceData, drive: WorkspaceData) {
  const merged = { local: { ...drive, ...local }, drive: { ...local, ...drive } }
  function setBoth(key: string, value: unknown) {
    const encoded = JSON.stringify(value)
    merged.local[key] = encoded
    merged.drive[key] = encoded
  }
  function mergeMaps(key: string, own: Record<string, unknown>, remote: Record<string, unknown>) {
    merged.local[key] = JSON.stringify({ ...remote, ...own })
    merged.drive[key] = JSON.stringify({ ...own, ...remote })
  }

  const localBuilds = v.parse(buildDataSchema, JSON.parse(local[buildListStorageKey]))
  const driveBuilds = v.parse(buildDataSchema, JSON.parse(drive[buildListStorageKey]))
  const gear = mergeEntries(localBuilds.gearItems, driveBuilds.gearItems)
  const builds = mergeEntries(
    localBuilds.entries,
    driveBuilds.entries.map(entry => {
      const equipped = v.safeParse(pathSelectionSchema, entry.equipped)
      return equipped.success ? Object.assign({}, entry, { equipped: remapIds(equipped.output, gear.driveIds) }) : entry
    }),
  )
  setBoth(buildListStorageKey, { ...localBuilds, entries: builds.entries, gearItems: gear.entries })

  const rotations = mergeEntries(
    v.parse(entriesSchema, JSON.parse(local[rotationListStorageKey])),
    v.parse(entriesSchema, JSON.parse(drive[rotationListStorageKey])),
  )
  setBoth(rotationListStorageKey, rotations.entries)
  const profiles = mergeEntries(
    v.parse(entriesSchema, JSON.parse(local[characterProfileStorageKey])),
    v.parse(entriesSchema, JSON.parse(drive[characterProfileStorageKey])),
  )
  setBoth(characterProfileStorageKey, profiles.entries)

  for (const [key, driveIds] of [
    [activeBuildByPathStorageKey, builds.driveIds],
    [activeRotationByPathStorageKey, rotations.driveIds],
  ] as const) {
    if (local[key] === undefined && drive[key] === undefined) continue
    const own = v.parse(pathSelectionSchema, JSON.parse(local[key] ?? "{}"))
    const remote = remapIds(v.parse(pathSelectionSchema, JSON.parse(drive[key] ?? "{}")), driveIds)
    mergeMaps(key, own, remote)
  }

  for (const key of mapStorageKeys) {
    if (local[key] !== undefined && drive[key] !== undefined)
      mergeMaps(key, v.parse(mapSchema, JSON.parse(local[key])), v.parse(mapSchema, JSON.parse(drive[key])))
  }

  const localSkills = v.parse(skillsDataSchema, JSON.parse(local[skillStorageKey]))
  const driveSkills = v.parse(skillsDataSchema, JSON.parse(drive[skillStorageKey]))
  const categories = new Set([...Object.keys(localSkills.overrides), ...Object.keys(driveSkills.overrides)])
  function combineSkills(own: typeof localSkills, remote: typeof driveSkills) {
    return JSON.stringify({
      ...own,
      overrides: Object.fromEntries(
        [...categories].map(category => [category, { ...remote.overrides[category], ...own.overrides[category] }]),
      ),
    })
  }
  merged.local[skillStorageKey] = combineSkills(localSkills, driveSkills)
  merged.drive[skillStorageKey] = combineSkills(driveSkills, localSkills)

  if (local[customPercentileStorageKey] !== undefined && drive[customPercentileStorageKey] !== undefined) {
    const percentiles = new Set([
      ...v.parse(simulationPercentilesSchema, JSON.parse(local[customPercentileStorageKey])),
      ...v.parse(simulationPercentilesSchema, JSON.parse(drive[customPercentileStorageKey])),
    ])
    setBoth(
      customPercentileStorageKey,
      [...percentiles].toSorted((a, b) => b - a),
    )
  }

  return merged
}
export function mergeCloudData(local: CharacterBackup, drive: CharacterBackup) {
  const localCharacters = new Map(local.roster.characters.map(character => [character.id, character]))
  const driveCharacters = new Map(drive.roster.characters.map(character => [character.id, character]))
  const ids = [...new Set([...localCharacters.keys(), ...driveCharacters.keys()])]
  const merged: { local: CharacterBackup; drive: CharacterBackup } = {
    local: {
      roster: mergeRoster(local.roster, drive.roster),
      workspaces: { ...drive.workspaces, ...local.workspaces },
    },
    drive: {
      roster: mergeRoster(drive.roster, local.roster),
      workspaces: { ...local.workspaces, ...drive.workspaces },
    },
  }
  function mergeRoster(own: CharacterRoster, remote: CharacterRoster): CharacterRoster {
    const byId = new Map([...remote.characters, ...own.characters].map(character => [character.id, character]))
    return {
      characters: ids.map(id => byId.get(id)!),
      pathCharacters: { ...remote.pathCharacters, ...own.pathCharacters },
    }
  }
  for (const id of ids) {
    if (!localCharacters.has(id) || !driveCharacters.has(id)) continue
    const workspace = mergeWorkspaceData(local.workspaces[id], drive.workspaces[id])
    merged.local.workspaces[id] = workspace.local
    merged.drive.workspaces[id] = workspace.drive
  }
  return merged
}

export function appendLocalCharacterWorkspaces(data: CharacterBackup) {
  const current = loadCharacterRoster() ?? defaultCharacterRoster
  const roster = {
    characters: [...current.characters, ...data.roster.characters],
    pathCharacters: { ...data.roster.pathCharacters, ...current.pathCharacters },
  }
  const next = new Map<string, string | null>()
  for (const { id } of data.roster.characters) {
    for (const [key, value] of Object.entries(data.workspaces[id])) next.set(characterStorageKey(key, id), value)
  }
  next.set(characterRosterStorageKey, JSON.stringify(roster))
  next.set(cloudStorageUpdatedAtKey, new Date().toISOString())
  writeLocalCloudEntries(next)
  notifyCloudDataChanged()
  return roster
}

export function removeLocalCharacterWorkspace(id: string) {
  const current = loadCharacterRoster()
  if (!current || current.characters.length <= 1 || !current.characters.some(character => character.id === id)) return
  const roster: CharacterRoster = {
    characters: current.characters.filter(character => character.id !== id),
    pathCharacters: Object.fromEntries(Object.entries(current.pathCharacters).filter(([, owner]) => owner !== id)),
  }
  const next = new Map<string, string | null>()
  // Setup selections are device-local per character, so they are cleaned up here even though they
  // never enter a backup.
  for (const key of [...characterBackupKeys, ...legacyCharacterKeys, ...characterSetupStorageKeys])
    next.set(characterStorageKey(key, id), null)
  next.set(characterRosterStorageKey, JSON.stringify(roster))
  next.set(cloudStorageUpdatedAtKey, new Date().toISOString())
  writeLocalCloudEntries(next)
  notifyCloudDataChanged()
  return roster
}

export function replaceLocalCloudData(data: CharacterBackup, updatedAt: string) {
  const ids = new Set([
    defaultCharacterId,
    ...(loadCharacterRoster()?.characters.map(character => character.id) ?? []),
    ...data.roster.characters.map(character => character.id),
  ])
  const next = new Map<string, string | null>()
  for (const id of ids) {
    for (const key of [...characterBackupKeys, ...legacyCharacterKeys]) {
      next.set(characterStorageKey(key, id), data.workspaces[id]?.[key] ?? null)
    }
  }
  next.set(gearScopeStorageKey, null)
  next.set(characterRosterStorageKey, JSON.stringify(data.roster))
  next.set(cloudStorageUpdatedAtKey, updatedAt)
  writeLocalCloudEntries(next)
}

function writeLocalCloudEntries(entries: Map<string, string | null>) {
  const next = new Map([...entries].map(([key, value]) => [serverStorageKey(key), value] as const))
  const storage = window.localStorage
  const session = window.sessionStorage
  const previous = [...next.keys()].map(key => [key, storage.getItem(key), session.getItem(key)] as const)
  const changed: typeof previous = []
  try {
    for (const entry of previous) {
      const [key, value, sessionValue] = entry
      const saved = next.get(key) ?? null
      if (saved === value && sessionValue === null) continue
      changed.push(entry)
      if (saved === null) storage.removeItem(key)
      else storage.setItem(key, saved)
      session.removeItem(key)
    }
  } catch (error) {
    for (const [key, value, sessionValue] of changed.reverse()) {
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
      if (sessionValue !== null) session.setItem(key, sessionValue)
    }
    throw error
  }
}
