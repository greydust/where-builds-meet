import { IconCheck, IconCopy } from "@tabler/icons-react"
import { useEffect, useRef, useState, type FormEvent } from "react"

import { lookupUidLoadout, ProfileChallenge, UidLoadoutError } from "@/application/uidLoadout"
import { t } from "@/i18n"
import type { OfficialGearImport } from "@/officialGearImport"
import type { WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"

import styles from "./officialImport.module.css"

type UidImportProps = {
  disabled: boolean
  weapons: [WeaponId, WeaponId]
  onReview: (preview: OfficialGearImport, verified: boolean) => void
}

type LookupError = UidLoadoutError["kind"] | "expired" | "replaced"

function errorMessage(error: LookupError) {
  switch (error) {
    case "replaced":
      return t("ui.uidImport.replaced")
    case "expired":
      return t("ui.uidImport.expired")
    case "mismatch":
      return t("ui.uidImport.mismatch")
    case "invalidUid":
      return t("ui.uidImport.invalidUid")
    case "notFound":
      return t("ui.uidImport.notFound")
    case "retryLater":
      return t("ui.uidImport.retryLater")
    case "unavailable":
      return t("ui.uidImport.unavailable")
  }
}

function VerificationCode({ code }: { code: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle")
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setStatus("copied")
    } catch {
      setStatus("failed")
    }
  }
  return (
    <>
      <div className={styles.verificationCode}>
        <strong dir="ltr">{code}</strong>
        <Button variant="secondary" onClick={copy}>
          {status === "copied" ? <IconCheck size="1em" aria-hidden /> : <IconCopy size="1em" aria-hidden />}
          {status === "copied" ? t("ui.app.copied") : t("ui.app.copy")}
        </Button>
      </div>
      {status === "failed" && <p>{t("ui.app.manualCopyInstruction")}</p>}
    </>
  )
}

export function UidImport({ disabled, weapons, onReview }: UidImportProps) {
  const [open, setOpen] = useState(false)
  const [uid, setUid] = useState("")
  const [challenge, setChallenge] = useState<ProfileChallenge>()
  const [saved, setSaved] = useState(false)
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

  useEffect(() => {
    if (!challenge || pending) return
    const timer = window.setTimeout(
      () => {
        setChallenge(undefined)
        setError("expired")
      },
      Math.max(0, challenge.expiresAt - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [challenge, pending])

  const submitLabel = challenge ? t("ui.uidImport.verify") : t("ui.uidImport.lookUp")
  const canSubmit = !disabled && !pending && !retryUntil && !!uid.trim() && (!challenge || saved)

  function close() {
    requestRef.current?.abort()
    requestRef.current = null
    setPending(false)
    setChallenge(undefined)
    setOpen(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (requestRef.current || !canSubmit) return
    const request = new AbortController()
    requestRef.current = request
    setPending(true)
    setError(undefined)
    try {
      const result = await lookupUidLoadout(uid.trim(), weapons, request.signal, challenge)
      if (request.signal.aborted) return
      setChallenge(undefined)
      setOpen(false)
      onReview(result.preview, result.verified)
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof ProfileChallenge) {
        setSaved(false)
        setChallenge(error)
        if (challenge) setError("replaced")
      } else if (error instanceof UidLoadoutError) {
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
          setChallenge(undefined)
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
                  setChallenge(undefined)
                  setUid(event.target.value)
                  setError(undefined)
                }}
              />
            </label>
            {challenge && (
              <div aria-live="polite">
                <p>{t("ui.uidImport.verifyHint")}</p>
                <VerificationCode key={challenge.code} code={challenge.code} />
                <label>
                  <input
                    type="checkbox"
                    checked={saved}
                    disabled={pending}
                    onChange={event => setSaved(event.target.checked)}
                  />{" "}
                  {t("ui.uidImport.saved")}
                </label>
              </div>
            )}
            {currentError && <p role="alert">{errorMessage(currentError)}</p>}
            <div className="dialog-actions">
              <Button variant="secondary" type="button" onClick={close}>
                {t("ui.buildTab.cancel")}
              </Button>
              <Button variant="primary" type="submit" disabled={!canSubmit}>
                {pending ? t("ui.uidImport.lookingUp") : submitLabel}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  )
}
