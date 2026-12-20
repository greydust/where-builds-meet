import itemNamesJson from "@gamedata/ocr-item-names.json"
import type { ImageLike, Worker } from "tesseract.js"

import {
  affixOptionsForGearDefinition,
  attunementData,
  attunementsForGearDefinition,
  gearData,
  gearLevels,
  type GearLevel,
  type GearRarity,
  type GearValue,
  legalAdditionalAffixes,
} from "./gear"
import { loadLocaleMessages } from "./i18n"

const gearTierPattern = new RegExp(`\\btier\\s*(${gearLevels.join("|")})\\b`, "i")

export type GearOcrResult = {
  definitionId: string
  level: GearLevel
  rarity: GearRarity
  relayed: boolean
  baseAffix?: GearValue
  additionalAffixes: GearValue[]
  turnedAffixIndex?: number
  attunement?: GearValue
  rawText: string
}

type OcrWord = {
  text: string
  left: number
  top: number
  width: number
  height: number
  confidence: number
  lineIndex: number
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/\[?turn\]?/g, " ")
    .replace(/critical rate/g, "critical")
    .replace(/precision rate/g, "precision")
    .replace(/\bformless\s+attack\b/g, "void attack")
    .replace(/\b(?:art\s*of\s*)?mo\s*blade\s*dmg\s*boost/g, "art of mo")
    .replace(/\bvs boss dmg\b/g, "boss dmg bonus")
    .replace(/\bboost vs\.? player units\b/g, "combat boost on players")
    .replace(/art\s*of\s*heng\s*blade\s*dmg\s*boost/g, "art of heng")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
const normalizeLabel = (value: string) =>
  normalize(value)
    .replace(/\bpanacea far\b/g, "panacea fan")
    .replace(/\b(?:area|single target) mystic skill dmg boost\b/g, "all mystic skill dmg boost")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()

function parseWords(tsv: string, scale = 1): OcrWord[] {
  return tsv.split(/\r?\n/).flatMap((line, lineIndex): OcrWord[] => {
    const columns = line.split("\t")
    if (columns[0] !== "5" || columns.length < 12) return []
    const [left, top, width, height, confidence] = columns.slice(6, 11).map(Number)
    const text = columns.slice(11).join("\t").trim()
    return text && [left, top, width, height, confidence].every(Number.isFinite)
      ? [
          {
            text,
            left: left / scale,
            top: top / scale,
            width: width / scale,
            height: height / scale,
            confidence,
            lineIndex,
          },
        ]
      : []
  })
}

function definitionFromText(text: string, fallbackDefinitionId?: string) {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  const namedItems = Object.entries(itemNamesJson)
    .filter(([name]) =>
      /\p{Script=Han}/u.test(name) ? text.includes(name) : ` ${normalized} `.includes(` ${normalize(name)} `),
    )
    .sort(([left], [right]) => right.length - left.length)
  if (namedItems.length > 0) {
    const longestName = namedItems[0][0].length
    const definitions = new Set(namedItems.filter(([name]) => name.length === longestName).map(([, id]) => id))
    if (definitions.size === 1) return namedItems[0][1]
    throw new Error("The item name matches more than one supported gear type.")
  }
  const aliases: Record<string, string[]> = {
    hengBlade: ["weapon heng blade", "heng blade"],
    moBlade: ["weapon mo blade", "mo blade"],
    chestpiece: ["chestpiece", "chest piece", "chest armor"],
    greaves: ["greaves"],
    bracer: ["bracer"],
    helmet: ["helmet"],
    disc: ["disc"],
    pendant: ["pendant"],
  }
  const matches = Object.entries(aliases).filter(([, values]) => values.some(value => normalized.includes(value)))
  if (matches.length !== 1) {
    if (fallbackDefinitionId && gearData.gear[fallbackDefinitionId]) return fallbackDefinitionId
    throw new Error("Could not identify exactly one supported gear type from the image.")
  }
  return matches[0][0]
}

export function gearRarityFromTitleColor(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  tsv: string,
): GearRarity | undefined {
  const titleWord = parseWords(tsv)
    .filter(word => word.confidence >= 50 && /[a-z]{3}/i.test(word.text))
    .sort((left, right) => left.top - right.top)[0]
  if (!titleWord || titleWord.top > height * 0.25) return undefined
  // The narrow rarity strip sits immediately left of the first title word.
  // Scale the search area with title height so resized screenshots still work.
  const left = Math.max(0, Math.floor(titleWord.left - titleWord.height * 0.75))
  const right = Math.max(0, Math.floor(titleWord.left - titleWord.height * 0.1))
  const top = Math.max(0, Math.floor(titleWord.top))
  const bottom = Math.min(height, Math.ceil(titleWord.top + titleWord.height))
  let gold = 0
  let purple = 0
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < Math.min(width, right); x++) {
      const offset = (y * width + x) * 4
      const [red, green, blue, alpha] = pixels.subarray(offset, offset + 4)
      if (alpha < 128 || Math.max(red, green, blue) < 65) continue
      if (red > blue * 1.2 && green > blue * 1.12 && red >= green * 0.95) gold++
      if (blue > green * 1.12 && red > green * 1.05 && blue >= red * 0.9) purple++
    }
  }
  const minimum = Math.max(3, (right - left) * (bottom - top) * 0.02)
  if (gold >= minimum && gold > purple * 2) return "Gold"
  if (purple >= minimum && purple > gold * 2) return "Purple"
  return undefined
}

function valueForLabel(label: string, allowedKeys: string[], definitions: Record<string, { name?: string }>) {
  const normalizedLabel = normalizeLabel(label)
  const candidates = allowedKeys
    .filter(key => {
      const name = normalizeLabel(definitions[key]?.name ?? key)
      return name.length >= 3 && (normalizedLabel.includes(name) || name.includes(normalizedLabel))
    })
    .sort(
      (left, right) =>
        normalizeLabel(definitions[right]?.name ?? right).length -
        normalizeLabel(definitions[left]?.name ?? left).length,
    )
  if (candidates.length === 0) throw new Error(`Could not match OCR attribute “${label.trim()}”.`)
  return candidates[0]
}

function numericValue(text: string) {
  const cleaned = text.replace(/,/g, ".").replace(/[^0-9.%]/g, "")
  const match = cleaned.match(/\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : undefined
}

function isStandaloneNumericValue(text: string) {
  return /^[^0-9]*\d+(?:[.,]\d+)?%?[^0-9]*$/.test(text.trim())
}

const inlineValuePattern = /\+\s*\d[\d.,%]*$/

function inlineValueWords(words: OcrWord[]) {
  return words.filter(word => inlineValuePattern.test(word.text)).sort((left, right) => left.top - right.top)
}

function storedValue(key: string, value: number, definitions: Record<string, { percentage?: boolean }>): GearValue {
  return { key, value: definitions[key]?.percentage ? value / 100 : value }
}

function numericTokens(text: string) {
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map(value => Number(value.replace(",", ".")))
}

function containsNumber(values: number[], expected: number) {
  return values.some(value => Math.abs(value - expected) < 0.011)
}

export function inferGearLevelAndRarity(definitionId: string, rawText: string) {
  const definition = gearData.gear[definitionId]
  const normalizedText = normalize(rawText)
  const levelMatch = normalizedText.match(gearTierPattern)
  const level = (levelMatch ? Number(levelMatch[1]) : 96) as GearLevel
  const values = numericTokens(rawText)
  const rarities = (["Gold", "Purple"] as const).filter(rarity => {
    const signature = definition?.baseStats[String(level)]?.[rarity]
    const signatureValues = Object.values(signature ?? {}).filter((value): value is number => typeof value === "number")
    return signatureValues.length > 0 && signatureValues.every(value => containsNumber(values, value))
  })
  return { level, rarity: rarities.length === 1 ? rarities[0] : ("Gold" as const) }
}

function optionalValueForLabel(label: string, allowedKeys: string[], definitions: Record<string, { name?: string }>) {
  if (!normalizeLabel(label)) return undefined
  try {
    return valueForLabel(label, allowedKeys, definitions)
  } catch {
    return undefined
  }
}

export function parseGearOcrTsv(
  tsv: string,
  rawText: string,
  imageWidth: number,
  imageHeight: number,
  fallbackDefinitionId?: string,
  titleRarity?: GearRarity,
): GearOcrResult {
  const words = parseWords(tsv)
  if (words.length === 0) throw new Error("No readable text was found in the image.")
  const definitionId = definitionFromText(rawText, fallbackDefinitionId)
  // The gear's built-in attack value is displayed above the affix rows, and
  // screenshots may be cropped tightly or include extra space below the card.
  // The final six right-aligned scalar values normally span the affixes and
  // attunement. If the attunement has no numeric value, this can include a
  // leading fixed stat, which is removed below.
  const footer = words.find(word => /\bset\d?\//i.test(word.text))
  const valueCandidates = words
    .filter(
      word =>
        (!footer || word.top + word.height / 2 < footer.top) &&
        word.left > imageWidth * 0.7 &&
        /^\d+(?:[.,]\d+)?%?$/.test(word.text),
    )
    .sort((left, right) => left.top - right.top)
  const inlineWords = inlineValueWords(words)
  const inlineLayout = inlineWords.length >= 2
  const numberWords = (inlineLayout ? inlineWords : valueCandidates).slice(-6)

  const rows = numberWords
    .map((numberWord, index) => {
      const center = numberWord.top + numberWord.height / 2
      const previousCenter = index === 0 ? undefined : numberWords[index - 1].top + numberWords[index - 1].height / 2
      const nextCenter =
        index === numberWords.length - 1 ? undefined : numberWords[index + 1].top + numberWords[index + 1].height / 2
      const top =
        previousCenter === undefined
          ? center - ((nextCenter ?? center + numberWord.height * 2) - center) / 2
          : (previousCenter + center) / 2
      // Armor attunement names can wrap across lines, so the final row must
      // retain the remainder of the cropped card.
      const bottom = nextCenter === undefined ? imageHeight : (center + nextCenter) / 2
      const label = words
        .filter(word => {
          const wordCenter = word.top + word.height / 2
          const wrappedInlineLabel = inlineLayout && nextCenter === undefined && wordCenter < center - 12
          const beforeValue = word.left < (inlineLayout ? numberWord.left : imageWidth * 0.7)
          return (
            (beforeValue || wrappedInlineLabel || (inlineLayout && word === numberWord)) &&
            wordCenter >= top &&
            wordCenter < bottom &&
            word.confidence >= 20
          )
        })
        .sort((left, right) => {
          const centerDifference = left.top + left.height / 2 - (right.top + right.height / 2)
          return Math.abs(centerDifference) <= 12 ? left.left - right.left : centerDifference
        })
        .map(word => (inlineLayout && word === numberWord ? word.text.replace(inlineValuePattern, "") : word.text))
        .join(" ")
      // Inline values can touch their labels or split across OCR words.
      const valueText = inlineLayout
        ? words
            .filter(
              word =>
                word.left >= numberWord.left &&
                Math.abs(word.top + word.height / 2 - center) <= numberWord.height / 2 &&
                (word === numberWord || (!/[.,]\d/.test(numberWord.text) && /^[\d.,%]+$/.test(word.text))),
            )
            .sort((left, right) => left.left - right.left)
            .map(word => (word === numberWord ? word.text.match(inlineValuePattern)?.[0] : word.text))
            .join("")
        : numberWord.text
      const value = numericValue(valueText)
      if (value === undefined) return undefined
      return { label, value }
    })
    .filter((row): row is { label: string; value: number } => Boolean(row))

  return assignRows(rows, definitionId, rawText, titleRarity, inlineLayout)
}

function assignRows(
  rows: { label: string; value: number }[],
  definitionId: string,
  rawText: string,
  titleRarity: GearRarity | undefined,
  inlineLayout: boolean,
): GearOcrResult {
  const definition = gearData.gear[definitionId]
  if (!definition) throw new Error("The recognized gear type is not supported.")
  const normalizedText = normalize(rawText)
  const inferred = inferGearLevelAndRarity(definitionId, rawText)
  const { level } = inferred
  const rarity = titleRarity ?? inferred.rarity
  const relayed = /\brelay(?:ing|ed)?\b/.test(normalizedText)

  if (!inlineLayout) {
    const fixedStats = definition.baseStats[String(level)]?.[rarity]
    while (
      rows[0] &&
      ((definition.weapon && normalizeLabel(rows[0].label) === "physical attack") ||
        Object.entries(fixedStats ?? {}).some(
          ([key, value]) =>
            rows[0].value === value &&
            normalizeLabel(rows[0].label).includes(normalizeLabel(gearData.affixes[key]?.name ?? key)),
        ))
    ) {
      rows.shift()
    }
  }

  const baseKeys = affixOptionsForGearDefinition(definition, "baseAffixes", level, relayed)
  const additionalKeys = affixOptionsForGearDefinition(definition, "additionalAffixes", level, relayed)
  const attunementKeys = attunementsForGearDefinition(definition)
  let baseAffix: GearValue | undefined
  let attunement: GearValue | undefined
  const additionalAffixes: GearValue[] = []
  let turnedAffixIndex: number | undefined
  const addAdditional = (key: string, row: { label: string; value: number }) => {
    if (!legalAdditionalAffixes([...additionalAffixes.map(affix => affix.key), key])) return
    if (/\[turn|\bturn\b/i.test(row.label) && turnedAffixIndex === undefined)
      turnedAffixIndex = additionalAffixes.length
    additionalAffixes.push(storedValue(key, row.value, gearData.affixes))
  }

  const lastRow = rows.at(-1)
  const lastAttunementKey = lastRow && optionalValueForLabel(lastRow.label, attunementKeys, attunementData)
  if (rows.length === 6 || (rows.length === 5 && !lastAttunementKey)) {
    const baseKey = optionalValueForLabel(rows[0].label, baseKeys, gearData.affixes)
    if (baseKey) baseAffix = storedValue(baseKey, rows[0].value, gearData.affixes)
    for (const row of rows.slice(1, 5)) {
      const key = optionalValueForLabel(row.label, additionalKeys, gearData.affixes)
      if (key) addAdditional(key, row)
    }
    if (rows.length === 6 && lastRow && lastAttunementKey) {
      attunement = storedValue(lastAttunementKey, lastRow.value, attunementData)
    }
  } else {
    for (const row of rows) {
      const baseKey = optionalValueForLabel(row.label, baseKeys, gearData.affixes)
      const additionalKey = optionalValueForLabel(row.label, additionalKeys, gearData.affixes)
      const attunementKey = optionalValueForLabel(row.label, attunementKeys, attunementData)
      const categories = [baseKey && "base", additionalKey && "additional", attunementKey && "attunement"].filter(
        Boolean,
      )
      if (categories.length !== 1) continue
      switch (categories[0]) {
        case "base":
          if (!baseAffix && baseKey) baseAffix = storedValue(baseKey, row.value, gearData.affixes)
          break
        case "additional":
          if (additionalKey) addAdditional(additionalKey, row)
          break
        case "attunement":
          if (!attunement && attunementKey) attunement = storedValue(attunementKey, row.value, attunementData)
          break
      }
    }
  }
  return {
    definitionId,
    level,
    rarity,
    relayed,
    ...(baseAffix ? { baseAffix } : {}),
    additionalAffixes,
    ...(turnedAffixIndex !== undefined ? { turnedAffixIndex } : {}),
    ...(attunement ? { attunement } : {}),
    rawText,
  }
}

export async function recoverGearCardValues(
  worker: Pick<Worker, "setParameters" | "recognize">,
  image: ImageLike,
  tsv: string,
  width: number,
  height: number,
  blockTsv?: string,
) {
  const words = parseWords(tsv)
  if (inlineValueWords(words).length >= 2) {
    const lines = tsv.split(/\r?\n/)
    // Keep sparse labels, but repair a plus misread as a 4 or a truncated decimal
    // when the block pass saw the full value at the same position.
    for (const candidate of inlineValueWords(parseWords(blockTsv ?? ""))) {
      const value = candidate.text.match(inlineValuePattern)?.[0]
      if (!value || !/\d[.,]\d/.test(value)) continue
      const word = words.find(
        word =>
          Math.abs(word.top - candidate.top) < candidate.height &&
          Math.abs(word.left - candidate.left) < candidate.height &&
          (word.text === "4" + value.slice(1) || (/[.,]$/.test(word.text) && value.startsWith(word.text))),
      )
      if (!word) continue
      const columns = lines[word.lineIndex].split("\t")
      columns[11] = value
      lines[word.lineIndex] = columns.join("\t")
    }
    return lines.join("\n")
  }
  // Use well-read values to locate the right-aligned column before retrying
  // nearby glyphs that Tesseract interpreted as letters or uncertain digits.
  const valueColumnLeft = Math.floor(width * 0.75)
  const column = words.filter(word => word.left >= valueColumnLeft)
  const anchors = column.filter(word => word.confidence >= 80 && /^\d+[.,]\d+%?$/.test(word.text))
  if (anchors.length < 2) return tsv

  const firstValue = Math.min(...anchors.map(word => word.top))
  const lastValue = Math.max(...anchors.map(word => word.top))
  const lineHeight = Math.max(...anchors.map(word => word.height))
  const rightEdge = Math.max(...anchors.map(word => word.left + word.width))
  const uncertain = column.filter(
    word =>
      word.top >= firstValue - lineHeight * 3 &&
      word.top <= lastValue + lineHeight * 3 &&
      Math.abs(word.left + word.width - rightEdge) <= lineHeight &&
      (!isStandaloneNumericValue(word.text) || word.confidence < 80),
  )
  if (uncertain.length === 0) return tsv

  const { PSM } = await import("tesseract.js")
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: "0123456789.,%" })
  const lines = tsv.split(/\r?\n/)
  const blockValues = parseWords(blockTsv ?? "").filter(
    word => word.left >= valueColumnLeft && /^\D*\d+[.,]\d+%$/.test(word.text),
  )
  for (const word of uncertain) {
    // The block pass can retain a decimal point lost when the sparse pass
    // groups a percentage with the recommendation icon. Require the same digits and position.
    const blockValue = /^\d+%$/.test(word.text)
      ? blockValues.find(
          candidate =>
            Math.abs(candidate.top + candidate.height / 2 - (word.top + word.height / 2)) <= lineHeight / 2 &&
            Math.abs(candidate.left + candidate.width - (word.left + word.width)) <= lineHeight &&
            candidate.text.replace(/\D/g, "") === word.text.replace(/\D/g, ""),
        )
      : undefined
    const columns = lines[word.lineIndex].split("\t")
    if (blockValue) {
      columns[11] = blockValue.text.replace(/^\D+/, "")
      lines[word.lineIndex] = columns.join("\t")
      continue
    }
    const top = Math.max(0, word.top - Math.floor(word.height / 2))
    // The Tesseract worker shares one recognition engine across requests.
    // eslint-disable-next-line no-await-in-loop
    const { data } = await worker.recognize(
      image,
      {
        rectangle: {
          left: valueColumnLeft,
          top,
          width: width - valueColumnLeft,
          height: Math.min(height - top, word.height * 2),
        },
      },
      { tsv: true },
    )
    const recovered = parseWords(data.tsv ?? "").find(
      value =>
        value.confidence >= 80 && /^\d+[.,]\d+%?$/.test(value.text) && Math.abs(value.top - word.top) <= lineHeight / 2,
    )
    if (!recovered) continue
    columns.splice(10, columns.length - 10, String(recovered.confidence), recovered.text)
    lines[word.lineIndex] = columns.join("\t")
  }
  return lines.join("\n")
}

async function imageDetails(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement("canvas")
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Could not read image colors.")
    context.drawImage(bitmap, 0, 0)
    return {
      width: bitmap.width,
      height: bitmap.height,
      canvas,
      pixels: context.getImageData(0, 0, bitmap.width, bitmap.height).data,
    }
  } finally {
    bitmap.close()
  }
}

function hasLightPanel(pixels: Uint8ClampedArray, width: number, height: number) {
  let bright = 0
  // Sample across the attribute panel so an icon or text cannot decide polarity.
  for (let y = 4; y <= 7; y++)
    for (let x = 1; x <= 9; x++) {
      if (pixels[4 * (Math.floor((height * y) / 10) * width + Math.floor((width * x) / 10)) + 2] > 180) bright++
    }
  return bright > 18
}

function contrastImage(source: HTMLCanvasElement, light: boolean, scale = 1) {
  const canvas = document.createElement("canvas")
  canvas.width = source.width * scale
  canvas.height = source.height * scale
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Could not read image colors.")
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  const pixels = image.data
  // Gold lettering differs most from light panels in blue and dark panels in red.
  for (let i = 0; i < pixels.length; i += 4) {
    const gray = light ? (pixels[i + 2] - 80) * 2 : (205 - pixels[i]) * 1.6
    pixels[i] = pixels[i + 1] = pixels[i + 2] = gray
  }
  context.putImageData(image, 0, 0)
  return canvas
}

function recognizedRollCount(result: GearOcrResult) {
  return Number(Boolean(result.baseAffix)) + result.additionalAffixes.length + Number(Boolean(result.attunement))
}

function bannerRectangle(values: OcrWord[], width: number) {
  if (values.length < 2) return
  const gap = values[1].top - values[0].top
  if (gap < values[0].height * 2) return
  const left = Math.max(0, Math.round(values[0].left - gap * 1.3))
  return {
    left,
    top: Math.max(0, Math.round(values[0].top - gap * 0.9)),
    width: Math.min(width - left, Math.round(gap * 2.08)),
    height: Math.round(gap * 0.35),
  }
}

async function readTraditionalChinese(
  worker: Worker,
  canvas: HTMLCanvasElement,
  light: boolean,
  blockTsv: string,
  fallbackDefinitionId?: string,
) {
  const { PSM } = await import("tesseract.js")
  const { width, height } = canvas
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: "" })
  // The English model distinguishes italic 1 and 7 more reliably. Keep all
  // word positions in the original image coordinates when enlarging small type.
  const digitScale = light ? 1 : 2
  const digitTsv = light
    ? blockTsv
    : (await worker.recognize(contrastImage(canvas, false, digitScale), {}, { tsv: true })).data.tsv
  const digits = parseWords(digitTsv ?? "", digitScale)
  await worker.reinitialize("chi_tra")
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
  const chinese = (await worker.recognize(contrastImage(canvas, light), {}, { text: true, tsv: true })).data
  const text = chinese.text.replace(/\s/g, "")
  if (!/[\u4e00-\u9fff]{3}/.test(text)) return
  const words = parseWords(chinese.tsv ?? "")
  const inline = inlineValueWords(words)
  const tuning = inline.length >= 2
  const values = tuning ? inline : digits.filter(word => word.left > width * 0.7 && /^\d+[.,]\d+%?$/.test(word.text))
  if (!values.length) return
  const locale = await loadLocaleMessages("zh-Hant")
  const labels = [
    ...Object.entries(gearData.affixes).map(([key, definition]) => ({
      name: definition.name,
      local: locale["stat." + key],
    })),
    ...Object.entries(attunementData).map(([key, definition]) => ({
      name: definition.name,
      local: locale["system.attunement." + key],
    })),
  ]
    .filter(entry => entry.local)
    .sort((a, b) => b.local.length - a.local.length)
  const matchLabel = (label: string) => labels.find(({ local }) => label.includes(local))
  const rows: { label: string; value: number }[] = []
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE })
  for (const anchor of values) {
    const center = anchor.top + anchor.height / 2
    const line = words.filter(
      word => word.left < anchor.left && Math.abs(word.top + word.height / 2 - center) < anchor.height,
    )
    const label = line.map(word => word.text).join("")
    const turn = label.includes("轉")
    let match = matchLabel(label)
    if (!match && line.length) {
      const start = line.find(word => /[\u4e00-\u9fff]/.test(word.text) && word.height >= anchor.height) ?? line[0]
      const left = Math.max(0, start.left - 5)
      const top = Math.max(0, Math.floor(center - anchor.height * 1.1))
      const labelWidth = anchor.height * (turn ? 4 : 9)
      const end = tuning ? anchor.left : Math.min(anchor.left, start.left + labelWidth)
      const rectangle = {
        left,
        top,
        width: Math.round(end - left),
        height: Math.min(height - top, Math.round(anchor.height * 2.2)),
      }
      // A short turned stat sits next to the recommendation icon. Isolate
      // its pixels so the icon cannot become part of the final character.
      let source = canvas
      if (turn && !tuning) {
        const crop = document.createElement("canvas")
        crop.width = rectangle.width
        crop.height = rectangle.height
        crop.getContext("2d")?.drawImage(canvas, -left, 1 - top)
        source = crop
      }
      // One Tesseract engine processes the crops in sequence.
      // eslint-disable-next-line no-await-in-loop
      const focused = await worker.recognize(source, source === canvas ? { rectangle } : {})
      match = matchLabel(focused.data.text.replace(/\s/g, ""))
    }
    const english = tuning
      ? digits.find(
          word => Math.abs(word.top + word.height / 2 - center) < anchor.height && /^\+\d+[.,]\d+%?$/.test(word.text),
        )
      : anchor
    const value = numericValue(english?.text ?? anchor.text)
    if (value !== undefined) rows.push({ label: (turn ? "[Turn]" : "") + (match?.name ?? ""), value })
  }
  const rectangle = bannerRectangle(inline, width)
  const banner = rectangle ? (await worker.recognize(canvas, { rectangle })).data.text.replace(/\s/g, "") : text
  const tierWord = digits.find(
    word => word.top < values[0].top && word.left > width * 0.7 && gearLevels.includes(Number(word.text) as GearLevel),
  )
  let tier = tierWord?.text
  if (rectangle) {
    await worker.reinitialize("eng")
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE })
    const line = (await worker.recognize(canvas, { rectangle })).data.text
    // The glyph for 階 can join the number as a trailing digit.
    const digitsInBanner = line.match(/\d+/)?.[0]
    tier = gearLevels.find(level => digitsInBanner?.startsWith(String(level)))?.toString()
  }
  if (!rows.some(row => normalizeLabel(row.label))) return
  const rawText = [text, banner.includes("承音") ? "Relaying" : "", tier ? "Tier " + tier : ""].join("\n")
  const definitionId = definitionFromText(rawText, fallbackDefinitionId)
  return assignRows(rows, definitionId, rawText, undefined, tuning)
}

export async function recognizeGearImage(
  file: File,
  onProgress?: (progress: number, status: string) => void,
  fallbackDefinitionId?: string,
) {
  if (!file.type.startsWith("image/")) throw new Error("Choose a PNG, JPEG, or WebP image file.")
  const dimensions = await imageDetails(file)
  const { createWorker, OEM, PSM } = await import("tesseract.js")
  const assetRoot = `${import.meta.env.BASE_URL}ocr`
  let recognitionPass = 0
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath: assetRoot,
    workerPath: `${assetRoot}/worker.min.js`,
    corePath: `${assetRoot}/tesseract-core-lstm.wasm.js`,
    logger: message => {
      const passProgress = typeof message.progress === "number" ? message.progress : 0
      onProgress?.((recognitionPass + passProgress) / 2, message.status ?? "Reading image")
    },
  })
  try {
    const { canvas, width, height, pixels } = dimensions
    const light = hasLightPanel(pixels, width, height)
    const input = light ? contrastImage(canvas, true) : file
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" })
    const block = (await worker.recognize(input, {}, { text: true, tsv: true })).data
    recognitionPass = 1
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    const sparse = (await worker.recognize(input, {}, { text: true, tsv: true })).data
    if (!sparse.tsv) throw new Error("OCR did not return positioned text.")
    const titleRarity = gearRarityFromTitleColor(pixels, width, height, sparse.tsv)
    let rawText = block.text + "\n" + sparse.text
    const inline = inlineValueWords(parseWords(sparse.tsv))
    const rectangle = bannerRectangle(inline, width)
    if (!gearTierPattern.test(rawText) && rectangle) {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE })
      const tier = (await worker.recognize(file, { rectangle })).data.text
      rawText += "\n" + tier
    }
    const recovered = await recoverGearCardValues(worker, input, sparse.tsv, width, height, block.tsv ?? undefined)
    let best: GearOcrResult | undefined
    let failure: unknown
    function compare(tsv: string | null) {
      if (!tsv) return
      try {
        const result = parseGearOcrTsv(tsv, rawText, width, height, fallbackDefinitionId, titleRarity)
        if (!best || recognizedRollCount(result) > recognizedRollCount(best)) best = result
      } catch (error) {
        failure = error
      }
    }
    compare(recovered)
    compare(block.tsv)
    if (!best || (recognizedRollCount(best) < 2 && !gearTierPattern.test(rawText))) {
      const localized = await readTraditionalChinese(worker, canvas, light, block.tsv ?? "", fallbackDefinitionId)
      if (localized && (!best || recognizedRollCount(localized) > recognizedRollCount(best))) return localized
    }
    if (!best) throw failure
    return best
  } finally {
    await worker.terminate()
  }
}
