import { validateUnknown } from "@/schemas/json"
import { uidLoadoutSchema } from "@/schemas/officialGear"
import type { WeaponId } from "@/types"

const loadoutEndpoint = "https://d2t5fiqckj29w3.cloudfront.net/v1/loadouts/"

type UidLoadoutErrorKind = "invalidUid" | "notFound" | "unsupportedRegion" | "retryLater" | "unavailable"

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
    case 422:
      return new UidLoadoutError("unsupportedRegion")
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

export async function lookupUidLoadout(uid: string, weapons: [WeaponId, WeaponId], signal: AbortSignal) {
  if (!/^[1-9][0-9]{0,19}$/.test(uid)) throw new UidLoadoutError("invalidUid")
  const response = await fetch(new URL(uid, loadoutEndpoint), {
    headers: { Accept: "application/json" },
    credentials: "omit",
    signal: AbortSignal.any([signal, AbortSignal.timeout(35_000)]),
  })
  if (!response.ok) throw lookupError(response)
  const validated = validateUnknown(uidLoadoutSchema, await response.json())
  if (!validated.success || validated.output.uid !== uid) throw new UidLoadoutError("unavailable")
  const { parseUidGearLoadout } = await import("@/officialGearImport")
  return parseUidGearLoadout(validated.output, weapons)
}
