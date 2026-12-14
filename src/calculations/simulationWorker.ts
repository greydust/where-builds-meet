/// <reference lib="webworker" />

import { simulationBatches, type SimulationRequest, type SimulationWorkerMessage } from "./simulationBatches"
import {
  prepareSimulation,
  sampleSimulationRuns,
  summarizeSimulation,
  type SimulationRunResult,
} from "./simulationCalculator"

function send(message: SimulationWorkerMessage) {
  self.postMessage(message, message.type === "helper" ? [message.helper.port] : [])
}

/** The page owns worker lifetimes. Helpers send their unsorted results directly
 * to the first worker, keeping the combined sort and percentiles off the UI thread. */
async function simulate({ id, bundle, runCount, helper }: SimulationRequest) {
  const plan = helper?.plan ?? prepareSimulation(bundle)
  let last = 0
  const progress = (completed: number) => {
    send({ id, type: "progress", increment: completed - last })
    last = completed
  }
  if (helper) {
    const runs = sampleSimulationRuns(bundle, plan, runCount, Math.random, progress)
    helper.port.postMessage(runs)
    helper.port.close()
    return
  }
  const [own, ...others] = simulationBatches(plan.live, runCount, navigator.hardwareConcurrency ?? 2)
  const pending: Promise<SimulationRunResult[]>[] = []
  if (plan.live) {
    for (const count of others) {
      const { port1, port2 } = new MessageChannel()
      pending.push(
        new Promise((resolve, reject) => {
          port1.onmessage = (event: MessageEvent<SimulationRunResult[]>) => {
            port1.close()
            resolve(event.data)
          }
          port1.onmessageerror = () => reject(new Error("Simulation batch could not be read"))
        }),
      )
      send({ id, type: "helper", runCount: count, helper: { plan, port: port2 } })
    }
  }
  const runs = sampleSimulationRuns(bundle, plan, own, Math.random, progress)
  // Preserve batch order for equal-DPS runs, independent of worker completion order.
  for (const batch of await Promise.all(pending)) for (const run of batch) runs.push(run)
  send({ id, type: "complete", summary: summarizeSimulation(runs, plan.duration) })
}

self.addEventListener("message", (event: MessageEvent<SimulationRequest>) => {
  void simulate(event.data).catch(error =>
    send({ id: event.data.id, type: "error", error: error instanceof Error ? error.message : String(error) }),
  )
})
