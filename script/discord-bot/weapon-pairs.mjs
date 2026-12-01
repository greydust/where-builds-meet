const words = text => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
const nameKey = text => words(text).join("")
const connectors = new Set(["and", "with", "plus", "paired", "combined", "the", "a", "an", "x"])

export async function readWeapons(files, readJson) {
  const [profiles, arts] = await Promise.all([
    readJson("data/official/profile-map.json"),
    Promise.all([...files].filter(path => /^data\/martial-art\/[^/]+\.json$/.test(path)).map(path => readJson(path))),
  ])
  const byName = new Map(arts.filter(art => art?.name && art.weapon).map(art => [nameKey(art.name), art]))
  return new Map(
    Object.values(profiles?.martialArts ?? {}).map(({ weapon, name }) => [
      weapon,
      { name, family: byName.get(nameKey(name))?.weapon },
    ]),
  )
}

function weaponAliases(weapons) {
  const aliases = new Map()
  function add(alias, id) {
    const key = words(alias).join(" ")
    if (!key) return
    const ids = aliases.get(key) ?? new Set()
    ids.add(id)
    aliases.set(key, ids)
  }
  for (const [id, { name, family }] of weapons) {
    const [properName, ...suffix] = words(name)
    for (const alias of [id, name, properName]) add(alias, id)
    for (const label of [family?.replace(/([a-z])([A-Z])/g, "$1 $2"), suffix.join(" ")]) {
      if (!label) continue
      add(label, id)
      add(label.endsWith("s") ? label.slice(0, -1) : `${label}s`, id)
    }
  }
  return aliases
}

export function resolveWeaponPairs(question, paths, weapons, explicitPaths) {
  const tokens = words(question)
  const aliases = weaponAliases(weapons)
  const width = Math.max(0, ...[...aliases.keys()].map(alias => alias.split(" ").length))
  const mentions = []
  for (let start = 0; start < tokens.length; start++) {
    for (let end = Math.min(tokens.length, start + width); end > start; end--) {
      const label = tokens.slice(start, end).join(" ")
      const ids = aliases.get(label)
      if (!ids) continue
      mentions.push({ start, end, label, ids })
      start = end - 1
      break
    }
  }

  const matches = new Set()
  const choices = new Map()
  const unmatched = new Map()
  function matchPair(left, right) {
    const candidates = paths.filter(([, path]) => {
      const [first, second] = path.lockedWeapons ?? []
      return (left.ids.has(first) && right.ids.has(second)) || (left.ids.has(second) && right.ids.has(first))
    })
    const explicit = candidates.filter(([id]) => explicitPaths.has(id))
    if (candidates.length === 1) matches.add(candidates[0][0])
    else if (explicit.length) explicit.forEach(([id]) => matches.add(id))
    else if (candidates.length > 1) {
      const label = left === right ? `${tokens[left.start - 1]} ${left.label}` : `${left.label} and ${right.label}`
      choices.set(
        label,
        candidates.map(([id, path]) => ({ id, name: path.name })),
      )
    } else if (left !== right && left.ids.size === 1 && right.ids.size === 1) {
      const ids = [...left.ids, ...right.ids]
      if (ids[0] === ids[1]) return
      const label = ids.map(id => weapons.get(id).name).join(" + ")
      const alternatives = paths
        .filter(([, path]) => path.lockedWeapons?.some(id => ids.includes(id)))
        .map(([, path]) => ({ name: path.name, weapons: path.lockedWeapons.map(id => weapons.get(id)?.name ?? id) }))
      unmatched.set(label, alternatives)
    }
  }
  for (const [index, left] of mentions.entries()) {
    if (/^(?:double|dual|two|2)$/.test(tokens[left.start - 1] ?? "")) matchPair(left, left)
    const right = mentions[index + 1]
    if (right && tokens.slice(left.end, right.start).every(token => connectors.has(token))) {
      matchPair(left, right)
    }
  }
  return {
    matches,
    choices: [...choices].map(([label, paths]) => ({ label, paths })),
    unmatched: [...unmatched].map(([label, alternatives]) => ({ label, alternatives })),
  }
}
