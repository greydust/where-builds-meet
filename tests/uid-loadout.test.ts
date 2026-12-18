import { afterEach, expect, it, vi } from "vitest"

import { lookupUidLoadout } from "@/application/uidLoadout"
import { mergeImportedBuildState } from "@/gear"
import type { WeaponId } from "@/types"

const uid = "90071992547409931234"
const signal = new AbortController().signal
const weapons: [WeaponId, WeaponId] = ["thundercry", "stormbreaker"]
const combatPlan = { mainMartialArt: 20701, secondaryMartialArt: "20501", innerWaySlots: { 1: 42, 2: "81", 4: 1 } }

afterEach(() => vi.unstubAllGlobals())

it("preserves leading zeros in the lookup path", async () => {
  const request = vi.fn<typeof fetch>(async () =>
    Response.json({ uid: "0023136966", region: "EU", gear: [], combatPlan }),
  )
  vi.stubGlobal("fetch", request)
  const { preview } = await lookupUidLoadout("0023136966", weapons, signal)
  expect(preview.exportValue.builds[0].name).toBe("UID 0023136966 Import")
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({ pathname: "/v1/loadouts/0023136966" }),
    expect.anything(),
  )
})

it.each(["", "0000000000", "000000000000000000001", "00a1"])("rejects invalid UID %j before lookup", async value => {
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal("fetch", request)
  await expect(lookupUidLoadout(value, weapons, signal)).rejects.toMatchObject({ kind: "invalidUid" })
  expect(request).not.toHaveBeenCalled()
})

it.each(["EU", "HMT", "NA_WEST", "GLOBAL"])(
  "imports gear, the combat plan, and set suffixes for a %s UID",
  async region => {
    const gear = [
      {
        slot: "1",
        itemId: "9007199254740999",
        baseAttributes: { 15: 65, 16: 151 },
        affixes: [{ affixId: "110101", value: 53.125 }],
        suffixId: "7",
      },
      {
        slot: "2",
        itemId: "9007199254741001",
        baseAttributes: { 15: 59, 16: 136 },
        affixes: [{ affixId: "110101", value: 47 }],
        suffixId: "7",
      },
      {
        slot: "3",
        itemId: "1200000",
        baseAttributes: { 9: 5774, 38: 22 },
        affixes: [{ affixId: "120103", value: 0.067868 }],
        suffixId: null,
      },
      { slot: "4", itemId: "1300000", baseAttributes: {}, affixes: [], suffixId: null },
      { slot: "9", itemId: "2150001", baseAttributes: {}, affixes: [], suffixId: "45" },
      { slot: "21", itemId: "2110001", baseAttributes: {}, affixes: [], suffixId: "45" },
      { slot: "105", itemId: "2402001", baseAttributes: {}, affixes: [], suffixId: null },
    ]
    const fetchMock = vi.fn<() => Promise<Response>>(async () => Response.json({ uid, region, gear, combatPlan }))
    vi.stubGlobal("fetch", fetchMock)
    const { preview: imported } = await lookupUidLoadout(uid, weapons, signal)

    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: `/v1/loadouts/${uid}` }),
      expect.objectContaining({ credentials: "omit", headers: { Accept: "application/json" } }),
    )
    expect(imported.gearCount).toBe(3)
    expect(imported.warnings).toEqual([expect.stringContaining("1300000")])

    const merged = mergeImportedBuildState({ entries: [], activeBuildId: "", gearItems: [] }, imported.exportValue)
    expect(merged.importedBuildCount).toBe(1)
    expect(merged.importedGearCount).toBe(3)
    const { entries, gearItems } = merged.state
    const [build] = entries
    expect(build.name).toBe(`UID ${uid} Import`)
    expect(build.martialArts).toEqual(["infernalTwinblades", "mortalRopeDart"])
    const itemInSlot = (slot: "leftWeapon" | "rightWeapon" | "helmet") =>
      gearItems.find(item => item.id === build.equipped?.[slot])
    expect(itemInSlot("leftWeapon")).toMatchObject({
      level: 96,
      rarity: "Purple",
      baseAffix: { key: "minPhys", value: 47 },
    })
    expect(itemInSlot("rightWeapon")).toMatchObject({
      level: 96,
      rarity: "Gold",
      baseAffix: { key: "minPhys", value: 53.125 },
    })
    expect(itemInSlot("helmet")?.baseAffix).toEqual({ key: "precision", value: 0.067868 })
    expect(build.setup).toMatchObject({
      innerWays: [
        { innerWay: "BitterSeasons", tier: "T6" },
        { innerWay: "MoraleChant", tier: "T6" },
        { innerWay: "", tier: "T6" },
        { innerWay: "WindBeneathWings", tier: "T6" },
      ],
      weaponSets: { RainWhisper: 2 },
      bowRingSet: "Critical",
    })
  },
)

it("keeps an empty gear snapshot from applying simulator default Inner Ways or set bonuses", async () => {
  const fetchMock = vi.fn<() => Promise<Response>>(async () =>
    Response.json({
      uid,
      region: "EU",
      gear: [],
      combatPlan: { ...combatPlan, secondaryMartialArt: null, innerWaySlots: null },
    }),
  )
  vi.stubGlobal("fetch", fetchMock)
  const { preview: imported } = await lookupUidLoadout(uid, weapons, signal)
  expect(imported.weapons).toContain("mortalRopeDart")
  expect(imported.gearCount).toBe(0)
  const [build] = imported.exportValue.builds
  expect(build.setup.innerWays.every(({ innerWay }) => innerWay === "")).toBe(true)
  expect(Object.values(build.setup.weaponSets).every(tier => tier === 0)).toBe(true)
  expect(build.setup.bowRingSet).toBe("None")
})

it("validates the request and rejects gateway data and a response for a different character", async () => {
  const fetchMock = vi
    .fn<() => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ uid: "1234", region: "EU", gear: [], combatPlan }))
    .mockResolvedValueOnce(Response.json({ status: "ok" }))
  vi.stubGlobal("fetch", fetchMock)

  await expect(lookupUidLoadout("12e2", weapons, signal)).rejects.toMatchObject({ kind: "invalidUid" })
  expect(fetchMock).not.toHaveBeenCalled()
  await expect(lookupUidLoadout(uid, weapons, signal)).rejects.toMatchObject({ kind: "unavailable" })
  await expect(lookupUidLoadout(uid, weapons, signal)).rejects.toMatchObject({ kind: "unavailable" })
})

it.each([
  { status: 400, kind: "invalidUid", retryAfterSeconds: 0 },
  { status: 403, kind: "unavailable", retryAfterSeconds: 0 },
  { status: 404, kind: "notFound", retryAfterSeconds: 0 },
  { status: 422, kind: "unavailable", retryAfterSeconds: 0 },
  { status: 429, kind: "retryLater", retryAfterSeconds: 2 },
  { status: 429, kind: "retryLater", header: "5", retryAfterSeconds: 5 },
  { status: 503, kind: "retryLater", retryAfterSeconds: 60 },
  { status: 502, kind: "unavailable", retryAfterSeconds: 0 },
])(
  "handles a $status lookup response with Retry-After $header",
  async ({ status, kind, header, retryAfterSeconds }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn<() => Promise<Response>>(
        async () => new Response("Gateway response", { status, headers: header ? { "Retry-After": header } : {} }),
      ),
    )
    await expect(lookupUidLoadout(uid, weapons, signal)).rejects.toMatchObject({ kind, retryAfterSeconds })
  },
)
it("treats tokenless success after a challenge as a public lookup", async () => {
  const fetchMock = vi
    .fn<() => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ challenge: "private", code: "WBM0123456789AB" }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ uid, region: "EU", gear: [], combatPlan }))
  vi.stubGlobal("fetch", fetchMock)
  const challenge = await lookupUidLoadout(uid, weapons, signal).catch(error => error)
  await expect(lookupUidLoadout(uid, weapons, signal, challenge)).resolves.toMatchObject({ verified: false })
})

it("keeps the public code separate from the private challenge and remembers the grant per UID", async () => {
  const storage = new Map<string, string>()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  const response = {
    uid,
    region: "EU",
    gear: [{ slot: "9", itemId: "2150001", baseAttributes: {}, affixes: [], suffixId: null }],
    combatPlan,
  }
  const fetchMock = vi
    .fn<(url: URL, options: { headers: Record<string, string> }) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ challenge: "private", code: "WBM0123456789AB" }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ error: "profile_mismatch" }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ ...response, verificationToken: "grant" }))
    .mockResolvedValueOnce(Response.json(response))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
  vi.stubGlobal("fetch", fetchMock)
  const challenge = await lookupUidLoadout(uid, weapons, signal).catch(error => error)
  expect(challenge.code).toBe("WBM0123456789AB")
  await expect(lookupUidLoadout(uid, weapons, signal, challenge)).rejects.toMatchObject({ kind: "mismatch" })
  expect(storage.size).toBe(0)
  const verified = await lookupUidLoadout(uid, weapons, signal, challenge)
  expect(JSON.stringify(verified.preview.exportValue)).not.toMatch(/private|grant|verificationToken/)
  expect(verified.verified).toBe(true)
  await lookupUidLoadout(uid, weapons, signal)
  await expect(lookupUidLoadout("123", weapons, signal)).rejects.toMatchObject({ kind: "notFound" })
  for (const [url] of fetchMock.mock.calls) expect(url.href).not.toMatch(/private|grant/)
  expect(fetchMock.mock.calls.map(([, options]) => options.headers["X-WBM-Verification"])).toEqual([
    undefined,
    "private",
    "private",
    "grant",
    undefined,
  ])
})
