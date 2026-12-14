import assert from "node:assert/strict"
import { createHash } from "node:crypto"

import { describe, expect, it } from "vitest"

import type { PathId } from "@/application/contracts"
import { typedPathDefinitions, type PathDefinition } from "@/application/gameData/paths"
import { buildPresetRotationBundle } from "@/application/graduation"
import {
  buildRotationTimeline,
  canAnchorAttachedEvent,
  type AttachedEventTarget,
  type RotationRecord,
  type RotationStep,
  type TimelineRow,
} from "@/calculations/rotationTimeline"
import { defaultGlobalDebuffs } from "@/globalDebuffs"

import { loadDpsSnapshotFixtures } from "./helpers/dps-snapshot-fixtures"
import { probeLoad } from "./helpers/probe-loader"
import { rowCasting } from "./helpers/timelineRows"

/**
 * The three Qi step shapes: anchored before an action, anchored after one, or
 * positioned at an authored battle time. Each field lives on a different member,
 * so each is read through a check that says which shape it is.
 */
type QiStep = Extract<RotationStep, { type: "event" }> & { event: "Qi" }
const qiStepOf = (row: TimelineRow): QiStep | undefined =>
  row.step.type === "event" && row.step.event === "Qi" ? row.step : undefined
/** The action this Qi step attaches to, or undefined when it carries an authored time. */
const attachmentOf = (step: QiStep): AttachedEventTarget | undefined =>
  "before" in step ? step.before : "after" in step ? step.after : undefined
/** The authored battle time this Qi step is positioned at, if it has one. */
const authoredTimeOf = (step: QiStep): number | undefined => ("startTime" in step ? step.startTime : undefined)

describe("preset Qi event attachments", () => {
  const rotationPaths = [
    "/data/rotation/bamboocut-draught/draught-dummy-1-min-10ms.json",
    "/data/rotation/bamboocut-wind/wind-dummy-1-min-infinite-vitality.json",
    "/data/rotation/stonesplit-strength/mixed-dummy-1-min.json",
    "/archive/rotation/stonesplit-strength/mixed-horse-tamer-standard-27s.json",
    "/archive/rotation/stonesplit-strength/mixed-horse-tamer-standard-27s-no-fcn.json",
    "/data/rotation/stonesplit-strength/pure-dummy-1-min.json",
    "/archive/rotation/stonesplit-strength/pure-horse-tamer-standard-27s.json",
    "/data/rotation/stonesplit-might/dummy-1-min.json",
    "/data/rotation/bamboocut-kite/dummy-1-min-infinite-vitality.json",
    "/data/rotation/bamboocut-kite/dummy-1-min-iv-bp.json",
    "/data/rotation/bamboocut-dust/dust-dummy-1-min.json",
    "/data/rotation/bamboocut-dust/dust-dummy-1-min-100pc.json",
  ]

  it.each(rotationPaths)("resolves authored Qi attachments using production inputs: %s", async rotationPath => {
    const rotation = (await probeLoad<{ default: RotationRecord }>(rotationPath)).default
    const match = Object.entries(typedPathDefinitions).find(([, entry]) =>
      rotationPath.includes("/" + entry.buildGroup + "/"),
    ) as [PathId, PathDefinition] | undefined
    assert(match, `No shipped path builds rotations under ${rotationPath}`)
    const [pathId, path] = match
    const lockedWeapons = path.lockedWeapons
    assert(lockedWeapons, `${rotationPath}'s path must lock its two martial arts.`)
    const bundle = buildPresetRotationBundle(
      {
        pathId: pathId as PathId,
        martialArts: lockedWeapons,
        rotation,
        breakthrough: "17",
        food: "None",
        divinecraft: "None",
        script: "None",
        skillOverrides: {},
        previewId: null,
        globalDebuffs: { ...defaultGlobalDebuffs },
      },
      path.defaultBuild,
    )
    expect(bundle).toBeDefined()
    const timeline = buildRotationTimeline(bundle!.timeline)
    const battleStart = timeline.find(row => row.battleStartTime !== undefined)?.battleStartTime ?? 0
    const qiRows = timeline.filter(row => qiStepOf(row) !== undefined)
    // The step of a Qi row, which the shape helpers read.
    const stepOf = (row: TimelineRow) => qiStepOf(row)!
    expect(qiRows.length).toBeGreaterThan(0)
    for (const row of qiRows) {
      const setIndex = row.actions.findIndex(action => action.type === "setQi")
      expect(setIndex).toBeGreaterThanOrEqual(0)
      const nextState = row.actionStates[setIndex + 1]
      expect(nextState).toBeDefined()
      expect(nextState.targetQiRatio).toBeCloseTo(stepOf(row).targetQiRatio, 8)
    }
    // An attached Qi step must land on the action it names. A fixed-time Qi step
    // carries no attachment and instead lands at its authored battle time, offset
    // by when the battle actually started.
    const attachedQiRows = qiRows.filter(row => attachmentOf(stepOf(row)) !== undefined)
    const fixedTimeQiRows = qiRows.filter(row => attachmentOf(stepOf(row)) === undefined)
    for (const row of attachedQiRows) {
      const attachment = attachmentOf(stepOf(row)) as AttachedEventTarget
      const source = timeline.find(candidate => candidate.id === row.sourceRowId)
      assert(source, `The Qi step at ${row.startTime} must name a source row.`)
      const trigger =
        attachment.trigger === undefined
          ? undefined
          : source.actions.filter(action => action.type === "trigger")[attachment.trigger]
      const target =
        attachment.trigger === undefined
          ? source
          : timeline.find(
              candidate =>
                candidate.kind === "trigger" &&
                candidate.triggerSource === "skill" &&
                candidate.sourceRowId === source.id &&
                candidate.step.skill === trigger?.value,
            )
      assert(target, `The attachment at ${row.startTime} must resolve to a timeline row.`)
      const expectedTime =
        target.startTime + (attachment.action === "start" ? 0 : Number(target.actions[attachment.action].time ?? 0))
      expect(row.startTime).toBeCloseTo(expectedTime, 8)
    }
    for (const row of fixedTimeQiRows) {
      const authored = authoredTimeOf(stepOf(row))
      expect(typeof authored).toBe("number")
      expect(row.startTime).toBeCloseTo(battleStart + Number(authored), 8)
    }
    // Every attachment to an executed in-window action must resolve, irrespective of preset ramp counts.
    for (const [index, step] of rotation.steps.entries()) {
      if (step.type !== "event" || step.event !== "Qi") continue
      const attachment = attachmentOf(step)
      // Fixed-time steps are positioned by their authored time, not by an anchor.
      if (!attachment) continue
      const nextIndex = rotation.steps.findIndex(
        (candidate, candidateIndex) => candidateIndex > index && canAnchorAttachedEvent(candidate, attachment),
      )
      const target = timeline.find(row => row.id === `rotation-${nextIndex}`)
      if (!target || target.skipped) continue
      const anchor = attachment.action
      const action = anchor === "start" ? undefined : target.actions[anchor]
      if (anchor !== "start" && (!action || action.type === "inactive")) continue
      expect(
        qiRows.some(row => row.id === `rotation-${index}`),
        `Executed attachment ${index} to ${target.id}/${target.step.skill} action ${anchor} must retain its Qi event`,
      ).toBe(true)
    }
  })
})

describe("preset Qi ramp coverage", () => {
  it("keeps shipped presets independent of automatic Qi damage", () => {
    const presets = import.meta.glob<RotationRecord>("../data/rotation/*/*.json", { eager: true, import: "default" })
    expect(Object.keys(presets).length).toBeGreaterThan(0)
    expect(Object.keys(presets).filter(path => presets[path].automaticQiDamage)).toEqual([])
  })

  // Remove a legacy entry when editing that preset. Never refresh its hash.
  // Hash parsed JSON so whitespace and checkout line endings do not invalidate it.
  const legacyQiPresets: Record<string, string> = {
    "bamboocut-draught/draught-dummy-1-min-10ms": "beca09dc771f2888",
    "bamboocut-draught/draught-dummy-1-min-bp": "c0277e132ae3d43e",
    "bamboocut-dust/dust-dummy-1-min-100pc": "9ae379cdbd7d1e5d",
    "bamboocut-dust/dust-dummy-1-min": "812ae232640174eb",
    "bamboocut-kite/dummy-1-min-infinite-vitality": "de115409b786615e",
    "bamboocut-kite/dummy-1-min-iv-bp-dh": "3695c1820cd44925",
    "bamboocut-kite/dummy-1-min-iv-bp": "f7b3621719bccf63",
    "bamboocut-wind/wind-dummy-1-min-infinite-vitality": "8f97d3b493133ff8",
    "bamboocut-wind/wind-dummy-1-min-iv-no-dodge": "af1aabc5d8180b28",
    "silkbind-deluge/dummy-1-min-regular-fire": "9061b0eb2c1309d2",
    "silkbind-deluge/dummy-1-min-smolder": "98bab7cbf73c6eb6",
    "silkbind-deluge/dummy-1-min-wts-team": "58a11b4ac41620ec",
    "silkbind-deluge/dummy-1-min-wts": "686ff3ae839920ac",
    "silkbind-jade/jade-flying": "e11fa53c17631467",
    "silkbind-jade/jade-grounded": "6d1fd2f9a51895a7",
    "silkbind-jade/jade-hybrid": "fa0223f22757bb5e",
    "silkbind-jade/jade-three-rounds": "2309966b27fe2538",
  }

  it("requires all five Qi thresholds in every new or updated preset", async () => {
    const cases = await loadDpsSnapshotFixtures()
    const remaining = new Set(Object.keys(legacyQiPresets))
    for (const { id, pathId, buildGroup, rotation, fixture } of cases) {
      const key = buildGroup + "/" + fixture.rotation
      const legacy = legacyQiPresets[key]
      let ramp = [0.9999, 0.5999, 0.3999, 0.2999, 0]
      if (legacy) {
        remaining.delete(key)
        const digest = createHash("sha256").update(JSON.stringify(rotation)).digest("hex").slice(0, 16)
        assert.equal(
          digest,
          legacy,
          key + " changed. Remove its legacy exemption and supply all five fixed Qi thresholds.",
        )
        ramp = pathId === "silkbindJade" ? [0.5999, 0.3999, 0.2999, 0] : [0.5999, 0.3999, 0]
      }
      const bundle = buildPresetRotationBundle(
        { pathId, ...fixture, rotation: { ...rotation, ping: fixture.ping }, skillOverrides: {}, previewId: null },
        fixture.build,
      )
      expect(bundle, `${id}: failed to build the production calculation bundle.`).toBeDefined()
      const timeline = buildRotationTimeline(bundle!.timeline)
      const battleStart = timeline.find(row => row.battleStartTime !== undefined)?.battleStartTime ?? 0
      const battleEnd = timeline.find(row => row.step.type === "event" && row.step.event === "BattleEnd")?.startTime
      expect(battleEnd, `${id}: a measured preset needs a Battle End cutoff.`).toBeDefined()
      const window = battleEnd! - battleStart
      const rows = timeline
        .filter(row => row.step.type === "event" && row.step.event === "Qi" && !row.skipped)
        .sort((left, right) => left.startTime - right.startTime)
        .map(row => ({ ratio: (row.step as { targetQiRatio: number }).targetQiRatio, at: row.startTime - battleStart }))
      expect(rows.length, `${id}: the first ramp is ${ramp.join(" / ")} and must be complete.`).toBeGreaterThanOrEqual(
        ramp.length,
      )
      expect(
        rows.slice(0, ramp.length).map(row => row.ratio),
        `${id}: the first ramp is ${ramp.join(" / ")}.`,
      ).toEqual(ramp)
      rows.forEach((row, index) => {
        const ratio = ramp[index % ramp.length]
        expect(row.ratio, `${id}: Qi event ${index} must be ${ratio}.`).toBe(ratio)
        // An event at or past the cutoff can never fire, so it is dead data.
        expect(row.at, `${id}: Qi event ${index} falls outside the fight.`).toBeLessThan(window)
      })
    }
    expect([...remaining]).toEqual([])
  })
})

/** The Qi step anchored on the selected side of an action. */
function qiPlacementStep(placement: "before" | "after"): RotationStep {
  switch (placement) {
    case "before":
      return { type: "event", event: "Qi", before: { action: 0 }, targetQiRatio: 0 }
    case "after":
      return { type: "event", event: "Qi", after: { action: 0 }, targetQiRatio: 0 }
  }
}

describe("Qi attachment ordering", () => {
  it.each(["before", "after"] as const)("applies %s the selected hit and expires independently", placement => {
    const timeline = buildRotationTimeline({
      rotation: { name: "Attachment ordering", steps: [qiPlacementStep(placement), { type: "skill", skill: "Probe" }] },
      skills: {
        Probe: {
          name: "Probe",
          castTime: 2,
          tags: [],
          action: [0.2, 0.6, 1.3].map(time => ({ type: "damage", phyCoef: 1, time })),
        },
      },
      eventDefinitions: {
        Qi: {
          name: "Qi",
          castTime: 0,
          action: [
            { type: "setQi", time: 0 },
            {
              type: "apply",
              target: "target",
              value: "Depleted",
              time: 0,
              requirement: [{ target: "resource", value: "Qi", comparison: "==", amount: 0 }],
            },
          ],
        },
      },
      effectDefinitions: { Depleted: { duration: 1, maxStack: 1, effect: [] } },
      dots: {},
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: [],
      weapons: [],
    })
    const row = rowCasting(timeline, "Probe")!
    const states = row.actions.map((_, index) => row.actionStates[index])
    expect(states.map(state => state.debuffs.has("Depleted"))).toEqual([placement === "before", true, false])
    expect(states[0].targetQiRatio).toBe(placement === "before" ? 0 : 1)
    expect(states[1].targetQiRatio).toBe(0)
  })
})
