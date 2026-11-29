import { useEffect, useEffectEvent, useRef, useState } from "react"

import {
  hasCloudData,
  mergeCloudData,
  readCloudSnapshot,
  replaceLocalCloudData,
  sameCloudData,
  type CloudSnapshot,
} from "@/application/persistence/cloudSnapshot"
import { t } from "@/i18n"
import { dismissNotice, publishNotice } from "@/notices"
import { subscribeToCloudDataChanges } from "@/persistentStorage"

import {
  DriveRequestError,
  findDriveFile,
  googleIdentityReady,
  loadGoogleTabSession,
  preloadGoogleIdentity,
  readDriveBackup,
  readGoogleSession,
  requestGoogleToken,
  storeGoogleTabSession,
  writeDriveBackup,
  type DriveBackup,
  type DriveFile,
  type GoogleSession,
} from "./googleDrive"

const clientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID?.trim()
const noticeId = "google-drive-account"
const autoSyncDelay = 750
type Comparison = { local: CloudSnapshot; drive: DriveBackup }
type SyncedData = CloudSnapshot["data"]
type SyncFeedback = "manual" | "background"
export type SyncChoice = "merge" | "keep-drive" | "keep-local"

function sameDriveRevision(left?: DriveFile, right?: DriveFile) {
  return left?.id === right?.id && left?.version === right?.version
}

export function useGoogleAccount(onRestore: () => void) {
  const [session, setSession] = useState(() => (clientId ? loadGoogleTabSession(clientId) : null))
  const [comparison, setComparison] = useState<Comparison | null>(null)
  const [comparisonMessage, setComparisonMessage] = useState<"failed" | "changed" | null>(null)
  const [busy, setBusy] = useState(false)
  const [loadingIdentity, setLoadingIdentity] = useState(Boolean(clientId))
  const inProgress = useRef(false)
  const pendingEdit = useRef(false)
  const syncPoint = useRef<{ accountId: string; local: SyncedData; matchedDrive: boolean } | null>(null)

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

  useEffect(() => {
    storeGoogleTabSession(clientId, session)
  }, [session])

  function notice(message: () => string, error = false) {
    publishNotice({ id: noticeId, message, error })
  }

  function clearSession() {
    pendingEdit.current = false
    storeGoogleTabSession(clientId, null)
    setSession(null)
    setComparison(null)
  }

  function expireSession() {
    clearSession()
    notice(() => t("ui.account.expired"), true)
  }

  const expireIdleSession = useEffectEvent(() => {
    if (!inProgress.current) expireSession()
  })

  useEffect(() => {
    // Let an in-flight sync settle before clearing its session and comparison state.
    if (!session || busy) return
    const timeout = window.setTimeout(() => expireIdleSession(), Math.max(0, session.expiresAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [session, busy])

  async function run(action: () => Promise<void>, feedback: SyncFeedback = "manual") {
    if (inProgress.current) return
    inProgress.current = true
    setBusy(true)
    setComparisonMessage(null)
    if (feedback === "manual") dismissNotice(noticeId)
    try {
      await action()
    } catch (error) {
      if (error instanceof DriveRequestError && error.status === 401) {
        expireSession()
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

  function finishSync(accountId: string, local: SyncedData, feedback: SyncFeedback | "merge-kept-settings") {
    syncPoint.current = { accountId, local, matchedDrive: feedback !== "merge-kept-settings" }
    setComparison(null)
    if (feedback === "merge-kept-settings") notice(() => t("ui.account.mergeKeptSettings"))
    else if (feedback === "manual") notice(() => t("ui.account.synced"))
  }

  async function compare(
    current: GoogleSession,
    feedback: SyncFeedback = "manual",
    retryOnDriveChange = true,
  ): Promise<void> {
    const drive = await readDriveBackup(current)
    const local = readCloudSnapshot()
    const localHasData = hasCloudData(local.data)
    const driveHasData = drive && hasCloudData(drive.data)
    if ((drive && sameCloudData(local.data, drive.data)) || (!localHasData && !driveHasData)) {
      finishSync(current.accountId, local.data, feedback)
      return
    }
    // Compare the downloaded data to the last shared copy so another device's edits survive.
    const previous = syncPoint.current
    const driveUnchanged = drive && previous?.matchedDrive && sameCloudData(previous.local, drive.data)
    const browserEdited = previous && !sameCloudData(previous.local, local.data)
    if (drive && driveHasData && !driveUnchanged && (localHasData || browserEdited)) {
      setComparison({ local, drive })
      return
    }
    if (localHasData || driveUnchanged) {
      // A backup may have appeared since the read. An existing ETag protects updates at write time.
      if (!drive?.etag && !sameDriveRevision(drive?.file, await findDriveFile(current))) {
        if (!retryOnDriveChange) throw new Error("Drive backup changed again during sync")
        return compare(current, feedback, false)
      }
      try {
        await writeDriveBackup(current, local.data, drive)
      } catch (error) {
        if (retryOnDriveChange && error instanceof DriveRequestError && error.status === 412)
          return compare(current, feedback, false)
        throw error
      }
    } else if (drive) {
      replaceLocalCloudData(drive.data, drive.file.modifiedTime)
      onRestore()
      finishSync(current.accountId, drive.data, feedback)
      return
    }
    finishSync(current.accountId, local.data, feedback)
  }

  const syncAfterEdit = useEffectEvent(() => {
    const current = session
    if (!current) return
    if (current.expiresAt <= Date.now()) {
      expireSession()
      return
    }
    void run(async () => {
      const previous = syncPoint.current
      if (previous && sameCloudData(previous.local, readCloudSnapshot().data)) return
      dismissNotice(noticeId)
      await compare(current, "background")
    }, "background")
  })

  const resumeTabSession = useEffectEvent(() => {
    if (session) void run(() => compare(session, "background"), "background")
  })

  useEffect(() => {
    const timeout = window.setTimeout(() => resumeTabSession(), 0)
    return () => window.clearTimeout(timeout)
  }, [])

  useEffect(() => {
    if (!session) return
    let timer: number | undefined
    function schedule() {
      if (busy || comparison || !pendingEdit.current) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (inProgress.current) return
        pendingEdit.current = false
        syncAfterEdit()
      }, autoSyncDelay)
    }
    const unsubscribe = subscribeToCloudDataChanges(() => {
      pendingEdit.current = true
      schedule()
    })
    schedule()
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [session, busy, comparison])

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
      if (syncPoint.current?.accountId !== current.accountId) syncPoint.current = null
      setSession(current)
      await compare(current)
    })
  }

  function signOut() {
    if (inProgress.current) return
    syncPoint.current = null
    clearSession()
    dismissNotice(noticeId)
  }

  function sync() {
    if (!session) return
    if (session.expiresAt <= Date.now()) connect()
    else void run(() => compare(session))
  }

  function cancel() {
    if (inProgress.current) return
    pendingEdit.current = false
    setComparison(null)
  }

  function resolve(choice: SyncChoice) {
    if (!session || !comparison) return
    const current = session
    void run(async () => {
      const { drive, local } = comparison
      async function reviewLatestCopies() {
        await compare(current)
        setComparisonMessage("changed")
      }

      async function writeComparedBackup(data: SyncedData) {
        try {
          return await writeDriveBackup(current, data, drive)
        } catch (error) {
          if (!(error instanceof DriveRequestError) || error.status !== 412) throw error
          await reviewLatestCopies()
          return null
        }
      }

      const latestFile = await findDriveFile(current)
      const latestLocal = readCloudSnapshot()
      if (!sameDriveRevision(drive.file, latestFile) || !sameCloudData(local.data, latestLocal.data)) {
        await reviewLatestCopies()
        return
      }

      let syncedLocal = latestLocal.data
      switch (choice) {
        case "keep-drive":
          replaceLocalCloudData(drive.data, drive.file.modifiedTime)
          onRestore()
          syncedLocal = drive.data
          break
        case "keep-local":
          if (!(await writeComparedBackup(latestLocal.data))) return
          break
        case "merge": {
          const merged = mergeCloudData(latestLocal.data, drive.data)
          let saved: DriveFile | undefined
          if (!sameCloudData(merged.drive, drive.data)) {
            const updated = await writeComparedBackup(merged.drive)
            if (!updated) return
            saved = updated
          }
          // Another tab can edit local storage while the upload is in flight.
          const currentLocal = readCloudSnapshot()
          if (!sameCloudData(currentLocal.data, latestLocal.data)) {
            await reviewLatestCopies()
            return
          }
          if (!sameCloudData(merged.local, currentLocal.data)) {
            replaceLocalCloudData(merged.local, saved?.modifiedTime ?? new Date().toISOString())
            onRestore()
          }
          if (!sameCloudData(merged.local, merged.drive)) {
            finishSync(current.accountId, merged.local, "merge-kept-settings")
            return
          }
          syncedLocal = merged.local
          break
        }
      }
      finishSync(current.accountId, syncedLocal, "manual")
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
