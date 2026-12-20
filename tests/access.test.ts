// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"

import { rememberedMode, rememberUntil, shouldRestore, takeReturn } from "@/access/redirect"
import { validateView } from "@/access/session"

const origin = "https://static.example.org"
const url = origin + "/r1/viewer.mjs?Expires=1999999999&Signature=abc&Key-Pair-Id=signer"
const descriptor = {
  slot: "rotation.editor",
  v: 1,
  id: "private-view",
  label: "Example",
  cdnOrigin: origin,
  module: url,
  release: "r1",
  expiresIn: 120,
}
const ticket = "t".repeat(43)
const verifier = "v".repeat(43)
const key = "wbm.access.verifier"

afterEach(() => {
  history.replaceState(null, "", "/")
  sessionStorage.clear()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

it("replaces the old top-level handoff hint only after the new cookie exchange", () => {
  const until = Math.floor(Date.now() / 1000) + 100
  localStorage.setItem("wbm.access.rememberUntil", String(until * 1000))
  expect(rememberedMode()).toBe("legacy")
  rememberUntil(until)
  expect(rememberedMode()).toBe("silent")
  expect(localStorage.length).toBe(1)
  rememberUntil()
  expect(rememberedMode()).toBeUndefined()
})

it("resumes a remembered browser on reload and after idle without navigating or keeping idle sessions alive", async () => {
  vi.useFakeTimers()
  vi.stubEnv("VITE_ACCESS_ORIGIN", "https://api.example.org")
  history.replaceState(null, "", "/?tab=rotations")
  const until = Math.floor(Date.now() / 1000) + 86400
  rememberUntil(until)
  vi.resetModules()
  const access = await import("@/access/session")
  const calls: string[] = []
  const requests: RequestInit[] = []
  let denied = false
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    calls.push(path)
    requests.push(init)
    if (path === "/v1/session") {
      if (denied) return new Response(null, { status: 401 })
      return Response.json({ session: ticket, rememberUntil: until, expiresIn: 3600 })
    }
    if (path === "/v1/view" && new URL(url).searchParams.get("includeCdn") !== "1") {
      return new Response(null, { status: 400 })
    }
    return Response.json(descriptor)
  })
  await access.redeem({ mode: "resume" })
  expect(access.accessActive()).toBe(true)
  expect(requests[0].credentials).toBe("include")
  expect(JSON.parse(String(requests[0].body))).toEqual({ mode: "resume" })
  expect(requests[1].credentials).toBe("omit")
  expect(new Headers(requests[1].headers).get("authorization")).toBe("Bearer " + ticket)
  await vi.advanceTimersByTimeAsync(900001)
  expect(access.accessActive()).toBe(false)
  expect(calls).toEqual(["/v1/session", "/v1/view"])
  access.wake()
  access.wake()
  await vi.advanceTimersByTimeAsync(0)
  expect(access.accessActive()).toBe(true)
  expect(calls).toEqual(["/v1/session", "/v1/view", "/v1/session", "/v1/view"])
  denied = true
  await vi.advanceTimersByTimeAsync(900001)
  access.resume()
  await vi.advanceTimersByTimeAsync(0)
  expect(access.accessActive()).toBe(false)
  expect(shouldRestore()).toBe(false)
  expect(location.search).toBe("?tab=rotations")
  expect(calls).toHaveLength(5)
})

it("resumes only remembered visits to the invitation or rotation editor and drops the hint on sign-out", async () => {
  history.replaceState(null, "", "/#/internal")
  expect(shouldRestore()).toBe(false)
  const expiry = Math.floor(Date.now() / 1000) + 30 * 86400
  rememberUntil(expiry)
  expect(shouldRestore()).toBe(true)
  expect(Object.values(localStorage)).toEqual([String(expiry * 1000)])
  for (const route of ["/", "/?tab=rotations#shared", "/?tab=rotations&other=1", "/#/internal/return?ticket=test"]) {
    history.replaceState(null, "", route)
    expect(shouldRestore()).toBe(false)
  }
  history.replaceState(null, "", "/?tab=rotations")
  expect(shouldRestore()).toBe(true)
  const access = await import("@/access/session")
  access.logout()
  expect(shouldRestore()).toBe(false)
})

it("does not redirect in a loop if the server no longer recognizes a remembered browser", () => {
  rememberUntil(Math.floor(Date.now() / 1000) + 60)
  history.replaceState(null, "", "/#/internal/return?error=expired")
  takeReturn()
  expect(location.hash).toBe("#/internal")
  expect(shouldRestore()).toBe(false)
})

it("exchanges only a matching invitation fragment and immediately removes the ticket and verifier", () => {
  history.replaceState(null, "", "/base/?tab=rotations#/internal/return?ticket=" + ticket)
  sessionStorage.setItem(key, JSON.stringify({ verifier, expires: Date.now() + 10000 }))
  expect(takeReturn()).toEqual({ ticket, verifier })
  expect(location.hash).toBe("#/internal")
  expect(location.search).toBe("?tab=rotations")
  expect(sessionStorage.getItem(key)).toBeNull()
  expect(takeReturn()).toBeUndefined()
})
it("leaves shared links intact and rejects a stale redirect even before storage cleanup", () => {
  history.replaceState(null, "", "/#build=example")
  expect(takeReturn()).toBeUndefined()
  expect(location.hash).toBe("#build=example")
  history.replaceState(null, "", "/#/internal/return?ticket=" + ticket)
  sessionStorage.setItem(key, JSON.stringify({ verifier, expires: Date.now() - 1 }))
  expect(takeReturn()).toBeNull()
  expect(sessionStorage.getItem(key)).toBeNull()
})
it("refuses unexpected executable origins, paths and extra fields", () => {
  expect(validateView(descriptor).url).toBe(url)
  for (const patch of [
    { v: 2 },
    { cdnOrigin: undefined },
    { cdnOrigin: origin + "/" },
    { cdnOrigin: "http://static.example.org" },
    { html: "example" },
    { slot: "a" },
    { release: "../r1" },
    { label: "<b>ok</b>" },
    { expiresIn: 121 },
    { module: url.replace("https:", "http:") },
    { module: url.replace(".org", ".org.evil") },
    { module: url.replace("r1", "r2") },
    { module: url.replace("viewer.mjs", "other.mjs") },
    { module: url.split("?")[0] },
    { module: url + "&unknown=arg" },
  ])
    expect(() => validateView({ ...descriptor, ...patch })).toThrow("Invalid access response")
})
it("makes no network calls with the service origin missing", async () => {
  vi.stubEnv("VITE_ACCESS_ORIGIN", "")
  vi.resetModules()
  const access = await import("@/access/session")
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal("fetch", request)
  try {
    expect(access.configured).toBe(false)
    await access.beginLogin()
    await access.redeem({ ticket, verifier })
    expect(access.accessActive()).toBe(false)
    expect(request).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllEnvs()
  }
})
