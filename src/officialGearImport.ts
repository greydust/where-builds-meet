import officialAffixMapJson from "@gamedata/official/affix-map.json"
import officialImportMapJson from "@gamedata/official/import-map.json"
import officialProfileMapJson from "@gamedata/official/profile-map.json"
import pathDefinitionsJson from "@gamedata/path.json"

import { isKnownInnerWay } from "@/data/innerWayDefinitions"
import { validateUnknown } from "@/schemas/json"
import { officialGearRoleSchema, type UidLoadout } from "@/schemas/officialGear"

import {
  attunementData,
  attunementsForGearDefinition,
  affixOptionsForGearDefinition,
  buildExportFormat,
  defaultBuildSetup,
  gearData,
  gearLevels,
  isGearLevel,
  gearDefinitionForSlot,
  normalizeBuildSetup,
  sameWeaponPair,
  type BuildSetup,
  type GearItem,
  type GearLevel,
  type GearRarity,
  type GearSlot,
  legalAdditionalAffixes,
} from "./gear"
import type { WeaponId } from "./types"

type UnknownRecord = Record<string, unknown>
type OfficialAffixRow = { statId: string; value: number }
type OfficialGearPiece = {
  slot: GearSlot
  detail: UnknownRecord
  exVo: UnknownRecord
  rows: Array<OfficialAffixRow | undefined>
}

const officialAffixMap = officialAffixMapJson as Record<string, string>
export type OfficialProfileMap = {
  martialArts: Record<string, { name: string; weapon?: WeaponId }>
  innerWays: Record<string, { name: string; innerWay?: string }>
  weaponSets: Record<string, { weaponSet: string }>
  armorSets: Record<string, { armorSet: string }>
  bowRingSets: Record<string, { bowRingSet: string }>
}
const officialProfileMap = officialProfileMapJson as OfficialProfileMap
const officialImportMap = officialImportMapJson as {
  baseAttributeKeys: Record<string, string>
  baseStats: Record<string, Partial<Record<string, Partial<Record<"legendary" | "epic", Record<string, number>>>>>>
}
const pathDefinitions = pathDefinitionsJson as unknown as Record<
  string,
  { tag?: string; lockedWeapons?: [WeaponId, WeaponId]; arsenal?: string }
>

const officialSlotMap: Record<string, GearSlot> = {
  "1": "leftWeapon",
  "2": "rightWeapon",
  "3": "helmet",
  "4": "chestpiece",
  "5": "greaves",
  "8": "bracer",
  "10": "disc",
  "11": "pendant",
}
const weaponSetSlots = new Set<GearSlot>(["leftWeapon", "rightWeapon", "disc", "pendant"])
const armorSetSlots = new Set<GearSlot>(["helmet", "chestpiece", "greaves", "bracer"])

const asRecord = (value: unknown): UnknownRecord | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : undefined

function numericValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value !== "string" || !value.trim()) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function parseAffixRow(value: unknown): OfficialAffixRow | undefined {
  const record = asRecord(value)
  const tuple = Array.isArray(value)
    ? value
    : record && Array.isArray(record.equipmentDetails)
      ? record.equipmentDetails
      : record && Array.isArray(record.baseAffix)
        ? record.baseAffix
        : undefined
  if (!tuple || tuple.length < 2) return undefined
  const statId = typeof tuple[0] === "string" || typeof tuple[0] === "number" ? String(tuple[0]) : ""
  const amount = numericValue(tuple[1])
  return statId && amount !== undefined ? { statId, value: amount } : undefined
}

function normalizedStoredValue(key: string, value: number, definitions: Record<string, { percentage?: boolean }>) {
  return definitions[key]?.percentage && value > 1 ? value / 100 : value
}

function namedScalar(record: UnknownRecord | undefined, names: RegExp) {
  if (!record) return undefined
  for (const [key, value] of Object.entries(record)) {
    if (!names.test(key)) continue
    const numeric = numericValue(typeof value === "string" ? value.match(/\d+(?:\.\d+)?/)?.[0] : value)
    if (numeric !== undefined) return numeric
  }
  return undefined
}

function baseAttributes(value: unknown) {
  const record = asRecord(value)
  if (!record) return {} as Record<string, number>
  return Object.fromEntries(
    Object.entries(record).flatMap(([key, amount]) => {
      const statKey = officialImportMap.baseAttributeKeys[key] ?? officialAffixMap[key]
      const numeric = numericValue(amount)
      return statKey && numeric !== undefined ? [[statKey, numeric]] : []
    }),
  )
}

function matchingBaseSignature(attributes: Record<string, number>, definitionId: string) {
  const matches: Array<{ level: GearLevel; rarity: GearRarity }> = []
  const definition = gearData.gear[definitionId]
  for (const level of gearLevels) {
    for (const rarity of ["Gold", "Purple"] as const) {
      const expected = definition?.baseStats[String(level)]?.[rarity]
      if (
        expected &&
        Object.keys(expected).length &&
        Object.entries(expected).every(
          ([key, amount]) => typeof amount === "number" && Math.abs((attributes[key] ?? Number.NaN) - amount) < 0.001,
        )
      ) {
        matches.push({ level, rarity })
      }
    }
  }
  const directCategory = gearData.gear[definitionId]?.weapon ? "weapon" : definitionId
  const categories =
    directCategory in officialImportMap.baseStats
      ? [directCategory]
      : Object.keys(officialImportMap.baseStats).filter(key => key.startsWith("armor"))
  for (const category of categories) {
    for (const [levelText, rarities] of Object.entries(officialImportMap.baseStats[category] ?? {})) {
      const level = Number(levelText)
      if (!isGearLevel(level)) continue
      for (const [officialRarity, expected] of Object.entries(rarities ?? {})) {
        if (
          !expected ||
          !Object.entries(expected).every(([key, amount]) => Math.abs((attributes[key] ?? Number.NaN) - amount) < 0.001)
        )
          continue
        const rarity = officialRarity === "legendary" ? "Gold" : "Purple"
        if (!matches.some(match => match.level === level && match.rarity === rarity)) matches.push({ level, rarity })
      }
    }
  }
  return matches.length === 1 ? matches[0] : undefined
}

function explicitRarity(...records: Array<UnknownRecord | undefined>): GearRarity | undefined {
  for (const record of records) {
    if (!record) continue
    for (const [key, value] of Object.entries(record)) {
      if (!/(?:rarity|quality|star)$/i.test(key)) continue
      const text = String(value).toLowerCase()
      if (text === "5" || /gold|legendary/.test(text)) return "Gold"
      if (text === "4" || /purple|epic/.test(text)) return "Purple"
    }
  }
  return undefined
}

function isRelayed(...records: Array<UnknownRecord | undefined>) {
  for (const record of records) {
    if (!record) continue
    for (const [key, value] of Object.entries(record)) {
      if (!/relay/i.test(key)) continue
      if (value === true || value === 1 || value === "1" || /true|relay/i.test(String(value))) return true
    }
  }
  return false
}

function createId(prefix: string) {
  return globalThis.crypto?.randomUUID?.() ?? `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function importedBowRingSet(detailed: UnknownRecord) {
  const suffixForSlot = (slot: string) => numericValue(asRecord(asRecord(detailed[slot])?.exVo)?.suffix)
  const bowSuffix = suffixForSlot("21")
  const ringSuffix = suffixForSlot("9")
  if (bowSuffix === undefined || ringSuffix === undefined) return undefined
  if (bowSuffix !== ringSuffix) return "None"
  return officialProfileMap.bowRingSets[String(bowSuffix)]?.bowRingSet
}

function importedSetTiers(
  pieces: OfficialGearPiece[],
  slots: Set<GearSlot>,
  setForSuffix: (suffix: string) => string | undefined,
) {
  const pieceCounts = new Map<string, number>()
  for (const piece of pieces) {
    if (!slots.has(piece.slot)) continue
    const suffix = numericValue(piece.exVo.suffix)
    const setName = suffix === undefined ? undefined : setForSuffix(String(suffix))
    if (setName) pieceCounts.set(setName, (pieceCounts.get(setName) ?? 0) + 1)
  }
  return Object.fromEntries(
    [...pieceCounts].flatMap(([setName, count]) => {
      if (count >= 4) return [[setName, 4]]
      if (count >= 2) return [[setName, 2]]
      return []
    }),
  )
}

function weaponFromImportedAffixes(rows: Array<OfficialAffixRow | undefined>, selectedWeapons: [WeaponId, WeaponId]) {
  const keys = new Set(rows.map(row => row && officialAffixMap[row.statId]))
  if (keys.has("ribbonAndDrumDmgBoost")) return "museflowWaistDrum" as const
  if (keys.has("hengBladeDmgBoost")) return "snowparting" as const
  if (keys.has("moBladeDmgBoost")) return "phalanxbane" as const
  if (keys.has("umbrellaDmgBoost")) return "everspring" as const
  if (keys.has("gauntletDmgBoost")) return "heavenwill" as const
  if (keys.has("ropeDartDmgBoost"))
    return selectedWeapons.find(weapon => weapon === "unfettered" || weapon === "skygrasp")
  return undefined
}

function canonicalPathDefinition(importedWeapons: [WeaponId, WeaponId]) {
  return Object.values(pathDefinitions).find(
    definition => definition.lockedWeapons && sameWeaponPair(definition.lockedWeapons, importedWeapons),
  )
}

/** The export payload this module produces, ready for `mergeImportedBuildState`. */
export type OfficialGearExportValue = {
  format: typeof buildExportFormat
  version: 7
  gearItems: GearItem[]
  builds: Array<{
    id: string
    name: string
    martialArts: WeaponId[]
    equipped: Partial<Record<GearSlot, string>>
    setup: BuildSetup
  }>
}

export type OfficialGearImport = {
  exportValue: OfficialGearExportValue
  roleName: string
  gearCount: number
  weapons: [WeaponId, WeaponId]
  warnings: string[]
}

export function parseOfficialGearExport(value: unknown, weapons: [WeaponId, WeaponId]): OfficialGearImport {
  const outer = asRecord(value)
  const role = asRecord(outer?.roleInfo) ?? asRecord(outer?.data) ?? outer
  if (!role || (outer?.source !== undefined && outer.source !== "wwm-dashboard"))
    throw new Error("This is not a recognized official dashboard export.")
  const validated = validateUnknown(officialGearRoleSchema, role)
  if (!validated.success) throw new Error("The pasted data does not contain wearEquipsDetailed gear data.")
  const detailed = asRecord(role.wearEquipsDetailed)
  if (!detailed) throw new Error("The pasted data does not contain wearEquipsDetailed gear data.")
  return parseGearRole(role, detailed, weapons, "dashboard")
}

export function parseUidGearLoadout(loadout: UidLoadout, weapons: [WeaponId, WeaponId]): OfficialGearImport {
  const { mainMartialArt, secondaryMartialArt, innerWaySlots } = loadout.combatPlan
  const detailed = Object.fromEntries(
    loadout.gear.map(({ slot, itemId, baseAttributes, affixes, suffixId }) => [
      slot,
      {
        itemId,
        exVo: {
          baseAttrs: baseAttributes,
          baseAffixes: affixes.map(({ affixId, value }) => [affixId, value]),
          suffix: suffixId,
        },
      },
    ]),
  )
  const indexedInnerWays = asRecord(innerWaySlots)
  const passiveSlots = defaultBuildSetup.innerWays.map((_, index) =>
    Array.isArray(innerWaySlots) ? innerWaySlots[index] : indexedInnerWays?.[String(index + 1)],
  )
  return parseGearRole(
    {
      roleName: loadout.playerName?.trim() || `UID ${loadout.uid}`,
      kongfuMain: mainMartialArt,
      kongfuSub: secondaryMartialArt,
      passiveSlots,
    },
    detailed,
    weapons,
    "uid",
  )
}

function parseGearRole(
  role: UnknownRecord,
  detailed: UnknownRecord,
  weapons: [WeaponId, WeaponId],
  source: "dashboard" | "uid",
): OfficialGearImport {
  const byUid = source === "uid"
  const warnings: string[] = []
  const rawPieces: OfficialGearPiece[] = []
  for (const [officialSlot, rawDetail] of Object.entries(detailed)) {
    const slot = officialSlotMap[officialSlot]
    if (!slot) continue
    const detail = asRecord(rawDetail)
    const exVo = asRecord(detail?.exVo)
    const rows = Array.isArray(exVo?.baseAffixes) ? exVo.baseAffixes.map(parseAffixRow) : []
    if (!detail || !exVo) {
      warnings.push(`${gearData.slots[slot]} was skipped because its gear details are missing.`)
      continue
    }
    rawPieces.push({ slot, detail, exVo, rows })
  }
  if (!byUid && !rawPieces.length)
    warnings.push("No supported equipped gear was found; only the supported setup was imported.")

  const martialArtIds = [role.kongfuMain, role.kongfuSub].map(value =>
    typeof value === "number" || typeof value === "string" ? String(value) : "",
  )
  const mappedMartialArts = martialArtIds.map(id => officialProfileMap.martialArts[id])
  const unsupportedMartialArt = mappedMartialArts.find(entry => entry && !entry.weapon)
  if (unsupportedMartialArt)
    warnings.push(
      `${unsupportedMartialArt.name} is not supported; weapon selection was inferred from gear or kept from the current setup.`,
    )
  const mappedWeaponPair =
    mappedMartialArts.length === 2 && mappedMartialArts.every(entry => entry?.weapon)
      ? (mappedMartialArts.map(entry => entry.weapon) as [WeaponId, WeaponId])
      : undefined
  const weaponAffixHints = [
    weaponFromImportedAffixes(rawPieces.find(piece => piece.slot === "leftWeapon")?.rows ?? [], weapons),
    weaponFromImportedAffixes(rawPieces.find(piece => piece.slot === "rightWeapon")?.rows ?? [], weapons),
  ]
  const importedWeaponHints =
    mappedWeaponPair ??
    (byUid ? mappedMartialArts.map((entry, index) => entry?.weapon ?? weaponAffixHints[index]) : weaponAffixHints)
  if (byUid && !mappedWeaponPair)
    warnings.push("The loadout did not identify both martial arts. Review the inferred weapon selection.")
  const remainingSelectedWeapons = [...weapons]
  for (const hint of importedWeaponHints) {
    if (!hint) continue
    const selectedIndex = remainingSelectedWeapons.indexOf(hint)
    if (selectedIndex >= 0) remainingSelectedWeapons.splice(selectedIndex, 1)
  }
  const importedWeapons = importedWeaponHints.map(
    (hint, index) => hint ?? remainingSelectedWeapons.shift() ?? weapons[index],
  ) as [WeaponId, WeaponId]
  const categorizedPath = mappedWeaponPair ? canonicalPathDefinition(mappedWeaponPair) : undefined
  const categorizedPathWeapons = categorizedPath?.lockedWeapons
  const selectedPathWeapons = sameWeaponPair(importedWeapons, weapons) ? weapons : undefined
  const buildWeapons: [WeaponId, WeaponId] = [...(categorizedPathWeapons ?? selectedPathWeapons ?? importedWeapons)]
  const assignedWeaponSlots = new Set<GearSlot>()
  const parsedPieces = rawPieces.map(piece => {
    const { definitionId } = gearDefinitionForSlot(piece.slot, importedWeapons)
    const definition = gearData.gear[definitionId]
    let equippedSlot = piece.slot
    if (definition?.weapon) {
      const importedWeapon = importedWeapons[piece.slot === "leftWeapon" ? 0 : 1]
      const matchingIndex = buildWeapons.findIndex((weapon, index) => {
        const candidateSlot = index === 0 ? "leftWeapon" : "rightWeapon"
        return weapon === importedWeapon && !assignedWeaponSlots.has(candidateSlot)
      })
      if (matchingIndex >= 0) equippedSlot = matchingIndex === 0 ? "leftWeapon" : "rightWeapon"
      assignedWeaponSlots.add(equippedSlot)
    }
    return {
      ...piece,
      equippedSlot,
      definitionId,
      signature: matchingBaseSignature(baseAttributes(piece.exVo.baseAttrs), definitionId),
    }
  })

  const commonLevel =
    parsedPieces.map(piece => piece.signature?.level).find((level): level is GearLevel => isGearLevel(level)) ??
    (isGearLevel(Number(role.level)) ? (Number(role.level) as GearLevel) : 96)
  const parsedGearItems = parsedPieces.map((piece): GearItem | undefined => {
    const definition = gearData.gear[piece.definitionId]
    if (!definition) {
      warnings.push(`${gearData.slots[piece.slot]} was skipped because its gear type is unsupported.`)
      return undefined
    }
    const level = (namedScalar(piece.exVo, /^(?:gear)?(?:tier|level)$/i) ??
      namedScalar(piece.detail, /^(?:gear)?(?:tier|level)$/i)) as GearLevel | undefined
    if (level !== undefined && !isGearLevel(level)) {
      warnings.push(`${gearData.slots[piece.slot]} was skipped because gear level ${level} is unsupported.`)
      return undefined
    }
    if (byUid && !piece.signature) {
      warnings.push(
        `${gearData.slots[piece.slot]} (item ${piece.detail.itemId}) was skipped because its gear tier and rarity could not be identified.`,
      )
      return undefined
    }
    const resolvedLevel = isGearLevel(level) ? level : (piece.signature?.level ?? commonLevel)
    const rarity = explicitRarity(piece.exVo, piece.detail) ?? piece.signature?.rarity
    const resolvedRarity = rarity ?? "Gold"
    const mappedRows = piece.rows.map(row => ({ row, key: row ? officialAffixMap[row.statId] : undefined }))
    const relayedAffixKeys = new Set([
      ...(definition.baseAffixes[`${resolvedLevel}Relayed`] ?? []),
      ...(definition.additionalAffixes[`${resolvedLevel}Relayed`] ?? []),
    ])
    const relayed =
      isRelayed(piece.exVo, piece.detail) ||
      mappedRows.some(({ key }) => typeof key === "string" && relayedAffixKeys.has(key))

    const allowedAttunements = attunementsForGearDefinition(definition)
    const attunementEntry =
      mappedRows.length > 1 && allowedAttunements.includes(mappedRows.at(-1)?.key ?? "") ? mappedRows.at(-1) : undefined
    const affixRows = attunementEntry ? mappedRows.slice(0, -1) : mappedRows
    const baseEntry = affixRows[0]
    const allowedBaseAffixes = affixOptionsForGearDefinition(definition, "baseAffixes", resolvedLevel, relayed)
    if (!baseEntry?.row || !baseEntry.key || !allowedBaseAffixes.includes(baseEntry.key) || baseEntry.row.value < 0) {
      warnings.push(
        `${gearData.slots[piece.slot]} was skipped because its base affix is missing, invalid, or unsupported (ID ${baseEntry?.row?.statId ?? "unknown"}).`,
      )
      return undefined
    }
    if (!rarity) warnings.push(`${gearData.slots[piece.slot]} rarity was not exposed; Gold was used.`)
    const baseAffix = {
      key: baseEntry.key,
      value: byUid ? baseEntry.row.value : normalizedStoredValue(baseEntry.key, baseEntry.row.value, gearData.affixes),
    }
    const allowedAdditionalAffixes = affixOptionsForGearDefinition(
      definition,
      "additionalAffixes",
      resolvedLevel,
      relayed,
    )
    const additionalKeys: string[] = []
    const additionalAffixes = affixRows.slice(1).flatMap(({ row, key }) => {
      if (!row || row.value < 0 || !key || !allowedAdditionalAffixes.includes(key)) {
        warnings.push(
          `${gearData.slots[piece.slot]} skipped unsupported affix ID ${row?.statId ?? "unknown"}${key ? ` (${key})` : ""}.`,
        )
        return []
      }
      if (additionalKeys.length >= 4 || !legalAdditionalAffixes([...additionalKeys, key])) {
        warnings.push(`${gearData.slots[piece.slot]} skipped conflicting or excess additional affix ID ${row.statId}.`)
        return []
      }
      additionalKeys.push(key)
      return [{ key, value: byUid ? row.value : normalizedStoredValue(key, row.value, gearData.affixes) }]
    })
    if (attunementEntry?.row && attunementEntry.row.value < 0)
      warnings.push(`${gearData.slots[piece.slot]} skipped an invalid attunement value.`)
    const attunement =
      attunementEntry?.row && attunementEntry.row.value >= 0
        ? {
            key: attunementEntry.key as string,
            value: byUid
              ? attunementEntry.row.value
              : normalizedStoredValue(attunementEntry.key as string, attunementEntry.row.value, attunementData),
          }
        : undefined

    return {
      id: createId(`official-${piece.slot}`),
      ...(definition.weapon ? {} : { slot: piece.slot }),
      definitionId: piece.definitionId,
      level: resolvedLevel,
      rarity: resolvedRarity,
      ...(relayed ? { relayed: true } : {}),
      baseAffix,
      additionalAffixes,
      ...(attunement ? { attunement } : {}),
    }
  })

  const roleName =
    typeof role.roleName === "string" && role.roleName.trim() ? role.roleName.trim() : "Official Dashboard"
  const passiveSlotIds = Array.isArray(role.passiveSlots)
    ? role.passiveSlots.map(value => (typeof value === "number" || typeof value === "string" ? String(value) : ""))
    : []
  const importedInnerWays = passiveSlotIds.map(id => {
    if (id === "0") return { innerWay: "", tier: "T6" }
    const innerWay = officialProfileMap.innerWays[id]?.innerWay
    return innerWay && isKnownInnerWay(innerWay) ? { innerWay, tier: "T6" } : { innerWay: "", tier: "T6" }
  })
  const completeInnerWays =
    importedInnerWays.length === defaultBuildSetup.innerWays.length ? importedInnerWays : undefined
  const importedWeaponSets = importedSetTiers(
    rawPieces,
    weaponSetSlots,
    suffix => officialProfileMap.weaponSets[suffix]?.weaponSet,
  )
  const importedArmorSets = importedSetTiers(
    rawPieces,
    armorSetSlots,
    suffix => officialProfileMap.armorSets[suffix]?.armorSet,
  )
  const bowRingSet = importedBowRingSet(detailed)
  if (byUid && !parsedGearItems.some(Boolean))
    warnings.push("No supported equipped gear could be imported from this UID.")
  const setup = normalizeBuildSetup({
    ...defaultBuildSetup,
    innerWays:
      completeInnerWays ??
      (byUid ? defaultBuildSetup.innerWays.map(() => ({ innerWay: "", tier: "T6" })) : defaultBuildSetup.innerWays),
    weaponSets: byUid || Object.keys(importedWeaponSets).length ? importedWeaponSets : defaultBuildSetup.weaponSets,
    armorSets: byUid || Object.keys(importedArmorSets).length ? importedArmorSets : defaultBuildSetup.armorSets,
    bowRingSet: bowRingSet ?? (byUid ? "None" : defaultBuildSetup.bowRingSet),
    ...(categorizedPath?.arsenal ? { arsenal: categorizedPath.arsenal } : {}),
  })
  const buildId = createId("official-build")
  const gearItems = parsedGearItems.filter((item): item is GearItem => item !== undefined)
  const equipped = Object.fromEntries(
    parsedPieces.flatMap((piece, index) => {
      const item = parsedGearItems[index]
      return item ? [[piece.equippedSlot, item.id]] : []
    }),
  )
  return {
    roleName,
    gearCount: gearItems.length,
    weapons: buildWeapons,
    warnings,
    exportValue: {
      format: buildExportFormat,
      version: 7,
      gearItems,
      builds: [{ id: buildId, name: `${roleName} Import`, martialArts: [...buildWeapons], equipped, setup }],
    },
  }
}
