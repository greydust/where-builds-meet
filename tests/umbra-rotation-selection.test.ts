// @vitest-environment jsdom
import { expect, it } from "vitest"

import { defaultRotationIdForPath } from "@/application/gameData/paths"
import { activeRotationByPathStorageKey } from "@/application/persistence/keys"
import { useRotationStore } from "@/stores/rotationStore"

it("restores the retired 20 ms Umbra selection as the default without changing other paths", () => {
  sessionStorage.setItem(
    activeRotationByPathStorageKey,
    JSON.stringify({ bellstrikeUmbra: "dummy-1-min-42-bb-20ms", bellstrikeSplendor: "custom-rotation" }),
  )
  useRotationStore.getState().initialise("bellstrikeUmbra")
  const { activeRotationIdsByPath, entries } = useRotationStore.getState()
  expect(activeRotationIdsByPath).toEqual({
    bellstrikeUmbra: defaultRotationIdForPath("bellstrikeUmbra"),
    bellstrikeSplendor: "custom-rotation",
  })
  expect(entries.some(entry => entry.id === activeRotationIdsByPath.bellstrikeUmbra)).toBe(true)
})
