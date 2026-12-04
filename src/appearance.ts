export const appearanceModes = ["system", "light", "dark", "original"] as const
export type Appearance = (typeof appearanceModes)[number]

const appearanceKey = "wwm-appearance"
const schemeMeta = () => globalThis.document?.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')

export function readAppearance(): Appearance {
  if (globalThis.document?.documentElement.dataset.appearance === "original") return "original"
  const value = schemeMeta()?.content
  return value === "light" || value === "dark" ? value : "system"
}

export function applyAppearance(appearance: Appearance) {
  const root = globalThis.document?.documentElement
  if (root) {
    if (appearance === "original") root.dataset.appearance = "original"
    else delete root.dataset.appearance
  }

  const meta = schemeMeta()
  if (meta) {
    switch (appearance) {
      case "system":
        meta.content = "light dark"
        break
      case "original":
        meta.content = "dark"
        break
      default:
        meta.content = appearance
    }
  }
  try {
    if (appearance === "system") localStorage.removeItem(appearanceKey)
    else localStorage.setItem(appearanceKey, appearance)
  } catch {
    // The current tab can still change appearance if storage is blocked.
  }
}
