import { typedPathDefinitions } from "@/application/gameData/paths"
import { defaultCharacterId } from "@/application/persistence/characterKeys"
import type { WorkspaceCharacter } from "@/application/persistence/characterWorkspaces"
import { gameText, t } from "@/i18n"

export function characterDisplayName(character: WorkspaceCharacter) {
  if (character.name) return character.name
  if (character.legacyPath) return gameText(typedPathDefinitions[character.legacyPath].name)
  switch (character.id) {
    case defaultCharacterId:
      return t("ui.app.default")
    case "unassigned":
      return t("ui.character.unassigned")
    default:
      return t("ui.character.newCharacter")
  }
}
