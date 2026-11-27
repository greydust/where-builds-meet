import * as v from "valibot"

import type { PathId } from "@/application/contracts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { gearScopeWithIds, loadGearScope, unplacedIds, type GearScope } from "@/application/gearScope"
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
const skillsDataSchema = v.object({ version: v.literal(4), overrides: v.record(v.string(), mapSchema) })
const buildDataSchema = v.object({ version: v.literal(8), entries: entriesSchema, gearItems: entriesSchema })

const selectionDefaults = [
  [activeBuildByPathStorageKey, "defaultBuild"],
  [activeRotationByPathStorageKey, "defaultRotation"],
] as const

const mapStorageKeys = new Set([
  activeBuildByPathStorageKey,
  activeRotationByPathStorageKey,
  buildSetupOverrideStorageKey,
  statOverrideStorageKey,
  attunementOverrideStorageKey,
])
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

function mergeEntries<T extends { id: string }>(local: T[], drive: T[]) {
  const ids = new Set(local.map(entry => entry.id))
  return [...local, ...drive.filter(entry => !ids.has(entry.id))]
}

function addedIds(local: { id: string }[], drive: { id: string }[]) {
  const ids = new Set(local.map(entry => entry.id))
  return drive.filter(entry => !ids.has(entry.id)).map(entry => entry.id)
}

function mergePlacements(local: Record<string, string[]>, drive: Record<string, string[]>) {
  return Object.fromEntries(
    [...new Set([...Object.keys(local), ...Object.keys(drive)])].map(path => [
      path,
      [...new Set([...(local[path] ?? []), ...(drive[path] ?? [])])],
    ]),
  )
}

export function mergeCloudData(local: Data, drive: Data): Data {
  const merged = { ...drive, ...local }
  for (const key of Object.keys(local)) {
    if (!Object.hasOwn(drive, key)) continue
    const localValue: unknown = JSON.parse(local[key])
    const driveValue: unknown = JSON.parse(drive[key])
    switch (key) {
      case buildListStorageKey: {
        const a = v.parse(buildDataSchema, localValue)
        const b = v.parse(buildDataSchema, driveValue)
        merged[key] = JSON.stringify({
          ...a,
          entries: mergeEntries(a.entries, b.entries),
          gearItems: mergeEntries(a.gearItems, b.gearItems),
        })
        break
      }
      case characterProfileStorageKey:
      case rotationListStorageKey:
        merged[key] = JSON.stringify(
          mergeEntries(v.parse(entriesSchema, localValue), v.parse(entriesSchema, driveValue)),
        )
        break
      case gearScopeStorageKey: {
        const a = v.parse(gearScopeSchema, localValue)
        const b = v.parse(gearScopeSchema, driveValue)
        const localBuilds = v.parse(buildDataSchema, JSON.parse(local[buildListStorageKey]))
        const driveBuilds = v.parse(buildDataSchema, JSON.parse(drive[buildListStorageKey]))
        let scope: GearScope = {
          sharedInventory: a.sharedInventory ?? true,
          sharedBuilds: a.sharedBuilds ?? true,
          itemIdsByPath: mergePlacements(a.itemIdsByPath ?? {}, b.itemIdsByPath ?? {}),
          buildIdsByPath: mergePlacements(a.buildIdsByPath ?? {}, b.buildIdsByPath ?? {}),
        }
        const placement = { target: "all", pathId: "stonesplitStrength" } as const
        if (!scope.sharedInventory) {
          const newIds = addedIds(localBuilds.gearItems, driveBuilds.gearItems)
          const unplaced = unplacedIds(scope, "inventory", newIds)
          if (unplaced.length) scope = gearScopeWithIds(scope, "inventory", unplaced, placement)
        }
        if (!scope.sharedBuilds) {
          const newIds = addedIds(localBuilds.entries, driveBuilds.entries)
          const unplaced = unplacedIds(scope, "builds", newIds)
          if (unplaced.length) scope = gearScopeWithIds(scope, "builds", unplaced, placement)
        }
        merged[key] = JSON.stringify(scope)
        break
      }
      case skillStorageKey: {
        const a = v.parse(skillsDataSchema, localValue)
        const b = v.parse(skillsDataSchema, driveValue)
        const categories = new Set([...Object.keys(a.overrides), ...Object.keys(b.overrides)])
        const overrides = Object.fromEntries(
          [...categories].map(category => [category, { ...b.overrides[category], ...a.overrides[category] }]),
        )
        merged[key] = JSON.stringify({ version: a.version, overrides })
        break
      }
      default:
        if (mapStorageKeys.has(key))
          merged[key] = JSON.stringify({ ...v.parse(mapSchema, driveValue), ...v.parse(mapSchema, localValue) })
    }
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
