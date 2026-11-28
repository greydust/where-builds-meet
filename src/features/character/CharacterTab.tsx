import { useMemo, useState } from "react"

import type { PathId } from "@/application/contracts"
import { pathIsSelectable, typedPathDefinitions } from "@/application/gameData/paths"
import type { CharacterRoster } from "@/application/persistence/characterWorkspaces"
import type { CharacterProfile } from "@/characterProfiles"
import { gearData, type BuildState } from "@/gear"
import { gameText, getLocale, t } from "@/i18n"
import type { RotationEntry } from "@/rotationTransfer"
import { Button } from "@/ui/Button"
import { Panel } from "@/ui/Panel"
import { Toggle } from "@/ui/Toggle"

import { characterDisplayName } from "./characterDisplayName"

import styles from "./characterTab.module.css"

const paths = Object.keys(typedPathDefinitions) as PathId[]

type NamedEntry = { id: string; name: string }

function CharacterCollection({
  title,
  entries,
  activeId,
}: {
  title: string
  entries: NamedEntry[]
  activeId?: string
}) {
  return (
    <section className={styles.collection}>
      <h3>{title}</h3>
      {entries.length ? (
        <ul>
          {entries.map(({ id, name }) => (
            <li key={id}>
              <span>{name}</span>
              {id === activeId && <small>{t("ui.buildTab.activeBuildAction")}</small>}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("ui.app.none")}</p>
      )}
    </section>
  )
}

export function CharacterTab({
  roster,
  characterId,
  onRosterChange,
  onSelectCharacter,
  buildState,
  rotations,
  statProfiles,
  activeBuildId,
  activeRotationId,
  devMode,
}: {
  roster: CharacterRoster
  characterId: string
  onRosterChange: (roster: CharacterRoster) => void
  onSelectCharacter: (id: string) => void
  buildState: BuildState
  rotations: RotationEntry[]
  statProfiles: CharacterProfile[]
  activeBuildId?: string
  activeRotationId?: string
  devMode: boolean
}) {
  const character = roster.characters.find(entry => entry.id === characterId)!
  const displayName = characterDisplayName(character)
  const [nameDraft, setNameDraft] = useState<string>()
  const availablePaths = paths.filter(path => pathIsSelectable(typedPathDefinitions[path], devMode))

  const locale = getLocale()
  const { gear, builds, visibleRotations } = useMemo(() => {
    void locale
    return {
      gear: buildState.gearItems.map(item => ({
        id: item.id,
        name: item.name || gameText(gearData.gear[item.definitionId]?.name ?? item.definitionId),
      })),
      builds: buildState.entries
        .filter(build => !build.isDefault || build.id === activeBuildId)
        .map(build => ({ id: build.id, name: build.isDefault ? gameText(build.name) : build.name })),
      visibleRotations: rotations
        .filter(rotation => !rotation.isDefault || rotation.id === activeRotationId)
        .map(entry => ({ id: entry.id, name: entry.isDefault ? gameText(entry.rotation.name) : entry.rotation.name })),
    }
  }, [buildState, rotations, activeBuildId, activeRotationId, locale])

  function addCharacter() {
    const id = crypto.randomUUID()
    onRosterChange({ ...roster, characters: [...roster.characters, { id }] })
    onSelectCharacter(id)
  }

  function commitName() {
    const next = nameDraft?.trim()
    setNameDraft(undefined)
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

  return (
    <div className={styles.workspace}>
      <Panel className={styles.sidebar} aria-label={t("ui.character.character")}>
        <Button onClick={addCharacter}>{t("ui.character.addCharacter")}</Button>
        <ul>
          {roster.characters.map(entry => (
            <li key={entry.id}>
              <Button
                variant={entry.id === characterId ? "primary" : "secondary"}
                aria-pressed={entry.id === characterId}
                onClick={() => onSelectCharacter(entry.id)}
              >
                {characterDisplayName(entry)}
              </Button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className={styles.details}>
        <label className="editor-field">
          <span>{t("ui.app.name")}</span>
          <input
            value={nameDraft ?? displayName}
            onChange={event => setNameDraft(event.target.value)}
            onBlur={commitName}
            onKeyDown={event => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
          />
        </label>
        <fieldset className={styles.paths}>
          <legend>{t("ui.character.associatedPaths")}</legend>
          <div>
            {availablePaths.map(path => {
              const assigned = roster.characters.find(entry => entry.id === roster.pathCharacters[path])
              return (
                <label key={path}>
                  <Toggle
                    checked={assigned?.id === characterId}
                    onChange={event => setPath(path, event.target.checked)}
                  />
                  <span>
                    {gameText(typedPathDefinitions[path].name)}
                    {assigned && assigned.id !== characterId && <small>{characterDisplayName(assigned)}</small>}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
        <div className={styles.collections}>
          <CharacterCollection title={t("ui.character.inventory")} entries={gear} />
          <CharacterCollection title={t("ui.buildTab.builds")} activeId={activeBuildId} entries={builds} />
          <CharacterCollection title={t("ui.app.rotations")} activeId={activeRotationId} entries={visibleRotations} />
          <CharacterCollection title={t("ui.character.statProfiles")} entries={statProfiles} />
        </div>
      </Panel>
    </div>
  )
}
