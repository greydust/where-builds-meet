import * as v from "valibot"

import type { PreviewId } from "@/application/gameData/previews"
import {
  defaultRotationEntries,
  defaultRotationId,
  defaultRotation,
  formerDefaultRotationIds,
  migrateRotation,
  rotationAvailableForWeapons,
  rotationMartialArts,
  rotationEntriesForPreview,
} from "@/application/rotationCatalog"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import { getPersistentItem } from "@/persistentStorage"
import type { RotationEntry } from "@/rotationTransfer"
import { parseJson } from "@/schemas/json"
import type { WeaponId } from "@/types"

import { rotationListStorageKey } from "./keys"
import { readLegacyRotation } from "./legacy"

const replacementPresetIds = new Map([
  ["ascent-dummy-1-min-iv", "ascent-dummy-1-min"],
  ["draught-dummy-1-min-10ms", "draught-dummy-1-min"],
])

const renamedPresetLabels = new Map([
  ["Dummy 1 Min Infinite Vitality", "Dummy 1 Min IV"],
  ["Dummy 1 Min 37 BB DH", "Dummy 1 Min IV 37 BB DH"],
  ["Dummy 1 Min 39 BB", "Dummy 1 Min IV 39 BB"],
  ["Dummy 1 Min IV Dawnsun", "Dummy 1 Min Dawnsun"],
  ["Dummy 1 Min IV Jadebreaker", "Dummy 1 Min Jadebreaker"],
  ["Dummy 1 min", "Dummy 1 Min IV"],
  ["Mixed Mhysa 5 Min", "Mixed Mhysa Dummy 5 Mins IV"],
  ["Pure Mhysa 5 Min", "Pure Mhysa Dummy 5 Mins IV"],
  ["Mixed Dummy 1 Min", "Mixed Dummy 1 Min IV"],
])

export function loadRotationEntries(
  previewId: PreviewId | null = null,
  currentEntries?: RotationEntry[],
): RotationEntry[] {
  if (currentEntries)
    return rotationEntriesForPreview(
      [...defaultRotationEntries, ...currentEntries.filter(entry => !entry.isDefault)],
      previewId,
    )
  const bundledDefaults = rotationEntriesForPreview(defaultRotationEntries, previewId).map(entry =>
    Object.assign({}, entry, {
      martialArts: [...entry.martialArts],
      rotation: JSON.parse(JSON.stringify(entry.rotation)) as RotationRecord,
    }),
  )
  return [...bundledDefaults, ...loadCustomRotationEntries()]
}

export function loadCustomRotationEntries(): RotationEntry[] {
  try {
    const saved = parseJson(v.array(v.unknown()), getPersistentItem(rotationListStorageKey) ?? "null")
    const customEntries: RotationEntry[] = []
    const bundledDefaultIds = new Set(defaultRotationEntries.map(entry => entry.id))
    const usedIds = new Set(bundledDefaultIds)
    const addCustom = (preferredId: string, rotation: RotationRecord, martialArts?: unknown) => {
      let id = preferredId
      let suffix = 2
      while (usedIds.has(id)) id = `${preferredId}:${suffix++}`
      usedIds.add(id)
      customEntries.push({ id, rotation, martialArts: rotationMartialArts(rotation, martialArts) })
    }
    const preserveFormerDefault = (rotation: RotationRecord, id?: string) => {
      const migrated = migrateRotation(rotation)
      const payload = JSON.stringify(migrated)
      const currentName = renamedPresetLabels.get(migrated.name)
      const renamedPayload = currentName ? JSON.stringify({ ...migrated, name: currentName }) : payload
      if (
        defaultRotationEntries.some(entry => {
          const preset = JSON.stringify(entry.rotation)
          if (
            id === "ascent-dummy-1-min-iv" &&
            entry.id === replacementPresetIds.get(id) &&
            payload === JSON.stringify({ ...entry.rotation, name: "Dummy 1 Min IV", infiniteVitality: true })
          )
            return true
          return preset === payload || preset === renamedPayload
        })
      )
        return
      addCustom("migrated-default-rotation", { ...migrated, name: `${migrated.name || defaultRotation.name} Copy` })
    }
    if (saved.success) {
      saved.output.forEach(entry => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return
        const candidate = entry as { id?: unknown; rotation?: unknown; isDefault?: unknown; martialArts?: unknown }
        if (
          typeof candidate.id !== "string" ||
          !candidate.id ||
          !candidate.rotation ||
          typeof candidate.rotation !== "object"
        )
          return
        const rotation = candidate.rotation as { steps?: unknown }
        if (!Array.isArray(rotation.steps)) return
        try {
          if (
            candidate.isDefault === true ||
            bundledDefaultIds.has(candidate.id) ||
            formerDefaultRotationIds.has(candidate.id)
          )
            preserveFormerDefault(candidate.rotation as RotationRecord, candidate.id)
          else addCustom(candidate.id, migrateRotation(candidate.rotation as RotationRecord), candidate.martialArts)
        } catch (error) {
          console.error(`[Rotation storage] Could not migrate saved rotation ${candidate.id}.`, error)
        }
      })
      return customEntries
    }
    const legacy = readLegacyRotation()
    if (legacy) preserveFormerDefault(legacy as RotationRecord)
    return customEntries
  } catch {
    return []
  }
}

export function initialRotationId(entries: RotationEntry[], preferredId: string, weapons: [WeaponId, WeaponId]) {
  const restoredId = replacementPresetIds.get(preferredId) ?? preferredId
  return (
    entries.find(entry => entry.id === restoredId && rotationAvailableForWeapons(entry, weapons))?.id ??
    entries.find(entry => rotationAvailableForWeapons(entry, weapons))?.id ??
    defaultRotationId
  )
}

export function initialRotationEditorState(
  devMode: boolean,
  preferredRotationId: string,
  weapons: [WeaponId, WeaponId],
  previewId: PreviewId | null = null,
) {
  const entries = loadRotationEntries(previewId)
  const selectableEntries = entries.filter(entry => devMode || !entry.test)
  const activeId = initialRotationId(selectableEntries, preferredRotationId, weapons)
  const activeRotation =
    selectableEntries.find(entry => entry.id === activeId)?.rotation ??
    selectableEntries[0]?.rotation ??
    defaultRotation
  const rotation = JSON.parse(JSON.stringify(activeRotation)) as RotationRecord
  const startAnchor = rotation.start
    ? { rowId: `rotation-${rotation.start.step}`, actionIndex: rotation.start.action }
    : { rowId: "rotation-0" }
  return { entries, activeId, rotation, startAnchor }
}
