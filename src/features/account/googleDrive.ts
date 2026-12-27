import * as v from "valibot"

import { encodeCloudData, parseCloudData, type CloudSnapshot } from "@/application/persistence/cloudSnapshot"
import { isCN, serverStorageKey } from "@/application/server"

const scope = "https://www.googleapis.com/auth/drive.appdata"
const api = "https://www.googleapis.com"
const backupName = isCN ? "where-builds-meet-cn-backup.json" : "where-builds-meet-backup.json"
const tabSessionKey = serverStorageKey("wwm-google-drive-tab-session-v1")

type TokenResponse = { access_token?: string; expires_in?: number | string; error?: string }
type OAuth = {
  initTokenClient: (config: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (result: TokenResponse) => void
    error_callback: (error: { type: string }) => void
  }) => { requestAccessToken: (options: { prompt: string; login_hint?: string }) => void }
}
type GoogleWindow = Window & { google?: { accounts?: { oauth2?: OAuth } } }
type Token = { accessToken: string; expiresAt: number }

const driveUserSchema = v.object({
  user: v.object({ emailAddress: v.pipe(v.string(), v.nonEmpty()), permissionId: v.pipe(v.string(), v.nonEmpty()) }),
})
const fileSchema = v.object({ id: v.string(), version: v.string(), modifiedTime: v.pipe(v.string(), v.isoTimestamp()) })
const fileListSchema = v.object({ files: v.optional(v.array(fileSchema), []), nextPageToken: v.optional(v.string()) })
export type DriveFile = v.InferOutput<typeof fileSchema>
export type DriveBackup = { file: DriveFile; etag: string | null; data: CloudSnapshot["data"] }
export type GoogleSession = Token & { email: string; accountId: string }

const tabSessionSchema = v.object({
  clientId: v.string(),
  session: v.object({
    accessToken: v.pipe(v.string(), v.nonEmpty()),
    expiresAt: v.pipe(v.number(), v.finite()),
    email: v.pipe(v.string(), v.nonEmpty()),
    accountId: v.pipe(v.string(), v.nonEmpty()),
  }),
})

export function loadGoogleTabSession(clientId: string): GoogleSession | null {
  try {
    const stored = v.parse(tabSessionSchema, JSON.parse(window.sessionStorage.getItem(tabSessionKey) ?? "null"))
    return stored.clientId === clientId && stored.session.expiresAt > Date.now() ? stored.session : null
  } catch {
    return null
  }
}

export function storeGoogleTabSession(clientId: string | undefined, session: GoogleSession | null) {
  try {
    if (clientId && session && session.expiresAt > Date.now()) {
      window.sessionStorage.setItem(tabSessionKey, JSON.stringify({ clientId, session }))
    } else {
      window.sessionStorage.removeItem(tabSessionKey)
    }
  } catch {
    // Sign-in still works in page memory if the browser blocks session storage.
  }
}

let scriptLoad: Promise<void> | undefined

export function googleIdentityReady() {
  return Boolean((window as GoogleWindow).google?.accounts?.oauth2)
}

export function preloadGoogleIdentity(): Promise<void> {
  if (googleIdentityReady()) return Promise.resolve()
  scriptLoad ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = "https://accounts.google.com/gsi/client"
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      reject(new Error("Google Identity Services did not load"))
    }
    document.head.append(script)
  }).catch(error => {
    scriptLoad = undefined
    throw error
  })
  return scriptLoad
}

export function requestGoogleToken(clientId: string, email?: string): Promise<Token | null> {
  const oauth = (window as GoogleWindow).google?.accounts?.oauth2
  return new Promise((resolve, reject) => {
    if (!oauth) throw new Error("Google Identity Services is unavailable")
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope,
      include_granted_scopes: false,
      callback: result => {
        const seconds = Number(result.expires_in)
        if (result.error === "access_denied") resolve(null)
        else if (!result.access_token || !Number.isFinite(seconds) || seconds <= 0)
          reject(new Error("Google did not return an access token"))
        else resolve({ accessToken: result.access_token, expiresAt: Date.now() + seconds * 1000 })
      },
      error_callback: ({ type }) => {
        if (type === "popup_closed") resolve(null)
        else reject(new Error("Google sign-in popup failed"))
      },
    })
    client.requestAccessToken({ prompt: email ? "" : "select_account", login_hint: email })
  })
}

export class DriveRequestError extends Error {
  readonly status: number

  constructor(status: number) {
    super("Google Drive request failed")
    this.status = status
  }
}

async function driveRequest(token: Token, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  headers.set("Authorization", `Bearer ${token.accessToken}`)
  const response = await fetch(`${api}${path}`, { ...init, headers, cache: "no-store" })
  if (!response.ok) throw new DriveRequestError(response.status)
  return response
}

export async function readGoogleSession(token: Token): Promise<GoogleSession> {
  const response = await driveRequest(token, "/drive/v3/about?fields=user(emailAddress,permissionId)")
  const { user } = v.parse(driveUserSchema, await response.json())
  return { ...token, email: user.emailAddress, accountId: user.permissionId }
}

export async function findDriveFile(token: Token): Promise<DriveFile | undefined> {
  const query = new URLSearchParams({
    spaces: "appDataFolder",
    q: `name = '${backupName}' and trashed = false`,
    fields: "nextPageToken,files(id,modifiedTime,version)",
    orderBy: "modifiedTime desc",
    pageSize: "1",
  })
  async function readPage(): Promise<DriveFile | undefined> {
    const response = await driveRequest(token, `/drive/v3/files?${query}`)
    const result = v.parse(fileListSchema, await response.json())
    if (result.files[0]) return result.files[0]
    if (!result.nextPageToken) return undefined
    query.set("pageToken", result.nextPageToken)
    return readPage()
  }
  return readPage()
}

export async function readDriveBackup(token: Token): Promise<DriveBackup | undefined> {
  const file = await findDriveFile(token)
  if (!file) return undefined
  const response = await driveRequest(token, `/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`)
  return { file, etag: response.headers.get("ETag"), data: parseCloudData(await response.json()) }
}

export async function writeDriveBackup(token: Token, data: CloudSnapshot["data"], backup?: DriveBackup) {
  const encoded = encodeCloudData(data)
  // Apply the same validation to uploads and downloads.
  parseCloudData(JSON.parse(encoded))
  const query = "fields=id,modifiedTime,version"
  const endpoint = "/upload/drive/v3/files"
  if (backup) {
    const headers = new Headers({ "Content-Type": "application/json" })
    if (backup.etag) headers.set("If-Match", backup.etag)
    const response = await driveRequest(
      token,
      `${endpoint}/${encodeURIComponent(backup.file.id)}?uploadType=media&${query}`,
      { method: "PATCH", headers, body: encoded },
    )
    return v.parse(fileSchema, await response.json())
  }
  const boundary = crypto.randomUUID()
  const metadata = JSON.stringify({ name: backupName, parents: ["appDataFolder"], mimeType: "application/json" })
  const body = [
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}`,
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${encoded}`,
    `--${boundary}--\r\n`,
  ].join("\r\n")
  const response = await driveRequest(token, `${endpoint}?uploadType=multipart&${query}`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  })
  return v.parse(fileSchema, await response.json())
}
