import { IconX } from "@tabler/icons-react"
import { useState, type Dispatch, type SetStateAction, type ReactNode } from "react"

import {
  affixOptionsForGearDefinition,
  attunementData,
  gearData,
  gearNameMaxLength,
  canonicalGearAffixKey,
  gearLevels,
  legalAdditionalAffixes,
  limitGearName,
  maxGearRoll,
  type GearDefinition,
  type GearItem,
  type GearLevel,
  type GearRarity,
  type GearSlot,
  type GearValueDefinition,
} from "@/gear"
import type { GearOcrResult } from "@/gearOcr"
import { dataText, gameText, t } from "@/i18n"
import { Button } from "@/ui/Button"
import { Checkbox } from "@/ui/Checkbox"
import { NumberInput } from "@/ui/NumberInput"
import { Panel, PanelHeading } from "@/ui/Panel"
import { Select } from "@/ui/Select"

import { GearOcrModal } from "./GearOcrModal"

import "./gearSuggestions.css"

export type GearValueDraft = { key: string; value: string }

export function gearRarityLabel(rarity: GearRarity) {
  return rarity === "Gold" ? t("system.gearRarity.gold") : t("system.gearRarity.purple")
}

export type GearDraft = {
  level: GearLevel
  rarity: GearRarity
  relayed: boolean
  turnedAffixIndex?: number
  baseAffix: GearValueDraft
  additionalAffixes: GearValueDraft[]
  attunement: GearValueDraft
}

export const blankValue = (): GearValueDraft => ({ key: "", value: "" })
export const newDraft = (level: GearLevel = 100): GearDraft => ({
  level,
  rarity: "Gold",
  relayed: false,
  baseAffix: blankValue(),
  additionalAffixes: Array.from({ length: 4 }, blankValue),
  attunement: blankValue(),
})

export function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(5).replace(/0+$/, "").replace(/\.$/, "")
}

// Shift decimal digits before converting to a number so percent edits round only once.
function readDraftNumber(value: string, percentage: boolean) {
  if (!percentage) return Number(value)
  const [digits, exponent = "0"] = value.toLowerCase().split("e")
  return Number(`${digits}e${Number(exponent) - 2}`)
}

function draftRollCap(
  key: string,
  definitions: Record<string, GearValueDefinition>,
  category: "affix" | "attunement",
  relayed: boolean,
  level: GearLevel,
) {
  const maximum = maxGearRoll(key, category, relayed, level)
  if (typeof maximum !== "number") return undefined
  return Number(formatNumber(definitions[key]?.percentage ? maximum * 100 : maximum))
}

function capDraftValue(
  value: GearValueDraft,
  definitions: Record<string, GearValueDefinition>,
  category: "affix" | "attunement",
  relayed: boolean,
  level: GearLevel,
) {
  const maximum = draftRollCap(value.key, definitions, category, relayed, level)
  const numericValue = Number(value.value)
  if (maximum === undefined || !value.value.trim() || !Number.isFinite(numericValue)) return value
  if (numericValue <= maximum) return value
  return { ...value, value: String(maximum) }
}

export function capGearDraft(draft: GearDraft, relayed = draft.relayed): GearDraft {
  return {
    ...draft,
    relayed,
    baseAffix: capDraftValue(draft.baseAffix, gearData.affixes, "affix", relayed, draft.level),
    additionalAffixes: draft.additionalAffixes.map(affix =>
      capDraftValue(affix, gearData.affixes, "affix", relayed, draft.level),
    ),
    attunement: capDraftValue(draft.attunement, attunementData, "attunement", relayed, draft.level),
  }
}

export function capAndFilterGearDraft(
  draft: GearDraft,
  definition: GearDefinition | undefined,
  relayed = draft.relayed,
): GearDraft {
  const capped = capGearDraft(
    {
      ...draft,
      additionalAffixes: draft.additionalAffixes.map(affix => ({ ...affix, key: canonicalGearAffixKey(affix.key) })),
    },
    relayed,
  )
  if (!definition) return capped
  const allowedBase = affixOptionsForGearDefinition(definition, "baseAffixes", capped.level, capped.relayed)
  const allowedAdditional = affixOptionsForGearDefinition(definition, "additionalAffixes", capped.level, capped.relayed)
  return {
    ...capped,
    baseAffix: allowedBase.includes(capped.baseAffix.key) ? capped.baseAffix : blankValue(),
    additionalAffixes: capped.additionalAffixes.map(affix =>
      allowedAdditional.includes(affix.key) ? affix : blankValue(),
    ),
    turnedAffixIndex:
      capped.turnedAffixIndex !== undefined &&
      allowedAdditional.includes(capped.additionalAffixes[capped.turnedAffixIndex]?.key)
        ? capped.turnedAffixIndex
        : undefined,
  }
}

export function gearAttunementLabel(key: string) {
  const definition = attunementData[key]
  return dataText(definition?.nameKey ?? `system.attunement.${key}`, definition?.name ?? key)
}

export function GearValueEditor({
  label,
  value,
  options,
  definitions,
  category,
  relayed,
  level,
  optional = false,
  disabledKeys,
  onChange,
}: {
  label: string
  value: GearValueDraft
  options: string[]
  definitions: Record<string, GearValueDefinition>
  category: "affix" | "attunement"
  relayed: boolean
  level: GearLevel
  optional?: boolean
  disabledKeys?: Set<string>
  onChange: (next: GearValueDraft) => void
}) {
  const valueLabel = (key: string, definition?: GearValueDefinition) =>
    category === "attunement" && definition ? gearAttunementLabel(key) : gameText(definition?.name ?? key)

  const groups: [string, string[]][] =
    category === "affix"
      ? [
          [t("system.damageType.physical"), ["maxPhys", "minPhys"]],
          [
            t("ui.buildTab.boost"),
            [
              "vsBossDmg",
              "allMartialArts",
              ...options.filter(key => key.endsWith("DmgBoost") && key !== "allMysticDmgBoost"),
              "allMysticDmgBoost",
            ],
          ],
          [t("ui.buildTab.attribute"), ["power", "agility", "momentum"]],
          [t("ui.buildTab.rate"), ["precision", "crit", "affinity"]],
          [
            t("ui.buildTab.attributeAttack"),
            ["VoidAttack", "Bellstrike", "Stonesplit", "Silkbind", "Bamboocut"].flatMap(type => [
              "max" + type,
              "min" + type,
            ]),
          ],
        ]
      : [[t("ui.innerWayPicker.curated"), options.filter(key => definitions[key].pickable !== false)]]
  const remaining = new Set(options)
  const grouped = groups.map(([label, keys]) => ({ label, keys: keys.filter(key => remaining.delete(key)) }))
  grouped.push({ label: t("system.damageType.other"), keys: [...remaining] })
  const otherKeys = disabledKeys && [...disabledKeys].filter(key => key !== value.key)
  const selectedDefinition = definitions[value.key]
  const maximum = draftRollCap(value.key, definitions, category, relayed, level)
  const showValue = !selectedDefinition?.hideZero || Number(value.value) !== 0
  return (
    <div className="gear-value-editor">
      <label>
        <span>{label}</span>
        <Select
          aria-label={t("ui.buildTab.namedType", { name: label })}
          title={
            category === "attunement" && attunementData[value.key]?.nameKey ? gearAttunementLabel(value.key) : undefined
          }
          value={value.key}
          onChange={event => {
            const key = event.target.value
            let roll = selectedDefinition?.hideZero ? "" : value.value
            if (definitions[key]?.hideZero) roll = "0"
            onChange(capDraftValue({ key, value: roll }, definitions, category, relayed, level))
          }}
        >
          <option value="">{t("ui.buildTab.selectAnAttribute")}</option>
          {selectedDefinition && !options.includes(value.key) && (
            <option value={value.key} disabled>
              {valueLabel(value.key, selectedDefinition)}
            </option>
          )}
          {grouped.map(
            ({ label, keys }) =>
              keys.length > 0 && (
                <optgroup key={label} label={label}>
                  {keys.map(key => (
                    <option
                      key={key}
                      value={key}
                      disabled={key !== value.key && !!otherKeys && !legalAdditionalAffixes([...otherKeys, key])}
                    >
                      {valueLabel(key, definitions[key])}
                    </option>
                  ))}
                </optgroup>
              ),
          )}
        </Select>
      </label>
      {showValue && (
        <label className="gear-value-input">
          <span>{t("ui.buildTab.value")}</span>
          <span>
            <NumberInput
              aria-label={t("ui.buildTab.namedValue", { name: label })}
              commitMode="immediate"
              allowEmpty={optional}
              min={0}
              max={maximum}
              step="0.01"
              value={value.value}
              onChange={raw => onChange(capDraftValue({ ...value, value: raw }, definitions, category, relayed, level))}
            />
            {selectedDefinition?.percentage && <i>%</i>}
          </span>
        </label>
      )}
    </div>
  )
}

export function createGearId() {
  return globalThis.crypto?.randomUUID?.() ?? `gear-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function normalizeDraftValue(draft: GearValueDraft, definitions: Record<string, GearValueDefinition>) {
  const definition = definitions[draft.key]
  const value = Number(draft.value)
  if (!definition || !draft.value.trim() || !Number.isFinite(value) || value < 0) return undefined
  return { key: draft.key, value: readDraftNumber(formatNumber(value), definition.percentage === true) }
}

export function savedValueToDraft(
  value: { key: string; value: number },
  definitions: Record<string, GearValueDefinition>,
): GearValueDraft {
  return { key: value.key, value: formatNumber(definitions[value.key]?.percentage ? value.value * 100 : value.value) }
}

export function itemToDraft(item: GearItem): GearDraft {
  const additionalAffixes = item.additionalAffixes.map(affix => savedValueToDraft(affix, gearData.affixes))
  return {
    level: item.level,
    rarity: item.rarity,
    relayed: item.relayed === true,
    turnedAffixIndex: item.turnedAffixIndex,
    baseAffix: savedValueToDraft(item.baseAffix, gearData.affixes),
    additionalAffixes: [...additionalAffixes, ...Array.from({ length: 4 - additionalAffixes.length }, blankValue)],
    attunement: item.attunement ? savedValueToDraft(item.attunement, attunementData) : blankValue(),
  }
}

export function prepareGearItem({
  draft,
  definitionId,
  slot,
  name: enteredName,
  existingItem,
  baseAffixOptions,
  additionalAffixOptions,
  attunementOptions,
}: {
  draft: GearDraft
  definitionId: string
  slot: GearSlot
  name: string
  existingItem?: GearItem
  baseAffixOptions: string[]
  additionalAffixOptions: string[]
  attunementOptions: string[]
}): { item: GearItem } | { error: string } {
  const baseAffix = normalizeDraftValue(draft.baseAffix, gearData.affixes)
  const additionalAffixDrafts = draft.additionalAffixes.filter(affix => affix.key || affix.value.trim())
  const additionalAffixes = additionalAffixDrafts.map(affix => normalizeDraftValue(affix, gearData.affixes))
  const hasAttunementDraft = Boolean(draft.attunement.key || draft.attunement.value.trim())
  const attunement = hasAttunementDraft ? normalizeDraftValue(draft.attunement, attunementData) : undefined
  if (!baseAffix) return { error: t("ui.buildTab.baseAffixValueError") }
  if (!baseAffixOptions.includes(baseAffix.key)) return { error: t("ui.buildTab.baseAffixAvailabilityError") }
  if (additionalAffixes.some(affix => !affix) || (hasAttunementDraft && !attunement)) {
    return { error: t("ui.buildTab.optionalAttributeError") }
  }
  const existingAttunement = existingItem?.attunement
  const unchangedAttunement =
    existingAttunement?.key === draft.attunement.key &&
    savedValueToDraft(existingAttunement, attunementData).value === draft.attunement.value
  if (attunement && !unchangedAttunement && !attunementOptions.includes(attunement.key)) {
    return { error: t("ui.buildTab.attunementAvailabilityError") }
  }
  const normalizedAdditional = additionalAffixes.filter((affix): affix is NonNullable<typeof affix> => Boolean(affix))
  if (normalizedAdditional.some(affix => !additionalAffixOptions.includes(affix.key))) {
    return { error: t("ui.buildTab.additionalAffixAvailabilityError") }
  }
  const keys = normalizedAdditional.map(affix => affix.key)
  if (!legalAdditionalAffixes(keys)) {
    return {
      error:
        new Set(keys).size !== keys.length
          ? t("ui.buildTab.duplicateAffixError")
          : t("ui.buildTab.additionalAffixAvailabilityError"),
    }
  }
  const existingName = existingItem?.name ?? ""
  const name = enteredName === existingName ? existingName : limitGearName(enteredName)
  return {
    item: {
      id: existingItem?.id ?? createGearId(),
      ...(name ? { name } : {}),
      ...(gearData.gear[definitionId].weapon ? {} : { slot }),
      definitionId,
      level: draft.level,
      rarity: draft.rarity,
      ...(draft.relayed ? { relayed: true } : {}),
      ...(draft.turnedAffixIndex !== undefined && draft.additionalAffixes[draft.turnedAffixIndex]?.key
        ? { turnedAffixIndex: additionalAffixDrafts.indexOf(draft.additionalAffixes[draft.turnedAffixIndex]) }
        : {}),
      baseAffix,
      additionalAffixes: normalizedAdditional,
      ...(attunement ? { attunement: unchangedAttunement ? existingAttunement : attunement } : {}),
    },
  }
}

export function GearEditor({
  definitionId,
  definitionName,
  editingExisting,
  allowImageImport = false,
  allowTurn = true,
  showCloseButton = false,
  topControls,
  attunementDiffStatus,
  attunementDiffBadge,
  attunementReferenceNote,
  nameField,
  draft,
  error,
  baseAffixOptions,
  additionalAffixOptions,
  attunementOptions,
  selectedAdditionalKeys,
  onDraftChange,
  onImportSlot,
  onLevelChange,
  onRelayedChange,
  onCancel,
  onSave,
  suggestions,
}: {
  definition: GearDefinition
  definitionId: string
  definitionName: string
  editingExisting: boolean
  allowImageImport?: boolean
  allowTurn?: boolean
  showCloseButton?: boolean
  topControls?: ReactNode
  attunementDiffStatus?: "added" | "changed" | "removed"
  attunementDiffBadge?: string
  attunementReferenceNote?: string
  nameField?: { value: string; onChange: (name: string) => void }
  draft: GearDraft
  error: string
  baseAffixOptions: string[]
  additionalAffixOptions: string[]
  attunementOptions: string[]
  selectedAdditionalKeys: Set<string>
  onDraftChange: Dispatch<SetStateAction<GearDraft>>
  onImportSlot?: (definitionId: string) => void
  onLevelChange: (level: GearLevel) => void
  onRelayedChange: (relayed: boolean) => void
  onCancel: () => void
  onSave: () => void
  suggestions?: ReactNode
}) {
  const [ocrOpen, setOcrOpen] = useState(false)

  const importOcrResult = (result: GearOcrResult) => {
    onImportSlot?.(result.definitionId)
    const importedAdditional = result.additionalAffixes
      .slice(0, 4)
      .map(affix => savedValueToDraft(affix, gearData.affixes))
    onDraftChange(current =>
      capGearDraft({
        ...current,
        level: result.level,
        rarity: result.rarity,
        relayed: result.relayed,
        turnedAffixIndex: allowTurn ? result.turnedAffixIndex : undefined,
        baseAffix: result.baseAffix ? savedValueToDraft(result.baseAffix, gearData.affixes) : blankValue(),
        additionalAffixes: [
          ...importedAdditional,
          ...Array.from({ length: 4 - importedAdditional.length }, blankValue),
        ],
        attunement: result.attunement ? savedValueToDraft(result.attunement, attunementData) : blankValue(),
      }),
    )
  }
  const maxValue = (
    value: GearValueDraft,
    definitions: Record<string, GearValueDefinition>,
    category: "affix" | "attunement",
    relayed: boolean,
    level: GearLevel,
  ) => {
    const roll = maxGearRoll(value.key, category, relayed, level)
    return typeof roll === "number" ? savedValueToDraft({ key: value.key, value: roll }, definitions) : value
  }
  const applyMax = () =>
    onDraftChange(current => {
      return {
        ...current,
        baseAffix: maxValue(current.baseAffix, gearData.affixes, "affix", current.relayed, current.level),
        additionalAffixes: current.additionalAffixes.map(affix =>
          maxValue(affix, gearData.affixes, "affix", current.relayed, current.level),
        ),
        attunement: maxValue(current.attunement, attunementData, "attunement", current.relayed, current.level),
      }
    })
  return (
    <Panel className="gear-editor-panel" data-testid="gear-editor">
      <PanelHeading>
        <div>
          <h2>
            {editingExisting ? t("ui.buildTab.edit") : t("ui.buildTab.add")} {definitionName}
          </h2>
          <p>{t("ui.buildTab.percentageValuesAreEnteredAsPercentagePoints")}</p>
        </div>
        {showCloseButton ? (
          <div className="gear-editor-header-actions">
            {((!editingExisting && onImportSlot) || allowImageImport) && (
              <Button variant="secondary" size="small" type="button" onClick={() => setOcrOpen(true)}>
                {t("ui.buildTab.importFromImage")}
              </Button>
            )}
            <button className="icon-button" type="button" aria-label={t("ui.buildTab.cancel")} onClick={onCancel}>
              <IconX size="1em" aria-hidden />
            </button>
          </div>
        ) : (
          ((!editingExisting && onImportSlot) || allowImageImport) && (
            <Button variant="secondary" size="small" type="button" onClick={() => setOcrOpen(true)}>
              {t("ui.buildTab.importFromImage")}
            </Button>
          )
        )}
      </PanelHeading>
      <div className="gear-editor-layout">
        <div className="gear-editor-fields">
          {topControls}
          {nameField && (
            <label className="editor-field">
              <span>{t("ui.app.name")}</span>
              <input
                value={nameField.value}
                maxLength={gearNameMaxLength}
                placeholder={definitionName}
                onChange={event => nameField.onChange(event.target.value)}
              />
            </label>
          )}
          <div className="gear-editor-meta">
            <label className="editor-field">
              <span>{t("ui.buildTab.level")}</span>
              <Select value={draft.level} onChange={event => onLevelChange(Number(event.target.value) as GearLevel)}>
                {gearLevels.toReversed().map(level => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </Select>
            </label>
            <label className="editor-field">
              <span>{t("ui.buildTab.rarity")}</span>
              <Select
                value={draft.rarity}
                onChange={event => onDraftChange(current => ({ ...current, rarity: event.target.value as GearRarity }))}
              >
                <option value="Gold">{gearRarityLabel("Gold")}</option>
                <option value="Purple">{gearRarityLabel("Purple")}</option>
              </Select>
            </label>
            <div className="gear-editor-roll-controls">
              <label className="gear-relayed-toggle">
                <Checkbox checked={draft.relayed} onChange={event => onRelayedChange(event.target.checked)} />
                <span>{t("ui.buildTab.relayedOptionLabel")}</span>
              </label>
              <Button variant="secondary" size="small" type="button" onClick={applyMax}>
                {t("ui.buildTab.max")}
              </Button>
            </div>
          </div>
          <div className="gear-editor-sections">
            <div>
              <h3>{t("ui.buildTab.baseAffix")}</h3>
              <GearValueEditor
                label={t("ui.buildTab.baseAffix")}
                value={draft.baseAffix}
                options={baseAffixOptions}
                definitions={gearData.affixes}
                category="affix"
                relayed={draft.relayed}
                level={draft.level}
                onChange={baseAffix => onDraftChange(current => ({ ...current, baseAffix }))}
              />
            </div>
            <div>
              <h3>{t("ui.buildTab.additionalAffixesOptional")}</h3>
              <div className="gear-additional-affixes">
                {draft.additionalAffixes.map((affix, index) => (
                  <div className="gear-additional-row" key={index}>
                    <GearValueEditor
                      label={t("ui.buildTab.additionalAffixNumber", { number: index + 1 })}
                      value={affix}
                      options={additionalAffixOptions}
                      definitions={gearData.affixes}
                      category="affix"
                      relayed={draft.relayed}
                      level={draft.level}
                      optional
                      disabledKeys={selectedAdditionalKeys}
                      onChange={nextAffix =>
                        onDraftChange(current => ({
                          ...current,
                          turnedAffixIndex:
                            allowTurn && !(current.turnedAffixIndex === index && !nextAffix.key)
                              ? current.turnedAffixIndex
                              : undefined,
                          additionalAffixes: current.additionalAffixes.map((currentAffix, currentIndex) =>
                            currentIndex === index ? nextAffix : currentAffix,
                          ),
                        }))
                      }
                    />
                    {allowTurn && (
                      <label className="gear-turn-toggle">
                        <Checkbox
                          aria-label={t("ui.gearSuggestions.turnAffix", { number: index + 1 })}
                          checked={draft.turnedAffixIndex === index}
                          disabled={
                            !affix.key || (draft.turnedAffixIndex !== undefined && draft.turnedAffixIndex !== index)
                          }
                          onChange={event => {
                            const checked = event.target.checked
                            onDraftChange(current => ({ ...current, turnedAffixIndex: checked ? index : undefined }))
                          }}
                        />
                        <span>{t("ui.gearSuggestions.turn")}</span>
                      </label>
                    )}
                  </div>
                ))}
              </div>
            </div>
            {attunementDiffStatus || attunementDiffBadge || attunementReferenceNote ? (
              <div className="gear-editor-attunement-section" data-attunement-diff={attunementDiffStatus}>
                <div className="gear-editor-attunement-heading">
                  <h3>{t("ui.buildTab.attunementOptional")}</h3>
                  {attunementDiffBadge && <span className="gear-editor-attunement-badge">{attunementDiffBadge}</span>}
                </div>
                <GearValueEditor
                  label={t("ui.buildTab.attunement")}
                  value={draft.attunement}
                  options={attunementOptions}
                  definitions={attunementData}
                  category="attunement"
                  relayed={draft.relayed}
                  level={draft.level}
                  optional
                  onChange={attunement => onDraftChange(current => ({ ...current, attunement }))}
                />
                {attunementReferenceNote && <p className="gear-editor-attunement-note">{attunementReferenceNote}</p>}
              </div>
            ) : (
              <div>
                <h3>{t("ui.buildTab.attunementOptional")}</h3>
                <GearValueEditor
                  label={t("ui.buildTab.attunement")}
                  value={draft.attunement}
                  options={attunementOptions}
                  definitions={attunementData}
                  category="attunement"
                  relayed={draft.relayed}
                  level={draft.level}
                  optional
                  onChange={attunement => onDraftChange(current => ({ ...current, attunement }))}
                />
              </div>
            )}
          </div>
        </div>
        {suggestions}
      </div>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      <div className="editor-actions">
        <Button variant="secondary" type="button" onClick={onCancel}>
          {t("ui.buildTab.cancel")}
        </Button>
        <Button variant="primary" type="button" onClick={onSave}>
          {editingExisting ? t("ui.buildTab.saveChanges") : t("ui.buildTab.save")}
        </Button>
      </div>
      <GearOcrModal
        open={ocrOpen}
        definitionId={definitionId}
        definitionName={definitionName}
        onClose={() => setOcrOpen(false)}
        onImport={importOcrResult}
      />
    </Panel>
  )
}
