// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import App from "@/App"
import { readWorkspaceTab, workspaceTabUrl } from "@/application/shell/tabRouting"
import { initializeI18n } from "@/i18n"

import english from "../public/locales/en.json"

vi.mock("@/stores/dpsStore", async () => {
  const { mockDpsStore } = await import("./helpers/dpsStoreMock")
  return mockDpsStore()
})

globalThis.IS_REACT_ACT_ENVIRONMENT = true

it("parses and formats workspace tab URLs while preserving unrelated params and hash fragments", () => {
  expect(readWorkspaceTab("")).toBe("main")
  expect(readWorkspaceTab("?tab=build")).toBe("build")
  expect(readWorkspaceTab("?tab=rotations")).toBe("rotations")
  expect(readWorkspaceTab("?tab=unknown")).toBe("main")

  expect(workspaceTabUrl("build", { pathname: "/where-builds-meet/", search: "?foo=1", hash: "#build=abc" })).toBe(
    "/where-builds-meet/?foo=1&tab=build#build=abc",
  )
  expect(
    workspaceTabUrl("main", { pathname: "/where-builds-meet/", search: "?foo=1&tab=build", hash: "#build=abc" }),
  ).toBe("/where-builds-meet/?foo=1#build=abc")
  expect(workspaceTabUrl("main", { pathname: "/", search: "?tab=settings", hash: "" })).toBe("/")
})

it("restores the active tab from the URL on load, updates the URL on navigation, and responds to popstate", async () => {
  localStorage.clear()
  sessionStorage.clear()
  history.replaceState(null, "", "/?tab=settings")
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.endsWith("manifest.json") ? { default: "en", locales: ["en"] } : english),
    })),
  )
  await initializeI18n()

  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)

  try {
    await act(async () => root.render(<App />))

    const currentTabLabel = () =>
      container.querySelector<HTMLButtonElement>('.main-tabs button[aria-current="page"]')?.textContent?.trim()

    expect(currentTabLabel()).toBe("Settings")
    expect(location.search).toBe("?tab=settings")

    const clickTab = async (label: string) => {
      const button = [...container.querySelectorAll<HTMLButtonElement>(".main-tabs button")].find(
        candidate => candidate.textContent?.trim() === label,
      )
      expect(button).toBeDefined()
      await act(async () => button!.click())
    }

    await clickTab("Character")
    expect(currentTabLabel()).toBe("Character")
    expect(location.search).toBe("?tab=characters")

    await clickTab("Main")
    expect(currentTabLabel()).toBe("Main")
    expect(location.search).toBe("")

    await act(async () => {
      history.replaceState(null, "", "/?tab=breakdown")
      window.dispatchEvent(new PopStateEvent("popstate"))
    })
    expect(currentTabLabel()).toBe("DPS Breakdown")

    // Disallowed skills tab while devMode is off redirects safely to Main.
    await act(async () => {
      history.replaceState(null, "", "/?tab=skills")
      window.dispatchEvent(new PopStateEvent("popstate"))
    })
    expect(currentTabLabel()).toBe("Main")
    expect(location.search).toBe("")
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
    history.replaceState(null, "", "/")
  }
})
