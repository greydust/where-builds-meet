import { IconArrowsShuffle, IconEdit, IconPlus, IconPointFilled, IconUser, IconX } from "@tabler/icons-react"
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react"

import type { PathId } from "@/application/contracts"
import { pathIcons } from "@/application/gameData/pathIcons"
import { pathIsSelectable, typedPathDefinitions } from "@/application/gameData/paths"
import type { CharacterBackup, CharacterRoster } from "@/application/persistence/characterWorkspaces"
import { encodeCloudData, parseCloudData, readCloudSnapshot } from "@/application/persistence/cloudSnapshot"
import { loadCustomRotationEntries } from "@/application/persistence/rotations"
import { loadCharacterProfiles, type CharacterProfile } from "@/characterProfiles"
import { TransferSelectionDialog } from "@/features/transfer/ExportSelection"
import { transferItemPath } from "@/features/transfer/transferItemGroup"
import { buildEntryMartialArts, loadBuildState, type BuildState } from "@/gear"
import { gameText, getLocale, t } from "@/i18n"
import { dismissNotice, publishNotice } from "@/notices"
import { withCharacterStorage } from "@/persistentStorage"
import type { RotationEntry } from "@/rotationTransfer"
import type { WeaponId } from "@/types"
import { Button } from "@/ui/Button"
import { Panel } from "@/ui/Panel"
import { Toggle } from "@/ui/Toggle"
import { Tooltip } from "@/ui/Tooltip"

import { characterDisplayName } from "./characterDisplayName"
import { copyCharacterWorkspaces, selectCharacterWorkspaces } from "./characterTransfer"

import styles from "./characterTab.module.css"

const paths = Object.keys(typedPathDefinitions) as PathId[]
const characterNameMaxLength = 20
const transferNoticeId = "character-transfer"

type NamedEntry = { id: string; name: string; martialArts: readonly WeaponId[] }
type CharacterTransfer = { kind: "import"; data: CharacterBackup } | { kind: "export" }

function PathName({ path }: { path: PathId }) {
  const icon = pathIcons[path]
  return (
    <span className={styles.pathName}>
      {icon ? <img src={icon} alt="" /> : <IconArrowsShuffle aria-hidden />}
      <span>{gameText(typedPathDefinitions[path].name)}</span>
    </span>
  )
}

function CharacterCollection({ title, entries }: { title: string; entries: NamedEntry[] }) {
  const groups = new Map<PathId, NamedEntry[]>()
  for (const entry of entries) {
    const path = transferItemPath(entry.martialArts)
    const group = groups.get(path)
    if (group) group.push(entry)
    else groups.set(path, [entry])
  }
  return (
    <section className={styles.collection} aria-label={title}>
      <h3>{title}</h3>
      {entries.length ? (
        paths.map(path => {
          const group = groups.get(path)
          if (!group) return null
          return (
            <div className={styles.pathGroup} key={path}>
              <h4>
                <PathName path={path} />
              </h4>
              <ul>
                {group.map(({ id, name }) => (
                  <li key={id}>{name}</li>
                ))}
              </ul>
            </div>
          )
        })
      ) : (
        <p>{t("ui.app.none")}</p>
      )}
    </section>
  )
}

export function CharacterTab({
  roster,
  characterId,
  activeCharacterId,
  onRosterChange,
  onActivateCharacter,
  onViewCharacter,
  onRemoveCharacter,
  onImportCharacters,
  buildState,
  rotations,
  statProfiles,
  devMode,
}: {
  roster: CharacterRoster
  characterId: string
  activeCharacterId: string
  onRosterChange: (roster: CharacterRoster) => void
  onActivateCharacter: (id: string) => void
  onViewCharacter: (id: string) => void
  onRemoveCharacter: (id: string) => void
  onImportCharacters: (data: CharacterBackup) => void
  buildState: BuildState
  rotations: RotationEntry[]
  statProfiles: CharacterProfile[]
  devMode: boolean
}) {
  const character = roster.characters.find(entry => entry.id === characterId)!
  const displayName = characterDisplayName(character)
  const isActive = characterId === activeCharacterId
  const pathsId = useId()
  const [nameDraft, setNameDraft] = useState<string>()
  const [transfer, setTransfer] = useState<CharacterTransfer>()
  const nameInput = useRef<HTMLInputElement>(null)
  const importInput = useRef<HTMLInputElement>(null)
  const editingName = nameDraft !== undefined
  const availablePaths = paths.filter(path => pathIsSelectable(typedPathDefinitions[path], devMode))
  const savedCollections = useMemo(
    () =>
      isActive
        ? undefined
        : withCharacterStorage(characterId, () => ({
            builds: loadBuildState().entries,
            rotations: loadCustomRotationEntries(),
            profiles: loadCharacterProfiles(),
          })),
    [characterId, isActive],
  )
  const buildEntries = savedCollections?.builds ?? buildState.entries
  const rotationEntries = savedCollections?.rotations ?? rotations
  const savedProfiles = savedCollections?.profiles ?? statProfiles
  const builds = useMemo(
    () =>
      buildEntries
        .filter(build => !build.isDefault)
        .map(build => ({ id: build.id, name: build.name, martialArts: buildEntryMartialArts(build) })),
    [buildEntries],
  )
  const savedRotations = useMemo(
    () =>
      rotationEntries
        .filter(rotation => !rotation.isDefault)
        .map(({ id, rotation, martialArts }) => ({ id, name: rotation.name, martialArts })),
    [rotationEntries],
  )
  const transferRoster = transfer?.kind === "import" ? transfer.data.roster : roster
  const locale = getLocale()
  const transferItems = useMemo(() => {
    void locale
    return transferRoster.characters.map(entry => ({
      id: entry.id,
      name: characterDisplayName(entry),
      detail: paths
        .filter(path => transferRoster.pathCharacters[path] === entry.id)
        .map(path => gameText(typedPathDefinitions[path].name))
        .join(", "),
    }))
  }, [transferRoster, locale])

  useEffect(() => {
    if (editingName) nameInput.current?.focus()
  }, [editingName])

  function addCharacter() {
    const id = crypto.randomUUID()
    onRosterChange({ ...roster, characters: [...roster.characters, { id }] })
    onViewCharacter(id)
  }

  function removeCharacter(id: string, name: string) {
    if (window.confirm(t("ui.character.deleteNamedConfirmation", { name }))) onRemoveCharacter(id)
  }

  function commitName() {
    const draft = nameDraft?.trim()
    setNameDraft(undefined)
    if (!draft || draft === displayName.trim()) return
    const next = draft
      .slice(0, characterNameMaxLength)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trimEnd()
    if (!next || next === displayName) return
    onRosterChange({
      ...roster,
      characters: roster.characters.map(entry => (entry.id === characterId ? { ...entry, name: next } : entry)),
    })
  }

  function setPath(path: PathId, checked: boolean) {
    const pathCharacters = { ...roster.pathCharacters }
    if (checked) pathCharacters[path] = characterId
    else if (pathCharacters[path] === characterId) delete pathCharacters[path]
    onRosterChange({ ...roster, pathCharacters })
  }

  function importFailed() {
    publishNotice({ id: transferNoticeId, error: true, message: () => t("ui.character.importError") })
  }

  async function readImport(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ""
    if (!file) return
    dismissNotice(transferNoticeId)
    try {
      setTransfer({ kind: "import", data: parseCloudData(JSON.parse(await file.text())) })
    } catch {
      importFailed()
    }
  }

  function confirmTransfer(ids: Set<string>) {
    if (!transfer) return
    if (transfer.kind === "import") {
      try {
        onImportCharacters(copyCharacterWorkspaces(selectCharacterWorkspaces(transfer.data, ids)))
      } catch {
        importFailed()
      }
      return
    }

    const data = selectCharacterWorkspaces(readCloudSnapshot().data, ids)
    const blob = new Blob([encodeCloudData(data)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `where-builds-meet-characters-${new Date().toISOString().slice(0, 10)}.json`
    document.body.append(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <Panel className="build-manager-panel">
      {transfer && (
        <TransferSelectionDialog
          title={transfer.kind === "import" ? t("ui.character.importCharacters") : t("ui.character.exportCharacters")}
          confirmLabel={transfer.kind === "import" ? t("ui.app.import") : t("ui.app.export")}
          items={transferItems}
          onConfirm={confirmTransfer}
          onClose={() => setTransfer(undefined)}
        />
      )}
      <div className="build-manager-layout">
        <aside className="build-list" aria-label={t("ui.character.character")}>
          <div className="build-list-heading">
            <span>{t("ui.character.character")}</span>
          </div>
          <div className="build-list-entries">
            <Button className="build-list-create" variant="secondary" size="small" type="button" onClick={addCharacter}>
              <IconPlus size="1em" aria-hidden />
              <span>{t("ui.character.addCharacter")}</span>
            </Button>
            {roster.characters.map(entry => {
              const name = characterDisplayName(entry)
              const nameId = `character-list-name-${entry.id}`
              return (
                <div className={`build-list-item ${entry.id === characterId ? "editing" : ""}`} key={entry.id}>
                  <button
                    className="build-select-button"
                    type="button"
                    aria-pressed={entry.id === characterId}
                    onClick={() => onViewCharacter(entry.id)}
                  >
                    <strong id={nameId}>
                      {entry.id === activeCharacterId && (
                        <i className="active-build-icon" title={t("ui.character.active")}>
                          <IconPointFilled size="1em" aria-hidden />
                        </i>
                      )}
                      {name}
                    </strong>
                  </button>
                  <button
                    className="build-remove-button"
                    disabled={roster.characters.length === 1}
                    type="button"
                    aria-label={t("ui.app.delete")}
                    title={t("ui.app.delete")}
                    aria-describedby={nameId}
                    onClick={() => removeCharacter(entry.id, name)}
                  >
                    <IconX size="1em" aria-hidden />
                  </button>
                </div>
              )
            })}
          </div>
          <div className="build-transfer-actions">
            <div>
              <Button variant="secondary" size="small" type="button" onClick={() => setTransfer({ kind: "export" })}>
                {t("ui.app.export")}
              </Button>
              <Button variant="secondary" size="small" type="button" onClick={() => importInput.current?.click()}>
                {t("ui.app.import")}
              </Button>
              <input
                ref={importInput}
                type="file"
                accept="application/json,.json"
                aria-label={t("ui.character.importCharacters")}
                onChange={readImport}
                hidden
              />
            </div>
          </div>
        </aside>
        <div className="build-editor-content">
          <div className="build-detail-heading">
            <div className="build-detail-title">
              {editingName ? (
                <input
                  ref={nameInput}
                  className="build-name-input"
                  aria-label={t("ui.app.name")}
                  maxLength={characterNameMaxLength}
                  value={nameDraft}
                  onChange={event => setNameDraft(event.target.value)}
                  onBlur={commitName}
                  onKeyDown={event => {
                    if (event.key === "Enter") event.currentTarget.blur()
                    if (event.key === "Escape") setNameDraft(undefined)
                  }}
                />
              ) : (
                <h3>
                  {displayName}
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={t("ui.character.editName")}
                    title={t("ui.character.editName")}
                    onClick={() => setNameDraft(displayName)}
                  >
                    <IconEdit size="1em" aria-hidden />
                  </button>
                </h3>
              )}
            </div>
            <div className="detail-active-actions">
              <Button
                className="detail-active-button"
                disabled={isActive}
                size="small"
                type="button"
                onClick={() => onActivateCharacter(characterId)}
              >
                {isActive ? t("ui.character.active") : t("ui.character.makeActive")}
              </Button>
            </div>
          </div>
          <fieldset className={styles.paths}>
            <legend>{t("ui.character.associatedPaths")}</legend>
            <div>
              {availablePaths.map(path => {
                const toggleId = `${pathsId}-${path}`
                const assigned = roster.characters.find(entry => entry.id === roster.pathCharacters[path])
                const assignedName =
                  assigned && assigned.id !== characterId ? characterDisplayName(assigned) : undefined
                return (
                  <div className={styles.pathTile} key={path}>
                    <label htmlFor={toggleId}>
                      <Toggle
                        id={toggleId}
                        checked={assigned?.id === characterId}
                        onChange={event => setPath(path, event.target.checked)}
                      />
                      <PathName path={path} />
                    </label>
                    {assignedName && (
                      <Tooltip align="end" className={styles.associationTooltip} content={assignedName} openOnTap>
                        <button
                          className={styles.associationButton}
                          type="button"
                          aria-label={`${gameText(typedPathDefinitions[path].name)}: ${assignedName}`}
                        >
                          <IconUser aria-hidden />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                )
              })}
            </div>
          </fieldset>
          <div className={styles.collections}>
            <CharacterCollection title={t("ui.buildTab.builds")} entries={builds} />
            <CharacterCollection title={t("ui.app.rotations")} entries={savedRotations} />
            <section className={styles.collection} aria-label={t("ui.app.characterProfiles")}>
              <h3>{t("ui.app.characterProfiles")}</h3>
              {savedProfiles.length ? (
                <ul>
                  {savedProfiles.map(({ id, name }) => (
                    <li key={id}>{name}</li>
                  ))}
                </ul>
              ) : (
                <p>{t("ui.app.none")}</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </Panel>
  )
}
