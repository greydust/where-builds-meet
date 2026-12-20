import * as React from "react"
import { createRoot } from "react-dom/client"

import { formatNumber, interruptDescriptionText, skillDisplayName, skillNames } from "@/application/formatting"
import { weaponFamilyNames } from "@/application/gameData/martialArts"
import {
  allSkillDefinitions,
  withExpectedOutcomeBuffPlates,
  withExpectedDebuffPlates,
} from "@/application/gameData/skills"
import { regenerateResource } from "@/calculations/resourceRegeneration"
import { damagePerSecond } from "@/calculations/rotationMetrics"
import type { TimelineRow } from "@/calculations/rotationTimeline"
import { distanceAt } from "@/calculations/skillMovement"
import { gameText, getLocale, t } from "@/i18n"
import { visibleTimelineEffects } from "@/rotationDisplay"
import { migrateSkillTiming, skillCastDefinitions, skillInterruptPoint } from "@/skillInterrupts"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"
import { Tooltip } from "@/ui/Tooltip"

import { openExtension } from "./session"

// A trusted first-party module shares the host renderer. The snapshot is
// local to this editor revision. A different revision disposes the mount.
const bridge = {
  React,
  createRoot,
  Button,
  Dialog,
  Tooltip,
  formatNumber,
  interruptDescriptionText,
  skillDisplayName,
  skillNames,
  weaponFamilyNames,
  allSkillDefinitions,
  withExpectedOutcomeBuffPlates,
  withExpectedDebuffPlates,
  regenerateResource,
  damagePerSecond,
  distanceAt,
  gameText,
  t,
  visibleTimelineEffects,
  migrateSkillTiming,
  skillCastDefinitions,
  skillInterruptPoint,
}
type Selection = {
  timeline?: TimelineRow[]
  resources: readonly { resource: string; label: string }[]
  definitions: object
  targetType: string
  anchor: number
}
export function EditorExtension({ onClose, ...selection }: Selection & { onClose: () => void }) {
  const node = React.useRef<HTMLDivElement>(null)
  const [status, setStatus] = React.useState<"loading" | "error" | "ready">("loading")
  const [attempt, retry] = React.useReducer(n => n + 1, 0)
  const { timeline } = selection
  const latest = React.useRef({ selection, onClose })
  React.useLayoutEffect(() => {
    latest.current = { selection, onClose }
  })
  React.useEffect(() => {
    if (!timeline || !node.current) return
    const target = node.current
    const controller = new AbortController()
    const { signal } = controller
    let dispose: (() => void) | undefined
    setStatus("loading")
    void openExtension(signal, async (module, loadPack) => {
      if (!module || typeof module !== "object" || !("mount" in module) || typeof module.mount !== "function")
        throw new Error("Invalid extension")
      const release = await module.mount(target, {
        v: 1,
        locale: getLocale(),
        bridge,
        signal,
        loadPack,
        selection: Object.freeze({ ...latest.current.selection }),
        close: () => latest.current.onClose(),
        onError: () => {
          if (!signal.aborted) setStatus("error")
        },
      })
      if (typeof release !== "function") throw new Error("Missing cleanup")
      return release
    })
      .then(cleanup => {
        if (signal.aborted) {
          cleanup()
          return
        }
        dispose = cleanup
        setStatus("ready")
      })
      .catch(() => {
        if (!signal.aborted) setStatus("error")
      })
    return () => {
      controller.abort()
      if (dispose) queueMicrotask(dispose)
    }
  }, [timeline, attempt])
  return (
    <>
      <div ref={node} />
      {status !== "ready" && (
        <Dialog open label={t("ui.access.title")} onClose={onClose}>
          <output>{status === "loading" ? t("ui.access.loading") : t("ui.access.retry")}</output>
          <div className="dialog-actions">
            {status === "error" && <Button onClick={retry}>{t("ui.access.tryAgain")}</Button>}
            <Button variant="secondary" onClick={onClose}>
              {t("ui.app.close")}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
