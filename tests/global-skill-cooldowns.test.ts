import mechanism from "@gamedata/skill/mechanism.json"
import mystic from "@gamedata/skill/mystic.json"
import panacea from "@gamedata/skill/panacea-fan.json"
import soulshade from "@gamedata/skill/soulshade-umbrella.json"
import stormbreaker from "@gamedata/skill/stormbreaker-spear.json"
import thundercry from "@gamedata/skill/thundercry-blade.json"
import unfettered from "@gamedata/skill/unfettered-rope-dart.json"
import { expect, it } from "vitest"

import { buildRotationTimeline } from "@/calculations/rotationTimeline"

import { castStep } from "./helpers/rotationSteps"
import { asSkillRecords } from "./helpers/shippedData"

const skills = asSkillRecords({
  ...mechanism,
  ...mystic,
  ...panacea,
  ...soulshade,
  ...stormbreaker,
  ...thundercry,
  ...unfettered,
})

it.each([
  ["WorldToSword", "WorldToSword", 40],
  ["SereneBreeze", "SereneBreeze", 30],
  ["GhostlyStepsUmbra", "GhostlySteps", 60],
  ["GhostlySteps", "GhostlyStepsUmbra", 60],
  ["LeapingToad", "LeapingToadFull", 8],
  ["LeapingToadFull", "LeapingToad", 8],
  ["DragonsBreathSmolder1", "DragonsBreath", 12],
  ["DragonsBreath2", "DragonsBreathSmolder", 6],
  ["SummonLightning", "SummonLightning", 30],
  ["MorningDrizzle", "MorningDrizzle", 14],
  ["CloudburstHealing", "CloudburstHealing", 20],
  ["FloatingGrace", "FloatingGrace", 30],
  ["StormRoar", "StormRoar", 20],
  ["PredatorsShield", "PredatorsShield", 12],
  ["BurnAndBury", "BurnAndBury", 12],
] as const)("waits for %s before casting %s at %i seconds", (first, second, readyAt) => {
  const rows = buildRotationTimeline({
    rotation: { name: "Global recast", steps: [castStep(first), castStep(second)] },
    initialResources: { Dew: 100 },
    skills,
    eventDefinitions: {},
    dots: {},
    effectDefinitions: {},
    innerWayConditions: [],
    innerWayRules: [],
    setupEffects: [],
    weapons: [],
  })
  const recast = rows.find(row => row.rotationIndex === 1)
  expect(recast?.cooldownWait).toBeGreaterThan(0)
  expect(recast?.startTime).toBeCloseTo(readyAt, 8)
})
