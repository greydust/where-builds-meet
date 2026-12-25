import { expect, it } from "vitest"

import { allSkillDefinitions } from "@/application/gameData/skills"
import { rotationBranchChecks } from "@/application/rotationBranches"
import { migrateRotation } from "@/application/rotationCatalog"
import { rotationSkillAliases, rotationSkillAliasValue } from "@/application/rotationSkillAliases"
import type { RotationStep } from "@/calculations/rotationTimeline"

const cast = (skill: string): RotationStep => ({ type: "skill", skill })

const physiqueSkills = ["AscentTanLi", "AscentCangMing", "AscentWoXuan", "AscentHeRi"]

it("flags mixed Ascent Physique casts across weapons while allowing independent branches", () => {
  const steps = [cast("AscentTanLi"), cast("DragonsBreath"), cast("AscentHeRi"), cast("AscentWoXuan")]
  expect([...rotationBranchChecks(steps, allSkillDefinitions).invalid]).toEqual([2, 3])
})

it.each([
  ...physiqueSkills.flatMap(selected =>
    physiqueSkills.filter(other => other !== selected).map(other => [selected, other]),
  ),
  ["DragonsBreath", "DragonsBreathSmolder"],
  ["DragonsBreathSmolder", "DragonsBreath"],
  ["GhostlySteps", "GhostlyStepsUmbra"],
  ["GhostlyStepsUmbra", "GhostlySteps"],
])("keeps %s selected until its last cast is removed or replaced", (selected, other) => {
  const steps = [cast("Deflect"), cast(selected), cast(selected)]
  const checks = rotationBranchChecks(steps, allSkillDefinitions)
  expect(checks.conflicts(selected)).toBe(false)
  expect(checks.conflicts(other, 0)).toBe(true)
  expect(checks.conflicts(other, 1)).toBe(true)
  expect(checks.conflicts(other)).toBe(true)
  const one = rotationBranchChecks(steps.slice(0, 2), allSkillDefinitions)
  expect(one.conflicts(other, 1)).toBe(false)
  expect(one.conflicts(other)).toBe(true)
  expect(rotationBranchChecks(steps.slice(0, 1), allSkillDefinitions).conflicts(other)).toBe(false)
})

it("checks cancel shortcuts against migrated casts and leaves independent groups available", () => {
  const aliases = rotationSkillAliases(allSkillDefinitions).byValue
  const { steps } = migrateRotation({ name: "Legacy", steps: [cast("DragonsBreathSmolder2")] })
  const checks = rotationBranchChecks(steps, allSkillDefinitions)
  expect(checks.conflicts(aliases.get(rotationSkillAliasValue("DragonsBreath1"))!.first.skill)).toBe(true)
  expect(checks.conflicts(aliases.get(rotationSkillAliasValue("DragonsBreathSmolder1"))!.first.skill)).toBe(false)
  expect(checks.conflicts("GhostlySteps")).toBe(false)
})

it("flags mixed imports without discarding steps and allows a repair in either direction", () => {
  const steps = [cast("DragonsBreath"), cast("GhostlySteps"), cast("DragonsBreathSmolder")]
  const checks = rotationBranchChecks(steps, allSkillDefinitions)
  expect([...checks.invalid]).toEqual([2])
  expect(checks.conflicts("DragonsBreath", 2)).toBe(false)
  expect(checks.conflicts("DragonsBreathSmolder", 0)).toBe(false)
  expect(steps).toHaveLength(3)
})
