export type WorkspaceTab =
  | "main"
  | "build"
  | "gear-planner"
  | "breakdown"
  | "rotations"
  | "simulation"
  | "characters"
  | "skills"
  | "settings"

const tabQueryKey = "tab"

function parseWorkspaceTab(value: string | null): WorkspaceTab {
  switch (value) {
    case "main":
    case "build":
    case "gear-planner":
    case "breakdown":
    case "rotations":
    case "simulation":
    case "characters":
    case "skills":
    case "settings":
      return value
    default:
      return "main"
  }
}

export function readWorkspaceTab(search = window.location.search): WorkspaceTab {
  return parseWorkspaceTab(new URLSearchParams(search).get(tabQueryKey))
}

export function workspaceTabUrl(
  tab: WorkspaceTab,
  loc: Pick<Location, "pathname" | "search" | "hash"> = window.location,
): string {
  const params = new URLSearchParams(loc.search)
  if (tab === "main") params.delete(tabQueryKey)
  else params.set(tabQueryKey, tab)
  const query = params.toString()
  return `${loc.pathname}${query ? `?${query}` : ""}${loc.hash}`
}

export function writeWorkspaceTab(tab: WorkspaceTab, mode: "push" | "replace" = "push") {
  const nextUrl = workspaceTabUrl(tab)
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (nextUrl === currentUrl) return
  if (mode === "replace") window.history.replaceState(null, "", nextUrl)
  else window.history.pushState(null, "", nextUrl)
}
