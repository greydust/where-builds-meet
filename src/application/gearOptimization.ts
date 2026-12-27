import { nanoid } from "nanoid"

import { serverName } from "@/application/server"
import {
  gearCalculationIdentity,
  gearSearchItemVersions,
  type GearSearchFailure,
  type GearSearchInput,
  type GearSearchProgress,
} from "@/calculations/gearOptimization"
import { duplicateGearItem, gearSlots, type GearItem } from "@/gear"
import { t } from "@/i18n"
import { dismissNotice, publishNotice } from "@/notices"
import { useGearOptimizationStore } from "@/stores/gearOptimizationStore"
import { useGearStore } from "@/stores/gearStore"
import { useSettingsStore } from "@/stores/settingsStore"

let worker: Worker | undefined

export function cancelGearOptimization(commitProgress = true) {
  const run = useGearOptimizationStore.getState().run
  worker?.terminate()
  worker = undefined
  useGearOptimizationStore.getState().setRun(undefined)
  if (!commitProgress || !run?.progress || run.progress.phase === "preparing") return
  const { input, progress } = run
  useGearStore.getState().updateBuildState(input.context.environment.pathId, state => {
    if (!state.entries.some(entry => entry.id === input.build.id)) return state
    const equipped = { ...progress.equipped }
    const winningIds = new Set(Object.values(equipped))
    const originalItems = input.items.filter(item => winningIds.has(item.id))
    const versions = gearSearchItemVersions({ ...input, items: originalItems })
    const versionsById = new Map(versions.map((itemVersions, index) => [itemVersions[0].id, index]))
    const copies: GearItem[] = []
    for (const slot of gearSlots) {
      const index = versionsById.get(equipped[slot] ?? "")
      if (index === undefined) continue
      const item = versions[index][progress.alternateRelay?.includes(slot) ? 1 : 0]
      if (!item || gearCalculationIdentity(item) === gearCalculationIdentity(originalItems[index])) continue
      const copy = duplicateGearItem(item, nanoid())
      equipped[slot] = copy.id
      copies.push(copy)
    }
    return {
      ...state,
      gearItems: copies.length ? [...state.gearItems, ...copies] : state.gearItems,
      entries: state.entries.map(entry => (entry.id === input.build.id ? { ...entry, equipped } : entry)),
    }
  })
}

export function startGearOptimization(input: GearSearchInput) {
  if (useGearOptimizationStore.getState().run || input.build.isDefault) return
  dismissNotice("gear-optimization")
  const snapshot = structuredClone(input)
  snapshot.timeLimitMinutes = useSettingsStore.getState().gearSearchMinutes
  delete snapshot.context.buildSetupOverrides
  const store = useGearOptimizationStore.getState()
  store.setRun({ input: snapshot })
  try {
    const currentWorker = new Worker(new URL("../calculations/gearOptimizationWorker.ts", import.meta.url), {
      type: "module",
      name: serverName,
    })
    worker = currentWorker
    const fail = (message: string) => {
      if (worker !== currentWorker) return
      cancelGearOptimization()
      publishNotice({ id: "gear-optimization", error: true, message })
    }
    currentWorker.onmessage = (
      event: MessageEvent<{ progress?: GearSearchProgress; error?: string; reason?: GearSearchFailure }>,
    ) => {
      if (worker !== currentWorker) return
      const { progress, error, reason } = event.data
      if (error) {
        switch (reason) {
          case "tooMany":
            fail(t("ui.buildTab.optimizationTooMany"))
            break
          case "tooLong":
            fail(t("ui.buildTab.optimizationTooLong"))
            break
          case "noCombinations":
            fail(t("ui.buildTab.optimizationNoCombinations"))
            break
          default:
            fail(error)
        }
        return
      }
      if (!progress) return
      store.setRun({ input: snapshot, progress })
      if (progress.phase === "completed") {
        cancelGearOptimization()
        publishNotice({ id: "gear-optimization", message: t("ui.buildTab.optimizationCompleted") })
      }
    }
    currentWorker.onerror = event => fail(event.message || t("ui.buildTab.optimizationFailed"))
    currentWorker.onmessageerror = () => fail(t("ui.buildTab.optimizationFailed"))
    currentWorker.postMessage(snapshot)
  } catch (error) {
    cancelGearOptimization()
    publishNotice({
      id: "gear-optimization",
      error: true,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}
