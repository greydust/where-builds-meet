import { afterEach, expect, it, vi } from "vitest"

import { packBytes } from "@/access/packBytes"

afterEach(() => vi.unstubAllGlobals())

it("reuses verified ciphertext, replaces changed or damaged files and rejects bad downloads", async () => {
  vi.stubGlobal("location", { origin: "https://example.org" })
  let stored: Response | undefined
  const disk = {
    match: async () => stored?.clone(),
    put: async (_slot: string, response: Response) => {
      stored = response
    },
  }
  vi.stubGlobal("caches", { open: async () => disk })
  const body = new Uint8Array(32)
  const fetchPack = vi.fn<() => Promise<Response>>(async () => new Response(body))
  const digest = async () => Buffer.from(await crypto.subtle.digest("SHA-256", body)).toString("hex")
  const load = async () => packBytes("index", body.length, await digest(), fetchPack)
  await load()
  expect(await load()).toEqual(body)
  expect(fetchPack).toHaveBeenCalledTimes(1)
  body[0] = 1
  expect(await load()).toEqual(body)
  expect(fetchPack).toHaveBeenCalledTimes(2)
  stored = new Response(new Uint8Array(32), { headers: stored!.headers })
  expect(await load()).toEqual(body)
  expect(fetchPack).toHaveBeenCalledTimes(3)
  await expect(packBytes("index", 32, "0".repeat(64), fetchPack)).rejects.toThrow("Invalid pack")
  expect(await load()).toEqual(body)
  expect(fetchPack).toHaveBeenCalledTimes(4)
  vi.stubGlobal("caches", undefined)
  expect(await load()).toEqual(body)
  expect(fetchPack).toHaveBeenCalledTimes(5)
})
