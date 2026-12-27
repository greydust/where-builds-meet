import type { Dispatch, SetStateAction } from "react"

import { appearanceModes } from "@/appearance"
import type { CalculatorSettings, DisplaySizing, LayoutMode, PathId } from "@/application/contracts"
import { martialArtDefinitions, weaponFamilyNames } from "@/application/gameData/martialArts"
import { productionWeaponIds, typedPathDefinitions } from "@/application/gameData/paths"
import { previewCatalog, type PreviewId } from "@/application/gameData/previews"
import { DEFAULT_ROTATION_EVENT_LIMIT } from "@/calculations/combatDefaults"
import type { GoogleAccount } from "@/features/account/useGoogleAccount"
import { gameText, t } from "@/i18n"
import { useSettingsStore } from "@/stores/settingsStore"
import { type WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { NumberInput } from "@/ui/NumberInput"
import { Panel } from "@/ui/Panel"
import { Select } from "@/ui/Select"
import { Toggle } from "@/ui/Toggle"

export function SettingsTab({
  account,
  onDevModeChange,
  settings,
  pathId,
  devMode,
  layoutMode,
  previewId,
  onSettingsChange,
  onLayoutChange,
  onPreviewChange,
}: {
  account: Pick<GoogleAccount, "email" | "busy" | "sync">
  onDevModeChange: () => void
  settings: CalculatorSettings
  pathId: PathId
  devMode: boolean
  layoutMode: LayoutMode
  previewId: PreviewId | null
  onSettingsChange: Dispatch<SetStateAction<CalculatorSettings>>
  onLayoutChange: (layout: LayoutMode) => void
  onPreviewChange: (preview: PreviewId | null) => void
}) {
  const appearance = useSettingsStore(state => state.appearance)
  const setAppearance = useSettingsStore(state => state.setAppearance)
  const rotationEventLimit = useSettingsStore(state => state.rotationEventLimit)
  const setRotationEventLimit = useSettingsStore(state => state.setRotationEventLimit)
  const gearSearchMinutes = useSettingsStore(state => state.gearSearchMinutes)
  const setGearSearchMinutes = useSettingsStore(state => state.setGearSearchMinutes)
  const displaySizing = useSettingsStore(state => state.displaySizing)
  const setDisplaySizing = useSettingsStore(state => state.setDisplaySizing)
  const weaponsLocked = Boolean(typedPathDefinitions[pathId].lockedWeapons)

  return (
    <Panel className="settings-panel">
      <div className="settings-fields">
        {account.email && (
          <section className="settings-card settings-account-row">
            <dl className="editor-field">
              <dt>{t("ui.account.account")}</dt>
              <dd>
                <bdi>{account.email}</bdi>
              </dd>
            </dl>
            <Button variant="secondary" disabled={account.busy} onClick={account.sync}>
              {t("ui.account.sync")}
            </Button>
          </section>
        )}
        <div className="settings-grid">
          <section className="settings-card">
            <div className="settings-weapon-row">
              {settings.weapons.map((weapon, index) => (
                <label className="editor-field" key={index}>
                  <span>{index === 0 ? t("system.gearSlot.leftWeapon") : t("system.gearSlot.rightWeapon")}</span>
                  <select
                    value={weapon}
                    disabled={weaponsLocked}
                    onChange={event =>
                      onSettingsChange(current => {
                        const nextWeapon = event.target.value as WeaponId
                        const otherWeapon = current.weapons[index === 0 ? 1 : 0]
                        if (pathId === "mixed" && nextWeapon === otherWeapon) return current
                        const weapons: [WeaponId, WeaponId] = [...current.weapons] as [WeaponId, WeaponId]
                        weapons[index] = nextWeapon
                        return { ...current, weapons }
                      })
                    }
                  >
                    {Object.entries(martialArtDefinitions)
                      .filter(([value]) => devMode || productionWeaponIds.has(value as WeaponId))
                      .map(([value, definition]) => (
                        <option
                          key={value}
                          value={value}
                          disabled={pathId === "mixed" && value === settings.weapons[index === 0 ? 1 : 0]}
                        >
                          {gameText(definition.name)} ({gameText(weaponFamilyNames[definition.weapon])})
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
            {previewCatalog.length > 0 && (
              <label className="editor-field">
                <span>{t("ui.app.preview")}</span>
                <select value={previewId ?? ""} onChange={event => onPreviewChange(event.target.value || null)}>
                  <option value="">{t("ui.app.previewCurrent")}</option>
                  {previewCatalog.map(preview => (
                    <option key={preview.id} value={preview.id}>
                      {preview.name.replace(/^CN /, `${t("ui.app.chinaServer")} `)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="settings-number-list">
              <label className="editor-field ping-field settings-number-field">
                <span>{t("ui.app.ping")}</span>
                <NumberInput
                  value={settings.ping}
                  min={0}
                  max={999}
                  step={1}
                  inputMode="numeric"
                  onCommit={ping => onSettingsChange(current => ({ ...current, ping: ping ?? 0 }))}
                />
              </label>
              <label className="editor-field settings-number-field">
                <span>{t("ui.app.gearSearchMinutes")}</span>
                <NumberInput
                  value={gearSearchMinutes}
                  min={0}
                  step={1}
                  onCommit={minutes => setGearSearchMinutes(minutes ?? 2)}
                />
              </label>
              <label className="editor-field settings-number-field">
                <span>{t("ui.app.rotationEventLimit")}</span>
                <NumberInput
                  value={rotationEventLimit}
                  min={0}
                  step={1}
                  inputMode="numeric"
                  onCommit={limit => setRotationEventLimit(limit ?? DEFAULT_ROTATION_EVENT_LIMIT)}
                />
              </label>
            </div>
          </section>
          <section className="settings-card">
            <label className="editor-field" htmlFor="appearance">
              <span>{t("ui.app.appearance")}</span>
              <Select
                id="appearance"
                value={appearance}
                onChange={event => {
                  const value = event.currentTarget.value
                  const next = appearanceModes.find(mode => mode === value)
                  if (next) setAppearance(next)
                }}
              >
                <option value="system">{t("ui.app.appearanceSystem")}</option>
                <option value="light">{t("ui.app.appearanceLight")}</option>
                <option value="dark">{t("ui.app.appearanceDark")}</option>
                <option value="original">{t("ui.app.appearanceOriginal")}</option>
              </Select>
            </label>
            <div className="settings-layout-row settings-display-row">
              <label className="editor-field">
                <span>{t("ui.app.layout")}</span>
                <select
                  value={layoutMode}
                  disabled={!devMode}
                  onChange={event => onLayoutChange(event.target.value as LayoutMode)}
                >
                  <option value="pc">{t("ui.app.pc")}</option>
                  <option value="mobile">{t("ui.app.mobile")}</option>
                </select>
              </label>
              {layoutMode === "pc" && (
                <label className="editor-field">
                  <span>{t("ui.app.displaySizing")}</span>
                  <select
                    value={displaySizing}
                    onChange={event => setDisplaySizing(event.target.value as DisplaySizing)}
                  >
                    <option value="default">{t("ui.app.defaultSizing")}</option>
                    <option value="screen">{t("ui.app.fitToScreen")}</option>
                    <option value="window">{t("ui.app.fitToWindow")}</option>
                  </select>
                </label>
              )}
            </div>
            <label className="settings-toggle">
              <Toggle checked={devMode} onChange={onDevModeChange} />
              <span>{t("ui.app.devMode")}</span>
            </label>
          </section>
        </div>
      </div>
    </Panel>
  )
}
