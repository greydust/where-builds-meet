function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid pack")
}
async function bytes(res: Response, size: number) {
  check(res.ok && res.body && size >= 28 && size <= 4 * 1024 * 1024)
  const buffer = new Uint8Array(size)
  const reader = res.body.getReader()
  let n = 0
  try {
    while (true) {
      // Each read depends on the previous byte count and the stream end marker.
      // eslint-disable-next-line no-await-in-loop
      const { value, done } = await reader.read()
      if (done) break
      check(n + value.length <= size)
      buffer.set(value, n)
      n += value.length
    }
    check(n === size)
    return buffer
  } finally {
    await reader.cancel()
  }
}
async function verified(response: Response, size: number, digest: string) {
  const data = await bytes(response, size)
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data))
  check(Array.from(hash, x => x.toString(16).padStart(2, "0")).join("") === digest)
  return data
}

// Only ciphertext survives a reload. The current grant supplies the expected
// digest and key. One slot per logical pack replaces obsolete releases.
export async function packBytes(
  pack: string,
  size: number,
  digest: string,
  fetchPack: () => Promise<Response | undefined>,
) {
  const slot = new URL("/__wbm_packs__/" + pack, location.origin).href
  let disk: Cache | undefined
  try {
    disk = await caches.open("wbm-encrypted-packs-v1")
    const hit = await disk.match(slot)
    if (hit && hit.headers.get("x-pack-sha256") === digest) return await verified(hit, size, digest)
  } catch {
    // Storage may be disabled or contain a damaged copy.
  }
  const response = await fetchPack()
  if (!response) return
  const data = await verified(response, size, digest)
  if (disk) {
    const copy = new Response(data, { headers: { "x-pack-sha256": digest } })
    await disk.put(slot, copy).catch(() => {})
  }
  return data
}
