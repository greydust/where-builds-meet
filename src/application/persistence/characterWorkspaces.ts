import * as v from "valibot"

import type { PathId } from "@/application/contracts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { rotationAvailableForWeapons } from "@/application/rotationCatalog"
import { buildEntryAvailableForMartialArts, loadBuildState, type BuildEntry, type GearItem } from "@/gear"
import { getPersistentItem, withCharacterStorage } from "@/persistentStorage"
import type { RotationEntry } from "@/rotationTransfer"
import { parseJson } from "@/schemas/json"
import { gearScopeSchema, pathSelectionSchema } from "@/schemas/storage"

import { characterRosterStorageKey, defaultCharacterId } from "./characterKeys"
import {
  activeBuildByPathStorageKey,
  activeRotationByPathStorageKey,
  buildListStorageKey,
  gearScopeStorageKey,
  rotationListStorageKey,
} from "./keys"
import { loadCustomRotationEntries } from "./rotations"

const idSchema = v.pipe(v.string(), v.regex(/^[a-zA-Z0-9:-]{1,128}$/))
const pathIds = Object.keys(typedPathDefinitions) as PathId[]
const characterSchema = v.object({
  id: idSchema,
  name: v.optional(v.pipe(v.string(), v.nonEmpty())),
  legacyPath: v.optional(v.picklist(pathIds)),
})
export const characterRosterSchema = v.pipe(
  v.object({
    characters: v.pipe(v.array(characterSchema), v.minLength(1)),
    pathCharacters: v.record(v.picklist(pathIds), idSchema),
  }),
  v.check(({ characters, pathCharacters }) => {
    const ids = new Set(characters.map(character => character.id))
    return ids.size === characters.length && Object.values(pathCharacters).every(id => ids.has(id))
  }),
)
export type WorkspaceCharacter = v.InferOutput<typeof characterSchema>
export type CharacterRoster = v.InferOutput<typeof characterRosterSchema>
export type WorkspaceData = Record<string, string>
export type CharacterBackup = { roster: CharacterRoster; workspaces: Record<string, WorkspaceData> }

export const defaultCharacterRoster: CharacterRoster = { characters: [{ id: defaultCharacterId }], pathCharacters: {} }

export function loadCharacterRoster() {
  const parsed = parseJson(characterRosterSchema, getPersistentItem(characterRosterStorageKey) ?? "null")
  return parsed.success ? parsed.output : undefined
}

export function hasLegacyCharacterExportData() {
  if (loadCharacterRoster()) return false
  return withCharacterStorage(defaultCharacterId, () => {
    const { entries, gearItems } = loadBuildState()
    return gearItems.length > 0 || entries.some(entry => !entry.isDefault) || loadCustomRotationEntries().length > 0
  })
}

function readPathMap(input: string | undefined) {
  const selections = v.parse(pathSelectionSchema, JSON.parse(input ?? "{}"))
  const { silkbindWing, ...current } = selections
  if (silkbindWing && !current.silkbindWings) current.silkbindWings = silkbindWing
  return current
}

export function migrateCharacterBackup(legacy: WorkspaceData): CharacterBackup {
  const { [gearScopeStorageKey]: savedScope, ...data } = legacy
  const scope = v.parse(gearScopeSchema, JSON.parse(savedScope ?? "{}"))
  if (scope.sharedInventory !== false)
    return { roster: defaultCharacterRoster, workspaces: { [defaultCharacterId]: data } }

  const allBuilds = JSON.parse(data[buildListStorageKey]) as {
    version: number
    entries: BuildEntry[]
    gearItems: GearItem[]
  }
  const allRotations = JSON.parse(data[rotationListStorageKey]) as RotationEntry[]
  const activeBuilds = readPathMap(data[activeBuildByPathStorageKey])
  const activeRotations = readPathMap(data[activeRotationByPathStorageKey])
  const { itemIdsByPath = {}, buildIdsByPath = {} } = scope
  const roster: CharacterRoster = { characters: [], pathCharacters: {} }
  const workspaces: CharacterBackup["workspaces"] = {}
  const placedBuilds = new Set<string>()
  const placedItems = new Set<string>()
  const placedRotations = new Set<string>()

  function add(character: WorkspaceCharacter, builds: BuildEntry[], items: GearItem[], rotations: RotationEntry[]) {
    const path = character.legacyPath
    const workspace = {
      ...data,
      [buildListStorageKey]: JSON.stringify({ version: allBuilds.version, entries: builds, gearItems: items }),
      [rotationListStorageKey]: JSON.stringify(rotations),
      [activeBuildByPathStorageKey]: JSON.stringify(path && activeBuilds[path] ? { [path]: activeBuilds[path] } : {}),
      [activeRotationByPathStorageKey]: JSON.stringify(
        path && activeRotations[path] ? { [path]: activeRotations[path] } : {},
      ),
    }
    if (path) roster.pathCharacters[path] = character.id
    roster.characters.push(character)
    workspaces[character.id] = workspace
    builds.forEach(build => placedBuilds.add(build.id))
    items.forEach(item => placedItems.add(item.id))
    rotations.forEach(rotation => placedRotations.add(rotation.id))
  }

  for (const path of pathIds) {
    const oldPath = path === "silkbindWings" ? "silkbindWing" : path
    const pathItems = itemIdsByPath[path] ?? itemIdsByPath[oldPath] ?? []
    const pathBuilds = buildIdsByPath[path] ?? buildIdsByPath[oldPath] ?? []
    const weapons = typedPathDefinitions[path].lockedWeapons
    const builds = allBuilds.entries.filter(
      build =>
        activeBuilds[path] === build.id ||
        (scope.sharedBuilds === false
          ? pathBuilds.includes(build.id)
          : weapons && buildEntryAvailableForMartialArts(build, weapons)),
    )
    const equipped = new Set(builds.flatMap(build => Object.values(build.equipped ?? {})))
    const items = allBuilds.gearItems.filter(item => pathItems.includes(item.id) || equipped.has(item.id))
    const rotations = allRotations.filter(
      rotation => activeRotations[path] === rotation.id || (weapons && rotationAvailableForWeapons(rotation, weapons)),
    )
    if (path === "mixed" && !builds.length && !items.length && !rotations.length) continue
    add({ id: `path:${path}`, legacyPath: path }, builds, items, rotations)
  }

  const unplacedBuilds = allBuilds.entries.filter(build => !placedBuilds.has(build.id))
  const unplacedEquipped = new Set(unplacedBuilds.flatMap(build => Object.values(build.equipped ?? {})))
  const unplacedItems = allBuilds.gearItems.filter(item => !placedItems.has(item.id) || unplacedEquipped.has(item.id))
  const unplacedRotations = allRotations.filter(rotation => !placedRotations.has(rotation.id))
  if (unplacedBuilds.length || unplacedItems.length || unplacedRotations.length)
    add({ id: "unassigned" }, unplacedBuilds, unplacedItems, unplacedRotations)

  return { roster, workspaces }
}
