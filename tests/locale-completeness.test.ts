import { readFile } from "node:fs/promises"

import { expect, it } from "vitest"

const pvpAttunementNamePrefix = "data.official.pvpAttunements."
const siteName = "Where Builds Meet"

function expectedLocaleKeys(locale: string, english: Record<string, string>, translated: Record<string, string>) {
  return Object.keys(english)
    .filter(key => locale === "zh-Hans" || !key.startsWith(pvpAttunementNamePrefix) || key in translated)
    .sort()
}

it("every published locale has all required messages", async () => {
  const manifest = JSON.parse(await readFile("public/locales/manifest.json", "utf8")) as { locales: string[] }
  const catalogs = await Promise.all(
    manifest.locales.map(async locale => ({
      locale,
      messages: JSON.parse(await readFile(`public/locales/${locale}.json`, "utf8")) as Record<string, string>,
    })),
  )
  const english = catalogs.find(catalog => catalog.locale === "en")!
  const brandedKeys = Object.keys(english.messages).filter(key => english.messages[key].includes(siteName))
  for (const { locale, messages } of catalogs) {
    for (const key of brandedKeys) expect(messages[key], `${locale}: ${key}`).toContain(siteName)
    expect({ locale, keys: Object.keys(messages).sort() }).toEqual({
      locale,
      keys: expectedLocaleKeys(locale, english.messages, messages),
    })
    expect({ locale, emptyKeys: Object.keys(messages).filter(key => !messages[key].trim()) }).toEqual({
      locale,
      emptyKeys: [],
    })
  }
})

const technicalTerms = new Set([
  // User-requested abbreviations for effect badges.
  "BGDB",
  "SSDB",
  "ES",
  "JW",
  "DPS",
  "HPS",
  "OCR",
  "JSON",
  "PNG",
  "JPEG",
  "WebP",
  "MB",
  "Ctrl",
  "Discord",
  "GitHub",
  "Google",
  "greydust",
  // Existing attack/input notation, rather than English display copy.
  "FA",
  "VC",
  "QQ",
  "QQQ",
])

it.each(["zh-Hant", "ko"])("%s covers required messages without English display copy", async locale => {
  const load = async (name: string): Promise<Record<string, string>> =>
    JSON.parse(await readFile(`public/locales/${name}.json`, "utf8"))
  const [english, translated] = await Promise.all([load("en"), load(locale)])
  expect(Object.keys(translated).sort()).toEqual(expectedLocaleKeys(locale, english, translated))

  const creatorTitles = [
    "data.rotation.bellstrikeUmbra.dummy1Min37BbDh.name",
    "data.rotation.bellstrikeUmbra.dummy1Min38Bb.name",
    "data.rotation.stonesplitStrength.mhysa5Min.name",
    "data.rotation.stonesplitStrength.mhysaPure5Min.name",
  ]
  for (const key of creatorTitles) expect(translated[key]).toBe(english[key])
  const untranslated: string[] = []
  for (const [key, message] of Object.entries(translated)) {
    expect(message.trim()).not.toBe("")
    // Preserve the creator's supplied rotation titles in every locale.
    if (creatorTitles.includes(key)) continue
    // The Global Lite Korean affix name explicitly uses the uppercase acronym.
    const label = locale === "ko" && key === "stat.vsBossDmg" ? message.replace(/^BOSS /, "") : message
    const text = label
      .replaceAll(siteName, "")
      .replace(/\{[A-Za-z][A-Za-z0-9]*\}/g, "")
      .replace(/(?<=\d)pt\b/g, "")
    const words = text.match(/[A-Za-z]{2,}/g) ?? []
    if (words.some(word => !technicalTerms.has(word))) untranslated.push(`${key}: ${message}`)
  }
  expect(untranslated).toEqual([])
})
