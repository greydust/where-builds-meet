import { useEffect, useRef, useState } from "react"

import {
  mergeCloudData,
  readCloudSnapshot,
  replaceLocalCloudData,
  sameCloudData,
  type CloudSnapshot,
} from "@/application/persistence/cloudSnapshot"
import { t } from "@/i18n"
import { dismissNotice, publishNotice } from "@/notices"

import {
  DriveRequestError,
  findDriveFile,
  googleIdentityReady,
  preloadGoogleIdentity,
  readDriveBackup,
  readGoogleSession,
  requestGoogleToken,
  writeDriveBackup,
  type DriveBackup,
  type GoogleSession,
} from "./googleDrive"

const clientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID?.trim()
const noticeId = "google-drive-account"
type Comparison = { local: CloudSnapshot; drive: DriveBackup | undefined }
export type SyncChoice = "merge" | "keep-drive" | "keep-local"

export function useGoogleAccount(onRestore: () => void) {
  const [session, setSession] = useState<GoogleSession | null>(null)
  const [comparison, setComparison] = useState<Comparison | null>(null)
  const [comparisonMessage, setComparisonMessage] = useState<"failed" | "changed" | null>(null)
  const [busy, setBusy] = useState(false)
  const [loadingIdentity, setLoadingIdentity] = useState(Boolean(clientId))
  const inProgress = useRef(false)

  useEffect(() => {
    if (!clientId) return
    let mounted = true
    const loaded = () => {
      if (mounted) setLoadingIdentity(false)
    }
    void preloadGoogleIdentity().then(loaded, loaded)
    return () => {
      mounted = false
    }
  }, [])

  function notice(message: () => string, error = false) {
    publishNotice({ id: noticeId, message, error })
  }

  async function run(action: () => Promise<void>) {
    if (inProgress.current) return
    inProgress.current = true
    setBusy(true)
    setComparisonMessage(null)
    dismissNotice(noticeId)
    try {
      await action()
    } catch (error) {
      if (error instanceof DriveRequestError && error.status === 401) {
        setSession(null)
        setComparison(null)
        notice(() => t("ui.account.expired"), true)
      } else if (comparison) {
        setComparisonMessage("failed")
      } else {
        notice(() => t("ui.account.failed"), true)
      }
    } finally {
      inProgress.current = false
      setBusy(false)
    }
  }

  async function compare(current: GoogleSession) {
    const drive = await readDriveBackup(current)
    const local = readCloudSnapshot()
    if (drive && sameCloudData(local.data, drive.data)) {
      setComparison(null)
      notice(() => t("ui.account.upToDate"))
    } else {
      setComparison({ local, drive })
    }
  }

  function connect() {
    if (!clientId) {
      notice(() => t("ui.account.unavailable"), true)
      return
    }
    void run(async () => {
      // With the SDK preloaded, the popup request runs within the click gesture.
      if (!googleIdentityReady()) await preloadGoogleIdentity()
      const token = await requestGoogleToken(clientId, session?.email)
      if (!token) return
      const current = await readGoogleSession(token)
      if (session && current.accountId !== session.accountId) {
        notice(() => t("ui.account.wrongAccount"), true)
        return
      }
      setSession(current)
      await compare(current)
    })
  }

  function signOut() {
    if (inProgress.current) return
    setSession(null)
    setComparison(null)
    dismissNotice(noticeId)
  }

  function sync() {
    if (!session) return
    if (session.expiresAt <= Date.now()) connect()
    else void run(() => compare(session))
  }

  function cancel() {
    if (!inProgress.current) setComparison(null)
  }

  function resolve(choice: SyncChoice) {
    if (!session || !comparison) return
    void run(async () => {
      const { drive, local } = comparison
      const latestFile = await findDriveFile(session)
      const latestLocal = readCloudSnapshot()
      if (
        latestFile?.id !== drive?.file.id ||
        latestFile?.version !== drive?.file.version ||
        !sameCloudData(local.data, latestLocal.data)
      ) {
        await compare(session)
        setComparisonMessage("changed")
        return
      }

      switch (choice) {
        case "keep-drive":
          if (!drive) return
          replaceLocalCloudData(drive.data, drive.file.modifiedTime)
          onRestore()
          break
        case "keep-local":
          await writeDriveBackup(session, latestLocal.data, drive)
          break
        case "merge": {
          if (!drive) return
          const merged = mergeCloudData(latestLocal.data, drive.data)
          const saved = sameCloudData(merged.drive, drive.data)
            ? null
            : await writeDriveBackup(session, merged.drive, drive)
          // Another tab can edit local storage while the upload is in flight.
          const currentLocal = readCloudSnapshot()
          if (!sameCloudData(currentLocal.data, latestLocal.data)) {
            await compare(session)
            setComparisonMessage("changed")
            return
          }
          if (!sameCloudData(merged.local, currentLocal.data)) {
            replaceLocalCloudData(merged.local, saved?.modifiedTime ?? new Date().toISOString())
            onRestore()
          }
          if (!sameCloudData(merged.local, merged.drive)) {
            setComparison(null)
            notice(() => t("ui.account.mergeKeptSettings"))
            return
          }
          break
        }
      }
      setComparison(null)
      notice(() => t("ui.account.synced"))
    })
  }

  return {
    email: session?.email ?? "",
    busy,
    loadingIdentity,
    comparison,
    comparisonMessage,
    connect,
    signOut,
    sync,
    cancel,
    resolve,
  }
}

export type GoogleAccount = ReturnType<typeof useGoogleAccount>
