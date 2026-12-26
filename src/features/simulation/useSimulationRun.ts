import { useCallback, useEffect, useRef, useState } from "react"

import type { RotationSimulationBundle } from "@/calculations/rotationCalculator"
import {
  simulationCancelledMessage,
  startSimulation,
  type SimulationProgressUpdate,
  type SimulationTask,
} from "@/calculations/simulationWorkerClient"
import { t } from "@/i18n"
import { dismissNotice, publishNotice } from "@/notices"

import { createSimulationRecord, type SimulationRecord } from "./simulationResults"

type SimulationRun = {
  bundle?: RotationSimulationBundle
  bundleKey?: string
  rotationName?: string
  buildName?: string
}

/** Track progress and cancel the active worker task when its simulation view unmounts. */
export function useSimulationTask<Result>(
  start: ((runCount: number, onProgress: SimulationProgressUpdate) => SimulationTask<Result>) | undefined,
  onComplete: (result: Result) => void,
  batches = 1,
) {
  const [progress, setProgress] = useState({ completed: 0, total: 100 })
  const [running, setRunning] = useState(false)
  const [error, setError] = useState("")
  const taskRef = useRef<SimulationTask<Result> | null>(null)

  useEffect(() => () => taskRef.current?.cancel(), [])

  async function run(count: string) {
    if (taskRef.current) {
      taskRef.current.cancel()
      return
    }
    const runCount = Number(count)
    const totalRuns = runCount * batches
    if (!start || !Number.isSafeInteger(runCount) || !Number.isSafeInteger(totalRuns) || runCount < 1) {
      setError(start ? t("ui.simulationTab.invalidCountError") : t("ui.simulationTab.rotationPreparingError"))
      return
    }
    setError("")
    dismissNotice("simulation")
    setProgress({ completed: 0, total: totalRuns })
    setRunning(true)
    const task = start(runCount, (completed, total) => setProgress({ completed, total }))
    taskRef.current = task
    try {
      onComplete(await task.promise)
    } catch (taskError) {
      if (taskError instanceof Error && taskError.message !== simulationCancelledMessage)
        publishNotice({ id: "simulation", error: true, message: taskError.message })
    } finally {
      if (taskRef.current === task) taskRef.current = null
      setRunning(false)
    }
  }

  return { progress, running, error, run }
}

export function useSimulationRun({ bundle, bundleKey, rotationName, buildName }: SimulationRun) {
  const [records, setRecords] = useState<SimulationRecord[]>([])
  const nextRecordId = useRef(1)
  const task = useSimulationTask(
    bundle ? (count, onProgress) => startSimulation(bundle, count, onProgress) : undefined,
    summary => {
      const record = createSimulationRecord(nextRecordId.current++, summary, { bundleKey, rotationName, buildName })
      setRecords(current => [record, ...current])
    },
  )

  const removeRecord = useCallback((id: number) => {
    setRecords(current => current.filter(record => record.id !== id))
  }, [])

  return { ...task, records, removeRecord }
}
