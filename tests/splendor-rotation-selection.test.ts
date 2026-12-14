// @vitest-environment jsdom
import { expect, it } from "vitest"

import { defaultRotationIdForPath } from "@/application/gameData/paths"
import { activeRotationByPathStorageKey } from "@/application/persistence/keys"
import { useRotationStore } from "@/stores/rotationStore"

it("restores the retired 25 ms Splendor selection as the default without changing other paths", () => {
  sessionStorage.setItem(
    activeRotationByPathStorageKey,
    JSON.stringify({ bellstrikeSplendor: "dummy-1-min-84-waves-25ms", bellstrikeUmbra: "custom-rotation" }),
  )
  useRotationStore.getState().initialise("bellstrikeSplendor")
  const { activeRotationIdsByPath, entries } = useRotationStore.getState()
  expect(activeRotationIdsByPath).toEqual({
    bellstrikeSplendor: defaultRotationIdForPath("bellstrikeSplendor"),
    bellstrikeUmbra: "custom-rotation",
  })
  expect(entries.some(entry => entry.id === activeRotationIdsByPath.bellstrikeSplendor)).toBe(true)
})
