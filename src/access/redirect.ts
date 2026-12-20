// This module must run before app initialization, including update checks.
const key = "wbm.access.verifier"
const handle = /^[A-Za-z0-9_-]{43}$/
export const isHandle = (v: unknown): v is string => typeof v === "string" && handle.test(v)
export const invitation = "#/internal"
const legacy = "wbm.access.rememberUntil"
const remembered = "wbm.access.silentUntil"

// Only an expiry hint. The access service owns the HttpOnly cookie and checks policy.
export function rememberUntil(seconds?: number) {
  try {
    localStorage.removeItem(legacy)
    if (seconds && Number.isSafeInteger(seconds) && seconds * 1000 > Date.now()) {
      localStorage.setItem(remembered, String(seconds * 1000))
    } else localStorage.removeItem(remembered)
  } catch {
    /* Storage can be disabled. Keep the current in-memory session usable. */
  }
}

export function rememberedMode() {
  try {
    if (Number(localStorage.getItem(remembered)) > Date.now()) return "silent"
    if (Number(localStorage.getItem(legacy)) > Date.now()) return "legacy"
  } catch {
    // Storage is optional.
  }
}

// Only restore on a fresh private visit. Never interrupt shared links.
export function shouldRestore() {
  if (location.hash !== invitation && (location.hash || location.search !== "?tab=rotations")) return false
  return !!rememberedMode()
}
let restore = shouldRestore() ? rememberedMode() : undefined
export function consumeRestore() {
  const pending = restore
  restore = undefined
  return pending
}

export function takeReturn() {
  const hash = window.location.hash
  if (!hash.startsWith(invitation + "/return")) return
  history.replaceState(history.state, "", location.pathname + location.search + invitation)
  const ticket = hash.match(/^#\/internal\/return\?ticket=([\w-]{43})$/)?.[1]
  if (!ticket) rememberUntil()
  try {
    const stored = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    if (ticket && stored) {
      const { verifier, expires } = JSON.parse(stored)
      if (isHandle(verifier) && expires > Date.now()) return { ticket, verifier }
    }
  } catch {
    /* Storage is unavailable. Fail closed. */
  }
  return null
}
let handoff = typeof window === "undefined" ? undefined : takeReturn()
export const pendingAccess = !!(handoff || restore)
export function consumeReturn() {
  const result = handoff
  handoff = undefined
  return result
}
export function discardVerifier() {
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* Disabled storage */
  }
}
export const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")
export async function createChallenge() {
  const verifier = encode(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))))
  sessionStorage.setItem(key, JSON.stringify({ verifier, expires: Date.now() + 360000 }))
  return challenge
}
