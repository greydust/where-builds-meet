import type { PathId } from "@/application/contracts"
import { martialArtDefinitions } from "@/application/gameData/martialArts"
import { typedPathDefinitions } from "@/application/gameData/paths"
import { sameWeaponPair } from "@/gear"
import { gameText } from "@/i18n"
import type { WeaponId } from "@/types"

const paths = Object.keys(typedPathDefinitions) as PathId[]

export function transferItemPath(martialArts: readonly WeaponId[]): PathId {
  return (
    paths.find(path => {
      const weapons = typedPathDefinitions[path].lockedWeapons
      return weapons && sameWeaponPair(martialArts, weapons)
    }) ?? "mixed"
  )
}

export function transferItemGroup(martialArts: WeaponId[]) {
  const path = transferItemPath(martialArts)
  if (path !== "mixed") return { group: gameText(typedPathDefinitions[path].name), groupOrder: paths.indexOf(path) }
  const names = [...martialArts]
    .sort()
    .map(weapon => gameText(martialArtDefinitions[weapon].name))
    .join(" / ")
  return {
    group: `${gameText(typedPathDefinitions.mixed.name)}${names ? ` · ${names}` : ""}`,
    groupOrder: paths.length,
  }
}
