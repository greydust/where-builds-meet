// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest"

import { activeBuildStorageKey, buildListStorageKey, loadBuildState, resolveBuildSetup } from "@/gear"

afterEach(() => localStorage.clear())
it.each([
  ["deluge-fully-relayed-max-hw", "deluge-fully-relayed-max-cs"],
  ["deluge-fully-relayed-min-rw", "deluge-fully-relayed-max-ib"],
  ["deluge-fully-relayed-min-ib", "deluge-fully-relayed-max-ib"],
  ["deluge-fully-relayed-max-rw", "deluge-fully-relayed-max-ib"],
  ["deluge-full-min-ew", "deluge-full-max-ib"],
])("migrates retired preset %s to %s and preserves custom builds", (oldId, newId) => {
  localStorage.setItem(
    buildListStorageKey,
    JSON.stringify({
      entries: [
        { id: oldId, name: "My preset label", isDefault: true, presetId: oldId },
        {
          id: "custom-deluge",
          name: "Saved custom build",
          martialArts: ["panaceaFan", "soulshadeUmbrella"],
          equipped: {},
          setup: { weaponSets: { RainWhisper: 4 } },
        },
      ],
      gearItems: [],
    }),
  )
  localStorage.setItem(activeBuildStorageKey, oldId)
  const state = loadBuildState()
  expect(state.activeBuildId).toBe(newId)
  expect(state.entries.find(entry => entry.id === newId)?.name).toBe("My preset label")
  expect(state.entries.some(entry => entry.id === oldId)).toBe(false)
  expect(state.entries.find(entry => entry.id === "custom-deluge")?.setup?.weaponSets.RainWhisper).toBe(4)
})

it("replaces the saved Hawkwing default label and equips Cloudshear", () => {
  const id = "deluge-fully-relayed-max-hw"
  localStorage.setItem(
    buildListStorageKey,
    JSON.stringify([{ id, isDefault: true, presetId: id, name: "Fully Relayed Max Hawkwing Build" }]),
  )
  localStorage.setItem(activeBuildStorageKey, id)
  const state = loadBuildState()
  const active = state.entries.find(entry => entry.id === state.activeBuildId)
  expect(active?.name).toBe("Fully Relayed Max Cloudshear Build")
  expect(resolveBuildSetup(active).weaponSets.Cloudshear).toBe(4)
})

it("keeps the existing Max Ivorybloom label when the retired Min entry appears first", () => {
  const min = "deluge-fully-relayed-min-ib"
  const max = "deluge-fully-relayed-max-ib"
  localStorage.setItem(
    buildListStorageKey,
    JSON.stringify([
      { id: min, isDefault: true, presetId: min, name: "Fully Relayed Min Ivorybloom Build" },
      { id: max, isDefault: true, presetId: max, name: "My Ivorybloom" },
    ]),
  )
  localStorage.setItem(activeBuildStorageKey, min)
  const state = loadBuildState()
  expect(state.activeBuildId).toBe(max)
  expect(state.entries.find(entry => entry.id === max)?.name).toBe("My Ivorybloom")
  expect(state.entries.some(entry => entry.id === min)).toBe(false)
})
