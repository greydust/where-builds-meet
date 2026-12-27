import {
  activeCharacterStorageKey,
  characterRosterStorageKey,
  characterStorageKey,
  defaultCharacterId,
} from "./application/persistence/characterKeys"
import { cloudStorageKeys, cloudStorageUpdatedAtKey } from "./application/persistence/cloudKeys"
import { isApplicationStorageKey } from "./application/persistence/keys"
import { serverStorageKey } from "./application/server"

function availableStorage(name: "localStorage" | "sessionStorage") {
  if (typeof window === "undefined") return undefined
  try {
    return window[name]
  } catch {
    return undefined
  }
}

function readItem(storage: Storage | undefined, key: string) {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function removeItem(storage: Storage | undefined, key: string) {
  try {
    storage?.removeItem(key)
  } catch {
    // A blocked legacy store must not prevent durable storage from loading.
  }
}

let storageCharacterId: string | undefined

export function activeCharacterStorageId() {
  const persistent = availableStorage("localStorage")
  const session = availableStorage("sessionStorage")
  if (!readItem(persistent, serverStorageKey(characterRosterStorageKey))) return defaultCharacterId
  return (
    readItem(session, serverStorageKey(activeCharacterStorageKey)) ??
    readItem(persistent, serverStorageKey(activeCharacterStorageKey)) ??
    defaultCharacterId
  )
}

export function activateCharacterStorage(id: string) {
  availableStorage("localStorage")?.setItem(serverStorageKey(activeCharacterStorageKey), id)
  try {
    availableStorage("sessionStorage")?.setItem(serverStorageKey(activeCharacterStorageKey), id)
  } catch {
    // The persisted selection still works if per-tab storage is unavailable.
  }
}

/** Run synchronous persistence loaders against a specific character, including legacy loaders. */
export function withCharacterStorage<T>(id: string, read: () => T): T {
  const previous = storageCharacterId
  storageCharacterId = id
  try {
    return read()
  } finally {
    storageCharacterId = previous
  }
}

export function scopedStorageKey(key: string) {
  return serverStorageKey(characterStorageKey(key, storageCharacterId ?? activeCharacterStorageId()))
}

export function getPersistentItem(key: string) {
  return getLegacyPersistentItem(scopedStorageKey(key))
}

function getLegacyPersistentItem(key: string) {
  const persistent = availableStorage("localStorage")
  const legacySession = availableStorage("sessionStorage")
  const saved = readItem(persistent, key)
  if (saved !== null) {
    removeItem(legacySession, key)
    return saved
  }

  const legacy = readItem(legacySession, key)
  if (legacy === null) return null
  try {
    persistent?.setItem(key, legacy)
    if (readItem(persistent, key) === legacy) removeItem(legacySession, key)
  } catch {
    // Preserve the session value when durable storage is unavailable.
  }
  return legacy
}

const cloudDataListeners = new Set<() => void>()

export function subscribeToCloudDataChanges(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (
      event.key === serverStorageKey(cloudStorageUpdatedAtKey) &&
      event.storageArea === availableStorage("localStorage")
    )
      listener()
  }
  cloudDataListeners.add(listener)
  window.addEventListener("storage", onStorage)
  return () => {
    cloudDataListeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

function markCloudDataUpdated(storage: Storage | undefined, key: string) {
  if (!cloudStorageKeys.has(key) && key !== characterRosterStorageKey) return
  try {
    storage?.setItem(serverStorageKey(cloudStorageUpdatedAtKey), new Date().toISOString())
  } catch {
    // The timestamp is optional even when the user's data has been written.
  }
  notifyCloudDataChanged()
}

export function notifyCloudDataChanged() {
  for (const listener of cloudDataListeners) listener()
}

export function setPersistentItem(key: string, value: string) {
  const persistent = availableStorage("localStorage")
  if (!persistent) throw new Error("Persistent browser storage is unavailable.")
  const target = scopedStorageKey(key)
  const changed = readItem(persistent, target) !== value
  persistent.setItem(target, value)
  if (changed) markCloudDataUpdated(persistent, key)
  removeItem(availableStorage("sessionStorage"), target)
}

export function removePersistentItem(key: string) {
  const persistent = availableStorage("localStorage")
  const target = scopedStorageKey(key)
  const previous = readItem(persistent, target)
  removeItem(persistent, target)
  if (previous !== null && readItem(persistent, target) === null) markCloudDataUpdated(persistent, key)
  removeItem(availableStorage("sessionStorage"), target)
}

export function migrateSessionStorage() {
  const legacySession = availableStorage("sessionStorage")
  if (!legacySession) return
  let length: number
  try {
    length = legacySession.length
  } catch {
    return
  }
  for (let index = length - 1; index >= 0; index -= 1) {
    let key: string | null
    try {
      key = legacySession.key(index)
    } catch {
      continue
    }
    if (key !== null && isApplicationStorageKey(key) && serverStorageKey(key) === key) getLegacyPersistentItem(key)
  }
}
