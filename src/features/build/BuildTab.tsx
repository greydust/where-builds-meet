import arsenalDefinitions from "@gamedata/arsenal.json"
import bowRingSetDefinitions from "@gamedata/bow-ring-set.json"
import { IconCopy, IconEdit, IconPlus, IconPointFilled, IconShare, IconX } from "@tabler/icons-react"
import { nanoid } from "nanoid"
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"

import { buildShareLink } from "@/application/buildShare"
import type { PathId } from "@/application/contracts"
import { formatThroughput, formatThroughputDelta, throughputDeltaClass } from "@/application/formatting"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { breakthroughProfile } from "@/application/gameData/setup"
import { cancelGearOptimization, startGearOptimization } from "@/application/gearOptimization"
import type { MeasurementContext } from "@/calculations/rotationCalculationBundle"
import type { RotationRecord } from "@/calculations/rotationTimeline"
import { isKnownInnerWay } from "@/data/innerWayDefinitions"
import { InnerWayOptions } from "@/features/character/InnerWayOptions"
import { ExportSelection, TransferSelectionDialog } from "@/features/transfer/ExportSelection"
import { transferItemGroup } from "@/features/transfer/transferItemGroup"
import {
  defaultBuildSetup,
  duplicateBuildState,
  duplicateGearItem,
  limitGearName,
  armorSetDefinitions,
  attunementData,
  attunementsForGearDefinition,
  availableSetEntriesForTags,
  affixOptionsForGearDefinition,
  defaultBuildPresets,
  buildEntryAvailableForMartialArts,
  buildEntryMartialArts,
  exportBuildState,
  exportSharedBuild,
  gearData,
  gearDefinitionForSlot,
  gearItemSupportsSlot,
  gearSlots,
  isGearItemCompatible,
  mergeImportedBuildState,
  normalizeBuildSetup,
  resolveBuildInventory,
  resolveBuildSetup,
  selectSetTier,
  summarizeGearAffixes,
  weaponSetDefinitions,
  type BuildSetup,
  type BuildState,
  type GearAffixSummary,
  type BuildEntry,
  type GearInventory,
  type GearItem,
  type GearLevel,
  type GearSlot,
} from "@/gear"
import { dataText, gameText, getLocale, t } from "@/i18n"
import { publishNotice, dismissNotice } from "@/notices"
import { createOfficialGearBookmarklet } from "@/officialGearBookmarklet"
import type { OfficialGearImport } from "@/officialGearImport"
import { reorderVisible } from "@/reorder"
import { ReorderList, ReorderRow } from "@/ReorderList"
import { useGearOptimizationStore } from "@/stores/gearOptimizationStore"
import { useGearStore } from "@/stores/gearStore"
import { useSettingsStore } from "@/stores/settingsStore"
import type { WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { ButtonGroup, ButtonGroupOption } from "@/ui/ButtonGroup"
import { Checkbox } from "@/ui/Checkbox"
import { Dialog } from "@/ui/Dialog"
import { Panel, PanelHeading } from "@/ui/Panel"
import { Tooltip } from "@/ui/Tooltip"

import { AvailableGearCard, EquippedGearCard } from "./GearCard"
import { GearDelta } from "./GearDelta"
import {
  GearEditor,
  capAndFilterGearDraft,
  createGearId,
  itemToDraft,
  newDraft,
  normalizeDraftValue,
  savedValueToDraft,
  type GearDraft,
} from "./GearEditor"
import { GearOptimizationDialog } from "./GearOptimizationDialog"
import { GearSuggestions } from "./GearSuggestions"
import { officialImportPaths } from "./officialImportReview"
import { BuildSuggestionSummary, suggestionAlternatives, type PresentedItemSuggestion } from "./OptimizationSuggestion"
import { UidImport } from "./UidImport"
import { useBuildSuggestions } from "./useBuildSuggestions"
import { useBuildThroughputs } from "./useBuildThroughputs"
import { useGearComparison } from "./useGearComparison"

import importStyles from "./officialImport.module.css"
import styles from "./optimization.module.css"

function gearSlotLabel(slot: GearSlot) {
  return dataText(`system.gearSlot.${slot}`, gearData.slots[slot])
}

function buildEntryDisplayName(entry: Pick<BuildEntry, "name" | "isDefault">) {
  return (entry.isDefault ? gameText(entry.name) : entry.name) || t("ui.app.unnamedBuild")
}

function createBuildId() {
  return `build-${nanoid()}`
}

type BuildTabProps = {
  pathId: PathId
  /** The builds this path may see, already filtered by the store's rule. */
  builds: BuildEntry[]
  /** The gear this path may see, which is what the editor and the gear panel both resolve. */
  visibleItems: GearItem[]
  weapons: [WeaponId, WeaponId]
  martialArtTags: string[]
  pathTag?: string
  graduatedBuildIds: string[]
  onActiveBuildChange: (id: string) => void
  onSelectBuildWeapons: (weapons: [WeaponId, WeaponId], rotationId?: string, targetPathId?: PathId) => boolean
  /** The sheet and environment a build is measured against, and the rotation it runs. */
  measurement: MeasurementContext
  activeRotation?: RotationRecord
  activeRotationName?: string
}

type BuildManagementProps = {
  pathId: PathId
  weapons: [WeaponId, WeaponId]
  martialArtTags: string[]
  pathTag?: string
  inventory: GearInventory
  setup: BuildSetup
  usageCounts: ReadonlyMap<string, number>
  locked: boolean
  inventoryLocked?: boolean
  onInventoryChange: Dispatch<SetStateAction<GearInventory>>
  onSetupChange: (setup: BuildSetup) => void
  /** The build on screen, which a candidate item is measured against the equipped item of. */
  build: BuildEntry | undefined
  /** The sheet and environment the candidates are measured in, and the rotation they run. */
  measurement: MeasurementContext
  activeRotation?: RotationRecord
  suggestions: ReadonlyMap<string, PresentedItemSuggestion>
}

const noGearOptions: string[] = []

/** The shared empty set, so clearing visibility is a state change rather than a new identity. */
const emptySet: ReadonlySet<string> = new Set()

/** Import previews have no requested suggestions. */
const emptySuggestions: ReadonlyMap<string, PresentedItemSuggestion> = new Map()

const attunementOptionCache = new Map<string, string[]>()
function cachedAttunementOptions(
  definitionId: string,
  pathTag: string | undefined,
  martialArtTags: string[],
): string[] {
  const cacheKey = `${definitionId}|${pathTag ?? ""}|${martialArtTags.join(",")}`
  const cached = attunementOptionCache.get(cacheKey)
  if (cached) return cached
  const definition = gearData.gear[definitionId]
  const options = (definition ? attunementsForGearDefinition(definition) : noGearOptions).filter(key => {
    const tags = attunementData[key]?.tags ?? []
    if (tags.includes("Weapon")) return true
    return (!pathTag || tags.includes(pathTag)) && martialArtTags.some(tag => tags.includes(tag))
  })
  attunementOptionCache.set(cacheKey, options)
  return options
}

export default function BuildTab({
  pathId,
  builds,
  visibleItems,
  weapons,
  martialArtTags,
  pathTag,
  graduatedBuildIds,
  onActiveBuildChange,
  onSelectBuildWeapons,
  measurement,
  activeRotation,
  activeRotationName,
}: BuildTabProps) {
  // The build list and the shared gear inventory are one stored record, held by `gearStore`
  // rather than handed in: this component is where they are created, renamed, duplicated,
  // deleted and equipped, so it is also where they are stored.
  const gearTier = breakthroughProfile(measurement.environment.settings).gearTier
  const buildState = useGearStore(state => state.buildState)
  const updateBuildState = useGearStore(state => state.updateBuildState)
  const optimization = useGearOptimizationStore(state => state.run)
  const [importPreview, setImportPreview] = useState<BuildState>()
  const [editingBuildId, setEditingBuildId] = useState(buildState.activeBuildId)
  const [editingName, setEditingName] = useState(false)
  const [officialImportText, setOfficialImportText] = useState("")
  const [officialPreview, setOfficialPreview] = useState<OfficialGearImport>()
  const [activateOfficialImport, setActivateOfficialImport] = useState(false)
  const [previewSource, setPreviewSource] = useState<"dashboard" | "uid" | "verifiedUid">("dashboard")
  const uidPreview = previewSource !== "dashboard"
  const devMode = useSettingsStore(state => state.devMode)
  const [officialTargetPath, setOfficialTargetPath] = useState<PathId | "">("")
  const officialPaths = officialPreview ? officialImportPaths(officialPreview.weapons, devMode) : []
  const reviewedOfficialExport =
    officialPreview && officialTargetPath && officialPaths.includes(officialTargetPath)
      ? officialPreview.exportValue
      : undefined
  const officialInventory = useMemo<GearInventory>(
    () => ({
      items: reviewedOfficialExport?.gearItems ?? [],
      equipped: reviewedOfficialExport?.builds[0].equipped ?? {},
    }),
    [reviewedOfficialExport],
  )
  const officialMartialArtTags = useMemo(
    () => officialPreview?.weapons.map(weapon => martialArtDefinitions[weapon].tag) ?? [],
    [officialPreview],
  )
  const [optimizationDialogOpen, setOptimizationDialogOpen] = useState(false)
  const officialImportDialogRef = useRef<HTMLDialogElement>(null)
  const officialBookmarkletRef = useRef<HTMLAnchorElement>(null)
  const buildNameInputRef = useRef<HTMLInputElement>(null)
  const buildImportInputRef = useRef<HTMLInputElement>(null)
  const officialGearBookmarklet = createOfficialGearBookmarklet({
    noGearData: t("ui.buildTab.bookmarkletNoGearData"),
    copyPrompt: t("ui.buildTab.bookmarkletCopyPrompt"),
    copySuccess: t("ui.buildTab.bookmarkletCopySuccess"),
    notLoggedIn: t("ui.buildTab.bookmarkletNotLoggedIn"),
    unreadableData: t("ui.buildTab.bookmarkletUnreadableData"),
    dashboardUnreachable: t("ui.buildTab.bookmarkletDashboardUnreachable"),
  })
  useEffect(() => {
    if (editingName) buildNameInputRef.current?.focus()
  }, [editingName])
  useEffect(() => {
    // React sanitizes javascript: href props; this trusted, generated bookmarklet must be assigned to the DOM.
    officialBookmarkletRef.current?.setAttribute("href", officialGearBookmarklet)
  }, [officialGearBookmarklet])
  // `builds` is already the list this path may see, filtered by the store's rule. Only the
  // order is decided here, because a shipped preset belongs at the end of the list rather than
  // wherever the records happen to be stored.
  const listedEntries = useMemo(
    () => [...builds].sort((left, right) => Number(left.isDefault === true) - Number(right.isDefault === true)),
    [builds],
  )
  const storedEditingEntry = listedEntries.find(entry => entry.id === editingBuildId) ?? listedEntries[0]
  const optimizingViewed = optimization?.input.build.id === storedEditingEntry?.id && optimization !== undefined
  const editingEntry = useMemo(
    () =>
      optimizingViewed && optimization.progress
        ? { ...storedEditingEntry!, equipped: optimization.progress.equipped }
        : storedEditingEntry,
    [optimizingViewed, optimization, storedEditingEntry],
  )
  const activeEntry = listedEntries.find(entry => entry.id === buildState.activeBuildId)
  if (editingEntry && editingEntry.id !== editingBuildId) setEditingBuildId(editingEntry.id)
  function addBuild() {
    const id = createBuildId()
    const path = typedPathDefinitions[pathId]
    const graduate = defaultBuildPresets.find(preset => preset.id === path.graduated[0])
    const graduateSetup = normalizeBuildSetup(graduate?.setup)
    const setup = normalizeBuildSetup({
      ...defaultBuildSetup,
      innerWays: graduateSetup.innerWays,
      weaponSets: graduateSetup.weaponSets,
      bowRingSet: graduateSetup.bowRingSet,
      arsenal: path.arsenal ?? defaultBuildSetup.arsenal,
    })
    updateBuildState(pathId, current => ({
      ...current,
      entries: [
        ...current.entries,
        { id, name: t("ui.buildTab.newBuild"), martialArts: [...weapons], equipped: {}, setup },
      ],
    }))
    setEditingBuildId(id)
    setEditingName(true)
  }
  // The build on screen, and the active one it is weighed against. When they are the same build
  // both targets measure the same bundle, so the store answers the second from the first.
  // Measured before the empty-build return below, because a hook cannot sit behind one.
  const buildTargets = useMemo(
    () => [
      { key: "viewed", build: storedEditingEntry },
      { key: "active", build: activeEntry },
    ],
    [storedEditingEntry, activeEntry],
  )
  const throughputs = useBuildThroughputs({
    targets: buildTargets,
    gearItems: visibleItems,
    context: measurement,
    rotation: activeRotation,
  })
  const editedThroughput = throughputs.viewed
  const activeThroughput = throughputs.active

  const suggestionRun = useBuildSuggestions(
    optimization ? undefined : storedEditingEntry,
    visibleItems,
    measurement,
    activeRotation,
  )
  const suggestions = useMemo(() => {
    const result = suggestionRun.result
    if (!result) return new Map<string, PresentedItemSuggestion>()
    const alternatives = suggestionAlternatives(result)
    return new Map(
      result.items.map(item => [
        item.itemId,
        {
          ...item,
          targets: result.targets,
          alternatives,
          step: result.order ? result.order.indexOf(item.alternativeFor ?? item.itemId) + 1 : undefined,
          comparisonOptions: item.retuneAlternative ? [...item.options, ...item.retuneAlternative.options] : undefined,
        },
      ]),
    )
  }, [suggestionRun.result])

  const { result: suggestionResult, error: suggestionError } = suggestionRun
  useEffect(() => {
    if (suggestionResult || suggestionError) {
      publishNotice({
        id: "build-suggestions",
        error: Boolean(suggestionError),
        message: () => {
          if (suggestionError) return t("ui.buildTab.suggestionFailed")
          return suggestionResult ? (
            <BuildSuggestionSummary result={suggestionResult} />
          ) : (
            t("ui.buildTab.suggestionNoPreset")
          )
        },
      })
    }
    return () => dismissNotice("build-suggestions")
  }, [suggestionResult, suggestionError])

  if (!editingEntry)
    return (
      <Panel className="build-manager-panel">
        <div className="build-manager-layout">
          <aside className="build-list">
            <div className="build-list-heading">
              <span>{t("ui.buildTab.builds")}</span>
              <Button variant="secondary" size="small" type="button" onClick={addBuild}>
                {t("ui.buildTab.newBuild")}
              </Button>
            </div>
            <p className="array-editor-empty">{t("ui.buildTab.noBuildsMatchTheSelectedMartialArts")}</p>
          </aside>
        </div>
      </Panel>
    )
  const isActiveBuild = editingEntry.id === buildState.activeBuildId
  const comparison =
    !optimizingViewed && !isActiveBuild && editedThroughput && activeThroughput
      ? { delta: editedThroughput.dps - activeThroughput.dps, reading: editedThroughput }
      : undefined
  const inventory = resolveBuildInventory(editingEntry, visibleItems, weapons, gearTier)
  const setup = resolveBuildSetup(editingEntry)
  const usageCounts = new Map<string, number>()
  for (const entry of buildState.entries) {
    if (entry.isDefault) continue
    for (const itemId of new Set(Object.values(entry.equipped ?? {}))) {
      if (itemId) usageCounts.set(itemId, (usageCounts.get(itemId) ?? 0) + 1)
    }
  }

  function updateInventory(update: SetStateAction<GearInventory>) {
    if (editingEntry.isDefault || optimization) return
    updateBuildState(pathId, current => {
      const currentEntry = current.entries.find(entry => entry.id === editingEntry.id)
      if (!currentEntry || currentEntry.isDefault) return current
      const currentInventory = { items: current.gearItems, equipped: currentEntry.equipped ?? {} }
      const nextInventory = typeof update === "function" ? update(currentInventory) : update
      const availableItems = new Map(nextInventory.items.map(item => [item.id, item]))
      return {
        ...current,
        gearItems: nextInventory.items,
        entries: current.entries.map(entry => {
          if (entry.isDefault) return entry
          const candidateEquipped = entry.id === editingEntry.id ? nextInventory.equipped : (entry.equipped ?? {})
          const equipped = Object.fromEntries(
            gearSlots.flatMap(slot => {
              const itemId = candidateEquipped[slot]
              const item = itemId ? availableItems.get(itemId) : undefined
              return item && gearItemSupportsSlot(item, slot) ? [[slot, itemId]] : []
            }),
          ) as Partial<Record<GearSlot, string>>
          const previous = entry.equipped ?? {}
          if (
            Object.keys(previous).length === Object.keys(equipped).length &&
            gearSlots.every(slot => previous[slot] === equipped[slot])
          )
            return entry
          return { ...entry, equipped }
        }),
      }
    })
  }

  function renameBuild(name: string) {
    if (optimizingViewed) return
    updateBuildState(pathId, current => ({
      ...current,
      entries: current.entries.map(entry =>
        entry.id === editingEntry.id && !entry.isDefault ? { ...entry, name } : entry,
      ),
    }))
  }

  function activateBuild() {
    onActiveBuildChange(editingEntry.id)
  }

  function duplicateBuild() {
    const id = createBuildId()
    const name = t("ui.buildTab.copyOfNamedBuild", { name: buildEntryDisplayName(editingEntry) })
    updateBuildState(pathId, current => duplicateBuildState(current, editingEntry.id, { id, name }, gearTier))
    setEditingBuildId(id)
    setEditingName(false)
  }

  function updateSetup(nextSetup: BuildSetup) {
    if (editingEntry.isDefault || optimizingViewed) return
    updateBuildState(pathId, current => ({
      ...current,
      entries: current.entries.map(entry =>
        entry.id === editingEntry.id ? { ...entry, setup: normalizeBuildSetup(nextSetup) } : entry,
      ),
    }))
  }

  function removeBuild(id: string) {
    const entry = buildState.entries.find(candidate => candidate.id === id)
    if (
      !entry ||
      optimization?.input.build.id === id ||
      entry.isDefault ||
      !window.confirm(t("ui.buildTab.deleteNamedBuildConfirmation", { name: buildEntryDisplayName(entry) }))
    )
      return
    const remaining = listedEntries.filter(candidate => candidate.id !== id)
    const fallback = remaining.find(candidate => candidate.isDefault) ?? remaining[0]
    updateBuildState(pathId, current => ({
      ...current,
      entries: current.entries.filter(candidate => candidate.id !== id),
    }))
    if (buildState.activeBuildId === id && fallback) onActiveBuildChange(fallback.id)
    if (editingBuildId === id) setEditingBuildId(fallback?.id ?? "")
  }

  function exportBuilds(ids: Set<string>) {
    const blob = new Blob(
      [exportBuildState({ ...buildState, entries: buildState.entries.filter(entry => ids.has(entry.id)) })],
      { type: "application/json" },
    )
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `where-builds-meet-builds-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  function shareBuild() {
    const copy = (link: string) => {
      const promptCopy = () => window.prompt(t("ui.buildTab.shareLinkPrompt"), link)
      if (!navigator.clipboard?.writeText) {
        promptCopy()
        return
      }
      void navigator.clipboard
        .writeText(link)
        .then(() => publishNotice({ id: "build-share", message: t("ui.buildTab.shareLinkCopied") }), promptCopy)
    }
    void buildShareLink(exportSharedBuild(editingEntry, inventory, buildEntryDisplayName(editingEntry))).then(
      copy,
      () => publishNotice({ id: "build-share", error: true, message: t("ui.buildTab.shareLinkError") }),
    )
  }

  async function importBuilds(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ""
    if (!file) return
    dismissNotice("build-import")
    try {
      const result = mergeImportedBuildState(
        { entries: [], gearItems: [], activeBuildId: "" },
        JSON.parse(await file.text()) as unknown,
      )
      setImportPreview(result.state)
    } catch (error) {
      publishNotice({
        id: "build-import",
        error: true,
        message: error instanceof Error ? error.message : t("ui.notices.buildImportError"),
      })
    }
  }

  function confirmBuildImport(ids: Set<string>) {
    if (!importPreview) return
    const payload = exportBuildState({
      ...importPreview,
      entries: importPreview.entries.filter(entry => ids.has(entry.id)),
    })
    const result = mergeImportedBuildState(useGearStore.getState().buildState, JSON.parse(payload) as unknown)
    updateBuildState(pathId, () => result.state)
    if (result.importedBuildIds[0]) {
      setEditingBuildId(result.importedBuildIds[0])
      setEditingName(false)
    }
  }

  function openOfficialImport() {
    setOfficialImportText("")
    setOfficialPreview(undefined)
    setActivateOfficialImport(false)
    dismissNotice("official-import")
    officialImportDialogRef.current?.showModal()
  }

  function reviewLoadout(loadout: OfficialGearImport, source: typeof previewSource) {
    const paths = officialImportPaths(loadout.weapons, devMode)
    setOfficialTargetPath(paths[0] ?? "")
    setActivateOfficialImport(false)
    setPreviewSource(source)
    setOfficialPreview(loadout)
  }

  async function importFromOfficial() {
    dismissNotice("official-import")
    try {
      const { parseOfficialGearExport } = await import("@/officialGearImport")
      const official = parseOfficialGearExport(JSON.parse(officialImportText), weapons)
      officialImportDialogRef.current?.close()
      reviewLoadout(official, "dashboard")
    } catch (error) {
      publishNotice({
        id: "official-import",
        error: true,
        message: error instanceof Error ? error.message : t("ui.buildTab.dashboardImportError"),
      })
    }
  }

  function confirmOfficialImport() {
    if (
      !officialPreview ||
      !reviewedOfficialExport ||
      !officialTargetPath ||
      !officialPreview.exportValue.builds[0].name.trim()
    )
      return
    const official = officialPreview
    const saveFailed = uidPreview ? t("ui.uidImport.saveFailed") : t("ui.buildTab.dashboardImportError")
    try {
      const result = mergeImportedBuildState(
        useGearStore.getState().buildState,
        {
          ...reviewedOfficialExport,
          builds: reviewedOfficialExport.builds.map(build => ({ ...build, name: build.name.trim() })),
        },
        { reuseIdenticalGear: true },
      )
      if (result.importedGearCount + result.reusedGearCount !== official.gearCount || result.importedBuildCount !== 1)
        throw new Error(uidPreview ? t("ui.uidImport.saveFailed") : t("ui.buildTab.dashboardValidationError"))
      if (official.warnings.length) publishNotice({ id: "official-import", message: official.warnings.join("\n") })
      updateBuildState(officialTargetPath, () => result.state)
      if (activateOfficialImport) {
        onSelectBuildWeapons(official.weapons, undefined, officialTargetPath)
        useGearStore.getState().selectBuildForPath(result.importedBuildIds[0], officialTargetPath)
      }
      setEditingBuildId(result.importedBuildIds[0])
      setEditingName(false)
      setOfficialPreview(undefined)
    } catch (error) {
      publishNotice({
        id: "official-import",
        error: true,
        message: error instanceof Error ? error.message : saveFailed,
      })
    }
  }

  function selectBuild(entry: typeof editingEntry) {
    if (!buildEntryAvailableForMartialArts(entry, weapons)) {
      const entryMartialArts = buildEntryMartialArts(entry)
      if (entryMartialArts.length !== 2 || !onSelectBuildWeapons([entryMartialArts[0], entryMartialArts[1]])) return
    }
    setEditingBuildId(entry.id)
    setEditingName(false)
  }

  const exportLocale = getLocale()
  const exportItems = useMemo(() => {
    // Rebuild localized names when the selected language changes.
    void exportLocale
    return buildState.entries
      .filter(entry => !entry.isDefault)
      .map(entry =>
        Object.assign(
          {
            id: entry.id,
            name: buildEntryDisplayName(entry),
            detail: buildEntryMartialArts(entry)
              .map(weapon => gameText(martialArtDefinitions[weapon].name))
              .join(" / "),
          },
          transferItemGroup(buildEntryMartialArts(entry)),
        ),
      )
  }, [buildState.entries, exportLocale])

  const importItems = useMemo(() => {
    void exportLocale
    if (importPreview && !importPreview.entries.length && importPreview.gearItems.length) {
      return [
        {
          id: "inventory",
          name: t("ui.buildTab.importGear"),
          detail: `${importPreview.gearItems.length} ${t("ui.buildTab.gear")}`,
        },
      ]
    }
    return (importPreview?.entries ?? []).map(entry =>
      Object.assign(
        {
          id: entry.id,
          name: buildEntryDisplayName(entry),
          detail: buildEntryMartialArts(entry)
            .map(weapon => gameText(martialArtDefinitions[weapon].name))
            .join(" / "),
        },
        transferItemGroup(buildEntryMartialArts(entry)),
      ),
    )
  }, [importPreview, exportLocale])

  return (
    <Panel className="build-manager-panel">
      {importPreview && (
        <TransferSelectionDialog
          title={t("ui.buildTab.importBuildsAndGear")}
          items={importItems}
          confirmLabel={t("ui.app.import")}
          onConfirm={confirmBuildImport}
          onClose={() => setImportPreview(undefined)}
        />
      )}

      <div className="build-manager-layout">
        <aside className="build-list">
          <div className="build-list-heading">
            <span>{t("ui.buildTab.builds")}</span>
          </div>
          <div className="build-list-entries">
            <Button className="build-list-create" variant="secondary" size="small" type="button" onClick={addBuild}>
              <IconPlus size="1em" aria-hidden />
              <span>{t("ui.buildTab.newBuild")}</span>
            </Button>
            <ReorderList
              entries={listedEntries}
              onMove={(ids, from, to) =>
                updateBuildState(pathId, current => ({
                  ...current,
                  entries: reorderVisible(current.entries, ids, from, to),
                }))
              }
            >
              {listedEntries.map(entry => {
                const incompatible = !buildEntryAvailableForMartialArts(entry, weapons)
                return (
                  <ReorderRow
                    id={entry.id}
                    disabled={!!entry.isDefault}
                    label={buildEntryDisplayName(entry)}
                    className={`build-list-item ${entry.id === buildState.activeBuildId ? "active" : ""} ${entry.id === editingBuildId ? "editing" : ""} ${incompatible ? "incompatible" : ""}`}
                    key={entry.id}
                  >
                    {handle => (
                      <>
                        {handle}
                        <button
                          className="build-select-button"
                          type="button"
                          title={incompatible ? t("ui.buildTab.selectThisBuildAndSwitchToItsMartial") : undefined}
                          onClick={() => selectBuild(entry)}
                        >
                          <span>
                            <strong>
                              {entry.id === buildState.activeBuildId && (
                                <i className="active-build-icon" title={t("ui.buildTab.activeBuild")}>
                                  <IconPointFilled size="1em" aria-hidden />
                                </i>
                              )}
                              {optimization?.input.build.id === entry.id ? (
                                <span className={styles.progress}>
                                  <progress
                                    aria-label={t("ui.buildTab.optimizationProgress", {
                                      name: buildEntryDisplayName(entry),
                                    })}
                                    max={optimization.progress?.total ?? 1}
                                    value={
                                      optimization.progress?.phase === "preparing"
                                        ? undefined
                                        : optimization.progress?.completed
                                    }
                                  />
                                  <small>
                                    {optimization.progress?.phase === "searching"
                                      ? t("ui.buildTab.optimizationCount", {
                                          completed: optimization.progress.completed,
                                          total: optimization.progress.total,
                                        })
                                      : t("ui.buildTab.optimizationPreparing")}
                                  </small>
                                </span>
                              ) : (
                                buildEntryDisplayName(entry)
                              )}
                            </strong>
                            {entry.isDefault && (
                              <small>
                                {graduatedBuildIds.includes(entry.presetId ?? "")
                                  ? t("ui.buildTab.graduatePreset")
                                  : t("ui.buildTab.defaultPreset")}
                              </small>
                            )}
                          </span>
                        </button>
                        {!entry.isDefault && (
                          <button
                            className="build-remove-button"
                            disabled={optimization?.input.build.id === entry.id}
                            type="button"
                            aria-label={t("ui.buildTab.removeNamedBuild", {
                              name: entry.name || t("ui.buildTab.build"),
                            })}
                            onClick={event => {
                              event.stopPropagation()
                              removeBuild(entry.id)
                            }}
                          >
                            <IconX size="1em" aria-hidden />
                          </button>
                        )}
                      </>
                    )}
                  </ReorderRow>
                )
              })}
            </ReorderList>
          </div>
          <div className="build-transfer-actions">
            <div>
              <ExportSelection title={t("ui.exportSelection.builds")} items={exportItems} onExport={exportBuilds} />
              <Button
                variant="secondary"
                size="small"
                type="button"
                onClick={() => buildImportInputRef.current?.click()}
                disabled={Boolean(optimization)}
              >
                {t("ui.buildTab.import")}
              </Button>
              <input
                ref={buildImportInputRef}
                type="file"
                accept="application/json,.json"
                aria-label={t("ui.buildTab.importBuildsAndGear")}
                onChange={importBuilds}
                hidden
              />
            </div>
            <UidImport
              disabled={Boolean(optimization)}
              weapons={weapons}
              onReview={(loadout, verified) => {
                dismissNotice("official-import")
                reviewLoadout(loadout, verified ? "verifiedUid" : "uid")
              }}
            />
            <Button
              className="build-official-import-button"
              variant="secondary"
              size="small"
              type="button"
              onClick={openOfficialImport}
              disabled={Boolean(optimization)}
            >
              {t("ui.buildTab.importFromOfficial")}
            </Button>
          </div>
        </aside>
        <div className="build-editor-content">
          <div className="build-detail-heading">
            <div className="build-detail-title">
              {editingName && !editingEntry.isDefault && !optimizingViewed ? (
                <input
                  ref={buildNameInputRef}
                  className="build-name-input"
                  value={editingEntry.name}
                  onChange={event => renameBuild(event.target.value)}
                  onBlur={() => setEditingName(false)}
                  onKeyDown={event => {
                    if (event.key === "Enter") setEditingName(false)
                  }}
                />
              ) : (
                <h3>
                  {buildEntryDisplayName(editingEntry)}
                  {!editingEntry.isDefault ? (
                    <button
                      className="icon-button"
                      type="button"
                      disabled={optimizingViewed}
                      aria-label={t("ui.buildTab.editBuildName")}
                      onClick={() => setEditingName(true)}
                    >
                      <IconEdit size="1em" aria-hidden />
                    </button>
                  ) : null}
                </h3>
              )}
              {optimizingViewed && (
                <output className={styles.inlineStatus}>
                  {t("ui.buildTab.optimizationInlineStatus", {
                    name: gameText(optimization.input.rotation.name) || t("ui.app.activeRotation"),
                    dps: optimization.progress?.reading ? formatThroughput(optimization.progress.reading.dps, 0) : "…",
                    unit: t("system.dps"),
                  })}
                </output>
              )}
              {!optimizingViewed && isActiveBuild && editedThroughput && (
                <small className="build-detail-dps build-detail-dps-active">
                  ({formatThroughput(editedThroughput.dps, 0)} {t("system.dps")}
                  {editedThroughput.hps > 0 ? ` / ${formatThroughput(editedThroughput.hps, 0)} ${t("system.hps")}` : ""}
                  )
                </small>
              )}
              {comparison && (
                <Tooltip
                  className="build-detail-dps-tooltip"
                  content={
                    <>
                      <span className="build-detail-dps-row">
                        <span>{t("ui.buildTab.notActiveDps")}</span>
                        <strong>{formatThroughput(comparison.reading.dps, 0)}</strong>
                      </span>
                      <span className="build-detail-dps-row">
                        <span>{t("ui.buildTab.rotationUsed")}</span>
                        <strong>{activeRotationName ?? ""}</strong>
                      </span>
                      <span className="build-detail-dps-row">
                        <span>{t("system.totalDamage")}</span>
                        <strong>{formatThroughput(comparison.reading.totalDamage)}</strong>
                      </span>
                    </>
                  }
                >
                  <small className={`build-detail-dps ${throughputDeltaClass(comparison.delta, "damage")}`}>
                    ({formatThroughput(comparison.reading.dps, 0)}, {formatThroughputDelta(comparison.delta, 0)}{" "}
                    {t("system.dps")})
                  </small>
                </Tooltip>
              )}
            </div>
            <div className="detail-active-actions">
              <Button
                aria-label={t("ui.app.duplicate")}
                title={t("ui.app.duplicate")}
                variant="secondary"
                size="small"
                iconOnly
                type="button"
                onClick={duplicateBuild}
                disabled={optimizingViewed}
              >
                <IconCopy size="1em" aria-hidden />
              </Button>
              <Button
                aria-label={t("ui.buildTab.shareBuild")}
                title={t("ui.buildTab.shareBuild")}
                variant="secondary"
                size="small"
                iconOnly
                type="button"
                onClick={shareBuild}
                disabled={optimizingViewed}
              >
                <IconShare size="1em" aria-hidden />
              </Button>
              <Button
                className="detail-active-button"
                size="small"
                type="button"
                disabled={editingEntry.id === buildState.activeBuildId}
                onClick={activateBuild}
              >
                {editingEntry.id === buildState.activeBuildId
                  ? t("ui.buildTab.activeBuildAction")
                  : t("ui.buildTab.makeActive")}
              </Button>
              <Button
                variant="secondary"
                size="small"
                type="button"
                disabled={
                  !optimizingViewed &&
                  (Boolean(optimization) ||
                    editingEntry.isDefault === true ||
                    !activeRotation ||
                    !buildEntryAvailableForMartialArts(editingEntry, weapons))
                }
                onClick={() => {
                  if (optimizingViewed) {
                    cancelGearOptimization()
                    return
                  }
                  setOptimizationDialogOpen(true)
                }}
              >
                {optimizingViewed ? t("ui.buildTab.cancel") : t("ui.buildTab.findBestCombination")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="small"
                disabled={
                  suggestionRun.busy ||
                  Boolean(optimization) ||
                  !activeRotation ||
                  !buildEntryAvailableForMartialArts(editingEntry, weapons)
                }
                onClick={suggestionRun.run}
              >
                {suggestionRun.busy ? t("ui.buildTab.suggestionCalculating") : t("ui.buildTab.optimizationSuggestion")}
              </Button>
            </div>
          </div>
          <BuildManagement
            key={editingEntry.id}
            weapons={weapons}
            martialArtTags={martialArtTags}
            pathId={pathId}
            pathTag={pathTag}
            inventory={inventory}
            setup={setup}
            usageCounts={usageCounts}
            locked={editingEntry.isDefault === true || optimizingViewed}
            inventoryLocked={Boolean(optimization)}
            onInventoryChange={updateInventory}
            onSetupChange={updateSetup}
            build={editingEntry}
            measurement={measurement}
            activeRotation={activeRotation}
            suggestions={suggestions}
          />
        </div>
      </div>
      <GearOptimizationDialog
        key={`${pathId}:${gearTier}`}
        open={optimizationDialogOpen}
        gearTier={gearTier}
        pathTag={typedPathDefinitions[pathId].tag}
        onClose={() => setOptimizationDialogOpen(false)}
        onSearch={options => {
          setOptimizationDialogOpen(false)
          if (activeRotation)
            startGearOptimization({
              build: editingEntry,
              items: visibleItems,
              context: measurement,
              rotation: activeRotation,
              options,
            })
        }}
      />
      <dialog className="official-import-dialog" ref={officialImportDialogRef}>
        <div className="dialog-heading">
          <div>
            <span className="detail-kicker">{t("ui.buildTab.officialDashboard")}</span>
            <h2>{t("ui.buildTab.importEquippedGear")}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label={t("ui.buildTab.closeOfficialImport")}
            onClick={() => officialImportDialogRef.current?.close()}
          >
            <IconX size="1.25rem" aria-hidden />
          </button>
        </div>
        <ol className="official-import-steps">
          <li>
            {t("ui.buildTab.drag")}{" "}
            {/* oxlint-disable-next-line jsx-a11y/anchor-is-valid -- The effect assigns the trusted bookmarklet href. */}
            <a className="official-bookmarklet" ref={officialBookmarkletRef}>
              {t("ui.buildTab.exportWwmGear")}
            </a>{" "}
            {t("ui.buildTab.toYourBrowserBookmarksBar")}
          </li>
          <li>
            {t("ui.buildTab.openThe")}{" "}
            <a href="https://www.wherewindsmeetgame.com/m/2025h5sjgj/en/" target="_blank" rel="noreferrer">
              {t("ui.buildTab.officialWhereWindsMeetDashboard")}
            </a>{" "}
            {t("ui.buildTab.andLogIn")}
          </li>
          <li>{t("ui.buildTab.clickTheSavedBookmarkItCopiesYourEquipped")}</li>
          <li>{t("ui.buildTab.returnHereAndPasteTheCopiedJsonBelow")}</li>
        </ol>
        <textarea
          aria-label={t("ui.buildTab.officialDashboardGearJson")}
          placeholder={t("ui.buildTab.pasteTheCopiedDashboardJsonHere")}
          value={officialImportText}
          onChange={event => {
            setOfficialImportText(event.target.value)
            setOfficialPreview(undefined)
            dismissNotice("official-import")
          }}
        />
        <div className="official-import-footer">
          <p className="official-import-privacy">{t("ui.buildTab.theBookmarkRunsOnlyOnTheOfficialDashboard")}</p>
          <div className="dialog-actions">
            <Button variant="secondary" type="button" onClick={() => officialImportDialogRef.current?.close()}>
              {t("ui.buildTab.cancel")}
            </Button>
            <Button variant="primary" type="button" disabled={!officialImportText.trim()} onClick={importFromOfficial}>
              {t("ui.buildTab.importGear")}
            </Button>
          </div>
        </div>
      </dialog>
      <Dialog
        open={Boolean(officialPreview)}
        onClose={() => setOfficialPreview(undefined)}
        className={officialPaths.length ? importStyles.previewModal : importStyles.noPathModal}
        label={t("ui.buildTab.officialImportPreview")}
      >
        {officialPreview &&
          (officialPaths.length === 0 ? (
            <div className={importStyles.noPathContent}>
              <div className="dialog-heading">
                <div>
                  <span className={`detail-kicker ${importStyles.kicker}`}>
                    {uidPreview ? t("ui.uidImport.title") : t("ui.buildTab.officialDashboard")}
                  </span>
                  <h2>{t("ui.buildTab.officialImportPreview")}</h2>
                  {previewSource === "verifiedUid" && <output>{t("ui.uidImport.restore")}</output>}
                </div>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={uidPreview ? t("ui.buildTab.close") : t("ui.buildTab.closeOfficialImport")}
                  onClick={() => setOfficialPreview(undefined)}
                >
                  <IconX size="1.25rem" aria-hidden />
                </button>
              </div>
              <div className={importStyles.noPathBody}>
                <p>{t("ui.buildTab.officialImportNoPath")}</p>
                <p>
                  {t("ui.buildTab.officialImportMainWeapon", {
                    weapon: gameText(martialArtDefinitions[officialPreview.weapons[0]].name),
                  })}
                </p>
                <p>
                  {t("ui.buildTab.officialImportSecondaryWeapon", {
                    weapon: gameText(martialArtDefinitions[officialPreview.weapons[1]].name),
                  })}
                </p>
              </div>
              <div className={`dialog-actions ${importStyles.noPathActions}`}>
                <Button variant="secondary" type="button" onClick={() => setOfficialPreview(undefined)}>
                  {t("ui.buildTab.cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <div className={importStyles.previewContent}>
              <div className="dialog-heading">
                <div>
                  <span className={`detail-kicker ${importStyles.kicker}`}>
                    {uidPreview ? t("ui.uidImport.title") : t("ui.buildTab.officialDashboard")}
                  </span>
                  <h2>{t("ui.buildTab.officialImportPreview")}</h2>
                  {previewSource === "verifiedUid" && <output>{t("ui.uidImport.restore")}</output>}
                </div>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={uidPreview ? t("ui.buildTab.close") : t("ui.buildTab.closeOfficialImport")}
                  onClick={() => setOfficialPreview(undefined)}
                >
                  <IconX size="1.25rem" aria-hidden />
                </button>
              </div>
              <div className={importStyles.controlBar}>
                <div className={importStyles.fields}>
                  <label className={importStyles.field}>
                    <span>{t("ui.buildTab.officialImportName")}</span>
                    <input
                      type="text"
                      value={officialPreview.exportValue.builds[0].name}
                      onChange={event => {
                        const name = event.target.value
                        setOfficialPreview(current => {
                          if (!current) return current
                          return {
                            ...current,
                            exportValue: {
                              ...current.exportValue,
                              builds: current.exportValue.builds.map(build => ({ ...build, name })),
                            },
                          }
                        })
                      }}
                    />
                  </label>
                  <div className={importStyles.destinationRow}>
                    <label className={importStyles.field}>
                      <span>{t("ui.buildTab.officialImportDestination")}</span>
                      <select
                        value={officialTargetPath}
                        onChange={event => setOfficialTargetPath(event.target.value as PathId)}
                      >
                        {officialPaths.map(id => (
                          <option key={id} value={id}>
                            {gameText(typedPathDefinitions[id].name)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className={importStyles.weaponsBadge}>
                      {officialPreview.weapons.map(weapon => gameText(martialArtDefinitions[weapon].name)).join(" / ")}
                    </span>
                  </div>
                </div>
                <div className={`dialog-actions ${importStyles.actions}`}>
                  <label className={importStyles.activateOption}>
                    <Checkbox
                      className={importStyles.checkbox}
                      checked={activateOfficialImport}
                      disabled={!reviewedOfficialExport}
                      onChange={event => setActivateOfficialImport(event.target.checked)}
                    />
                    {t("ui.buildTab.officialImportMakeActive")}
                  </label>
                  <Button
                    variant="primary"
                    type="button"
                    disabled={
                      !reviewedOfficialExport ||
                      !officialPreview.exportValue.builds[0].name.trim() ||
                      Boolean(optimization)
                    }
                    onClick={confirmOfficialImport}
                  >
                    {t("ui.buildTab.importGear")}
                  </Button>
                </div>
              </div>
              {officialPreview.warnings.length > 0 && (
                <ul className={importStyles.warnings}>
                  {officialPreview.warnings.map(warning => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
              {reviewedOfficialExport && officialTargetPath && (
                <div className="build-page">
                  <BuildOverview
                    inventory={officialInventory}
                    weapons={officialPreview.weapons}
                    setup={reviewedOfficialExport.builds[0].setup}
                    martialArtTags={officialMartialArtTags}
                    pathId={officialTargetPath}
                    pathTag={typedPathDefinitions[officialTargetPath].tag}
                    locked
                    suggestions={emptySuggestions}
                  />
                </div>
              )}
            </div>
          ))}
      </Dialog>
    </Panel>
  )
}

function BuildSetupPanel({
  setup,
  affixSummary,
  martialArtTags,
  pathId,
  pathTag,
  locked,
  onChange,
}: {
  setup: BuildSetup
  affixSummary: GearAffixSummary
  martialArtTags: string[]
  pathId: PathId
  pathTag?: string
  locked: boolean
  onChange: (setup: BuildSetup) => void
}) {
  const lockedTitle = locked ? t("ui.buildTab.buildLocked") : undefined
  const availableWeaponSets = availableSetEntriesForTags(weaponSetDefinitions, martialArtTags, pathTag)
  const availableArmorSets = availableSetEntriesForTags(armorSetDefinitions, martialArtTags, pathTag)
  const setPanel = (
    title: string,
    key: "weaponSets" | "armorSets",
    definitions: typeof weaponSetDefinitions,
    entries: typeof availableWeaponSets,
  ) => (
    <Panel className="setup-placeholder-panel build-setup-panel">
      <PanelHeading>
        <div>
          <h2>{title}</h2>
        </div>
      </PanelHeading>
      <div className="gear-set-list">
        {entries.map(([setName, definition]) => {
          const selectedTier = setup[key][setName] ?? 0
          return (
            <div className="setup-field" key={setName}>
              <span>{gameText(definition.name)}</span>
              <div className="setup-option-control">
                <ButtonGroup cellWidth="5rem">
                  {[0, 2, 4].map(tier => (
                    <ButtonGroupOption
                      key={tier}
                      label={t(`system.setPieces.${tier}`)}
                      selected={selectedTier === tier}
                      disabled={locked}
                      title={lockedTitle}
                      onClick={() =>
                        onChange({
                          ...setup,
                          [key]: selectSetTier(setup[key], setName, tier as 0 | 2 | 4, definitions),
                        })
                      }
                    />
                  ))}
                </ButtonGroup>
              </div>
            </div>
          )
        })}
      </div>
    </Panel>
  )
  return (
    <div className="build-setup-column" aria-label={t("ui.buildTab.buildSetup")}>
      <Panel className="setup-placeholder-panel build-setup-panel">
        <PanelHeading>
          <div>
            <h2>{t("ui.buildTab.innerWays")}</h2>
          </div>
        </PanelHeading>
        <div className="inner-way-list">
          {setup.innerWays.map((row, index) => (
            <div className="inner-way-row" key={index}>
              <select
                aria-label={t("ui.buildTab.buildInnerWay", { number: index + 1 })}
                value={isKnownInnerWay(row.innerWay) ? row.innerWay : ""}
                disabled={locked}
                title={lockedTitle}
                onChange={event =>
                  onChange({
                    ...setup,
                    innerWays: setup.innerWays.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, innerWay: event.target.value } : item,
                    ),
                  })
                }
              >
                <option value="">{t("ui.buildTab.none")}</option>
                <InnerWayOptions pathId={pathId} selections={setup.innerWays} index={index} />
              </select>
              <select
                aria-label={t("ui.buildTab.buildInnerWayTier", { number: index + 1 })}
                value={row.tier}
                disabled={locked}
                title={lockedTitle}
                onChange={event =>
                  onChange({
                    ...setup,
                    innerWays: setup.innerWays.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, tier: event.target.value } : item,
                    ),
                  })
                }
              >
                {Array.from({ length: 7 }, (_, tier) => (
                  <option value={`T${tier}`} key={tier}>{`T${tier}`}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </Panel>
      {setPanel(t("ui.buildTab.weaponSet"), "weaponSets", weaponSetDefinitions, availableWeaponSets)}
      {availableArmorSets.length > 0 &&
        setPanel(t("ui.buildTab.armorSet"), "armorSets", armorSetDefinitions, availableArmorSets)}
      <Panel className="setup-placeholder-panel build-setup-panel">
        <PanelHeading>
          <div>
            <h2>{t("ui.buildTab.bowRingSet")}</h2>
          </div>
        </PanelHeading>
        <ButtonGroup columns={4}>
          {Object.entries(bowRingSetDefinitions).map(([value, definition]) => (
            <ButtonGroupOption
              key={value}
              label={gameText(definition.name)}
              selected={setup.bowRingSet === value}
              disabled={locked}
              title={lockedTitle}
              onClick={() => onChange({ ...setup, bowRingSet: value })}
            />
          ))}
        </ButtonGroup>
      </Panel>
      <Panel className="setup-placeholder-panel build-setup-panel">
        <PanelHeading>
          <div>
            <h2>{t("ui.buildTab.arsenal")}</h2>
          </div>
        </PanelHeading>
        <ButtonGroup>
          {Object.entries(arsenalDefinitions).map(([value, definition]) => (
            <ButtonGroupOption
              key={value}
              label={gameText(definition.name)}
              selected={setup.arsenal === value}
              disabled={locked}
              title={lockedTitle}
              onClick={() => onChange({ ...setup, arsenal: value })}
            />
          ))}
        </ButtonGroup>
      </Panel>
      <Panel className="setup-placeholder-panel build-setup-panel build-affix-summary-panel">
        <PanelHeading>
          <div className="build-affix-summary-heading">
            <h2>{t("ui.buildTab.affixes")}</h2>
            <span>{t("ui.buildTab.affixTotal", { number: affixSummary.total })}</span>
          </div>
        </PanelHeading>
        {affixSummary.affixes.length > 0 ? (
          <ol className="build-affix-summary-list">
            {affixSummary.affixes.map(({ key, count }) => (
              <li key={key}>
                <span>{gameText(gearData.affixes[key]?.name ?? key)}</span>
                <strong>×{count}</strong>
              </li>
            ))}
          </ol>
        ) : (
          <p className="build-affix-summary-empty">{t("ui.buildTab.noAffixes")}</p>
        )}
      </Panel>
    </div>
  )
}

function BuildOverview({
  inventory,
  weapons,
  setup,
  martialArtTags,
  pathId,
  pathTag,
  locked,
  inventoryLocked,
  selectedSlot,
  onSelectSlot,
  onSetupChange = ignoreSetupChange,
  suggestions,
  children,
}: {
  inventory: GearInventory
  weapons: [WeaponId, WeaponId]
  setup: BuildSetup
  martialArtTags: string[]
  pathId: PathId
  pathTag?: string
  locked: boolean
  inventoryLocked?: boolean
  selectedSlot?: GearSlot
  onSelectSlot?: (slot: GearSlot) => void
  onSetupChange?: (setup: BuildSetup) => void
  suggestions: ReadonlyMap<string, PresentedItemSuggestion>
  children?: ReactNode
}) {
  const gearLocked = locked || inventoryLocked === true
  const equippedItems = useMemo(
    () =>
      Object.fromEntries(
        gearSlots.map(slot => {
          const equippedId = inventory.equipped[slot]
          const item = inventory.items.find(
            candidate => candidate.id === equippedId && gearItemSupportsSlot(candidate, slot),
          )
          return [slot, item && (locked || isGearItemCompatible(item, slot, weapons)) ? item : undefined]
        }),
      ) as Partial<Record<GearSlot, GearItem>>,
    [inventory, weapons, locked],
  )
  const affixSummary = useMemo(() => summarizeGearAffixes(gearSlots.map(slot => equippedItems[slot])), [equippedItems])
  const overviewRef = useRef<HTMLDivElement>(null)
  const [stacked, setStacked] = useState(false)
  useLayoutEffect(() => {
    const overview = overviewRef.current
    if (!overview) return

    // Let the CSS breakpoint drive the DOM order as well as the grid tracks.
    const readStacked = () =>
      setStacked(getComputedStyle(overview).getPropertyValue("--build-overview-stacked").trim() === "1")
    readStacked()
    if (typeof ResizeObserver !== "function") return
    const observer = new ResizeObserver(readStacked)
    observer.observe(overview)
    return () => observer.disconnect()
  }, [])

  const gearPanel = (
    <div className="build-management-grid" key="gear">
      <Panel className="build-equipped-panel">
        <PanelHeading>
          <div>
            <h2>{t("ui.buildTab.equippedGear")}</h2>
            <p>{gearLocked ? t("ui.buildTab.buildGearLocked") : t("ui.buildTab.selectASlotToEquipGearFromThe")}</p>
          </div>
        </PanelHeading>
        <div className="gear-card-grid">
          {gearSlots.map(slot => {
            const item = equippedItems[slot]
            const definition = item ? gearData.gear[item.definitionId] : gearDefinitionForSlot(slot, weapons).definition
            return (
              <EquippedGearCard
                key={slot}
                slot={slot}
                slotLabel={gearSlotLabel(slot)}
                item={item}
                name={item ? gameText(definition?.name) : undefined}
                selected={!gearLocked && selectedSlot === slot}
                disabled={gearLocked}
                suggestion={suggestions.get(item?.id ?? "")}
                onSelect={() => onSelectSlot?.(slot)}
              />
            )
          })}
        </div>
      </Panel>

      {children}
    </div>
  )
  const setupPanel = (
    <BuildSetupPanel
      key="setup"
      setup={setup}
      affixSummary={affixSummary}
      martialArtTags={martialArtTags}
      pathId={pathId}
      pathTag={pathTag}
      locked={locked}
      onChange={onSetupChange}
    />
  )
  return (
    <div className="build-overview-container">
      <div className="build-overview-grid" ref={overviewRef}>
        {stacked ? [setupPanel, gearPanel] : [gearPanel, setupPanel]}
      </div>
    </div>
  )
}

function ignoreSetupChange() {}

function BuildManagement({
  weapons,
  martialArtTags,
  pathId,
  pathTag,
  inventory,
  setup,
  usageCounts,
  locked,
  inventoryLocked,
  onInventoryChange,
  onSetupChange,
  build,
  measurement,
  activeRotation,
  suggestions,
}: BuildManagementProps) {
  const gearLocked = locked || inventoryLocked === true
  const [selectedSlot, setSelectedSlot] = useState<GearSlot>("leftWeapon")
  const [editing, setEditing] = useState(false)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [importedWeaponId, setImportedWeaponId] = useState<string | null>(null)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [removeUnusedOpen, setRemoveUnusedOpen] = useState(false)
  const [draft, setDraft] = useState<GearDraft>(() => newDraft())
  const [gearName, setGearName] = useState("")
  const [error, setError] = useState("")
  // The candidates currently on screen. Each card reports its own, so the set is what bounds how
  // much measuring a slot asks for, and an empty set means a slot costs nothing to look at.
  const [visibleItemIds, setVisibleItemIds] = useState<ReadonlySet<string>>(() => new Set())
  const selected = gearDefinitionForSlot(selectedSlot, weapons)
  const editorDefinitionId = importedWeaponId ?? selected.definitionId
  const editorDefinition = gearData.gear[editorDefinitionId]
  const availableItems = useMemo(
    () =>
      inventory.items.filter(
        item => item.definitionId === selected.definitionId && gearItemSupportsSlot(item, selectedSlot),
      ),
    [inventory.items, selected.definitionId, selectedSlot],
  )
  const reportVisibility = useCallback((itemId: string, visible: boolean) => {
    setVisibleItemIds(previous => {
      if (previous.has(itemId) === visible) return previous
      const next = new Set(previous)
      if (visible) next.add(itemId)
      else next.delete(itemId)
      return next
    })
  }, [])

  const equippedItemId = inventory.equipped[selectedSlot]
  const unusedItemIds = new Set(availableItems.filter(item => !usageCounts.get(item.id)).map(item => item.id))
  const { reference, readingFor } = useGearComparison({
    build,
    slot: selectedSlot,
    candidates: availableItems,
    equippedId: equippedItemId,
    visibleItemIds,
    gearItems: inventory.items,
    context: measurement,
    rotation: activeRotation,
  })

  function selectSlot(slot: GearSlot) {
    setImportedWeaponId(null)
    setRemoveUnusedOpen(false)
    setSelectedSlot(slot)
    setEditing(false)
    setEditingItemId(null)
    setPendingDeleteId(null)
    setDraft(newDraft())
    setError("")
    // Another slot's cards report their own visibility, so what this one measured is dropped with it.
    setVisibleItemIds(emptySet)
  }

  function importGearSlot(definitionId: string) {
    if (editorDefinitionId === definitionId) return
    const slot =
      selected.definitionId === definitionId
        ? selectedSlot
        : gearSlots.find(candidate => gearDefinitionForSlot(candidate, weapons).definitionId === definitionId)
    if (!slot && !gearData.gear[definitionId]?.weapon) {
      throw new Error(`No matching slot for ${gearData.gear[definitionId]?.name ?? definitionId} in the current build.`)
    }
    setImportedWeaponId(slot ? null : definitionId)
    if (slot) setSelectedSlot(slot)
    setEditingItemId(null)
    setPendingDeleteId(null)
    setError("")
    setVisibleItemIds(emptySet)
  }

  function beginAdd() {
    if (editing && editingItemId === null) return
    setImportedWeaponId(null)
    setDraft(newDraft())
    setError("")
    setEditingItemId(null)
    setPendingDeleteId(null)
    setEditing(true)
  }

  function beginEdit(item: GearItem) {
    setImportedWeaponId(null)
    setDraft(itemToDraft(item))
    setGearName(item.name ?? "")
    setError("")
    setEditingItemId(item.id)
    setPendingDeleteId(null)
    setEditing(true)
  }

  function cancelEditing() {
    setImportedWeaponId(null)
    setEditing(false)
    setEditingItemId(null)
    setError("")
  }

  function updateLevel(level: GearLevel) {
    setDraft(current => capAndFilterGearDraft({ ...current, level }, editorDefinition))
  }

  function updateRelayed(relayed: boolean) {
    setDraft(current => capAndFilterGearDraft(current, editorDefinition, relayed))
  }

  function save() {
    const definition = editorDefinition
    if (!definition) return
    const existingItem = inventory.items.find(item => item.id === editingItemId)
    const baseAffix = normalizeDraftValue(draft.baseAffix, gearData.affixes)
    const additionalAffixDrafts = draft.additionalAffixes.filter(affix => affix.key || affix.value.trim())
    const additionalAffixes = additionalAffixDrafts.map(affix => normalizeDraftValue(affix, gearData.affixes))
    const hasAttunementDraft = Boolean(draft.attunement.key || draft.attunement.value.trim())
    const attunement = hasAttunementDraft ? normalizeDraftValue(draft.attunement, attunementData) : undefined
    if (!baseAffix) {
      setError(t("ui.buildTab.baseAffixValueError"))
      return
    }
    if (!baseAffixOptions.includes(baseAffix.key)) {
      setError(t("ui.buildTab.baseAffixAvailabilityError"))
      return
    }
    if (additionalAffixes.some(affix => !affix) || (hasAttunementDraft && !attunement)) {
      setError(t("ui.buildTab.optionalAttributeError"))
      return
    }
    const existingAttunement = existingItem?.attunement
    const unchangedAttunement =
      existingAttunement?.key === draft.attunement.key &&
      savedValueToDraft(existingAttunement, attunementData).value === draft.attunement.value
    if (attunement && !unchangedAttunement && !attunementOptions.includes(attunement.key)) {
      setError(t("ui.buildTab.attunementAvailabilityError"))
      return
    }
    const normalizedAdditional = additionalAffixes.filter((affix): affix is { key: string; value: number } =>
      Boolean(affix),
    )
    if (normalizedAdditional.some(affix => !additionalAffixOptions.includes(affix.key))) {
      setError(t("ui.buildTab.additionalAffixAvailabilityError"))
      return
    }
    if (new Set(normalizedAdditional.map(affix => affix.key)).size !== normalizedAdditional.length) {
      setError(t("ui.buildTab.duplicateAffixError"))
      return
    }
    const existingName = existingItem?.name ?? ""
    const enteredName = editingItemId === null ? "" : gearName
    const name = enteredName === existingName ? existingName : limitGearName(enteredName)
    const item: GearItem = {
      id: editingItemId ?? createGearId(),
      ...(name ? { name } : {}),
      ...(definition.weapon ? {} : { slot: selectedSlot }),
      definitionId: editorDefinitionId,
      level: draft.level,
      rarity: draft.rarity,
      ...(draft.relayed ? { relayed: true } : {}),
      ...(draft.turnedAffixIndex !== undefined && draft.additionalAffixes[draft.turnedAffixIndex]?.key
        ? { turnedAffixIndex: additionalAffixDrafts.indexOf(draft.additionalAffixes[draft.turnedAffixIndex]) }
        : {}),
      baseAffix,
      additionalAffixes: normalizedAdditional,
      ...(attunement ? { attunement: unchangedAttunement ? existingAttunement : attunement } : {}),
    }
    onInventoryChange(current => ({
      ...current,
      items: editingItemId
        ? current.items.map(candidate => (candidate.id === editingItemId ? item : candidate))
        : [...current.items, item],
    }))
    setEditing(false)
    setImportedWeaponId(null)
    setEditingItemId(null)
    setDraft(newDraft())
    setError("")
  }

  function duplicate(item: GearItem) {
    const copy = duplicateGearItem(item, createGearId())
    onInventoryChange(current => ({ ...current, items: [...current.items, copy] }))
    setPendingDeleteId(null)
  }

  function equip(item: GearItem) {
    setPendingDeleteId(null)
    onInventoryChange(current => ({
      ...current,
      equipped: {
        ...Object.fromEntries(Object.entries(current.equipped).filter(([, itemId]) => itemId !== item.id)),
        [selectedSlot]: item.id,
      },
    }))
  }

  function remove(item: GearItem) {
    if (pendingDeleteId !== item.id) {
      setPendingDeleteId(item.id)
      return
    }
    onInventoryChange(current => ({
      items: current.items.filter(candidate => candidate.id !== item.id),
      equipped: Object.fromEntries(Object.entries(current.equipped).filter(([, itemId]) => itemId !== item.id)),
    }))
    setPendingDeleteId(null)
    if (editingItemId === item.id) {
      setEditing(false)
      setEditingItemId(null)
      setDraft(newDraft())
      setError("")
    }
  }

  function removeUnusedItems() {
    setRemoveUnusedOpen(false)
    if (unusedItemIds.size === 0) return
    onInventoryChange(current => ({ ...current, items: current.items.filter(item => !unusedItemIds.has(item.id)) }))
    setPendingDeleteId(null)
    if (editingItemId && unusedItemIds.has(editingItemId)) {
      setEditing(false)
      setEditingItemId(null)
      setDraft(newDraft())
      setError("")
    }
  }

  const baseAffixOptions = editorDefinition
    ? affixOptionsForGearDefinition(editorDefinition, "baseAffixes", draft.level, draft.relayed, false)
    : noGearOptions
  const additionalAffixOptions = editorDefinition
    ? affixOptionsForGearDefinition(editorDefinition, "additionalAffixes", draft.level, draft.relayed)
    : noGearOptions
  const attunementOptions = cachedAttunementOptions(editorDefinitionId, pathTag, martialArtTags)
  const selectedAdditionalKeys = useMemo(
    () => new Set(draft.additionalAffixes.map(affix => affix.key).filter(Boolean)),
    [draft.additionalAffixes],
  )
  const gearNameField = useMemo(() => ({ value: gearName, onChange: setGearName }), [gearName])
  const showGearSuggestions = useDeferredValue(editing)
  const gearSuggestions = useMemo(() => {
    if (importedWeaponId) return null
    return editing && showGearSuggestions ? (
      <GearSuggestions
        draft={draft}
        definitionId={selected.definitionId}
        slot={selectedSlot}
        build={build}
        gearItems={inventory.items}
        context={measurement}
        rotation={activeRotation}
        editingItemId={editingItemId ?? undefined}
      />
    ) : (
      <aside className="gear-suggestions" aria-label={t("ui.gearSuggestions.retune")}>
        <output>{t("ui.gearSuggestions.calculating")}</output>
      </aside>
    )
  }, [
    editing,
    importedWeaponId,
    showGearSuggestions,
    draft,
    selected.definitionId,
    selectedSlot,
    build,
    inventory.items,
    measurement,
    activeRotation,
    editingItemId,
  ])

  return (
    <div className="build-page">
      <BuildOverview
        inventory={inventory}
        weapons={weapons}
        setup={setup}
        martialArtTags={martialArtTags}
        pathId={pathId}
        pathTag={pathTag}
        locked={locked}
        inventoryLocked={inventoryLocked}
        selectedSlot={selectedSlot}
        onSelectSlot={selectSlot}
        onSetupChange={onSetupChange}
        suggestions={suggestions}
      >
        {!gearLocked && (
          <Panel className="build-inventory-panel">
            <PanelHeading>
              <div>
                <h2>{gearSlotLabel(selectedSlot)}</h2>
                <p>
                  {t("ui.buildTab.shared")} {gameText(selected.definition?.name) || t("ui.buildTab.gear")}{" "}
                  {t("ui.buildTab.inventoryEditsAndDeletionsApplyToEveryBuild")}
                </p>
              </div>
              <Button
                variant="danger"
                size="small"
                type="button"
                disabled={unusedItemIds.size === 0}
                onClick={() => setRemoveUnusedOpen(true)}
              >
                {t("ui.buildTab.removeUnusedGear")}
              </Button>
            </PanelHeading>
            <div className="gear-card-grid">
              <ReorderList
                entries={availableItems}
                onMove={(ids, from, to) =>
                  onInventoryChange(current => ({ ...current, items: reorderVisible(current.items, ids, from, to) }))
                }
              >
                {availableItems.map((item, index) => {
                  const equipped = inventory.equipped[selectedSlot] === item.id
                  // The equipped card states that it is equipped, which is the whole reading; a
                  // candidate's difference from it goes in the status column.
                  let status: ReactNode
                  if (!equipped) status = <GearDelta reading={readingFor(item.id)} reference={reference} />
                  return (
                    <ReorderRow
                      className="reorder-card"
                      key={item.id}
                      id={item.id}
                      label={item.name || gameText(selected.definition?.name) + " " + (index + 1)}
                    >
                      {handle => (
                        <AvailableGearCard
                          handle={handle}
                          item={item}
                          name={gameText(selected.definition?.name)}
                          equipped={equipped}
                          usageCount={usageCounts.get(item.id) ?? 0}
                          onEquip={() => equip(item)}
                          onEdit={() => beginEdit(item)}
                          onDuplicate={() => duplicate(item)}
                          onDelete={() => remove(item)}
                          deleting={pendingDeleteId === item.id}
                          onVisibilityChange={visible => reportVisibility(item.id, visible)}
                          status={status}
                        />
                      )}
                    </ReorderRow>
                  )
                })}
              </ReorderList>
              <button
                className="add-gear-card"
                type="button"
                onClick={beginAdd}
                aria-label={t("ui.buildTab.addNamedGear", { name: gearSlotLabel(selectedSlot) })}
                data-testid="add-gear"
              >
                <span>
                  <IconPlus size="1em" aria-hidden />
                </span>
                <strong>{t("ui.buildTab.addGear")}</strong>
              </button>
            </div>
          </Panel>
        )}

        {!gearLocked && (
          <Dialog
            open={removeUnusedOpen}
            onClose={() => setRemoveUnusedOpen(false)}
            className="confirm-dialog"
            label={t("ui.buildTab.removeUnusedGear")}
          >
            <div className="dialog-heading">
              <h2>{t("ui.buildTab.removeUnusedGear")}</h2>
              <button
                className="icon-button"
                type="button"
                aria-label={t("ui.buildTab.cancel")}
                onClick={() => setRemoveUnusedOpen(false)}
              >
                <IconX size="1em" aria-hidden />
              </button>
            </div>
            <p>
              {t("ui.buildTab.removeUnusedGearConfirmation", {
                count: unusedItemIds.size,
                category: gameText(selected.definition?.name) || gearSlotLabel(selectedSlot),
              })}
            </p>
            <div className="dialog-actions">
              <Button variant="secondary" type="button" onClick={() => setRemoveUnusedOpen(false)}>
                {t("ui.buildTab.cancel")}
              </Button>
              <Button variant="danger" type="button" disabled={unusedItemIds.size === 0} onClick={removeUnusedItems}>
                {t("ui.buildTab.removeUnusedGear")}
              </Button>
            </div>
          </Dialog>
        )}
        {!gearLocked && editorDefinition && (
          <Dialog
            open={editing}
            onClose={cancelEditing}
            className="gear-editor-modal"
            label={`${editingItemId !== null ? t("ui.buildTab.edit") : t("ui.buildTab.add")} ${gameText(editorDefinition.name)}`}
          >
            {editing && (
              <GearEditor
                definition={editorDefinition}
                definitionId={editorDefinitionId}
                definitionName={gameText(editorDefinition.name)}
                editingExisting={editingItemId !== null}
                nameField={editingItemId !== null ? gearNameField : undefined}
                draft={draft}
                error={error}
                baseAffixOptions={baseAffixOptions}
                additionalAffixOptions={additionalAffixOptions}
                attunementOptions={attunementOptions}
                selectedAdditionalKeys={selectedAdditionalKeys}
                onDraftChange={setDraft}
                onImportSlot={importGearSlot}
                onLevelChange={updateLevel}
                onRelayedChange={updateRelayed}
                onCancel={cancelEditing}
                onSave={save}
                suggestions={gearSuggestions}
              />
            )}
          </Dialog>
        )}
      </BuildOverview>
    </div>
  )
}
