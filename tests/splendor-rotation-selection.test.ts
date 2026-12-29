// @vitest-environment jsdom
import { expect, it } from "vitest"

import { defaultRotationIdForPath } from "@/application/gameData/paths"
import { activeRotationByPathStorageKey } from "@/application/persistence/keys"
import { useRotationStore } from "@/stores/rotationStore"

it.each(["dummy-1-min-81-waves", "dummy-1-min-84-waves-25ms"])(
  "restores %s as the Splendor default without changing other paths",
  legacyId => {
    sessionStorage.setItem(
      activeRotationByPathStorageKey,
      JSON.stringify({ bellstrikeSplendor: legacyId, bellstrikeUmbra: "custom-rotation" }),
    )
    useRotationStore.getState().initialise("bellstrikeSplendor")
    const { activeRotationIdsByPath, entries } = useRotationStore.getState()
    expect(activeRotationIdsByPath).toEqual({
      bellstrikeSplendor: defaultRotationIdForPath("bellstrikeSplendor"),
      bellstrikeUmbra: "custom-rotation",
    })
    expect(entries.some(entry => entry.id === activeRotationIdsByPath.bellstrikeSplendor)).toBe(true)
  },
)
