import { existsSync } from "node:fs"

import { createWorker, OEM, PSM, type Worker } from "tesseract.js"
import { assert, describe, it, vi } from "vitest"

import { gearRarityFromTitleColor, inferGearLevelAndRarity, parseGearOcrTsv, recoverGearCardValues } from "@/gearOcr"
import type { GearOcrResult } from "@/gearOcr"

// Ported from script/probe/check-gear-ocr.mjs. Screenshot recognition needs
// the gitignored local/OCR fixtures; the pure parsing checks always run.
const moBladeImage = "local/OCR/mo blade.png"
const helmetImage = "local/OCR/helmet.png"
const screenshotsPresent = existsSync(moBladeImage) && existsSync(helmetImage)

const tsvOf = (page: { tsv: string | null }) => {
  assert(page.tsv, "Tesseract was asked for TSV and must return it.")
  return page.tsv
}
const baseAffixOf = (result: GearOcrResult) => {
  assert(result.baseAffix, "The recognized gear must carry a base affix.")
  return result.baseAffix
}
const attunementOf = (result: GearOcrResult) => {
  assert(result.attunement, "The recognized gear must carry an attunement.")
  return result.attunement
}

describe("gear-ocr", () => {
  it("recovers an attunement decimal confirmed by the block pass on the same row", async () => {
    const lines = [
      [322, "Max HP", "3194"],
      [358, "[Turn]Min Physical Attack", "87.6"],
      [394, "Agility", "56.9"],
      [430, "Max Physical Attack", "89.8"],
      [466, "Max Silkbind Attack", "50.7"],
      [502, "Panacea Fan - Healing Skill", "59%"],
      [532, "Boost", ""],
    ] as const
    const tsv = lines
      .flatMap(([top, label, value], index) =>
        [label, value].map((text, word) =>
          [5, 1, 1, 1, index + 1, word + 1, word === 0 ? 49 : 360, top, 49, 16, text === "59%" ? 30 : 95, text].join(
            "\t",
          ),
        ),
      )
      .join("\n")
    const worker = { setParameters: vi.fn<Worker["setParameters"]>(), recognize: vi.fn<Worker["recognize"]>() }
    const recovered = await recoverGearCardValues(worker, "unused.png", tsv, 424, 554, tsv.replace("59%", "[5.9%"))
    const result = parseGearOcrTsv(recovered, "Fathomless Armor\nTier 100", 424, 554)
    assert.deepEqual(result.baseAffix, { key: "maxHp", value: 3194 })
    assert.equal(result.additionalAffixes.length, 4)
    assert.equal(attunementOf(result).key, "panaceaHealingSkillBoost")
    assert.closeTo(attunementOf(result).value, 0.059, 1e-9)
    assert.equal(worker.recognize.mock.calls.length, 0)
  })

  it.each(["Area", "Single-Target"])("imports legacy %s Mystic labels as All Mystic", label => {
    const lines = [
      [325, "Critical Rate", "8.5%"],
      [361, "Max HP", "2782"],
      [397, "[Turn]Critical Rate", "8.5%"],
      [433, "Max Physical Attack", "73.1"],
      [469, `${label} Mystic Skill DMG Boost`, "9.2%"],
      [505, "Panacea Fan Martial Art Skill", "5.6%"],
      [535, "Healing Boost", ""],
    ] as const
    const tsv = lines
      .flatMap(([top, name, value], index) =>
        [name, value].map((text, word) =>
          [5, 1, 1, 1, index + 1, word + 1, word === 0 ? 49 : 360, top, 49, 16, 95, text].join("\t"),
        ),
      )
      .join("\n")
    const result = parseGearOcrTsv(tsv, "Nightfarer Armor\nRelaying - Tier 96", 424, 558)
    assert.isTrue(result.relayed)
    assert.equal(result.additionalAffixes.length, 4)
    assert.deepEqual(result.additionalAffixes.at(-1), { key: "allMysticDmgBoost", value: 0.092 })
    assert.equal(result.turnedAffixIndex, 1)
    assert.equal(attunementOf(result).key, "panaceaMartialHealingBoost")
  })

  it("uses datamined item names ahead of the editor slot", () => {
    const tsv = "5\t1\t1\t1\t1\t1\t28\t20\t200\t40\t95\tMirage Ward"
    const result = parseGearOcrTsv(tsv, "Mirage Ward\nTier 96", 564, 811, "helmet")
    assert.equal(result.definitionId, "pendant")
    const weapon = parseGearOcrTsv(tsv, "Mirage Keening\nTier 96", 564, 811, "sword")
    assert.equal(weapon.definitionId, "moBlade")
    const purple = parseGearOcrTsv(tsv, "Mirage Ward\nTier 96", 564, 811, "helmet", "Purple")
    assert.equal(purple.rarity, "Purple", "Title color supplies rarity without visible fixed base stats.")
  })

  it("reads only the colored marker beside the title at different scales", () => {
    for (const scale of [1, 2]) {
      const width = 100 * scale
      const height = 200 * scale
      const tsv = [5, 1, 1, 1, 1, 1, 25 * scale, 10 * scale, 60 * scale, 20 * scale, 95, "Item Name"].join("\t")
      const pixels = new Uint8ClampedArray(width * height * 4)
      const paint = (left: number, top: number, right: number, bottom: number, rgb: number[]) => {
        for (let y = top * scale; y < bottom * scale; y++) {
          for (let x = left * scale; x < right * scale; x++) pixels.set([...rgb, 255], (y * width + x) * 4)
        }
      }
      paint(10, 10, 15, 30, [190, 160, 100])
      paint(10, 60, 90, 80, [170, 140, 200])
      assert.equal(gearRarityFromTitleColor(pixels, width, height, tsv), "Gold")
      paint(10, 10, 15, 30, [170, 140, 200])
      assert.equal(gearRarityFromTitleColor(pixels, width, height, tsv), "Purple")
      paint(10, 10, 15, 30, [180, 180, 180])
      assert.equal(gearRarityFromTitleColor(pixels, width, height, tsv), undefined)
    }
  })

  it.skipIf(!screenshotsPresent)("recognizes gear screenshots", async () => {
    // Tesseract's Node adapter writes its decompressed model to cachePath; keep that cache in ignored local/.
    const worker = await createWorker("eng", OEM.LSTM_ONLY, { langPath: "public/ocr", cachePath: "local" })
    try {
      const recognize = async (path: string, width: number, height: number) => {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" })
        const metadata = await worker.recognize(path, {}, { text: true, tsv: true })
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: "1" })
        const positioned = await worker.recognize(path, {}, { text: true, tsv: true })
        return parseGearOcrTsv(tsvOf(positioned.data), `${metadata.data.text}\n${positioned.data.text}`, width, height)
      }

      const moBlade = await recognize("local/OCR/mo blade.png", 583, 797)
      assert(
        moBlade.definitionId === "moBlade" && moBlade.level === 96 && moBlade.rarity === "Gold" && !moBlade.relayed,
        "Mo Blade metadata was not recognized.",
      )
      assert(
        baseAffixOf(moBlade).key === "maxPhys" && baseAffixOf(moBlade).value === 55,
        "Mo Blade base affix was not recognized.",
      )
      assert(
        moBlade.additionalAffixes.map(affix => affix.key).join(",") === "moBladeDmgBoost,maxPhys,crit,maxVoidAttack",
        "Mo Blade additional affixes were not recognized in order.",
      )
      assert(
        Math.abs(moBlade.additionalAffixes[0].value - 0.06) < 1e-9 &&
          Math.abs(moBlade.additionalAffixes[2].value - 0.088) < 1e-9,
        "Mo Blade percentage values were not converted to ratios.",
      )
      assert(
        attunementOf(moBlade).key === "physicalPenetration" && attunementOf(moBlade).value === 10,
        "Mo Blade attunement was not recognized.",
      )

      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" })
      const moBladeBlock = await worker.recognize("local/OCR/mo blade.png", {}, { text: true, tsv: true })
      const moBladeFallback = parseGearOcrTsv(tsvOf(moBladeBlock.data), moBladeBlock.data.text, 583, 797)
      assert(
        moBladeFallback.additionalAffixes.length === 4 && attunementOf(moBladeFallback).key === "physicalPenetration",
        "The block-layout fallback must recognize all six Mo Blade rows.",
      )
      const moBladeDifferentCrop = parseGearOcrTsv(tsvOf(moBladeBlock.data), moBladeBlock.data.text, 583, 2000)
      assert(
        moBladeDifferentCrop.additionalAffixes.map(affix => affix.key).join(",") ===
          "moBladeDmgBoost,maxPhys,crit,maxVoidAttack" &&
          attunementOf(moBladeDifferentCrop).key === "physicalPenetration",
        "Affix row recognition must not depend on the screenshot height.",
      )

      const helmet = await recognize("local/OCR/helmet.png", 564, 811)
      assert(
        helmet.definitionId === "helmet" && helmet.level === 96 && helmet.rarity === "Purple" && helmet.relayed,
        "Helmet metadata was not recognized.",
      )
      assert(
        baseAffixOf(helmet).key === "precision" && Math.abs(baseAffixOf(helmet).value - 0.075) < 1e-9,
        "Helmet base affix was not recognized.",
      )
      assert(
        helmet.additionalAffixes.map(affix => affix.key).join(",") === "minPhys,agility,crit,maxStonesplit",
        "Helmet additional affixes were not recognized in order.",
      )
      assert(
        helmet.additionalAffixes[0].value === 73.1 && helmet.additionalAffixes[1].value === 46.4,
        "Helmet numeric values were not recognized.",
      )
      assert(
        attunementOf(helmet).key === "phalanxbaneChargedBoost" && Math.abs(attunementOf(helmet).value - 0.054) < 1e-9,
        "Helmet attunement was not recognized.",
      )
    } finally {
      await worker.terminate()
    }
  })

  it("reads inline progression rows, including split values and repeated base labels", () => {
    const lines = [
      [328, "Max Physical Attack", "+49.3"],
      [461, "Agility", "+40.1"],
      [598, "[Turn]Max Physical Attack", "+6", "3.8"],
      [730, "Precision Rate", "+6.5%"],
      [866, "Min Bellstrike Attack", "+35.7"],
      [1014, "Physical Resistance", "+7.2"],
    ] as const
    const tsv = lines
      .flatMap(([top, label, ...values], index) =>
        [label, ...values].map((text, word) =>
          [5, 1, 1, 1, index + 1, word + 1, word === 0 ? 225 : 490 + word * 30, top, 25, 24, 90, text].join("\t"),
        ),
      )
      .join("\n")
    const result = parseGearOcrTsv(tsv, "Vanguard Ward\nTier91", 891, 1143, "moBlade")
    assert.deepEqual(result.baseAffix, { key: "maxPhys", value: 49.3 })
    assert.deepEqual(result.additionalAffixes, [
      { key: "agility", value: 40.1 },
      { key: "maxPhys", value: 63.8 },
      { key: "precision", value: 0.065 },
      { key: "minBellstrike", value: 35.7 },
    ])
    assert.equal(result.level, 91)
    assert.equal(result.turnedAffixIndex, 1, "The [Turn] prefix must identify the additional affix already retuned.")
    assert.equal(result.definitionId, "pendant", "The item name overrides an incorrect editor slot.")
    assert.deepEqual(result.attunement, { key: "physicalResistance", value: 7.2 })
  })

  it("reads an attached initial roll and wrapped attunement in the progression view", () => {
    const lines = [
      [213, 120, "Power+55.9"],
      [313, 120, "Min Silkbind Attack"],
      [313, 293, "+51.4"],
      [415, 120, "Max Physical Attack"],
      [415, 304, "+90.6"],
      [515, 120, "Physical Defense"],
      [515, 290, "+45.4"],
      [616, 120, "[Turn]Agility"],
      [616, 247, "+57.4"],
      [728, 122, "Panacea", 15],
      [704, 203, "Far", 48],
      [727, 243, "Martial", 21],
      [704, 315, "Art", 48],
      [704, 347, "Skill", 48],
      [754, 120, "Healing Boost"],
      [754, 251, "+6.4%"],
    ] as const
    const tsv = lines
      .map(([top, left, value, height = 18], index) =>
        [5, 1, 1, 1, index + 1, 1, left, top, 50, height, 95, value].join("\t"),
      )
      .join("\n")
    const result = parseGearOcrTsv(tsv, "Fathomless Bracers\nTier 100", 535, 788)
    assert.equal(result.level, 100)
    assert.deepEqual(result.baseAffix, { key: "power", value: 55.9 })
    assert.deepEqual(result.additionalAffixes, [
      { key: "minSilkbind", value: 51.4 },
      { key: "maxPhys", value: 90.6 },
      { key: "physicalDefense", value: 45.4 },
      { key: "agility", value: 57.4 },
    ])
    assert.equal(result.turnedAffixIndex, 3)
    assert.deepEqual(result.attunement, { key: "panaceaMartialHealingBoost", value: 0.064 })
  })

  it("imports the variable affixes on a card with a text-only attunement", () => {
    const lines = [
      [269, "Max HP", "6879"],
      [301, "Physical Defense", "25"],
      [355, "Affinity Rate", "4.4%"],
      [392, "Max Physical Attack", "84.3"],
      [429, "[Turn]Power", "57.4"],
      [463, "Critical Rate", "10.0%"],
      [499, "Affinity Rate", "5.2%"],
      [536, "Using a Break Control Skill to", ""],
      [565, "remove Stagger or control", ""],
    ] as const
    const tsv = lines
      .flatMap(([top, label, value], index) =>
        [label, value].map((text, word) =>
          [5, 1, 1, 1, index + 1, word + 1, word === 0 ? 59 : 374, top, 40, 16, 95, text].join("\t"),
        ),
      )
      .join("\n")
    const result = parseGearOcrTsv(tsv, "Equipped\nFathomless Helm\nTier 100\n6879\n25", 462, 645)
    assert.equal(baseAffixOf(result).key, "affinity")
    assert.closeTo(baseAffixOf(result).value, 0.044, 1e-9)
    assert.deepEqual(
      result.additionalAffixes.map(affix => affix.key),
      ["maxPhys", "power", "crit", "affinity"],
    )
    assert.equal(result.turnedAffixIndex, 1)
    assert.isUndefined(result.attunement)
  })

  it("keeps all five variable affixes when OCR reads the fixed weapon range as a single number", () => {
    const lines = [
      [222, "Physical Attack", "757175"],
      [275, "Max Physical Attack", "66.7"],
      [311, "Art of Heng Blade DMG Boost", "7.4%"],
      [347, "Critical Rate", "9.8%"],
      [383, "[Turn]Power", "52.8"],
      [419, "Max Formless Attack", "49.4"],
    ] as const
    const tsv = lines
      .flatMap(([top, label, value], index) =>
        [label, value].map((text, word) =>
          [5, 1, 1, 1, index + 1, word + 1, word === 0 ? 41 : 358, top, 40, 16, 95, text].join("\t"),
        ),
      )
      .join("\n")
    const result = parseGearOcrTsv(tsv, "Dustless Watershear\nTier 100\nPhysical Attack 75–175", 435, 591)
    assert.deepEqual(result.baseAffix, { key: "maxPhys", value: 66.7 })
    assert.deepEqual(
      result.additionalAffixes.map(affix => affix.key),
      ["hengBladeDmgBoost", "crit", "power", "maxVoidAttack"],
    )
    assert.deepEqual(result.additionalAffixes.at(-1), { key: "maxVoidAttack", value: 49.4 })
    assert.equal(result.turnedAffixIndex, 2)
    assert.isUndefined(result.attunement)
  })

  it("infers rarity and tolerates unclear OCR fields without screenshots", () => {
    const inferredPurple = inferGearLevelAndRarity("helmet", "Gear Tier 96 Max HP 5196 Physical Defense 20")
    assert(inferredPurple.level === 96 && inferredPurple.rarity === "Purple", "Fixed base stats must determine rarity.")
    const defaultMetadata = inferGearLevelAndRarity("helmet", "unreadable metadata")
    assert(
      defaultMetadata.level === 96 && defaultMetadata.rarity === "Gold",
      "Unclear metadata must default to 96 Gold.",
    )
    const partial = parseGearOcrTsv(
      "5\t1\t1\t1\t1\t1\t10\t10\t100\t20\t90\tUnreadable",
      "Unreadable",
      500,
      500,
      "moBlade",
    )
    assert(
      partial.definitionId === "moBlade" &&
        partial.level === 96 &&
        partial.rarity === "Gold" &&
        !partial.baseAffix &&
        partial.additionalAffixes.length === 0 &&
        !partial.attunement,
      "Unclear OCR fields must use the editor gear type and leave attribute rows empty.",
    )
  })
  it("keeps footer digits out of the six rolls and recognizes an incomplete turn marker", () => {
    const lines = [
      ["Max Physical Attack", "85.4"],
      ["Max Bellstrike Attack", "50.5"],
      ["All Martial Arts Boost", "3.6%"],
      ["[TurnCritical Rate", "10.4%"],
      ["Power", "53.8"],
      ["Physical Penetration", "10.7"],
      ["Frostgleam Set1/4", "7"],
    ]
    const tsv = lines
      .flatMap((row, index) =>
        row.map((text, column) =>
          [5, 1, 1, 1, index + 1, column + 1, column ? 540 : 50, 180 + index * 42 - column * 4, 60, 18, 95, text].join(
            "\t",
          ),
        ),
      )
      .join("\n")
    const result = parseGearOcrTsv(tsv, "Dustless Charm\nTier 100", 650, 580, "helmet")
    assert.deepEqual(result.baseAffix, { key: "maxPhys", value: 85.4 })
    assert.deepEqual(
      result.additionalAffixes.map(affix => affix.key),
      ["maxBellstrike", "allMartialArts", "crit", "power"],
    )
    assert.equal(result.turnedAffixIndex, 2)
    assert.deepEqual(result.attunement, { key: "physicalPenetration", value: 10.7 })
  })

  it.each(["412.8", "+12."])(
    "uses aligned block digits to recover %s without adjoining unrelated text",
    async broken => {
      const lines = [
        ["Min Physical Attack", "+85.2"],
        ["[Turn]Agility", "+54.0"],
        ["Min Physical Attack", "+85.2"],
        ["Max Formless Attack", "+48.3"],
        ["Mo Blade DMG Boost", "+7.0%"],
        ["Physical Penetration", broken, "5"],
      ]
      const tsv = lines
        .flatMap((row, index) =>
          row.map((text, column) =>
            [5, 1, 1, 1, index + 1, column + 1, 80 + column * 200, 150 + index * 70, 50, 18, 95, text].join("\t"),
          ),
        )
        .join("\n")
      const block = tsv.replace(broken, "+12.8")
      const recovered = await recoverGearCardValues(
        { setParameters: vi.fn<Worker["setParameters"]>(), recognize: vi.fn<Worker["recognize"]>() },
        "",
        tsv,
        580,
        620,
        block,
      )
      const result = parseGearOcrTsv(recovered, "驚沙碎刃\nRelaying Tier 100", 580, 620, "helmet")
      assert.equal(result.definitionId, "moBlade")
      assert.deepEqual(result.baseAffix, { key: "minPhys", value: 85.2 })
      assert.equal(result.turnedAffixIndex, 0)
      assert.equal(result.additionalAffixes.length, 4)
      assert.deepEqual(result.attunement, { key: "physicalPenetration", value: 12.8 })
    },
  )
})
