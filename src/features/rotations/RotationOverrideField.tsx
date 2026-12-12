import { IconRestore } from "@tabler/icons-react"
import { useState } from "react"

import { t } from "@/i18n"
import { NumberInput } from "@/ui/NumberInput"

type RotationOverrideFieldProps = {
  label: string
  className: string
  value: number | undefined
  inheritedValue: number | undefined
  disabled: boolean
  min: number
  max?: number
  step: number | string
  inputMode: "numeric" | "decimal"
  resetTitle?: string
  formatDisplay?: (value: number) => string
  onCommit: (value: number | undefined) => void
}

export function RotationOverrideField({
  label,
  className,
  value,
  inheritedValue,
  disabled,
  min,
  max,
  step,
  inputMode,
  resetTitle,
  formatDisplay,
  onCommit,
}: RotationOverrideFieldProps) {
  const [editing, setEditing] = useState(false)
  const [resetRevision, setResetRevision] = useState(0)
  const modified = !disabled && (editing || value !== undefined)
  const visibleValue = disabled ? (value ?? inheritedValue) : value
  const resetLabel = t("ui.app.resetNamedValue", { name: label })

  return (
    <label className={`field compact-field ${className} ${modified ? "modified-field" : ""}`}>
      <span className="field-label">
        <span>{label}</span>
        {modified && (
          <button
            className="stat-reset-button"
            type="button"
            aria-label={resetLabel}
            title={resetTitle ?? resetLabel}
            onClick={event => {
              event.preventDefault()
              setEditing(false)
              setResetRevision(revision => revision + 1)
              onCommit(undefined)
            }}
          >
            <IconRestore size="1em" aria-hidden />
          </button>
        )}
      </span>
      <NumberInput
        key={resetRevision}
        disabled={disabled}
        allowEmpty
        min={min}
        max={max}
        step={step}
        inputMode={inputMode}
        placeholder={
          inheritedValue === undefined
            ? t("ui.app.notSpecified")
            : (formatDisplay?.(inheritedValue) ?? String(inheritedValue))
        }
        title={disabled ? undefined : resetTitle}
        value={visibleValue}
        formattedValue={visibleValue === undefined ? undefined : formatDisplay?.(visibleValue)}
        onEditingChange={setEditing}
        onCommit={onCommit}
      />
    </label>
  )
}
