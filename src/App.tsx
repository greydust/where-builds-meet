import { IconMoon, IconSun, IconX } from "@tabler/icons-react"
import {
  type ComponentProps,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import { AccessDialog } from "@/access/AccessDialog"
import { logout } from "@/access/session"
import { buildGearItems } from "@/application/buildGearItems"
import { cancelGearOptimization } from "@/application/gearOptimization"
import { sharedGearScope, visibleBuilds } from "@/application/gearScope"
import { characterRosterStorageKey } from "@/application/persistence/characterKeys"
import type { CharacterBackup, CharacterRoster } from "@/application/persistence/characterWorkspaces"
import {
  appendLocalCharacterWorkspaces,
  initialiseCharacterWorkspaces,
  removeLocalCharacterWorkspace,
} from "@/application/persistence/cloudSnapshot"
import { CombatPathPicker, pathCategory } from "@/application/shell/CombatPathPicker"
import { useTitleTooltips } from "@/application/shell/useTitleTooltips"
import brandLogo from "@/assets/brand-logo.png"
import { GoogleDriveDialog } from "@/features/account/GoogleDriveDialog"
import { useGoogleAccount, type GoogleAccount } from "@/features/account/useGoogleAccount"
import { characterDisplayName } from "@/features/character/characterDisplayName"
import { CharacterTab } from "@/features/character/CharacterTab"

import { clearSharedBuild, hasSharedBuild, readSharedBuild } from "./application/buildShare"
import { resolveBuildStatState } from "./application/buildStatState"
import { settingsForPath } from "./application/characterComposition"
import type { LayoutMode, PathId } from "./application/contracts"
import { martialArtDefinitions } from "./application/gameData/martialArts"
import {
  defaultBuildIdForPath,
  defaultRotationIdForPath,
  pathIsSelectable,
  typedPathDefinitions,
  type PathDefinition,
} from "./application/gameData/paths"
import { combatDefinitionsFor, type PreviewId } from "./application/gameData/previews"
import { breakthroughProfile } from "./application/gameData/setup"
import { loadPreviewSelection, persistPreviewSelection } from "./application/persistence/previewSelection"
import { initialRotationId } from "./application/persistence/rotations"
import { loadBuildSetupOverrides, sameBuildSetupValue } from "./application/persistence/setupOverrides"
import { hasSkillOverrides, loadSkillOverrides } from "./application/persistence/skillOverrides"
import { rotationAvailableForWeapons } from "./application/rotationCatalog"
import { FeatureLoadBoundary } from "./application/shell/FeatureLoadBoundary"
import { NoticeArea } from "./application/shell/NoticeArea"
import { readWorkspaceTab, writeWorkspaceTab, type WorkspaceTab } from "./application/shell/tabRouting"
import { useScreenSizing } from "./application/shell/useScreenSizing"
import { BreakdownTab } from "./features/analysis/BreakdownTab"
import { StatsTab } from "./features/character/StatsTab"
import { SettingsTab } from "./features/settings/SettingsTab"
import { SkillEditorTab } from "./features/skills/SkillEditorTab"
import { Button } from "./ui/Button"
import { Dialog } from "./ui/Dialog"
import { Select } from "./ui/Select"
import { Tab } from "./ui/Tab"
const loadBuildTab = () => import("./features/build/BuildTab")
const GearPlannerTab = lazy(() => import("@/features/build/GearPlannerTab"))
const loadSimulationTab = () => import("./features/simulation/SimulationTab")
type EditorModule = typeof import("./features/rotations/RotationEditorTab")
let preloadedEditor: EditorModule | undefined
async function loadRotationEditorTab() {
  preloadedEditor = await import("./features/rotations/RotationEditorTab")
  return preloadedEditor
}
const BuildTab = lazy(loadBuildTab)
const SimulationTab = lazy(loadSimulationTab)

import { buildSetupOverrideStorageKey, skillStorageKey } from "./application/persistence/keys"
import { withPathSelection } from "./application/persistence/pathSelection"
// Only the live viewport query stays here. The settings and loadout loaders, and the build and
// rotation selections, moved to the stores that own those values.
import { compactLayoutSnapshot, loadSelectedPath, subscribeToCompactLayout } from "./application/persistence/settings"
import {
  characterProfileStorageKey,
  loadCharacterProfiles,
  serializeCharacterProfiles,
  type CharacterProfile,
} from "./characterProfiles"
import { useActiveRotationResult } from "./features/rotations/useActiveRotationResult"
import {
  buildEntryAvailableForMartialArts,
  buildEntryMartialArts,
  mergeImportedBuildState,
  resolveBuildSetup,
  sameWeaponPair,
  type BuildSetup,
  type BuildSetupOverrides,
} from "./gear"
import { gameText, getLocale, getLocaleDisplayName, getSupportedLocales, isLocaleWip, selectLocale, t } from "./i18n"
import { publishNotice } from "./notices"
import { resolvePathWorkspaceSelection } from "./pathWorkspace"
import {
  activateCharacterStorage,
  activeCharacterStorageId,
  removePersistentItem,
  setPersistentItem,
} from "./persistentStorage"
import { serializeSkillOverrides, type SkillOverrides } from "./skillOverrides"
import { useDpsStore } from "./stores/dpsStore"
import { useGearStore } from "./stores/gearStore"
import { useLoadoutStore } from "./stores/loadoutStore"
import { useOverrideStore } from "./stores/overrideStore"
import { useRotationStore } from "./stores/rotationStore"
import { useSettingsStore } from "./stores/settingsStore"
import { type EnemyProfile, type WeaponId } from "./types"

const tabSuspenseFallback = <div className="viewport-tab-content" />

// Mount as soon as the import resolves. A first lazy render can suspend even after idle preload.
function RotationEditorTab(props: ComponentProps<EditorModule["RotationEditorTab"]>) {
  const [editor, setEditor] = useState(() => preloadedEditor)
  useEffect(() => {
    if (editor) return
    let active = true
    void loadRotationEditorTab().then(
      module => {
        if (active) setEditor(module)
      },
      error => {
        // Surface failed chunk imports to FeatureLoadBoundary during render.
        if (active)
          setEditor(() => {
            throw error
          })
      },
    )
    return () => {
      active = false
    }
  }, [editor])
  return editor ? <editor.RotationEditorTab {...props} /> : tabSuspenseFallback
}

const darkSchemeQuery = "(prefers-color-scheme: dark)"

function subscribeToDarkScheme(callback: () => void) {
  const query = window.matchMedia(darkSchemeQuery)
  query.addEventListener("change", callback)
  return () => query.removeEventListener("change", callback)
}

function darkSchemeSnapshot() {
  return window.matchMedia(darkSchemeQuery).matches
}

function initialiseAppStores(compactViewport: boolean) {
  useSettingsStore.getState().initialise(compactViewport)
  useLoadoutStore.getState().initialise(useSettingsStore.getState().devMode)
  useOverrideStore.getState().initialise()
}

function initialiseWorkspaceStores(pathId: PathId, previewId: PreviewId | null) {
  useGearStore.getState().initialise(pathId)
  useRotationStore.getState().initialise(pathId, previewId)
}

export default function App() {
  const [workspaceRevision, setWorkspaceRevision] = useState(0)
  const [selection, setSelection] = useState(() => initialiseCharacterWorkspaces(loadSelectedPath()))
  const [viewedCharacterId, setViewedCharacterId] = useState(selection.activeId)
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(() => readWorkspaceTab())

  const setActiveTab = useCallback((nextTab: WorkspaceTab, options?: { replace?: boolean }) => {
    setActiveTabState(nextTab)
    writeWorkspaceTab(nextTab, options?.replace ? "replace" : "push")
  }, [])

  useEffect(() => {
    const syncTabFromLocation = () => setActiveTabState(readWorkspaceTab())
    window.addEventListener("popstate", syncTabFromLocation)
    return () => window.removeEventListener("popstate", syncTabFromLocation)
  }, [])

  function reloadCharacter(pathId: PathId) {
    logout()
    useDpsStore.getState().supersede()
    useDpsStore.getState().reset()
    useOverrideStore.getState().initialise()
    // Setup selections are stored per character; storage has already been activated for the new
    // character by the time this runs, so reload them before the workspace remounts.
    useLoadoutStore.getState().reloadSetupSelections()
    initialiseWorkspaceStores(pathId, loadPreviewSelection())
    setWorkspaceRevision(current => current + 1)
  }

  const account = useGoogleAccount(() => {
    cancelGearOptimization(false)
    const pathId = useLoadoutStore.getState().pathId
    setSelection(initialiseCharacterWorkspaces(pathId))
    reloadCharacter(pathId)
  })

  function selectCharacter(id: string, pathId = useLoadoutStore.getState().pathId, commitOptimization = true) {
    if (id === selection.activeId) return
    cancelGearOptimization(commitOptimization)
    activateCharacterStorage(id)
    setSelection(current => ({ ...current, activeId: id }))
    reloadCharacter(pathId)
  }

  function updateRoster(roster: CharacterRoster) {
    setPersistentItem(characterRosterStorageKey, JSON.stringify(roster))
    setSelection(current => ({ ...current, roster }))
  }

  function importCharacters(data: CharacterBackup) {
    const roster = appendLocalCharacterWorkspaces(data)
    setSelection(current => ({ ...current, roster }))
    setViewedCharacterId(data.roster.characters[0].id)
  }

  function removeCharacter(id: string) {
    const roster = removeLocalCharacterWorkspace(id)
    if (!roster) return
    const pathId = useLoadoutStore.getState().pathId
    const nextActiveId =
      id === selection.activeId ? (roster.pathCharacters[pathId] ?? roster.characters[0].id) : selection.activeId
    setSelection(current => ({ ...current, roster }))
    if (id === viewedCharacterId) setViewedCharacterId(nextActiveId)
    if (nextActiveId !== selection.activeId) selectCharacter(nextActiveId, pathId, false)
  }

  return (
    <Workspace
      key={workspaceRevision}
      account={account}
      storesRestored={workspaceRevision > 0}
      roster={selection.roster}
      characterId={selection.activeId}
      viewedCharacterId={
        selection.roster.characters.some(character => character.id === viewedCharacterId)
          ? viewedCharacterId
          : selection.activeId
      }
      onRosterChange={updateRoster}
      onSelectCharacter={selectCharacter}
      onViewCharacter={setViewedCharacterId}
      onRemoveCharacter={removeCharacter}
      onImportCharacters={importCharacters}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
    />
  )
}

function Workspace({
  account,
  storesRestored,
  roster,
  characterId,
  viewedCharacterId,
  onRosterChange,
  onSelectCharacter,
  onViewCharacter,
  onRemoveCharacter,
  onImportCharacters,
  activeTab: requestedTab,
  setActiveTab,
}: {
  account: GoogleAccount
  storesRestored: boolean
  roster: CharacterRoster
  characterId: string
  viewedCharacterId: string
  onRosterChange: (roster: CharacterRoster) => void
  onSelectCharacter: (id: string, pathId?: PathId) => void
  onViewCharacter: (id: string) => void
  onRemoveCharacter: (id: string) => void
  onImportCharacters: (data: CharacterBackup) => void
  activeTab: WorkspaceTab
  setActiveTab: (tab: WorkspaceTab, options?: { replace?: boolean }) => void
}) {
  const compactViewport = useSyncExternalStore(subscribeToCompactLayout, compactLayoutSnapshot, () => false)
  const systemPrefersDark = useSyncExternalStore(subscribeToDarkScheme, darkSchemeSnapshot, () => true)
  const tabsRef = useRef<HTMLElement>(null)
  const [locale, setLocale] = useState(getLocale)
  // Keep both simulation views mounted after first use so switching tabs preserves their runs.
  const [simulationMounted, setSimulationMounted] = useState(requestedTab === "simulation")
  const [gearPlannerMounted, setGearPlannerMounted] = useState(requestedTab === "gear-planner")
  // Preload the module during idle time or tab intent. Mount the editor only
  // when selected so its initial timeline work stays off the Main tab.
  const [rotationsMounted, setRotationsMounted] = useState(requestedTab === "rotations")

  useEffect(() => {
    const preloadDeferredTabs = () => {
      void Promise.allSettled([loadRotationEditorTab(), loadBuildTab(), loadSimulationTab()])
    }
    if (typeof window.requestIdleCallback === "function") {
      const idleCallback = window.requestIdleCallback(preloadDeferredTabs, { timeout: 1500 })
      return () => window.cancelIdleCallback(idleCallback)
    }
    const timeout = window.setTimeout(preloadDeferredTabs, 1)
    return () => window.clearTimeout(timeout)
  }, [])

  const [skillOverrides, setSkillOverrides] = useState<SkillOverrides>(loadSkillOverrides)
  const skillEditorModified = hasSkillOverrides(skillOverrides)
  const [previewId, setPreviewId] = useState<PreviewId | null>(loadPreviewSelection)
  const [innerWayRevision, setInnerWayRevision] = useState(0)
  const [characterProfiles, setCharacterProfiles] = useState<CharacterProfile[]>(loadCharacterProfiles)
  // The stores are module singletons, so their persisted state is read during the first render
  // rather than when their modules happen to be imported, which a lazily loaded editor decides. It
  // has to be read before the first render reads the path, the build list is filtered by, or the
  // editor picks a rotation to open on, and before this component subscribes, so the write lands on
  // a store nothing is watching yet.
  //
  // The order is a dependency chain. Application settings boot first because the path a saved
  // session resolves to depends on the development toggle, so the loadout store takes that value
  // rather than reading the same key again. The path that resolves then decides which build and
  // rotation each of the two remaining stores restores its selection for.
  const [appStoresRead, markAppStoresRead] = useState(storesRestored)
  if (!appStoresRead) {
    markAppStoresRead(true)
    initialiseAppStores(compactViewport)
  }
  const appearance = useSettingsStore(state => state.appearance)
  const setAppearance = useSettingsStore(state => state.setAppearance)
  const devMode = useSettingsStore(state => state.devMode)
  const activeTab: WorkspaceTab = !devMode && requestedTab === "skills" ? "main" : requestedTab
  const gearPlannerActive = activeTab === "gear-planner"
  if (activeTab === "simulation" && !simulationMounted) setSimulationMounted(true)
  if (gearPlannerActive && !gearPlannerMounted) setGearPlannerMounted(true)
  if (activeTab === "rotations" && !rotationsMounted) setRotationsMounted(true)

  useEffect(() => {
    if (!devMode && requestedTab === "skills") setActiveTab("main", { replace: true })
  }, [devMode, requestedTab, setActiveTab])
  const layoutPreview = useSettingsStore(state => state.layoutPreview)
  const rotationEventLimit = useSettingsStore(state => state.rotationEventLimit)
  const displaySizing = useSettingsStore(state => state.displaySizing)
  const pathId = useLoadoutStore(state => state.pathId)
  const settings = useLoadoutStore(state => state.settings)
  const setupSelections = useLoadoutStore(state => state.setupSelections)
  const globalDebuffs = useLoadoutStore(state => state.globalDebuffs)
  const statOverrides = useOverrideStore(state => state.statOverrides)
  const attunementOverrides = useOverrideStore(state => state.attunementOverrides)
  const layoutMode: LayoutMode = devMode ? layoutPreview : compactViewport ? "mobile" : "pc"
  useScreenSizing(layoutMode === "pc", displaySizing)
  useTitleTooltips()
  useEffect(() => {
    // History restores scroll offsets after popstate. Reveal the tab once that restoration has run.
    const frame = requestAnimationFrame(() => {
      const tabs = tabsRef.current
      const currentTab = tabs?.querySelector('[aria-current="page"]')
      if (!tabs || !currentTab || tabs.scrollWidth <= tabs.clientWidth) return

      const strip = tabs.getBoundingClientRect()
      const current = currentTab.getBoundingClientRect()
      if (current.left < strip.left || current.right > strip.right) tabs.scrollLeft += current.left - strip.left
    })
    return () => cancelAnimationFrame(frame)
  }, [activeTab, layoutMode, locale])
  const [workspaceStoresRead, markWorkspaceStoresRead] = useState(storesRestored)
  if (!workspaceStoresRead) {
    markWorkspaceStoresRead(true)
    initialiseWorkspaceStores(pathId, previewId)
  }
  const buildState = useGearStore(state => state.buildState)
  const activeBuildIdsByPath = useGearStore(state => state.activeBuildIdsByPath)
  const activeRotationIdsByPath = useRotationStore(state => state.activeRotationIdsByPath)
  const rotationEntries = useRotationStore(state => state.entries)
  const activeResult = useRotationStore(state => state.result)
  const breakthrough = breakthroughProfile(settings)
  const enemy: EnemyProfile = breakthrough
  const pathBuildGroup = typedPathDefinitions[pathId].buildGroup
  const availableBuildEntries = useMemo(
    () =>
      visibleBuilds({
        buildState,
        scope: sharedGearScope,
        pathId,
        buildGroup: pathBuildGroup,
        weapons: settings.weapons,
        devMode,
      }),
    [buildState, pathId, pathBuildGroup, settings.weapons, devMode],
  )
  const visibleGear = buildState.gearItems
  const activeBuild =
    availableBuildEntries.find(entry => entry.id === activeBuildIdsByPath[pathId]) ??
    availableBuildEntries.find(entry => entry.id === defaultBuildIdForPath(pathId)) ??
    availableBuildEntries[0]
  const buildTabMartialArtTags = useMemo(
    () => settings.weapons.map(weapon => martialArtDefinitions[weapon].tag),
    [settings.weapons],
  )
  const selectedRotationId = initialRotationId(
    rotationEntries.filter(entry => devMode || !entry.test),
    activeRotationIdsByPath[pathId] ?? defaultRotationIdForPath(pathId),
    settings.weapons,
  )
  const activeBuildDisplayName = activeBuild
    ? (activeBuild.isDefault ? gameText(activeBuild.name) : activeBuild.name) || t("ui.app.unnamedBuild")
    : t("ui.app.unnamedBuild")
  const activeGear = useMemo(() => buildGearItems(activeBuild, visibleGear), [activeBuild, visibleGear])
  const activeBuildSetup = useMemo(() => resolveBuildSetup(activeBuild), [activeBuild])
  const [buildSetupOverrides, setBuildSetupOverrides] = useState<BuildSetupOverrides>(() =>
    loadBuildSetupOverrides(activeBuildSetup),
  )
  const activeStatState = useMemo(
    () =>
      resolveBuildStatState({
        build: activeBuild,
        gearItems: activeGear,
        settings,
        statOverrides,
        attunementOverrides,
        setupSelections,
        pathId,
        buildSetupOverrides,
      }),
    [
      activeBuild,
      activeGear,
      settings,
      statOverrides,
      attunementOverrides,
      setupSelections,
      pathId,
      buildSetupOverrides,
    ],
  )
  /**
   * What a build is measured against. Everything here belongs to the sheet or the environment
   * rather than to any build, so a build measured without being activated resolves against the
   * same inputs the active one did. The environment half of it is what `loadoutStore` owns.
   */
  const buildMeasurementContext = useMemo(
    () => ({
      environment: {
        pathId,
        settings,
        setupSelections,
        skillOverrides,
        previewId,
        globalDebuffs,
        enemy,
        rotationEventLimit,
      },
      statOverrides,
      attunementOverrides,
      buildSetupOverrides: { buildId: activeBuild?.id ?? "", overrides: buildSetupOverrides },
    }),
    [
      rotationEventLimit,
      activeBuild?.id,
      pathId,
      settings,
      setupSelections,
      skillOverrides,
      previewId,
      globalDebuffs,
      enemy,
      statOverrides,
      attunementOverrides,
      buildSetupOverrides,
    ],
  )
  const character = useMemo(
    () => ({
      stats: activeStatState.stats,
      rawStats: activeStatState.rawStats,
      baseStats: activeStatState.baseStats,
      attunementStats: activeStatState.attunement,
      inputAttunementStats: activeStatState.inputAttunement,
      displayedAttunementStats: activeStatState.displayedAttunement,
      settings,
      enemy,
      derivedStats: activeStatState.derivedStats,
      innerWayRevision,
      setupSelections,
      gearStatEffect: activeStatState.gearStatEffect,
      buildSetup: activeStatState.buildSetup,
    }),
    [activeStatState, settings, enemy, innerWayRevision, setupSelections],
  )
  useActiveRotationResult({
    comparisonsActive: activeTab === "main",
    pathId,
    build: activeBuild,
    gearItems: activeGear,
    measurement: buildMeasurementContext,
    activeRotationId: selectedRotationId,
    defaultRotationId: defaultRotationIdForPath(pathId),
    devMode,
    weapons: settings.weapons,
  })
  const setStatOverride = useOverrideStore(state => state.setStatOverride)
  const resetStatOverride = useOverrideStore(state => state.resetStatOverride)
  const setAttunementOverride = useOverrideStore(state => state.setAttunementOverride)
  const resetAttunementOverride = useOverrideStore(state => state.resetAttunementOverride)
  const setOverrides = useOverrideStore(state => state.setOverrides)
  function updateBuildSetupOverride<K extends keyof BuildSetup>(key: K, value: BuildSetup[K]) {
    setBuildSetupOverrides(current => {
      if (!sameBuildSetupValue(key, value, activeBuildSetup[key])) return { ...current, [key]: value }
      const next = { ...current }
      delete next[key]
      return next
    })
  }
  const resetBuildSetupOverride = (key: keyof BuildSetup) =>
    setBuildSetupOverrides(current => {
      const next = { ...current }
      delete next[key]
      return next
    })
  const applyCharacterProfile = (profile?: CharacterProfile) => {
    setOverrides({
      statOverrides: profile?.statOverrides ?? {},
      attunementOverrides: profile?.attunementOverrides ?? {},
    })
    if (!profile) {
      setBuildSetupOverrides({})
      return
    }
    setBuildSetupOverrides({
      innerWays: profile.innerWays.map(row => ({ ...row })),
      weaponSets: { ...profile.buildSetup.weaponSets },
      armorSets: { ...profile.buildSetup.armorSets },
      bowRingSet: profile.buildSetup.bowRingSet,
      arsenal: profile.buildSetup.arsenal,
    })
  }
  const activateRotationForPath = useCallback(
    (id: string, targetPathId = pathId) => useRotationStore.getState().selectRotationForPath(id, targetPathId),
    [pathId],
  )
  const activeRotationName = activeResult?.rotationName ?? "—"
  const activeRotationIsDefault = useRotationStore(state =>
    state.entries.some(entry => entry.id === selectedRotationId && entry.isDefault),
  )
  const activeRotationDisplayName = activeRotationIsDefault ? gameText(activeRotationName) : activeRotationName
  const activateBuildForPath = useCallback(
    (id: string, targetPathId = pathId) => useGearStore.getState().selectBuildForPath(id, targetPathId),
    [pathId],
  )
  const transitionPath = (
    nextPathId: PathId,
    options: { weapons?: [WeaponId, WeaponId]; rotationId?: string; keepCharacter?: boolean } = {},
  ) => {
    if (!pathIsSelectable(typedPathDefinitions[nextPathId], devMode)) return
    const nextSettings =
      nextPathId === "mixed" && options.weapons
        ? { ...settingsForPath(settings, nextPathId), weapons: [...options.weapons] as [WeaponId, WeaponId] }
        : settingsForPath(settings, nextPathId)
    const linkedCharacter = roster.pathCharacters[nextPathId]
    if (!options.keepCharacter && linkedCharacter && linkedCharacter !== characterId) {
      useLoadoutStore.getState().setSettings(nextSettings)
      useLoadoutStore.getState().setPath(nextPathId)
      onSelectCharacter(linkedCharacter, nextPathId)
      return
    }
    const nextBuildEntries = visibleBuilds({
      buildState,
      scope: sharedGearScope,
      pathId: nextPathId,
      buildGroup: typedPathDefinitions[nextPathId].buildGroup,
      weapons: nextSettings.weapons,
      devMode,
    })
    const nextRotationEntries = useRotationStore
      .getState()
      .entries.filter(entry => (devMode || !entry.test) && rotationAvailableForWeapons(entry, nextSettings.weapons))
    const selection = resolvePathWorkspaceSelection({
      buildIds: nextBuildEntries.map(entry => entry.id),
      rotationIds: nextRotationEntries.map(entry => entry.id),
      savedBuildId: activeBuildIdsByPath[nextPathId],
      savedRotationId: activeRotationIdsByPath[nextPathId],
      requestedRotationId: options.rotationId,
      defaultBuildId: defaultBuildIdForPath(nextPathId),
      defaultRotationId: defaultRotationIdForPath(nextPathId),
    })
    if (!selection) return

    useDpsStore.getState().supersede()
    // A calculation is keyed by the whole bundle, so another path's results can never be
    // read as this path's, but nothing reaches for them again either. Switching paths
    // forgets them so the cache holds the path in use rather than every path visited.
    if (nextPathId !== pathId) useDpsStore.getState().reset()
    useRotationStore.getState().clear()

    const nextBuildIds = withPathSelection(activeBuildIdsByPath, nextPathId, selection.buildId)
    const nextRotationIds = withPathSelection(activeRotationIdsByPath, nextPathId, selection.rotationId)
    useGearStore.getState().setBuildsByPath(nextBuildIds)
    useGearStore.getState().selectBuildForPath(selection.buildId, nextPathId)
    useRotationStore.getState().setRotationsByPath(nextRotationIds)
    // The path and the settings move together: the settings for a path are derived from it, so
    // storing one without the other would leave a session whose weapons do not fit its path.
    useLoadoutStore.getState().setSettings(nextSettings)
    useLoadoutStore.getState().setPath(nextPathId)
    setInnerWayRevision(current => current + 1)
  }
  const selectPath = (nextPathId: PathId) => transitionPath(nextPathId)
  const selectBuildWeapons = (nextWeapons: [WeaponId, WeaponId], rotationId?: string, targetPathId?: PathId) => {
    const matchingPath = (Object.entries(typedPathDefinitions) as Array<[PathId, PathDefinition]>).find(
      ([candidateId, definition]) =>
        candidateId !== "mixed" &&
        pathIsSelectable(definition, devMode) &&
        definition.lockedWeapons &&
        sameWeaponPair(definition.lockedWeapons, nextWeapons),
    )
    const nextPathId = targetPathId ?? matchingPath?.[0] ?? (devMode ? "mixed" : undefined)
    if (!nextPathId) return false
    transitionPath(nextPathId, { weapons: nextWeapons, rotationId, keepCharacter: true })
    return true
  }
  const toggleDevMode = () => {
    const nextDevMode = !devMode
    useSettingsStore.getState().setDevMode(nextDevMode)
    if (nextDevMode && hasSharedBuild()) setSharedBuildOffered(true)
    if (!pathIsSelectable(typedPathDefinitions[pathId], nextDevMode)) selectPath("stonesplitStrength")
    if (!nextDevMode && activeTab === "skills") setActiveTab("main", { replace: true })
    if (!nextDevMode && isLocaleWip(locale)) void changeLocale("en")
  }
  const changeLocale = async (nextLocale: string) => {
    if (await selectLocale(nextLocale)) setLocale(getLocale())
  }
  const changeLayoutPreview = (nextLayout: LayoutMode) => {
    useSettingsStore.getState().setLayoutPreview(nextLayout)
  }
  const updateSkillOverrides = (nextOverrides: SkillOverrides) => {
    setSkillOverrides(nextOverrides)
    if (hasSkillOverrides(nextOverrides)) setPersistentItem(skillStorageKey, serializeSkillOverrides(nextOverrides))
    else removePersistentItem(skillStorageKey)
  }
  const changePreview = (nextPreview: PreviewId | null) => {
    useRotationStore.getState().setPreview(nextPreview)
    setPreviewId(nextPreview)
    persistPreviewSelection(nextPreview)
  }
  // A shared build arrives in the URL fragment. The recipient decides whether to import it.
  // A fragment-only navigation keeps this component mounted, so watch for later links too.
  const [sharedBuildOffered, setSharedBuildOffered] = useState(hasSharedBuild)
  useEffect(() => {
    const offerSharedBuild = () => setSharedBuildOffered(hasSharedBuild())
    window.addEventListener("hashchange", offerSharedBuild)
    return () => window.removeEventListener("hashchange", offerSharedBuild)
  }, [])
  const dismissSharedBuild = () => {
    clearSharedBuild()
    setSharedBuildOffered(false)
  }
  const importSharedBuild = async () => {
    setSharedBuildOffered(false)
    let keepLinkForRetry = false
    try {
      const payload = await readSharedBuild()
      if (activeCharacterStorageId() !== characterId) {
        keepLinkForRetry = true
        return
      }
      const result = mergeImportedBuildState(useGearStore.getState().buildState, payload, { reuseIdenticalGear: true })
      const entry = result.state.entries.find(candidate => candidate.id === result.importedBuildIds[0])
      if (!entry) throw new Error(t("ui.buildTab.shareLinkInvalid"))
      // Switch the workspace before importing so a private build lands on the path it belongs to.
      const martialArts = buildEntryMartialArts(entry)
      if (
        martialArts.length === 2 &&
        !buildEntryAvailableForMartialArts(entry, useLoadoutStore.getState().settings.weapons)
      ) {
        if (!selectBuildWeapons([martialArts[0], martialArts[1]])) {
          keepLinkForRetry = true
          throw new Error(t("ui.buildTab.sharedBuildRequiresDevMode"))
        }
      }
      const targetPath = useLoadoutStore.getState().pathId
      useGearStore.getState().updateBuildState(targetPath, () => result.state)
      useGearStore.getState().selectBuildForPath(entry.id, targetPath)
      setActiveTab("build")
      publishNotice({ id: "build-share", message: t("ui.buildTab.sharedBuildImported", { name: entry.name }) })
    } catch (error) {
      publishNotice({
        id: "build-share",
        error: true,
        message: error instanceof Error ? error.message : t("ui.buildTab.shareLinkInvalid"),
      })
    } finally {
      if (!keepLinkForRetry) clearSharedBuild()
    }
  }

  useEffect(
    () => setPersistentItem(characterProfileStorageKey, serializeCharacterProfiles(characterProfiles)),
    [characterProfiles],
  )
  // The build a path resolves to is filtered by what that path allows, so it can differ from what
  // is stored for it: a saved build whose weapons no longer fit the path is not offered, and the
  // default takes its place. Recording that is a write, so it belongs in an effect rather than in
  // the render body — a store is shared, and writing to it mid-render would notify subscribers
  // while React is still rendering.
  useEffect(() => {
    if (!activeBuild) return
    const store = useGearStore.getState()
    if (activeBuildIdsByPath[pathId] === activeBuild.id) {
      if (store.buildState.activeBuildId !== activeBuild.id)
        store.updateBuildState(pathId, current => ({ ...current, activeBuildId: activeBuild.id }))
      return
    }
    store.selectBuildForPath(activeBuild.id, pathId)
  }, [activeBuild, activeBuildIdsByPath, pathId])
  useEffect(
    () => setPersistentItem(buildSetupOverrideStorageKey, JSON.stringify(buildSetupOverrides)),
    [buildSetupOverrides],
  )

  const viewportEditor = layoutMode === "pc" && (activeTab === "rotations" || activeTab === "characters")
  const isDarkMode =
    appearance === "dark" || appearance === "original" || (appearance === "system" && systemPrefersDark)
  const nextAppearance = isDarkMode ? "light" : "dark"
  const appearanceToggleLabel = isDarkMode ? t("ui.app.appearanceLight") : t("ui.app.appearanceDark")
  const projectLinks = (
    <div className="project-links">
      <a
        href="https://discord.gg/UtqAw8HaXA"
        target="_blank"
        rel="noreferrer"
        aria-label={t("ui.app.discord")}
        title={t("ui.app.discord")}
      />
      <a
        href="https://github.com/greydust/where-builds-meet"
        target="_blank"
        rel="noreferrer"
        aria-label={t("ui.app.github")}
        title={t("ui.app.github")}
      />
    </div>
  )

  return (
    <main
      className={`page-shell layout-${layoutMode} ${viewportEditor ? "viewport-page-shell" : ""}`}
      data-layout={layoutMode}
      data-display-sizing={displaySizing}
      data-path-element={pathCategory(pathId)}
    >
      <AccessDialog locale={locale} onReady={() => setActiveTab("rotations", { replace: true })} />
      <div className="page-content">
        <header className="page-header">
          <div className="page-brand">
            <span className="page-brand-mark" aria-hidden="true">
              <img src={brandLogo} alt="" />
            </span>
            <div>
              <h1>{t("ui.app.whereBuildsMeet")}</h1>
              <p className="intro">{t("ui.app.buildSimulateAndOptimizeForWhereWindsMeet")}</p>
            </div>
          </div>
          <div className="page-header-controls">
            <label className="header-field character-selector" htmlFor="header-character">
              <span>{t("ui.character.character")}</span>
              <Select
                className="header-select"
                id="header-character"
                name="character"
                value={characterId}
                onChange={event => onSelectCharacter(event.currentTarget.value)}
              >
                {roster.characters.map(entry => (
                  <option key={entry.id} value={entry.id}>
                    {characterDisplayName(entry)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="header-field language-selector" htmlFor="header-language">
              <span>{t("ui.app.language")}</span>
              <Select
                className="header-select"
                id="header-language"
                name="language"
                value={locale}
                onChange={event => void changeLocale(event.currentTarget.value)}
              >
                {getSupportedLocales().map(supportedLocale => (
                  <option
                    value={supportedLocale}
                    key={supportedLocale}
                    disabled={!devMode && isLocaleWip(supportedLocale)}
                    lang={supportedLocale}
                  >
                    {getLocaleDisplayName(supportedLocale)}
                  </option>
                ))}
              </Select>
            </label>
            <button
              type="button"
              className="header-icon-button theme-toggle-button"
              aria-label={appearanceToggleLabel}
              title={appearanceToggleLabel}
              onClick={() => setAppearance(nextAppearance)}
            >
              {isDarkMode ? <IconSun stroke={1.9} aria-hidden /> : <IconMoon stroke={1.9} aria-hidden />}
            </button>
            <div className="header-actions">
              <Button
                className="account-button"
                variant="secondary"
                data-signed-in={account.email ? "true" : undefined}
                disabled={account.busy || account.loadingIdentity}
                onClick={account.email ? account.signOut : account.connect}
              >
                {account.email ? t("ui.account.signOut") : t("ui.account.signIn")}
              </Button>
            </div>
          </div>
        </header>
        <div className="workspace-bar">
          <div className="workspace-path-row">
            <CombatPathPicker value={pathId} devMode={devMode} onSelect={selectPath} />
            {layoutMode === "mobile" && projectLinks}
          </div>
          <nav ref={tabsRef} className="main-tabs" aria-label={t("ui.app.mainSections")}>
            <Tab
              active={activeTab === "main"}
              aria-current={activeTab === "main" ? "page" : undefined}
              onClick={() => setActiveTab("main")}
            >
              {t("ui.app.main")}
            </Tab>
            <Tab
              active={activeTab === "build"}
              aria-current={activeTab === "build" ? "page" : undefined}
              onClick={() => setActiveTab("build")}
            >
              {t("ui.app.build")}
            </Tab>
            <Tab
              active={activeTab === "gear-planner"}
              aria-current={activeTab === "gear-planner" ? "page" : undefined}
              onClick={() => setActiveTab("gear-planner")}
            >
              {t("ui.gearPlanner.title")}
            </Tab>
            <Tab
              active={activeTab === "breakdown"}
              aria-current={activeTab === "breakdown" ? "page" : undefined}
              onClick={() => setActiveTab("breakdown")}
            >
              {t("ui.app.dpsBreakdown", {
                dps: activeResult?.metrics.hps ? `${t("system.dps")} / ${t("system.hps")}` : t("system.dps"),
              })}
            </Tab>
            <Tab
              active={activeTab === "rotations"}
              aria-current={activeTab === "rotations" ? "page" : undefined}
              onPointerEnter={() => void loadRotationEditorTab().catch(() => undefined)}
              onFocus={() => void loadRotationEditorTab().catch(() => undefined)}
              onClick={() => {
                setRotationsMounted(true)
                setActiveTab("rotations")
              }}
            >
              {t("ui.app.rotationEditor")}
            </Tab>
            <Tab
              active={activeTab === "simulation"}
              aria-current={activeTab === "simulation" ? "page" : undefined}
              onClick={() => {
                setSimulationMounted(true)
                setActiveTab("simulation")
              }}
            >
              {t("ui.app.simulation")}
            </Tab>
            <Tab
              active={activeTab === "characters"}
              aria-current={activeTab === "characters" ? "page" : undefined}
              onClick={() => setActiveTab("characters")}
            >
              {t("ui.character.character")}
            </Tab>
            {devMode && (
              <Tab
                active={activeTab === "skills"}
                aria-current={activeTab === "skills" ? "page" : undefined}
                modified={skillEditorModified}
                onClick={() => setActiveTab("skills")}
              >
                {t("ui.app.skillEditor")}
              </Tab>
            )}
            <Tab
              active={activeTab === "settings"}
              aria-current={activeTab === "settings" ? "page" : undefined}
              onClick={() => setActiveTab("settings")}
            >
              {t("ui.app.settings")}
            </Tab>
          </nav>
          {layoutMode === "pc" && projectLinks}
        </div>
        {activeTab === "main" ? (
          <StatsTab
            preview={combatDefinitionsFor(previewId)}
            character={character}
            pathId={pathId}
            statOverrides={statOverrides}
            attunementOverrides={attunementOverrides}
            characterProfiles={characterProfiles}
            buildSetupOverrides={buildSetupOverrides}
            onStatChange={setStatOverride}
            onStatReset={resetStatOverride}
            onAttunementChange={setAttunementOverride}
            onAttunementReset={resetAttunementOverride}
            onApplyCharacterProfile={applyCharacterProfile}
            onCharacterProfilesChange={setCharacterProfiles}
            onBreakthroughChange={breakthrough =>
              useLoadoutStore.getState().setSettings(current => ({ ...current, breakthrough }))
            }
            onBuildSetupChange={updateBuildSetupOverride}
            onBuildSetupReset={resetBuildSetupOverride}
            rotationMetrics={activeResult?.metrics}
            graduationDps={activeResult?.graduation?.dps}
            activeBuildName={activeBuildDisplayName}
            activeRotationName={activeRotationDisplayName}
            onInnerWayChange={() => setInnerWayRevision(current => current + 1)}
            onSetupSelectionChange={(key, value) => useLoadoutStore.getState().setSetupSelection(key, value)}
          />
        ) : activeTab === "build" ? (
          <FeatureLoadBoundary>
            <Suspense fallback={tabSuspenseFallback}>
              <BuildTab
                pathId={pathId}
                builds={availableBuildEntries}
                visibleItems={visibleGear}
                weapons={settings.weapons}
                martialArtTags={buildTabMartialArtTags}
                pathTag={pathId === "mixed" ? undefined : typedPathDefinitions[pathId].tag}
                graduatedBuildIds={typedPathDefinitions[pathId].graduated}
                onActiveBuildChange={activateBuildForPath}
                onSelectBuildWeapons={selectBuildWeapons}
                measurement={buildMeasurementContext}
                activeRotation={activeResult?.rotation}
                activeRotationName={activeRotationDisplayName}
              />
            </Suspense>
          </FeatureLoadBoundary>
        ) : activeTab === "breakdown" ? (
          <BreakdownTab metrics={activeResult?.metrics} pathId={pathId} />
        ) : activeTab === "characters" ? (
          <div className="viewport-tab-content">
            <CharacterTab
              roster={roster}
              characterId={viewedCharacterId}
              activeCharacterId={characterId}
              onRosterChange={onRosterChange}
              onViewCharacter={onViewCharacter}
              onActivateCharacter={onSelectCharacter}
              onRemoveCharacter={onRemoveCharacter}
              onImportCharacters={onImportCharacters}
              buildState={buildState}
              rotations={rotationEntries}
              statProfiles={characterProfiles}
              devMode={devMode}
            />
          </div>
        ) : devMode && activeTab === "skills" ? (
          <SkillEditorTab
            weapons={settings.weapons}
            overrides={skillOverrides}
            preview={combatDefinitionsFor(previewId)}
            onOverridesChange={updateSkillOverrides}
          />
        ) : activeTab === "settings" ? (
          <SettingsTab
            account={account}
            onDevModeChange={toggleDevMode}
            settings={settings}
            pathId={pathId}
            devMode={devMode}
            layoutMode={layoutMode}
            previewId={previewId}
            onSettingsChange={next => useLoadoutStore.getState().setSettings(next)}
            onLayoutChange={changeLayoutPreview}
            onPreviewChange={changePreview}
          />
        ) : null}
        {gearPlannerMounted && (
          <div className={gearPlannerActive ? "" : "tab-hidden"}>
            <FeatureLoadBoundary>
              <Suspense fallback={tabSuspenseFallback}>
                <GearPlannerTab
                  key={pathId}
                  pathId={pathId}
                  tabActive={gearPlannerActive}
                  activeBuild={activeBuild}
                  builds={availableBuildEntries}
                  gearItems={visibleGear}
                  weapons={settings.weapons}
                  martialArtTags={buildTabMartialArtTags}
                  pathTag={pathId === "mixed" ? undefined : typedPathDefinitions[pathId].tag}
                  gearTier={breakthrough.gearTier}
                  measurement={buildMeasurementContext}
                  rotation={
                    gearPlannerActive &&
                    activeResult?.pathId === pathId &&
                    activeResult.rotationId === selectedRotationId
                      ? activeResult.rotation
                      : undefined
                  }
                  rotationName={activeRotationDisplayName}
                  onOpenBuildTab={buildId => {
                    activateBuildForPath(buildId)
                    setActiveTab("build")
                  }}
                />
              </Suspense>
            </FeatureLoadBoundary>
          </div>
        )}
        {rotationsMounted && (
          <div className={`viewport-tab-content ${activeTab === "rotations" ? "" : "tab-hidden"}`}>
            <FeatureLoadBoundary>
              <Suspense fallback={tabSuspenseFallback}>
                <RotationEditorTab
                  key={`${pathId}:${activeRotationIsDefault ? (previewId ?? "current") : "custom"}`}
                  character={character}
                  pathId={pathId}
                  devMode={devMode}
                  active={activeTab === "rotations"}
                  windowRows={layoutMode === "pc"}
                  aria-current={activeTab === "rotations" ? "page" : undefined}
                  defaultRotationId={defaultRotationIdForPath(pathId)}
                  selectedRotationId={selectedRotationId}
                  skillOverrides={skillOverrides}
                  previewId={previewId}
                  onSelectRotationWeapons={selectBuildWeapons}
                  onActiveRotationChange={activateRotationForPath}
                />
              </Suspense>
            </FeatureLoadBoundary>
          </div>
        )}
        {simulationMounted && (
          <div className={activeTab === "simulation" ? "" : "tab-hidden"}>
            <FeatureLoadBoundary>
              <Suspense fallback={null}>
                <SimulationTab
                  bundle={activeResult?.bundle}
                  bundleKey={activeResult?.bundleKey}
                  rotationName={activeResult ? activeRotationDisplayName : undefined}
                  buildName={activeBuildDisplayName}
                />
              </Suspense>
            </FeatureLoadBoundary>
          </div>
        )}
      </div>
      <footer className="page-footer">
        <span>{t("ui.app.authorGreydustWwmIgnGreydustDiscord")}</span>
        <div className="page-footer-policies">
          <a href={`${import.meta.env.BASE_URL}privacy.html`} hrefLang="en">
            {t("ui.app.privacyPolicy")}
          </a>
          <a href={`${import.meta.env.BASE_URL}terms.html`} hrefLang="en">
            {t("ui.app.termsOfService")}
          </a>
        </div>
        <span className="page-footer-accuracy">
          {t("ui.app.accuracyMatters")}{" "}
          <a href="https://github.com/greydust/where-builds-meet/issues" target="_blank" rel="noreferrer">
            {t("ui.app.reportAnyDamageDiscrepancy")}
          </a>
        </span>
      </footer>
      <Dialog
        open={sharedBuildOffered}
        onClose={dismissSharedBuild}
        className="shared-build-dialog"
        label={t("ui.buildTab.importSharedBuild")}
      >
        <div className="dialog-heading">
          <h2>{t("ui.buildTab.importSharedBuild")}</h2>
          <button
            className="icon-button"
            type="button"
            aria-label={t("ui.buildTab.cancel")}
            onClick={dismissSharedBuild}
          >
            <IconX size="1em" aria-hidden />
          </button>
        </div>
        <p>{t("ui.buildTab.sharedBuildPrompt")}</p>
        <div className="dialog-actions">
          <Button variant="secondary" type="button" onClick={dismissSharedBuild}>
            {t("ui.buildTab.cancel")}
          </Button>
          <Button variant="primary" type="button" onClick={importSharedBuild}>
            {t("ui.buildTab.import")}
          </Button>
        </div>
      </Dialog>
      <GoogleDriveDialog account={account} />
      <NoticeArea />
    </main>
  )
}
