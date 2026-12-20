import { useEffect, useState } from "react"

import { t } from "@/i18n"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"

import { consumeRestore, consumeReturn, discardVerifier, invitation, takeReturn } from "./redirect"
import { accessActive, beginLogin, configured, logout, redeem, refresh, resume, useAccess, wake } from "./session"

export function AccessDialog({ locale, onReady }: { locale: string; onReady: () => void }) {
  const access = useAccess()
  const [show, setShow] = useState(location.hash === invitation)
  const [remember, setRemember] = useState(true)
  const [dismissed, setDismissed] = useState<typeof access>()
  const [readyAt, setReadyAt] = useState<number>()
  const wait = access.retryAt !== undefined && readyAt !== access.retryAt
  useEffect(() => {
    const handle = (result: ReturnType<typeof takeReturn>) => {
      if (location.hash !== invitation) {
        setShow(false)
        return
      }
      setShow(true)
      if (result !== undefined) void redeem(result)
    }
    handle(consumeReturn())
    if (configured) {
      switch (consumeRestore()) {
        case "silent":
          void redeem({ mode: "resume" })
          break
        case "legacy":
          // Only the old first-party cookie needs a final top-level handoff.
          void beginLogin("resume")
          break
      }
    }
    const changed = () => handle(takeReturn())
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        discardVerifier()
        resume()
      }
    }
    const visible = () => {
      if (document.visibilityState === "visible") resume()
    }
    window.addEventListener("hashchange", changed)
    window.addEventListener("pageshow", restore)
    window.addEventListener("pointerdown", wake)
    window.addEventListener("keydown", wake)
    document.addEventListener("visibilitychange", visible)
    return () => {
      window.removeEventListener("hashchange", changed)
      window.removeEventListener("pageshow", restore)
      window.removeEventListener("pointerdown", wake)
      window.removeEventListener("keydown", wake)
      document.removeEventListener("visibilitychange", visible)
    }
  }, [])
  useEffect(() => {
    if (accessActive()) void refresh().catch(() => {})
  }, [locale])
  useEffect(() => {
    const delay = (access.retryAt ?? 0) - Date.now()
    if (access.retryAt) {
      const timeout = window.setTimeout(() => setReadyAt(access.retryAt), Math.max(0, delay))
      return () => clearTimeout(timeout)
    }
  }, [access.retryAt])
  function close() {
    if (location.hash === invitation) history.replaceState(history.state, "", location.pathname + location.search)
    setShow(false)
    setDismissed(access)
  }
  useEffect(() => {
    if (show && access.view && location.hash === invitation) {
      history.replaceState(history.state, "", location.pathname + location.search)
      window.dispatchEvent(new HashChangeEvent("hashchange"))
      onReady()
    }
  }, [access.view, show, onReady])
  const failed = access.status === "denied" || access.status === "retry"
  if (access.view || access.status === "restoring" || (!show && (!failed || dismissed === access))) return null
  const loading = access.status === "loading"
  const actionLabel = accessActive() ? t("ui.access.tryAgain") : t("ui.access.continue")
  return (
    <Dialog open onClose={close} label={t("ui.access.title")}>
      <h2>{t("ui.access.title")}</h2>
      <p>{t("ui.access.explain")}</p>
      {configured && !accessActive() && (
        <label>
          <input
            type="checkbox"
            checked={remember}
            disabled={loading}
            onChange={event => setRemember(event.currentTarget.checked)}
          />{" "}
          {t("ui.access.remember")}
        </label>
      )}
      {!configured && <output>{t("ui.access.unavailable")}</output>}
      {access.status === "denied" && <p role="alert">{t("ui.access.denied")}</p>}
      {access.status === "retry" && <p role="alert">{t("ui.access.retry")}</p>}
      <div className="dialog-actions">
        {configured && (
          <Button
            aria-live="polite"
            disabled={wait || loading}
            onClick={() => {
              if (accessActive()) void refresh().catch(() => {})
              else if (window.confirm(t("ui.access.drafts"))) void beginLogin(remember ? "remember" : "login")
            }}
          >
            {loading ? t("ui.access.loading") : actionLabel}
          </Button>
        )}
        {accessActive() && (
          <Button
            variant="secondary"
            onClick={() => {
              logout()
              close()
            }}
          >
            {t("ui.account.signOut")}
          </Button>
        )}
        <Button variant="secondary" onClick={close}>
          {t("ui.app.close")}
        </Button>
      </div>
    </Dialog>
  )
}
