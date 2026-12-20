import type { SkillRecord, TimelineRow } from "@/calculations/rotationTimeline"
import { dataText, gameText, getLocale, t } from "@/i18n"
import { migrateSkillTiming, skillCastDefinitions, type SkillInterruptDescription } from "@/skillInterrupts"
import type { EditorCategory } from "@/skillOverrides"
import type { WeaponId } from "@/types"

import { martialArtDefinitions } from "./gameData/martialArts"
import {
  allSkillDefinitions,
  defaultEditorMaps,
  dotDefinitions,
  skillCategoryByWeapon,
  skillDataNamespaceById,
} from "./gameData/skills"
import { rotationSkillAliasLabel, rotationSkillAliasName } from "./rotationSkillAliases"

export function skillCategoryLabel(category: EditorCategory) {
  switch (category) {
    case "Mystic":
      return t("system.damageType.mystic")
    case "General":
      return t("ui.app.generalCategory")
    case "Mechanism":
      return t("ui.app.mechanismCategory")
    case "Buff":
      return t("ui.app.buff")
    case "Debuff":
      return t("ui.app.debuff")
    case "DOT":
      return t("ui.app.dotCategory")
    default: {
      const weapon = Object.entries(skillCategoryByWeapon).find(([, value]) => value === category)?.[0]
      return weapon ? gameText(martialArtDefinitions[weapon as WeaponId].name) : category
    }
  }
}

export function formatNumber(value: number, precision = 2) {
  if (Number.isInteger(value)) return String(value)
  const trimmed = value
    .toFixed(precision)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "")
  return trimmed === "-0" ? "0" : trimmed
}

export function deltaPrefix(value: number) {
  return value > 0 && formatNumber(value) !== "0" ? "+" : ""
}

export type ThroughputChannel = "damage" | "healing"

/**
 * Damage, healing, and the per-second rates taken from them are magnitudes a reader weighs
 * against one another, so they are all presented the same way.
 *
 * A thousand separator only earns its place once a number is long enough that a reader would
 * lose track of it without one. Under that, the number is written out in full however many
 * digits it has: a separator inside a number already short enough to count at a glance reads
 * as noise, and it makes two figures of similar size occupy visibly different widths.
 */
const groupingThreshold = 10_000
const defaultPrecision = 2
const roundingLocale = "en"

const amountFormatters = new Map<string, Intl.NumberFormat>()

function amountFormatter(locale: string, precision: number, grouped: boolean) {
  const key = `${locale}|${precision}|${grouped}`
  const cached = amountFormatters.get(key)
  if (cached) return cached
  const created = new Intl.NumberFormat(locale, {
    useGrouping: grouped,
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  })
  amountFormatters.set(key, created)
  return created
}

/**
 * The magnitude a reader will actually see, as a number rather than as text.
 *
 * `Intl` rounds the shortest decimal representation of a value, which `toFixed` does not:
 * `1.005` is `1.00` to `toFixed` and `1.01` to `Intl`. A caller that needs a number to
 * decide something — whether a difference reads as an increase, say — has to round the way the
 * formatter rounds or it can contradict the text printed next to it, and reading the magnitude
 * back out of a formatter is the only way to get exactly that rounding.
 *
 * The read-back runs in a fixed locale rather than the reader's, because a reader's locale may
 * separate the decimals with a character the number parser does not accept. How a number is
 * presented is the reader's business; what the number is, is not.
 */
function roundedThroughput(value: number, precision = defaultPrecision) {
  return Number(amountFormatter(roundingLocale, precision, false).format(value))
}

/**
 * A magnitude in the reader's locale, grouped only once it is large enough to need it. The
 * threshold is judged on the rounded magnitude, so a number that rounds up across it is
 * grouped like the number it turns into instead of showing digits that disagree with each other.
 */
export function formatThroughput(value: number, precision = defaultPrecision) {
  const rounded = roundedThroughput(value, precision)
  return amountFormatter(getLocale(), precision, Math.abs(rounded) >= groupingThreshold).format(rounded)
}

/**
 * The signed form, for a difference between two magnitudes. A difference of nothing is written
 * as `0`: a sign and its decimals on a value that is not there is noise, and the sign would
 * claim a direction that `throughputDeltaClass` reads as no change at all.
 */
export function formatThroughputDelta(value: number, precision = defaultPrecision) {
  const rounded = roundedThroughput(value, precision)
  if (rounded === 0) return "0"
  return rounded > 0 ? `+${formatThroughput(rounded, precision)}` : formatThroughput(rounded, precision)
}

const throughputChannelName: Record<ThroughputChannel, string> = { damage: "damage", healing: "healing" }

export function throughputDeltaClass(value: number, channel: ThroughputChannel) {
  const rounded = roundedThroughput(value)
  if (rounded === 0) return "throughput-neutral"
  return `${throughputChannelName[channel]}-${rounded > 0 ? "positive" : "negative"}`
}

const skillExecutionDefinitions = skillCastDefinitions(allSkillDefinitions)

export function skillFieldText(skillId: string, skill: SkillRecord | undefined, field: "name" | "shortName") {
  const defaultEffect = defaultEditorMaps.Debuff[skillId] ?? defaultEditorMaps.Buff[skillId]
  const definition = skill ?? dotDefinitions[skillId] ?? defaultEffect
  const value = definition?.[field]?.trim()
  if (!value) return field === "name" ? skillId : ""
  const sourceId = migrateSkillTiming({ type: "skill", skill: skillId }, allSkillDefinitions).skill ?? skillId
  const namespace = skillDataNamespaceById.get(sourceId)
  const defaultValue = skillExecutionDefinitions[skillId]?.[field]?.trim()
  if (sourceId !== skillId && value === allSkillDefinitions[sourceId]?.[field]?.trim())
    return dataText(`data.skill.${namespace}.${sourceId}.${field}`, value)
  if (!namespace && value === (dotDefinitions[skillId] ?? defaultEffect)?.[field]?.trim()) return gameText(value)
  return namespace && value === defaultValue ? dataText(`data.skill.${namespace}.${skillId}.${field}`, value) : value
}

export function skillNames(skillId: string, skill: SkillRecord | undefined, row?: TimelineRow) {
  // The VC input stays selectable under its usual name. Only the worker
  // knows which variant ran, including a Lethal activation from momentum.
  const variant = row?.actionSkillTags?.[0]?.includes("BoltSharpVC") && row.actionSkillIds?.[0]
  const name = skillFieldText(skillId, skill, "name")
  return {
    name: !skill && name === skillId ? rotationSkillAliasLabel(skillId) : name,
    shortName: variant
      ? skillFieldText(variant, allSkillDefinitions[variant], "shortName")
      : skillFieldText(skillId, skill, "shortName"),
  }
}

export function skillDisplayName(skill: SkillRecord | undefined, fallback = "", skillId = fallback, row?: TimelineRow) {
  const { name, shortName } = skillNames(skillId, skill, row)
  return shortName && shortName !== name ? `${name} (${shortName})` : name
}

export function interruptDescriptionText(description: SkillInterruptDescription) {
  switch (description.kind) {
    case "hit":
      return t("ui.app.interruptHit", { count: description.count })
    case "blossoms":
      return `${description.count} ${t("system.resource.blossoms")}`
    case "throws":
      return t("ui.app.interruptThrows", { count: description.count })
    case "skillShortName": {
      const skill = allSkillDefinitions[description.skillId]
      return (
        skillFieldText(description.skillId, skill, "shortName") || skillFieldText(description.skillId, skill, "name")
      )
    }
    case "alias":
      return rotationSkillAliasName(description.skillId)
    case "instantDrink":
      return t("ui.app.instantDrink")
    case "startup":
      return t("ui.app.interruptStartup")
    case "recovery":
      return t("ui.app.interruptRecovery")
    case "interrupt":
      return t("ui.app.interruptTiming")
    case "summon":
      return t("ui.app.interruptSummon")
    case "dodge": {
      const label = skillFieldText("Dodge", allSkillDefinitions.Dodge, "name")
      return getLocale() === "en" ? label.toLowerCase() : label
    }
  }
}

export function formatResourceRange(value: number, range: { minimum: number; maximum: number } | undefined) {
  if (!range || Math.abs(range.maximum - range.minimum) < 1e-9) return formatNumber(value)
  return `${formatNumber(range.minimum)} ~ ${formatNumber(range.maximum)}`
}
