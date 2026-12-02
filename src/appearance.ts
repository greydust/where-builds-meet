export const appearanceModes = ["system", "light", "dark"] as const
export type Appearance = (typeof appearanceModes)[number]

const appearanceKey = "wwm-appearance"
const schemeMeta = () => globalThis.document?.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')

export function readAppearance(): Appearance {
  const value = schemeMeta()?.content
  return value === "light" || value === "dark" ? value : "system"
}

export function applyAppearance(appearance: Appearance) {
  const meta = schemeMeta()
  if (meta) meta.content = appearance === "system" ? "light dark" : appearance
  try {
    if (appearance === "system") localStorage.removeItem(appearanceKey)
    else localStorage.setItem(appearanceKey, appearance)
  } catch {
    // The current tab can still change appearance if storage is blocked.
  }
}
