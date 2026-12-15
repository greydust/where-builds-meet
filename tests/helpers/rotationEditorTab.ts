import { act } from "react"
import { expect } from "vitest"

/**
 * Opens the rotation editor tab and waits for it to render.
 *
 * Wait for the real module import without advancing the fake clock. The initial
 * preview should already be requested when React finishes mounting the editor.
 */
export async function openRotationEditorTab(container: HTMLElement, openTab: () => Promise<void>) {
  await openTab()
  await act(async () => {
    await import("@/features/rotations/RotationEditorTab")
  })
  expect(container.querySelector(".rotation-editor-panel"), "the rotation editor did not finish loading").not.toBeNull()
}
