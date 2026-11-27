import { getLocale, t } from "@/i18n"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"

import type { GoogleAccount } from "./useGoogleAccount"

function formatDate(value?: string | null) {
  return value
    ? new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : t("ui.account.unknownDate")
}

export function GoogleDriveDialog({ account }: { account: GoogleAccount }) {
  const { comparison, comparisonMessage, busy, cancel, resolve } = account
  const { local, drive } = comparison ?? {}
  const title = t("ui.account.compare")

  return (
    <Dialog
      open={Boolean(comparison)}
      onClose={cancel}
      onCancel={event => {
        event.preventDefault()
        cancel()
      }}
      className="account-sync-dialog"
      label={title}
    >
      {local && (
        <>
          <h2>{title}</h2>
          <p>{t("ui.account.localDate", { date: formatDate(local.updatedAt) })}</p>
          <p>
            {drive
              ? t("ui.account.driveDate", { date: formatDate(drive.file.modifiedTime) })
              : t("ui.account.noBackup")}
          </p>
          <p>{drive ? t("ui.account.conflictHelp") : t("ui.account.firstBackupHelp")}</p>
          {comparisonMessage && (
            <p role="alert">{comparisonMessage === "changed" ? t("ui.account.changed") : t("ui.account.failed")}</p>
          )}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={busy} onClick={cancel}>
              {t("ui.buildTab.cancel")}
            </Button>
            {drive ? (
              <>
                <Button variant="secondary" disabled={busy} onClick={() => resolve("keep-drive")}>
                  {t("ui.account.overwriteLocal")}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => resolve("keep-local")}>
                  {t("ui.account.overwriteDrive")}
                </Button>
                <Button variant="primary" disabled={busy} onClick={() => resolve("merge")}>
                  {t("ui.account.merge")}
                </Button>
              </>
            ) : (
              <Button variant="primary" disabled={busy} onClick={() => resolve("keep-local")}>
                {t("ui.account.createBackup")}
              </Button>
            )}
          </div>
        </>
      )}
    </Dialog>
  )
}
