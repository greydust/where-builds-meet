import { createSimulatedDamageCalculator, type DamageOutcome } from "./damage"
import {
  prepareSimulationBaseline,
  prepareFixedHits,
  calculateRotationDamageSequence,
  calculateSimulatedRotationRun,
  type RotationSimulationBundle,
} from "./rotationCalculator"

/**
 * Every damage percentage is a share of the run's total damage rather than of its
 * hit count, so the four always total 100%. Replay damage resolves no outcome and
 * is credited to normal. These field names cross the worker boundary, so they stay
 * stable across refactors to keep a version skew from throwing during render.
 */
export type SimulationRunResult = {
  totalDamage: number
  dps: number
  totalHealing: number
  hps: number
  abrasionPercentage: number
  normalPercentage: number
  criticalPercentage: number
  affinityPercentage: number
  healingNormalPercentage: number
  healingCriticalPercentage: number
}

export type SimulationSummary = {
  runCount: number
  duration: number
  averageDps: number
  runs: SimulationRunResult[]
  results: {
    best: SimulationRunResult
    p99: SimulationRunResult
    p95: SimulationRunResult
    p90: SimulationRunResult
    p75: SimulationRunResult
    median: SimulationRunResult
  }
}

const damageOutcomes: DamageOutcome[] = ["abrasion", "normal", "critical", "affinity"]

const emptyOutcomeDamage = (): Record<DamageOutcome, number> => ({ abrasion: 0, normal: 0, critical: 0, affinity: 0 })

const emptyRun = (): SimulationRunResult => ({
  totalDamage: 0,
  dps: 0,
  totalHealing: 0,
  hps: 0,
  abrasionPercentage: 0,
  normalPercentage: 0,
  criticalPercentage: 0,
  affinityPercentage: 0,
  healingNormalPercentage: 0,
  healingCriticalPercentage: 0,
})

export function selectSimulationPercentile(runs: SimulationRunResult[], percentile: number) {
  if (runs.length === 0) return emptyRun()
  return runs[Math.round((1 - percentile) * (runs.length - 1))]
}

/** Mulberry32 gives both gear snapshots the same reproducible stream of samples. */
export function seededSimulationRandom(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000
  }
}

/**
 * Reuses combat events for damage-only randomness; healing feedback and chance
 * applications rebuild concrete timelines for each run.
 */
export function simulateRotation(
  bundle: RotationSimulationBundle,
  runCount: number,
  random: () => number = Math.random,
  onProgress?: (completed: number, total: number) => void,
): SimulationSummary {
  const count = Math.max(1, Math.floor(runCount))
  const plan = prepareSimulation(bundle)
  return summarizeSimulation(sampleSimulationRuns(bundle, plan, count, random, onProgress), plan.duration)
}

/** A live batch needs only the calibrated Qi events and duration from the baseline.
 * Send these to helpers without cloning hit contexts or repeating preparation. */
export function prepareSimulation(bundle: RotationSimulationBundle) {
  const baseline = prepareSimulationBaseline(bundle)
  const samplesTimeline =
    baseline.hasHealing ||
    (baseline.hasRecording && !baseline.recordingPlan) ||
    [...bundle.timeline.innerWayRules, ...bundle.timeline.setupEffects].some(rule => {
      if (!rule.trigger || typeof rule.trigger !== "object") return false
      const trigger = rule.trigger as Record<string, unknown>
      const actions = trigger.action
      return (Array.isArray(actions) ? actions : [actions]).some(
        action =>
          action &&
          typeof action === "object" &&
          (action.chance !== undefined ||
            // Grouped applications consume a shared roll even at full probability.
            (baseline.hasRecording && action.type === "apply" && Array.isArray(action.value))),
      )
    })
  const { duration, qiTimings, mysticVitalityDamageScale } = baseline
  if (samplesTimeline)
    return {
      live: true as const,
      duration,
      qiTimings,
      mysticVitalityDamageScale,
      baseline: [],
      recordingPlan: undefined,
    }
  return { live: false as const, ...baseline }
}

export type SimulationPlan = ReturnType<typeof prepareSimulation>

export function sampleSimulationRuns(
  bundle: RotationSimulationBundle,
  baseline: SimulationPlan,
  count: number,
  random: () => number,
  onProgress?: (completed: number, total: number) => void,
) {
  const samplesTimeline = baseline.live
  const sampleDamage = samplesTimeline ? undefined : createSimulatedDamageCalculator(random)
  const prepared = { sample: sampleDamage, variants: new WeakMap() }
  const fixedHits =
    sampleDamage &&
    prepareFixedHits(
      baseline.recordingPlan?.entries ?? baseline.baseline,
      baseline.recordingPlan?.included,
      sampleDamage,
    )
  const runs: SimulationRunResult[] = []
  const progressStep = Math.max(1, Math.floor(count / 100))

  for (let runIndex = 0; runIndex < count; runIndex += 1) {
    const outcomeDamage = emptyOutcomeDamage()
    const mysticOutcomeDamage = emptyOutcomeDamage()
    let totalHealing = 0
    let normalHeals = 0
    let criticalHeals = 0
    let healCount = 0
    const simulated = samplesTimeline ? calculateSimulatedRotationRun(bundle, random, baseline.qiTimings) : undefined
    if (fixedHits) fixedHits(outcomeDamage, mysticOutcomeDamage)
    else {
      const resolvedSequence =
        simulated?.resolvedSequence ??
        calculateRotationDamageSequence(
          baseline.recordingPlan?.entries ?? baseline.baseline,
          random,
          undefined,
          !!baseline.recordingPlan,
          prepared,
        )
      resolvedSequence.forEach(({ entry, breakdown }, index) => {
        if (!simulated && baseline.recordingPlan && !baseline.recordingPlan.included[index]) return
        // Replay damage resolves no sampled outcome and is credited to normal.
        const outcome = breakdown.outcome ?? "normal"
        outcomeDamage[outcome] += breakdown.total
        if (entry.context.skillTags.includes("Mystic")) mysticOutcomeDamage[outcome] += breakdown.total
        if (breakdown.healing) {
          totalHealing += breakdown.healing.total
          for (const recipientHealing of breakdown.recipientHealing ?? [breakdown.healing]) {
            switch (recipientHealing.outcome) {
              case "normal":
                normalHeals += 1
                healCount += 1
                break
              case "critical":
                criticalHeals += 1
                healCount += 1
                break
            }
          }
        }
      })
    }
    const mysticDeficit = 1 - (simulated?.mysticVitalityDamageScale ?? baseline.mysticVitalityDamageScale)
    for (const outcome of damageOutcomes) outcomeDamage[outcome] -= mysticOutcomeDamage[outcome] * mysticDeficit
    const totalDamage = damageOutcomes.reduce((sum, outcome) => sum + outcomeDamage[outcome], 0)
    const percentage = (outcome: DamageOutcome) => (totalDamage > 0 ? (outcomeDamage[outcome] / totalDamage) * 100 : 0)
    const runDuration = simulated?.duration ?? baseline.duration
    runs.push({
      totalDamage,
      dps: runDuration > 0 ? totalDamage / runDuration : 0,
      totalHealing,
      hps: runDuration > 0 ? totalHealing / runDuration : 0,
      abrasionPercentage: percentage("abrasion"),
      normalPercentage: percentage("normal"),
      criticalPercentage: percentage("critical"),
      affinityPercentage: percentage("affinity"),
      healingNormalPercentage: healCount > 0 ? (normalHeals / healCount) * 100 : 0,
      healingCriticalPercentage: healCount > 0 ? (criticalHeals / healCount) * 100 : 0,
    })
    const completed = runIndex + 1
    if (completed === count || completed % progressStep === 0) onProgress?.(completed, count)
  }

  return runs
}

export function summarizeSimulation(runs: SimulationRunResult[], duration: number): SimulationSummary {
  runs.sort((left, right) => right.dps - left.dps)
  return {
    runCount: runs.length,
    duration,
    averageDps: runs.length > 0 ? runs.reduce((sum, run) => sum + run.dps, 0) / runs.length : 0,
    runs,
    results: {
      best: runs[0] ?? emptyRun(),
      p99: selectSimulationPercentile(runs, 0.99),
      p95: selectSimulationPercentile(runs, 0.95),
      p90: selectSimulationPercentile(runs, 0.9),
      p75: selectSimulationPercentile(runs, 0.75),
      median: selectSimulationPercentile(runs, 0.5),
    },
  }
}
