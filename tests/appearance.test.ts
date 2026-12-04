// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest"

import { applyAppearance, readAppearance } from "@/appearance"

beforeEach(() => {
  delete document.documentElement.dataset.appearance
  document.head.innerHTML = '<meta name="color-scheme" content="light dark">'
  localStorage.clear()
})

it("keeps Original distinct from Dark and clears the Original palette when switching", () => {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!
  applyAppearance("original")
  expect(readAppearance()).toBe("original")
  expect(meta.content).toBe("dark")
  expect(localStorage.getItem("wwm-appearance")).toBe("original")

  applyAppearance("dark")
  expect(readAppearance()).toBe("dark")
  expect(document.documentElement.dataset.appearance).toBeUndefined()
})

it("pins an explicit appearance and returns to the system preference", () => {
  expect(readAppearance()).toBe("system")
  applyAppearance("light")
  expect(readAppearance()).toBe("light")
  expect(localStorage.getItem("wwm-appearance")).toBe("light")
  applyAppearance("dark")
  expect(readAppearance()).toBe("dark")
  applyAppearance("system")
  expect(readAppearance()).toBe("system")
  expect(localStorage.getItem("wwm-appearance")).toBeNull()
})
