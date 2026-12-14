import { expect, it } from "vitest"

import { buildPresetRotationBundle } from "@/application/graduation"
import { defaultRotationEntries, rotationRecordForEntry } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"

import { loadDpsSnapshotCases } from "./helpers/dps-snapshot-fixtures"

it("Mixed preserves fifteen charges, four Stabs, two Soul hits and legal weapon transitions", async () => {
  const cases = (await loadDpsSnapshotCases()).filter(
    entry =>
      entry.pathId === "stonesplitStrength" &&
      entry.fixture.rotation === "mixed-dummy-1-min" &&
      entry.fixture.build.startsWith("mixed-"),
  )
  expect(cases).toHaveLength(8)
  for (const entry of cases) {
    const bundle = buildPresetRotationBundle(
      {
        pathId: entry.pathId,
        ...entry.fixture,
        rotation: rotationRecordForEntry(
          defaultRotationEntries.find(rotation => rotation.id === "mixed-dummy-1-min")!,
          null,
        ),
        skillOverrides: {},
        previewId: null,
      },
      entry.fixture.build,
    )!
    bundle.timeline.collectInterruptTimes = true
    const result = calculateRotationBaseline(bundle)
    expect(result.timeline.filter(row => row.invalidCombo || row.skipped).map(row => row.rotationIndex)).toEqual([])
    const casts = result.timeline.filter(row => row.kind === "rotation" && row.step.type === "skill" && !row.skipped)
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "PhalanxbaneHeavyCharged3")?.hits).toBe(30)
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "PhalanxbaneQ")?.hits).toBe(2)
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "SnowpartingQStab")?.hits).toBe(8)
    expect(result.metrics.breakdown.skills.find(skill => skill.id === "AnxiSoldierGeneralsBaneStab")?.hits).toBe(16)
    const slides = casts.filter(row => row.step.skill === "SnowpartingQ")
    const stabs = casts.filter(row => row.step.skill === "SnowpartingQStab")
    expect(slides).toHaveLength(4)
    expect(stabs).toHaveLength(4)
    for (const [index, slide] of slides.slice(1).entries()) {
      expect(slide.startTime - slides[index].startTime).toBeGreaterThanOrEqual(12)
    }
    for (const [index, slide] of slides.entries()) {
      expect(stabs[index].unavailableComboSkills).not.toContain("SnowpartingQStab")
      const delay = stabs[index].startTime - slide.startTime - Number(slide.actions[0].time)
      expect(delay).toBeGreaterThanOrEqual(0)
      expect(delay).toBeLessThan(4)
    }
    expect(slides[2].actionStates[0].buffs.has("InnerPassion")).toBe(true)
    expect(stabs[2].buffs.has("InnerPassion")).toBe(false)
    for (const index of [1, 3]) {
      expect(slides[index].actionStates[0].buffs.has("InnerPassion")).toBe(false)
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
    const breath = casts.find(row => row.step.skill === "DragonsBreath1")!
    expect(breath.currentMartialArt).toBe("snowparting")
    const toadIndex = casts.findIndex(row => row.step.skill === "LeapingToad")
    expect(casts[toadIndex + 1].step.skill).toBe("Deflect")
    const linkedVcHits = result.baseline.filter(
      hit =>
        hit.context.skillTags.includes("AnxiSoldier") &&
        hit.context.skillTags.includes("HengBlade") &&
        hit.context.skillTags.includes("VariedCombo"),
    )
    expect(linkedVcHits.length).toBeGreaterThan(0)
    expect(Math.max(...linkedVcHits.map(hit => hit.timelineTime! - result.anchorTime))).toBeLessThan(60)
    const trace = casts.find(row => row.step.skill === "SnowpartingSpecial")!
    expect(result.anchorTime).toBeCloseTo(trace.startTime + Number(trace.actions[5].time), 8)
    expect(result.duration).toBeCloseTo(60, 12)
  }
})
