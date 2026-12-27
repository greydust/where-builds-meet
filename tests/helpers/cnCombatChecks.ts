import { assert, expect, it } from "vitest"

import { combatDefinitionsFor } from "@/application/gameData/previews"
import { rotationEventDefinitions } from "@/application/gameData/rotationEffects"
import { typedBreakthroughProfiles } from "@/application/gameData/setup"
import { buildPresetRotationBundle } from "@/application/graduation"
import { defaultRotationEntries } from "@/application/rotationCatalog"
import { calculateRotationBaseline } from "@/calculations/rotationCalculator"
import { buildRotationTimeline } from "@/calculations/rotationTimeline"
import { martialArtEffectsForRank } from "@/data/martialArtTalents"
import { defaultGlobalDebuffs } from "@/globalDebuffs"
export function checkCNCombat(previewId: string | null, breakthroughs: string[]) {
  const definitions = combatDefinitionsFor(previewId)
  it.each(breakthroughs)("limits CN Unfading Flower refunds to 160 Blossoms per 12 seconds at BT%s", bt => {
    const times = [0, ...Array<number>(31).fill(1), 11.99, 12, 12.01, 13, 13.1]
    const timeline = buildRotationTimeline({
      rotation: { name: "Refund window", steps: [{ type: "skill", skill: "Volley" }] },
      skills: {
        Volley: {
          name: "Volley",
          castTime: 14,
          tags: ["UnfadingFlowerProjectile"],
          action: times.map(time => ({ type: "damage", phyCoef: 1, time })),
        },
      },
      initialDebuffs: [{ name: "Exhausted", persistent: true }],
      initialResources: { Blossoms: 0 },
      resourceMaximums: { Blossoms: 200 },
      eventDefinitions: rotationEventDefinitions,
      dots: {},
      effectDefinitions: definitions.effectDefinitions,
      innerWayConditions: [],
      innerWayRules: [],
      setupEffects: martialArtEffectsForRank(
        definitions.martialArtDefinitions,
        ["vernalUmbrella"],
        typedBreakthroughProfiles[bt].martialArtTalentRank,
      ),
      weapons: ["vernalUmbrella"],
      maxHP: 1000,
    })
    const states = timeline.find(row => row.step.skill === "Volley")!.actionStates
    expect(times.slice(32).map((_, i) => states[i + 32].resources.Blossoms)).toEqual([160, 160, 165, 165, 170])
  })

  it.each(["pure-dummy-1-min", "pure-dummy-1-min-infinite-vitality"])(
    "keeps Snowparting follow-ups available in CN %s",
    id => {
      const preset = defaultRotationEntries.find(entry => entry.id === id)!
      const bundle = buildPresetRotationBundle(
        {
          pathId: "stonesplitStrength",
          martialArts: ["snowparting", "phalanxbane"],
          breakthrough: "26",
          rotation: preset.rotation,
          skillOverrides: {},
          previewId,
          globalDebuffs: defaultGlobalDebuffs,
          food: "SimmeringFishSlices",
          script: "None",
          divinecraft: "Fire",
        },
        "pure-full-min",
      )
      assert(bundle)
      const { timeline } = calculateRotationBaseline(bundle, true)
      expect(timeline.some(row => row.step.skill === "SnowpartingConversion")).toBe(true)
      expect(timeline.filter(row => row.invalidCombo).map(row => row.step.skill)).toEqual([])
    },
  )
}
