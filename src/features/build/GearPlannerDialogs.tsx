import { IconX } from "@tabler/icons-react"

import { gearSlots } from "@/gear"
import { t } from "@/i18n"
import { Button } from "@/ui/Button"
import { Checkbox } from "@/ui/Checkbox"
import { Chip } from "@/ui/Chip"
import { Dialog } from "@/ui/Dialog"
import { Select } from "@/ui/Select"

import type { PlanChangesSummary } from "./gearPlanDiff"
import type { PlannerPresetOption } from "./GearPlannerEditor"

import styles from "./gearPlanner.module.css"

export type LoadableBuildOption = PlannerPresetOption & { isDefault: boolean }

export function LoadBuildDialog({
  open,
  onClose,
  presetOptions,
  customOptions,
  selectedBuildId,
  onSelectBuildId,
  preview,
  showCreateNewOption,
  loadAsNewPlan,
  onLoadAsNewPlanChange,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  presetOptions: readonly LoadableBuildOption[]
  customOptions: readonly LoadableBuildOption[]
  selectedBuildId: string
  onSelectBuildId: (id: string) => void
  preview?: PlanChangesSummary
  showCreateNewOption: boolean
  loadAsNewPlan: boolean
  onLoadAsNewPlanChange: (value: boolean) => void
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onClose={onClose} className={styles.saveBuildDialog} label={t("ui.gearPlanner.loadBuildTitle")}>
      <div className="dialog-heading">
        <h2>{t("ui.gearPlanner.loadBuildTitle")}</h2>
        <button className="icon-button" type="button" aria-label={t("ui.buildTab.cancel")} onClick={onClose}>
          <IconX size="1em" aria-hidden />
        </button>
      </div>
      <p className={styles.dialogDescription}>{t("ui.gearPlanner.loadBuildDescription")}</p>
      <form
        className={styles.saveBuildForm}
        onSubmit={event => {
          event.preventDefault()
          onConfirm()
        }}
      >
        <label className="editor-field">
          <span>{t("ui.gearPlanner.targetBuild")}</span>
          <Select
            aria-label={t("ui.gearPlanner.targetBuild")}
            value={selectedBuildId}
            onChange={event => onSelectBuildId(event.target.value)}
          >
            {presetOptions.length > 0 && (
              <optgroup label={t("ui.gearPlanner.presetBuilds")}>
                {presetOptions.map(option => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </optgroup>
            )}
            {customOptions.length > 0 && (
              <optgroup label={t("ui.gearPlanner.customBuilds")}>
                {customOptions.map(option => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </optgroup>
            )}
          </Select>
        </label>
        {preview && (
          <div className={styles.loadPreviewBar}>
            {preview.modifiedSlotCount > 0 ? (
              <>
                <Chip className={styles.slotSummaryChip}>
                  {t("ui.gearPlanner.modifiedSlotsCount", {
                    count: preview.modifiedSlotCount,
                    total: gearSlots.length,
                  })}
                </Chip>
                {preview.attunementTypeChangedCount > 0 && (
                  <Chip className={styles.attunementSummaryChip}>
                    {t("ui.gearPlanner.attunementCountBadge", { count: preview.attunementTypeChangedCount })}
                  </Chip>
                )}
              </>
            ) : (
              <span className={styles.loadPreviewEmpty}>{t("ui.gearPlanner.alreadyMatchesBuild")}</span>
            )}
          </div>
        )}
        {showCreateNewOption && (
          <label className={styles.dialogCheckbox}>
            <Checkbox checked={loadAsNewPlan} onChange={event => onLoadAsNewPlanChange(event.target.checked)} />
            <span>{t("ui.gearPlanner.createAsNewPlan")}</span>
          </label>
        )}
        <div className="dialog-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            {t("ui.buildTab.cancel")}
          </Button>
          <Button variant="primary" type="submit" disabled={!preview || preview.modifiedSlotCount === 0}>
            {t("ui.gearPlanner.loadIntoPlan")}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export function SaveAsBuildDialog({
  open,
  onClose,
  buildName,
  onBuildNameChange,
  openAfterSave,
  onOpenAfterSaveChange,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  buildName: string
  onBuildNameChange: (value: string) => void
  openAfterSave: boolean
  onOpenAfterSaveChange: (value: boolean) => void
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      className={styles.saveBuildDialog}
      label={t("ui.gearPlanner.saveAsBuildTitle")}
    >
      <div className="dialog-heading">
        <h2>{t("ui.gearPlanner.saveAsBuildTitle")}</h2>
        <button className="icon-button" type="button" aria-label={t("ui.buildTab.cancel")} onClick={onClose}>
          <IconX size="1em" aria-hidden />
        </button>
      </div>
      <p className={styles.dialogDescription}>{t("ui.gearPlanner.saveAsBuildDescription")}</p>
      <form
        className={styles.saveBuildForm}
        onSubmit={event => {
          event.preventDefault()
          onConfirm()
        }}
      >
        <label className="editor-field">
          <span>{t("ui.app.name")}</span>
          <input value={buildName} maxLength={40} onChange={event => onBuildNameChange(event.target.value)} />
        </label>
        <label className={styles.dialogCheckbox}>
          <Checkbox checked={openAfterSave} onChange={event => onOpenAfterSaveChange(event.target.checked)} />
          <span>{t("ui.gearPlanner.openInBuildTab")}</span>
        </label>
        <div className="dialog-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            {t("ui.buildTab.cancel")}
          </Button>
          <Button variant="primary" type="submit">
            {t("ui.gearPlanner.saveAsBuild")}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
