import { execFileSync } from "node:child_process"

function changedPresets() {
  const base = process.env.QI_BASE || "HEAD"
  const git = (...args: string[]) =>
    execFileSync("git", [...args, "-z", "--", "data/rotation", "archive/rotation"], { encoding: "utf8" }).split("\0")
  // Treat renames as delete/add so the destination always receives validation.
  const files = /^0+$/.test(base)
    ? git("ls-files")
    : git("diff", "--no-renames", "--name-only", "--diff-filter=AM", base)
  if (!process.env.QI_BASE) files.push(...git("ls-files", "--others", "--exclude-standard"))
  return files.filter(file => /^(?:data|archive)\/rotation\/[^/]+\/[^/]+\.json$/.test(file))
}

export const changedRotationFiles = new Set(changedPresets())
export const changedPresetFiles = [...changedRotationFiles].filter(file => file.startsWith("data/rotation/"))
export function presetChanged(group: string, rotation: string) {
  return changedRotationFiles.has(`data/rotation/${group}/${rotation}.json`)
}
export function checkChangedPresetQi(group: string, rotation: string, check: () => void) {
  if (presetChanged(group, rotation)) check()
}
