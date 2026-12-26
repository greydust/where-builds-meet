// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest"

import { rotationListStorageKey } from "@/application/persistence/keys"
import { initialRotationId, loadRotationEntries } from "@/application/persistence/rotations"
import { defaultRotationEntries } from "@/application/rotationCatalog"

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

it("loads saved presets without copying them when their catalog order changes", () => {
  const saved = defaultRotationEntries.map(entry => {
    const rotation = { ...entry.rotation } as typeof entry.rotation & { order?: number }
    delete rotation.order
    return { ...entry, rotation }
  })
  localStorage.setItem(rotationListStorageKey, JSON.stringify(saved))
  const loaded = loadRotationEntries()
  expect(loaded.filter(entry => !entry.isDefault)).toEqual([])
  expect(loaded.map(entry => entry.id)).toEqual(defaultRotationEntries.map(entry => entry.id))
})

it("restores the renamed ordinary Draught preset even when BP is listed first", () => {
  const bp = defaultRotationEntries.find(entry => entry.id === "draught-dummy-1-min-bp")!
  const ordinary = defaultRotationEntries.find(entry => entry.id === "draught-dummy-1-min")!
  expect(initialRotationId([bp, ordinary], "draught-dummy-1-min-10ms", ["skystrikeGauntlets", "rivenTwinblades"])).toBe(
    ordinary.id,
  )
})

it("restores Ascent IV as regular Ascent and preserves edited versions", () => {
  const regular = defaultRotationEntries.find(entry => entry.id === "ascent-dummy-1-min")!
  const nonTank = defaultRotationEntries.find(entry => entry.id === "ascent-dummy-1-min-non-tank")!
  const old = {
    ...regular,
    id: "ascent-dummy-1-min-iv",
    rotation: { ...regular.rotation, name: "Dummy 1 Min IV", infiniteVitality: true },
  }
  localStorage.setItem(rotationListStorageKey, JSON.stringify([old]))
  expect(loadRotationEntries().filter(entry => !entry.isDefault)).toEqual([])
  expect(initialRotationId([nonTank, regular], old.id, ["cangJiangHuMiao", "jiuQuLongJian"])).toBe(regular.id)
  localStorage.setItem(rotationListStorageKey, JSON.stringify([{ ...old, rotation: { ...old.rotation, ping: 25 } }]))
  expect(loadRotationEntries().filter(entry => !entry.isDefault)).toMatchObject([
    { rotation: { ping: 25, infiniteVitality: true } },
  ])
})
