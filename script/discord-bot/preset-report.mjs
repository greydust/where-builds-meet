const words = value =>
  ` ${
    value
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(" ") ?? ""
  } `
const compact = value => words(value).replaceAll(" ", "")
const validNames = values =>
  Array.isArray(values) && values.length <= 5 && values.every(value => typeof value === "string" && value.length <= 100)

export const reportKinds = [
  "gear_list",
  "gear_summary",
  "gear_tunes",
  "affix_counts",
  "affix_values",
  "affix_reason",
  "dps",
  "dps_rank",
]
export const asksAboutPvP = question =>
  /\b(?:pvp|gvg|guild\s+(?:wars?|vs\.?\s+guild)|duel(?:s|ing)?|arena)\b/i.test(question)
export const asksAboutPvE = question => /\b(?:pve|dummy|boss(?:es)?|raid(?:s)?)\b/i.test(question)

const slots = {
  leftWeapon: "left weapon",
  rightWeapon: "right weapon",
  helmet: "helmet",
  chestpiece: "chestpiece",
  disc: "disc",
  pendant: "pendant",
  greaves: "greaves",
  bracer: "bracer",
}

function findNamed(question, entries) {
  const text = words(question)
  const matches = entries.flatMap(entry => {
    const names = [...new Set([entry.id, entry.name].map(words))]
    return names.flatMap(name => {
      const locations = []
      for (let start = text.indexOf(name); start >= 0; start = text.indexOf(name, start + 1)) {
        locations.push({ entry, start, end: start + name.length })
      }
      return locations
    })
  })
  return [
    ...new Set(
      matches
        .filter(
          match =>
            !matches.some(
              other =>
                other.entry !== match.entry &&
                other.start <= match.start &&
                other.end >= match.end &&
                (other.start < match.start || other.end > match.end),
            ),
        )
        .map(({ entry }) => entry),
    ),
  ]
}

function selectBuilds(question, data, requested, fullyRelayed, usePeers) {
  const named = findNamed(question, data.builds)
  if (named.length) return named

  if (requested.length) {
    const matches = requested.map(value =>
      data.builds.find(({ id, name }) =>
        [id, name, name.replace(/ Build$/i, "")].some(alias => compact(alias) === compact(value)),
      ),
    )
    return matches.every(Boolean) ? [...new Set(matches)] : []
  }

  const candidates = data.builds.filter(build => !fullyRelayed || build.fully_relayed)
  const defaultBuild = candidates.find(build => build.id === data.default_build_id)
  if (!defaultBuild) return candidates.length === 1 ? candidates : []
  if (!fullyRelayed || !usePeers) return [defaultBuild]
  // Matching the default's relayed variant suffix pairs families such as Mixed and Pure without path rules.
  const variant = defaultBuild.id.slice(defaultBuild.id.indexOf("-"))
  return candidates.filter(build => build.id.slice(build.id.indexOf("-")) === variant)
}

function renderAffixes(data, builds, tier, showSlots, scope) {
  const names = Object.entries(data.affix_names)
  const latestLevel = Math.max(...data.benchmarks.map(run => run.solo_level))
  const benchmarkTiers = [
    ...new Set(data.benchmarks.filter(run => run.solo_level === latestLevel).map(run => run.gear_tier)),
  ]
  const commonTiers = Object.keys(builds[0].affixes_by_gear_tier).filter(value =>
    builds.every(build => build.affixes_by_gear_tier[value]),
  )
  const selectedTier =
    tier ??
    (commonTiers.length === 1 ? Number(commonTiers[0]) : null) ??
    (benchmarkTiers.length === 1 ? benchmarkTiers[0] : null)
  if (!selectedTier || !names.length || !commonTiers.includes(String(selectedTier))) {
    return { error: "Select a gear tier and recognized affixes for these builds.", tiers: commonTiers }
  }
  const lines = builds.map(build => {
    const gear = build.affixes_by_gear_tier[selectedTier]
    const counts = names.map(([key, label]) => {
      const count =
        scope === "base" ? gear.base_counts[key] : scope === "additional" ? gear.counts[key] : gear.total_counts[key]
      if (scope === "breakdown")
        return `${count} ${label} (${gear.base_counts[key]} base, ${gear.counts[key]} additional)`
      if (!showSlots || !count) return `${count} ${label}`
      const equipped = new Set([
        ...Object.entries(gear.base_by_slot)
          .filter(([, affix]) => scope !== "additional" && affix.key === key)
          .map(([slot]) => slot),
        ...Object.entries(gear.by_slot)
          .filter(([, affixes]) => scope !== "base" && affixes.some(affix => affix.key === key))
          .map(([slot]) => slot),
      ])
      return `${count} ${label} (${[...equipped].map(slot => slots[slot] ?? slot).join(", ")})`
    })
    return `- **${build.name}** has ${counts.join(", ")}.`
  })
  const countLabel = scope === "base" || scope === "additional" ? ` · ${scope} affixes` : ""
  return {
    answer: [
      `**${data.path_name} · gear tier ${selectedTier}${countLabel}**`,
      lines.join("\n"),
      builds.map(build => `\`${build.source}\``).join(" · "),
    ].join("\n\n"),
  }
}

function gearAffixSummary(equipment) {
  const counts = new Map()
  for (const { base, rolls } of equipment) {
    for (const label of [base, ...rolls].filter(Boolean)) counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  const labels = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => `${count}× ${label}`)
    .join(", ")
  return `**Equipped affixes** — ${labels || "No affixes recorded"}`
}

function gearTunes(equipment) {
  const grouped = new Map()
  for (const { slot, attunement } of equipment) {
    if (!attunement) continue
    const equipped = grouped.get(attunement) ?? []
    equipped.push(slot)
    grouped.set(attunement, equipped)
  }
  if (!grouped.size) return ["No attunements recorded."]
  return [...grouped].map(([tune, equipped]) => `- **${tune}** — ${equipped.join(", ")}`)
}

function renderGear(data, builds, kind) {
  const tiers = Object.keys(builds[0].gear_by_tier)
    .map(Number)
    .filter(tier => builds.every(build => build.gear_by_tier[tier]?.length))
  const tier = data.selected_gear_tier ?? Math.max(...tiers)
  if (!tiers.includes(tier)) {
    return { error: "No gear recorded for the requested tier across these presets.", tiers }
  }
  const setLabel = sets =>
    sets
      .filter(([, count]) => count > 0)
      .map(([name, count]) => `${name} ×${count}`)
      .join(", ")
  const sections = builds.map(build => {
    const weaponSets = setLabel(build.weapon_sets)
    const armorSets = setLabel(build.armor_sets)
    const sets = [
      weaponSets && `Weapon/accessories: ${weaponSets}`,
      armorSets && `Armor: ${armorSets}`,
      build.bow_ring_set && `Bow ring: ${build.bow_ring_set}`,
    ].filter(Boolean)
    const equipment = build.gear_by_tier[tier]
    const lines = equipment.map(({ slot, item, base, rolls, attunement }) => {
      const details = [
        item !== slot && item,
        base && `Base ${base}`,
        rolls.length && `Rolls ${rolls.join(", ")}`,
        attunement && `Tune ${attunement}`,
      ]
        .filter(Boolean)
        .join(" · ")
      return `- **${slot}** — ${details || item || "No gear recorded"}`
    })
    let rows = lines
    switch (kind) {
      case "gear_summary":
        rows = [gearAffixSummary(equipment)]
        break
      case "gear_tunes":
        rows = gearTunes(equipment)
        break
    }
    return [
      `**${data.path_name} · ${build.name} · gear tier ${tier}**`,
      kind !== "gear_tunes" && sets.join(" · "),
      ...rows,
      `\`${build.source}\``,
    ]
      .filter(Boolean)
      .join("\n")
  })
  return { answer: sections.join("\n\n") }
}

const formatDps = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format
const formatRoll = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format

function renderAffixValues(data, builds, desiredTier) {
  const tiers = Object.keys(builds[0].affixes_by_gear_tier)
    .map(Number)
    .filter(tier => builds.every(build => build.affixes_by_gear_tier[tier]))
  const benchmarkTiers = data.benchmarks.map(run => run.gear_tier).filter(tier => tiers.includes(tier))
  const tier = desiredTier ?? Math.max(...(benchmarkTiers.length ? benchmarkTiers : tiers))
  if (!tiers.includes(tier) || !Object.keys(data.affix_names).length)
    return { error: "Select a tier and named affixes with recorded gear data.", tiers }
  const sections = builds.map(build => {
    const gear = build.affixes_by_gear_tier[tier]
    const lines = Object.entries(data.affix_names).map(([key, name]) => {
      const rolls = [
        ...Object.entries(gear.base_by_slot).filter(([, affix]) => affix.key === key),
        ...Object.entries(gear.by_slot).flatMap(([slot, affixes]) =>
          affixes.filter(affix => affix.key === key).map(affix => [slot, affix]),
        ),
      ]
      const rule = data.affix_rules?.[key]
      const recorded = rolls.filter(([, affix]) => Number.isFinite(affix.value))
      const show = value => (rule?.percentage ? `${formatRoll(value * 100)}%` : formatRoll(value))
      const values = recorded.map(([slot, affix]) => `${show(affix.value)} on ${slots[slot] ?? slot}`).join(", ")
      let totalLabel = ""
      if (recorded.length > 1 && recorded.length === rolls.length) {
        const amounts = recorded.map(([, affix]) => affix.value)
        totalLabel =
          rule?.aggregation === "max"
            ? ` · highest listed roll ${show(Math.max(...amounts))}`
            : ` · ${show(amounts.reduce((sum, value) => sum + value, 0))} in recorded rolls`
      }
      return `- **${name}** — ${rolls.length} roll${rolls.length === 1 ? "" : "s"}${values ? ` (${values})` : ""}${totalLabel}`
    })
    return [`**${data.path_name} · ${build.name} · gear tier ${tier}**`, ...lines, `\`${build.source}\``].join("\n")
  })
  return {
    answer: [
      ...sections,
      "Roll values describe the gear contribution. Rotation DPS depends on skill mix, encounter, and any rolls being replaced.",
    ].join("\n\n"),
  }
}

function runLabel(data, run) {
  const settings = [`Solo Level ${run.solo_level}`, `gear tier ${run.gear_tier}`]
  if (Number.isFinite(run.conditions.ping)) settings.push(`${run.conditions.ping} ms`)
  return `**${data.path_name} · ${run.rotation}** (${settings.join(", ")})`
}

function renderRanking(question, data, builds, rotationId, relayed) {
  const eligible = new Map(builds.map(build => [build.id, build]))
  const matching = data.benchmarks
    .filter(run => rotationId === null || run.rotation_id === rotationId)
    .map(run =>
      Object.assign({}, run, {
        results: run.results.filter(result => eligible.has(result.build_id)).sort((a, b) => b.dps - a.dps),
      }),
    )
    .filter(run => run.results.length)
  if (!matching.length)
    return { error: "No saved benchmark for the requested builds and settings.", rotations: data.rotations }
  const latestByRotation = new Map()
  for (const run of matching) {
    const previous = latestByRotation.get(run.rotation_id) ?? -Infinity
    latestByRotation.set(run.rotation_id, Math.max(previous, run.solo_level))
  }
  const lines = matching
    .filter(run => run.solo_level === latestByRotation.get(run.rotation_id))
    .map(run => {
      const line = result => `**${result.build}** · ${formatDps(result.dps)} DPS`
      const [leader] = run.results
      const leaders = run.results.filter(result => result.dps === leader.dps)
      const fullyRelayed = run.results.find(result => eligible.get(result.build_id).fully_relayed)
      let label = relayed
        ? `Highest saved fully relayed of ${run.results.length}`
        : `Highest saved of ${run.results.length}`
      if (run.results.length === 1) label = "Only saved result"
      const ranking = [runLabel(data, run), `- ${label}: ${leaders.map(line).join(" and ")}`]
      if (fullyRelayed && !relayed && !leaders.includes(fullyRelayed)) {
        const relayedLeaders = run.results.filter(
          result => eligible.get(result.build_id).fully_relayed && result.dps === fullyRelayed.dps,
        )
        ranking.push(`- Highest saved fully relayed: ${relayedLeaders.map(line).join(" and ")}`)
      }
      const missing = eligible.size - run.results.length
      if (missing > 0) {
        const gap = missing === 1 ? "preset lacks" : "presets lack"
        ranking.push(`- ${missing} other eligible ${gap} a result under these settings.`)
      }
      return ranking.join("\n")
    })
  const note = asksAboutPvP(question)
    ? "These are PvE dummy results. A PvP or GvG ranking needs results for that mode."
    : "Each ranking covers the saved PvE builds under that rotation’s matching settings."
  return { answer: [note, ...lines, `\`${data.benchmark_source}\``].join("\n\n") }
}

function renderDps(data, builds, rotationId, multiplePaths) {
  const runs = data.benchmarks.filter(
    run =>
      run.rotation_id === rotationId && builds.every(build => run.results.some(result => result.build_id === build.id)),
  )
  const latestLevel = Math.max(...runs.map(run => run.solo_level))
  const matching = runs.filter(run => run.solo_level === latestLevel)
  if (matching.length !== 1) {
    return {
      error: "I couldn't verify one saved run group with the same rotation and settings for every requested build.",
      rotations: data.rotations,
    }
  }
  const [run] = matching
  const numbers = builds.map(build => run.results.find(result => result.build_id === build.id).dps)
  const lines = builds.map(({ name }, index) => `- **${name}** has **${formatDps(numbers[index])} DPS**.`)
  if (!multiplePaths && numbers.length === 2 && numbers[0] !== numbers[1]) {
    const winner = numbers[0] > numbers[1] ? 0 : 1
    lines.push(
      `\n**${builds[winner].name}** leads by **${formatDps(Math.abs(numbers[0] - numbers[1]))} DPS** in this run.`,
    )
  }
  return { answer: [runLabel(data, run), lines.join("\n"), `\`${data.benchmark_source}\``].join("\n\n") }
}

function explicitNumber(question, pattern, proposed) {
  const matches = [...new Set([...question.matchAll(pattern)].map(match => Number(match[1])))]
  return matches.length === 1 ? matches[0] : proposed
}

export async function reportPresets(question, repository, args) {
  const {
    kind,
    targets,
    affix_keys: affixes,
    fully_relayed: fullyRelayed,
    affix_count_clue: clue,
    show_slots: showSlots,
    affix_scope: affixScope = "all",
  } = args ?? {}
  if (
    !reportKinds.includes(kind) ||
    !validNames(affixes) ||
    !["all", "base", "additional", "breakdown"].includes(affixScope) ||
    !Array.isArray(targets) ||
    targets.length < 1 ||
    targets.length > 12 ||
    targets.some(
      target =>
        typeof target?.path !== "string" ||
        !validNames(target.builds) ||
        (target.rotation !== null && typeof target.rotation !== "string") ||
        [target.gear_tier, target.solo_level].some(
          value => value !== null && (!Number.isSafeInteger(value) || value < 1),
        ),
    )
  )
    return { error: "Provide the requested preset paths, builds, rotation and settings." }
  if ((kind === "dps" || kind === "dps_rank") && asksAboutPvP(question) && !asksAboutPvE(question)) {
    return { error: "The saved dummy benchmarks cover PvE. A PvP or GvG ranking needs results for that mode." }
  }

  const namedTier = explicitNumber(question, /\b(?:gear\s+)?tier[ -]+(\d+)\b/gi, null)
  const namedLevel = explicitNumber(question, /\b(?:solo(?:\s+level)?|breakthrough)[ -]+(\d+)\b/gi, null)
  const relayed = fullyRelayed === true || /\bfully[ -]relayed\b/i.test(question)
  const defaultRequested = /\bdefault\b/i.test(question)
  const usePeers = kind === "affix_counts" && !defaultRequested
  const gearReport = kind === "gear_list" || kind === "gear_summary" || kind === "gear_tunes"
  const localQuestion = targets.length === 1 ? question : ""
  const parts = await Promise.all(
    targets.map(async target => {
      const tier = namedTier ?? (namedLevel === null ? target.gear_tier : null)
      const level = namedLevel ?? (namedTier === null ? target.solo_level : null)
      const lookup = {
        path: target.path,
        rotation: null,
        gear_tier: tier,
        solo_level: level,
        affix_keys: gearReport ? [] : affixes,
        include_gear: gearReport,
      }
      const data = JSON.parse(await repository.inspect("inspect_presets", lookup))
      if (data.error)
        return kind === "affix_reason"
          ? Object.assign({}, data, {
              guidance:
                "This report accepts gear affixes only. For a skill in a rotation, search the rotation and skill documentation.",
            })
          : data
      const namedBuilds = findNamed(localQuestion, data.builds)
      const openRanking = kind === "dps_rank" && !target.builds.length && !namedBuilds.length && !defaultRequested
      let builds = openRanking
        ? data.builds.filter(build => !relayed || build.fully_relayed)
        : selectBuilds(localQuestion, data, target.builds, relayed, usePeers)
      if (kind === "affix_values" && clue && !target.builds.length && !namedBuilds.length) {
        const values = JSON.parse(
          await repository.inspect("inspect_presets", Object.assign({}, lookup, { affix_count_clue: clue })),
        )
        if (!values.error && values.affix_count_matches?.length) {
          const matches = data.builds.filter(build => values.affix_count_matches.some(match => match.id === build.id))
          const knownDefault = builds.find(build => matches.includes(build))
          builds = knownDefault ? [knownDefault] : matches.length === 1 ? matches : []
        }
      }
      if (gearReport && builds.length) return Object.assign({ path: data.path_id }, renderGear(data, builds, kind))
      const namedRotations = findNamed(localQuestion, data.rotations ?? [])
      if (namedRotations.length > 1 && kind !== "affix_counts") {
        return { error: "Select one rotation for this preset report.", rotations: namedRotations }
      }
      const requestedRotation = namedRotations[0]?.id ?? target.rotation
      if (kind === "affix_reason") {
        if (
          !/\b(?:affix(?:es)?|rolls?|gear|equipped|slots?)\b/i.test(question) &&
          !Object.values(data.affix_names).some(label => words(question).includes(words(label)))
        ) {
          return {
            error:
              "The question does not identify the proposed gear affix. For a skill in a rotation, use search_repo and read_file on the rotation and skill documentation, then cite_sources.",
          }
        }
        if (target.builds.length && !builds.length)
          return {
            error: "Select an exact build for the rationale.",
            builds: data.builds.map(({ id, name }) => ({ id, name })),
          }
        const name =
          builds.length === 1 && (target.builds.length || findNamed(localQuestion, data.builds).length)
            ? builds[0].id
            : defaultRequested
              ? data.default_build_id
              : null
        const details = JSON.parse(
          await repository.inspect(
            "inspect_presets",
            Object.assign({}, lookup, {
              rotation: requestedRotation,
              affix_count_clue: clue,
              explain_affixes: { build: name, affixes },
            }),
          ),
        )
        if (details.error) return details
        return {
          path: data.path_id,
          answer:
            details.reviewed_reply ??
            `I couldn't verify why those affixes were chosen for the requested ${data.path_name} preset.`,
        }
      }
      if (
        !builds.length ||
        (kind === "dps" && targets.length === 1 && builds.length < 2 && /\b(?:compare|versus|vs)\b/i.test(question))
      ) {
        return {
          error: "Select exact build names from this path.",
          builds: data.builds.map(({ id, name }) => ({ id, name })),
        }
      }
      if (kind === "affix_counts")
        return Object.assign({ path: data.path_id }, renderAffixes(data, builds, tier, showSlots, affixScope))
      if (kind === "affix_values")
        return Object.assign({ path: data.path_id }, renderAffixValues(data, builds, tier ?? data.selected_gear_tier))
      if (kind === "dps_rank") {
        const rotationId =
          requestedRotation === null
            ? null
            : data.rotations.find(({ id, name }) =>
                [id, name].some(alias => compact(alias) === compact(requestedRotation)),
              )?.id
        return Object.assign({ path: data.path_id }, renderRanking(question, data, builds, rotationId, relayed))
      }
      const rotation =
        requestedRotation === null
          ? data.default_rotation_id
          : data.rotations.find(({ id, name }) =>
              [id, name].some(alias => compact(alias) === compact(requestedRotation)),
            )?.id
      return Object.assign({ path: data.path_id }, renderDps(data, builds, rotation, targets.length > 1))
    }),
  )
  const error = parts.find(part => part.error)
  if (error) return error
  const paths = new Set(parts.map(part => part.path))
  if (paths.size !== parts.length || repository.namedPaths?.some(({ id }) => !paths.has(id))) {
    return { error: "Include every path named in the question exactly once.", paths: repository.namedPaths }
  }
  const answers = parts.map(part => part.answer)
  switch (kind) {
    case "gear_list":
      answers.unshift("Recommended preset gear. Best-in-slot rankings depend on the comparison and settings.")
      break
    case "gear_summary":
      answers.unshift(
        "These are saved gear affixes. Effective character stats also depend on Solo Level and the rest of the setup.",
      )
      break
    case "gear_tunes":
      answers.unshift("These are the attunements recorded in the saved presets.")
      break
  }
  if (kind === "dps" && asksAboutPvP(question))
    answers.unshift("These are saved PvE results. A PvP or GvG ranking needs results for that mode.")
  if (kind === "dps" && paths.size > 1)
    answers.unshift("These are separate rotation benchmarks. Their DPS reflects each path’s own rotation and setup.")
  return { answer: answers.join("\n\n") }
}

const readableSkill = id =>
  id
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([a-z])([0-9])/gi, "$1 $2")
    .replace(/\b(Of|The|To)\b/g, word => word.toLowerCase())

export async function reportRotationStep(question, repository, args) {
  const { path, rotation, skill } = args ?? {}
  if ([path, rotation, skill].some(value => typeof value !== "string" || !value || value.length > 120)) {
    return { error: "Provide the path, exact rotation, and the skill used in that rotation." }
  }
  if (repository.namedPaths?.length > 1) return { error: "Use source passages to compare skills across paths." }

  const data = JSON.parse(
    await repository.inspect("inspect_presets", {
      path,
      rotation: null,
      gear_tier: null,
      solo_level: null,
      affix_keys: [],
    }),
  )
  if (data.error) return data
  const named = findNamed(question, data.rotations)
  const selected = named.length
    ? named
    : data.rotations.filter(({ id, name }) => [id, name].some(alias => compact(alias) === compact(rotation)))
  if (selected.length !== 1) return { error: "Select the exact authored rotation.", rotations: data.rotations }
  const [preset] = selected
  const rotationData = await repository.readRotation(preset.source)
  const steps = rotationData?.steps ?? []
  const skillIds = [...new Set(steps.map(step => step.skill).filter(id => typeof id === "string"))]
  const fromQuestion = skillIds.filter(id => words(question).includes(words(readableSkill(id))))
  const skillId = fromQuestion.length === 1 ? fromQuestion[0] : skillIds.find(id => compact(id) === compact(skill))
  if (!skillId) return { error: "Select a skill actually cast in this rotation.", skills: skillIds }

  const before = [
    ...new Set(
      steps.flatMap((step, index) =>
        step.skill === skillId && typeof steps[index - 1]?.skill === "string"
          ? [readableSkill(steps[index - 1].skill)]
          : [],
      ),
    ),
  ]
  const label = readableSkill(skillId)
  const placement = before.length
    ? `**${label}** follows ${before.map(name => `**${name}**`).join(" or ")} in the authored rotation.`
    : `**${label}** is present in the authored rotation.`
  const limit = /\b(?:why|damage|dps|benefit|gain|increase)\b/i.test(question)
    ? "\n\nThe cast order alone doesn’t establish why it was chosen or how much DPS it changes."
    : ""
  return { answer: `**${data.path_name} · ${preset.name}**\n\n${placement}${limit}\n\n\`${preset.source}\`` }
}
