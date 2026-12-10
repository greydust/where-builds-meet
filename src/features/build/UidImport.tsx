import { useEffect, useRef, useState, type FormEvent } from "react"

import { lookupUidLoadout, UidLoadoutError } from "@/application/uidLoadout"
import { t } from "@/i18n"
import type { OfficialGearImport } from "@/officialGearImport"
import type { WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"

import styles from "./officialImport.module.css"

type UidImportProps = {
  disabled: boolean
  weapons: [WeaponId, WeaponId]
  onReview: (preview: OfficialGearImport) => void
}

type LookupError = UidLoadoutError["kind"]

function errorMessage(error: LookupError) {
  switch (error) {
    case "invalidUid":
      return t("ui.uidImport.invalidUid")
    case "notFound":
      return t("ui.uidImport.notFound")
    case "unsupportedRegion":
      return t("ui.uidImport.unsupportedRegion")
    case "retryLater":
      return t("ui.uidImport.retryLater")
    case "unavailable":
      return t("ui.uidImport.unavailable")
  }
}

export function UidImport({ disabled, weapons, onReview }: UidImportProps) {
  const [open, setOpen] = useState(false)
  const [uid, setUid] = useState("")
  const [error, setError] = useState<LookupError>()
  const [pending, setPending] = useState(false)
  const [retryUntil, setRetryUntil] = useState(0)
  const requestRef = useRef<AbortController>(null)
  const currentError = retryUntil ? "retryLater" : error

  useEffect(() => () => requestRef.current?.abort(), [])
  useEffect(() => {
    if (!retryUntil) return
    const timer = window.setTimeout(() => setRetryUntil(0), Math.max(0, retryUntil - Date.now()))
    return () => window.clearTimeout(timer)
  }, [retryUntil])

  function close() {
    requestRef.current?.abort()
    requestRef.current = null
    setPending(false)
    setOpen(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (requestRef.current || disabled || retryUntil > Date.now() || !uid.trim()) return
    const request = new AbortController()
    requestRef.current = request
    setPending(true)
    setError(undefined)
    try {
      const result = await lookupUidLoadout(uid.trim(), weapons, request.signal)
      if (request.signal.aborted) return
      setOpen(false)
      onReview(result)
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof UidLoadoutError) {
        setError(error.kind)
        if (error.retryAfterSeconds) setRetryUntil(Date.now() + error.retryAfterSeconds * 1_000)
      } else {
        setError("unavailable")
      }
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null
        setPending(false)
      }
    }
  }

  return (
    <>
      <Button
        className="build-official-import-button"
        variant="secondary"
        size="small"
        type="button"
        disabled={disabled}
        onClick={() => {
          setUid("")
          setError(undefined)
          setOpen(true)
        }}
      >
        {t("ui.uidImport.title")}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        onCancel={event => {
          event.preventDefault()
          close()
        }}
        className={styles.noPathModal}
        label={t("ui.uidImport.title")}
      >
        {open && (
          <form className={styles.previewContent} onSubmit={submit}>
            <div className="dialog-heading">
              <h2>{t("ui.uidImport.title")}</h2>
            </div>
            <label className={styles.field}>
              <span>{t("ui.uidImport.uid")}</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={uid}
                readOnly={pending}
                onChange={event => {
                  setUid(event.target.value)
                  setError(undefined)
                }}
              />
            </label>
            {currentError && <p role="alert">{errorMessage(currentError)}</p>}
            <div className="dialog-actions">
              <Button variant="secondary" type="button" onClick={close}>
                {t("ui.buildTab.cancel")}
              </Button>
              <Button variant="primary" type="submit" disabled={disabled || pending || !!retryUntil || !uid.trim()}>
                {pending ? t("ui.uidImport.lookingUp") : t("ui.uidImport.lookUp")}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  )
}
