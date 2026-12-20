import { IconArrowBackUp, IconArrowRight } from "@tabler/icons-react"
import { useMemo, useState } from "react"

import { formatThroughput, formatThroughputDelta, throughputDeltaClass } from "@/application/formatting"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import type { MeasurementContext } from "@/calculations/rotationCalculationBundle"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import {
  affixOptionsForGearDefinition,
  attunementData,
  cachedAttunementOptions,
  gearData,
  gearDefinitionForSlot,
  gearSlots,
  isGearItemCompatible,
  type BuildEntry,
  type GearInventory,
  type GearItem,
  type GearLevel,
  type GearSlot,
} from "@/gear"
import { gameText, t } from "@/i18n"
import type { WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { Select } from "@/ui/Select"

import {
  capAndFilterGearDraft,
  createGearId,
  gearAttunementLabel,
  GearEditor,
  gearRarityLabel,
  itemToDraft,
  newDraft,
  prepareGearItem,
  type GearDraft,
} from "./GearEditor"
import {
  diffGearSlot,
  equippedSlotItem,
  formatAttunementEntry,
  formatPercentChange,
  formatSignedGearValue,
  type GearValueDiff,
} from "./gearPlanDiff"
import { useBuildThroughputs, type ThroughputTarget } from "./useBuildThroughputs"

import styles from "./gearPlanner.module.css"

function withoutTurn(draft: GearDraft): GearDraft {
  return { ...draft, turnedAffixIndex: undefined }
}

function inventoryWithDraftSlot(
  current: GearInventory,
  plan: GearInventory,
  slot: GearSlot,
  draftItem: GearItem,
  weapons: [WeaponId, WeaponId],
): GearInventory {
  const items: GearItem[] = []
  const equipped: GearInventory["equipped"] = {}
  for (const candidateSlot of gearSlots) {
    const item =
      candidateSlot === slot
        ? draftItem
        : (equippedSlotItem(plan, candidateSlot, weapons) ?? equippedSlotItem(current, candidateSlot, weapons))
    if (!item) continue
    equipped[candidateSlot] = item.id
    items.push(item)
  }
  return { items, equipped }
}

type DraftAttunementDiff =
  | { kind: "type"; status: "added" | "changed" | "removed"; badge: string }
  | { kind: "value"; badge: string; positive: boolean }

function formatDraftAttunement(draftValue: GearDraft["attunement"], previewAttunement?: GearItem["attunement"]) {
  if (previewAttunement) return formatAttunementEntry(previewAttunement)
  if (!draftValue.key) return t("ui.app.none")
  const def = attunementData[draftValue.key]
  const label = gearAttunementLabel(draftValue.key)
  const trimmed = draftValue.value.trim()
  if (!trimmed || (def?.hideZero && Number(trimmed) === 0)) return label
  return `${label} (${trimmed}${def?.percentage ? "%" : ""})`
}

function editorAffixDiffBadge(diff: GearValueDiff) {
  const def = diff.planned ? gearData.affixes[diff.planned.key] : undefined
  switch (diff.kind) {
    case "added":
      return t("ui.gearPlanner.diffNew")
    case "changed-value":
      return diff.delta !== undefined ? formatSignedGearValue(diff.delta, def) : t("ui.gearPlanner.diffChanged")
    case "changed-key":
    case "removed":
    case "same":
      return t("ui.gearPlanner.diffChanged")
  }
}

export type PlannerPresetOption = { id: string; name: string; inventory: GearInventory }

const emptyPresetBuilds: readonly PlannerPresetOption[] = []

export function GearPlannerEditor({
  slot,
  currentItem,
  plannedItem,
  build,
  currentInventory,
  planInventory,
  gearItems,
  presetBuilds = emptyPresetBuilds,
  weapons,
  martialArtTags,
  pathTag,
  gearTier,
  measurement,
  rotation,
  error,
  onCancel,
  onSave,
}: {
  slot: GearSlot
  currentItem?: GearItem
  plannedItem?: GearItem
  build: BuildEntry
  currentInventory: GearInventory
  planInventory: GearInventory
  gearItems: GearItem[]
  presetBuilds?: readonly PlannerPresetOption[]
  weapons: [WeaponId, WeaponId]
  martialArtTags?: string[]
  pathTag?: string
  gearTier: GearLevel
  measurement: MeasurementContext
  rotation?: RotationRecord
  error: string
  onCancel: () => void
  onSave: (item: GearItem) => void
}) {
  const initialSource = plannedItem ?? currentItem
  const { definition, definitionId } = gearDefinitionForSlot(slot, weapons)
  const [draft, setDraft] = useState<GearDraft>(() =>
    withoutTurn(initialSource ? itemToDraft(initialSource) : newDraft(gearTier)),
  )
  const [name, setName] = useState(initialSource?.name ?? "")
  const [selectedSourceId, setSelectedSourceId] = useState("")
  const [validationError, setValidationError] = useState("")
  const nameField = useMemo(() => ({ value: name, onChange: setName }), [name])

  const baseAffixOptions = useMemo(
    () => affixOptionsForGearDefinition(definition, "baseAffixes", draft.level, draft.relayed, false),
    [definition, draft.level, draft.relayed],
  )
  const additionalAffixOptions = useMemo(
    () => affixOptionsForGearDefinition(definition, "additionalAffixes", draft.level, draft.relayed),
    [definition, draft.level, draft.relayed],
  )
  const resolvedMartialArtTags = useMemo(
    () => martialArtTags ?? weapons.map(weapon => martialArtDefinitions[weapon].tag),
    [martialArtTags, weapons],
  )
  const resolvedPathTag =
    pathTag ??
    (measurement.environment.pathId === "mixed" ? undefined : typedPathDefinitions[measurement.environment.pathId].tag)
  const attunementOptions = useMemo(
    () => cachedAttunementOptions(definitionId, resolvedPathTag, resolvedMartialArtTags),
    [definitionId, resolvedPathTag, resolvedMartialArtTags],
  )

  const presetSlotItems = useMemo(
    () =>
      presetBuilds.flatMap(entry => {
        const item = equippedSlotItem(entry.inventory, slot, weapons)
        return item ? [{ id: entry.id, name: entry.name, item }] : []
      }),
    [presetBuilds, slot, weapons],
  )

  const compatibleInventoryItems = useMemo(
    () => gearItems.filter(candidate => isGearItemCompatible(candidate, slot, weapons)),
    [gearItems, slot, weapons],
  )

  const previewItem = useMemo(() => {
    const result = prepareGearItem({
      draft: withoutTurn(draft),
      definitionId,
      slot,
      name,
      existingItem: plannedItem ? { ...plannedItem, id: "planner-draft-preview" } : undefined,
      baseAffixOptions,
      additionalAffixOptions,
      attunementOptions,
    })
    return "item" in result ? { ...result.item, id: "planner-draft-preview" } : undefined
  }, [draft, definitionId, slot, name, plannedItem, baseAffixOptions, additionalAffixOptions, attunementOptions])

  const liveDiff = useMemo(
    () => (previewItem ? diffGearSlot(slot, currentItem, previewItem) : undefined),
    [slot, currentItem, previewItem],
  )

  const draftAttunementDiff = useMemo<DraftAttunementDiff | undefined>(() => {
    const curKey = currentItem?.attunement?.key ?? ""
    const curVal = currentItem?.attunement?.value
    const nextKey = draft.attunement.key
    const nextRaw = draft.attunement.value.trim()
    const def = nextKey ? attunementData[nextKey] : undefined
    const nextVal = nextKey && nextRaw ? Number(nextRaw) / (def?.percentage ? 100 : 1) : undefined

    if (!curKey && !nextKey) return undefined
    if (!curKey && nextKey) return { kind: "type", status: "added", badge: t("ui.gearPlanner.diffNew") }
    if (curKey && !nextKey) return { kind: "type", status: "removed", badge: t("ui.gearPlanner.diffRemoved") }
    if (curKey !== nextKey) return { kind: "type", status: "changed", badge: t("ui.gearPlanner.diffChanged") }
    if (
      curVal !== undefined &&
      nextVal !== undefined &&
      Number.isFinite(nextVal) &&
      Math.abs(curVal - nextVal) > 1e-6
    ) {
      return { kind: "value", badge: formatSignedGearValue(nextVal - curVal, def), positive: nextVal > curVal }
    }
    return undefined
  }, [currentItem, draft.attunement])

  const attunementTypeDiff = draftAttunementDiff?.kind === "type" ? draftAttunementDiff : undefined

  const attunementReferenceNote = useMemo(() => {
    if (!attunementTypeDiff) return undefined
    if (currentItem?.attunement) {
      return t("ui.gearPlanner.mainGearAttunement", { name: formatAttunementEntry(currentItem.attunement) })
    }
    return t("ui.gearPlanner.mainGearNoAttunement")
  }, [attunementTypeDiff, currentItem])

  const previewTargets = useMemo<ThroughputTarget[]>(() => {
    if (!rotation || !previewItem) return []
    const draftInventory = inventoryWithDraftSlot(currentInventory, planInventory, slot, previewItem, weapons)
    return [
      { key: "current", build },
      { key: "draft", build, gearInventory: draftInventory },
    ]
  }, [rotation, previewItem, currentInventory, planInventory, slot, weapons, build])

  const readings = useBuildThroughputs({
    targets: previewTargets,
    gearItems,
    context: measurement,
    rotation,
    editorSweep: true,
  })
  const currentReading = readings.current
  const draftReading = readings.draft
  const dpsDelta = currentReading && draftReading ? draftReading.dps - currentReading.dps : undefined
  const dpsPct = dpsDelta !== undefined ? formatPercentChange(dpsDelta, currentReading?.dps) : undefined

  function loadSourcePiece(sourceKey: string) {
    setSelectedSourceId(sourceKey)
    if (sourceKey.startsWith("preset:")) {
      const presetId = sourceKey.slice("preset:".length)
      const preset = presetSlotItems.find(entry => entry.id === presetId)
      if (!preset) return
      setDraft(withoutTurn(capAndFilterGearDraft(itemToDraft(preset.item), definition)))
      setName("")
      setValidationError("")
      return
    }
    if (sourceKey.startsWith("inventory:")) {
      const itemId = sourceKey.slice("inventory:".length)
      const found = compatibleInventoryItems.find(candidate => candidate.id === itemId)
      if (!found) return
      setDraft(withoutTurn(capAndFilterGearDraft(itemToDraft(found), definition)))
      setName(found.name ?? "")
      setValidationError("")
    }
  }

  function resetToMainGear() {
    if (!currentItem) return
    setDraft(withoutTurn(itemToDraft(currentItem)))
    setName(currentItem.name ?? "")
    setSelectedSourceId("")
    setValidationError("")
  }

  function save() {
    const result = prepareGearItem({
      draft: withoutTurn(draft),
      definitionId,
      slot,
      name,
      existingItem: plannedItem,
      baseAffixOptions,
      additionalAffixOptions,
      attunementOptions,
    })
    if ("error" in result) {
      setValidationError(result.error)
      return
    }
    setValidationError("")
    // Ensure a brand-new plan entry gets a distinct ID from the equipped item and never carries Turn history.
    const { turnedAffixIndex: _ignored, ...cleanItem } = result.item
    const finalItem: GearItem = plannedItem ? cleanItem : { ...cleanItem, id: createGearId() }
    onSave(finalItem)
  }

  function renderTopControls() {
    const hasPieceSources = presetSlotItems.length > 0 || compatibleInventoryItems.length > 0
    if (!hasPieceSources && !currentItem) return undefined
    return (
      <div className={styles.editorQuickBar}>
        {hasPieceSources && (
          <label className={styles.editorInventoryField}>
            <span>{t("ui.gearPlanner.loadPiece")}</span>
            <Select
              aria-label={t("ui.gearPlanner.loadPiece")}
              value={selectedSourceId}
              onChange={event => loadSourcePiece(event.target.value)}
            >
              <option value="">{t("ui.gearPlanner.selectPresetOrInventory")}</option>
              {presetSlotItems.length > 0 && (
                <optgroup label={t("ui.gearPlanner.presetBuilds")}>
                  {presetSlotItems.map(entry => {
                    const attuneSuffix = entry.item.attunement
                      ? ` · ${gearAttunementLabel(entry.item.attunement.key)}`
                      : ""
                    return (
                      <option key={`preset-${entry.id}`} value={`preset:${entry.id}`}>
                        {`${entry.name} (${entry.item.level} ${gearRarityLabel(entry.item.rarity)})${attuneSuffix}`}
                      </option>
                    )
                  })}
                </optgroup>
              )}
              {compatibleInventoryItems.length > 0 && (
                <optgroup label={t("ui.gearPlanner.savedInventory")}>
                  {compatibleInventoryItems.map(candidate => {
                    const label = candidate.name?.trim() || gameText(gearData.gear[candidate.definitionId]?.name)
                    const attuneSuffix = candidate.attunement
                      ? ` · ${gearAttunementLabel(candidate.attunement.key)}`
                      : ""
                    return (
                      <option key={`inv-${candidate.id}`} value={`inventory:${candidate.id}`}>
                        {`${label} (${candidate.level} ${gearRarityLabel(candidate.rarity)})${attuneSuffix}`}
                      </option>
                    )
                  })}
                </optgroup>
              )}
            </Select>
          </label>
        )}
        {currentItem && (
          <Button variant="secondary" size="small" type="button" onClick={resetToMainGear}>
            <IconArrowBackUp size="1em" aria-hidden />
            <span>{t("ui.gearPlanner.resetToMainGear")}</span>
          </Button>
        )}
      </div>
    )
  }

  function renderDraftImpactBody() {
    if (!rotation) return <p>{t("ui.gearSuggestions.needsRotation")}</p>
    if (!previewItem) return <p>{t("ui.gearSuggestions.needsValues")}</p>
    if (!currentReading || !draftReading) return <p>{t("ui.gearSuggestions.calculating")}</p>
    return (
      <div className={styles.editorDpsPreview} aria-live="polite">
        <strong>
          {formatThroughput(draftReading.dps)} {t("system.dps")}
        </strong>
        {dpsDelta !== undefined && formatThroughputDelta(dpsDelta) !== "0" ? (
          <span className={`${styles.deltaPill} ${throughputDeltaClass(dpsDelta, "damage")}`}>
            {formatThroughputDelta(dpsDelta)}
            {dpsPct ? ` (${dpsPct})` : ""}
          </span>
        ) : (
          <span className={styles.editorMatchNote}>{t("ui.gearPlanner.matchesMainGear")}</span>
        )}
      </div>
    )
  }

  function renderLivePreviewAside() {
    const nextAttunementLabel = formatDraftAttunement(draft.attunement, previewItem?.attunement)
    return (
      <aside className={`gear-suggestions ${styles.editorPreview}`} aria-label={t("ui.gearPlanner.livePreview")}>
        <section>
          <h4>{t("ui.gearPlanner.draftImpact")}</h4>
          {renderDraftImpactBody()}
        </section>

        <section
          className={attunementTypeDiff ? styles.editorAttunementPreviewDiff : undefined}
          data-attunement-diff={attunementTypeDiff?.status}
        >
          <div className={styles.editorPreviewHeading}>
            <h4>{t("ui.buildTab.attunement")}</h4>
            {attunementTypeDiff && <span className={styles.attunementBadge}>{attunementTypeDiff.badge}</span>}
            {draftAttunementDiff?.kind === "value" && (
              <strong className={draftAttunementDiff.positive ? "damage-positive" : "damage-negative"}>
                {draftAttunementDiff.badge}
              </strong>
            )}
          </div>
          {draftAttunementDiff ? (
            <div className={styles.attunementChangeValues}>
              <span className={styles.attunementFrom}>{formatAttunementEntry(currentItem?.attunement)}</span>
              <IconArrowRight size="0.875rem" stroke={2} className={styles.inlineArrow} aria-hidden />
              <span className={attunementTypeDiff ? styles.attunementTo : undefined}>{nextAttunementLabel}</span>
            </div>
          ) : (
            <p>{t("ui.gearPlanner.matchesMainGear")}</p>
          )}
        </section>

        <section>
          <h4>{t("ui.gearPlanner.affixChanges")}</h4>
          {liveDiff && liveDiff.hasAffixChange ? (
            <ul className={styles.editorAffixDiffList}>
              {liveDiff.baseAffix.kind !== "same" && liveDiff.baseAffix.planned && (
                <li>
                  <span>{gameText(gearData.affixes[liveDiff.baseAffix.planned.key]?.name)}</span>
                  <span className={styles.editorAffixBadge}>{editorAffixDiffBadge(liveDiff.baseAffix)}</span>
                </li>
              )}
              {liveDiff.additionalAffixes.map(diff => {
                if (diff.kind === "same" || !diff.planned) return null
                const def = gearData.affixes[diff.planned.key]
                return (
                  <li key={diff.planned.key}>
                    <span>{gameText(def?.name ?? diff.planned.key)}</span>
                    <span className={styles.editorAffixBadge}>{editorAffixDiffBadge(diff)}</span>
                  </li>
                )
              })}
              {liveDiff.removedAdditionalAffixes.map(removed => (
                <li key={`removed-${removed.key}`} className={styles.editorAffixRemoved}>
                  <del>{gameText(gearData.affixes[removed.key]?.name ?? removed.key)}</del>
                  <span className={styles.editorAffixBadge}>{t("ui.gearPlanner.diffRemoved")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("ui.gearPlanner.matchesMainGear")}</p>
          )}
        </section>
      </aside>
    )
  }

  return (
    <GearEditor
      definition={definition}
      definitionId={definitionId}
      definitionName={gameText(definition.name)}
      editingExisting={Boolean(plannedItem)}
      allowImageImport
      allowTurn={false}
      showCloseButton
      topControls={renderTopControls()}
      attunementDiffStatus={attunementTypeDiff?.status}
      attunementDiffBadge={attunementTypeDiff?.badge}
      attunementReferenceNote={attunementReferenceNote}
      nameField={nameField}
      draft={draft}
      error={validationError || error}
      baseAffixOptions={baseAffixOptions}
      additionalAffixOptions={additionalAffixOptions}
      attunementOptions={attunementOptions}
      selectedAdditionalKeys={new Set(draft.additionalAffixes.map(affix => affix.key).filter(Boolean))}
      onDraftChange={setDraft}
      onLevelChange={level =>
        setDraft(current => withoutTurn(capAndFilterGearDraft({ ...current, level }, definition)))
      }
      onRelayedChange={relayed => setDraft(current => withoutTurn(capAndFilterGearDraft(current, definition, relayed)))}
      onCancel={onCancel}
      onSave={save}
      suggestions={renderLivePreviewAside()}
    />
  )
}
