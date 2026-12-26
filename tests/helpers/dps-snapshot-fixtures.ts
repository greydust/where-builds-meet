import { readdir, readFile } from "node:fs/promises"

import type { SetupSelections } from "@/application/contracts"
import type { buildPresetRotationBundle } from "@/application/graduation"
import { resolvePing } from "@/calculations/combatDefaults"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
type Environment = Parameters<typeof buildPresetRotationBundle>[0]

const dataRoot = new URL("../../data/", import.meta.url)
// Rotations without an override use their path's default build and the shared setup.
export const splendorSetup = { enduranceFood: "SwallowsAgility", divinecraft: "FirePoison", script: "Voidrot" }
const snapshotFixtureOverrides: Record<string, { build?: string } & Partial<SetupSelections>> = {
  "stonesplitAscent/ascent-dummy-1-min": { divinecraft: "FirePoison", script: "Wraithstrike" },
  "stonesplitAscent/ascent-dummy-1-min-iv": { divinecraft: "FirePoison", script: "Wraithstrike" },
  "stonesplitAscent/ascent-dummy-1-min-non-tank": { divinecraft: "FirePoison", script: "Wraithstrike" },
  "silkbindJade/jade-three-rounds": { build: "jade-fully-relayed-max-bp" },
  "bamboocutKite/kite-dummy-1-min": { build: "kite-fully-relayed-min" },
  "stonesplitStrength/pure-dummy-1-min": { build: "pure-fully-relayed-min" },
  "stonesplitStrength/pure-dummy-1-min-ew": { build: "pure-fully-relayed-min-ew" },
  "stonesplitStrength/pure-dummy-1-min-infinite-vitality": { build: "pure-fully-relayed-min" },
  "bellstrikeSplendor/dummy-1-min-81-waves": splendorSetup,
  "bellstrikeUmbra/dummy-1-min-37-bb-dh": { enduranceFood: "SwallowsAgility" },
  "bellstrikeUmbra/dummy-1-min-38-bb": { enduranceFood: "SwallowsAgility" },
}
export const dpsSnapshotEnvironment = {
  breakthrough: "17",
  ping: 40,
  food: "SimmeringFishSlices",
  divinecraft: "Fire",
  script: "None",
  globalDebuffs: { ...defaultGlobalDebuffs },
}
export async function loadDpsSnapshotFixtures(breakthrough = dpsSnapshotEnvironment.breakthrough) {
  const paths = JSON.parse(await readFile(new URL("path.json", dataRoot), "utf8"))
  const groups = new Set(
    (await readdir(new URL("rotation/", dataRoot), { withFileTypes: true }))
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name),
  )
  const availablePathIds = Object.keys(paths)
    .sort()
    .filter(pathId => groups.has(paths[pathId].buildGroup))
  const nested = await Promise.all(
    availablePathIds.map(async pathId => {
      const definition = paths[pathId]
      const directory = new URL("rotation/" + definition.buildGroup + "/", dataRoot)
      const files = (await readdir(directory)).filter(file => file.endsWith(".json")).sort()
      return Promise.all(
        files.map(async file => {
          const rotationId = file.slice(0, -5)
          const id = pathId + "/" + rotationId
          const rotation = JSON.parse(await readFile(new URL(file, directory), "utf8")) as RotationRecord & {
            martialArts: Environment["martialArts"]
          }
          if (!rotation.steps.length) return undefined
          return {
            id,
            pathId: pathId as Environment["pathId"],
            buildGroup: definition.buildGroup as string,
            rotation,
            fixture: {
              build: definition.defaultBuild as string,
              rotation: rotationId,
              martialArts: rotation.martialArts!,
              ...dpsSnapshotEnvironment,
              ...snapshotFixtureOverrides[id],
              breakthrough,
              ping: resolvePing(rotation.ping, dpsSnapshotEnvironment.ping),
            },
          }
        }),
      )
    }),
  )
  const cases = nested.flat().filter(entry => entry !== undefined)
  if (!cases.length) throw new Error("No preset rotations found for DPS snapshots.")
  for (const id of Object.keys(snapshotFixtureOverrides))
    if (!cases.some(entry => entry.id === id)) throw new Error("Stale snapshot fixture override: " + id)
  return cases
}

/** Accepted regression cases cover every build/rotation pair at Solo Level 19. */
export async function loadDpsSnapshotCases() {
  const cases = await loadDpsSnapshotFixtures("19")
  const groups = [...new Set(cases.map(entry => entry.buildGroup))]
  const buildsByGroup = new Map(
    await Promise.all(
      groups.map(async group => {
        const directory = new URL("build/" + group + "/", dataRoot)
        const files = (await readdir(directory)).filter(file => file.endsWith(".json")).sort()
        const builds = await Promise.all(
          files.map(
            async file =>
              JSON.parse(await readFile(new URL(file, directory), "utf8")) as {
                id: string
                martialArts: Environment["martialArts"]
              },
          ),
        )
        if (!builds.length) throw new Error("No preset builds found for DPS snapshots: " + group)
        return [group, builds] as const
      }),
    ),
  )
  return cases.flatMap(entry =>
    buildsByGroup
      .get(entry.buildGroup)!
      .map(build =>
        Object.assign({}, entry, {
          id: entry.id + "/" + build.id + "/" + entry.fixture.breakthrough,
          fixture: { ...entry.fixture, build: build.id, martialArts: build.martialArts },
        }),
      ),
  )
}
export function selectDpsSnapshotUpdates(raw: string, caseIds: string[]): string[] {
  if (!raw.trim()) return []
  if (raw.trim() === "all") return [...caseIds]
  const tokens = raw.trim().split(/\s+/)
  const selected = new Set<string>()
  for (const token of tokens) {
    const matches = caseIds.filter(id => id === token || id.startsWith(token + "/"))
    if (!matches.length) throw new Error("Unknown DPS snapshot selector: " + token)
    for (const id of matches) {
      if (selected.has(id)) throw new Error("Overlapping DPS snapshot selectors: " + id)
      selected.add(id)
    }
  }
  return [...selected].sort()
}
