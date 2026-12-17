import { readFileSync, writeFileSync } from "node:fs"

// WDM's skillActions lists candidates, not a selected branch. Don't turn an
// ambiguous route, a direction input, or an unlocked-only write into a walk.
const source = JSON.parse(readFileSync(process.argv[2], "utf8"))
const skills = {}
for (const [skill, candidates] of Object.entries(source.skillActions)) {
  if (candidates.length !== 1 || source.segmentDefinitions[skill]) continue
  const [action] = candidates
  const { phases } = source.actions[action]
  const evidence = {}
  for (const [name, phase] of Object.entries(phases)) {
    const { input, translation, lockedTranslation, observedTranslation, window, steadyState } = phase
    if (translation !== "allowed" && observedTranslation === undefined) continue
    evidence[name] = {
      input,
      translation,
      lockedTranslation,
      observedTranslation,
      window: window?.unit === "local seconds" ? [window.start, window.stop] : undefined,
      steadyState,
    }
  }
  if (Object.keys(evidence).length) skills[skill] = { action, phases: evidence }
}

const { edition, manifestSha256 } = source
writeFileSync(
  new URL("../data/skill-walking.json", import.meta.url),
  JSON.stringify({ edition, manifestSha256, skills }, null, 2) + "\n",
)
