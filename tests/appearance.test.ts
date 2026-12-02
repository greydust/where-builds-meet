// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest"

import { applyAppearance, readAppearance } from "@/appearance"

beforeEach(() => {
  document.head.innerHTML = '<meta name="color-scheme" content="light dark">'
  localStorage.clear()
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
