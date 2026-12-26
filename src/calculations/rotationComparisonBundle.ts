import {
  attunementAvailableForSettings,
  characterStatAvailableForSettings,
  innerWayConditionsFor,
  innerWayEffectRulesFor,
  selectedSetupEffects,
  setAvailableForSettings,
  setupConditionsFor,
} from "@/application/characterComposition"
import type { SetupSelections } from "@/application/contracts"
import { combatDefinitionsFor } from "@/application/gameData/previews"
import {
  breakthroughProfile,
  foodAvailableForPath,
  foodCategories,
  foodSelectionForPath,
  typedArmorSetDefinitions,
  typedArsenalDefinitions,
  typedBowRingSetDefinitions,
  typedDivinecraftDefinitions,
  typedFoodDefinitions,
  typedScriptDefinitions,
} from "@/application/gameData/setup"
import { percentageAttunementKeys } from "@/application/persistence/attunements"
import { correctedAttunement } from "@/calculations/attunementStats"
import { isKnownInnerWay } from "@/data/innerWayDefinitions"
import { setupSelectionChangesTimeline } from "@/data/scriptDefinitions"
import { allStatDefinitions } from "@/data/statDefinitions"
import {
  attunementData,
  gearData,
  maxGearRoll,
  selectSetTier,
  setSelectionChangesTimeline,
  statRollsForLevel,
} from "@/gear"
import type { BuildSetup } from "@/gear"
import { floatingGraceOptions, globalDebuffRowsFor } from "@/globalDebuffs"
import type { CharacterStats } from "@/types"

import type { AttunementStats } from "./damage"
import {
  buildRotationCalculationBundle,
  buildRotationTimeline,
  type CalculationSubject,
  type TimelineOverrides,
} from "./rotationCalculationBundle"
import type { RotationSimulationBundle, RotationSimulationVariant } from "./rotationCalculator"
import type { RotationRecord, TimelineBuildInput } from "./rotationTimeline"

/**
 * The bundle a worker calculates a rotation's comparisons from: the subject's own bundle plus one
 * variant per difference worth measuring.
 *
 * A comparison is the same rotation measured against a single change — a stat at its maximum
 * roll, the other weapon set, the next tier of a relic — so a category is a set of variants rather
 * than a result of its own. Building them needs the calculation subject and the static definitions
 * and nothing else, which is what lets the application resolve them without the rotation editor
 * being mounted: they are data about a rotation, not a view of one.
 *
 * `includeDiffs: false` yields the subject's baseline bundle, which is what a caller showing a
 * total rather than a comparison reads, so it never pays to construct a variant it will not use.
 */
export function buildRotationComparisonBundle(
  subject: CalculationSubject,
  includeDiffs = true,
): RotationSimulationBundle {
  const { settings, setupSelections, pathId } = subject
  const { buildSetup, gearStatEffect, baseStats: rawCharacterStats, attunement: attunementStats } = subject.build
  const preview = combatDefinitionsFor(subject.previewId)
  const currentGlobalDebuffs = subject.globalDebuffs
  const { script: currentScript, divinecraft: currentDivinecraft } = setupSelections
  const innerWayEffectRules = innerWayEffectRulesFor(
    buildSetup.innerWays,
    breakthroughProfile(settings).soloLevel,
    preview,
  )
  const makeTimelineInput = (_rotation: RotationRecord, overrides: TimelineOverrides = {}): TimelineBuildInput =>
    buildRotationTimeline(subject, overrides)
  const applyPriorityStatLine = (key: keyof CharacterStats, amount: number) => {
    return { ...rawCharacterStats, [key]: rawCharacterStats[key] + amount }
  }
  const gearTier = breakthroughProfile(settings).gearTier
  const priorityLevelData = statRollsForLevel(gearTier)
  const priorityCharacter = Object.fromEntries(
    Object.entries(priorityLevelData?.affix ?? {}).filter(([key]) =>
      characterStatAvailableForSettings(key as keyof CharacterStats, settings, pathId),
    ),
  ) as Partial<Record<keyof CharacterStats, number>>
  const priorityAttunement = Object.keys(attunementData)
    .filter(key => attunementAvailableForSettings(key, pathId, settings))
    .flatMap(key => {
      const amount = maxGearRoll(key, "attunement", false, gearTier)
      return typeof amount === "number" ? [[key, amount] as const] : []
    })
  const selectedInnerWays = buildSetup.innerWays.filter(row => isKnownInnerWay(row.innerWay))
  // Every setup variant compared for a rotation inherits that rotation's
  // Divinecraft damage flag, so a comparison delta isolates the varying option.
  const setupEffectsForRotation = (overrides: Partial<BuildSetup & SetupSelections> = {}) =>
    selectedSetupEffects(
      settings,
      gearStatEffect,
      buildSetup,
      setupSelections,
      pathId,
      { ...overrides, divinecraftDamage: subject.rotation.divinecraftDamage },
      preview,
    )
  const baselineSetupEffects = setupEffectsForRotation()
  const setComparisonGroups = includeDiffs
    ? Object.fromEntries(
        (
          [
            ["weaponSets", preview.weaponSetDefinitions],
            ["armorSets", typedArmorSetDefinitions],
          ] as const
        ).flatMap(([key, definitions]) =>
          Object.entries(definitions)
            .filter(([, definition]) => setAvailableForSettings(definition, settings, pathId))
            .map(([setName]) => [
              `${key}:${setName}`,
              [0, 2, 4]
                .filter(tier => tier !== buildSetup[key][setName])
                .map(tier => {
                  const selections = selectSetTier(buildSetup[key], setName, tier as 0 | 2 | 4, definitions)
                  const setupEffects = setupEffectsForRotation({ [key]: selections })
                  const rebuildTimeline = setSelectionChangesTimeline(buildSetup[key], selections, definitions)
                  return Object.assign(
                    { label: String(tier), setupEffects },
                    rebuildTimeline ? { timeline: makeTimelineInput(subject.rotation, { setupEffects }) } : {},
                  )
                }),
            ]),
        ),
      )
    : {}
  const selectedScript = currentScript
  const selectedDivinecraft = currentDivinecraft
  return {
    ...buildRotationCalculationBundle(subject),
    statPriority: includeDiffs
      ? Object.entries(priorityCharacter).map(([key, amount]) => {
          const stat = key as keyof CharacterStats
          const highestOnly = gearData.affixes[key]?.aggregation === "max"
          const currentValue = subject.build.stats[stat]
          const variantStats = applyPriorityStatLine(stat, Number(amount) - (highestOnly ? currentValue : 0))
          const definition = allStatDefinitions.find(candidate => candidate.key === key)
          const variant: RotationSimulationVariant = {
            label: definition?.label ?? key,
            maxRoll: Number(amount) * (definition?.unit === "%" ? 100 : 1),
            stats: variantStats,
          }
          if (highestOnly && currentValue !== 0) variant.referenceStats = applyPriorityStatLine(stat, -currentValue)
          return variant
        })
      : [],
    attunementPriority: includeDiffs
      ? priorityAttunement.map(([key, amount]) => {
          const variantAttunement = {
            ...attunementStats,
            [key]:
              attunementStats[key as keyof AttunementStats] +
              correctedAttunement(key as keyof AttunementStats, Number(amount), breakthroughProfile(settings)),
          }
          return {
            label: attunementData[key]?.name ?? key,
            maxRoll: Number(amount) * (percentageAttunementKeys.has(key as keyof AttunementStats) ? 100 : 1),
            attunement: variantAttunement,
          }
        })
      : [],
    innerWayPriority: includeDiffs
      ? selectedInnerWays.map(selected => {
          const definition = preview.innerWayDefinitions[selected.innerWay]
          const variantRules = innerWayEffectRules.filter(rule => rule.source !== selected.innerWay)
          const variantConditions = innerWayConditionsFor(buildSetup.innerWays, selected.innerWay)
          const setupEffects = baselineSetupEffects
          return Object.assign(
            { label: definition?.name ?? selected.innerWay },
            definition?.altersTimeline
              ? {
                  timeline: makeTimelineInput(subject.rotation, {
                    innerWayConditions: variantConditions,
                    innerWayRules: variantRules,
                    setupEffects,
                  }),
                }
              : {},
            {
              innerWayRules: variantRules,
              innerWayConditions: [...variantConditions, ...setupConditionsFor(setupEffects)],
            },
          )
        })
      : [],
    setupComparisons: includeDiffs
      ? {
          arsenal: Object.keys(typedArsenalDefinitions)
            .filter(value => value !== buildSetup.arsenal)
            .map(value => ({ label: value, setupEffects: setupEffectsForRotation({ arsenal: value }) })),
          bowRingSet: Object.keys(typedBowRingSetDefinitions)
            .filter(value => value !== buildSetup.bowRingSet)
            .map(value => ({ label: value, setupEffects: setupEffectsForRotation({ bowRingSet: value }) })),
          ...Object.fromEntries(
            foodCategories.map(({ key }) => {
              const selectedFood = foodSelectionForPath(setupSelections[key], pathId, key)
              return [
                key,
                Object.keys(typedFoodDefinitions)
                  .filter(value => value !== selectedFood && foodAvailableForPath(value, pathId, key))
                  .map(value => {
                    const setupEffects = setupEffectsForRotation({ [key]: value })
                    const rebuildTimeline = setupSelectionChangesTimeline(selectedFood, value, typedFoodDefinitions)
                    return Object.assign(
                      { label: value, setupEffects },
                      rebuildTimeline ? { timeline: makeTimelineInput(subject.rotation, { setupEffects }) } : {},
                    )
                  }),
              ]
            }),
          ),
          script: Object.entries(typedScriptDefinitions)
            .filter(([value]) => value !== selectedScript)
            .map(([value]) => {
              const setupEffects = setupEffectsForRotation({ script: value })
              const rebuildTimeline = setupSelectionChangesTimeline(selectedScript, value, typedScriptDefinitions)
              return Object.assign(
                { label: value, setupEffects },
                rebuildTimeline ? { timeline: makeTimelineInput(subject.rotation, { setupEffects }) } : {},
              )
            }),
          divinecraft: Object.entries(typedDivinecraftDefinitions)
            .filter(([value, definition]) => definition.available !== false && value !== selectedDivinecraft)
            .map(([value]) => {
              const setupEffects = setupEffectsForRotation({ divinecraft: value })
              const rebuildTimeline = setupSelectionChangesTimeline(
                selectedDivinecraft,
                value,
                typedDivinecraftDefinitions,
              )
              return Object.assign(
                { label: value, setupEffects },
                rebuildTimeline ? { timeline: makeTimelineInput(subject.rotation, { setupEffects }) } : {},
              )
            }),
          ...Object.fromEntries(
            globalDebuffRowsFor(preview.effectDefinitions).map(({ key }) => [
              `debuff:${key}`,
              [false, true]
                .filter(enabled => enabled !== Boolean(currentGlobalDebuffs[key]))
                .map(enabled => {
                  const globalDebuffs = { ...currentGlobalDebuffs, [key]: enabled }
                  return {
                    label: enabled ? "on" : "off",
                    timeline: makeTimelineInput(subject.rotation, {
                      setupEffects: baselineSetupEffects,
                      globalDebuffs: globalDebuffs,
                    }),
                  }
                }),
            ]),
          ),
          "debuff:draught": (["none", "strayhunt", "both"] as const)
            .filter(value => value !== currentGlobalDebuffs.draught)
            .map(value => ({
              label: value,
              timeline: makeTimelineInput(subject.rotation, {
                setupEffects: baselineSetupEffects,
                globalDebuffs: { ...currentGlobalDebuffs, draught: value },
              }),
            })),
          "debuff:qingyisCharm": (["none", "T1", "T6"] as const)
            .filter(value => value !== currentGlobalDebuffs.qingyisCharm)
            .map(value => {
              const globalDebuffs = { ...currentGlobalDebuffs, qingyisCharm: value }
              return {
                label: value,
                timeline: makeTimelineInput(subject.rotation, {
                  setupEffects: baselineSetupEffects,
                  globalDebuffs: globalDebuffs,
                }),
              }
            }),
          "buff:floatingGrace": floatingGraceOptions
            .filter(value => value !== currentGlobalDebuffs.floatingGrace)
            .map(value => {
              const globalDebuffs = { ...currentGlobalDebuffs, floatingGrace: value }
              return {
                label: value,
                timeline: makeTimelineInput(subject.rotation, {
                  setupEffects: baselineSetupEffects,
                  globalDebuffs: globalDebuffs,
                }),
              }
            }),
          "buff:silkbindWings": (["none", "yellow", "blue", "full"] as const)
            .filter(value => value !== currentGlobalDebuffs.silkbindWings)
            .map(value => ({
              label: value,
              timeline: makeTimelineInput(subject.rotation, {
                setupEffects: baselineSetupEffects,
                globalDebuffs: { ...currentGlobalDebuffs, silkbindWings: value },
              }),
            })),
          "buff:bossTalent": ([0, 0.15] as const)
            .filter(value => value !== currentGlobalDebuffs.bossTalent)
            .map(value => ({
              label: String(value),
              timeline: makeTimelineInput(subject.rotation, {
                setupEffects: baselineSetupEffects,
                globalDebuffs: { ...currentGlobalDebuffs, bossTalent: value },
              }),
            })),
          ...setComparisonGroups,
        }
      : ({} as Record<string, RotationSimulationVariant[]>),
  }
}
