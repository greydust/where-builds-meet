import { serverName } from "@/application/server"

import type { RotationSimulationBundle } from "./rotationCalculator"
import type { SimulationRequest, SimulationWorkerMessage } from "./simulationBatches"
import type { SimulationSummary } from "./simulationCalculator"

export type SimulationTask = { promise: Promise<SimulationSummary>; cancel: () => void }

let requestId = 0

/** Every worker belongs to one disposable task, separate from the editor pool. */
export function startSimulation(
  bundle: RotationSimulationBundle,
  runCount: number,
  onProgress: (completed: number, total: number) => void,
): SimulationTask {
  const id = ++requestId
  const workers = new Set<Worker>()
  let completed = 0
  let settled = false
  let rejectTask: (error: Error) => void = () => {}
  const finish = () => {
    settled = true
    for (const worker of workers) worker.terminate()
    workers.clear()
  }
  const fail = (error: Error) => {
    if (settled) return
    finish()
    rejectTask(error)
  }
  const promise = new Promise<SimulationSummary>((resolve, reject) => {
    rejectTask = reject
    const report = (increment: number) => {
      completed += increment
      onProgress(completed, runCount)
    }
    function launch(count: number, helper?: SimulationRequest["helper"]) {
      try {
        const worker = new Worker(new URL("./simulationWorker.ts", import.meta.url), {
          type: "module",
          name: serverName,
        })
        workers.add(worker)
        worker.addEventListener("message", ({ data }: MessageEvent<SimulationWorkerMessage>) => {
          if (settled || data.id !== id) return
          switch (data.type) {
            case "helper":
              launch(data.runCount, data.helper)
              break
            case "progress":
              report(data.increment)
              break
            case "error":
              fail(new Error(data.error))
              break
            case "complete":
              // Port delivery can precede the last helper's progress message.
              finish()
              if (completed < runCount) report(runCount - completed)
              resolve(data.summary)
              break
          }
        })
        worker.addEventListener("error", event => fail(new Error(event.message || "Simulation worker failed")))
        worker.addEventListener("messageerror", () =>
          fail(new Error("Simulation worker returned an unreadable result")),
        )
        worker.postMessage(
          { id, bundle, runCount: count, helper } satisfies SimulationRequest,
          helper ? [helper.port] : [],
        )
      } catch (error) {
        fail(error instanceof Error ? error : new Error("Simulation worker failed"))
      }
    }
    launch(runCount)
  })
  return { promise, cancel: () => fail(new Error("Simulation cancelled")) }
}
