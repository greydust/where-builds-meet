import type { RotationSimulationBundle } from "./rotationCalculator"
import type { SimulationRequest, SimulationWorkerMessage } from "./simulationBatches"
import type { SimulationSummary } from "./simulationCalculator"

export type SimulationTask<Result = SimulationSummary> = { promise: Promise<Result>; cancel: () => void }
export type SimulationProgressUpdate = (completed: number, total: number) => void
export const simulationCancelledMessage = "Simulation cancelled"

let requestId = 0

/** Every worker belongs to one disposable task, separate from the editor pool. */
export function startSimulation(
  bundle: RotationSimulationBundle,
  runCount: number,
  onProgress: SimulationProgressUpdate,
  seed?: number,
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
    function launch(count: number, workerSeed?: number, helper?: SimulationRequest["helper"]) {
      try {
        const worker = new Worker(new URL("./simulationWorker.ts", import.meta.url), { type: "module" })
        workers.add(worker)
        worker.addEventListener("message", ({ data }: MessageEvent<SimulationWorkerMessage>) => {
          if (settled || data.id !== id) return
          switch (data.type) {
            case "helper":
              launch(data.runCount, data.seed, data.helper)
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
          { id, bundle, runCount: count, seed: workerSeed, helper } satisfies SimulationRequest,
          helper ? [helper.port] : [],
        )
      } catch (error) {
        fail(error instanceof Error ? error : new Error("Simulation worker failed"))
      }
    }
    launch(runCount, seed)
  })
  return { promise, cancel: () => fail(new Error(simulationCancelledMessage)) }
}

/** Run the same sample count for each snapshot, with one disposable simulation task active at a time. */
export function startSimulationComparison(
  current: RotationSimulationBundle,
  planned: RotationSimulationBundle,
  runCount: number,
  onProgress: SimulationProgressUpdate,
): SimulationTask<{ current: number; planned: number }> {
  const seed = Math.floor(Math.random() * 0x100000000)
  const total = runCount * 2
  let cancelled = false
  let task = startSimulation(current, runCount, completed => onProgress(completed, total), seed)
  const promise = task.promise.then(async currentSummary => {
    if (cancelled) throw new Error(simulationCancelledMessage)
    task = startSimulation(planned, runCount, completed => onProgress(runCount + completed, total), seed)
    const plannedSummary = await task.promise
    return { current: currentSummary.averageDps, planned: plannedSummary.averageDps }
  })
  return {
    promise,
    cancel: () => {
      cancelled = true
      task.cancel()
    },
  }
}
