import { useSyncExternalStore } from "react"

import { getLocale } from "@/i18n"

import { createChallenge, discardVerifier, isHandle, pendingAccess, rememberedMode, rememberUntil } from "./redirect"

function origin(value: unknown) {
  if (typeof value !== "string") return
  try {
    const url = new URL(value)
    if (url.protocol === "https:" && url.origin === value) return value
  } catch {
    /* Leave access disabled for invalid builds. */
  }
}
const service = origin(import.meta.env.VITE_ACCESS_ORIGIN)
export const configured = !!service
const id = /^[a-zA-Z0-9_-]{1,64}$/
function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid access response")
}
function signed(value: unknown, base: string, path: string) {
  check(typeof value === "string" && value.length <= 2048)
  const url = new URL(value)
  check(
    url.origin === base &&
      url.protocol === "https:" &&
      url.pathname === path &&
      !url.hash &&
      !url.username &&
      !url.password,
  )
  const params = url.searchParams
  check([...params].length === 3 && ["Expires", "Signature", "Key-Pair-Id"].every(k => params.get(k)))
  return value
}
export function validateView(v: Record<string, unknown>) {
  const cdn = origin(v.cdnOrigin)
  check(cdn && cdn !== service)
  check(Object.keys(v).sort().join() === "cdnOrigin,expiresIn,id,label,module,release,slot,v")
  check(
    v.v === 1 &&
      v.id === "private-view" &&
      v.slot === "rotation.editor" &&
      typeof v.release === "string" &&
      id.test(v.release),
  )
  check(typeof v.label === "string" && v.label.trim() && v.label.length <= 80 && !/[<>\p{Cc}\p{Cf}]/u.test(v.label))
  check(typeof v.expiresIn === "number" && Number.isInteger(v.expiresIn) && v.expiresIn > 0 && v.expiresIn <= 120)
  const url = signed(v.module, cdn, "/" + v.release + "/viewer.mjs")
  return { url, cdn, label: v.label, release: v.release, until: Date.now() + 1000 * v.expiresIn }
}
type View = ReturnType<typeof validateView>
type State = { view?: View; status: "off" | "loading" | "restoring" | "ready" | "denied" | "retry"; retryAt?: number }
let state: State = { status: configured && pendingAccess ? "restoring" : "off" }
const listeners = new Set<() => void>()
function publish(next: State) {
  state = next
  listeners.forEach(f => f())
}
function subscribe(f: () => void) {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}
export const useAccess = () => useSyncExternalStore(subscribe, () => state)
let bearer: string | undefined
let lifetime = new AbortController()
let expires = 0
let timer: number | undefined
let idle = false
const cache = new Map<string, { value: unknown; bytes: number }>()
function end(status: State["status"]) {
  idle = false
  lifetime.abort()
  cache.clear()
  inflight = undefined
  lifetime = new AbortController()
  clearTimeout(timer)
  bearer = undefined
  expires = 0
  publish({ status })
}
export function logout() {
  const token = bearer
  rememberUntil()
  end("off")
  discardVerifier()
  if (token)
    void fetch(service + "/v1/session", {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      credentials: "include",
      redirect: "error",
      referrerPolicy: "no-referrer",
      keepalive: true,
    }).catch(() => {})
}
function arm() {
  const delay = Math.min(900000, expires - Date.now())
  check(delay > 0)
  clearTimeout(timer)
  timer = window.setTimeout(expire, delay)
}
function expire() {
  if (rememberedMode() !== "silent") return end("denied")
  end("off")
  idle = true
}
export function wake() {
  if (!idle) return
  idle = false
  if (rememberedMode() === "silent") void redeem({ mode: "resume" })
}
class HttpFailure extends Error {
  constructor(status: number) {
    super("Access request failed")
    this.status = status
  }
  status: number
}
async function request(path: string, body?: object, signal?: AbortSignal) {
  check(configured)
  const session = lifetime
  const headers = new Headers()
  if (bearer) headers.set("Authorization", "Bearer " + bearer)
  if (body) headers.set("Content-Type", "application/json")
  const response = await fetch(service + path, {
    headers,
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    redirect: "error",
    cache: "no-store",
    credentials: path === "/v1/session" ? "include" : "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.any([session.signal, AbortSignal.timeout(15000), ...(signal ? [signal] : [])]),
  })
  session.signal.throwIfAborted()
  if (!response.ok) {
    if ([401, 403].includes(response.status)) {
      if (path === "/v1/session" || response.status === 403) rememberUntil()
      if (response.status === 401 && bearer && rememberedMode() === "silent" && state.status !== "restoring") {
        expire()
        wake()
      } else end("denied")
    }
    if (response.status === 429 || response.status === 503) {
      const delay = Math.max(1, Math.min(300, Number(response.headers.get("Retry-After")) || 5))
      publish({ status: "retry", retryAt: Date.now() + delay * 1000 })
    }
    throw new HttpFailure(response.status)
  }
  const value = await response.json()
  session.signal.throwIfAborted()
  if (bearer) arm()
  return value
}
export async function beginLogin(mode: "login" | "remember" | "resume" = "login") {
  if (!configured || bearer) return
  publish({ status: mode === "resume" ? "restoring" : "loading" })
  try {
    const challenge = await createChallenge()
    const { start } = await request("/v1/login", mode === "login" ? { challenge } : { challenge, mode })
    check(
      typeof start === "string" &&
        start.startsWith(service + "/v1/start?code=") &&
        isHandle(start.slice((service + "/v1/start?code=").length)),
    )
    if (mode === "resume") window.location.replace(start)
    else window.location.assign(start)
  } catch {
    discardVerifier()
    if (state.status === "loading" || state.status === "restoring") publish({ status: "retry" })
  }
}
export async function redeem(handoff: { ticket: string; verifier: string } | { mode: "resume" } | null) {
  if (!handoff || !configured) {
    end("denied")
    return
  }
  end("restoring")
  const session = lifetime
  try {
    const { session: token, expiresIn, rememberUntil: until } = await request("/v1/session", handoff)
    check(isHandle(token) && Number.isInteger(expiresIn) && expiresIn > 0 && expiresIn <= 3600)
    bearer = token
    rememberUntil(until)
    expires = Date.now() + expiresIn * 1000
    arm()
    await refresh()
  } catch {
    if (session === lifetime && state.status === "restoring") end("retry")
  }
}
let inflight: Promise<View> | undefined
export function refresh() {
  if (!bearer) return Promise.reject(new Error("Login required"))
  if (inflight) return inflight
  const session = lifetime
  const load = async () => {
    try {
      const data = await request("/v1/view?host=1&includeCdn=1&locale=" + encodeURIComponent(getLocale()))
      session.signal.throwIfAborted()
      const view = validateView(data)
      if (state.view?.release !== view.release || state.view.cdn !== view.cdn) cache.clear()
      publish({ status: "ready", view })
      return view
    } catch (e) {
      if (session === lifetime && state.status !== "retry") publish({ status: "retry" })
      throw e
    }
  }
  const task = load().finally(() => {
    if (inflight === task) inflight = undefined
  })
  inflight = task
  return task
}
export function accessActive() {
  return !!bearer
}
export function resume() {
  if (!bearer) return wake()
  if (Date.now() >= expires) {
    expire()
    return wake()
  }
  void refresh().catch(() => {})
}
async function bytes(res: Response, size: number) {
  check(res.ok && res.body && size >= 28 && size <= 4 * 1024 * 1024)
  const buffer = new Uint8Array(size)
  const reader = res.body.getReader()
  let n = 0
  try {
    while (true) {
      // Each read depends on the previous byte count and the stream end marker.
      // eslint-disable-next-line no-await-in-loop
      const { value, done } = await reader.read()
      if (done) break
      check(n + value.length <= size)
      buffer.set(value, n)
      n += value.length
    }
    check(n === size)
    return buffer
  } finally {
    await reader.cancel()
  }
}
async function download({ release, cdn }: View, pack: string, signal: AbortSignal) {
  check(typeof pack === "string" && id.test(pack))
  async function attempt() {
    const g = await request("/v1/grants", { release, pack }, signal)
    check(
      g.release === release &&
        g.pack === pack &&
        g.schema === 1 &&
        isHandle(g.key) &&
        /^[a-f0-9]{64}$/.test(g.digest) &&
        Number.isInteger(g.size) &&
        Number.isInteger(g.decoded) &&
        g.decoded > 0 &&
        g.decoded <= 16 * 1024 * 1024,
    )
    const url = signed(g.url, cdn, "/" + release + "/" + g.digest + ".bin")
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    })
    if (response.status === 403 && Number(new URL(url).searchParams.get("Expires")) * 1000 <= Date.now() + 1000)
      return undefined
    const data = await bytes(response, g.size)
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data))
    check(Array.from(hash, x => x.toString(16).padStart(2, "0")).join("") === g.digest)
    return { data, key: g.key, decoded: g.decoded, pack, release }
  }
  const result = (await attempt()) ?? (await attempt())
  if (!result) throw new Error("Download expired")
  return result
}
type Decode = (grant: Awaited<ReturnType<typeof download>>, signal: AbortSignal) => Promise<unknown>
export async function openExtension(
  signal: AbortSignal,
  mount: (module: unknown, load: (id: string, decode: Decode) => Promise<unknown>) => Promise<() => void>,
) {
  const session = lifetime
  const active = AbortSignal.any([signal, session.signal])
  async function attempt(retry: boolean): Promise<() => void> {
    active.throwIfAborted()
    const view = state.view && state.view.until > Date.now() + 3000 && !retry ? state.view : await refresh()
    active.throwIfAborted()
    const batch = new AbortController()
    const loading = AbortSignal.any([active, batch.signal])
    try {
      const module = await import(/* @vite-ignore */ view.url)
      active.throwIfAborted()
      return await mount(module, async (id, decode) => {
        loading.throwIfAborted()
        const hit = cache.get(id)
        if (hit) {
          cache.delete(id)
          cache.set(id, hit)
          return hit.value
        }
        const grant = await download(view, id, loading)
        const value = await decode(grant, loading)
        loading.throwIfAborted()
        check(state.view?.release === view.release && state.view.cdn === view.cdn)
        let total = grant.decoded
        for (const entry of cache.values()) total += entry.bytes
        for (const [key, entry] of cache) {
          if (total <= 64 * 1024 * 1024) break
          cache.delete(key)
          total -= entry.bytes
        }
        cache.set(id, { value, bytes: grant.decoded })
        return value
      })
    } catch (error) {
      batch.abort()
      cache.clear()
      if (!retry && ((error instanceof HttpFailure && error.status === 409) || Date.now() >= view.until))
        return attempt(true)
      throw error
    }
  }
  return attempt(false)
}
