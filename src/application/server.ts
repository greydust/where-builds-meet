import { localeStorageKey, displaySizingStorageKey } from "./persistence/keys"

const key = "wwm-server-v1"

function readServer() {
  if (typeof window === "undefined") return typeof self !== "undefined" && self.name === "CN" ? "CN" : null
  try {
    const current = window.sessionStorage.getItem(key)
    if (current) return current
    const initial = window.localStorage.getItem(key) ?? "Global"
    window.sessionStorage.setItem(key, initial)
    return initial
  } catch {
    return null
  }
}

// Pin the server for this document, even when another tab switches.
export const isCN = readServer() === "CN"

export const serverName = isCN ? "CN" : "Global"

export function switchServer(server: string) {
  window.sessionStorage.setItem(key, server)
  window.localStorage.setItem(key, server)
  window.location.reload()
}

export function serverStorageKey(name: string) {
  return isCN && name !== localeStorageKey && name !== displaySizingStorageKey ? "wwm-cn/" + name : name
}
