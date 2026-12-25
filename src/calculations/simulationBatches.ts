import type { RotationSimulationBundle } from "./rotationCalculator"
import type { SimulationPlan, SimulationSummary } from "./simulationCalculator"

export type SimulationRequest = {
  id: number
  bundle: RotationSimulationBundle
  runCount: number
  seed?: number
  helper?: { plan: Extract<SimulationPlan, { live: true }>; port: MessagePort }
}

export type SimulationWorkerMessage = { id: number } & (
  | { type: "helper"; runCount: number; seed?: number; helper: NonNullable<SimulationRequest["helper"]> }
  | { type: "progress"; increment: number }
  | { type: "complete"; summary: SimulationSummary }
  | { type: "error"; error: string }
)

/** Leave a logical core for the page and amortize worker startup over each batch. */
export function simulationBatches(live: boolean, runCount: number, cores: number) {
  const count = live ? Math.max(1, Math.min(4, cores - 1, Math.floor(runCount / 10))) : 1
  const size = Math.floor(runCount / count)
  return Array.from({ length: count }, (_, i) => size + Number(i < runCount % count))
}
