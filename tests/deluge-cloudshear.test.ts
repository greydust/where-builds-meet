import { expect, it } from "vitest"

import { calculateGlobalStatState } from "@/application/characterComposition"
import { selectableBreakthroughs, typedBreakthroughProfiles } from "@/application/gameData/setup"
import { buildPresetInventory, calculateEquippedGearEffects, defaultBuildPresets } from "@/gear"

it.each(["max", "min"])("caps effective crit on the Global %s Cloudshear build", focus => {
  const preset = defaultBuildPresets.find(entry => entry.id === `deluge-fully-relayed-${focus}-cs`)!
  for (const breakthrough of selectableBreakthroughs) {
    const inventory = buildPresetInventory(preset, typedBreakthroughProfiles[breakthrough].gearTier)
    const gear = calculateEquippedGearEffects(inventory, ["panaceaFan", "soulshadeUmbrella"])
    const { derivedStats } = calculateGlobalStatState(
      {},
      { weapons: ["panaceaFan", "soulshadeUmbrella"], breakthrough, ping: 40 },
      { rawStat: gear.stats },
      preset.setup!,
      { food: "SimmeringFishSlices", script: "None", divinecraft: "Fire" },
      "silkbindDeluge",
    )
    expect(derivedStats.effectiveCrit, `BT${breakthrough}`).toBe(0.8)
  }
})
