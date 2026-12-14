import { afterEach, expect, it, vi } from "vitest"

import type { RotationSimulationBundle } from "@/calculations/rotationCalculator"
import type { SimulationRequest } from "@/calculations/simulationBatches"
import { startSimulation } from "@/calculations/simulationWorkerClient"

class TestWorker extends EventTarget {
  static instances: TestWorker[] = []
  terminate = vi.fn<() => void>()
  request!: SimulationRequest
  constructor() {
    super()
    TestWorker.instances.push(this)
  }
  postMessage(request: SimulationRequest) {
    this.request = request
  }
  reply(data: Record<string, unknown>) {
    this.dispatchEvent(new MessageEvent("message", { data: { id: this.request.id, ...data } }))
  }
}

afterEach(() => {
  TestWorker.instances = []
  vi.unstubAllGlobals()
})

function startPair() {
  vi.stubGlobal("Worker", TestWorker)
  const progress = vi.fn<(completed: number, total: number) => void>()
  const task = startSimulation({} as RotationSimulationBundle, 20, progress)
  const [primary] = TestWorker.instances
  primary.reply({ type: "helper", runCount: 10, helper: { plan: { live: true }, port: {} } })
  const helper = TestWorker.instances[1]
  return { primary, helper, task, progress }
}

it("combines progress when the result arrives before the final helper update", async () => {
  const { primary, helper, task, progress } = startPair()
  helper.reply({ type: "progress", increment: 7 })
  primary.reply({ type: "progress", increment: 10 })
  primary.reply({ type: "complete", summary: { runCount: 20 } })
  helper.reply({ type: "progress", increment: 3 })
  await expect(task.promise).resolves.toMatchObject({ runCount: 20 })
  expect(progress.mock.calls).toEqual([
    [7, 20],
    [17, 20],
    [20, 20],
  ])
  for (const worker of [primary, helper]) expect(worker.terminate).toHaveBeenCalledTimes(1)
})

it.each(["cancel", "failure"])("terminates every simulation worker on %s", async reason => {
  const { primary, helper, task, progress } = startPair()
  if (reason === "cancel") task.cancel()
  else helper.reply({ type: "error", error: "batch failed" })
  await expect(task.promise).rejects.toThrow(reason === "cancel" ? "Simulation cancelled" : "batch failed")
  primary.reply({ type: "progress", increment: 1 })
  expect(progress).not.toHaveBeenCalled()
  for (const worker of [primary, helper]) expect(worker.terminate).toHaveBeenCalledTimes(1)
})
