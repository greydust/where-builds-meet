import * as v from "valibot"

import type { PathId } from "@/application/contracts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { gearScopeWithIds, loadGearScope, unplacedIds, type GearScope, type ScopeTarget } from "@/application/gearScope"
import { loadAttunementOverrides } from "@/application/persistence/attunements"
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
import { loadRotationEntries } from "@/application/persistence/rotations"
import { loadSkillOverrides } from "@/application/persistence/skillOverrides"
import { loadStatOverrides } from "@/application/persistence/stats"
import { loadCharacterProfiles, serializeCharacterProfiles } from "@/characterProfiles"
import { loadBuildState, serializeBuildState } from "@/gear"
import { getPersistentItem } from "@/persistentStorage"
import { serializeRotationEntries } from "@/rotationTransfer"
import { gearScopeSchema, pathSelectionSchema, simulationPercentilesSchema } from "@/schemas/storage"
import { serializeSkillOverrides } from "@/skillOverrides"

type Data = Record<string, string>
export type CloudSnapshot = { data: Data; updatedAt: string | null }

const format = "where-builds-meet-cloud"
const backupSchema = v.strictObject({
  format: v.literal(format),
  version: v.literal(1),
  data: v.record(v.string(), v.string()),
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
  gearScopeStorageKey,
  skillStorageKey,
  statOverrideStorageKey,
  attunementOverrideStorageKey,
]

export function readCloudSnapshot(): CloudSnapshot {
  const storage = window.localStorage
  const data: Data = {}
  for (const key of cloudStorageKeys) {
    const value = getPersistentItem(key)
    if (value !== null) data[key] = value
  }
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
  // Read old saves through the same migrations used by the editors.
  data[buildListStorageKey] = serializeBuildState(loadBuildState())
  data[rotationListStorageKey] = serializeRotationEntries(loadRotationEntries())
  data[characterProfileStorageKey] = serializeCharacterProfiles(loadCharacterProfiles())
  data[gearScopeStorageKey] = JSON.stringify(loadGearScope())
  data[skillStorageKey] = serializeSkillOverrides(loadSkillOverrides())
  data[statOverrideStorageKey] = JSON.stringify(loadStatOverrides())
  data[attunementOverrideStorageKey] = JSON.stringify(loadAttunementOverrides())
  const updatedAt = storage.getItem(cloudStorageUpdatedAtKey)
  return { data, updatedAt: updatedAt && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : null }
}

export function parseCloudData(value: unknown): Data {
  const { data } = v.parse(backupSchema, value)
  for (const key of requiredKeys) {
    if (!Object.hasOwn(data, key)) throw new Error("Incomplete cloud backup")
  }
  for (const [key, raw] of Object.entries(data)) {
    if (!cloudStorageKeys.has(key)) throw new Error("Unknown cloud backup key")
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
  return data
}

export function encodeCloudData(data: Data) {
  return JSON.stringify({ format, version: 1, data })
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

export function sameCloudData(left: Data, right: Data) {
  const keys = Object.keys(left)
  return (
    keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && jsonValuesMatch(JSON.parse(left[key]), JSON.parse(right[key])))
  )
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

function mergePlacements(
  local: Record<string, string[]>,
  drive: Record<string, string[]>,
  driveIds: Map<string, string>,
) {
  return Object.fromEntries(
    [...new Set([...Object.keys(local), ...Object.keys(drive)])].map(path => [
      path,
      [...new Set([...(local[path] ?? []), ...(drive[path] ?? []).map(id => driveIds.get(id) ?? id)])],
    ]),
  )
}

function placeIncoming(
  scope: GearScope,
  target: ScopeTarget,
  local: Entry[],
  drive: Entry[],
  driveIds: Map<string, string>,
  sharedLocal: boolean,
  sharedDrive: boolean,
) {
  const localIds = new Set(local.map(entry => entry.id))
  const remoteIds = new Set(drive.map(entry => driveIds.get(entry.id) ?? entry.id))
  const received = [
    ...(!sharedLocal ? [...remoteIds].filter(id => !localIds.has(id)) : []),
    ...(!sharedDrive ? [...localIds].filter(id => !remoteIds.has(id)) : []),
  ]
  const unplaced = unplacedIds(scope, target, received)
  return unplaced.length
    ? gearScopeWithIds(scope, target, unplaced, { target: "all", pathId: "stonesplitStrength" })
    : scope
}

export function mergeCloudData(local: Data, drive: Data) {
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
      return equipped.success ? { ...entry, equipped: remapIds(equipped.output, gear.driveIds) } : entry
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

  const localScope = v.parse(gearScopeSchema, JSON.parse(local[gearScopeStorageKey]))
  const driveScope = v.parse(gearScopeSchema, JSON.parse(drive[gearScopeStorageKey]))
  const localFlags = {
    sharedInventory: localScope.sharedInventory ?? true,
    sharedBuilds: localScope.sharedBuilds ?? true,
  }
  const driveFlags = {
    sharedInventory: driveScope.sharedInventory ?? true,
    sharedBuilds: driveScope.sharedBuilds ?? true,
  }
  let scope: GearScope = {
    ...localFlags,
    itemIdsByPath: mergePlacements(localScope.itemIdsByPath ?? {}, driveScope.itemIdsByPath ?? {}, gear.driveIds),
    buildIdsByPath: mergePlacements(localScope.buildIdsByPath ?? {}, driveScope.buildIdsByPath ?? {}, builds.driveIds),
  }
  scope = placeIncoming(
    scope,
    "inventory",
    localBuilds.gearItems,
    driveBuilds.gearItems,
    gear.driveIds,
    localFlags.sharedInventory,
    driveFlags.sharedInventory,
  )
  scope = placeIncoming(
    scope,
    "builds",
    localBuilds.entries,
    driveBuilds.entries,
    builds.driveIds,
    localFlags.sharedBuilds,
    driveFlags.sharedBuilds,
  )
  merged.local[gearScopeStorageKey] = JSON.stringify(scope)
  merged.drive[gearScopeStorageKey] = JSON.stringify({ ...scope, ...driveFlags })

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
export function replaceLocalCloudData(data: Data, updatedAt: string) {
  const storage = window.localStorage
  const session = window.sessionStorage
  // The canonical per-path maps replace the old single selections.
  const keys = [...cloudStorageKeys, activeBuildStorageKey, activeRotationStorageKey, cloudStorageUpdatedAtKey]
  const previous = keys.map(key => [key, storage.getItem(key), session.getItem(key)] as const)
  const changed: typeof previous = []
  try {
    for (const entry of previous) {
      const [key, value, sessionValue] = entry
      const next = key === cloudStorageUpdatedAtKey ? updatedAt : (data[key] ?? null)
      if (next === value && sessionValue === null) continue
      changed.push(entry)
      if (next === null) storage.removeItem(key)
      else storage.setItem(key, next)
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
