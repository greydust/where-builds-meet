import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { defaultRotationEntries, rotationRecordForEntry } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotCases } from "./helpers/dps-snapshot-fixtures"

const mixedRotations = ["mixed-dummy-1-min", "mixed-dummy-1-min-finite"]

it.each(mixedRotations)("%s lands every charge and four legal Stabs", async rotationId => {
  const cases = (await loadDpsSnapshotCases()).filter(
    entry =>
      entry.pathId === "stonesplitStrength" &&
      entry.fixture.rotation === rotationId &&
      entry.fixture.build.startsWith("mixed-"),
  )
  expect(cases).toHaveLength(4)
  for (const entry of cases) {
    const bundle = buildPresetRotationBundle(
      {
        pathId: entry.pathId,
        ...entry.fixture,
        rotation: rotationRecordForEntry(
          defaultRotationEntries.find(rotation => rotation.id === rotationId)!,
          null,
        ),
        skillOverrides: {},
        previewId: null,
      },
      entry.fixture.build,
    )!
    bundle.timeline.collectInterruptTimes = true
    const result = calculateRotationBaseline(bundle)
    if (rotationId === "mixed-dummy-1-min-finite") checkVitality(result)
    expect(result.timeline.filter(row => row.invalidCombo || row.skipped).map(row => row.rotationIndex)).toEqual([])
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill" && !row.skipped)
    const blockedCharges = casts.filter(
      (cast, index) => cast.skill?.tags?.includes("Charged") && casts[index - 1]?.step.skill === "Defense",
    )
    expect(blockedCharges.map(cast => cast.rotationIndex)).toEqual([])
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "PhalanxbaneHeavyCharged3")?.hits).toBe(
      entry.rotation.infiniteVitality ? 30 : 32,
    )
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "PhalanxbaneQ")?.hits).toBe(4)
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "AnxiSoldierTotalAnnihilation")?.hits).toBe(8)
    const lastCharge = casts.findLast(row => row.step.skill === "PhalanxbaneHeavyCharged3")!
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "SnowpartingQStab")?.hits).toBe(8)
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "AnxiSoldierGeneralsBaneStab")?.hits).toBe(16)
    const slides = casts.filter(row => row.step.skill === "SnowpartingQ")
    const stabs = casts.filter(row => row.step.skill === "SnowpartingQStab")
    expect(slides).toHaveLength(stabs.length)
    expect(stabs).toHaveLength(4)
    for (const [index, slide] of slides.slice(1).entries()) {
      expect(slide.startTime - slides[index].startTime).toBeGreaterThanOrEqual(12)
    }
    for (const [index, slide] of slides.entries()) {
      expect(stabs[index].unavailableComboSkills).not.toContain("SnowpartingQStab")
      const trace = casts.find(
        row =>
          row.step.skill === "SnowpartingSpecial" &&
          row.startTime > slide.startTime &&
          row.startTime < stabs[index].startTime,
      )
      const ready = trace ? trace.startTime + trace.effectiveCastTime : slide.startTime + Number(slide.actions[0].time)
      const delay = stabs[index].startTime - ready
      expect(delay).toBeGreaterThanOrEqual(0)
      expect(delay).toBeLessThan(4)
    }
    expect(slides[2].actionStates[0].buffs.has("InnerPassion")).toBe(true)
    expect(stabs[2].buffs.has("InnerPassion")).toBe(!entry.rotation.infiniteVitality)
    for (const index of [1, 3]) {
      const slideAfterTrace = index === 3 && !entry.rotation.infiniteVitality
      expect(slides[index].actionStates[0].buffs.has("InnerPassion")).toBe(slideAfterTrace)
      expect(stabs[index].buffs.has("InnerPassion")).toBe(true)
    }
    for (const row of casts.filter(row => row.step.skill === "PhalanxbaneQ")) {
      expect(row.buffs.has("IronGuard")).toBe(true)
      expect(row.actions.some(action => action.type === "damage" && Number(action.phyCoef) > 3)).toBe(true)
    }
    let art = bundle.weapons[0]
    const conversionSources: string[] = []
    for (const row of result.timeline.filter(row => row.kind === "rotation" && !row.skipped)) {
      if (row.step.type === "event" && row.step.event === "MartialArt") art = row.step.martialArt
      if (row.step.type !== "skill") continue
      if (row.step.skill === "SnowpartingConversion") conversionSources.push(art)
      const nextArt = bundle.timeline.skills[row.step.skill!]?.martialArt
      if (nextArt) art = nextArt
    }
    expect(conversionSources.length).toBeGreaterThan(0)
    expect(conversionSources.every(source => source === "phalanxbane")).toBe(true)
    const breath = casts.find(row => row.step.skill === "DragonsBreath1")
    expect(breath?.currentMartialArt).toBe(entry.rotation.infiniteVitality ? "snowparting" : "phalanxbane")
    const meleeSkill = entry.rotation.infiniteVitality ? "BurstingNine2Shots7Hits" : "DrunkenPoetDrinkCancel"
    const meleeCast = casts.find(row => row.step.skill === meleeSkill)!
    expect(meleeCast.distance).toBeCloseTo(entry.rotation.infiniteVitality ? 1 : 1.000556, 6)
    const vcs = casts.filter(row => row.step.skill === "SnowpartingHeavyVC")
    expect(vcs).toHaveLength(entry.rotation.infiniteVitality ? 1 : 3)
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "SnowpartingHeavyVC")?.hits).toBe(vcs.length)
    const finisher = entry.rotation.infiniteVitality ? lastCharge : vcs.at(-1)!
    const hit = entry.rotation.infiniteVitality ? 6 : 0
    const impact = finisher.startTime + Number(finisher.actions[hit].time) - result.anchorTime
    expect(impact).toBeCloseTo(entry.rotation.infiniteVitality ? 59.78 : 59.66, 1)
    const linkedVcHits = result.baseline.filter(
      hit =>
        hit.context.skillTags.includes("AnxiSoldier") &&
        hit.context.skillTags.includes("HengBlade") &&
        hit.context.skillTags.includes("VariedCombo"),
    )
    expect(linkedVcHits.length).toBeGreaterThan(0)
    expect(Math.max(...linkedVcHits.map(hit => hit.timelineTime! - result.anchorTime))).toBeLessThan(60)
    const trace = casts.find(row => row.step.skill === "SnowpartingSpecial")!
    expect(result.anchorTime).toBeCloseTo(
      trace.startTime + Number(trace.actions[entry.rotation.infiniteVitality ? 7 : 5].time),
      8,
    )
    expect(result.duration).toBeCloseTo(60, 12)
    const retry = casts.find(row => row.step.skill === "SnowpartingQ2")!
    expect(retry.startTime).toBeGreaterThan(slides[0].startTime)
    const upgradeDelay = trace.startTime + trace.effectiveCastTime - (retry.startTime + retry.effectiveCastTime)
    expect(upgradeDelay).toBeGreaterThan(0)
    expect(upgradeDelay).toBeLessThanOrEqual(3.75)
    const contacts = casts
      .filter(row => row.step.skill === "DragonsBreath1")
      .map(row => row.startTime + Number(row.actions[3].time))
    expect(contacts).toHaveLength(entry.rotation.infiniteVitality ? 3 : 1)
    for (const [i, time] of contacts.slice(1).entries()) expect(time - contacts[i]).toBeGreaterThanOrEqual(8.25)
  }
})

function checkVitality(result: ReturnType<typeof calculateRotationBaseline>) {
  const ledger = result.timeline.find(row => row.timelineResourceSummary)!.timelineResourceSummary!.Vitality
  expect(ledger.consumed).toBeGreaterThan(0)
  expect(ledger.final).toBeCloseTo(ledger.initial + ledger.regenerated - ledger.consumed, 10)
  expect(ledger.final).toBeGreaterThanOrEqual(0)
  for (const row of result.timeline.filter(row => row.resourceConsumption?.Vitality)) {
    expect(row.resources.Vitality).toBeGreaterThanOrEqual(row.resourceConsumption!.Vitality!)
  }
}
