import { IconX } from "@tabler/icons-react"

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
      {comparison && (
        <>
          <div className="dialog-heading">
            <h2>{title}</h2>
            <button
              className="icon-button"
              type="button"
              disabled={busy}
              aria-label={t("ui.buildTab.cancel")}
              onClick={cancel}
            >
              <IconX size="1em" aria-hidden />
            </button>
          </div>
          <p>{t("ui.account.localDate", { date: formatDate(comparison.local.updatedAt) })}</p>
          <p>{t("ui.account.driveDate", { date: formatDate(comparison.drive.file.modifiedTime) })}</p>
          <p>{t("ui.account.conflictHelp")}</p>
          {comparisonMessage && (
            <p role="alert">{comparisonMessage === "changed" ? t("ui.account.changed") : t("ui.account.failed")}</p>
          )}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={busy} onClick={cancel}>
              {t("ui.buildTab.cancel")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => resolve("keep-drive")}>
              {t("ui.account.overwriteLocal")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => resolve("keep-local")}>
              {t("ui.account.overwriteDrive")}
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => resolve("merge")}>
              {t("ui.account.merge")}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}
