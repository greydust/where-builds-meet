import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"

import { GearValueEditor } from "@/features/build/GearEditor"
import { cachedAttunementOptions, gearData } from "@/gear"

it("groups available affixes in picker order while retaining duplicate restrictions", () => {
  const options = ["vsPlayerDmg", "body", "minVoidAttack", "crit", "momentum", "swordDmgBoost", "vsBossDmg", "minPhys"]
  const props: Parameters<typeof GearValueEditor>[0] = {
    label: "Affix",
    category: "affix",
    definitions: gearData.affixes,
    options,
    value: { key: "", value: "" },
    level: 96,
    relayed: false,
    disabledKeys: new Set(["crit"]),
    onChange: () => {},
  }
  const html = renderToStaticMarkup(<GearValueEditor {...props} />)
  expect(html.match(/<optgroup /g)).toHaveLength(6)
  const groups = [...html.matchAll(/<optgroup [^>]*>(.*?)<\/optgroup>/g)].map(group =>
    [...group[1].matchAll(/value="([^"]+)"/g)].map(match => match[1]),
  )
  expect(groups).toEqual([
    ["minPhys"],
    ["vsBossDmg", "swordDmgBoost"],
    ["momentum"],
    ["crit"],
    ["minVoidAttack"],
    ["vsPlayerDmg", "body"],
  ])
  expect(html).toMatch(/<option [^>]*disabled=""[^>]*value="crit"|<option [^>]*value="crit"[^>]*disabled=""/)
})

it("offers shared spear effects once per eligible path, only on pendants", () => {
  const spear = "pvpAttunement253603"
  for (const tag of ["BellstrikeSplendor", "BellstrikeUmbra", "StonesplitMight", "BellstrikeBolt"]) {
    const options = cachedAttunementOptions("pendant", tag, [])
    expect(options).toContain(spear)
    expect(options).not.toContain("pvpAttunement322003")
    expect(cachedAttunementOptions("disc", tag, [])).not.toContain(spear)
  }
  expect(cachedAttunementOptions("pendant", "SilkbindWings", [])).not.toContain(spear)
  expect(cachedAttunementOptions("pendant", undefined, ["NamelessSword"])).toContain(spear)
})

it("keeps resistance on the four left slots and filters Disc choices by path", () => {
  for (const id of ["sword", "spear", "disc", "pendant"]) {
    expect(cachedAttunementOptions(id, "SilkbindWings", [])).toContain("physicalResistance")
  }
  expect(cachedAttunementOptions("helmet", "SilkbindWings", [])).not.toContain("physicalResistance")
  const disc = cachedAttunementOptions("disc", "SilkbindWings", [])
  expect(disc).toContain("pvpAttunement253103")
  expect(disc).not.toContain("pvpAttunement321303")
})

it("keeps universal PvP effects on their own slot across paths", () => {
  for (const path of ["BellstrikeBolt", "SilkbindWings", undefined]) {
    const weapon = cachedAttunementOptions("sword", path, [])
    const helmet = cachedAttunementOptions("helmet", path, [])
    expect(weapon).toContain("pvpAttunement320800")
    expect(helmet).not.toContain("pvpAttunement320800")
    expect(helmet).toContain("pvpAttunement320900")
    expect(weapon).not.toContain("pvpAttunement320900")
  }
})

it.each([
  ["vsBossDmg", "vsPlayerDmg"],
  ["vsPlayerDmg", "vsBossDmg"],
])("blocks the counterpart of %s only in other rows", (selected, other) => {
  const props: Parameters<typeof GearValueEditor>[0] = {
    label: "Affix",
    category: "affix",
    definitions: gearData.affixes,
    options: [selected, other],
    value: { key: "", value: "" },
    level: 96,
    relayed: false,
    disabledKeys: new Set([selected]),
    onChange: () => {},
  }
  function option(key: string) {
    const html = renderToStaticMarkup(<GearValueEditor {...props} />)
    return [...html.matchAll(/<option [^>]+>/g)].find(match => match[0].includes(key))?.[0]
  }
  expect(option(other)).toContain("disabled")
  props.value = { key: selected, value: "2" }
  expect(option(other)).not.toContain("disabled")
})
