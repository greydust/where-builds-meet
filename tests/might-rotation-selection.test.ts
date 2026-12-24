// @vitest-environment jsdom
import { expect, it } from "vitest"

import { activeRotationByPathStorageKey } from "@/application/persistence/keys"
import { setPersistentItem } from "@/persistentStorage"
import { useRotationStore } from "@/stores/rotationStore"

it.each([
  ["dummy-1-min", "dummy-1-min-iv", true],
  ["dummy-1-min-practical", "dummy-1-min", false],
] as const)("preserves the Vitality mode of saved Might selection %s across reloads", (saved, current, infinite) => {
  setPersistentItem(activeRotationByPathStorageKey, JSON.stringify({ stonesplitMight: saved }))
  const store = useRotationStore.getState()
  store.initialise("stonesplitMight")
  const { activeRotationIdsByPath, entries } = useRotationStore.getState()
  expect(activeRotationIdsByPath.stonesplitMight).toBe(current)
  expect(entries.find(entry => entry.id === current)?.rotation.infiniteVitality).toBe(infinite)
  store.selectRotationForPath("custom-rotation", "stonesplitMight")
  store.selectRotationForPath(current, "stonesplitMight")
  store.initialise("stonesplitMight")
  expect(useRotationStore.getState().activeRotationIdsByPath.stonesplitMight).toBe(current)
})
