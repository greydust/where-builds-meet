import type { CharacterBackup } from "@/application/persistence/characterWorkspaces"

import { characterDisplayName } from "./characterDisplayName"

export function selectCharacterWorkspaces(data: CharacterBackup, ids: Set<string>): CharacterBackup {
  return {
    roster: {
      characters: data.roster.characters.filter(character => ids.has(character.id)),
      pathCharacters: Object.fromEntries(Object.entries(data.roster.pathCharacters).filter(([, id]) => ids.has(id))),
    },
    workspaces: Object.fromEntries(Object.entries(data.workspaces).filter(([id]) => ids.has(id))),
  }
}

export function copyCharacterWorkspaces(data: CharacterBackup): CharacterBackup {
  const copies = new Map(
    data.roster.characters.map(character => [
      character.id,
      {
        ...character,
        id: crypto.randomUUID(),
        name: character.name ?? (character.legacyPath ? undefined : characterDisplayName(character)),
      },
    ]),
  )
  return {
    roster: {
      characters: [...copies.values()],
      pathCharacters: Object.fromEntries(
        Object.entries(data.roster.pathCharacters).map(([path, id]) => [path, copies.get(id)!.id]),
      ),
    },
    workspaces: Object.fromEntries([...copies].map(([id, copy]) => [copy.id, data.workspaces[id]])),
  }
}
