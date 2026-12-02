import { useSyncExternalStore } from "react"

import { t } from "@/i18n"
import { dismissNotice, getNotices, subscribeToNotices, type NoticeMessage } from "@/notices"
import { Button } from "@/ui/Button"

function noticeText(message: NoticeMessage) {
  return typeof message === "function" ? message() : message
}

function NoticeIcon({ error }: { error?: boolean }) {
  if (error) {
    return (
      <svg className="notice-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="2.25" />
        <path d="M5.6 18.4L18.4 5.6" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg className="notice-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="2.25" />
      <circle cx="12" cy="7.75" r="1.25" fill="currentColor" />
      <path d="M12 11v5.5" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  )
}

function DismissIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  )
}

export function NoticeArea() {
  const notices = useSyncExternalStore(subscribeToNotices, getNotices)
  return (
    <aside className="notice-area" aria-label={t("ui.notices.title")} aria-live="polite" aria-relevant="additions text">
      {notices.length > 0 && (
        <ul className="notice-list">
          {notices.map(notice => {
            const content = noticeText(notice.message)
            const inlineText = typeof content === "string"
            return (
              <li className={notice.error ? "notice-item notice-item-error" : "notice-item"} key={notice.id}>
                <NoticeIcon error={notice.error} />
                <div className="notice-body">
                  {inlineText ? (
                    <p className="notice-message">
                      <strong className="notice-title">
                        {notice.error ? t("ui.notices.error") : t("ui.notices.title")}:
                      </strong>{" "}
                      {content}
                    </p>
                  ) : (
                    <div className="notice-message">
                      <strong className="notice-title">
                        {notice.error ? t("ui.notices.error") : t("ui.notices.title")}
                      </strong>
                      {content}
                    </div>
                  )}
                  {notice.action && (
                    <Button type="button" variant="primary" size="small" onClick={notice.action.run}>
                      {noticeText(notice.action.label)}
                    </Button>
                  )}
                </div>
                <button
                  type="button"
                  className="notice-dismiss"
                  aria-label={t("ui.notices.dismiss")}
                  onClick={() => dismissNotice(notice.id)}
                >
                  <DismissIcon />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}
