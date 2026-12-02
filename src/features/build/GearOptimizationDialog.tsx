import { IconX } from "@tabler/icons-react"
import { useId, useMemo, useState } from "react"

import type { GearSearchOptions } from "@/calculations/gearOptimization"
import { attunementData, maxGearRoll, type GearLevel } from "@/gear"
import { t } from "@/i18n"
import { Button } from "@/ui/Button"
import { Checkbox } from "@/ui/Checkbox"
import { Dialog } from "@/ui/Dialog"

import { blankValue, GearValueEditor, normalizeDraftValue, savedValueToDraft, type GearValueDraft } from "./GearEditor"

import styles from "./optimization.module.css"

const attunementOptions = (tag: "Weapon" | "Armor") =>
  Object.keys(attunementData).filter(
    key => attunementData[key].tags.includes(tag) && attunementData[key].pickable !== false,
  )

const weaponOptions = attunementOptions("Weapon")
const allArmorOptions = attunementOptions("Armor")

function SearchOption({
  label,
  help,
  checked,
  onChange,
}: {
  label: string
  help: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const helpId = useId()
  return (
    <div className={styles.option} data-optimization-option="">
      <label>
        <Checkbox checked={checked} onChange={event => onChange(event.target.checked)} />
        {label}
      </label>
      <span className="breakthrough-detail-trigger">
        <button
          className={`breakthrough-detail-mark ${styles.helpMark}`}
          type="button"
          aria-label={label}
          aria-describedby={helpId}
        >
          !
        </button>
        <span className="breakthrough-detail-tooltip" id={helpId} role="tooltip">
          {help}
        </span>
      </span>
    </div>
  )
}

export function GearOptimizationDialog({
  open,
  gearTier,
  pathTag,
  onClose,
  onSearch,
}: {
  open: boolean
  gearTier: GearLevel
  pathTag?: string
  onClose: () => void
  onSearch: (options: GearSearchOptions) => void
}) {
  const [mode, setMode] = useState<"maximize" | "replace">()
  const [maximizeRelay, setMaximizeRelay] = useState(false)
  const [weaponDraft, setWeaponDraft] = useState(blankValue)
  const [armorDraft, setArmorDraft] = useState(blankValue)
  const armorOptions = useMemo(
    () => (pathTag ? allArmorOptions.filter(key => attunementData[key].tags.includes(pathTag)) : allArmorOptions),
    [pathTag],
  )
  const title = t("ui.buildTab.findBestCombination")
  const weapon = normalizeDraftValue(weaponDraft, attunementData)
  const armor = normalizeDraftValue(armorDraft, attunementData)
  const maxDraft = (draft: GearValueDraft) => {
    const value = maxGearRoll(draft.key, "attunement", false, gearTier)
    return value === undefined ? draft : savedValueToDraft({ key: draft.key, value }, attunementData)
  }
  const search = () => {
    switch (mode) {
      case "replace":
        if (weapon && armor) onSearch({ maximizeRelay, attunement: { weapon, armor } })
        break
      case "maximize":
        onSearch({ maximizeRelay, attunement: "maximize" })
        break
      default:
        onSearch({ maximizeRelay })
    }
  }

  return (
    <Dialog open={open} onClose={onClose} label={title} className={styles.dialog}>
      {open && (
        <form
          noValidate
          onSubmit={event => {
            event.preventDefault()
            search()
          }}
        >
          <div className="dialog-heading">
            <h2>{title}</h2>
            <button className="icon-button" type="button" aria-label={t("ui.buildTab.cancel")} onClick={onClose}>
              <IconX size="1em" aria-hidden />
            </button>
          </div>
          <div className={styles.options}>
            <SearchOption
              label={t("ui.buildTab.optimizationMaximizeAttunement")}
              help={t("ui.buildTab.optimizationMaximizeAttunementHelp")}
              checked={mode === "maximize"}
              onChange={checked => setMode(checked ? "maximize" : undefined)}
            />
            <SearchOption
              label={t("ui.buildTab.optimizationMaximizeRelay")}
              help={t("ui.buildTab.optimizationMaximizeRelayHelp")}
              checked={maximizeRelay}
              onChange={setMaximizeRelay}
            />
            <SearchOption
              label={t("ui.buildTab.optimizationReplaceAttunement")}
              help={t("ui.buildTab.optimizationReplaceAttunementHelp")}
              checked={mode === "replace"}
              onChange={checked => setMode(checked ? "replace" : undefined)}
            />
            {mode === "replace" && (
              <div className={styles.replacePanel}>
                <GearValueEditor
                  label={t("ui.buildTab.optimizationWeaponAttunement")}
                  value={weaponDraft}
                  options={weaponOptions}
                  definitions={attunementData}
                  category="attunement"
                  relayed={false}
                  level={gearTier}
                  onChange={setWeaponDraft}
                />
                <GearValueEditor
                  label={t("ui.buildTab.optimizationArmorAttunement")}
                  value={armorDraft}
                  options={armorOptions}
                  definitions={attunementData}
                  category="attunement"
                  relayed={false}
                  level={gearTier}
                  onChange={setArmorDraft}
                />
                <Button
                  className={styles.maxButton}
                  variant="secondary"
                  size="small"
                  type="button"
                  disabled={!weaponDraft.key && !armorDraft.key}
                  onClick={() => {
                    setWeaponDraft(maxDraft)
                    setArmorDraft(maxDraft)
                  }}
                >
                  {t("ui.buildTab.max")}
                </Button>
              </div>
            )}
          </div>
          <div className="dialog-actions">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t("ui.buildTab.cancel")}
            </Button>
            <Button type="submit" variant="primary" disabled={mode === "replace" && (!weapon || !armor)}>
              {t("ui.buildTab.optimizationStart")}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
