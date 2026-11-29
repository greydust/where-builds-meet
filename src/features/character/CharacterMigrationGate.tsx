import { useState, type ReactNode } from "react"

import { defaultCharacterId } from "@/application/persistence/characterKeys"
import { hasLegacyCharacterExportData } from "@/application/persistence/characterWorkspaces"
import { loadCustomRotationEntries } from "@/application/persistence/rotations"
import { exportBuildState, loadBuildState } from "@/gear"
import { t } from "@/i18n"
import { withCharacterStorage } from "@/persistentStorage"
import { exportRotationEntries } from "@/rotationTransfer"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"

function downloadLegacyExport(kind: "builds" | "rotations") {
  const contents = withCharacterStorage(defaultCharacterId, () =>
    kind === "builds" ? exportBuildState(loadBuildState()) : exportRotationEntries(loadCustomRotationEntries()),
  )
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = `where-builds-meet-${kind}-${new Date().toISOString().slice(0, 10)}.json`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function CharacterMigrationGate({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(hasLegacyCharacterExportData)
  if (!pending) return children

  const title = t("ui.character.migrationTitle")
  return (
    <Dialog open label={title} onClose={() => {}} onCancel={event => event.preventDefault()}>
      <h2>{title}</h2>
      <p>{t("ui.character.migrationBackupHint")}</p>
      <div className="dialog-actions">
        <Button variant="secondary" onClick={() => downloadLegacyExport("builds")}>
          {t("ui.exportSelection.builds")}
        </Button>
        <Button variant="secondary" onClick={() => downloadLegacyExport("rotations")}>
          {t("ui.exportSelection.rotations")}
        </Button>
        <Button variant="primary" onClick={() => setPending(false)}>
          {t("ui.character.migrationProceed")}
        </Button>
      </div>
    </Dialog>
  )
}
