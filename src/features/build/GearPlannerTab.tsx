import {
  IconAlertTriangle,
  IconArrowBackUp,
  IconArrowRight,
  IconCheck,
  IconCheckbox,
  IconCopy,
  IconDeviceFloppy,
  IconEdit,
  IconFolderOpen,
  IconPlus,
  IconPointFilled,
  IconRestore,
  IconSquare,
  IconX,
} from "@tabler/icons-react"
import { nanoid } from "nanoid"
import { useEffect, useMemo, useRef, useState } from "react"

import type { PathId } from "@/application/contracts"
import { formatThroughputDelta, throughputDeltaClass } from "@/application/formatting"
import {
  limitPlanName,
  loadGearPlans,
  planNameMaxLength,
  saveGearPlans,
  type GearPlans,
  type SavedGearPlan,
} from "@/application/persistence/gearPlans"
import {
  duplicateGearItem,
  gearData,
  gearSlots,
  resolveBuildInventory,
  summarizeGearAffixes,
  type BuildEntry,
  type GearInventory,
  type GearItem,
  type GearLevel,
  type GearSlot,
} from "@/gear"
import { dataText, gameText, t } from "@/i18n"
import { publishNotice } from "@/notices"
import { useGearStore } from "@/stores/gearStore"
import type { WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { Dialog } from "@/ui/Dialog"
import { Panel, PanelHeading } from "@/ui/Panel"

import { BuildOverviewLayout } from "./BuildOverviewLayout"
import { GearAffixSummaryList } from "./GearAffixSummaryList"
import { GearCard } from "./GearCard"
import { createGearId } from "./GearEditor"
import {
  buildStateWithPlanAsNewBuild,
  equippedSlotItem,
  mergePlannedSlots,
  planInventoryFromBuild,
  summarizePlanChanges,
  toGearCardDiff,
  type GearSlotDiff,
  type SlotUpgradeImpact,
} from "./gearPlanDiff"
import { LoadBuildDialog, SaveAsBuildDialog, type LoadableBuildOption } from "./GearPlannerDialogs"
import { GearPlannerDpsPanel, type PlannerMeasurementProps } from "./GearPlannerDpsPanel"
import { GearPlannerEditor, type PlannerPresetOption } from "./GearPlannerEditor"
import { useBuildMeasurements, type ThroughputTarget } from "./useBuildThroughputs"

import styles from "./gearPlanner.module.css"

const primaryPlannerSlots = new Set<GearSlot>(["leftWeapon", "rightWeapon", "disc", "pendant"])

export const plannerSlotGroups = [
  { id: "weapons", slots: gearSlots.filter(slot => primaryPlannerSlots.has(slot)) },
  { id: "armor", slots: gearSlots.filter(slot => !primaryPlannerSlots.has(slot)) },
] as const

const plannerSlots = gearSlots
const emptyCompletedSlots: readonly GearSlot[] = []

function plannedGear(current: GearInventory, plan: GearInventory, weapons: [WeaponId, WeaponId]) {
  const items: GearItem[] = []
  const equipped: GearInventory["equipped"] = {}
  let hasPlannedItem = false
  for (const slot of plannerSlots) {
    const planned = equippedSlotItem(plan, slot, weapons)
    if (planned) hasPlannedItem = true
    const item = planned ?? equippedSlotItem(current, slot, weapons)
    if (!item) continue
    equipped[slot] = item.id
    items.push(item)
  }
  return hasPlannedItem ? { items, equipped } : undefined
}

function planSidebarSubtitle(doneCount: number, modCount: number) {
  if (doneCount > 0 && modCount > 0)
    return t("ui.gearPlanner.obtainedSlotsCount", { count: doneCount, total: modCount })
  if (modCount > 0) return t("ui.gearPlanner.modifiedSlotsCount", { count: modCount, total: plannerSlots.length })
  return t("ui.gearPlanner.noChangesYet")
}

type SlotPairTone = "empty" | "completed" | "attunement" | "active"

function slotPairTone(planned: GearItem | undefined, diff: GearSlotDiff, completed: boolean): SlotPairTone {
  if (!planned) return "empty"
  if (completed) return "completed"
  if (diff.hasAttunementTypeChange) return "attunement"
  return "active"
}

function arrowBadgeClass(tone: SlotPairTone) {
  switch (tone) {
    case "completed":
      return `${styles.arrowBadge} ${styles.arrowBadgeCompleted}`
    case "attunement":
      return `${styles.arrowBadge} ${styles.arrowBadgeAttunement}`
    case "active":
      return `${styles.arrowBadge} ${styles.arrowBadgeActive}`
    case "empty":
      return styles.arrowBadge
  }
}

function plannedCardClass(tone: SlotPairTone) {
  switch (tone) {
    case "completed":
      return `gear-card ${styles.plannedCard} ${styles.plannedCardCompleted}`
    case "attunement":
      return `gear-card ${styles.plannedCard} ${styles.plannedCardAttunement}`
    case "active":
      return `gear-card ${styles.plannedCard} ${styles.plannedCardActive}`
    case "empty":
      return `gear-card ${styles.plannedCard} ${styles.plannedCardEmpty}`
  }
}

function planDisplayName(plan: SavedGearPlan, index: number) {
  return plan.name?.trim() || t("ui.gearPlanner.numberedPlan", { number: index + 1 })
}

function buildDisplayName(entry: Pick<BuildEntry, "name" | "isDefault">) {
  return (entry.isDefault ? gameText(entry.name) : entry.name) || t("ui.app.unnamedBuild")
}

function cloneInventoryWithFreshIds(inventory: GearInventory): GearInventory {
  const idMap = new Map<string, string>()
  const items = inventory.items.map(item => {
    const freshId = createGearId()
    idMap.set(item.id, freshId)
    return duplicateGearItem(item, freshId)
  })
  const equipped: GearInventory["equipped"] = {}
  for (const [slot, itemId] of Object.entries(inventory.equipped)) {
    if (!itemId) continue
    equipped[slot as GearSlot] = idMap.get(itemId) ?? itemId
  }
  return { items, equipped }
}

type GearPlannerTabProps = PlannerMeasurementProps & {
  pathId: PathId
  tabActive: boolean
  activeBuild: BuildEntry | undefined
  builds: BuildEntry[]
  gearItems: GearItem[]
  weapons: [WeaponId, WeaponId]
  martialArtTags?: string[]
  pathTag?: string
  gearTier: GearLevel
  onOpenBuildTab?: (buildId: string) => void
}

export default function GearPlannerTab({ activeBuild, builds, ...props }: GearPlannerTabProps) {
  const [selectedId, setSelectedId] = useState("")
  const choices = [...builds].sort((left, right) => Number(left.isDefault === true) - Number(right.isDefault === true))
  const build = choices.find(entry => entry.id === selectedId) ?? activeBuild ?? choices[0]

  return (
    <Panel className="build-manager-panel">
      {build ? (
        <GearPlanWorkspace
          key={build.id}
          {...props}
          activeBuildId={activeBuild?.id}
          build={build}
          builds={choices}
          onChooseBuild={setSelectedId}
        />
      ) : (
        <p>{t("ui.buildTab.noBuildsMatchTheSelectedMartialArts")}</p>
      )}
    </Panel>
  )
}

function PlannerChoice({
  label,
  subtitle,
  attunementBadge,
  activeIndicator = false,
  selected,
  confirmingRemove = false,
  onSelect,
  onRemove,
}: {
  label: string
  subtitle?: string
  attunementBadge?: string
  activeIndicator?: boolean
  selected: boolean
  confirmingRemove?: boolean
  onSelect: () => void
  onRemove?: () => void
}) {
  return (
    <div className={selected ? "build-list-item editing" : "build-list-item"}>
      <button
        className="build-select-button"
        type="button"
        aria-label={label}
        aria-pressed={selected}
        onClick={onSelect}
      >
        <span>
          <strong>
            {activeIndicator && (
              <i className="active-build-icon" title={t("ui.buildTab.activeBuild")}>
                <IconPointFilled size="0.875em" aria-hidden />
              </i>
            )}
            {label}
          </strong>
          {(subtitle || attunementBadge) && (
            <small className={styles.sidebarMeta}>
              {subtitle && <span>{subtitle}</span>}
              {attunementBadge && <em className={styles.sidebarAttunementBadge}>{attunementBadge}</em>}
            </small>
          )}
        </span>
      </button>
      {onRemove && (
        <button
          className={`build-remove-button ${confirmingRemove ? styles.armedRemoveButton : ""}`}
          type="button"
          aria-label={
            confirmingRemove
              ? t("ui.gearPlanner.confirmRemovePlan")
              : t("ui.buildTab.removeNamedBuild", { name: label })
          }
          title={
            confirmingRemove
              ? t("ui.gearPlanner.confirmRemovePlan")
              : t("ui.buildTab.removeNamedBuild", { name: label })
          }
          onClick={onRemove}
        >
          {confirmingRemove ? <IconAlertTriangle size="1em" aria-hidden /> : <IconX size="1em" aria-hidden />}
        </button>
      )}
    </div>
  )
}

function GearPlanWorkspace({
  pathId,
  tabActive,
  activeBuildId,
  build,
  builds,
  gearItems,
  weapons,
  martialArtTags,
  pathTag,
  gearTier,
  onChooseBuild,
  onOpenBuildTab,
  ...measurementProps
}: Omit<GearPlannerTabProps, "activeBuild"> & {
  activeBuildId?: string
  build: BuildEntry
  onChooseBuild: (id: string) => void
}) {
  const [group, setGroup] = useState(() => loadGearPlans(pathId, build.id))
  const [error, setError] = useState("")
  const [armedRemovePlanId, setArmedRemovePlanId] = useState<string>()
  const [loadBuildOpen, setLoadBuildOpen] = useState(false)
  const [selectedLoadBuildId, setSelectedLoadBuildId] = useState("")
  const [loadAsNewPlan, setLoadAsNewPlan] = useState(false)
  const current = useMemo(
    () => resolveBuildInventory(build, gearItems, weapons, gearTier),
    [build, gearItems, weapons, gearTier],
  )
  const active = group.plans.find(plan => plan.id === group.selectedId) ?? group.plans[0]
  const activeIndex = active ? group.plans.indexOf(active) : -1
  const activePlanName = active ? planDisplayName(active, activeIndex) : ""

  const planSummaries = useMemo(
    () => new Map(group.plans.map(plan => [plan.id, summarizePlanChanges(current, plan.inventory, weapons)])),
    [group.plans, current, weapons],
  )

  const loadableBuilds = useMemo<LoadableBuildOption[]>(() => {
    const options: LoadableBuildOption[] = []
    for (const entry of builds) {
      if (entry.id === build.id) continue
      const inventory = resolveBuildInventory(entry, gearItems, weapons, gearTier)
      if (!plannerSlots.some(slot => equippedSlotItem(inventory, slot, weapons))) continue
      options.push({ id: entry.id, name: buildDisplayName(entry), isDefault: entry.isDefault === true, inventory })
    }
    return options.sort((left, right) => Number(right.isDefault) - Number(left.isDefault))
  }, [builds, build.id, gearItems, weapons, gearTier])

  const presetLoadOptions = useMemo(() => loadableBuilds.filter(option => option.isDefault), [loadableBuilds])
  const customLoadOptions = useMemo(() => loadableBuilds.filter(option => !option.isDefault), [loadableBuilds])
  const selectedLoadBuild = loadableBuilds.find(option => option.id === selectedLoadBuildId) ?? loadableBuilds[0]
  const selectedLoadPreview = useMemo(
    () => (selectedLoadBuild ? summarizePlanChanges(current, selectedLoadBuild.inventory, weapons) : undefined),
    [current, selectedLoadBuild, weapons],
  )
  const activePlannedCount = active ? (planSummaries.get(active.id)?.plannedSlotCount ?? 0) : 0

  function updateGroup(update: (latest: GearPlans) => GearPlans) {
    try {
      const next = update(loadGearPlans(pathId, build.id))
      saveGearPlans(pathId, build.id, next)
      setGroup(next)
      setError("")
      return true
    } catch {
      setError(t("ui.gearPlanner.saveFailed"))
      return false
    }
  }

  function addPlan() {
    setArmedRemovePlanId(undefined)
    const plan: SavedGearPlan = { id: nanoid(), inventory: { items: [], equipped: {} } }
    updateGroup(latest => ({ selectedId: plan.id, plans: [...latest.plans, plan] }))
  }

  function duplicateActivePlan() {
    if (!active) return
    setArmedRemovePlanId(undefined)
    const copyName = limitPlanName(t("ui.gearPlanner.copySuffix", { name: activePlanName }))
    const duplicated: SavedGearPlan = {
      id: nanoid(),
      ...(copyName ? { name: copyName } : {}),
      inventory: cloneInventoryWithFreshIds(active.inventory),
      ...(active.completedSlots?.length ? { completedSlots: [...active.completedSlots] } : {}),
    }
    updateGroup(latest => ({ selectedId: duplicated.id, plans: [...latest.plans, duplicated] }))
  }

  function renameActivePlan(nextName: string) {
    if (!active) return
    const cleaned = limitPlanName(nextName)
    updateGroup(latest => ({
      ...latest,
      plans: latest.plans.map(plan => {
        if (plan.id !== active.id) return plan
        const { name: _old, ...rest } = plan
        return cleaned ? { ...rest, name: cleaned } : rest
      }),
    }))
  }

  function clearActivePlan() {
    if (!active) return
    updateGroup(latest => ({
      ...latest,
      plans: latest.plans.map(plan => {
        if (plan.id !== active.id) return plan
        const { completedSlots: _cleared, ...rest } = plan
        return { ...rest, inventory: { items: [], equipped: {} } }
      }),
    }))
  }

  function handleRemovePlanClick(id: string) {
    if (armedRemovePlanId !== id) {
      setArmedRemovePlanId(id)
      return
    }
    setArmedRemovePlanId(undefined)
    updateGroup(latest => {
      const index = latest.plans.findIndex(plan => plan.id === id)
      const plans = latest.plans.filter(plan => plan.id !== id)
      const neighbor = plans[Math.min(index, plans.length - 1)]
      return { plans, selectedId: latest.selectedId === id ? (neighbor?.id ?? "") : latest.selectedId }
    })
  }

  function changeGear(slot: GearSlot, item?: GearItem) {
    if (!active) return false
    return updateGroup(latest => ({
      ...latest,
      plans: latest.plans.map(plan => {
        if (plan.id !== active.id) return plan
        const equipped = { ...plan.inventory.equipped }
        const items = plan.inventory.items.filter(candidate => candidate.id !== equipped[slot])
        if (item) {
          equipped[slot] = item.id
          items.push(item)
        } else {
          delete equipped[slot]
        }
        const remainingCompleted = (plan.completedSlots ?? []).filter(doneSlot => doneSlot !== slot)
        const { completedSlots: _previous, ...rest } = plan
        return {
          ...rest,
          inventory: { items, equipped },
          ...(remainingCompleted.length ? { completedSlots: remainingCompleted } : {}),
        }
      }),
    }))
  }

  function toggleSlotComplete(slot: GearSlot) {
    if (!active) return
    updateGroup(latest => ({
      ...latest,
      plans: latest.plans.map(plan => {
        if (plan.id !== active.id || !plan.inventory.equipped[slot]) return plan
        const currentCompleted = plan.completedSlots ?? []
        const exists = currentCompleted.includes(slot)
        const nextCompleted = exists
          ? currentCompleted.filter(doneSlot => doneSlot !== slot)
          : [...currentCompleted, slot]
        const { completedSlots: _previous, ...rest } = plan
        return nextCompleted.length ? { ...rest, completedSlots: nextCompleted } : rest
      }),
    }))
  }

  function openLoadBuildDialog() {
    if (!loadableBuilds.length) return
    setSelectedLoadBuildId(previous =>
      loadableBuilds.some(option => option.id === previous) ? previous : loadableBuilds[0].id,
    )
    setLoadAsNewPlan(!active || activePlannedCount > 0)
    setLoadBuildOpen(true)
  }

  function confirmLoadBuild() {
    const target = selectedLoadBuild
    if (!target) return
    const { inventory, changedSlots } = planInventoryFromBuild({
      current,
      target: target.inventory,
      weapons,
      createId: createGearId,
    })
    if (changedSlots === 0) {
      publishNotice({ id: "gear-planner-load-build", message: t("ui.gearPlanner.alreadyMatchesBuild") })
      return
    }
    setArmedRemovePlanId(undefined)
    const cleanedName = limitPlanName(target.name)
    const createNew = loadAsNewPlan || !active
    const saved = updateGroup(latest => {
      if (createNew) {
        const plan: SavedGearPlan = { id: nanoid(), ...(cleanedName ? { name: cleanedName } : {}), inventory }
        return { selectedId: plan.id, plans: [...latest.plans, plan] }
      }
      return {
        ...latest,
        plans: latest.plans.map(plan => {
          if (plan.id !== active.id) return plan
          const { completedSlots: _cleared, ...rest } = plan
          const nextName = plan.name?.trim() || cleanedName
          return { ...rest, ...(nextName ? { name: nextName } : {}), inventory }
        }),
      }
    })
    if (saved) {
      publishNotice({
        id: "gear-planner-load-build",
        message: t("ui.gearPlanner.loadedFromBuildNotice", { name: target.name }),
      })
      setLoadBuildOpen(false)
    }
  }

  function savePlanAsBuild(newName: string, openInBuildTab: boolean) {
    if (!active) return
    const merged = plannedGear(current, active.inventory, weapons)
    if (!merged) return
    const buildId = `build-${nanoid()}`
    const trimmed = newName.trim() || activePlanName
    useGearStore
      .getState()
      .updateBuildState(pathId, state =>
        buildStateWithPlanAsNewBuild({
          current: state,
          sourceBuild: build,
          plannedInventory: merged,
          newBuildId: buildId,
          name: trimmed,
          weapons,
          gearTier,
        }),
      )
    publishNotice({ id: "gear-planner-save-build", message: t("ui.gearPlanner.savedAsBuildNotice", { name: trimmed }) })
    if (openInBuildTab) {
      onOpenBuildTab?.(buildId)
    }
  }

  return (
    <div className={`build-manager-layout ${styles.workspace}`}>
      <aside className={`build-list ${styles.sidebar}`}>
        <div className={styles.sidebarScroll}>
          <div className={styles.sidebarSection}>
            <div className="build-list-heading">
              <span>{t("ui.buildTab.builds")}</span>
            </div>
            <div className="build-list-entries" data-sidebar-entries="">
              {builds.map(entry => (
                <PlannerChoice
                  key={entry.id}
                  label={buildDisplayName(entry)}
                  activeIndicator={entry.id === activeBuildId}
                  selected={entry.id === build.id}
                  onSelect={() => {
                    setArmedRemovePlanId(undefined)
                    onChooseBuild(entry.id)
                  }}
                />
              ))}
            </div>
          </div>
          <div className={styles.sidebarSection}>
            <div className="build-list-heading">
              <span>{t("ui.gearPlanner.plans")}</span>
            </div>
            <div className="build-list-entries" data-sidebar-entries="">
              <Button className="build-list-create" variant="secondary" size="small" type="button" onClick={addPlan}>
                <IconPlus size="1em" aria-hidden />
                <span>{t("ui.app.add")}</span>
              </Button>
              {group.plans.map((plan, index) => {
                const summary = planSummaries.get(plan.id)
                const modCount = summary?.modifiedSlotCount ?? 0
                const completedSet = new Set(plan.completedSlots ?? [])
                const doneCount = summary
                  ? plannerSlots.filter(slot => summary.bySlot[slot].isModified && completedSet.has(slot)).length
                  : 0
                const remainingAttuneCount = summary
                  ? plannerSlots.filter(slot => summary.bySlot[slot].hasAttunementTypeChange && !completedSet.has(slot))
                      .length
                  : 0
                return (
                  <PlannerChoice
                    key={plan.id}
                    label={planDisplayName(plan, index)}
                    subtitle={planSidebarSubtitle(doneCount, modCount)}
                    attunementBadge={
                      remainingAttuneCount > 0
                        ? t("ui.gearPlanner.attunementCountBadge", { count: remainingAttuneCount })
                        : undefined
                    }
                    selected={plan.id === active?.id}
                    confirmingRemove={armedRemovePlanId === plan.id}
                    onSelect={() => {
                      setArmedRemovePlanId(undefined)
                      updateGroup(latest => ({ ...latest, selectedId: plan.id }))
                    }}
                    onRemove={() => handleRemovePlanClick(plan.id)}
                  />
                )
              })}
            </div>
          </div>
        </div>
      </aside>
      <div className="build-editor-content">
        {active ? (
          <GearPlan
            key={active.id}
            tabActive={tabActive}
            build={build}
            current={current}
            gearItems={gearItems}
            presetBuilds={presetLoadOptions}
            canLoadBuild={loadableBuilds.length > 0}
            plan={active.inventory}
            completedSlots={active.completedSlots ?? emptyCompletedSlots}
            planName={activePlanName}
            changesSummary={planSummaries.get(active.id)!}
            weapons={weapons}
            martialArtTags={martialArtTags}
            pathTag={pathTag}
            gearTier={gearTier}
            error={error}
            onClearError={() => setError("")}
            onPlanChange={changeGear}
            onToggleComplete={toggleSlotComplete}
            onOpenLoadBuild={openLoadBuildDialog}
            onRenamePlan={renameActivePlan}
            onDuplicatePlan={duplicateActivePlan}
            onClearPlan={clearActivePlan}
            onSaveAsBuild={savePlanAsBuild}
            {...measurementProps}
          />
        ) : (
          <Panel className="build-equipped-panel">
            <p>{t("ui.gearPlanner.noPlan")}</p>
            <div className={styles.emptyPlanActions}>
              <Button variant="secondary" size="small" type="button" onClick={addPlan}>
                <IconPlus size="1em" aria-hidden />
                <span>{t("ui.app.add")}</span>
              </Button>
              {loadableBuilds.length > 0 && (
                <Button variant="secondary" size="small" type="button" onClick={openLoadBuildDialog}>
                  <IconFolderOpen size="1em" aria-hidden />
                  <span>{t("ui.gearPlanner.loadBuild")}</span>
                </Button>
              )}
            </div>
            {error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}
          </Panel>
        )}
      </div>

      <LoadBuildDialog
        open={tabActive && loadBuildOpen}
        onClose={() => setLoadBuildOpen(false)}
        presetOptions={presetLoadOptions}
        customOptions={customLoadOptions}
        selectedBuildId={selectedLoadBuild?.id ?? ""}
        onSelectBuildId={setSelectedLoadBuildId}
        preview={selectedLoadPreview}
        showCreateNewOption={Boolean(active && activePlannedCount > 0)}
        loadAsNewPlan={loadAsNewPlan}
        onLoadAsNewPlanChange={setLoadAsNewPlan}
        onConfirm={confirmLoadBuild}
      />
    </div>
  )
}

function GearPlan({
  tabActive,
  build,
  current,
  gearItems,
  presetBuilds,
  canLoadBuild,
  plan,
  completedSlots = emptyCompletedSlots,
  planName,
  changesSummary,
  weapons,
  martialArtTags,
  pathTag,
  gearTier,
  error,
  onClearError,
  onPlanChange,
  onToggleComplete,
  onOpenLoadBuild,
  onRenamePlan,
  onDuplicatePlan,
  onClearPlan,
  onSaveAsBuild,
  ...measurementProps
}: PlannerMeasurementProps & {
  tabActive: boolean
  build: BuildEntry
  current: GearInventory
  gearItems: GearItem[]
  presetBuilds: readonly PlannerPresetOption[]
  canLoadBuild: boolean
  plan: GearInventory
  completedSlots?: readonly GearSlot[]
  planName: string
  changesSummary: ReturnType<typeof summarizePlanChanges>
  weapons: [WeaponId, WeaponId]
  martialArtTags?: string[]
  pathTag?: string
  gearTier: GearLevel
  error: string
  onClearError: () => void
  onPlanChange: (slot: GearSlot, item?: GearItem) => boolean
  onToggleComplete: (slot: GearSlot) => void
  onOpenLoadBuild: () => void
  onRenamePlan: (nextName: string) => void
  onDuplicatePlan: () => void
  onClearPlan: () => void
  onSaveAsBuild: (name: string, openInBuildTab: boolean) => void
}) {
  const [editing, setEditing] = useState<{ slot: GearSlot; currentItem?: GearItem; plannedItem?: GearItem }>()
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(planName)
  const [confirmClear, setConfirmClear] = useState(false)
  const [saveBuildOpen, setSaveBuildOpen] = useState(false)
  const [newBuildName, setNewBuildName] = useState("")
  const [openAfterSave, setOpenAfterSave] = useState(true)
  const renameInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (renaming) renameInputRef.current?.focus()
  }, [renaming])

  const plannedInventory = useMemo(
    () => (plan.items.length ? plannedGear(current, plan, weapons) : undefined),
    [current, plan, weapons],
  )

  const completedSlotSet = useMemo(() => {
    const set = new Set<GearSlot>()
    for (const slot of completedSlots) {
      if (equippedSlotItem(plan, slot, weapons)) set.add(slot)
    }
    return set
  }, [completedSlots, plan, weapons])

  const completedModifiedCount = useMemo(
    () => plannerSlots.filter(slot => changesSummary.bySlot[slot].isModified && completedSlotSet.has(slot)).length,
    [changesSummary, completedSlotSet],
  )

  const remainingModifiedSlots = useMemo(
    () => plannerSlots.filter(slot => changesSummary.bySlot[slot].isModified && !completedSlotSet.has(slot)),
    [changesSummary, completedSlotSet],
  )

  const remainingAttunementSwaps = useMemo(
    () =>
      plannerSlots.filter(slot => changesSummary.bySlot[slot].hasAttunementTypeChange && !completedSlotSet.has(slot))
        .length,
    [changesSummary, completedSlotSet],
  )

  const measurementTargets = useMemo<ThroughputTarget[]>(() => {
    const targets: ThroughputTarget[] = [
      { key: "current", build },
      { key: "planned", build, gearInventory: plannedInventory },
    ]
    if (!plannedInventory || !remainingModifiedSlots.length) return targets
    if (completedSlotSet.size > 0) {
      targets.push({
        key: "baseline",
        build,
        gearInventory: mergePlannedSlots(current, plan, weapons, completedSlotSet),
      })
    }
    for (const slot of remainingModifiedSlots) {
      const nextSet = new Set(completedSlotSet)
      nextSet.add(slot)
      targets.push({ key: `slot:${slot}`, build, gearInventory: mergePlannedSlots(current, plan, weapons, nextSet) })
    }
    return targets
  }, [build, current, plan, plannedInventory, weapons, completedSlotSet, remainingModifiedSlots])

  const { readings, measured } = useBuildMeasurements({
    targets: measurementTargets,
    gearItems,
    context: measurementProps.measurement,
    rotation: measurementProps.rotation,
  })
  const [currentMeasured, plannedMeasured] = measured

  const slotImpacts = useMemo<SlotUpgradeImpact[]>(() => {
    const baselineDps = completedSlotSet.size > 0 ? readings.baseline?.dps : readings.current?.dps
    if (baselineDps === undefined) return []
    const ranked: SlotUpgradeImpact[] = []
    for (const slot of remainingModifiedSlots) {
      const slotDps = readings[`slot:${slot}`]?.dps
      if (slotDps === undefined) continue
      const dpsDelta = slotDps - baselineDps
      ranked.push({
        slot,
        rank: 0,
        dpsDelta,
        pctDelta: baselineDps > 0 ? (dpsDelta / baselineDps) * 100 : undefined,
        hasAttunementTypeChange: changesSummary.bySlot[slot].hasAttunementTypeChange,
      })
    }
    ranked.sort((left, right) => right.dpsDelta - left.dpsDelta)
    for (const [index, entry] of ranked.entries()) entry.rank = index + 1
    return ranked
  }, [completedSlotSet.size, readings, remainingModifiedSlots, changesSummary])

  const slotImpactBySlot = useMemo(() => new Map(slotImpacts.map(entry => [entry.slot, entry])), [slotImpacts])

  const currentLabel = t("ui.gearPlanner.currentGear")
  const planLabel = t("ui.gearPlanner.plan")
  const planAction = t("ui.gearPlanner.planThisGear")

  const slotGroups = useMemo(
    () =>
      plannerSlotGroups.map(group => ({
        id: group.id,
        entries: group.slots.map(slot => {
          const original = equippedSlotItem(current, slot, weapons)
          const planned = equippedSlotItem(plan, slot, weapons)
          const diff = changesSummary.bySlot[slot]
          return {
            slot,
            slotLabel: dataText(`system.gearSlot.${slot}`, gearData.slots[slot]),
            original,
            planned,
            diff,
            cardDiff: toGearCardDiff(diff),
          }
        }),
      })),
    [current, plan, weapons, changesSummary],
  )

  const currentItems = useMemo(
    () => slotGroups.flatMap(group => group.entries.map(entry => entry.original)),
    [slotGroups],
  )
  const currentAffixes = useMemo(() => summarizeGearAffixes(currentItems), [currentItems])
  const plannedAffixes = useMemo(
    () => (plannedInventory ? summarizeGearAffixes(plannedInventory.items) : currentAffixes),
    [plannedInventory, currentAffixes],
  )

  function updatePlan(slot: GearSlot, item?: GearItem) {
    if (onPlanChange(slot, item)) {
      setEditing(undefined)
      setConfirmClear(false)
    }
  }

  function editSlot(slot: GearSlot, currentItem?: GearItem, plannedItem?: GearItem) {
    onClearError()
    setConfirmClear(false)
    setEditing({ slot, currentItem, plannedItem })
  }

  function commitRename() {
    onRenamePlan(renameValue)
    setRenaming(false)
  }

  function openSaveBuildDialog() {
    setConfirmClear(false)
    const baseName = buildDisplayName(build)
    setNewBuildName(`${baseName} - ${planName}`)
    setOpenAfterSave(true)
    setSaveBuildOpen(true)
  }

  function confirmSaveBuild() {
    onSaveAsBuild(newBuildName, openAfterSave)
    setSaveBuildOpen(false)
  }

  function handleClearClick() {
    if (!confirmClear) {
      setConfirmClear(true)
      return
    }
    setConfirmClear(false)
    onClearPlan()
  }

  function scrollToSlot(slot: GearSlot) {
    document.getElementById(`planner-slot-${slot}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  const slotStatusNode = (
    diff: ReturnType<typeof summarizePlanChanges>["bySlot"][GearSlot],
    completed: boolean,
    impact?: SlotUpgradeImpact,
  ) => {
    if (!diff.hasPlan) return undefined
    if (completed) {
      return (
        <span className={styles.completedStatusLabel}>
          <IconCheck size="0.875rem" stroke={2.4} aria-hidden />
          {t("ui.gearPlanner.obtainedSlot")}
        </span>
      )
    }
    const deltaText = impact ? formatThroughputDelta(impact.dpsDelta) : undefined
    const showImpact = impact && deltaText && deltaText !== "0"
    const impactLine = showImpact ? (
      <small
        className={`${styles.slotImpactBadge} ${throughputDeltaClass(impact.dpsDelta, "damage")}`}
        title={t("ui.gearPlanner.slotUpgradeTooltip", { rank: impact.rank, delta: deltaText })}
      >
        {`#${impact.rank} ${deltaText}`}
      </small>
    ) : null
    if (diff.hasAttunementTypeChange) {
      return (
        <>
          <span className={styles.attunementStatusLabel}>{t("ui.gearPlanner.attunementDiffBadge")}</span>
          {impactLine}
        </>
      )
    }
    if (diff.isModified) {
      return (
        <>
          <span>{t("ui.gearPlanner.slotModified")}</span>
          {impactLine}
        </>
      )
    }
    return <span className={styles.neutralStatusLabel}>{t("ui.gearPlanner.slotMatchesCurrent")}</span>
  }

  const slotFooterNode = (slot: GearSlot, completed: boolean, original?: GearItem, planned?: GearItem) =>
    planned ? (
      <>
        <Button
          type="button"
          variant="secondary"
          size="small"
          className={`${styles.completeButton} ${completed ? styles.completeButtonDone : ""}`}
          aria-pressed={completed}
          title={completed ? t("ui.gearPlanner.unmarkObtainedTooltip") : t("ui.gearPlanner.markObtainedTooltip")}
          onClick={() => onToggleComplete(slot)}
        >
          {completed ? <IconCheckbox size="1em" aria-hidden /> : <IconSquare size="1em" aria-hidden />}
          <span>{t("ui.gearPlanner.obtainedSlot")}</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="small"
          iconOnly
          aria-label={t("ui.buildTab.edit")}
          title={t("ui.buildTab.edit")}
          onClick={() => editSlot(slot, original, planned)}
        >
          <IconEdit size="1em" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="small"
          iconOnly
          aria-label={t("ui.gearPlanner.revertSlot")}
          title={t("ui.gearPlanner.revertSlot")}
          onClick={() => updatePlan(slot)}
        >
          <IconArrowBackUp size="1em" aria-hidden />
        </Button>
      </>
    ) : (
      <Button type="button" variant="secondary" size="small" onClick={() => editSlot(slot, original, undefined)}>
        {original ? t("ui.gearPlanner.planChange") : t("ui.buildTab.addGear")}
      </Button>
    )

  return (
    <div className={styles.overview}>
      <div className="build-detail-heading">
        <div className={`build-detail-title ${styles.detailTitleStack}`}>
          {renaming ? (
            <form
              className={styles.renameForm}
              onSubmit={event => {
                event.preventDefault()
                commitRename()
              }}
            >
              <input
                ref={renameInputRef}
                className="build-name-input"
                value={renameValue}
                maxLength={planNameMaxLength}
                placeholder={t("ui.gearPlanner.planNamePlaceholder")}
                aria-label={t("ui.gearPlanner.renamePlan")}
                onChange={event => setRenameValue(event.target.value)}
                onKeyDown={event => {
                  if (event.key === "Escape") {
                    setRenaming(false)
                    setRenameValue(planName)
                  }
                }}
              />
              <Button variant="primary" size="small" iconOnly type="submit" aria-label={t("ui.buildTab.save")}>
                <IconCheck size="1em" aria-hidden />
              </Button>
              <Button
                variant="secondary"
                size="small"
                iconOnly
                type="button"
                aria-label={t("ui.buildTab.cancel")}
                onClick={() => {
                  setRenaming(false)
                  setRenameValue(planName)
                }}
              >
                <IconX size="1em" aria-hidden />
              </Button>
            </form>
          ) : (
            <h3>
              {planName}
              <button
                className="icon-button"
                type="button"
                aria-label={t("ui.gearPlanner.renamePlan")}
                title={t("ui.gearPlanner.renamePlan")}
                onClick={() => {
                  setRenameValue(planName)
                  setRenaming(true)
                }}
              >
                <IconEdit size="1em" aria-hidden />
              </button>
            </h3>
          )}
          <small className={styles.sandboxSubtitle}>
            {t("ui.gearPlanner.sandboxSubtitle", { build: buildDisplayName(build) })}
          </small>
        </div>
        <div className={`detail-active-actions ${styles.planActions}`}>
          <Button
            variant="secondary"
            size="small"
            type="button"
            disabled={!canLoadBuild}
            onClick={() => {
              setConfirmClear(false)
              onOpenLoadBuild()
            }}
          >
            <IconFolderOpen size="1em" aria-hidden />
            <span>{t("ui.gearPlanner.loadBuild")}</span>
          </Button>
          <Button
            variant="secondary"
            size="small"
            type="button"
            onClick={() => {
              setConfirmClear(false)
              onDuplicatePlan()
            }}
          >
            <IconCopy size="1em" aria-hidden />
            <span>{t("ui.app.duplicate")}</span>
          </Button>
          <Button
            variant={confirmClear ? "danger" : "secondary"}
            size="small"
            type="button"
            disabled={changesSummary.plannedSlotCount === 0}
            onClick={handleClearClick}
          >
            {confirmClear ? <IconAlertTriangle size="1em" aria-hidden /> : <IconRestore size="1em" aria-hidden />}
            <span>{confirmClear ? t("ui.gearPlanner.confirmClearPlan") : t("ui.gearPlanner.clearPlan")}</span>
          </Button>
          <Button
            variant="primary"
            size="small"
            type="button"
            disabled={!plannedInventory}
            onClick={openSaveBuildDialog}
          >
            <IconDeviceFloppy size="1em" aria-hidden />
            <span>{t("ui.gearPlanner.saveAsBuild")}</span>
          </Button>
        </div>
      </div>

      <BuildOverviewLayout groupedGear>
        <div className="build-management-grid" key="gear">
          <Panel className="build-equipped-panel">
            <PanelHeading>
              <h2>{t("ui.buildTab.equippedGear")}</h2>
            </PanelHeading>

            <div className={styles.gearRows}>
              {slotGroups.map(group => (
                <div className={styles.gearGroup} key={group.id}>
                  {group.entries.map(({ slot, slotLabel, original, planned, diff, cardDiff }) => {
                    const completed = Boolean(planned && completedSlotSet.has(slot))
                    const impact = slotImpactBySlot.get(slot)
                    const pairTone = slotPairTone(planned, diff, completed)
                    return (
                      <div className={styles.pair} id={`planner-slot-${slot}`} key={slot}>
                        <article
                          className={`gear-card ${styles.currentCard}`}
                          aria-label={`${currentLabel} · ${slotLabel}`}
                        >
                          <GearCard
                            item={original}
                            name={gameText(gearData.gear[original?.definitionId ?? ""]?.name)}
                            eyebrowLabel={slotLabel}
                            compact
                            plannerLayout
                            attunementOriginChanged={!completed && diff.hasAttunementTypeChange}
                          />
                        </article>
                        <span className={arrowBadgeClass(pairTone)} aria-hidden="true">
                          {completed ? (
                            <IconCheck size="0.9375rem" stroke={2.4} />
                          ) : (
                            <IconArrowRight size="1rem" stroke={2} />
                          )}
                        </span>
                        <article
                          className={plannedCardClass(pairTone)}
                          data-slot-completed={completed ? "true" : undefined}
                          aria-label={`${planLabel} · ${slotLabel}`}
                        >
                          <GearCard
                            item={planned}
                            name={gameText(gearData.gear[planned?.definitionId ?? ""]?.name)}
                            eyebrowLabel={slotLabel}
                            emptyLabel={original ? t("ui.gearPlanner.usingCurrentGear") : t("ui.gearPlanner.noPlan")}
                            compact
                            plannerLayout
                            diff={completed ? undefined : cardDiff}
                            status={slotStatusNode(diff, completed, impact)}
                            footer={slotFooterNode(slot, completed, original, planned)}
                          />
                        </article>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            {!editing && error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}
          </Panel>
        </div>
        <aside className="build-setup-column" key="setup">
          <GearPlannerDpsPanel
            build={build}
            gearItems={gearItems}
            hasCurrentGear={currentItems.some(Boolean)}
            plannedInventory={plannedInventory}
            planName={planName}
            changesSummary={changesSummary}
            completedCount={completedModifiedCount}
            remainingAttunementSwaps={remainingAttunementSwaps}
            currentReading={readings.current}
            plannedReading={readings.planned}
            currentMeasured={currentMeasured}
            plannedMeasured={plannedMeasured}
            slotImpacts={slotImpacts}
            onSelectSlot={scrollToSlot}
            {...measurementProps}
          />
        </aside>
      </BuildOverviewLayout>

      <section
        className={`build-setup-column ${styles.summaryGroup} ${styles.affixSection}`}
        aria-label={t("ui.buildTab.affixes")}
      >
        <PanelHeading>
          <h2>{t("ui.buildTab.affixes")}</h2>
        </PanelHeading>
        <div className={styles.affixCards}>
          <Panel
            className="setup-placeholder-panel build-setup-panel build-affix-summary-panel"
            aria-label={currentLabel}
          >
            <PanelHeading>
              <div className={`build-affix-summary-heading ${styles.affixHeading}`}>
                <h3>{currentLabel}</h3>
                <span aria-live="polite">{t("ui.buildTab.affixTotal", { number: currentAffixes.total })}</span>
              </div>
            </PanelHeading>
            <GearAffixSummaryList summary={currentAffixes} />
          </Panel>
          <Panel
            className={`setup-placeholder-panel build-setup-panel build-affix-summary-panel ${plannedInventory ? styles.affixPlanPanel : ""}`}
            aria-label={planLabel}
          >
            <PanelHeading>
              <div className={`build-affix-summary-heading ${styles.affixHeading}`}>
                <h3>{planLabel}</h3>
                <span aria-live="polite">{t("ui.buildTab.affixTotal", { number: plannedAffixes.total })}</span>
              </div>
            </PanelHeading>
            <GearAffixSummaryList summary={plannedAffixes} baseline={plannedInventory ? currentAffixes : undefined} />
          </Panel>
        </div>
      </section>

      <Dialog
        open={tabActive && Boolean(editing)}
        onClose={() => {
          setEditing(undefined)
          onClearError()
        }}
        className={`gear-editor-modal ${styles.editor}`}
        label={planAction}
      >
        {editing && (
          <GearPlannerEditor
            slot={editing.slot}
            currentItem={editing.currentItem}
            plannedItem={editing.plannedItem}
            build={build}
            currentInventory={current}
            planInventory={plan}
            gearItems={gearItems}
            presetBuilds={presetBuilds}
            weapons={weapons}
            martialArtTags={martialArtTags}
            pathTag={pathTag}
            gearTier={gearTier}
            measurement={measurementProps.measurement}
            rotation={measurementProps.rotation}
            error={error}
            onCancel={() => setEditing(undefined)}
            onSave={item => updatePlan(editing.slot, item)}
          />
        )}
      </Dialog>

      <SaveAsBuildDialog
        open={tabActive && saveBuildOpen}
        onClose={() => setSaveBuildOpen(false)}
        buildName={newBuildName}
        onBuildNameChange={setNewBuildName}
        openAfterSave={openAfterSave}
        onOpenAfterSaveChange={setOpenAfterSave}
        onConfirm={confirmSaveBuild}
      />
    </div>
  )
}
