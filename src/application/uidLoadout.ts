import { validateUnknown } from "@/schemas/json"
import { uidLoadoutSchema } from "@/schemas/officialGear"
import type { WeaponId } from "@/types"

const loadoutEndpoint = "https://d2t5fiqckj29w3.cloudfront.net/v1/loadouts/"

export class ProfileChallenge extends Error {
  readonly expiresAt = Date.now() + 10 * 60_000
  readonly code: string
  readonly token: string
  constructor(code: string, token: string) {
    super("verification_required")
    this.code = code
    this.token = token
  }
}

type UidLoadoutErrorKind = "mismatch" | "invalidUid" | "notFound" | "retryLater" | "unavailable"

export class UidLoadoutError extends Error {
  readonly kind: UidLoadoutErrorKind
  readonly retryAfterSeconds: number

  constructor(kind: UidLoadoutErrorKind, retryAfterSeconds = 0) {
    super(kind)
    this.kind = kind
    this.retryAfterSeconds = retryAfterSeconds
  }
}

function lookupError(response: Response) {
  switch (response.status) {
    case 400:
      return new UidLoadoutError("invalidUid")
    case 404:
      return new UidLoadoutError("notFound")
    case 429:
    case 503: {
      const seconds = Number(response.headers.get("Retry-After"))
      // Cross-origin responses may not expose Retry-After to the browser.
      const fallback = response.status === 429 ? 2 : 60
      const validSeconds = Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 2_147_483
      return new UidLoadoutError("retryLater", validSeconds ? seconds : fallback)
    }
    default:
      return new UidLoadoutError("unavailable")
  }
}

export async function lookupUidLoadout(
  uid: string,
  weapons: [WeaponId, WeaponId],
  signal: AbortSignal,
  challenge?: ProfileChallenge,
) {
  if (!/^[0-9]{1,20}$/.test(uid) || !/[1-9]/.test(uid)) throw new UidLoadoutError("invalidUid")
  const key = "wbm.uidVerification." + uid
  let token = challenge?.token
  try {
    token ??= globalThis.localStorage?.getItem(key) ?? undefined
  } catch {
    // Storage can be disabled. Verification still works for this import.
  }
  const response = await fetch(new URL(uid, loadoutEndpoint), {
    headers: { Accept: "application/json", ...(token ? { "X-WBM-Verification": token } : {}) },
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(35_000)]),
  })
  if (response.status === 401) {
    const body = await response.json()
    if (typeof body?.challenge === "string" && typeof body.code === "string" && /^WBM[A-F0-9]{12}$/.test(body.code)) {
      throw new ProfileChallenge(body.code, body.challenge)
    }
  }
  if (response.status === 403 && (await response.json().catch(() => null))?.error === "profile_mismatch") {
    throw new UidLoadoutError("mismatch")
  }
  if (!response.ok) throw lookupError(response)
  const body = await response.json()
  const validated = validateUnknown(uidLoadoutSchema, body)
  if (!validated.success || validated.output.uid !== uid) throw new UidLoadoutError("unavailable")
  const verified = !!challenge && typeof body.verificationToken === "string" && !!body.verificationToken
  if (verified && !signal.aborted) {
    try {
      globalThis.localStorage?.setItem(key, body.verificationToken)
    } catch {
      // A storage failure should not discard a verified loadout.
    }
  }
  const { parseUidGearLoadout } = await import("@/officialGearImport")
  return { preview: parseUidGearLoadout(validated.output, weapons), verified }
}
