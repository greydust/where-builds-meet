import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"

import { createServer } from "vite"

import { alias } from "../../aliases.ts"

// Compare the working preset with the original build using the same current rotations and combat rules.
const [region, id, base] = process.argv.slice(2)
assert(["CN", "Global"].includes(region) && id && base, "Expected server, Deluge build ID and baseline revision")
globalThis.self = { name: region }
const root = region === "CN" ? "data/cn" : "data"
const server = await createServer({
  configFile: false,
  resolve: { alias },
  server: { middlewareMode: true, watch: null },
  appType: "custom",
  logLevel: "silent",
})

try {
  const load = path => server.ssrLoadModule(path)
  const { defaultBuildPresets } = await load("/src/gear.ts")
  const { selectableBreakthroughs } = await load("/src/application/gameData/setup.ts")
  const { buildPresetRotationBundle } = await load("/src/application/graduation.ts")
  const { calculateRotationBaseline } = await load("/src/calculations/rotationCalculator.ts")
  const { defaultGlobalDebuffs } = await load("/src/globalDebuffs.ts")
  const candidate = defaultBuildPresets.find(build => build.id === id)
  assert(candidate && id.startsWith("deluge-") && !id.endsWith("-affinity"), "Expected a WTS build")
  const file = `${root}/build/silkbind-deluge/${id}.json`
  const original = JSON.parse(execFileSync("git", ["show", `${base}:${file}`], { encoding: "utf8" }))
  // Give the baseline a process-local ID so both builds use the same preset pipeline.
  original.id = "benchmark-original"
  defaultBuildPresets.push(original)

  function measure(environment, build, ratio) {
    const bundle = buildPresetRotationBundle(environment, build.id)
    bundle.timeline.benchmarkOverhealRatio = ratio
    const { timeline, metrics } = calculateRotationBaseline(bundle, true)
    for (const row of timeline) {
      for (const state of Object.values(row.actionStates)) {
        if (!state.vitalityCost) continue
        const available = state.resourceRanges?.Vitality?.minimum ?? state.resources.Vitality
        assert(available >= state.vitalityCost, `${build.id} cannot fund ${row.id} without Yield`)
      }
    }
    return {
      dps: metrics.dps,
      hps: metrics.hps,
      hits: metrics.breakdown.skills.find(skill => skill.id === "QiBlade")?.hits ?? 0,
    }
  }

  for (const name of ["wts-team", "wts"]) {
    const rotation = JSON.parse(readFileSync(`${root}/rotation/silkbind-deluge/dummy-1-min-${name}.json`, "utf8"))
    for (const breakthrough of selectableBreakthroughs) {
      const environment = {
        pathId: "silkbindDeluge",
        martialArts: candidate.martialArts,
        breakthrough,
        rotation,
        previewId: null,
        skillOverrides: {},
        globalDebuffs: defaultGlobalDebuffs,
        food: "SimmeringFishSlices",
        divinecraft: "WaterFire",
        script: "Purewrath",
      }
      for (let percent = 60; percent <= 100; percent += 5) {
        const before = measure(environment, original, percent / 100)
        const after = measure(environment, candidate, percent / 100)
        const passes = after.hits >= before.hits && after.hps >= 0.95 * before.hps
        if (!passes) process.exitCode = 1
        console.log(JSON.stringify({ id, region, breakthrough, name, percent, before, after, passes }))
      }
    }
  }
} finally {
  await server.close()
}
