import { comparisonKeysFor } from "@/application/comparison"

import { withCalculationBenchmark } from "./calculationBenchmark"
import { rotationBundleFingerprint } from "./calculationFingerprint"
import { compactInnerWayResults } from "./compactInnerWayResults"
import { createEditorCalculator } from "./editorCalculator"
import {
  calculateRotationBaseline,
  calculateRotationComparisons,
  calculateRotationMetrics,
  calculateRotationSimulation,
  prepareComparisonTimeline,
  type RotationCalculationBundle,
  type RotationSimulationBaseline,
  type RotationSimulationBundle,
} from "./rotationCalculator"

type WorkerRequest = {
  id: number
  bundle: RotationCalculationBundle | RotationSimulationBundle
  mode?: "calculation" | "simulation" | "baseline" | "comparisons" | "editorTimeline" | "throughput" | "comparisonKeys"
  cacheKey?: string
  baseline?: RotationSimulationBaseline
}

const baselineCache = new Map<string, RotationSimulationBaseline>()
// Each worker owns immutable baselines. Eviction also releases their comparison plans.
const comparisonTimelines = new WeakMap<RotationSimulationBaseline, ReturnType<typeof prepareComparisonTimeline>>()
const calculateEditor = createEditorCalculator()
const editorTimelineCache = new Map<string, RotationSimulationBaseline>()

function benchmarkLabel(
  mode: NonNullable<WorkerRequest["mode"]>,
  bundle: RotationCalculationBundle | RotationSimulationBundle,
) {
  if (!("timeline" in bundle)) return `${mode}: legacy calculation bundle`
  const rotationName = bundle.timeline.rotation.name || "Unnamed rotation"
  if (mode !== "comparisons") return `${mode}: ${rotationName}`
  const variants = [
    ...bundle.statPriority,
    ...bundle.attunementPriority,
    ...bundle.innerWayPriority,
    ...Object.values(bundle.setupComparisons).flat(),
  ]
  const labels = variants.map(variant => variant.label).filter(Boolean)
  return labels.length > 0 ? `${mode}: ${rotationName} — ${labels.join(", ")}` : `${mode}: ${rotationName}`
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, bundle, cacheKey } = event.data
  let evictedBaselineKey: string | undefined
  function rememberBaseline(key: string, baseline: RotationSimulationBaseline) {
    baselineCache.set(key, baseline)
    if (baselineCache.size > 64) {
      evictedBaselineKey = baselineCache.keys().next().value!
      baselineCache.delete(evictedBaselineKey)
    }
  }
  try {
    const mode = event.data.mode ?? "calculation"
    const calculate = () => {
      switch (mode) {
        case "comparisonKeys":
          return { comparisonKeys: comparisonKeysFor(bundle as RotationSimulationBundle) }
        case "editorTimeline": {
          const editorBundle = bundle as RotationSimulationBundle
          const start = editorBundle.timeline.rotation.start
          const resolvedBundle = {
            ...editorBundle,
            startAnchor: {
              rowId: `rotation-${start?.step ?? 0}`,
              ...(start?.action === undefined ? {} : { actionIndex: start.action }),
            },
          }
          const fingerprint = rotationBundleFingerprint(resolvedBundle)
          // Playback needs a complete history, including the prefix that an
          // incremental editor calculation can skip. Keep it out of both caches.
          if (editorBundle.timeline.collectPlayback) {
            const { timeline, expectedOutcomeBuffSchedule } = calculateRotationBaseline(resolvedBundle, true)
            if (timeline[0]?.playback) timeline[0].playback.expectedBuffs = expectedOutcomeBuffSchedule
            return { editorTimeline: { rotation: editorBundle.timeline.rotation, timeline, fingerprint } }
          }
          const calculated = calculateEditor(resolvedBundle)
          editorTimelineCache.set(fingerprint, calculated)
          if (editorTimelineCache.size > 8) editorTimelineCache.delete(editorTimelineCache.keys().next().value!)
          return {
            editorTimeline: { rotation: editorBundle.timeline.rotation, timeline: calculated.timeline, fingerprint },
          }
        }
        case "baseline": {
          if (!cacheKey) throw new Error("A baseline cache key is required")
          const fingerprint = rotationBundleFingerprint(bundle as RotationSimulationBundle)
          const prepared = editorTimelineCache.get(fingerprint)
          editorTimelineCache.delete(fingerprint)
          // Main's baseline can also serve the editor, including interrupt points and combo availability.
          const calculated = prepared ?? calculateRotationBaseline(bundle as RotationSimulationBundle, true)
          const published = compactInnerWayResults(calculated)
          rememberBaseline(cacheKey, calculated)
          return published
        }
        case "throughput": {
          // A reading is asked for by name often enough to be worth not repeating: when this
          // worker already holds the baseline its key names, that baseline's metrics are the
          // answer and nothing runs. A key is optional because a reading of something nothing
          // else has been calculated for has no baseline to find.
          //
          // It writes nothing back, so a reading neither consumes nor occupies a place in the
          // baseline cache, and the megabytes of a timeline are never copied back to the main
          // thread for a number that is only ever compared.
          const held = cacheKey ? baselineCache.get(cacheKey) : undefined
          const calculated = held ?? calculateRotationBaseline(bundle as RotationSimulationBundle)
          return {
            throughput: {
              dps: calculated.metrics.dps,
              hps: calculated.metrics.hps,
              totalDamage: calculated.metrics.totalDamage,
            },
          }
        }
        case "comparisons": {
          if (!cacheKey) throw new Error("A comparison cache key is required")
          const baseline = baselineCache.get(cacheKey) ?? event.data.baseline
          if (!baseline) throw new Error(`No cached baseline exists for ${cacheKey}`)
          const comparison = bundle as RotationSimulationBundle
          let prepared
          if (comparison.statPriority.length) {
            prepared = comparisonTimelines.get(baseline)
            if (!prepared) {
              prepared = prepareComparisonTimeline(baseline, comparison.timeline)
              comparisonTimelines.set(baseline, prepared)
            }
          }
          const metrics = calculateRotationComparisons(
            comparison,
            baseline,
            (completed, total) => {
              self.postMessage({ id, progress: total > 0 ? completed / total : 1 })
            },
            prepared,
          )
          rememberBaseline(cacheKey, baseline)
          return { metrics }
        }
        case "simulation":
          return calculateRotationSimulation(bundle as RotationSimulationBundle)
        case "calculation":
          return { metrics: calculateRotationMetrics(bundle as RotationCalculationBundle) }
      }
    }
    const result = import.meta.env.DEV ? withCalculationBenchmark(benchmarkLabel(mode, bundle), calculate) : calculate()
    self.postMessage({ id, ...result, evictedBaselineKey })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
